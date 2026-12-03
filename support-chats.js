const crypto = require('node:crypto');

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

module.exports = function registerSupportAndAdvisorChats(app, options) {
  const { verifySameOrigin, createRateLimiter } = options;
  const adminDb = app.locals.eeAdminDb;
  const requireAdminAuth = app.locals.eeRequireAdminAuth;

  if (!adminDb || typeof requireAdminAuth !== 'function') {
    throw new Error('admin-system must be registered before support-chats.');
  }

  adminDb.exec(`
    CREATE TABLE IF NOT EXISTS advisor_chats (
      id TEXT PRIMARY KEY,
      owner_key TEXT NOT NULL,
      customer_id TEXT DEFAULT '',
      customer_email TEXT DEFAULT '',
      customer_name TEXT DEFAULT 'زائر',
      title TEXT NOT NULL,
      last_message TEXT DEFAULT '',
      recommended_car TEXT DEFAULT '',
      message_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_advisor_chats_owner ON advisor_chats(owner_key, updated_at);

    CREATE TABLE IF NOT EXISTS advisor_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id TEXT NOT NULL,
      role TEXT NOT NULL,
      text TEXT NOT NULL,
      cars_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_advisor_msgs_chat ON advisor_messages(chat_id, id);

    CREATE TABLE IF NOT EXISTS support_threads (
      id TEXT PRIMARY KEY,
      owner_key TEXT NOT NULL,
      customer_id TEXT DEFAULT '',
      customer_name TEXT NOT NULL,
      customer_email TEXT DEFAULT '',
      customer_phone TEXT DEFAULT '',
      subject TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      booking_id TEXT DEFAULT '',
      assigned_driver_id TEXT DEFAULT '',
      assigned_driver_name TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      unread_admin INTEGER NOT NULL DEFAULT 0,
      unread_customer INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_support_threads_owner ON support_threads(owner_key, updated_at);

    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_support_msgs_thread ON support_messages(thread_id, id);
  `);

  function appendSetCookie(res, cookieStr) {
    const prev = res.getHeader('Set-Cookie');
    if (!prev) {
      res.setHeader('Set-Cookie', cookieStr);
    } else if (Array.isArray(prev)) {
      res.setHeader('Set-Cookie', [...prev, cookieStr]);
    } else {
      res.setHeader('Set-Cookie', [prev, cookieStr]);
    }
  }

  function resolveOwner(req, res, cookieName = 'ee_chat_guest', issueCookie = true) {
    const cust = typeof app.locals.eeGetCustomerSession === 'function'
      ? app.locals.eeGetCustomerSession(req)
      : null;
    if (cust?.id) {
      return {
        ownerKey: `cust:${cust.id}`,
        customer: cust
      };
    }

    const cookies = parseCookies(req.headers.cookie);
    let guestId = String(cookies[cookieName] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!guestId && issueCookie && res) {
      guestId = crypto.randomUUID();
      const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
      const maxAge = 30 * 24 * 60 * 60;
      const parts = [
        `${cookieName}=${encodeURIComponent(guestId)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${maxAge}`
      ];
      if (isHttps) parts.push('Secure');
      appendSetCookie(res, parts.join('; '));
    }
    return {
      ownerKey: guestId ? `anon:${guestId}` : '',
      customer: null
    };
  }

  function hasAdminPerm(user, perms) {
    if (!user) return false;
    const p = user.permissions || [];
    if (p.includes('*')) return true;
    return perms.some((k) => p.includes(k));
  }

  // ===== Advisor Multi-Chat Hook & APIs =====
  app.locals.eeSaveAdvisorTurn = (req, res, { chatId, userText, assistantReply, cars = [] }) => {
    try {
      const { ownerKey, customer } = resolveOwner(req, res, 'ee_advisor_guest', true);
      if (!ownerKey) return null;

      const nowIso = new Date().toISOString();
      const cleanUser = String(userText || '').trim().slice(0, 2000);
      const cleanReply = String(assistantReply || '').trim().slice(0, 6000);
      const safeCars = Array.isArray(cars)
        ? cars.slice(0, 3).map((c) => ({ id: c.id, name: c.name, categoryLabel: c.categoryLabel || c.category || '', year: c.year || '', seats: c.seats || 4, luggage: c.luggage || 3, image: c.image || '' }))
        : [];
      const firstCarName = safeCars[0]?.name || '';

      let targetChatId = String(chatId || '').trim();
      let existing = null;
      if (targetChatId) {
        existing = adminDb.prepare('SELECT * FROM advisor_chats WHERE id = ? AND owner_key = ?').get(targetChatId, ownerKey);
      }

      if (!existing) {
        targetChatId = crypto.randomUUID();
        const title = cleanUser.slice(0, 56) || 'استشارة رحلة جديدة';
        adminDb.prepare(`
          INSERT INTO advisor_chats (
            id, owner_key, customer_id, customer_email, customer_name,
            title, last_message, recommended_car, message_count, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2, ?, ?)
        `).run(
          targetChatId,
          ownerKey,
          customer?.id || '',
          customer?.email || '',
          customer?.name || 'زائر',
          title,
          cleanUser.slice(0, 140),
          firstCarName,
          nowIso,
          nowIso
        );
      } else {
        adminDb.prepare(`
          UPDATE advisor_chats
          SET last_message = ?,
              recommended_car = CASE WHEN ? != '' THEN ? ELSE recommended_car END,
              customer_name = COALESCE(NULLIF(?, ''), customer_name),
              customer_email = COALESCE(NULLIF(?, ''), customer_email),
              message_count = message_count + 2,
              updated_at = ?
          WHERE id = ?
        `).run(
          cleanUser.slice(0, 140),
          firstCarName,
          firstCarName,
          customer?.name || '',
          customer?.email || '',
          nowIso,
          targetChatId
        );
      }

      adminDb.prepare(`
        INSERT INTO advisor_messages (chat_id, role, text, cars_json, created_at)
        VALUES (?, 'user', ?, '[]', ?)
      `).run(targetChatId, cleanUser, nowIso);

      adminDb.prepare(`
        INSERT INTO advisor_messages (chat_id, role, text, cars_json, created_at)
        VALUES (?, 'assistant', ?, ?, ?)
      `).run(targetChatId, cleanReply, JSON.stringify(safeCars), nowIso);

      return targetChatId;
    } catch {
      return null;
    }
  };

  app.get('/api/advisor/chats', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { ownerKey } = resolveOwner(req, res, 'ee_advisor_guest', false);
    if (!ownerKey) return res.json({ ok: true, chats: [] });
    const chats = adminDb.prepare(`
      SELECT id, title, last_message AS lastMessage, recommended_car AS recommendedCar, message_count AS messageCount, created_at AS createdAt, updated_at AS updatedAt
      FROM advisor_chats
      WHERE owner_key = ?
      ORDER BY updated_at DESC
      LIMIT 40
    `).all(ownerKey);
    res.json({ ok: true, chats });
  });

  app.post('/api/advisor/chats', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { ownerKey, customer } = resolveOwner(req, res, 'ee_advisor_guest', true);
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const title = String(req.body?.title || 'استشارة جديدة').trim().slice(0, 60) || 'استشارة جديدة';
    adminDb.prepare(`
      INSERT INTO advisor_chats (id, owner_key, customer_id, customer_email, customer_name, title, message_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(id, ownerKey, customer?.id || '', customer?.email || '', customer?.name || 'زائر', title, nowIso, nowIso);
    res.json({ ok: true, chat: { id, title, messageCount: 0, createdAt: nowIso, updatedAt: nowIso } });
  });

  app.get('/api/advisor/chats/:id', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { ownerKey } = resolveOwner(req, res, 'ee_advisor_guest', false);
    if (!ownerKey) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    const id = String(req.params.id || '').trim();
    const chat = adminDb.prepare('SELECT * FROM advisor_chats WHERE id = ? AND owner_key = ?').get(id, ownerKey);
    if (!chat) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    const rows = adminDb.prepare('SELECT id, role, text, cars_json, created_at FROM advisor_messages WHERE chat_id = ? ORDER BY id ASC').all(id);
    const messages = rows.map((m) => {
      let cars = [];
      try { cars = JSON.parse(m.cars_json || '[]'); } catch {}
      return { id: m.id, role: m.role, text: m.text, cars, createdAt: m.created_at };
    });
    res.json({ ok: true, chat: { id: chat.id, title: chat.title, recommendedCar: chat.recommended_car || '', updatedAt: chat.updated_at }, messages });
  });

  app.delete('/api/advisor/chats/:id', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { ownerKey } = resolveOwner(req, res, 'ee_advisor_guest', false);
    if (!ownerKey) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    const id = String(req.params.id || '').trim();
    const existing = adminDb.prepare('SELECT id FROM advisor_chats WHERE id = ? AND owner_key = ?').get(id, ownerKey);
    if (!existing) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    adminDb.prepare('DELETE FROM advisor_messages WHERE chat_id = ?').run(id);
    adminDb.prepare('DELETE FROM advisor_chats WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Admin Review of Advisor Chats
  app.get('/api/admin/advisor-chats', requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['advisor.view', 'analytics.view', 'bookings.view'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لمراجعة محادثات المستشار.' });
    }
    const chats = adminDb.prepare(`
      SELECT id, customer_name AS customerName, customer_email AS customerEmail, title,
             last_message AS lastMessage, recommended_car AS recommendedCar,
             message_count AS messageCount, created_at AS createdAt, updated_at AS updatedAt
      FROM advisor_chats
      ORDER BY updated_at DESC
      LIMIT 200
    `).all();
    res.json({ ok: true, chats });
  });

  app.get('/api/admin/advisor-chats/:id', requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['advisor.view', 'analytics.view', 'bookings.view'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لعرض المحادثة.' });
    }
    const id = String(req.params.id || '').trim();
    const chat = adminDb.prepare('SELECT * FROM advisor_chats WHERE id = ?').get(id);
    if (!chat) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    const rows = adminDb.prepare('SELECT id, role, text, cars_json, created_at FROM advisor_messages WHERE chat_id = ? ORDER BY id ASC').all(id);
    res.json({
      ok: true,
      chat: {
        id: chat.id,
        customerName: chat.customer_name || 'زائر',
        customerEmail: chat.customer_email || '',
        title: chat.title,
        recommendedCar: chat.recommended_car || '',
        createdAt: chat.created_at,
        updatedAt: chat.updated_at
      },
      messages: rows.map((m) => {
        let cars = [];
        try { cars = JSON.parse(m.cars_json || '[]'); } catch {}
        return { id: m.id, role: m.role, text: m.text, cars, createdAt: m.created_at };
      })
    });
  });

  app.delete('/api/admin/advisor-chats/:id', verifySameOrigin, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['bookings.manage', 'analytics.view'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لحذف المحادثة.' });
    }
    const id = String(req.params.id || '').trim();
    adminDb.prepare('DELETE FROM advisor_messages WHERE chat_id = ?').run(id);
    const info = adminDb.prepare('DELETE FROM advisor_chats WHERE id = ?').run(id);
    if (!info.changes) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    res.json({ ok: true });
  });

  // ===== Customer Support & Driver Chat System (Requires Customer Login) =====
  const supportLimiter = createRateLimiter(25, 10 * 60 * 1000, 'يرجى الانتظار قليلاً قبل إرسال رسائل دعم إضافية.');

  function requireSupportCustomer(req, res) {
    const controls = typeof app.locals.eeReadFeatureControls === 'function'
      ? app.locals.eeReadFeatureControls()
      : {};
    if (controls.supportEnabled === false) {
      res.status(503).json({ error: 'نظام الدعم المباشر متوقف مؤقتاً من الإدارة.' });
      return null;
    }
    if (controls.customerAuthEnabled === false) {
      res.status(403).json({ error: 'بوابة العملاء متوقفة حالياً من الإدارة، والدعم متاح للمسجلين فقط.' });
      return null;
    }
    const cust = typeof app.locals.eeGetCustomerSession === 'function'
      ? app.locals.eeGetCustomerSession(req)
      : null;
    if (!cust?.id) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً لاستخدام نظام الدعم المباشر.' });
      return null;
    }
    return { customer: cust, ownerKey: `cust:${cust.id}` };
  }

  app.get('/api/support/drivers', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const rows = adminDb.prepare("SELECT id, name, driver_rank, assigned_car_id, driver_availability FROM admin_users WHERE role = 'driver' AND active = 1 ORDER BY name ASC").all();
      let ranks = {};
      try {
        const rRow = adminDb.prepare("SELECT value FROM site_settings WHERE key = 'custom_driver_ranks'").get();
        if (rRow) ranks = JSON.parse(rRow.value || '{}');
      } catch {}
      const defRanks = { vip_executive: 'سائق VIP تنفيذي', senior_driver: 'سائق أول', certified_driver: 'سائق معتمد', trainee_driver: 'سائق تحت التدريب' };
      res.json({
        ok: true,
        drivers: rows.map((d) => ({
          id: d.id,
          name: d.name,
          rankLabel: ranks[d.driver_rank]?.label || defRanks[d.driver_rank] || 'سائق معتمد',
          availability: d.driver_availability || 'available'
        }))
      });
    } catch {
      res.json({ ok: true, drivers: [] });
    }
  });

  app.get('/api/support/threads', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const sess = requireSupportCustomer(req, res);
    if (!sess) return;
    const { ownerKey, customer } = sess;
    const threads = adminDb.prepare(`
      SELECT id, subject, category, booking_id AS bookingId,
             assigned_driver_id AS assignedDriverId, assigned_driver_name AS assignedDriverName,
             status, unread_customer AS unreadCustomer, created_at AS createdAt, updated_at AS updatedAt
      FROM support_threads
      WHERE owner_key = ?
      ORDER BY updated_at DESC
      LIMIT 30
    `).all(ownerKey);
    const unreadCount = threads.reduce((acc, t) => acc + (Number(t.unreadCustomer) || 0), 0);
    res.json({
      ok: true,
      authenticated: true,
      customerName: customer.name || '',
      threads,
      unreadCount
    });
  });

  app.post('/api/support/threads', verifySameOrigin, supportLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const sess = requireSupportCustomer(req, res);
    if (!sess) return;
    const { ownerKey, customer } = sess;
    const subject = String(req.body?.subject || '').trim().slice(0, 140);
    const body = String(req.body?.message || '').trim().slice(0, 2000);
    const allowedCat = ['general', 'driver', 'booking', 'vip'];
    let category = allowedCat.includes(req.body?.category) ? req.body.category : 'general';
    const customerName = customer.name || customer.email || 'عميل مسجل';
    const customerPhone = customer.phone || '';
    const customerEmail = customer.email || '';
    const bookingId = String(req.body?.bookingId || '').trim().slice(0, 80);
    const reqDriverId = String(req.body?.assignedDriverId || '').trim();
    let assignedDriverId = '';
    let assignedDriverName = '';
    if (reqDriverId) {
      const drv = adminDb.prepare("SELECT id, name FROM admin_users WHERE id = ? AND role = 'driver' AND active = 1").get(reqDriverId);
      if (drv) {
        assignedDriverId = drv.id;
        assignedDriverName = drv.name;
        category = 'driver';
      }
    }

    if (!subject || !body) {
      return res.status(400).json({ error: 'يرجى كتابة موضوع المحادثة والرسالة.' });
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    adminDb.prepare(`
      INSERT INTO support_threads (
        id, owner_key, customer_id, customer_name, customer_email, customer_phone,
        subject, category, booking_id, assigned_driver_id, assigned_driver_name,
        status, unread_admin, unread_customer, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, 0, ?, ?)
    `).run(id, ownerKey, customer.id, customerName, customerEmail, customerPhone, subject, category, bookingId, assignedDriverId, assignedDriverName, nowIso, nowIso);

    adminDb.prepare(`
      INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
      VALUES (?, 'customer', ?, ?, ?)
    `).run(id, customerName, body, nowIso);

    await maybeTriggerAiParticipant(id, body, false);
    res.json({ ok: true, id });
  });

  app.get('/api/support/threads/:id/messages', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const sess = requireSupportCustomer(req, res);
    if (!sess) return;
    const { ownerKey } = sess;
    const id = String(req.params.id || '').trim();
    const thread = adminDb.prepare('SELECT * FROM support_threads WHERE id = ? AND owner_key = ?').get(id, ownerKey);
    if (!thread) return res.status(404).json({ error: 'المحادثة غير موجودة.' });

    if (thread.unread_customer > 0) {
      adminDb.prepare('UPDATE support_threads SET unread_customer = 0 WHERE id = ?').run(id);
    }
    const messages = adminDb.prepare('SELECT id, sender_role AS senderRole, sender_name AS senderName, body, created_at AS createdAt FROM support_messages WHERE thread_id = ? ORDER BY id ASC').all(id);
    res.json({
      ok: true,
      thread: {
        id: thread.id,
        subject: thread.subject,
        category: thread.category,
        status: thread.status,
        assignedDriverName: thread.assigned_driver_name || ''
      },
      messages
    });
  });

  async function maybeTriggerAiParticipant(threadId, userMessage, notifyCustomer = false) {
    if (!/@ai\b/i.test(String(userMessage || '')) || typeof app.locals.eeGenerateSupportAiReply !== 'function') return false;
    try {
      const hist = adminDb.prepare('SELECT sender_role AS senderRole, sender_name AS senderName, body FROM support_messages WHERE thread_id = ? ORDER BY id DESC LIMIT 8').all(threadId).reverse();
      const aiText = await app.locals.eeGenerateSupportAiReply(hist, userMessage);
      if (aiText) {
        const aiNow = new Date().toISOString();
        adminDb.prepare(`
          INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
          VALUES (?, 'ai', 'المستشار الذكي AI', ?, ?)
        `).run(threadId, aiText, aiNow);
        if (notifyCustomer) {
          adminDb.prepare('UPDATE support_threads SET unread_customer = unread_customer + 1, updated_at = ? WHERE id = ?').run(aiNow, threadId);
        } else {
          adminDb.prepare('UPDATE support_threads SET updated_at = ? WHERE id = ?').run(aiNow, threadId);
        }
        return true;
      }
    } catch {}
    return false;
  }

  app.post('/api/support/threads/:id/messages', verifySameOrigin, supportLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const sess = requireSupportCustomer(req, res);
    if (!sess) return;
    const { ownerKey, customer } = sess;
    const id = String(req.params.id || '').trim();
    const thread = adminDb.prepare('SELECT * FROM support_threads WHERE id = ? AND owner_key = ?').get(id, ownerKey);
    if (!thread) return res.status(404).json({ error: 'المحادثة غير موجودة.' });

    const body = String(req.body?.message || '').trim().slice(0, 2000);
    if (!body) return res.status(400).json({ error: 'يرجى كتابة نص الرسالة.' });

    const nowIso = new Date().toISOString();
    const senderName = customer.name || thread.customer_name || 'العميل';
    adminDb.prepare(`
      INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
      VALUES (?, 'customer', ?, ?, ?)
    `).run(id, senderName, body, nowIso);
    adminDb.prepare(`
      UPDATE support_threads
      SET status = CASE WHEN status = 'closed' THEN 'open' ELSE status END,
          unread_admin = unread_admin + 1,
          updated_at = ?
      WHERE id = ?
    `).run(nowIso, id);

    const aiReplied = await maybeTriggerAiParticipant(id, body, false);
    res.json({ ok: true, aiReplied });
  });

  // ===== Admin & Driver Support Inbox APIs =====
  app.get('/api/admin/support/threads', requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['support.view', 'bookings.view'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لعرض محادثات الدعم.' });
    }
    const isDriver = req.adminUser.role === 'driver';
    const sql = isDriver
      ? 'SELECT * FROM support_threads WHERE assigned_driver_id = ? ORDER BY updated_at DESC LIMIT 150'
      : 'SELECT * FROM support_threads ORDER BY unread_admin DESC, updated_at DESC LIMIT 200';
    const rows = isDriver ? adminDb.prepare(sql).all(req.adminUser.id) : adminDb.prepare(sql).all();
    res.json({
      ok: true,
      threads: rows.map((r) => ({
        id: r.id,
        customerName: r.customer_name,
        customerEmail: r.customer_email || '',
        customerPhone: r.customer_phone || '',
        subject: r.subject,
        category: r.category,
        bookingId: r.booking_id || '',
        assignedDriverId: r.assigned_driver_id || '',
        assignedDriverName: r.assigned_driver_name || '',
        status: r.status,
        unreadAdmin: r.unread_admin || 0,
        createdAt: r.created_at,
        updatedAt: r.updated_at
      }))
    });
  });

  app.get('/api/admin/support/threads/:id/messages', requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['support.view', 'bookings.view'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لعرض المحادثة.' });
    }
    const id = String(req.params.id || '').trim();
    const thread = adminDb.prepare('SELECT * FROM support_threads WHERE id = ?').get(id);
    if (!thread) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    if (req.adminUser.role === 'driver' && thread.assigned_driver_id !== req.adminUser.id) {
      return res.status(403).json({ error: 'هذه المحادثة غير موجهة إليك.' });
    }
    if (thread.unread_admin > 0) {
      adminDb.prepare('UPDATE support_threads SET unread_admin = 0 WHERE id = ?').run(id);
    }
    const messages = adminDb.prepare('SELECT id, sender_role AS senderRole, sender_name AS senderName, body, created_at AS createdAt FROM support_messages WHERE thread_id = ? ORDER BY id ASC').all(id);
    res.json({ ok: true, thread, messages });
  });

  app.post('/api/admin/support/threads/:id/messages', verifySameOrigin, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['support.reply', 'bookings.manage'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية للرد على المحادثة.' });
    }
    const id = String(req.params.id || '').trim();
    const thread = adminDb.prepare('SELECT * FROM support_threads WHERE id = ?').get(id);
    if (!thread) return res.status(404).json({ error: 'المحادثة غير موجودة.' });
    if (req.adminUser.role === 'driver' && thread.assigned_driver_id !== req.adminUser.id) {
      return res.status(403).json({ error: 'هذه المحادثة غير موجهة إليك.' });
    }

    const body = String(req.body?.message || '').trim().slice(0, 2000);
    if (!body) return res.status(400).json({ error: 'نص الرد مطلوب.' });

    const nowIso = new Date().toISOString();
    const senderRole = req.adminUser.role === 'driver' ? 'driver' : 'support';
    adminDb.prepare(`
      INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, senderRole, req.adminUser.name, body, nowIso);
    adminDb.prepare('UPDATE support_threads SET unread_customer = unread_customer + 1, updated_at = ? WHERE id = ?')
      .run(nowIso, id);

    const aiReplied = await maybeTriggerAiParticipant(id, body, true);
    res.json({ ok: true, aiReplied });
  });

  app.post('/api/admin/support/dm', verifySameOrigin, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['support.reply', 'bookings.manage', 'users.manage', 'schedules.manage'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لإرسال رسالة مباشرة للسائق.' });
    }
    const driverId = String(req.body?.driverId || '').trim();
    const subject = String(req.body?.subject || '').trim().slice(0, 140) || `رسالة مباشرة من ${req.adminUser.name}`;
    const body = String(req.body?.message || '').trim().slice(0, 2000);
    if (!driverId || !body) return res.status(400).json({ error: 'يرجى تحديد السائق وكتابة نص الرسالة.' });

    const drv = adminDb.prepare("SELECT id, name FROM admin_users WHERE id = ? AND role = 'driver'").get(driverId);
    if (!drv) return res.status(404).json({ error: 'السائق غير موجود.' });

    const ownerKey = `dm:driver:${drv.id}`;
    let thread = adminDb.prepare("SELECT * FROM support_threads WHERE owner_key = ? AND status != 'closed' ORDER BY updated_at DESC LIMIT 1").get(ownerKey);
    const nowIso = new Date().toISOString();
    if (!thread) {
      const id = crypto.randomUUID();
      adminDb.prepare(`
        INSERT INTO support_threads (
          id, owner_key, customer_id, customer_name, customer_email, customer_phone,
          subject, category, booking_id, assigned_driver_id, assigned_driver_name,
          status, unread_admin, unread_customer, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'driver', '', ?, ?, 'open', 1, 0, ?, ?)
      `).run(id, ownerKey, req.adminUser.id, `الإدارة: ${req.adminUser.name}`, req.adminUser.email || '', '', subject, drv.id, drv.name, nowIso, nowIso);
      thread = { id };
    }
    adminDb.prepare(`
      INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
      VALUES (?, 'support', ?, ?, ?)
    `).run(thread.id, req.adminUser.name, body, nowIso);
    adminDb.prepare('UPDATE support_threads SET updated_at = ? WHERE id = ?').run(nowIso, thread.id);
    res.json({ ok: true, id: thread.id });
  });

  app.locals.eeDriverChatService = {
    listForDriver(driverId) {
      return adminDb.prepare('SELECT * FROM support_threads WHERE assigned_driver_id = ? ORDER BY updated_at DESC LIMIT 150').all(driverId);
    },
    getMessages(driverId, threadId) {
      const th = adminDb.prepare('SELECT * FROM support_threads WHERE id = ? AND assigned_driver_id = ?').get(threadId, driverId);
      if (!th) return null;
      const messages = adminDb.prepare('SELECT id, sender_role AS senderRole, sender_name AS senderName, body, created_at AS createdAt FROM support_messages WHERE thread_id = ? ORDER BY id ASC').all(threadId);
      return { thread: th, messages };
    },
    async reply(driverUser, threadId, body) {
      const th = adminDb.prepare('SELECT * FROM support_threads WHERE id = ? AND assigned_driver_id = ?').get(threadId, driverUser.id);
      if (!th) return null;
      const nowIso = new Date().toISOString();
      adminDb.prepare(`
        INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
        VALUES (?, 'driver', ?, ?, ?)
      `).run(threadId, driverUser.name, body, nowIso);
      adminDb.prepare('UPDATE support_threads SET unread_customer = unread_customer + 1, updated_at = ? WHERE id = ?').run(nowIso, threadId);
      const aiReplied = await maybeTriggerAiParticipant(threadId, body, true);
      return { ok: true, aiReplied };
    },
    createOpsDm(driverUser, subject, body) {
      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      adminDb.prepare(`
        INSERT INTO support_threads (
          id, owner_key, customer_id, customer_name, customer_email, customer_phone,
          subject, category, booking_id, assigned_driver_id, assigned_driver_name,
          status, unread_admin, unread_customer, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'driver', '', ?, ?, 'open', 1, 0, ?, ?)
      `).run(id, `dm:driver:${driverUser.id}`, driverUser.id, `السائق: ${driverUser.name}`, driverUser.email || '', driverUser.phone || '', subject, driverUser.id, driverUser.name, nowIso, nowIso);
      adminDb.prepare(`
        INSERT INTO support_messages (thread_id, sender_role, sender_name, body, created_at)
        VALUES (?, 'driver', ?, ?, ?)
      `).run(id, driverUser.name, body, nowIso);
      return id;
    }
  };

  app.patch('/api/admin/support/threads/:id', verifySameOrigin, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['support.reply', 'bookings.manage'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لتحديث المحادثة.' });
    }
    const id = String(req.params.id || '').trim();
    const thread = adminDb.prepare('SELECT * FROM support_threads WHERE id = ?').get(id);
    if (!thread) return res.status(404).json({ error: 'المحادثة غير موجودة.' });

    const nextStatus = ['open', 'resolved', 'closed'].includes(req.body?.status) ? req.body.status : thread.status;
    let nextDriverId = thread.assigned_driver_id || '';
    let nextDriverName = thread.assigned_driver_name || '';
    if (req.body?.assignedDriverId !== undefined) {
      nextDriverId = String(req.body.assignedDriverId || '').trim().slice(0, 80);
      if (!nextDriverId) {
        nextDriverName = '';
      } else {
        const drv = adminDb.prepare('SELECT name FROM admin_users WHERE id = ?').get(nextDriverId);
        nextDriverName = drv?.name || String(req.body?.assignedDriverName || '').trim().slice(0, 120);
      }
    }

    adminDb.prepare(`
      UPDATE support_threads
      SET status = ?, assigned_driver_id = ?, assigned_driver_name = ?, updated_at = ?
      WHERE id = ?
    `).run(nextStatus, nextDriverId, nextDriverName, new Date().toISOString(), id);

    res.json({ ok: true, status: nextStatus, assignedDriverId: nextDriverId, assignedDriverName: nextDriverName });
  });

  app.delete('/api/admin/support/threads/:id', verifySameOrigin, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!hasAdminPerm(req.adminUser, ['support.reply', 'bookings.manage'])) {
      return res.status(403).json({ error: 'ليس لديك صلاحية لحذف المحادثة.' });
    }
    const id = String(req.params.id || '').trim();
    adminDb.prepare('DELETE FROM support_messages WHERE thread_id = ?').run(id);
    adminDb.prepare('DELETE FROM support_threads WHERE id = ?').run(id);
    res.json({ ok: true });
  });
};
