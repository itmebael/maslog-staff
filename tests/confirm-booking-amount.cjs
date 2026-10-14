const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let updatePatch = null;
let updateId = null;
const context = {
  MaslogConfig: {
    getSession: () => ({ userId: 9 }),
    getClient: () => ({
      from: table => ({
        update: patch => {
          assert.equal(table, 'bookings');
          updatePatch = patch;
          return {
            eq: async (column, value) => {
              assert.equal(column, 'id');
              updateId = value;
              return { error: null };
            },
          };
        },
      }),
    }),
  },
};

vm.createContext(context);
vm.runInContext(fs.readFileSync('maslog-db.js', 'utf8'), context);

(async () => {
  await context.MaslogDB.confirmBookingAmount(42, 750);
  assert.equal(updateId, 42);
  assert.equal(updatePatch.booking_status, 'confirmed');
  assert.equal(updatePatch.payment_status, 'paid');
  assert.equal(updatePatch.amount_paid, 750);
  assert.equal(updatePatch.reviewed_by, 9);
  assert.ok(updatePatch.reviewed_at);
  await context.MaslogDB.completeBookingCheckIn(43, 530);
  assert.equal(updateId, 43);
  assert.equal(updatePatch.booking_status, 'completed');
  assert.equal(updatePatch.payment_status, 'paid');
  assert.equal(updatePatch.amount_paid, 530);
  await assert.rejects(() => context.MaslogDB.confirmBookingAmount(42, Number.NaN), /Could not confirm/);
  console.log('PASS: confirming booking amount saves paid amount and confirmed status');
})().catch(error => { console.error(error); process.exitCode = 1; });
