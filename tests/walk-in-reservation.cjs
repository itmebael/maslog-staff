const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('walk-in-transaction.html', 'utf8');

async function check(fail) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      value: 'Guest', disabled: false, lastChild: {}, textContent: '',
      reportValidity: () => true,
      addEventListener(event, handler) { this[event] = handler; },
    });
    return elements.get(id);
  };
  let saves = 0, prints = 0, previews = 0;
  const alerts = [];
  const db = { createWalkInTransaction: async data => {
    saves++;
    assert.equal(data.items[0].propertyId, 2);
    assert.equal(data.serviceDate, '2026-10-01');
    assert.equal(element('srPrintBtn').disabled, true);
    assert.equal(element('srNewBtn').disabled, true);
    if (fail) throw new Error('Rental not available');
  } };
  const context = {
    document: { getElementById: element, querySelector: () => ({ dataset: { pay: 'cash' } }) },
    cart: [{ type: 'property', propertyId: 2, name: 'Cottage Rental', qty: 1, price: 100 }],
    rentalDate: { value: '2026-10-01', disabled: false },
    currentReceiptSaved: false, currentReceiptData: null,
    adminFees: { entrance: { adult: 100, child: 50, senior: 75, infant: 0 } },
    currentTotals: () => ({ subtotal: 100, tax: 12, discount: 0, total: 112 }),
    receiptApprover: () => 'Staff', fmt: String,
    alert: message => alerts.push(message), refreshAvailability: async () => {},
    openReceiptPopup: () => previews++, MaslogDB: db,
    window: { MaslogDB: db, print: () => { assert.equal(context.currentReceiptSaved, true); prints++; } },
  };
  vm.createContext(context);
  const start = source.indexOf('    async function renderSideReceipt()');
  const end = source.indexOf('    document.getElementById("srNewBtn").addEventListener', start);
  vm.runInContext(source.slice(start, end), context);
  await context.renderSideReceipt();
  assert.equal(saves, 0, 'Preview must not save or reserve anything');
  assert.equal(previews, 1);
  assert.equal(context.currentReceiptSaved, false);
  await element('srPrintBtn').click();
  assert.equal(saves, 1);
  assert.equal(prints, fail ? 0 : 1, 'Printing requires a successful database save');
  assert.equal(context.currentReceiptSaved, !fail);
  assert.equal(element('srPrintBtn').disabled, false);
  assert.equal(element('srNewBtn').disabled, false);
  assert.equal(context.rentalDate.disabled, false);
  if (fail) assert.deepEqual(alerts, ['Rental not available']);
  else {
    await element('srPrintBtn').click();
    assert.equal(saves, 1, 'Reprinting must not create a duplicate sale');
    assert.equal(prints, 2);
  }
}
(async () => {
  await check(false);
  await check(true);
  console.log('PASS: preview does not save; Print saves first; reprints do not duplicate; conflicts prevent printing');
})().catch(error => { console.error(error); process.exitCode = 1; });
