const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const CUSTOMER_COOKIE = 'ee_customer_session';
const OAUTH_STATE_COOKIE = 'ee_google_oauth_state';
const SESSION_MAX_DAYS = 7;
const SESSION_TTL_MS = SESSION_MAX_DAYS * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const AVATAR_PRESETS = ['gold-monogram', 'obsidian-crown', 'vip-emblem', 'cairo-star'];

function parseUserAgentLabel(ua) {
  const s = String(ua || '');
  let os = 'جهاز غير معروف';
  if (/iphone/i.test(s)) os = 'iPhone';
  else if (/ipad/i.test(s)) os = 'iPad';
  else if (/android/i.test(s)) os = 'Android';
  else if (/windows/i.test(s)) os = 'Windows';
  else if (/macintosh|mac os x/i.test(s)) os = 'macOS';
  else if (/linux/i.test(s)) os = 'Linux';

  let browser = 'متصفح';
  if (/edg\//i.test(s)) browser = 'Edge';
  else if (/opr\/|opera/i.test(s)) browser = 'Opera';
  else if (/chrome|crios/i.test(s)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(s)) browser = 'Firefox';
  else if (/safari/i.test(s)) browser = 'Safari';

  return `${os} · ${browser}`;
}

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

function sha256(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

function base64Url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = function registerCustomerAuth(app, options) {
  const {
    readServerConfig,
    verifySameOrigin,
    createRateLimiter,
    getClientIp,
    publicDir
  } = options;

  const dbPath = process.env.EE_CUSTOMERS_DB || path.join(__dirname, 'customers.sqlite');
  const db = new DatabaseSync(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      password_hash TEXT,
      google_sub TEXT UNIQUE,
      avatar_url TEXT DEFAULT '',
      email_verified INTEGER NOT NULL DEFAULT 0,
      otp_enabled INTEGER NOT NULL DEFAULT 1,
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );
    CREATE TABLE IF NOT EXISTS customer_sessions (
      token_hash TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      ip TEXT,
      user_agent TEXT
    );
    CREATE TABLE IF NOT EXISTS customer_otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inbound_emails (
      id TEXT PRIMARY KEY,
      from_email TEXT NOT NULL,
      from_name TEXT DEFAULT '',
      to_email TEXT NOT NULL,
      subject TEXT DEFAULT '',
      text_body TEXT DEFAULT '',
      html_body TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'unread',
      reply_note TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sent_emails (
      id TEXT PRIMARY KEY,
      from_email TEXT NOT NULL,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      provider TEXT DEFAULT '',
      provider_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'sent',
      sent_by TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  function getConfig() {
    const cfg = typeof readServerConfig === 'function' ? readServerConfig() : {};
    return {
      googleClientId: String(process.env.GOOGLE_CLIENT_ID || cfg.googleClientId || '').trim(),
      googleClientSecret: String(process.env.GOOGLE_CLIENT_SECRET || cfg.googleClientSecret || '').trim(),
      resendApiKey: String(process.env.RESEND_API_KEY || cfg.resendApiKey || '').trim(),
      brevoApiKey: String(process.env.BREVO_API_KEY || cfg.brevoApiKey || '').trim(),
      mailFrom: String(process.env.EE_MAIL_FROM || cfg.mailFrom || 'EIGHTY EIGHT <noreply@88eg.xyz>').trim(),
      inboundEmailSecret: String(process.env.EE_INBOUND_EMAIL_SECRET || cfg.inboundEmailSecret || app.locals.eeInboundEmailSecret || '').trim()
    };
  }

  async function sendCustomerEmail({ from, to, subject, html, text }) {
    const cfg = getConfig();
    const mailCfg = typeof app.locals.eeGetEmailConfig === 'function' ? app.locals.eeGetEmailConfig() : null;
    const defaultFrom = mailCfg ? `${mailCfg.fromName} <${mailCfg.fromPrefix}@88eg.xyz>` : cfg.mailFrom;
    const senderFrom = from || defaultFrom;
    if (cfg.resendApiKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          'Content-Type': 'application/json'
        },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ from: senderFrom, to: [to], subject, html, text })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(`Resend failed (${res.status}): ${data?.message || ''}`);
      }
      return { ok: true, provider: 'resend', id: data.id || '' };
    }

    if (cfg.brevoApiKey) {
      const match = senderFrom.match(/^(.*)<([^>]+)>$/);
      const sender = match
        ? { name: match[1].trim(), email: match[2].trim() }
        : { name: 'EIGHTY EIGHT', email: senderFrom };
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': cfg.brevoApiKey,
          'Content-Type': 'application/json'
        },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          sender,
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(`Brevo failed (${res.status}): ${data?.message || ''}`);
      }
      return { ok: true, provider: 'brevo', id: data.messageId || '' };
    }

    // Local / unconfigured fallback: log clearly so admin can configure Resend/Brevo key
    console.log(`[mail-preview] From: ${senderFrom} | To: ${to} | Subject: ${subject}\n${text}`);
    return { ok: true, provider: 'console-preview', id: `preview-${Date.now()}` };
  }

  function buildOtpEmailHtml(name, code, purpose) {
    if (typeof app.locals.eeRenderBrandedEmail === 'function' && purpose !== 'reset_password') {
      const tplKey = purpose === 'login_otp' ? 'otp_login' : purpose === 'kick_session' ? 'otp_device' : 'otp_verify';
      const rendered = app.locals.eeRenderBrandedEmail({
        templateKey: tplKey,
        vars: { name: name || 'عميلنا العزيز', code },
        otpCode: code
      });
      return rendered.html;
    }
    let title = 'تأكيد البريد الإلكتروني';
    let desc = 'أهلاً بك في EIGHTY EIGHT! استخدم الرمز التالي لتأكيد بريدك الإلكتروني:';
    if (purpose === 'login_otp') {
      title = 'رمز تسجيل الدخول';
      desc = 'استخدم الرمز التالي لتسجيل الدخول إلى حسابك في EIGHTY EIGHT:';
    } else if (purpose === 'reset_password') {
      title = 'إعادة تعيين كلمة المرور';
      desc = 'وصلنا طلب لإعادة تعيين كلمة مرور حسابك. استخدم الرمز التالي لاختيار كلمة مرور جديدة:';
    } else if (purpose === 'kick_session') {
      title = 'تأكيد طرد جهاز من حسابك';
      desc = 'تم طلب تسجيل الخروج القسري لأحد الأجهزة المتصلة بحسابك. أدخل الرمز التالي لتأكيد الطرد:';
    }
    return `
      <div dir="rtl" style="background:#070708;color:#f5f6f8;font-family:Tajawal,Arial,sans-serif;padding:32px 20px;">
        <div style="max-width:520px;margin:0 auto;background:#0e0e11;border:1px solid rgba(238,188,69,.35);border-radius:14px;padding:28px;">
          <div style="font-size:18px;font-weight:800;color:#eebc45;margin-bottom:8px;">EIGHTY EIGHT</div>
          <h2 style="margin:0 0 10px;font-size:20px;color:#fff;">${escapeHtml(title)}</h2>
          <p style="margin:0 0 18px;color:#c9cfd8;font-size:14px;line-height:1.7;">مرحباً ${escapeHtml(name || 'عميلنا العزيز')}،<br>${escapeHtml(desc)}</p>
          <div style="background:#070708;border:1px solid rgba(238,188,69,.5);border-radius:10px;padding:16px;text-align:center;font-size:30px;font-weight:800;letter-spacing:8px;color:#eebc45;direction:ltr;">
            ${escapeHtml(code)}
          </div>
          <p style="margin:18px 0 0;color:#8e95a3;font-size:12.5px;">الرمز صالح لمدة 10 دقائق فقط. إذا لم تطلب هذا الرمز يمكنك تجاهل الرسالة.</p>
        </div>
      </div>
    `;
  }

  // Minimum password length is an admin setting (default 8).
  const minPw = () => (typeof app.locals.eePasswordMinLength === 'function' ? app.locals.eePasswordMinLength() : 8);

  function issueOtp(email, purpose) {
    const code = String(crypto.randomInt(100000, 999999));
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
    db.prepare('UPDATE customer_otps SET used = 1 WHERE email = ? AND purpose = ? AND used = 0').run(email, purpose);
    db.prepare(`
      INSERT INTO customer_otps (id, email, purpose, code_hash, attempts, expires_at, used, created_at)
      VALUES (?, ?, ?, ?, 0, ?, 0, ?)
    `).run(crypto.randomUUID(), email, purpose, sha256(code), expiresAt, nowIso);
    return code;
  }

  function verifyOtpCode(email, purpose, code) {
    const row = db.prepare(`
      SELECT * FROM customer_otps
      WHERE email = ? AND purpose = ? AND used = 0
      ORDER BY created_at DESC LIMIT 1
    `).get(email, purpose);
    if (!row) return { ok: false, error: 'لا يوجد رمز تحقق نشط، اطلب رمزاً جديداً.' };
    if (row.expires_at <= new Date().toISOString()) {
      db.prepare('UPDATE customer_otps SET used = 1 WHERE id = ?').run(row.id);
      return { ok: false, error: 'انتهت صلاحية رمز التحقق، اطلب رمزاً جديداً.' };
    }
    if (row.attempts >= 5) {
      db.prepare('UPDATE customer_otps SET used = 1 WHERE id = ?').run(row.id);
      return { ok: false, error: 'تم تجاوز عدد المحاولات المسموح، اطلب رمزاً جديداً.' };
    }
    const expected = Buffer.from(row.code_hash, 'hex');
    const actual = Buffer.from(sha256(String(code || '').trim()), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      db.prepare('UPDATE customer_otps SET attempts = attempts + 1 WHERE id = ?').run(row.id);
      return { ok: false, error: 'رمز التحقق غير صحيح.' };
    }
    db.prepare('UPDATE customer_otps SET used = 1 WHERE id = ?').run(row.id);
    return { ok: true };
  }

  function createCustomerSession(res, req, customerId) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    // Strict 7-day maximum lifetime from creation (cannot be extended beyond 7 days)
    const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
    const ua = String(req.headers['user-agent'] || '').slice(0, 240);
    const devLabel = parseUserAgentLabel(ua);

    db.prepare('DELETE FROM customer_sessions WHERE expires_at <= ?').run(nowIso);
    db.prepare(`
      INSERT INTO customer_sessions (token_hash, customer_id, created_at, expires_at, ip, user_agent, last_seen_at, device_label)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(sha256(rawToken), customerId, nowIso, expiresAt, getClientIp(req), ua, nowIso, devLabel);
    db.prepare('UPDATE customers SET last_login_at = ? WHERE id = ?').run(nowIso, customerId);

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieParts = [
      `${CUSTOMER_COOKIE}=${encodeURIComponent(rawToken)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
    ];
    if (isHttps) cookieParts.push('Secure');
    const cStr = cookieParts.join('; ');
    const prev = res.getHeader('Set-Cookie');
    if (!prev) res.setHeader('Set-Cookie', cStr);
    else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cStr]);
    else res.setHeader('Set-Cookie', [prev, cStr]);
  }

  function clearCustomerCookie(res) {
    res.setHeader('Set-Cookie', [
      `${CUSTOMER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      'ee_admin_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'
    ]);
  }

  const custCols = db.prepare('PRAGMA table_info(customers)').all().map((c) => c.name);
  if (!custCols.includes('otp_enabled')) db.exec('ALTER TABLE customers ADD COLUMN otp_enabled INTEGER NOT NULL DEFAULT 1');
  if (!custCols.includes('two_factor_enabled')) db.exec('ALTER TABLE customers ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0');
  if (!custCols.includes('country')) db.exec("ALTER TABLE customers ADD COLUMN country TEXT DEFAULT 'EG'");
  if (!custCols.includes('phone_country')) db.exec("ALTER TABLE customers ADD COLUMN phone_country TEXT DEFAULT '+20'");
  if (!custCols.includes('avatar_style')) db.exec("ALTER TABLE customers ADD COLUMN avatar_style TEXT DEFAULT 'default'");
  if (!custCols.includes('google_avatar_url')) db.exec("ALTER TABLE customers ADD COLUMN google_avatar_url TEXT DEFAULT ''");
  if (!custCols.includes('password_changed_at')) db.exec("ALTER TABLE customers ADD COLUMN password_changed_at TEXT DEFAULT ''");
  if (!custCols.includes('suspended')) db.exec('ALTER TABLE customers ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0');
  if (!custCols.includes('wallet_balance_usd')) db.exec('ALTER TABLE customers ADD COLUMN wallet_balance_usd REAL NOT NULL DEFAULT 0');
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount_usd REAL NOT NULL,
      balance_after REAL NOT NULL,
      description TEXT DEFAULT '',
      admin_email TEXT DEFAULT '',
      booking_id TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wallet_tx_cust ON wallet_transactions(customer_id, created_at);
  `);
  try {
    db.exec("UPDATE customers SET google_avatar_url = avatar_url WHERE google_sub IS NOT NULL AND avatar_url LIKE 'http%' AND (google_avatar_url IS NULL OR google_avatar_url = '')");
  } catch {}

  const sessCols = db.prepare('PRAGMA table_info(customer_sessions)').all().map((c) => c.name);
  if (!sessCols.includes('last_seen_at')) db.exec('ALTER TABLE customer_sessions ADD COLUMN last_seen_at TEXT');
  if (!sessCols.includes('device_label')) db.exec("ALTER TABLE customer_sessions ADD COLUMN device_label TEXT DEFAULT ''");

  function getCustomerSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[CUSTOMER_COOKIE];
    if (!rawToken) return null;
    const nowIso = new Date().toISOString();
    const row = db.prepare(`
      SELECT s.token_hash, s.created_at, s.expires_at, s.ip, s.user_agent, s.device_label, s.last_seen_at,
             c.id, c.email, c.name, c.phone, c.country, c.phone_country, c.avatar_url, c.avatar_style, c.google_avatar_url,
             c.email_verified, c.google_sub, c.password_hash, c.otp_enabled, c.two_factor_enabled,
             COALESCE(c.suspended, 0) AS suspended, COALESCE(c.wallet_balance_usd, 0) AS wallet_balance_usd
      FROM customer_sessions s
      JOIN customers c ON c.id = s.customer_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(sha256(rawToken), nowIso);
    if (!row || row.suspended) return null;
    // Enforce hard 7-day cap from created_at even if clock/DB differed
    if (Date.now() - new Date(row.created_at).getTime() > SESSION_TTL_MS) {
      db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(row.token_hash);
      return null;
    }
    const lastSeenMs = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
    if (!lastSeenMs || Date.now() - lastSeenMs > 60 * 1000) {
      try {
        db.prepare('UPDATE customer_sessions SET last_seen_at = ? WHERE token_hash = ?').run(nowIso, row.token_hash);
      } catch {}
    }
    return row;
  }

  app.locals.eeGetCustomerSession = getCustomerSession;
  app.locals.eeGetCustomerAvatarByEmail = (email) => {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return '';
    try {
      const r = db.prepare('SELECT avatar_url, google_avatar_url FROM customers WHERE lower(email) = ?').get(clean);
      return r?.avatar_url || r?.google_avatar_url || '';
    } catch {
      return '';
    }
  };
  app.locals.eeEnsureCustomerSessionForAdmin = (req, res, adminUser) => {
    const email = String(adminUser?.email || '').trim().toLowerCase();
    if (!email) return;
    let cust = db.prepare('SELECT id FROM customers WHERE lower(email) = ?').get(email);
    if (!cust) {
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO customers (id, email, name, phone, email_verified, otp_enabled, created_at)
        VALUES (?, ?, ?, ?, 1, 1, ?)
      `).run(id, email, adminUser.name || email.split('@')[0], adminUser.phone || '', new Date().toISOString());
      cust = { id };
    } else if (!cust.email_verified) {
      db.prepare('UPDATE customers SET email_verified = 1 WHERE id = ?').run(cust.id);
    }
    createCustomerSession(res, req, cust.id);
  };

  const authLimiter = createRateLimiter(12, 15 * 60 * 1000, 'محاولات كثيرة، يرجى الانتظار 15 دقيقة.');
  const otpSendLimiter = createRateLimiter(5, 10 * 60 * 1000, 'يرجى الانتظار قبل طلب رمز تحقق جديد.');

  function getFeatureControls() {
    return typeof app.locals.eeReadFeatureControls === 'function'
      ? app.locals.eeReadFeatureControls()
      : {};
  }

  // ===== Customer Auth Status & Profile =====
  app.get('/api/customer/auth/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getConfig();
    const controls = getFeatureControls();
    const customerAuthEnabled = controls.customerAuthEnabled !== false;
    const registrationEnabled = customerAuthEnabled && controls.customerRegistrationEnabled !== false;
    const googleEnabled = Boolean(cfg.googleClientId && cfg.googleClientSecret);
    const adminSess = (typeof app.locals.eeGetAdminSession === 'function'
      ? app.locals.eeGetAdminSession(req)
      : null) || (typeof app.locals.eeGetDriverSession === 'function'
      ? app.locals.eeGetDriverSession(req)
      : null);

    if (!customerAuthEnabled) {
      return res.json({
        authenticated: false,
        customerAuthEnabled: false,
        registrationEnabled: false,
        googleEnabled: false,
        isAdmin: Boolean(adminSess),
        adminRole: adminSess?.role || null,
        adminRoleLabel: adminSess?.roleLabel || null
      });
    }

    const c = getCustomerSession(req);
    if (!c) {
      return res.json({
        authenticated: false,
        customerAuthEnabled: true,
        registrationEnabled,
        googleEnabled,
        isAdmin: Boolean(adminSess),
        adminRole: adminSess?.role || null,
        adminRoleLabel: adminSess?.roleLabel || null
      });
    }
    const adminMatch = typeof app.locals.eeLookupAdminByEmail === 'function'
      ? app.locals.eeLookupAdminByEmail(c.email)
      : null;
    res.json({
      authenticated: true,
      customerAuthEnabled: true,
      registrationEnabled,
      googleEnabled,
      isAdmin: Boolean(adminMatch || adminSess),
      adminRole: adminMatch?.role || adminSess?.role || null,
      adminRoleLabel: adminMatch?.roleLabel || adminSess?.roleLabel || null,
      customer: {
        id: c.id,
        email: c.email,
        name: c.name,
        phone: c.phone || '',
        country: c.country || 'EG',
        phoneCountry: c.phone_country || '+20',
        avatarUrl: c.avatar_url || '',
        avatarStyle: c.avatar_style || 'default',
        googleAvatarUrl: c.google_avatar_url || '',
        emailVerified: Boolean(c.email_verified),
        hasGoogle: Boolean(c.google_sub),
        hasPassword: Boolean(c.password_hash),
        otpEnabled: c.otp_enabled !== 0,
        twoFactorEnabled: Boolean(c.two_factor_enabled),
        walletBalanceUsd: Math.round((Number(c.wallet_balance_usd) || 0) * 100) / 100,
        sessionExpiresAt: c.expires_at,
        isAdmin: Boolean(adminMatch),
        adminRole: adminMatch?.role || null,
        adminRoleLabel: adminMatch?.roleLabel || null
      }
    });
  });

  // ===== Email + Password Registration (with OTP Email Verification) =====
  app.post('/api/customer/auth/register', verifySameOrigin, authLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (getFeatureControls().customerRegistrationEnabled === false) {
      return res.status(403).json({ error: 'إنشاء الحسابات الجديدة متوقف حالياً من الإدارة.' });
    }
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const password = String(req.body?.password || '');

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < minPw() || password.length > 200) {
      return res.status(400).json({ error: `يرجى إدخال الاسم وبريد إلكتروني صحيح وكلمة مرور (${minPw()} أحرف على الأقل).` });
    }

    const existing = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (existing && existing.email_verified) {
      return res.status(409).json({ error: 'هذا البريد مسجل ومؤكد بالفعل. يمكنك تسجيل الدخول.' });
    }

    const nowIso = new Date().toISOString();
    if (existing) {
      db.prepare('UPDATE customers SET name = ?, phone = ?, password_hash = ? WHERE id = ?')
        .run(name, phone, hashPassword(password), existing.id);
    } else {
      db.prepare(`
        INSERT INTO customers (id, email, name, phone, password_hash, email_verified, created_at)
        VALUES (?, ?, ?, ?, ?, 0, ?)
      `).run(crypto.randomUUID(), email, name, phone, hashPassword(password), nowIso);
    }

    const code = issueOtp(email, 'verify_email');
    try {
      await sendCustomerEmail({
        to: email,
        subject: 'رمز تأكيد حسابك — EIGHTY EIGHT',
        html: buildOtpEmailHtml(name, code, 'verify_email'),
        text: `رمز تأكيد حسابك في EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق)`
      });
    } catch (err) {
      console.error('[customer-auth] register email error:', err.message);
      return res.status(502).json({ error: 'تعذر إرسال رسالة التحقق حالياً، حاول مرة أخرى.' });
    }

    res.json({ ok: true, requiresVerification: true, email });
  });

  // ===== Verify OTP (Email Verification or OTP Login) =====
  function notifyNewCustomer(c, via) {
    if (typeof app.locals.eeDispatchAdminNotification !== 'function' || !c) return;
    try {
      const phone = c.phone ? `${c.phone_country || ''}${c.phone}` : '';
      app.locals.eeDispatchAdminNotification({
        eventType: 'new_customer',
        title: `عميل جديد سجّل: ${c.name || c.email}`,
        body: `طريقة التسجيل: ${via}${phone ? ` · الجوال: ${phone}` : ''}`,
        linkTab: 'customers',
        refId: c.id,
        customer: { email: c.email, name: c.name, phone }
      });
    } catch {}
  }

  app.post('/api/customer/auth/verify-otp', verifySameOrigin, authLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const purpose = req.body?.purpose === 'login_otp' ? 'login_otp' : 'verify_email';
    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'أدخل البريد الإلكتروني ورمز التحقق المكوّن من 6 أرقام.' });
    }

    const check = verifyOtpCode(email, purpose, code);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (!customer) return res.status(404).json({ error: 'الحساب غير موجود.' });

    if (!customer.email_verified) {
      db.prepare('UPDATE customers SET email_verified = 1 WHERE id = ?').run(customer.id);
      // First confirmation of the e-mail = a real new customer (unconfirmed sign-ups never notify).
      notifyNewCustomer(customer, purpose === 'login_otp' ? 'رمز الدخول السريع' : 'البريد وكلمة المرور');
    }
    createCustomerSession(res, req, customer.id);
    const adminMatch = typeof app.locals.eeLookupAdminByEmail === 'function'
      ? app.locals.eeLookupAdminByEmail(customer.email)
      : null;
    res.json({
      ok: true,
      customer: {
        id: customer.id,
        email: customer.email,
        name: customer.name,
        isAdmin: Boolean(adminMatch)
      }
    });
  });

  app.post('/api/customer/auth/resend-otp', verifySameOrigin, otpSendLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const purpose = req.body?.purpose === 'login_otp' ? 'login_otp' : 'verify_email';
    const customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (!customer) return res.status(404).json({ error: 'البريد الإلكتروني غير مسجل.' });

    const code = issueOtp(email, purpose);
    try {
      await sendCustomerEmail({
        to: email,
        subject: purpose === 'login_otp' ? 'رمز تسجيل الدخول — EIGHTY EIGHT' : 'رمز تأكيد حسابك — EIGHTY EIGHT',
        html: buildOtpEmailHtml(customer.name, code, purpose),
        text: `رمزك في EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق)`
      });
    } catch {
      return res.status(502).json({ error: 'تعذر إرسال الرمز، حاول لاحقاً.' });
    }
    res.json({ ok: true });
  });

  // ===== Email + Password Login =====
  app.post('/api/customer/auth/login', verifySameOrigin, authLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
    }
    let customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    let verifiedByCustomer = Boolean(customer && customer.password_hash && verifyPassword(password, customer.password_hash));
    if (!verifiedByCustomer) {
      const adminCred = typeof app.locals.eeVerifyAdminCredentials === 'function'
        ? app.locals.eeVerifyAdminCredentials(email, password)
        : null;
      if (!adminCred) {
        return res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
      }
      if (!customer) {
        const id = crypto.randomUUID();
        db.prepare(`
          INSERT INTO customers (id, email, name, phone, password_hash, email_verified, otp_enabled, created_at)
          VALUES (?, ?, ?, ?, ?, 1, 1, ?)
        `).run(id, email, adminCred.name || email.split('@')[0], adminCred.phone || '', hashPassword(password), new Date().toISOString());
        customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
      } else {
        db.prepare('UPDATE customers SET password_hash = ?, email_verified = 1 WHERE id = ?')
          .run(hashPassword(password), customer.id);
        customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id);
      }
      verifiedByCustomer = true;
    }
    if (!customer.email_verified) {
      const code = issueOtp(email, 'verify_email');
      try {
        await sendCustomerEmail({
          to: email,
          subject: 'تأكيد حسابك — EIGHTY EIGHT',
          html: buildOtpEmailHtml(customer.name, code, 'verify_email'),
          text: `رمز تأكيد حسابك في EIGHTY EIGHT هو: ${code}`
        });
      } catch {}
      return res.status(403).json({ requiresVerification: true, purpose: 'verify_email', email, error: 'يجب تأكيد بريدك الإلكتروني أولاً. تم إرسال رمز تحقق لبريدك.' });
    }
    if (customer.otp_enabled !== 0) {
      const code = issueOtp(email, 'login_otp');
      try {
        await sendCustomerEmail({
          to: email,
          subject: 'رمز التحقق للدخول (OTP) — EIGHTY EIGHT',
          html: buildOtpEmailHtml(customer.name, code, 'login_otp'),
          text: `رمز التحقق للدخول إلى EIGHTY EIGHT هو: ${code}`
        });
      } catch {}
      return res.status(403).json({ requiresVerification: true, purpose: 'login_otp', email, error: 'تم التحقق من كلمة المرور. أدخل رمز التحقق (OTP) المرسل لبريدك.' });
    }

    createCustomerSession(res, req, customer.id);
    const adminMatch = typeof app.locals.eeLookupAdminByEmail === 'function'
      ? app.locals.eeLookupAdminByEmail(customer.email)
      : null;
    res.json({
      ok: true,
      customer: {
        id: customer.id,
        email: customer.email,
        name: customer.name,
        isAdmin: Boolean(adminMatch)
      }
    });
  });

  // Lets the admin panel e-mail a reset code to a customer.
  app.locals.eeSendCustomerReset = async (rawEmail) => {
    const email = String(rawEmail || '').trim().toLowerCase();
    const customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (!customer) throw new Error('not found');
    const code = issueOtp(email, 'reset_password');
    await sendCustomerEmail({
      to: email,
      subject: 'رمز إعادة تعيين كلمة المرور — EIGHTY EIGHT',
      html: buildOtpEmailHtml(customer.name, code, 'reset_password'),
      text: `رمز إعادة تعيين كلمة المرور في EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق). افتح صفحة الدخول واختر "نسيت كلمة المرور؟".`
    });
  };

  // ===== Forgot / reset password (e-mail code) =====
  // The answer is the same whether or not the e-mail has an account, so it can't be used to probe for customers.
  app.post('/api/customer/auth/forgot-password', verifySameOrigin, otpSendLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
    }
    const customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (customer && !customer.suspended) {
      const code = issueOtp(email, 'reset_password');
      try {
        await sendCustomerEmail({
          to: email,
          subject: 'رمز إعادة تعيين كلمة المرور — EIGHTY EIGHT',
          html: buildOtpEmailHtml(customer.name, code, 'reset_password'),
          text: `رمز إعادة تعيين كلمة المرور في EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق). إذا لم تطلبه تجاهل الرسالة.`
        });
      } catch (err) {
        console.error('[customer-auth] reset email error:', err.message);
      }
    }
    res.json({ ok: true, email });
  });

  app.post('/api/customer/auth/reset-password', verifySameOrigin, authLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'أدخل رمز التحقق المكوّن من 6 أرقام.' });
    }
    if (newPassword.length < minPw() || newPassword.length > 200) {
      return res.status(400).json({ error: `كلمة المرور الجديدة يجب أن لا تقل عن ${minPw()} أحرف.` });
    }
    const check = verifyOtpCode(email, 'reset_password', code);
    if (!check.ok) return res.status(400).json({ error: check.error });
    const customer = db.prepare('SELECT id FROM customers WHERE email = ?').get(email);
    if (!customer) return res.status(400).json({ error: 'رمز التحقق غير صحيح.' });
    // Owning the mailbox proves the e-mail, and every signed-in device is dropped so a stolen session can't outlive the reset.
    db.prepare('UPDATE customers SET password_hash = ?, email_verified = 1, password_changed_at = ? WHERE id = ?').run(hashPassword(newPassword), new Date().toISOString(), customer.id);
    db.prepare('DELETE FROM customer_sessions WHERE customer_id = ?').run(customer.id);
    res.json({ ok: true });
  });

  // ===== Passwordless Email OTP Login =====
  app.post('/api/customer/auth/request-otp-login', verifySameOrigin, otpSendLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
    }
    let customer = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
    if (customer && customer.otp_enabled === 0) {
      return res.status(403).json({ error: 'الدخول السريع برمز OTP معطّل من إعدادات هذا الحساب. استخدم كلمة المرور أو Google.' });
    }
    if (!customer) {
      if (getFeatureControls().customerRegistrationEnabled === false) {
        return res.status(403).json({ error: 'إنشاء الحسابات الجديدة متوقف حالياً من الإدارة.' });
      }
      const id = crypto.randomUUID();
      const name = email.split('@')[0];
      db.prepare('INSERT INTO customers (id, email, name, email_verified, created_at) VALUES (?, ?, ?, 0, ?)')
        .run(id, email, name, new Date().toISOString());
      customer = { id, email, name };
    }
    const code = issueOtp(email, 'login_otp');
    try {
      await sendCustomerEmail({
        to: email,
        subject: 'رمز تسجيل الدخول السريع — EIGHTY EIGHT',
        html: buildOtpEmailHtml(customer.name, code, 'login_otp'),
        text: `رمز تسجيل الدخول السريع إلى EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق)`
      });
    } catch {
      return res.status(502).json({ error: 'تعذر إرسال رمز الدخول، حاول لاحقاً.' });
    }
    res.json({ ok: true, email });
  });

  // ===== Google OAuth 2.0 (with PKCE + State) =====
  app.get('/api/customer/auth/google', (req, res) => {
    const cfg = getConfig();
    if (!cfg.googleClientId || !cfg.googleClientSecret) {
      return res.redirect('/account?error=google_not_configured');
    }
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const redirectUri = `${proto}://${req.headers.host}/api/customer/auth/google/callback`;
    const state = base64Url(crypto.randomBytes(24));
    const verifier = base64Url(crypto.randomBytes(32));
    const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());

    const mode = req.query.mode === 'link' ? 'link' : 'login';
    const nextRaw = String(req.query.next || '').trim();
    const safeNext = /^\/[a-zA-Z0-9/_-]*$/.test(nextRaw) ? nextRaw : '/account';
    const loggedCust = mode === 'link' ? getCustomerSession(req) : null;
    const payload = JSON.stringify({ state, verifier, redirectUri, mode, linkUserId: loggedCust?.id || '', next: safeNext, exp: Date.now() + 10 * 60 * 1000 });
    const sig = sha256(payload + cfg.googleClientSecret);
    res.setHeader('Set-Cookie', `${OAUTH_STATE_COOKIE}=${encodeURIComponent(base64Url(Buffer.from(payload)) + '.' + sig)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`);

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

  app.get('/api/customer/auth/google/callback', async (req, res) => {
    const cfg = getConfig();
    const cookies = parseCookies(req.headers.cookie);
    res.setHeader('Set-Cookie', `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);

    try {
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      const rawCookie = cookies[OAUTH_STATE_COOKIE] || '';
      const [b64, sig] = rawCookie.split('.');
      if (!code || !state || !b64 || !sig) return res.redirect('/account?error=google_failed');

      const jsonStr = Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
      if (sha256(jsonStr + cfg.googleClientSecret) !== sig) return res.redirect('/account?error=google_failed');
      const saved = JSON.parse(jsonStr);
      if (saved.state !== state || saved.exp < Date.now()) return res.redirect('/account?error=google_expired');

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
      if (!tokenRes.ok) return res.redirect('/account?error=google_token');
      const tokens = await tokenRes.json();

      const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` }
      });
      if (!infoRes.ok) return res.redirect('/account?error=google_profile');
      const profile = await infoRes.json();
      const email = String(profile.email || '').trim().toLowerCase();
      if (!email || !profile.sub) return res.redirect('/account?error=google_email');

      let customer = db.prepare('SELECT * FROM customers WHERE google_sub = ? OR email = ?').get(profile.sub, email);
      const nowIso = new Date().toISOString();
      const shouldPreserveCustomAvatar = customer && customer.avatar_style && !['default', 'google'].includes(customer.avatar_style);
      if (saved.mode === 'link' && saved.linkUserId) {
        const conflict = db.prepare('SELECT id FROM customers WHERE google_sub = ? AND id != ?').get(profile.sub, saved.linkUserId);
        if (conflict) return res.redirect('/account?error=google_already_linked');
        const linkCust = db.prepare('SELECT * FROM customers WHERE id = ?').get(saved.linkUserId);
        if (!linkCust) return res.redirect('/account?error=google_failed');
        const googlePic = profile.picture || linkCust.google_avatar_url || '';
        const keepCustom = linkCust.avatar_style && !['default', 'google'].includes(linkCust.avatar_style);
        const nextAvatar = keepCustom ? linkCust.avatar_url : (googlePic || linkCust.avatar_url || '');
        db.prepare('UPDATE customers SET google_sub = ?, avatar_url = ?, google_avatar_url = ?, email_verified = 1 WHERE id = ?')
          .run(profile.sub, nextAvatar, googlePic, linkCust.id);
        return res.redirect('/account?linked=google');
      }

      if (customer) {
        if (customer.suspended) return res.redirect('/account?error=account_suspended');
        const googlePic = profile.picture || customer.google_avatar_url || '';
        const nextAvatar = shouldPreserveCustomAvatar ? customer.avatar_url : (googlePic || customer.avatar_url || '');
        db.prepare('UPDATE customers SET google_sub = ?, name = ?, avatar_url = ?, google_avatar_url = ?, email_verified = 1 WHERE id = ?')
          .run(profile.sub, profile.name || customer.name, nextAvatar, googlePic, customer.id);
      } else {
        if (getFeatureControls().customerRegistrationEnabled === false) {
          return res.redirect('/account?error=registration_disabled');
        }
        const id = crypto.randomUUID();
        db.prepare(`
          INSERT INTO customers (id, email, name, google_sub, avatar_url, google_avatar_url, email_verified, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        `).run(id, email, profile.name || email.split('@')[0], profile.sub, profile.picture || '', profile.picture || '', nowIso);
        customer = { id };
        notifyNewCustomer({ id, email, name: profile.name || email.split('@')[0] }, 'Google');
      }

      createCustomerSession(res, req, customer.id);
      const targetNext = typeof saved.next === 'string' && /^\/[a-zA-Z0-9/_-]*$/.test(saved.next) ? saved.next : '/account';
      res.redirect(targetNext);
    } catch {
      res.redirect('/account?error=google_failed');
    }
  });

  app.post('/api/customer/auth/google/unlink', verifySameOrigin, (req, res) => {
    const cust = getCustomerSession(req);
    if (!cust) return res.status(401).json({ error: 'غير مسجل الدخول' });
    if (!cust.password_hash) {
      return res.status(400).json({ error: 'أضف كلمة مرور لحسابك أولاً قبل فك ربط Google.' });
    }
    db.prepare("UPDATE customers SET google_sub = NULL, google_avatar_url = '', avatar_style = CASE WHEN avatar_style = 'google' THEN 'default' ELSE avatar_style END WHERE id = ?").run(cust.id);
    res.json({ ok: true });
  });

  app.post('/api/customer/auth/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[CUSTOMER_COOKIE];
    if (rawToken) {
      db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(sha256(rawToken));
    }
    const adminRaw = cookies.ee_admin_session;
    if (adminRaw && app.locals.eeAdminDb) {
      try {
        app.locals.eeAdminDb.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(sha256(adminRaw));
      } catch {}
    }
    clearCustomerCookie(res);
    res.json({ ok: true });
  });

  app.patch('/api/customer/profile', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 120) : c.name;
    const phone = req.body?.phone !== undefined ? String(req.body.phone).trim().slice(0, 32) : (c.phone || '');
    const country = req.body?.country !== undefined ? String(req.body.country).trim().toUpperCase().slice(0, 40) : (c.country || 'EG');
    const phoneCountry = req.body?.phoneCountry !== undefined ? String(req.body.phoneCountry).trim().slice(0, 10) : (c.phone_country || '+20');
    const otpEnabled = req.body?.otpEnabled !== undefined ? (req.body.otpEnabled ? 1 : 0) : (c.otp_enabled ?? 1);
    const twoFactorEnabled = req.body?.twoFactorEnabled !== undefined ? (req.body.twoFactorEnabled ? 1 : 0) : (c.two_factor_enabled ?? 0);
    if (!name) return res.status(400).json({ error: 'الاسم الكامل مطلوب.' });
    db.prepare('UPDATE customers SET name = ?, phone = ?, country = ?, phone_country = ?, otp_enabled = ?, two_factor_enabled = ? WHERE id = ?')
      .run(name, phone, country || 'EG', phoneCountry || '+20', otpEnabled, twoFactorEnabled, c.id);
    res.json({
      ok: true,
      name,
      phone,
      country: country || 'EG',
      phoneCountry: phoneCountry || '+20',
      otpEnabled: Boolean(otpEnabled),
      twoFactorEnabled: Boolean(twoFactorEnabled)
    });
  });

  app.post('/api/customer/avatar', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });

    const mode = String(req.body?.mode || '').trim();
    const avatarDir = path.join(publicDir, 'uploads', 'avatars');

    if (mode === 'upload') {
      const dataUrl = String(req.body?.dataUrl || '').trim();
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        return res.status(400).json({ error: 'صيغة الصورة غير مدعومة (استخدم PNG أو JPG أو WebP).' });
      }
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (!buf.length || buf.length > 350 * 1024) {
        return res.status(400).json({ error: 'حجم الصورة كبير جداً (الحد الأقصى 350 كيلوبايت).' });
      }
      fs.mkdirSync(avatarDir, { recursive: true });
      for (const oldExt of ['png', 'jpg', 'webp']) {
        const oldPath = path.join(avatarDir, `${c.id}.${oldExt}`);
        if (fs.existsSync(oldPath)) {
          try { fs.unlinkSync(oldPath); } catch {}
        }
      }
      const filename = `${c.id}.${ext}`;
      fs.writeFileSync(path.join(avatarDir, filename), buf);
      const avatarUrl = `/uploads/avatars/${filename}?t=${Date.now()}`;
      db.prepare('UPDATE customers SET avatar_url = ?, avatar_style = ? WHERE id = ?')
        .run(avatarUrl, 'custom', c.id);
      return res.json({ ok: true, avatarUrl, avatarStyle: 'custom' });
    }

    if (mode === 'google') {
      const googleUrl = String(c.google_avatar_url || '').trim();
      if (!googleUrl) {
        return res.status(400).json({ error: 'لا توجد صورة Google محفوظة لهذا الحساب. سجّل الدخول عبر Google مرة لاستيراد صورتك.' });
      }
      db.prepare('UPDATE customers SET avatar_url = ?, avatar_style = ? WHERE id = ?')
        .run(googleUrl, 'google', c.id);
      return res.json({ ok: true, avatarUrl: googleUrl, avatarStyle: 'google' });
    }

    if (mode === 'reset' || mode === 'default') {
      db.prepare('UPDATE customers SET avatar_url = ?, avatar_style = ? WHERE id = ?')
        .run('', 'default', c.id);
      return res.json({ ok: true, avatarUrl: '', avatarStyle: 'default' });
    }

    return res.status(400).json({ error: 'نوع العملية غير صالح.' });
  });

  app.get('/api/customer/sessions', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });

    const nowIso = new Date().toISOString();
    const rows = db.prepare(`
      SELECT token_hash, created_at, expires_at, ip, user_agent, device_label, last_seen_at
      FROM customer_sessions
      WHERE customer_id = ? AND expires_at > ?
      ORDER BY COALESCE(last_seen_at, created_at) DESC
    `).all(c.id, nowIso);

    const sessions = rows.map((r) => ({
      id: r.token_hash.slice(0, 16),
      deviceLabel: r.device_label || parseUserAgentLabel(r.user_agent),
      ip: r.ip || '—',
      createdAt: r.created_at,
      lastSeenAt: r.last_seen_at || r.created_at,
      expiresAt: r.expires_at,
      isCurrent: r.token_hash === c.token_hash
    }));
    res.json({ ok: true, sessions });
  });

  app.post('/api/customer/sessions/request-kick-otp', verifySameOrigin, otpSendLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });

    const sessionId = String(req.body?.sessionId || '').trim();
    if (!/^[a-f0-9]{16}$/i.test(sessionId)) {
      return res.status(400).json({ error: 'معرّف الجلسة غير صالح.' });
    }
    const target = db.prepare(`
      SELECT token_hash FROM customer_sessions
      WHERE customer_id = ? AND substr(token_hash, 1, 16) = ? AND expires_at > ?
    `).get(c.id, sessionId, new Date().toISOString());

    if (!target) {
      return res.status(404).json({ error: 'الجلسة غير موجودة أو منتهية.' });
    }
    if (target.token_hash === c.token_hash) {
      return res.status(400).json({ error: 'لا يمكنك طرد الجهاز الحالي من هنا، استخدم تسجيل الخروج.' });
    }

    const code = issueOtp(c.email, 'kick_session');
    try {
      await sendCustomerEmail({
        to: c.email,
        subject: 'تأكيد طرد جهاز من حسابك (OTP) — EIGHTY EIGHT',
        html: buildOtpEmailHtml(c.name, code, 'kick_session'),
        text: `رمز تأكيد طرد الجهاز من حسابك في EIGHTY EIGHT هو: ${code} (صالح لمدة 10 دقائق)`
      });
    } catch {
      return res.status(502).json({ error: 'تعذر إرسال رمز التأكيد لبريدك، حاول لاحقاً.' });
    }
    res.json({ ok: true, email: c.email });
  });

  app.post('/api/customer/sessions/kick', verifySameOrigin, authLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });

    const sessionId = String(req.body?.sessionId || '').trim();
    const code = String(req.body?.code || '').trim();
    if (!/^[a-f0-9]{16}$/i.test(sessionId) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'أدخل رمز التحقق المكوّن من 6 أرقام.' });
    }

    const check = verifyOtpCode(c.email, 'kick_session', code);
    if (!check.ok) return res.status(400).json({ error: check.error });

    const info = db.prepare(`
      DELETE FROM customer_sessions
      WHERE customer_id = ? AND substr(token_hash, 1, 16) = ? AND token_hash != ?
    `).run(c.id, sessionId, c.token_hash);

    if (!info.changes) {
      return res.status(404).json({ error: 'لم يتم العثور على جلسة قابلة للطرد.' });
    }
    res.json({ ok: true });
  });

  app.post('/api/customer/password', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < minPw() || newPassword.length > 200) {
      return res.status(400).json({ error: `كلمة المرور الجديدة يجب أن لا تقل عن ${minPw()} أحرف.` });
    }
    if (c.password_hash && !verifyPassword(currentPassword, c.password_hash)) {
      return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
    }
    db.prepare('UPDATE customers SET password_hash = ?, password_changed_at = ? WHERE id = ?').run(hashPassword(newPassword), new Date().toISOString(), c.id);
    res.json({ ok: true });
  });

  // ===== Customer My Bookings & Refund Requests =====
  app.locals.eeCustomerWallet = {
    getBalance(customerId) {
      const r = db.prepare('SELECT COALESCE(wallet_balance_usd, 0) AS b FROM customers WHERE id = ?').get(String(customerId || ''));
      return Math.round((Number(r?.b) || 0) * 100) / 100;
    },
    adjust(customerId, deltaUsd, { type = 'credit', description = '', adminEmail = '', bookingId = '' } = {}) {
      const cid = String(customerId || '').trim();
      const row = db.prepare('SELECT id, COALESCE(wallet_balance_usd, 0) AS b FROM customers WHERE id = ?').get(cid);
      if (!row) throw new Error('العميل غير موجود.');
      const amt = Math.round((Number(deltaUsd) || 0) * 100) / 100;
      if (!amt) throw new Error('المبلغ يجب أن لا يساوي صفراً.');
      const next = Math.round((Number(row.b) + amt) * 100) / 100;
      if (next < 0) throw new Error('رصيد المحفظة غير كافٍ لهذه العملية.');
      db.prepare('UPDATE customers SET wallet_balance_usd = ? WHERE id = ?').run(next, cid);
      const txId = crypto.randomUUID();
      db.prepare(`
        INSERT INTO wallet_transactions (id, customer_id, type, amount_usd, balance_after, description, admin_email, booking_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(txId, cid, type, amt, next, String(description || '').slice(0, 220), String(adminEmail || '').slice(0, 120), String(bookingId || '').slice(0, 80), new Date().toISOString());
      return { ok: true, txId, balanceUsd: next };
    },
    getTransactions(customerId, limit = 50) {
      return db.prepare('SELECT * FROM wallet_transactions WHERE customer_id = ? ORDER BY created_at DESC LIMIT ?').all(String(customerId || ''), limit);
    },
    getAllTransactions(limit = 120) {
      return db.prepare(`
        SELECT w.*, c.name AS customer_name, c.email AS customer_email
        FROM wallet_transactions w
        LEFT JOIN customers c ON c.id = w.customer_id
        ORDER BY w.created_at DESC LIMIT ?
      `).all(limit);
    }
  };

  app.get('/api/customer/wallet', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cust = getCustomerSession(req);
    if (!cust) return res.status(401).json({ error: 'يرجى تسجيل الدخول' });
    res.json({
      ok: true,
      balanceUsd: Math.round((Number(cust.wallet_balance_usd) || 0) * 100) / 100,
      transactions: app.locals.eeCustomerWallet.getTransactions(cust.id, 60)
    });
  });

  app.get('/api/customer/bookings', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const c = getCustomerSession(req);
    if (!c) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });

    const bookings = [];
    const refunds = [];
    try {
      const bdb = new DatabaseSync(process.env.EE_BOOKING_DB || path.join(__dirname, 'booking-requests.sqlite'), { readOnly: true });
      let rows = [];
      // Pre-filter in SQL on e-mail / phone tail so older bookings are not cut off by a global LIMIT.
      const tail = String(c.phone || '').replace(/\D/g, '').slice(-8);
      try {
        rows = bdb.prepare('SELECT * FROM booking_requests WHERE LOWER(details) LIKE ? OR (? != \'\' AND details LIKE ?) ORDER BY created_at DESC LIMIT 200')
          .all(`%${String(c.email || '').toLowerCase()}%`, tail, `%${tail}%`);
      } finally { bdb.close(); }
      for (const r of rows) {
        let parsed = {};
        try { parsed = JSON.parse(r.details); } catch {}
        const matchPhone = tail.length >= 7 && parsed.phone && String(parsed.phone).replace(/\D/g, '').includes(tail);
        const matchEmail = parsed.email && String(parsed.email).toLowerCase() === c.email;
        if (matchEmail || matchPhone) {
          bookings.push({
            id: r.id,
            createdAt: r.created_at,
            status: r.status || (r.confirmed_at ? 'confirmed' : 'pending'),
            driverStatus: r.driver_status || '',
            driverName: r.driver_id ? (r.driver_name || '') : '',
            car: r.car_name || parsed.car || '',
            serviceType: r.service_type || parsed.serviceType || '',
            // Booking-link forms store the trip as arrivalDate/address/flight, the main form as pickup*.
            pickupDate: r.pickup_date || parsed.pickupDate || parsed.arrivalDate || parsed.date || '',
            pickupTime: r.pickup_time || parsed.pickupTime || parsed.arrivalTime || parsed.time || '',
            pickupLocation: r.pickup_location || parsed.pickupLocation || parsed.address || '',
            dropoffLocation: r.dropoff_location || parsed.dropoffLocation || '',
            flight: parsed.flightTicket || parsed.flight || '',
            durationDays: Number(parsed.durationDays) || 0,
            passengers: Number(parsed.passengers) || 0,
            priceUsd: Number(r.price_usd) || Number(parsed.finalPriceUsd) || Number(parsed.estimateUsd) || 0,
            details: parsed.details || ''
          });
        }
      }
    } catch {}

    try {
      const adb = new DatabaseSync(process.env.EE_ADMIN_DB || path.join(__dirname, 'admin.sqlite'), { readOnly: true });
      let rRows = [];
      try {
        rRows = adb.prepare('SELECT reference_code, booking_ref, status, refund_arn, created_at FROM refund_requests WHERE lower(name) = ? OR phone = ? ORDER BY created_at DESC LIMIT 50')
          .all(String(c.name || '').toLowerCase(), c.phone || '');
      } finally { adb.close(); }
      refunds.push(...rRows);
    } catch {}

    res.json({ ok: true, bookings, refunds });
  });

  // ===== Cloudflare Email Worker & Resend Inbound Webhook (@88eg.xyz) =====
  app.post('/api/webhooks/inbound-email', async (req, res) => {
    const cfg = getConfig();
    const provided = String(req.get('x-webhook-secret') || req.query?.secret || req.get('authorization')?.replace(/^Bearer\s+/i, '') || '').trim();
    if (!cfg.inboundEmailSecret || cfg.inboundEmailSecret.length < 16) {
      return res.status(503).json({ error: 'Inbound webhook secret not configured.' });
    }
    const a = Buffer.from(sha256(provided), 'hex');
    const b = Buffer.from(sha256(cfg.inboundEmailSecret), 'hex');
    if (!crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Support both Resend `email.received` webhook and Cloudflare Email Worker JSON
    const isResendEvent = req.body?.type === 'email.received' && req.body?.data;
    const payload = isResendEvent ? req.body.data : (req.body || {});

    const parseAddr = (raw) => {
      const s = String(Array.isArray(raw) ? raw[0] : (raw || '')).trim();
      const m = s.match(/^(.*?)\s*<([^>]+)>$/);
      if (m) return { name: m[1].replace(/["']/g, '').trim(), email: m[2].trim().toLowerCase() };
      return { name: '', email: s.toLowerCase() };
    };

    const fromParsed = parseAddr(payload.from);
    const toParsed = parseAddr(payload.to || 'info@88eg.xyz');
    const fromEmail = fromParsed.email.slice(0, 180);
    const decodeMimeHeader = (val) => {
      const s = String(val || '');
      if (!/=\?[^?]+\?[BQ]\?[^?]*\?=/i.test(s)) return s;
      return s.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=\s*/gi, (_m, _cs, enc, data) => {
        try {
          if (enc.toUpperCase() === 'B') return Buffer.from(data, 'base64').toString('utf8');
          const qp = data.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
          return Buffer.from(qp, 'latin1').toString('utf8');
        } catch { return _m; }
      }).trim();
    };
    const fromName = decodeMimeHeader(String(payload.fromName || fromParsed.name || '')).trim().slice(0, 120);
    const toEmail = (toParsed.email || 'info@88eg.xyz').slice(0, 180);
    const subject = decodeMimeHeader(String(payload.subject || '(بدون عنوان)')).trim().slice(0, 240);
    let textBody = String(payload.text || '').slice(0, 20000);
    let htmlBody = String(payload.html || '').slice(0, 40000);

    // If Resend webhook sent only email_id metadata, try fetching full body from Resend Receiving API
    if (isResendEvent && payload.email_id && !textBody && !htmlBody && cfg.resendApiKey) {
      try {
        const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(payload.email_id)}`, {
          headers: { Authorization: `Bearer ${cfg.resendApiKey}` }
        });
        if (r.ok) {
          const full = await r.json();
          textBody = String(full.text || '').slice(0, 20000);
          htmlBody = String(full.html || '').slice(0, 40000);
        }
      } catch {}
    }

    if (!fromEmail) return res.status(400).json({ error: 'Missing from address' });

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO inbound_emails (id, from_email, from_name, to_email, subject, text_body, html_body, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'unread', ?)
    `).run(id, fromEmail, fromName, toEmail, subject, textBody, htmlBody, new Date().toISOString());

    if (typeof app.locals.eeDispatchAdminNotification === 'function') {
      app.locals.eeDispatchAdminNotification({
        eventType: 'inbound_email',
        title: `بريد وارد جديد: ${subject}`,
        body: `من: ${fromName ? `${fromName} (${fromEmail})` : fromEmail}`,
        linkTab: 'inbox',
        refId: id
      });
    }

    res.json({ ok: true, id });
  });

  // Expose helper for admin inbox endpoints
  app.locals.eeCustomerDb = db;
  app.locals.eeSendCustomerEmail = sendCustomerEmail;
  app.locals.eeGetCustomerSession = getCustomerSession;
  app.locals.eeGetCustomerAvatarByEmail = (email) => {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return '';
    try {
      const r = db.prepare('SELECT avatar_url, google_avatar_url FROM customers WHERE lower(email) = ?').get(clean);
      return r?.avatar_url || r?.google_avatar_url || '';
    } catch {
      return '';
    }
  };
};
