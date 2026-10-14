const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = { MaslogConfig: { getSession: () => ({ userId: 7 }) } };
vm.createContext(context);
vm.runInContext(fs.readFileSync('maslog-db.js', 'utf8'), context);
const db = context.MaslogDB;
db.getBookingSettings = async () => ({ entranceFees: { adult: 999, child: 50, senior: 60 } });
let checkedIn = false;
db.listAdminBookings = async () => [
  { id: 1, code: 'BK1', status: 'confirmed', paymentStatus: 'pending', total: 500, adults: 2,
    lineItems: [{ item_type: 'entrance', line_total: 160 }], reviewedBy: 7,
    checkedInAt: checkedIn ? '2026-09-07T03:00:00Z' : null, checkedInBy: checkedIn ? 7 : null,
    reviewedAt: '2026-09-06T03:00:00Z', date: '2026-10-01', createdAt: '2026-09-01T00:00:00Z' },
  { id: 2, code: 'BK2', status: 'cancelled', paymentStatus: 'paid', total: 900, reviewedBy: 8 },
  { id: 3, code: 'BK3', status: 'pending', paymentStatus: 'pending', total: 300 },
];
db.listAdminWalkIns = async () => [
  { id: 1, code: 'WI1', cashierUserId: 7, status: 'completed', total: 200, entranceTotal: 80, propertyTotal: 120, createdAt: '2026-09-06T02:00:00Z' },
  { id: 2, code: 'WI2', cashierUserId: 8, status: 'completed', total: 100 },
];
(async () => {
  const beforeCheckIn = await db.listAdminTransactions();
  assert.equal(beforeCheckIn.find(row => row.code === 'BK1').status, 'awaiting_check_in');
  assert.equal(beforeCheckIn.filter(db.isRevenueTransaction).reduce((sum, row) => sum + row.total, 0), 300,
    'Approval must not add online booking revenue before staff check-in');
  checkedIn = true;
  const rows = await db.listAdminTransactions();
  assert.equal(rows.length, 5);
  const online = rows.find(row => row.code === 'BK1');
  assert.equal(online.date, '2026-09-07T03:00:00Z', 'Revenue belongs to the check-in date');
  assert.equal(online.entranceTotal, 160, 'Historical fees must survive rate changes');
  assert.equal(online.propertyTotal, 340);
  assert.equal(db.revenueAmount(online), 500, 'Checked-in online bookings report their collected amount');
  assert.equal(rows.filter(db.isRevenueTransaction).reduce((sum, row) => sum + db.revenueAmount(row), 0), 800);
  const staff = await db.listStaffTransactions();
  assert.equal(staff.length, 2);
  assert.ok(staff.some(row => row.source === 'Online Booking'));
  assert.ok(staff.every(row => row.staffUserId === 7));
  for (const file of fs.readdirSync('.').filter(file => /\.(js|html)$/.test(file))) {
    const source = fs.readFileSync(file, 'utf8');
    const scripts = file.endsWith('.js') ? [source] : [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match => match[1]);
    scripts.forEach(script => new vm.Script(script, { filename: file }));
  }
  console.log('PASS: mixed sources, staff ownership, revenue statuses, transaction dates, historical rates, and script syntax');
})().catch(error => { console.error(error); process.exitCode = 1; });
