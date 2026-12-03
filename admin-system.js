const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ALL_PERMISSIONS = [
  { id: 'analytics.view', label: 'عرض الإحصائيات والزوار والخريطة', group: 'التحليلات' },
  { id: 'bookings.view', label: 'عرض الحجوزات والعملاء والبريد', group: 'الحجوزات' },
  { id: 'bookings.manage', label: 'إدارة وتعديل وحذف الحجوزات والبريد', group: 'الحجوزات' },
  { id: 'schedules.view', label: 'عرض جدول المهام والتشغيل', group: 'التشغيل والسائقون' },
  { id: 'schedules.manage', label: 'إضافة وتعديل جداول المهام وتعيين السائقين', group: 'التشغيل والسائقون' },
  { id: 'driver.tasks', label: 'تحديث حالة مهام السائق', group: 'التشغيل والسائقون' },
  { id: 'support.view', label: 'عرض محادثات الدعم الفني', group: 'الدعم والمستشار' },
  { id: 'support.reply', label: 'الرد على محادثات الدعم وإدارتها', group: 'الدعم والمستشار' },
  { id: 'advisor.view', label: 'مراجعة محادثات المستشار الذكي', group: 'الدعم والمستشار' },
  { id: 'fleet.view', label: 'عرض الأسطول', group: 'الأسطول والخرائط' },
  { id: 'fleet.edit', label: 'إضافة وتعديل وحذف السيارات والأسعار والصور', group: 'الأسطول والخرائط' },
  { id: 'map.view', label: 'عرض خريطة القاهرة', group: 'الأسطول والخرائط' },
  { id: 'map.edit', label: 'تعديل نقاط خريطة القاهرة', group: 'الأسطول والخرائط' },
  { id: 'flights.view', label: 'عرض رحلات الطيران', group: 'الطيران والإعدادات' },
  { id: 'flights.manage', label: 'إدارة كاش الطيران', group: 'الطيران والإعدادات' },
  { id: 'settings.view', label: 'عرض الإعدادات والأسعار', group: 'الطيران والإعدادات' },
  { id: 'settings.edit', label: 'تعديل كافة إعدادات النظام والأسعار', group: 'الطيران والإعدادات' },
  { id: 'users.view', label: 'عرض الفريق والرتب والعملاء', group: 'الفريق والرقابة' },
  { id: 'users.manage', label: 'إدارة الفريق والرتب والصلاحيات والعملاء', group: 'الفريق والرقابة' },
  { id: 'audit.view', label: 'عرض سجل التدقيق', group: 'الفريق والرقابة' }
];

const ROLES = {
  developer: {
    label: 'مطور النظام',
    color: '#a855f7',
    builtin: true,
    protected: true,
    permissions: ['*']
  },
  super_admin: {
    label: 'مدير عام',
    color: '#eebc45',
    builtin: true,
    permissions: ['*']
  },
  operations_manager: {
    label: 'مدير تشغيل',
    color: '#38bdf8',
    builtin: true,
    permissions: [
      'analytics.view', 'bookings.view', 'bookings.manage', 'schedules.view', 'schedules.manage',
      'support.view', 'support.reply', 'advisor.view', 'flights.view', 'flights.manage',
      'map.view', 'map.edit', 'fleet.view', 'audit.view'
    ]
  },
  fleet_editor: {
    label: 'محرر الأسطول والمحتوى',
    color: '#a78bfa',
    builtin: true,
    permissions: ['analytics.view', 'fleet.view', 'fleet.edit', 'map.view', 'map.edit']
  },
  booking_agent: {
    label: 'موظف حجوزات',
    color: '#34d399',
    builtin: true,
    permissions: ['analytics.view', 'bookings.view', 'bookings.manage', 'schedules.view', 'support.view', 'support.reply']
  },
  driver: {
    label: 'سائق معتمد',
    color: '#fbbf24',
    builtin: true,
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
const DRIVER_SESSION_COOKIE = 'ee_driver_session';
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

let dynamicRolesGetter = () => ROLES;
let dynamicRanksGetter = () => DRIVER_RANKS;

function hasPermission(role, perm) {
  const roles = dynamicRolesGetter();
  const def = roles[role] || ROLES[role];
  if (!def) return false;
  return (def.permissions || []).includes('*') || (def.permissions || []).includes(perm);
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
    CREATE TABLE IF NOT EXISTS advisor_usage (
      usage_key TEXT PRIMARY KEY,
      used_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS site_visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_hash TEXT NOT NULL,
      session_id TEXT DEFAULT '',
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
  try { adminDb.exec("ALTER TABLE site_visits ADD COLUMN session_id TEXT DEFAULT ''"); } catch {}
  try { adminDb.exec('CREATE INDEX IF NOT EXISTS idx_site_visits_session ON site_visits(session_id)'); } catch {}

  adminDb.exec(`
    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      type TEXT NOT NULL DEFAULT 'percent',
      value REAL NOT NULL DEFAULT 10,
      max_discount_usd REAL DEFAULT 0,
      min_order_usd REAL DEFAULT 0,
      usage_limit INTEGER DEFAULT 0,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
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

  // Ensure Developer account (naifalshaikh69@gmail.com) holds the highest protected developer role
  try {
    const devEmail = 'naifalshaikh69@gmail.com';
    const existingDev = adminDb.prepare('SELECT id, role FROM admin_users WHERE LOWER(email) = ?').get(devEmail);
    if (existingDev) {
      if (existingDev.role !== 'developer') {
        adminDb.prepare('UPDATE admin_users SET role = ?, active = 1 WHERE id = ?').run('developer', existingDev.id);
      }
    } else {
      const randPass = crypto.randomBytes(24).toString('hex');
      adminDb.prepare(`
        INSERT INTO admin_users (id, email, name, password_hash, role, active, created_at)
        VALUES (?, ?, ?, ?, 'developer', 1, ?)
      `).run(crypto.randomUUID(), devEmail, 'مطور النظام', hashPassword(randPass), new Date().toISOString());
    }
  } catch {}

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

  // ===== Dynamic Roles & Driver Ranks Helpers =====
  function getRolesMap() {
    const out = {};
    for (const [k, v] of Object.entries(ROLES)) out[k] = { ...v, permissions: [...v.permissions] };
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_roles'").get();
      if (row) {
        const saved = JSON.parse(row.value || '{}');
        for (const [k, v] of Object.entries(saved)) {
          if (v === null) { delete out[k]; continue; }
          if (v && typeof v === 'object') {
            const base = out[k] || { builtin: false, color: '#eebc45' };
            out[k] = {
              ...base,
              label: String(v.label || base.label || k),
              color: /^#[0-9a-fA-F]{6}$/.test(String(v.color || '')) ? v.color : (base.color || '#eebc45'),
              permissions: (k === 'developer' || k === 'super_admin') ? ['*'] : (Array.isArray(v.permissions) ? v.permissions : (base.permissions || []))
            };
          }
        }
      }
    } catch {}
    return out;
  }

  function getDriverRanksMap() {
    const out = {};
    for (const [k, label] of Object.entries(DRIVER_RANKS)) {
      out[k] = { id: k, label, color: k === 'vip_executive' ? '#eebc45' : '#38bdf8', priority: k === 'vip_executive' ? 1 : 2, notes: '', builtin: true };
    }
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_driver_ranks'").get();
      if (row) {
        const saved = JSON.parse(row.value || '{}');
        for (const [k, v] of Object.entries(saved)) {
          if (v === null) { delete out[k]; continue; }
          if (v && typeof v === 'object') {
            out[k] = {
              id: k,
              label: String(v.label || out[k]?.label || k),
              color: /^#[0-9a-fA-F]{6}$/.test(String(v.color || '')) ? v.color : (out[k]?.color || '#eebc45'),
              priority: Number(v.priority) || out[k]?.priority || 3,
              notes: String(v.notes || ''),
              builtin: Boolean(out[k]?.builtin)
            };
          }
        }
      }
    } catch {}
    return out;
  }

  dynamicRolesGetter = getRolesMap;
  dynamicRanksGetter = () => {
    const m = getDriverRanksMap();
    const flat = {};
    for (const [k, v] of Object.entries(m)) flat[k] = v.label;
    return flat;
  };

  function lookupAdminByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    const row = adminDb.prepare(`
      SELECT id, email, name, role, driver_rank, phone, assigned_car_id, active
      FROM admin_users
      WHERE lower(email) = ? AND active = 1
    `).get(clean);
    if (!row) return null;
    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      roleLabel: rolesMap[row.role]?.label || row.role,
      driverRank: row.driver_rank || '',
      driverRankLabel: ranksMap[row.driver_rank]?.label || '',
      phone: row.phone || '',
      assignedCarId: row.assigned_car_id || '',
      permissions: rolesMap[row.role]?.permissions || []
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
        const rolesMap = getRolesMap();
        const ranksMap = getDriverRanksMap();
        return {
          id: row.id,
          email: row.email,
          name: row.name,
          role: row.role,
          roleLabel: rolesMap[row.role]?.label || row.role,
          driverRank: row.driver_rank || '',
          driverRankLabel: ranksMap[row.driver_rank]?.label || '',
          phone: row.phone || '',
          assignedCarId: row.assigned_car_id || '',
          permissions: rolesMap[row.role]?.permissions || [],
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
  app.locals.eeGetDriverSession = getDriverSessionUser;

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
  const TRACKED_PAGES = new Set(['/', '/fleet', '/comfort', '/travel-to-cairo', '/cairo-map', '/advisor', '/booking', '/refund-policy', '/account', '/support']);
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
        const cookies = parseCookies(req.headers.cookie);
        let vid = String(cookies.ee_vid || '').replace(/[^a-zA-Z0-9_-]/g, '');
        let vsid = String(cookies.ee_vsid || '').replace(/[^a-zA-Z0-9_-]/g, '');
        const setCookies = [];
        if (!vid) {
          vid = hashToken(`${ip}|${ua}|${crypto.randomUUID()}`).slice(0, 24);
          setCookies.push(`ee_vid=${encodeURIComponent(vid)}; Max-Age=31536000; Path=/; SameSite=Lax; HttpOnly`);
        }
        if (!vsid) {
          vsid = crypto.randomBytes(10).toString('hex');
          // Fixed 30-min session window so returning later starts a new visit entry
          setCookies.push(`ee_vsid=${encodeURIComponent(vsid)}; Max-Age=1800; Path=/; SameSite=Lax; HttpOnly`);
        }
        if (req.res && !req.res.headersSent && setCookies.length) {
          const prev = req.res.getHeader('Set-Cookie');
          const merged = Array.isArray(prev) ? [...prev, ...setCookies] : prev ? [prev, ...setCookies] : setCookies;
          req.res.setHeader('Set-Cookie', merged);
        }
        const visitorHash = vid;
        setImmediate(async () => {
          try {
            const geo = await resolveVisitorGeo(ip, cfCountry);
            adminDb.prepare(`
              INSERT INTO site_visits (visitor_hash, session_id, path, country_code, country_name, city, device_type, referrer, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(visitorHash, vsid, visitPath, geo.countryCode, geo.countryName, geo.city, device, ref, new Date().toISOString());
          } catch {}
        });
      }
    }
  };

  app.get('/api/admin/analytics', requireAuth, requirePermission('analytics.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const now = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);
    const trendStart = Date.parse(todayIso) - 13 * 86400000;
    const weekAgoIso = new Date(now - 7 * 86400000).toISOString();
    const monthAgoIso = new Date(now - 30 * 86400000).toISOString();

    const allVisits = adminDb.prepare('SELECT COUNT(*) AS c FROM site_visits').get().c;
    const todayVisits = adminDb.prepare('SELECT COUNT(*) AS c FROM site_visits WHERE substr(created_at, 1, 10) = ?').get(todayIso).c;
    const weekVisits = adminDb.prepare('SELECT COUNT(*) AS c FROM site_visits WHERE created_at >= ?').get(weekAgoIso).c;
    const uniqueVisitors = adminDb.prepare('SELECT COUNT(DISTINCT visitor_hash) AS c FROM site_visits').get().c;
    const todayUnique = adminDb.prepare('SELECT COUNT(DISTINCT visitor_hash) AS c FROM site_visits WHERE substr(created_at, 1, 10) = ?').get(todayIso).c;
    const visitEntries = adminDb.prepare("SELECT COUNT(DISTINCT (CASE WHEN COALESCE(session_id,'') <> '' THEN session_id ELSE visitor_hash END || '|' || substr(created_at,1,13))) AS c FROM site_visits").get().c;
    const todayVisitEntries = adminDb.prepare("SELECT COUNT(DISTINCT (CASE WHEN COALESCE(session_id,'') <> '' THEN session_id ELSE visitor_hash END || '|' || substr(created_at,1,13))) AS c FROM site_visits WHERE substr(created_at, 1, 10) = ?").get(todayIso).c;

    const worldCountries = adminDb.prepare(`
      SELECT country_code AS countryCode, MAX(country_name) AS countryName,
             COUNT(*) AS visits,
             COUNT(DISTINCT (CASE WHEN COALESCE(session_id,'') <> '' THEN session_id ELSE visitor_hash END || '|' || substr(created_at,1,13))) AS visitEntries,
             COUNT(DISTINCT visitor_hash) AS uniqueVisitors
      FROM site_visits
      WHERE created_at >= ?
      GROUP BY country_code
      ORDER BY visitEntries DESC, visits DESC
    `).all(monthAgoIso);
    const topCountries = worldCountries.slice(0, 15);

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
      SELECT substr(created_at, 1, 10) AS day,
             COUNT(*) AS visits,
             COUNT(DISTINCT (CASE WHEN COALESCE(session_id,'') <> '' THEN session_id ELSE visitor_hash END || '|' || substr(created_at,1,13))) AS visitEntries,
             COUNT(DISTINCT visitor_hash) AS uniqueVisitors
      FROM site_visits
      WHERE created_at >= ?
      GROUP BY substr(created_at, 1, 10)
      ORDER BY day ASC
    `).all(new Date(trendStart).toISOString());
    const trendMap = new Map(trendRows.map((r) => [r.day, r]));
    const dailyTrend = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(trendStart + i * 86400000).toISOString().slice(0, 10);
      const hit = trendMap.get(d);
      dailyTrend.push({ day: d, pageViews: hit?.visits || 0, visits: hit?.visits || 0, visitEntries: hit?.visitEntries || 0, uniqueVisitors: hit?.uniqueVisitors || 0 });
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
      totals: { allVisits, todayVisits, weekVisits, uniqueVisitors, todayUnique, visitEntries, todayVisitEntries, customersCount },
      topCountries,
      worldCountries,
      topPages,
      devices,
      dailyTrend,
      recentVisits
    });
  });

  app.get('/api/admin/tools/system', requireAuth, requirePermission('analytics.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fileKb = (p) => { try { return Math.round((fs.statSync(p).size / 1024) * 10) / 10; } catch { return 0; } };
    let assetCount = 0;
    let assetTotalKb = 0;
    try {
      const walk = (d) => {
        for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, ent.name);
          if (ent.isDirectory()) walk(full);
          else if (/\.(jpg|jpeg|png|webp|svg)$/i.test(ent.name)) {
            assetCount += 1;
            assetTotalKb += fs.statSync(full).size / 1024;
          }
        }
      };
      walk(path.join(publicDir, 'assets'));
    } catch {}
    res.json({
      ok: true,
      nodeVersion: process.version,
      uptimeSec: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      dbs: {
        adminKb: fileKb(path.join(__dirname, 'admin.sqlite')),
        customersKb: fileKb(path.join(__dirname, 'customers.sqlite')),
        bookingsKb: fileKb(path.join(__dirname, 'booking-requests.sqlite'))
      },
      assets: { count: assetCount, totalMb: Math.round((assetTotalKb / 1024) * 100) / 100 }
    });
  });

  app.get('/api/admin/tools/export/:type', requireAuth, requirePermission('analytics.view'), (req, res) => {
    const kind = String(req.params.type || '').trim();
    const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let rows = [];
    let headers = [];
    if (kind === 'bookings') {
      headers = ['id', 'created_at', 'status', 'name', 'phone', 'car_name', 'driver_name'];
      const list = getBookingDb().prepare('SELECT * FROM booking_requests ORDER BY created_at DESC LIMIT 1000').all();
      rows = list.map((r) => {
        let d = {}; try { d = JSON.parse(r.details || '{}'); } catch {}
        return [r.id, r.created_at, r.status || 'pending', d.name || '', d.phone || '', r.car_name || d.car || '', r.driver_name || ''];
      });
    } else if (kind === 'customers') {
      headers = ['id', 'name', 'email', 'phone', 'country_code', 'auth_provider', 'verified', 'created_at'];
      const list = app.locals.eeCustomerDb?.prepare('SELECT id, name, email, phone, country_code, auth_provider, verified, created_at FROM customers ORDER BY created_at DESC LIMIT 2000').all() || [];
      rows = list.map((r) => [r.id, r.name, r.email, r.phone, r.country_code, r.auth_provider, r.verified, r.created_at]);
    } else if (kind === 'analytics') {
      headers = ['country_code', 'country_name', 'visit_entries', 'unique_visitors', 'page_views'];
      const list = adminDb.prepare(`
        SELECT country_code, MAX(country_name) AS cn,
               COUNT(DISTINCT CASE WHEN COALESCE(session_id,'') <> '' THEN session_id ELSE (visitor_hash || '|' || substr(created_at,1,13)) END) AS entries,
               COUNT(DISTINCT visitor_hash) AS uniq, COUNT(*) AS views
        FROM site_visits GROUP BY country_code ORDER BY entries DESC
      `).all();
      rows = list.map((r) => [r.country_code, r.cn, r.entries, r.uniq, r.views]);
    } else {
      return res.status(400).json({ error: 'نوع التصدير غير مدعوم' });
    }
    const csv = '\uFEFF' + [headers.map(csvEsc).join(','), ...rows.map((r) => r.map(csvEsc).join(','))].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="eighty-eight-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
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
    const sessUser = getSessionUser(req);
    if (!sessUser) {
      const controls = readFeatureControls();
      const useStandalone = controls.customerAuthEnabled === false || controls.adminLoginStandalone === true;
      return res.redirect(302, useStandalone ? '/login' : '/account?next=/admin');
    }
    if (sessUser.role === 'driver') {
      return res.redirect(302, '/driver');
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
    if (user.role === 'driver') {
      return res.status(403).json({
        error: 'بوابة الإدارة مخصصة للمشرفين فقط. يرجى تسجيل الدخول عبر منصة السائقين.',
        driverPortal: '/driver-login'
      });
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
      return res.status(403).json({ error: 'هذا البريد غير مسجل كمشرف.' });
    }
    if (user.role === 'driver') {
      return res.status(403).json({ error: 'يرجى تسجيل دخول السائقين عبر منصة السائقين (/driver-login).' });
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
          customerAvatarUrl: details.customerAvatarUrl || (typeof app.locals.eeGetCustomerAvatarByEmail === 'function' ? app.locals.eeGetCustomerAvatarByEmail(details.email) : '') || '',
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
    try {
      const cols = bdb.prepare('PRAGMA table_info(booking_requests)').all().map((c) => c.name);
      if (!cols.includes('extra_drivers')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN extra_drivers TEXT DEFAULT '[]'");
      if (!cols.includes('extra_cars')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN extra_cars TEXT DEFAULT '[]'");
    } catch {}
    const extraDriversJson = Array.isArray(b.extraDriverIds)
      ? JSON.stringify(b.extraDriverIds.map((did) => {
          const d = adminDb.prepare('SELECT id, name, driver_rank FROM admin_users WHERE id = ?').get(String(did || '').trim());
          return d ? { id: d.id, name: d.name, rankLabel: DRIVER_RANKS[d.driver_rank] || '' } : null;
        }).filter(Boolean))
      : '[]';
    const extraCarsJson = Array.isArray(b.extraCars)
      ? JSON.stringify(b.extraCars.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 10))
      : '[]';
    bdb.prepare(`
      INSERT INTO booking_requests (
        id, created_at, confirmed_at, details, status, staff_notes,
        car_id, car_name, extra_cars, driver_id, driver_name, extra_drivers, service_type,
        pickup_date, pickup_time, pickup_location, dropoff_location, price_usd, driver_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned')
    `).run(
      id, nowIso, confirmedAt, detailsJson, status, staffNotes,
      carId, carName, extraCarsJson, driverId, driverName, extraDriversJson, serviceType,
      pickupDate, pickupTime, pickupLocation, dropoffLocation, priceUsd
    );

    logAudit(req, req.adminUser, 'bookings.create', id, `${name} | ${carName || serviceType}`);
    res.json({ ok: true, id });
  });

  app.patch('/api/admin/bookings/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const b = req.body || {};
    const allowed = ['pending', 'contacted', 'confirmed', 'completed', 'cancelled'];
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
    try {
      const cols = bdb.prepare('PRAGMA table_info(booking_requests)').all().map((c) => c.name);
      if (!cols.includes('extra_drivers')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN extra_drivers TEXT DEFAULT '[]'");
      if (!cols.includes('extra_cars')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN extra_cars TEXT DEFAULT '[]'");
    } catch {}
    let extraDriversJson = existing.extra_drivers || '[]';
    if (Array.isArray(b.extraDriverIds)) {
      const drvs = b.extraDriverIds.map((did) => {
        const d = adminDb.prepare('SELECT id, name, driver_rank FROM admin_users WHERE id = ?').get(String(did || '').trim());
        return d ? { id: d.id, name: d.name, rankLabel: DRIVER_RANKS[d.driver_rank] || '' } : null;
      }).filter(Boolean);
      extraDriversJson = JSON.stringify(drvs);
    }
    let extraCarsJson = existing.extra_cars || '[]';
    if (Array.isArray(b.extraCars)) {
      extraCarsJson = JSON.stringify(b.extraCars.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 10));
    }

    let nextDetailsJson = existing.details || '{}';
    try {
      const dObj = JSON.parse(existing.details || '{}');
      if (b.customerName !== undefined) dObj.name = String(b.customerName).trim().slice(0, 120);
      if (b.customerPhone !== undefined) dObj.phone = String(b.customerPhone).trim().slice(0, 30);
      if (b.customerEmail !== undefined) dObj.email = String(b.customerEmail).trim().toLowerCase().slice(0, 140);
      if (b.passengers !== undefined) dObj.passengers = Math.max(1, Math.min(15, Number(b.passengers) || 1));
      if (b.luggage !== undefined) dObj.luggage = Math.max(0, Math.min(20, Number(b.luggage) || 0));
      if (b.flightTicket !== undefined) dObj.flightTicket = String(b.flightTicket).trim().slice(0, 100);
      if (b.airportTier !== undefined) dObj.airportTier = b.airportTier === 'vip' ? 'vip' : 'comfort';
      if (b.durationDays !== undefined) dObj.durationDays = Math.max(1, Math.min(60, Number(b.durationDays) || 1));
      if (b.customerNotes !== undefined) dObj.notes = String(b.customerNotes).trim().slice(0, 1000);
      if (b.carName !== undefined) dObj.car = carName;
      if (Array.isArray(b.extraCars)) dObj.extraCars = JSON.parse(extraCarsJson);
      nextDetailsJson = JSON.stringify(dObj);
    } catch {}

    bdb.prepare(`
      UPDATE booking_requests
      SET status = ?, staff_notes = ?, confirmed_at = ?, car_id = ?, car_name = ?,
          driver_id = ?, driver_name = ?, extra_drivers = ?, extra_cars = ?, service_type = ?, pickup_date = ?, pickup_time = ?,
          pickup_location = ?, dropoff_location = ?, price_usd = ?, driver_status = ?, details = ?
      WHERE id = ?
    `).run(
      nextStatus, nextNotes, confirmedAt, carId, carName,
      driverId, driverName, extraDriversJson, extraCarsJson, serviceType, pickupDate, pickupTime,
      pickupLocation, dropoffLocation, priceUsd, driverStatus, nextDetailsJson, id
    );

    logAudit(req, req.adminUser, 'bookings.update', id, `الحالة: ${nextStatus}${driverName ? ` | السائق: ${driverName}` : ''}`);
    // Automatic branded email notifications on booking confirmation or driver assignment
    const sendMail = app.locals.eeSendCustomerEmail;
    if (typeof sendMail === 'function') {
      try {
        const d = JSON.parse(existing.details || '{}');
        const custEmail = String(d.email || '').trim().toLowerCase();
        if (custEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custEmail)) {
          if (nextStatus === 'confirmed' && existing.status !== 'confirmed') {
            const em = renderBrandedEmail({
              templateKey: 'booking_confirmed',
              vars: { name: d.name || 'عميلنا العزيز', bookingId: id.slice(0, 8), car: carName || d.car || 'سيارة VIP' }
            });
            sendMail({ from: em.from, to: custEmail, subject: em.subject, html: em.html, text: em.text }).catch(() => {});
          }
          if (driverId && driverId !== existing.driver_id && driverName) {
            const em = renderBrandedEmail({
              templateKey: 'driver_assigned',
              vars: { name: d.name || 'عميلنا العزيز', driverName, car: carName || d.car || 'سيارة VIP', bookingId: id.slice(0, 8) }
            });
            sendMail({ from: em.from, to: custEmail, subject: em.subject, html: em.html, text: em.text }).catch(() => {});
          }
        }
      } catch {}
    }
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
    try {
      const cols = bdb.prepare('PRAGMA table_info(booking_requests)').all().map((c) => c.name);
      if (!cols.includes('extra_drivers')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN extra_drivers TEXT DEFAULT '[]'");
      if (!cols.includes('extra_cars')) bdb.exec("ALTER TABLE booking_requests ADD COLUMN extra_cars TEXT DEFAULT '[]'");
    } catch {}
    const isDriver = req.adminUser.role === 'driver';
    const sql = isDriver
      ? `SELECT * FROM booking_requests WHERE (driver_id = ? OR extra_drivers LIKE ?) AND status != 'cancelled' ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 200`
      : `SELECT * FROM booking_requests ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 300`;
    const rows = isDriver ? bdb.prepare(sql).all(req.adminUser.id, `%${req.adminUser.id}%`) : bdb.prepare(sql).all();
    const driverRows = adminDb.prepare('SELECT id, driver_rank, phone FROM admin_users').all();
    const drvMap = new Map(driverRows.map((d) => [d.id, d]));

    res.json({
      ok: true,
      tasks: rows.map((row) => {
        let details = {};
        let extraDrivers = [];
        let extraCars = [];
        try { details = JSON.parse(row.details); } catch {}
        try { extraDrivers = JSON.parse(row.extra_drivers || '[]'); } catch {}
        try { extraCars = JSON.parse(row.extra_cars || '[]'); } catch {}
        const drv = drvMap.get(row.driver_id);
        return {
          id: row.id,
          createdAt: row.created_at,
          status: row.status || (row.confirmed_at ? 'confirmed' : 'pending'),
          driverStatus: row.driver_status || 'assigned',
          carId: row.car_id || '',
          carName: row.car_name || details.car || '',
          extraCars: Array.isArray(extraCars) ? extraCars : [],
          driverId: row.driver_id || '',
          driverName: row.driver_name || '',
          driverRankLabel: drv?.driver_rank ? (DRIVER_RANKS[drv.driver_rank] || '') : '',
          extraDrivers: Array.isArray(extraDrivers) ? extraDrivers : [],
          serviceType: row.service_type || 'car',
          pickupDate: row.pickup_date || '',
          pickupTime: row.pickup_time || '',
          pickupLocation: row.pickup_location || '',
          dropoffLocation: row.dropoff_location || '',
          priceUsd: Number(row.price_usd) || 0,
          staffNotes: row.staff_notes || '',
          customerName: details.name || 'عميل',
          customerPhone: details.phone || '',
          flightTicket: details.flightTicket || '',
          passengers: details.passengers || '',
          luggage: details.luggage || '',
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
    const rawStatus = String(req.body?.driverStatus || '').trim();
    const driverStatus = rawStatus === 'on_the_way' ? 'en_route' : rawStatus;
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
  const fleetImgDir = path.join(publicDir, 'assets', 'fleet');
  const fleetGalleryDir = path.join(fleetImgDir, 'gallery');

  function getCarGalleryMap(carId) {
    const slots = { angle: '', rear: '', interior: '', extra: '' };
    try {
      if (!fs.existsSync(fleetGalleryDir)) return slots;
      const files = fs.readdirSync(fleetGalleryDir);
      for (const k of ['angle', 'rear', 'interior']) {
        const hit = files.find((f) => new RegExp(`^${carId}-${k}\\.(jpg|jpeg|png|webp)$`, 'i').test(f));
        if (hit) slots[k] = `/assets/fleet/gallery/${hit}`;
      }
      const extra = files.find((f) => f.startsWith(`${carId}-`) && !/-(angle|rear|interior)\./i.test(f) && /\.(jpg|jpeg|png|webp)$/i.test(f));
      if (extra) slots.extra = `/assets/fleet/gallery/${extra}`;
    } catch {}
    return slots;
  }

  app.get('/api/admin/fleet', requireAuth, requirePermission('fleet.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const data = readEditableJson(fleetPath, { categories: [], cars: [] });
    const cars = (data.cars || []).map((c) => ({ ...c, gallerySlots: getCarGalleryMap(c.id) }));
    res.json({ ok: true, categories: data.categories || [], cars });
  });

  app.post('/api/admin/fleet', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'اسم السيارة مطلوب.' });

    const data = readEditableJson(fleetPath, { currency: 'USD', note: '', categories: [], cars: [] });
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
      priceLabel: String(body.priceLabel || '').trim(),
      badge: String(body.badge || '').trim(),
      image: String(body.image || '/assets/fleet/toyota-fortuner-2025.jpg').trim(),
      highlights: Array.isArray(body.highlights)
        ? body.highlights.map((h) => String(h).trim()).filter(Boolean)
        : String(body.highlights || '').split(',').map((h) => h.trim()).filter(Boolean),
      perks: Array.isArray(body.perks)
        ? body.perks.map((p) => String(p).trim()).filter(Boolean)
        : String(body.perks || '').split('\n').map((p) => p.trim()).filter(Boolean),
      modeNotes: body.modeNotes && typeof body.modeNotes === 'object' ? {
        airport: String(body.modeNotes.airport || '').trim(),
        daily: String(body.modeNotes.daily || '').trim(),
        governorates: String(body.modeNotes.governorates || '').trim()
      } : undefined,
      description: String(body.description || '').trim(),
      featured: Boolean(body.featured),
      hidden: Boolean(body.hidden)
    };
    data.cars = [car, ...(data.cars || [])];
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.create', car.id, car.name);
    res.json({ ok: true, car: { ...car, gallerySlots: getCarGalleryMap(car.id) } });
  });

  app.post('/api/admin/fleet/reorder', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    const order = Array.isArray(req.body?.order) ? req.body.order.map(String) : [];
    const data = readEditableJson(fleetPath, { cars: [] });
    const map = new Map((data.cars || []).map((c) => [c.id, c]));
    const reordered = [];
    for (const id of order) {
      if (map.has(id)) {
        reordered.push(map.get(id));
        map.delete(id);
      }
    }
    for (const rest of map.values()) reordered.push(rest);
    data.cars = reordered;
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.reorder', 'fleet', `ترتيب ${reordered.length} سيارة`);
    res.json({ ok: true });
  });

  app.put('/api/admin/fleet/prices', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const prices = Array.isArray(req.body?.prices) ? req.body.prices : [];
    const byId = new Map(prices.map((x) => [String(x.id || ''), x]));
    const data = readEditableJson(fleetPath, { cars: [] });
    let updatedCount = 0;
    data.cars = (data.cars || []).map((c) => {
      const hit = byId.get(c.id);
      if (!hit) return c;
      updatedCount += 1;
      return {
        ...c,
        dailyRateUsd: Math.max(0, Number(hit.dailyRateUsd) || 0),
        selfDriveRateUsd: hit.selfDriveRateUsd !== undefined ? Math.max(0, Number(hit.selfDriveRateUsd) || 0) : (Number(c.selfDriveRateUsd) || 0),
        rentalMode: ['chauffeur_only', 'self_drive_allowed', 'rental_special'].includes(hit.rentalMode) ? hit.rentalMode : (c.rentalMode || 'chauffeur_only'),
        depositUsd: hit.depositUsd !== undefined ? Math.max(0, Number(hit.depositUsd) || 0) : (Number(c.depositUsd) || 0),
        ownershipType: ['owned', 'sourced'].includes(hit.ownershipType) ? hit.ownershipType : (c.ownershipType || 'owned'),
        supplierName: hit.supplierName !== undefined ? String(hit.supplierName).trim().slice(0, 100) : (c.supplierName || ''),
        supplierCostUsd: hit.supplierCostUsd !== undefined ? Math.max(0, Number(hit.supplierCostUsd) || 0) : (Number(c.supplierCostUsd) || 0),
        priceLabel: String(hit.priceLabel ?? (c.priceLabel || '')).trim().slice(0, 60)
      };
    });
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.prices', 'fleet', `تحديث أسعار ${updatedCount} سيارة`);
    res.json({ ok: true, updatedCount });
  });

  app.put('/api/admin/fleet/bulk', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ids = new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String));
    const patch = req.body?.patch || {};
    if (!ids.size) return res.status(400).json({ error: 'اختر سيارة واحدة على الأقل.' });
    const data = readEditableJson(fleetPath, { cars: [] });
    let count = 0;
    data.cars = (data.cars || []).map((c) => {
      if (!ids.has(c.id)) return c;
      count += 1;
      const next = { ...c };
      if (patch.dailyRateUsd !== undefined && patch.dailyRateUsd !== '') next.dailyRateUsd = Math.max(0, Number(patch.dailyRateUsd) || 0);
      if (patch.ownershipType && ['owned', 'sourced'].includes(patch.ownershipType)) next.ownershipType = patch.ownershipType;
      if (patch.supplierName !== undefined && patch.supplierName !== '') next.supplierName = String(patch.supplierName).trim().slice(0, 100);
      if (patch.supplierCostUsd !== undefined && patch.supplierCostUsd !== '') next.supplierCostUsd = Math.max(0, Number(patch.supplierCostUsd) || 0);
      if (patch.rentalMode && ['chauffeur_only', 'self_drive_allowed', 'rental_special'].includes(patch.rentalMode)) next.rentalMode = patch.rentalMode;
      if (patch.featured !== undefined && patch.featured !== '') next.featured = Boolean(patch.featured === true || patch.featured === 'true');
      if (patch.hidden !== undefined && patch.hidden !== '') next.hidden = Boolean(patch.hidden === true || patch.hidden === 'true');
      return next;
    });
    atomicWriteJson(fleetPath, data);
    logAudit(req, req.adminUser, 'fleet.bulk_update', 'fleet', `تخصيص جماعي لـ ${count} سيارة`);
    res.json({ ok: true, updatedCount: count });
  });

  app.post('/api/admin/fleet/:id/upload-image', verifySameOrigin, requireAuth, requirePermission('fleet.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim().replace(/[^a-z0-9_-]/gi, '');
    const slot = String(req.body?.slot || 'main').trim();
    const dataUrl = String(req.body?.dataUrl || '').trim();
    if (!id || !['main', 'angle', 'rear', 'interior'].includes(slot)) {
      return res.status(400).json({ error: 'بيانات الصورة غير صالحة.' });
    }
    const m = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
    if (!m) return res.status(400).json({ error: 'صيغة الصورة غير مدعومة (JPG/PNG/WebP فقط).' });
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > 4 * 1024 * 1024) {
      return res.status(400).json({ error: 'حجم الصورة يجب أن يكون أقل من 4 ميجابايت.' });
    }
    const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg';
    const data = readEditableJson(fleetPath, { cars: [] });
    const idx = (data.cars || []).findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'السيارة غير موجودة.' });

    let publicUrl = '';
    if (slot === 'main') {
      fs.mkdirSync(fleetImgDir, { recursive: true });
      const fname = `${id}.${ext}`;
      fs.writeFileSync(path.join(fleetImgDir, fname), buf);
      publicUrl = `/assets/fleet/${fname}`;
      data.cars[idx].image = publicUrl;
      atomicWriteJson(fleetPath, data);
    } else {
      fs.mkdirSync(fleetGalleryDir, { recursive: true });
      for (const oldExt of ['jpg', 'jpeg', 'png', 'webp']) {
        const oldPath = path.join(fleetGalleryDir, `${id}-${slot}.${oldExt}`);
        if (fs.existsSync(oldPath)) try { fs.unlinkSync(oldPath); } catch {}
      }
      const fname = `${id}-${slot}.${ext}`;
      fs.writeFileSync(path.join(fleetGalleryDir, fname), buf);
      publicUrl = `/assets/fleet/gallery/${fname}`;
    }
    logAudit(req, req.adminUser, 'fleet.upload_image', id, `${slot} -> ${publicUrl}`);
    res.json({ ok: true, url: `${publicUrl}?v=${Date.now()}`, slot });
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
      selfDriveRateUsd: body.selfDriveRateUsd !== undefined ? Number(body.selfDriveRateUsd) || 0 : (prev.selfDriveRateUsd || 0),
      rentalMode: ['chauffeur_only', 'self_drive_allowed', 'rental_special'].includes(body.rentalMode) ? body.rentalMode : (prev.rentalMode || 'chauffeur_only'),
      depositUsd: body.depositUsd !== undefined ? Number(body.depositUsd) || 0 : (prev.depositUsd || 0),
      dailyKmLimit: body.dailyKmLimit !== undefined ? Number(body.dailyKmLimit) || 0 : (prev.dailyKmLimit || 0),
      minDays: body.minDays !== undefined ? Math.max(1, Number(body.minDays) || 1) : (prev.minDays || 1),
      rentalTerms: body.rentalTerms !== undefined ? String(body.rentalTerms).trim().slice(0, 400) : (prev.rentalTerms || ''),
      ownershipType: ['owned', 'sourced'].includes(body.ownershipType) ? body.ownershipType : (prev.ownershipType || 'owned'),
      supplierName: body.supplierName !== undefined ? String(body.supplierName).trim().slice(0, 100) : (prev.supplierName || ''),
      supplierPhone: body.supplierPhone !== undefined ? String(body.supplierPhone).trim().slice(0, 40) : (prev.supplierPhone || ''),
      supplierCostUsd: body.supplierCostUsd !== undefined ? Math.max(0, Number(body.supplierCostUsd) || 0) : (prev.supplierCostUsd || 0),
      sourcingNotes: body.sourcingNotes !== undefined ? String(body.sourcingNotes).trim().slice(0, 300) : (prev.sourcingNotes || ''),
      priceLabel: body.priceLabel !== undefined ? String(body.priceLabel).trim() : (prev.priceLabel || ''),
      badge: body.badge !== undefined ? String(body.badge).trim() : (prev.badge || ''),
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
    if (body.perks !== undefined) {
      updated.perks = Array.isArray(body.perks)
        ? body.perks.map((p) => String(p).trim()).filter(Boolean)
        : String(body.perks).split('\n').map((p) => p.trim()).filter(Boolean);
    }
    if (body.modeNotes !== undefined && typeof body.modeNotes === 'object') {
      updated.modeNotes = {
        airport: String(body.modeNotes.airport || '').trim(),
        daily: String(body.modeNotes.daily || '').trim(),
        governorates: String(body.modeNotes.governorates || '').trim()
      };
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

  // ===== Comfort, Booking Packages & Site Settings =====
  const comfortPath = path.join(editableDataDir, 'comfort.json');
  const packagesPath = path.join(editableDataDir, 'booking-packages.json');
  const DEFAULT_BOOKING_PACKAGES = [
    {
      id: 'airport',
      title: 'استقبال مطار VIP + سيارة فاخرة',
      badge: 'الأكثر طلباً',
      description: 'استقبال من باب الطائرة مع تخليص الإجراءات (القياسية / VIP) وسيارة بسائق خاص إلى فندقك مباشرة.',
      service: 'both',
      airportTier: 'comfort',
      defaultCar: '',
      priceUsd: 0,
      features: ['استقبال من باب الطائرة', 'تسهيل الجوازات والحقائب', 'سيارة حديثة بسائق خاص'],
      active: true
    },
    {
      id: 'day',
      title: 'سيارة بسائق خاص ليوم كامل',
      badge: 'مرونة كاملة',
      description: 'تنقّل بين محطاتك في القاهرة والزمالك والتجمع بسيارة فاخرة 2025–2027 وسائق خاص محترف.',
      service: 'car',
      airportTier: 'comfort',
      defaultCar: '',
      priceUsd: 0,
      features: ['سائق خاص محترف', 'تنقلات مفتوحة داخل القاهرة', 'أحدث موديلات 2025–2027'],
      active: true
    },
    {
      id: 'family',
      title: 'باقة العائلات وكبار الشخصيات',
      badge: 'VIP عائلي',
      description: 'استقبال مطار سريع وسيارة SUV أو فان فاخرة بسائق حسب عدد الركاب والحقائب بأقصى راحة.',
      service: 'both',
      airportTier: 'vip',
      defaultCar: '',
      priceUsd: 0,
      features: ['استقبال المطار أو صالة VIP', 'سيارة SUV / فان عائلية واسعة', 'أولوية وتنسيق فوري 24/7'],
      active: true
    }
  ];

  function readBookingPackages() {
    const raw = readEditableJson(packagesPath, null);
    if (Array.isArray(raw?.packages) && raw.packages.length) return raw.packages;
    return DEFAULT_BOOKING_PACKAGES;
  }

  app.get('/api/booking-packages', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const all = readBookingPackages();
    res.json({ ok: true, packages: all.filter((p) => p.active !== false) });
  });

  app.get('/api/admin/booking-packages', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, packages: readBookingPackages() });
  });

  app.put('/api/admin/booking-packages', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const list = Array.isArray(req.body?.packages) ? req.body.packages : [];
    const cleaned = list.slice(0, 20).map((p, idx) => ({
      id: String(p.id || `pkg_${idx + 1}`).trim().replace(/[^a-z0-9_-]/gi, '').slice(0, 40) || `pkg_${idx + 1}`,
      title: String(p.title || '').trim().slice(0, 120),
      badge: String(p.badge || '').trim().slice(0, 40),
      description: String(p.description || '').trim().slice(0, 400),
      service: ['car', 'reception', 'farewell', 'both'].includes(p.service) ? p.service : 'both',
      airportTier: p.airportTier === 'vip' ? 'vip' : 'comfort',
      defaultCar: String(p.defaultCar || '').trim().slice(0, 120),
      priceUsd: Math.max(0, Number(p.priceUsd) || 0),
      features: (Array.isArray(p.features) ? p.features : String(p.features || '').split('\n'))
        .map((x) => String(x || '').trim().slice(0, 90)).filter(Boolean).slice(0, 8),
      active: p.active !== false
    })).filter((p) => p.title);
    atomicWriteJson(packagesPath, { packages: cleaned });
    logAudit(req, req.adminUser, 'booking_packages.update', 'booking-packages.json', `تحديث ${cleaned.length} باقات`);
    res.json({ ok: true, packages: cleaned });
  });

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
      const prevTiers = prev.tiers || {};
      const nextComfortPricing = {
        ...(prev.pricing || {}),
        singleUsd: Number(body.comfort.singleUsd) || prev.pricing?.singleUsd || 20,
        coupleUsd: Number(body.comfort.coupleUsd) || prev.pricing?.coupleUsd || 35,
        groupPerPersonUsd: Number(body.comfort.groupPerPersonUsd) || prev.pricing?.groupPerPersonUsd || 15
      };
      const nextVipPricing = {
        label: 'مميزة VIP (صالة كبار الشخصيات)',
        singleUsd: Number(body.comfort.vipSingleUsd) || prevTiers.vip?.singleUsd || 45,
        coupleUsd: Number(body.comfort.vipCoupleUsd) || prevTiers.vip?.coupleUsd || 80,
        groupPerPersonUsd: Number(body.comfort.vipGroupPerPersonUsd) || prevTiers.vip?.groupPerPersonUsd || 35,
        groupMinPersons: Number(nextComfortPricing.groupMinPersons) || 3
      };
      const nextComfort = {
        ...prev,
        visaFeeUsd: Number(body.comfort.visaFeeUsd) || prev.visaFeeUsd || 30,
        bookingRule: body.comfort.bookingRule !== undefined ? String(body.comfort.bookingRule).trim() : prev.bookingRule,
        pricing: nextComfortPricing,
        tiers: {
          comfort: { label: 'الاستقبال القياسي (الإنهاء الفوري)', ...nextComfortPricing },
          vip: nextVipPricing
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
  app.get('/api/admin/rbac', requireAuth, requirePermission('users.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    res.json({
      ok: true,
      roles: Object.entries(rolesMap).map(([id, def]) => ({ id, ...def })),
      driverRanks: Object.values(ranksMap).sort((a, b) => (a.priority || 9) - (b.priority || 9)),
      allPermissions: ALL_PERMISSIONS
    });
  });

  app.put('/api/admin/rbac/roles/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const id = String(req.params.id || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (id === 'developer' && req.adminUser.role !== 'developer') {
      return res.status(403).json({ error: 'رتبة مطور النظام محمية ولا يمكن تعديلها إلا من المطور نفسه.' });
    }
    const label = String(req.body?.label || '').trim().slice(0, 60);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? req.body.color : '#eebc45';
    const permissions = (id === 'developer' || id === 'super_admin')
      ? ['*']
      : (Array.isArray(req.body?.permissions) ? req.body.permissions.map(String).filter((p) => ALL_PERMISSIONS.some((a) => a.id === p)) : []);
    if (!id || !label) return res.status(400).json({ error: 'معرّف الرتبة واسمها مطلوبان.' });
    let saved = {};
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_roles'").get();
      if (row) saved = JSON.parse(row.value || '{}');
    } catch {}
    saved[id] = { label, color, permissions };
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('custom_roles', JSON.stringify(saved), new Date().toISOString());
    logAudit(req, req.adminUser, 'rbac.role_save', id, `${label} (${permissions.length} صلاحية)`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/rbac/roles/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const id = String(req.params.id || '').trim();
    if (id === 'developer' || id === 'super_admin') return res.status(400).json({ error: 'لا يمكن حذف هذه الرتبة الأساسية المحمية.' });
    let saved = {};
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_roles'").get();
      if (row) saved = JSON.parse(row.value || '{}');
    } catch {}
    if (ROLES[id]?.builtin) saved[id] = null;
    else delete saved[id];
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('custom_roles', JSON.stringify(saved), new Date().toISOString());
    const rolesAfter = getRolesMap();
    const fallbackRole = Object.keys(rolesAfter).find((k) => k !== 'super_admin') || 'super_admin';
    adminDb.prepare('UPDATE admin_users SET role = ? WHERE role = ?').run(fallbackRole, id);
    logAudit(req, req.adminUser, 'rbac.role_delete', id, `حذف الرتبة ونقل الحسابات إلى ${fallbackRole}`);
    res.json({ ok: true });
  });

  app.put('/api/admin/rbac/driver-ranks/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const id = String(req.params.id || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const label = String(req.body?.label || '').trim().slice(0, 60);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? req.body.color : '#eebc45';
    const priority = Math.max(1, Math.min(99, Number(req.body?.priority) || 3));
    const notes = String(req.body?.notes || '').trim().slice(0, 200);
    if (!id || !label) return res.status(400).json({ error: 'معرّف رتبة السائق واسمها مطلوبان.' });
    let saved = {};
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_driver_ranks'").get();
      if (row) saved = JSON.parse(row.value || '{}');
    } catch {}
    saved[id] = { label, color, priority, notes };
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('custom_driver_ranks', JSON.stringify(saved), new Date().toISOString());
    logAudit(req, req.adminUser, 'rbac.driver_rank_save', id, label);
    res.json({ ok: true });
  });

  app.delete('/api/admin/rbac/driver-ranks/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const id = String(req.params.id || '').trim();
    let saved = {};
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_driver_ranks'").get();
      if (row) saved = JSON.parse(row.value || '{}');
    } catch {}
    if (DRIVER_RANKS[id]) saved[id] = null;
    else delete saved[id];
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('custom_driver_ranks', JSON.stringify(saved), new Date().toISOString());
    logAudit(req, req.adminUser, 'rbac.driver_rank_delete', id, 'حذف رتبة سائق');
    res.json({ ok: true });
  });

  app.get('/api/admin/users', requireAuth, requirePermission('users.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    const users = adminDb.prepare('SELECT id, email, name, role, driver_rank, phone, assigned_car_id, active, created_at, last_login_at FROM admin_users ORDER BY created_at DESC').all();
    res.json({
      ok: true,
      users: users.map((u) => ({
        ...u,
        roleLabel: rolesMap[u.role]?.label || u.role,
        roleColor: rolesMap[u.role]?.color || '#eebc45',
        driverRank: u.driver_rank || '',
        driverRankLabel: ranksMap[u.driver_rank]?.label || '',
        driverRankColor: ranksMap[u.driver_rank]?.color || '#38bdf8',
        phone: u.phone || '',
        assignedCarId: u.assigned_car_id || ''
      })),
      roles: Object.entries(rolesMap).map(([id, def]) => ({ id, label: def.label, color: def.color, builtin: Boolean(def.builtin), permissions: def.permissions })),
      driverRanks: Object.values(ranksMap).sort((a, b) => (a.priority || 9) - (b.priority || 9)),
      allPermissions: ALL_PERMISSIONS
    });
  });

  app.post('/api/admin/users', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'booking_agent');
    const driverRank = role === 'driver'
      ? (ranksMap[req.body?.driverRank] ? String(req.body.driverRank) : 'certified_driver')
      : (ranksMap[req.body?.driverRank] ? String(req.body.driverRank) : '');
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const assignedCarId = String(req.body?.assignedCarId || '').trim().slice(0, 80);
    if (!email || !email.includes('@') || !name || password.length < 8 || !rolesMap[role]) {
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

  app.post('/api/admin/customers/:id/grant-role', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'قاعدة العملاء غير متاحة.' });
    const cid = String(req.params.id || '').trim();
    const cust = cdb.prepare('SELECT id, email, name, phone, phone_country FROM customers WHERE id = ?').get(cid);
    if (!cust) return res.status(404).json({ error: 'العميل غير موجود.' });

    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    const role = String(req.body?.role || '').trim();
    if (!rolesMap[role]) return res.status(400).json({ error: 'الرتبة المحددة غير صالحة.' });
    if (role === 'developer' && req.adminUser.role !== 'developer') {
      return res.status(403).json({ error: 'لا يمكن منح رتبة مطور النظام إلا من المطور نفسه.' });
    }
    const driverRank = role === 'driver'
      ? (ranksMap[req.body?.driverRank] ? String(req.body.driverRank) : 'certified_driver')
      : '';
    const assignedCarId = String(req.body?.assignedCarId || '').trim().slice(0, 80);
    const fullPhone = cust.phone ? `${cust.phone_country || ''}${cust.phone}`.trim() : '';
    const email = String(cust.email || '').trim().toLowerCase();
    const existing = adminDb.prepare('SELECT * FROM admin_users WHERE LOWER(email) = ?').get(email);
    const nowIso = new Date().toISOString();

    if (existing) {
      if ((existing.role === 'developer' || existing.email === 'naifalshaikh69@gmail.com') && req.adminUser.role !== 'developer') {
        return res.status(403).json({ error: 'حساب مطور النظام محمي بالكامل.' });
      }
      adminDb.prepare('UPDATE admin_users SET role = ?, driver_rank = ?, assigned_car_id = ?, active = 1 WHERE id = ?')
        .run(role, driverRank, assignedCarId, existing.id);
    } else {
      const rawPass = String(req.body?.password || '').trim() || crypto.randomBytes(16).toString('hex');
      adminDb.prepare(`
        INSERT INTO admin_users (id, email, name, password_hash, role, driver_rank, phone, assigned_car_id, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(crypto.randomUUID(), email, cust.name || email.split('@')[0], hashPassword(rawPass), role, driverRank, fullPhone, assignedCarId, nowIso);
    }
    logAudit(req, req.adminUser, 'users.grant_role', email, `منح رتبة: ${role}${driverRank ? ` (${driverRank})` : ''}`);
    res.json({ ok: true, email, role, roleLabel: rolesMap[role]?.label || role });
  });

  app.patch('/api/admin/users/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const target = adminDb.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });
    if ((target.role === 'developer' || target.email === 'naifalshaikh69@gmail.com') && req.adminUser.role !== 'developer') {
      return res.status(403).json({ error: 'حساب مطور النظام محمي بالكامل ولا يمكن تعديله أو تخفيضه.' });
    }

    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    const nextRole = req.body?.role !== undefined ? String(req.body.role) : target.role;
    const nextActive = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : target.active;
    const nextName = req.body?.name !== undefined ? String(req.body.name).trim() : target.name;
    const nextDriverRank = req.body?.driverRank !== undefined
      ? (ranksMap[req.body.driverRank] ? String(req.body.driverRank) : (nextRole === 'driver' ? 'certified_driver' : ''))
      : (nextRole === 'driver' ? (target.driver_rank || 'certified_driver') : (target.driver_rank || ''));
    const nextPhone = req.body?.phone !== undefined ? String(req.body.phone).trim().slice(0, 32) : (target.phone || '');
    const nextCarId = req.body?.assignedCarId !== undefined ? String(req.body.assignedCarId).trim().slice(0, 80) : (target.assigned_car_id || '');
    if (!rolesMap[nextRole]) return res.status(400).json({ error: 'الرتبة غير صالحة.' });
    if (nextRole === 'developer' && req.adminUser.role !== 'developer') {
      return res.status(403).json({ error: 'لا يمكن منح رتبة مطور النظام إلا من المطور نفسه.' });
    }
    if (id === req.adminUser.id && (!nextActive || (nextRole !== 'super_admin' && nextRole !== 'developer'))) {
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
    const target = adminDb.prepare('SELECT email, role FROM admin_users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });
    if (target.role === 'developer' || target.email === 'naifalshaikh69@gmail.com') {
      return res.status(403).json({ error: 'لا يمكن حذف حساب مطور النظام.' });
    }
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

  // ===== Inbound & Outbound Email Inbox (@88eg.xyz) + Full Email Portal =====
  function getEmailDrafts() {
    try {
      const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'email_drafts'").get();
      return row ? JSON.parse(row.value || '[]') : [];
    } catch { return []; }
  }
  function saveEmailDrafts(list) {
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('email_drafts', JSON.stringify(list.slice(0, 50)), new Date().toISOString());
  }

  function ensureInboxCols(cdb) {
    try {
      const cols = cdb.prepare('PRAGMA table_info(inbound_emails)').all().map((c) => c.name);
      if (!cols.includes('starred')) cdb.exec('ALTER TABLE inbound_emails ADD COLUMN starred INTEGER NOT NULL DEFAULT 0');
      if (!cols.includes('archived')) cdb.exec('ALTER TABLE inbound_emails ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
      if (!cols.includes('provider_id')) cdb.exec("ALTER TABLE inbound_emails ADD COLUMN provider_id TEXT DEFAULT ''");
      const sCols = cdb.prepare('PRAGMA table_info(sent_emails)').all().map((c) => c.name);
      if (!sCols.includes('html_body')) cdb.exec("ALTER TABLE sent_emails ADD COLUMN html_body TEXT DEFAULT ''");
    } catch {}
  }

  function ensureInboundSecret() {
    const cfgPath = path.join(__dirname, 'config.json');
    let cfg = {};
    try {
      if (fs.existsSync(cfgPath)) cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch {}
    let dbSecret = '';
    try {
      const r = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'inboundEmailSecret'").get();
      if (r?.value) dbSecret = String(r.value).trim();
    } catch {}
    let secret = String(process.env.EE_INBOUND_EMAIL_SECRET || cfg.inboundEmailSecret || dbSecret || app.locals.eeInboundEmailSecret || '').trim();
    if (!secret || secret.length < 16) {
      secret = crypto.randomBytes(24).toString('hex');
    }
    if (cfg.inboundEmailSecret !== secret) {
      cfg.inboundEmailSecret = secret;
      try { atomicWriteJson(cfgPath, cfg); } catch {}
    }
    if (dbSecret !== secret) {
      try {
        adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
          .run('inboundEmailSecret', secret, new Date().toISOString());
      } catch {}
    }
    app.locals.eeInboundEmailSecret = secret;
    return { cfg, cfgPath, secret };
  }
  ensureInboundSecret();

  app.get('/api/admin/inbox/inbound-setup', requireAuth, requirePermission('bookings.view'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { cfg, secret } = ensureInboundSecret();
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const host = req.get('host') || '88eg.xyz';
    const origin = host.includes('127.0.0.1') || host.includes('localhost') ? 'https://88eg.xyz' : `${proto}://${host}`;
    res.json({
      ok: true,
      webhookUrl: `${origin}/api/webhooks/inbound-email?secret=${secret}`,
      webhookUrlHeaderOnly: `${origin}/api/webhooks/inbound-email`,
      webhookSecret: secret,
      hasResendReceivingKey: Boolean(String(process.env.RESEND_RECEIVING_API_KEY || cfg.resendReceivingApiKey || '').trim()),
      hasResendKey: Boolean(String(process.env.RESEND_API_KEY || cfg.resendApiKey || '').trim())
    });
  });

  app.post('/api/admin/inbox/inbound-setup', verifySameOrigin, requireAuth, requirePermission('settings.edit'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { cfg, cfgPath } = ensureInboundSecret();
    if (req.body?.regenerateSecret) {
      cfg.inboundEmailSecret = crypto.randomBytes(24).toString('hex');
    }
    if (typeof req.body?.resendReceivingApiKey === 'string') {
      const k = req.body.resendReceivingApiKey.trim();
      if (k) cfg.resendReceivingApiKey = k;
      else delete cfg.resendReceivingApiKey;
    }
    atomicWriteJson(cfgPath, cfg);
    logAudit(req, req.adminUser, 'inbox.inbound_setup', 'webhook', 'تحديث إعدادات استقبال البريد الوارد');
    res.json({ ok: true, webhookSecret: cfg.inboundEmailSecret, hasResendReceivingKey: Boolean(cfg.resendReceivingApiKey) });
  });

  app.post('/api/admin/inbox/sync-resend', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Inbox unavailable' });
    ensureInboxCols(cdb);
    const { cfg } = ensureInboundSecret();
    const apiKey = String(process.env.RESEND_RECEIVING_API_KEY || cfg.resendReceivingApiKey || process.env.RESEND_API_KEY || cfg.resendApiKey || '').trim();
    if (!apiKey) return res.status(400).json({ error: 'مفتاح Resend API غير مضبوط.' });
    try {
      const r = await fetch('https://api.resend.com/emails/receiving', {
        headers: { Authorization: `Bearer ${apiKey}` }
      });
      if (!r.ok) {
        const errBody = await r.json().catch(() => ({}));
        if (errBody?.name === 'restricted_api_key') {
          return res.status(400).json({
            error: 'مفتاح Resend الحالي مخصص للإرسال فقط (Sending Only). أضف مفتاح Full Access في إعدادات الاستقبال أو اربط Webhook الاستقبال المباشر.'
          });
        }
        return res.status(502).json({ error: errBody?.message || `Resend error (${r.status})` });
      }
      const payload = await r.json();
      const list = Array.isArray(payload?.data) ? payload.data : [];
      let imported = 0;
      for (const item of list) {
        const pid = String(item.id || '').trim();
        if (!pid) continue;
        const exists = cdb.prepare('SELECT id FROM inbound_emails WHERE provider_id = ?').get(pid);
        if (exists) continue;
        let textBody = '';
        let htmlBody = '';
        try {
          const detailRes = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(pid)}`, {
            headers: { Authorization: `Bearer ${apiKey}` }
          });
          if (detailRes.ok) {
            const detail = await detailRes.json();
            textBody = String(detail.text || '').slice(0, 20000);
            htmlBody = String(detail.html || '').slice(0, 40000);
          }
        } catch {}
        const fromRaw = String(item.from || '').trim();
        const fm = fromRaw.match(/^(.*?)\s*<([^>]+)>$/);
        const fromEmail = (fm ? fm[2] : fromRaw).trim().toLowerCase().slice(0, 180) || 'unknown@unknown';
        const fromName = (fm ? fm[1].replace(/["']/g, '').trim() : '').slice(0, 120);
        const toRaw = Array.isArray(item.to) ? item.to[0] : (item.to || 'info@88eg.xyz');
        const toEmail = String(toRaw || 'info@88eg.xyz').trim().toLowerCase().slice(0, 180);
        const subject = String(item.subject || '(بدون عنوان)').trim().slice(0, 240);
        const createdAt = item.created_at || new Date().toISOString();
        cdb.prepare(`
          INSERT INTO inbound_emails (id, from_email, from_name, to_email, subject, text_body, html_body, status, provider_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'unread', ?, ?)
        `).run(crypto.randomUUID(), fromEmail, fromName, toEmail, subject, textBody, htmlBody, pid, createdAt);
        imported += 1;
      }
      res.json({ ok: true, imported, totalChecked: list.length });
    } catch (err) {
      res.status(502).json({ error: err.message || 'تعذر مزامنة Resend.' });
    }
  });

  app.post('/api/admin/inbox/test-inbound', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Inbox unavailable' });
    ensureInboxCols(cdb);
    const id = crypto.randomUUID();
    const fromEmail = String(req.body?.from || 'vip.client@gmail.com').trim().toLowerCase();
    const fromName = String(req.body?.fromName || 'عميل VIP تجريبي').trim();
    const subject = String(req.body?.subject || 'استفسار عن حجز سيارة مرسيدس S500 في القاهرة').trim();
    const textBody = String(req.body?.text || 'مرحباً فريق EIGHTY EIGHT،\nأرغب في حجز سيارة مرسيدس S500 مع سائق خاص لاستقبالي في مطار القاهرة غداً الساعة 6 مساءً.\nهل الخدمة متاحة؟').trim();
    cdb.prepare(`
      INSERT INTO inbound_emails (id, from_email, from_name, to_email, subject, text_body, html_body, status, created_at)
      VALUES (?, ?, ?, 'info@88eg.xyz', ?, ?, '', 'unread', ?)
    `).run(id, fromEmail, fromName, subject, textBody, new Date().toISOString());
    res.json({ ok: true, id });
  });

  app.get('/api/admin/inbox', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    let fileCfg = {};
    try {
      const cfgPath = path.join(__dirname, 'config.json');
      if (fs.existsSync(cfgPath)) fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch {}
    const resendKey = String(process.env.RESEND_API_KEY || fileCfg.resendApiKey || '').trim();
    const brevoKey = String(process.env.BREVO_API_KEY || fileCfg.brevoApiKey || '').trim();
    const gateway = {
      provider: resendKey ? 'resend' : brevoKey ? 'brevo' : 'console-preview',
      configured: Boolean(resendKey || brevoKey),
      domain: '88eg.xyz'
    };
    if (!cdb) return res.json({ ok: true, emails: [], sentEmails: [], drafts: getEmailDrafts(), gateway });
    ensureInboxCols(cdb);
    const emails = cdb.prepare('SELECT * FROM inbound_emails ORDER BY created_at DESC LIMIT 200').all();
    const sentEmails = cdb.prepare('SELECT * FROM sent_emails ORDER BY created_at DESC LIMIT 200').all();
    res.json({ ok: true, emails, sentEmails, drafts: getEmailDrafts(), gateway });
  });

  app.delete('/api/admin/inbox/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'غير متاح' });
    cdb.prepare('DELETE FROM inbound_emails WHERE id = ?').run(String(req.params.id || '').trim());
    res.json({ ok: true });
  });

  app.post('/api/admin/inbox/drafts', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    const b = req.body || {};
    const drafts = getEmailDrafts();
    const draft = {
      id: String(b.id || crypto.randomUUID()),
      to: String(b.to || '').trim().slice(0, 160),
      subject: String(b.subject || '').trim().slice(0, 220) || 'مسودة بدون عنوان',
      heading: String(b.heading || '').trim().slice(0, 180),
      badgeText: String(b.badgeText || '').trim().slice(0, 60),
      bodyText: String(b.bodyText || '').trim().slice(0, 8000),
      theme: String(b.theme || 'obsidian_gold'),
      updatedAt: new Date().toISOString()
    };
    const next = [draft, ...drafts.filter((d) => d.id !== draft.id)];
    saveEmailDrafts(next);
    res.json({ ok: true, draft, drafts: next });
  });

  app.delete('/api/admin/inbox/drafts/:id', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    const id = String(req.params.id || '').trim();
    const next = getEmailDrafts().filter((d) => d.id !== id);
    saveEmailDrafts(next);
    res.json({ ok: true, drafts: next });
  });

  app.get('/api/admin/inbox/segments', requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.json({ all: 0, verified: 0, wallet: 0 });
    const all = Number(cdb.prepare('SELECT COUNT(*) AS c FROM customers WHERE suspended = 0').get()?.c || 0);
    const verified = Number(cdb.prepare('SELECT COUNT(*) AS c FROM customers WHERE suspended = 0 AND email_verified = 1').get()?.c || 0);
    const wallet = Number(cdb.prepare('SELECT COUNT(*) AS c FROM customers WHERE suspended = 0 AND COALESCE(wallet_balance_usd, 0) > 0').get()?.c || 0);
    res.json({ all, verified, wallet });
  });

  app.post('/api/admin/inbox/upload-asset', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const dataUrl = String(req.body?.dataUrl || '').trim();
    const m = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp|svg\+xml);base64,([A-Za-z0-9+/=]+)$/i);
    if (!m) return res.status(400).json({ error: 'صيغة الصورة غير مدعومة (PNG/JPG/WebP/SVG فقط).' });
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > 3 * 1024 * 1024) {
      return res.status(400).json({ error: 'حجم الصورة يجب أن يكون أقل من 3 ميجابايت.' });
    }
    const rawExt = m[1].toLowerCase();
    const ext = rawExt === 'png' ? 'png' : rawExt === 'webp' ? 'webp' : rawExt === 'svg+xml' ? 'svg' : 'jpg';
    const mailUploadDir = path.join(__dirname, 'public', 'assets', 'mail-uploads');
    fs.mkdirSync(mailUploadDir, { recursive: true });
    const fname = `asset-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(mailUploadDir, fname), buf);
    const publicUrl = `/assets/mail-uploads/${fname}`;
    logAudit(req, req.adminUser, 'inbox.upload_asset', fname, publicUrl);
    res.json({ ok: true, url: publicUrl });
  });

  app.post('/api/admin/inbox/broadcast', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    const sendMail = app.locals.eeSendCustomerEmail;
    if (!cdb || !sendMail) return res.status(503).json({ error: 'نظام البريد غير متاح.' });
    const fromName = String(req.body?.fromName || 'EIGHTY EIGHT').replace(/[<>]/g, '').trim().slice(0, 80) || 'EIGHTY EIGHT';
    const rawPrefix = String(req.body?.fromPrefix || 'info').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!rawPrefix) return res.status(400).json({ error: 'بادئة بريد المرسل غير صالحة.' });
    const fromEmail = `${rawPrefix}@88eg.xyz`;
    const fromHeader = `${fromName} <${fromEmail}>`;

    const segment = String(req.body?.segment || 'verified');
    const subject = String(req.body?.subject || '').trim().slice(0, 220);
    const heading = String(req.body?.heading || subject).trim().slice(0, 180);
    const bodyText = String(req.body?.bodyText || '').trim().slice(0, 8000);
    const rawCustomHtml = String(req.body?.customHtml || '').trim().slice(0, 60000);
    const theme = String(req.body?.theme || 'obsidian_gold');
    const ctaLabel = String(req.body?.ctaLabel || '').trim().slice(0, 60);
    const ctaUrl = String(req.body?.ctaUrl || '').trim().slice(0, 300);
    if (!subject || (!bodyText && !rawCustomHtml)) return res.status(400).json({ error: 'الموضوع ومحتوى الرسالة مطلوبان.' });

    let recipients = [];
    if (segment === 'custom') {
      const rawList = Array.isArray(req.body?.customRecipients)
        ? req.body.customRecipients
        : String(req.body?.customRecipients || '').split(/[\s,;]+/);
      const seen = new Set();
      for (const item of rawList) {
        const em = String(item || '').trim().toLowerCase();
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) && !seen.has(em)) {
          seen.add(em);
          const cust = cdb.prepare('SELECT name FROM customers WHERE LOWER(email) = ?').get(em);
          recipients.push({ email: em, name: cust?.name || em.split('@')[0] });
        }
        if (recipients.length >= 200) break;
      }
    } else {
      let sql = 'SELECT email, name FROM customers WHERE suspended = 0';
      if (segment === 'verified') sql += ' AND email_verified = 1';
      else if (segment === 'wallet') sql += ' AND COALESCE(wallet_balance_usd, 0) > 0';
      recipients = cdb.prepare(sql + ' LIMIT 200').all();
    }

    const sanitizeEmailHtml = (raw) => String(raw || '')
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');

    let sentCount = 0;
    let failedCount = 0;
    const todayStr = new Date().toLocaleDateString('ar-EG');
    for (const rec of recipients) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(rec.email || ''))) continue;
      const vars = {
        name: rec.name || 'عميلنا العزيز',
        email: rec.email,
        date: todayStr,
        booking_id: 'VIP-88',
        car: 'سيارة VIP',
        amount: ''
      };
      const fillVars = (txt) => String(txt || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{{${k}}}`));

      let finalSubject = fillVars(subject);
      let finalHtml = '';
      let finalText = fillVars(bodyText || subject);

      if (rawCustomHtml) {
        finalHtml = sanitizeEmailHtml(fillVars(rawCustomHtml));
      } else {
        const em = renderBrandedEmail({
          vars,
          subject, heading, bodyText, theme, ctaLabel, ctaUrl
        });
        finalSubject = em.subject;
        finalHtml = em.html;
        finalText = em.text;
      }
      try {
        await sendMail({ from: fromHeader, to: rec.email, subject: finalSubject, html: finalHtml, text: finalText });
        sentCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    logAudit(req, req.adminUser, 'inbox.broadcast', segment, `إرسال حملة بريدية إلى ${sentCount} مستلم (${rawCustomHtml ? 'استوديو مخصص' : theme})`);
    res.json({ ok: true, sentCount, failedCount, totalTargets: recipients.length });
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
    const heading = String(req.body?.heading || subject).trim().slice(0, 180);
    const badgeText = String(req.body?.badgeText || '').trim().slice(0, 60);
    const bodyText = String(req.body?.bodyText || '').trim().slice(0, 8000);
    const infoLines = String(req.body?.infoLines || '').trim().slice(0, 2000);
    const ctaLabel = String(req.body?.ctaLabel || '').trim().slice(0, 60);
    const ctaUrl = String(req.body?.ctaUrl || '').trim().slice(0, 300);
    const theme = ['obsidian_gold', 'midnight_clean', 'light_executive', 'plain'].includes(req.body?.theme) ? req.body.theme : (req.body?.useTemplate === false ? 'plain' : 'obsidian_gold');
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.accentColor || '')) ? req.body.accentColor : '#eebc45';
    const headerText = String(req.body?.headerText || fromName).trim().slice(0, 120);
    const footerText = String(req.body?.footerText || `EIGHTY EIGHT · القاهرة، مصر · ${fromEmail}`).trim().slice(0, 220);

    const rawCustomHtml = String(req.body?.customHtml || '').trim().slice(0, 60000);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail) || !subject || (!bodyText && !rawCustomHtml)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد المستلم والموضوع ومحتوى الرسالة.' });
    }

    const custRow = cdb.prepare('SELECT name, email FROM customers WHERE LOWER(email) = ?').get(toEmail);
    const mailVars = {
      name: custRow?.name || toEmail.split('@')[0] || 'عميلنا العزيز',
      email: toEmail,
      date: new Date().toLocaleDateString('ar-EG'),
      booking_id: String(req.body?.bookingId || '').slice(0, 12) || 'VIP-88',
      car: String(req.body?.car || 'سيارة VIP'),
      amount: String(req.body?.amount || '')
    };
    const fillMailVars = (txt) => String(txt || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (mailVars[k] !== undefined ? String(mailVars[k]) : `{{${k}}}`));
    const sanitizeEmailHtml = (raw) => String(raw || '')
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');

    let finalSubject = fillMailVars(subject);
    let finalHtml = '';
    let finalText = fillMailVars(bodyText || subject);

    if (rawCustomHtml) {
      finalHtml = sanitizeEmailHtml(fillMailVars(rawCustomHtml));
    } else {
      const rendered = renderBrandedEmail({
        vars: mailVars,
        subject,
        heading,
        badgeText,
        bodyText,
        infoLines,
        ctaLabel,
        ctaUrl,
        theme,
        accentColor: accent,
        headerText,
        footerText,
        preheader: String(req.body?.preheader || '').trim().slice(0, 180),
        outerBg: req.body?.outerBg,
        cardBg: req.body?.cardBg,
        textColor: req.body?.textColor,
        borderRadius: req.body?.borderRadius,
        fontFamily: req.body?.fontFamily,
        dir: req.body?.dir,
        textAlign: req.body?.textAlign,
        showLogo: Boolean(req.body?.showLogo),
        showFooter: req.body?.showFooter !== false,
        ctaBg: req.body?.ctaBg,
        ctaColor: req.body?.ctaColor
      });
      finalSubject = rendered.subject;
      finalHtml = rendered.html;
      finalText = rendered.text;
    }

    try {
      const result = await sendMail({
        from: fromHeader,
        to: toEmail,
        subject: finalSubject,
        html: finalHtml,
        text: finalText
      });

      ensureInboxCols(cdb);
      const id = crypto.randomUUID();
      cdb.prepare(`
        INSERT INTO sent_emails (id, from_email, to_email, subject, body_text, html_body, provider, provider_id, status, sent_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)
      `).run(id, fromEmail, toEmail, finalSubject, finalText, finalHtml, result.provider || '', result.id || '', req.adminUser.email, new Date().toISOString());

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
    ensureInboxCols(cdb);
    const id = String(req.params.id || '');
    const cur = cdb.prepare('SELECT * FROM inbound_emails WHERE id = ?').get(id);
    if (!cur) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
    const status = ['unread', 'read', 'replied'].includes(req.body?.status) ? req.body.status : cur.status;
    const starred = req.body?.starred !== undefined ? (req.body.starred ? 1 : 0) : (cur.starred || 0);
    const archived = req.body?.archived !== undefined ? (req.body.archived ? 1 : 0) : (cur.archived || 0);
    cdb.prepare('UPDATE inbound_emails SET status = ?, starred = ?, archived = ? WHERE id = ?').run(status, starred, archived, id);
    res.json({ ok: true, status, starred: Boolean(starred), archived: Boolean(archived) });
  });

  app.post('/api/admin/inbox/bulk', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Inbox unavailable' });
    ensureInboxCols(cdb);
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 100);
    const action = String(req.body?.action || '');
    if (!ids.length) return res.status(400).json({ error: 'اختر رسالة واحدة على الأقل.' });
    for (const id of ids) {
      if (action === 'read') cdb.prepare("UPDATE inbound_emails SET status = 'read' WHERE id = ? AND status = 'unread'").run(id);
      else if (action === 'unread') cdb.prepare("UPDATE inbound_emails SET status = 'unread' WHERE id = ?").run(id);
      else if (action === 'star') cdb.prepare('UPDATE inbound_emails SET starred = 1 WHERE id = ?').run(id);
      else if (action === 'unstar') cdb.prepare('UPDATE inbound_emails SET starred = 0 WHERE id = ?').run(id);
      else if (action === 'archive') cdb.prepare('UPDATE inbound_emails SET archived = 1 WHERE id = ?').run(id);
      else if (action === 'unarchive') cdb.prepare('UPDATE inbound_emails SET archived = 0 WHERE id = ?').run(id);
      else if (action === 'delete') cdb.prepare('DELETE FROM inbound_emails WHERE id = ?').run(id);
    }
    res.json({ ok: true, count: ids.length });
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
      const fromName = String(req.body?.fromName || 'EIGHTY EIGHT').replace(/[<>]/g, '').trim().slice(0, 80) || 'EIGHTY EIGHT';
      const rawPrefix = String(req.body?.fromPrefix || 'info').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'info';
      const fromEmail = `${rawPrefix}@88eg.xyz`;
      const rendered = renderBrandedEmail({
        fromName,
        fromPrefix: rawPrefix,
        subject: `Re: ${String(row.subject || 'EIGHTY EIGHT').replace(/^(Re|Fwd):\s*/i, '')}`,
        heading: row.subject || 'رد فريق EIGHTY EIGHT',
        badgeText: 'رد رسمي',
        bodyText: replyText
      });
      const result = await sendMail({
        from: rendered.from,
        to: row.from_email,
        subject: rendered.subject,
        html: rendered.html,
        text: replyText
      });
      ensureInboxCols(cdb);
      cdb.prepare('UPDATE inbound_emails SET status = ?, reply_note = ? WHERE id = ?')
        .run('replied', replyText.slice(0, 1000), row.id);
      cdb.prepare(`
        INSERT INTO sent_emails (id, from_email, to_email, subject, body_text, html_body, provider, provider_id, status, sent_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)
      `).run(crypto.randomUUID(), fromEmail, row.from_email, rendered.subject, replyText, rendered.html, result?.provider || '', result?.id || '', req.adminUser.email, new Date().toISOString());
      logAudit(req, req.adminUser, 'inbox.reply', row.from_email, row.subject);
      res.json({ ok: true });
    } catch (err) {
      res.status(502).json({ error: 'تعذر إرسال الرد عبر مزود البريد.' });
    }
  });

  // ===== Customer Users Management (Full Control) =====
  function ensureCustomerSuspendedCol(cdb) {
    try {
      const cols = cdb.prepare('PRAGMA table_info(customers)').all().map((c) => c.name);
      if (!cols.includes('suspended')) cdb.exec('ALTER TABLE customers ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0');
    } catch {}
  }

  app.get('/api/admin/customers', requireAuth, requirePermission('users.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.json({ ok: true, customers: [] });
    ensureCustomerSuspendedCol(cdb);
    const rows = cdb.prepare(`
      SELECT c.id, c.email, c.name, c.phone, c.phone_country, c.country, c.avatar_url, c.avatar_style,
             c.email_verified, c.otp_enabled, c.two_factor_enabled, c.google_sub, c.suspended,
             COALESCE(c.wallet_balance_usd, 0) AS wallet_balance_usd, c.created_at, c.last_login_at,
             (SELECT COUNT(*) FROM customer_sessions s WHERE s.customer_id = c.id AND s.expires_at > ?) AS active_sessions
      FROM customers c
      ORDER BY c.created_at DESC
    `).all(new Date().toISOString());

    const bdb = getBookingDb();
    const bookingCounts = new Map();
    try {
      for (const b of bdb.prepare('SELECT details FROM booking_requests').all()) {
        try {
          const d = JSON.parse(b.details || '{}');
          const em = String(d.email || '').trim().toLowerCase();
          if (em) bookingCounts.set(em, (bookingCounts.get(em) || 0) + 1);
        } catch {}
      }
    } catch {}

    const rolesMap = getRolesMap();
    const ranksMap = getDriverRanksMap();
    const staffRows = adminDb.prepare('SELECT email, role, driver_rank, assigned_car_id, active FROM admin_users').all();
    const staffByEmail = new Map(staffRows.map((u) => [String(u.email || '').trim().toLowerCase(), u]));

    res.json({
      ok: true,
      customers: rows.map((r) => {
        const em = String(r.email || '').trim().toLowerCase();
        const st = staffByEmail.get(em);
        const stRole = st && st.active ? st.role : '';
        return {
          id: r.id,
          email: r.email,
          name: r.name,
          phone: r.phone || '',
          phoneCountry: r.phone_country || '+20',
          country: r.country || 'EG',
          avatarUrl: r.avatar_url || '',
          avatarStyle: r.avatar_style || 'default',
          emailVerified: Boolean(r.email_verified),
          otpEnabled: Boolean(r.otp_enabled),
          twoFactorEnabled: Boolean(r.two_factor_enabled),
          googleLinked: Boolean(r.google_sub),
          suspended: Boolean(r.suspended),
          walletBalanceUsd: Math.round((Number(r.wallet_balance_usd) || 0) * 100) / 100,
          activeSessions: r.active_sessions || 0,
          bookingsCount: bookingCounts.get(em) || 0,
          staffRole: stRole,
          staffRoleLabel: stRole ? (rolesMap[stRole]?.label || stRole) : '',
          staffRoleColor: stRole ? (rolesMap[stRole]?.color || '#eebc45') : '',
          driverRank: stRole === 'driver' ? (st.driver_rank || 'certified_driver') : '',
          driverRankLabel: stRole === 'driver' ? (ranksMap[st.driver_rank]?.label || 'سائق معتمد') : '',
          assignedCarId: st?.assigned_car_id || '',
          createdAt: r.created_at,
          lastLoginAt: r.last_login_at || ''
        };
      })
    });
  });

  app.delete('/api/admin/customers/:id/grant-role', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'قاعدة العملاء غير متاحة.' });
    const cid = String(req.params.id || '').trim();
    const cust = cdb.prepare('SELECT email FROM customers WHERE id = ?').get(cid);
    if (!cust) return res.status(404).json({ error: 'العميل غير موجود.' });
    const em = String(cust.email || '').trim().toLowerCase();
    const target = adminDb.prepare('SELECT id, role, email FROM admin_users WHERE LOWER(email) = ?').get(em);
    if (!target) return res.json({ ok: true });
    if (target.role === 'developer' || target.email === 'naifalshaikh69@gmail.com') {
      return res.status(403).json({ error: 'لا يمكن سحب رتبة مطور النظام.' });
    }
    adminDb.prepare('DELETE FROM admin_sessions WHERE user_id = ?').run(target.id);
    adminDb.prepare('DELETE FROM admin_users WHERE id = ?').run(target.id);
    logAudit(req, req.adminUser, 'users.revoke_role', em, 'سحب الرتبة الإدارية/السائق من العميل');
    res.json({ ok: true });
  });

  app.get('/api/admin/customers/:id', requireAuth, requirePermission('users.view'), (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Customer DB unavailable' });
    ensureCustomerSuspendedCol(cdb);
    const id = String(req.params.id || '').trim();
    const row = cdb.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'العميل غير موجود.' });
    const sessions = cdb.prepare('SELECT token_hash AS tokenHash, ip, user_agent AS userAgent, created_at AS createdAt, expires_at AS expiresAt FROM customer_sessions WHERE customer_id = ? AND expires_at > ? ORDER BY created_at DESC').all(id, new Date().toISOString());
    res.json({
      ok: true,
      customer: {
        id: row.id, email: row.email, name: row.name, phone: row.phone || '', phoneCountry: row.phone_country || '+20',
        country: row.country || 'EG', avatarUrl: row.avatar_url || '', emailVerified: Boolean(row.email_verified),
        otpEnabled: Boolean(row.otp_enabled), googleLinked: Boolean(row.google_sub), suspended: Boolean(row.suspended),
        createdAt: row.created_at, lastLoginAt: row.last_login_at || ''
      },
      sessions
    });
  });

  app.patch('/api/admin/customers/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Customer DB unavailable' });
    ensureCustomerSuspendedCol(cdb);
    const id = String(req.params.id || '').trim();
    const existing = cdb.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'العميل غير موجود.' });
    const b = req.body || {};
    const name = b.name !== undefined ? String(b.name).trim().slice(0, 80) : existing.name;
    const phone = b.phone !== undefined ? String(b.phone).trim().slice(0, 30) : (existing.phone || '');
    const phoneCountry = b.phoneCountry !== undefined ? String(b.phoneCountry).trim().slice(0, 8) : (existing.phone_country || '+20');
    const country = b.country !== undefined ? String(b.country).trim().toUpperCase().slice(0, 4) : (existing.country || 'EG');
    const emailVerified = b.emailVerified !== undefined ? (b.emailVerified ? 1 : 0) : existing.email_verified;
    const otpEnabled = b.otpEnabled !== undefined ? (b.otpEnabled ? 1 : 0) : existing.otp_enabled;
    const suspended = b.suspended !== undefined ? (b.suspended ? 1 : 0) : (existing.suspended || 0);
    cdb.prepare(`
      UPDATE customers SET name = ?, phone = ?, phone_country = ?, country = ?, email_verified = ?, otp_enabled = ?, suspended = ? WHERE id = ?
    `).run(name || existing.name, phone, phoneCountry, country, emailVerified, otpEnabled, suspended, id);
    if (suspended) {
      cdb.prepare('DELETE FROM customer_sessions WHERE customer_id = ?').run(id);
    }
    logAudit(req, req.adminUser, 'customers.update', existing.email, `تحديث بيانات العميل${suspended ? ' (موقوف)' : ''}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/customers/:id/sessions/:tokenHash', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Customer DB unavailable' });
    const id = String(req.params.id || '').trim();
    const th = String(req.params.tokenHash || '').trim();
    if (th === 'all') {
      cdb.prepare('DELETE FROM customer_sessions WHERE customer_id = ?').run(id);
    } else {
      cdb.prepare('DELETE FROM customer_sessions WHERE customer_id = ? AND token_hash = ?').run(id, th);
    }
    logAudit(req, req.adminUser, 'customers.kick_session', id, th === 'all' ? 'طرد جميع الأجهزة' : 'طرد جهاز');
    res.json({ ok: true });
  });

  app.delete('/api/admin/customers/:id', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const cdb = app.locals.eeCustomerDb;
    if (!cdb) return res.status(503).json({ error: 'Customer DB unavailable' });
    const id = String(req.params.id || '').trim();
    const existing = cdb.prepare('SELECT email FROM customers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'العميل غير موجود.' });
    cdb.prepare('DELETE FROM customer_sessions WHERE customer_id = ?').run(id);
    cdb.prepare('DELETE FROM customers WHERE id = ?').run(id);
    logAudit(req, req.adminUser, 'customers.delete', existing.email, 'حذف حساب عميل');
    res.json({ ok: true });
  });

  // ===== Full Email Templates & Branding Config =====
  const DEFAULT_EMAIL_CONFIG = {
    fromName: 'EIGHTY EIGHT',
    fromPrefix: 'info',
    replyTo: 'support@88eg.xyz',
    brandHeader: 'EIGHTY EIGHT · القاهرة',
    brandFooter: 'خدمة كبار الشخصيات والاستقبال الفندقي والمطار · القاهرة، مصر',
    accentColor: '#eebc45',
    defaultTheme: 'obsidian_gold',
    templates: {
      otp_verify: {
        label: 'رمز توثيق البريد الإلكتروني',
        subject: 'توثيق بريدك الإلكتروني — EIGHTY EIGHT',
        heading: 'تأكيد البريد الإلكتروني',
        badge: 'تحقق أمني',
        body: 'مرحباً {{name}}،\nأهلاً بك في EIGHTY EIGHT! استخدم الرمز التالي لتوثيق بريدك الإلكتروني:\n\n{{code}}\n\nصالح لمدة 10 دقائق فقط.',
        theme: 'obsidian_gold',
        ctaLabel: '',
        ctaUrl: ''
      },
      otp_login: {
        label: 'رمز تسجيل الدخول (OTP)',
        subject: 'رمز تسجيل الدخول الخاص بك — EIGHTY EIGHT',
        heading: 'رمز تسجيل الدخول الأمني',
        badge: 'OTP LOGIN',
        body: 'مرحباً {{name}}،\nاستخدم الرمز التالي لتسجيل الدخول إلى حسابك في EIGHTY EIGHT:\n\n{{code}}\n\nصالح لمدة 10 دقائق فقط.',
        theme: 'obsidian_gold',
        ctaLabel: '',
        ctaUrl: ''
      },
      otp_device: {
        label: 'رمز تأكيد طرد جهاز',
        subject: 'تأكيد إزالة جهاز متصل — EIGHTY EIGHT',
        heading: 'تأكيد طرد جهاز من حسابك',
        badge: 'تنبيه أمان',
        body: 'مرحباً {{name}}،\nتم طلب تسجيل الخروج القسري لأحد الأجهزة المتصلة بحسابك. أدخل الرمز التالي للتأكيد:\n\n{{code}}\n\nإذا لم تطلب ذلك تجاهل الرسالة.',
        theme: 'obsidian_gold',
        ctaLabel: '',
        ctaUrl: ''
      },
      otp_admin: {
        label: 'رمز دخول لوحة الإدارة والسائقين',
        subject: 'رمز الدخول الإداري — EIGHTY EIGHT',
        heading: 'رمز التحقق للدخول',
        badge: 'STAFF ACCESS',
        body: 'مرحباً {{name}}،\nرمز التحقق الخاص بتسجيل الدخول هو:\n\n{{code}}\n\nصالح لمدة 10 دقائق.',
        theme: 'obsidian_gold',
        ctaLabel: '',
        ctaUrl: ''
      },
      welcome: {
        label: 'رسالة الترحيب بالعميل الجديد',
        subject: 'أهلاً بك في EIGHTY EIGHT — بوابتك الخاصة في القاهرة',
        heading: 'تم تفعيل حسابك بنجاح',
        badge: 'عضوية VIP',
        body: 'مرحباً {{name}}،\nيسعدنا انضمامك إلى EIGHTY EIGHT. يمكنك الآن متابعة حجوزاتك وتخصيص تفضيلات رحلتك في القاهرة على مدار الساعة.',
        theme: 'obsidian_gold',
        ctaLabel: 'افتح حسابي',
        ctaUrl: 'https://88eg.xyz/account'
      },
      booking_created: {
        label: 'إشعار استلام طلب حجز جديد',
        subject: 'تم استلام طلب الحجز رقم {{bookingId}} — EIGHTY EIGHT',
        heading: 'تم استلام طلبك بنجاح',
        badge: 'قيد المراجعة',
        body: 'مرحباً {{name}}،\nشكراً لاختيارك EIGHTY EIGHT. استلمنا طلب الحجز الخاص بك ({{car}}) وجارٍ مراجعته وتأكيد التفاصيل معك قريباً.',
        theme: 'obsidian_gold',
        ctaLabel: 'متابعة الطلب',
        ctaUrl: 'https://88eg.xyz/booking'
      },
      booking_confirmed: {
        label: 'تأكيد الحجز وتفاصيل الرحلة',
        subject: 'تأكيد الحجز رقم {{bookingId}} — EIGHTY EIGHT',
        heading: 'تم تأكيد حجزك بنجاح',
        badge: 'حجز مؤكد',
        body: 'مرحباً {{name}}،\nتم تأكيد حجزك ({{car}}) بنجاح. سيتواصل معك فريق العمليات والسائق قبل الموعد بوقت كافٍ.',
        theme: 'obsidian_gold',
        ctaLabel: 'عرض تفاصيل الحجز',
        ctaUrl: 'https://88eg.xyz/account'
      },
      driver_assigned: {
        label: 'إشعار تكليف السائق للرحلة',
        subject: 'تم تعيين السائق لرحلتك — EIGHTY EIGHT',
        heading: 'بيانات السائق والسيارة لرحلتك',
        badge: 'تحديث الرحلة',
        body: 'مرحباً {{name}}،\nتم تخصيص السائق {{driverName}} بسيارة ({{car}}) لرحلتك القادمة. نتمنى لك رحلة مريحة وآمنة في القاهرة.',
        theme: 'obsidian_gold',
        ctaLabel: 'مركز الدعم',
        ctaUrl: 'https://88eg.xyz/support'
      },
      refund_update: {
        label: 'تحديث حالة طلب الاسترجاع',
        subject: 'تحديث طلب الاسترجاع — EIGHTY EIGHT',
        heading: 'تحديث حالة طلب الاسترجاع',
        badge: 'الاسترجاع',
        body: 'مرحباً {{name}}،\nتم تحديث حالة طلب الاسترجاع الخاص بك إلى: {{status}}.\nملاحظة الإدارة: {{note}}',
        theme: 'obsidian_gold',
        ctaLabel: 'بوابة العملاء',
        ctaUrl: 'https://88eg.xyz/account'
      },
      support_reply: {
        label: 'رد فريق الدعم الفني',
        subject: 'رد جديد من فريق دعم EIGHTY EIGHT',
        heading: 'رسالة من فريق الدعم',
        badge: 'LIVE SUPPORT',
        body: 'مرحباً {{name}}،\n{{message}}',
        theme: 'obsidian_gold',
        ctaLabel: 'الرد في المحادثة',
        ctaUrl: 'https://88eg.xyz/support'
      }
    }
  };

  function getEmailConfig() {
    const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'email_config'").get();
    if (!row) return DEFAULT_EMAIL_CONFIG;
    try {
      const saved = JSON.parse(row.value || '{}');
      const mergedTemplates = {};
      for (const [k, defTpl] of Object.entries(DEFAULT_EMAIL_CONFIG.templates)) {
        mergedTemplates[k] = { ...defTpl, ...(saved.templates?.[k] || {}) };
      }
      // Backward compatibility if old 'otp' key was saved
      if (saved.templates?.otp && !saved.templates?.otp_login) {
        mergedTemplates.otp_login = { ...mergedTemplates.otp_login, ...saved.templates.otp };
      }
      return {
        ...DEFAULT_EMAIL_CONFIG,
        ...saved,
        templates: mergedTemplates
      };
    } catch {
      return DEFAULT_EMAIL_CONFIG;
    }
  }
  app.locals.eeGetEmailConfig = getEmailConfig;

  function renderBrandedEmail({
    templateKey = '',
    vars = {},
    subject: rawSubject = '',
    heading: rawHeading = '',
    badgeText: rawBadge = '',
    bodyText: rawBody = '',
    infoLines = '',
    ctaLabel: rawCtaLabel = '',
    ctaUrl: rawCtaUrl = '',
    theme: rawTheme = '',
    accentColor: rawAccent = '',
    headerText: rawHeader = '',
    footerText: rawFooter = '',
    otpCode = '',
    preheader = '',
    outerBg: rawOuterBg = '',
    cardBg: rawCardBg = '',
    textColor: rawTextColor = '',
    borderRadius: rawRadius = '',
    fontFamily: rawFont = '',
    dir: rawDir = '',
    textAlign: rawAlign = '',
    showLogo = false,
    showFooter = true,
    ctaBg: rawCtaBg = '',
    ctaColor: rawCtaColor = ''
  } = {}) {
    const cfg = getEmailConfig();
    const tpl = templateKey ? (cfg.templates?.[templateKey] || {}) : {};
    const applyVars = (txt) => String(txt || '').replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{{${k}}}`));

    const subject = applyVars(rawSubject || tpl.subject || 'رسالة من EIGHTY EIGHT').trim().slice(0, 220);
    const heading = applyVars(rawHeading || tpl.heading || subject).trim().slice(0, 180);
    const badgeText = applyVars(rawBadge ?? tpl.badge ?? '').trim().slice(0, 60);
    const bodyText = applyVars(rawBody || tpl.body || '').trim().slice(0, 8000);
    const ctaLabel = applyVars(rawCtaLabel ?? tpl.ctaLabel ?? '').trim().slice(0, 60);
    const ctaUrl = applyVars(rawCtaUrl ?? tpl.ctaUrl ?? '').trim().slice(0, 300);
    const theme = ['obsidian_gold', 'midnight_clean', 'light_executive', 'plain'].includes(rawTheme || tpl.theme)
      ? (rawTheme || tpl.theme)
      : (cfg.defaultTheme || 'obsidian_gold');
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(rawAccent || '')) ? rawAccent : /^#[0-9a-fA-F]{6}$/.test(String(tpl.accentColor || '')) ? tpl.accentColor : (cfg.accentColor || '#eebc45');
    const isLight = theme === 'light_executive';
    const outerBg = /^#[0-9a-fA-F]{6}$/.test(String(rawOuterBg || '')) ? rawOuterBg : /^#[0-9a-fA-F]{6}$/.test(String(tpl.outerBg || '')) ? tpl.outerBg : (isLight ? '#f3f4f6' : '#060606');
    const cardBg = /^#[0-9a-fA-F]{6}$/.test(String(rawCardBg || '')) ? rawCardBg : /^#[0-9a-fA-F]{6}$/.test(String(tpl.cardBg || '')) ? tpl.cardBg : (isLight ? '#ffffff' : theme === 'midnight_clean' ? '#101010' : '#0b0b0b');
    const textColor = /^#[0-9a-fA-F]{6}$/.test(String(rawTextColor || '')) ? rawTextColor : /^#[0-9a-fA-F]{6}$/.test(String(tpl.textColor || '')) ? tpl.textColor : (isLight ? '#374151' : '#d2d7e0');
    const borderRadius = ['0px', '4px', '10px', '14px'].includes(String(rawRadius || tpl.borderRadius)) ? String(rawRadius || tpl.borderRadius) : '5px';
    const fontFamily = ['Cairo', 'Tajawal', 'Arial'].includes(String(rawFont || tpl.fontFamily)) ? `${rawFont || tpl.fontFamily},Tajawal,Arial,sans-serif` : 'Cairo,Tajawal,Arial,sans-serif';
    const dir = (rawDir || tpl.dir) === 'ltr' ? 'ltr' : 'rtl';
    const textAlign = ['left', 'center', 'right'].includes(String(rawAlign || tpl.textAlign)) ? String(rawAlign || tpl.textAlign) : (dir === 'ltr' ? 'left' : 'right');
    const ctaBg = /^#[0-9a-fA-F]{6}$/.test(String(rawCtaBg || '')) ? rawCtaBg : /^#[0-9a-fA-F]{6}$/.test(String(tpl.ctaBg || '')) ? tpl.ctaBg : accent;
    const ctaColor = /^#[0-9a-fA-F]{6}$/.test(String(rawCtaColor || '')) ? rawCtaColor : /^#[0-9a-fA-F]{6}$/.test(String(tpl.ctaColor || '')) ? tpl.ctaColor : '#150f03';
    const effShowLogo = rawHeader ? showLogo : (tpl.showLogo !== undefined ? Boolean(tpl.showLogo) : showLogo);
    const effShowFooter = tpl.showFooter !== undefined ? Boolean(tpl.showFooter) : showFooter;
    const headerText = String(headerTextOverride(rawHeader, cfg)).trim().slice(0, 120);
    const footerText = String(rawFooter || cfg.brandFooter || 'EIGHTY EIGHT · القاهرة، مصر').trim().slice(0, 220);

    function headerTextOverride(h, c) { return h || c.brandHeader || c.fromName || 'EIGHTY EIGHT'; }

    const escHtml = (s) => String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const preheaderHtml = preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;">${escHtml(preheader)}</div>` : '';
    const logoHtml = effShowLogo ? `<div style="margin-bottom:12px;"><img src="https://88eg.xyz/assets/logo.png" alt="EIGHTY EIGHT" style="height:40px;width:auto;vertical-align:middle;"></div>` : '';
    const safeBodyHtml = escHtml(bodyText).replace(/\n/g, '<br>');
    const otpBoxHtml = otpCode
      ? `<div style="margin:18px 0;background:${isLight ? '#f3f4f6' : '#060606'};border:1px solid ${accent}88;border-radius:4px;padding:16px;text-align:center;font-size:30px;font-weight:800;letter-spacing:8px;color:${accent};direction:ltr;">${escHtml(otpCode)}</div>`
      : '';
    const infoHtml = infoLines
      ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;background:${isLight ? '#f8f9fa' : '#070707'};border:1px solid ${isLight ? '#e5e7eb' : 'rgba(255,255,255,.1)'};border-radius:4px;">${infoLines.split('\n').map((ln) => ln.trim()).filter(Boolean).map((ln) => {
          const [k, ...rest] = ln.split(':');
          const v = rest.join(':').trim();
          return v ? `<tr><td style="padding:8px 12px;font-size:12.5px;color:${isLight ? '#6b7280' : '#a1a7b3'};border-bottom:1px solid rgba(255,255,255,.06);width:36%;">${escHtml(k.trim())}</td><td style="padding:8px 12px;font-size:13px;font-weight:700;color:${isLight ? '#111827' : '#fff'};border-bottom:1px solid rgba(255,255,255,.06);">${escHtml(v)}</td></tr>`
            : `<tr><td colspan="2" style="padding:8px 12px;font-size:13px;">${escHtml(ln)}</td></tr>`;
        }).join('')}</table>`
      : '';
    const safeCta = ctaLabel && /^https?:\/\//i.test(ctaUrl)
      ? `<div style="margin-top:22px;"><a href="${escHtml(ctaUrl)}" style="display:inline-block;background:${ctaBg};color:${ctaColor};text-decoration:none;font-weight:800;padding:12px 24px;border-radius:${borderRadius};font-size:14px;">${escHtml(ctaLabel)}</a></div>`
      : '';
    const badgeHtml = badgeText
      ? `<span style="display:inline-block;padding:3px 10px;border-radius:3px;font-size:11px;font-weight:800;background:${accent}22;color:${accent};border:1px solid ${accent}55;margin-bottom:10px;">${escHtml(badgeText)}</span>`
      : '';
    const footerHtml = effShowFooter === false ? '' : `<hr style="border:0;border-top:1px solid ${isLight ? '#e5e7eb' : 'rgba(255,255,255,.08)'};margin:22px 0 12px;"><div style="font-size:12px;color:${isLight ? '#6b7280' : '#8e95a3'};">${escHtml(footerText)}</div>`;

    let html = '';
    if (!rawBody && tpl.customHtml && String(tpl.customHtml).trim()) {
      html = applyVars(String(tpl.customHtml)).replace(/\{\{otpBox\}\}/g, otpBoxHtml);
    } else if (theme === 'plain') {
      html = `${preheaderHtml}<div dir="${dir}" style="font-family:${fontFamily};text-align:${textAlign};font-size:14.5px;line-height:1.8;color:${textColor};">${logoHtml}${safeBodyHtml}${otpBoxHtml}${infoHtml}${safeCta}</div>`;
    } else if (isLight) {
      html = `${preheaderHtml}<div dir="${dir}" style="background:${outerBg};color:#111827;font-family:${fontFamily};padding:32px 18px;"><div style="max-width:580px;margin:0 auto;background:${cardBg};border:1px solid #e5e7eb;border-top:4px solid ${accent};border-radius:${borderRadius};padding:28px;text-align:${textAlign};">${logoHtml}<div style="font-size:14px;font-weight:800;color:#111827;margin-bottom:10px;">${escHtml(headerText)}</div>${badgeHtml}<h2 style="margin:0 0 12px;font-size:20px;color:#111827;">${escHtml(heading)}</h2><div style="color:${textColor};font-size:14.5px;line-height:1.85;">${safeBodyHtml}</div>${otpBoxHtml}${infoHtml}${safeCta}${footerHtml}</div></div>`;
    } else {
      html = `${preheaderHtml}<div dir="${dir}" style="background:${outerBg};color:#f5f6f8;font-family:${fontFamily};padding:32px 18px;"><div style="max-width:580px;margin:0 auto;background:${cardBg};border:1px solid ${accent}55;border-top:3px solid ${accent};border-radius:${borderRadius};padding:28px;text-align:${textAlign};">${logoHtml}<div style="font-size:14px;font-weight:800;color:${accent};letter-spacing:.03em;margin-bottom:10px;">${escHtml(headerText)}</div>${badgeHtml}<h2 style="margin:0 0 12px;font-size:20px;color:#ffffff;">${escHtml(heading)}</h2><div style="color:${textColor};font-size:14.5px;line-height:1.85;">${safeBodyHtml}</div>${otpBoxHtml}${infoHtml}${safeCta}${footerHtml}</div></div>`;
    }

    const text = ctaLabel && ctaUrl ? `${bodyText}\n\n${ctaLabel}: ${ctaUrl}` : bodyText;
    return { subject, html, text, from: `${cfg.fromName} <${cfg.fromPrefix}@88eg.xyz>` };
  }
  app.locals.eeRenderBrandedEmail = renderBrandedEmail;

  app.get('/api/admin/email-config', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, config: getEmailConfig() });
  });

  app.put('/api/admin/email-config', verifySameOrigin, requireAuth, requirePermission('settings.edit'), (req, res) => {
    const b = req.body || {};
    const cur = getEmailConfig();
    const next = {
      fromName: String(b.fromName ?? cur.fromName).trim().slice(0, 80) || 'EIGHTY EIGHT',
      fromPrefix: String(b.fromPrefix ?? cur.fromPrefix).trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'info',
      replyTo: String(b.replyTo ?? cur.replyTo).trim().slice(0, 120),
      brandHeader: String(b.brandHeader ?? cur.brandHeader).trim().slice(0, 120),
      brandFooter: String(b.brandFooter ?? cur.brandFooter).trim().slice(0, 220),
      accentColor: /^#[0-9a-fA-F]{6}$/.test(String(b.accentColor || '')) ? b.accentColor : cur.accentColor,
      defaultTheme: ['obsidian_gold', 'midnight_clean', 'light_executive', 'plain'].includes(b.defaultTheme) ? b.defaultTheme : (cur.defaultTheme || 'obsidian_gold'),
      templates: { ...cur.templates }
    };
    if (b.templates && typeof b.templates === 'object') {
      for (const k of Object.keys(DEFAULT_EMAIL_CONFIG.templates)) {
        if (b.templates[k] && typeof b.templates[k] === 'object') {
          const tIn = b.templates[k];
          const tPrev = cur.templates[k] || {};
          next.templates[k] = {
            ...tPrev,
            subject: String(tIn.subject ?? tPrev.subject).trim().slice(0, 200),
            heading: String(tIn.heading ?? tPrev.heading).trim().slice(0, 160),
            badge: String(tIn.badge ?? tPrev.badge ?? '').trim().slice(0, 60),
            body: String(tIn.body ?? tPrev.body).trim().slice(0, 4000),
            theme: ['obsidian_gold', 'midnight_clean', 'light_executive', 'plain'].includes(tIn.theme) ? tIn.theme : (tPrev.theme || 'obsidian_gold'),
            ctaLabel: String(tIn.ctaLabel ?? tPrev.ctaLabel ?? '').trim().slice(0, 60),
            ctaUrl: String(tIn.ctaUrl ?? tPrev.ctaUrl ?? '').trim().slice(0, 300),
            accentColor: /^#[0-9a-fA-F]{6}$/.test(String(tIn.accentColor || '')) ? tIn.accentColor : (tPrev.accentColor || ''),
            outerBg: /^#[0-9a-fA-F]{6}$/.test(String(tIn.outerBg || '')) ? tIn.outerBg : (tPrev.outerBg || ''),
            cardBg: /^#[0-9a-fA-F]{6}$/.test(String(tIn.cardBg || '')) ? tIn.cardBg : (tPrev.cardBg || ''),
            textColor: /^#[0-9a-fA-F]{6}$/.test(String(tIn.textColor || '')) ? tIn.textColor : (tPrev.textColor || ''),
            ctaBg: /^#[0-9a-fA-F]{6}$/.test(String(tIn.ctaBg || '')) ? tIn.ctaBg : (tPrev.ctaBg || ''),
            ctaColor: /^#[0-9a-fA-F]{6}$/.test(String(tIn.ctaColor || '')) ? tIn.ctaColor : (tPrev.ctaColor || ''),
            borderRadius: ['0px', '4px', '10px', '14px'].includes(String(tIn.borderRadius)) ? String(tIn.borderRadius) : (tPrev.borderRadius || '5px'),
            fontFamily: ['Cairo', 'Tajawal', 'Arial'].includes(String(tIn.fontFamily)) ? String(tIn.fontFamily) : (tPrev.fontFamily || 'Cairo'),
            dir: tIn.dir === 'ltr' ? 'ltr' : 'rtl',
            textAlign: ['left', 'center', 'right'].includes(String(tIn.textAlign)) ? String(tIn.textAlign) : (tPrev.textAlign || 'right'),
            showLogo: tIn.showLogo !== undefined ? Boolean(tIn.showLogo) : Boolean(tPrev.showLogo),
            showFooter: tIn.showFooter !== undefined ? Boolean(tIn.showFooter) : (tPrev.showFooter !== false),
            customHtml: typeof tIn.customHtml === 'string' ? tIn.customHtml.slice(0, 25000) : (tPrev.customHtml || '')
          };
        }
      }
    }
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('email_config', JSON.stringify(next), new Date().toISOString());
    logAudit(req, req.adminUser, 'email.config', 'email_config', 'تحديث قوالب وهوية البريد');
    res.json({ ok: true, config: next });
  });

  app.post('/api/admin/inbox/test', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), async (req, res) => {
    const sendMail = app.locals.eeSendCustomerEmail;
    if (!sendMail) return res.status(503).json({ error: 'مزود البريد غير مهيأ.' });
    const to = String(req.body?.to || req.adminUser?.email || '').trim().toLowerCase();
    const tplKey = String(req.body?.templateKey || 'welcome').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ error: 'بريد الاختبار غير صالح.' });
    const isOtpTpl = tplKey.startsWith('otp');
    const rendered = renderBrandedEmail({
      templateKey: tplKey,
      vars: {
        name: req.adminUser?.name || 'عميل VIP',
        code: '884920',
        bookingId: 'EE-2026-88',
        car: 'Mercedes-Benz S500',
        driverName: 'كابتن أحمد',
        status: 'مؤكد',
        note: 'رسالة تجريبية',
        message: 'هذا اختبار حي لقالب البريد.'
      },
      otpCode: isOtpTpl ? '884920' : ''
    });
    try {
      const result = await sendMail({ from: rendered.from, to, subject: rendered.subject, html: rendered.html, text: rendered.text });
      res.json({ ok: true, provider: result?.provider || 'sent' });
    } catch (err) {
      res.status(502).json({ error: err.message || 'تعذر إرسال بريد الاختبار.' });
    }
  });

  // ===== Manual Wallet & Coupons System =====
  app.post('/api/admin/customers/:id/wallet', verifySameOrigin, requireAuth, requirePermission('users.manage'), (req, res) => {
    const wallet = app.locals.eeCustomerWallet;
    if (!wallet) return res.status(503).json({ error: 'نظام المحفظة غير متاح.' });
    const id = String(req.params.id || '').trim();
    const mode = req.body?.mode === 'debit' ? 'debit' : 'credit';
    const rawAmt = Math.abs(Number(req.body?.amountUsd) || 0);
    const desc = String(req.body?.description || (mode === 'credit' ? 'شحن رصيد يدوي من الإدارة' : 'خصم يدوي من الإدارة')).trim();
    if (!rawAmt) return res.status(400).json({ error: 'يرجى إدخال مبلغ صحيح أكبر من 0.' });
    try {
      const r = wallet.adjust(id, mode === 'debit' ? -rawAmt : rawAmt, {
        type: mode,
        description: desc,
        adminEmail: req.adminUser.email
      });
      logAudit(req, req.adminUser, `wallet.${mode}`, id, `$${rawAmt} | ${desc}`);
      res.json(r);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/admin/wallet/transactions', requireAuth, requirePermission('users.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const wallet = app.locals.eeCustomerWallet;
    res.json({ ok: true, transactions: wallet ? wallet.getAllTransactions(150) : [] });
  });

  function validateCouponInternal(rawCode, subtotalUsd) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return { valid: false, error: 'أدخل كود الخصم.' };
    const row = adminDb.prepare('SELECT * FROM coupons WHERE code = ?').get(code);
    if (!row || !row.active) return { valid: false, error: 'كود الخصم غير صالح أو غير مفعّل.' };
    if (row.expires_at && row.expires_at < new Date().toISOString().slice(0, 10)) {
      return { valid: false, error: 'انتهت صلاحية كود الخصم.' };
    }
    if (row.usage_limit > 0 && row.used_count >= row.usage_limit) {
      return { valid: false, error: 'تم استنفاد الحد الأقصى لاستخدام هذا الكود.' };
    }
    const sub = Math.max(0, Number(subtotalUsd) || 0);
    if (row.min_order_usd > 0 && sub < row.min_order_usd) {
      return { valid: false, error: `الحد الأدنى للطلب لاستخدام هذا الكود هو $${row.min_order_usd}.` };
    }
    let discountUsd = row.type === 'fixed' ? Number(row.value) : (sub * Number(row.value)) / 100;
    if (row.max_discount_usd > 0) discountUsd = Math.min(discountUsd, Number(row.max_discount_usd));
    discountUsd = Math.round(Math.min(sub, Math.max(0, discountUsd)) * 100) / 100;
    return {
      valid: true,
      code: row.code,
      type: row.type,
      value: row.value,
      discountUsd,
      finalUsd: Math.max(0, Math.round((sub - discountUsd) * 100) / 100)
    };
  }

  app.locals.eeCoupons = {
    validate: validateCouponInternal,
    consume(code) {
      const c = String(code || '').trim().toUpperCase();
      if (!c) return;
      adminDb.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?').run(c);
    }
  };

  app.post('/api/coupons/validate', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const r = validateCouponInternal(req.body?.code, req.body?.subtotalUsd);
    if (!r.valid) return res.status(400).json({ ok: false, error: r.error });
    res.json({ ok: true, ...r });
  });

  app.get('/api/admin/coupons', requireAuth, requirePermission('bookings.view'), (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rows = adminDb.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
    res.json({ ok: true, coupons: rows });
  });

  app.post('/api/admin/coupons', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    const type = b.type === 'fixed' ? 'fixed' : 'percent';
    const value = Math.max(0.5, Number(b.value) || 0);
    if (!code || !value) return res.status(400).json({ error: 'كود الخصم والقيمة مطلوبان.' });
    adminDb.prepare(`
      INSERT INTO coupons (code, type, value, max_discount_usd, min_order_usd, usage_limit, used_count, expires_at, active, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, ?, ?)
      ON CONFLICT(code) DO UPDATE SET type = excluded.type, value = excluded.value, max_discount_usd = excluded.max_discount_usd,
        min_order_usd = excluded.min_order_usd, usage_limit = excluded.usage_limit, expires_at = excluded.expires_at, active = 1, notes = excluded.notes
    `).run(
      code, type, value, Math.max(0, Number(b.maxDiscountUsd) || 0), Math.max(0, Number(b.minOrderUsd) || 0),
      Math.max(0, Number(b.usageLimit) || 0), String(b.expiresAt || '').trim().slice(0, 20),
      String(b.notes || '').trim().slice(0, 200), new Date().toISOString()
    );
    logAudit(req, req.adminUser, 'coupons.save', code, `${type}:${value}`);
    res.json({ ok: true, code });
  });

  app.patch('/api/admin/coupons/:code', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const active = req.body?.active ? 1 : 0;
    adminDb.prepare('UPDATE coupons SET active = ? WHERE code = ?').run(active, code);
    res.json({ ok: true });
  });

  app.delete('/api/admin/coupons/:code', verifySameOrigin, requireAuth, requirePermission('bookings.manage'), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    adminDb.prepare('DELETE FROM coupons WHERE code = ?').run(code);
    logAudit(req, req.adminUser, 'coupons.delete', code, 'حذف كود خصم');
    res.json({ ok: true });
  });

  // ===== Full Dynamic Pricing Rules =====
  const DEFAULT_PRICING_RULES = {
    extraStopUsd: 8,
    weeklyDiscountPct: 12,
    weekendMultiplierPct: 0,
    defaultDepositUsd: 250,
    selfDriveDiscountPct: 20,
    driverDailyAddonUsd: 35,
    hourlyRateFactorPct: 22
  };

  function getPricingRules() {
    const row = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'pricing_rules'").get();
    if (!row) return DEFAULT_PRICING_RULES;
    try { return { ...DEFAULT_PRICING_RULES, ...JSON.parse(row.value || '{}') }; } catch { return DEFAULT_PRICING_RULES; }
  }

  app.get('/api/pricing-rules', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, rules: getPricingRules() });
  });

  function getAdvisorLimitsConfig() {
    const gRow = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'advisorGuestLimit'").get();
    const bRow = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'advisorAccountBonus'").get();
    const guestLimit = Math.max(0, Math.min(500, Number(gRow?.value ?? 5) || 0));
    const accountBonus = Math.max(0, Math.min(500, Number(bRow?.value ?? 10) || 0));
    return { guestLimit, accountBonus };
  }

  function resolveAdvisorUsageKey(req) {
    const custSess = typeof app.locals.eeGetCustomerSession === 'function' ? app.locals.eeGetCustomerSession(req) : null;
    if (custSess?.customer?.id) {
      return { key: `cust:${custSess.customer.id}`, authenticated: true };
    }
    return { key: `guest:${getClientIp(req)}`, authenticated: false };
  }

  app.locals.eeAdvisorQuota = {
    getStatus(req) {
      const { guestLimit, accountBonus } = getAdvisorLimitsConfig();
      const { key, authenticated } = resolveAdvisorUsageKey(req);
      const row = adminDb.prepare('SELECT used_count FROM advisor_usage WHERE usage_key = ?').get(key);
      const used = Number(row?.used_count || 0);
      const limit = authenticated ? (guestLimit + accountBonus) : guestLimit;
      return { used, limit, remaining: Math.max(0, limit - used), authenticated, guestLimit, accountBonus };
    },
    consume(req) {
      const { key } = resolveAdvisorUsageKey(req);
      const nowIso = new Date().toISOString();
      adminDb.prepare(`
        INSERT INTO advisor_usage (usage_key, used_count, updated_at) VALUES (?, 1, ?)
        ON CONFLICT(usage_key) DO UPDATE SET used_count = used_count + 1, updated_at = excluded.updated_at
      `).run(key, nowIso);
      return this.getStatus(req);
    }
  };

  app.put('/api/admin/pricing-rules', verifySameOrigin, requireAuth, requirePermission('settings.edit'), (req, res) => {
    const b = req.body || {};
    const cur = getPricingRules();
    const next = {
      extraStopUsd: Math.max(0, Number(b.extraStopUsd ?? cur.extraStopUsd) || 0),
      weeklyDiscountPct: Math.max(0, Math.min(70, Number(b.weeklyDiscountPct ?? cur.weeklyDiscountPct) || 0)),
      weekendMultiplierPct: Math.max(0, Math.min(100, Number(b.weekendMultiplierPct ?? cur.weekendMultiplierPct) || 0)),
      defaultDepositUsd: Math.max(0, Number(b.defaultDepositUsd ?? cur.defaultDepositUsd) || 0),
      selfDriveDiscountPct: Math.max(0, Math.min(70, Number(b.selfDriveDiscountPct ?? cur.selfDriveDiscountPct) || 0)),
      driverDailyAddonUsd: Math.max(0, Number(b.driverDailyAddonUsd ?? cur.driverDailyAddonUsd) || 0),
      hourlyRateFactorPct: Math.max(5, Math.min(100, Number(b.hourlyRateFactorPct ?? cur.hourlyRateFactorPct) || 22))
    };
    adminDb.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
      .run('pricing_rules', JSON.stringify(next), new Date().toISOString());
    logAudit(req, req.adminUser, 'pricing.rules', 'pricing_rules', JSON.stringify(next));
    res.json({ ok: true, rules: next });
  });

  // ===== Dedicated Driver Portal & Isolated Driver Auth =====
  try {
    const uCols = adminDb.prepare('PRAGMA table_info(admin_users)').all().map((c) => c.name);
    if (!uCols.includes('driver_availability')) adminDb.exec("ALTER TABLE admin_users ADD COLUMN driver_availability TEXT DEFAULT 'available'");
  } catch {}

  function setDriverCookie(res, rawToken, req) {
    const isHttps = req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https');
    res.setHeader('Set-Cookie', `${DRIVER_SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${isHttps ? '; Secure' : ''}`);
  }

  function clearDriverCookie(res) {
    res.setHeader('Set-Cookie', `${DRIVER_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  }

  function getDriverSessionUser(req) {
    const cookies = parseCookies(req.headers.cookie || '');
    const raw = cookies[DRIVER_SESSION_COOKIE];
    if (raw) {
      const h = hashToken(raw);
      const nowIso = new Date().toISOString();
      const row = adminDb.prepare(`
        SELECT u.* FROM admin_sessions s
        JOIN admin_users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1 AND u.role = 'driver'
      `).get(h, nowIso);
      if (row) return row;
    }
    // Also check active admin/staff session cookie (ee_admin_session)
    const adminSess = getSessionUser(req);
    if (adminSess && ['driver', 'developer', 'super_admin'].includes(adminSess.role)) {
      return adminSess;
    }
    // Also authenticate seamlessly via the main /account session (Google / OTP / Password)
    if (typeof app.locals.eeGetCustomerSession === 'function') {
      const custSess = app.locals.eeGetCustomerSession(req);
      const em = String(custSess?.email || custSess?.customer?.email || '').trim().toLowerCase();
      if (em) {
        const drv = adminDb.prepare("SELECT * FROM admin_users WHERE LOWER(email) = ? AND active = 1 AND role IN ('driver', 'developer', 'super_admin')").get(em);
        if (drv) return drv;
      }
    }
    return null;
  }
  app.locals.eeGetDriverSession = getDriverSessionUser;

  function requireDriverAuth(req, res, next) {
    const adm = getSessionUser(req);
    if (adm && adm.role !== 'driver') {
      req.driverUser = adm;
      req.isDriverAdmin = true;
      return next();
    }
    const drv = getDriverSessionUser(req);
    if (drv) {
      req.driverUser = drv;
      req.isDriverAdmin = Boolean(drv.role && drv.role !== 'driver');
      return next();
    }
    return res.status(401).json({ error: 'يرجى تسجيل الدخول بحسابك للوصول إلى منصة السائقين.' });
  }

  app.get('/driver-login', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (getDriverSessionUser(req) || getSessionUser(req)) return res.redirect(302, '/driver');
    return res.redirect(302, '/account?next=/driver');
  });

  app.get('/driver', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (!getDriverSessionUser(req) && !getSessionUser(req)) return res.redirect(302, '/account?next=/driver');
    res.sendFile(path.join(publicDir, 'driver.html'));
  });

  app.post('/api/driver/auth/login', verifySameOrigin, loginLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
    const user = adminDb.prepare('SELECT * FROM admin_users WHERE email = ? AND active = 1').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'بيانات الدخول غير صحيحة أو الحساب معطّل.' });
    }
    if (user.role !== 'driver') {
      return res.status(403).json({ error: 'هذه المنصة مخصصة للسائقين فقط. يرجى استخدام بوابة الإدارة (/login).' });
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    adminDb.prepare('INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(hashToken(rawToken), user.id, expiresAt, getClientIp(req), String(req.headers['user-agent'] || '').slice(0, 240), nowIso);
    adminDb.prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?').run(nowIso, user.id);
    setDriverCookie(res, rawToken, req);
    logAudit(req, user, 'driver.login', user.email, 'دخول منصة السائقين');
    res.json({ ok: true });
  });

  app.post('/api/driver/auth/logout', verifySameOrigin, (req, res) => {
    const cookies = parseCookies(req.headers.cookie || '');
    if (cookies[DRIVER_SESSION_COOKIE]) {
      adminDb.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashToken(cookies[DRIVER_SESSION_COOKIE]));
    }
    clearDriverCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/driver/me', requireDriverAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const drv = req.driverUser;
    const ranksMap = getDriverRanksMap();
    const fleet = readEditableJson(fleetPath, { cars: [] }).cars || [];
    const assignedCar = fleet.find((c) => c.id === drv.assigned_car_id) || null;
    const driversList = req.isDriverAdmin
      ? adminDb.prepare("SELECT id, name, driver_rank FROM admin_users WHERE role = 'driver' AND active = 1 ORDER BY name ASC").all()
          .map((d) => ({ id: d.id, name: d.name, rankLabel: ranksMap[d.driver_rank]?.label || 'سائق' }))
      : [];
    res.json({
      ok: true,
      isAdmin: Boolean(req.isDriverAdmin),
      driversList,
      driver: {
        id: drv.id,
        name: drv.name,
        email: drv.email,
        phone: drv.phone || '',
        rank: drv.driver_rank || 'certified_driver',
        rankLabel: req.isDriverAdmin ? 'صلاحية الإدارة الكاملة' : (ranksMap[drv.driver_rank]?.label || 'سائق معتمد'),
        availability: drv.driver_availability || 'available',
        assignedCar
      }
    });
  });

  app.patch('/api/driver/availability', verifySameOrigin, requireDriverAuth, (req, res) => {
    const avail = ['available', 'busy', 'off_duty'].includes(req.body?.availability) ? req.body.availability : 'available';
    adminDb.prepare('UPDATE admin_users SET driver_availability = ? WHERE id = ?').run(avail, req.driverUser.id);
    res.json({ ok: true, availability: avail });
  });

  app.get('/api/driver/tasks', requireDriverAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bdb = getBookingDb();
    const filterDriverId = req.isDriverAdmin ? String(req.query?.driverId || '').trim() : '';
    const rows = req.isDriverAdmin
      ? (filterDriverId
          ? bdb.prepare("SELECT * FROM booking_requests WHERE (driver_id = ? OR extra_drivers LIKE ?) AND status != 'cancelled' ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 200").all(filterDriverId, `%${filterDriverId}%`)
          : bdb.prepare("SELECT * FROM booking_requests WHERE status != 'cancelled' ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 200").all())
      : bdb.prepare(`
          SELECT * FROM booking_requests
          WHERE (driver_id = ? OR extra_drivers LIKE ?) AND status != 'cancelled'
          ORDER BY CASE WHEN pickup_date = '' THEN 1 ELSE 0 END, pickup_date ASC, pickup_time ASC, created_at DESC LIMIT 200
        `).all(req.driverUser.id, `%${req.driverUser.id}%`);
    res.json({
      ok: true,
      tasks: rows.map((row) => {
        let details = {};
        let extraCars = [];
        try { details = JSON.parse(row.details); } catch {}
        try { extraCars = JSON.parse(row.extra_cars || '[]'); } catch {}
        return {
          id: row.id,
          status: row.status || 'pending',
          driverStatus: row.driver_status || 'assigned',
          driverId: row.driver_id || '',
          driverName: row.driver_name || '',
          carName: row.car_name || details.car || '',
          extraCars: Array.isArray(extraCars) ? extraCars : [],
          serviceType: row.service_type || 'car',
          pickupDate: row.pickup_date || '',
          pickupTime: row.pickup_time || '',
          pickupLocation: row.pickup_location || '',
          dropoffLocation: row.dropoff_location || '',
          customerName: details.name || 'عميل VIP',
          customerPhone: details.phone || '',
          flightTicket: details.flightTicket || '',
          passengers: details.passengers || '',
          luggage: details.luggage || '',
          staffNotes: row.staff_notes || '',
          detailsText: details.details || ''
        };
      })
    });
  });

  app.patch('/api/driver/tasks/:id/status', verifySameOrigin, requireDriverAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const rawStatus = String(req.body?.driverStatus || '').trim();
    const driverStatus = rawStatus === 'on_the_way' ? 'en_route' : rawStatus;
    if (!DRIVER_TASK_STATUSES.includes(driverStatus)) {
      return res.status(400).json({ error: 'حالة المهمة غير صالحة.' });
    }
    const bdb = getBookingDb();
    const existing = bdb.prepare('SELECT * FROM booking_requests WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'المهمة غير موجودة.' });
    if (!req.isDriverAdmin && existing.driver_id !== req.driverUser.id && !String(existing.extra_drivers || '').includes(req.driverUser.id)) {
      return res.status(403).json({ error: 'هذه المهمة غير مسندة إليك.' });
    }
    let nextNotes = existing.staff_notes || '';
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (note) {
      const stamp = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      const actor = req.isDriverAdmin ? `الإدارة ${req.driverUser.name}` : `السائق ${req.driverUser.name}`;
      nextNotes = `${nextNotes ? nextNotes + '\n' : ''}[${actor} ${stamp}]: ${note}`.slice(-1000);
    }
    const nextBookingStatus = req.isDriverAdmin && ['pending', 'contacted', 'confirmed', 'completed', 'cancelled'].includes(req.body?.bookingStatus)
      ? req.body.bookingStatus
      : existing.status;
    bdb.prepare('UPDATE booking_requests SET driver_status = ?, status = ?, staff_notes = ? WHERE id = ?').run(driverStatus, nextBookingStatus, nextNotes, id);
    logAudit(req, req.driverUser, 'driver.portal_task_update', id, driverStatus);
    res.json({ ok: true, id, driverStatus, status: nextBookingStatus, staffNotes: nextNotes });
  });

  app.get('/api/driver/chats', requireDriverAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const svc = app.locals.eeDriverChatService;
    if (!svc) return res.json({ ok: true, threads: [] });
    const rows = svc.listForDriver(req.driverUser.id);
    res.json({
      ok: true,
      threads: rows.map((r) => ({
        id: r.id,
        subject: r.subject,
        category: r.category,
        customerName: r.customer_name,
        customerPhone: r.customer_phone || '',
        status: r.status,
        updatedAt: r.updated_at
      }))
    });
  });

  app.get('/api/driver/chats/:id/messages', requireDriverAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const svc = app.locals.eeDriverChatService;
    if (!svc) return res.status(404).json({ error: 'غير متاح' });
    const data = svc.getMessages(req.driverUser.id, String(req.params.id || '').trim());
    if (!data) return res.status(404).json({ error: 'المحادثة غير موجودة أو غير موجهة لك.' });
    res.json({ ok: true, ...data });
  });

  app.post('/api/driver/chats/:id/messages', verifySameOrigin, requireDriverAuth, async (req, res) => {
    const svc = app.locals.eeDriverChatService;
    if (!svc) return res.status(503).json({ error: 'غير متاح' });
    const body = String(req.body?.message || '').trim().slice(0, 2000);
    if (!body) return res.status(400).json({ error: 'يرجى كتابة الرسالة.' });
    const out = await svc.reply(req.driverUser, String(req.params.id || '').trim(), body);
    if (!out) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    res.json(out);
  });

  app.post('/api/driver/chats/ops', verifySameOrigin, requireDriverAuth, (req, res) => {
    const svc = app.locals.eeDriverChatService;
    if (!svc) return res.status(503).json({ error: 'غير متاح' });
    const subject = String(req.body?.subject || '').trim().slice(0, 140) || 'تواصل مباشر مع الإدارة';
    const body = String(req.body?.message || '').trim().slice(0, 2000);
    if (!body) return res.status(400).json({ error: 'يرجى كتابة نص الرسالة.' });
    const id = svc.createOpsDm(req.driverUser, subject, body);
    res.json({ ok: true, id });
  });
};
