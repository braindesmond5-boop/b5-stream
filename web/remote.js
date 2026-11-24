// Mobile Volunteer Remote for B5 Stream — control Bible verses, lower thirds, and scenes over church Wi-Fi.
const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let config = null;
let state = null;
let ws = null;

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.style.display = "none"; }, 2800);
}

function patchState(patch) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: "patch-state", patch }));
  }
}

function render() {
  if (!config || !state) return;
  const badge = $("rLiveBadge");
  badge.className = state.streaming ? "badge live" : "badge";
  badge.innerHTML = `<span class="dot"></span>${state.streaming ? "LIVE" : "OFFLINE"}`;
  $("rBibleStyle").value = state.bibleStyle || "lower-third";

  $("rScenes").innerHTML = (config.scenes || []).map((sc) => `
    <button class="scene-btn ${state.activeScene === sc.id ? "active" : ""}" data-sc="${esc(sc.id)}">
      <span>${esc(sc.name)}</span>
    </button>
  `).join("");
  document.querySelectorAll("[data-sc]").forEach((b) => {
    b.onclick = () => patchState({ activeScene: b.dataset.sc });
  });

  const activeRef = state.bible ? state.bible.reference : "";
  $("rQueue").innerHTML = (config.bibleQueue || []).map((v) => {
    const on = activeRef === v.reference;
    return `
      <div class="verse-card ${on ? "on-air" : ""}">
        <div class="verse-ref">${esc(v.reference)} (${esc(v.translation || "KJV")}) ${on ? "• ON AIR" : ""}</div>
        <div class="verse-text">${esc(v.text)}</div>
        <button class="btn primary sm" data-bq="${esc(v.id)}">${on ? "Hide Verse" : "Show Live"}</button>
      </div>
    `;
  }).join("");
  document.querySelectorAll("[data-bq]").forEach((b) => {
    b.onclick = () => {
      const v = (config.bibleQueue || []).find((x) => x.id === b.dataset.bq);
      if (!v) return;
      patchState({ bible: activeRef === v.reference ? null : v });
    };
  });

  $("rLts").innerHTML = (config.lowerThirds || []).map((lt) => `
    <button class="scene-btn" data-lt="${esc(lt.id)}">
      <span><strong>${esc(lt.title)}</strong> — ${esc(lt.subtitle)}</span>
    </button>
  `).join("");
  document.querySelectorAll("[data-lt]").forEach((b) => {
    b.onclick = () => {
      const lt = (config.lowerThirds || []).find((x) => x.id === b.dataset.lt);
      if (lt) patchState({ lowerThird: { title: lt.title, subtitle: lt.subtitle } });
    };
  });
}

function connect() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${proto}//${location.host}/ws/control`);
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.type === "init") { config = msg.config; state = msg.state; render(); }
    if (msg.type === "config") { config = msg.config; render(); }
    if (msg.type === "state" || msg.type === "stream-stopped") { state = msg.state; render(); }
  };
  ws.onclose = () => setTimeout(connect, 1500);
}

$("rBibleStyle").onchange = (e) => patchState({ bibleStyle: e.target.value });
$("rHideBibleBtn").onclick = () => patchState({ bible: null });
$("rHideLtBtn").onclick = () => patchState({ lowerThird: null });

async function findVerse() {
  const q = $("rBibleQuery").value.trim();
  if (!q) return;
  try {
    const res = await fetch(`/api/bible/search?q=${encodeURIComponent(q)}&translation=kjv`);
    const data = await res.json();
    if (!res.ok) return toast(data.error || "Not found");
    const v = data.verse;
    $("rSearchResult").innerHTML = `
      <div class="verse-card">
        <div class="verse-ref">${esc(v.reference)} (${esc(v.translation)})</div>
        <div class="verse-text">${esc(v.text)}</div>
        <button id="rShowFound" class="btn primary sm">Show Live Now</button>
      </div>
    `;
    $("rShowFound").onclick = () => patchState({ bible: v });
  } catch {
    toast("Network error searching Bible");
  }
}

$("rFindBtn").onclick = findVerse;
$("rBibleQuery").onkeydown = (e) => { if (e.key === "Enter") findVerse(); };

connect();
