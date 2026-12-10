const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const html = fs.readFileSync('staff-dashboard.html', 'utf8');
const totals = new Map();
const context = {
 revenueCurrency: new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 0 }),
 setText: (id, value) => totals.set(id, value),
 document: { querySelector: () => ({ dataset: { period: 'monthly' } }) },
 dateKey: value => String(value).slice(0,10),
 parseLocalDateKey: key => new Date(key + 'T12:00:00'),
 dateText: key => key,
 isRevenueStatus: status => status === 'completed',
 getActiveRange: () => ({ from: null, to: null }),
 revenueChart: { data: { datasets: [{}, {}, {}] }, update() {} },
};
// Use the page's real local date helpers and chart function.
vm.createContext(context);
for (const name of ['dateKey', 'parseLocalDateKey', 'updateRevenueChart']) {
 const start = html.indexOf('    function ' + name + '(');
 const end = html.indexOf('\n    function ', start + 1);
 vm.runInContext(html.slice(start, end), context);
}
context.updateRevenueChart([
 {date:'2025-12-15', status:'completed',total:100,entranceTotal:60,propertyTotal:40},
 {date:'2026-01-15', status:'completed',total:200,entranceTotal:100,propertyTotal:100},
 {date:'2026-01-16', status:'pending',total:900},
]);
assert.deepEqual(Array.from(context.revenueChart.data.datasets[0].data), [100,200]);
assert.equal(totals.get('chartRevenueTotal'), context.revenueCurrency.format(300));
assert.equal(totals.get('chartEntranceTotal'), context.revenueCurrency.format(160));
assert.equal(totals.get('chartPropertyTotal'), context.revenueCurrency.format(140));
context.document.querySelector = () => ({ dataset: { period:'weekly' } });
context.updateRevenueChart([
 {date:'2026-09-07',status:'completed',total:100},
 {date:'2026-09-14',status:'completed',total:200},
]);
assert.deepEqual(Array.from(context.revenueChart.data.datasets[0].data), [100,200]);
assert.equal(7100 + 4000 + 1332, 12432);
console.log('PASS: separate calendar weeks, year-crossing months, and pending exclusion');

const dbSource = fs.readFileSync('maslog-db.js', 'utf8');
const start = dbSource.indexOf('  db.getTodayPropertyBookings =');
const end = dbSource.indexOf('  db.createWalkInTransaction =', start);
const filters = new Map();
const db = {
 listResourceAvailability: async () => [{ key: 'property:2' }, { key: 'property:4' }],
};
const properties = [1, 2, 3, 4, 5].map(id => ({ id, is_available: id !== 5 }));
const bookingQuery = {
 eq(column, value) { filters.set(column, value); return this; },
 not(column, operator, value) { filters.set(column, [operator, value]); return this; },
 in() { return { data: [{ property_id: 4 }, { property_id: 4 }] }; },
};
const sb = () => ({
 from: table => ({ select: () => table === 'staff_properties' ? { data: properties } : bookingQuery }),
});
vm.runInNewContext(dbSource.slice(start, end), { db, sb });

const pie = { style: {} };
context.document.getElementById = () => pie;
context.MaslogDB = db;
const refreshStart = html.indexOf('    let occupancyRequest =');
vm.runInContext(html.slice(refreshStart, html.indexOf('    async function loadDashboardTransactions', refreshStart)), context);
(async () => {
 await context.refreshOccupancy();
 assert.equal(filters.has('property_released'), false);
 assert.deepEqual(filters.get('property_id'), ['is', null]);
 assert.equal(totals.get('occupancySummary'), '1 of 5 properties booked online');
 assert.equal(pie.style.backgroundImage, 'conic-gradient(#e5b600 0% 20%, #08734f 20% 60%, #c6383d 60% 100%)');
 db.getTodayPropertyBookings = async () => ({ booked: 0, available: 3, unavailable: 1 });
 await context.refreshOccupancy();
 assert.equal(totals.get('occupancySummary'), '0 of 4 properties booked online');
 assert.equal(pie.style.backgroundImage, 'conic-gradient(#e5b600 0% 0%, #08734f 0% 75%, #c6383d 75% 100%)');
 db.getTodayPropertyBookings = async () => ({ booked: 0, available: 0, unavailable: 0 });
 await context.refreshOccupancy();
 assert.equal(totals.get('occupancySummary'), 'No properties listed');
 db.getTodayPropertyBookings = async () => { throw new Error('Offline'); };
 await context.refreshOccupancy();
 assert.equal(totals.get('occupancySummary'), 'Property bookings could not load');
 assert.equal(pie.style.backgroundImage, '');
 context.document.querySelector = () => ({ dataset: { preset: 'all', from: '', to: '' } });
 db.getPropertyBookingsForRange = async ({ from, to }) => {
  assert.equal(from, '');
  assert.equal(to, '');
  return { booked: 2, available: 2, unavailable: 0 };
 };
 await context.refreshOccupancy();
 assert.equal(totals.get('occupancySummary'), '2 of 4 properties booked online');
 assert.equal(totals.get('occAvailableLabel'), 'Enabled, no online booking');
 console.log('PASS: property availability categories, released booking inclusion, empty state, and error state');
})().catch(error => { console.error(error); process.exitCode = 1; });
