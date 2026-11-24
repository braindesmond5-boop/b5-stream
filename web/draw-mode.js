// PRISM-Style Live On-Screen Drawing & Annotation Engine for B5 Stream.
// Supports Pen, Highlighter, Arrow, Rectangle, and Auto-Fading Laser Pointer in normalized 0..1 coordinates
// so annotations bake identically into Preview, Program, RTMP streams, and local recordings at any resolution.

export const DRAW_COLORS = [
  { id: "red", hex: "#ef4444", label: "Red" },
  { id: "gold", hex: "#f59e0b", label: "Amber" },
  { id: "green", hex: "#22c55e", label: "Green" },
  { id: "sky", hex: "#38bdf8", label: "Sky" },
  { id: "white", hex: "#ffffff", label: "White" }
];

export class DrawEngine {
  constructor({ onStateChange } = {}) {
    this.active = false;
    this.tool = "pen"; // "pen" | "highlighter" | "arrow" | "rect" | "laser"
    this.color = "#ef4444";
    this.size = 5; // px at 1280 width
    this.strokes = []; // { tool, color, size, points: [{x, y}], createdAt }
    this.currentStroke = null;
    this.hostFrame = null;
    this.overlay = null;
    this.toolbar = null;
    this.onStateChange = onStateChange || (() => {});

    this._createDom();
    this._boundMove = (e) => this._onPointerMove(e);
    this._boundUp = () => this._onPointerUp();
    document.addEventListener("pointermove", this._boundMove);
    document.addEventListener("pointerup", this._boundUp);
    document.addEventListener("pointercancel", this._boundUp);
  }

  _createDom() {
    const ov = document.createElement("div");
    ov.className = "draw-capture-layer";
    ov.hidden = true;
    ov.addEventListener("pointerdown", (e) => this._onPointerDown(e));
    this.overlay = ov;

    const tb = document.createElement("div");
    tb.className = "draw-floating-bar";
    tb.hidden = true;
    tb.innerHTML = `
      <div class="dfb-group">
        <button class="dfb-btn active" data-dtool="pen" title="Freehand Pen">Pen</button>
        <button class="dfb-btn" data-dtool="highlighter" title="Translucent Highlighter">Mark</button>
        <button class="dfb-btn" data-dtool="arrow" title="Arrow Pointer">Arrow</button>
        <button class="dfb-btn" data-dtool="rect" title="Highlight Box">Box</button>
        <button class="dfb-btn" data-dtool="laser" title="Auto-Fading Laser Pointer">Laser</button>
      </div>
      <span class="dfb-sep"></span>
      <div class="dfb-group">
        ${DRAW_COLORS.map((c) => `<button class="dfb-swatch ${c.hex === this.color ? "active" : ""}" data-dcolor="${c.hex}" style="background:${c.hex}" title="${c.label}"></button>`).join("")}
      </div>
      <span class="dfb-sep"></span>
      <div class="dfb-group">
        <button class="dfb-btn" data-dsize="3" title="Thin">S</button>
        <button class="dfb-btn active" data-dsize="5" title="Medium">M</button>
        <button class="dfb-btn" data-dsize="10" title="Bold">L</button>
      </div>
      <span class="dfb-sep"></span>
      <div class="dfb-group">
        <button class="dfb-btn" data-dact="undo" title="Undo last stroke">Undo</button>
        <button class="dfb-btn danger" data-dact="clear" title="Clear all drawings">Clear</button>
        <button class="dfb-btn done" data-dact="exit" title="Exit Draw Mode (Esc)">Done</button>
      </div>
    `;

    tb.addEventListener("pointerdown", (e) => e.stopPropagation());
    tb.querySelectorAll("[data-dtool]").forEach((btn) => {
      btn.onclick = () => {
        this.tool = btn.dataset.dtool;
        tb.querySelectorAll("[data-dtool]").forEach((b) => b.classList.toggle("active", b === btn));
      };
    });
    tb.querySelectorAll("[data-dcolor]").forEach((btn) => {
      btn.onclick = () => {
        this.color = btn.dataset.dcolor;
        tb.querySelectorAll("[data-dcolor]").forEach((b) => b.classList.toggle("active", b === btn));
      };
    });
    tb.querySelectorAll("[data-dsize]").forEach((btn) => {
      btn.onclick = () => {
        this.size = Number(btn.dataset.dsize) || 5;
        tb.querySelectorAll("[data-dsize]").forEach((b) => b.classList.toggle("active", b === btn));
      };
    });
    tb.querySelector('[data-dact="undo"]').onclick = () => this.undo();
    tb.querySelector('[data-dact="clear"]').onclick = () => this.clear();
    tb.querySelector('[data-dact="exit"]').onclick = () => this.setActive(false);

    this.toolbar = tb;
  }

  attachTo(frameEl) {
    if (this.hostFrame === frameEl) return;
    this.hostFrame = frameEl;
    if (frameEl) {
      frameEl.appendChild(this.overlay);
      frameEl.appendChild(this.toolbar);
    }
  }

  setActive(enabled) {
    this.active = Boolean(enabled);
    this.overlay.hidden = !this.active;
    this.toolbar.hidden = !this.active;
    this.currentStroke = null;
    this.onStateChange(this.active);
  }

  undo() {
    const popped = this.strokes.pop();
    if (popped && popped === this.currentStroke) {
      this.currentStroke = null;
    }
  }

  clear() {
    this.strokes = [];
    this.currentStroke = null;
  }

  _pointFromEvent(e) {
    if (!this.hostFrame) return null;
    const rect = this.hostFrame.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    };
  }

  _onPointerDown(e) {
    if (!this.active || e.button !== 0 || !this.hostFrame) return;
    const pt = this._pointFromEvent(e);
    if (!pt) return;
    e.preventDefault();
    e.stopPropagation();
    this.currentStroke = {
      tool: this.tool,
      color: this.color,
      size: this.size,
      points: [pt],
      createdAt: performance.now()
    };
    this.strokes.push(this.currentStroke);
  }

  _onPointerMove(e) {
    if (!this.currentStroke || !this.hostFrame) return;
    const pt = this._pointFromEvent(e);
    if (!pt) return;
    const pts = this.currentStroke.points;
    if (this.currentStroke.tool === "arrow" || this.currentStroke.tool === "rect") {
      if (pts.length === 1) pts.push(pt);
      else pts[1] = pt;
    } else {
      const last = pts[pts.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) > 0.002) {
        pts.push(pt);
      }
    }
    this.currentStroke.createdAt = performance.now();
  }

  _onPointerUp() {
    if (this.currentStroke && (this.currentStroke.tool === "rect" || this.currentStroke.tool === "arrow")) {
      const pts = this.currentStroke.points;
      if (pts.length < 2 || Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) < 0.004) {
        const idx = this.strokes.lastIndexOf(this.currentStroke);
        if (idx >= 0) this.strokes.splice(idx, 1);
      }
    }
    this.currentStroke = null;
  }

  render(ctx, W, H, now = performance.now()) {
    if (!this.strokes.length) return;
    const s = Math.min(W, H) / 720;

    // Prune faded laser strokes (> 2.4s old)
    for (let i = this.strokes.length - 1; i >= 0; i--) {
      const st = this.strokes[i];
      if (st.tool === "laser" && st !== this.currentStroke && now - st.createdAt > 2400) {
        this.strokes.splice(i, 1);
      }
    }

    for (const st of this.strokes) {
      const pts = st.points;
      if (!pts.length) continue;

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = st.color;
      ctx.fillStyle = st.color;

      if (st.tool === "highlighter") {
        ctx.globalAlpha = 0.36;
        ctx.lineWidth = Math.max(10, st.size * 3.4) * s;
      } else if (st.tool === "laser") {
        const age = st === this.currentStroke ? 0 : Math.max(0, now - st.createdAt);
        ctx.globalAlpha = Math.max(0, 1 - age / 2400);
        ctx.lineWidth = Math.max(4, st.size * 1.2) * s;
        ctx.shadowColor = st.color;
        ctx.shadowBlur = 14 * s;
      } else {
        ctx.lineWidth = Math.max(2, st.size) * s;
      }

      if (st.tool === "rect") {
        if (pts.length >= 2) {
          const x0 = pts[0].x * W;
          const y0 = pts[0].y * H;
          const x1 = pts[1].x * W;
          const y1 = pts[1].y * H;
          ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        }
      } else if (st.tool === "arrow") {
        if (pts.length >= 2) {
          const x0 = pts[0].x * W;
          const y0 = pts[0].y * H;
          const x1 = pts[1].x * W;
          const y1 = pts[1].y * H;
          if (Math.hypot(x1 - x0, y1 - y0) >= 3 * s) {
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();

            const angle = Math.atan2(y1 - y0, x1 - x0);
            const headLen = Math.max(14, st.size * 3.8) * s;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x1 - headLen * Math.cos(angle - Math.PI / 6), y1 - headLen * Math.sin(angle - Math.PI / 6));
            ctx.lineTo(x1 - headLen * Math.cos(angle + Math.PI / 6), y1 - headLen * Math.sin(angle + Math.PI / 6));
            ctx.closePath();
            ctx.fill();
          }
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(pts[0].x * W, pts[0].y * H);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x * W, pts[i].y * H);
        }
        if (pts.length === 1) {
          ctx.lineTo(pts[0].x * W + 0.5, pts[0].y * H + 0.5);
        }
        ctx.stroke();
      }

      ctx.restore();
    }
  }
}
