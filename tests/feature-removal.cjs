const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
for (const file of fs.readdirSync('.').filter(file => /\.(html|js|css)$/.test(file))) {
  const source = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.html')) {
    for (const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!/src\s*=|application\//i.test(match[1])) new vm.Script(match[2], { filename: file });
    }
    assert.doesNotMatch(source, /partnership|photographer|includePartner/i, `${file} has removed feature references`);
    for (const match of source.matchAll(/(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g)) {
      const target = match[1];
      if (target.includes("${") || /^(?:https?:|data:|mailto:|tel:|\/)/.test(target)) continue;
      assert.ok(fs.existsSync(target), `${file} references missing ${target}`);
    }
  } else if (file.endsWith('.js')) new vm.Script(source, { filename: file });
}
assert.ok(!fs.existsSync('partnership-bookings.html'));
assert.ok(!fs.existsSync('partnership-bookings.js'));
console.log('PASS: script syntax, local page assets and removed feature UI');
