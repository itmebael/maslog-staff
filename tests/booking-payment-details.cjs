const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const bookings = [
  { id: 1, total_amount: 500, payment_status: 'paid', include_partner: true, partnership_id: 7, partner_rate_type: 'hour', partner_start_hour: 8, partner_hours: 2, booking_line_items: [{item_type:'partnership',line_total:600},{item_type:'entrance',line_total:30}] },
  { id: 2, total_amount: 500, payment_status: 'pending', booking_status: 'confirmed' },
  { id: 3, total_amount: 500, payment_status: 'partial' },
  { id: 4, total_amount: 500, payment_status: 'partial', amount_paid: 125, photographer_name: 'Saved Photographer' },
  { id: 5, total_amount: 500, payment_status: 'refunded', include_partner: true, partnership_id: 8 },
  { id: 6, total_amount: 530, payment_status: 'pending', booking_status: 'completed', amount_paid: 0 },
];
const context = { MaslogConfig: { getClient: () => ({ from: table => ({ select: () => ({
  order: async () => ({ data: bookings }),
  in: async () => ({ data: table === 'partnership_fees' ? [{ id: 7, name: 'Selected Photographer' }] : [] }),
}) }) }) } };
vm.createContext(context);
vm.runInContext(fs.readFileSync('maslog-db.js', 'utf8'), context);
(async () => {
  const rows = await context.MaslogDB.listAdminBookings();
  assert.equal(rows[0].amountPaid, 500);
  assert.equal(rows[1].amountPaid, 0, 'Approval must not imply payment');
  assert.equal(rows[2].amountPaid, null, 'Do not invent a legacy partial amount');
  assert.equal(rows[3].amountPaid, 125);
  assert.equal(rows[4].amountPaid, null, 'Refund status alone does not provide payment history');
  assert.equal(rows[5].amountPaid, 530, 'Completed bookings with zero saved amount fall back to total');
  console.log('PASS: paid, pending, partial and refunded booking amounts');
})().catch(error => { console.error(error); process.exitCode = 1; });
