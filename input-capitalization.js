(function () {
  "use strict";

  function acceptsWords(field) {
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return false;
    if (field.disabled || field.readOnly || field.dataset.capitalize === "off") return false;
    if (field instanceof HTMLInputElement && !["text", "search"].includes(field.type)) return false;
    const identity = [field.id, field.name, field.autocomplete, field.getAttribute("aria-label")].join(" ");
    if (/email|e-mail|gmail|password|username|otp|one-time-code|qr|token|url|reference|bookingcode/i.test(identity)) return false;
    if (["numeric", "decimal", "email", "url"].includes(field.inputMode)) return false;
    // Preserve email addresses and links even when pasted into a search field.
    return !/@|https?:\/\/|www\./i.test(field.value);
  }

  function capitalize(field) {
    if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
        !field.disabled && !field.readOnly &&
        (field instanceof HTMLTextAreaElement || ["text", "search", "email", "tel", "url"].includes(field.type)) &&
        !/password/i.test([field.id, field.name, field.autocomplete].join(" ")) &&
        /^n\/a$/i.test(field.value.trim())) {
      field.value = "";
    }
    if (!acceptsWords(field)) return;
    field.setAttribute("autocapitalize", "words");
    const original = field.value;
    // Keep existing capitals (such as PWD and III), and capitalize word starts.
    const words = value => value.replace(/(^|[^\p{L}\p{M}\p{N}])(\p{L})/gu,
      (_, separator, letter) => separator + letter.toLocaleUpperCase());
    const updated = words(original);
    if (updated === original) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const direction = field.selectionDirection;
    field.value = updated;
    if (start !== null && end !== null) {
      field.setSelectionRange(words(original.slice(0, start)).length,
        words(original.slice(0, end)).length, direction);
    }
  }

  // Capture runs before page search and account handlers read the entered value.
  document.addEventListener("input", event => {
    if (!event.isComposing) capitalize(event.target);
  }, true);
  document.addEventListener("compositionend", event => capitalize(event.target), true);
  document.addEventListener("change", event => capitalize(event.target), true);
  document.addEventListener("focusin", event => {
    if (acceptsWords(event.target)) event.target.setAttribute("autocapitalize", "words");
  }, true);
  document.addEventListener("submit", event => {
    if (event.target instanceof HTMLFormElement) {
      event.target.querySelectorAll("input, textarea").forEach(capitalize);
    }
  }, true);
})();
