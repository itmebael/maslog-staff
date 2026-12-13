(function () {
  if (window.maslogRefundSupportStarted) return;
  window.maslogRefundSupportStarted = true;
  const session = window.MaslogConfig?.getSession();
  if (!session?.userId) return;
  const staff = ['staff', 'admin'].includes(session.role);
  const page = location.pathname.split('/').pop();
  const showInbox = staff ? page === 'cancellations.html' : page === 'customer-service.html';
  const db = MaslogConfig.getClient();
  let active = null, busy = false, requests = [], messages = [];
  const conversationKey = staff && showInbox ? `maslog_staff_refund_conversation:${session.userId}` : null;
  const drawer = staff && showInbox ? document.getElementById('refundInbox')?.closest('dialog') : null;
  let pendingOpen = conversationKey ? localStorage.getItem(conversationKey) : null;
  let notices = [];
  function openStaffConversation(request) {
    active = String(request.id);
    if (conversationKey) localStorage.setItem(conversationKey, active);
    box.hidden = false;
    if (drawer && !drawer.open) drawer.showModal();
    box.querySelector('h2').textContent = `Refund conversation — ${request.bookings?.booking_code || request.booking_id}`;
  }
  drawer?.addEventListener('close', () => {
    if (drawer.open) return;
    active = null;
    pendingOpen = null;
    afterRecovery = null;
    localStorage.removeItem(conversationKey);
    box.hidden = true;
  });
  function messagingIdentity() { return MaslogConfig.getSupportIdentity ? MaslogConfig.getSupportIdentity() : db.auth.getUser(); }
  const style = document.createElement('style');
  style.textContent = `
    .support-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#22c55e;margin-left:7px;box-shadow:0 0 0 2px #dcfce7}
    .refund-support{box-sizing:border-box;min-width:0;padding:22px;margin:16px 0 24px;background:#fff;border:1px solid #e1ebe5;border-radius:20px;color:#173f2c;box-shadow:0 6px 24px #173f2c06;font-size:14px;line-height:1.55}
    .refund-support[hidden]{display:none}
    .refund-support h2{font-size:18px;line-height:1.35;font-weight:650;letter-spacing:-.3px;margin:0 0 6px}
    .refund-support [data-summary]{font-size:13px;line-height:1.5;color:#728078;margin:0 0 18px}
    .refund-support [data-reason]:empty,.refund-support [role=alert]:empty{display:none}
    .refund-support button,.refund-support select,.refund-support textarea,.refund-support input{box-sizing:border-box;font:inherit;max-width:100%}
    .refund-support button{min-height:44px;padding:11px 16px;background:#166534;color:#fff;border:0;border-radius:11px;cursor:pointer;font-weight:600}
    .refund-support button:hover{background:#14532d}
    .refund-support button:disabled{opacity:.55;cursor:wait}
    .refund-support button:focus-visible,.refund-support input:focus-visible,.refund-support textarea:focus-visible,.refund-support select:focus-visible{outline:3px solid #b2ddc2;outline-offset:3px}
    .refund-support select,.refund-support textarea{width:100%;padding:12px 14px;border:1px solid #cfddd3;border-radius:12px;background:#fbfdfb;color:#173f2c}
    .refund-support textarea{display:block;min-height:112px;resize:vertical;font-size:14px;line-height:1.6}
    .refund-support textarea::placeholder{color:#8a968f}
    .refund-messages{max-height:420px;overflow:auto;overscroll-behavior:contain;padding:1px 0}
    .refund-message{padding:16px;background:#f1f8f3;border:1px solid #e4eee6;border-radius:14px;margin:0 0 12px;white-space:pre-wrap;overflow-wrap:anywhere}
    .refund-message small{display:block;font-size:11px;line-height:1.5;color:#748278;margin-bottom:8px}
    .refund-message strong{display:block;font-size:13px;line-height:1.5;font-weight:650;margin-bottom:8px}
    .refund-message p{margin:0;font-size:14px;line-height:1.7;color:#345443}
    .refund-message button{margin-top:12px;font-size:12px;min-height:38px}
    .refund-support form{border-top:1px solid #e8eee9;margin-top:8px;padding-top:18px;display:grid;gap:16px}
    .refund-support form[hidden]{display:none}
    .refund-support form.refund-session:not([hidden]){display:grid;grid-template-columns:1fr;gap:10px;padding:16px}
    .staff-chat:has(.refund-session:not([hidden])) .refund-messages{display:none}
    .refund-support .refund-session label{min-width:0;grid-template-columns:minmax(0,1fr)}
    .refund-support .refund-session input[type=password]{
      box-sizing:border-box;width:100%;min-width:0;min-height:46px;padding:10px 14px;
      border:1px solid #91ab9c;border-radius:12px;background:#fff;color:#173f2c;
      font:inherit;font-weight:400;font-size:16px;line-height:1.5
    }
    .refund-support .refund-session input[type=password]:focus{
      border-color:#08783c;outline:2px solid #08783c;outline-offset:1px
    }
    .refund-support .refund-session>button{grid-column:auto;grid-row:auto;width:100%}
    .refund-session [role=alert]:empty{display:none}
    .refund-support label{display:grid;gap:8px;font-size:13px;font-weight:600;line-height:1.5}
    .refund-support label[hidden]{display:none}
    .refund-support .attachment-hint{font-size:11px;font-weight:400;color:#78877d;line-height:1.5}
    .refund-support input[type=file]{width:100%;padding:10px;border:1px dashed #cbdcd0;border-radius:12px;background:#fafcfb;color:#728078;font-size:12px;font-weight:400;cursor:pointer}
    .refund-support input[type=file]::file-selector-button{font:inherit;font-weight:600;border:0;border-radius:8px;background:#e8f2eb;color:#25643e;padding:9px 12px;margin-right:10px;cursor:pointer}
    .refund-support form>button{width:100%;margin:0}
    .refund-support [role=alert]{color:#b91c1c;font-size:12px;line-height:1.5;margin:12px 0 0}
    .refund-support a{color:#166534;text-decoration:underline}
    @media(max-width:380px){.refund-support{padding:16px}.refund-support h2{font-size:17px}.refund-message{padding:13px}}
  `;
  style.textContent += `
    .refund-support{padding:0;overflow:hidden;border-radius:18px;background:#fff;box-shadow:0 8px 28px #183c2a08}
    .refund-support h2{padding:20px 20px 0;margin-bottom:4px;font-size:17px}
    .refund-support [data-summary]{padding:0 20px 16px;margin:0;font-size:12px;border-bottom:1px solid #edf1ee}
    .refund-support>label,.refund-support>[data-confirm]{margin:12px 20px}
    .refund-support [data-reason]{margin:0;padding:10px 20px;background:#fafcfb;color:#75847b;font-size:11px;border-bottom:1px solid #edf1ee}
    .refund-messages{display:flex;flex-direction:column;gap:14px;padding:20px 16px;min-height:240px;max-height:480px;background:#fafcfb;scrollbar-width:thin}
    .refund-message{align-self:flex-start;max-width:88%;padding:12px 14px;margin:0;border:1px solid #e8ece9;border-radius:16px 16px 16px 4px;background:#fff;box-shadow:0 2px 5px #173f2c03;white-space:normal}
    .refund-message p{font-size:13px;line-height:1.65;white-space:pre-wrap;color:#31483c}
    .refund-message small{font-size:10px;color:#89968e;margin:8px 0 0;line-height:1.4}
    .refund-message strong{font-size:12px;margin-bottom:6px}
    .refund-message.is-outgoing{align-self:flex-end;border-color:#d9ebdf;border-radius:16px 16px 4px 16px;background:#e8f4ec}
    .refund-message.is-outgoing small{text-align:right;color:#6f8978}
    .refund-message button{display:block;width:100%;min-height:36px;padding:9px 11px;border:1px solid #d9e6dd;border-radius:9px;background:#f6faf7;color:#25613d;text-align:left;font-size:11px;line-height:1.5;overflow-wrap:anywhere;font-weight:500}
    .refund-message button:hover{background:#e8f2eb}
    .refund-support form{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:end;gap:8px;padding:14px 16px;margin:0;border-top:1px solid #e5ede8;background:#fff}
    .refund-support .refund-message-field{grid-column:2;grid-row:1;min-width:0;display:block}
    .refund-support textarea{min-height:44px;max-height:120px;padding:11px 13px;border-radius:20px;background:#f5f7f5;border-color:#edf1ed;font-size:13px;line-height:1.5;resize:none}
    .refund-support .refund-attach{position:relative;grid-column:1;grid-row:1;display:grid;place-items:center;width:36px;height:44px;color:#607b69;cursor:pointer}
    .refund-attach svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7}
    .refund-support .refund-attach:focus-within{outline:2px solid #88b89b;border-radius:8px}
    .refund-support .refund-attach input,.refund-sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0!important}
    .refund-support form>button{grid-column:3;grid-row:1;width:auto;min-height:44px;padding:10px 14px;border-radius:22px;font-size:12px}
    .refund-support .refund-file-name{grid-column:1/-1;grid-row:2;margin:0;font-size:11px;color:#527361;overflow-wrap:anywhere}
    .refund-support .refund-file-name:empty{display:none}
    .refund-composer-hint{grid-column:1/-1;font-size:10px;color:#8b978f;margin:0}
    .refund-support.staff-chat{width:100%;max-width:920px;margin:0 auto 24px}
    .staff-chat .refund-messages{min-height:320px;max-height:min(560px,65vh);padding:24px}
    .staff-chat .refund-message{max-width:76%}
    .staff-chat form{padding:16px 20px}
    .refund-support>[role=alert]{margin:0;padding:0 16px 12px}
    @media(max-width:380px){.refund-support{padding:0}.refund-message{max-width:94%;padding:11px 12px}.refund-messages{padding:16px 12px}.refund-support form{padding:12px;gap:6px}}
  `;
  document.head.append(style);
  function showSessionRecovery({ preserveNotices = false } = {}) {
    if (!box) return;
    box.hidden = false;
    if (staff && drawer && !drawer.open) drawer.showModal();
    box.querySelector('form').hidden = true;
    box.querySelector('[data-confirm]').hidden = true;
    if (!preserveNotices) box.querySelector('.refund-messages').replaceChildren();
    sessionRecovery.hidden = false;
  }

  let sessionRecovery;
  let afterRecovery;
  function addSessionRecovery() {
    sessionRecovery = document.createElement('form');
    sessionRecovery.className = 'refund-session';
    sessionRecovery.hidden = true;
    sessionRecovery.innerHTML = '<label>Confirm your password to open private refund messages<input type="password" required maxlength="1024" autocomplete="current-password"></label><button type="submit">Continue</button><p role="alert"></p>';
    box.append(sessionRecovery);
    sessionRecovery.addEventListener('submit', async event => {
      event.preventDefault();
      const button = sessionRecovery.querySelector('button');
      if (button.disabled) return;
      const input = sessionRecovery.querySelector('input');
      const feedback = sessionRecovery.querySelector('[role=alert]');
      const sameAccount = current => current && String(current.userId) === String(session.userId) &&
        current.role === session.role && current.email?.toLowerCase() === session.email?.toLowerCase();
      button.disabled = true;
      feedback.textContent = '';
      try {
        if (!sameAccount(MaslogConfig.getSession())) throw new Error('Your account changed. Reload this page.');
        const result = await db.rpc('portal_password_login', {
          email_input: session.email, password_input: input.value, role_input: session.role,
        });
        if (result.error) throw result.error;
        if (!sameAccount(result.data) || !result.data.supportToken || !sameAccount(MaslogConfig.getSession())) {
          throw new Error('Could not restore this account’s session.');
        }
        MaslogConfig.saveSession({ ...MaslogConfig.getSession(), ...result.data });
        Object.assign(session, result.data);
        sessionRecovery.hidden = true;
        if (afterRecovery) {
          const resume = afterRecovery;
          afterRecovery = null;
          resume();
        }
        if (refreshing) refreshAfterRecovery = true;
        else await refresh();
      } catch (error) {
        feedback.textContent = error.message || 'Could not verify your password. Try again.';
      } finally {
        input.value = '';
        button.disabled = false;
      }
    });
  }


  let box;
  if (showInbox) {
    box = document.createElement('section');
    box.className = 'refund-support';
    box.innerHTML = '<h2>Cancellation &amp; refund support</h2><p data-summary role="status">Loading conversations…</p><label>Booking conversation<select aria-label="Booking conversation"></select></label><p data-reason></p><button type="button" data-confirm hidden>Confirm cancellation</button><div class="refund-messages" aria-label="Refund messages"></div><form hidden><label class="refund-message-field"><span class="refund-sr-only">Your message</span><textarea maxlength="4000" rows="1" placeholder="Write a message…"></textarea></label><label class="refund-attach" title="Attach a document"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 13 7-7a3 3 0 0 1 4 4L9 20a5 5 0 0 1-7-7L12 3"/></svg><span class="refund-sr-only">Attach a booking screenshot, valid ID, or document</span><input type="file" aria-describedby="refundAttachmentHint" accept="image/jpeg,image/png,image/webp,application/pdf"></label><span class="refund-file-name" role="status"></span><button type="submit">Send</button><p class="refund-composer-hint" id="refundAttachmentHint">JPG, PNG, WebP or PDF · Maximum 5 MB</p></form><p role="alert"></p>';
    const target = staff ? document.getElementById('refundInbox') || document.querySelector('main') || document.body : document.querySelector('.phone');
    box.hidden = true;
    if (!staff && target.querySelector('.page-bar')) target.querySelector('.page-bar').after(box);
    else target.append(box);
    if (staff) {
      box.classList.add('staff-chat');
      box.querySelector('textarea').placeholder = 'Reply to the customer…';
      box.hidden = true;
      box.querySelector('select').closest('label').hidden = true;
      box.querySelector('[data-summary]').hidden = true;
    }
    addSessionRecovery();
    window.addEventListener('maslog:refund-started', event => {
      pendingOpen = String(event.detail.requestId);
      refresh();
    });
    window.addEventListener('maslog:refund-recover', event => {
      afterRecovery = event.detail?.resume;
      showSessionRecovery();
    });
    window.addEventListener('maslog:refund-select', event => {
      if (busy) return;
      pendingOpen = String(event.detail.requestId);
      refresh();
    });
    box.querySelector('select').addEventListener('change', async e => {
      active = e.target.value;
      if (String(active).startsWith('notice:')) await showStaffNotices();
      else await renderConversation();
    });
    box.querySelector('[data-confirm]').addEventListener('click', async () => {
      if (!active || busy) return;
      await action(async () => {
        const { error } = await db.rpc('confirm_booking_cancellation', { request: active });
        if (error) throw error;
        window.dispatchEvent(new Event('maslog:booking-status-changed'));
        await refresh();
      });
    });
    box.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      if (busy || !active) return;
      const form = e.target, text = form.querySelector('textarea').value.trim(), file = form.querySelector('input').files[0];
      if (!text && !file) return;
      await action(async () => {
        const auth = await messagingIdentity();
        if (auth.error && !['AuthSessionMissingError', 'session_not_found'].includes(auth.error.name) && auth.error.code !== 'session_not_found') throw auth.error;
        const user = auth.data?.user;
        if (!user || user.email?.toLowerCase() !== session.email?.toLowerCase()) {
          showSessionRecovery({ preserveNotices: String(active).startsWith('notice:') });
          return;
        }
        if (String(active).startsWith('notice:')) {
          const notice = notices.find(n => 'notice:' + n.id === active);
          const code = /^Cancellation confirmed:\s*(.+)$/i.exec(notice?.title || '')?.[1];
          if (!code) throw new Error('The booking reference is missing. Please contact staff using the details below.');
          const opened = await db.rpc('open_client_refund_conversation', { code });
          if (opened.error) throw opened.error;
          active = String(opened.data);
        }
        let path = null;
        if (file) {
          const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
          if (!extensions[file.type] || file.size > 5 * 1024 * 1024) throw new Error('Choose a JPG, PNG, WebP or PDF up to 5 MB.');
          if (session.supportToken) {
            const payload = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result).split(',')[1]);
              reader.onerror = () => reject(new Error('Could not read the attachment. Please select it again.'));
              reader.readAsDataURL(file);
            });
            const uploaded = await db.rpc('save_refund_attachment', { request: active, file_name: file.name, mime: file.type, payload });
            if (uploaded.error) throw uploaded.error;
            path = uploaded.data;
          } else {
            path = `${user.id}/${active}/${crypto.randomUUID()}.${extensions[file.type]}`;
            const uploaded = await db.storage.from('refund-attachments').upload(path, file, { contentType: file.type });
            if (uploaded.error) throw uploaded.error;
          }
        }
        const { error } = await db.rpc('send_refund_message', { request: active, message_text: text, file_path: path, file_name: file?.name || null });
        if (error) throw error;
        form.reset();
        box.querySelector('.refund-file-name').textContent = '';
        box.querySelector('textarea').style.height = 'auto';
        await refresh();
      });
    });
    const editor = box.querySelector('textarea');
    editor.addEventListener('input', () => { editor.style.height = 'auto';editor.style.height = Math.min(editor.scrollHeight, 120) + 'px'; });
    box.querySelector('input[type=file]').addEventListener('change', event => {
      box.querySelector('.refund-file-name').textContent = event.target.files[0]?.name || '';
    });
    // Permit attachment-only replies, while validating nonempty submissions above.
    box.querySelector('textarea').required = false;
  }
  async function action(fn) {
    busy = true;
    box.querySelector('[role=alert]').textContent = '';
    box.querySelectorAll('button,select').forEach(b => b.disabled = true);
    try { await fn(); } catch (e) { box.querySelector('[role=alert]').textContent = e.message || 'Unable to save. Please retry.'; }
    finally { busy = false; box.querySelectorAll('button,select').forEach(b => b.disabled = false); }
  }
  function incoming(m) { return !m.is_read && (staff ? m.sender_id != null && Number(m.sender_id) !== Number(session.userId) : m.sender_id == null || Number(m.sender_id) !== Number(session.userId)); }
  function updateBadges() {
    const unread = messages.some(incoming) || notices.some(n => !n.is_read) || (staff && requests.some(r => !r.confirmed_at));
    document.querySelectorAll(staff ? 'a[href="cancellations.html"]' : 'a[href="customer-service.html"]').forEach(link => {
      link.querySelector('.support-dot')?.remove();
      if (link.closest('#booking-notifications')) return;
      if (unread) {
        const dot = document.createElement('span'); dot.className = 'support-dot'; dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', 'Unread support messages'); link.append(dot);
      }
    });
  }
  async function renderConversation() {
    if (!box) return;
    const r = requests.find(r => String(r.id) === String(active));
    if (staff && !active) return;
    if (staff && r) {
      box.querySelector('h2').textContent = 'Customer conversation';
      box.querySelector('[data-summary]').hidden = false;
      box.querySelector('[data-summary]').textContent = `Booking ${r.bookings?.booking_code || r.booking_id} · Cancellation and refund assistance`;
    }
    box.querySelector('[data-confirm]').hidden = !staff || !r || !!r.confirmed_at;
    box.querySelector('form').hidden = !r?.confirmed_at;
    box.querySelector('[data-reason]').textContent = r ? `Cancellation reason: ${r.reason}${r.confirmed_at ? ' — Confirmed' : ' — Waiting for staff confirmation'}` : '';
    const log = box.querySelector('.refund-messages');
    const previousScroll = log.scrollTop;
    const followLatest = !log.dataset.ready || log.scrollHeight - log.clientHeight - previousScroll < 64;
    log.replaceChildren();
    const visible = messages.filter(m => String(m.request_id) === String(active));
    for (const m of visible) {
      const article = document.createElement('article'); article.className = 'refund-message' + (m.sender_id != null && Number(m.sender_id) === Number(session.userId) ? ' is-outgoing' : '');
      const meta = document.createElement('small');
      meta.textContent = `${m.sender_id == null ? 'Maslog staff' : Number(m.sender_id) === Number(session.userId) ? 'You' : staff ? 'Customer' : 'Staff'} · ${new Date(m.created_at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}`;
      const text = document.createElement('p'); text.textContent = m.body;
      article.append(text);
      if (m.attachment_path) {
        const download = document.createElement('button'); download.type = 'button'; download.textContent = `Open attachment: ${m.attachment_name || 'Document'}`;
        download.addEventListener('click', async () => {
          download.disabled = true;
          try {
            if (m.attachment_path.startsWith('db:')) {
              const result = await db.rpc('get_refund_attachment', { attachment: m.attachment_path });
              if (result.error) throw result.error;
              const bytes = Uint8Array.from(atob(result.data.payload), c => c.charCodeAt(0));
              const url = URL.createObjectURL(new Blob([bytes], { type: result.data.mime }));
              const link = document.createElement('a');link.href = url;link.download = result.data.filename;link.click();
              setTimeout(() => URL.revokeObjectURL(url), 60000);
              return;
            }
            const { data, error } = await db.storage.from('refund-attachments').createSignedUrl(m.attachment_path, 60);
            if (error) throw error;
            const a = document.createElement('a'); a.href = data.signedUrl; a.target = '_blank'; a.rel = 'noopener'; a.click();
          } catch (e) { box.querySelector('[role=alert]').textContent = e.message; }
          finally { download.disabled = false; }
        }); article.append(download);
      }
      article.append(meta); log.append(article);
    }
    log.scrollTop = followLatest ? log.scrollHeight : previousScroll;log.dataset.ready = '1';
    if (visible.some(incoming) && !document.hidden) {
      const { error } = await db.rpc('read_refund_messages', { request: active });
      if (!error) { visible.filter(incoming).forEach(m => m.is_read = true); updateBadges(); }
    }
  }
  let refreshing = false;
  let refreshAfterRecovery = false;
  async function showStaffNotices() {
    updateBadges();
    if (!box) return;
    box.hidden = notices.length === 0;
    if (!notices.length) return;
    if (!notices.some(n => `notice:${n.id}` === active)) active = `notice:${notices[0].id}`;
    const select = box.querySelector('select');select.replaceChildren();
    for (const notice of notices) { const option = document.createElement('option');option.value = `notice:${notice.id}`;option.textContent = notice.title;select.append(option); }
    select.value = active;
    select.closest('label').hidden = notices.length < 2;
    box.querySelector('form').hidden = false;
    box.querySelector('[data-confirm]').hidden = true;
    box.querySelector('[data-reason]').textContent = '';
    box.querySelector('h2').textContent = 'Messages from Maslog staff';
    box.querySelector('[data-summary]').textContent = notices.length ? 'Cancellation and refund updates from our team.' : 'No messages from staff yet.';
    const log = box.querySelector('.refund-messages');log.replaceChildren();
    const selected = notices.filter(n => `notice:${n.id}` === active);
    for (const notice of selected) {
      const article = document.createElement('article');article.className = 'refund-message';
      const sender = document.createElement('small');sender.textContent = `Maslog staff · ${new Date(notice.created_at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}`;
      const title = document.createElement('strong');title.textContent = notice.title;
      const text = document.createElement('p');text.textContent = notice.message;
      article.append(title, text, sender);log.append(article);
    }
    const unread = selected.filter(n => !n.is_read).map(n => n.id);
    if (unread.length && !document.hidden) {
      const { error } = await db.from('notifications').update({ is_read: true }).eq('user_id', session.userId).in('id', unread);
      if (!error) { selected.forEach(n => n.is_read = true);updateBadges(); }
    }
  }
  async function refresh() {
    if (refreshing || document.hidden) return;
    refreshing = true;
    try {
      if (!staff) {
        const result = await db.from('notifications').select('id,title,message,is_read,created_at')
          .eq('user_id', session.userId).eq('notif_type', 'booking').order('created_at', { ascending: false });
        if (result.error) throw result.error;
        notices = (result.data || []).filter(n => /^Cancellation confirmed/i.test(String(n.title || '')));
        updateBadges();
      }
      const auth = await messagingIdentity();
      if (auth.error && !['AuthSessionMissingError', 'session_not_found'].includes(auth.error.name) && auth.error.code !== 'session_not_found') throw auth.error;
      if (!auth.data?.user || auth.data.user.email?.toLowerCase() !== session.email?.toLowerCase()) {
        if (!staff && notices.length) await showStaffNotices();
        if (!staff || pendingOpen || active || drawer?.open) showSessionRecovery({ preserveNotices: !staff && notices.length > 0 });
        return;
      }
      if (sessionRecovery) sessionRecovery.hidden = true;
      const result = await db.from('cancellation_requests').select('*,bookings(booking_code)').order('created_at', { ascending: false });
      if (result.error) throw result.error;
      requests = result.data || [];
      if (staff && showInbox) window.dispatchEvent(new CustomEvent('maslog:refund-data', { detail: { requests } }));
      if (!staff && page === 'booking-detail.html') {
        const code = new URLSearchParams(location.search).get('id');
        const pending = requests.find(r => r.bookings?.booking_code === code && !r.confirmed_at);
        if (pending) {
          document.querySelectorAll('#btnCancel,#btnCancelLate').forEach(b => { b.disabled = true; b.textContent = 'Cancellation requested'; });
          if (!document.getElementById('cancellationPendingNotice')) {
            const notice = document.createElement('p'); notice.id = 'cancellationPendingNotice'; notice.setAttribute('role', 'status');
            notice.className = 'refund-support'; notice.textContent = 'Your cancellation request is awaiting staff confirmation. Your booking remains reserved until staff confirms. Refund instructions will appear in Customer Service.';
            (document.querySelector('.phone') || document.body).append(notice);
          }
        }
      }
      if (!staff && showInbox) requests = requests.filter(r => !!r.confirmed_at);
      const resultMessages = requests.length ? await db.from('refund_messages').select('*').in('request_id', requests.map(r => r.id)).order('created_at') : { data: [] };
      if (resultMessages.error) throw resultMessages.error;
      messages = resultMessages.data || [];
      updateBadges();
      if (box) {
        if (!staff && !requests.length) { await showStaffNotices();return; }
        if (!staff) { box.hidden = false;box.querySelector('h2').textContent = 'Messages from Maslog staff'; }
        if (!staff) box.querySelector('select').closest('label').hidden = requests.length < 2;
        const opened = pendingOpen && requests.find(r => String(r.id) === pendingOpen);
        if (opened) {
          pendingOpen = null;
          openStaffConversation(opened);
          if (!drawer) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        const select = box.querySelector('select'); select.replaceChildren();
        requests.forEach(r => { const o = document.createElement('option'); o.value = r.id; o.textContent = `${r.bookings?.booking_code || r.booking_id} · ${r.confirmed_at ? 'Refund conversation' : 'Cancellation requested'}${messages.some(m => m.request_id === r.id && incoming(m)) ? ' · New message' : ''}`; select.append(o); });
        if (!requests.some(r => String(r.id) === String(active))) active = !staff && requests[0] ? String(requests[0].id) : null;
        if (staff && !active) box.hidden = true;
        select.value = active || '';
        box.querySelector('[data-summary]').textContent = requests.length > 1 ? 'Select a booking to view your conversation.' : 'Customer Service · Cancellation and refund assistance';
        await renderConversation();
      }
    } catch (e) {
      if (!staff && notices.length) { await showStaffNotices();return; }
      if (box) box.querySelector('[role=alert]').textContent = `Could not load support: ${e.message || 'Please retry.'}`;
    } finally {
      refreshing = false;
      if (refreshAfterRecovery) {
        refreshAfterRecovery = false;
        refresh();
      }
    }
  }
  refresh();
  setInterval(() => { if (!busy) refresh(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!busy) refresh(); });
})();
