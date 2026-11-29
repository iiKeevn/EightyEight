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
      'schedules.view',
      'schedules.manage',
      'support.view',
      'support.reply',
      'advisor.view',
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
    permissions: ['analytics.view', 'bookings.view', 'bookings.manage', 'schedules.view', 'support.view', 'support.reply']
  },
  driver: {
    label: 'سائق معتمد',
    permissions: ['driver.tasks', 'schedules.view', 'support.view', 'support.reply']
  }
};

const DRIVER_RANKS = {
  vip_executive: 'سائق VIP تنفيذي',
  senior_driver: 'سائق أول',
  certified_driver: 'سائق معتمد',
  trainee_driver: 'سائق تحت التدريب'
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
    CREATE TABLE IF NOT EXISTS admin_otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS site_visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_hash TEXT NOT NULL,
      path TEXT NOT NULL,
      country_code TEXT DEFAULT 'XX',
      country_name TEXT DEFAULT 'غير محدد',
      city TEXT DEFAULT '',
      device_type TEXT DEFAULT 'desktop',
      referrer TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_site_visits_created ON site_visits(created_at);
  `);

  const adminUserCols = adminDb.prepare('PRAGMA table_info(admin_users)').all().map((c) => c.name);
  if (!adminUserCols.includes('driver_rank')) adminDb.exec("ALTER TABLE admin_users ADD COLUMN driver_rank TEXT DEFAULT ''");
  if (!adminUserCols.includes('phone')) adminDb.exec("ALTER TABLE admin_users ADD COLUMN phone TEXT DEFAULT ''");
  if (!adminUserCols.includes('assigned_car_id')) adminDb.exec("ALTER TABLE admin_users ADD COLUMN assigned_car_id TEXT DEFAULT ''");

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
    if (!cols.includes('status')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN status TEXT DEFAULT 'pending'");
    if (!cols.includes('staff_notes')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN staff_notes TEXT DEFAULT ''");
    if (!cols.includes('car_id')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN car_id TEXT DEFAULT ''");
    if (!cols.includes('car_name')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN car_name TEXT DEFAULT ''");
    if (!cols.includes('driver_id')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN driver_id TEXT DEFAULT ''");
    if (!cols.includes('driver_name')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN driver_name TEXT DEFAULT ''");
    if (!cols.includes('service_type')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN service_type TEXT DEFAULT 'car'");
    if (!cols.includes('pickup_date')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN pickup_date TEXT DEFAULT ''");
    if (!cols.includes('pickup_time')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN pickup_time TEXT DEFAULT ''");
    if (!cols.includes('pickup_location')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN pickup_location TEXT DEFAULT ''");
    if (!cols.includes('dropoff_location')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN dropoff_location TEXT DEFAULT ''");
    if (!cols.includes('price_usd')) bdb.exec('ALTER TABLE booking_requests ADD COLUMN price_usd REAL DEFAULT 0');
    if (!cols.includes('driver_status')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN driver_status TEXT DEFAULT 'assigned'");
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

  function lookupAdminByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    const row = adminDb.prepare(`
      SELECT id, email, name, role, driver_rank, phone, assigned_car_id, active
      FROM admin_users
      WHERE lower(email) = ? AND active = 1
    `).get(clean);
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      roleLabel: ROLES[row.role]?.label || row.role,
      driverRank: row.driver_rank || '',
      driverRankLabel: DRIVER_RANKS[row.driver_rank] || '',
      phone: row.phone || '',
      assignedCarId: row.assigned_car_id || '',
      permissions: ROLES[row.role]?.permissions || []
    };
  }

  function getSessionUser(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE];
    if (rawToken) {
      const tHash = hashToken(rawToken);
      const nowIso = new Date().toISOString();
      const row = adminDb.prepare(`
        SELECT s.token_hash, s.expires_at, u.id, u.email, u.name, u.role, u.driver_rank, u.phone, u.assigned_car_id, u.active
        FROM admin_sessions s
        JOIN admin_users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1
      `).get(tHash, nowIso);
      if (row) {
        return {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role,
          roleLabel: ROLES[row.role]?.label || row.role,
          driverRank: row.driver_rank || '',
          driverRankLabel: DRIVER_RANKS[row.driver_rank] || '',
          phone: row.phone || '',
          assignedCarId: row.assigned_car_id || '',
          permissions: ROLES[row.role]?.permissions || [],
          tokenHash: row.token_hash
        };
      }
    }

    // Unified session bridge: authenticated customer whose email belongs to active admin/driver staff
    if (typeof app.locals.eeGetCustomerSession === 'function') {
      const cust = app.locals.eeGetCustomerSession(req);
      if (cust?.email) {
        const matched = lookupAdminByEmail(cust.email);
        if (matched) {
          return { ...matched, tokenHash: null, unifiedFromCustomer: true };
        }
      }
    }
    return null;
  }

  function appendCookie(res, cookieStr) {
    const prev = res.getHeader('Set-Cookie');
    if (!prev) res.setHeader('Set-Cookie', cookieStr);
    else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cookieStr]);
    else res.setHeader('Set-Cookie', [prev, cookieStr]);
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
    appendCookie(res, parts.join('; '));
  }

  function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', [
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`,
      'ee_customer_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
    ]);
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

  app.locals.eeAdminDb = adminDb;
  app.locals.eeRequireAdminAuth = requireAuth;
  app.locals.eeRequireAdminPerm = requirePermission;
  app.locals.eeLookupAdminByEmail = lookupAdminByEmail;
  app.locals.eeGetAdminSession = getSessionUser;
  app.locals.eeVerifyAdminCredentials = (email, password) => {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean || !password) return null;
    const row = adminDb.prepare('SELECT * FROM admin_users WHERE lower(email) = ? AND active = 1').get(clean);
    if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) return null;
    return lookupAdminByEmail(clean);
  };

  const loginLimiter = createRateLimiter(
    8,
    15 * 60 * 1000,
    'تم تجاوز عدد محاولات تسجيل الدخول المسموح. يرجى الانتظار 15 دقيقة.'
  );

  // ===== System & Page Feature Controls =====
  const PAGE_FEATURE_MAP = {
    '/account': 'customerAuthEnabled',
    '/advisor': 'advisorEnabled',
    '/api/advisor': 'advisorEnabled',
    '/cairo-map': 'cairoMapEnabled',
    '/travel-to-cairo': 'travelPageEnabled',
    '/fleet': 'fleetPageEnabled',
    '/comfort': 'comfortPageEnabled',
    '/booking': 'bookingPageEnabled',
    '/refund-policy': 'refundPolicyEnabled',
    '/api/refund-requests': 'refundPolicyEnabled'
  };

  const PUBLIC_MAINT_PATHS = new Set([
    '/', '/fleet', '/comfort', '/travel-to-cairo', '/cairo-map',
    '/advisor', '/booking', '/refund-policy', '/account'
  ]);

  function buildMaintenanceHtml(message, showHomeLink = true) {
    const safeMsg = String(message || 'هذه الخدمة متوقفة مؤقتاً للصيانة والتحديث من الإدارة.')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Eighty Eight</title><style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:radial-gradient(90% 60% at 50% 0%,rgba(238,188,69,.12),transparent 60%),#070708;color:#f5f6f8;font-family:Tajawal,Arial,sans-serif;padding:24px}.box{max-width:480px;width:100%;text-align:center;background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(12,12,16,.96));border:1px solid rgba(238,188,69,.38);border-radius:20px;padding:38px 28px;box-shadow:0 30px 80px rgba(0,0,0,.85)}h1{margin:0 0 12px;font-size:21px;color:#eebc45;letter-spacing:.08em}p{margin:0 0 22px;color:#c9cfd8;line-height:1.85;font-size:14.5px}a{display:inline-block;padding:12px 24px;border-radius:11px;background:linear-gradient(135deg,#ffd36a,#eebc45);color:#171003;font-weight:800;text-decoration:none;font-size:14px;border:1px solid rgba(255,211,106,.5)}</style></head><body><div class="box"><h1>EIGHTY EIGHT</h1><p>${safeMsg}</p>${showHomeLink ? '<a href="/">العودة إلى الرئيسية</a>' : ''}</div></body></html>`;
  }

  function readAdminLoginSecrets() {
    const row = adminDb.prepare('SELECT value FROM site_settings WHERE key = ?').get('adminLoginEmergencyKey');
    return { emergencyKey: String(row?.value || '').trim() };
  }

  function readFeatureControls() {
    const keys = [
      'siteMaintenanceMode', 'announcementBannerEnabled', 'announcement',
      'customerAuthEnabled', 'customerRegistrationEnabled', 'supportEnabled',
      'advisorEnabled', 'cairoMapEnabled',
      'travelPageEnabled', 'fleetPageEnabled', 'comfortPageEnabled', 'bookingPageEnabled', 'refundPolicyEnabled',
      'navShowHome', 'navShowFleet', 'navShowComfort', 'navShowTravel', 'navShowMap',
      'navShowAdvisor', 'navShowAccount', 'navShowLang', 'navShowCurrency', 'navShowBookBtn',
      'adminLoginPageEnabled', 'adminLoginStandalone', 'adminLoginAllowPassword',
      'adminLoginAllowOtp', 'adminLoginAllowGoogle', 'adminLoginTitle', 'adminLoginSubtitle', 'adminLoginNotice',
      'maintenanceMessage'
    ];
    const placeholders = keys.map(() => '?').join(',');
    const rows = adminDb.prepare(`SELECT key, value FROM site_settings WHERE key IN (${placeholders})`).all(...keys);
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return {
      siteMaintenanceMode: map.siteMaintenanceMode === 'true',
      announcementBannerEnabled: map.announcementBannerEnabled === 'true',
      announcement: map.announcement || '',
      customerAuthEnabled: map.customerAuthEnabled !== 'false',
      customerRegistrationEnabled: map.customerRegistrationEnabled !== 'false',
      supportEnabled: map.supportEnabled !== 'false',
      advisorEnabled: map.advisorEnabled !== 'false',
      cairoMapEnabled: map.cairoMapEnabled !== 'false',
      travelPageEnabled: map.travelPageEnabled !== 'false',
      fleetPageEnabled: map.fleetPageEnabled !== 'false',
      comfortPageEnabled: map.comfortPageEnabled !== 'false',
      bookingPageEnabled: map.bookingPageEnabled !== 'false',
      refundPolicyEnabled: map.refundPolicyEnabled !== 'false',
      navShowHome: map.navShowHome !== 'false',
      navShowFleet: map.navShowFleet !== 'false',
      navShowComfort: map.navShowComfort !== 'false',
      navShowTravel: map.navShowTravel !== 'false',
      navShowMap: map.navShowMap !== 'false',
      navShowAdvisor: map.navShowAdvisor !== 'false',
      navShowAccount: map.navShowAccount !== 'false',
      navShowLang: map.navShowLang !== 'false',
      navShowCurrency: map.navShowCurrency !== 'false',
      navShowBookBtn: map.navShowBookBtn !== 'false',
      adminLoginPageEnabled: map.adminLoginPageEnabled !== 'false',
      adminLoginStandalone: map.adminLoginStandalone === 'true',
      adminLoginAllowPassword: map.adminLoginAllowPassword !== 'false',
      adminLoginAllowOtp: map.adminLoginAllowOtp !== 'false',
      adminLoginAllowGoogle: map.adminLoginAllowGoogle !== 'false',
      adminLoginTitle: map.adminLoginTitle || 'بوابة الإدارة والتحكم',
      adminLoginSubtitle: map.adminLoginSubtitle || 'دخول المشرفين وفريق التشغيل عبر Google أو البريد الإلكتروني',
      adminLoginNotice: map.adminLoginNotice || '',
      maintenanceMessage: map.maintenanceMessage || 'هذه الخدمة متوقفة مؤقتاً للصيانة والتحديث من الإدارة.'
    };
  }

  app.locals.eeReadFeatureControls = readFeatureControls;

  app.get('/api/feature-controls', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(readFeatureControls());
  });

  app.locals.eeCheckFeatureGate = (req, res, next) => {
    const p = req.path;
    if (p === '/api/customer/auth/me' || p === '/api/feature-controls' || p.startsWith('/api/auth/') || p === '/admin' || p === '/login') {
      return next();
    }
    const controls = readFeatureControls();
    if (controls.siteMaintenanceMode === true && PUBLIC_MAINT_PATHS.has(p) && !getSessionUser(req)) {
      return res.status(503).setHeader('Cache-Control', 'no-store').send(buildMaintenanceHtml(controls.maintenanceMessage, false));
    }
    const flag = PAGE_FEATURE_MAP[p] || (p.startsWith('/api/customer/') ? 'customerAuthEnabled' : null);
    if (!flag) return next();
    if (controls[flag] !== false) return next();
    if (p.startsWith('/api/')) {
      return res.status(503).json({ error: controls.maintenanceMessage });
    }
    res.status(503).setHeader('Cache-Control', 'no-store').send(buildMaintenanceHtml(controls.maintenanceMessage, p !== '/'));
  };

  // ===== Public Booking Controls (Controlled from Admin Settings) =====
  function readBookingControls() {
    const rows = adminDb.prepare('SELECT key, value FROM site_settings WHERE key IN (?, ?, ?, ?)').all(
      'bookingSystemEnabled',
      'onlineBookingEnabled',
      'whatsappBookingEnabled',
      'bookingDisabledMessage'
    );
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return {
      bookingSystemEnabled: map.bookingSystemEnabled !== 'false',
      onlineBookingEnabled: map.onlineBookingEnabled !== 'false',
      whatsappBookingEnabled: map.whatsappBookingEnabled !== 'false',
      bookingDisabledMessage: map.bookingDisabledMessage || ''
    };
  }

  app.get('/api/booking-controls', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(readBookingControls());
  });

  app.post('/api/booking-requests', (req, res, next) => {
    const ctrl = readBookingControls();
    if (!ctrl.bookingSystemEnabled || !ctrl.onlineBookingEnabled) {
      return res.status(503).json({
        error: ctrl.bookingDisabledMessage || 'الحجز عبر الموقع متوقف مؤقتاً من الإدارة.'
      });
    }
    next();
  });

  // ===== First-Party Website Analytics Tracker =====
  const TRACKED_PAGES = new Set(['/', '/fleet', '/comfort', '/travel-to-cairo', '/cairo-map', '/advisor', '/booking', '/refund-policy', '/account']);
  const geoIpCache = new Map();

  function detectDeviceType(ua) {
    const s = String(ua || '').toLowerCase();
    if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(s)) return 'tablet';
    if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(s)) return 'mobile';
    return 'desktop';
  }

  async function resolveVisitorGeo(ip, cfCountry) {
    const cf = String(cfCountry || '').trim().toUpperCase();
    const isLocal = !ip || ip === 'unknown' || ip === '::1' || ip.startsWith('127.') || ip.startsWith('10.') || ip.startsWith('192.168.') || ip.includes('::ffff:127.');
    if (isLocal) {
      return { countryCode: cf && cf !== 'XX' ? cf : 'EG', countryName: 'مصر (محلي)', city: 'القاهرة' };
    }
    const cached = geoIpCache.get(ip);
    if (cached && cached.exp > Date.now()) return cached.val;

    let val = { countryCode: /^[A-Z]{2}$/.test(cf) && cf !== 'XX' ? cf : 'XX', countryName: cf || 'غير محدد', city: '' };
    try {
      const resp = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(2200) });
      if (resp.ok) {
        const j = await resp.json();
        if (j && j.success !== false && j.country_code) {
          val = {
            countryCode: String(j.country_code).toUpperCase(),
            countryName: String(j.country || j.country_code),
            city: String(j.city || '')
          };
        }
      }
    } catch {}
    if (geoIpCache.size > 1500) geoIpCache.clear();
    geoIpCache.set(ip, { val, exp: Date.now() + 30 * 60 * 1000 });
    return val;
  }

  app.locals.eeTrackVisit = (req) => {
    if (req.method === 'GET' && TRACKED_PAGES.has(req.path)) {
      const ua = String(req.headers['user-agent'] || '');
      if (!/bot|crawler|spider|slurp|curl|wget|python-requests/i.test(ua)) {
        const ip = getClientIp(req);
        const cfCountry = req.headers['cf-ipcountry'];
        const visitPath = req.path;
        const ref = String(req.headers.referer || '').slice(0, 200);
        const device = detectDeviceType(ua);
        const visitorHash = hashToken(`${ip}|${ua}`).slice(0, 24);
        setImmediate(async () => {
          try {
            const geo = await resolveVisitorGeo(ip, cfCountry);
            adminDb.prepare(`
              INSERT INTO site_visits (visitor_hash, path, country_code, country_name, city, device_type, referrer, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(visitorHash, visitPath, geo.countryCode, geo.countryName, geo.city, device, ref, new Date().toISOString());
          } catch {}
        });
      }
    }
  };

  app.get('/api/admin/analytics', requireAuth, requirePermission('analytics.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const now = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);
    const weekAgoIso = new Date(now - 7 * 86400000).toISOString();
    const monthAgoIso = new Date(now - 30 * 86400000).toISOString();

    const allVisits = adminDb.prepare('SELECT COUNT(*) AS c FROM site_visits').get().c;
    const todayVisits = adminDb.prepare('SELECT COUNT(*) AS c FROM site_visits WHERE substr(created_at, 1, 10) = ?').get(todayIso).c;
    const weekVisits = adminDb.prepare('SELECT COUNT(*) AS c FROM site_visits WHERE created_at >= ?').get(weekAgoIso).c;
    const uniqueVisitors = adminDb.prepare('SELECT COUNT(DISTINCT visitor_hash) AS c FROM site_visits').get().c;
    const todayUnique = adminDb.prepare('SELECT COUNT(DISTINCT visitor_hash) AS c FROM site_visits WHERE substr(created_at, 1, 10) = ?').get(todayIso).c;

    const topCountries = adminDb.prepare(`
      SELECT country_code AS countryCode, MAX(country_name) AS countryName,
             COUNT(*) AS visits, COUNT(DISTINCT visitor_hash) AS uniqueVisitors
      FROM site_visits
      WHERE created_at >= ?
      GROUP BY country_code
      ORDER BY visits DESC
      LIMIT 12
    `).all(monthAgoIso);

    const topPages = adminDb.prepare(`
      SELECT path, COUNT(*) AS visits, COUNT(DISTINCT visitor_hash) AS uniqueVisitors
      FROM site_visits
      WHERE created_at >= ?
      GROUP BY path
      ORDER BY visits DESC
      LIMIT 10
    `).all(monthAgoIso);

    const devRows = adminDb.prepare(`
      SELECT device_type AS deviceType, COUNT(*) AS visits
      FROM site_visits
      WHERE created_at >= ?
      GROUP BY device_type
    `).all(monthAgoIso);
    const devices = { mobile: 0, desktop: 0, tablet: 0 };
    for (const r of devRows) {
      if (devices[r.deviceType] !== undefined) devices[r.deviceType] = r.visits;
    }

    const trendRows = adminDb.prepare(`
      SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS visits, COUNT(DISTINCT visitor_hash) AS uniqueVisitors
      FROM site_visits
      WHERE created_at >= ?
      GROUP BY substr(created_at, 1, 10)
      ORDER BY day ASC
    `).all(new Date(now - 13 * 86400000).toISOString());
    const trendMap = new Map(trendRows.map((r) => [r.day, r]));
    const dailyTrend = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 86400000).toISOString().slice(0, 10);
      const hit = trendMap.get(d);
      dailyTrend.push({ day: d, visits: hit?.visits || 0, uniqueVisitors: hit?.uniqueVisitors || 0 });
    }

    const recentVisits = adminDb.prepare(`
      SELECT path, country_code AS countryCode, country_name AS countryName, city, device_type AS deviceType, created_at AS createdAt
      FROM site_visits
      ORDER BY id DESC LIMIT 15
    `).all();

    let customersCount = 0;
    try {
      customersCount = app.locals.eeCustomerDb?.prepare('SELECT COUNT(*) AS c FROM customers').get().c || 0;
    } catch {}

    res.json({
      ok: true,
      totals: { allVisits, todayVisits, weekVisits, uniqueVisitors, todayUnique, customersCount },
      topCountries,
      topPages,
      devices,
      dailyTrend,
      recentVisits
    });
  });

  // ===== Page Routes (Unified or Standalone per Admin Controls) =====
  app.get('/login', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    const sessUser = getSessionUser(req);
    const isPreview = req.query.preview === '1' && sessUser?.role === 'super_admin';
    if (sessUser && !isPreview) {
      return res.redirect(302, '/admin');
    }
    const controls = readFeatureControls();
    if (!isPreview && controls.adminLoginPageEnabled === false) {
      const secrets = readAdminLoginSecrets();
      const suppliedKey = String(req.query.key || '');
      const keyMatch = Boolean(secrets.emergencyKey) && suppliedKey === secrets.emergencyKey;
      if (!keyMatch) {
        return res.status(503).setHeader('Cache-Control', 'no-store').send(buildMaintenanceHtml('بوابة دخول الإدارة مغلقة مؤقتاً من لوحة التحكم.', true));
      }
    }
    if (isPreview || controls.customerAuthEnabled === false || controls.adminLoginStandalone === true) {
      return res.sendFile(path.join(publicDir, 'login.html'));
    }
    res.redirect(302, '/account?next=/admin');
  });

  app.get('/admin', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (!getSessionUser(req)) {
      const controls = readFeatureControls();
      const useStandalone = controls.customerAuthEnabled === false || controls.adminLoginStandalone === true;
      return res.redirect(302, useStandalone ? '/login' : '/account?next=/admin');
    }
    res.sendFile(path.join(publicDir, 'admin.html'));
  });

  // ===== Auth APIs =====
  function getAdminOAuthConfig() {
    let cfg = {};
    try {
      const p = path.join(__dirname, 'config.json');
      if (fs.existsSync(p)) cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {}
    return {
      googleClientId: String(process.env.GOOGLE_CLIENT_ID || cfg.googleClientId || '').trim(),
      googleClientSecret: String(process.env.GOOGLE_CLIENT_SECRET || cfg.googleClientSecret || '').trim()
    };
  }

  function issueAdminSession(req, res, user, methodLabel = 'كلمة المرور') {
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
    if (typeof app.locals.eeEnsureCustomerSessionForAdmin === 'function') {
      try {
        app.locals.eeEnsureCustomerSessionForAdmin(req, res, user);
      } catch {}
    }
    logAudit(req, user, 'auth.login', user.email, `تسجيل دخول ناجح (${methodLabel})`);
  }

  app.get('/api/auth/providers', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getAdminOAuthConfig();
    const controls = readFeatureControls();
    res.json({
      googleEnabled: Boolean(cfg.googleClientId && cfg.googleClientSecret) && controls.adminLoginAllowGoogle,
      passwordEnabled: controls.adminLoginAllowPassword,
      otpEnabled: controls.adminLoginAllowOtp,
      pageEnabled: controls.adminLoginPageEnabled,
      title: controls.adminLoginTitle,
      subtitle: controls.adminLoginSubtitle,
      notice: controls.adminLoginNotice
    });
  });

  app.post('/api/auth/login', verifySameOrigin, loginLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (readFeatureControls().adminLoginAllowPassword === false) {
      return res.status(403).json({ error: 'الدخول بكلمة المرور معطّل حالياً من إعدادات الإدارة.' });
    }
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

    issueAdminSession(req, res, user, 'كلمة المرور');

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

  app.post('/api/auth/request-otp', verifySameOrigin, loginLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (readFeatureControls().adminLoginAllowOtp === false) {
      return res.status(403).json({ error: 'الدخول برمز OTP معطّل حالياً من إعدادات الإدارة.' });
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
    }
    const user = adminDb.prepare('SELECT * FROM admin_users WHERE email = ? AND active = 1').get(email);
    if (!user) {
      logAudit(req, { email, role: 'unknown' }, 'auth.otp_denied', email, 'بريد غير مصرّح له بالإدارة');
      return res.status(403).json({ error: 'هذا البريد غير مصرّح له بالدخول إلى لوحة الإدارة.' });
    }
    const code = String(crypto.randomInt(100000, 999999));
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    adminDb.prepare('UPDATE admin_otps SET used = 1 WHERE email = ? AND used = 0').run(email);
    adminDb.prepare(`
      INSERT INTO admin_otps (id, email, code_hash, attempts, expires_at, used, created_at)
      VALUES (?, ?, ?, 0, ?, 0, ?)
    `).run(crypto.randomUUID(), email, hashToken(code), expiresAt, nowIso);

    const sendMail = app.locals.eeSendCustomerEmail;
    if (typeof sendMail === 'function') {
      try {
        await sendMail({
          to: email,
          subject: 'رمز دخول لوحة الإدارة — EIGHTY EIGHT',
          html: `<div dir="rtl" style="background:#070708;color:#f5f6f8;font-family:Tajawal,Arial,sans-serif;padding:28px;"><div style="max-width:480px;margin:0 auto;background:#0e0e11;border:1px solid rgba(238,188,69,.35);border-radius:14px;padding:24px;"><h2 style="margin:0 0 10px;color:#eebc45;">رمز دخول الإدارة — EIGHTY EIGHT</h2><p style="color:#c9cfd8;font-size:14px;">استخدم الرمز التالي لتسجيل الدخول إلى لوحة التحكم:</p><div style="background:#070708;border:1px solid #eebc45;border-radius:10px;padding:14px;text-align:center;font-size:28px;font-weight:800;letter-spacing:8px;color:#eebc45;direction:ltr;">${code}</div><p style="margin-top:14px;color:#8e95a3;font-size:12px;">صالح لمدة 10 دقائق فقط.</p></div></div>`,
          text: `رمز دخول لوحة إدارة EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق)`
        });
      } catch {
        return res.status(502).json({ error: 'تعذر إرسال رمز التحقق حالياً.' });
      }
    } else {
      console.log(`[admin-otp] To: ${email} | Code: ${code}`);
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/verify-otp', verifySameOrigin, loginLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (readFeatureControls().adminLoginAllowOtp === false) {
      return res.status(403).json({ error: 'الدخول برمز OTP معطّل حالياً من إعدادات الإدارة.' });
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'أدخل البريد الإلكتروني ورمز التحقق المكوّن من 6 أرقام.' });
    }
    const row = adminDb.prepare('SELECT * FROM admin_otps WHERE email = ? AND used = 0 ORDER BY created_at DESC LIMIT 1').get(email);
    if (!row || row.expires_at <= new Date().toISOString() || row.attempts >= 5) {
      return res.status(400).json({ error: 'رمز التحقق منتهي أو غير صالح، اطلب رمزاً جديداً.' });
    }
    const a = Buffer.from(row.code_hash, 'hex');
    const b = Buffer.from(hashToken(code), 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      adminDb.prepare('UPDATE admin_otps SET attempts = attempts + 1 WHERE id = ?').run(row.id);
      return res.status(401).json({ error: 'رمز التحقق غير صحيح.' });
    }
    adminDb.prepare('UPDATE admin_otps SET used = 1 WHERE id = ?').run(row.id);
    const user = adminDb.prepare('SELECT * FROM admin_users WHERE email = ? AND active = 1').get(email);
    if (!user) return res.status(403).json({ error: 'هذا البريد غير مصرّح له بالدخول إلى لوحة الإدارة.' });

    issueAdminSession(req, res, user, 'OTP');
    res.json({ ok: true });
  });

  const ADMIN_OAUTH_COOKIE = 'ee_admin_oauth_state';
  const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  app.get('/api/auth/google', (req, res) => {
    if (readFeatureControls().adminLoginAllowGoogle === false) {
      return res.redirect('/login?error=method_disabled');
    }
    const cfg = getAdminOAuthConfig();
    if (!cfg.googleClientId || !cfg.googleClientSecret) {
      return res.redirect('/login?error=google_not_configured');
    }
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const redirectUri = `${proto}://${req.headers.host}/api/auth/google/callback`;
    const state = b64u(crypto.randomBytes(24));
    const verifier = b64u(crypto.randomBytes(32));
    const challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
    const payload = JSON.stringify({ state, verifier, redirectUri, exp: Date.now() + 10 * 60 * 1000 });
    const sig = hashToken(payload + cfg.googleClientSecret);
    res.setHeader('Set-Cookie', `${ADMIN_OAUTH_COOKIE}=${encodeURIComponent(b64u(Buffer.from(payload)) + '.' + sig)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`);

    const params = new URLSearchParams({
      client_id: cfg.googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account'
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const cfg = getAdminOAuthConfig();
    const cookies = parseCookies(req.headers.cookie);
    res.setHeader('Set-Cookie', `${ADMIN_OAUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);

    try {
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      const [b64, sig] = String(cookies[ADMIN_OAUTH_COOKIE] || '').split('.');
      if (!code || !state || !b64 || !sig) return res.redirect('/login?error=google_failed');
      const jsonStr = Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
      if (hashToken(jsonStr + cfg.googleClientSecret) !== sig) return res.redirect('/login?error=google_failed');
      const saved = JSON.parse(jsonStr);
      if (saved.state !== state || saved.exp < Date.now()) return res.redirect('/login?error=google_expired');

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: cfg.googleClientId,
          client_secret: cfg.googleClientSecret,
          redirect_uri: saved.redirectUri,
          grant_type: 'authorization_code',
          code_verifier: saved.verifier
        })
      });
      if (!tokenRes.ok) return res.redirect('/login?error=google_failed');
      const tokens = await tokenRes.json();
      const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` }
      });
      if (!infoRes.ok) return res.redirect('/login?error=google_failed');
      const profile = await infoRes.json();
      const email = String(profile.email || '').trim().toLowerCase();
      const user = adminDb.prepare('SELECT * FROM admin_users WHERE email = ? AND active = 1').get(email);
      if (!user) {
        logAudit(req, { email, role: 'unknown' }, 'auth.google_denied', email, 'حساب غير مصرّح له بالإدارة');
        return res.redirect('/login?error=not_admin');
      }
      issueAdminSession(req, res, user, 'Google');
      res.redirect('/admin');
    } catch {
      res.redirect('/login?error=google_failed');
    }
  });

  app.post('/api/auth/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const user = getSessionUser(req);
    if (user?.tokenHash) {
      adminDb.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(user.tokenHash);
    }
    const cust = typeof app.locals.eeGetCustomerSession === 'function' ? app.locals.eeGetCustomerSession(req) : null;
    if (cust?.token_hash && app.locals.eeCustomerDb) {
      try {
        app.locals.eeCustomerDb.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(cust.token_hash);
      } catch {}
    }
    if (user) {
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
        driverRank: req.adminUser.driverRank || '',
        driverRankLabel: req.adminUser.driverRankLabel || '',
        phone: req.adminUser.phone || '',
        assignedCarId: req.adminUser.assignedCarId || '',
        permissions: req.adminUser.permissions
      },
      roles: Object.entries(ROLES).map(([key, v]) => ({ id: key, label: v.label, permissions: v.permissions })),
      driverRanks: Object.entries(DRIVER_RANKS).map(([id, label]) => ({ id, label }))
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

  // ===== Bookings Management & Driver Schedules =====
  const DRIVER_TASK_STATUSES = ['assigned', 'en_route', 'arrived', 'in_progress', 'completed'];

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
          carId: row.car_id || '',
          carName: row.car_name || details.car || '',
          driverId: row.driver_id || '',
          driverName: row.driver_name || '',
          serviceType: row.service_type || 'car',
          pickupDate: row.pickup_date || '',
          pickupTime: row.pickup_time || '',
          pickupLocation: row.pickup_location || '',
          dropoffLocation: row.dropoff_location || '',
          priceUsd: Number(row.price_usd) || 0,
          driverStatus: row.driver_status || 'assigned',
          details
        };
      })
    });
  });

  app.post('/api/admin/bookings', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const b = req.body || {};
    const name = String(b.name || '').trim().slice(0, 120);
    const phone = String(b.phone || '').trim().slice(0, 40);
    if (!name || !phone) {
      return res.status(400).json({ error: 'اسم العميل ورقم الجوال مطلوبان.' });
    }
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const status = ['pending', 'contacted', 'confirmed', 'cancelled'].includes(b.status) ? b.status : 'confirmed';
    const confirmedAt = status === 'confirmed' ? nowIso : null;
    const carId = String(b.carId || '').trim().slice(0, 80);
    const carName = String(b.carName || '').trim().slice(0, 120);
    const driverId = String(b.driverId || '').trim().slice(0, 80);
    let driverName = String(b.driverName || '').trim().slice(0, 120);
    if (driverId && !driverName) {
      const drv = adminDb.prepare('SELECT name FROM admin_users WHERE id = ?').get(driverId);
      driverName = drv?.name || '';
    }
    const serviceType = String(b.serviceType || 'car').trim().slice(0, 40);
    const pickupDate = String(b.pickupDate || '').trim().slice(0, 20);
    const pickupTime = String(b.pickupTime || '').trim().slice(0, 20);
    const pickupLocation = String(b.pickupLocation || '').trim().slice(0, 200);
    const dropoffLocation = String(b.dropoffLocation || '').trim().slice(0, 200);
    const priceUsd = Math.max(0, Number(b.priceUsd) || 0);
    const staffNotes = String(b.staffNotes || '').trim().slice(0, 1000);
    const summaryText = String(b.details || '').trim() ||
      `حجز يدوي من الإدارة\nالسيارة: ${carName || 'غير محدد'}\nالتاريخ والوقت: ${pickupDate || '—'} ${pickupTime || ''}\nالاستلام: ${pickupLocation || '—'}\nالوجهة: ${dropoffLocation || '—'}`;
    const detailsJson = JSON.stringify({
      name,
      phone,
      email: String(b.email || '').trim().slice(0, 160),
      car: carName,
      details: summaryText
    });

    const bdb = getBookingDb();
    bdb.prepare(`
      INSERT INTO booking_requests (
        id, created_at, confirmed_at, details, status, staff_notes,
        car_id, car_name, driver_id, driver_name, service_type,
        pickup_date, pickup_time, pickup_location, dropoff_location, price_usd, driver_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned')
    `).run(
      id, nowIso, confirmedAt, detailsJson, status, staffNotes,
      carId, carName, driverId, driverName, serviceType,
      pickupDate, pickupTime, pickupLocation, dropoffLocation, priceUsd
    );

    logAudit(req, req.adminUser, 'bookings.create', id, `${name} | ${carName || serviceType}`);
    res.json({ ok: true, id });
  });

  app.patch('/api/admin/bookings/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const b = req.body || {};
    const allowed = ['pending', 'contacted', 'confirmed', 'cancelled'];
    if (b.status !== undefined && !allowed.includes(b.status)) {
      return res.status(400).json({ error: 'حالة الحجز غير صالحة.' });
    }
    if (b.driverStatus !== undefined && !DRIVER_TASK_STATUSES.includes(b.driverStatus)) {
      return res.status(400).json({ error: 'حالة السائق غير صالحة.' });
    }

    const bdb = getBookingDb();
    const existing = bdb.prepare('SELECT * FROM booking_requests WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'الحجز غير موجود.' });

    const nextStatus = b.status !== undefined ? b.status : (existing.status || 'pending');
    const nextNotes = b.staffNotes !== undefined ? String(b.staffNotes).slice(0, 1000) : (existing.staff_notes || '');
    const confirmedAt = nextStatus === 'confirmed' ? (existing.confirmed_at || new Date().toISOString()) : existing.confirmed_at;
    const carId = b.carId !== undefined ? String(b.carId).trim().slice(0, 80) : (existing.car_id || '');
    const carName = b.carName !== undefined ? String(b.carName).trim().slice(0, 120) : (existing.car_name || '');
    const driverId = b.driverId !== undefined ? String(b.driverId).trim().slice(0, 80) : (existing.driver_id || '');
    let driverName = b.driverName !== undefined ? String(b.driverName).trim().slice(0, 120) : (existing.driver_name || '');
    if (b.driverId !== undefined && !b.driverId) {
      driverName = '';
    } else if (driverId && b.driverName === undefined) {
      const drv = adminDb.prepare('SELECT name FROM admin_users WHERE id = ?').get(driverId);
      if (drv?.name) driverName = drv.name;
    }
    const serviceType = b.serviceType !== undefined ? String(b.serviceType).trim().slice(0, 40) : (existing.service_type || 'car');
    const pickupDate = b.pickupDate !== undefined ? String(b.pickupDate).trim().slice(0, 20) : (existing.pickup_date || '');
    const pickupTime = b.pickupTime !== undefined ? String(b.pickupTime).trim().slice(0, 20) : (existing.pickup_time || '');
    const pickupLocation = b.pickupLocation !== undefined ? String(b.pickupLocation).trim().slice(0, 200) : (existing.pickup_location || '');
    const dropoffLocation = b.dropoffLocation !== undefined ? String(b.dropoffLocation).trim().slice(0, 200) : (existing.dropoff_location || '');
    const priceUsd = b.priceUsd !== undefined ? Math.max(0, Number(b.priceUsd) || 0) : (Number(existing.price_usd) || 0);
    const driverStatus = b.driverStatus !== undefined ? b.driverStatus : (existing.driver_status || 'assigned');

    bdb.prepare(`
      UPDATE booking_requests
      SET status = ?, staff_notes = ?, confirmed_at = ?, car_id = ?, car_name = ?,
          driver_id = ?, driver_name = ?, service_type = ?, pickup_date = ?, pickup_time = ?,
          pickup_location = ?, dropoff_location = ?, price_usd = ?, driver_status = ?
      WHERE id = ?
    `).run(
      nextStatus, nextNotes, confirmedAt, carId, carName,
      driverId, driverName, serviceType, pickupDate, pickupTime,
      pickupLocation, dropoffLocation, priceUsd, driverStatus, id
    );

    logAudit(req, req.adminUser, 'bookings.update', id, `الحالة: ${nextStatus}${driverName ? ` | السائق: ${driverName}` : ''}`);
    res.json({ ok: true, id, status: nextStatus, staffNotes: nextNotes, driverId, driverName, carId, carName, driverStatus });
  });

  app.get('/api/admin/drivers', requireAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rows = adminDb.prepare(`
      SELECT id, email, name, role, driver_rank, phone, assigned_car_id
      FROM admin_users
      WHERE active = 1 AND (role = 'driver' OR driver_rank != '')
      ORDER BY name ASC
    `).all();
    const bdb = getBookingDb();
    const counts = new Map();
    try {
      const assigned = bdb.prepare("SELECT driver_id, COUNT(*) AS cnt FROM booking_requests WHERE driver_id != '' AND status != 'cancelled' AND driver_status != 'completed' GROUP BY driver_id").all();
      for (const a of assigned) counts.set(a.driver_id, a.cnt);
    } catch {}
    res.json({
      ok: true,
      drivers: rows.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        phone: u.phone || '',
        driverRank: u.driver_rank || 'certified_driver',
        driverRankLabel: DRIVER_RANKS[u.driver_rank] || DRIVER_RANKS.certified_driver,
        assignedCarId: u.assigned_car_id || '',
        activeTasks: counts.get(u.id) || 0
      }))
    });
  });

  app.get('/api/admin/schedules', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasPermission(req.adminUser.role, 'schedules.view') && !hasPermission(req.adminUser.role, 'bookings.view')) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لعرض الجداول والمهام.' });
    }
    const bdb = getBookingDb();
    const isDriver = req.adminUser.role === 'driver';
    const sql = isDriver
      ? `SELECT * FROM booking_requests WHERE driver_id = ? AND status != 'cancelled' ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 200`
      : `SELECT * FROM booking_requests ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 300`;
    const rows = isDriver ? bdb.prepare(sql).all(req.adminUser.id) : bdb.prepare(sql).all();
    const driverRows = adminDb.prepare('SELECT id, driver_rank, phone FROM admin_users').all();
    const drvMap = new Map(driverRows.map((d) => [d.id, d]));

    res.json({
      ok: true,
      tasks: rows.map((row) => {
        let details = {};
        try { details = JSON.parse(row.details); } catch {}
        const drv = drvMap.get(row.driver_id);
        return {
          id: row.id,
          createdAt: row.created_at,
          status: row.status || (row.confirmed_at ? 'confirmed' : 'pending'),
          driverStatus: row.driver_status || 'assigned',
          carId: row.car_id || '',
          carName: row.car_name || details.car || '',
          driverId: row.driver_id || '',
          driverName: row.driver_name || '',
          driverRankLabel: drv?.driver_rank ? (DRIVER_RANKS[drv.driver_rank] || '') : '',
          serviceType: row.service_type || 'car',
          pickupDate: row.pickup_date || '',
          pickupTime: row.pickup_time || '',
          pickupLocation: row.pickup_location || '',
          dropoffLocation: row.dropoff_location || '',
          priceUsd: Number(row.price_usd) || 0,
          staffNotes: row.staff_notes || '',
          customerName: details.name || 'عميل',
          customerPhone: details.phone || '',
          detailsText: details.details || ''
        };
      })
    });
  });

  app.patch('/api/admin/driver-tasks/:id', verifySameOrigin, requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasPermission(req.adminUser.role, 'driver.tasks') && !hasPermission(req.adminUser.role, 'bookings.manage')) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لتحديث حالة المهمة.' });
    }
    const id = String(req.params.id || '').trim();
    const driverStatus = String(req.body?.driverStatus || '').trim();
    if (!DRIVER_TASK_STATUSES.includes(driverStatus)) {
      return res.status(400).json({ error: 'حالة المهمة غير صالحة.' });
    }
    const bdb = getBookingDb();
    const existing = bdb.prepare('SELECT * FROM booking_requests WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'المهمة غير موجودة.' });
    if (req.adminUser.role === 'driver' && existing.driver_id !== req.adminUser.id) {
      return res.status(403).json({ error: 'هذه المهمة غير مسندة إلى حسابك.' });
    }
    let nextNotes = existing.staff_notes || '';
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (note) {
      const stamp = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      nextNotes = `${nextNotes ? nextNotes + '\n' : ''}[${req.adminUser.name} ${stamp}]: ${note}`.slice(-1000);
    }
    bdb.prepare('UPDATE booking_requests SET driver_status = ?, staff_notes = ? WHERE id = ?')
      .run(driverStatus, nextNotes, id);
    logAudit(req, req.adminUser, 'driver.task_update', id, `حالة المهمة: ${driverStatus}`);
    res.json({ ok: true, id, driverStatus, staffNotes: nextNotes });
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
    const users = adminDb.prepare('SELECT id, email, name, role, driver_rank, phone, assigned_car_id, active, created_at, last_login_at FROM admin_users ORDER BY created_at DESC').all();
    res.json({
      ok: true,
      users: users.map((u) => ({
        ...u,
        roleLabel: ROLES[u.role]?.label || u.role,
        driverRank: u.driver_rank || '',
        driverRankLabel: DRIVER_RANKS[u.driver_rank] || '',
        phone: u.phone || '',
        assignedCarId: u.assigned_car_id || ''
      })),
      roles: Object.entries(ROLES).map(([id, def]) => ({ id, label: def.label, permissions: def.permissions })),
      driverRanks: Object.entries(DRIVER_RANKS).map(([id, label]) => ({ id, label }))
    });
  });

  app.post('/api/admin/users', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'booking_agent');
    const driverRank = role === 'driver'
      ? (DRIVER_RANKS[req.body?.driverRank] ? String(req.body.driverRank) : 'certified_driver')
      : (DRIVER_RANKS[req.body?.driverRank] ? String(req.body.driverRank) : '');
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const assignedCarId = String(req.body?.assignedCarId || '').trim().slice(0, 80);
    if (!email || !email.includes('@') || !name || password.length < 8 || !ROLES[role]) {
      return res.status(400).json({ error: 'تحقق من البريد الإلكتروني والاسم والرتبة وكلمة المرور (8 أحرف على الأقل).' });
    }
    const exists = adminDb.prepare('SELECT id FROM admin_users WHERE email = ?').get(email);
    if (exists) return res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً.' });

    const id = crypto.randomUUID();
    adminDb.prepare(`
      INSERT INTO admin_users (id, email, name, password_hash, role, driver_rank, phone, assigned_car_id, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, email, name, hashPassword(password), role, driverRank, phone, assignedCarId, new Date().toISOString());

    logAudit(req, req.adminUser, 'users.create', email, `رتبة: ${role}${driverRank ? ` | رتبة سائق: ${driverRank}` : ''}`);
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
    const nextDriverRank = req.body?.driverRank !== undefined
      ? (DRIVER_RANKS[req.body.driverRank] ? String(req.body.driverRank) : (nextRole === 'driver' ? 'certified_driver' : ''))
      : (nextRole === 'driver' ? (target.driver_rank || 'certified_driver') : (target.driver_rank || ''));
    const nextPhone = req.body?.phone !== undefined ? String(req.body.phone).trim().slice(0, 32) : (target.phone || '');
    const nextCarId = req.body?.assignedCarId !== undefined ? String(req.body.assignedCarId).trim().slice(0, 80) : (target.assigned_car_id || '');
    if (!ROLES[nextRole]) return res.status(400).json({ error: 'الرتبة غير صالحة.' });
    if (id === req.adminUser.id && (!nextActive || nextRole !== 'super_admin')) {
      return res.status(400).json({ error: 'لا يمكنك تعطيل حسابك أو تخفيض رتبتك بنفسك.' });
    }

    adminDb.prepare('UPDATE admin_users SET name = ?, role = ?, driver_rank = ?, phone = ?, assigned_car_id = ?, active = ? WHERE id = ?')
      .run(nextName, nextRole, nextDriverRank, nextPhone, nextCarId, nextActive, id);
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

  // ===== Inbound & Outbound Email Inbox (@88eg.xyz) =====
  app.get('/api/admin/inbox', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.json({ ok: true, emails: [], sentEmails: [] });
    const emails = cdb.prepare('SELECT * FROM inbound_emails ORDER BY created_at DESC LIMIT 150').all();
    const sentEmails = cdb.prepare('SELECT * FROM sent_emails ORDER BY created_at DESC LIMIT 150').all();
    res.json({ ok: true, emails, sentEmails });
  });

  app.post('/api/admin/inbox/send', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    const sendMail = app.locals.eeSendCustomerEmail;
    if (!cdb || !sendMail) return res.status(503).json({ error: 'نظام البريد غير متاح حالياً.' });

    const fromName = String(req.body?.fromName || 'EIGHTY EIGHT').replace(/[<>]/g, '').trim().slice(0, 80) || 'EIGHTY EIGHT';
    const rawPrefix = String(req.body?.fromPrefix || 'info').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!rawPrefix) return res.status(400).json({ error: 'بادئة بريد المرسل غير صالحة.' });
    const fromEmail = `${rawPrefix}@88eg.xyz`;
    const fromHeader = `${fromName} <${fromEmail}>`;

    const toEmail = String(req.body?.to || '').trim().toLowerCase();
    const subject = String(req.body?.subject || '').trim().slice(0, 220);
    const bodyText = String(req.body?.bodyText || '').trim().slice(0, 8000);
    const ctaLabel = String(req.body?.ctaLabel || '').trim().slice(0, 60);
    const ctaUrl = String(req.body?.ctaUrl || '').trim().slice(0, 300);
    const useTemplate = req.body?.useTemplate !== false;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail) || !subject || !bodyText) {
      return res.status(400).json({ error: 'يرجى إدخال بريد المستلم والموضوع ونص الرسالة.' });
    }

    const escHtml = (s) => String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const safeBodyHtml = escHtml(bodyText).replace(/\n/g, '<br>');
    const safeCta = ctaLabel && /^https?:\/\//i.test(ctaUrl)
      ? `<div style="margin-top:22px;"><a href="${escHtml(ctaUrl)}" style="display:inline-block;background:linear-gradient(135deg,#ffd36a,#eebc45);color:#171003;text-decoration:none;font-weight:800;padding:12px 22px;border-radius:10px;font-size:14px;">${escHtml(ctaLabel)}</a></div>`
      : '';

    const html = useTemplate
      ? `<div dir="rtl" style="background:#070708;color:#f5f6f8;font-family:Tajawal,Arial,sans-serif;padding:32px 20px;">
          <div style="max-width:560px;margin:0 auto;background:#0e0e11;border:1px solid rgba(238,188,69,.38);border-radius:14px;padding:28px;">
            <div style="font-size:17px;font-weight:800;color:#eebc45;letter-spacing:.04em;margin-bottom:14px;">${escHtml(fromName)}</div>
            <h2 style="margin:0 0 14px;font-size:20px;color:#ffffff;">${escHtml(subject)}</h2>
            <div style="color:#d2d7e0;font-size:14.5px;line-height:1.85;">${safeBodyHtml}</div>
            ${safeCta}
            <hr style="border:0;border-top:1px solid rgba(255,255,255,.08);margin:24px 0 14px;">
            <div style="font-size:12px;color:#8e95a3;">EIGHTY EIGHT · القاهرة، مصر · <span dir="ltr">${escHtml(fromEmail)}</span></div>
          </div>
        </div>`
      : `<div dir="rtl" style="font-family:Tajawal,Arial,sans-serif;font-size:14.5px;line-height:1.8;">${safeBodyHtml}${safeCta}</div>`;

    try {
      const result = await sendMail({
        from: fromHeader,
        to: toEmail,
        subject,
        html,
        text: ctaLabel && ctaUrl ? `${bodyText}\n\n${ctaLabel}: ${ctaUrl}` : bodyText
      });

      const id = crypto.randomUUID();
      cdb.prepare(`
        INSERT INTO sent_emails (id, from_email, to_email, subject, body_text, provider, provider_id, status, sent_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)
      `).run(id, fromEmail, toEmail, subject, bodyText, result.provider || '', result.id || '', req.adminUser.email, new Date().toISOString());

      logAudit(req, req.adminUser, 'inbox.send', toEmail, `${fromEmail} | ${subject}`);
      res.json({ ok: true, id, provider: result.provider, providerId: result.id || '' });
    } catch (err) {
      res.status(502).json({ error: err.message || 'تعذر إرسال الرسالة عبر مزود البريد.' });
    }
  });

  app.patch('/api/admin/inbox/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Inbox unavailable' });
    const status = ['unread', 'read', 'replied'].includes(req.body?.status) ? req.body.status : 'read';
    cdb.prepare('UPDATE inbound_emails SET status = ? WHERE id = ?').run(status, String(req.params.id || ''));
    res.json({ ok: true });
  });

  app.post('/api/admin/inbox/:id/reply', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    const sendMail = app.locals.eeSendCustomerEmail;
    if (!cdb || !sendMail) return res.status(503).json({ error: 'Mail sender unavailable' });
    const row = cdb.prepare('SELECT * FROM inbound_emails WHERE id = ?').get(String(req.params.id || ''));
    if (!row) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
    const replyText = String(req.body?.replyText || '').trim();
    if (!replyText) return res.status(400).json({ error: 'نص الرد مطلوب.' });

    try {
      await sendMail({
        to: row.from_email,
        subject: `Re: ${row.subject || 'EIGHTY EIGHT'}`,
        html: `<div dir="rtl" style="font-family:Tajawal,Arial,sans-serif;line-height:1.8;">${replyText.replace(/\n/g, '<br>')}</div>`,
        text: replyText
      });
      cdb.prepare('UPDATE inbound_emails SET status = ?, reply_note = ? WHERE id = ?')
        .run('replied', replyText.slice(0, 1000), row.id);
      logAudit(req, req.adminUser, 'inbox.reply', row.from_email, row.subject);
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({ error: 'تعذر إرسال الرد عبر مزود البريد.' });
    }
  });
};
