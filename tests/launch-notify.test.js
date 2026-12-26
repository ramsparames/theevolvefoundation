const assert = require('node:assert/strict');
const handler = require('../api/student-compass/submit');
const originalFetch = global.fetch;
const originalKey = process.env.RESEND_API_KEY;
const originalEnquiry = process.env.ENQUIRY_EMAIL;
let delivered = [];
let fail = false;
global.fetch = async (url, options) => {
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(options.headers.Authorization, 'Bearer test');
  delivered.push(JSON.parse(options.body));
  return { ok: !fail };
};
process.env.RESEND_API_KEY = 'test';
process.env.ENQUIRY_EMAIL = 'test-inbox@example.com';

let ip = 0;
async function submit(body, method = 'POST', headers = {}) {
  let result;
  const res = { setHeader() {}, end(data) { result = { status: this.statusCode, body: JSON.parse(data) }; } };
  await handler({ method, body: { type: 'compass-launch-notification', ...(body || {}) }, headers: { 'x-forwarded-for': String(++ip), ...headers } }, res);
  return result;
}
(async () => {
  const good = { email: '  Student@example.com  ', consent: true, website: '' };
  assert.equal((await submit(good, 'GET')).status, 405);
  assert.equal((await submit(good, 'POST', { 'sec-fetch-site': 'cross-site' })).status, 403);
  for (const body of [null, { ...good, email: 'invalid' }, { ...good, consent: false }, { ...good, website: 'bot' }]) {
    assert.equal((await submit(body)).status, 400);
  }
  assert.equal(delivered.length, 0);
  assert.equal((await submit(good)).status, 200);
  assert.equal(delivered[0].to[0], 'test-inbox@example.com');
  assert.match(delivered[0].text, /student@example\.com/);
  fail = true;
  assert.equal((await submit(good)).status, 502);
  delete process.env.RESEND_API_KEY;
  assert.equal((await submit(good)).status, 503);
  for (let i = 0; i < 5; i++) assert.equal((await submit(good, 'POST', { 'x-forwarded-for': 'same-ip' })).status, 503);
  assert.equal((await submit(good, 'POST', { 'x-forwarded-for': 'same-ip' })).status, 429);
  console.log('PASS: method, cross-site, email, consent, honeypot, delivery, failure, missing configuration and rate limit');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  global.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = originalKey;
  if (originalEnquiry === undefined) delete process.env.ENQUIRY_EMAIL; else process.env.ENQUIRY_EMAIL = originalEnquiry;
});
