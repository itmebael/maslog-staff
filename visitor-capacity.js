(() => {
  const host = document.getElementById("visitorCapacity");
  if (!host) return;
  const mode = host.dataset.mode;
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  host.classList.add("visitor-capacity", `visitor-capacity-${mode}`);
  const heading = document.createElement("div");
  heading.className = "visitor-capacity-heading";
  const icon = document.createElement("span");
  icon.className = "visitor-capacity-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "↗";
  const headingText = document.createElement("div");
  headingText.className = "visitor-capacity-heading-text";
  const title = document.createElement("strong");
  title.className = "visitor-capacity-title";
  title.textContent = mode === "config" ? "Daily visitor cutoff" : "Daily visitor availability";
  const eyebrow = document.createElement("span");
  eyebrow.className = "visitor-capacity-eyebrow";
  eyebrow.textContent = mode === "config" ? "Operations control" : "Live capacity";
  headingText.append(eyebrow, title);
  heading.append(icon, headingText);
  const message = document.createElement("p");
  message.className = "visitor-capacity-summary";
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  host.append(heading, message);
  let date = today(), request = 0;
  let input;
  if (mode === "config") {
    const form = document.createElement("form");
    form.className = "visitor-capacity-form";
    const label = document.createElement("label");
    label.className = "visitor-capacity-label";
    label.textContent = "Maximum visitors per day ";
    input = document.createElement("input");
    input.className = "visitor-capacity-input";
    input.type = "number"; input.min = "1"; input.max = "2147483647"; input.step = "1"; input.required = true; input.disabled = true;
    label.append(input);
    const save = document.createElement("button");
    save.type = "submit"; save.className = "btn btn-primary"; save.textContent = "Save visitor limit";
    save.classList.add("visitor-capacity-save");
    const note = document.createElement("p");
    note.className = "visitor-capacity-note";
    note.textContent = "Online guest totals and walk-in entrance quantities share this limit. Pending, confirmed and completed bookings count. Cancelled and no-show bookings do not. Existing reservations remain if the limit is lowered.";
    form.append(label, save, note); host.append(form);
    form.addEventListener("submit", async event => {
      event.preventDefault(); save.disabled = true;
      try { await MaslogDB.saveVisitorLimit(Number(input.value)); await refresh(); message.textContent = "Visitor limit saved. " + message.textContent; }
      catch (error) { message.textContent = error.message; }
      finally { save.disabled = false; }
    });
  } else if (mode === "staff" && !document.getElementById("rentalDate")) {
    const label = document.createElement("label"); label.className = "visitor-capacity-date-label"; label.textContent = "Visitor date ";
    const picker = document.createElement("input"); picker.type = "date"; picker.value = date;
    label.append(picker); host.insertBefore(label, message);
    picker.addEventListener("change", () => { date = picker.value; refresh(); });
  }
  async function refresh() {
    const day = document.getElementById("rentalDate")?.value || date;
    if (!day) return;
    const current = ++request;
    try {
      const cap = await MaslogDB.getVisitorCapacity(day);
      if (current !== request) return;
      const full = Number(cap.remaining) === 0;
      message.textContent = mode === "client"
        ? (full ? `${day}: This day is full. Please choose another date.` : `${day}: Visitor spaces are available.`)
        : `${day}: ${cap.total_count} / ${cap.daily_limit} visitors | Online: ${cap.online_count} | Walk-in: ${cap.walk_in_count} | Remaining: ${cap.remaining}${full ? " — This day is full." : ""}`;
      host.classList.toggle("is-full", full);
      if (input && input.disabled) { input.value = cap.daily_limit; input.disabled = false; }
    } catch (error) { if (current === request) message.textContent = error.message; }
  }
  document.getElementById("rentalDate")?.addEventListener("change", refresh);
  window.addEventListener("maslog:visitor-date", event => { date = event.detail; refresh(); });
  window.addEventListener("maslog:booking-status-changed", refresh);
  window.addEventListener("focus", refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 15000);
  refresh();
})();
