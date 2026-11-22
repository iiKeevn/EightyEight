const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROLES = {
  super_admin: {
    label: 'مدير عام',
    permissions: ['*']
  },
  operations_manager: {
    label: 'مدير تشغيل',
    permissions: [
      'analytics.view',
      'bookings.view',
      'bookings.manage',
      'flights.view',
      'flights.manage',
      'map.view',
      'map.edit',
      'fleet.view',
      'audit.view'
    ]
  },
  fleet_editor: {
    label: 'محرر الأسطول والمحتوى',
    permissions: ['analytics.view', 'fleet.view', 'fleet.edit', 'map.view', 'map.edit']
  },
  booking_agent: {
    label: 'موظف حجوزات',
    permissions: ['analytics.view', 'bookings.view', 'bookings.manage']
  }
};

const SESSION_COOKIE = 'ee_admin_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function atomicWriteJson(filePath, data) {
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {}
  return fallback;
}

function hasPermission(role, perm) {
  const def = ROLES[role];
  if (!def) return false;
  return def.permissions.includes('*') || def.permissions.includes(perm);
}

module.exports = function registerAdminSystem(app, options) {
  const {
    dataDir,
    publicDir,
    verifySameOrigin,
    createRateLimiter,
    getClientIp,
    getFlightSyncStatus,
    clearFlightCache
  } = options;

  const bookingDbPath = process.env.EE_BOOKING_DB || path.join(__dirname, 'booking-requests.sqlite');
  const stateDir = path.dirname(bookingDbPath);
  const adminDbPath = process.env.EE_ADMIN_DB || path.join(stateDir, 'admin.sqlite');
  const editableDataDir = process.env.EE_BOOKING_DB ? path.join(stateDir, 'site-data') : dataDir;
  const flightCachePath = path.join(process.env.EE_BOOKING_DB ? stateDir : dataDir, 'flights-live-cache.json');
  const bootstrapPath = path.join(stateDir, '.admin-bootstrap');
  fs.mkdirSync(editableDataDir, { recursive: true });

  function readEditableJson(filePath, fallback) {
    const source = fs.existsSync(filePath) ? filePath : path.join(dataDir, path.basename(filePath));
    return readJsonSafe(source, fallback);
  }

  app.use(['/api/auth', '/api/admin'], (req, res, next) => {
    if (process.env.NODE_ENV === 'production' && !req.secure) {
      return res.status(403).json({ error: 'يجب استخدام HTTPS.' });
    }
    next();
  });

  const adminDb = new DatabaseSync(adminDbPath);
  adminDb.exec(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      user_email TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      ip TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS refund_requests (
      id TEXT PRIMARY KEY,
      reference_code TEXT NOT NULL UNIQUE,
      booking_ref TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      refund_arn TEXT DEFAULT '',
      staff_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  function getBookingDb() {
    const bdb = new DatabaseSync(bookingDbPath);
    bdb.exec(`
      CREATE TABLE IF NOT EXISTS booking_requests (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        confirmed_at TEXT,
        details TEXT NOT NULL
      )
    `);
    const cols = bdb.prepare('PRAGMA table_info(booking_requests)').all().map((c) => c.name);
    if (!cols.includes('status')) {
      bdb.exec("ALTER TABLE booking_requests ADD COLUMN status TEXT DEFAULT 'pending'");
    }
    if (!cols.includes('staff_notes')) {
      bdb.exec("ALTER TABLE booking_requests ADD COLUMN staff_notes TEXT DEFAULT ''");
    }
    return bdb;
  }

  // Ensure initial Super Admin exists when database is empty
  const userCount = adminDb.prepare('SELECT COUNT(*) AS cnt FROM admin_users').get().cnt;
  if (userCount === 0) {
    const initialEmail = String(process.env.EE_ADMIN_EMAIL || 'admin@88eg.xyz').trim().toLowerCase();
    const initialPass = process.env.EE_ADMIN_PASSWORD ||
      (fs.existsSync(bootstrapPath) ? fs.readFileSync(bootstrapPath, 'utf8').trim() : '');
    if (!initialPass || initialPass.length < 12) {
      throw new Error('Set an initial admin password of at least 12 characters before first startup.');
    }
    adminDb.prepare(`
      INSERT INTO admin_users (id, email, name, password_hash, role, active, created_at)
      VALUES (?, ?, ?, ?, 'super_admin', 1, ?)
    `).run(crypto.randomUUID(), initialEmail, 'المدير العام', hashPassword(initialPass), new Date().toISOString());
  }

  if (fs.existsSync(bootstrapPath)) fs.unlinkSync(bootstrapPath);

  function logAudit(req, user, action, target = '', details = '') {
    try {
      adminDb.prepare(`
        INSERT INTO audit_logs (user_id, user_email, user_role, action, target, details, ip, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user?.id || null,
        user?.email || 'system',
        user?.role || 'system',
        action,
        String(target || '').slice(0, 120),
        String(details || '').slice(0, 600),
        getClientIp(req),
        new Date().toISOString()
      );
    } catch {}
  }

  function getSessionUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE];
    if (!rawToken) return null;
    const tHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();
    const row = adminDb.prepare(`
      SELECT s.token_hash, s.expires_at, u.id, u.email, u.name, u.role, u.active
      FROM admin_sessions s
      JOIN admin_users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1
    `).get(tHash, nowIso);
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      roleLabel: ROLES[row.role]?.label || row.role,
      permissions: ROLES[row.role]?.permissions || [],
      tokenHash: row.token_hash
    };
  }

  function setSessionCookie(res, token, req) {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const parts = [
      `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
    ];
    if (isHttps) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
  }

  function requireAuth(req, res, next) {
    const user = getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول للوصول إلى هذه الخدمة.' });
    }
    req.adminUser = user;
    next();
  }

  function requirePermission(perm) {
    return (req, res, next) => {
      if (!req.adminUser || !hasPermission(req.adminUser.role, perm)) {
        return res.status(403).json({ error: 'ليس لديك صلاحية لتنفيذ هذا الإجراء.' });
      }
      next();
    };
  }

  const loginLimiter = createRateLimiter(
    8,
    15 * 60 * 1000,
    'تم تجاوز عدد محاولات تسجيل الدخول المسموح. يرجى الانتظار 15 دقيقة.'
  );

  // ===== Page Routes (Zero public links, strict noindex & no-store) =====
  app.get('/login', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (getSessionUser(req)) {
      return res.redirect(302, '/admin');
    }
    res.sendFile(path.join(publicDir, 'login.html'));
  });

  app.get('/admin', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (!getSessionUser(req)) {
      return res.redirect(302, '/login');
    }
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  // ===== Auth APIs =====
  app.post('/api/auth/login', verifySameOrigin, loginLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password || email.length > 160 || password.length > 200) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
    }

    const user = adminDb.prepare('SELECT * FROM admin_users WHERE email = ?').get(email);
    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      logAudit(req, { email, role: 'unknown' }, 'auth.login_failed', email, 'بيانات غير صحيحة أو حساب معطل');
      return res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    adminDb.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(nowIso);
    adminDb.prepare(`
      INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip, user_agent, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(tokenHash, user.id, expiresAt, getClientIp(req), String(req.headers['user-agent'] || '').slice(0, 240), nowIso);
    adminDb.prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?').run(nowIso, user.id);

    setSessionCookie(res, rawToken, req);
    logAudit(req, user, 'auth.login', user.email, 'تسجيل دخول ناجح');

    res.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        roleLabel: ROLES[user.role]?.label || user.role,
        permissions: ROLES[user.role]?.permissions || []
      }
    });
  });

  app.post('/api/auth/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = getSessionUser(req);
    if (user?.tokenHash) {
      adminDb.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(user.tokenHash);
      logAudit(req, user, 'auth.logout', user.email, 'تسجيل خروج');
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      user: {
        id: req.adminUser.id,
        email: req.adminUser.email,
        name: req.adminUser.name,
        role: req.adminUser.role,
        roleLabel: req.adminUser.roleLabel,
        permissions: req.adminUser.permissions
      },
      roles: Object.entries(ROLES).map(([key, v]) => ({ id: key, label: v.label, permissions: v.permissions }))
    });
  });

  app.post('/api/auth/change-password', verifySameOrigin, requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 8 || newPassword.length > 200) {
      return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف.' });
    }
    const user = adminDb.prepare('SELECT * FROM admin_users WHERE id = ?').get(req.adminUser.id);
    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
    }
    adminDb.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    logAudit(req, req.adminUser, 'auth.change_password', user.email, 'تغيير كلمة المرور الشخصية');
    res.json({ ok: true });
  });

  // ===== Overview & Analytics =====
  app.get('/api/admin/overview', requireAuth, requirePermission('analytics.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bdb = getBookingDb();
    const bookingRows = bdb.prepare('SELECT id, created_at, confirmed_at, status, details FROM booking_requests ORDER BY created_at DESC').all();
    const stats = { total: bookingRows.length, pending: 0, contacted: 0, confirmed: 0, cancelled: 0 };
    const recentBookings = bookingRows.slice(0, 6).map((r) => {
      const st = r.status || (r.confirmed_at ? 'confirmed' : 'pending');
      if (stats[st] !== undefined) stats[st] += 1;
      let parsed = {};
      try { parsed = JSON.parse(r.details); } catch {}
      return { id: r.id, createdAt: r.created_at, status: st, name: parsed.name || 'عميل', phone: parsed.phone || '' };
    });
    for (let i = 6; i < bookingRows.length; i++) {
      const r = bookingRows[i];
      const st = r.status || (r.confirmed_at ? 'confirmed' : 'pending');
      if (stats[st] !== undefined) stats[st] += 1;
    }

    const fleet = readEditableJson(path.join(editableDataDir, 'fleet.json'), { cars: [] });
    const locations = readEditableJson(path.join(editableDataDir, 'locations.json'), { points: [] });
    const flights = readJsonSafe(path.join(dataDir, 'flights.json'), { flights: [] });
    const flightCache = readJsonSafe(flightCachePath, {});
    const usersCnt = adminDb.prepare('SELECT COUNT(*) AS cnt FROM admin_users WHERE active = 1').get().cnt;
    const recentAudits = adminDb.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 8').all();

    res.json({
      ok: true,
      bookings: stats,
      recentBookings,
      fleetCount: Array.isArray(fleet.cars) ? fleet.cars.length : 0,
      locationsCount: Array.isArray(locations.points) ? locations.points.length : 0,
      flightsCount: Array.isArray(flights.flights) ? flights.flights.length : 0,
      cachedRoutesCount: Object.keys(flightCache.routes || flightCache || {}).length,
      syncStatus: typeof getFlightSyncStatus === 'function' ? getFlightSyncStatus() : null,
      activeUsersCount: usersCnt,
      recentAudits
    });
  });

  // ===== Bookings Management =====
  app.get('/api/admin/bookings', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bdb = getBookingDb();
    const rows = bdb.prepare('SELECT * FROM booking_requests ORDER BY created_at DESC LIMIT 300').all();
    res.json({
      ok: true,
      bookings: rows.map((row) => {
        let details = {};
        try { details = JSON.parse(row.details); } catch {}
        return {
          id: row.id,
          createdAt: row.created_at,
          confirmedAt: row.confirmed_at,
          status: row.status || (row.confirmed_at ? 'confirmed' : 'pending'),
          staffNotes: row.staff_notes || '',
          details
        };
      })
    });
  });

  app.patch('/api/admin/bookings/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const status = req.body?.status;
    const staffNotes = req.body?.staffNotes;
    const allowed = ['pending', 'contacted', 'confirmed', 'cancelled'];
    if (status !== undefined && !allowed.includes(status)) {
      return res.status(400).json({ error: 'حالة الحجز غير صالحة.' });
    }

    const bdb = getBookingDb();
    const existing = bdb.prepare('SELECT * FROM booking_requests WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'الحجز غير موجود.' });

    const nextStatus = status !== undefined ? status : (existing.status || 'pending');
    const nextNotes = staffNotes !== undefined ? String(staffNotes).slice(0, 1000) : (existing.staff_notes || '');
    const confirmedAt = nextStatus === 'confirmed' ? (existing.confirmed_at || new Date().toISOString()) : existing.confirmed_at;

    bdb.prepare('UPDATE booking_requests SET status = ?, staff_notes = ?, confirmed_at = ? WHERE id = ?')
      .run(nextStatus, nextNotes, confirmedAt, id);

    logAudit(req, req.adminUser, 'bookings.update', id, `الحالة: ${nextStatus}`);
    res.json({ ok: true, id, status: nextStatus, staffNotes: nextNotes });
  });

  app.delete('/api/admin/bookings/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const bdb = getBookingDb();
    const info = bdb.prepare('DELETE FROM booking_requests WHERE id = ?').run(id);
    if (!info.changes) return res.status(404).json({ error: 'الحجز غير موجود.' });
    logAudit(req, req.adminUser, 'bookings.delete', id, 'حذف طلب حجز');
    res.json({ ok: true });
  });

  // ===== Fleet Management =====
  const fleetPath = path.join(editableDataDir, 'fleet.json');

  app.get('/api/admin/fleet', requireAuth, requirePermission('fleet.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const data = readEditableJson(fleetPath, { cars: [] });
    res.json({ ok: true, cars: data.cars || [] });
  });

  app.post('/api/admin/fleet', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'اسم السيارة مطلوب.' });

    const data = readEditableJson(fleetPath, { currency: 'USD', note: '', cars: [] });
    const id = String(body.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `car-${Date.now()}`);
    if ((data.cars || []).some((c) => c.id === id)) {
      return res.status(409).json({ error: 'يوجد سيارة بنفس المعرّف مسبقاً.' });
    }

    const car = {
      id,
      name,
      category: String(body.category || 'SUV').trim(),
      year: String(body.year || '2025').trim(),
      seats: Number(body.seats) || 4,
      luggage: Number(body.luggage) || 3,
      dailyRateUsd: Number(body.dailyRateUsd) || 0,
      image: String(body.image || '/assets/fleet/toyota-fortuner-2025.jpg').trim(),
      highlights: Array.isArray(body.highlights)
        ? body.highlights.map((h) => String(h).trim()).filter(Boolean)
        : String(body.highlights || '').split(',').map((h) => h.trim()).filter(Boolean),
      description: String(body.description || '').trim(),
      featured: Boolean(body.featured),
      hidden: Boolean(body.hidden)
    };
    data.cars = [car, ...(data.cars || [])];
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.create', car.id, car.name);
    res.json({ ok: true, car });
  });

  app.put('/api/admin/fleet/:id', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const data = readEditableJson(fleetPath, { cars: [] });
    const idx = (data.cars || []).findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'السيارة غير موجودة.' });

    const body = req.body || {};
    const prev = data.cars[idx];
    const updated = {
      ...prev,
      name: body.name !== undefined ? String(body.name).trim() : prev.name,
      category: body.category !== undefined ? String(body.category).trim() : prev.category,
      year: body.year !== undefined ? String(body.year).trim() : prev.year,
      seats: body.seats !== undefined ? Number(body.seats) || prev.seats : prev.seats,
      luggage: body.luggage !== undefined ? Number(body.luggage) || prev.luggage : prev.luggage,
      dailyRateUsd: body.dailyRateUsd !== undefined ? Number(body.dailyRateUsd) || 0 : prev.dailyRateUsd,
      image: body.image !== undefined ? String(body.image).trim() : prev.image,
      description: body.description !== undefined ? String(body.description).trim() : prev.description,
      featured: body.featured !== undefined ? Boolean(body.featured) : Boolean(prev.featured),
      hidden: body.hidden !== undefined ? Boolean(body.hidden) : Boolean(prev.hidden)
    };
    if (body.highlights !== undefined) {
      updated.highlights = Array.isArray(body.highlights)
        ? body.highlights.map((h) => String(h).trim()).filter(Boolean)
        : String(body.highlights).split(',').map((h) => h.trim()).filter(Boolean);
    }
    data.cars[idx] = updated;
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.update', id, updated.name);
    res.json({ ok: true, car: updated });
  });

  app.delete('/api/admin/fleet/:id', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const data = readEditableJson(fleetPath, { cars: [] });
    const before = (data.cars || []).length;
    data.cars = (data.cars || []).filter((c) => c.id !== id);
    if (data.cars.length === before) return res.status(404).json({ error: 'السيارة غير موجودة.' });
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.delete', id, 'حذف سيارة من الأسطول');
    res.json({ ok: true });
  });

  // ===== Cairo Map Locations Management =====
  const locationsPath = path.join(editableDataDir, 'locations.json');

  app.get('/api/admin/locations', requireAuth, requirePermission('map.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const data = readEditableJson(locationsPath, { points: [] });
    res.json({ ok: true, points: data.points || [] });
  });

  app.post('/api/admin/locations', verifySameOrigin, requireAuth, requirePermission('map.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'اسم الموقع والإحداثيات (lat, lng) مطلوبة.' });
    }
    const data = readEditableJson(locationsPath, { points: [] });
    const id = String(body.id || `loc-${Date.now()}`).trim();
    const point = {
      id,
      name,
      zone: String(body.zone || 'القاهرة').trim(),
      type: String(body.type || 'landmark').trim(),
      lat,
      lng,
      note: String(body.note || '').trim()
    };
    data.points = [...(data.points || []), point];
    atomicWriteJson(locationsPath, data);
    logAudit(req, req.adminUser, 'map.create', id, name);
    res.json({ ok: true, point });
  });

  app.put('/api/admin/locations/:id', verifySameOrigin, requireAuth, requirePermission('map.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const data = readEditableJson(locationsPath, { points: [] });
    const idx = (data.points || []).findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'الموقع غير موجود.' });
    const prev = data.points[idx];
    const body = req.body || {};
    const updated = {
      ...prev,
      name: body.name !== undefined ? String(body.name).trim() : prev.name,
      zone: body.zone !== undefined ? String(body.zone).trim() : prev.zone,
      type: body.type !== undefined ? String(body.type).trim() : prev.type,
      lat: body.lat !== undefined && Number.isFinite(Number(body.lat)) ? Number(body.lat) : prev.lat,
      lng: body.lng !== undefined && Number.isFinite(Number(body.lng)) ? Number(body.lng) : prev.lng,
      note: body.note !== undefined ? String(body.note).trim() : prev.note
    };
    data.points[idx] = updated;
    atomicWriteJson(locationsPath, data);
    logAudit(req, req.adminUser, 'map.update', id, updated.name);
    res.json({ ok: true, point: updated });
  });

  app.delete('/api/admin/locations/:id', verifySameOrigin, requireAuth, requirePermission('map.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const data = readEditableJson(locationsPath, { points: [] });
    const before = (data.points || []).length;
    data.points = (data.points || []).filter((p) => p.id !== id);
    if (data.points.length === before) return res.status(404).json({ error: 'الموقع غير موجود.' });
    atomicWriteJson(locationsPath, data);
    logAudit(req, req.adminUser, 'map.delete', id, 'حذف موقع من الخريطة');
    res.json({ ok: true });
  });

  // ===== Flights & Cache =====
  app.get('/api/admin/flights', requireAuth, requirePermission('flights.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const flights = readJsonSafe(path.join(dataDir, 'flights.json'), { flights: [] });
    const cache = readJsonSafe(flightCachePath, {});
    res.json({
      ok: true,
      flights: (flights.flights || []).slice(0, 120),
      syncStatus: typeof getFlightSyncStatus === 'function' ? getFlightSyncStatus() : null,
      cacheEntries: Object.keys(cache.routes || cache || {}).length
    });
  });

  app.post('/api/admin/flights/clear-cache', verifySameOrigin, requireAuth, requirePermission('flights.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    clearFlightCache();
    logAudit(req, req.adminUser, 'flights.clear_cache', 'flights-live-cache.json', 'تفريغ كاش الطيران المباشر');
    res.json({ ok: true });
  });

  // ===== Comfort & Site Settings =====
  const comfortPath = path.join(editableDataDir, 'comfort.json');

  app.get('/api/admin/settings', requireAuth, requirePermission('settings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const comfort = readEditableJson(comfortPath, {});
    const rows = adminDb.prepare('SELECT key, value FROM site_settings').all();
    const extra = {};
    for (const r of rows) extra[r.key] = r.value;
    res.json({ ok: true, comfort, siteSettings: extra });
  });

  app.put('/api/admin/settings', verifySameOrigin, requireAuth, requirePermission('settings.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    if (body.comfort) {
      const prev = readEditableJson(comfortPath, {});
      const nextComfort = {
        ...prev,
        visaFeeUsd: Number(body.comfort.visaFeeUsd) || prev.visaFeeUsd || 30,
        bookingRule: body.comfort.bookingRule !== undefined ? String(body.comfort.bookingRule).trim() : prev.bookingRule,
        pricing: {
          ...(prev.pricing || {}),
          singleUsd: Number(body.comfort.singleUsd) || prev.pricing?.singleUsd || 20,
          coupleUsd: Number(body.comfort.coupleUsd) || prev.pricing?.coupleUsd || 35,
          groupPerPersonUsd: Number(body.comfort.groupPerPersonUsd) || prev.pricing?.groupPerPersonUsd || 15
        }
      };
      atomicWriteJson(comfortPath, nextComfort);
    }
    if (body.siteSettings && typeof body.siteSettings === 'object') {
      const nowIso = new Date().toISOString();
      const upsert = adminDb.prepare(`
        INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `);
      for (const [k, v] of Object.entries(body.siteSettings)) {
        upsert.run(String(k).slice(0, 60), String(v ?? '').slice(0, 500), nowIso);
      }
    }
    logAudit(req, req.adminUser, 'settings.update', 'comfort & siteSettings', 'تحديث الأسعار والإعدادات');
    res.json({ ok: true });
  });

  // ===== Team & RBAC Management =====
  app.get('/api/admin/users', requireAuth, requirePermission('users.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const users = adminDb.prepare('SELECT id, email, name, role, active, created_at, last_login_at FROM admin_users ORDER BY created_at DESC').all();
    res.json({
      ok: true,
      users: users.map((u) => ({ ...u, roleLabel: ROLES[u.role]?.label || u.role })),
      roles: Object.entries(ROLES).map(([id, def]) => ({ id, label: def.label, permissions: def.permissions }))
    });
  });

  app.post('/api/admin/users', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'booking_agent');
    if (!email || !email.includes('@') || !name || password.length < 8 || !ROLES[role]) {
      return res.status(400).json({ error: 'تحقق من البريد الإلكتروني والاسم والرتبة وكلمة المرور (8 أحرف على الأقل).' });
    }
    const exists = adminDb.prepare('SELECT id FROM admin_users WHERE email = ?').get(email);
    if (exists) return res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً.' });

    const id = crypto.randomUUID();
    adminDb.prepare(`
      INSERT INTO admin_users (id, email, name, password_hash, role, active, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(id, email, name, hashPassword(password), role, new Date().toISOString());

    logAudit(req, req.adminUser, 'users.create', email, `رتبة: ${role}`);
    res.json({ ok: true, id });
  });

  app.patch('/api/admin/users/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const target = adminDb.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });

    const nextRole = req.body?.role !== undefined ? String(req.body.role) : target.role;
    const nextActive = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : target.active;
    const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : target.name;
    if (!ROLES[nextRole]) return res.status(400).json({ error: 'الرتبة غير صالحة.' });
    if (id === req.adminUser.id && (!nextActive || nextRole !== 'super_admin')) {
      return res.status(400).json({ error: 'لا يمكنك تعطيل حسابك أو تخفيض رتبتك بنفسك.' });
    }

    adminDb.prepare('UPDATE admin_users SET name = ?, role = ?, active = ? WHERE id = ?')
      .run(nextName, nextRole, nextActive, id);
    if (req.body?.password && String(req.body.password).length >= 8) {
      adminDb.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?')
        .run(hashPassword(String(req.body.password)), id);
    }
    if (!nextActive) {
      adminDb.prepare('DELETE FROM admin_sessions WHERE user_id = ?').run(id);
    }

    logAudit(req, req.adminUser, 'users.update', target.email, `رتبة: ${nextRole} | نشط: ${nextActive}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/users/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    if (id === req.adminUser.id) {
      return res.status(400).json({ error: 'لا يمكنك حذف حسابك الحالي.' });
    }
    const target = adminDb.prepare('SELECT email FROM admin_users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });
    adminDb.prepare('DELETE FROM admin_sessions WHERE user_id = ?').run(id);
    adminDb.prepare('DELETE FROM admin_users WHERE id = ?').run(id);
    logAudit(req, req.adminUser, 'users.delete', target.email, 'حذف حساب مشرف');
    res.json({ ok: true });
  });

  // ===== Audit Log =====
  app.get('/api/admin/audit', requireAuth, requirePermission('audit.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const logs = adminDb.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150').all();
    res.json({ ok: true, logs });
  });

  // ===== Refund Requests (Public Submit inside /refund-policy + Admin Management) =====
  const refundLimiter = createRateLimiter(5, 15 * 60 * 1000, 'يرجى الانتظار قبل إرسال طلب استرجاع جديد.');

  app.post('/api/refund-requests', verifySameOrigin, refundLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bookingRef = String(req.body?.bookingRef || '').trim().slice(0, 80);
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const phone = String(req.body?.phone || '').trim().slice(0, 40);
    const paymentMethod = String(req.body?.paymentMethod || '').trim().slice(0, 80);
    const reason = String(req.body?.reason || '').trim().slice(0, 1000);
    if (!bookingRef || !name || !phone || !paymentMethod || !reason) {
      return res.status(400).json({ error: 'يرجى تعبئة جميع الحقول المطلوبة.' });
    }
    const id = crypto.randomUUID();
    const referenceCode = `RF-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const nowIso = new Date().toISOString();
    adminDb.prepare(`
      INSERT INTO refund_requests (id, reference_code, booking_ref, name, phone, payment_method, reason, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, referenceCode, bookingRef, name, phone, paymentMethod, reason, nowIso, nowIso);
    res.json({ ok: true, id, referenceCode });
  });

  app.get('/api/admin/refunds', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rows = adminDb.prepare('SELECT * FROM refund_requests ORDER BY created_at DESC LIMIT 200').all();
    res.json({ ok: true, refunds: rows });
  });

  app.patch('/api/admin/refunds/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const existing = adminDb.prepare('SELECT * FROM refund_requests WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'طلب الاسترجاع غير موجود.' });
    const allowed = ['pending', 'approved', 'refunded', 'rejected'];
    const status = req.body?.status !== undefined ? String(req.body.status) : existing.status;
    if (!allowed.includes(status)) return res.status(400).json({ error: 'حالة غير صالحة.' });
    const refundArn = req.body?.refundArn !== undefined ? String(req.body.refundArn).trim().slice(0, 120) : (existing.refund_arn || '');
    const staffNotes = req.body?.staffNotes !== undefined ? String(req.body.staffNotes).trim().slice(0, 1000) : (existing.staff_notes || '');
    adminDb.prepare('UPDATE refund_requests SET status = ?, refund_arn = ?, staff_notes = ?, updated_at = ? WHERE id = ?')
      .run(status, refundArn, staffNotes, new Date().toISOString(), id);
    logAudit(req, req.adminUser, 'refunds.update', existing.reference_code, `الحالة: ${status}`);
    res.json({ ok: true });
  });
};
