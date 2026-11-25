// OBS-Class Interactive Canvas Transform Gizmos for B5 Stream.
// Click to select, drag to move, 8 handles to resize (preserve aspect by default, Shift = stretch),
// Alt + edge drag to crop (emerald crop handles), smart center/edge magnetic snapping,
// live floating quick-transform bar, right-click context menu, and drag-and-drop asset import.

import { getSceneSources, isVisualSource, normalizeTransform } from "./compositor.js";

const SNAP_THRESHOLD = 0.012;
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class StageEditor {
  constructor({
    getScene,
    getCanvasResolution,
    getSelectedSourceId,
    onSelectSource,
    onDragStart,
    onLiveTransform,
    onCommitTransform,
    onOpenProps,
    onContextAction,
    onMonitorContextMenu,
    onDropFiles
  }) {
    this.getScene = getScene;
    this.getCanvasResolution = getCanvasResolution;
    this.getSelectedSourceId = getSelectedSourceId;
    this.onSelectSource = onSelectSource;
    this.onDragStart = onDragStart || (() => {});
    this.onLiveTransform = onLiveTransform;
    this.onCommitTransform = onCommitTransform;
    this.onOpenProps = onOpenProps;
    this.onContextAction = onContextAction;
    this.onMonitorContextMenu = onMonitorContextMenu || null;
    this.onDropFiles = onDropFiles;

    this.hostFrame = null;
    this.overlay = null;
    this.snapV = null;
    this.snapH = null;
    this.boxEl = null;
    this.badgeEl = null;
    this.toolbarEl = null;
    this.contextMenu = null;

    this.drag = null; // { mode, handle, srcId, startX, startY, startTr, rect, altCrop }
    this._boundPointerMove = (e) => this._onPointerMove(e);
    this._boundPointerUp = (e) => this._onPointerUp(e);
    this._boundDocClick = (e) => {
      if (this.contextMenu && !e.target.closest(".stage-ctx-menu")) {
        this.hideContextMenu();
      }
    };

    this._createDom();
    document.addEventListener("pointermove", this._boundPointerMove);
    document.addEventListener("pointerup", this._boundPointerUp);
    document.addEventListener("pointercancel", this._boundPointerUp);
    document.addEventListener("click", this._boundDocClick);
  }

  _createDom() {
    const ov = document.createElement("div");
    ov.className = "stage-gizmo-layer";
    ov.innerHTML = `
      <div class="snap-guide v" hidden></div>
      <div class="snap-guide h" hidden></div>
      <div class="gizmo-box" hidden>
        <div class="gizmo-label"></div>
        ${HANDLES.map((h) => `<div class="gizmo-handle h-${h}" data-handle="${h}"></div>`).join("")}
      </div>
      <div class="gizmo-toolbar" hidden>
        <span class="gt-name"></span>
        <span class="gt-dims"></span>
        <span class="gt-sep"></span>
        <button class="gt-btn" data-gt="fit" title="Fit to Canvas">Fit</button>
        <button class="gt-btn" data-gt="center" title="Center on Canvas">Center</button>
        <button class="gt-btn" data-gt="fliph" title="Flip Horizontal">Flip H</button>
        <button class="gt-btn" data-gt="lock" title="Lock / Unlock">Lock</button>
        <button class="gt-btn" data-gt="props" title="Source Properties">Props</button>
        <button class="gt-btn" data-gt="reset" title="Reset Transform & Crop">Reset</button>
      </div>
      <div class="stage-drop-hint" hidden>Drop image, video, or audio to add to scene</div>
    `;
    this.overlay = ov;
    this.snapV = ov.querySelector(".snap-guide.v");
    this.snapH = ov.querySelector(".snap-guide.h");
    this.boxEl = ov.querySelector(".gizmo-box");
    this.badgeEl = ov.querySelector(".gizmo-label");
    this.toolbarEl = ov.querySelector(".gizmo-toolbar");
    this.dropHintEl = ov.querySelector(".stage-drop-hint");

    // Floating quick-transform bar buttons
    this.toolbarEl.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.toolbarEl.querySelectorAll("[data-gt]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const act = btn.dataset.gt;
        const selId = this.getSelectedSourceId();
        if (!selId) return;
        if (act === "props") this.onOpenProps(selId);
        else this.onContextAction(act, selId);
      };
    });

    // Context menu
    const ctxMenu = document.createElement("div");
    ctxMenu.className = "dropdown-menu stage-ctx-menu";
    ctxMenu.innerHTML = `
      <button class="menu-item" data-ctx="props"><span>Properties…</span></button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-ctx="front"><span>Bring to Front</span></button>
      <button class="menu-item" data-ctx="up"><span>Move Up</span></button>
      <button class="menu-item" data-ctx="down"><span>Move Down</span></button>
      <button class="menu-item" data-ctx="back"><span>Send to Back</span></button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-ctx="fit"><span>Fit to Screen</span></button>
      <button class="menu-item" data-ctx="stretch"><span>Stretch to Screen</span></button>
      <button class="menu-item" data-ctx="center"><span>Center on Canvas</span></button>
      <button class="menu-item" data-ctx="fliph"><span>Flip Horizontal</span></button>
      <button class="menu-item" data-ctx="flipv"><span>Flip Vertical</span></button>
      <button class="menu-item" data-ctx="reset"><span>Reset Transform &amp; Crop</span></button>
      <div class="menu-sep"></div>
      <button class="menu-item" data-ctx="lock"><span id="ctxLockLabel">Lock Source</span></button>
      <button class="menu-item" data-ctx="delete"><span style="color:#f87171">Remove Source</span></button>
    `;
    ctxMenu.querySelectorAll("[data-ctx]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const act = btn.dataset.ctx;
        const id = this._ctxSourceId;
        this.hideContextMenu();
        if (!id) return;
        if (act === "props") this.onOpenProps(id);
        else this.onContextAction(act, id);
      };
    });
    document.body.appendChild(ctxMenu);
    this.contextMenu = ctxMenu;

    // Pointer interaction on gizmo layer
    ov.addEventListener("pointerdown", (e) => this._onPointerDown(e));
    ov.addEventListener("dblclick", (e) => {
      if (e.target.closest(".gizmo-toolbar")) return;
      const selId = this.getSelectedSourceId();
      if (selId) this.onOpenProps(selId);
    });
    ov.addEventListener("contextmenu", (e) => this._onContextMenu(e));

    // Drag & Drop files straight onto monitor
    let dragDepth = 0;
    ov.addEventListener("dragenter", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        dragDepth += 1;
        this.dropHintEl.hidden = false;
      }
    });
    ov.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    });
    ov.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) this.dropHintEl.hidden = true;
    });
    ov.addEventListener("drop", (e) => {
      dragDepth = 0;
      this.dropHintEl.hidden = true;
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        this.onDropFiles(Array.from(e.dataTransfer.files));
      }
    });
  }

  attachTo(frameEl) {
    if (this.hostFrame === frameEl) {
      this.syncOverlay();
      return;
    }
    this.hostFrame = frameEl;
    if (frameEl) {
      frameEl.appendChild(this.overlay);
      this.syncOverlay();
    }
  }

  hideContextMenu() {
    if (this.contextMenu) {
      this.contextMenu.classList.remove("open");
      this.contextMenu.style.display = "none";
    }
  }

  _hitTest(nx, ny) {
    const scene = this.getScene();
    if (!scene) return null;
    const sources = getSceneSources(scene);
    const { w: cw, h: ch } = this.getCanvasResolution();
    const aspect = cw / Math.max(1, ch);
    // Hit test top-to-bottom (index 0 = top-most), accounting for source rotation
    for (const src of sources) {
      if (src.visible === false || !isVisualSource(src)) continue;
      const tr = normalizeTransform(src, sources);
      let tx = nx;
      let ty = ny;
      if (tr.rotation) {
        const cx = tr.x + tr.w / 2;
        const cy = tr.y + tr.h / 2;
        const rad = (-tr.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = (nx - cx) * aspect;
        const dy = ny - cy;
        tx = cx + (dx * cos - dy * sin) / aspect;
        ty = cy + (dx * sin + dy * cos);
      }
      if (tx >= tr.x && tx <= tr.x + tr.w && ty >= tr.y && ty <= tr.y + tr.h) {
        return { src, tr };
      }
    }
    return null;
  }

  _onContextMenu(e) {
    if (!this.hostFrame) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = this.hostFrame.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const hit = this._hitTest(nx, ny);
    const scene = this.getScene();
    const sources = getSceneSources(scene);
    const targetSrc = hit?.src || sources.find((s) => s.id === this.getSelectedSourceId()) || null;
    if (targetSrc) {
      this.onSelectSource(targetSrc.id);
      this._ctxSourceId = targetSrc.id;
    }
    if (this.onMonitorContextMenu) {
      this.hideContextMenu();
      const feed = this.hostFrame.id === "pvwFrame" ? "preview" : "program";
      this.onMonitorContextMenu(e, { feed, targetSrc });
      return;
    }
    if (!targetSrc) return;
    const lockLabel = this.contextMenu.querySelector("#ctxLockLabel");
    if (lockLabel) lockLabel.textContent = targetSrc.locked ? "Unlock Source" : "Lock Source";

    const menu = this.contextMenu;
    menu.style.display = "flex";
    menu.classList.add("open");
    menu.style.position = "fixed";
    const mw = 210;
    const mh = 340;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - mw - 8, e.clientX))}px`;
    menu.style.top = `${Math.max(8, Math.min(window.innerHeight - mh - 8, e.clientY))}px`;
    menu.style.right = "auto";
    menu.style.bottom = "auto";
  }

  _onPointerDown(e) {
    if (e.button !== 0 || !this.hostFrame) return;
    if (e.target.closest(".gizmo-toolbar") || e.target.closest(".countdown-hud")) return;
    this.hideContextMenu();

    const rect = this.hostFrame.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    const scene = this.getScene();
    const sources = getSceneSources(scene);

    // Check resize / crop handle first
    const handleEl = e.target.closest(".gizmo-handle");
    if (handleEl) {
      const selId = this.getSelectedSourceId();
      const src = sources.find((s) => s.id === selId);
      if (src && !src.locked) {
        e.preventDefault();
        this.drag = {
          mode: "resize",
          handle: handleEl.dataset.handle,
          srcId: src.id,
          startX: nx,
          startY: ny,
          startTr: normalizeTransform(src, sources),
          rect,
          moved: false
        };
        return;
      }
    }

    // Otherwise hit-test source under cursor
    const hit = this._hitTest(nx, ny);
    if (!hit) {
      this.onSelectSource(null);
      return;
    }

    this.onSelectSource(hit.src.id);
    if (hit.src.locked) return;

    e.preventDefault();
    this.drag = {
      mode: "move",
      handle: null,
      srcId: hit.src.id,
      startX: nx,
      startY: ny,
      startTr: { ...hit.tr },
      rect,
      moved: false
    };
  }

  _onPointerMove(e) {
    if (!this.drag) return;
    const { mode, handle, srcId, startX, startY, startTr, rect } = this.drag;
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const dx = nx - startX;
    const dy = ny - startY;
    if (!this.drag.moved && (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001)) {
      this.drag.moved = true;
      this.onDragStart(srcId, startTr);
    }

    const disableSnap = e.metaKey || e.ctrlKey;
    const next = { ...startTr };
    let snapVPos = null;
    let snapHPos = null;

    if (mode === "move") {
      let tx = startTr.x + dx;
      let ty = startTr.y + dy;

      if (!disableSnap) {
        const cx = tx + startTr.w / 2;
        const cy = ty + startTr.h / 2;
        const right = tx + startTr.w;
        const bottom = ty + startTr.h;

        // Horizontal snap targets: 0, 0.05 (safe), 0.5 (center), 0.95 (safe), 1
        if (Math.abs(cx - 0.5) < SNAP_THRESHOLD) { tx = 0.5 - startTr.w / 2; snapVPos = 0.5; }
        else if (Math.abs(tx) < SNAP_THRESHOLD) { tx = 0; snapVPos = 0; }
        else if (Math.abs(right - 1) < SNAP_THRESHOLD) { tx = 1 - startTr.w; snapVPos = 1; }
        else if (Math.abs(tx - 0.05) < SNAP_THRESHOLD) { tx = 0.05; snapVPos = 0.05; }
        else if (Math.abs(right - 0.95) < SNAP_THRESHOLD) { tx = 0.95 - startTr.w; snapVPos = 0.95; }

        // Vertical snap targets
        if (Math.abs(cy - 0.5) < SNAP_THRESHOLD) { ty = 0.5 - startTr.h / 2; snapHPos = 0.5; }
        else if (Math.abs(ty) < SNAP_THRESHOLD) { ty = 0; snapHPos = 0; }
        else if (Math.abs(bottom - 1) < SNAP_THRESHOLD) { ty = 1 - startTr.h; snapHPos = 1; }
        else if (Math.abs(ty - 0.05) < SNAP_THRESHOLD) { ty = 0.05; snapHPos = 0.05; }
        else if (Math.abs(bottom - 0.95) < SNAP_THRESHOLD) { ty = 0.95 - startTr.h; snapHPos = 0.95; }
      }

      next.x = clamp(tx, -startTr.w + 0.04, 1 - 0.04);
      next.y = clamp(ty, -startTr.h + 0.04, 1 - 0.04);
      this.boxEl.classList.remove("cropping");
    } else if (mode === "resize") {
      if (e.altKey) {
        // OBS-style Alt+Edge Crop!
        this.boxEl.classList.add("cropping");
        if (handle.includes("w")) {
          const delta = clamp(dx / Math.max(0.05, startTr.w), -startTr.cropL, 0.45 - startTr.cropL);
          next.cropL = clamp(startTr.cropL + delta, 0, 0.45);
        }
        if (handle.includes("e")) {
          const delta = clamp(-dx / Math.max(0.05, startTr.w), -startTr.cropR, 0.45 - startTr.cropR);
          next.cropR = clamp(startTr.cropR + delta, 0, 0.45);
        }
        if (handle.includes("n")) {
          const delta = clamp(dy / Math.max(0.05, startTr.h), -startTr.cropT, 0.45 - startTr.cropT);
          next.cropT = clamp(startTr.cropT + delta, 0, 0.45);
        }
        if (handle.includes("s")) {
          const delta = clamp(-dy / Math.max(0.05, startTr.h), -startTr.cropB, 0.45 - startTr.cropB);
          next.cropB = clamp(startTr.cropB + delta, 0, 0.45);
        }
      } else {
        this.boxEl.classList.remove("cropping");
        let left = startTr.x;
        let top = startTr.y;
        let right = startTr.x + startTr.w;
        let bottom = startTr.y + startTr.h;

        if (handle.includes("w")) left = Math.min(right - 0.04, startTr.x + dx);
        if (handle.includes("e")) right = Math.max(left + 0.04, startTr.x + startTr.w + dx);
        if (handle.includes("n")) top = Math.min(bottom - 0.04, startTr.y + dy);
        if (handle.includes("s")) bottom = Math.max(top + 0.04, startTr.y + startTr.h + dy);

        let w = right - left;
        let h = bottom - top;

        // Preserve aspect ratio on corner handles unless Shift is held (respects both horizontal & vertical drags!)
        const isCorner = handle.length === 2;
        const aspect = startTr.w / Math.max(0.01, startTr.h);
        const lockAspect = isCorner && !e.shiftKey;
        const applyAspect = (preferHeight) => {
          if (preferHeight) {
            h = Math.max(0.04, bottom - top);
            w = Math.max(0.04, h * aspect);
            h = w / aspect;
          } else {
            w = Math.max(0.04, right - left);
            h = Math.max(0.04, w / aspect);
            w = h * aspect;
          }
          if (handle.includes("w")) left = right - w;
          else right = left + w;
          if (handle.includes("n")) top = bottom - h;
          else bottom = top + h;
        };

        if (lockAspect) {
          const preferHeight = Math.abs(dy / Math.max(0.01, startTr.h)) > Math.abs(dx / Math.max(0.01, startTr.w));
          applyAspect(preferHeight);
        }

        if (!disableSnap) {
          let snappedH = false;
          let snappedV = false;
          if (handle.includes("w") && Math.abs(left) < SNAP_THRESHOLD) { left = 0; snapVPos = 0; snappedH = true; }
          if (handle.includes("e") && Math.abs(right - 1) < SNAP_THRESHOLD) { right = 1; snapVPos = 1; snappedH = true; }
          if (handle.includes("n") && Math.abs(top) < SNAP_THRESHOLD) { top = 0; snapHPos = 0; snappedV = true; }
          if (handle.includes("s") && Math.abs(bottom - 1) < SNAP_THRESHOLD) { bottom = 1; snapHPos = 1; snappedV = true; }
          if (lockAspect && (snappedH || snappedV)) {
            applyAspect(snappedV && !snappedH);
          } else {
            w = Math.max(0.04, right - left);
            h = Math.max(0.04, bottom - top);
            if (handle.includes("w")) left = right - w;
            if (handle.includes("n")) top = bottom - h;
          }
        }

        next.x = left;
        next.y = top;
        next.w = w;
        next.h = h;
      }
    }

    this._setSnapGuides(snapVPos, snapHPos);
    this.drag.latestTr = next;
    this.onLiveTransform(srcId, next);
    this.syncOverlay();
  }

  _onPointerUp() {
    if (!this.drag) return;
    const { srcId, moved, latestTr } = this.drag;
    this.drag = null;
    this.boxEl.classList.remove("cropping");
    this._setSnapGuides(null, null);
    if (moved && latestTr) {
      this.onCommitTransform(srcId, latestTr);
    }
  }

  _setSnapGuides(v, h) {
    if (v !== null) {
      this.snapV.hidden = false;
      this.snapV.style.left = `${v * 100}%`;
    } else {
      this.snapV.hidden = true;
    }
    if (h !== null) {
      this.snapH.hidden = false;
      this.snapH.style.top = `${h * 100}%`;
    } else {
      this.snapH.hidden = true;
    }
  }

  syncOverlay() {
    if (!this.hostFrame) return;
    const scene = this.getScene();
    const selId = this.getSelectedSourceId();
    const sources = getSceneSources(scene);
    const src = selId ? sources.find((s) => s.id === selId && s.visible !== false && isVisualSource(s)) : null;

    if (!src) {
      this.boxEl.hidden = true;
      this.toolbarEl.hidden = true;
      return;
    }

    const tr = normalizeTransform(src, sources);
    const { w: cw, h: ch } = this.getCanvasResolution();
    const pxW = Math.round(tr.w * cw);
    const pxH = Math.round(tr.h * ch);

    this.boxEl.hidden = false;
    this.boxEl.classList.toggle("is-locked", Boolean(src.locked));
    this.boxEl.style.left = `${tr.x * 100}%`;
    this.boxEl.style.top = `${tr.y * 100}%`;
    this.boxEl.style.width = `${tr.w * 100}%`;
    this.boxEl.style.height = `${tr.h * 100}%`;
    this.boxEl.style.transform = tr.rotation ? `rotate(${tr.rotation}deg)` : "";

    const hasCrop = tr.cropL > 0 || tr.cropR > 0 || tr.cropT > 0 || tr.cropB > 0;
    this.badgeEl.textContent = `${src.name}${src.locked ? " · Locked" : ""}${hasCrop ? " · Cropped" : ""} · ${pxW}×${pxH}`;
    this.badgeEl.classList.toggle("label-inside", tr.y < 0.045);

    this.toolbarEl.hidden = false;
    this.toolbarEl.querySelector(".gt-name").textContent = src.name;
    this.toolbarEl.querySelector(".gt-dims").textContent = `${pxW}×${pxH}`;
    const lockBtn = this.toolbarEl.querySelector('[data-gt="lock"]');
    if (lockBtn) {
      lockBtn.textContent = src.locked ? "Unlock" : "Lock";
      lockBtn.classList.toggle("active", Boolean(src.locked));
    }
  }

  destroy() {
    document.removeEventListener("pointermove", this._boundPointerMove);
    document.removeEventListener("pointerup", this._boundPointerUp);
    document.removeEventListener("pointercancel", this._boundPointerUp);
    document.removeEventListener("click", this._boundDocClick);
    this.overlay?.remove();
    this.contextMenu?.remove();
  }
}
