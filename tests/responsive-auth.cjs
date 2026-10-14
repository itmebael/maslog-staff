// Real-browser layout and interaction checks; no live database is contacted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  const root = path.resolve(__dirname, '..');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'maslog-browser-'));
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', ({'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png'})[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let socket;
  try {
    let port;
    for (let i = 0; i < 100; i++) {
      try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; break; } catch { await pause(100); }
    }
    assert.ok(port, 'Chrome debugging endpoint started');
    const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
    let id = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const result = JSON.parse(event.data);
      if (result.method === 'Page.javascriptDialogOpening') socket.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
      if (pending.has(result.id)) { pending.get(result.id)(result); pending.delete(result.id); }
    });
    const send = async (method, params = {}) => {
      const callId = ++id;
      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out: ${method}`)), 15000);
        pending.set(callId, result => { clearTimeout(timer); resolve(result); });
        socket.send(JSON.stringify({ id: callId, method, params }));
      });
      if (result.error) throw new Error(JSON.stringify(result.error));
      return result.result;
    };
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await send('Network.enable');
    await send('Network.setBlockedURLs', { urls: ['https://*'] });
    await send('Page.enable');
    const visit = async page => {
      await send('Page.navigate', { url: `${origin}/${page}` });
      for (let i = 0; i < 100; i++) {
        if (await evaluate(`document.readyState === 'complete' && location.pathname.endsWith('${page}')`)) break;
        await pause(50);
      }
      await pause(200);
    };
    await visit('index.html');
    for (const width of [320, 390, 768, 1024, 1440]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 600, deviceScaleFactor: 1, mobile: false });
      await evaluate(`document.getElementById('forgotLink').click()`);
      const layout = await evaluate(`(() => {
        const card = document.querySelector('.login-wrap').getBoundingClientRect();
        const modal = document.querySelector('.reset-modal').getBoundingClientRect();
        return { cardRight: card.right, modalRight: modal.right, modalTop: modal.top, modalBottom: modal.bottom };
      })()`);
      assert.ok(layout.cardRight <= width + 1 && layout.modalRight <= width + 1 && layout.modalTop >= 0 && layout.modalBottom <= 601, `Sign-in/reset at ${width}: ${JSON.stringify(layout)}`);
      await evaluate(`document.getElementById('resetClose').click()`);
    }
    await evaluate(`document.getElementById('forgotLink').click(); document.getElementById('resetModal').click()`);
    assert.equal(await evaluate(`document.getElementById('resetModal').classList.contains('open')`), true);
    await evaluate(`document.getElementById('toggleResetPassword').click()`);
    assert.equal(await evaluate(`document.getElementById('resetPassword').type`), 'text');
    await evaluate(`document.getElementById('toggleResetPassword').click()`);
    assert.equal(await evaluate(`document.getElementById('resetPassword').type`), 'password');
    await evaluate(`document.getElementById('resetClose').click(); localStorage.setItem('maslog_session_v2', JSON.stringify({role:'staff', userId:1, fullName:'Test Staff'}))`);
    await visit('index.html');
    assert.equal(await evaluate('location.pathname'), '/staff-dashboard.html');
    for (const width of [320, 390, 768, 1024, 1440]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      for (const page of ['staff-dashboard.html', 'online-booking.html', 'transaction-history.html', 'walk-in-transaction.html', 'qr-verification.html', 'staff-fees.html']) {
        await visit(page);
        const metrics = await evaluate(`(() => {
          const content = document.querySelector('.content').getBoundingClientRect();
          const hero = document.querySelector('.hero').getBoundingClientRect();
          const overflow = [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.table-wrap, .sidebar')).slice(0, 12).map(el => el.tagName + '.' + el.className);
          return { width: innerWidth, scroll: document.documentElement.scrollWidth, left: content.left, right: content.right, top: content.top, heroBottom: hero.bottom, overflow };
        })()`);
        assert.ok(metrics.scroll <= width + 1 && metrics.right <= width + 1 && metrics.left >= 0, `${page} ${width}: ${JSON.stringify(metrics)}`);
        if (page === 'staff-dashboard.html' && width <= 900) assert.ok(metrics.top >= metrics.heroBottom - 1, `Dashboard header overlap at ${width}`);
      }
      console.log(`PASS: Staff layouts at ${width}px`);
    }
    await visit('staff-dashboard.html');
    for (const dismiss of [
      `document.getElementById('logoutCancel').click()`,
      `document.getElementById('logoutOverlay').click()`,
      `document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}))`,
    ]) {
      await evaluate(`document.querySelector('.btn-logout').click(); ${dismiss}`);
      assert.equal(await evaluate(`JSON.parse(localStorage.getItem('maslog_session_v2')).role`), 'staff', 'Dismissing logout must preserve the session');
    }
    await send('Page.navigate', { url: 'about:blank' });
    await pause(100);
    await visit('index.html');
    assert.equal(await evaluate('location.pathname'), '/staff-dashboard.html', 'Leaving without logout must resume the dashboard');
    await send('Page.reload');
    await pause(300);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('maslog_session_v2')).role`), 'staff', 'Reload must preserve the session');
    await evaluate(`document.querySelector('.btn-logout').click(); document.getElementById('logoutConfirm').click()`);
    await visit('index.html');
    assert.equal(await evaluate('location.pathname'), '/index.html');
    assert.equal(await evaluate(`localStorage.getItem('maslog_session_v2')`), null, 'Only confirmed logout clears the session');
    console.log('PASS: six Staff pages at five viewport widths, reset backdrop, password visibility, session return and logout');
    await send('Browser.close');
  } finally {
    socket?.close(); browser.kill(); server.close();
    // Profile is an isolated OS temporary directory; retained if Chrome is still closing.
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
