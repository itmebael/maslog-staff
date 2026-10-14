const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('portal-nav.js', 'utf8');
const monitor = source.slice(source.indexOf('  function startBookingNotifications()'), source.indexOf('  if (document.readyState'));
function element() {
  return { children: [], parts: {}, listeners: {}, hidden: false,
    appendChild(child) { this.children.push(child); },
    setAttribute() {},
    querySelector(selector) { return this.children.find(child => selector === '.' + child.className) || (this.parts[selector] ||= element()); },
    addEventListener(type, callback) { this.listeners[type] = callback; },
  };
}
const storage = new Map();
let rows = [{ id: 1, booking_status: 'pending' }];
let fail = false;
let session = { role: 'staff', userId: 9 };
let tick;
let badge;
let requests = 0;
const document = { hidden: false, body: element(), head: element(), createElement: element, addEventListener() {} };
const context = { document, console: { warn() {} },
  getSavedSession: () => session,
  sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  waitForMaslogDB: async () => ({ listBookingNotifications: async () => {
    requests++;
    if (fail) throw Error('Offline');
    return rows;
  } }),
  setPendingBookingBadge: value => { badge = value; },
  setInterval: (callback, delay) => { assert.equal(delay, 10000); tick = callback; },
};
const settle = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  vm.runInNewContext(monitor + '\nstartBookingNotifications();', context);
  await settle();
  assert.equal(document.body.children.length, 0, 'Initial bookings do not alert');
  assert.equal(badge, 1);
  rows = [{ id: 1, booking_status: 'confirmed' }, { id: 2, booking_status: 'pending', guest_name: '<img onerror=alert(1)>', booking_code: 'BK2' }];
  await tick();
  const popup = document.body.children[0];
  assert.equal(popup.querySelector('h2').textContent, 'New booking received');
  assert.equal(popup.querySelector('p').textContent, 'BK2 · <img onerror=alert(1)>');
  assert.equal(badge, 1, 'New bookings are detected even when the pending count stays unchanged');
  popup.querySelector('button').listeners.click();
  await tick();
  assert.equal(popup.hidden, true, 'Repeat polling does not reopen dismissed alerts');
  fail = true;
  rows.push({ id: 3 }, { id: 4 });
  await tick();
  fail = false;
  await tick();
  assert.equal(popup.querySelector('h2').textContent, '2 new bookings received', 'Retries preserve unseen bookings');
  popup.querySelector('button').listeners.click();
  rows.push({ id: 5, booking_code: 'BK5' });
  await tick();
  assert.equal(popup.hidden, false);
  assert.equal(popup.querySelector('h2').textContent, 'New booking received');
  rows.push({ id: 6 });
  await tick();
  assert.equal(popup.querySelector('h2').textContent, '2 new bookings received');
  popup.querySelector('button').listeners.click();
  await tick();
  assert.equal(popup.hidden, true, 'Booking alerts are deduplicated');
  document.body.children = [];
  vm.runInNewContext(monitor + '\nstartBookingNotifications();', context);
  await settle();
  assert.equal(document.body.children.length, 0, 'Navigation does not repeat alerts');
  const previousRequests = requests;
  document.hidden = true;
  await tick();
  document.hidden = false;
  session = null;
  await tick();
  assert.equal(requests, previousRequests, 'Hidden or logged-out pages do not poll');
  console.log('Booking notification tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
