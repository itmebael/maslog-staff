(function () {
  const rowsPerPage = 5;

  document.querySelectorAll("tbody[data-paginate-rows]").forEach((body) => {
    const table = body.closest("table");
    const controls = document.createElement("nav");
    controls.className = "table-pagination";
    controls.setAttribute("aria-label", "Table pages");
    controls.innerHTML = `
      <button type="button" aria-label="Previous page" aria-controls="${body.id}">&lsaquo;</button>
      <span role="status"></span>
      <button type="button" aria-label="Next page" aria-controls="${body.id}">&rsaquo;</button>
    `;
    table.parentElement.after(controls);

    const [previous, next] = controls.querySelectorAll("button");
    const status = controls.querySelector("span");
    let page = 0;

    function renderPage() {
      const rows = Array.from(body.rows);
      const start = page * rowsPerPage;
      const end = Math.min(start + rowsPerPage, rows.length);
      rows.forEach((row, index) => {
        row.hidden = index < start || index >= end;
      });

      controls.hidden = rows.length <= rowsPerPage;
      previous.disabled = page === 0;
      next.disabled = end >= rows.length;
      status.textContent = controls.hidden ? "" : `${start + 1}–${end} of ${rows.length}`;
    }

    previous.addEventListener("click", () => {
      page -= 1;
      renderPage();
      if (previous.disabled) next.focus();
    });
    next.addEventListener("click", () => {
      page += 1;
      renderPage();
      if (next.disabled) previous.focus();
    });

    new MutationObserver(() => {
      page = 0;
      renderPage();
    }).observe(body, { childList: true });
    renderPage();
  });
})();
