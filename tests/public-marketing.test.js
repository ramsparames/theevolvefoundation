const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = name => fs.readFileSync(name, 'utf8');
const home = read('index.html');
for (const message of [
  'YOUNG ADULT DEVELOPMENT',
  'Navigate life’s transitions. Take ownership of your future.',
  'The Evolve Foundation is a personal development platform for young people aged 17 to 25.',
  'We do not tell young people who they should become.',
  'Personal Ownership',
  'Own your choices.',
  'Own your direction.',
  'Own your transition.',
  'Own your growth.',
  'Mentor for Young Adults',
  'Developing young adults, together.'
]) assert.ok(home.includes(message), 'Homepage lost brand content: ' + message);
assert.match(home, /<figure class="brand-focus">[\s\S]*?<svg/);
assert.match(read('v2.css'), /\.brand-positioning-grid\{/);
const marketing = ['index.html','experiences.html','compass.html','launchpad.html','ignite.html','momentum.html','partnerships.html','for-colleges.html','for-organisations.html','for-students.html','for-parents.html','campus-launchpad.html'];
for (const file of marketing) {
  const html = read(file);
  for (const m of html.matchAll(/(?:₹|INR\s*|Rs\.?\s*)\s*([\d,]+)/g)) {
    assert.ok(['999','4,999'].includes(m[1].replace(/,+$/, '')), file + ': unexpected public programme fee ' + m[0]);
  }
  assert.ok(!html.includes('Who We Work With'), file + ': obsolete audience navigation');
}
for (const file of ['ignite.html','momentum.html','partnerships.html']) {
  const html = read(file);
  assert.match(html, /proposal/i, file + ': expected proposal-led engagement');
  assert.match(html, /mailto:enquire@theevolvefoundation\.com/);
  assert.doesNotMatch(html, /(?:₹|INR\s*|Rs\.?\s*)\s*\d/, file + ': institutional pricing must not be displayed');
}
assert.match(read('compass.html'), /Notify me at launch/);
assert.match(read('compass.html'), /id="launch-notify-form"/);
assert.doesNotMatch(read('compass.html'), /href="compass\/app\.html"/);
assert.match(read('launchpad.html'), /₹4,999/);
assert.match(read('launchpad.html'), /Start enrolment for Cohort 02/);
assert.ok(JSON.parse(read('vercel.json')).redirects.some(r => r.source === '/Ignite_College_Brief.pdf' && r.destination === '/ignite.html'));
console.log('PASS: production brand, public individual fees, institutional proposal pathways, launch and enrolment CTAs, obsolete priced brochure routing');
