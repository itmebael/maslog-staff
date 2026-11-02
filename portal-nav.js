/**
 * Keeps the staff sidebar on the staff portal path.
 * Set localStorage.portal = "staff" on login / dashboard entry.
 */
(function () {
  const page = (location.pathname.split("/").pop() || "").toLowerCase();
  window.requestActionReason = function ({ title, description, confirmLabel }) {
    return new Promise(resolve => {
      const dialog = document.createElement("dialog");
      dialog.className = "account-dialog action-reason-dialog";
      dialog.setAttribute("aria-labelledby", "action-reason-title");
      dialog.innerHTML = '<form><h2 id="action-reason-title"></h2><p class="account-subtitle"></p><label for="action-reason">Reason <span aria-hidden="true">*</span></label><textarea id="action-reason" name="reason" required maxlength="500" rows="4" placeholder="Enter the reason for this action" style="box-sizing:border-box;width:100%;padding:12px;border:1px solid #bdcec2;border-radius:8px;font:inherit;resize:vertical"></textarea><p role="alert"></p><div class="account-actions"><button type="submit"></button><button type="button" data-cancel>Go Back</button></div></form>';
      dialog.querySelector("h2").textContent = title;
      dialog.querySelector(".account-subtitle").textContent = description;
      dialog.querySelector('[type="submit"]').textContent = confirmLabel;
      let result = null;
      dialog.querySelector("form").addEventListener("submit", event => {
        event.preventDefault();
        const reason = dialog.querySelector("textarea").value.trim();
        if (!reason) {
          dialog.querySelector('[role="alert"]').textContent = "Please enter a reason before continuing.";
          dialog.querySelector("textarea").focus();
          return;
        }
        result = reason;
        dialog.close();
      });
      dialog.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => { dialog.remove(); resolve(result); }, { once: true });
      document.body.appendChild(dialog);
      dialog.showModal();
      dialog.querySelector("textarea").focus();
    });
  };
  const staffPages = new Set([
    "staff-dashboard.html",
    "walk-in-transaction.html",
    "online-booking.html",
    "cancellations.html",
    "transaction-history.html",
    "qr-verification.html",
  ]);
  function getSavedSession() {
    try {
      return JSON.parse(localStorage.getItem("maslog_session_v2") || "null");
    } catch {
      return null;
    }
  }

  function currentPortal() {
    const session = getSavedSession();
    if (session?.role === "staff") return "staff";
    if (session?.portal === "staff") return "staff";
    if (staffPages.has(page)) return "staff";
    return "staff";
  }

  const portal = currentPortal();
  localStorage.setItem("portal", portal);

  const staffLinks = [
    {
      href: "staff-dashboard.html",
      label: "Dashboard",
      match: ["staff-dashboard.html"],
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>',
    },
    {
      href: "walk-in-transaction.html",
      label: "Walk-in Transaction",
      match: ["walk-in-transaction.html"],
      icon: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>',
    },
    {
      href: "online-booking.html",
      label: "Online Booking",
      match: ["online-booking.html"],
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>',
    },
    {
      href: "cancellations.html",
      label: "Cancellations & Refunds",
      match: ["cancellations.html"],
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M8 2v4M16 2v4M3 10h18M9 14l6 5M15 14l-6 5"/></svg>',
    },
    {
      href: "transaction-history.html",
      label: "Sales History",
      match: ["transaction-history.html"],
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    },
    {
      href: "qr-verification.html",
      label: "QR Verification",
      match: ["qr-verification.html"],
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3"/><path d="M14 17h7"/><path d="M17 14v7"/></svg>',
    },
  ];

  function applyStaffShell() {
    const brandP = document.querySelector(".brand p");
    if (brandP) brandP.textContent = "Staff Portal";

    const logout = document.querySelector(".sidebar .btn-logout");
    const nav = document.querySelector(".sidebar .nav");
    if (nav) {
      nav.innerHTML = staffLinks
        .map((item) => {
          const active = item.match.includes(page) ? " active" : "";
          return `<a class="${active.trim()}" href="${item.href}">${item.icon}${item.label}</a>`;
        })
        .join("");
      const logoutLink = logout || document.createElement("a");
      logoutLink.className = "btn-logout";
      logoutLink.href = "index.html";
      logoutLink.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>Log Out';
      nav.appendChild(logoutLink);
    }

    // Remove admin-only sidebar user blocks if any, keep logout
    document.querySelectorAll(".sidebar-user").forEach((el) => el.remove());

    const profile = document.querySelector(".profile");
    if (profile) {
      const av = profile.querySelector(".avatar-fallback");
      const strong = profile.querySelector("strong");
      const span = profile.querySelector("span");
      const session = getSavedSession();
      if (av) av.textContent = session?.fullName ? session.fullName.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() : "ST";
      if (strong) strong.textContent = session?.fullName || "Staff";
      if (span) span.textContent = "Staff";
    }
  }

  function applyShell() {
    let redirecting = false;
    try {
      const session = getSavedSession();
      if (!session || session.role !== "staff") {
        redirecting = true;
        location.replace("index.html");
        return;
      }
      applyStaffShell();
      setupHeaderControls();
      refreshPendingBookingBadge();
      startBookingNotifications();
      setupMobileMenu();
    } finally {
      if (!redirecting) document.documentElement.classList.add("portal-nav-ready");
    }
  }

  function setupMobileMenu() {
    const sidebar = document.querySelector(".sidebar");
    if (!sidebar || document.querySelector(".mobile-menu-toggle")) return;

    if (!document.querySelector('link[href*="staff.css"]')) {
      const style = document.createElement("style");
      style.textContent = `
        .mobile-menu-toggle, .mobile-menu-backdrop { display: none; }
        @media (max-width: 900px) {
          body.menu-open { overflow: hidden; }
          .mobile-menu-toggle { position: fixed; top: .85rem; left: .85rem; z-index: 1002; width: 44px; height: 44px; display: grid; place-items: center; border: 1px solid rgba(255,255,255,.25); border-radius: 12px; background: #0d3b2e; color: #fff; box-shadow: 0 6px 18px rgba(0,0,0,.2); }
          .mobile-menu-toggle svg { width: 22px; height: 22px; stroke: currentColor; fill: none; stroke-width: 2; }
          .mobile-menu-backdrop { position: fixed; inset: 0; z-index: 1000; display: block; background: rgba(8,28,18,.45); opacity: 0; pointer-events: none; transition: opacity .2s ease; }
          .mobile-menu-backdrop.open { opacity: 1; pointer-events: auto; }
          .shell { flex-direction: column; }
          .sidebar { width: min(290px, 86vw); height: 100vh; position: fixed; inset: 0 auto 0 0; z-index: 1001; transform: translateX(-105%); transition: transform .22s ease; box-shadow: 18px 0 40px rgba(0,0,0,.2); }
          .sidebar.mobile-open { transform: translateX(0); }
          .nav { display: flex; flex-direction: column; }
          .btn-logout { margin-top: .5rem; }
          .hero { padding: 4.5rem 1.25rem 4rem; }
          .content { padding: 0 1.25rem 1.5rem; }
        }
      `;
      document.head.appendChild(style);
    }

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "mobile-menu-toggle";
    toggle.setAttribute("aria-label", "Open menu");
    toggle.setAttribute("aria-expanded", "false");
    const menuIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
    const closeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    toggle.innerHTML = menuIcon;

    const backdrop = document.createElement("div");
    backdrop.className = "mobile-menu-backdrop";
    backdrop.setAttribute("aria-hidden", "true");
    document.body.append(toggle, backdrop);

    function closeMenu() {
      sidebar.classList.remove("mobile-open");
      backdrop.classList.remove("open");
      document.body.classList.remove("menu-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
      toggle.innerHTML = menuIcon;
    }

    function toggleMenu() {
      const open = !sidebar.classList.contains("mobile-open");
      sidebar.classList.toggle("mobile-open", open);
      backdrop.classList.toggle("open", open);
      document.body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      toggle.innerHTML = open ? closeIcon : menuIcon;
    }

    toggle.addEventListener("click", toggleMenu);
    backdrop.addEventListener("click", closeMenu);
    sidebar.querySelectorAll(".nav a, .btn-logout").forEach((link) => link.addEventListener("click", closeMenu));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });
    window.matchMedia("(max-width: 900px)").addEventListener("change", closeMenu);
  }

  function findOnlineBookingLink() {
    return document.querySelector('.sidebar .nav a[href="online-booking.html"]');
  }

  function setPendingBookingBadge(count) {
    const link = findOnlineBookingLink();
    if (!link) return;

    link.querySelector(".nav-badge")?.remove();
    if (!count) return;

    const badge = document.createElement("span");
    badge.className = "nav-badge";
    badge.textContent = String(count);
    badge.setAttribute("aria-label", `${count} pending booking${count === 1 ? "" : "s"}`);
    link.appendChild(badge);
  }

  function waitForMaslogDB(attemptsLeft = 20) {
    if (window.MaslogDB?.countPendingBookings) return Promise.resolve(window.MaslogDB);
    if (attemptsLeft <= 0) return Promise.resolve(null);
    return new Promise((resolve) => {
      setTimeout(() => resolve(waitForMaslogDB(attemptsLeft - 1)), 100);
    });
  }

  async function refreshPendingBookingBadge() {
    try {
      const db = await waitForMaslogDB();
      if (!db) return;
      const count = await db.countPendingBookings();
      setPendingBookingBadge(count);
    } catch {
      setPendingBookingBadge(0);
    }
  }

  function setupHeaderControls() {
    const profile = document.querySelector(".profile");
    if (!profile) return;
    const style = document.createElement("style");
    style.textContent = `
      .hero:has(.header-control) { z-index:3; }
      @media (min-width:901px) {
        .hero:has(.header-control) { display:flex; flex-wrap:nowrap; align-items:flex-start; }
        .hero:has(.header-control) .page-title { flex:0 1 auto; min-width:0; }
        .hero:has(.header-control) .top-actions { display:flex; flex:1 1 0; width:auto; min-width:0; flex-wrap:nowrap; align-items:center; }
        .hero:has(.header-control) .search-group { flex:1 1 0; width:auto; min-width:0; max-width:540px; }
        .hero:has(.header-control) .search-group .field { flex:1 1 0; min-width:0; }
        .hero:has(.header-control) .search-group input { width:100%; min-width:0; }
        .hero:has(.header-control) .profile { white-space:nowrap; }
      }
      .header-control { position:relative; flex-shrink:0; }
      .profile[role=button] { cursor:pointer; }
      .profile:focus-visible, .notification-bell:focus-visible { outline:3px solid #20ce68; outline-offset:3px; }
      .header-dropdown { position:absolute; top:calc(100% + 10px); right:0; width:280px; max-width:calc(100vw - 32px); box-sizing:border-box; padding:12px; border:1px solid #dce8df; border-radius:14px; background:white; color:#203c2e; box-shadow:0 12px 35px #0003; z-index:1100; text-shadow:none; overflow-wrap:anywhere; }
      @media (max-width:900px) {
        .header-dropdown { position:fixed; left:16px; right:16px; width:auto; max-width:none; top:var(--dropdown-top, 80px); max-height:calc(100dvh - var(--dropdown-top, 80px) - 16px); overflow-y:auto; overscroll-behavior:contain; }
        .notification-bell { min-width:48px; min-height:48px; touch-action:manipulation; }
      }
      .header-dropdown[hidden] { display:none; }
      .header-dropdown h3 { margin:4px 8px 10px; font-size:1rem; }
      .header-dropdown button, .header-dropdown a { display:block; width:100%; box-sizing:border-box; padding:12px; border:0; border-radius:8px; background:transparent; color:inherit; text-align:left; text-decoration:none; font:inherit; cursor:pointer; }
      .header-dropdown button:hover, .header-dropdown a:hover { background:#eef8f1; }
      #booking-notifications { width:350px; max-height:calc(100dvh - 100px); overflow-y:auto; }
      #booking-notifications .notification-header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:0 4px 12px; border-bottom:1px solid #e7eee9; margin-bottom:4px; }
      #booking-notifications .notification-header h3 { margin:0; line-height:1.4; }
      #booking-notifications .notification-close { display:grid; place-items:center; flex:0 0 32px; width:32px; height:32px; padding:0; border:0; border-radius:8px; background:#f2f7f4; color:#365747; font:24px/1 Arial,sans-serif; cursor:pointer; text-align:center; }
      #booking-notifications .notification-close:hover { background:#e2eee6; }
      #booking-notifications .notification-close:focus-visible { outline:2px solid #17643b; outline-offset:2px; }
      #booking-notifications a { display:grid; grid-template-columns:minmax(0,1fr) 32px; align-items:center; gap:12px; font-size:14px; }
      #booking-notifications a strong { width:32px; text-align:right; font-variant-numeric:tabular-nums; }
      #booking-notifications p { margin:12px 4px; font-size:12px; color:#61756a; }
      @media (max-width:900px) { #booking-notifications { width:auto; max-height:calc(100dvh - var(--dropdown-top, 80px) - 16px); } }
      .notification-bell { position:relative; display:grid; place-items:center; width:50px; height:54px; border:0; border-radius:14px; background:#fff; color:#17643b; cursor:pointer; }
      .notification-bell svg { width:24px; height:24px; fill:none; stroke:currentColor; stroke-width:1.8; }
      .notification-count { position:absolute; top:-5px; right:-5px; border-radius:20px; padding:3px 6px; background:#dd493f; color:white; font-size:11px; }
      .account-dialog { width:min(400px,calc(100vw - 48px)); border:0; border-radius:16px; padding:24px; color:#203c2e; }
      .account-dialog::backdrop { background:#0007; }
      .account-dialog label { display:block; margin:16px 0; }
      .account-dialog input:not([type=checkbox]) { display:block; box-sizing:border-box; width:100%; padding:10px; margin-top:6px; border:1px solid #bdcec2; border-radius:8px; }
      .account-dialog button { padding:10px 16px; border:0; border-radius:8px; margin-right:8px; cursor:pointer; }
      .account-dialog button[type=submit] { background:#12643b; color:white; }
      .account-dialog { margin:auto; width:min(560px,calc(100vw - 40px)); box-sizing:border-box; max-height:90dvh; overflow-y:auto; padding:30px; font-family:inherit; box-shadow:0 24px 80px #0004; }
      .account-dialog h2 { margin:0 0 8px; font-size:1.35rem; }
      .account-dialog .account-subtitle { color:#65756b; font-size:.85rem; margin:0 0 20px; }
      .account-dialog fieldset { margin:22px 0 16px; padding:0; border:0; min-width:0; }
      .account-dialog legend { width:100%; padding:0 0 12px; border-bottom:1px solid #e1e8e3; font-weight:600; }
      .account-dialog label { font-size:.85rem; font-weight:600; }
      .account-dialog input { font:inherit; color:#203c2e; }
      .account-dialog input[readonly] { background:#f5f7f5; color:#526258; }
      .account-dialog button:disabled { opacity:.55; cursor:wait; }
      .account-dialog button[hidden] { display:none; }
      .account-actions { display:flex; flex-wrap:wrap; gap:8px; }
      .account-password { border-top:1px solid #e1e8e3; padding-top:18px; margin-top:20px; }
      .account-password summary { cursor:pointer; font-weight:600; }
      .account-password-field { position:relative; display:block; }
      .account-dialog .account-password-field input { padding-right:50px; }
      .account-dialog .account-password-toggle { position:absolute; right:2px; top:2px; bottom:2px; width:42px; padding:0; margin:0; display:grid; place-items:center; background:transparent; color:#526258; }
      .account-password-toggle:focus-visible { outline:2px solid #12643b; outline-offset:-3px; }
      .account-footer { display:flex; justify-content:flex-end; border-top:1px solid #e1e8e3; padding-top:18px; margin-top:20px; }
      .account-dialog [role=status] { font-size:.85rem; overflow-wrap:anywhere; }
    `;
    document.head.appendChild(style);
    function dropdown(trigger, panel, wrapper, closeOnOutside = true) {
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-controls", panel.id);
      function close() { panel.hidden = true; trigger.setAttribute("aria-expanded", "false"); }
      function positionPanel() {
        if (panel.hidden || !window.matchMedia("(max-width:900px)").matches) return;
        const top = Math.max(16, Math.min(trigger.getBoundingClientRect().bottom + 10, window.innerHeight - 180));
        panel.style.setProperty("--dropdown-top", `${top}px`);
      }
      trigger.addEventListener("click", () => { const open = panel.hidden; panel.hidden = !open; trigger.setAttribute("aria-expanded", String(open)); positionPanel(); });
      window.addEventListener("resize", positionPanel);
      window.addEventListener("scroll", positionPanel, true);
      if (closeOnOutside) document.addEventListener("click", event => { if (!wrapper.contains(event.target)) close(); });
      document.addEventListener("keydown", event => { if (event.key === "Escape" && !panel.hidden) { close(); trigger.focus(); } });
      return close;
    }
    const wrapper = document.createElement("div");
    wrapper.className = "header-control";
    profile.before(wrapper);
    wrapper.appendChild(profile);
    profile.setAttribute("role", "button");
    profile.tabIndex = 0;
    profile.setAttribute("aria-label", "Open profile options");
    profile.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); profile.click(); } });
    const menu = document.createElement("div");
    menu.id = "profile-options";
    menu.className = "header-dropdown";
    menu.hidden = true;
    menu.innerHTML = '<button type="button" data-account="settings">Settings</button>';
    wrapper.appendChild(menu);
    const closeProfile = dropdown(profile, menu, wrapper);
    const dialog = document.createElement("dialog");
    dialog.className = "account-dialog";
    dialog.setAttribute("aria-labelledby", "account-title");
    document.body.appendChild(dialog);
    menu.querySelector("button").addEventListener("click", async () => {
      closeProfile();
      dialog.innerHTML = '<h2 id="account-title">Staff Account Settings</h2><p class="account-subtitle">View and manage your staff information.</p><form data-profile><fieldset disabled><legend>Staff Information</legend><label>Full name<input name="fullName" required maxlength="120" autocomplete="name" readonly></label><label>Email address<input name="email" type="email" readonly></label><label>Phone number<input name="phone" type="tel" maxlength="30" autocomplete="tel" readonly></label><label>Role<input name="role" value="Staff" readonly></label></fieldset><div class="account-actions"><button type="button" data-edit disabled>Edit Information</button><button type="submit" hidden>Save Changes</button><button type="button" data-cancel-edit hidden>Cancel</button></div><p role="status"></p></form><details class="account-password"><summary>Change Password</summary><form data-password><label>Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label><label>New password<input name="newPassword" type="password" autocomplete="new-password" minlength="8" required></label><label>Confirm new password<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required></label><p class="account-subtitle">Use at least 8 characters.</p><button type="submit" disabled>Update Password</button><p role="status"></p></form></details><div class="account-footer"><button type="button" data-close>Close</button></div>';
      const form = dialog.querySelector("[data-profile]");
      const fields = form.querySelector("fieldset");
      let saved = getSavedSession();
      function populate() {
        form.elements.fullName.value = saved.fullName || "";
        form.elements.email.value = saved.email || "";
        form.elements.phone.value = saved.phone || "";
      }
      function setEditing(editing) {
        form.elements.fullName.readOnly = !editing;
        form.elements.phone.readOnly = !editing;
        form.querySelector("[data-edit]").hidden = editing;
        form.querySelector('[type="submit"]').hidden = !editing;
        form.querySelector("[data-cancel-edit]").hidden = !editing;
        if (editing) form.elements.fullName.focus();
      }
      populate();
      form.querySelector("[data-edit]").addEventListener("click", () => { setEditing(true); form.querySelector('[role="status"]').textContent = ""; });
      form.querySelector("[data-cancel-edit]").addEventListener("click", () => { populate(); setEditing(false); });
      dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => dialog.querySelector("[data-password]")?.reset(), { once:true });
      form.addEventListener("submit", async event => {
        event.preventDefault();
        const save = form.querySelector('[type="submit"]');
        save.disabled = true;
        form.querySelector("[data-cancel-edit]").disabled = true;
        try {
            const fullName = form.elements.fullName.value.trim();
            const phone = form.elements.phone.value.trim();
            if (!fullName) throw Error("Enter your full name.");
            const db = await waitForMaslogDB();
            if (!db?.updateOwnProfile) throw Error("Profile service is unavailable. Please try again.");
            await db.updateOwnProfile({ fullName, phone });
            localStorage.setItem("maslog_session_v2", JSON.stringify({ ...getSavedSession(), fullName, phone }));
            saved = { ...saved, fullName, phone };
            applyStaffShell();
            setEditing(false);
            form.querySelector('[role="status"]').textContent = "Staff information saved successfully.";
        } catch (error) { form.querySelector('[role="status"]').textContent = error.message; }
        finally { save.disabled = false; form.querySelector("[data-cancel-edit]").disabled = false; }
      });
      const passwordForm = dialog.querySelector("[data-password]");
      const passwordToggles = [];
      for (const input of passwordForm.querySelectorAll('input[type="password"]')) {
        const wrapper = document.createElement("span");
        wrapper.className = "account-password-field";
        input.before(wrapper);
        wrapper.appendChild(input);
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "account-password-toggle";
        const fieldLabel = { currentPassword:"current password", newPassword:"new password", confirmPassword:"confirm new password" }[input.name];
        function render() {
          const visible = input.type === "text";
          toggle.setAttribute("aria-label", `${visible ? "Hide" : "Show"} ${fieldLabel}`);
          toggle.setAttribute("aria-pressed", String(visible));
          toggle.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' + (visible ? '' : '<path d="M3 3 21 21"/>') + '</svg>';
        }
        toggle.addEventListener("click", () => {
          input.type = input.type === "password" ? "text" : "password";
          render();
        });
        wrapper.appendChild(toggle);
        render();
        passwordToggles.push(() => { input.type = "password"; render(); });
      }
      passwordForm.addEventListener("reset", () => passwordToggles.forEach(reset => reset()));
      passwordForm.addEventListener("submit", async event => {
        event.preventDefault();
        const submit = passwordForm.querySelector('button[type="submit"]');
        const message = passwordForm.querySelector('[role="status"]');
        submit.disabled = true;
        message.textContent = "";
        try {
          if (passwordForm.elements.newPassword.value !== passwordForm.elements.confirmPassword.value) throw Error("New passwords do not match.");
          const db = await waitForMaslogDB();
          if (!db?.changeOwnPassword) throw Error("Password service is unavailable. Please try again.");
          await db.changeOwnPassword(passwordForm.elements.currentPassword.value, passwordForm.elements.newPassword.value);
          passwordForm.reset();
          message.textContent = "Password changed successfully.";
        } catch (error) { message.textContent = error.message; }
        finally { submit.disabled = false; }
      });
      dialog.showModal();
      form.querySelector('[role="status"]').textContent = "Loading staff information...";
      try {
        const db = await waitForMaslogDB();
        if (!db?.getOwnProfile) throw Error("Profile service is unavailable. Please reopen Settings to try again.");
        saved = await db.getOwnProfile();
        if (!dialog.open) return;
        populate();
        fields.disabled = false;
        form.querySelector("[data-edit]").disabled = false;
        passwordForm.querySelector('button[type="submit"]').disabled = false;
        form.querySelector('[role="status"]').textContent = "";
      } catch (error) { form.querySelector('[role="status"]').textContent = error.message; }
    });
    const notifications = document.createElement("div");
    notifications.className = "header-control";
    notifications.innerHTML = '<button class="notification-bell" type="button" aria-label="Booking notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span class="notification-count" hidden></span></button><div id="booking-notifications" class="header-dropdown" hidden><h3>Booking notifications</h3><p role="status">Loading bookings…</p><a href="online-booking.html?status=pending">Pending bookings <strong data-pending></strong></a><a href="cancellations.html">Cancelled bookings <strong data-cancelled></strong></a></div>';
    wrapper.before(notifications);
    const bell = notifications.querySelector("button");
    const notificationPanel = notifications.querySelector(".header-dropdown");
    const closeNotifications = dropdown(bell, notificationPanel, notifications, false);
    const closeNotificationButton = document.createElement("button");
    closeNotificationButton.type = "button";
    closeNotificationButton.setAttribute("aria-label", "Close notifications");
    closeNotificationButton.textContent = "\u00d7";
    closeNotificationButton.className = "notification-close";
    const notificationHeader = document.createElement("div");
    notificationHeader.className = "notification-header";
    notificationHeader.append(notificationPanel.querySelector("h3"), closeNotificationButton);
    notificationPanel.prepend(notificationHeader);
    closeNotificationButton.addEventListener("click", () => { closeNotifications(); bell.focus(); });
    const readKey = `maslog_notification_reads:staff:${getSavedSession()?.userId || getSavedSession()?.email || "staff"}`;
    let read = new Set(), currentBookings = [];
    try { read = new Set(JSON.parse(localStorage.getItem(readKey) || "[]")); } catch { /* Use memory when storage is unavailable. */ }
    const notificationStatus = row => row.booking_status === "pending" ? "pending" : ["cancelled", "canceled", "rejected"].includes(row.booking_status) ? "cancelled" : null;
    notifications.querySelectorAll(".header-dropdown a").forEach(link => link.addEventListener("click", () => {
      const status = link.querySelector("[data-pending]") ? "pending" : "cancelled";
      currentBookings.filter(row => notificationStatus(row) === status).forEach(row => read.add(`${status}:${row.id}`));
      try { localStorage.setItem(readKey, JSON.stringify([...read])); } catch { /* Keep read state in memory. */ }
      window.updateHeaderBookingNotifications(currentBookings);
    }));
    window.updateHeaderBookingNotifications = bookings => {
      currentBookings = bookings;
      const unread = bookings.filter(row => !read.has(`${notificationStatus(row)}:${row.id}`));
      const pending = unread.filter(row => notificationStatus(row) === "pending").length;
      const cancelled = unread.filter(row => notificationStatus(row) === "cancelled").length;
      notifications.querySelector("[data-pending]").textContent = pending;
      notifications.querySelector("[data-cancelled]").textContent = cancelled;
      notifications.querySelector('[role="status"]').textContent = pending + cancelled ? "Unread booking updates" : "You're all caught up.";
      const badge = notifications.querySelector(".notification-count");
      badge.textContent = pending + cancelled;
      badge.hidden = !pending && !cancelled;
      bell.setAttribute("aria-label", `Booking notifications: ${pending} pending, ${cancelled} cancelled`);
    };
  }

  function startBookingNotifications() {
    let seen = null;
    let checking = false;
    let popup;
    let totalNew = 0;
    const storageKey = `maslog_booking_alerts:${getSavedSession()?.userId || getSavedSession()?.id || "staff"}`;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved)) seen = new Set(saved);
    } catch { /* Continue in memory if storage is unavailable. */ }

    function showPopup(bookings) {
      totalNew += bookings.length;
      if (!popup) {
        const style = document.createElement("style");
        style.textContent = `
          .new-booking-popup { position:fixed; right:20px; bottom:20px; z-index:10020; width:min(380px,calc(100vw - 40px)); box-sizing:border-box; padding:20px; border:1px solid #b6d8c3; border-left:5px solid #17834b; border-radius:16px; background:#fff; color:#183c2a; box-shadow:0 12px 40px #0003; font-family:inherit; }
          .new-booking-popup h2 { margin:0 30px 8px 0; font-size:1.1rem; }
          .new-booking-popup p { margin:0 0 14px; font-size:.9rem; overflow-wrap:anywhere; }
          .new-booking-popup a { display:inline-block; margin:4px 4px 0 0; padding:9px 14px; border-radius:8px; background:#12643b; color:white; font-weight:600; text-decoration:none; }
          .new-booking-popup a[hidden] { display:none; }
          .new-booking-popup button { position:absolute; right:10px; top:8px; width:36px; height:36px; border:0; background:transparent; color:#183c2a; font-size:24px; cursor:pointer; }
        `;
        document.head.appendChild(style);
        popup = document.createElement("aside");
        popup.className = "new-booking-popup";
        popup.setAttribute("aria-label", "New booking notification");
        popup.innerHTML = '<div role="status" aria-live="polite" aria-atomic="true"><h2></h2><p></p></div><a href="online-booking.html">View bookings</a><button type="button" aria-label="Dismiss booking notification">&times;</button>';
        popup.querySelector("button").addEventListener("click", () => {
          popup.hidden = true;
          totalNew = 0;
        });
        document.body.appendChild(popup);
      }
      popup.hidden = false;
      popup.querySelector("h2").textContent = totalNew === 1 ? "New booking received" : `${totalNew} new bookings received`;
      const latest = bookings[bookings.length - 1];
      popup.querySelector("p").textContent = [latest.booking_code, latest.guest_name, latest.booking_date].filter(Boolean).join(" · ") || "A new booking is ready to review.";
    }

    async function check() {
      if (checking || document.hidden || getSavedSession()?.role !== "staff") return;
      checking = true;
      try {
        const db = await waitForMaslogDB();
        if (!db?.listBookingNotifications) return;
        const bookings = await db.listBookingNotifications();
        if (typeof window !== "undefined") window.updateHeaderBookingNotifications?.(bookings);
        if (getSavedSession()?.role !== "staff") return;
        const incoming = seen === null ? [] : bookings.filter(booking => !seen.has(String(booking.id)));
        if (seen === null) seen = new Set();
        bookings.forEach(booking => seen.add(String(booking.id)));
        try { sessionStorage.setItem(storageKey, JSON.stringify([...seen])); } catch { /* Keep in-memory deduplication. */ }
        setPendingBookingBadge(bookings.filter(booking => booking.booking_status === "pending").length);
        if (incoming.length && (typeof localStorage === "undefined" || localStorage.getItem("maslog_booking_popups") !== "off")) showPopup(incoming);
      } catch (error) {
        console.warn("Unable to check for new bookings; will retry.", error);
      } finally {
        checking = false;
      }
    }
    check();
    setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    if (typeof window !== "undefined") window.addEventListener("maslog:booking-status-changed", check);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyShell);
  } else {
    applyShell();
  }
  window.addEventListener("maslog:booking-status-changed", refreshPendingBookingBadge);
  // Recheck cached pages whenever the browser restores a staff page. A saved
  // localStorage session survives leaving the page and browser restarts; only
  // an explicit logout should send staff back to the login page.
  window.addEventListener("pageshow", () => {
    if (getSavedSession()?.role !== "staff") location.replace("index.html");
  });
})();

