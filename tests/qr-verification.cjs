const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    hidden: true, textContent: '', value: '', listeners: {},
    classList: { add() {}, remove() {} }, scrollIntoView() {}, focus() {},
    addEventListener(event, handler) { this.listeners[event] = handler; },
  });
  return elements.get(id);
}
let used = false;
let failure = false;
let writes = 0;
let statusUpdate = null;
let decode;
let cameraFails = false;
const booking = { id: 42, code: 'BK-CLIENT-123', status: 'confirmed', paymentStatus: 'paid',
  customer: 'Client Name', guests: 3, date: '2026-09-15', total: 500 };
const context = {
  URL, URLSearchParams, console, alert() {}, Event: class {},
  document: { getElementById: element, querySelector: element },
  dispatchEvent() {},
  Html5Qrcode: class {
    async start(camera, options, callback) {
      if (cameraFails) throw new Error('Camera unavailable');
      decode = callback;
      assert.ok(options.qrbox(200, 180).width < 180);
    }
    async stop() {}
  },
  MaslogDB: {
    async listAdminBookings() { if (failure) throw new Error('Database unavailable'); return [booking]; },
    async hasValidQrVerification() { return used; },
    async recordQrVerification() { writes++; used = true; },
    async completeBookingCheckIn(id, amount) { statusUpdate = { id, status: 'completed', amount }; booking.status = 'completed'; },
  },
};
context.window = context;
vm.createContext(context);
const html = fs.readFileSync('qr-verification.html', 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(match => match[1]).find(script => script.includes('function parseQrValue'));
vm.runInContext(script, context);
(async () => {
  for (const value of [
    '#bk-client-123', JSON.stringify({ id: booking.code }),
    JSON.stringify({ bookingCode: booking.code, receiptNo: 'OTHER' }),
    JSON.stringify({ booking_code: booking.code }),
    JSON.stringify({ bookingId: 42 }), JSON.stringify({ booking_id: 42 }),
    'https://client.example/booking?bookingId=42',
    `file:///C:/Users/Abel/Downloads/maslog-main%20-%20client/e-receipts.html#receipt=${booking.code}`,
    `https://client.example/e-receipts.html#receipt=${booking.code}`,
    `https://client.example/e-receipts.html?receipt=${booking.code}`,
    'https://client.example/e-receipts.html#receipt=%42%4B-CLIENT-123',
    `https://client.example/booking?data=${encodeURIComponent(JSON.stringify({ id: booking.code }))}`,
  ]) {
    await context.submitQr(value);
    assert.equal(element('resultBadgeText').textContent, 'Ready for Check-In', value);
    assert.equal(element('checkInBtn').hidden, false);
  }
  const originalCode = booking.code;
  booking.code = 'BKMU20ZIST';
  await context.submitQr('file:///C:/Users/Abel/Downloads/maslog-main%20-%20client/e-receipts.html#receipt=BKMU20ZIST');
  assert.equal(element('resultBadgeText').textContent, 'Ready for Check-In');
  assert.equal(element('rId').textContent, 'BKMU20ZIST');
  assert.equal(element('rGuest').textContent, 'Client Name');
  booking.code = originalCode;
  await context.submitQr(booking.code);
  assert.equal(writes, 0, 'Scanning must not check the client in automatically');
  await element('checkInBtn').listeners.click();
  assert.equal(writes, 1);
  assert.deepEqual(statusUpdate, { id: 42, status: 'completed', amount: 500 });
  assert.equal(element('qrCode').value, '');
  assert.equal(element('resultCard').hidden, true);
  assert.equal(element('checkInBtn').hidden, true);
  assert.equal(element('rGuest').textContent, '-');
  assert.equal(element('checkInMessage').textContent, '');
  assert.match(element('scanMessage').textContent, /Ready for the next client/);
  await context.submitQr(booking.code);
  assert.equal(element('scanMessage').textContent, '');
  assert.equal(element('resultBadgeText').textContent, 'Already Used');
  assert.equal(element('checkInBtn').hidden, true);
  used = false;
  for (const status of ['pending', 'cancelled', 'rejected']) {
    booking.status = status;
    await context.submitQr(booking.code);
    assert.equal(element('checkInBtn').hidden, true);
  }
  booking.status = 'confirmed';
  booking.paymentStatus = 'refunded';
  await context.submitQr(booking.code);
  assert.equal(element('checkInBtn').hidden, true);
  booking.paymentStatus = 'paid';
  for (const value of ['{}', 'null', 'https://example.com', 'UNKNOWN',
    JSON.stringify({ source: 'walk_in', bookingCode: booking.code })]) {
    await context.submitQr(value);
    assert.equal(element('checkInBtn').hidden, true, value);
  }
  cameraFails = true;
  await element('startScanBtn').listeners.click();
  cameraFails = false;
  await element('startScanBtn').listeners.click();
  assert.equal(typeof decode, 'function', 'Camera must retry after failure');
  failure = true;
  await Promise.all([decode(booking.code), decode(booking.code)]);
  assert.equal(element('resultBadgeText').textContent, 'Invalid QR');
  assert.equal(element('rCottage').textContent, 'Database unavailable');
  assert.equal(element('checkInBtn').hidden, true);
  console.log('PASS: client QR formats, booking ID lookup, eligibility, explicit check-in, camera retry and scan errors');
})().catch(error => { console.error(error); process.exitCode = 1; });
