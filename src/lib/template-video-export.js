/**
 * Hood Media Studio - Template Video Chroma & Transparent Export Engine
 * Location: D:\studio\src\lib\template-video-export.js
 *
 * Provides pure mathematical calculations, duration resolution, chroma styling,
 * and codec selection for exporting standalone animated templates as video overlays
 * (Green Screen Chroma Key or Transparent Alpha) for NLEs (Premiere, CapCut, DaVinci).
 */

import { normalizeCaptions } from './caption-clips.js';

/**
 * Calculates the total duration in seconds needed to render all subtitle segments,
 * respecting user-specified out-points and safe duration minimums.
 *
 * @param {Array<object>} segs Subtitle segments array
 * @param {number} [outPoint=0] User-defined timeline out point
 * @param {number} [fallbackDuration=10] Default fallback duration if no segments
 * @returns {number} Duration in seconds
 */
export function getTemplateOverlayDuration(segs, outPoint = 0, fallbackDuration = 10) {
  const norm = normalizeCaptions(segs, fallbackDuration);
  let capEnd = 0;

  if (Array.isArray(norm) && norm.length > 0) {
    const lastCap = norm[norm.length - 1];
    capEnd = (Number(lastCap.t) || 0) + (Number(lastCap.duration) || 4.0);
  }

  const out = Number(outPoint) || 0;
  const effectiveMax = Math.max(capEnd, out, fallbackDuration);

  // Round to 2 decimal places with a safe minimum of 2.0s
  return Math.round(Math.max(2.0, effectiveMax) * 100) / 100;
}

/**
 * Returns the canvas fillStyle string for the chroma key background.
 *
 * @param {string} mode 'green' | 'greenscreen' | 'blue' | 'bluescreen' | 'alpha'
 * @returns {string} Color hex or 'transparent'
 */
export function getChromaFillStyle(mode) {
  const m = String(mode || '').toLowerCase().trim();
  switch (m) {
    case 'alpha':
    case 'transparent':
      return 'transparent';
    case 'blue':
    case 'bluescreen':
      return '#0000ff';
    case 'green':
    case 'greenscreen':
    default:
      return '#00ff00';
  }
}

/**
 * Returns an ordered array of MIME type candidates for MediaRecorder based on format and alpha requirements.
 *
 * @param {string} format 'mp4' | 'webm'
 * @param {boolean} isAlpha Whether transparent alpha channel is requested
 * @returns {string[]} Ordered list of MIME types
 */
export function getExportMimeType(format, isAlpha = false) {
  const f = String(format || 'mp4').toLowerCase().trim();

  const webmAlphaMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];

  const mp4Mimes = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1',
    'video/mp4;codecs=h264,aac',
    'video/mp4'
  ];

  const webmStandardMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm'
  ];

  if (isAlpha) {
    return [...webmAlphaMimes, ...mp4Mimes];
  }

  if (f === 'webm') {
    return [...webmStandardMimes, ...mp4Mimes];
  }

  return [...mp4Mimes, ...webmStandardMimes];
}

/**
 * Formats a duration in seconds into a dual human-readable label:
 * e.g., "12.5 ثانية (00:12)"
 *
 * @param {number} seconds Duration in seconds
 * @returns {string} Formatted label
 */
export function formatDurationDisplay(seconds) {
  const sec = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const timecode = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  return sec.toFixed(1) + ' ثانية (' + timecode + ')';
}

/**
 * Resolves a normalized export configuration object for template video export.
 *
 * @param {object} [options={}] Options passed to export
 * @returns {object} Normalized export configuration
 */
export function resolveTemplateVideoExportConfig(options = {}) {
  const mode = String(options.mode || 'green').toLowerCase().trim();
  const fps = Number(options.fps) === 60 ? 60 : 30;
  const includeGradient = Boolean(options.includeGradient);
  const fillStyle = getChromaFillStyle(mode);

  return {
    active: true,
    mode: mode === 'alpha' ? 'alpha' : (mode === 'blue' ? 'blue' : 'green'),
    fps,
    includeGradient,
    fillStyle
  };
}

/**
 * Determines whether interactive selection bounding boxes and handles should be rendered on canvas.
 * Guaranteed to return false during export or recording, completely preventing placeholder leakage on frame 0.
 *
 * @param {object} params
 * @param {boolean} [params.isExporting=false] EX state
 * @param {boolean} [params.isRecording=false] REC state
 * @param {boolean} [params.isInteractive=true] Interactive mode checkbox
 * @param {number} [params.selectionSize=0] Number of selected elements
 * @returns {boolean} Whether to draw gizmos
 */
export function shouldDrawSelectionGizmos({
  isExporting = false,
  isRecording = false,
  isInteractive = true,
  selectionSize = 0
} = {}) {
  if (isExporting || isRecording) return false;
  if (!isInteractive) return false;
  return selectionSize > 0;
}

