// Broadcast-Grade Motion Graphics, Animated Text Templates, Overlays & Clock/Date Widgets for B5 Stream.
// Multi-phase choreographed reveals, masked typography, split-flap flip clocks, Swiss analog studio dials,
// and crisp tabular numerals — tuned for both 16:9 landscape and 9:16 vertical canvases at any resolution.

import {
  EXTRA_TEXT_TEMPLATES,
  EXTRA_CLOCK_STYLES,
  renderExtraTextTemplate,
  renderExtraClockStyle,
  pruneOdoTrackers
} from "./motion-pack.js";

export const SANS = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', 'Segoe UI', sans-serif";
export const MONO = "'SF Mono', ui-monospace, 'JetBrains Mono', Menlo, monospace";
export const SERIF = "Georgia, 'New York', 'Times New Roman', serif";

export const ENTRANCE_ANIMS = {
  choreographed:  { label: "Broadcast Choreographed" },
  "slide-left":   { label: "Slide In Left" },
  "slide-right":  { label: "Slide In Right" },
  "slide-up":     { label: "Editorial Rise Up" },
  "slide-down":   { label: "Curtain Drop Down" },
  wipe:           { label: "Accent Curtain Wipe" },
  "split-curtain":{ label: "Center Split Curtain" },
  pop:            { label: "Spring Pop" },
  "bounce-in":    { label: "Elastic Bounce In" },
  "rubber-band":  { label: "Squash & Stretch Pop" },
  zoom:           { label: "Cinematic Zoom Settle" },
  "flip-x":       { label: "3D Horizontal Flip" },
  "flip-y":       { label: "3D Vertical Door Flip" },
  "skew-whip":    { label: "Sports Whip-Pan Slam" },
  "glitch-in":    { label: "Cyber RGB Glitch In" },
  "blur-focus":   { label: "Optical Focus Reveal" },
  "letter-cascade":{ label: "Staggered Cascade" },
  typewriter:     { label: "Typewriter Reveal" },
  fade:           { label: "Smooth Dissolve" },
  none:           { label: "Instant (None)" }
};

export const IDLE_ANIMS = {
  sheen:           { label: "Broadcast Light Sheen" },
  shimmer:         { label: "Fast Gold Glimmer" },
  float:           { label: "Gentle Float" },
  breathe:         { label: "Smooth Breathe" },
  wave:            { label: "Subtle Pendulum Sway" },
  pulse:           { label: "Soft Accent Pulse" },
  heartbeat:       { label: "Heartbeat Double-Pulse" },
  "rainbow-border":{ label: "Prism RGB Glow Shift" },
  "glitch-idle":   { label: "Periodic Cyber Glitch" },
  none:            { label: "Static After Entrance" }
};

export const TEXT_TEMPLATES = {
  "lower-third":    { label: "Broadcast Lower-Third",     accent: "#ef4444", cat: "broadcast" },
  "church-speaker": { label: "Speaker / Guest Nameplate", accent: "#f59e0b", cat: "church" },
  "kinetic-split":  { label: "Kinetic Split-Line Title",  accent: "#3b82f6", cat: "kinetic" },
  "social-pill":    { label: "Social Handle / CTA Pill",  accent: "#38bdf8", cat: "social" },
  "breaking-banner":{ label: "Announcement / News Bar",   accent: "#ef4444", cat: "broadcast" },
  "glass-title":    { label: "Cinematic Center Slate",    accent: "#e4e4e7", cat: "broadcast" },
  "quote-card":     { label: "Scripture / Quote Card",    accent: "#f59e0b", cat: "church" },
  "worship-lyrics": { label: "Worship / Subtitle Band",   accent: "#f59e0b", cat: "church" },
  "live-bug":       { label: "Corner Live / Topic Bug",   accent: "#ef4444", cat: "broadcast" },
  "caption-pill":   { label: "Dynamic Caption Pill",      accent: "#22c55e", cat: "kinetic" },
  ...EXTRA_TEXT_TEMPLATES
};

export const CLOCK_STYLES = {
  "flip-clock":    { label: "Animated Split-Flap Flip Clock", cat: "clock" },
  "studio-digital":{ label: "Broadcast Digital Studio Clock", cat: "clock" },
  "analog-studio": { label: "Swiss Broadcast Analog Clock",   cat: "clock" },
  "date-bar":      { label: "Editorial Calendar Date + Time", cat: "clock" },
  "minimal-hud":   { label: "Minimal Clean Typography",       cat: "clock" },
  "neon-ring":     { label: "Circular Seconds Ring Clock",    cat: "clock" },
  "stopwatch":     { label: "On-Air / Service Stopwatch",     cat: "timer" },
  ...EXTRA_CLOCK_STYLES
};

// ==================== EASING & CHOREOGRAPHY MATH ====================
export const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
export const easeOutQuint = (t) => 1 - Math.pow(1 - clamp01(t), 5);
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOutQuart = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};
export const easeOutBack = (t, s = 1.45) => {
  const x = clamp01(t) - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
};

export function phase(elapsedMs, delayMs, durMs, ease = easeOutQuint) {
  if (durMs <= 0) return elapsedMs >= delayMs ? 1 : 0;
  return ease(clamp01((elapsedMs - delayMs) / durMs));
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function hexToRgba(hex, alpha = 1) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || "#ef4444").trim());
  const r = m ? parseInt(m[1], 16) : 239;
  const g = m ? parseInt(m[2], 16) : 68;
  const b = m ? parseInt(m[3], 16) : 68;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Draw a soft diagonal specular glass sheen across a clipped panel shape
function drawSheenSweep(ctx, x, y, w, h, now, periodMs = 5600, sweepDurMs = 950, intensity = 0.14) {
  if (!now || w <= 0 || h <= 0) return;
  const cycle = now % periodMs;
  if (cycle > sweepDurMs) return;
  const p = easeInOutQuart(cycle / sweepDurMs);
  const bandW = Math.max(40, w * 0.28);
  const sx = x - bandW + (w + bandW * 2.2) * p;
  ctx.save();
  const g = ctx.createLinearGradient(sx - bandW * 0.5, y, sx + bandW * 0.5, y + h);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.5, `rgba(255,255,255,${intensity})`);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

// Draw crisp obsidian glass surface with top hairline highlight & depth gradient
function fillGlassPanel(ctx, x, y, w, h, radius, opacity = 0.88, accent = null) {
  roundRectPath(ctx, x, y, w, h, radius);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, `rgba(18, 18, 25, ${Math.min(0.98, opacity + 0.05)})`);
  bg.addColorStop(1, `rgba(7, 7, 11, ${opacity})`);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.13)";
  ctx.lineWidth = Math.max(1, radius * 0.12);
  ctx.stroke();

  // Crisp top specular edge highlight
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  const topLine = ctx.createLinearGradient(x, y, x + w, y);
  topLine.addColorStop(0, accent ? hexToRgba(accent, 0.55) : "rgba(255,255,255,0.22)");
  topLine.addColorStop(0.5, "rgba(255,255,255,0.18)");
  topLine.addColorStop(1, "rgba(255,255,255,0.03)");
  ctx.fillStyle = topLine;
  ctx.fillRect(x, y, w, Math.max(1, radius * 0.14));
  ctx.restore();
}

// Draw text inside an editorial reveal mask (rises cleanly from baseline)
function drawMaskedText(ctx, text, tx, ty, maxW, progress, slidePx, clipPadY) {
  if (progress <= 0.005 || !text) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx - (ctx.textAlign === "center" ? maxW / 2 : ctx.textAlign === "right" ? maxW : 0) - 8, ty - clipPadY, maxW + 16, clipPadY * 2);
  ctx.clip();
  ctx.globalAlpha *= clamp01(progress * 1.35);
  ctx.fillText(text, tx, ty + (1 - progress) * slidePx, maxW);
  ctx.restore();
}

function wrapLines(ctx, text, maxW, maxLines = 4) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i + 1).join(" ");
        cur = rest ? `${cur} ${rest}` : cur;
        break;
      }
    }
  }
  lines.push(cur);
  return lines;
}

// Draw tabular digits with fixed character slot width so clocks/timers NEVER jitter horizontally
function drawTabularDigits(ctx, text, cx, cy, fontSize, align = "center") {
  const str = String(text);
  const digitW = ctx.measureText("0").width * 1.04;
  const punctW = digitW * 0.48;
  const spaceW = digitW * 0.52;
  const widths = [];
  let totalW = 0;
  for (const ch of str) {
    const cw = /[0-9]/.test(ch) ? digitW : ch === ":" || ch === "." ? punctW : ch === " " ? spaceW : ctx.measureText(ch).width * 1.02;
    widths.push(cw);
    totalW += cw;
  }
  let x = align === "left" ? cx : align === "right" ? cx - totalW : cx - totalW / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = "center";
  for (let i = 0; i < str.length; i++) {
    ctx.fillText(str[i], x + widths[i] / 2, cy);
    x += widths[i];
  }
  ctx.textAlign = prevAlign;
  return totalW;
}

// Elastic bounce easing for playful PRISM Live animations
export const easeOutElastic = (t) => {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  return Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};

// Apply universal entrance/idle transforms for all 20 entrance + 10 idle animations
function applyEntranceWrapper(ctx, x, y, w, h, s, elapsed, animMode, idleMode, now, drawInner) {
  const speedDur = 560;
  ctx.save();

  // Continuous Idle Motion Transforms
  if (now > 0) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (idleMode === "float") {
      ctx.translate(0, Math.sin(now / 900) * 3.8 * s);
    } else if (idleMode === "breathe") {
      const sc = 1 + Math.sin(now / 1050) * 0.022;
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);
    } else if (idleMode === "wave") {
      const ang = Math.sin(now / 1200) * 0.018;
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.translate(-cx, -cy);
    } else if (idleMode === "heartbeat") {
      const cycle = (now % 1600) / 1600;
      const b1 = cycle < 0.12 ? Math.sin((cycle / 0.12) * Math.PI) * 0.045 : 0;
      const b2 = cycle >= 0.16 && cycle < 0.28 ? Math.sin(((cycle - 0.16) / 0.12) * Math.PI) * 0.032 : 0;
      const sc = 1 + b1 + b2;
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);
    } else if (idleMode === "glitch-idle") {
      const cycle = now % 3800;
      if (cycle < 110) {
        ctx.translate((Math.sin(now * 0.9) > 0 ? 1 : -1) * 4 * s, 0);
      }
    }
  }

  const finishDraw = (elArg, isTw) => {
    drawInner(ctx, elArg, isTw);
    // Optional post-overlay idle effects (Fast Gold Glimmer / Prism RGB Glow)
    if (now > 0 && elapsed > 400) {
      if (idleMode === "shimmer") {
        drawSheenSweep(ctx, x, y, w, h, now, 2600, 680, 0.20);
      } else if (idleMode === "rainbow-border") {
        const hue = Math.round((now / 20) % 360);
        ctx.save();
        roundRectPath(ctx, x, y, w, h, Math.min(12 * s, h * 0.2));
        ctx.strokeStyle = `hsla(${hue}, 92%, 62%, 0.72)`;
        ctx.lineWidth = Math.max(1.5, 2.2 * s);
        ctx.stroke();
        ctx.restore();
      }
    }
  };

  if (animMode === "none" || animMode === "choreographed" || animMode === "typewriter" || animMode === "letter-cascade") {
    finishDraw(elapsed, animMode === "typewriter");
    ctx.restore();
    return;
  }

  const ease = animMode === "pop" ? easeOutBack
    : animMode === "bounce-in" || animMode === "rubber-band" ? easeOutElastic
    : easeOutExpo;
  const p = phase(elapsed, 0, animMode === "bounce-in" || animMode === "rubber-band" ? 760 : speedDur, ease);
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (animMode === "fade") {
    ctx.globalAlpha *= clamp01(p);
    finishDraw(9999, false);
  } else if (animMode === "slide-left") {
    ctx.beginPath();
    ctx.rect(x - 4, y - 4, w + 8, h + 8);
    ctx.clip();
    ctx.globalAlpha *= clamp01(p * 1.3);
    ctx.translate((1 - p) * -Math.min(w * 0.45, 90 * s), 0);
    finishDraw(9999, false);
  } else if (animMode === "slide-right") {
    ctx.beginPath();
    ctx.rect(x - 4, y - 4, w + 8, h + 8);
    ctx.clip();
    ctx.globalAlpha *= clamp01(p * 1.3);
    ctx.translate((1 - p) * Math.min(w * 0.45, 90 * s), 0);
    finishDraw(9999, false);
  } else if (animMode === "slide-up") {
    ctx.beginPath();
    ctx.rect(x - 4, y - 4, w + 8, h + 8);
    ctx.clip();
    ctx.globalAlpha *= clamp01(p * 1.3);
    ctx.translate(0, (1 - p) * Math.min(h * 0.65, 54 * s));
    finishDraw(9999, false);
  } else if (animMode === "slide-down") {
    ctx.beginPath();
    ctx.rect(x - 4, y - 4, w + 8, h + 8);
    ctx.clip();
    ctx.globalAlpha *= clamp01(p * 1.3);
    ctx.translate(0, (1 - p) * -Math.min(h * 0.65, 54 * s));
    finishDraw(9999, false);
  } else if (animMode === "pop" || animMode === "bounce-in") {
    const sc = 0.68 + 0.32 * p;
    ctx.globalAlpha *= clamp01(elapsed / 160);
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "rubber-band") {
    const sx = 0.72 + 0.28 * p + Math.sin(clamp01(elapsed / 680) * Math.PI * 3) * (1 - clamp01(elapsed / 680)) * 0.14;
    const sy = 0.72 + 0.28 * p - Math.sin(clamp01(elapsed / 680) * Math.PI * 3) * (1 - clamp01(elapsed / 680)) * 0.12;
    ctx.globalAlpha *= clamp01(elapsed / 140);
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "zoom") {
    const sc = 1.16 - 0.16 * p;
    ctx.globalAlpha *= clamp01(p * 1.25);
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "flip-x") {
    const sy = Math.max(0.02, p);
    ctx.globalAlpha *= clamp01(p * 1.5);
    ctx.translate(cx, cy);
    ctx.scale(1, sy);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "flip-y") {
    const sx = Math.max(0.02, p);
    ctx.globalAlpha *= clamp01(p * 1.5);
    ctx.translate(cx, cy);
    ctx.scale(sx, 1);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "skew-whip") {
    const skew = (1 - p) * -0.42;
    ctx.globalAlpha *= clamp01(p * 1.4);
    ctx.translate(cx + (1 - p) * -120 * s, cy);
    ctx.transform(1, 0, skew, 1, 0, 0);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "blur-focus") {
    const sc = 1.07 - 0.07 * p;
    ctx.globalAlpha *= clamp01(p);
    if (p < 0.96) ctx.filter = `blur(${((1 - p) * 7 * s).toFixed(1)}px)`;
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.translate(-cx, -cy);
    finishDraw(9999, false);
  } else if (animMode === "glitch-in") {
    const jitter = (1 - p) * 14 * s * Math.sin(elapsed * 0.25);
    ctx.globalAlpha *= clamp01(p * 1.4);
    if (p < 0.85) {
      ctx.save();
      ctx.globalAlpha *= 0.45;
      ctx.translate(jitter, -1.5 * s);
      drawInner(ctx, 9999, false);
      ctx.restore();
      ctx.translate(-jitter * 0.5, 0);
    }
    finishDraw(9999, false);
  } else if (animMode === "split-curtain") {
    const halfW = (w / 2) * p;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - halfW, y - 4, halfW * 2, h + 8);
    ctx.clip();
    finishDraw(9999, false);
    ctx.restore();
    if (p > 0.02 && p < 0.98) {
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.fillRect(cx - halfW, y, 2.5 * s, h);
      ctx.fillRect(cx + halfW - 2.5 * s, y, 2.5 * s, h);
    }
  } else if (animMode === "wipe") {
    const wipeW = w * p;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y - 4, wipeW, h + 8);
    ctx.clip();
    finishDraw(9999, false);
    ctx.restore();
    if (p > 0.02 && p < 0.98) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(x + wipeW - 2.5 * s, y, 3 * s, h);
    }
  } else {
    finishDraw(elapsed, false);
  }

  ctx.restore();
}

function sliceTypewriter(str, elapsedMs, delayMs, charPerSec = 34) {
  const s = String(str || "");
  if (elapsedMs <= delayMs) return "";
  const count = Math.floor(((elapsedMs - delayMs) / 1000) * charPerSec);
  if (count >= s.length) return s;
  const cursor = Math.floor(elapsedMs / 320) % 2 === 0 ? "▍" : "";
  return s.slice(0, Math.max(0, count)) + cursor;
}

// ==================== 10 BROADCAST ANIMATED TEXT TEMPLATES ====================
export function renderTextTemplate(ctx, x, y, w, h, s, src, now, animStartAt) {
  const style = src.templateStyle || "lower-third";
  const rawHeadline = String(src.headline ?? "Pastor David Mensah");
  const rawSubline = String(src.subline ?? "Sunday Worship Service · Grace Sanctuary");
  const rawBadge = String(src.badge ?? "SPEAKER").toUpperCase();
  const accent = src.accentColor || TEXT_TEMPLATES[style]?.accent || "#ef4444";
  const animMode = src.animate === false ? "none" : (src.animIn || "choreographed");
  const idleMode = src.idleAnim || "sheen";
  const speed = Math.max(0.4, Math.min(2.5, Number(src.animSpeed || 1)));
  const bgOpacity = Number.isFinite(Number(src.bgOpacity)) ? Number(src.bgOpacity) : 0.90;

  const rawElapsed = now > 0 ? Math.max(0, (now - animStartAt) * speed) : 9999;
  const pulseGlow = idleMode === "pulse" ? 0.72 + 0.28 * Math.sin((now || 0) / 520) : 1;

  applyEntranceWrapper(ctx, x, y, w, h, s, rawElapsed, animMode, idleMode, now, (c, el, isTypewriter) => {
    const headline = isTypewriter ? sliceTypewriter(rawHeadline, rawElapsed, 120, 32) : rawHeadline;
    const subline = isTypewriter ? sliceTypewriter(rawSubline, rawElapsed, 120 + rawHeadline.length * 26, 40) : rawSubline;

    // Choreographed phase helpers
    const isChoreo = animMode === "choreographed" || animMode === "letter-cascade";
    const pBar   = isChoreo ? phase(el, 0,   280, easeOutExpo) : 1;
    const pPanel = isChoreo ? phase(el, 90,  380, easeOutExpo) : 1;
    const pBadge = isChoreo ? phase(el, 160, 320, easeOutBack) : 1;
    const pHead  = isChoreo ? phase(el, 200, 400, easeOutQuint) : 1;
    const pSub   = isChoreo ? phase(el, 320, 400, easeOutQuint) : 1;

    // Delegate extended 16 PRISM/Broadcast templates to motion-pack.js
    if (renderExtraTextTemplate(style, c, x, y, w, h, s, {
      headline, subline, rawBadge, accent, bgOpacity, now, el, animMode: isChoreo ? "choreographed" : animMode,
      idleMode, pulseGlow, SANS, MONO, SERIF,
      phase, clamp01, easeOutExpo, easeOutQuint, easeOutBack, easeInOutQuart,
      roundRectPath, hexToRgba, drawSheenSweep, fillGlassPanel, drawMaskedText, wrapLines,
      pBar, pPanel, pBadge, pHead, pSub
    })) {
      return;
    }

    if (style === "church-speaker") {
      // Floating badge pill above dark obsidian slate + animated bottom accent rule
      const badgeH = Math.max(18 * s, h * 0.24);
      const cardY = y + badgeH * 0.62;
      const cardH = Math.max(24, h - badgeH * 0.62);
      const rad = Math.min(10 * s, cardH * 0.16);

      // Panel wipes open from left
      c.save();
      c.beginPath();
      c.rect(x, cardY - 2, w * pPanel, cardH + 4);
      c.clip();
      fillGlassPanel(c, x, cardY, w, cardH, rad, bgOpacity, accent);
      if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, cardY, w, cardH, now);
      // Left accent pillar
      c.fillStyle = accent;
      c.globalAlpha *= pulseGlow;
      c.fillRect(x, cardY, Math.max(4, 5.5 * s), cardH);
      // Subtle bottom progress/accent rule drawing left-to-right
      c.fillStyle = hexToRgba(accent, 0.72);
      c.fillRect(x, cardY + cardH - 2.5 * s, w * phase(el, 240, 520, easeOutExpo), 2.5 * s);
      c.restore();

      // Floating Speaker Badge Pill
      if (rawBadge) {
        c.save();
        c.font = `800 ${Math.max(9.5, badgeH * 0.50)}px ${SANS}`;
        const bw = Math.min(w * 0.55, c.measureText(rawBadge).width + 24 * s);
        const bx = x + 18 * s;
        const by = y;
        const bScale = 0.65 + 0.35 * pBadge;
        c.globalAlpha *= clamp01(pBadge * 1.4);
        c.translate(bx + bw / 2, by + badgeH / 2);
        c.scale(bScale, bScale);
        c.translate(-(bx + bw / 2), -(by + badgeH / 2));
        roundRectPath(c, bx, by, bw, badgeH, badgeH / 2);
        c.fillStyle = accent;
        c.fill();
        c.fillStyle = "#ffffff";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(rawBadge, bx + bw / 2, by + badgeH / 2 + 0.5 * s, Math.max(16, bw - 12 * s));
        c.restore();
      }

      // Masked Headline & Subline
      const padL = 22 * s;
      const maxTW = Math.max(40, w - padL - 20 * s);
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hSize = Math.max(14, Math.min(cardH * 0.42, 42 * s));
      c.font = `700 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      drawMaskedText(c, headline, x + padL, cardY + cardH * (subline ? 0.44 : 0.54), maxTW, pHead, hSize * 0.8, hSize * 0.72);

      if (subline) {
        const sSize = Math.max(10.5, Math.min(cardH * 0.24, 22 * s));
        c.font = `500 ${sSize}px ${SANS}`;
        c.fillStyle = "#c8c8d2";
        drawMaskedText(c, subline, x + padL, cardY + cardH * 0.76, maxTW, pSub, sSize * 0.85, sSize * 0.72);
      }
      return;
    }

    if (style === "kinetic-split") {
      // Modern worship / cinema split-line reveal: center rule draws outward, title rises up, subline drops down
      const pLine = animMode === "choreographed" ? phase(el, 0, 380, easeOutExpo) : 1;
      const midY = y + h * 0.54;
      const lineW = Math.min(w * 0.84, w - 32 * s) * pLine;

      if (bgOpacity > 0.05) {
        c.save();
        c.globalAlpha *= pLine * 0.82;
        fillGlassPanel(c, x, y, w, h, 10 * s, bgOpacity * 0.72, accent);
        if (idleMode === "sheen" && pLine >= 1) drawSheenSweep(c, x, y, w, h, now, 6200, 1000, 0.11);
        c.restore();
      }

      // Horizontal glowing accent rule
      c.save();
      c.fillStyle = accent;
      c.shadowColor = hexToRgba(accent, 0.7);
      c.shadowBlur = 10 * s * pulseGlow;
      c.fillRect(x + (w - lineW) / 2, midY - 1.5 * s, lineW, 3 * s);
      c.restore();

      const maxTW = Math.max(16, w - 40 * s);
      c.textAlign = "center";
      c.textBaseline = "middle";

      // Top headline rises from behind center rule
      const hSize = Math.max(16, Math.min(h * 0.34, 52 * s));
      c.save();
      c.beginPath();
      c.rect(x, y, w, midY - y - 2 * s);
      c.clip();
      c.font = `800 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      c.globalAlpha *= clamp01(pHead * 1.4);
      c.fillText(headline, x + w / 2, midY - h * 0.21 + (1 - pHead) * hSize * 0.95, maxTW);
      c.restore();

      // Bottom subline drops down from behind center rule
      if (subline) {
        const sSize = Math.max(10.5, Math.min(h * 0.18, 22 * s));
        c.save();
        c.beginPath();
        c.rect(x, midY + 2 * s, w, y + h - midY);
        c.clip();
        c.font = `600 ${sSize}px ${SANS}`;
        c.fillStyle = "#d4d4dc";
        c.globalAlpha *= clamp01(pSub * 1.4);
        c.fillText(subline.toUpperCase(), x + w / 2, midY + h * 0.20 - (1 - pSub) * sSize * 1.1, maxTW);
        c.restore();
      }
      return;
    }

    if (style === "social-pill") {
      // Capsule expands smoothly out of the glowing emblem circle!
      const pillMin = Math.min(w, h);
      const rad = pillMin / 2;
      const curW = Math.min(w, pillMin + Math.max(0, w - pillMin) * pPanel);
      c.save();
      roundRectPath(c, x, y, Math.max(pillMin, curW), h, rad);
      const bg = c.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, `rgba(18, 18, 26, ${Math.min(0.98, bgOpacity + 0.05)})`);
      bg.addColorStop(1, `rgba(8, 8, 13, ${bgOpacity})`);
      c.fillStyle = bg;
      c.fill();
      c.strokeStyle = hexToRgba(accent, 0.75 * pulseGlow);
      c.lineWidth = Math.max(1.5, 2.2 * s);
      c.stroke();

      c.clip();
      if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, curW, h, now);

      // Handle & CTA text
      c.textAlign = "left";
      c.textBaseline = "middle";
      const tx = x + h * 0.96;
      const maxTW = Math.max(30, w - h * 1.24);
      const hSize = Math.max(13, Math.min(h * 0.36, 32 * s));
      c.font = `700 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      drawMaskedText(c, headline, tx, y + h * (subline ? 0.39 : 0.51), maxTW, pHead, hSize * 0.7, hSize * 0.7);
      if (subline) {
        const sSize = Math.max(10, Math.min(h * 0.21, 18 * s));
        c.font = `500 ${sSize}px ${SANS}`;
        c.fillStyle = "#b4b4c0";
        drawMaskedText(c, subline, tx, y + h * 0.70, maxTW, pSub, sSize * 0.8, sSize * 0.7);
      }
      c.restore();

      // Emblem Circle pops in on left
      c.save();
      const ecX = x + h * 0.5;
      const ecY = y + h * 0.5;
      const er = h * 0.34 * (0.5 + 0.5 * pBadge);
      c.fillStyle = accent;
      c.shadowColor = hexToRgba(accent, 0.65);
      c.shadowBlur = 12 * s * pulseGlow;
      c.beginPath();
      c.arc(ecX, ecY, Math.max(4, er), 0, Math.PI * 2);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `800 ${Math.max(11, er * 1.05)}px ${SANS}`;
      c.fillText((rawBadge || "@").slice(0, 2), ecX, ecY + 0.5 * s);
      c.restore();
      return;
    }

    if (style === "breaking-banner") {
      // Broadcast News / Announcement Bar with angled vibrant live tag + unfolding dark bar
      const tagW = Math.min(w * 0.30, Math.max(84 * s, 165 * s));
      const slant = Math.min(18 * s, h * 0.28, tagW * 0.22);

      // Unfolding main dark tray
      c.save();
      c.beginPath();
      c.rect(x, y, w * pPanel, h);
      c.clip();
      fillGlassPanel(c, x, y, w, h, 4 * s, Math.max(0.9, bgOpacity), accent);
      // Vibrant top accent hairline
      c.fillStyle = accent;
      c.fillRect(x, y, w, Math.max(2, 2.5 * s));
      if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 5000, 900, 0.12);

      // Text inside tray
      const tx = x + tagW + 20 * s;
      const maxTW = Math.max(40, w - tagW - 34 * s);
      c.textAlign = "left";
      c.textBaseline = "middle";
      const hSize = Math.max(13, Math.min(h * 0.38, 34 * s));
      c.font = `700 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      drawMaskedText(c, headline, tx, y + h * (subline ? 0.39 : 0.52), maxTW, pHead, hSize * 0.75, hSize * 0.72);
      if (subline) {
        const sSize = Math.max(10, Math.min(h * 0.23, 19 * s));
        c.font = `500 ${sSize}px ${SANS}`;
        c.fillStyle = "#c8c8d4";
        drawMaskedText(c, subline, tx, y + h * 0.73, maxTW, pSub, sSize * 0.75, sSize * 0.72);
      }
      c.restore();

      // Angled Badge Block shoots in first
      c.save();
      const bx = x - (1 - pBar) * tagW;
      c.beginPath();
      c.moveTo(bx, y);
      c.lineTo(bx + tagW, y);
      c.lineTo(bx + tagW - slant, y + h);
      c.lineTo(bx, y + h);
      c.closePath();
      const tg = c.createLinearGradient(bx, y, bx, y + h);
      tg.addColorStop(0, accent);
      tg.addColorStop(1, hexToRgba(accent, 0.82));
      c.fillStyle = tg;
      c.fill();

      // Pulsing dot + badge text
      const pulse = 0.55 + 0.45 * Math.sin((now || 0) / 340);
      c.fillStyle = `rgba(255,255,255,${pulse})`;
      c.beginPath();
      c.arc(bx + 16 * s, y + h / 2, 4 * s, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#ffffff";
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.font = `800 ${Math.max(10.5, Math.min(h * 0.30, 22 * s))}px ${SANS}`;
      c.fillText(rawBadge || "LIVE", bx + 26 * s, y + h / 2 + 0.5 * s, Math.max(16, tagW - slant - 32 * s));
      c.restore();
      return;
    }

    if (style === "glass-title") {
      // Cinematic Center Slate with corner brackets, eyebrow badge & glowing divider
      c.save();
      c.globalAlpha *= pPanel;
      const sc = 0.96 + 0.04 * pPanel;
      c.translate(x + w / 2, y + h / 2);
      c.scale(sc, sc);
      c.translate(-(x + w / 2), -(y + h / 2));

      fillGlassPanel(c, x, y, w, h, 12 * s, bgOpacity * 0.88, accent);
      if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 6400, 1100, 0.12);

      // Subtle corner frame ticks
      const m = 12 * s;
      const len = Math.min(16 * s, h * 0.16);
      c.strokeStyle = hexToRgba(accent, 0.55);
      c.lineWidth = Math.max(1.2, 1.8 * s);
      c.beginPath();
      c.moveTo(x + m, y + m + len); c.lineTo(x + m, y + m); c.lineTo(x + m + len, y + m);
      c.moveTo(x + w - m - len, y + m); c.lineTo(x + w - m, y + m); c.lineTo(x + w - m, y + m + len);
      c.moveTo(x + m, y + h - m - len); c.lineTo(x + m, y + h - m); c.lineTo(x + m + len, y + h - m);
      c.moveTo(x + w - m - len, y + h - m); c.lineTo(x + w - m, y + h - m); c.lineTo(x + w - m, y + h - m - len);
      c.stroke();

      c.textAlign = "center";
      c.textBaseline = "middle";
      const maxTW = Math.max(16, w - 48 * s);

      if (rawBadge) {
        const bSize = Math.max(9.5, Math.min(h * 0.12, 14 * s));
        c.font = `700 ${bSize}px ${SANS}`;
        c.fillStyle = accent;
        drawMaskedText(c, rawBadge.split("").join(" "), x + w / 2, y + h * 0.23, maxTW, pBadge, bSize, bSize);
      }

      const hSize = Math.max(16, Math.min(h * 0.30, 48 * s));
      c.font = `700 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      drawMaskedText(c, headline, x + w / 2, y + h * (subline ? 0.49 : 0.54), maxTW, pHead, hSize * 0.85, hSize * 0.72);

      // Center accent rule
      const rw = Math.min(72 * s, w * 0.22) * phase(el, 240, 380, easeOutExpo);
      c.fillStyle = accent;
      c.fillRect(x + (w - rw) / 2, y + h * 0.65, rw, 2.5 * s);

      if (subline) {
        const sSize = Math.max(11, Math.min(h * 0.16, 22 * s));
        c.font = `400 ${sSize}px ${SANS}`;
        c.fillStyle = "#c8c8d4";
        drawMaskedText(c, subline, x + w / 2, y + h * 0.79, maxTW, pSub, sSize * 0.8, sSize * 0.72);
      }
      c.restore();
      return;
    }

    if (style === "quote-card") {
      // Scripture / Quote Card with multi-line word wrapping & staggered line reveals
      c.save();
      c.beginPath();
      c.rect(x, y, w, h * pPanel);
      c.clip();
      fillGlassPanel(c, x, y, w, h, 10 * s, bgOpacity, accent);
      if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 6800, 1100, 0.11);

      // Left vertical accent gradient bar
      const barH = (h - 28 * s) * pBar;
      c.fillStyle = accent;
      roundRectPath(c, x + 16 * s, y + 14 * s, 4 * s, Math.max(4, barH), 2 * s);
      c.fill();

      // Oversized decorative watermark quote mark
      c.fillStyle = hexToRgba(accent, 0.16);
      c.font = `700 ${Math.max(42, h * 0.62)}px ${SERIF}`;
      c.textAlign = "right";
      c.textBaseline = "top";
      c.fillText("”", x + w - 18 * s, y - 6 * s);

      const padL = 34 * s;
      const maxTW = Math.max(60, w - padL - 28 * s);
      const qSize = Math.max(13, Math.min(h * 0.19, 28 * s));
      c.font = `italic 600 ${qSize}px ${SERIF}`;
      const lines = wrapLines(c, `“${headline}”`, maxTW, 3);
      const lineH = qSize * 1.32;
      const blockH = lines.length * lineH;
      let startY = y + (h * (subline ? 0.72 : 0.92) - blockH) / 2 + lineH * 0.55;

      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillStyle = "#fafafa";
      lines.forEach((line, idx) => {
        const lp = animMode === "choreographed" ? phase(el, 180 + idx * 95, 380, easeOutQuint) : 1;
        drawMaskedText(c, line, x + padL, startY + idx * lineH, maxTW, lp, qSize * 0.7, qSize * 0.78);
      });

      if (subline) {
        const aSize = Math.max(10.5, Math.min(h * 0.13, 17 * s));
        c.font = `700 ${aSize}px ${SANS}`;
        c.fillStyle = accent;
        drawMaskedText(c, `— ${subline.toUpperCase()}`, x + padL, y + h - 22 * s, maxTW, pSub, aSize * 0.7, aSize * 0.75);
      }
      c.restore();
      return;
    }

    if (style === "worship-lyrics") {
      // Feathered dark cinema band with crisp centered 2-line worship/subtitle display
      c.save();
      c.globalAlpha *= pPanel;
      const bandGrad = c.createLinearGradient(x, y, x + w, y);
      bandGrad.addColorStop(0, "rgba(4,4,8,0)");
      bandGrad.addColorStop(0.14, `rgba(6,6,10,${bgOpacity * 0.86})`);
      bandGrad.addColorStop(0.86, `rgba(6,6,10,${bgOpacity * 0.86})`);
      bandGrad.addColorStop(1, "rgba(4,4,8,0)");
      c.fillStyle = bandGrad;
      c.fillRect(x, y, w, h);

      // Thin top & bottom feathered gold/accent rules
      const ruleGrad = c.createLinearGradient(x, y, x + w, y);
      ruleGrad.addColorStop(0, "rgba(255,255,255,0)");
      ruleGrad.addColorStop(0.5, hexToRgba(accent, 0.65));
      ruleGrad.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = ruleGrad;
      const rw = w * pBar;
      c.fillRect(x + (w - rw) / 2, y, rw, 1.5 * s);
      c.fillRect(x + (w - rw) / 2, y + h - 1.5 * s, rw, 1.5 * s);

      c.textAlign = "center";
      c.textBaseline = "middle";
      const maxTW = w * 0.84;
      const hSize = Math.max(15, Math.min(h * 0.34, 38 * s));
      c.font = `600 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      c.shadowColor = "rgba(0,0,0,0.85)";
      c.shadowBlur = 10 * s;
      drawMaskedText(c, headline, x + w / 2, y + h * (subline ? 0.38 : 0.50), maxTW, pHead, hSize * 0.65, hSize * 0.72);
      if (subline) {
        const sSize = Math.max(12, Math.min(h * 0.25, 26 * s));
        c.font = `500 ${sSize}px ${SANS}`;
        c.fillStyle = "#e4e4ec";
        drawMaskedText(c, subline, x + w / 2, y + h * 0.72, maxTW, pSub, sSize * 0.65, sSize * 0.72);
      }
      c.restore();
      return;
    }

    if (style === "live-bug") {
      // Corner Live / Topic Bug with dual-ring radar pulse
      const rad = Math.min(8 * s, h * 0.22);
      c.save();
      c.beginPath();
      c.rect(x, y, w * pPanel, h);
      c.clip();
      fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
      if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now, 5200, 850, 0.13);

      // Dual-ring radar pulse dot
      const dotX = x + 20 * s;
      const dotY = y + h / 2;
      const ringP = ((now || 0) % 1600) / 1600;
      c.strokeStyle = hexToRgba(accent, (1 - ringP) * 0.75);
      c.lineWidth = Math.max(1.2, 1.8 * s);
      c.beginPath();
      c.arc(dotX, dotY, (4.5 + ringP * 8.5) * s, 0, Math.PI * 2);
      c.stroke();

      c.fillStyle = accent;
      c.beginPath();
      c.arc(dotX, dotY, 4.8 * s, 0, Math.PI * 2);
      c.fill();

      // Badge + divider + headline
      c.textAlign = "left";
      c.textBaseline = "middle";
      let curX = dotX + 13 * s;
      if (rawBadge) {
        const bSize = Math.max(10, Math.min(h * 0.34, 15 * s));
        c.font = `800 ${bSize}px ${SANS}`;
        c.fillStyle = accent;
        c.fillText(rawBadge, curX, dotY + 0.5 * s);
        curX += c.measureText(rawBadge).width + 10 * s;
        c.fillStyle = "rgba(255,255,255,0.18)";
        c.fillRect(curX, y + h * 0.24, 1.2 * s, h * 0.52);
        curX += 11 * s;
      }
      const hSize = Math.max(11, Math.min(h * 0.38, 19 * s));
      c.font = `600 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      drawMaskedText(c, headline, curX, dotY + 0.5 * s, Math.max(30, x + w - curX - 14 * s), pHead, hSize * 0.7, hSize * 0.7);
      c.restore();
      return;
    }

    if (style === "caption-pill") {
      // Dynamic rounded caption pill with accent top glow
      const rad = Math.min(h / 2, 12 * s);
      c.save();
      const sc = 0.90 + 0.10 * pBadge;
      c.globalAlpha *= clamp01(pPanel * 1.4);
      c.translate(x + w / 2, y + h / 2);
      c.scale(sc, sc);
      c.translate(-(x + w / 2), -(y + h / 2));
      fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
      c.strokeStyle = hexToRgba(accent, 0.45 * pulseGlow);
      c.lineWidth = Math.max(1.2, 1.5 * s);
      roundRectPath(c, x, y, w, h, rad);
      c.stroke();
      c.textAlign = "center";
      c.textBaseline = "middle";
      const hSize = Math.max(13, Math.min(h * 0.44, 30 * s));
      c.font = `600 ${hSize}px ${SANS}`;
      c.fillStyle = "#ffffff";
      drawMaskedText(c, headline, x + w / 2, y + h / 2, Math.max(16, w - 32 * s), pHead, hSize * 0.6, hSize * 0.7);
      c.restore();
      return;
    }

    // Default: Broadcast Lower-Third (multi-phase pillar shoot -> panel unfold -> masked title & subline -> sheen)
    const rad = Math.min(8 * s, h * 0.14);
    const barW = Math.max(4.5, 6 * s);

    // Phase 2: Panel unfolds rightward behind accent pillar
    c.save();
    c.beginPath();
    c.rect(x, y - 2, w * pPanel, h + 4);
    c.clip();
    fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
    if (idleMode === "sheen" && pPanel >= 1) drawSheenSweep(c, x, y, w, h, now);

    // Subtle secondary accent band behind headline
    const padL = barW + 18 * s;
    const maxTW = Math.max(40, w - padL - 20 * s);
    c.textAlign = "left";
    c.textBaseline = "middle";

    const hSize = Math.max(14, Math.min(h * 0.39, 40 * s));
    c.font = `700 ${hSize}px ${SANS}`;
    c.fillStyle = "#ffffff";
    drawMaskedText(c, headline, x + padL, y + h * (subline ? 0.39 : 0.51), maxTW, pHead, hSize * 0.85, hSize * 0.72);

    if (subline) {
      const sSize = Math.max(10.5, Math.min(h * 0.23, 21 * s));
      c.font = `500 ${sSize}px ${SANS}`;
      c.fillStyle = "#c8c8d4";
      drawMaskedText(c, subline, x + padL, y + h * 0.74, maxTW, pSub, sSize * 0.85, sSize * 0.72);
    }
    c.restore();

    // Phase 1: Vertical glowing accent pillar shoots vertically from center
    const curBarH = h * pBar;
    c.save();
    c.fillStyle = accent;
    c.shadowColor = hexToRgba(accent, 0.65);
    c.shadowBlur = 10 * s * pulseGlow;
    roundRectPath(c, x, y + (h - curBarH) / 2, barW, Math.max(2, curBarH), 2 * s);
    c.fill();
    c.restore();
  });
}

// ==================== 7 BROADCAST CLOCK & DATE WIDGETS ====================
// Tracks last displayed flip digits per source so split-flap flip clocks animate smoothly on tick!
const flipTrackers = new Map(); // sourceId -> { slots: [{ val, prev, changedAt }] }

export function pruneFlipTrackers(activeIds) {
  if (!activeIds) return;
  for (const key of flipTrackers.keys()) {
    if (!activeIds.has(key)) flipTrackers.delete(key);
  }
  pruneOdoTrackers(activeIds);
}

// Per-day cached date formatters (avoids 3x ICU Intl.DateTimeFormat allocation every animation frame!)
const fmtWeekdayShort = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const fmtWeekdayLong = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const fmtMonthShort = new Intl.DateTimeFormat(undefined, { month: "short" });
let cachedDayKey = -1;
let cachedDateParts = null;

function getCachedDateParts(d) {
  const dayKey = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  if (dayKey !== cachedDayKey || !cachedDateParts) {
    cachedDayKey = dayKey;
    const weekdayShort = fmtWeekdayShort.format(d).toUpperCase();
    const weekdayLong = fmtWeekdayLong.format(d).toUpperCase();
    const monthShort = fmtMonthShort.format(d).toUpperCase();
    const dayNum = String(d.getDate()).padStart(2, "0");
    cachedDateParts = {
      weekdayShort,
      weekdayLong,
      monthShort,
      dayNum,
      dateCompact: `${weekdayShort} · ${monthShort} ${dayNum}`,
      dateFull: `${weekdayLong} · ${monthShort} ${d.getDate()}, ${d.getFullYear()}`
    };
  }
  return cachedDateParts;
}

function getFlipSlot(srcId, slotIdx, nextVal, now) {
  let rec = flipTrackers.get(srcId);
  if (!rec) {
    rec = [];
    flipTrackers.set(srcId, rec);
  }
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

function drawFlipCard(ctx, x, y, w, h, s, slot, now, accent) {
  const rad = Math.min(8 * s, w * 0.16, h * 0.14);
  const dur = 360;
  const p = slot.changedAt ? clamp01((now - slot.changedAt) / dur) : 1;
  const halfH = h / 2;
  const fontSize = Math.max(12, Math.min(h * 0.64, w * 0.64));

  const drawHalf = (val, isTop, scaleY = 1, shade = 0) => {
    ctx.save();
    ctx.translate(x + w / 2, y + halfH);
    ctx.scale(1, scaleY);
    ctx.translate(-(x + w / 2), -(y + halfH));

    ctx.beginPath();
    if (isTop) ctx.rect(x - 1, y - 1, w + 2, halfH + 1);
    else ctx.rect(x - 1, y + halfH, w + 2, halfH + 1);
    ctx.clip();

    roundRectPath(ctx, x, y, w, h, rad);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, "#1d1d26");
    g.addColorStop(0.5, "#121218");
    g.addColorStop(0.501, "#0b0b10");
    g.addColorStop(1, "#16161e");
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${fontSize}px ${MONO}`;
    ctx.fillStyle = "#fafafa";
    ctx.fillText(val, x + w / 2, y + halfH + 1 * s);

    if (shade > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${shade})`;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  };

  // Base static halves: top shows NEW value, bottom shows OLD value until midpoint
  drawHalf(slot.val, true, 1, 0);
  drawHalf(p < 0.5 ? slot.prev : slot.val, false, 1, 0);

  // Animated flipping flap!
  if (p < 0.5) {
    const fold = 1 - easeOutCubic(p * 2); // 1 -> 0
    drawHalf(slot.prev, true, Math.max(0.02, fold), (1 - fold) * 0.45);
  } else if (p < 1) {
    const unfold = easeOutCubic((p - 0.5) * 2); // 0 -> 1
    drawHalf(slot.val, false, Math.max(0.02, unfold), (1 - unfold) * 0.35);
  }

  // Center mechanical split hinge line + subtle side pins
  ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
  ctx.fillRect(x, y + halfH - 1 * s, w, Math.max(1.5, 2 * s));
  ctx.fillStyle = hexToRgba(accent, 0.55);
  ctx.fillRect(x + 2 * s, y + halfH - 2.5 * s, 2.5 * s, 5 * s);
  ctx.fillRect(x + w - 4.5 * s, y + halfH - 2.5 * s, 2.5 * s, 5 * s);
}

export function renderClockWidget(ctx, x, y, w, h, s, src, now, state, animStartAt) {
  // Back-compat mapping from old clockStyle keys
  const rawStyle = src.clockStyle || "studio-digital";
  const style = rawStyle === "digital-12" || rawStyle === "digital-24"
    ? "studio-digital"
    : rawStyle === "date-time"
      ? "date-bar"
      : rawStyle;

  const use24h = src.hour24 !== undefined ? Boolean(src.hour24) : rawStyle === "digital-24";
  const showSeconds = src.showSeconds !== false;
  const showDate = src.showDate !== false;
  const accent = src.accentColor || "#3b82f6";
  const textColor = src.color || "#fafafa";
  const bgOpacity = Number.isFinite(Number(src.bgOpacity)) ? Number(src.bgOpacity) : 0.86;
  const customLabel = String(src.label || "").trim().toUpperCase();
  const animMode = src.animate === false ? "none" : (src.animIn || "pop");
  const idleMode = src.idleAnim || "sheen";
  const speed = Math.max(0.4, Math.min(2.5, Number(src.animSpeed || 1)));
  const rawElapsed = now > 0 ? Math.max(0, (now - animStartAt) * speed) : 9999;

  const d = new Date();
  const ms = d.getMilliseconds();
  const sec = d.getSeconds();
  const min = d.getMinutes();
  const hr24 = d.getHours();
  const ampm = hr24 >= 12 ? "PM" : "AM";
  const hr12 = hr24 % 12 || 12;
  const hhStr = String(use24h ? hr24 : hr12).padStart(2, "0");
  const mmStr = String(min).padStart(2, "0");
  const ssStr = String(sec).padStart(2, "0");
  const smoothSec = sec + ms / 1000;
  const colonAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos((ms / 1000) * Math.PI * 2));

  const { weekdayShort, monthShort, dayNum, dateCompact, dateFull } = getCachedDateParts(d);

  applyEntranceWrapper(ctx, x, y, w, h, s, rawElapsed, animMode === "choreographed" ? "pop" : animMode, idleMode, now, (c) => {
    // Delegate extended 7 PRISM clocks & countdown timers to motion-pack.js
    if (renderExtraClockStyle(style, c, x, y, w, h, s, {
      src, now, state, accent, textColor, bgOpacity, customLabel, showSeconds, showDate, use24h,
      hhStr, mmStr, ssStr, ampm, smoothSec, colonAlpha, dateCompact, weekdayShort, monthShort, dayNum,
      idleMode, SANS, MONO,
      clamp01, easeOutCubic, roundRectPath, hexToRgba, drawSheenSweep, fillGlassPanel, drawTabularDigits,
      getFlipSlot, drawFlipCard
    })) {
      return;
    }

    // 1. ANIMATED SPLIT-FLAP FLIP CLOCK
    if (style === "flip-clock") {
      if (bgOpacity > 0.02) {
        fillGlassPanel(c, x, y, w, h, 12 * s, bgOpacity * 0.78, accent);
      }
      const padX = Math.max(10 * s, w * 0.055);
      const padY = Math.max(8 * s, h * 0.11);
      const footerH = showDate ? Math.max(16 * s, h * 0.22) : 0;
      const cardsH = Math.max(24, h - padY * 2 - footerH);
      const pairs = showSeconds ? [hhStr, mmStr, ssStr] : [hhStr, mmStr];
      const colonGap = Math.max(8 * s, w * 0.04);
      const cardW = (w - padX * 2 - colonGap * (pairs.length - 1)) / pairs.length;
      const cardY = y + padY;

      pairs.forEach((val, idx) => {
        const cx = x + padX + idx * (cardW + colonGap);
        const slot = getFlipSlot(src.id || "flip", idx, val, now || performance.now());
        drawFlipCard(c, cx, cardY, cardW, cardsH, s, slot, now || performance.now(), accent);
        if (idx < pairs.length - 1) {
          const dotX = cx + cardW + colonGap / 2;
          c.fillStyle = hexToRgba(accent, colonAlpha);
          const dr = Math.max(2, Math.min(3.5 * s, cardsH * 0.055));
          c.beginPath();
          c.arc(dotX, cardY + cardsH * 0.36, dr, 0, Math.PI * 2);
          c.arc(dotX, cardY + cardsH * 0.64, dr, 0, Math.PI * 2);
          c.fill();
        }
      });

      if (showDate) {
        c.textAlign = "center";
        c.textBaseline = "middle";
        const dSize = Math.max(9.5, Math.min(footerH * 0.62, 14 * s));
        c.font = `700 ${dSize}px ${SANS}`;
        c.fillStyle = "#b4b4c2";
        const footText = [customLabel, dateCompact, !use24h ? ampm : ""].filter(Boolean).join("  ·  ");
        c.fillText(footText, x + w / 2, y + h - footerH * 0.52, w - padX * 2);
      }
      return;
    }

    // 2. SWISS BROADCAST ANALOG STUDIO CLOCK
    if (style === "analog-studio") {
      const size = Math.min(w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = size * 0.46;

      // Circular obsidian bezel
      c.save();
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      const faceG = c.createRadialGradient(cx, cy - r * 0.25, r * 0.05, cx, cy, r);
      faceG.addColorStop(0, `rgba(22, 22, 30, ${Math.min(0.98, bgOpacity + 0.08)})`);
      faceG.addColorStop(1, `rgba(7, 7, 11, ${Math.max(0.75, bgOpacity)})`);
      c.fillStyle = faceG;
      c.fill();
      c.strokeStyle = "rgba(255,255,255,0.16)";
      c.lineWidth = Math.max(1.5, r * 0.032);
      c.stroke();

      // 60 Broadcast LED second dots around outer rim (lit up to current second!)
      for (let i = 0; i < 60; i++) {
        const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const lit = i <= sec;
        const dotR = r * 0.87;
        const dx = cx + Math.cos(ang) * dotR;
        const dy = cy + Math.sin(ang) * dotR;
        c.fillStyle = lit
          ? (isHour ? "#ffffff" : accent)
          : (isHour ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.10)");
        c.beginPath();
        c.arc(dx, dy, isHour ? Math.max(2, r * 0.036) : Math.max(1.2, r * 0.018), 0, Math.PI * 2);
        c.fill();
      }

      // Optional top studio label & bottom date pill inside dial
      c.textAlign = "center";
      c.textBaseline = "middle";
      if (customLabel) {
        c.font = `700 ${Math.max(8, r * 0.13)}px ${SANS}`;
        c.fillStyle = hexToRgba(accent, 0.9);
        c.fillText(customLabel, cx, cy - r * 0.42, r * 1.1);
      }
      if (showDate) {
        const bw = r * 0.72;
        const bh = r * 0.24;
        roundRectPath(c, cx - bw / 2, cy + r * 0.28, bw, bh, bh / 2);
        c.fillStyle = "rgba(255,255,255,0.07)";
        c.fill();
        c.font = `700 ${Math.max(8.5, r * 0.13)}px ${SANS}`;
        c.fillStyle = "#d4d4dc";
        c.fillText(`${monthShort} ${dayNum}`, cx, cy + r * 0.28 + bh / 2);
      }

      // Hour hand
      const hrAngle = (((hr24 % 12) + min / 60) / 12) * Math.PI * 2 - Math.PI / 2;
      c.strokeStyle = textColor;
      c.lineCap = "round";
      c.lineWidth = Math.max(2.5, r * 0.068);
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(hrAngle) * r * 0.48, cy + Math.sin(hrAngle) * r * 0.48);
      c.stroke();

      // Minute hand
      const minAngle = ((min + smoothSec / 60) / 60) * Math.PI * 2 - Math.PI / 2;
      c.strokeStyle = textColor;
      c.lineWidth = Math.max(2, r * 0.044);
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(minAngle) * r * 0.70, cy + Math.sin(minAngle) * r * 0.70);
      c.stroke();

      // Smooth sweeping second hand with counterweight
      if (showSeconds) {
        const secAngle = (smoothSec / 60) * Math.PI * 2 - Math.PI / 2;
        c.strokeStyle = accent;
        c.lineWidth = Math.max(1.4, r * 0.024);
        c.beginPath();
        c.moveTo(cx - Math.cos(secAngle) * r * 0.18, cy - Math.sin(secAngle) * r * 0.18);
        c.lineTo(cx + Math.cos(secAngle) * r * 0.76, cy + Math.sin(secAngle) * r * 0.76);
        c.stroke();
      }

      // Center jewel pin
      c.fillStyle = accent;
      c.beginPath();
      c.arc(cx, cy, Math.max(3, r * 0.055), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(cx, cy, Math.max(1.5, r * 0.022), 0, Math.PI * 2);
      c.fill();
      c.restore();
      return;
    }

    // 3. EDITORIAL CALENDAR DATE + LIVE TIME BUG
    if (style === "date-bar") {
      const rad = Math.min(10 * s, h * 0.16);
      c.save();
      roundRectPath(c, x, y, w, h, rad);
      c.clip();
      fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
      if (idleMode === "sheen") drawSheenSweep(c, x, y, w, h, now, 6200, 950, 0.11);

      // Left accented Calendar Block (Weekday + Big Day Number + Month)
      const calW = Math.max(h * 0.88, Math.min(w * 0.30, 108 * s));
      const cg = c.createLinearGradient(x, y, x, y + h);
      cg.addColorStop(0, accent);
      cg.addColorStop(1, hexToRgba(accent, 0.78));
      c.fillStyle = cg;
      c.fillRect(x, y, calW, h);

      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "rgba(255,255,255,0.88)";
      c.font = `800 ${Math.max(8.5, Math.min(h * 0.17, 13 * s))}px ${SANS}`;
      c.fillText(weekdayShort, x + calW / 2, y + h * 0.22);

      c.fillStyle = "#ffffff";
      c.font = `800 ${Math.max(15, Math.min(h * 0.42, 34 * s))}px ${SANS}`;
      c.fillText(dayNum, x + calW / 2, y + h * 0.54);

      c.fillStyle = "rgba(255,255,255,0.86)";
      c.font = `700 ${Math.max(8.5, Math.min(h * 0.16, 12 * s))}px ${SANS}`;
      c.fillText(monthShort, x + calW / 2, y + h * 0.82);

      // Right Live Time + Full Date / Label
      const rx = x + calW + 16 * s;
      const rw = Math.max(40, w - calW - 28 * s);
      c.textAlign = "left";
      c.textBaseline = "middle";
      const tSize = Math.max(15, Math.min(h * 0.42, rw * 0.24, 38 * s));
      c.font = `700 ${tSize}px ${MONO}`;
      c.fillStyle = textColor;
      const timeStr = showSeconds ? `${hhStr}:${mmStr}:${ssStr}` : `${hhStr}:${mmStr}`;
      const tw = drawTabularDigits(c, timeStr, rx, y + h * 0.42, tSize, "left");
      if (!use24h) {
        c.font = `700 ${Math.max(9.5, tSize * 0.42)}px ${SANS}`;
        c.fillStyle = accent;
        c.fillText(ampm, rx + tw + 6 * s, y + h * 0.44);
      }

      c.font = `600 ${Math.max(9.5, Math.min(h * 0.18, 14 * s))}px ${SANS}`;
      c.fillStyle = "#b4b4c4";
      c.fillText(customLabel ? `${customLabel} · ${dateFull}` : dateFull, rx, y + h * 0.76, rw);

      // Smooth 60-second progress sweep along bottom right
      c.fillStyle = "rgba(255,255,255,0.08)";
      c.fillRect(x + calW, y + h - 3 * s, w - calW, 3 * s);
      c.fillStyle = accent;
      c.fillRect(x + calW, y + h - 3 * s, (w - calW) * (smoothSec / 60), 3 * s);
      c.restore();
      return;
    }

    // 4. MINIMAL CLEAN TYPOGRAPHY HUD (No heavy card — ideal over full-bleed camera)
    if (style === "minimal-hud") {
      c.save();
      if (bgOpacity > 0.02) {
        const g = c.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, Math.max(w, h) * 0.6);
        g.addColorStop(0, `rgba(6, 6, 10, ${bgOpacity * 0.65})`);
        g.addColorStop(1, "rgba(6, 6, 10, 0)");
        c.fillStyle = g;
        c.fillRect(x, y, w, h);
      }
      c.shadowColor = "rgba(0,0,0,0.85)";
      c.shadowBlur = 12 * s;
      c.shadowOffsetY = 2 * s;
      c.textAlign = "center";
      c.textBaseline = "middle";

      const tSize = Math.max(18, Math.min(h * (showDate ? 0.52 : 0.72), w * 0.22));
      c.font = `700 ${tSize}px ${MONO}`;
      c.fillStyle = textColor;
      const timeStr = showSeconds ? `${hhStr}:${mmStr}:${ssStr}` : `${hhStr}:${mmStr}`;
      const ty = y + h * (showDate ? 0.39 : 0.50);
      const tw = drawTabularDigits(c, timeStr, x + w / 2 - (!use24h ? tSize * 0.28 : 0), ty, tSize, "center");
      if (!use24h) {
        c.font = `700 ${Math.max(10, tSize * 0.32)}px ${SANS}`;
        c.fillStyle = accent;
        c.textAlign = "left";
        c.fillText(ampm, x + w / 2 + tw / 2 - tSize * 0.22, ty + tSize * 0.08);
      }

      if (showDate) {
        const ruleW = Math.min(w * 0.45, 76 * s);
        c.shadowBlur = 0;
        c.fillStyle = accent;
        c.fillRect(x + (w - ruleW) / 2, y + h * 0.66, ruleW, 2 * s);

        c.textAlign = "center";
        c.font = `700 ${Math.max(10, Math.min(h * 0.17, 15 * s))}px ${SANS}`;
        c.fillStyle = "#e4e4ec";
        c.shadowBlur = 8 * s;
        c.fillText([customLabel, dateCompact].filter(Boolean).join(" · "), x + w / 2, y + h * 0.83, Math.max(16, w - 16 * s));
      }
      c.restore();
      return;
    }

    // 5. CIRCULAR SECONDS RING CLOCK
    if (style === "neon-ring") {
      const size = Math.min(w, h);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = size * 0.45;
      const strokeW = Math.max(3, r * 0.075);

      c.save();
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = `rgba(8, 8, 13, ${Math.max(0.65, bgOpacity)})`;
      c.fill();

      // Track ring
      c.beginPath();
      c.arc(cx, cy, r - strokeW, 0, Math.PI * 2);
      c.strokeStyle = "rgba(255,255,255,0.10)";
      c.lineWidth = strokeW;
      c.stroke();

      // Active smooth 60-second glowing arc
      const startAng = -Math.PI / 2;
      const endAng = startAng + (smoothSec / 60) * Math.PI * 2;
      c.beginPath();
      c.arc(cx, cy, r - strokeW, startAng, endAng);
      c.strokeStyle = accent;
      c.lineCap = "round";
      c.shadowColor = hexToRgba(accent, 0.75);
      c.shadowBlur = 12 * s;
      c.stroke();
      c.shadowBlur = 0;

      // Center time + date
      c.textAlign = "center";
      c.textBaseline = "middle";
      const tSize = Math.max(13, r * 0.44);
      c.font = `700 ${tSize}px ${MONO}`;
      c.fillStyle = textColor;
      drawTabularDigits(c, `${hhStr}:${mmStr}`, cx, cy - (showDate ? r * 0.08 : 0), tSize, "center");

      if (showSeconds) {
        c.font = `700 ${Math.max(9.5, r * 0.19)}px ${MONO}`;
        c.fillStyle = accent;
        c.fillText(`:${ssStr}${!use24h ? ` ${ampm}` : ""}`, cx, cy - r * 0.44);
      }
      if (showDate) {
        c.font = `600 ${Math.max(8.5, r * 0.16)}px ${SANS}`;
        c.fillStyle = "#b4b4c4";
        c.fillText(`${weekdayShort} ${dayNum} ${monthShort}`, cx, cy + r * 0.34, r * 1.45);
      }
      c.restore();
      return;
    }

    // 6. ON-AIR / SERVICE STOPWATCH
    if (style === "stopwatch") {
      const rad = Math.min(10 * s, h * 0.16);
      const isLive = Boolean(state?.streaming || state?.recording);
      let elapsedSec = 0;
      if (src.manualRunning && src.manualStartedAt) {
        elapsedSec = Math.floor((src.manualAccumSec || 0) + (Date.now() - src.manualStartedAt) / 1000);
      } else if (src.manualAccumSec > 0) {
        elapsedSec = Math.floor(src.manualAccumSec);
      } else if (state?.startedAt) {
        elapsedSec = Math.floor((Date.now() - state.startedAt) / 1000);
      }
      elapsedSec = Math.max(0, elapsedSec);
      const sh = String(Math.floor(elapsedSec / 3600)).padStart(2, "0");
      const sm = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
      const ss = String(elapsedSec % 60).padStart(2, "0");
      const tallyColor = isLive ? "#ef4444" : src.manualRunning ? accent : "#71717a";
      const badgeLabel = customLabel || (isLive ? "ON AIR" : src.manualRunning ? "RUNNING" : "STANDBY");

      c.save();
      roundRectPath(c, x, y, w, h, rad);
      c.clip();
      fillGlassPanel(c, x, y, w, h, rad, bgOpacity, tallyColor);

      // Top status bar with radar pulse dot when active
      const topY = y + h * 0.27;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const bSize = Math.max(9.5, Math.min(h * 0.19, 14 * s));
      c.font = `800 ${bSize}px ${SANS}`;
      const bw = c.measureText(badgeLabel).width;
      const dotX = x + w / 2 - bw / 2 - 10 * s;
      if (isLive || src.manualRunning) {
        const pulse = 0.45 + 0.55 * Math.sin((now || 0) / 300);
        c.fillStyle = hexToRgba(tallyColor, pulse);
        c.beginPath();
        c.arc(dotX, topY, 4.5 * s, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = "#52525b";
        c.beginPath();
        c.arc(dotX, topY, 3.5 * s, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = tallyColor;
      c.fillText(badgeLabel, x + w / 2 + 5 * s, topY + 0.5 * s);

      // Tabular Stopwatch Digits
      const tSize = Math.max(15, Math.min(h * 0.44, w * 0.16, 40 * s));
      c.font = `700 ${tSize}px ${MONO}`;
      c.fillStyle = textColor;
      drawTabularDigits(c, `${sh}:${sm}:${ss}`, x + w / 2, y + h * 0.65, tSize, "center");

      // Sweeping minute progress bar at bottom
      const secProg = (elapsedSec % 60) / 60;
      c.fillStyle = "rgba(255,255,255,0.08)";
      c.fillRect(x, y + h - 3 * s, w, 3 * s);
      c.fillStyle = tallyColor;
      c.fillRect(x, y + h - 3 * s, w * secProg, 3 * s);
      c.restore();
      return;
    }

    // 7. DEFAULT: BROADCAST DIGITAL STUDIO CLOCK (Pulsing colon + tabular numerals + 60s progress bar)
    const rad = Math.min(10 * s, h * 0.16);
    c.save();
    roundRectPath(c, x, y, w, h, rad);
    c.clip();
    if (bgOpacity > 0.01) {
      fillGlassPanel(c, x, y, w, h, rad, bgOpacity, accent);
      if (idleMode === "sheen") drawSheenSweep(c, x, y, w, h, now, 6000, 950, 0.11);
      c.fillStyle = accent;
      c.fillRect(x, y + 8 * s, 3.5 * s, Math.max(8, h - 16 * s));
    }

    const hasHeader = Boolean(customLabel || showDate);
    c.textAlign = "center";
    c.textBaseline = "middle";

    if (hasHeader) {
      const subSize = Math.max(9.5, Math.min(h * 0.19, 13.5 * s));
      c.font = `700 ${subSize}px ${SANS}`;
      c.fillStyle = accent;
      const headText = [customLabel, showDate ? dateCompact : ""].filter(Boolean).join(" · ");
      c.fillText(headText, x + w / 2, y + h * 0.25, Math.max(16, w - 22 * s));
    }

    const ty = y + h * (hasHeader ? 0.61 : 0.50);
    const tSize = Math.max(15, Math.min(h * (hasHeader ? 0.42 : 0.56), w * 0.19, 40 * s));
    c.font = `700 ${tSize}px ${MONO}`;
    const coreW = c.measureText("0").width * 1.04 * 4 + c.measureText("0").width * 0.50;
    // Seconds and AM/PM are stacked vertically in the same tail column when both are shown
    const tailW = showSeconds ? tSize * 0.85 : (!use24h ? tSize * 0.62 : 0);
    const totalW = coreW + tailW;
    const startX = x + (w - totalW) / 2;

    // HH : MM with smooth pulsing colon
    c.fillStyle = textColor;
    const hhW = drawTabularDigits(c, hhStr, startX, ty, tSize, "left");
    const colW = c.measureText("0").width * 0.50;
    c.save();
    c.globalAlpha *= colonAlpha;
    c.fillStyle = accent;
    c.fillText(":", startX + hhW + colW / 2, ty - tSize * 0.04);
    c.restore();
    const mmW = drawTabularDigits(c, mmStr, startX + hhW + colW, ty, tSize, "left");

    // Elevated seconds pill & AM/PM tag
    let tailX = startX + hhW + colW + mmW + 5 * s;
    if (showSeconds) {
      const sSize = Math.max(10, tSize * 0.50);
      c.font = `700 ${sSize}px ${MONO}`;
      c.fillStyle = "#d4d4dc";
      c.textAlign = "left";
      c.fillText(ssStr, tailX, ty - (use24h ? 0 : tSize * 0.14));
      if (!use24h) {
        c.font = `800 ${Math.max(8.5, tSize * 0.30)}px ${SANS}`;
        c.fillStyle = accent;
        c.fillText(ampm, tailX, ty + tSize * 0.22);
      }
    } else if (!use24h) {
      c.font = `800 ${Math.max(10, tSize * 0.38)}px ${SANS}`;
      c.fillStyle = accent;
      c.textAlign = "left";
      c.fillText(ampm, tailX, ty + tSize * 0.06);
    }

    // Smooth 60-second bottom progress rule
    if (bgOpacity > 0.01) {
      c.fillStyle = "rgba(255,255,255,0.08)";
      c.fillRect(x, y + h - 2.5 * s, w, 2.5 * s);
      c.fillStyle = accent;
      c.fillRect(x, y + h - 2.5 * s, w * (smoothSec / 60), 2.5 * s);
    }
    c.restore();
  });
}

// ==================== UPGRADED ANIMATED TEXT & MARQUEE OVERLAY ====================
export function renderRichTextOverlay(ctx, x, y, w, h, s, src, now, animStartAt) {
  const rawText = String(src.text ?? "Your Broadcast Title");
  const fontFamily = src.fontFamily || SANS;
  const fontSize = Math.max(10, Number(src.fontSize || 44)) * s;
  const fontWeight = src.fontWeight || "600";
  const color = src.color || "#f4f4f5";
  const align = src.align || "center";
  const bgColor = src.bgColor || "#060608";
  const bgOpacity = Number.isFinite(Number(src.bgOpacity)) ? Number(src.bgOpacity) : 0.72;
  const outlineWidth = Number(src.outlineWidth || 0) * s;
  const outlineColor = src.outlineColor || "#000000";
  const shadow = src.shadow !== false;
  const scrollSpeed = Number(src.scrollSpeed || 0);
  const animMode = src.animIn || "none";
  const idleMode = src.idleAnim || "none";
  const speed = Math.max(0.4, Math.min(2.5, Number(src.animSpeed || 1)));
  const rawElapsed = now > 0 ? Math.max(0, (now - animStartAt) * speed) : 9999;

  applyEntranceWrapper(ctx, x, y, w, h, s, rawElapsed, animMode, idleMode, now, (c, el, isTypewriter) => {
    const text = isTypewriter && scrollSpeed <= 0 ? sliceTypewriter(rawText, rawElapsed, 60, 30) : rawText;

    if (bgOpacity > 0.01) {
      c.save();
      c.globalAlpha *= Math.max(0, Math.min(1, bgOpacity));
      c.fillStyle = bgColor;
      roundRectPath(c, x, y, w, h, 8 * s);
      c.fill();
      c.strokeStyle = "rgba(255,255,255,0.10)";
      c.lineWidth = Math.max(1, 1.2 * s);
      c.stroke();
      c.clip();
      if (idleMode === "sheen") drawSheenSweep(c, x, y, w, h, now, 6200, 950, 0.11);
      c.restore();
    }

    c.save();
    c.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    c.fillStyle = color;
    c.textBaseline = "middle";

    if (shadow) {
      c.shadowColor = "rgba(0, 0, 0, 0.78)";
      c.shadowBlur = 10 * s;
      c.shadowOffsetY = 2 * s;
    }

    if (scrollSpeed > 0) {
      const singleLine = rawText.replace(/\s*\n\s*/g, "   ·   ");
      const tw = c.measureText(singleLine).width;
      const gap = Math.max(90 * s, w * 0.25);
      const totalSpan = Math.max(10, tw + gap);
      const offset = ((now / 1000) * scrollSpeed * s) % totalSpan;
      c.textAlign = "left";
      const cy = y + h / 2;
      let startX = x + w - offset;
      while (startX > x - totalSpan) startX -= totalSpan;
      for (let rx = startX; rx < x + w + totalSpan; rx += totalSpan) {
        if (rx + tw < x) continue;
        if (outlineWidth > 0) {
          c.lineWidth = outlineWidth * 2;
          c.strokeStyle = outlineColor;
          c.strokeText(singleLine, rx, cy);
        }
        c.fillText(singleLine, rx, cy);
      }
    } else {
      const lines = text.split("\n");
      const lineH = fontSize * 1.24;
      const totalH = lines.length * lineH;
      const padX = 18 * s;
      const maxTW = Math.max(16, w - padX * 2);
      c.textAlign = align;
      const tx = align === "left" ? x + padX : align === "right" ? x + w - padX : x + w / 2;
      let ty = y + (h - totalH) / 2 + lineH / 2;
      lines.forEach((line, idx) => {
        const isStagger = animMode === "choreographed" || animMode === "letter-cascade";
        const lp = isStagger ? phase(el, idx * 90, 380, easeOutQuint) : 1;
        c.save();
        if (isStagger) {
          c.globalAlpha *= clamp01(lp * 1.4);
          c.translate(0, (1 - lp) * fontSize * 0.55);
        }
        if (outlineWidth > 0) {
          c.lineWidth = outlineWidth * 2;
          c.strokeStyle = outlineColor;
          c.strokeText(line, tx, ty, maxTW);
        }
        c.fillText(line, tx, ty, maxTW);
        c.restore();
        ty += lineH;
      });
    }
    c.restore();
  });
}

// ==================== UPGRADED MUSIC PLAYLIST NOW-PLAYING HUD ====================
export function renderPlaylistHud(ctx, x, y, w, h, s, src, info, now, animStartAt) {
  const accent = src.accentColor || "#3b82f6";
  const trackName = info?.track?.name || "Music Playlist (Add Tracks)";
  const sub = info
    ? `${src.paused ? "Paused" : "Now Playing"} · Track ${info.rec.index + 1}/${info.total}`
    : "Open Properties to upload MP3 / WAV";
  const rawElapsed = now > 0 ? Math.max(0, now - animStartAt) : 9999;
  const p = phase(rawElapsed, 0, 460, easeOutExpo);

  ctx.save();
  ctx.globalAlpha *= clamp01(p * 1.3);
  ctx.translate((1 - p) * -22 * s, 0);

  const rad = Math.min(10 * s, h * 0.22);
  roundRectPath(ctx, x, y, w, h, rad);
  ctx.clip();
  fillGlassPanel(ctx, x, y, w, h, rad, 0.90, accent);
  if (!src.paused && info) drawSheenSweep(ctx, x, y, w, h, now, 6400, 1000, 0.10);

  // Spinning vinyl disc emblem on left
  const discR = Math.min(h * 0.34, 24 * s);
  const discX = x + discR + 14 * s;
  const discY = y + h * 0.48;
  ctx.save();
  ctx.translate(discX, discY);
  if (!src.paused && info) ctx.rotate((now / 1000) * 1.8);
  ctx.fillStyle = "#181820";
  ctx.beginPath();
  ctx.arc(0, 0, discR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(accent, 0.8);
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.stroke();
  // Vinyl groove arc
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.beginPath();
  ctx.arc(0, 0, discR * 0.62, 0.2, 2.0);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, discR * 0.30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Animated 6-bar smooth spectrum visualizer on right
  const eqBars = 6;
  const barW = Math.max(2.5, 3.2 * s);
  const barGap = Math.max(2, 2.8 * s);
  const eqTotalW = eqBars * (barW + barGap);
  const eqX = x + w - eqTotalW - 14 * s;
  const eqBaseY = y + h * 0.66;
  const maxBarH = Math.min(h * 0.42, 26 * s);
  const t = (now || performance.now()) / 155;
  for (let i = 0; i < eqBars; i++) {
    const wave = 0.22 + 0.78 * Math.abs(Math.sin(t * (0.85 + i * 0.14) + i * 1.15));
    const bh = src.paused || !info ? 4 * s : Math.max(4 * s, wave * maxBarH);
    ctx.fillStyle = i >= 4 ? "#60a5fa" : accent;
    roundRectPath(ctx, eqX + i * (barW + barGap), eqBaseY - bh, barW, bh, barW / 2);
    ctx.fill();
  }

  // Track title & subtitle
  const tx = discX + discR + 14 * s;
  const maxTW = Math.max(40, eqX - tx - 12 * s);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fafafa";
  ctx.font = `700 ${Math.max(12, Math.min(20 * s, h * 0.30))}px ${SANS}`;
  ctx.fillText(trackName, tx, y + h * 0.36, maxTW);
  ctx.fillStyle = "#a8a8b6";
  ctx.font = `500 ${Math.max(10, Math.min(13 * s, h * 0.20))}px ${SANS}`;
  ctx.fillText(sub, tx, y + h * 0.67, maxTW);

  // Live Audio Progress Bar along bottom
  const audio = info?.rec?.audio;
  const dur = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const prog = dur > 0 ? clamp01(audio.currentTime / dur) : 0;
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(x, y + h - 3 * s, w, 3 * s);
  ctx.fillStyle = accent;
  ctx.fillRect(x, y + h - 3 * s, w * prog, 3 * s);
  ctx.restore();
}
