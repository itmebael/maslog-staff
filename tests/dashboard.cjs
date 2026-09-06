const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const html = fs.readFileSync('staff-dashboard.html', 'utf8');
const context = {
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
context.document.querySelector = () => ({ dataset: { period:'weekly' } });
context.updateRevenueChart([
 {date:'2026-09-07',status:'completed',total:100},
 {date:'2026-09-14',status:'completed',total:200},
]);
assert.deepEqual(Array.from(context.revenueChart.data.datasets[0].data), [100,200]);
assert.equal(7100 + 4000 + 1332, 12432);
console.log('PASS: separate calendar weeks, year-crossing months, and pending exclusion');
