/**
 * Hood Media Studio - Multi-Track NLE Timeline State Engine
 * Part of FilmCraft & EffectCraft Video Compositor
 *
 * Manages timeline hierarchy, tracks (V1, V2, A1, A2, A3), clip placement,
 * transforms, PiP layouts, and active clip queries.
 */

import { cloneSafeMediaElement } from './media-loader.js';

/**
 * Creates a pristine default timeline state for a 10-second multi-track sequence.
 * @returns {object} Timeline state object with video & audio tracks
 */
export function createDefaultTimelineState() {
  return {
    duration: 10,
    currentTime: 0,
    timeIn: 0,
    timeOut: 10,
    masterVolume: 1.0,
    masterMute: false,
    selectedClipId: null,
    selectedClipIds: new Set(),
    trackOrder: ['v2', 'v1', 'a1', 'a2', 'a3'],
    trackCounters: { video: 2, audio: 3 },
    tracks: {
      v2: {
        id: 'v2',
        type: 'video',
        name: 'V2 (Overlay / PiP)',
        visible: true,
        mute: false,
        solo: false,
        volume: 1.0,
        locked: false,
        clips: []
      },
      v1: {
        id: 'v1',
        type: 'video',
        name: 'V1 (Main Video)',
        visible: true,
        mute: false,
        solo: false,
        volume: 1.0,
        locked: false,
        clips: []
      },
      a1: {
        id: 'a1',
        type: 'audio',
        name: 'A1 (Video Audio)',
        visible: true,
        mute: false,
        solo: false,
        volume: 1.0,
        locked: false,
        clips: []
      },
      a2: {
        id: 'a2',
        type: 'audio',
        name: 'A2 (Music BGM)',
        visible: true,
        mute: false,
        solo: false,
        volume: 1.0,
        locked: false,
        clips: []
      },
      a3: {
        id: 'a3',
        type: 'audio',
        name: 'A3 (SFX / Voice)',
        visible: true,
        mute: false,
        solo: false,
        volume: 1.0,
        locked: false,
        clips: []
      }
    }
  };
}


/**
 * Creates a new video clip object with robust defaults.
 * @param {string} trackId Target track ID ('v1' or 'v2')
 * @param {object} [data={}] Clip data overrides
 * @returns {object} Configured video clip
 */
export function createVideoClip(trackId = 'v1', data = {}) {
  const targetTrack = trackId || 'v1';
  const id = data.id || ('clip_v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));

  const parsedDuration = Number(data.duration) || 5;
  const parsedSourceDuration = Number(data.sourceDuration) || parsedDuration;

  return {
    id,
    trackId: targetTrack,
    name: data.name || (targetTrack === 'v1' ? 'Main Video' : ('Video ' + targetTrack.toUpperCase())),
    linkedClipId: data.linkedClipId || null,
    start: Number(data.start) || 0,
    duration: parsedDuration,
    sourceOffset: Number(data.sourceOffset) || 0,
    sourceDuration: parsedSourceDuration,
    src: data.src || '',
    dataUrl: data.dataUrl || null,
    videoElement: data.videoElement || null,
    transform: {
      x: data.transform?.x ?? 0,
      y: data.transform?.y ?? 0,
      scale: data.transform?.scale ?? ((data.transform?.layout || 'fit').startsWith('pip') ? 0.4 : 1.0),
      scaleX: data.transform?.scaleX ?? data.transform?.scale ?? ((data.transform?.layout || 'fit').startsWith('pip') ? 0.4 : 1.0),
      scaleY: data.transform?.scaleY ?? data.transform?.scale ?? ((data.transform?.layout || 'fit').startsWith('pip') ? 0.4 : 1.0),
      rotation: data.transform?.rotation ?? data.transform?.rot ?? 0,
      lockAspect: data.transform?.lockAspect !== false,
      opacity: data.transform?.opacity ?? 1.0,
      blendMode: data.transform?.blendMode || 'source-over',
      chromaKey: !(!data.transform?.chromaKey),
      chromaColor: data.transform?.chromaColor || '#00ff00',
      chromaTolerance: data.transform?.chromaTolerance ?? 0.25,
      layout: data.transform?.layout || 'fit'
    },
    audio: {
      volume: data.audio?.volume ?? 1.0,
      mute: !(!data.audio?.mute),
      fadeIn: data.audio?.fadeIn ?? 0,
      fadeOut: data.audio?.fadeOut ?? 0
    }
  };
}

/**
 * Creates a new audio clip object with robust defaults.
 * @param {string} trackId Target track ID ('a1', 'a2', or 'a3')
 * @param {object} [data={}] Clip data overrides
 * @returns {object} Configured audio clip
 */
export function createAudioClip(trackId = 'a2', data = {}) {
  const targetTrack = trackId || 'a2';
  const id = data.id || ('clip_a_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6));

  const parsedDuration = Number(data.duration) || 5;
  const parsedSourceDuration = Number(data.sourceDuration) || parsedDuration;

  return {
    id,
    trackId: targetTrack,
    name: data.name || (targetTrack === 'a2' ? 'Background Music' : 'Sound Effect'),
    linkedClipId: data.linkedClipId || null,
    start: Number(data.start) || 0,
    duration: parsedDuration,
    sourceOffset: Number(data.sourceOffset) || 0,
    sourceDuration: parsedSourceDuration,
    src: data.src || '',
    dataUrl: data.dataUrl || null,
    audioElement: data.audioElement || null,
    volume: data.volume ?? 1.0,
    mute: !(!data.mute),
    loop: !(!data.loop),
    fadeIn: data.fadeIn ?? 0,
    fadeOut: data.fadeOut ?? 0,
    peaks: data.peaks || null
  };
}

/**
 * Recalculates master sequence duration based on latest clip bounds across all tracks.
 * @param {object} state Timeline state
 */
export function recalculateDuration(state) {
  if (!state || !state.tracks) return;

  let maxEnd = 0;
  for (const track of Object.values(state.tracks)) {
    if (Array.isArray(track.clips)) {
      for (const clip of track.clips) {
        const clipEnd = (Number(clip.start) || 0) + (Number(clip.duration) || 0);
        if (clipEnd > maxEnd) {
          maxEnd = clipEnd;
        }
      }
    }
  }

  const baseDuration = 10;
  state.duration = Math.max(baseDuration, maxEnd);
  if (state.timeOut < state.duration) {
    state.timeOut = state.duration;
  }
}

/**
 * Dynamically adds a new track to the timeline state.
 * @param {object} state Timeline state
 * @param {object} [options={}] Track configuration
 * @returns {{ state: object, trackId: string, track: object }}
 */
export function addTrack(state, {
  type = 'video',
  name = null,
  volume = 1.0,
  mute = false,
  solo = false,
  visible = true,
  locked = false
} = {}) {
  if (!state) return { state, trackId: null, track: null };
  if (!state.tracks) state.tracks = {};
  if (!state.trackCounters) {
    state.trackCounters = { video: 0, audio: 0 };
    for (const t of Object.values(state.tracks)) {
      const isVid = t.type === 'video' || String(t.id).startsWith('v');
      const counterKey = isVid ? 'video' : 'audio';
      const parsedNum = parseInt(String(t.id).replace(/\D/g, '') || '0', 10);
      state.trackCounters[counterKey] = Math.max(state.trackCounters[counterKey] || 0, parsedNum);
    }
  }
  if (!Array.isArray(state.trackOrder)) {
    state.trackOrder = Object.keys(state.tracks);
  }

  const trackType = type === 'audio' ? 'audio' : 'video';
  state.trackCounters[trackType] = (state.trackCounters[trackType] || 0) + 1;
  const num = state.trackCounters[trackType];
  const trackId = (trackType === 'video' ? 'v' : 'a') + num;

  const defaultName = trackType === 'video'
    ? `V${num} (Video Track)`
    : `A${num} (Audio Track)`;

  const track = {
    id: trackId,
    type: trackType,
    name: name || defaultName,
    visible: Boolean(visible),
    mute: Boolean(mute),
    solo: Boolean(solo),
    volume: Number(volume) ?? 1.0,
    locked: Boolean(locked),
    clips: []
  };

  state.tracks[trackId] = track;

  // Track Order placement:
  // For video: prepends before other video tracks (highest V track is on top of UI stack)
  // For audio: appends at the end of audio tracks
  if (trackType === 'video') {
    const firstVideoIdx = state.trackOrder.findIndex(id => state.tracks[id]?.type === 'video' || String(id).startsWith('v'));
    if (firstVideoIdx >= 0) {
      state.trackOrder.splice(firstVideoIdx, 0, trackId);
    } else {
      state.trackOrder.unshift(trackId);
    }
  } else {
    let lastAudioIdx = -1;
    for (let i = state.trackOrder.length - 1; i >= 0; i--) {
      const tid = state.trackOrder[i];
      if (state.tracks[tid]?.type === 'audio' || String(tid).startsWith('a')) {
        lastAudioIdx = i;
        break;
      }
    }
    if (lastAudioIdx >= 0) {
      state.trackOrder.splice(lastAudioIdx + 1, 0, trackId);
    } else {
      state.trackOrder.push(trackId);
    }
  }

  return { state, trackId, track };
}

/**
 * Removes a track and all clips inside it.
 * @param {object} state Timeline state
 * @param {string} trackId Track ID
 * @returns {object} Updated timeline state
 */
export function removeTrack(state, trackId) {
  if (!state || !state.tracks || !state.tracks[trackId]) return state;

  const track = state.tracks[trackId];
  if (state.selectedClipId && Array.isArray(track.clips)) {
    if (track.clips.some(c => c.id === state.selectedClipId)) {
      state.selectedClipId = null;
    }
  }

  delete state.tracks[trackId];

  if (Array.isArray(state.trackOrder)) {
    state.trackOrder = state.trackOrder.filter(id => id !== trackId);
  }

  recalculateDuration(state);
  return state;
}

/**
 * Reorders timeline tracks according to new order array.
 * @param {object} state Timeline state
 * @param {Array<string>} newTrackOrder New array of track IDs
 * @returns {object} Updated timeline state
 */
export function reorderTracks(state, newTrackOrder) {
  if (!state || !state.tracks || !Array.isArray(newTrackOrder)) return state;

  const validIds = Object.keys(state.tracks);
  const isValid = newTrackOrder.length > 0 && newTrackOrder.every(id => validIds.includes(id));
  if (isValid) {
    const order = [...newTrackOrder];
    for (const id of validIds) {
      if (!order.includes(id)) {
        order.push(id);
      }
    }
    state.trackOrder = order;
  }
  return state;
}

/**
 * Duplicates an existing track and deep clones its clips with new unique IDs.
 * @param {object} state Timeline state
 * @param {string} trackId Track ID to duplicate
 * @returns {{ state: object, newTrackId: string|null }}
 */
export function duplicateTrack(state, trackId) {
  if (!state || !state.tracks || !state.tracks[trackId]) {
    return { state, newTrackId: null };
  }

  const origTrack = state.tracks[trackId];
  const { trackId: newTrackId, track: newTrack } = addTrack(state, {
    type: origTrack.type,
    name: origTrack.name ? `${origTrack.name} (Copy)` : null,
    volume: origTrack.volume,
    mute: origTrack.mute,
    solo: origTrack.solo,
    visible: origTrack.visible,
    locked: origTrack.locked
  });

  // Reposition adjacent to the original track in trackOrder
  if (Array.isArray(state.trackOrder)) {
    state.trackOrder = state.trackOrder.filter(id => id !== newTrackId);
    const origIdx = state.trackOrder.indexOf(trackId);
    if (origIdx >= 0) {
      state.trackOrder.splice(origIdx + 1, 0, newTrackId);
    } else {
      state.trackOrder.push(newTrackId);
    }
  }

  // Deep clone all clips with new IDs
  newTrack.clips = (origTrack.clips || []).map(clip => {
    const clonedData = JSON.parse(JSON.stringify(clip));
    delete clonedData.id;
    clonedData.trackId = newTrackId;
    if (origTrack.type === 'video') {
      return createVideoClip(newTrackId, clonedData);
    }
    return createAudioClip(newTrackId, clonedData);
  });

  recalculateDuration(state);
  return { state, newTrackId };
}

/**
 * Locks or unlocks a track to prevent accidental edits.
 * @param {object} state Timeline state
 * @param {string} trackId Track ID
 * @param {boolean} [locked=true] Locked state
 * @returns {object} Updated timeline state
 */
export function lockTrack(state, trackId, locked = true) {
  if (state?.tracks?.[trackId]) {
    state.tracks[trackId].locked = Boolean(locked);
  }
  return state;
}

/**
 * High-capacity batch insertion for 1,000+ clips with single duration recalculation.
 * @param {object} state Timeline state
 * @param {string} trackId Track ID
 * @param {Array<object>} clipsArray Array of clip data objects
 * @param {object} [options={}] Batch options
 * @param {'sequence'|'stack'} [options.mode='sequence'] Sequence (adjacent) or stack (same start)
 * @param {number} [options.startTime=0] Initial start time
 * @returns {object} Updated timeline state
 */
export function addClipsBatch(state, trackId, clipsArray, { mode = 'sequence', startTime = 0 } = {}) {
  if (!state || !state.tracks || !state.tracks[trackId] || !Array.isArray(clipsArray) || clipsArray.length === 0) {
    return state;
  }

  const track = state.tracks[trackId];
  if (!Array.isArray(track.clips)) {
    track.clips = [];
  }

  let currentStart = Number(startTime) || 0;

  for (const clipData of clipsArray) {
    const isVideo = track.type === 'video' || trackId.startsWith('v');
    const clip = isVideo
      ? createVideoClip(trackId, clipData)
      : createAudioClip(trackId, clipData);

    clip.trackId = trackId;

    if (mode === 'sequence') {
      clip.start = currentStart;
      currentStart += Number(clip.duration) || 0;
    } else if (mode === 'stack') {
      clip.start = Number(startTime) || 0;
    }

    track.clips.push(clip);
  }

  recalculateDuration(state);
  return state;
}

/**
 * Adds a clip to a specific track and adjusts timeline duration if needed.
 * @param {object} state Timeline state
 * @param {string} trackId Track ID
 * @param {object} clip Video or Audio clip
 * @returns {object} Updated timeline state
 */
export function addClip(state, trackId, clip) {
  if (!state || !state.tracks || !state.tracks[trackId]) {
    return state;
  }

  const track = state.tracks[trackId];
  clip.trackId = trackId;

  const existingIdx = track.clips.findIndex(c => c.id === clip.id);
  if (existingIdx >= 0) {
    track.clips[existingIdx] = clip;
  } else {
    track.clips.push(clip);
  }

  recalculateDuration(state);
  return state;
}

/**
 * Removes a clip by ID across all tracks in the state.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID
 * @returns {object} Updated timeline state
 */
export function removeClip(state, clipId) {
  if (!state || !state.tracks) return state;

  for (const track of Object.values(state.tracks)) {
    if (Array.isArray(track.clips)) {
      track.clips = track.clips.filter(c => c.id !== clipId);
    }
  }

  if (state.selectedClipId === clipId) {
    state.selectedClipId = null;
  }

  recalculateDuration(state);
  return state;
}

/**
 * Moves a clip across time or across compatible tracks, and recalculates sequence duration.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID
 * @param {object} [options={}] Movement options
 * @param {string} [options.newTrackId] Target track ID
 * @param {number} [options.newStart] New start timestamp
 * @param {number} [options.newDuration] New duration
 * @returns {object} Updated timeline state
 */
export function moveClip(state, clipId, { newTrackId, newStart, newDuration, moveLinked = true } = {}) {
  if (!state || !state.tracks || !clipId) return state;

  const { track: currentTrack, clip } = findClip(state, clipId);
  if (!clip || !currentTrack) return state;

  const origStart = Number(clip.start) || 0;
  let deltaStart = 0;

  // Track switching (only between compatible track types: video<->video, audio<->audio)
  if (newTrackId && newTrackId !== currentTrack.id) {
    const targetTrack = state.tracks[newTrackId];
    if (targetTrack) {
      const isClipVideo = currentTrack.type === 'video' || String(currentTrack.id).startsWith('v');
      const isTargetVideo = targetTrack.type === 'video' || String(targetTrack.id).startsWith('v');
      const isClipAudio = currentTrack.type === 'audio' || String(currentTrack.id).startsWith('a');
      const isTargetAudio = targetTrack.type === 'audio' || String(targetTrack.id).startsWith('a');

      if ((isClipVideo && isTargetVideo) || (isClipAudio && isTargetAudio)) {
        currentTrack.clips = currentTrack.clips.filter(c => c.id !== clipId);
        clip.trackId = newTrackId;
        if (!Array.isArray(targetTrack.clips)) {
          targetTrack.clips = [];
        }
        targetTrack.clips.push(clip);
      }
    }
  }

  if (newStart !== undefined) {
    const targetStart = Math.max(0, Number(newStart) || 0);
    deltaStart = targetStart - origStart;
    clip.start = targetStart;
  }

  if (newDuration !== undefined) {
    clip.duration = Math.max(0.1, Number(newDuration) || 0.1);
  }

  // Move linked clip if present and requested
  if (moveLinked && clip.linkedClipId) {
    const linkedFound = findClip(state, clip.linkedClipId);
    if (linkedFound.clip) {
      if (newStart !== undefined) {
        linkedFound.clip.start = Math.max(0, (Number(linkedFound.clip.start) || 0) + deltaStart);
      }
      if (newDuration !== undefined) {
        linkedFound.clip.duration = Math.max(0.1, Number(newDuration) || 0.1);
      }
    }
  }

  recalculateDuration(state);
  return state;
}

/**
 * Duplicates an existing clip, places it immediately after the original, and selects it.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID to duplicate
 * @returns {{ state: object, newClip: object|null }}
 */
export function duplicateClip(state, clipId) {
  if (!state || !state.tracks || !clipId) {
    return { state, newClip: null };
  }

  const { track, clip } = findClip(state, clipId);
  if (!clip || !track) {
    return { state, newClip: null };
  }

  const isVideo = track.type === 'video' || String(track.id).startsWith('v');
  const clonedData = { ...clip };
  delete clonedData.id;
  clonedData.name = clip.name ? `${clip.name} (Copy)` : 'Clip (Copy)';
  clonedData.start = (Number(clip.start) || 0) + (Number(clip.duration) || 0);

  if (clip.transform) {
    clonedData.transform = JSON.parse(JSON.stringify(clip.transform));
  }
  if (clip.audio) {
    clonedData.audio = JSON.parse(JSON.stringify(clip.audio));
  }
  if (clip.videoElement) {
    clonedData.videoElement = cloneSafeMediaElement(clip.videoElement, clip.src, 'video');
  }
  if (clip.audioElement) {
    clonedData.audioElement = cloneSafeMediaElement(clip.audioElement, clip.src, 'audio');
  }

  const newClip = isVideo
    ? createVideoClip(track.id, clonedData)
    : createAudioClip(track.id, clonedData);

  if (!Array.isArray(track.clips)) {
    track.clips = [];
  }
  track.clips.push(newClip);

  state.selectedClipId = newClip.id;
  if (!state.selectedClipIds) state.selectedClipIds = new Set();
  state.selectedClipIds.clear();
  state.selectedClipIds.add(newClip.id);
  recalculateDuration(state);

  return { state, newClip };
}

/**
 * Safely removes a clip, clears selectedClipId if active, and recalculates duration.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID to remove
 * @param {object} [options={}] Options
 * @param {boolean} [options.deleteLinked=true] Whether to also remove linked audio/video clip
 * @returns {object} Updated timeline state
 */
export function deleteClipSafely(state, clipId, { deleteLinked = true } = {}) {
  if (!state || !state.tracks || !clipId) return state;

  const found = findClip(state, clipId);
  const linkedId = found?.clip?.linkedClipId;

  removeClip(state, clipId);
  if (state.selectedClipId === clipId) {
    state.selectedClipId = null;
  }

  if (deleteLinked && linkedId) {
    removeClip(state, linkedId);
    if (state.selectedClipId === linkedId) {
      state.selectedClipId = null;
    }
  }

  recalculateDuration(state);
  return state;
}

/**
 * Ripple deletes a clip from a track and shifts all subsequent clips on that track to the left.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID to ripple delete
 * @param {object} [options={}] Options
 * @param {boolean} [options.deleteLinked=true] Whether to also ripple delete linked audio/video clip
 * @returns {object} Updated timeline state
 */
export function rippleDeleteClip(state, clipId, { deleteLinked = true } = {}) {
  if (!state || !state.tracks || !clipId) return state;

  const { track, clip } = findClip(state, clipId);
  if (!clip || !track || !Array.isArray(track.clips)) return state;

  const delStart = Number(clip.start) || 0;
  const delDuration = Number(clip.duration) || 0;
  const linkedId = clip.linkedClipId;

  // Remove clip
  track.clips = track.clips.filter(c => c.id !== clipId);

  // Shift subsequent clips on that track left
  for (const c of track.clips) {
    const cStart = Number(c.start) || 0;
    if (cStart >= delStart) {
      c.start = Math.max(delStart, cStart - delDuration);
    }
  }

  if (state.selectedClipId === clipId) {
    state.selectedClipId = null;
  }

  // Also ripple delete linked clip if present
  if (deleteLinked && linkedId) {
    const linkedFound = findClip(state, linkedId);
    if (linkedFound.track && Array.isArray(linkedFound.track.clips)) {
      linkedFound.track.clips = linkedFound.track.clips.filter(c => c.id !== linkedId);
      for (const lc of linkedFound.track.clips) {
        const lcStart = Number(lc.start) || 0;
        if (lcStart >= delStart) {
          lc.start = Math.max(delStart, lcStart - delDuration);
        }
      }
      if (state.selectedClipId === linkedId) {
        state.selectedClipId = null;
      }
    }
  }

  recalculateDuration(state);
  return state;
}

/**
 * Splits a clip into two continuous pieces at a split timestamp, with optional linked clip splitting.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID to split
 * @param {number} splitTime Timestamp in seconds
 * @param {object} [options={}] Options
 * @param {boolean} [options.splitLinked=true] Whether to split the linked audio/video clip too
 * @returns {{ state: object, newClipId: string|null }}
 */
export function splitClip(state, clipId, splitTime, { splitLinked = true } = {}) {
  if (!state || !state.tracks || !clipId) return { state, newClipId: null };
  const found = findClip(state, clipId);
  if (!found.clip || !found.track) return { state, newClipId: null };
  const { clip, track } = found;

  const sTime = Number(splitTime);
  if (sTime <= clip.start + 0.1 || sTime >= clip.start + clip.duration - 0.1) {
    return { state, newClipId: null };
  }

  const firstDuration = Math.round((sTime - clip.start) * 100) / 100;
  const secondDuration = Math.round((clip.duration - firstDuration) * 100) / 100;
  const secondOffset = Math.round(((clip.sourceOffset || 0) + firstDuration) * 100) / 100;

  clip.duration = firstDuration;

  const isVid = track.type === 'video' || String(track.id).startsWith('v');
  const newClipData = {
    name: `${clip.name} (Part 2)`,
    start: sTime,
    duration: secondDuration,
    sourceOffset: secondOffset,
    sourceDuration: clip.sourceDuration,
    src: clip.src,
    dataUrl: clip.dataUrl,
    videoElement: isVid ? cloneSafeMediaElement(clip.videoElement, clip.src, 'video') : null,
    audioElement: isVid
      ? cloneSafeMediaElement(clip.audioElement || clip.videoElement, clip.src, 'audio')
      : cloneSafeMediaElement(clip.audioElement, clip.src, 'audio'),
    transform: clip.transform ? JSON.parse(JSON.stringify(clip.transform)) : undefined,
    audio: clip.audio ? JSON.parse(JSON.stringify(clip.audio)) : undefined,
    volume: clip.volume,
    mute: clip.mute
  };

  const newClip = isVid ? createVideoClip(track.id, newClipData) : createAudioClip(track.id, newClipData);
  track.clips.push(newClip);

  // Split linked clip if requested
  if (splitLinked && clip.linkedClipId) {
    const linkedFound = findClip(state, clip.linkedClipId);
    if (linkedFound.clip && linkedFound.track) {
      const linkedClip = linkedFound.clip;
      const linkedTrack = linkedFound.track;
      linkedClip.duration = firstDuration;

      const isLinkedVid = linkedTrack.type === 'video' || String(linkedTrack.id).startsWith('v');
      const newLinkedData = {
        name: `${linkedClip.name} (Part 2)`,
        start: sTime,
        duration: secondDuration,
        sourceOffset: Math.round(((linkedClip.sourceOffset || 0) + firstDuration) * 100) / 100,
        sourceDuration: linkedClip.sourceDuration,
        src: linkedClip.src,
        dataUrl: linkedClip.dataUrl,
        videoElement: isLinkedVid ? cloneSafeMediaElement(linkedClip.videoElement, linkedClip.src, 'video') : null,
        audioElement: cloneSafeMediaElement(linkedClip.audioElement || linkedClip.videoElement, linkedClip.src, 'audio'),
        linkedClipId: newClip.id
      };
      const newLinkedClip = isLinkedVid ? createVideoClip(linkedTrack.id, newLinkedData) : createAudioClip(linkedTrack.id, newLinkedData);
      linkedTrack.clips.push(newLinkedClip);
      newClip.linkedClipId = newLinkedClip.id;
    }
  }

  recalculateDuration(state);
  return { state, newClipId: newClip.id };
}

/**
 * Finds a clip by its unique ID across all tracks.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID
 * @returns {{ track: object|null, clip: object|null }}
 */
export function findClip(state, clipId) {
  if (!state || !state.tracks) {
    return { track: null, clip: null };
  }

  for (const track of Object.values(state.tracks)) {
    if (Array.isArray(track.clips)) {
      const clip = track.clips.find(c => c.id === clipId);
      if (clip) {
        return { track, clip };
      }
    }
  }

  return { track: null, clip: null };
}

/**
 * Updates an existing clip with shallow patch properties and recalculates duration.
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID
 * @param {object} patch Properties to merge
 * @returns {object} Updated timeline state
 */
export function updateClip(state, clipId, patch = {}) {
  const { clip } = findClip(state, clipId);
  if (!clip) return state;

  Object.assign(clip, patch);
  recalculateDuration(state);
  return state;
}

/**
 * Returns active clips at a specific playback timestamp.
 * Video clips are sorted in rendering order: lower tracks (V1) render at bottom,
 * and higher tracks (V2, V3... Vn) render on top!
 * @param {object} state Timeline state
 * @param {number} time Current playback timestamp in seconds
 * @returns {{ videoClips: Array<object>, audioClips: Array<object> }}
 */
export function getActiveClipsAtTime(state, time) {
  const result = {
    videoClips: [],
    audioClips: []
  };

  if (!state || !state.tracks) return result;

  const t = Number(time) || 0;

  for (const track of Object.values(state.tracks)) {
    if (!Array.isArray(track.clips)) continue;

    const activeInTrack = track.clips.filter(clip => {
      const start = Number(clip.start) || 0;
      const duration = Number(clip.duration) || 0;
      return start <= t && t < start + duration;
    });

    if (track.type === 'video' || String(track.id).startsWith('v')) {
      result.videoClips.push(...activeInTrack);
    } else if (track.type === 'audio' || String(track.id).startsWith('a')) {
      result.audioClips.push(...activeInTrack);
    }
  }

  // Dynamic video layer ordering:
  // Video clips are sorted so lower tracks (V1) render at bottom, and higher tracks (V2, V3... Vn) render on top!
  const getLayerNum = id => {
    const m = String(id).match(/\d+/);
    return m ? parseInt(m[0], 10) : 1;
  };

  result.videoClips.sort((a, b) => {
    if (Array.isArray(state.trackOrder)) {
      const idxA = state.trackOrder.indexOf(a.trackId);
      const idxB = state.trackOrder.indexOf(b.trackId);
      if (idxA !== -1 && idxB !== -1 && idxA !== idxB) {
        return idxB - idxA;
      }
    }

    const numA = getLayerNum(a.trackId);
    const numB = getLayerNum(b.trackId);
    if (numA !== numB) return numA - numB;
    return 0;
  });

  return result;
}

/**
 * Sets a property on a track (volume, mute, solo, visible).
 * @param {object} state Timeline state
 * @param {string} trackId Track ID
 * @param {string} prop Property name
 * @param {*} value Property value
 * @returns {object} Updated timeline state
 */
export function setTrackProperty(state, trackId, prop, value) {
  if (state?.tracks?.[trackId]) {
    state.tracks[trackId][prop] = value;
  }
  return state;
}

/**
 * Computes whether a track is effectively muted.
 * A track is muted if its own mute flag is true, OR if solo is active on any track and this track is not soloed.
 * @param {object} track Track object
 * @param {boolean} soloActive Whether any track in the timeline has solo activated
 * @returns {boolean} True if track is effectively muted
 */
export function computeTrackEffectiveMute(track, soloActive) {
  if (!track) return true;
  return Boolean(track.mute || (soloActive && !track.solo));
}

/**
 * Checks whether any track in the state has solo active.
 * @param {object} state Timeline state
 * @returns {boolean}
 */
export function isAnySoloActive(state) {
  if (!state || !state.tracks) return false;
  return Object.values(state.tracks).some(t => Boolean(t.solo));
}

/**
 * Serializes timeline state for JSON storage (.hood bundle / localStorage).
 * Strips non-serializable DOM references (videoElement, audioElement) and keeps all timing/transform data.
 * @param {object} state Timeline state
 * @returns {object|null}
 */
export function serializeTimelineState(state) {
  if (!state || typeof state !== 'object') return null;

  const tracks = {};
  for (const [trkId, trk] of Object.entries(state.tracks || {})) {
    tracks[trkId] = {
      id: trk.id || trkId,
      type: trk.type || (trkId.startsWith('v') ? 'video' : 'audio'),
      name: trk.name || trkId.toUpperCase(),
      visible: trk.visible !== false,
      mute: Boolean(trk.mute),
      solo: Boolean(trk.solo),
      volume: Number(trk.volume) ?? 1.0,
      locked: Boolean(trk.locked),
      clips: (trk.clips || []).map(c => {
        const base = {
          id: c.id,
          trackId: c.trackId || trkId,
          name: c.name || '',
          start: Number(c.start) || 0,
          duration: Number(c.duration) || 5,
          sourceOffset: Number(c.sourceOffset) || 0,
          sourceDuration: Number(c.sourceDuration) || Number(c.duration) || 5,
          src: typeof c.src === 'string' && !c.src.startsWith('blob:') ? c.src : '',
          dataUrl: c.dataUrl || null
        };
        if (c.transform) {
          base.transform = { ...c.transform };
        }
        if (c.audio) {
          base.audio = { ...c.audio };
        }
        if (c.volume !== undefined) base.volume = c.volume;
        if (c.mute !== undefined) base.mute = Boolean(c.mute);
        if (c.loop !== undefined) base.loop = Boolean(c.loop);
        if (c.fadeIn !== undefined) base.fadeIn = c.fadeIn;
        if (c.fadeOut !== undefined) base.fadeOut = c.fadeOut;
        return base;
      })
    };
  }

  const trackOrder = Array.isArray(state.trackOrder)
    ? [...state.trackOrder]
    : Object.keys(tracks);

  const trackCounters = state.trackCounters
    ? { ...state.trackCounters }
    : { video: 2, audio: 3 };

  return {
    duration: Number(state.duration) || 10,
    currentTime: Number(state.currentTime) || 0,
    timeIn: Number(state.timeIn) || 0,
    timeOut: Number(state.timeOut) || Number(state.duration) || 10,
    masterVolume: Number(state.masterVolume) ?? 1.0,
    masterMute: Boolean(state.masterMute),
    selectedClipId: state.selectedClipId || null,
    selectedClipIds: Array.from(state.selectedClipIds || (state.selectedClipId ? [state.selectedClipId] : [])),
    trackOrder,
    trackCounters,
    tracks
  };
}

/**
 * Deserializes raw JSON timeline data back into a fully formed timeline state.
 * @param {object} data Serialized timeline state
 * @returns {object} Formatted timeline state
 */
export function deserializeTimelineState(data) {
  const defaults = createDefaultTimelineState();
  if (!data || typeof data !== 'object') return defaults;

  const tracks = {};
  if (data.tracks && typeof data.tracks === 'object') {
    for (const [trkId, trk] of Object.entries(data.tracks)) {
      const type = trk.type || (trkId.startsWith('v') ? 'video' : 'audio');
      tracks[trkId] = {
        id: trk.id || trkId,
        type,
        name: trk.name || (type === 'video' ? `V${trkId.replace(/\D/g, '')} (Video Track)` : `A${trkId.replace(/\D/g, '')} (Audio Track)`),
        visible: trk.visible !== false,
        mute: Boolean(trk.mute),
        solo: Boolean(trk.solo),
        volume: Number(trk.volume) ?? 1.0,
        locked: Boolean(trk.locked),
        clips: Array.isArray(trk.clips) ? trk.clips.map(c => {
          if (type === 'video' || trkId.startsWith('v')) {
            return createVideoClip(trkId, c);
          }
          return createAudioClip(trkId, c);
        }) : []
      };
    }
  } else {
    Object.assign(tracks, defaults.tracks);
  }

  const trackOrder = Array.isArray(data.trackOrder) && data.trackOrder.length > 0
    ? [...data.trackOrder]
    : Object.keys(tracks);

  const trackCounters = data.trackCounters && typeof data.trackCounters === 'object'
    ? { ...data.trackCounters }
    : defaults.trackCounters;

  const state = {
    duration: Number(data.duration) || defaults.duration,
    currentTime: Number(data.currentTime) || defaults.currentTime,
    timeIn: Number(data.timeIn) || defaults.timeIn,
    timeOut: Number(data.timeOut) || defaults.timeOut,
    masterVolume: Number(data.masterVolume) ?? defaults.masterVolume,
    masterMute: Boolean(data.masterMute),
    selectedClipId: data.selectedClipId || (Array.isArray(data.selectedClipIds) ? data.selectedClipIds[0] : null) || null,
    selectedClipIds: new Set(Array.isArray(data.selectedClipIds) ? data.selectedClipIds : (data.selectedClipId ? [data.selectedClipId] : [])),
    trackOrder,
    trackCounters,
    tracks
  };

  recalculateDuration(state);
  return state;
}

/**
 * Returns an array of currently selected clip IDs.
 * @param {object} state Timeline state
 * @returns {Array<string>}
 */
export function getSelectedClipIds(state) {
  if (!state) return [];
  if (state.selectedClipIds instanceof Set) {
    return Array.from(state.selectedClipIds);
  }
  return state.selectedClipId ? [state.selectedClipId] : [];
}

/**
 * Explicitly sets the active multi-clip selection.
 * @param {object} state Timeline state
 * @param {Array<string>|Set<string>|string|null} clipIds Clip IDs to select
 * @returns {object} Updated timeline state
 */
export function setSelectedClipIds(state, clipIds) {
  if (!state) return state;
  const idsArray = Array.isArray(clipIds)
    ? clipIds
    : (clipIds instanceof Set ? Array.from(clipIds) : (clipIds ? [clipIds] : []));
  state.selectedClipIds = new Set(idsArray);
  state.selectedClipId = idsArray[0] || null;
  return state;
}

/**
 * Toggles a single clip's selection status, supporting additive selection (Shift/Ctrl).
 * @param {object} state Timeline state
 * @param {string} clipId Clip ID
 * @param {boolean} [isAdditive=false] Whether to add/toggle without clearing others
 * @returns {object} Updated timeline state
 */
export function toggleClipSelection(state, clipId, isAdditive = false) {
  if (!state || !clipId) return state;
  if (!state.selectedClipIds) {
    state.selectedClipIds = new Set(state.selectedClipId ? [state.selectedClipId] : []);
  }

  if (!isAdditive) {
    state.selectedClipIds.clear();
    state.selectedClipIds.add(clipId);
  } else {
    if (state.selectedClipIds.has(clipId)) {
      state.selectedClipIds.delete(clipId);
    } else {
      state.selectedClipIds.add(clipId);
    }
  }

  state.selectedClipId = state.selectedClipIds.values().next().value || null;
  return state;
}

/**
 * Selects all clips across all tracks.
 * @param {object} state Timeline state
 * @returns {object} Updated timeline state
 */
export function selectAllClips(state) {
  if (!state || !state.tracks) return state;
  if (!state.selectedClipIds) state.selectedClipIds = new Set();
  state.selectedClipIds.clear();

  for (const track of Object.values(state.tracks)) {
    for (const clip of (track.clips || [])) {
      state.selectedClipIds.add(clip.id);
    }
  }

  state.selectedClipId = state.selectedClipIds.values().next().value || null;
  return state;
}

/**
 * Clears the multi-clip selection.
 * @param {object} state Timeline state
 * @returns {object} Updated timeline state
 */
export function clearClipSelection(state) {
  if (!state) return state;
  if (state.selectedClipIds) state.selectedClipIds.clear();
  state.selectedClipId = null;
  return state;
}

/**
 * Deletes a batch of clips simultaneously, optionally deleting their linked clips.
 * @param {object} state Timeline state
 * @param {Array<string>|Set<string>} clipIds Clip IDs to delete
 * @param {object} [options={}] Options
 * @param {boolean} [options.deleteLinked=true] Whether to delete linked clips too
 * @returns {object} Updated timeline state
 */
export function deleteClipsBatch(state, clipIds, { deleteLinked = true } = {}) {
  if (!state || !state.tracks) return state;
  const idsToDelete = new Set(Array.isArray(clipIds) ? clipIds : (clipIds instanceof Set ? Array.from(clipIds) : [clipIds]));

  if (deleteLinked) {
    for (const id of Array.from(idsToDelete)) {
      const found = findClip(state, id);
      if (found?.clip?.linkedClipId) {
        idsToDelete.add(found.clip.linkedClipId);
      }
    }
  }

  for (const track of Object.values(state.tracks)) {
    if (Array.isArray(track.clips)) {
      track.clips = track.clips.filter(c => !idsToDelete.has(c.id));
    }
  }

  if (state.selectedClipIds) {
    for (const id of idsToDelete) {
      state.selectedClipIds.delete(id);
    }
  }
  if (idsToDelete.has(state.selectedClipId)) {
    state.selectedClipId = state.selectedClipIds?.values().next().value || null;
  }

  recalculateDuration(state);
  return state;
}

/**
 * Moves a batch of selected clips together by a delta in seconds while preserving relative offsets.
 * Clamps delta so no clip's start goes below 0.
 * @param {object} state Timeline state
 * @param {Array<string>|Set<string>} clipIds Clip IDs to move
 * @param {number} deltaT Delta time in seconds
 * @param {object} [options={}] Options
 * @param {boolean} [options.moveLinked=true] Whether to also move linked clips
 * @returns {object} Updated timeline state
 */
export function moveClipsBatch(state, clipIds, deltaT, { moveLinked = true } = {}) {
  if (!state || !state.tracks || !deltaT) return state;
  const targetIds = new Set(Array.isArray(clipIds) ? clipIds : (clipIds instanceof Set ? Array.from(clipIds) : [clipIds]));

  if (moveLinked) {
    for (const id of Array.from(targetIds)) {
      const found = findClip(state, id);
      if (found?.clip?.linkedClipId) {
        targetIds.add(found.clip.linkedClipId);
      }
    }
  }

  const clipsToMove = [];
  for (const track of Object.values(state.tracks)) {
    for (const c of (track.clips || [])) {
      if (targetIds.has(c.id)) {
        clipsToMove.push(c);
      }
    }
  }

  if (clipsToMove.length === 0) return state;

  const minStart = Math.min(...clipsToMove.map(c => Number(c.start) || 0));
  const clampedDelta = Math.max(-minStart, Number(deltaT) || 0);

  for (const c of clipsToMove) {
    c.start = Math.round((c.start + clampedDelta) * 100) / 100;
  }

  recalculateDuration(state);
  return state;
}

/**
 * Duplicates a batch of clips and places them consecutively.
 * @param {object} state Timeline state
 * @param {Array<string>|Set<string>} clipIds Clip IDs to duplicate
 * @returns {{ state: object, newClips: Array<object> }}
 */
export function duplicateClipsBatch(state, clipIds) {
  if (!state || !state.tracks) return { state, newClips: [] };
  const idsToDup = Array.isArray(clipIds) ? clipIds : (clipIds instanceof Set ? Array.from(clipIds) : [clipIds]);
  const newClips = [];
  const newIds = [];

  for (const id of idsToDup) {
    const { newClip } = duplicateClip(state, id);
    if (newClip) {
      newClips.push(newClip);
      newIds.push(newClip.id);
    }
  }

  setSelectedClipIds(state, newIds);
  recalculateDuration(state);
  return { state, newClips };
}

/**
 * Resolves or auto-provisions a track for newly added/dropped media.
 * If the default track (e.g. v1 or a1) already contains clips, or if preferNewTrack is true,
 * it auto-spawns the next track layer (v2, v3... / a2, a3...) via addTrack.
 *
 * @param {object} state Timeline state
 * @param {'video'|'audio'} [type='video'] Track type
 * @param {object} [options={}] Options
 * @param {boolean} [options.preferNewTrack=false] Explicitly force a new track
 * @param {string} [options.preferredTrackId=null] Preferred target track ID
 * @returns {{ state: object, trackId: string, track: object, createdNew: boolean }}
 */
export function getOrCreateAvailableTrack(state, type = 'video', options = {}) {
  if (!state || !state.tracks) return { state, trackId: null, track: null, createdNew: false };
  const isVideo = type === 'video';
  const prefix = isVideo ? 'v' : 'a';

  if (!options.preferNewTrack) {
    if (options.preferredTrackId && state.tracks[options.preferredTrackId]) {
      const preferred = state.tracks[options.preferredTrackId];
      if (!preferred.locked && (!preferred.clips || preferred.clips.length === 0)) {
        return { state, trackId: preferred.id, track: preferred, createdNew: false };
      }
    }

    const baseTrackId = isVideo ? 'v1' : 'a1';
    const baseTrack = state.tracks[baseTrackId];
    if (baseTrack && !baseTrack.locked && (!baseTrack.clips || baseTrack.clips.length === 0)) {
      return { state, trackId: baseTrackId, track: baseTrack, createdNew: false };
    }

    for (const trk of Object.values(state.tracks)) {
      if ((trk.type === type || String(trk.id).startsWith(prefix)) && !trk.locked) {
        if (!trk.clips || trk.clips.length === 0) {
          return { state, trackId: trk.id, track: trk, createdNew: false };
        }
      }
    }
  }

  const { state: updatedState, trackId, track } = addTrack(state, { type });
  return { state: updatedState, trackId, track, createdNew: true };
}


