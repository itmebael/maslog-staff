/**
 * Keeps the staff sidebar on the staff portal path.
 * Set localStorage.portal = "staff" on login / dashboard entry.
 */
(function () {
  const page = (location.pathname.split("/").pop() || "").toLowerCase();
  const staffPages = new Set([
    "staff-dashboard.html",
    "walk-in-transaction.html",
    "online-booking.html",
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

    const nav = document.querySelector(".sidebar .nav");
    if (nav) {
      nav.innerHTML = staffLinks
        .map((item) => {
          const active = item.match.includes(page) ? " active" : "";
          return `<a class="${active.trim()}" href="${item.href}">${item.icon}${item.label}</a>`;
        })
        .join("");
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
        if (getSavedSession()?.role !== "staff") return;
        const incoming = seen === null ? [] : bookings.filter(booking => !seen.has(String(booking.id)));
        if (seen === null) seen = new Set();
        bookings.forEach(booking => seen.add(String(booking.id)));
        try { sessionStorage.setItem(storageKey, JSON.stringify([...seen])); } catch { /* Keep in-memory deduplication. */ }
        setPendingBookingBadge(bookings.filter(booking => booking.booking_status === "pending").length);
        if (incoming.length) showPopup(incoming);
      } catch (error) {
        console.warn("Unable to check for new bookings; will retry.", error);
      } finally {
        checking = false;
      }
    }
    check();
    setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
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
