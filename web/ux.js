// B5 Stream UX layer: typed toasts, confirm dialogs, connection banner, shortcut help, dirty-form tracking.
// Self-contained so visual restyling of app.css does not conflict with interaction logic.

(function injectStyles() {
  if (document.getElementById("ux-css")) return;
  const link = document.createElement("link");
  link.id = "ux-css";
  link.rel = "stylesheet";
  link.href = "/ux.css";
  document.head.appendChild(link);
})();

// --- Toasts (stacked, typed, with optional action) ---
let stack = null;
function ensureStack() {
  if (stack) return stack;
  stack = document.createElement("div");
  stack.className = "ux-toast-stack";
  stack.setAttribute("role", "status");
  stack.setAttribute("aria-live", "polite");
  document.body.appendChild(stack);
  return stack;
}

export function toast(msg, kind = "info", opts = {}) {
  if (!msg) return;
  const el = document.createElement("div");
  el.className = `ux-toast ux-${kind}`;
  const icon = { success: "✓", error: "!", warn: "!", info: "i" }[kind] || "i";
  el.innerHTML = `<span class="ux-toast-icon">${icon}</span><span class="ux-toast-msg"></span>`;
  el.querySelector(".ux-toast-msg").textContent = msg;
  if (opts.action) {
    const b = document.createElement("button");
    b.className = "ux-toast-action";
    b.textContent = opts.action.label;
    b.onclick = () => { opts.action.run(); dismiss(); };
    el.appendChild(b);
  }
  const s = ensureStack();
  s.appendChild(el);
  while (s.children.length > 4) s.firstChild.remove();
  requestAnimationFrame(() => el.classList.add("show"));
  const dismiss = () => { el.classList.remove("show"); setTimeout(() => el.remove(), 200); };
  el.onclick = (e) => { if (!e.target.closest(".ux-toast-action")) dismiss(); };
  setTimeout(dismiss, opts.duration || (kind === "error" ? 6000 : 3200));
}

// --- Confirm dialog (keyboard friendly: Enter confirms, Esc cancels) ---
export function confirmDialog({ title, body = "", items = [], confirmText = "Confirm", cancelText = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const wrap = document.createElement("div");
    wrap.className = "ux-dialog-backdrop";
    wrap.innerHTML = `
      <div class="ux-dialog" role="dialog" aria-modal="true">
        <div class="ux-dialog-title"></div>
        <div class="ux-dialog-body"></div>
        <ul class="ux-dialog-list"></ul>
        <div class="ux-dialog-actions">
          <button class="btn sm ghost" data-r="0"></button>
          <button class="btn sm ${danger ? "ux-danger" : "primary"}" data-r="1"></button>
        </div>
      </div>`;
    wrap.querySelector(".ux-dialog-title").textContent = title;
    wrap.querySelector(".ux-dialog-body").textContent = body;
    const list = wrap.querySelector(".ux-dialog-list");
    if (!items.length) list.remove();
    items.forEach((it) => {
      const li = document.createElement("li");
      li.className = `ux-check ux-check-${it.level || "ok"}`;
      li.textContent = it.text;
      list.appendChild(li);
    });
    const [cancelBtn, okBtn] = wrap.querySelectorAll("button");
    cancelBtn.textContent = cancelText;
    okBtn.textContent = confirmText;
    const done = (v) => {
      window.removeEventListener("keydown", onKey, true);
      wrap.remove();
      prevFocus?.focus?.();
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); done(true); }
    };
    cancelBtn.onclick = () => done(false);
    okBtn.onclick = () => done(true);
    wrap.onclick = (e) => { if (e.target === wrap) done(false); };
    window.addEventListener("keydown", onKey, true);
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add("show"));
    okBtn.focus();
  });
}

export function isDialogOpen() {
  return Boolean(document.querySelector(".ux-dialog-backdrop"));
}

// --- Connection banner ---
let banner = null;
let offlineTimer = null;
export function setConnection(online) {
  if (!banner) {
    banner = document.createElement("div");
    banner.className = "ux-conn-banner";
    banner.textContent = "Lost connection to B5 Stream engine — reconnecting…";
    document.body.appendChild(banner);
  }
  clearTimeout(offlineTimer);
  if (online) {
    if (banner.classList.contains("show")) toast("Reconnected to engine", "success");
    banner.classList.remove("show");
  } else {
    // Small grace period so a quick blip doesn't flash the banner.
    offlineTimer = setTimeout(() => banner.classList.add("show"), 1200);
  }
}

// --- Dirty-form tracking: highlights a Save button when any matching field changes ---
export function trackDirty(saveBtn, fieldSelector) {
  if (!saveBtn) return { clear() {}, dirty: false };
  const label = saveBtn.textContent.trim();
  const mark = (e) => {
    if (!(e.target instanceof Element) || !e.target.matches(fieldSelector)) return;
    saveBtn.classList.add("ux-dirty");
    saveBtn.textContent = `${label} •`;
  };
  document.addEventListener("input", mark);
  document.addEventListener("change", mark);
  return {
    clear() { saveBtn.classList.remove("ux-dirty"); saveBtn.textContent = label; },
    get dirty() { return saveBtn.classList.contains("ux-dirty"); }
  };
}

// --- Button busy state ---
export async function withBusy(btn, fn) {
  if (!btn || btn.disabled) return fn();
  btn.disabled = true;
  btn.classList.add("ux-busy");
  try { return await fn(); }
  finally { btn.disabled = false; btn.classList.remove("ux-busy"); }
}

// --- Shortcut help ---
export const SHORTCUTS = [
  ["1 – 5", "Switch scene"],
  ["→ / ←", "Next / previous verse (goes live if a verse is on air)"],
  ["Space", "Put cued verse on air / take it off"],
  ["/", "Jump to scripture search"],
  ["B", "Take Bible verse off air"],
  ["L", "Hide lower third"],
  ["Esc", "Clear all overlays (or close dialog)"],
  ["?", "Show this help"]
];

export function showShortcuts() {
  const wrap = document.createElement("div");
  wrap.className = "ux-dialog-backdrop";
  wrap.innerHTML = `<div class="ux-dialog" role="dialog" aria-modal="true">
      <div class="ux-dialog-title">Keyboard shortcuts</div>
      <div class="ux-shortcuts">${SHORTCUTS.map(([k, d]) => `<kbd>${k}</kbd><span>${d}</span>`).join("")}</div>
      <div class="ux-dialog-actions"><button class="btn sm primary">Got it</button></div>
    </div>`;
  const close = () => { window.removeEventListener("keydown", onKey, true); wrap.remove(); };
  const onKey = (e) => { if (["Escape", "Enter", "?"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); close(); } };
  wrap.onclick = (e) => { if (e.target === wrap || e.target.tagName === "BUTTON") close(); };
  window.addEventListener("keydown", onKey, true);
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add("show"));
}
