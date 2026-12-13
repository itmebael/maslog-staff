(function () {
  const body = document.getElementById('cancellationRows');
  if (!body) return;
  const search = document.getElementById('cancellationSearch');
  const headerSearchForm = document.getElementById('cancellationHeaderSearch');
  const headerSearch = headerSearchForm?.querySelector('input');
  headerSearch?.addEventListener('input', () => { search.value = headerSearch.value; render(); });
  headerSearchForm?.addEventListener('submit', event => { event.preventDefault(); search.value = headerSearch.value; render(); });
  search.addEventListener('input', () => { if (headerSearch) headerSearch.value = search.value; });
  const filter = document.getElementById('cancellationStatus');
  const summary = document.getElementById('cancellationSummary');
  const listError = document.getElementById('cancellationListError');
  let rows = [], generation = 0, requests = [], loading = false;
  // Bookings and refund requests refresh independently. A successful confirmation is final.
  const confirmed = new Map();
  function cacheKey(bookingId) {
    const session = window.MaslogConfig?.getSession?.();
    const account = session?.userId || session?.email;
    return account && 'maslog:confirmed:' + account + ':' + bookingId;
  }
  function rememberConfirmation(bookingId, requestId) {
    confirmed.set(String(bookingId), requestId);
    const key = cacheKey(bookingId);
    try { if (key) sessionStorage.setItem(key, String(requestId)); } catch {}
  }
  function applyConfirmation(row) {
    let id = confirmed.get(String(row.bookingId));
    if (!id) {
      const key = cacheKey(row.bookingId);
      try { if (key) id = sessionStorage.getItem(key); } catch {}
    }
    if (id && (!row.requestId || String(row.requestId) === String(id))) {
      row.requestId = row.requestId || id;
      row.state = 'cancelled';
    }
  }
  function render() {
    const query = search.value.trim().toLowerCase();
    const filtered = rows.filter(row => (filter.value === 'all' || row.state === filter.value) &&
      [row.code, row.customer, row.reason].join(' ').toLowerCase().includes(query));
    body.replaceChildren();
    document.getElementById('cancellationSummary').textContent = `${rows.length} cancellation(s) · ${rows.filter(r => r.state === 'requested').length} awaiting confirmation`;
    if (!filtered.length) {
      const row = body.insertRow(), cell = row.insertCell();cell.colSpan = 6;cell.textContent = 'No cancellations match your search.';
    }
    for (const item of filtered) {
      const row = body.insertRow();
      const labels = ['Booking', 'Customer', 'Visit date', 'Cancellation reason', 'Status'];
      [item.code, item.customer, item.date, item.reason, item.state === 'requested' ? 'Cancelled — refund confirmation pending' : 'Cancelled'].forEach((value, index) => {
        const cell = row.insertCell();
        cell.dataset.label = labels[index];
        cell.textContent = value || '—';
      });
      const actions = row.insertCell();
      actions.dataset.label = 'Action';
      if (item.requestId && item.state !== 'requested') {
        const open = document.createElement('button');open.type = 'button';open.textContent = 'Open conversation';
        open.setAttribute('aria-haspopup', 'dialog');
        open.addEventListener('click', () => {
          window.dispatchEvent(new CustomEvent('maslog:refund-select', { detail: { requestId: item.requestId } }));
        });actions.append(open);
      } else {
        const confirm = document.createElement('button');confirm.type = 'button';confirm.textContent = 'Confirm cancellation';
        confirm.addEventListener('click', async () => {
          confirm.disabled = true;confirm.textContent = 'Sending to client…';
          const feedback = document.getElementById('cancellationListError');feedback.textContent = '';
          try {
            const client = MaslogConfig.getClient();
            const auth = await (MaslogConfig.getSupportIdentity ? MaslogConfig.getSupportIdentity() : client.auth.getUser());
            const portal = MaslogConfig.getSession();
            if (auth.error && !['AuthSessionMissingError', 'session_not_found'].includes(auth.error.name) && auth.error.code !== 'session_not_found') throw auth.error;
            if (!auth.data?.user || !portal?.email || auth.data.user.email?.toLowerCase() !== portal.email.toLowerCase()) {
              confirm.disabled = false;
              confirm.textContent = 'Confirm cancellation';
              window.dispatchEvent(new CustomEvent('maslog:refund-recover', { detail: { resume: () => confirm.click() } }));
              return;
            }
            const { data, error } = await client.rpc('start_booking_refund', { booking: item.bookingId });
            if (error) {
              if (error.code === '42501' || /permission denied for function start_booking_refund/i.test(error.message || '')) {
                throw new Error('Your signed-in account cannot run cancellation confirmation. Ask your administrator to grant authenticated access to the cancellation function. The client has not been notified.');
              }
              if (error.code === 'PGRST202' || /start_booking_refund.*schema cache|could not find the function.*start_booking_refund/i.test(error.message || '')) {
                throw new Error('Cancellation confirmation is not configured on the server yet. Please ask your administrator to apply the cancellation database update. The client has not been notified.');
              }
              throw error;
            }
            if (!data) throw new Error('The conversation could not be opened. Please retry.');
            rememberConfirmation(item.bookingId, data);
            rows.forEach(applyConfirmation);
            render();
            window.dispatchEvent(new CustomEvent('maslog:refund-started', { detail: { requestId: data } }));
            window.dispatchEvent(new Event('maslog:booking-status-changed'));
            document.getElementById('cancellationSummary').textContent = 'Cancellation confirmed. Refund instructions sent to the client.';
          } catch (error) {
            feedback.textContent = error.message || 'Could not confirm cancellation. Please retry.';
            confirm.disabled = false;confirm.textContent = 'Confirm cancellation';
          }
        });actions.append(confirm);
      }
    }
  }
  async function loadBookings() {
    const current = ++generation;
    loading = true;
    const controller = new AbortController();
    let timeout;
    try {
      const deadline = new Promise((resolve, reject) => {
        timeout = setTimeout(() => {
          reject(new Error('The booking request timed out. It will retry automatically.'));
          controller.abort();
        }, 12000);
      });
      const bookings = await Promise.race([
        deadline,
        MaslogDB.listCancelledBookings({ signal: controller.signal }),
      ]);
      if (current !== generation) return;
      for (const request of requests) {
        if (request.confirmed_at && request.id) rememberConfirmation(request.booking_id, request.id);
      }
      const byBooking = new Map(requests.map(r => [String(r.booking_id), r]));
      const included = new Set();
      rows = bookings.filter(b => byBooking.has(String(b.id)) || ['cancelled', 'canceled', 'rejected'].includes(String(b.status).toLowerCase())).map(b => {
        const request = byBooking.get(String(b.id));
        if (request) included.add(String(request.id));
        return { bookingId: b.id, code: b.code, customer: b.customer, date: b.date, reason: request?.reason || b.cancellationReason,
          state: request && !request.confirmed_at ? 'requested' : 'cancelled', requestId: request?.id };
      });
      for (const r of requests.filter(r => !included.has(String(r.id)))) rows.push({ bookingId: r.booking_id, code: r.bookings?.booking_code || String(r.booking_id), customer: '', date: '', reason: r.reason, state: r.confirmed_at ? 'cancelled' : 'requested', requestId: r.id });
      rows.forEach(applyConfirmation);
      listError.textContent = '';
      render();
    } catch (error) {
      if (current !== generation) return;
      summary.textContent = rows.length ? 'Showing the last loaded cancellations.' : 'Cancelled bookings could not be loaded.';
      listError.textContent = error?.message || 'Could not load cancelled bookings. Please refresh.';
      if (!rows.length) { body.replaceChildren();const cell = body.insertRow().insertCell();cell.colSpan = 6;cell.textContent = 'Unable to fetch bookings.'; }
    } finally {
      clearTimeout(timeout);
      if (current === generation) loading = false;
    }
  }
  window.addEventListener('maslog:refund-data', event => { requests = event.detail.requests || [];loadBookings(); });
  window.addEventListener('maslog:booking-status-changed', loadBookings);
  // The booking list uses the same data source as Online Booking. Loading it
  // must not depend on the separate private-message Auth session or tables.
  loadBookings();
  setInterval(() => { if (!document.hidden && !loading) loadBookings(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !loading) loadBookings(); });
  search.addEventListener('input', render);
  filter.addEventListener('change', render);
})();
