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

  function status(row) {
    return {
      id: row.id,
      createdAt: row.created_at,
      status: row.status || (row.confirmed_at ? 'confirmed' : 'pending'),
      driverStatus: row.driver_status || 'assigned',
      driverId: row.driver_id || '',
      driverName: row.driver_name || '',
      carName: row.car_name || '',
      pickupDate: row.pickup_date || '',
      priceUsd: Number(row.price_usd) || 0,
      rating: Number(row.rating) || 0,
      ratingNote: row.rating_note || ''
    };
  }

  app.get('/api/booking-requests/status', (_req, res) => res.json({ enabled }));
  app.post('/api/booking-requests', verifySameOrigin, limitSubmissions, (req, res) => {
    if (!enabled) return res.sendStatus(503);
    if (!req.is('application/json')) return res.sendStatus(415);
    const { id, name, phone, details, carName, extraCars, rentalOption, serviceType, pickupDate, pickupTime, pickupLocation, dropoffLocation, priceUsd, couponCode, useWallet, airportTier, passengers, luggage, flightTicket } = req.body || {};
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) || typeof name !== 'string' || !name.trim() ||
        name.length > 120 || typeof phone !== 'string' || !/^\+?\d{7,15}$/.test(phone) ||
        typeof details !== 'string' || !details.trim() || details.length > 3000) {
      return res.sendStatus(400);
    }
    const cust = typeof app.locals.eeGetCustomerSession === 'function' ? app.locals.eeGetCustomerSession(req) : null;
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
      ['car', 'comfort', 'both'].includes(serviceType) ? serviceType : 'car',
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
