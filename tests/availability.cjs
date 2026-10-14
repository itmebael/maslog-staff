const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync('maslog-db.js','utf8'), context);
const db = context.MaslogDB;
const rows = [ {key:'partnership:1',start:9,end:12}, {key:'property:2',start:0,end:24} ];
assert.equal(db.isResourceFree(rows,'property:2'),false);
assert.equal(db.isResourceFree(rows,'property:3'),true);
assert.equal(db.isResourceFree(rows,'partnership:1',0,24),false);
assert.equal(db.isResourceFree(rows,'partnership:1',8,2),false);
assert.equal(db.isResourceFree(rows,'partnership:1',8,1),true);
assert.equal(db.isResourceFree(rows,'partnership:1',12,2),true);
assert.equal(db.isResourceFree(rows,'partnership:1',23,2),false);
assert.equal(db.isResourceFree(rows,'partnership:1',12,1.5),false);
assert.deepEqual(Array.from(db.availableStartHours([{key:'partnership:1',start:0,end:24}],'partnership:1',1)),[]);
assert.ok(!db.availableStartHours(rows,'partnership:1',2).includes(8));
console.log('PASS: daily blocks, overlapping hours, adjacent slots, duration limits and separate resources');

(async () => {
  const reservations = [
    { id: 1, resource_key: 'property:2', hours: '[0,24)', booking_id: 7, walk_in_item_id: null },
    { id: 2, resource_key: 'property:3', hours: '[0,24)', booking_id: null, walk_in_item_id: 8 },
  ];
  context.MaslogConfig = {
    getSession: () => ({ userId: 1 }),
    getClient: () => ({ rpc: async (name) => {
      assert.equal(name, 'get_visitor_capacity');
      return { data: [{ remaining: 100 }] };
    }, from: table => {
      assert.equal(table, 'resource_reservations');
      return { select: () => ({ eq: async (column, date) => {
        assert.equal(column, 'service_date');
        return { data: date === '2026-10-01' ? reservations : [], error: null };
      } }) };
    } }),
  };
  const occupied = await db.listResourceAvailability('2026-10-01');
  assert.equal(db.isResourceFree(occupied, 'property:2'), false, 'Online booking blocks a full day');
  assert.equal(db.isResourceFree(occupied, 'property:3'), false, 'Walk-in blocks the same catalog');
  assert.deepEqual(Array.from(await db.listBookedPropertyIds('2026-10-01')), ['2', '3']);
  assert.equal(db.isResourceFree(await db.listResourceAvailability('2026-10-02'), 'property:2'), true);
  await assert.rejects(() => db.createBooking({ propertyId: 'p2', date: '2026-10-01' }), /Reload the property catalog/);
  await assert.rejects(() => db.createBooking({ propertyId: 2, date: '2026-10-01' }), /already booked/);
  await assert.rejects(() => db.createBooking({ propertyId: 3, date: '2026-10-01' }), /already booked/);
  console.log('PASS: shared online/walk-in daily availability, other dates, and invalid property ID rejection');
})().catch(error => { console.error(error); process.exitCode = 1; });

const schedule = { openingHour: 2, closingHour: 11, available: true };
assert.deepEqual(Array.from(db.availableStartHours([], 'partnership:3', 1, schedule)), [2,3,4,5,6,7,8,9,10]);
assert.equal(db.isResourceFree([], 'partnership:3', 10, 2, schedule), false);
assert.equal(db.isResourceFree([], 'partnership:3', 0, 24, schedule), true);
assert.equal(db.isResourceFree([], 'partnership:3', 2, 1, {...schedule, available: false}), false);
assert.equal(JSON.stringify(db.availableTimeRanges([{key:'partnership:3', start:5, end:7}], 'partnership:3', schedule)), JSON.stringify([{start:2,end:5},{start:7,end:11}]));
assert.equal(db.isResourceFree([{key:'partnership:3',start:5,end:7}], 'partnership:3', 0, 24, schedule), false);
console.log('PASS: configured operating hours, split availability, closing-time limits and whole-day conflicts');
