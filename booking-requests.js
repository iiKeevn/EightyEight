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
    return database().prepare('SELECT id, created_at, confirmed_at FROM booking_requests WHERE id = ?').get(id);
  }

  function status(row) {
    return { id: row.id, createdAt: row.created_at, status: row.confirmed_at ? 'confirmed' : 'pending' };
  }

  app.get('/api/booking-requests/status', (_req, res) => res.json({ enabled }));
  app.post('/api/booking-requests', verifySameOrigin, limitSubmissions, (req, res) => {
    if (!enabled) return res.sendStatus(503);
    if (!req.is('application/json')) return res.sendStatus(415);
    const { id, name, phone, details } = req.body || {};
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) || typeof name !== 'string' || !name.trim() ||
        name.length > 120 || typeof phone !== 'string' || !/^\+?\d{7,15}$/.test(phone) ||
        typeof details !== 'string' || !details.trim() || details.length > 3000) {
      return res.sendStatus(400);
    }
    const createdAt = new Date().toISOString();
    database().prepare('INSERT OR IGNORE INTO booking_requests (id, created_at, details) VALUES (?, ?, ?)')
      .run(id, createdAt, JSON.stringify({ name: name.trim(), phone, details }));
    res.set('Cache-Control', 'no-store').json(status(find(id)));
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
