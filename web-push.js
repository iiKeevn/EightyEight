'use strict';
// Minimal Web Push sender (RFC 8030 + VAPID RFC 8292 + aes128gcm RFC 8291) on Node's built-in crypto,
// so no extra npm dependency is needed. The VAPID private key never leaves this process: it is read
// from the environment or generated once and kept in the admin database, and it is never logged.
const crypto = require('node:crypto');

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(String(s || ''), 'base64url');

// Only real push services are contacted: the endpoint comes from a browser, so it is untrusted input.
const PUSH_HOST_SUFFIXES = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];
function isAllowedEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:' || u.port) return false;
    return PUSH_HOST_SUFFIXES.some((s) => u.hostname === s || u.hostname.endsWith(`.${s}`));
  } catch { return false; }
}

// Returns { publicKey (b64url, 65-byte uncompressed point), privateJwk } — env first, else stored, else created once.
function ensureVapid(db) {
  const envPub = process.env.EE_VAPID_PUBLIC_KEY;
  const envPriv = process.env.EE_VAPID_PRIVATE_KEY; // base64url 32-byte scalar
  if (envPub && envPriv) {
    const pub = fromB64u(envPub);
    return { publicKey: envPub, privateJwk: { kty: 'EC', crv: 'P-256', d: envPriv, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) } };
  }
  db.exec('CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT)');
  const row = db.prepare("SELECT value FROM site_settings WHERE key = 'vapid_keys'").get();
  if (row) {
    try {
      const k = JSON.parse(row.value);
      if (k.publicKey && k.privateJwk?.d) return k;
    } catch {}
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const keys = { publicKey: b64u(spki.subarray(spki.length - 65)), privateJwk: { kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y } };
  db.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .run('vapid_keys', JSON.stringify(keys), new Date().toISOString());
  return keys;
}

function vapidHeader(endpoint, keys, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const signingKey = crypto.createPrivateKey({ key: keys.privateJwk, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key: signingKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}

// RFC 8291 §3.4. `opts` lets the RFC's test vector pin the ephemeral key and salt.
function encryptPayload(plaintext, subscription, opts = {}) {
  const uaPublic = fromB64u(subscription.keys.p256dh);
  const authSecret = fromB64u(subscription.keys.auth);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error('bad subscription keys');
  const ecdh = crypto.createECDH('prime256v1');
  if (opts.asPrivate) { ecdh.setPrivateKey(fromB64u(opts.asPrivate)); } else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPublic);
  const salt = opts.salt ? fromB64u(opts.salt) : crypto.randomBytes(16);
  const prk = Buffer.from(crypto.hkdfSync('sha256', secret, authSecret, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', prk, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', prk, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const data = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(plaintext), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, data]);
}

// Sends one push. Resolves { ok, status, gone } — `gone` means the subscription is dead and should be deleted.
async function sendWebPush(subscription, payload, keys, { subject = 'mailto:admin@88eg.xyz', ttl = 86400, urgency = 'high' } = {}) {
  if (!isAllowedEndpoint(subscription.endpoint)) return { ok: false, status: 0, gone: true };
  const body = encryptPayload(JSON.stringify(payload), subscription);
  try {
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapidHeader(subscription.endpoint, keys, subject),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: urgency
      },
      body,
      signal: AbortSignal.timeout(10000)
    });
    return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch (err) {
    return { ok: false, status: 0, gone: false, error: err.name === 'TimeoutError' ? 'timeout' : 'network' };
  }
}

module.exports = { ensureVapid, encryptPayload, sendWebPush, isAllowedEndpoint, b64u, fromB64u };
