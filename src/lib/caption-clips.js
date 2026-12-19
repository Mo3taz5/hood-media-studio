/**
 * Hood Media Studio - Premiere Pro Style Caption & Text Clip Engine
 * Location: D:\studio\src\lib\caption-clips.js
 *
 * Implements first-class NLE caption clips with explicit in-points, out-points,
 * duration trimming, and range-gated queries for canvas compositing.
 */

/**
 * Creates a new CaptionClip object with verified timing bounds.
 * @param {object} [data={}] Caption data overrides
 * @returns {object} Caption clip
 */
export function createCaptionClip(data = {}) {
  const id = data.id || ('cap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));
  const t = Math.max(0, Number(data.t) || 0);
  const duration = Math.max(0.2, Number(data.duration) || 4.0);

  return {
    id,
    t: Math.round(t * 100) / 100,
    duration: Math.round(duration * 100) / 100,
    h: String(data.h || ''),
    d: String(data.d || ''),
    linkedClipId: data.linkedClipId || null
  };
}

/**
 * Returns the active caption clip at a specific timestamp.
 * In gaps between captions, returns null so canvas renders clean empty state.
 * @param {Array<object>} captions Array of caption clips
 * @param {number} time Current playback timestamp in seconds
 * @returns {object|null} Active caption clip or null
 */
export function getActiveCaptionAtTime(captions, time) {
  if (!Array.isArray(captions) || captions.length === 0) return null;
  const t = Number(time) || 0;

  // Check if any caption clip has an explicit, valid duration property
  const hasExplicitDurations = captions.some(c => typeof c.duration === 'number' && c.duration > 0);

  if (hasExplicitDurations) {
    for (const cap of captions) {
      const start = Number(cap.t) || 0;
      const dur = Number(cap.duration) || 0;
      if (start <= t && t < start + dur) {
        return cap;
      }
    }
    return null;
  }

  // Continuous legacy segments (Hood Studio default): segment stays active until next segment begins
  const sorted = [...captions].sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const curStart = Number(cur.t) || 0;
    const nextStart = sorted[i + 1] ? Number(sorted[i + 1].t) : Infinity;
    if (curStart <= t && t < nextStart) {
      return cur;
    }
  }

  return sorted[0] || null;
}

/**
 * Trims a caption clip's in-point or duration with safe minimum boundaries.
 * @param {Array<object>} captions Array of caption clips
 * @param {string} clipId Target caption ID
 * @param {object} options Trim options
 * @param {number} [options.newStart] New start timestamp (locks out-point)
 * @param {number} [options.newDuration] New duration (locks in-point)
 * @returns {Array<object>} Updated captions array
 */
export function trimCaption(captions, clipId, { newStart, newDuration } = {}) {
  if (!Array.isArray(captions) || !clipId) return captions;

  return captions.map(c => {
    if (c.id !== clipId) return c;
    const updated = { ...c };
    const curOut = (Number(c.t) || 0) + (Number(c.duration) || 0);

    if (newStart !== undefined) {
      const clampedStart = Math.max(0, Math.min(curOut - 0.2, Number(newStart) || 0));
      updated.t = Math.round(clampedStart * 100) / 100;
      updated.duration = Math.round(Math.max(0.2, curOut - clampedStart) * 100) / 100;
    }

    if (newDuration !== undefined) {
      updated.duration = Math.round(Math.max(0.2, Number(newDuration) || 0.2) * 100) / 100;
    }

    return updated;
  });
}

/**
 * Normalizes legacy segments into first-class CaptionClip objects with explicit duration.
 * @param {Array<object>} rawSegs Legacy segments array
 * @param {number} [totalDuration=10] Sequence duration fallback
 * @returns {Array<object>} Normalized caption clips
 */
export function normalizeCaptions(rawSegs, totalDuration = 10) {
  if (!Array.isArray(rawSegs) || rawSegs.length === 0) {
    return [createCaptionClip({ t: 0, duration: Math.max(4, totalDuration), h: '', d: '' })];
  }

  const sorted = [...rawSegs].sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
  return sorted.map((s, idx) => {
    const nextStart = sorted[idx + 1] ? Number(sorted[idx + 1].t) : totalDuration;
    const rawDur = s.duration !== undefined
      ? Number(s.duration)
      : Math.max(0.5, Math.min(6, nextStart - (Number(s.t) || 0)));

    return createCaptionClip({
      id: s.id,
      t: s.t,
      duration: rawDur,
      h: s.h,
      d: s.d,
      linkedClipId: s.linkedClipId
    });
  });
}
