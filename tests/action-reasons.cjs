const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const writes = [];
const context = { MaslogConfig: {
  getSession: () => ({ userId: 7, role: 'staff' }),
  getClient: () => ({ from: table => ({
    select: () => ({ eq: () => ({ single: async () => ({ data: { notes: 'Original guest note' } }) }) }),
    update: patch => ({ eq: async () => { writes.push({ table, patch }); return {}; } }),
  }) }),
} };
vm.createContext(context);
vm.runInContext(fs.readFileSync('maslog-db.js', 'utf8'), context);
(async () => {
  const db = context.MaslogDB;
  await assert.rejects(() => db.updateBookingStatus(1, 'cancelled', '  '), /reason is required/);
  await assert.rejects(() => db.voidWalkInTransaction(1, ''), /reason is required/);
  await assert.rejects(() => db.updateClientVerification(1, 2, { reviewStatus: 'rejected' }), /reason is required/);
  assert.equal(writes.length, 0);
  await db.updateBookingStatus(1, 'cancelled', 'Duplicate booking');
  assert.equal(writes[0].patch.booking_status, 'cancelled');
  assert.match(writes[0].patch.notes, /^Original guest note\n/);
  assert.match(writes[0].patch.notes, /cancelled by staff 7 at/);
  assert.match(writes[0].patch.notes, /Duplicate booking$/);
  console.log('Action reason validation and persistence tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
