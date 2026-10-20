(function () {
  let logoutTrigger = null;
  function ensureModal() {
    if (document.getElementById("logoutOverlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "logoutOverlay";
    overlay.className = "logout-overlay";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "logoutTitle");
    overlay.setAttribute("aria-hidden", "true");
    // Stay invisible until Log-Out is clicked (even before CSS loads)
    overlay.style.cssText = "display:none;";
    overlay.innerHTML = `
      <div class="logout-modal">
        <div class="modal-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        </div>
        <h3 id="logoutTitle">Log out?</h3>
        <p>Are you sure you want to log out?</p>
        <div class="logout-actions">
          <button type="button" class="btn-cancel" id="logoutCancel">Cancel</button>
          <button type="button" class="btn-confirm" id="logoutConfirm">Log Out</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const close = () => {
      overlay.hidden = true;
      overlay.classList.remove("open");
      overlay.style.display = "none";
      overlay.setAttribute("aria-hidden", "true");
      logoutTrigger?.focus();
    };

    const open = () => {
      overlay.hidden = false;
      overlay.style.display = "flex";
      overlay.classList.add("open");
      overlay.setAttribute("aria-hidden", "false");
      document.getElementById("logoutCancel").focus();
    };

    document.getElementById("logoutCancel").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      close();
    });
    document.getElementById("logoutConfirm").addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (window.MaslogDB?.logout) await MaslogDB.logout();
      else localStorage.removeItem("maslog_session_v2");
      localStorage.removeItem("portal");
      window.location.href = "index.html";
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close();
    });
    document.addEventListener("keydown", (e) => {
      if (overlay.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const cancel = document.getElementById("logoutCancel");
        const confirm = document.getElementById("logoutConfirm");
        if (e.shiftKey && document.activeElement === cancel) { e.preventDefault();confirm.focus(); }
        else if (!e.shiftKey && document.activeElement === confirm) { e.preventDefault();cancel.focus(); }
      }
    });

    overlay._openLogout = open;
    overlay._closeLogout = close;
  }

  function openModal(e) {
    e.preventDefault();
    e.stopPropagation();
    logoutTrigger = e.target.closest(".btn-logout");
    ensureModal();
    const overlay = document.getElementById("logoutOverlay");
    if (overlay && overlay._openLogout) overlay._openLogout();
  }

  function setupLogout() {
    ensureModal();
    document.addEventListener("click", (event) => {
      if (event.target.closest(".btn-logout")) openModal(event);
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupLogout);
  else setupLogout();
})();
