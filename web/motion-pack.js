// Extended PRISM-Grade Broadcast Motion Graphics Pack for B5 Stream.
// +16 Animated Broadcast Text/Overlay Templates & +7 Animated Clocks/Counters
// Pure Canvas 2D — Retina-sharp, zero external network dependencies, 60fps-ready.

export const EXTRA_TEXT_TEMPLATES = {
  "subscribe-cta":   { label: "Subscribe + Bell CTA",     accent: "#ef4444", cat: "social" },
  "like-follow":     { label: "Floating Hearts / Follow", accent: "#ec4899", cat: "social" },
  "prism-gradient":  { label: "PRISM Flowing Gradient",   accent: "#8b5cf6", cat: "social" },
  "alert-toast":     { label: "Celebration / Alert Pop",  accent: "#f59e0b", cat: "social" },
  "giving-card":     { label: "Tithes & Giving Banner",   accent: "#eab308", cat: "church" },
  "sermon-point":    { label: "Numbered Sermon Point",    accent: "#3b82f6", cat: "church" },
  "bible-lower-third":{ label: "Gold Scripture Ribbon",   accent: "#d4a843", cat: "church" },
  "schedule-card":   { label: "Up Next / Schedule Bug",   accent: "#10b981", cat: "church" },
  "ribbon-event":    { label: "Conference Ribbon Title",  accent: "#f59e0b", cat: "church" },
  "highlight-marker":{ label: "Viral Marker Highlight",   accent: "#eab308", cat: "kinetic" },
  "kinetic-box":     { label: "Solid Flip-Box Headline",  accent: "#ef4444", cat: "kinetic" },
  "minimal-editorial":{ label: "Keynote Minimal Title",   accent: "#e4e4e7", cat: "kinetic" },
  "podcast-topic":   { label: "Topic + Live Waveform",    accent: "#38bdf8", cat: "broadcast" },
  "dual-credit":     { label: "Host / Guest Split Plate", accent: "#6366f1", cat: "broadcast" },
  "neon-cyber":      { label: "Cyberpunk Neon Scanner",   accent: "#06b6d4", cat: "gaming" },
  "esports-banner":  { label: "Angled Esports Wing Bar",  accent: "#f43f5e", cat: "gaming" }
};

export const EXTRA_CLOCK_STYLES = {
  "odometer-roll":      { label: "PRISM Rolling Digit Counter", cat: "clock" },
  "retro-led":          { label: "Retro Broadcast LED Matrix",  cat: "clock" },
  "cyber-hud":          { label: "Sci-Fi Orbital HUD Clock",    cat: "clock" },
  "dual-timezone":      { label: "World Dual Timezone Bar",     cat: "clock" },
  "minimal-pill-clock": { label: "PRISM Corner Pill Clock",     cat: "clock" },
  "countdown-ring":     { label: "Service Countdown Ring",      cat: "timer" },
  "countdown-flip":     { label: "Split-Flap Countdown Timer",  cat: "timer" }
};

// Rolling digit slot tracker for smooth vertical odometer counter animations
const odoTrackers = new Map();

export function pruneOdoTrackers(activeIds) {
  if (!activeIds) return;
  for (const key of odoTrackers.keys()) {
    if (!activeIds.has(key)) odoTrackers.delete(key);
  }
}

function getOdoSlot(srcId, slotIdx, nextVal, now) {
  let rec = odoTrackers.get(srcId);
  if (!rec) { rec = []; odoTrackers.set(srcId, rec); }
  let slot = rec[slotIdx];
  if (!slot) {
    slot = { val: nextVal, prev: nextVal, changedAt: 0 };
    rec[slotIdx] = slot;
  } else if (slot.val !== nextVal) {
    slot.prev = slot.val;
    slot.val = nextVal;
    slot.changedAt = now;
  }
  return slot;
}

export function renderExtraTextTemplate(style, ctx, x, y, w, h, s, p) {
  const {
    headline, subline, rawBadge, accent, bgOpacity, now, el, animMode, idleMode, pulseGlow,
    SANS, MONO, SERIF,
    phase, clamp01, easeOutExpo, easeOutQuint, easeOutBack, easeInOutQuart,
    roundRectPath, hexToRgba, drawSheenSweep, fillGlassPanel, drawMaskedText, wrapLines,
    pBar, pPanel, pBadge, pHead, pSub
  } = p;

  const c = ctx;

  // 1. SUBSCRIBE + BELL RING CTA
  if (style === "subscribe-cta") {
    const rad = Math.min(h / 2, 14 * s);
    c.save();
    roundRectPath(c, x, y, Math.max(h, w * pPanel), h, rad);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 4800, 900, 0.14);

    // Left Play / Channel Icon circle
    const iconR = h * 0.33;
    const ix = x + h * 0.5;
    const iy = y + h * 0.5;
    c.fillStyle = accent;
    c.beginPath();
    c.arc(ix, iy, iconR * (0.6 + 0.4 * pBadge), 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.moveTo(ix - iconR * 0.25, iy - iconR * 0.34);
    c.lineTo(ix + iconR * 0.42, iy);
    c.lineTo(ix - iconR * 0.25, iy + iconR * 0.34);
    c.closePath();
    c.fill();

    // Right animated Subscribe Button + Ringing Bell
    const btnW = Math.min(w * 0.33, Math.max(92 * s, h * 1.85));
    const btnH = h * 0.58;
    const btnX = x + w - btnW - 12 * s;
    const btnY = y + (h - btnH) / 2;
    const beatCycle = ((now || 0) % 2400) / 2400;
    const btnScale = beatCycle < 0.14 ? 1 + Math.sin((beatCycle / 0.14) * Math.PI) * 0.08 : 1;

    c.save();
    c.translate(btnX + btnW / 2, btnY + btnH / 2);
    c.scale(btnScale * pBadge, btnScale * pBadge);
    c.translate(-(btnX + btnW / 2), -(btnY + btnH / 2));
    roundRectPath(c, btnX, btnY, btnW, btnH, btnH / 2);
    c.fillStyle = accent;
    c.fill();
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${Math.max(10, Math.min(btnH * 0.44, 15 * s))}px ${SANS}`;
    const btnLabel = (rawBadge || "SUBSCRIBE").slice(0, 12);
    c.fillText(btnLabel, btnX + btnW * 0.44, btnY + btnH / 2 + 0.5 * s, btnW * 0.68);

    // Animated ringing bell next to text
    const bellX = btnX + btnW - btnH * 0.44;
    const bellY = btnY + btnH * 0.5;
    const ringAng = beatCycle < 0.24 ? Math.sin(beatCycle * 46) * 0.32 : 0;
    c.save();
    c.translate(bellX, bellY - btnH * 0.12);
    c.rotate(ringAng);
    const br = btnH * 0.21;
    c.beginPath();
    c.arc(0, br * 0.35, br * 0.72, Math.PI, 0);
    c.lineTo(br * 0.92, br * 1.25);
    c.lineTo(-br * 0.92, br * 1.25);
    c.closePath();
    c.fillStyle = "#ffffff";
    c.fill();
    c.beginPath();
    c.arc(0, br * 1.42, br * 0.28, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.restore();

    // Channel Name & Subline
    const tx = x + h * 0.96;
    const maxTW = Math.max(30, btnX - tx - 12 * s);
    c.textAlign = "left";
    c.textBaseline = "middle";
    const hSize = Math.max(12, Math.min(h * 0.34, 28 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, tx, y + h * (subline ? 0.38 : 0.51), maxTW, pHead, hSize * 0.7, hSize * 0.72);
    if (subline) {
      const sSize = Math.max(9.5, Math.min(h * 0.21, 16 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#c4c4d0";
      drawMaskedText(c, subline, tx, y + h * 0.70, maxTW, pSub, sSize * 0.75, sSize * 0.72);
    }
    c.restore();
    return true;
  }

  // 2. FLOATING HEARTS / LIKE & FOLLOW BAR
  if (style === "like-follow") {
    const rad = Math.min(h / 2, 14 * s);
    c.save();
    roundRectPath(c, x, y, Math.max(h, w * pPanel), h, rad);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    c.strokeStyle = hexToRgba(accent, 0.55 * pulseGlow);
    c.lineWidth = Math.max(1.2, 1.8 * s);
    roundRectPath(c, x, y, w, h, rad);
    c.stroke();

    // Floating animated heart particles on right side
    const drawHeart = (hx, hy, hr, alpha) => {
      c.save();
      c.translate(hx, hy);
      c.globalAlpha *= alpha;
      c.fillStyle = accent;
      c.beginPath();
      c.moveTo(0, hr * 0.35);
      c.bezierCurveTo(-hr, -hr * 0.35, -hr * 0.95, -hr * 1.15, 0, -hr * 0.45);
      c.bezierCurveTo(hr * 0.95, -hr * 1.15, hr, -hr * 0.35, 0, hr * 0.35);
      c.fill();
      c.restore();
    };
    const tSec = (now || 0) / 1000;
    for (let i = 0; i < 5; i++) {
      const prog = (tSec * 0.55 + i * 0.21) % 1;
      const hx = x + w - 26 * s - Math.sin(prog * 6 + i * 2) * 14 * s - i * 8 * s;
      const hy = y + h * 0.85 - prog * h * 0.78;
      const alpha = Math.sin(prog * Math.PI) * 0.88;
      drawHeart(hx, hy, (5 + (i % 3) * 2.2) * s, alpha);
    }

    // Left main pulsing heart badge
    const beat = 1 + 0.14 * Math.pow(Math.max(0, Math.sin(tSec * 4.5)), 4);
    drawHeart(x + h * 0.48, y + h * 0.54, h * 0.24 * beat * pBadge, 1);

    // Text
    const tx = x + h * 0.92;
    const maxTW = Math.max(30, w - h * 0.92 - 72 * s);
    c.textAlign = "left";
    c.textBaseline = "middle";
    const hSize = Math.max(13, Math.min(h * 0.36, 30 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, tx, y + h * (subline ? 0.39 : 0.51), maxTW, pHead, hSize * 0.7, hSize * 0.7);
    if (subline) {
      const sSize = Math.max(10, Math.min(h * 0.21, 17 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#d4d4df";
      drawMaskedText(c, subline, tx, y + h * 0.71, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 3. PRISM FLOWING GRADIENT PILL
  if (style === "prism-gradient") {
    const rad = Math.min(h / 2, 16 * s);
    const t = (now || 0) / 1400;
    c.save();
    const sc = 0.92 + 0.08 * pPanel;
    c.globalAlpha *= clamp01(pPanel * 1.3);
    c.translate(x + w / 2, y + h / 2);
    c.scale(sc, sc);
    c.translate(-(x + w / 2), -(y + h / 2));

    // Flowing rainbow/prism gradient outer border
    const shift = Math.sin(t) * w * 0.35;
    const grad = c.createLinearGradient(x - shift, y, x + w + shift, y + h);
    grad.addColorStop(0, accent);
    grad.addColorStop(0.35, "#ec4899");
    grad.addColorStop(0.7, "#38bdf8");
    grad.addColorStop(1, "#22c55e");

    roundRectPath(c, x, y, w, h, rad);
    c.fillStyle = `rgba(10, 10, 16, ${Math.max(0.72, bgOpacity)})`;
    c.fill();
    c.strokeStyle = grad;
    c.lineWidth = Math.max(2, 3 * s);
    c.stroke();

    c.clip();
    drawSheenSweep(c, x, y, w, h, now, 3800, 900, 0.16);

    const padX = 20 * s;
    let curX = x + padX;
    if (rawBadge) {
      const bSize = Math.max(10, Math.min(h * 0.28, 14 * s));
      c.font = `800 ${bSize}px ${SANS}`;
      const bw = c.measureText(rawBadge).width + 18 * s;
      const bh = Math.min(h * 0.52, 26 * s);
      roundRectPath(c, curX, y + (h - bh) / 2, bw, bh, bh / 2);
      c.fillStyle = grad;
      c.fill();
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(rawBadge, curX + bw / 2, y + h / 2 + 0.5 * s);
      curX += bw + 14 * s;
    }

    const maxTW = Math.max(30, x + w - curX - padX);
    c.textAlign = "left";
    c.textBaseline = "middle";
    const hSize = Math.max(13, Math.min(h * 0.38, 32 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, curX, y + h * (subline ? 0.39 : 0.51), maxTW, pHead, hSize * 0.7, hSize * 0.7);
    if (subline) {
      const sSize = Math.max(10, Math.min(h * 0.21, 17 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#d0d0de";
      drawMaskedText(c, subline, curX, y + h * 0.71, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 4. CELEBRATION / NEW FOLLOWER ALERT POP
  if (style === "alert-toast") {
    const rad = Math.min(12 * s, h * 0.2);
    c.save();
    const popSc = 0.78 + 0.22 * pBadge;
    c.globalAlpha *= clamp01(pPanel * 1.4);
    c.translate(x + w / 2, y + h / 2);
    c.scale(popSc, popSc);
    c.translate(-(x + w / 2), -(y + h / 2));

    fillGlassPanel(c, x, y, w, h, rad, Math.max(0.88, bgOpacity), accent);
    c.strokeStyle = hexToRgba(accent, 0.75 * pulseGlow);
    c.lineWidth = Math.max(1.5, 2.2 * s);
    roundRectPath(c, x, y, w, h, rad);
    c.stroke();

    // Animated celebratory confetti sparkles inside panel
    c.save();
    roundRectPath(c, x, y, w, h, rad);
    c.clip();
    const colors = [accent, "#38bdf8", "#f472b6", "#4ade80", "#ffffff"];
    const tSec = (now || 0) / 1000;
    for (let i = 0; i < 12; i++) {
      const seed = i * 1.73;
      const px = x + ((Math.sin(seed * 3.1) * 0.5 + 0.5) * w);
      const py = y + (((tSec * (0.28 + (i % 4) * 0.08) + seed) % 1) * h);
      const sz = (3 + (i % 3) * 1.8) * s;
      c.fillStyle = colors[i % colors.length];
      c.globalAlpha = 0.55;
      c.save();
      c.translate(px, py);
      c.rotate(tSec * 2.5 + i);
      c.fillRect(-sz / 2, -sz / 2, sz, sz * 0.65);
      c.restore();
    }
    c.restore();

    c.textAlign = "center";
    c.textBaseline = "middle";
    const maxTW = Math.max(30, w - 32 * s);
    if (rawBadge) {
      const bSize = Math.max(10, Math.min(h * 0.18, 14 * s));
      c.font = `800 ${bSize}px ${SANS}`;
      c.fillStyle = accent;
      c.fillText(`★  ${rawBadge}  ★`, x + w / 2, y + h * 0.24, maxTW);
    }
    const hSize = Math.max(15, Math.min(h * 0.34, 38 * s));
    c.font = `800 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, x + w / 2, y + h * (subline ? 0.52 : 0.60), maxTW, pHead, hSize * 0.7, hSize * 0.75);
    if (subline) {
      const sSize = Math.max(10.5, Math.min(h * 0.19, 18 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#d4d4e0";
      drawMaskedText(c, subline, x + w / 2, y + h * 0.80, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 5. TITHES & GIVING BANNER (CHURCH)
  if (style === "giving-card") {
    const rad = Math.min(10 * s, h * 0.16);
    c.save();
    c.beginPath();
    c.rect(x, y - 2, w * pPanel, h + 4);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, Math.max(0.9, bgOpacity), accent);
    drawSheenSweep(c, x, y, w, h, now, 4200, 1000, 0.18);

    // Top & bottom warm gold hairlines
    const goldG = c.createLinearGradient(x, y, x + w, y);
    goldG.addColorStop(0, accent);
    goldG.addColorStop(0.5, "#fef08a");
    goldG.addColorStop(1, hexToRgba(accent, 0.2));
    c.fillStyle = goldG;
    c.fillRect(x, y, w * pBar, 2.5 * s);
    c.fillRect(x, y + h - 2.5 * s, w * pBar, 2.5 * s);

    // Left gold emblem block
    const emW = Math.min(w * 0.24, Math.max(70 * s, h * 0.95));
    c.fillStyle = hexToRgba(accent, 0.16);
    c.fillRect(x, y, emW, h);
    c.fillStyle = accent;
    c.fillRect(x + emW, y + 10 * s, 1.5 * s, Math.max(4, h - 20 * s));

    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${Math.max(10, Math.min(h * 0.24, 15 * s))}px ${SANS}`;
    c.fillStyle = accent;
    c.fillText(rawBadge || "GIVING", x + emW / 2, y + h * 0.50, emW - 10 * s);

    // Giving details
    const tx = x + emW + 18 * s;
    const maxTW = Math.max(40, w - emW - 32 * s);
    c.textAlign = "left";
    const hSize = Math.max(13, Math.min(h * 0.36, 32 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, tx, y + h * (subline ? 0.39 : 0.51), maxTW, pHead, hSize * 0.75, hSize * 0.72);
    if (subline) {
      const sSize = Math.max(10.5, Math.min(h * 0.23, 20 * s));
      c.font = `600 ${sSize}px ${MONO}`;
      c.fillStyle = "#fef08a";
      drawMaskedText(c, subline, tx, y + h * 0.73, maxTW, pSub, sSize * 0.75, sSize * 0.72);
    }
    c.restore();
    return true;
  }

  // 6. NUMBERED SERMON POINT CARD
  if (style === "sermon-point") {
    const rad = Math.min(10 * s, h * 0.16);
    c.save();
    roundRectPath(c, x, y, Math.max(h, w * pPanel), h, rad);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 5800, 950, 0.12);

    // Big circular/rounded point number badge
    const numBox = Math.min(h * 0.72, 68 * s);
    const nx = x + 16 * s;
    const ny = y + (h - numBox) / 2;
    c.save();
    c.translate(nx + numBox / 2, ny + numBox / 2);
    c.scale(pBadge, pBadge);
    c.translate(-(nx + numBox / 2), -(ny + numBox / 2));
    roundRectPath(c, nx, ny, numBox, numBox, 10 * s);
    c.fillStyle = accent;
    c.fill();
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${Math.max(14, numBox * 0.48)}px ${MONO}`;
    c.fillText((rawBadge || "01").slice(0, 4), nx + numBox / 2, ny + numBox / 2 + 1 * s, numBox - 8 * s);
    c.restore();

    const tx = nx + numBox + 18 * s;
    const maxTW = Math.max(40, x + w - tx - 18 * s);
    c.textAlign = "left";
    c.textBaseline = "middle";
    const hSize = Math.max(14, Math.min(h * 0.36, 36 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, tx, y + h * (subline ? 0.39 : 0.51), maxTW, pHead, hSize * 0.75, hSize * 0.72);
    if (subline) {
      const sSize = Math.max(10.5, Math.min(h * 0.22, 19 * s));
      c.font = `600 ${sSize}px ${SANS}`;
      c.fillStyle = hexToRgba(accent, 0.95);
      drawMaskedText(c, subline, tx, y + h * 0.73, maxTW, pSub, sSize * 0.75, sSize * 0.72);
    }
    c.restore();
    return true;
  }

  // 7. GOLD SCRIPTURE RIBBON LOWER-THIRD
  if (style === "bible-lower-third") {
    const headerH = Math.max(22 * s, h * 0.26);
    const bodyY = y + headerH;
    const bodyH = Math.max(24, h - headerH);
    c.save();
    c.beginPath();
    c.rect(x, y, w * pPanel, h);
    c.clip();

    // Header gold bar with Bible Reference
    const hg = c.createLinearGradient(x, y, x + w, y);
    hg.addColorStop(0, accent);
    hg.addColorStop(0.65, hexToRgba(accent, 0.85));
    hg.addColorStop(1, hexToRgba(accent, 0.35));
    roundRectPath(c, x, y, w, headerH, 6 * s);
    c.fillStyle = hg;
    c.fill();

    c.textAlign = "left";
    c.textBaseline = "middle";
    c.font = `800 ${Math.max(10, headerH * 0.52)}px ${SANS}`;
    c.fillStyle = "#09090b";
    c.fillText(rawBadge || subline || "SCRIPTURE", x + 16 * s, y + headerH / 2 + 0.5 * s, w - 32 * s);

    // Body dark translucent tray with wrapped serif verse
    fillGlassPanel(c, x, bodyY, w, bodyH, 6 * s, Math.max(0.88, bgOpacity), accent);
    if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, bodyY, w, bodyH, now, 6500, 1000, 0.12);

    const padX = 18 * s;
    const maxTW = Math.max(40, w - padX * 2);
    const qSize = Math.max(13, Math.min(bodyH * 0.28, 26 * s));
    c.font = `italic 600 ${qSize}px ${SERIF}`;
    const lines = wrapLines(c, headline, maxTW, 3);
    const lh = qSize * 1.3;
    const startY = bodyY + (bodyH - lines.length * lh) / 2 + lh * 0.5;
    c.fillStyle = "#fafafa";
    lines.forEach((line, idx) => {
      const lp = animMode === "choreographed" ? phase(el, 160 + idx * 80, 360, easeOutQuint) : 1;
      drawMaskedText(c, line, x + padX, startY + idx * lh, maxTW, lp, qSize * 0.65, qSize * 0.78);
    });
    c.restore();
    return true;
  }

  // 8. UP NEXT / SERVICE SCHEDULE BUG
  if (style === "schedule-card") {
    const rad = Math.min(8 * s, h * 0.16);
    c.save();
    c.beginPath();
    c.rect(x, y, w * pPanel, h);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 5400, 900, 0.11);

    // Top-left UP NEXT pill
    const pillH = Math.max(16 * s, h * 0.28);
    const px = x + 14 * s;
    const py = y + 10 * s;
    c.font = `800 ${Math.max(9, pillH * 0.56)}px ${SANS}`;
    const lbl = rawBadge || "UP NEXT";
    const pw = Math.min(w * 0.5, c.measureText(lbl).width + 24 * s);
    roundRectPath(c, px, py, pw, pillH, pillH / 2);
    c.fillStyle = hexToRgba(accent, 0.22);
    c.fill();
    c.strokeStyle = hexToRgba(accent, 0.7);
    c.lineWidth = Math.max(1, 1.2 * s);
    c.stroke();

    const pulse = 0.5 + 0.5 * Math.sin((now || 0) / 380);
    c.fillStyle = hexToRgba(accent, pulse);
    c.beginPath();
    c.arc(px + 9 * s, py + pillH / 2, 3 * s, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = accent;
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(lbl, px + 16 * s, py + pillH / 2 + 0.5 * s);

    // Title & time
    const maxTW = Math.max(30, w - 28 * s);
    const hSize = Math.max(13, Math.min(h * 0.30, 26 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, px, y + h * 0.62, maxTW, pHead, hSize * 0.7, hSize * 0.7);
    if (subline) {
      const sSize = Math.max(9.5, Math.min(h * 0.18, 14 * s));
      c.font = `500 ${sSize}px ${MONO}`;
      c.fillStyle = "#b4b4c4";
      drawMaskedText(c, subline, px, y + h * 0.85, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 9. CONFERENCE / FESTIVE RIBBON TITLE
  if (style === "ribbon-event") {
    c.save();
    const curW = w * pPanel;
    const rx = x + (w - curW) / 2;
    const notch = Math.min(22 * s, h * 0.32);

    c.beginPath();
    c.moveTo(rx, y);
    c.lineTo(rx + curW, y);
    c.lineTo(rx + curW - notch, y + h / 2);
    c.lineTo(rx + curW, y + h);
    c.lineTo(rx, y + h);
    c.lineTo(rx + notch, y + h / 2);
    c.closePath();

    const g = c.createLinearGradient(rx, y, rx + curW, y + h);
    g.addColorStop(0, `rgba(18, 16, 26, ${Math.max(0.86, bgOpacity)})`);
    g.addColorStop(0.5, `rgba(28, 22, 34, ${Math.max(0.92, bgOpacity)})`);
    g.addColorStop(1, `rgba(18, 16, 26, ${Math.max(0.86, bgOpacity)})`);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = hexToRgba(accent, 0.85 * pulseGlow);
    c.lineWidth = Math.max(1.5, 2 * s);
    c.stroke();
    c.clip();
    drawSheenSweep(c, rx, y, curW, h, now, 5200, 950, 0.14);

    const maxTW = Math.max(30, w - notch * 2 - 24 * s);
    c.textAlign = "center";
    c.textBaseline = "middle";
    const hSize = Math.max(14, Math.min(h * 0.36, 38 * s));
    c.font = `800 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, x + w / 2, y + h * (subline ? 0.38 : 0.51), maxTW, pHead, hSize * 0.7, hSize * 0.75);

    if (subline) {
      // Diamond divider
      const dy = y + h * 0.60;
      c.fillStyle = accent;
      c.fillRect(x + w / 2 - 36 * s, dy, 28 * s, 1.5 * s);
      c.fillRect(x + w / 2 + 8 * s, dy, 28 * s, 1.5 * s);
      c.save();
      c.translate(x + w / 2, dy + 0.75 * s);
      c.rotate(Math.PI / 4);
      c.fillRect(-3 * s, -3 * s, 6 * s, 6 * s);
      c.restore();

      const sSize = Math.max(10, Math.min(h * 0.20, 18 * s));
      c.font = `600 ${sSize}px ${SANS}`;
      c.fillStyle = accent;
      drawMaskedText(c, subline.toUpperCase(), x + w / 2, y + h * 0.79, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 10. VIRAL MARKER HIGHLIGHT TEXT (PRISM / REELS STYLE)
  if (style === "highlight-marker") {
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    const maxTW = Math.max(30, w - 32 * s);
    const hSize = Math.max(18, Math.min(h * 0.44, 54 * s));
    c.font = `900 ${hSize}px ${SANS}`;
    const measuredW = Math.min(maxTW, c.measureText(headline).width);
    const padX = 16 * s;
    const hlW = (measuredW + padX * 2) * pPanel;
    const hlH = hSize * 1.18;
    const hlX = x + (w - (measuredW + padX * 2)) / 2;
    const hlY = y + h * (subline ? 0.38 : 0.50) - hlH / 2;

    // Skewed highlighter marker swipe behind headline
    c.save();
    c.transform(1, 0, -0.14, 1, (hlY + hlH / 2) * 0.14, 0);
    roundRectPath(c, hlX, hlY, Math.max(4, hlW), hlH, 5 * s);
    c.fillStyle = accent;
    c.fill();
    c.restore();

    c.fillStyle = "#09090b";
    drawMaskedText(c, headline, x + w / 2, y + h * (subline ? 0.38 : 0.50), maxTW, pHead, hSize * 0.5, hSize * 0.75);

    if (subline) {
      const sSize = Math.max(11, Math.min(h * 0.22, 24 * s));
      c.font = `700 ${sSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      c.shadowColor = "rgba(0,0,0,0.9)";
      c.shadowBlur = 10 * s;
      drawMaskedText(c, subline, x + w / 2, y + h * 0.76, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 11. SOLID FLIP-BOX HEADLINE (KINETIC BROADCAST)
  if (style === "kinetic-box") {
    c.save();
    const box1H = h * (subline ? 0.58 : 0.86);
    const box2H = h * 0.36;
    const bx = x + 6 * s;
    const bw = Math.max(20, w - 12 * s);

    // Top solid accent box wipes left-to-right
    c.save();
    c.beginPath();
    c.rect(bx, y, bw * pPanel, box1H);
    c.clip();
    roundRectPath(c, bx, y, bw, box1H, 4 * s);
    c.fillStyle = accent;
    c.fill();
    c.textAlign = "left";
    c.textBaseline = "middle";
    const hSize = Math.max(14, Math.min(box1H * 0.56, 44 * s));
    c.font = `900 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline.toUpperCase(), bx + 16 * s, y + box1H / 2 + 1 * s, bw - 32 * s, pHead, hSize * 0.8, hSize * 0.75);
    c.restore();

    // Inverted crisp white/dark subline box drops from under top box
    if (subline) {
      const subY = y + box1H + 3 * s;
      const pSubBox = animMode === "choreographed" ? phase(el, 220, 360, easeOutExpo) : 1;
      c.save();
      c.beginPath();
      c.rect(bx, subY, bw * 0.86 * pSubBox, box2H);
      c.clip();
      roundRectPath(c, bx, subY, bw * 0.86, box2H, 3 * s);
      c.fillStyle = "#fafafa";
      c.fill();
      c.textAlign = "left";
      c.textBaseline = "middle";
      const sSize = Math.max(10, Math.min(box2H * 0.56, 20 * s));
      c.font = `700 ${sSize}px ${SANS}`;
      c.fillStyle = "#09090b";
      drawMaskedText(c, subline, bx + 14 * s, subY + box2H / 2, bw * 0.86 - 28 * s, pSub, sSize * 0.7, sSize * 0.75);
      c.restore();
    }
    c.restore();
    return true;
  }

  // 12. KEYNOTE MINIMAL EDITORIAL TITLE
  if (style === "minimal-editorial") {
    c.save();
    c.textAlign = "left";
    c.textBaseline = "middle";
    const padX = 16 * s;
    const maxTW = Math.max(30, w - padX * 2);
    c.shadowColor = "rgba(0,0,0,0.82)";
    c.shadowBlur = 12 * s;

    if (rawBadge) {
      const bSize = Math.max(9.5, Math.min(h * 0.14, 13 * s));
      c.font = `700 ${bSize}px ${SANS}`;
      c.fillStyle = accent;
      drawMaskedText(c, rawBadge.split("").join(" "), x + padX, y + h * 0.22, maxTW, pBadge, bSize, bSize);
    }

    const hSize = Math.max(16, Math.min(h * 0.38, 48 * s));
    c.font = `300 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, x + padX, y + h * 0.52, maxTW, pHead, hSize * 0.8, hSize * 0.78);

    // Thin animated hairline
    c.shadowBlur = 0;
    c.fillStyle = hexToRgba(accent, 0.85);
    c.fillRect(x + padX, y + h * 0.72, Math.min(w * 0.65, 220 * s) * pBar, 1.5 * s);

    if (subline) {
      const sSize = Math.max(10.5, Math.min(h * 0.17, 19 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#d4d4dc";
      c.shadowBlur = 8 * s;
      drawMaskedText(c, subline, x + padX, y + h * 0.86, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 13. PODCAST / TALK TOPIC + LIVE AUDIO WAVEFORM
  if (style === "podcast-topic") {
    const rad = Math.min(10 * s, h * 0.18);
    c.save();
    roundRectPath(c, x, y, Math.max(h, w * pPanel), h, rad);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 5800, 950, 0.11);

    // Animated 9-bar audio waveform on left
    const bars = 9;
    const bw = Math.max(2.5, 3.2 * s);
    const bgap = Math.max(2, 2.8 * s);
    const waveW = bars * (bw + bgap);
    const wx = x + 16 * s;
    const wy = y + h * 0.5;
    const maxBH = Math.min(h * 0.56, 38 * s);
    const t = (now || 0) / 140;
    for (let i = 0; i < bars; i++) {
      const amp = 0.22 + 0.78 * Math.abs(Math.sin(t * (0.9 + (i % 3) * 0.22) + i * 0.85));
      const bh = Math.max(5 * s, amp * maxBH);
      c.fillStyle = i % 2 === 0 ? accent : "#ffffff";
      roundRectPath(c, wx + i * (bw + bgap), wy - bh / 2, bw, bh, bw / 2);
      c.fill();
    }

    const tx = wx + waveW + 16 * s;
    const maxTW = Math.max(30, x + w - tx - 16 * s);
    c.textAlign = "left";
    c.textBaseline = "middle";
    if (rawBadge) {
      const bSize = Math.max(9, Math.min(h * 0.17, 12.5 * s));
      c.font = `800 ${bSize}px ${SANS}`;
      c.fillStyle = accent;
      c.fillText(rawBadge, tx, y + h * 0.24, maxTW);
    }
    const hSize = Math.max(13, Math.min(h * 0.34, 30 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, tx, y + h * (subline ? 0.52 : 0.60), maxTW, pHead, hSize * 0.7, hSize * 0.72);
    if (subline) {
      const sSize = Math.max(10, Math.min(h * 0.19, 16 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#b8b8c8";
      drawMaskedText(c, subline, tx, y + h * 0.80, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 14. DUAL HOST / GUEST SPLIT PLATE
  if (style === "dual-credit") {
    const rad = Math.min(8 * s, h * 0.16);
    c.save();
    c.beginPath();
    c.rect(x, y, w * pPanel, h);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);

    const midX = x + w * 0.5;
    c.fillStyle = accent;
    c.fillRect(midX - 1.5 * s, y + 10 * s, 3 * s, Math.max(4, (h - 20 * s) * pBar));

    c.textAlign = "right";
    c.textBaseline = "middle";
    const hSize = Math.max(13, Math.min(h * 0.38, 32 * s));
    c.font = `800 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, midX - 18 * s, y + h * 0.50, Math.max(20, w * 0.45 - 18 * s), pHead, hSize * 0.7, hSize * 0.75);

    c.textAlign = "left";
    const sSize = Math.max(11, Math.min(h * 0.30, 24 * s));
    c.font = `600 ${sSize}px ${SANS}`;
    c.fillStyle = accent;
    drawMaskedText(c, subline || rawBadge || "LIVE GUEST", midX + 18 * s, y + h * 0.50, Math.max(20, w * 0.45 - 18 * s), pSub, sSize * 0.7, sSize * 0.75);
    c.restore();
    return true;
  }

  // 15. CYBERPUNK NEON SCANNER FRAME
  if (style === "neon-cyber") {
    const cut = Math.min(18 * s, h * 0.28);
    c.save();
    c.globalAlpha *= clamp01(pPanel * 1.4);
    c.beginPath();
    c.moveTo(x + cut, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h - cut);
    c.lineTo(x + w - cut, y + h);
    c.lineTo(x, y + h);
    c.lineTo(x, y + cut);
    c.closePath();

    c.fillStyle = `rgba(6, 10, 18, ${Math.max(0.84, bgOpacity)})`;
    c.fill();
    c.shadowColor = hexToRgba(accent, 0.85);
    c.shadowBlur = 14 * s * pulseGlow;
    c.strokeStyle = accent;
    c.lineWidth = Math.max(1.8, 2.2 * s);
    c.stroke();
    c.shadowBlur = 0;

    c.clip();
    // Moving horizontal cyber scanline
    const scanY = y + (((now || 0) % 2600) / 2600) * h;
    c.fillStyle = hexToRgba(accent, 0.16);
    c.fillRect(x, scanY, w, 3 * s);

    // Subtle cyber grid dots
    const padL = 22 * s;
    const maxTW = Math.max(30, w - padL * 2);
    c.textAlign = "left";
    c.textBaseline = "middle";
    if (rawBadge) {
      c.font = `800 ${Math.max(9.5, Math.min(h * 0.18, 13 * s))}px ${MONO}`;
      c.fillStyle = accent;
      c.fillText(`// ${rawBadge}`, x + padL, y + h * 0.24, maxTW);
    }
    const hSize = Math.max(14, Math.min(h * 0.36, 36 * s));
    c.font = `800 ${hSize}px ${MONO}`;
    c.fillStyle = "#ffffff";
    c.shadowColor = hexToRgba(accent, 0.55);
    c.shadowBlur = 8 * s;
    drawMaskedText(c, headline, x + padL, y + h * (subline ? 0.52 : 0.60), maxTW, pHead, hSize * 0.7, hSize * 0.75);
    c.shadowBlur = 0;
    if (subline) {
      const sSize = Math.max(10, Math.min(h * 0.19, 17 * s));
      c.font = `600 ${sSize}px ${MONO}`;
      c.fillStyle = "#94a3b8";
      drawMaskedText(c, subline, x + padL, y + h * 0.80, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  // 16. ANGLED ESPORTS / SPORTS WING BAR
  if (style === "esports-banner") {
    const slant = Math.min(24 * s, h * 0.35);
    const curW = w * pPanel;
    const rx = x + (w - curW) / 2;
    c.save();
    c.beginPath();
    c.moveTo(rx + slant, y);
    c.lineTo(rx + curW, y);
    c.lineTo(rx + curW - slant, y + h);
    c.lineTo(rx, y + h);
    c.closePath();

    const g = c.createLinearGradient(rx, y, rx + curW, y);
    g.addColorStop(0, accent);
    g.addColorStop(0.18, `rgba(14, 14, 22, ${Math.max(0.92, bgOpacity)})`);
    g.addColorStop(0.82, `rgba(14, 14, 22, ${Math.max(0.92, bgOpacity)})`);
    g.addColorStop(1, accent);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.22)";
    c.lineWidth = Math.max(1.2, 1.5 * s);
    c.stroke();
    c.clip();
    drawSheenSweep(c, rx, y, curW, h, now, 4200, 800, 0.16);

    const maxTW = Math.max(30, w - slant * 2 - 36 * s);
    c.textAlign = "center";
    c.textBaseline = "middle";
    const hSize = Math.max(15, Math.min(h * 0.40, 40 * s));
    c.font = `italic 900 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline.toUpperCase(), x + w / 2, y + h * (subline ? 0.39 : 0.52), maxTW, pHead, hSize * 0.7, hSize * 0.75);
    if (subline) {
      const sSize = Math.max(10, Math.min(h * 0.21, 18 * s));
      c.font = `700 ${sSize}px ${SANS}`;
      c.fillStyle = accent;
      drawMaskedText(c, subline.toUpperCase(), x + w / 2, y + h * 0.74, maxTW, pSub, sSize * 0.7, sSize * 0.7);
    }
    c.restore();
    return true;
  }

  return false;
}

export function renderExtraClockStyle(style, ctx, x, y, w, h, s, p) {
  const {
    src, now, state, accent, textColor, bgOpacity, customLabel, showSeconds, showDate, use24h,
    hhStr, mmStr, ssStr, ampm, smoothSec, colonAlpha, dateCompact, weekdayShort, monthShort, dayNum,
    idleMode, SANS, MONO,
    clamp01, easeOutCubic, roundRectPath, hexToRgba, drawSheenSweep, fillGlassPanel, drawTabularDigits,
    getFlipSlot, drawFlipCard
  } = p;

  const c = ctx;

  // 1. PRISM ROLLING ODOMETER DIGIT COUNTER
  if (style === "odometer-roll") {
    const rad = Math.min(12 * s, h * 0.18);
    c.save();
    roundRectPath(c, x, y, w, h, rad);
    c.clip();
    if (bgOpacity > 0.01) {
      fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
      if (idleMode === "sheen") drawSheenSweep(c, x, y, w, h, now, 5800, 950, 0.11);
    }

    const timeStr = showSeconds ? `${hhStr}:${mmStr}:${ssStr}` : `${hhStr}:${mmStr}`;
    const hasTop = Boolean(customLabel || showDate);
    const digitsY = y + h * (hasTop ? 0.61 : 0.52);
    const fontSize = Math.max(16, Math.min(h * (hasTop ? 0.44 : 0.58), w * 0.18, 46 * s));
    c.font = `800 ${fontSize}px ${MONO}`;
    const charW = c.measureText("0").width * 1.12;
    const colonW = charW * 0.48;

    let totalW = 0;
    const widths = [...timeStr].map((ch) => {
      const cw = ch === ":" ? colonW : charW;
      totalW += cw;
      return cw;
    });
    const ampmW = !use24h ? fontSize * 0.62 : 0;
    let curX = x + (w - totalW - ampmW) / 2;

    if (hasTop) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `700 ${Math.max(9.5, Math.min(h * 0.17, 13 * s))}px ${SANS}`;
      c.fillStyle = accent;
      c.fillText([customLabel, showDate ? dateCompact : ""].filter(Boolean).join(" · "), x + w / 2, y + h * 0.22, w - 20 * s);
    }

    const slotH = fontSize * 1.18;
    const tNow = now || performance.now();
    c.font = `800 ${fontSize}px ${MONO}`;
    c.textAlign = "center";
    c.textBaseline = "middle";

    for (let i = 0; i < timeStr.length; i++) {
      const ch = timeStr[i];
      const cw = widths[i];
      const cx = curX + cw / 2;
      if (ch === ":") {
        c.fillStyle = hexToRgba(accent, colonAlpha);
        c.fillText(":", cx, digitsY - fontSize * 0.04);
      } else {
        const slot = getOdoSlot(src.id || "odo", i, ch, tNow);
        const prog = slot.changedAt ? easeOutCubic(clamp01((tNow - slot.changedAt) / 340)) : 1;
        c.save();
        roundRectPath(c, curX + 1.5 * s, digitsY - slotH / 2, cw - 3 * s, slotH, 5 * s);
        c.fillStyle = "rgba(255,255,255,0.05)";
        c.fill();
        c.clip();
        c.fillStyle = textColor;
        if (prog < 1) {
          c.globalAlpha = 1 - prog;
          c.fillText(slot.prev, cx, digitsY - prog * slotH);
          c.globalAlpha = prog;
          c.fillText(slot.val, cx, digitsY + (1 - prog) * slotH);
        } else {
          c.fillText(slot.val, cx, digitsY);
        }
        c.restore();
      }
      curX += cw;
    }

    if (!use24h) {
      c.font = `800 ${Math.max(9.5, fontSize * 0.34)}px ${SANS}`;
      c.fillStyle = accent;
      c.textAlign = "left";
      c.fillText(ampm, curX + 4 * s, digitsY + fontSize * 0.08);
    }
    c.restore();
    return true;
  }

  // 2. RETRO BROADCAST LED MATRIX CLOCK
  if (style === "retro-led") {
    const rad = Math.min(8 * s, h * 0.14);
    c.save();
    roundRectPath(c, x, y, w, h, rad);
    c.fillStyle = `rgba(5, 6, 8, ${Math.max(0.92, bgOpacity)})`;
    c.fill();
    c.strokeStyle = hexToRgba(accent, 0.45);
    c.lineWidth = Math.max(1.5, 2 * s);
    c.stroke();
    c.clip();

    // Subtle LED dot-matrix scanlines
    c.fillStyle = "rgba(255,255,255,0.025)";
    for (let gy = y + 4 * s; gy < y + h; gy += 5 * s) {
      c.fillRect(x, gy, w, 1);
    }

    const timeStr = showSeconds ? `${hhStr}:${mmStr}:${ssStr}` : `${hhStr}:${mmStr}`;
    const tSize = Math.max(18, Math.min(h * 0.56, w * 0.19, 50 * s));
    c.font = `800 ${tSize}px ${MONO}`;
    c.textAlign = "center";
    c.textBaseline = "middle";

    // Dim ghost "88:88:88" LED backdrop
    c.fillStyle = hexToRgba(accent, 0.11);
    drawTabularDigits(c, showSeconds ? "88:88:88" : "88:88", x + w / 2, y + h * 0.50, tSize, "center");

    // Glowing active LED digits
    c.shadowColor = hexToRgba(accent, 0.9);
    c.shadowBlur = 14 * s;
    c.fillStyle = accent;
    drawTabularDigits(c, timeStr, x + w / 2, y + h * 0.50, tSize, "center");
    c.shadowBlur = 0;

    if (showDate || customLabel) {
      c.font = `700 ${Math.max(9, Math.min(h * 0.15, 12 * s))}px ${MONO}`;
      c.fillStyle = hexToRgba(accent, 0.72);
      c.fillText([customLabel, !use24h ? ampm : "", showDate ? dateCompact : ""].filter(Boolean).join("  ·  "), x + w / 2, y + h * 0.85, w - 16 * s);
    }
    c.restore();
    return true;
  }

  // 3. SCI-FI ORBITAL HUD CLOCK
  if (style === "cyber-hud") {
    const size = Math.min(w, h);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = size * 0.45;
    const tSec = (now || 0) / 1000;

    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = `rgba(6, 10, 18, ${Math.max(0.75, bgOpacity)})`;
    c.fill();

    // Outer rotating dashed telemetry ring
    c.save();
    c.translate(cx, cy);
    c.rotate(tSec * 0.35);
    c.strokeStyle = hexToRgba(accent, 0.42);
    c.lineWidth = Math.max(1.5, r * 0.035);
    c.setLineDash([r * 0.24, r * 0.12]);
    c.beginPath();
    c.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    c.stroke();
    c.restore();

    // Counter-rotating inner arc
    c.save();
    c.translate(cx, cy);
    c.rotate(-tSec * 0.65);
    c.strokeStyle = hexToRgba(accent, 0.85);
    c.lineWidth = Math.max(2, r * 0.05);
    c.beginPath();
    c.arc(0, 0, r * 0.78, 0, Math.PI * 0.75);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, r * 0.78, Math.PI, Math.PI * 1.45);
    c.stroke();
    c.restore();

    // Smooth seconds sweep arc
    c.beginPath();
    c.arc(cx, cy, r * 0.85, -Math.PI / 2, -Math.PI / 2 + (smoothSec / 60) * Math.PI * 2);
    c.strokeStyle = "#ffffff";
    c.lineWidth = Math.max(1.2, r * 0.022);
    c.stroke();

    c.textAlign = "center";
    c.textBaseline = "middle";
    const tSize = Math.max(13, r * 0.38);
    c.font = `800 ${tSize}px ${MONO}`;
    c.fillStyle = textColor;
    drawTabularDigits(c, `${hhStr}:${mmStr}`, cx, cy - r * 0.04, tSize, "center");

    if (showSeconds) {
      c.font = `700 ${Math.max(9, r * 0.17)}px ${MONO}`;
      c.fillStyle = accent;
      c.fillText(`${ssStr}s${!use24h ? ` ${ampm}` : ""}`, cx, cy + r * 0.28);
    }
    if (customLabel) {
      c.font = `700 ${Math.max(8, r * 0.13)}px ${MONO}`;
      c.fillStyle = "rgba(255,255,255,0.65)";
      c.fillText(customLabel, cx, cy - r * 0.36, r * 1.1);
    }
    c.restore();
    return true;
  }

  // 4. WORLD DUAL TIMEZONE STUDIO BAR (LOCAL + UTC)
  if (style === "dual-timezone") {
    const rad = Math.min(10 * s, h * 0.18);
    const d = new Date();
    const uHr = d.getUTCHours();
    const uAmpm = uHr >= 12 ? "PM" : "AM";
    const uH = String(use24h ? uHr : (uHr % 12 || 12)).padStart(2, "0");
    const uM = String(d.getUTCMinutes()).padStart(2, "0");

    c.save();
    roundRectPath(c, x, y, w, h, rad);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    if (idleMode === "sheen") drawSheenSweep(c, x, y, w, h, now, 6200, 950, 0.10);

    const mid = x + w / 2;
    c.fillStyle = "rgba(255,255,255,0.14)";
    c.fillRect(mid, y + 10 * s, 1.2 * s, Math.max(4, h - 20 * s));

    const drawZone = (zx, zw, label, hh, mm, ap, isPrimary) => {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `800 ${Math.max(9, Math.min(h * 0.18, 12.5 * s))}px ${SANS}`;
      c.fillStyle = isPrimary ? accent : "#94a3b8";
      c.fillText(label, zx + zw / 2, y + h * 0.26, zw - 12 * s);

      const tSize = Math.max(14, Math.min(h * 0.42, zw * 0.26, 34 * s));
      c.font = `700 ${tSize}px ${MONO}`;
      c.fillStyle = isPrimary ? textColor : "#d4d4df";
      const str = `${hh}:${mm}${!use24h ? ` ${ap}` : ""}`;
      drawTabularDigits(c, str, zx + zw / 2, y + h * 0.65, tSize, "center");
    };

    drawZone(x, w / 2, customLabel || "LOCAL", hhStr, mmStr, ampm, true);
    drawZone(mid, w / 2, "UTC / GMT", uH, uM, uAmpm, false);
    c.restore();
    return true;
  }

  // 5. PRISM COMPACT CORNER PILL CLOCK
  if (style === "minimal-pill-clock") {
    const rad = h / 2;
    c.save();
    roundRectPath(c, x, y, w, h, rad);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    c.strokeStyle = hexToRgba(accent, 0.45);
    c.lineWidth = Math.max(1.2, 1.5 * s);
    roundRectPath(c, x, y, w, h, rad);
    c.stroke();

    const pulse = 0.45 + 0.55 * Math.sin((now || 0) / 420);
    c.fillStyle = hexToRgba(accent, pulse);
    c.beginPath();
    c.arc(x + h * 0.42, y + h * 0.5, Math.max(3, h * 0.12), 0, Math.PI * 2);
    c.fill();

    const tSize = Math.max(12, Math.min(h * 0.46, w * 0.18, 28 * s));
    c.font = `700 ${tSize}px ${MONO}`;
    c.fillStyle = textColor;
    c.textAlign = "left";
    c.textBaseline = "middle";
    const timeStr = showSeconds ? `${hhStr}:${mmStr}:${ssStr}` : `${hhStr}:${mmStr}`;
    const tx = x + h * 0.72;
    const tw = drawTabularDigits(c, timeStr, tx, y + h * 0.52, tSize, "left");

    const tail = [!use24h ? ampm : "", showDate ? `${weekdayShort} ${dayNum}` : customLabel].filter(Boolean).join(" · ");
    if (tail && tx + tw + 18 * s < x + w) {
      c.font = `700 ${Math.max(9.5, tSize * 0.48)}px ${SANS}`;
      c.fillStyle = accent;
      c.fillText(tail, tx + tw + 8 * s, y + h * 0.53, Math.max(12, x + w - (tx + tw + 16 * s)));
    }
    c.restore();
    return true;
  }

  // 6. SERVICE COUNTDOWN RING (synced with B5 Stream Countdown Timer!)
  if (style === "countdown-ring") {
    const total = Math.max(1, Number(state?.countdownSeconds || 300));
    const rem = Math.max(0, Number(state?.countdownRemaining ?? total));
    const prog = clamp01(rem / total);
    const urgent = rem <= 60 && rem > 0;
    const ringColor = urgent ? "#ef4444" : accent;
    const cm = String(Math.floor(rem / 60)).padStart(2, "0");
    const cs = String(rem % 60).padStart(2, "0");

    const size = Math.min(w, h);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = size * 0.45;
    const strokeW = Math.max(3.5, r * 0.085);

    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = `rgba(8, 8, 13, ${Math.max(0.74, bgOpacity)})`;
    c.fill();

    c.beginPath();
    c.arc(cx, cy, r - strokeW, 0, Math.PI * 2);
    c.strokeStyle = "rgba(255,255,255,0.10)";
    c.lineWidth = strokeW;
    c.stroke();

    c.beginPath();
    c.arc(cx, cy, r - strokeW, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    c.strokeStyle = ringColor;
    c.lineCap = "round";
    c.shadowColor = hexToRgba(ringColor, 0.8);
    c.shadowBlur = 12 * s;
    c.stroke();
    c.shadowBlur = 0;

    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${Math.max(8.5, r * 0.14)}px ${SANS}`;
    c.fillStyle = ringColor;
    c.fillText(customLabel || "STARTING IN", cx, cy - r * 0.34, r * 1.25);

    const tSize = Math.max(14, r * 0.46);
    c.font = `800 ${tSize}px ${MONO}`;
    c.fillStyle = textColor;
    drawTabularDigits(c, `${cm}:${cs}`, cx, cy + r * 0.06, tSize, "center");

    c.font = `600 ${Math.max(8.5, r * 0.14)}px ${SANS}`;
    c.fillStyle = "#a1a1aa";
    c.fillText(state?.countdownRunning ? "LIVE COUNTDOWN" : "READY", cx, cy + r * 0.42, r * 1.25);
    c.restore();
    return true;
  }

  // 7. SPLIT-FLAP COUNTDOWN TIMER
  if (style === "countdown-flip") {
    const total = Math.max(1, Number(state?.countdownSeconds || 300));
    const rem = Math.max(0, Number(state?.countdownRemaining ?? total));
    const cm = String(Math.floor(rem / 60)).padStart(2, "0");
    const cs = String(rem % 60).padStart(2, "0");
    const ringColor = rem <= 60 && rem > 0 ? "#ef4444" : accent;

    if (bgOpacity > 0.02) {
      fillGlassPanel(c, x, y, w, h, 12 * s, bgOpacity * 0.80, ringColor);
    }
    const padX = Math.max(10 * s, w * 0.06);
    const padY = Math.max(8 * s, h * 0.10);
    const headerH = Math.max(16 * s, h * 0.22);
    const cardsH = Math.max(24, h - padY * 2 - headerH);
    const colonGap = Math.max(10 * s, w * 0.05);
    const cardW = (w - padX * 2 - colonGap) / 2;
    const cardY = y + padY + headerH;

    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `800 ${Math.max(9.5, Math.min(headerH * 0.62, 13 * s))}px ${SANS}`;
    c.fillStyle = ringColor;
    c.fillText(customLabel || "SERVICE COUNTDOWN", x + w / 2, y + padY + headerH * 0.42, w - padX * 2);

    const tNow = now || performance.now();
    const pairs = [cm, cs];
    pairs.forEach((val, idx) => {
      const cx = x + padX + idx * (cardW + colonGap);
      const slot = getFlipSlot(`${src.id || "cdflip"}:cd`, idx, val, tNow);
      drawFlipCard(c, cx, cardY, cardW, cardsH, s, slot, tNow, ringColor);
      if (idx === 0) {
        const dotX = cx + cardW + colonGap / 2;
        c.fillStyle = hexToRgba(ringColor, colonAlpha);
        const dr = Math.max(2.2, Math.min(4 * s, cardsH * 0.06));
        c.beginPath();
        c.arc(dotX, cardY + cardsH * 0.36, dr, 0, Math.PI * 2);
        c.arc(dotX, cardY + cardsH * 0.64, dr, 0, Math.PI * 2);
        c.fill();
      }
    });
    return true;
  }

  return false;
}
