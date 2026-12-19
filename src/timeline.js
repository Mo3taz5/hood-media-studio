// Timeline editor: ruler, playhead, video trim handles, draggable text segments, multi-track clips, and audio waveform.
import { drawWaveformCanvas } from './lib/waveform.js';
import {
  createDefaultTimelineState,
  createVideoClip,
  createAudioClip,
  addClip,
  addClipsBatch,
  addTrack,
  removeTrack,
  lockTrack,
  removeClip,
  findClip,
  updateClip,
  setTrackProperty,
  moveClip,
  duplicateClip,
  deleteClipSafely,
  rippleDeleteClip,
  splitClip,
  recalculateDuration,
  reorderTracks,
  getSelectedClipIds,
  setSelectedClipIds,
  toggleClipSelection,
  selectAllClips,
  clearClipSelection,
  deleteClipsBatch,
  moveClipsBatch,
  duplicateClipsBatch,
  getOrCreateAvailableTrack
} from './lib/multitrack-state.js';
import { formatSafeClipName, createSafeMediaElement } from './lib/media-loader.js';
import { getPresetTransform } from './lib/video-compositor.js';

const T0 = 100; // width of the track-name column (px)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;
const fmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const plain = h => (h || '').replace(/\{\d\|([^}]*)\}/g, '$1').replace(/\*/g, '');

/**
 * Formats seconds into broadcast SMPTE timecode HH:MM:SS:FF at given frame rate.
 * @param {number} seconds Elapsed sequence seconds
 * @param {number} [fps=30] Target frame rate
 * @returns {string} Standard timecode string (e.g. 00:01:23:14)
 */
export function formatSMPTE(seconds, fps = 30) {
  const s = Math.max(0, Number(seconds) || 0);
  const frameRate = Math.max(1, Number(fps) || 30);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const frames = Math.floor((s % 1) * frameRate);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function initTimeline({
  $,
  vd,
  segs,
  getSel,
  onSelect,
  onEdit,
  split,
  remove,
  play,
  multitrackState: initialMtState = null,
  onMultitrackChange = () => {},
  onSeek = null
}) {
  const tl = $('tl');
  const ruler = $('ruler');
  const ph = $('ph');

  function notifySeek(targetTime) {
    const t = clamp(targetTime, 0, dur());
    if (typeof onSeek === 'function') {
      onSeek(t);
    } else {
      vd.currentTime = t;
    }
  }
  const full = $('vfull');
  const clip = $('vclip');
  const th = $('vthumbs');
  const wave = $('vwave');
  const clipInspector = $('clipInspector');
  const dynTracksContainer = $('tlDynamicTracks') || tl.querySelector('.tlin');
  const tlin = $('tlin') || (tl && tl.querySelector('.tlin')) || tl;
  let marqueeBox = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
    ? document.getElementById('tlMarqueeBox')
    : null;
  if (!marqueeBox && tlin && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    marqueeBox = document.createElement('div');
    marqueeBox.id = 'tlMarqueeBox';
    marqueeBox.className = 'tl-marquee-box';
    tlin.appendChild(marqueeBox);
  }

  // Subtitle lane element
  let tlane = $('tlane');
  if (!tlane) {
    tlane = document.createElement('div');
    tlane.className = 'lane';
    tlane.id = 'tlane';
  }

  let mtState = initialMtState || createDefaultTimelineState();
  let thumbs = [], tkey = '', wavePeaks = null;
  let PPS = 60;
  let textBlocks = [];
  let selectedTextIndex = null;
  let clipElements = new Map(); // clipId -> HTMLElement
  let trackLanesMap = new Map(); // trackId -> HTMLElement lane
  let activeTool = 'select'; // 'select' | 'razor'

  const dur = () => Math.max(vd.duration || 0, mtState.duration || 10);
  const ti = () => +$('ti').value || 0;
  const to = () => +$('to').value || dur();
  const sx = t => t * PPS;

  function setTool(tool) {
    activeTool = tool;
    if ($('btnToolSelect')) $('btnToolSelect').classList.toggle('on', tool === 'select');
    if ($('btnToolRazor')) $('btnToolRazor').classList.toggle('on', tool === 'razor');
    if (tl) tl.classList.toggle('tl-razor-mode', tool === 'razor');
  }

  // magnetic edges: playhead, trim points and other clip boundaries
  const snap = (t, skip = []) => {
    if (!$('snap') || !$('snap').checked) return t;
    const thresh = 8 / PPS;
    const pts = [vd.currentTime || 0];
    if (!skip.includes('ti')) pts.push(ti());
    if (!skip.includes('to')) pts.push(to());
    segs.forEach(s => { if (!skip.includes(s)) pts.push(s.t); });

    Object.values(mtState.tracks).forEach(trk => {
      (trk.clips || []).forEach(c => {
        if (!skip.includes(c.id)) {
          pts.push(c.start);
          pts.push(c.start + c.duration);
        }
      });
    });

    for (const p of pts) {
      if (Math.abs(p - t) < thresh) return p;
    }
    return t;
  };

  function drag(el, start, move, onEnd = null) {
    el.addEventListener('pointerdown', e => {
      if (e.button || activeTool === 'razor') return;
      e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      const x0 = e.clientX, v0 = start();
      const mv = ev => move(v0, (ev.clientX - x0) / PPS, ev);
      const up = () => {
        el.removeEventListener('pointermove', mv);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        if (onEnd) onEnd();
        else onEdit();
      };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
  }

  // filmstrip and waveform on the primary video track
  function drawThumbsAndWave() {
    const W = Math.round(clamp(sx(dur()), 1, 6000)), key = W + ':' + thumbs.length;
    if (thumbs.length && key !== tkey && th) {
      tkey = key; th.width = W; th.height = 36;
      const c = th.getContext('2d'), n = Math.max(1, Math.ceil(W / 64)), tw = W / n;
      for (let i = 0; i < n; i++) {
        c.drawImage(thumbs[Math.min(thumbs.length - 1, Math.floor(i / n * thumbs.length))], i * tw, 0, tw, 36);
      }
    }
    if (wave && wavePeaks) {
      wave.width = W;
      wave.height = 36;
      drawWaveformCanvas(wave, wavePeaks, 'rgba(124, 111, 255, 0.75)', '#2ee59d');
    }
  }

  function setThumbs(fr) { thumbs = fr; tkey = ''; layout(); }
  function setWaveform(peaks) { wavePeaks = peaks; layout(); }

  function selectTextClip(i) {
    selectedTextIndex = i;
    textBlocks.forEach((tb, idx) => tb.classList.toggle('sel', idx === i));
    if (!clipInspector) return;
    if (i == null || !segs[i]) {
      if (!mtState.selectedClipId) {
        clipInspector.style.display = 'none';
      }
      return;
    }
    const s = segs[i];
    clipInspector.style.display = 'block';
    const badge = $('ciClipBadge');
    if (badge) {
      badge.textContent = 'TXT';
      badge.className = 'ci-badge badge-txt';
    }
    if ($('ciClipTitle')) $('ciClipTitle').textContent = 'شريحة نص وترجمة (Text Segment #' + (i + 1) + ')';
    if ($('ciVideoSec')) $('ciVideoSec').style.display = 'none';
    if ($('ciAudioSec')) $('ciAudioSec').style.display = 'none';
    if ($('ciTimingSec')) $('ciTimingSec').style.display = 'none';
    if ($('ciTextSec')) {
      $('ciTextSec').style.display = 'block';
      if ($('ciTextHead')) $('ciTextHead').value = s.h || '';
      if ($('ciTextDetails')) $('ciTextDetails').value = s.d || '';
      if ($('ciTextTime')) $('ciTextTime').value = r2(s.t || 0);
      if ($('ciTextDur')) $('ciTextDur').value = r2(s.duration !== undefined ? s.duration : 4.0);
    }
  }

  // Set selected clip and sync Inspector panel
  function selectClip(clipId, isMulti = false) {
    if (clipId) {
      selectedTextIndex = null;
      textBlocks.forEach(tb => tb.classList.remove('sel'));
    }
    if (isMulti && clipId) {
      toggleClipSelection(mtState, clipId, true);
    } else {
      setSelectedClipIds(mtState, clipId ? [clipId] : []);
    }
    syncClipInspector();
    layout();
    onMultitrackChange(mtState);
  }

  function syncClipInspector() {
    if (!clipInspector) return;
    if (selectedTextIndex != null && segs[selectedTextIndex]) {
      selectTextClip(selectedTextIndex);
      return;
    }
    const selId = mtState.selectedClipId;
    if (!selId) {
      clipInspector.style.display = 'none';
      return;
    }

    const found = findClip(mtState, selId);
    if (!found) {
      clipInspector.style.display = 'none';
      return;
    }

    const { clip: c, track } = found;
    clipInspector.style.display = 'block';
    if ($('ciTextSec')) $('ciTextSec').style.display = 'none';
    if ($('ciTimingSec')) $('ciTimingSec').style.display = 'block';

    const badge = $('ciClipBadge');
    if (badge) {
      badge.textContent = track.name;
      badge.className = 'ci-badge badge-' + track.id;
    }
    if ($('ciClipTitle')) $('ciClipTitle').textContent = c.name || 'مقطع ' + track.id.toUpperCase();

    // Video Section
    const vSec = $('ciVideoSec');
    if (vSec) {
      vSec.style.display = track.type === 'video' ? 'grid' : 'none';
      if (track.type === 'video') {
        const tf = c.transform || {};
        const rot = Math.round(tf.rotation ?? tf.rot ?? 0);
        const sc = Math.round((tf.scale ?? 1) * 100);
        const scX = Math.round((tf.scaleX ?? tf.scale ?? 1) * 100);
        const scY = Math.round((tf.scaleY ?? tf.scale ?? 1) * 100);

        if ($('ciScale')) $('ciScale').value = sc;
        if ($('ciScaleVal')) $('ciScaleVal').textContent = sc;
        if ($('ciScaleX')) $('ciScaleX').value = scX;
        if ($('ciScaleXVal')) $('ciScaleXVal').textContent = scX;
        if ($('ciScaleY')) $('ciScaleY').value = scY;
        if ($('ciScaleYVal')) $('ciScaleYVal').textContent = scY;

        const isLocked = tf.lockAspect !== false;
        if ($('ciLockAspectIcon')) $('ciLockAspectIcon').textContent = isLocked ? '🔗' : '🔓';
        if ($('ciLockAspectText')) $('ciLockAspectText').textContent = isLocked ? 'النسبة مقفلة' : 'النسبة حرة';
        if ($('ciRot')) $('ciRot').value = rot;
        if ($('ciRotVal')) $('ciRotVal').textContent = rot;
        if ($('ciOpacity')) $('ciOpacity').value = Math.round((tf.opacity ?? 1) * 100);
        if ($('ciOpacityVal')) $('ciOpacityVal').textContent = Math.round((tf.opacity ?? 1) * 100);
        if ($('ciPosX')) $('ciPosX').value = Math.round(tf.x || 0);
        if ($('ciPosXVal')) $('ciPosXVal').textContent = Math.round(tf.x || 0);
        if ($('ciPosY')) $('ciPosY').value = Math.round(tf.y || 0);
        if ($('ciPosYVal')) $('ciPosYVal').textContent = Math.round(tf.y || 0);
        if ($('ciBlendMode')) $('ciBlendMode').value = tf.blendMode || 'source-over';
        if ($('ciChromaKey')) $('ciChromaKey').checked = !!tf.chromaKey;
        if ($('ciChromaFields')) $('ciChromaFields').style.display = tf.chromaKey ? 'flex' : 'none';
        if ($('ciChromaColor')) $('ciChromaColor').value = tf.chromaColor || '#00ff00';
        if ($('ciChromaTol')) $('ciChromaTol').value = Math.round((tf.chromaTolerance ?? 0.25) * 100);
        if ($('ciChromaTolVal')) $('ciChromaTolVal').textContent = Math.round((tf.chromaTolerance ?? 0.25) * 100);

        // Update Layer Stacking status in Inspector
        const layerBadge = $('ciLayerStatusBadge');
        const layerHint = $('ciLayerStatusHint');
        const btnTop = $('btnCiLayerTop');
        const btnBottom = $('btnCiLayerBottom');
        const btnUp = $('btnCiLayerUp');
        const btnDown = $('btnCiLayerDown');

        const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
        const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        const curIdx = videoTracks.indexOf(c.trackId);

        if (curIdx !== -1 && videoTracks.length > 0) {
          const isTop = curIdx === 0;
          const isBottom = curIdx === videoTracks.length - 1;
          const layerRank = videoTracks.length - curIdx;

          if (layerBadge) {
            if (isTop) {
              layerBadge.textContent = '🔝 في المقدمة (أعلى طبقة)';
              layerBadge.className = 'track-layer-badge badge-top';
            } else if (isBottom) {
              layerBadge.textContent = '🧱 في الخلفية (أدنى طبقة)';
              layerBadge.className = 'track-layer-badge badge-bottom';
            } else {
              layerBadge.textContent = `طبقة ${layerRank} من ${videoTracks.length}`;
              layerBadge.className = 'track-layer-badge';
            }
          }

          if (layerHint) {
            if (isTop) {
              layerHint.textContent = 'هذا الفيديو يظهر في أعلى المقدمة فوق جميع الفيديوهات الأخرى على الشاشة.';
            } else if (isBottom) {
              layerHint.textContent = 'هذا الفيديو يظهر كخلفية تحت باقي الفيديوهات الأخرى على الشاشة.';
            } else {
              layerHint.textContent = `هذا الفيديو يظهر في الطبقة ${layerRank} من ${videoTracks.length} (فوق طبقات وخلف طبقات أخرى).`;
            }
          }

          if (btnTop) btnTop.disabled = isTop;
          if (btnUp) btnUp.disabled = isTop;
          if (btnDown) btnDown.disabled = isBottom;
          if (btnBottom) btnBottom.disabled = isBottom;
        }
      }
    }

    // Audio Section
    const aSec = $('ciAudioSec');
    if (aSec) {
      const vol = track.type === 'audio' ? (c.volume ?? 1) : (c.audio?.volume ?? 1);
      const isMuted = track.type === 'audio' ? !!c.mute : !!c.audio?.mute;
      const fadeIn = track.type === 'audio' ? (c.fadeIn || 0) : (c.audio?.fadeIn || 0);
      const fadeOut = track.type === 'audio' ? (c.fadeOut || 0) : (c.audio?.fadeOut || 0);

      if ($('ciVol')) $('ciVol').value = Math.round(vol * 100);
      if ($('ciVolVal')) $('ciVolVal').textContent = Math.round(vol * 100);
      if ($('ciMute')) $('ciMute').checked = isMuted;
      if ($('ciLoopWrap')) $('ciLoopWrap').style.display = track.type === 'audio' ? 'inline-flex' : 'none';
      if ($('ciLoop')) $('ciLoop').checked = !!c.loop;
      if ($('ciFadeIn')) $('ciFadeIn').value = fadeIn;
      if ($('ciFadeInVal')) $('ciFadeInVal').textContent = fadeIn;
      if ($('ciFadeOut')) $('ciFadeOut').value = fadeOut;
      if ($('ciFadeOutVal')) $('ciFadeOutVal').textContent = fadeOut;
    }

    // Timing
    if ($('ciStart')) $('ciStart').value = r2(c.start);
    if ($('ciDur')) $('ciDur').value = r2(c.duration);
    if ($('ciOffset')) $('ciOffset').value = r2(c.sourceOffset || 0);
  }

  // Split a clip into two sequential clips at the specified split time
  function splitClipAt(clipId, splitTime) {
    const found = findClip(mtState, clipId);
    if (!found || !found.track || !found.clip) return false;
    if (found.track.locked) return false;

    const { state: updatedState, newClipId } = splitClip(mtState, clipId, splitTime, { splitLinked: true });
    if (!newClipId) return false;

    mtState = updatedState;
    selectClip(newClipId);
    render();
    onMultitrackChange(mtState);
    return true;
  }

  // Wire Inspector input events
  function initInspectorEvents() {
    if (!clipInspector) return;

    if ($('btnCiClose')) {
      $('btnCiClose').onclick = () => {
        selectedTextIndex = null;
        selectClip(null);
      };
    }

    if ($('btnCiDeleteClip')) {
      $('btnCiDeleteClip').onclick = () => {
        if (selectedTextIndex != null && segs[selectedTextIndex]) {
          if (segs.length <= 1) return;
          segs.splice(selectedTextIndex, 1);
          selectedTextIndex = Math.max(0, selectedTextIndex - 1);
          onEdit();
          onSelect(selectedTextIndex);
          render();
          selectTextClip(selectedTextIndex);
          return;
        }
        if (!mtState.selectedClipId) return;
        mtState = removeClip(mtState, mtState.selectedClipId);
        selectClip(null);
        render();
        onMultitrackChange(mtState);
      };
    }

    if ($('ciTextHead')) {
      $('ciTextHead').oninput = e => {
        if (selectedTextIndex == null || !segs[selectedTextIndex]) return;
        segs[selectedTextIndex].h = e.target.value;
        if (textBlocks[selectedTextIndex]) {
          const tb = textBlocks[selectedTextIndex];
          const sp = (typeof tb.querySelector === 'function' ? tb.querySelector('span') : null) || tb.children?.[0];
          if (sp) sp.textContent = plain(e.target.value).slice(0, 40) || '—';
        }
        const sgcCard = document.querySelectorAll('#sg .sgc')?.[selectedTextIndex];
        const sgcHead = sgcCard?.querySelector('input[data-k="h"]');
        if (sgcHead && sgcHead !== document.activeElement) {
          sgcHead.value = e.target.value;
        }
        onEdit(false);
      };
    }

    if ($('ciTextDetails')) {
      $('ciTextDetails').oninput = e => {
        if (selectedTextIndex == null || !segs[selectedTextIndex]) return;
        segs[selectedTextIndex].d = e.target.value;
        const sgcCard = document.querySelectorAll('#sg .sgc')?.[selectedTextIndex];
        const sgcDetails = sgcCard?.querySelector('textarea[data-k="d"]');
        if (sgcDetails && sgcDetails !== document.activeElement) {
          sgcDetails.value = e.target.value;
        }
        onEdit(false);
      };
    }

    if ($('ciTextTime')) {
      $('ciTextTime').onchange = e => {
        if (selectedTextIndex == null || !segs[selectedTextIndex]) return;
        const newT = Math.max(0, +e.target.value || 0);
        segs[selectedTextIndex].t = r2(newT);
        segs.sort((a, b) => a.t - b.t);
        selectedTextIndex = segs.findIndex(s => Math.abs(s.t - newT) < 0.01);
        onEdit(true);
        render();
        notifySeek(newT);
      };
    }

    if ($('ciTextDur')) {
      $('ciTextDur').onchange = e => {
        if (selectedTextIndex == null || !segs[selectedTextIndex]) return;
        const newDur = Math.max(0.2, +e.target.value || 0.2);
        segs[selectedTextIndex].duration = r2(newDur);
        onEdit(false);
        layout();
      };
    }

    const applyInspectorPatch = patch => {
      if (!mtState.selectedClipId) return;
      mtState = updateClip(mtState, mtState.selectedClipId, patch);
      layout();
      onMultitrackChange(mtState);
    };

    if ($('btnCiLockAspect')) {
      $('btnCiLockAspect').onclick = () => {
        const cur = findClip(mtState, mtState.selectedClipId);
        if (!cur || !cur.clip) return;
        const isLocked = cur.clip.transform?.lockAspect !== false;
        applyInspectorPatch({ transform: { ...(cur.clip.transform || {}), lockAspect: !isLocked } });
        syncClipInspector();
      };
    }

    if ($('ciScale')) {
      $('ciScale').oninput = e => {
        const val = +e.target.value / 100;
        if ($('ciScaleVal')) $('ciScaleVal').textContent = e.target.value;
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({
          transform: {
            ...(cur?.clip?.transform || {}),
            scale: val,
            scaleX: val,
            scaleY: val
          }
        });
        if ($('ciScaleX')) $('ciScaleX').value = e.target.value;
        if ($('ciScaleXVal')) $('ciScaleXVal').textContent = e.target.value;
        if ($('ciScaleY')) $('ciScaleY').value = e.target.value;
        if ($('ciScaleYVal')) $('ciScaleYVal').textContent = e.target.value;
      };
    }

    if ($('ciScaleX')) {
      $('ciScaleX').oninput = e => {
        const val = +e.target.value / 100;
        if ($('ciScaleXVal')) $('ciScaleXVal').textContent = e.target.value;
        const cur = findClip(mtState, mtState.selectedClipId);
        const tf = cur?.clip?.transform || {};
        const isLocked = tf.lockAspect !== false;
        if (isLocked) {
          applyInspectorPatch({
            transform: {
              ...tf,
              scale: val,
              scaleX: val,
              scaleY: val
            }
          });
          if ($('ciScaleY')) $('ciScaleY').value = e.target.value;
          if ($('ciScaleYVal')) $('ciScaleYVal').textContent = e.target.value;
          if ($('ciScale')) $('ciScale').value = e.target.value;
          if ($('ciScaleVal')) $('ciScaleVal').textContent = e.target.value;
        } else {
          applyInspectorPatch({
            transform: {
              ...tf,
              scaleX: val,
              scale: Number(((val + (tf.scaleY ?? tf.scale ?? 1)) / 2).toFixed(3))
            }
          });
        }
      };
    }

    if ($('ciScaleY')) {
      $('ciScaleY').oninput = e => {
        const val = +e.target.value / 100;
        if ($('ciScaleYVal')) $('ciScaleYVal').textContent = e.target.value;
        const cur = findClip(mtState, mtState.selectedClipId);
        const tf = cur?.clip?.transform || {};
        const isLocked = tf.lockAspect !== false;
        if (isLocked) {
          applyInspectorPatch({
            transform: {
              ...tf,
              scale: val,
              scaleX: val,
              scaleY: val
            }
          });
          if ($('ciScaleX')) $('ciScaleX').value = e.target.value;
          if ($('ciScaleXVal')) $('ciScaleXVal').textContent = e.target.value;
          if ($('ciScale')) $('ciScale').value = e.target.value;
          if ($('ciScaleVal')) $('ciScaleVal').textContent = e.target.value;
        } else {
          applyInspectorPatch({
            transform: {
              ...tf,
              scaleY: val,
              scale: Number((((tf.scaleX ?? tf.scale ?? 1) + val) / 2).toFixed(3))
            }
          });
        }
      };
    }

    if ($('ciRot')) {
      $('ciRot').oninput = e => {
        const val = +e.target.value;
        if ($('ciRotVal')) $('ciRotVal').textContent = val;
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), rotation: val } });
      };
    }

    if ($('ciOpacity')) {
      $('ciOpacity').oninput = e => {
        const val = +e.target.value / 100;
        if ($('ciOpacityVal')) $('ciOpacityVal').textContent = e.target.value;
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), opacity: val } });
      };
    }

    if ($('ciPosX')) {
      $('ciPosX').oninput = e => {
        const val = +e.target.value;
        if ($('ciPosXVal')) $('ciPosXVal').textContent = val;
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), x: val } });
      };
    }

    if ($('ciPosY')) {
      $('ciPosY').oninput = e => {
        const val = +e.target.value;
        if ($('ciPosYVal')) $('ciPosYVal').textContent = val;
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), y: val } });
      };
    }

    if ($('ciBlendMode')) {
      $('ciBlendMode').onchange = e => {
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), blendMode: e.target.value } });
      };
    }

    if ($('ciChromaKey')) {
      $('ciChromaKey').onchange = e => {
        const checked = e.target.checked;
        if ($('ciChromaFields')) $('ciChromaFields').style.display = checked ? 'flex' : 'none';
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), chromaKey: checked } });
      };
    }

    if ($('ciChromaColor')) {
      $('ciChromaColor').oninput = e => {
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), chromaColor: e.target.value } });
      };
    }

    if ($('ciChromaTol')) {
      $('ciChromaTol').oninput = e => {
        const val = +e.target.value / 100;
        if ($('ciChromaTolVal')) $('ciChromaTolVal').textContent = e.target.value;
        const cur = findClip(mtState, mtState.selectedClipId);
        applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), chromaTolerance: val } });
      };
    }

    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('.ci-preset-btn').forEach(btn => {
        btn.onclick = () => {
          const preset = btn.dataset.preset;
          if (!preset || !mtState.selectedClipId) return;
          const tfPreset = getPresetTransform(preset);
          const cur = findClip(mtState, mtState.selectedClipId);
          applyInspectorPatch({ transform: { ...(cur?.clip?.transform || {}), ...tfPreset } });
          syncClipInspector();
        };
      });
    }

    if ($('btnCiLayerTop')) {
      $('btnCiLayerTop').onclick = () => {
        if (!mtState.selectedClipId) return;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (!cur || !cur.track || cur.track.type !== 'video') return;
        const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
        const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        if (videoTracks.length <= 1 && cur.track.id === videoTracks[0]) return;
        const topTrackId = videoTracks[0];
        if (cur.track.id !== topTrackId) {
          mtState = moveClip(mtState, cur.clip.id, { newTrackId: topTrackId });
          selectClip(cur.clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
    }

    if ($('btnCiLayerBottom')) {
      $('btnCiLayerBottom').onclick = () => {
        if (!mtState.selectedClipId) return;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (!cur || !cur.track || cur.track.type !== 'video') return;
        const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
        const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        if (videoTracks.length <= 1) return;
        const bottomTrackId = videoTracks[videoTracks.length - 1];
        if (cur.track.id !== bottomTrackId) {
          mtState = moveClip(mtState, cur.clip.id, { newTrackId: bottomTrackId });
          selectClip(cur.clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
    }

    if ($('btnCiLayerUp')) {
      $('btnCiLayerUp').onclick = () => {
        if (!mtState.selectedClipId) return;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (!cur || !cur.track || cur.track.type !== 'video') return;
        const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
        const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        const curIdx = videoTracks.indexOf(cur.track.id);
        if (curIdx > 0) {
          const targetTrackId = videoTracks[curIdx - 1];
          mtState = moveClip(mtState, cur.clip.id, { newTrackId: targetTrackId });
          selectClip(cur.clip.id);
          render();
          onMultitrackChange(mtState);
        } else if (curIdx === 0) {
          const { state: sNew, trackId: newTid } = addTrack(mtState, { type: 'video' });
          mtState = sNew;
          mtState = moveClip(mtState, cur.clip.id, { newTrackId: newTid });
          selectClip(cur.clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
    }

    if ($('btnCiLayerDown')) {
      $('btnCiLayerDown').onclick = () => {
        if (!mtState.selectedClipId) return;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (!cur || !cur.track || cur.track.type !== 'video') return;
        const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
        const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        const curIdx = videoTracks.indexOf(cur.track.id);
        if (curIdx < videoTracks.length - 1 && curIdx !== -1) {
          const targetTrackId = videoTracks[curIdx + 1];
          mtState = moveClip(mtState, cur.clip.id, { newTrackId: targetTrackId });
          selectClip(cur.clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
    }

    if ($('ciVol')) {
      $('ciVol').oninput = e => {
        const vol = +e.target.value / 100;
        if ($('ciVolVal')) $('ciVolVal').textContent = e.target.value;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (cur?.track?.type === 'audio') {
          applyInspectorPatch({ volume: vol });
        } else {
          applyInspectorPatch({ audio: { ...(cur?.clip?.audio || {}), volume: vol } });
        }
      };
    }

    if ($('ciMute')) {
      $('ciMute').onchange = e => {
        const isMuted = e.target.checked;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (cur?.track?.type === 'audio') {
          applyInspectorPatch({ mute: isMuted });
        } else {
          applyInspectorPatch({ audio: { ...(cur?.clip?.audio || {}), mute: isMuted } });
        }
      };
    }

    if ($('ciLoop')) {
      $('ciLoop').onchange = e => {
        applyInspectorPatch({ loop: e.target.checked });
      };
    }

    if ($('ciFadeIn')) {
      $('ciFadeIn').oninput = e => {
        const val = +e.target.value;
        if ($('ciFadeInVal')) $('ciFadeInVal').textContent = val;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (cur?.track?.type === 'audio') applyInspectorPatch({ fadeIn: val });
        else applyInspectorPatch({ audio: { ...(cur?.clip?.audio || {}), fadeIn: val } });
      };
    }

    if ($('ciFadeOut')) {
      $('ciFadeOut').oninput = e => {
        const val = +e.target.value;
        if ($('ciFadeOutVal')) $('ciFadeOutVal').textContent = val;
        const cur = findClip(mtState, mtState.selectedClipId);
        if (cur?.track?.type === 'audio') applyInspectorPatch({ fadeOut: val });
        else applyInspectorPatch({ audio: { ...(cur?.clip?.audio || {}), fadeOut: val } });
      };
    }

    if ($('ciStart')) {
      $('ciStart').onchange = e => {
        applyInspectorPatch({ start: Math.max(0, +e.target.value || 0) });
      };
    }
    if ($('ciDur')) {
      $('ciDur').onchange = e => {
        applyInspectorPatch({ duration: Math.max(0.2, +e.target.value || 0.2) });
      };
    }
  }

  // Wire Add Media inputs with batch insertion capability
  function initAddMediaEvents() {
    const inVid = $('inputAddVideo');
    if (inVid) {
      inVid.onchange = async e => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;
        const batchMode = $('tlBatchMode')?.value || 'sequence';
        let startT = vd.currentTime || 0;
        const pool = document.getElementById('hoodMediaPool') || document.body;

        for (const file of files) {
          const hasV1Clips = (mtState.tracks?.v1?.clips?.length || 0) > 0;
          const { state: updatedTrackState, trackId: targetTrackId } = getOrCreateAvailableTrack(
            mtState,
            'video',
            { preferNewTrack: (batchMode === 'stack' && hasV1Clips) }
          );
          mtState = updatedTrackState;

          const loaded = await createSafeMediaElement(file, 'video');
          const clip = createVideoClip(targetTrackId, {
            name: formatSafeClipName(file.name, 'Video Clip'),
            start: startT,
            duration: loaded.duration,
            sourceDuration: loaded.sourceDuration,
            src: loaded.src,
            videoElement: loaded.element
          });

          if (loaded.element && pool) {
            pool.appendChild(loaded.element);
          }

          if (!vd.src || !vd.videoWidth) {
            vd.src = loaded.src;
            vd.load();
          }

          mtState = addClip(mtState, targetTrackId, clip);
          if (batchMode === 'sequence') {
            startT += loaded.duration;
          }
        }

        render();
        onMultitrackChange(mtState);
      };
    }

    const inAud = $('inputAddAudio');
    if (inAud) {
      inAud.onchange = async e => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;
        const batchMode = $('tlBatchMode')?.value || 'sequence';
        let startT = vd.currentTime || 0;
        const pool = document.getElementById('hoodMediaPool') || document.body;

        for (const file of files) {
          const hasA1Clips = (mtState.tracks?.a1?.clips?.length || 0) > 0;
          const { state: updatedTrackState, trackId: targetTrackId } = getOrCreateAvailableTrack(
            mtState,
            'audio',
            { preferNewTrack: (batchMode === 'stack' && hasA1Clips) }
          );
          mtState = updatedTrackState;

          const loaded = await createSafeMediaElement(file, 'audio');
          const clip = createAudioClip(targetTrackId, {
            name: formatSafeClipName(file.name, 'Audio Clip'),
            start: startT,
            duration: loaded.duration,
            sourceDuration: loaded.sourceDuration,
            src: loaded.src,
            audioElement: loaded.element
          });

          if (loaded.element && pool) {
            pool.appendChild(loaded.element);
          }

          mtState = addClip(mtState, targetTrackId, clip);
          if (batchMode === 'sequence') {
            startT += loaded.duration;
          }
        }

        render();
        onMultitrackChange(mtState);
      };
    }
  }

  /**
   * Directly creates and adds a clip to a specific track and selects it.
   * Supports both plain object configuration and File/Blob media inputs.
   *
   * @param {string} trackId Target track ID
   * @param {object|File|Blob} [clipData={}] Clip data overrides or raw File/Blob
   * @param {object} [options={}] Additional options (e.g. { startTime })
   * @returns {object|Promise<object>|null} Created clip or Promise resolving to created clip
   */
  function addClipDirect(trackId, clipData = {}, options = {}) {
    if (!mtState || !mtState.tracks) return null;
    const trk = mtState.tracks[trackId];
    if (!trk) return null;

    const isVideo = trk.type === 'video' || String(trackId).startsWith('v');

    const isFileOrBlob = Boolean(
      clipData && typeof clipData === 'object' && (
        (typeof File !== 'undefined' && clipData instanceof File) ||
        (typeof Blob !== 'undefined' && clipData instanceof Blob) ||
        (typeof clipData.name === 'string' && typeof clipData.size === 'number' && typeof clipData.slice === 'function')
      )
    );

    const rawFile = isFileOrBlob ? clipData : (clipData?.file || null);
    const mergedOpts = {
      ...(typeof options === 'object' && options !== null ? options : {}),
      ...(rawFile ? {} : (typeof clipData === 'object' && clipData !== null ? clipData : {}))
    };

    if (rawFile) {
      return (async () => {
        const loaded = await createSafeMediaElement(rawFile, isVideo ? 'video' : 'audio');
        const pool = document.getElementById('hoodMediaPool') || document.body;
        if (loaded.element && pool && typeof pool.appendChild === 'function') {
          pool.appendChild(loaded.element);
        }
        if (isVideo && (!vd.src || !vd.videoWidth) && loaded.src) {
          vd.src = loaded.src;
          try { vd.load(); } catch { /* ignore load error */ }
        }

        const resolvedData = {
          name: formatSafeClipName(rawFile.name || '', isVideo ? 'Video Clip' : 'Audio Clip'),
          duration: loaded.duration,
          sourceDuration: loaded.sourceDuration,
          src: loaded.src,
          videoElement: isVideo ? loaded.element : null,
          audioElement: loaded.element,
          ...mergedOpts
        };

        const start = resolvedData.startTime !== undefined
          ? Math.max(0, Number(resolvedData.startTime) || 0)
          : (resolvedData.start !== undefined ? Math.max(0, Number(resolvedData.start) || 0) : (vd.currentTime || 0));
        const duration = resolvedData.duration !== undefined
          ? Math.max(0.1, Number(resolvedData.duration) || 5)
          : (isVideo ? 5 : 3);

        const fullData = {
          ...resolvedData,
          start,
          duration
        };

        const clip = isVideo ? createVideoClip(trackId, fullData) : createAudioClip(trackId, fullData);
        mtState = addClip(mtState, trackId, clip);

        if (isVideo && mergedOpts.createLinkedAudio !== false) {
          const vNum = (trackId.match(/\d+/) || [1])[0];
          const targetAudioTrack = 'a' + vNum;
          if (!mtState.tracks[targetAudioTrack]) {
            const { state: sNew } = addTrack(mtState, { type: 'audio', id: targetAudioTrack });
            mtState = sNew;
          }
          const audioData = {
            name: `${clip.name} (Audio)`,
            start: clip.start,
            duration: clip.duration,
            sourceOffset: clip.sourceOffset,
            sourceDuration: clip.sourceDuration,
            src: clip.src,
            audioElement: clip.videoElement,
            linkedClipId: clip.id
          };
          const linkedAudio = createAudioClip(targetAudioTrack, audioData);
          clip.linkedClipId = linkedAudio.id;
          mtState = addClip(mtState, targetAudioTrack, linkedAudio);
        }

        selectClip(clip.id);
        render();
        onMultitrackChange(mtState);
        return clip;
      })();
    }

    const resolvedData = { ...clipData, ...mergedOpts };
    const name = resolvedData.name || formatSafeClipName(resolvedData.fileName, isVideo ? 'Video Clip' : 'Audio Clip');
    const start = resolvedData.startTime !== undefined
      ? Math.max(0, Number(resolvedData.startTime) || 0)
      : (resolvedData.start !== undefined ? Math.max(0, Number(resolvedData.start) || 0) : (vd.currentTime || 0));
    const duration = resolvedData.duration !== undefined
      ? Math.max(0.1, Number(resolvedData.duration) || 5)
      : (isVideo ? 5 : 3);

    const fullData = {
      ...resolvedData,
      name,
      start,
      duration
    };

    const clip = isVideo ? createVideoClip(trackId, fullData) : createAudioClip(trackId, fullData);
    mtState = addClip(mtState, trackId, clip);

    if (isVideo && mergedOpts.createLinkedAudio !== false) {
      const vNum = (trackId.match(/\d+/) || [1])[0];
      const targetAudioTrack = 'a' + vNum;
      if (!mtState.tracks[targetAudioTrack]) {
        const { state: sNew } = addTrack(mtState, { type: 'audio', id: targetAudioTrack });
        mtState = sNew;
      }
      const audioData = {
        name: `${clip.name} (Audio)`,
        start: clip.start,
        duration: clip.duration,
        sourceOffset: clip.sourceOffset,
        sourceDuration: clip.sourceDuration,
        src: clip.src,
        audioElement: clip.videoElement,
        linkedClipId: clip.id
      };
      const linkedAudio = createAudioClip(targetAudioTrack, audioData);
      clip.linkedClipId = linkedAudio.id;
      mtState = addClip(mtState, targetAudioTrack, linkedAudio);
    }
    selectClip(clip.id);
    render();
    onMultitrackChange(mtState);
    return clip;
  }

  /**
   * Deletes the currently selected item with strict priority:
   * 1. If a media clip is selected, deletes the media clip.
   * 2. Else if a subtitle text block is selected, deletes the subtitle segment (if >1).
   * 3. Else triggers external remove callback.
   * @returns {boolean} Whether an item was deleted
   */
  function deleteSelected() {
    const selIds = getSelectedClipIds(mtState);
    if (selIds.length > 0) {
      mtState = deleteClipsBatch(mtState, selIds);
      selectClip(null);
      render();
      onMultitrackChange(mtState);
      return true;
    }
    if (mtState.selectedClipId) {
      mtState = deleteClipSafely(mtState, mtState.selectedClipId);
      selectClip(null);
      render();
      onMultitrackChange(mtState);
      return true;
    }

    if (selectedTextIndex != null && segs[selectedTextIndex]) {
      if (segs.length <= 1) return false;
      segs.splice(selectedTextIndex, 1);
      selectedTextIndex = Math.max(0, selectedTextIndex - 1);
      onEdit();
      onSelect(selectedTextIndex);
      render();
      selectTextClip(selectedTextIndex);
      return true;
    }

    remove();
    return false;
  }

  /**
   * Duplicates the currently selected media clip.
   * @returns {object|null} New duplicate clip or null
   */
  function duplicateSelected() {
    const selIds = getSelectedClipIds(mtState);
    if (selIds.length > 1) {
      const { state: updatedState, newClips } = duplicateClipsBatch(mtState, selIds);
      mtState = updatedState;
      if (newClips && newClips.length > 0) {
        setSelectedClipIds(mtState, newClips.map(c => c.id));
        render();
        onMultitrackChange(mtState);
        return newClips[0];
      }
      return null;
    }
    if (mtState.selectedClipId) {
      const { state: updatedState, newClip } = duplicateClip(mtState, mtState.selectedClipId);
      mtState = updatedState;
      if (newClip) {
        selectClip(newClip.id);
        render();
        onMultitrackChange(mtState);
      }
      return newClip;
    }
    return null;
  }

  /**
   * Ripple deletes the currently selected media clip, closing gaps.
   * @returns {boolean} Whether a clip was ripple deleted
   */
  function rippleDeleteSelected() {
    if (!mtState.selectedClipId) return false;
    mtState = rippleDeleteClip(mtState, mtState.selectedClipId);
    selectClip(null);
    render();
    onMultitrackChange(mtState);
    return true;
  }

  function addTextSegmentAt(timestamp) {
    const t = Math.max(0, r2(timestamp));
    const isAr = (document.documentElement.lang || 'ar') === 'ar';
    const newSeg = {
      t,
      duration: 4.0,
      h: isAr ? 'عنوان جديد هنا' : 'New Headline Here',
      d: isAr ? 'تفاصيل الخبر وسطر جديد لكل نقطة' : 'Details line 1\nDetails line 2'
    };
    segs.push(newSeg);
    segs.sort((a, b) => a.t - b.t);
    const newIdx = segs.findIndex(s => s === newSeg);
    onEdit();
    onSelect(newIdx >= 0 ? newIdx : 0);
    render();
    selectTextClip(newIdx >= 0 ? newIdx : 0);
  }

  // Wire Add Track buttons
  function initAddTrackButtons() {
    if ($('btnAddVideoTrack')) {
      $('btnAddVideoTrack').onclick = () => {
        const { state } = addTrack(mtState, { type: 'video' });
        mtState = state;
        render();
        onMultitrackChange(mtState);
      };
    }
    if ($('btnAddAudioTrack')) {
      $('btnAddAudioTrack').onclick = () => {
        const { state } = addTrack(mtState, { type: 'audio' });
        mtState = state;
        render();
        onMultitrackChange(mtState);
      };
    }
    if ($('btnAddTextClip')) {
      $('btnAddTextClip').onclick = () => {
        addTextSegmentAt(vd.currentTime || 0);
      };
    }
    if ($('btnToolSelect')) {
      $('btnToolSelect').onclick = () => setTool('select');
    }
    if ($('btnToolRazor')) {
      $('btnToolRazor').onclick = () => setTool('razor');
    }
  }

  // Positions only (safe to call while dragging)
  function layout() {
    const d = dur(), end = to();
    const w = Math.max(sx(d) + 80, tl.clientWidth - T0);
    const lanes = [ruler, tlane, ...trackLanesMap.values()].filter(Boolean);
    lanes.forEach(e => { e.style.width = w + 'px'; });

    if (full) full.style.width = sx(d) + 'px';
    drawThumbsAndWave();

    if (clip) {
      clip.style.left = sx(ti()) + 'px';
      clip.style.width = Math.max(4, sx(to() - ti())) + 'px';
    }

    // Text segments layout
    textBlocks.forEach((b, i) => {
      const s = segs[i];
      if (!s) return;
      const durSec = (s.duration !== undefined && !isNaN(s.duration))
        ? Number(s.duration)
        : (segs[i + 1] ? Math.max(0.2, segs[i + 1].t - s.t) : 4.0);
      b.style.left = sx(s.t) + 'px';
      b.style.width = Math.max(16, sx(durSec)) + 'px';
      b.classList.toggle('sel', i === getSel() || i === selectedTextIndex);
    });

    // Multi-track clips layout
    const activeSelectedIds = new Set(getSelectedClipIds(mtState));
    const isMultiCount = activeSelectedIds.size > 1;
    clipElements.forEach((el, clipId) => {
      const found = findClip(mtState, clipId);
      if (!found || !found.clip) return;
      const { clip: c } = found;
      el.style.left = sx(c.start) + 'px';
      el.style.width = Math.max(12, sx(c.duration)) + 'px';
      const isSel = activeSelectedIds.has(clipId) || (clipId === mtState.selectedClipId);
      el.classList.toggle('sel', Boolean(isSel));
      el.classList.toggle('sel-multi', Boolean(isSel && isMultiCount));
    });
  }

  // Context Menu for Timeline Clips (Layer Stacking, Duplicate, Delete)
  function showClipContextMenu(clientX, clientY, clip, trackId) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.clip-context-menu').forEach(m => m.remove());

    const trk = mtState.tracks[trackId];
    const isVideo = trk?.type === 'video' || String(trackId).startsWith('v');
    const menu = document.createElement('div');
    menu.className = 'clip-context-menu';

    if (isVideo) {
      const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
      const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
      const curIdx = videoTracks.indexOf(trackId);

      const btnTop = document.createElement('button');
      btnTop.type = 'button';
      btnTop.innerHTML = '<span>🔝 إحضار إلى أعلى المقدمة</span><small style="opacity:0.6;font-size:10px">Top</small>';
      if (curIdx === 0) btnTop.disabled = true;
      btnTop.onclick = () => {
        menu.remove();
        if (videoTracks.length > 0 && curIdx !== 0) {
          mtState = moveClip(mtState, clip.id, { newTrackId: videoTracks[0] });
          selectClip(clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
      menu.appendChild(btnTop);

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.innerHTML = '<span>▲ رفع طبقة واحدة للأعلى</span><small style="opacity:0.6;font-size:10px">Up</small>';
      btnUp.onclick = () => {
        menu.remove();
        if (curIdx > 0) {
          mtState = moveClip(mtState, clip.id, { newTrackId: videoTracks[curIdx - 1] });
        } else {
          const { state: sNew, trackId: newTid } = addTrack(mtState, { type: 'video' });
          mtState = sNew;
          mtState = moveClip(mtState, clip.id, { newTrackId: newTid });
        }
        selectClip(clip.id);
        render();
        onMultitrackChange(mtState);
      };
      menu.appendChild(btnUp);

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.innerHTML = '<span>▼ خفض طبقة واحدة للأسفل</span><small style="opacity:0.6;font-size:10px">Down</small>';
      if (curIdx >= videoTracks.length - 1) btnDown.disabled = true;
      btnDown.onclick = () => {
        menu.remove();
        if (curIdx < videoTracks.length - 1 && curIdx !== -1) {
          mtState = moveClip(mtState, clip.id, { newTrackId: videoTracks[curIdx + 1] });
          selectClip(clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
      menu.appendChild(btnDown);

      const btnBottom = document.createElement('button');
      btnBottom.type = 'button';
      btnBottom.innerHTML = '<span>🧱 إرسال إلى أدنى الخلفية</span><small style="opacity:0.6;font-size:10px">Bottom</small>';
      if (curIdx >= videoTracks.length - 1) btnBottom.disabled = true;
      btnBottom.onclick = () => {
        menu.remove();
        if (videoTracks.length > 1 && curIdx !== videoTracks.length - 1) {
          mtState = moveClip(mtState, clip.id, { newTrackId: videoTracks[videoTracks.length - 1] });
          selectClip(clip.id);
          render();
          onMultitrackChange(mtState);
        }
      };
      menu.appendChild(btnBottom);

      const div1 = document.createElement('div');
      div1.className = 'menu-divider';
      menu.appendChild(div1);
    }

    const btnDup = document.createElement('button');
    btnDup.type = 'button';
    btnDup.innerHTML = '<span>📋 تكرار المقطع</span><small style="opacity:0.6;font-size:10px">Duplicate</small>';
    btnDup.onclick = () => {
      menu.remove();
      duplicateSelected();
    };
    menu.appendChild(btnDup);

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'danger';
    btnDel.innerHTML = '<span>🗑 حذف هذا المقطع</span><small style="opacity:0.6;font-size:10px">Delete</small>';
    btnDel.onclick = () => {
      menu.remove();
      deleteSelected();
    };
    menu.appendChild(btnDel);

    const winW = typeof window !== 'undefined' ? (window.innerWidth || 1200) : 1200;
    const winH = typeof window !== 'undefined' ? (window.innerHeight || 800) : 800;
    menu.style.left = `${Math.min(winW - 220, Math.max(10, clientX))}px`;
    menu.style.top = `${Math.min(winH - 260, Math.max(10, clientY))}px`;

    const rootTarget = document.body || document.documentElement;
    if (rootTarget && typeof rootTarget.appendChild === 'function') {
      rootTarget.appendChild(menu);
    }

    const closeHandler = ev => {
      if (!menu.contains(ev.target)) {
        menu.remove();
        if (typeof window !== 'undefined') {
          window.removeEventListener('pointerdown', closeHandler, true);
          window.removeEventListener('keydown', keyHandler);
        }
      }
    };
    const keyHandler = ev => {
      if (ev.key === 'Escape') {
        menu.remove();
        if (typeof window !== 'undefined') {
          window.removeEventListener('pointerdown', closeHandler, true);
          window.removeEventListener('keydown', keyHandler);
        }
      }
    };
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.addEventListener('pointerdown', closeHandler, true);
        window.addEventListener('keydown', keyHandler);
      }
    }, 10);
  }

  // Build a draggable clip block for multi-track lanes
  function buildClipElement(c, trackId, lane) {
    const track = mtState.tracks[trackId];
    const isLocked = Boolean(track?.locked);

    const el = document.createElement('div');
    const isVid = track.type === 'video' || String(trackId).startsWith('v');
    const colorClass = trackId === 'v1' ? 'blk-v1' : (trackId === 'v2' ? 'blk-v2' : (isVid ? 'blk-v-generic' : `blk-${trackId}`));
    el.className = `blk-clip ${colorClass}`;
    el.title = `${c.name} (${fmt(c.start)} - ${fmt(c.start + c.duration)})`;

    const label = document.createElement('span');
    label.textContent = c.name || trackId.toUpperCase();
    el.appendChild(label);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'clip-btn-del';
    delBtn.title = 'حذف هذا المقطع';
    delBtn.textContent = '✕';
    delBtn.addEventListener('pointerdown', ev => {
      ev.stopPropagation();
      ev.preventDefault();
      mtState = deleteClipSafely(mtState, c.id);
      selectClip(null);
      render();
      onMultitrackChange(mtState);
    });
    el.appendChild(delBtn);

    // Right-click context menu for Layer reordering and actions
    el.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      selectClip(c.id);
      showClipContextMenu(ev.clientX, ev.clientY, c, trackId);
    });

    el.addEventListener('pointerdown', ev => {
      if (activeTool === 'razor') {
        ev.stopPropagation();
        const rect = lane.getBoundingClientRect();
        const clickTime = r2((ev.clientX - rect.left) / PPS);
        splitClipAt(c.id, clickTime);
        return;
      }
      ev.stopPropagation();
      const isModifier = ev.shiftKey || ev.ctrlKey || ev.metaKey;
      const currentSelected = getSelectedClipIds(mtState);
      if (isModifier) {
        toggleClipSelection(mtState, c.id, true);
        syncClipInspector();
        layout();
        onMultitrackChange(mtState);
      } else {
        if (!currentSelected.includes(c.id)) {
          setSelectedClipIds(mtState, [c.id]);
          syncClipInspector();
          layout();
          onMultitrackChange(mtState);
        }
      }
    });

    if (!isLocked) {
      let hoveredTrackId = null;
      // Two-axis dragging: horizontal time shift (lockstep for group) + vertical track detection (single clip)
      drag(el, () => {
        const selIds = getSelectedClipIds(mtState);
        const isSelected = selIds.includes(c.id);
        const dragIds = isSelected ? selIds : [c.id];
        const origPositions = new Map();
        dragIds.forEach(id => {
          const fc = findClip(mtState, id);
          if (fc && fc.clip) origPositions.set(id, fc.clip.start);
        });
        return { start: c.start, trackId, dragIds, origPositions };
      }, (v0, dt, ev) => {
        let minAllowedDt = -Infinity;
        v0.origPositions.forEach(origStart => {
          const limit = -origStart;
          if (limit > minAllowedDt) minAllowedDt = limit;
        });

        const rawSnappedStart = snap(v0.start + dt, v0.dragIds);
        const snappedDt = rawSnappedStart - v0.start;
        const finalDt = r2(Math.max(minAllowedDt, snappedDt));

        v0.origPositions.forEach((origStart, id) => {
          const fc = findClip(mtState, id);
          if (fc && fc.clip) {
            fc.clip.start = r2(Math.max(0, origStart + finalDt));
          }
        });

        recalculateDuration(mtState);
        layout();

        if (ev && typeof document !== 'undefined' && typeof document.elementFromPoint === 'function') {
          const under = document.elementFromPoint(ev.clientX, ev.clientY);
          const laneUnder = under?.closest?.('.track-lane') || under?.closest?.('.lane');
          document.querySelectorAll('.lane.drag-target-over').forEach(l => l.classList.remove('drag-target-over'));
          if (v0.dragIds.length === 1 && laneUnder?.dataset?.track) {
            const targetTid = laneUnder.dataset.track;
            const targetTrk = mtState.tracks[targetTid];
            if (targetTrk && !targetTrk.locked) {
              const isClipVid = track.type === 'video' || String(trackId).startsWith('v');
              const isTargetVid = targetTrk.type === 'video' || String(targetTid).startsWith('v');
              const isClipAud = track.type === 'audio' || String(trackId).startsWith('a');
              const isTargetAud = targetTrk.type === 'audio' || String(targetTid).startsWith('a');
              if ((isClipVid && isTargetVid) || (isClipAud && isTargetAud)) {
                laneUnder.classList.add('drag-target-over');
                hoveredTrackId = targetTid;
              }
            }
          }
        }
      }, () => {
        if (typeof document !== 'undefined') {
          document.querySelectorAll('.lane.drag-target-over').forEach(l => l.classList.remove('drag-target-over'));
        }
        if (hoveredTrackId && hoveredTrackId !== trackId) {
          mtState = moveClip(mtState, c.id, { newTrackId: hoveredTrackId, newStart: c.start });
          render();
        } else {
          recalculateDuration(mtState);
          layout();
        }
        onMultitrackChange(mtState);
      });

      // Trim handle on right (duration)
      const hr = document.createElement('i');
      hr.className = 'h hr';
      hr.title = 'تغيير مدة المقطع (Trim End)';
      drag(hr, () => c.duration, (d0, dt) => {
        c.duration = r2(Math.max(0.1, d0 + dt));
        if (c.start + c.duration > mtState.duration) {
          recalculateDuration(mtState);
        }
        layout();
      }, () => {
        recalculateDuration(mtState);
        layout();
        onMultitrackChange(mtState);
      });
      el.appendChild(hr);

      // Trim handle on left (start + sourceOffset)
      const hl = document.createElement('i');
      hl.className = 'h hl';
      hl.title = 'تغيير بداية المقطع (Trim Start)';
      drag(hl, () => ({ s: c.start, d: c.duration, off: c.sourceOffset || 0 }), (v0, dt) => {
        const newStart = r2(Math.max(0, snap(v0.s + dt, [c.id])));
        const delta = newStart - v0.s;
        c.start = newStart;
        c.duration = r2(Math.max(0.1, v0.d - delta));
        c.sourceOffset = r2(Math.max(0, v0.off + delta));
        if (c.start + c.duration > mtState.duration) {
          recalculateDuration(mtState);
        }
        layout();
      }, () => {
        recalculateDuration(mtState);
        layout();
        onMultitrackChange(mtState);
      });
      el.appendChild(hl);
    }

    lane.appendChild(el);
    clipElements.set(c.id, el);
  }

  // Create dynamic track DOM row
  function createTrackRow(trackId) {
    const trk = mtState.tracks[trackId];
    if (!trk) return null;

    const row = document.createElement('div');
    row.className = `row track-row ${trk.locked ? 'locked' : ''}`;
    row.dataset.track = trackId;

    // Track Header
    const head = document.createElement('div');
    head.className = 'tn track-head';

    // Drag handle for track reordering
    const dragHandle = document.createElement('span');
    dragHandle.className = 'track-drag-handle';
    dragHandle.title = 'اسحب لإعادة ترتيب طبقة المسار (Reorder Layer)';
    dragHandle.textContent = '⋮⋮';
    head.appendChild(dragHandle);

    const badge = document.createElement('span');
    badge.className = `track-badge badge-${trackId} ${trk.type === 'video' ? 'badge-video' : 'badge-audio'}`;
    badge.textContent = trackId.toUpperCase();
    head.appendChild(badge);

    const title = document.createElement('span');
    title.className = 'track-title';
    title.title = trk.name;
    title.textContent = trk.name;
    head.appendChild(title);

    // Track visual stacking badge for video tracks
    if (trk.type === 'video') {
      const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);
      const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
      const vIdx = videoTracks.indexOf(trackId);
      const layerBadge = document.createElement('span');
      layerBadge.className = 'track-layer-badge';
      if (vIdx === 0) {
        layerBadge.classList.add('badge-top');
        layerBadge.textContent = '🔝 في المقدمة';
        layerBadge.title = 'هذا المسار يظهر في أعلى الواجهة فوق جميع المسارات الأخرى';
      } else if (vIdx === videoTracks.length - 1 && videoTracks.length > 1) {
        layerBadge.classList.add('badge-bottom');
        layerBadge.textContent = '🧱 في الخلفية';
        layerBadge.title = 'هذا المسار يظهر كخلفية تحت جميع المسارات الأخرى';
      } else if (videoTracks.length > 1) {
        layerBadge.textContent = `طبقة ${videoTracks.length - vIdx}`;
        layerBadge.title = `طبقة رقم ${videoTracks.length - vIdx} من ${videoTracks.length}`;
      }
      head.appendChild(layerBadge);
    }

    const toggles = document.createElement('div');
    toggles.className = 'track-toggles';

    // Visibility toggle (for video tracks)
    if (trk.type === 'video') {
      const btnVis = document.createElement('button');
      btnVis.type = 'button';
      btnVis.className = `btn-track-tog btn-vis ${trk.visible !== false ? 'on' : 'off'}`;
      btnVis.title = 'إظهار / إخفاء المسار';
      btnVis.textContent = '👁';
      btnVis.onclick = e => {
        e.stopPropagation();
        const nowVis = !(trk.visible !== false);
        mtState = setTrackProperty(mtState, trackId, 'visible', nowVis);
        btnVis.classList.toggle('on', nowVis);
        btnVis.classList.toggle('off', !nowVis);
        onMultitrackChange(mtState);
      };
      toggles.appendChild(btnVis);

      const trackOrder = Array.isArray(mtState.trackOrder) ? [...mtState.trackOrder] : Object.keys(mtState.tracks);
      const videoTracks = trackOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
      const curIdx = videoTracks.indexOf(trackId);

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'btn-track-tog btn-reorder-up';
      btnUp.title = curIdx === 0 ? 'هذا المسار في أعلى المقدمة بالفعل' : 'رفع المسار للأعلى (طبقة أعلى في الظهور)';
      btnUp.textContent = '▲';
      if (curIdx === 0) {
        btnUp.style.opacity = '0.35';
        btnUp.style.cursor = 'not-allowed';
      }
      btnUp.onclick = e => {
        e.stopPropagation();
        const tOrder = Array.isArray(mtState.trackOrder) ? [...mtState.trackOrder] : Object.keys(mtState.tracks);
        const vTracks = tOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        const idx = vTracks.indexOf(trackId);
        if (idx > 0) {
          const targetId = vTracks[idx - 1];
          const posA = tOrder.indexOf(trackId);
          const posB = tOrder.indexOf(targetId);
          tOrder[posA] = targetId;
          tOrder[posB] = trackId;
          reorderTracks(mtState, tOrder);
          render();
          onMultitrackChange(mtState);
        }
      };
      toggles.appendChild(btnUp);

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'btn-track-tog btn-reorder-down';
      btnDown.title = curIdx === videoTracks.length - 1 ? 'هذا المسار في أدنى الخلفية بالفعل' : 'خفض المسار للأسفل (طبقة أسفل في الظهور)';
      btnDown.textContent = '▼';
      if (curIdx === videoTracks.length - 1) {
        btnDown.style.opacity = '0.35';
        btnDown.style.cursor = 'not-allowed';
      }
      btnDown.onclick = e => {
        e.stopPropagation();
        const tOrder = Array.isArray(mtState.trackOrder) ? [...mtState.trackOrder] : Object.keys(mtState.tracks);
        const vTracks = tOrder.filter(id => mtState.tracks[id]?.type === 'video' || String(id).startsWith('v'));
        const idx = vTracks.indexOf(trackId);
        if (idx < vTracks.length - 1 && idx !== -1) {
          const targetId = vTracks[idx + 1];
          const posA = tOrder.indexOf(trackId);
          const posB = tOrder.indexOf(targetId);
          tOrder[posA] = targetId;
          tOrder[posB] = trackId;
          reorderTracks(mtState, tOrder);
          render();
          onMultitrackChange(mtState);
        }
      };
      toggles.appendChild(btnDown);
    }

    // Enable HTML5 drag-and-drop on track headers to reorder tracks
    row.draggable = true;
    row.addEventListener('dragstart', e => {
      if (e.target && e.target.closest && e.target.closest('button, input, textarea, .blk-clip')) {
        e.preventDefault();
        return;
      }
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', trackId);
        e.dataTransfer.effectAllowed = 'move';
      }
      row.classList.add('dragging-track');
    });

    row.addEventListener('dragend', () => {
      row.classList.remove('dragging-track');
      if (typeof document !== 'undefined') {
        document.querySelectorAll('.track-row.drag-over-track').forEach(r => r.classList.remove('drag-over-track'));
      }
    });

    row.addEventListener('dragover', e => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      row.classList.add('drag-over-track');
    });

    row.addEventListener('dragleave', () => {
      row.classList.remove('drag-over-track');
    });

    row.addEventListener('drop', e => {
      e.preventDefault();
      row.classList.remove('drag-over-track');
      const srcId = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
      if (!srcId || srcId === trackId) return;

      const srcTrk = mtState.tracks[srcId];
      if (!srcTrk) return;

      const isSrcVid = srcTrk.type === 'video' || String(srcId).startsWith('v');
      const isDestVid = trk.type === 'video' || String(trackId).startsWith('v');
      if (isSrcVid !== isDestVid) return;

      const trackOrder = Array.isArray(mtState.trackOrder) ? [...mtState.trackOrder] : Object.keys(mtState.tracks);
      const srcPos = trackOrder.indexOf(srcId);
      const destPos = trackOrder.indexOf(trackId);
      if (srcPos === -1 || destPos === -1) return;

      trackOrder.splice(srcPos, 1);
      trackOrder.splice(destPos, 0, srcId);

      reorderTracks(mtState, trackOrder);
      render();
      onMultitrackChange(mtState);
    });

    // Mute toggle
    const btnMute = document.createElement('button');
    btnMute.type = 'button';
    btnMute.className = `btn-track-tog btn-mute ${trk.mute ? 'on' : ''}`;
    btnMute.title = 'كتم الصوت';
    btnMute.textContent = 'M';
    btnMute.onclick = e => {
      e.stopPropagation();
      const nowMuted = !trk.mute;
      mtState = setTrackProperty(mtState, trackId, 'mute', nowMuted);
      btnMute.classList.toggle('on', nowMuted);
      onMultitrackChange(mtState);
    };
    toggles.appendChild(btnMute);

    // Solo toggle (for audio tracks)
    if (trk.type === 'audio') {
      const btnSolo = document.createElement('button');
      btnSolo.type = 'button';
      btnSolo.className = `btn-track-tog btn-solo ${trk.solo ? 'on' : ''}`;
      btnSolo.title = 'عزل الصوت Solo';
      btnSolo.textContent = 'S';
      btnSolo.onclick = e => {
        e.stopPropagation();
        const nowSolo = !trk.solo;
        mtState = setTrackProperty(mtState, trackId, 'solo', nowSolo);
        btnSolo.classList.toggle('on', nowSolo);
        onMultitrackChange(mtState);
      };
      toggles.appendChild(btnSolo);
    }

    // Lock toggle
    const btnLock = document.createElement('button');
    btnLock.type = 'button';
    btnLock.className = `btn-track-tog btn-lock ${trk.locked ? 'on' : ''}`;
    btnLock.title = trk.locked ? 'فك قفل المسار' : 'قفل المسار لمنع التعديل';
    btnLock.textContent = '🔒';
    btnLock.onclick = e => {
      e.stopPropagation();
      const nowLocked = !trk.locked;
      mtState = lockTrack(mtState, trackId, nowLocked);
      render();
      onMultitrackChange(mtState);
    };
    toggles.appendChild(btnLock);

    // Delete track button (if not v1 or a1)
    if (trackId !== 'v1' && trackId !== 'a1') {
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn-track-del';
      btnDel.title = 'حذف هذا المسار';
      btnDel.textContent = '✕';
      btnDel.onclick = e => {
        e.stopPropagation();
        mtState = removeTrack(mtState, trackId);
        render();
        onMultitrackChange(mtState);
      };
      toggles.appendChild(btnDel);
    }

    head.appendChild(toggles);
    row.appendChild(head);

    // Track Lane
    const lane = document.createElement('div');
    lane.className = 'lane track-lane';
    lane.id = `${trackId}lane`;
    lane.dataset.track = trackId;

    // Marquee box multi-selection or scrubbing on empty lane areas
    lane.addEventListener('pointerdown', e => {
      if (e.target !== lane || !dur()) return;
      if (activeTool === 'razor') return;

      const isModifier = Boolean(e.shiftKey || e.ctrlKey || e.metaKey);
      const tlinEl = $('tlin') || tl;
      const tlinRect = (tlinEl && typeof tlinEl.getBoundingClientRect === 'function')
        ? tlinEl.getBoundingClientRect()
        : { left: 0, top: 0 };
      const scrollLeft = tlinEl ? (tlinEl.scrollLeft || 0) : 0;
      const scrollTop = tlinEl ? (tlinEl.scrollTop || 0) : 0;

      const startClientX = e.clientX || 0;
      const startClientY = e.clientY || 0;
      const startTlinX = startClientX - tlinRect.left + scrollLeft;
      const startTlinY = startClientY - tlinRect.top + scrollTop;

      let isMarquee = false;
      const origSelectedIds = new Set(getSelectedClipIds(mtState));
      let currentIntersected = new Set();

      const targetWin = typeof window !== 'undefined'
        ? window
        : (typeof globalThis !== 'undefined' ? globalThis : lane);

      const onPointerMove = ev => {
        const dx = (ev.clientX || 0) - startClientX;
        const dy = (ev.clientY || 0) - startClientY;
        const dist = Math.hypot(dx, dy);

        if (!isMarquee && dist > 5) {
          isMarquee = true;
          if (marqueeBox) marqueeBox.style.display = 'block';
        }

        if (isMarquee && marqueeBox) {
          const curTlinX = (ev.clientX || 0) - tlinRect.left + (tlinEl ? (tlinEl.scrollLeft || 0) : 0);
          const curTlinY = (ev.clientY || 0) - tlinRect.top + (tlinEl ? (tlinEl.scrollTop || 0) : 0);

          const boxLeft = Math.min(startTlinX, curTlinX);
          const boxTop = Math.min(startTlinY, curTlinY);
          const boxWidth = Math.abs(curTlinX - startTlinX);
          const boxHeight = Math.abs(curTlinY - startTlinY);

          marqueeBox.style.left = `${boxLeft}px`;
          marqueeBox.style.top = `${boxTop}px`;
          marqueeBox.style.width = `${boxWidth}px`;
          marqueeBox.style.height = `${boxHeight}px`;

          const marqueeRect = {
            left: Math.min(startClientX, ev.clientX || 0),
            right: Math.max(startClientX, ev.clientX || 0),
            top: Math.min(startClientY, ev.clientY || 0),
            bottom: Math.max(startClientY, ev.clientY || 0)
          };

          currentIntersected = new Set(isModifier ? origSelectedIds : []);
          clipElements.forEach((clipEl, clipId) => {
            if (typeof clipEl.getBoundingClientRect === 'function') {
              const cr = clipEl.getBoundingClientRect();
              const overlaps = !(
                cr.right < marqueeRect.left ||
                cr.left > marqueeRect.right ||
                cr.bottom < marqueeRect.top ||
                cr.top > marqueeRect.bottom
              );
              if (overlaps) {
                currentIntersected.add(clipId);
              }
            }
          });

          clipElements.forEach((clipEl, clipId) => {
            const isSel = currentIntersected.has(clipId);
            clipEl.classList.toggle('sel', isSel);
            clipEl.classList.toggle('sel-multi', isSel && currentIntersected.size > 1);
          });
        }
      };

      const onPointerUp = () => {
        if (targetWin && typeof targetWin.removeEventListener === 'function') {
          targetWin.removeEventListener('pointermove', onPointerMove);
          targetWin.removeEventListener('pointerup', onPointerUp);
          targetWin.removeEventListener('pointercancel', onPointerUp);
        }

        if (isMarquee) {
          if (marqueeBox) marqueeBox.style.display = 'none';
          setSelectedClipIds(mtState, Array.from(currentIntersected));
          syncClipInspector();
          layout();
          onMultitrackChange(mtState);
        } else {
          // Single click on empty track space: scrub to position and clear selection unless modifier was pressed
          const rulerRect = (ruler && typeof ruler.getBoundingClientRect === 'function')
            ? ruler.getBoundingClientRect()
            : { left: 0 };
          notifySeek((startClientX - rulerRect.left) / PPS);
          if (!isModifier) {
            clearClipSelection(mtState);
            syncClipInspector();
            layout();
            onMultitrackChange(mtState);
          }
        }
      };

      if (targetWin && typeof targetWin.addEventListener === 'function') {
        targetWin.addEventListener('pointermove', onPointerMove);
        targetWin.addEventListener('pointerup', onPointerUp);
        targetWin.addEventListener('pointercancel', onPointerUp);
      }
    });

    row.appendChild(lane);
    trackLanesMap.set(trackId, lane);

    // Render clips on this track
    (trk.clips || []).forEach(c => buildClipElement(c, trackId, lane));

    return row;
  }

  // Rebuild all timeline elements dynamically
  function render() {
    const d = dur();
    const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(s => s * PPS >= 70) || 600;
    let h = '';
    for (let t = 0; t <= d; t += step) {
      h += '<span style="left:' + sx(t) + 'px">' + fmt(t) + '</span>';
    }
    ruler.innerHTML = h;

    // Reset collections
    clipElements.clear();
    trackLanesMap.clear();

    if (dynTracksContainer) {
      dynTracksContainer.innerHTML = '';
    }

    const trackOrder = Array.isArray(mtState.trackOrder) ? mtState.trackOrder : Object.keys(mtState.tracks);

    // Filter tracks by type
    const videoTrackIds = trackOrder.filter(id => {
      const trk = mtState.tracks[id];
      return trk && (trk.type === 'video' || id.startsWith('v'));
    });

    const audioTrackIds = trackOrder.filter(id => {
      const trk = mtState.tracks[id];
      return trk && (trk.type === 'audio' || id.startsWith('a'));
    });

    // 1. Render Video Tracks (Stack from top to bottom)
    videoTrackIds.forEach(tId => {
      const row = createTrackRow(tId);
      if (row && dynTracksContainer) dynTracksContainer.appendChild(row);
    });

    // 2. Render Subtitles Lane (TXT)
    const txtRow = document.createElement('div');
    txtRow.className = 'row track-row';
    txtRow.dataset.track = 'subtitles';

    const txtHead = document.createElement('div');
    txtHead.className = 'tn track-head';
    txtHead.innerHTML = '<span class="track-badge badge-txt">TXT</span><span class="track-title">نصوص وترجمة</span>';
    txtRow.appendChild(txtHead);

    tlane.innerHTML = '';
    tlane.style.display = 'block';
    txtRow.appendChild(tlane);

    if (dynTracksContainer) dynTracksContainer.appendChild(txtRow);

    // Subtitles clips inside tlane
    textBlocks = [];
    segs.forEach((s, i) => {
      s.duration = (s.duration !== undefined && !isNaN(s.duration))
        ? Number(s.duration)
        : (segs[i + 1] ? Math.max(0.2, segs[i + 1].t - s.t) : 4.0);
      const b = document.createElement('div');
      b.className = 'blk blk-clip blk-txt' + ((i === getSel() || i === selectedTextIndex) ? ' sel' : '');
      b.title = 'اسحب لتغيير البداية، ونقرتين للانتقال إليه';
      const lb = document.createElement('span');
      lb.textContent = plain(s.h).slice(0, 40) || '—';
      b.appendChild(lb);

      // Clip delete button on hover
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'clip-btn-del';
      btnDel.title = 'حذف هذا المقطع النصي';
      btnDel.textContent = '✕';
      btnDel.addEventListener('pointerdown', ev => ev.stopPropagation());
      btnDel.onclick = ev => {
        ev.stopPropagation();
        if (segs.length <= 1) return;
        segs.splice(i, 1);
        selectedTextIndex = Math.max(0, i - 1);
        onEdit();
        onSelect(selectedTextIndex);
        render();
        selectTextClip(selectedTextIndex);
      };
      b.appendChild(btnDel);

      b.addEventListener('pointerdown', ev => {
        ev.stopPropagation();
        onSelect(i);
        selectTextClip(i);
      });

      // Drag block body: moves caption start time s.t
      drag(b, () => s.t, (t0, dt) => {
        s.t = r2(Math.max(0, snap(t0 + dt, [s])));
        layout();
        if ($('ciTextTime') && selectedTextIndex === i) {
          $('ciTextTime').value = s.t;
        }
      }, () => {
        onEdit();
      });

      b.addEventListener('dblclick', ev => {
        ev.stopPropagation();
        notifySeek(s.t);
      });

      // Left Trim Handle (.hl): Adjusts start time and duration
      const hl = document.createElement('i');
      hl.className = 'h hl';
      hl.title = 'تغيير بداية النص (Trim In-Point)';
      drag(hl, () => ({ t: s.t, dur: s.duration }), (v0, dt) => {
        const newStart = r2(Math.max(0, snap(v0.t + dt, [s])));
        const delta = newStart - v0.t;
        s.t = newStart;
        s.duration = r2(Math.max(0.2, v0.dur - delta));
        layout();
        if ($('ciTextTime') && selectedTextIndex === i) {
          $('ciTextTime').value = s.t;
        }
        if ($('ciTextDur') && selectedTextIndex === i) {
          $('ciTextDur').value = s.duration;
        }
      }, () => {
        onEdit();
      });
      b.appendChild(hl);

      // Right Trim Handle (.hr): Adjusts duration
      const hr = document.createElement('i');
      hr.className = 'h hr';
      hr.title = 'تغيير مدة ظهور النص (Trim Out-Point / Duration)';
      drag(hr, () => s.duration, (d0, dt) => {
        s.duration = r2(Math.max(0.2, d0 + dt));
        layout();
        if ($('ciTextDur') && selectedTextIndex === i) {
          $('ciTextDur').value = s.duration;
        }
      }, () => {
        onEdit();
      });
      b.appendChild(hr);

      tlane.appendChild(b);
      textBlocks.push(b);
    });

    tlane.ondblclick = ev => {
      if (ev.target !== tlane) return;
      const rect = ruler.getBoundingClientRect();
      const clickTime = Math.max(0, (ev.clientX - rect.left) / PPS);
      addTextSegmentAt(clickTime);
    };

    // 3. Render Audio Tracks
    audioTrackIds.forEach(tId => {
      const row = createTrackRow(tId);
      if (row && dynTracksContainer) dynTracksContainer.appendChild(row);
    });

    layout();
    syncClipInspector();
  }

  // Trim handles on base clip
  if (clip) {
    const hl = clip.querySelector('.hl');
    const hr = clip.querySelector('.hr');
    if (hl) drag(hl, ti, (t0, dt) => { $('ti').value = r2(clamp(snap(t0 + dt, ['ti']), 0, to() - 0.2)); layout(); });
    if (hr) drag(hr, to, (t0, dt) => { $('to').value = r2(clamp(snap(t0 + dt, ['to']), ti() + 0.2, dur())); layout(); });
  }

  // Scrubbing on ruler
  ruler.addEventListener('pointerdown', e => {
    if (e.target !== ruler || !dur()) return;
    try { ruler.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    notifySeek((e.clientX - ruler.getBoundingClientRect().left) / PPS);
    const scrubMv = ev => {
      notifySeek((ev.clientX - ruler.getBoundingClientRect().left) / PPS);
    };
    const scrubUp = () => {
      ruler.removeEventListener('pointermove', scrubMv);
      ruler.removeEventListener('pointerup', scrubUp);
    };
    ruler.addEventListener('pointermove', scrubMv);
    ruler.addEventListener('pointerup', scrubUp);
  });

  function tick(t, playing) {
    const x = T0 + sx(t);
    ph.style.left = x + 'px';
    if (playing && (x > tl.scrollLeft + tl.clientWidth - 30 || x < tl.scrollLeft + T0)) {
      tl.scrollLeft = Math.max(0, x - 80);
    }
    const smpteEl = $('tlSmpteTime');
    if (smpteEl) {
      const fps = +($('vFps') && $('vFps').value) || 30;
      smpteEl.textContent = formatSMPTE(t, fps);
    }

    // Active subtitle segment tracking during playback & scrub
    const activeTextIdx = segs.findIndex((s, idx) => s.t <= t && (idx === segs.length - 1 || segs[idx + 1].t > t));
    textBlocks.forEach((tb, idx) => {
      tb.classList.toggle('live-active', idx === activeTextIdx);
    });

    const sgcCards = document.querySelectorAll('#sg .sgc');
    sgcCards.forEach((c, idx) => {
      c.classList.toggle('live-active', idx === activeTextIdx);
    });

    if (playing && activeTextIdx >= 0 && sgcCards[activeTextIdx]) {
      const sgContainer = $('sg');
      if (sgContainer && !sgContainer.matches(':hover')) {
        const cardTop = sgcCards[activeTextIdx].offsetTop;
        if (Math.abs(sgContainer.scrollTop - cardTop) > 120) {
          sgContainer.scrollTo({ top: Math.max(0, cardTop - 12), behavior: 'smooth' });
        }
      }
    }
  }

  function zoom(f) {
    const c = vd.currentTime || 0;
    PPS = clamp(PPS * f, 10, 400);
    render();
    tl.scrollLeft = Math.max(0, T0 + sx(c) - tl.clientWidth / 2);
  }

  function fit() {
    PPS = clamp((tl.clientWidth - T0 - 40) / Math.max(dur(), 1), 10, 400);
    render();
    tl.scrollLeft = 0;
  }

  // Frame stepping (1/30 second)
  const stepFrame = dir => {
    const fps = +($('vFps') && $('vFps').value) || 30;
    notifySeek((vd.currentTime || 0) + dir * (1 / fps));
  };

  if ($('bPrevFrame')) $('bPrevFrame').onclick = () => stepFrame(-1);
  if ($('bNextFrame')) $('bNextFrame').onclick = () => stepFrame(1);

  if ($('tlZi')) $('tlZi').onclick = () => zoom(1.3);
  if ($('tlZo')) $('tlZo').onclick = () => zoom(0.77);
  if ($('tlFit')) $('tlFit').onclick = fit;

  // Split button handles clip splitting or subtitle splitting
  if ($('tlSplit')) {
    $('tlSplit').onclick = () => {
      if (mtState.selectedClipId) {
        const splitDone = splitClipAt(mtState.selectedClipId, vd.currentTime || 0);
        if (splitDone) return;
      }
      split();
    };
  }

  if ($('tlDup')) $('tlDup').onclick = () => duplicateSelected();
  if ($('tlRipple')) $('tlRipple').onclick = () => rippleDeleteSelected();
  if ($('tlDel')) $('tlDel').onclick = () => deleteSelected();
  if ($('btnCiDeleteClip')) $('btnCiDeleteClip').onclick = () => deleteSelected();

  tl.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.15 : 0.87);
    }
  }, { passive: false });

  if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
    document.querySelectorAll('.tlbar button').forEach(b => b.addEventListener('click', () => b.blur()));
  }

  // Keyboard navigation & shortcuts
  if (typeof addEventListener === 'function') {
    addEventListener('keydown', e => {
      if (typeof document !== 'undefined' && document.body && document.body.dataset && document.body.dataset.mode !== 'video') return;
    const t = e.target, tag = t.tagName || '';
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !['range', 'checkbox'].includes(t.type))) return;
    if (tag === 'BUTTON') t.blur();

    if (e.code === 'Space') { e.preventDefault(); play(); }
    else if (e.key === 'v' || e.key === 'V') { setTool('select'); }
    else if (e.key === 'c' || e.key === 'C') { setTool('razor'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); vd.currentTime = Math.max(0, vd.currentTime - (e.shiftKey ? 1 : 0.1)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); vd.currentTime = Math.min(dur(), vd.currentTime + (e.shiftKey ? 1 : 0.1)); }
    else if (e.key === ',' || e.key === '<') { e.preventDefault(); stepFrame(-1); }
    else if (e.key === '.' || e.key === '>') { e.preventDefault(); stepFrame(1); }
    else if (e.key === 's' || e.key === 'S') {
      if (mtState.selectedClipId) {
        const splitDone = splitClipAt(mtState.selectedClipId, vd.currentTime || 0);
        if (splitDone) return;
      }
      split();
    }
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      deleteSelected();
    }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
      e.preventDefault();
      duplicateSelected();
    }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
      e.preventDefault();
      selectAllClips(mtState);
      syncClipInspector();
      layout();
      onMultitrackChange(mtState);
    }
    else if (e.key === 'Escape') {
      clearClipSelection(mtState);
      syncClipInspector();
      layout();
      onMultitrackChange(mtState);
    }
  });
}

  initInspectorEvents();
  initAddMediaEvents();
  initAddTrackButtons();

  return {
    render,
    layout,
    tick,
    fit,
    setThumbs,
    setWaveform,
    getState: () => mtState,
    setState: s => { mtState = s || createDefaultTimelineState(); render(); },
    selectClip,
    selectTextClip,
    addTextSegmentAt,
    setTool,
    splitClipAt,
    addClipDirect,
    deleteSelected,
    duplicateSelected,
    rippleDeleteSelected,
    getSelectedClipIds: () => getSelectedClipIds(mtState),
    setSelectedClipIds: ids => { setSelectedClipIds(mtState, ids); syncClipInspector(); layout(); onMultitrackChange(mtState); },
    clearClipSelection: () => { clearClipSelection(mtState); syncClipInspector(); layout(); onMultitrackChange(mtState); }
  };
}
