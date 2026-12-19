// Photo editor: layers, free transform, pan/zoom, effects, AI cut-out, inpainting & creative tools.
import * as realAi from './ai.js';
import { mk, cloneCanvas, tintMask, applyKeep, applyRemove, cropObject, trimAlpha } from './mask.js';
import { inpaintTelea } from './inpaint.js';
import { createStickerOutline, applyLayerFilters } from './effects.js';
import { createTextLayerCanvas } from './text-layer.js';
import { createShapeCanvas } from './shapes.js';
import {
  rasterizeRect,
  rasterizeEllipse,
  rasterizePolygon,
  magicWandFill,
  combineMasks,
  invertMask,
  featherMask,
  extractBoundarySegments,
  expandMask,
  contractMask,
  smoothMask,
  fillMaskHoles
} from './selection.js';
import { removeChromaBackground } from './chroma.js';
import { cleanAlphaEdges } from './alpha-clean.js';

const rotv = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const CURSORS = { '-1,-1': 'nwse-resize', '1,1': 'nwse-resize', '1,-1': 'nesw-resize', '-1,1': 'nesw-resize', '0,-1': 'ns-resize', '0,1': 'ns-resize', '1,0': 'ew-resize', '-1,0': 'ew-resize' };
let uid = 1;

export function initEditor({ $, onSend, save }) {
  const AI = globalThis.__hoodAI || realAi;
  const cv = $('edcv'), x = cv.getContext('2d');
  const S = {
    W: 1080, H: 1350, bg: '', layers: [], sel: -1, tool: 'move',
    pts: [], lab: [], mask: null, tint: null, mlayer: null, maskW: 0, maskH: 0,
    busy: false, zoom: 1, panX: 0, panY: 0, spaceDown: false,
    granularity: 'whole', detections: [], hoverDetect: -1, activeDetect: -1,
    selMode: 'new', selFeather: 0, wandTol: 32, wandContig: true,
    selSegments: [], antOffset: 0, selDrag: null
  };
  let hist = [], redo = [], drag = null, mouse = null, raf = 0, checker = null;
  let inpaintMask = null;

  const cur = () => S.layers[S.sel] || null;
  const inval = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
  const say = t => { $('edStatus').textContent = t; };
  const kScale = () => { const r = cv.getBoundingClientRect(); return r.width ? cv.width / r.width : 1; };

  const pos = e => {
    const r = cv.getBoundingClientRect(), k = r.width ? cv.width / r.width : 1;
    const rawX = (e.clientX - r.left) * k;
    const rawY = (e.clientY - r.top) * k;
    return {
      x: (rawX - S.panX) / S.zoom,
      y: (rawY - S.panY) / S.zoom
    };
  };

  // ---------- history ----------
  const snap = () => ({ layers: S.layers.map(l => ({ ...l })), sel: S.sel });
  function push() { hist.push(snap()); if (hist.length > 40) hist.shift(); redo = []; }
  function restore(s) { S.layers = s.layers.map(l => ({ ...l })); S.sel = Math.min(s.sel, S.layers.length - 1); clearSeg(); list(); props(); inval(); }
  function undo() { if (!hist.length) return; redo.push(snap()); restore(hist.pop()); }
  function redoIt() { if (!redo.length) return; hist.push(snap()); restore(redo.pop()); }

  // ---------- layers ----------
  function addLayer(source, name, kind = 'image') {
    const w0 = source.naturalWidth || source.width, h0 = source.naturalHeight || source.height;
    const sc = Math.min(1, 4096 / Math.max(w0, h0)), src = mk(Math.max(1, Math.round(w0 * sc)), Math.max(1, Math.round(h0 * sc)));
    src.getContext('2d').drawImage(source, 0, 0, src.width, src.height);
    const f = Math.min(1, S.W / src.width, S.H / src.height);
    push();
    S.layers.push({
      id: uid++, name: name || 'طبقة ' + uid, src, orig: src, ver: 0,
      x: S.W / 2, y: S.H / 2, w: src.width * f, h: src.height * f,
      rot: 0, fx: false, op: 1, vis: true, blend: 'source-over',
      bright: 100, contrast: 100, saturate: 100, blur: 0,
      invert: false, grayscale: false, sepia: false,
      strokeW: 0, strokeC: '#ffffff', shadowB: 0, shadowC: '#000000',
      kind
    });
    S.sel = S.layers.length - 1; clearSeg(); list(); props(); inval();
  }

  function loadFile(f) {
    const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { addLayer(im, f.name.replace(/\.[^.]+$/, '')); URL.revokeObjectURL(u); };
    im.src = u;
  }

  function select(i) { if (S.sel !== i) { S.sel = i; clearSeg(); } list(); props(); renderDetectUI(); inval(); }
  function removeLayer() { const L = cur(); if (!L) return; push(); S.layers.splice(S.sel, 1); S.sel = Math.min(S.sel, S.layers.length - 1); S.detections = S.detections.filter(d => S.layers.some(l => l.id === d.layerId)); clearSeg(); list(); props(); renderDetectUI(); inval(); }
  function moveLayer(d) { const i = S.sel, j = i + d; if (!cur() || j < 0 || j >= S.layers.length) return; push(); [S.layers[i], S.layers[j]] = [S.layers[j], S.layers[i]]; S.sel = j; list(); inval(); }
  function dup() { const L = cur(); if (!L) return; push(); S.layers.splice(S.sel + 1, 0, { ...L, id: uid++, name: L.name + ' نسخة', x: L.x + 24, y: L.y + 24 }); S.sel++; list(); props(); inval(); }

  function list() {
    const box = $('edList'); box.innerHTML = '';
    S.layers.map((L, i) => [L, i]).reverse().forEach(([L, i]) => {
      const row = document.createElement('div'); row.className = 'lrow' + (i === S.sel ? ' sel' : '');
      const th = mk(40, 40), t = th.getContext('2d'), s = Math.min(40 / L.src.width, 40 / L.src.height);
      t.drawImage(L.src, (40 - L.src.width * s) / 2, (40 - L.src.height * s) / 2, L.src.width * s, L.src.height * s); th.className = 'lth';
      const nm = document.createElement('span'); nm.textContent = L.name;
      const eye = document.createElement('button'); eye.textContent = L.vis ? '👁' : '—'; eye.title = 'إظهار / إخفاء';
      eye.onclick = e => { e.stopPropagation(); push(); L.vis = !L.vis; list(); inval(); };
      row.append(th, nm, eye); row.onclick = () => select(i); box.appendChild(row);
    });
    if (!S.layers.length) box.textContent = 'لا توجد طبقات. أضف صورة أو نص أو سهم أو الصق (Ctrl+V).';
  }

  function props() {
    const L = cur();
    $('edOp').value = L ? L.op : 1;
    $('edBl').value = L ? L.blend : 'source-over';
    $('edRot').value = L ? Math.round(L.rot * 180 / Math.PI) : 0;
    $('edBright').value = L ? (L.bright ?? 100) : 100;
    $('edContrast').value = L ? (L.contrast ?? 100) : 100;
    $('edSat').value = L ? (L.saturate ?? 100) : 100;
    $('edBlur').value = L ? (L.blur ?? 0) : 0;
    $('edStrokeW').value = L ? (L.strokeW ?? 0) : 0;
    $('edStrokeC').value = L ? (L.strokeC || '#ffffff') : '#ffffff';
    $('edShadowB').value = L ? (L.shadowB ?? 0) : 0;
    $('edShadowC').value = L ? (L.shadowC || '#000000') : '#000000';
    $('edInvert').checked = L ? !!L.invert : false;
    $('edGrayscale').checked = L ? !!L.grayscale : false;
    $('edSepia').checked = L ? !!L.sepia : false;
  }

  // ---------- geometry ----------
  const toSrc = (L, p) => { const [lx, ly] = rotv(p.x - L.x, p.y - L.y, -L.rot); return [((L.fx ? -lx : lx) / L.w + 0.5) * L.src.width, (ly / L.h + 0.5) * L.src.height]; };
  const fromSrc = (L, u, v) => { let lx = (u / L.src.width - 0.5) * L.w; if (L.fx) lx = -lx; const [dx, dy] = rotv(lx, (v / L.src.height - 0.5) * L.h, L.rot); return [L.x + dx, L.y + dy]; };
  const alphaAt = (L, u, v) => (u < 0 || v < 0 || u >= L.src.width || v >= L.src.height) ? 0 : L.src.getContext('2d').getImageData(Math.floor(u), Math.floor(v), 1, 1).data[3];
  function topAt(p) {
    for (let i = S.layers.length - 1; i >= 0; i--) { const L = S.layers[i]; if (!L.vis) continue; const [u, v] = toSrc(L, p); if (alphaAt(L, u, v) > 12) return i; }
    return -1;
  }
  const handlePos = (L, hd) => { const [dx, dy] = rotv(hd[0] * L.w / 2, hd[1] * L.h / 2, L.rot); return [L.x + dx, L.y + dy]; };
  const rotPos = (L, k) => { const [dx, dy] = rotv(0, -L.h / 2 - 34 * k, L.rot); return [L.x + dx, L.y + dy]; };
  function hitHandle(p) {
    const L = cur(); if (!L || S.tool !== 'move') return null; const k = kScale() / S.zoom, r = 15 * k;
    const [rx, ry] = rotPos(L, k); if (Math.hypot(p.x - rx, p.y - ry) < r) return { rotate: true };
    for (const hd of HANDLES) { const [hx, hy] = handlePos(L, hd); if (Math.hypot(p.x - hx, p.y - hy) < r) return { sx: hd[0], sy: hd[1] }; }
    return null;
  }
  function hitDetection(p) {
    const L = cur(); if (!L || !S.detections.length) return null;
    const [u, v] = toSrc(L, p);
    const matches = S.detections
      .filter(d => d.layerId === L.id && u >= d.box[0] && u <= d.box[2] && v >= d.box[1] && v <= d.box[3])
      .sort((a, b) => (a.w * a.h) - (b.w * b.h));
    return matches[0] || null;
  }

  // ---------- painting ----------
  function checkerPat(c) {
    if (!checker) { checker = mk(32, 32); const t = checker.getContext('2d'); t.fillStyle = '#1e2238'; t.fillRect(0, 0, 32, 32); t.fillStyle = '#2a3050'; t.fillRect(0, 0, 16, 16); t.fillRect(16, 16, 16, 16); }
    return c.createPattern(checker, 'repeat');
  }
  function scene(c, ui) {
    c.clearRect(0, 0, S.W, S.H);
    if (S.bg) { c.fillStyle = S.bg; c.fillRect(0, 0, S.W, S.H); } else if (ui) { c.fillStyle = checkerPat(c); c.fillRect(0, 0, S.W, S.H); }
    for (const L of S.layers) {
      if (!L.vis) continue;
      c.save(); c.globalAlpha = L.op; c.globalCompositeOperation = L.blend;

      const filt = applyLayerFilters(c, L);
      if (filt !== 'none') c.filter = filt;

      if (L.shadowB > 0) {
        c.shadowColor = L.shadowC || '#000000';
        c.shadowBlur = L.shadowB;
      }

      c.translate(L.x, L.y); c.rotate(L.rot); c.scale(L.fx ? -1 : 1, 1);
      const drawSrc = L.strokeW > 0 ? createStickerOutline(L.src, L.strokeW, L.strokeC) : L.src;
      c.drawImage(drawSrc, -L.w / 2, -L.h / 2, L.w, L.h);

      if (filt !== 'none') c.filter = 'none';
      c.shadowBlur = 0;

      if (ui && S.tint && S.mlayer === L.id) {
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
        c.drawImage(S.tint, -L.w / 2, -L.h / 2, L.w, L.h);
      }
      c.restore();
    }
  }

  function paint() {
    if (cv.width !== S.W) cv.width = S.W;
    if (cv.height !== S.H) cv.height = S.H;

    x.save();
    x.translate(S.panX, S.panY);
    x.scale(S.zoom, S.zoom);

    scene(x, true);
    const L = cur(), k = kScale() / S.zoom;
    if (L && L.vis) {
      if (S.tool === 'move') {
        x.save(); x.lineWidth = 2 * k; x.strokeStyle = '#7c6fff'; x.fillStyle = '#fff';
        x.beginPath(); HANDLES.filter((_, i) => i % 2 === 0).forEach((hd, i) => { const [hx, hy] = handlePos(L, hd); i ? x.lineTo(hx, hy) : x.moveTo(hx, hy); }); x.closePath(); x.stroke();
        for (const hd of HANDLES) { const [hx, hy] = handlePos(L, hd); x.beginPath(); x.rect(hx - 7 * k, hy - 7 * k, 14 * k, 14 * k); x.fill(); x.stroke(); }
        const [rx, ry] = rotPos(L, k), [tx, ty] = handlePos(L, [0, -1]);
        x.beginPath(); x.moveTo(tx, ty); x.lineTo(rx, ry); x.stroke(); x.beginPath(); x.arc(rx, ry, 8 * k, 0, 7); x.fill(); x.stroke(); x.restore();
      }
      S.pts.forEach((pt, i) => { if (S.mlayer !== L.id) return; const [px, py] = fromSrc(L, pt[0], pt[1]); x.beginPath(); x.arc(px, py, 9 * k, 0, 7); x.fillStyle = S.lab[i] ? '#2ee59d' : '#ff4d5e'; x.fill(); x.lineWidth = 2 * k; x.strokeStyle = '#fff'; x.stroke(); });
      if (S.detections.length > 0) {
        const layerDets = S.detections.filter(d => d.layerId === L.id);
        for (const det of layerDets) {
          const [x0, y0, x1, y1] = det.box;
          const p0 = fromSrc(L, x0, y0), p1 = fromSrc(L, x1, y0), p2 = fromSrc(L, x1, y1), p3 = fromSrc(L, x0, y1);
          const isActive = det.id === S.activeDetect;
          const isHover = det.id === S.hoverDetect;

          x.save();
          x.beginPath();
          x.moveTo(p0[0], p0[1]); x.lineTo(p1[0], p1[1]); x.lineTo(p2[0], p2[1]); x.lineTo(p3[0], p3[1]);
          x.closePath();

          if (isActive) {
            x.setLineDash([]);
            x.lineWidth = 2.5 * k;
            x.strokeStyle = '#2ee59d';
            x.fillStyle = 'rgba(46, 229, 157, 0.16)';
            x.fill();
            x.stroke();
          } else if (isHover) {
            x.setLineDash([4 * k, 3 * k]);
            x.lineWidth = 2 * k;
            x.strokeStyle = '#00f2fe';
            x.fillStyle = 'rgba(0, 242, 254, 0.12)';
            x.fill();
            x.stroke();
          } else {
            x.setLineDash([6 * k, 4 * k]);
            x.lineWidth = 1.5 * k;
            x.strokeStyle = 'rgba(124, 111, 255, 0.75)';
            x.stroke();
          }

          const midTopX = (p0[0] + p1[0]) / 2;
          const midTopY = (p0[1] + p1[1]) / 2;
          const labelText = (det.icon || '📦') + ' ' + (det.arabicLabel || det.label);
          x.setLineDash([]);
          x.font = 'bold ' + Math.max(11, Math.round(12 * k)) + 'px Cairo, sans-serif';
          const txtW = x.measureText(labelText).width;
          const padX = 8 * k, pillW = txtW + padX * 2, pillH = 20 * k;
          const pillX = midTopX - pillW / 2, pillY = midTopY - pillH - 4 * k;

          x.fillStyle = isActive ? '#0e2b1d' : isHover ? '#0c2238' : '#171b30';
          x.strokeStyle = isActive ? '#2ee59d' : isHover ? '#00f2fe' : '#282f50';
          x.lineWidth = 1 * k;
          x.beginPath();
          if (x.roundRect) {
            x.roundRect(pillX, pillY, pillW, pillH, 4 * k);
          } else {
            x.rect(pillX, pillY, pillW, pillH);
          }
          x.fill();
          x.stroke();

          x.fillStyle = isActive ? '#2ee59d' : isHover ? '#00f2fe' : '#f0f2fd';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(labelText, midTopX, pillY + pillH / 2);
          x.restore();
        }
      }

      if (S.mask && S.mlayer === L.id && S.selSegments && S.selSegments.length > 0) {
        x.save();
        x.translate(L.x, L.y);
        x.rotate(L.rot);
        x.scale(L.fx ? -1 : 1, 1);
        const sx = L.w / L.src.width;
        const sy = L.h / L.src.height;

        x.beginPath();
        for (let i = 0; i < S.selSegments.length; i++) {
          const seg = S.selSegments[i];
          const px0 = (seg.x0 - L.src.width / 2) * sx;
          const py0 = (seg.y0 - L.src.height / 2) * sy;
          const px1 = (seg.x1 - L.src.width / 2) * sx;
          const py1 = (seg.y1 - L.src.height / 2) * sy;
          x.moveTo(px0, py0);
          x.lineTo(px1, py1);
        }

        // Pass 1: Solid black dash
        x.lineWidth = 1.5 * k;
        x.setLineDash([5 * k, 5 * k]);
        x.lineDashOffset = -S.antOffset * k;
        x.strokeStyle = '#000000';
        x.stroke();

        // Pass 2: Interleaved white dash
        x.lineDashOffset = (-S.antOffset + 5) * k;
        x.strokeStyle = '#ffffff';
        x.stroke();
        x.restore();
      }
    }

    if (S.selDrag) {
      x.save();
      x.setLineDash([5 * k, 4 * k]);
      x.lineWidth = 1.5 * k;
      if (['rect', 'box-sam'].includes(S.selDrag.type)) {
        const minX = Math.min(S.selDrag.x0, S.selDrag.x1);
        const maxX = Math.max(S.selDrag.x0, S.selDrag.x1);
        const minY = Math.min(S.selDrag.y0, S.selDrag.y1);
        const maxY = Math.max(S.selDrag.y0, S.selDrag.y1);
        x.strokeStyle = S.selDrag.type === 'box-sam' ? '#2ee59d' : '#00f2fe';
        x.fillStyle = S.selDrag.type === 'box-sam' ? 'rgba(46, 229, 157, 0.16)' : 'rgba(0, 242, 254, 0.14)';
        x.fillRect(minX, minY, maxX - minX, maxY - minY);
        x.strokeRect(minX, minY, maxX - minX, maxY - minY);
      } else if (S.selDrag.type === 'ellipse') {
        const minX = Math.min(S.selDrag.x0, S.selDrag.x1);
        const maxX = Math.max(S.selDrag.x0, S.selDrag.x1);
        const minY = Math.min(S.selDrag.y0, S.selDrag.y1);
        const maxY = Math.max(S.selDrag.y0, S.selDrag.y1);
        const rx = (maxX - minX) / 2, ry = (maxY - minY) / 2;
        if (rx > 0 && ry > 0) {
          x.strokeStyle = '#00f2fe';
          x.fillStyle = 'rgba(0, 242, 254, 0.14)';
          x.beginPath();
          x.ellipse(minX + rx, minY + ry, rx, ry, 0, 0, Math.PI * 2);
          x.fill();
          x.stroke();
        }
      } else if (['lasso', 'poly'].includes(S.selDrag.type) && S.selDrag.points.length > 0) {
        x.strokeStyle = '#00f2fe';
        x.fillStyle = 'rgba(0, 242, 254, 0.12)';
        x.beginPath();
        x.moveTo(S.selDrag.points[0].x, S.selDrag.points[0].y);
        for (let i = 1; i < S.selDrag.points.length; i++) {
          x.lineTo(S.selDrag.points[i].x, S.selDrag.points[i].y);
        }
        if (S.selDrag.type === 'poly' && mouse) {
          x.lineTo(mouse.x, mouse.y);
        }
        if (S.selDrag.type === 'lasso') x.closePath();
        x.fill();
        x.stroke();

        if (S.selDrag.type === 'poly') {
          for (let i = 0; i < S.selDrag.points.length; i++) {
            const pt = S.selDrag.points[i];
            x.fillStyle = i === 0 ? '#2ee59d' : '#ffffff';
            x.beginPath();
            x.arc(pt.x, pt.y, (i === 0 ? 5 : 3) * k, 0, Math.PI * 2);
            x.fill();
            x.strokeStyle = '#000000';
            x.lineWidth = 1 * k;
            x.stroke();
          }
        }
      }
      x.restore();
    }
    if (mouse && ['erase', 'restore', 'inpaint'].includes(S.tool)) {
      x.beginPath(); x.arc(mouse.x, mouse.y, (+$('edBrush').value / 2) / S.zoom, 0, 7);
      x.lineWidth = 2 * k;
      x.strokeStyle = S.tool === 'erase' ? '#ff4d5e' : S.tool === 'restore' ? '#2ee59d' : '#ffd23f';
      x.stroke();
    }
    x.restore();
  }

  // ---------- pointer interaction ----------
  function stamp(L, p) {
    const [u, v] = toSrc(L, p), r = (+$('edBrush').value / 2) / (L.w / L.src.width), c = L.src.getContext('2d');
    c.save(); c.beginPath(); c.arc(u, v, r, 0, 7);
    if (S.tool === 'erase') {
      c.globalCompositeOperation = 'destination-out'; c.fill();
    } else if (S.tool === 'restore') {
      c.clip(); c.clearRect(0, 0, L.src.width, L.src.height); c.drawImage(L.orig, 0, 0, L.src.width, L.src.height);
    } else if (S.tool === 'inpaint' && inpaintMask) {
      const mc = inpaintMask.getContext('2d');
      mc.save(); mc.fillStyle = '#ffffff'; mc.beginPath(); mc.arc(u, v, r, 0, 7); mc.fill(); mc.restore();
    }
    c.restore();
  }

  function stroke(L, a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(2, +$('edBrush').value / 6)));
    for (let i = 1; i <= n; i++) stamp(L, { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n });
  }

  cv.addEventListener('contextmenu', e => {
    if (['seg', 'poly'].includes(S.tool)) {
      e.preventDefault();
      if (S.tool === 'poly' && S.selDrag && S.selDrag.type === 'poly') {
        S.selDrag = null;
        inval();
        say('تم إلغاء رسم الحبل المضلع.');
      }
    }
  });

  cv.addEventListener('pointerdown', e => {
    if (e.button === 1 || (e.button === 0 && S.spaceDown)) {
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      drag = { type: 'pan', x0: e.clientX, y0: e.clientY, panX0: S.panX, panY0: S.panY };
      return;
    }
    if (e.button && !(S.tool === 'seg' && e.button === 2)) return;
    try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const p = pos(e); mouse = p;
    if (e.button === 0 && S.detections.length > 0 && (S.tool === 'seg' || S.tool === 'move')) {
      const hitDet = hitDetection(p);
      if (hitDet) {
        selectDetection(hitDet);
        return;
      }
    }
    if (S.tool === 'move') {
      const h = hitHandle(p);
      if (h) { push(); const L = cur(); drag = { type: h.rotate ? 'rotate' : 'scale', h, L0: { x: L.x, y: L.y, w: L.w, h: L.h, rot: L.rot } }; return; }
      const i = topAt(p);
      if (i < 0) { select(-1); return; }
      select(i); push(); const L = cur(); drag = { type: 'move', p0: p, L0: { x: L.x, y: L.y } };
    } else if (['rect', 'ellipse', 'box-sam'].includes(S.tool)) {
      const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; }
      const mode = (e.shiftKey && e.altKey) ? 'intersect' : e.shiftKey ? 'add' : e.altKey ? 'subtract' : S.selMode;
      S.selDrag = { type: S.tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y, mode };
      inval();
    } else if (S.tool === 'lasso') {
      const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; }
      const mode = (e.shiftKey && e.altKey) ? 'intersect' : e.shiftKey ? 'add' : e.altKey ? 'subtract' : S.selMode;
      S.selDrag = { type: 'lasso', points: [{ x: p.x, y: p.y }], mode };
      inval();
    } else if (S.tool === 'poly') {
      const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; }
      const mode = (e.shiftKey && e.altKey) ? 'intersect' : e.shiftKey ? 'add' : e.altKey ? 'subtract' : S.selMode;
      if (!S.selDrag || S.selDrag.type !== 'poly') {
        S.selDrag = { type: 'poly', points: [{ x: p.x, y: p.y }], mode };
        inval();
      } else {
        const p0 = S.selDrag.points[0];
        const dist = Math.hypot(p.x - p0.x, p.y - p0.y);
        if (S.selDrag.points.length >= 3 && dist < (16 / S.zoom)) {
          finishPolySelection(L);
        } else {
          S.selDrag.points.push({ x: p.x, y: p.y });
          inval();
        }
      }
    } else if (S.tool === 'wand') {
      const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; }
      const [u, v] = toSrc(L, p);
      const su = Math.floor(u), sv = Math.floor(v);
      if (su >= 0 && su < L.src.width && sv >= 0 && sv < L.src.height) {
        const ctx = L.src.getContext('2d');
        const imgData = ctx.getImageData(0, 0, L.src.width, L.src.height);
        const mode = (e.shiftKey && e.altKey) ? 'intersect' : e.shiftKey ? 'add' : e.altKey ? 'subtract' : S.selMode;
        const wandMask = magicWandFill(imgData, su, sv, { tolerance: S.wandTol, contiguous: S.wandContig });
        push();
        const prevMode = S.selMode;
        S.selMode = mode;
        commitSelection(wandMask, L.src.width, L.src.height, L);
        S.selMode = prevMode;
        say('تم التحديد بالعصا السحرية.');
      }
    } else if (S.tool === 'erase' || S.tool === 'restore') {
      const L = cur(); if (!L) return; push(); L.src = cloneCanvas(L.src); L.ver++; drag = { type: 'paint', last: p }; stamp(L, p); inval();
    } else if (S.tool === 'inpaint') {
      const L = cur(); if (!L) return;
      push();
      inpaintMask = mk(L.src.width, L.src.height);
      drag = { type: 'inpaint', last: p }; stamp(L, p); inval();
    } else if (S.tool === 'seg') {
      const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; } addPoint(L, p, e.shiftKey || e.button === 2);
    }
  });

  cv.addEventListener('pointermove', e => {
    const p = pos(e); mouse = p; const L = cur();
    if (S.selDrag) {
      if (['rect', 'ellipse', 'box-sam'].includes(S.selDrag.type)) {
        let x1 = p.x, y1 = p.y;
        if (e.shiftKey && S.selDrag.type !== 'box-sam') {
          const dx = x1 - S.selDrag.x0, dy = y1 - S.selDrag.y0;
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          x1 = S.selDrag.x0 + (dx >= 0 ? side : -side);
          y1 = S.selDrag.y0 + (dy >= 0 ? side : -side);
        }
        S.selDrag.x1 = x1;
        S.selDrag.y1 = y1;
        inval();
        return;
      }
      if (S.selDrag.type === 'lasso') {
        const pts = S.selDrag.points;
        const last = pts[pts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) >= 3 / S.zoom) {
          pts.push({ x: p.x, y: p.y });
          inval();
        }
        return;
      }
      if (S.selDrag.type === 'poly') {
        inval();
        return;
      }
    }
    if (!drag) {
      if (S.spaceDown) { cv.style.cursor = 'grab'; return; }
      if (S.detections.length > 0) {
        const hitDet = hitDetection(p);
        if (hitDet) {
          if (S.hoverDetect !== hitDet.id) { S.hoverDetect = hitDet.id; inval(); }
          cv.style.cursor = 'pointer';
          return;
        } else if (S.hoverDetect !== -1) {
          S.hoverDetect = -1;
          inval();
        }
      }
      const h = hitHandle(p);
      const isSelTool = ['rect', 'ellipse', 'lasso', 'poly', 'box-sam', 'seg'].includes(S.tool);
      cv.style.cursor = S.tool === 'move' ? (h ? (h.rotate ? 'grab' : CURSORS[h.sx + ',' + h.sy]) : 'default') : S.tool === 'wand' ? 'pointer' : isSelTool ? 'crosshair' : 'none';
      inval(); return;
    }
    if (drag.type === 'pan') {
      S.panX = drag.panX0 + (e.clientX - drag.x0) * kScale();
      S.panY = drag.panY0 + (e.clientY - drag.y0) * kScale();
      inval(); return;
    }
    if (!L) return;
    if (drag.type === 'move') { L.x = drag.L0.x + p.x - drag.p0.x; L.y = drag.L0.y + p.y - drag.p0.y; }
    else if (drag.type === 'rotate') { let a = Math.atan2(p.y - drag.L0.y, p.x - drag.L0.x) + Math.PI / 2; if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); L.rot = a; props(); }
    else if (drag.type === 'scale') {
      const { h, L0 } = drag, pl = rotv(p.x - L0.x, p.y - L0.y, -L0.rot), fc = e.altKey, uni = h.sx && h.sy && ($('edLock').checked !== e.shiftKey);
      let nw = L0.w, nh = L0.h;
      if (h.sx) nw = Math.max(12, fc ? 2 * h.sx * pl[0] : h.sx * pl[0] + L0.w / 2);
      if (h.sy) nh = Math.max(12, fc ? 2 * h.sy * pl[1] : h.sy * pl[1] + L0.h / 2);
      if (uni) { const s = Math.max(nw / L0.w, nh / L0.h); nw = L0.w * s; nh = L0.h * s; }
      const cx = h.sx && !fc ? h.sx * (nw - L0.w) / 2 : 0, cy = h.sy && !fc ? h.sy * (nh - L0.h) / 2 : 0, [dx, dy] = rotv(cx, cy, L0.rot);
      L.w = nw; L.h = nh; L.x = L0.x + dx; L.y = L0.y + dy;
    } else if (drag.type === 'paint' || drag.type === 'inpaint') {
      stroke(L, drag.last, p); drag.last = p;
    }
    inval();
  });

  const end = () => {
    if (S.selDrag && ['rect', 'ellipse'].includes(S.selDrag.type)) {
      const L = cur();
      if (L) {
        const x0 = Math.min(S.selDrag.x0, S.selDrag.x1);
        const x1 = Math.max(S.selDrag.x0, S.selDrag.x1);
        const y0 = Math.min(S.selDrag.y0, S.selDrag.y1);
        const y1 = Math.max(S.selDrag.y0, S.selDrag.y1);
        if (Math.abs(x1 - x0) >= 3 && Math.abs(y1 - y0) >= 3) {
          const [u0, v0] = toSrc(L, { x: x0, y: y0 });
          const [u1, v1] = toSrc(L, { x: x1, y: y1 });
          const su0 = Math.min(u0, u1), su1 = Math.max(u0, u1);
          const sv0 = Math.min(v0, v1), sv1 = Math.max(v0, v1);
          let newMask;
          if (S.selDrag.type === 'rect') {
            newMask = rasterizeRect(L.src.width, L.src.height, { x0: su0, y0: sv0, x1: su1, y1: sv1 });
          } else {
            newMask = rasterizeEllipse(L.src.width, L.src.height, { x0: su0, y0: sv0, x1: su1, y1: sv1 });
          }
          push();
          const prevMode = S.selMode;
          S.selMode = S.selDrag.mode || S.selMode;
          commitSelection(newMask, L.src.width, L.src.height, L);
          S.selMode = prevMode;
          say('تم التحديد.');
        }
      }
      S.selDrag = null;
      inval();
    } else if (S.selDrag && S.selDrag.type === 'lasso') {
      const L = cur();
      if (L && S.selDrag.points.length >= 3) {
        const srcPts = S.selDrag.points.map(pt => {
          const [u, v] = toSrc(L, pt);
          return { x: u, y: v };
        });
        const newMask = rasterizePolygon(L.src.width, L.src.height, srcPts);
        push();
        const prevMode = S.selMode;
        S.selMode = S.selDrag.mode || S.selMode;
        commitSelection(newMask, L.src.width, L.src.height, L);
        S.selMode = prevMode;
        say('تم التحديد بالحبل الحر.');
      }
      S.selDrag = null;
      inval();
    } else if (S.selDrag && S.selDrag.type === 'box-sam') {
      const L = cur();
      if (L) {
        const x0 = Math.min(S.selDrag.x0, S.selDrag.x1);
        const x1 = Math.max(S.selDrag.x0, S.selDrag.x1);
        const y0 = Math.min(S.selDrag.y0, S.selDrag.y1);
        const y1 = Math.max(S.selDrag.y0, S.selDrag.y1);
        if (Math.abs(x1 - x0) >= 6 && Math.abs(y1 - y0) >= 6) {
          const [u0, v0] = toSrc(L, { x: x0, y: y0 });
          const [u1, v1] = toSrc(L, { x: x1, y: y1 });
          const box = [Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1)];
          const mode = S.selDrag.mode || S.selMode;
          S.selDrag = null;
          inval();
          guarded('جاري تحديد المربع بالذكاء الاصطناعي…', async () => {
            const r = await AI.segment(L.src, L.id + ':' + L.ver, null, null, prog, {
              box,
              granularity: S.granularity
            });
            push();
            const prevMode = S.selMode;
            S.selMode = mode;
            commitSelection(r.mask, r.width, r.height, L);
            S.selMode = prevMode;
            say('تم التحديد الذكي للمربع.');
          });
          return;
        }
      }
      S.selDrag = null;
      inval();
    }
    if (drag && drag.type === 'inpaint') {
      const L = cur();
      if (L && inpaintMask) {
        say('جاري إزالة العنصر وتعبئة الخلفية…');
        const c = L.src.getContext('2d');
        const imgData = c.getImageData(0, 0, L.src.width, L.src.height);
        const maskData = inpaintMask.getContext('2d').getImageData(0, 0, L.src.width, L.src.height);
        inpaintTelea(imgData, maskData, 5);
        c.putImageData(imgData, 0, 0);
        L.ver++;
        say('تم معالجة الرقعة.');
        list();
      }
      inpaintMask = null;
    } else if (drag && drag.type === 'paint') {
      list();
    }
    drag = null; inval();
  };

  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { mouse = null; inval(); });
  cv.addEventListener('dblclick', () => {
    if (S.selDrag && S.selDrag.type === 'poly') {
      const L = cur();
      if (L) finishPolySelection(L);
    }
  });

  // Viewport Zoom & Pan
  function setEditorZoom(z) {
    if (z === 'fit') {
      S.zoom = 1; S.panX = 0; S.panY = 0;
      if ($('edZVal')) $('edZVal').textContent = 'ملاءمة';
    } else {
      S.zoom = Math.max(0.2, Math.min(5, z));
      if ($('edZVal')) $('edZVal').textContent = Math.round(S.zoom * 100) + '%';
    }
    inval();
  }

  if ($('edZFit')) $('edZFit').onclick = () => setEditorZoom('fit');
  if ($('edZ100')) $('edZ100').onclick = () => setEditorZoom(1);
  if ($('edZIn')) $('edZIn').onclick = () => setEditorZoom(S.zoom * 1.25);
  if ($('edZOut')) $('edZOut').onclick = () => setEditorZoom(S.zoom / 1.25);

  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.85;
    const newZoom = Math.max(0.2, Math.min(5, S.zoom * factor));
    const r = cv.getBoundingClientRect();
    const k = r.width ? cv.width / r.width : 1;
    const mx = (e.clientX - r.left) * k;
    const my = (e.clientY - r.top) * k;
    S.panX = mx - (mx - S.panX) * (newZoom / S.zoom);
    S.panY = my - (my - S.panY) * (newZoom / S.zoom);
    S.zoom = newZoom;
    if ($('edZVal')) $('edZVal').textContent = Math.round(S.zoom * 100) + '%';
    inval();
  }, { passive: false });

  // ---------- AI ----------
  const prog = p => { if (p && p.status === 'progress' && p.progress != null) say('تحميل النموذج… ' + Math.round(p.progress) + '%'); };
  async function guarded(label, fn) {
    if (S.busy) return; S.busy = true; say(label);
    try { await fn(); say('تم.'); } catch (err) { console.error(err); say('تعذّر: ' + ((err && err.message) || err) + ' — تأكد من الاتصال بالإنترنت.'); } finally { S.busy = false; inval(); }
  }
  let antRaf = 0;
  function antLoop() {
    if (S.mask && S.mlayer && S.selSegments && S.selSegments.length > 0) {
      S.antOffset = (S.antOffset + 0.35) % 12;
      paint();
      antRaf = requestAnimationFrame(antLoop);
    } else {
      antRaf = 0;
    }
  }
  function startAnts() {
    if (!antRaf) antRaf = requestAnimationFrame(antLoop);
  }

  function commitSelection(newMask, W, H, L) {
    if (!L) return;
    S.maskW = W;
    S.maskH = H;
    S.mlayer = L.id;
    let finalMask = newMask;
    if (S.selFeather > 0) {
      finalMask = featherMask(newMask, W, H, S.selFeather);
    }
    if (S.mask && S.mask.length === finalMask.length && S.selMode !== 'new') {
      S.mask = combineMasks(S.mask, finalMask, S.selMode);
    } else {
      S.mask = finalMask;
    }
    S.selSegments = extractBoundarySegments(S.mask, W, H);
    S.tint = tintMask(S.mask, W, H, [80, 140, 255]);
    startAnts();
    inval();
  }

  function finishPolySelection(L) {
    if (!S.selDrag || S.selDrag.type !== 'poly' || S.selDrag.points.length < 3) {
      S.selDrag = null;
      inval();
      return;
    }
    const srcPts = S.selDrag.points.map(pt => {
      const [u, v] = toSrc(L, pt);
      return { x: u, y: v };
    });
    const newMask = rasterizePolygon(L.src.width, L.src.height, srcPts);
    push();
    commitSelection(newMask, L.src.width, L.src.height, L);
    say('تم التحديد بالحبل المضلع.');
    S.selDrag = null;
    inval();
  }

  function invertSelection() {
    const L = cur();
    if (!L) return;
    if (!S.mask || S.mlayer !== L.id) {
      const full = new Uint8Array(L.src.width * L.src.height);
      full.fill(255);
      commitSelection(full, L.src.width, L.src.height, L);
      say('تم تحديد كامل الطبقة.');
      return;
    }
    push();
    S.mask = invertMask(S.mask);
    S.selSegments = extractBoundarySegments(S.mask, S.maskW, S.maskH);
    S.tint = tintMask(S.mask, S.maskW, S.maskH, [80, 140, 255]);
    startAnts();
    inval();
    say('تم عكس التحديد.');
  }

  function clearSeg() {
    S.pts = []; S.lab = []; S.mask = null; S.tint = null; S.mlayer = null; S.maskW = 0; S.maskH = 0;
    S.selSegments = []; S.activeDetect = -1; S.selDrag = null;
    if (antRaf) { cancelAnimationFrame(antRaf); antRaf = 0; }
    updateDetectChips();
  }
  function sameSize(c, ref) { if (c.width === ref.width && c.height === ref.height) return c; const o = mk(ref.width, ref.height); o.getContext('2d').drawImage(c, 0, 0, ref.width, ref.height); return o; }

  const removeBg = () => {
    const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; }
    const model = ($('edBgModel') && $('edBgModel').value) || 'briaai/RMBG-1.4';
    const modelLabel = model.includes('birefnet') ? 'BiRefNet' : (model.includes('RMBG') ? 'RMBG-1.4' : 'MODNet');
    const mode = ($('edBgMode') && $('edBgMode').value) || 'cutout';

    return guarded('جاري إزالة الخلفية بالذكاء الاصطناعي (' + modelLabel + ')…', async () => {
      const out = await AI.removeBackground(L.src, prog, model, { cleanEdges: true });
      push();

      if (mode === 'cutout') {
        const cutoutCanvas = sameSize(out, L.orig);
        const heroLayer = {
          id: uid++, name: L.name + ' ✂', src: cutoutCanvas, orig: cutoutCanvas, ver: 0,
          x: L.x, y: L.y, w: L.w, h: L.h,
          rot: L.rot, fx: L.fx, op: L.op, vis: true, blend: L.blend,
          bright: 100, contrast: 100, saturate: 100, blur: 0,
          invert: false, grayscale: false, sepia: false, strokeW: 0, strokeC: '#ffffff', shadowB: 0, shadowC: '#000000', kind: 'cutout'
        };
        S.layers.splice(S.layers.indexOf(L) + 1, 0, heroLayer);
        S.sel = S.layers.indexOf(L) + 1;
        say('تم عزل الموضوع لطبقة جديدة مع الحفاظ على الخلفية!');
      } else {
        L.src = sameSize(out, L.orig);
        L.ver++;
        say('تمت إزالة الخلفية وتنظيف الحواف من الطبقة الحالية.');
      }
      clearSeg();
      list();
      props();
      inval();
    });
  };

  function runInstantChroma() {
    const L = cur(); if (!L) { say('اختر طبقة صورة أولاً.'); return; }
    const mode = ($('edChromaMode') && $('edChromaMode').value) || 'green';
    const color = ($('edChromaColor') && $('edChromaColor').value) || '#00ff00';
    push();
    const c = cloneCanvas(L.src);
    const ctx = c.getContext('2d');
    const imgData = ctx.getImageData(0, 0, c.width, c.height);
    removeChromaBackground(imgData, {
      mode,
      color,
      tolerance: 32,
      smoothness: 12,
      spillSuppression: true
    });
    cleanAlphaEdges(imgData, { choke: 1, defringe: true, feather: 1 });
    ctx.putImageData(imgData, 0, 0);

    const bgMode = ($('edBgMode') && $('edBgMode').value) || 'cutout';
    if (bgMode === 'cutout') {
      const heroLayer = {
        id: uid++, name: L.name + ' ⚡', src: c, orig: c, ver: 0,
        x: L.x, y: L.y, w: L.w, h: L.h,
        rot: L.rot, fx: L.fx, op: L.op, vis: true, blend: L.blend,
        bright: 100, contrast: 100, saturate: 100, blur: 0,
        invert: false, grayscale: false, sepia: false, strokeW: 0, strokeC: '#ffffff', shadowB: 0, shadowC: '#000000', kind: 'cutout'
      };
      S.layers.splice(S.layers.indexOf(L) + 1, 0, heroLayer);
      S.sel = S.layers.indexOf(L) + 1;
      say('تمت إزالة الكروما الفورية (0ms) وعزل النتيجة لطبقة جديدة ⚡');
    } else {
      L.src = c;
      L.ver++;
      say('تمت إزالة الكروما الفورية (0ms) من الطبقة ⚡');
    }
    clearSeg();
    list();
    props();
    inval();
  }

  function expandSelection(px = 2) {
    const L = cur(); if (!L || !S.mask || S.mlayer !== L.id) { say('حدد منطقة أولاً.'); return; }
    push();
    S.mask = expandMask(S.mask, S.maskW, S.maskH, px);
    S.selSegments = extractBoundarySegments(S.mask, S.maskW, S.maskH);
    S.tint = tintMask(S.mask, S.maskW, S.maskH, [80, 140, 255]);
    inval();
    say('تم توسيع التحديد (+' + px + 'px).');
  }

  function contractSelection(px = 2) {
    const L = cur(); if (!L || !S.mask || S.mlayer !== L.id) { say('حدد منطقة أولاً.'); return; }
    push();
    S.mask = contractMask(S.mask, S.maskW, S.maskH, px);
    S.selSegments = extractBoundarySegments(S.mask, S.maskW, S.maskH);
    S.tint = tintMask(S.mask, S.maskW, S.maskH, [80, 140, 255]);
    inval();
    say('تم تقليص التحديد (-' + px + 'px).');
  }

  function smoothSelection(rad = 2) {
    const L = cur(); if (!L || !S.mask || S.mlayer !== L.id) { say('حدد منطقة أولاً.'); return; }
    push();
    S.mask = smoothMask(S.mask, S.maskW, S.maskH, rad);
    S.selSegments = extractBoundarySegments(S.mask, S.maskW, S.maskH);
    S.tint = tintMask(S.mask, S.maskW, S.maskH, [80, 140, 255]);
    inval();
    say('تم تنعيم حواف التحديد.');
  }

  function fillSelectionHoles() {
    const L = cur(); if (!L || !S.mask || S.mlayer !== L.id) { say('حدد منطقة أولاً.'); return; }
    push();
    S.mask = fillMaskHoles(S.mask, S.maskW, S.maskH);
    S.selSegments = extractBoundarySegments(S.mask, S.maskW, S.maskH);
    S.tint = tintMask(S.mask, S.maskW, S.maskH, [80, 140, 255]);
    inval();
    say('تم تعبئة الفراغات الداخلية في التحديد.');
  }

  async function autoSelectHero() {
    const L = cur(); if (!L) { say('اختر طبقة صورة أولاً.'); return; }
    return guarded('جاري البحث عن بطل الصورة والشخصيات وتحديدها…', async () => {
      let dets = S.detections.filter(d => d.layerId === L.id);
      if (!dets.length) {
        dets = await AI.detectObjects(L.src, prog);
        S.detections = (dets || []).map((d, idx) => ({ ...d, id: idx + 1, layerId: L.id }));
        renderDetectUI();
      }
      if (!S.detections.length) {
        say('لم يتم العثور على أشخاص أو عناصر واضحة في الصورة.');
        return;
      }
      const hero = AI.findHeroCharacter(S.detections.filter(d => d.layerId === L.id), L.src.width, L.src.height);
      if (!hero) {
        say('تعذّر تحديد الشخصية الرئيسية.');
        return;
      }
      await selectDetection(hero);
      say('👑 تم تحديد البطل بنجاح (' + (hero.arabicLabel || hero.label) + ')! اختر مؤثرات المصغرات للتطبيق فوراً.');
    });
  }

  function fxCutHero() {
    const L = cur();
    if (!L || !S.mask || S.mlayer !== L.id) {
      say('حدد البطل أولاً عبر "تحديد البطل تلقائياً" أو أدوات التحديد.');
      return;
    }
    push();
    const o = cropObject(L.src, S.mask);
    if (!o) return;
    const sx = L.w / L.src.width, sy = L.h / L.src.height;
    const ox = (o.bx + o.bw / 2 - L.src.width / 2) * sx * (L.fx ? -1 : 1);
    const oy = (o.by + o.bh / 2 - L.src.height / 2) * sy;
    const [dx, dy] = rotv(ox, oy, L.rot);

    const heroLayer = {
      id: uid++, name: L.name + ' ✂', src: o.canvas, orig: o.canvas, ver: 0,
      x: L.x + dx, y: L.y + dy, w: o.bw * sx, h: o.bh * sy,
      rot: L.rot, fx: L.fx, op: L.op, vis: true, blend: L.blend,
      bright: 100, contrast: 100, saturate: 100, blur: 0,
      invert: false, grayscale: false, sepia: false, strokeW: 0, strokeC: '#ffffff', shadowB: 0, shadowC: '#000000', kind: 'cutout'
    };
    S.layers.splice(S.layers.indexOf(L) + 1, 0, heroLayer);
    S.sel = S.layers.indexOf(L) + 1;
    clearSeg();
    list();
    props();
    inval();
    say('تم عزل البطل لطبقة جديدة مع الحفاظ على خلفية الصورة الأصلية!');
  }

  function fxBokehBlur() {
    const L = cur();
    if (!L) { say('اختر طبقة أولاً.'); return; }
    push();
    const curIdx = S.layers.indexOf(L);
    if (curIdx > 0 && L.kind === 'cutout') {
      const bgLayer = S.layers[curIdx - 1];
      bgLayer.blur = Math.min(30, (bgLayer.blur || 0) + 16);
      say('تم تغبيش خلفية البطل لعزله سينمائياً (Portrait Blur)!');
    } else if (S.mask && S.mlayer === L.id) {
      fxCutHero();
      const bgLayer = S.layers[S.sel - 1];
      if (bgLayer) {
        bgLayer.blur = 16;
        say('تم عزل البطل وتغبيش خلفيته سينمائياً 🌫️');
      }
    } else {
      L.blur = Math.min(30, (L.blur || 0) + 12);
      say('تم تطبيق تغبيش الضبابية على الطبقة.');
    }
    list();
    props();
    inval();
  }

  function fxNeonGlow() {
    const L = cur();
    if (!L) { say('اختر طبقة البطل أولاً.'); return; }
    push();
    if (S.mask && S.mlayer === L.id && L.kind !== 'cutout') {
      fxCutHero();
    }
    const target = cur();
    if (!target) return;
    target.strokeW = target.strokeW > 0 ? 0 : 8;
    target.strokeC = '#7c6fff';
    target.shadowB = target.shadowB > 0 ? 0 : 25;
    target.shadowC = '#7c6fff';
    list();
    props();
    inval();
    say(target.strokeW > 0 ? 'تم تفعيل الستيكر والتوهج النيون حول البطل ⚡' : 'تم إزالة التوهج النيون.');
  }

  function fxSpotlightPop() {
    const L = cur();
    if (!L) { say('اختر طبقة أولاً.'); return; }
    push();
    if (S.mask && S.mlayer === L.id && L.kind !== 'cutout') {
      fxCutHero();
    }
    const target = cur();
    if (!target) return;
    target.bright = 115;
    target.contrast = 120;
    target.saturate = 125;

    const curIdx = S.layers.indexOf(target);
    if (curIdx > 0) {
      const bgLayer = S.layers[curIdx - 1];
      bgLayer.bright = Math.max(50, (bgLayer.bright || 100) - 25);
      bgLayer.contrast = 95;
    }
    list();
    props();
    inval();
    say('تم إبراز إضاءة البطل وتعتيم الخلفية بنجاح ✨');
  }

  function updateDetectChips() {
    const list = $('edDetectList');
    if (!list) return;
    list.querySelectorAll('.detect-chip').forEach(btn => {
      const id = +btn.dataset.detId;
      btn.classList.toggle('on', id === S.activeDetect);
    });
  }

  function renderDetectUI() {
    const panel = $('edDetectBox');
    const count = $('edDetectCount');
    const list = $('edDetectList');
    if (!panel || !list) return;

    const layerDets = cur() ? S.detections.filter(d => d.layerId === cur().id) : [];
    if (!layerDets.length) {
      panel.style.display = 'none';
      list.innerHTML = '';
      return;
    }

    panel.style.display = 'block';
    if (count) count.textContent = String(layerDets.length);
    list.innerHTML = '';
    layerDets.forEach(det => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'detect-chip' + (det.id === S.activeDetect ? ' on' : '');
      chip.dataset.detId = det.id;
      chip.innerHTML = `<span>${det.icon || '📦'} ${det.arabicLabel || det.label}</span><span class="detect-score">${det.score}%</span>`;
      chip.onclick = e => {
        e.stopPropagation();
        selectDetection(det);
      };
      chip.onmouseenter = () => { S.hoverDetect = det.id; inval(); };
      chip.onmouseleave = () => { if (S.hoverDetect === det.id) { S.hoverDetect = -1; inval(); } };
      list.appendChild(chip);
    });
  }

  async function selectDetection(det) {
    const L = S.layers.find(l => l.id === det.layerId) || cur();
    if (!L) return;
    if (S.sel !== S.layers.indexOf(L)) {
      select(S.layers.indexOf(L));
    }
    S.activeDetect = det.id;
    updateDetectChips();
    inval();
    return guarded('جاري تحديد ' + (det.arabicLabel || det.label) + ' بدقة…', async () => {
      const r = await AI.segment(L.src, L.id + ':' + L.ver, null, null, prog, {
        box: det.box,
        granularity: S.granularity
      });
      S.pts = [];
      S.lab = [];
      commitSelection(r.mask, r.width, r.height, L);
      say('تم تحديد "' + (det.arabicLabel || det.label) + '". يمكنك قصه لطبقة جديدة أو إبقائه أو حذفه.');
    });
  }

  async function runDetection() {
    const L = cur();
    if (!L) { say('اختر طبقة صورة أولاً للتعرف على الأشخاص والمجسمات.'); return; }
    return guarded('جاري كشف الأشخاص والمجسمات…', async () => {
      const dets = await AI.detectObjects(L.src, prog);
      S.detections = (dets || []).map((d, idx) => ({ ...d, id: idx + 1, layerId: L.id }));
      S.hoverDetect = -1;
      S.activeDetect = -1;
      renderDetectUI();
      if (!S.detections.length) {
        say('لم يتم العثور على مجسمات أو أشخاص واضحة في هذه الطبقة.');
      } else {
        say('تم كشف ' + S.detections.length + ' مجسم/شخص! انقر على أي منها لتحديده بالكامل.');
      }
    });
  }

  function clearDetections() {
    S.detections = [];
    S.hoverDetect = -1;
    S.activeDetect = -1;
    renderDetectUI();
    inval();
  }

  function addPoint(L, p, neg) {
    const [u, v] = toSrc(L, p); if (u < 0 || v < 0 || u >= L.src.width || v >= L.src.height) return;
    if (S.mlayer !== L.id) { S.pts = []; S.lab = []; }
    S.pts.push([u, v]); S.lab.push(neg ? 0 : 1); S.mlayer = L.id; inval();
    return guarded('جاري تحديد المجسم…', async () => {
      const r = await AI.segment(L.src, L.id + ':' + L.ver, S.pts, S.lab, prog, {
        granularity: S.granularity
      });
      commitSelection(r.mask, r.width, r.height, L);
    });
  }

  function withMask(fn) {
    const L = cur(); if (!L || !S.mask || S.mlayer !== L.id) { say('حدد مجسماً أولاً بأداة "تحديد ذكي" ثم انقر عليه.'); return; }
    push(); fn(L); L.ver++; clearSeg(); list(); props(); inval();
  }

  function cutToLayer(L) {
    const o = cropObject(L.src, S.mask); if (!o) return;
    const sx = L.w / L.src.width, sy = L.h / L.src.height, ox = (o.bx + o.bw / 2 - L.src.width / 2) * sx * (L.fx ? -1 : 1), oy = (o.by + o.bh / 2 - L.src.height / 2) * sy, [dx, dy] = rotv(ox, oy, L.rot);
    S.layers.splice(S.layers.indexOf(L) + 1, 0, {
      id: uid++, name: L.name + ' ✂', src: o.canvas, orig: o.canvas, ver: 0,
      x: L.x + dx, y: L.y + dy, w: o.bw * sx, h: o.bh * sy,
      rot: L.rot, fx: L.fx, op: L.op, vis: true, blend: L.blend,
      bright: 100, contrast: 100, saturate: 100, blur: 0,
      invert: false, grayscale: false, sepia: false, strokeW: 0, strokeC: '#ffffff', shadowB: 0, shadowC: '#000000', kind: 'cutout'
    });
    L.src = applyRemove(L.src, S.mask); S.sel = S.layers.indexOf(L) + 1;
  }

  // ---------- creative generators ----------
  function addText() {
    const txt = prompt('اكتب النص الجديد للطبقة:', 'HOOD GAMING');
    if (!txt) return;
    const c = createTextLayerCanvas({ text: txt, font: 'Cairo', size: 76, weight: '900', color: '#ffffff', strokeColor: '#000000', strokeWidth: 4 });
    addLayer(c, 'نص: ' + txt.slice(0, 12), 'text');
  }

  function addArrow() {
    const c = createShapeCanvas('arrow', { fill: '#ff4d5e', stroke: '#ffffff', strokeWidth: 8, width: 280, height: 180 });
    addLayer(c, 'سهم توجيه', 'shape');
  }

  function addCallout() {
    const c = createShapeCanvas('callout', { fill: '#7c6fff', stroke: '#ffffff', strokeWidth: 6, width: 300, height: 200 });
    addLayer(c, 'شارة توضيح', 'shape');
  }

  function enhanceCurrent() {
    const L = cur(); if (!L) { say('اختر طبقة أولاً.'); return; }
    push();
    AI.smartEnhanceCanvas(L.src);
    L.ver++; list(); inval();
    say('تم تحسين تباين وتشبع الطبقة بنجاح ✨');
  }

  function magicEraseCurrent() {
    const L = cur(); if (!L || !S.mask) { say('حدد عنصراً بالذكاء الاصطناعي أولاً.'); return; }
    push();
    AI.magicEraseCanvas(L.src, S.mask, S.maskW, S.maskH);
    L.ver++; clearSeg(); list(); inval();
    say('تم محو وتعبئة خلفية العنصر بنجاح 🪄');
  }

  // ---------- output ----------
  function flatten(trim) {
    const c = mk(S.W, S.H); scene(c.getContext('2d'), false);
    return trim ? trimAlpha(c) : c;
  }
  const toBlob = c => new Promise((r, j) => c.toBlob(b => (b ? r(b) : j(new Error('toBlob returned null'))), 'image/png'));
  async function exportPNG() { say('جاري التصدير…'); try { await save(await toBlob(flatten(false)), 'hood-editor.png'); say('تم حفظ الصورة.'); } catch (err) { say('تعذّر التصدير: ' + ((err && err.message) || err)); } }
  function send() { if (!S.layers.some(l => l.vis)) { say('أضف صورة أولاً.'); return; } onSend(flatten($('edTrim').checked)); }

  // ---------- wiring ----------
  const updateSelectionDock = () => {
    const isSel = ['rect', 'ellipse', 'lasso', 'poly', 'wand', 'box-sam', 'seg'].includes(S.tool);
    if ($('edSelDock')) $('edSelDock').style.display = isSel ? 'block' : 'none';
    if ($('edWandOpts')) $('edWandOpts').style.display = S.tool === 'wand' ? 'block' : 'none';
  };

  $('edTools').querySelectorAll('button').forEach(b => {
    b.onclick = () => {
      S.tool = b.dataset.t;
      $('edTools').querySelectorAll('button').forEach(o => o.classList.toggle('on', o === b));
      updateSelectionDock();
      const isSel = ['rect', 'ellipse', 'lasso', 'poly', 'box-sam', 'seg'].includes(S.tool);
      cv.style.cursor = S.tool === 'wand' ? 'pointer' : isSel ? 'crosshair' : S.tool === 'move' ? 'default' : 'none';
      inval();
    };
  });

  // Photoshop Selection Dock Wiring
  if ($('edSelModes')) {
    $('edSelModes').querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        S.selMode = btn.dataset.mode;
        $('edSelModes').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
      };
    });
  }

  if ($('edWandTol')) {
    $('edWandTol').oninput = e => {
      S.wandTol = +e.target.value;
      if ($('edWandTolVal')) $('edWandTolVal').textContent = S.wandTol;
    };
  }

  if ($('edWandContig')) {
    $('edWandContig').onchange = e => {
      S.wandContig = e.target.checked;
    };
  }

  if ($('edFeather')) {
    $('edFeather').oninput = e => {
      S.selFeather = +e.target.value;
      if ($('edFeatherVal')) $('edFeatherVal').textContent = S.selFeather;
    };
  }

  if ($('edInvertSel')) $('edInvertSel').onclick = invertSelection;
  if ($('edDeselect')) {
    $('edDeselect').onclick = () => {
      clearSeg();
      inval();
      say('تم إلغاء التحديد.');
    };
  }

  // Selection Refinement Buttons
  if ($('btnSelExpand')) $('btnSelExpand').onclick = () => expandSelection(2);
  if ($('btnSelContract')) $('btnSelContract').onclick = () => contractSelection(2);
  if ($('btnSelSmooth')) $('btnSelSmooth').onclick = () => smoothSelection(2);
  if ($('btnSelFillHoles')) $('btnSelFillHoles').onclick = fillSelectionHoles;

  // Instant Chroma Key
  if ($('btnRunChroma')) $('btnRunChroma').onclick = runInstantChroma;
  if ($('edChromaMode')) {
    $('edChromaMode').onchange = e => {
      if ($('edChromaColor')) $('edChromaColor').style.display = e.target.value === 'custom' ? 'block' : 'none';
    };
  }

  // Auto Hero & Gamer FX
  if ($('btnAutoHero')) $('btnAutoHero').onclick = autoSelectHero;
  if ($('btnFxCutHero')) $('btnFxCutHero').onclick = fxCutHero;
  if ($('btnFxBokehBlur')) $('btnFxBokehBlur').onclick = fxBokehBlur;
  if ($('btnFxNeonGlow')) $('btnFxNeonGlow').onclick = fxNeonGlow;
  if ($('btnFxSpotlight')) $('btnFxSpotlight').onclick = fxSpotlightPop;

  $('edFile').onchange = e => { [...e.target.files].forEach(loadFile); e.target.value = ''; };
  $('edAdd').onclick = () => $('edFile').click();
  $('edUndo').onclick = undo; $('edRedo').onclick = redoIt;
  $('edRmBg').onclick = removeBg;
  $('edEnhance').onclick = enhanceCurrent;
  $('edMagicErase').onclick = magicEraseCurrent;
  if ($('edGranularity')) {
    $('edGranularity').value = S.granularity;
    $('edGranularity').onchange = e => { S.granularity = e.target.value; };
  }
  if ($('edDetect')) $('edDetect').onclick = runDetection;
  if ($('edClearDetect')) $('edClearDetect').onclick = clearDetections;
  $('edKeep').onclick = () => withMask(L => { L.src = applyKeep(L.src, S.mask); });
  $('edDel').onclick = () => withMask(L => { L.src = applyRemove(L.src, S.mask); });
  $('edCut').onclick = () => withMask(cutToLayer);
  $('edClr').onclick = () => { clearSeg(); inval(); };
  $('edUp').onclick = () => moveLayer(1); $('edDown').onclick = () => moveLayer(-1);
  $('edDup').onclick = dup; $('edRm').onclick = removeLayer;
  $('edFlip').onclick = () => { const L = cur(); if (L) { push(); L.fx = !L.fx; clearSeg(); inval(); } };

  // Creative additions
  if ($('edAddText')) $('edAddText').onclick = addText;
  if ($('edAddArrow')) $('edAddArrow').onclick = addArrow;
  if ($('edAddCallout')) $('edAddCallout').onclick = addCallout;

  // Layer Property adjustments
  $('edOp').addEventListener('pointerdown', push); $('edOp').addEventListener('input', () => { const L = cur(); if (L) { L.op = +$('edOp').value; inval(); } });
  $('edBl').addEventListener('change', () => { const L = cur(); if (L) { push(); L.blend = $('edBl').value; inval(); } });
  $('edRot').addEventListener('change', () => { const L = cur(); if (L) { push(); L.rot = (+$('edRot').value || 0) * Math.PI / 180; inval(); } });

  ['edBright', 'edContrast', 'edSat', 'edBlur', 'edStrokeW', 'edShadowB'].forEach(k => {
    const prop = { edBright: 'bright', edContrast: 'contrast', edSat: 'saturate', edBlur: 'blur', edStrokeW: 'strokeW', edShadowB: 'shadowB' }[k];
    $(k).addEventListener('pointerdown', push);
    $(k).addEventListener('input', () => { const L = cur(); if (L) { L[prop] = +$(k).value; inval(); } });
  });

  ['edStrokeC', 'edShadowC'].forEach(k => {
    const prop = k === 'edStrokeC' ? 'strokeC' : 'shadowC';
    $(k).addEventListener('input', () => { const L = cur(); if (L) { L[prop] = $(k).value; inval(); } });
  });

  ['edInvert', 'edGrayscale', 'edSepia'].forEach(k => {
    const prop = { edInvert: 'invert', edGrayscale: 'grayscale', edSepia: 'sepia' }[k];
    $(k).addEventListener('change', () => { const L = cur(); if (L) { push(); L[prop] = $(k).checked; inval(); } });
  });

  const setDoc = () => { const [w, h] = $('edPreset').value.split('x').map(Number); S.W = w; S.H = h; const b = $('edBg').value; S.bg = b === 'custom' ? $('edBgC').value : b; inval(); };
  ['edPreset', 'edBg'].forEach(k => $(k).addEventListener('change', setDoc)); $('edBgC').addEventListener('input', () => { if ($('edBg').value === 'custom') setDoc(); });
  $('edSend').onclick = send; $('edExp').onclick = exportPNG;

  const editing = () => document.body.dataset.mode === 'edit';
  addEventListener('keydown', e => {
    if (!editing()) return;
    if (e.code === 'Space' && !S.spaceDown) {
      const tag = e.target.tagName || '';
      if (!['TEXTAREA', 'INPUT', 'SELECT'].includes(tag)) {
        S.spaceDown = true; cv.style.cursor = 'grab';
      }
    }
    const t = e.target, tag = t.tagName || '';
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['range', 'checkbox'].includes(t.type))) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redoIt() : undo(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redoIt(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && k === 'd') {
      e.preventDefault();
      clearSeg();
      inval();
      say('تم إلغاء التحديد.');
    }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'i') {
      e.preventDefault();
      invertSelection();
    }
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const L = cur();
      if (L && S.mask && S.mlayer === L.id) {
        withMask(targetLayer => {
          targetLayer.src = applyRemove(targetLayer.src, S.mask);
        });
        say('تم حذف البكسلات المحددة.');
      } else {
        removeLayer();
      }
    }
    else if (!e.ctrlKey && !e.metaKey && ['v', 'm', 'l', 'w', 'b', 'a', 'e', 'r'].includes(k)) {
      const toolMap = {
        v: 'move',
        m: 'rect',
        l: 'lasso',
        w: 'wand',
        b: 'box-sam',
        a: 'seg',
        e: 'erase',
        r: 'restore'
      };
      const btn = $('edTools').querySelector(`[data-t="${toolMap[k]}"]`);
      if (btn) btn.click();
    }
    else if (k === '[') { $('edBrush').value = Math.max(10, +$('edBrush').value - 10); inval(); }
    else if (k === ']') { $('edBrush').value = Math.min(300, +$('edBrush').value + 10); inval(); }
  });

  addEventListener('keyup', e => {
    if (e.code === 'Space') {
      S.spaceDown = false;
      const isSel = ['rect', 'ellipse', 'lasso', 'poly', 'box-sam', 'seg'].includes(S.tool);
      cv.style.cursor = S.tool === 'wand' ? 'pointer' : isSel ? 'crosshair' : S.tool === 'move' ? 'default' : 'none';
    }
  });

  addEventListener('paste', e => { if (!editing()) return; for (const it of e.clipboardData ? e.clipboardData.items : []) if (it.type.startsWith('image/')) loadFile(it.getAsFile()); });
  cv.addEventListener('dragover', e => e.preventDefault());
  cv.addEventListener('drop', e => { e.preventDefault(); [...e.dataTransfer.files].filter(f => f.type.startsWith('image/')).forEach(loadFile); });

  function serializeState() {
    return {
      W: S.W,
      H: S.H,
      bg: S.bg,
      sel: S.sel,
      layers: S.layers.map(L => {
        let dataUrl = null;
        try {
          if (L.src && L.src.toDataURL) {
            dataUrl = L.src.toDataURL('image/png');
          }
        } catch { /* canvas taint fallback */ }
        return {
          id: L.id,
          name: L.name,
          kind: L.kind,
          x: L.x, y: L.y, w: L.w, h: L.h,
          rot: L.rot, fx: L.fx, op: L.op, vis: L.vis, blend: L.blend,
          bright: L.bright, contrast: L.contrast, saturate: L.saturate, blur: L.blur,
          invert: L.invert, grayscale: L.grayscale, sepia: L.sepia,
          strokeW: L.strokeW, strokeC: L.strokeC, shadowB: L.shadowB, shadowC: L.shadowC,
          dataUrl
        };
      })
    };
  }

  async function restoreState(savedState) {
    if (!savedState || !savedState.layers) {
      S.layers = [];
      S.sel = -1;
      clearSeg();
      list();
      props();
      inval();
      return;
    }

    if (savedState.W && savedState.H) {
      S.W = savedState.W;
      S.H = savedState.H;
    }
    if (savedState.bg != null) {
      S.bg = savedState.bg;
    }

    const restoredLayers = [];
    for (const l of savedState.layers) {
      let srcCanvas = null;
      if (l.dataUrl) {
        await new Promise(resolve => {
          const im = new Image();
          im.onload = () => {
            const w = im.naturalWidth || im.width || l.w || 100;
            const h = im.naturalHeight || im.height || l.h || 100;
            const c = mk(w, h);
            c.getContext('2d').drawImage(im, 0, 0, w, h);
            srcCanvas = c;
            resolve();
          };
          im.onerror = () => {
            const c = mk(Math.max(1, Math.round(l.w || 100)), Math.max(1, Math.round(l.h || 100)));
            srcCanvas = c;
            resolve();
          };
          im.src = l.dataUrl;
        });
      } else {
        srcCanvas = mk(Math.max(1, Math.round(l.w || 100)), Math.max(1, Math.round(l.h || 100)));
      }

      const layer = {
        id: l.id || uid++,
        name: l.name || ('طبقة ' + uid),
        kind: l.kind || 'image',
        src: srcCanvas,
        orig: cloneCanvas(srcCanvas),
        ver: 0,
        x: l.x ?? S.W / 2,
        y: l.y ?? S.H / 2,
        w: l.w ?? srcCanvas.width,
        h: l.h ?? srcCanvas.height,
        rot: l.rot ?? 0,
        fx: !!l.fx,
        op: l.op ?? 1,
        vis: l.vis !== false,
        blend: l.blend || 'source-over',
        bright: l.bright ?? 100,
        contrast: l.contrast ?? 100,
        saturate: l.saturate ?? 100,
        blur: l.blur ?? 0,
        invert: !!l.invert,
        grayscale: !!l.grayscale,
        sepia: !!l.sepia,
        strokeW: l.strokeW ?? 0,
        strokeC: l.strokeC || '#ffffff',
        shadowB: l.shadowB ?? 0,
        shadowC: l.shadowC || '#000000'
      };
      if (typeof l.id === 'number' && l.id >= uid) {
        uid = l.id + 1;
      }
      restoredLayers.push(layer);
    }

    S.layers = restoredLayers;
    S.sel = savedState.sel || 0;
    if (S.layers.length === 0) S.sel = -1;
    clearSeg();
    list();
    props();
    inval();
  }

  function clearAll() {
    S.layers = [];
    S.sel = -1;
    hist = [];
    redo = [];
    clearSeg();
    list();
    props();
    inval();
  }

  list(); props(); updateSelectionDock(); inval();
  return {
    inval,
    addLayer,
    flatten,
    exportPNG,
    state: S,
    serializeState,
    restoreState,
    clearAll,
    removeBg,
    runInstantChroma,
    autoSelectHero,
    fxCutHero,
    fxBokehBlur,
    fxNeonGlow,
    fxSpotlightPop,
    expandSelection,
    contractSelection,
    smoothSelection,
    fillSelectionHoles
  };
}
