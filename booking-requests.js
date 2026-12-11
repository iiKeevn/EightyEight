const { createHash, randomUUID, timingSafeEqual } = require('node:crypto');
const path = require('node:path');

module.exports = function registerBookingRequests(app, verifySameOrigin, limitSubmissions, configuredToken = '') {
  const staffToken = process.env.EE_BOOKING_STAFF_TOKEN || configuredToken;
  const enabled = staffToken.length >= 24;
  let db;

  function database() {
    if (!db) {
      const { DatabaseSync } = require('node:sqlite');
      db = new DatabaseSync(process.env.EE_BOOKING_DB || path.join(__dirname, 'booking-requests.sqlite'));
      db.exec(`
        CREATE TABLE IF NOT EXISTS booking_requests (
          id TEXT PRIMARY KEY,
          created_at TEXT NOT NULL,
          confirmed_at TEXT,
          details TEXT NOT NULL
        )
      `);
      const cols = db.prepare('PRAGMA table_info(booking_requests)').all().map((c) => c.name);
      const extraCols = [
        ['status', "TEXT DEFAULT 'pending'"],
        ['car_name', "TEXT DEFAULT ''"],
        ['service_type', "TEXT DEFAULT 'car'"],
        ['pickup_date', "TEXT DEFAULT ''"],
        ['pickup_time', "TEXT DEFAULT ''"],
        ['pickup_location', "TEXT DEFAULT ''"],
        ['dropoff_location', "TEXT DEFAULT ''"],
        ['price_usd', 'REAL DEFAULT 0'],
        ['extra_cars', "TEXT DEFAULT '[]'"],
        ['coupon_code', "TEXT DEFAULT ''"],
        ['discount_usd', 'REAL DEFAULT 0'],
        ['wallet_used_usd', 'REAL DEFAULT 0'],
        ['rental_option', "TEXT DEFAULT 'with_driver'"],
        ['rating', 'INTEGER DEFAULT 0'],
        ['rating_note', "TEXT DEFAULT ''"],
        ['rated_at', "TEXT DEFAULT ''"]
      ];
      for (const [col, def] of extraCols) {
        if (!cols.includes(col)) db.exec(`ALTER TABLE booking_requests ADD COLUMN ${col} ${def}`);
      }
      db.exec(`
        CREATE TABLE IF NOT EXISTS booking_messages (
          id TEXT PRIMARY KEY,
          booking_id TEXT NOT NULL,
          sender_role TEXT NOT NULL,
          sender_name TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_booking_messages_bid ON booking_messages(booking_id, created_at);
      `);
    }
    return db;
  }

  function requireStaff(req, res, next) {
    const digest = value => createHash('sha256').update(value).digest();
    if (!enabled || !timingSafeEqual(digest(req.get('authorization') || ''), digest('Bearer ' + staffToken))) {
      return res.sendStatus(401);
    }
    next();
  }

  function find(id) {
    return database().prepare('SELECT * FROM booking_requests WHERE id = ?').get(id);
  }

  function buildDefaultDays(durationDays, pickupDate, driverId, driverName, carName, existingDays) {
    const count = Math.max(1, Math.min(60, Number(durationDays) || 1));
    const prev = Array.isArray(existingDays) ? existingDays : [];
    const baseTime = pickupDate ? new Date(`${pickupDate}T00:00:00Z`).getTime() : NaN;
    const days = [];
    for (let i = 0; i < count; i++) {
      const cur = prev[i] && typeof prev[i] === 'object' ? prev[i] : {};
      let dateStr = cur.date || '';
      if (!dateStr && Number.isFinite(baseTime)) {
        dateStr = new Date(baseTime + i * 86400000).toISOString().slice(0, 10);
      }
      days.push({
        dayNumber: i + 1,
        date: dateStr,
        driverId: cur.driverId !== undefined ? cur.driverId : (driverId || ''),
        driverName: cur.driverName !== undefined ? cur.driverName : (driverName || ''),
        carName: cur.carName !== undefined ? cur.carName : (carName || ''),
        status: ['pending', 'active', 'completed'].includes(cur.status) ? cur.status : 'pending',
        notes: String(cur.notes || ''),
        closedBy: String(cur.closedBy || ''),
        closedAt: String(cur.closedAt || '')
      });
    }
    return days;
  }

  function status(row) {
    let parsed = {};
    try { parsed = JSON.parse(row.details || '{}'); } catch {}
    const durationDays = Math.max(1, Number(parsed.durationDays) || 1);
    return {
      id: row.id,
      createdAt: row.created_at,
      status: row.status || (row.confirmed_at ? 'confirmed' : 'pending'),
      driverStatus: row.driver_status || 'assigned',
      driverId: row.driver_id || '',
      driverName: row.driver_name || '',
      serviceType: row.service_type || 'car',
      carName: row.car_name || parsed.car || '',
      pickupDate: row.pickup_date || '',
      pickupTime: row.pickup_time || '',
      pickupLocation: row.pickup_location || '',
      dropoffLocation: row.dropoff_location || '',
      customerName: parsed.name || '',
      passengers: Number(parsed.passengers) || 1,
      luggage: Number(parsed.luggage) || 0,
      durationDays,
      days: buildDefaultDays(durationDays, row.pickup_date || '', row.driver_id || '', row.driver_name || '', row.car_name || parsed.car || '', parsed.days),
      airportTier: parsed.airportTier || '',
      airportServices: Array.isArray(parsed.airportServices) ? parsed.airportServices : [],
      includeCar: parsed.includeCar !== false,
      includeAirport: Boolean(parsed.includeAirport),
      flightTicket: parsed.flightTicket || '',
      notes: parsed.notes || '',
      priceUsd: Number(row.price_usd) || 0,
      rating: Number(row.rating) || 0,
      ratingNote: row.rating_note || ''
    };
  }

  app.get('/api/booking-requests/status', (_req, res) => res.json({ enabled }));

  app.get('/api/booking-requests/my-active', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const cust = typeof app.locals.eeGetCustomerSession === 'function' ? app.locals.eeGetCustomerSession(req) : null;
    if (!cust) return res.json({ ok: true, authenticated: false, booking: null });
    const rows = database().prepare(`
      SELECT * FROM booking_requests
      WHERE COALESCE(status, 'pending') IN ('pending', 'contacted', 'confirmed')
        AND COALESCE(driver_status, 'assigned') != 'completed'
      ORDER BY created_at DESC LIMIT 100
    `).all();
    const custEmail = String(cust.email || '').trim().toLowerCase();
    const match = rows.find((r) => {
      try {
        const d = JSON.parse(r.details || '{}');
        return String(d.email || '').trim().toLowerCase() === custEmail;
      } catch { return false; }
    });
    res.json({ ok: true, authenticated: true, booking: match ? status(match) : null });
  });

  app.post('/api/booking-requests', verifySameOrigin, limitSubmissions, (req, res) => {
    if (!enabled) return res.sendStatus(503);
    if (!req.is('application/json')) return res.sendStatus(415);
    const cust = typeof app.locals.eeGetCustomerSession === 'function' ? app.locals.eeGetCustomerSession(req) : null;
    const loginRequired = typeof app.locals.eeBookingRequireLogin === 'function' ? app.locals.eeBookingRequireLogin() : true;
    if (!cust && loginRequired) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً لإتمام الحجز من الموقع.', requireAuth: true });
    }
    const custEmail = String(cust?.email || '').trim().toLowerCase();
    const activeRows = !custEmail ? [] : database().prepare(`
      SELECT id, details FROM booking_requests
      WHERE COALESCE(status, 'pending') IN ('pending', 'contacted', 'confirmed')
        AND COALESCE(driver_status, 'assigned') != 'completed'
      ORDER BY created_at DESC LIMIT 100
    `).all();
    const existingActive = activeRows.find((r) => {
      try {
        const d = JSON.parse(r.details || '{}');
        return String(d.email || '').trim().toLowerCase() === custEmail;
      } catch { return false; }
    });
    if (existingActive) {
      return res.status(409).json({ error: 'لديك حجز نشط بالفعل. يمكنك تعديله أو متابعة المحادثة عليه.', existingBookingId: existingActive.id });
    }
    const { id, name, phone, details, carName, extraCars, rentalOption, serviceType, pickupDate, pickupTime, pickupLocation, dropoffLocation, priceUsd, couponCode, useWallet, airportTier, passengers, luggage, flightTicket, durationDays, airportServices, includeCar, includeAirport } = req.body || {};
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) || typeof name !== 'string' || !name.trim() ||
        name.length > 120 || typeof phone !== 'string' || !/^\+?\d{7,15}$/.test(phone) ||
        typeof details !== 'string' || !details.trim() || details.length > 3000) {
      return res.sendStatus(400);
    }
    const rawSubtotal = Math.max(0, Number(priceUsd) || 0);
    let appliedCoupon = '';
    let discountUsd = 0;
    if (couponCode && app.locals.eeCoupons && rawSubtotal > 0) {
      const cRes = app.locals.eeCoupons.validate(couponCode, rawSubtotal);
      if (cRes.valid) {
        appliedCoupon = cRes.code;
        discountUsd = cRes.discountUsd;
        app.locals.eeCoupons.consume(appliedCoupon);
      }
    }
    let afterCoupon = Math.max(0, Math.round((rawSubtotal - discountUsd) * 100) / 100);
    let walletUsedUsd = 0;
    if (useWallet && cust && app.locals.eeCustomerWallet && afterCoupon > 0) {
      const bal = app.locals.eeCustomerWallet.getBalance(cust.id);
      walletUsedUsd = Math.min(bal, afterCoupon);
      if (walletUsedUsd > 0) {
        try {
          app.locals.eeCustomerWallet.adjust(cust.id, -walletUsedUsd, {
            type: 'debit',
            description: `دفع حجز #${id.slice(0, 8)}`,
            bookingId: id
          });
        } catch {
          walletUsedUsd = 0;
        }
      }
    }
    const finalPriceUsd = Math.max(0, Math.round((afterCoupon - walletUsedUsd) * 100) / 100);
    const cleanExtraCars = Array.isArray(extraCars) ? extraCars.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 10) : [];
    const createdAt = new Date().toISOString();
    const normDays = Math.max(1, Math.min(60, Number(durationDays) || 1));
    const payloadDetails = {
      name: name.trim(),
      phone,
      email: cust?.email || '',
      car: String(carName || '').trim().slice(0, 120),
      extraCars: cleanExtraCars,
      rentalOption: rentalOption === 'self_drive' ? 'self_drive' : 'with_driver',
      airportTier: String(airportTier || '').trim().slice(0, 20),
      passengers: Number(passengers) || 1,
      luggage: Number(luggage) || 0,
      durationDays: normDays,
      days: buildDefaultDays(normDays, String(pickupDate || '').trim().slice(0, 30), '', '', String(carName || '').trim().slice(0, 120), null),
      airportServices: Array.isArray(airportServices) ? airportServices.slice(0, 4) : [],
      includeCar: includeCar !== false,
      includeAirport: Boolean(includeAirport),
      flightTicket: String(flightTicket || '').trim().slice(0, 100),
      subtotalUsd: rawSubtotal,
      couponCode: appliedCoupon,
      discountUsd,
      walletUsedUsd,
      finalPriceUsd,
      details
    };
    database().prepare(`
      INSERT OR IGNORE INTO booking_requests (id, created_at, status, car_name, extra_cars, rental_option, service_type, pickup_date, pickup_time, pickup_location, dropoff_location, price_usd, coupon_code, discount_usd, wallet_used_usd, details)
      VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      createdAt,
      String(carName || '').trim().slice(0, 120),
      JSON.stringify(cleanExtraCars),
      rentalOption === 'self_drive' ? 'self_drive' : 'with_driver',
      ['car', 'comfort', 'reception', 'farewell', 'both'].includes(serviceType) ? serviceType : 'car',
      String(pickupDate || '').trim().slice(0, 30),
      String(pickupTime || '').trim().slice(0, 20),
      String(pickupLocation || '').trim().slice(0, 180),
      String(dropoffLocation || '').trim().slice(0, 180),
      finalPriceUsd,
      appliedCoupon,
      discountUsd,
      walletUsedUsd,
      JSON.stringify(payloadDetails)
    );
    if (cust?.email && typeof app.locals.eeRenderBrandedEmail === 'function' && typeof app.locals.eeSendCustomerEmail === 'function') {
      try {
        const em = app.locals.eeRenderBrandedEmail({
          templateKey: 'booking_created',
          vars: { name: name.trim(), bookingId: id.slice(0, 8), car: String(carName || 'سيارة VIP') }
        });
        app.locals.eeSendCustomerEmail({ from: em.from, to: cust.email, subject: em.subject, html: em.html, text: em.text }).catch(() => {});
      } catch {}
    }
    if (typeof app.locals.eeDispatchAdminNotification === 'function') {
      app.locals.eeDispatchAdminNotification({
        eventType: 'new_booking',
        title: `طلب حجز جديد (#${id.slice(0, 8)})`,
        body: `العميل: ${name.trim()} (${phone}) · السيارة: ${String(carName || 'غير محددة')}`,
        linkTab: 'bookings',
        refId: id
      });
    }
    res.set('Cache-Control', 'no-store').json({ ...status(find(id)), finalPriceUsd, discountUsd, walletUsedUsd, couponCode: appliedCoupon });
  });

  app.post('/api/booking-requests/:id/rate', verifySameOrigin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = find(id);
    if (!row) return res.status(404).json({ error: 'الطلب غير موجود.' });
    const stars = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating) || 0)));
    if (!stars) return res.status(400).json({ error: 'يرجى اختيار تقييم من 1 إلى 5 نجوم.' });
    const note = String(req.body?.note || '').trim().slice(0, 400);
    database().prepare('UPDATE booking_requests SET rating = ?, rating_note = ?, rated_at = ? WHERE id = ?')
      .run(stars, note, new Date().toISOString(), id);
    res.json({ ok: true, rating: stars, ratingNote: note });
  });
  app.get('/api/booking-requests/:id', (req, res) => {
    if (!enabled) return res.sendStatus(503);
    const row = find(req.params.id);
    if (!row) return res.sendStatus(404);
    res.set('Cache-Control', 'no-store').json(status(row));
  });

  app.put('/api/booking-requests/:id', verifySameOrigin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = find(id);
    if (!row) return res.status(404).json({ error: 'الحجز غير موجود.' });
    if (row.status === 'cancelled' || row.status === 'completed' || row.driver_status === 'completed') {
      return res.status(400).json({ error: 'لا يمكن تعديل حجز ملغي أو مكتمل.' });
    }
    let parsed = {};
    try { parsed = JSON.parse(row.details || '{}'); } catch {}
    const carName = String(req.body?.carName ?? row.car_name ?? '').trim().slice(0, 120);
    const pickupDate = String(req.body?.pickupDate ?? row.pickup_date ?? '').trim().slice(0, 30);
    const pickupTime = String(req.body?.pickupTime ?? row.pickup_time ?? '').trim().slice(0, 20);
    const dropoffLocation = String(req.body?.dropoffLocation ?? row.dropoff_location ?? '').trim().slice(0, 180);
    const passengers = Math.max(1, Math.min(15, Number(req.body?.passengers ?? parsed.passengers ?? 1) || 1));
    const luggage = Math.max(0, Math.min(20, Number(req.body?.luggage ?? parsed.luggage ?? 0) || 0));
    const flightTicket = String(req.body?.flightTicket ?? parsed.flightTicket ?? '').trim().slice(0, 100);
    const notes = String(req.body?.notes ?? parsed.notes ?? '').trim().slice(0, 1000);

    parsed.car = carName;
    parsed.passengers = passengers;
    parsed.luggage = luggage;
    parsed.flightTicket = flightTicket;
    parsed.notes = notes;

    database().prepare(`
      UPDATE booking_requests
      SET car_name = ?, pickup_date = ?, pickup_time = ?, dropoff_location = ?, details = ?
      WHERE id = ?
    `).run(carName, pickupDate, pickupTime, dropoffLocation, JSON.stringify(parsed), id);

    database().prepare(`
      INSERT INTO booking_messages (id, booking_id, sender_role, sender_name, message, created_at)
      VALUES (?, ?, 'system', 'النظام', ?, ?)
    `).run(randomUUID(), id, `تم تحديث تفاصيل الحجز (${carName || 'السيارة'} · ${pickupDate || 'الموعد'} · ${dropoffLocation || 'الوجهة'})`, new Date().toISOString());

    res.set('Cache-Control', 'no-store').json({ ok: true, booking: status(find(id)) });
  });

  app.post('/api/booking-requests/:id/cancel', verifySameOrigin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = find(id);
    if (!row) return res.status(404).json({ error: 'الحجز غير موجود.' });
    const cust = typeof app.locals.eeGetCustomerSession === 'function' ? app.locals.eeGetCustomerSession(req) : null;
    if (!cust) return res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
    let parsed = {};
    try { parsed = JSON.parse(row.details || '{}'); } catch {}
    if (String(parsed.email || '').toLowerCase() !== String(cust.email || '').toLowerCase()) {
      return res.status(403).json({ error: 'غير مصرح بإلغاء هذا الحجز.' });
    }
    if (row.driver_status === 'completed') {
      return res.status(400).json({ error: 'لا يمكن إلغاء رحلة مكتملة.' });
    }
    database().prepare("UPDATE booking_requests SET status = 'cancelled' WHERE id = ?").run(id);
    database().prepare(`
      INSERT INTO booking_messages (id, booking_id, sender_role, sender_name, message, created_at)
      VALUES (?, ?, 'system', 'النظام', 'تم إلغاء الحجز من قِبل العميل.', ?)
    `).run(randomUUID(), id, new Date().toISOString());
    res.json({ ok: true });
  });

  app.get('/api/booking-requests/:id/messages', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const row = find(id);
    if (!row) return res.status(404).json({ error: 'الحجز غير موجود.' });
    let parsed = {};
    try { parsed = JSON.parse(row.details || '{}'); } catch {}
    const customerAvatarUrl = parsed.customerAvatarUrl
      || (typeof app.locals.eeGetCustomerAvatarByEmail === 'function' ? app.locals.eeGetCustomerAvatarByEmail(parsed.email) : '')
      || '';
    const messages = database().prepare('SELECT * FROM booking_messages WHERE booking_id = ? ORDER BY created_at ASC LIMIT 100').all(id);
    res.json({ ok: true, messages, customerAvatarUrl });
  });

  app.post('/api/booking-requests/:id/messages', verifySameOrigin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const id = String(req.params.id || '').trim();
    const row = find(id);
    if (!row) return res.status(404).json({ error: 'الحجز غير موجود.' });
    const text = String(req.body?.message || '').trim().slice(0, 1200);
    if (!text) return res.status(400).json({ error: 'اكتب رسالتك أولاً.' });

    const asCustomer = req.body?.asCustomer === true;
    const adminUser = !asCustomer && typeof app.locals.eeGetAdminSession === 'function' ? app.locals.eeGetAdminSession(req) : null;
    const driverUser = !asCustomer && !adminUser && typeof app.locals.eeGetDriverSession === 'function' ? app.locals.eeGetDriverSession(req) : null;
    let parsed = {};
    try { parsed = JSON.parse(row.details || '{}'); } catch {}
    let senderRole = 'customer';
    let senderName = parsed.name || 'العميل';
    if (adminUser) {
      senderRole = 'staff';
      const customSender = String(req.body?.senderName || '').trim().slice(0, 80);
      senderName = customSender || adminUser.name || 'إدارة EIGHTY EIGHT';
    } else if (driverUser && (!row.driver_id || row.driver_id === driverUser.id)) {
      senderRole = 'driver';
      senderName = `${driverUser.name || 'السائق'} (السائق)`;
    }
    const msgId = randomUUID();
    const createdAt = new Date().toISOString();
    database().prepare(`
      INSERT INTO booking_messages (id, booking_id, sender_role, sender_name, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(msgId, id, senderRole, senderName, text, createdAt);
    if (senderRole === 'customer' && typeof app.locals.eeDispatchAdminNotification === 'function') {
      app.locals.eeDispatchAdminNotification({
        eventType: 'booking_message',
        title: `رسالة جديدة من العميل ${senderName}`,
        body: text.slice(0, 140),
        linkTab: 'bookings',
        refId: id
      });
    }
    res.json({ ok: true, id: msgId, senderRole, senderName, message: text, createdAt });
  });

  app.patch('/api/booking-requests/:id/messages/:msgId', verifySameOrigin, (req, res) => {
    const adminUser = typeof app.locals.eeGetAdminSession === 'function' ? app.locals.eeGetAdminSession(req) : null;
    if (!adminUser) return res.status(401).json({ error: 'غير مصرح.' });
    const id = String(req.params.id || '').trim();
    const msgId = String(req.params.msgId || '').trim();
    const text = String(req.body?.message || '').trim().slice(0, 1200);
    if (!text) return res.status(400).json({ error: 'نص الرسالة مطلوب.' });
    database().prepare('UPDATE booking_messages SET message = ? WHERE id = ? AND booking_id = ?').run(text, msgId, id);
    res.json({ ok: true });
  });

  app.delete('/api/booking-requests/:id/messages/:msgId', verifySameOrigin, (req, res) => {
    const adminUser = typeof app.locals.eeGetAdminSession === 'function' ? app.locals.eeGetAdminSession(req) : null;
    if (!adminUser) return res.status(401).json({ error: 'غير مصرح.' });
    const id = String(req.params.id || '').trim();
    const msgId = String(req.params.msgId || '').trim();
    database().prepare('DELETE FROM booking_messages WHERE id = ? AND booking_id = ?').run(msgId, id);
    res.json({ ok: true });
  });

  app.patch('/api/booking-requests/:id/days', verifySameOrigin, (req, res) => {
    const adminUser = typeof app.locals.eeGetAdminSession === 'function' ? app.locals.eeGetAdminSession(req) : null;
    if (!adminUser) return res.status(401).json({ error: 'إنهاء الأيام وإدارتها متاح للإدارة فقط.' });
    const id = String(req.params.id || '').trim();
    const row = find(id);
    if (!row) return res.status(404).json({ error: 'الحجز غير موجود.' });
    let parsed = {};
    try { parsed = JSON.parse(row.details || '{}'); } catch {}
    const reqDays = Math.max(1, Math.min(60, Number(req.body?.durationDays || parsed.durationDays) || 1));
    const days = buildDefaultDays(reqDays, row.pickup_date || '', row.driver_id || '', row.driver_name || '', row.car_name || parsed.car || '', parsed.days);
    const dayNumber = Number(req.body?.dayNumber || 0);
    let sysMsg = '';
    if (dayNumber >= 1 && dayNumber <= days.length) {
      const target = days[dayNumber - 1];
      if (req.body?.driverId !== undefined) target.driverId = String(req.body.driverId || '').trim().slice(0, 80);
      if (req.body?.driverName !== undefined) target.driverName = String(req.body.driverName || '').trim().slice(0, 120);
      if (req.body?.carName !== undefined) target.carName = String(req.body.carName || '').trim().slice(0, 120);
      if (req.body?.notes !== undefined) target.notes = String(req.body.notes || '').trim().slice(0, 400);
      if (req.body?.action === 'close') {
        target.status = 'completed';
        target.closedBy = adminUser.name || 'الإدارة';
        target.closedAt = new Date().toISOString();
        sysMsg = `تم إنهاء اليوم ${dayNumber} بواسطة الإدارة (${target.closedBy}).`;
      } else if (req.body?.action === 'reopen') {
        target.status = 'pending';
        target.closedBy = '';
        target.closedAt = '';
        sysMsg = `تمت إعادة فتح اليوم ${dayNumber} بواسطة الإدارة.`;
      } else if (['pending', 'active', 'completed'].includes(req.body?.status)) {
        target.status = req.body.status;
      }
      if (!sysMsg && req.body?.driverName) {
        sysMsg = `تم تعيين السائق (${target.driverName}) لليوم ${dayNumber}.`;
      }
    }
    parsed.durationDays = reqDays;
    parsed.days = days;
    database().prepare('UPDATE booking_requests SET details = ? WHERE id = ?').run(JSON.stringify(parsed), id);
    if (sysMsg) {
      database().prepare(`
        INSERT INTO booking_messages (id, booking_id, sender_role, sender_name, message, created_at)
        VALUES (?, ?, 'system', 'النظام', ?, ?)
      `).run(randomUUID(), id, sysMsg, new Date().toISOString());
    }
    res.json({ ok: true, booking: status(find(id)) });
  });
  app.get('/api/booking-requests', requireStaff, (_req, res) => {
    const rows = database().prepare('SELECT * FROM booking_requests ORDER BY created_at DESC LIMIT 100').all();
    res.set('Cache-Control', 'no-store').json(rows.map(row => ({ ...status(row), details: JSON.parse(row.details) })));
  });
  app.patch('/api/booking-requests/:id', requireStaff, (req, res) => {
    database().prepare('UPDATE booking_requests SET confirmed_at = COALESCE(confirmed_at, ?) WHERE id = ?')
      .run(new Date().toISOString(), req.params.id);
    const row = find(req.params.id);
    if (!row) return res.sendStatus(404);
    res.set('Cache-Control', 'no-store').json(status(row));
  });
};
