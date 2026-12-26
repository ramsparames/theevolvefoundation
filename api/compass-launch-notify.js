// Launch requests go to the existing Evolve enquiries inbox via Resend.
// No assessment session, checkout or database writes are made.
const attempts = new Map();
const WINDOW = 60 * 60 * 1000;
function allowed(ip) {
  const now = Date.now();
  for (const [key, row] of attempts) if (now - row.start >= WINDOW) attempts.delete(key);
  if (!attempts.has(ip) && attempts.size >= 5000) return false;
  const row = attempts.get(ip) || { start: now, count: 0 };
  row.count++;
  attempts.set(ip, row);
  return row.count <= 5;
}
function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(res, 405, { ok: false, message: 'Method not allowed.' });
  }
  const headers = req.headers || {};
  if (headers['sec-fetch-site'] === 'cross-site') return reply(res, 403, { ok: false, message: 'Invalid request.' });
  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid body');
  } catch {
    return reply(res, 400, { ok: false, message: 'Invalid request.' });
  }
  const ip = String(headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (!allowed(ip)) return reply(res, 429, { ok: false, message: 'Too many requests. Please try again later.' });
  if (body.website) return reply(res, 400, { ok: false, message: 'Invalid request.' });
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || body.consent !== true) {
    return reply(res, 400, { ok: false, message: 'A valid email and consent are required.' });
  }
  if (!process.env.RESEND_API_KEY) return reply(res, 503, { ok: false, message: 'Notification requests are temporarily unavailable.' });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
        'Content-Type': 'application/json'
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'The Evolve Foundation <enquire@theevolvefoundation.com>',
        to: [process.env.ENQUIRY_EMAIL || 'enquire@theevolvefoundation.com'],
        subject: 'Compass launch notification request',
        text: 'Email: ' + email + '\nRequested: Compass launch notification.\nConsent: confirmed adult or parent/legal guardian and launch notification opt-in.\nReceived: ' + new Date().toISOString()
      })
    });
    if (!response.ok) throw new Error('Email service returned an error');
    return reply(res, 200, { ok: true });
  } catch {
    return reply(res, 502, { ok: false, message: 'Could not send your request. Please try again.' });
  }
};
