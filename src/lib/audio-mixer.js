/**
 * Hood Media Studio - Multi-Track Audio Mixer Engine
 * Part of FilmCraft & EffectCraft Video Compositor
 *
 * Implements Web Audio API multi-channel mixing, dynamic gain control,
 * audio envelope curves (fade-in / fade-out ramps), track solo/mute routing,
 * and MediaStream recording destination tapping.
 */

/**
 * Calculates effective volume considering clip volume/mute, track volume/mute/solo,
 * global solo state, and master volume/mute.
 *
 * @param {object} [options={}] Volume and mute options
 * @param {number} [options.clipVolume=1] Clip volume multiplier (0.0 - 2.0)
 * @param {boolean} [options.clipMute=false] Clip mute state
 * @param {number} [options.trackVolume=1] Track volume multiplier (0.0 - 2.0)
 * @param {boolean} [options.trackMute=false] Track mute state
 * @param {boolean} [options.trackSolo=false] Track solo state
 * @param {boolean} [options.anySoloActive=false] Whether any track has solo enabled
 * @param {number} [options.masterVolume=1] Master timeline volume
 * @param {boolean} [options.masterMute=false] Master timeline mute
 * @returns {number} Effective volume clamped between 0.0 and 2.0
 */
export function calculateEffectiveVolume({
  clipVolume = 1,
  clipMute = false,
  trackVolume = 1,
  trackMute = false,
  trackSolo = false,
  anySoloActive = false,
  masterVolume = 1,
  masterMute = false
} = {}) {
  // If master, track, or clip is explicitly muted, volume is strictly 0
  if (masterMute || trackMute || clipMute) {
    return 0;
  }

  // If any track is soloed and this track is NOT soloed, mute it
  if (anySoloActive && !trackSolo) {
    return 0;
  }

  const cVol = Math.max(0, Number(clipVolume) || 0);
  const tVol = Math.max(0, Number(trackVolume) || 0);
  const mVol = Math.max(0, Number(masterVolume) || 0);

  const total = cVol * tVol * mVol;
  if (isNaN(total) || total <= 0) {
    return 0;
  }

  // Clamp within safe audio gain limit [0.0, 2.0]
  return Math.min(2, total);
}

/**
 * Computes the audio envelope gain multiplier at the given timeline time,
 * handling linear fade-in and fade-out ramps.
 *
 * @param {object} options Envelope parameters
 * @param {number} options.currentTime Current playback timestamp in seconds
 * @param {number} options.clipStart Clip start timestamp on the timeline
 * @param {number} options.clipDuration Clip duration in seconds
 * @param {number} [options.fadeIn=0] Fade-in duration in seconds
 * @param {number} [options.fadeOut=0] Fade-out duration in seconds
 * @returns {number} Multiplier clamped between 0.0 and 1.0
 */
export function calculateAudioEnvelope({
  currentTime,
  clipStart,
  clipDuration,
  fadeIn = 0,
  fadeOut = 0
}) {
  const t = Number(currentTime);
  const start = Number(clipStart);
  const duration = Number(clipDuration);
  const fIn = Math.max(0, Number(fadeIn) || 0);
  const fOut = Math.max(0, Number(fadeOut) || 0);

  if (isNaN(t) || duration <= 0) {
    return 0;
  }

  // Outside active clip bounds
  if (t < start || t >= start + duration) {
    return 0;
  }

  const offset = t - start;
  const remaining = (start + duration) - t;

  let inMultiplier = 1;
  if (fIn > 0 && offset < fIn) {
    inMultiplier = Math.max(0, Math.min(1, offset / fIn));
  }

  let outMultiplier = 1;
  if (fOut > 0 && remaining < fOut) {
    outMultiplier = Math.max(0, Math.min(1, remaining / fOut));
  }

  // Return the combined envelope multiplier
  return Math.max(0, Math.min(1, Math.min(inMultiplier, outMultiplier)));
}

/**
 * Multi-Track Audio Mixer Node Graph Manager.
 * Orchestrates Web Audio API routing for multi-track NLE playback and export.
 *
 * Signal Graph:
 * [MediaElement]
 *       │
 *       ▼
 * [sourceNode]
 *       │
 *       ▼
 *  [clipGain] (Envelope & clip volume)
 *       │
 *       ▼
 *  [trackGain] (Track volume & mute)
 *       │
 *       ▼
 *  [masterGain] (Master volume & mute)
 *       ├──► destination (Speakers / Playback)
 *       └──► recordDestination (MediaStream for MediaRecorder export)
 */
export class MultiAudioMixer {
  /**
   * @param {object} [options={}]
   * @param {AudioContext|null} [options.audioContext=null] Optional existing AudioContext
   */
  constructor({ audioContext = null } = {}) {
    this.audioContext = audioContext;
    this.masterGain = null;
    this.speakerGain = null;
    this.destination = null;
    this.recordDestination = null;
    this.sources = new Map(); // clipId -> { clipId, mediaElement, trackId, sourceNode, clipGain, trackGain }
    this.trackGains = new Map(); // trackId -> GainNode
    this.initialized = false;
  }

  /**
   * Lazily initializes AudioContext, master gain, speaker destination,
   * and recording stream destination.
   */
  init() {
    if (this.initialized) return this;

    if (!this.audioContext) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AudioCtx) {
        this.audioContext = new AudioCtx();
      }
    }

    if (this.audioContext) {
      this.masterGain = this.audioContext.createGain();
      this.speakerGain = this.audioContext.createGain();
      this.destination = this.audioContext.destination;

      if (typeof this.audioContext.createMediaStreamDestination === 'function') {
        this.recordDestination = this.audioContext.createMediaStreamDestination();
      }

      if (this.masterGain && this.speakerGain && this.destination) {
        try {
          this.masterGain.connect(this.speakerGain);
          this.speakerGain.connect(this.destination);
        } catch {
          // Ignore connection errors on mock contexts
        }
      }

      if (this.masterGain && this.recordDestination) {
        try {
          this.masterGain.connect(this.recordDestination);
        } catch {
          // Ignore connection errors on mock contexts
        }
      }
    }

    this.initialized = true;
    return this;
  }

  /**
   * Mutes or unmutes physical speaker playback without affecting recording stream.
   * @param {boolean} [muted=true]
   */
  muteSpeakers(muted = true) {
    if (this.speakerGain?.gain) {
      this.speakerGain.gain.value = muted ? 0 : 1;
    }
  }

  /**
   * Sets volume for physical speaker playback.
   * @param {number} volume (0.0 to 2.0)
   */
  setSpeakerVolume(volume = 1) {
    if (this.speakerGain?.gain) {
      this.speakerGain.gain.value = Math.max(0, Number(volume) || 0);
    }
  }

  /**
   * Sets timeline master volume on masterGain bus.
   * @param {number} volume (0.0 to 2.0)
   */
  setMasterVolume(volume = 1) {
    if (this.masterGain?.gain) {
      this.masterGain.gain.value = Math.max(0, Number(volume) || 0);
    }
  }

  /**
   * Lazily retrieves or creates a track GainNode connected to masterGain.
   * Supports arbitrary dynamic track IDs (e.g. a1...an, v1...vn).
   * @param {string} trackId Track identifier
   * @returns {GainNode|null}
   */
  getOrCreateTrackGain(trackId) {
    let trackGain = this.trackGains.get(trackId);
    if (!trackGain && this.audioContext) {
      trackGain = this.audioContext.createGain();
      if (this.masterGain) {
        try {
          trackGain.connect(this.masterGain);
        } catch {
          // Ignore mock connection errors
        }
      }
      this.trackGains.set(trackId, trackGain);
    }
    return trackGain;
  }

  /**
   * Attaches a media element to the multi-track audio graph.
   * Connects: sourceNode -> clipGain -> trackGain -> masterGain.
   *
   * @param {string} clipId Unique clip identifier
   * @param {HTMLMediaElement} mediaElement Audio or video element
   * @param {string} [trackId='a1'] Track identifier
   * @returns {object|null} Attached source record
   */
  attachTrackSource(clipId, mediaElement, trackId = 'a1') {
    if (!this.initialized) {
      this.init();
    }

    if (this.sources.has(clipId)) {
      this.detachSource(clipId);
    }

    let sourceNode = mediaElement?._hoodAudioSourceNode;
    if (!sourceNode && this.audioContext && typeof this.audioContext.createMediaElementSource === 'function') {
      try {
        sourceNode = this.audioContext.createMediaElementSource(mediaElement);
        if (mediaElement) {
          mediaElement._hoodAudioSourceNode = sourceNode;
        }
      } catch {
        // Handle elements already connected or mocks
      }
    }

    const clipGain = this.audioContext ? this.audioContext.createGain() : null;
    const trackGain = this.getOrCreateTrackGain(trackId);

    if (sourceNode && clipGain) {
      try {
        sourceNode.connect(clipGain);
      } catch {
        // Ignore mock connection errors
      }
    }

    if (clipGain && trackGain) {
      try {
        clipGain.connect(trackGain);
      } catch {
        // Ignore mock connection errors
      }
    }

    const entry = {
      clipId,
      mediaElement,
      trackId,
      sourceNode,
      clipGain,
      trackGain
    };

    this.sources.set(clipId, entry);
    return entry;
  }

  /**
   * Sets the volume gain on a specific track gain node.
   * @param {string} trackId Track ID
   * @param {number} volume Gain multiplier (0.0 to 2.0)
   * @returns {number} The clamped volume value applied
   */
  setTrackVolume(trackId, volume) {
    const trackGain = this.getOrCreateTrackGain(trackId);
    if (!trackGain) return 0;

    const val = Math.max(0, Math.min(2, Number(volume) || 0));
    if (trackGain.gain) {
      if (typeof trackGain.gain.setValueAtTime === 'function' && this.audioContext?.currentTime !== undefined) {
        try {
          trackGain.gain.setValueAtTime(val, this.audioContext.currentTime);
        } catch {
          trackGain.gain.value = val;
        }
      } else {
        trackGain.gain.value = val;
      }
    }
    return val;
  }

  /**
   * Disconnects all sources on a track and removes the track gain node.
   * @param {string} trackId Track identifier
   * @returns {boolean} True if track was found and detached
   */
  detachTrack(trackId) {
    for (const [clipId, entry] of Array.from(this.sources.entries())) {
      if (entry.trackId === trackId) {
        this.detachSource(clipId);
      }
    }

    const trackGain = this.trackGains.get(trackId);
    if (trackGain) {
      try {
        trackGain.disconnect();
      } catch {
        // Disconnect gracefully
      }
      this.trackGains.delete(trackId);
      return true;
    }
    return false;
  }

  /**
   * Disconnects and cleans up audio nodes associated with a clip.
   * @param {string} clipId Clip identifier
   * @returns {boolean} True if detached
   */
  detachSource(clipId) {
    const entry = this.sources.get(clipId);
    if (!entry) return false;

    if (entry.sourceNode && entry.clipGain) {
      try {
        entry.sourceNode.disconnect(entry.clipGain);
      } catch {
        // Disconnect gracefully
      }
    }

    if (entry.clipGain) {
      try {
        entry.clipGain.disconnect();
      } catch {
        // Disconnect gracefully
      }
    }

    this.sources.delete(clipId);
    return true;
  }

  /**
   * Synchronizes dynamic volume and envelope ramp for an attached clip.
   *
   * @param {string} clipId Clip identifier
   * @param {object} options Options containing clip, track, solo/mute flags, and currentTime
   * @returns {number} Final computed target gain
   */
  syncVolume(clipId, {
    clip,
    track,
    anySoloActive = false,
    masterVolume = 1,
    masterMute = false,
    currentTime = 0
  } = {}) {
    const entry = this.sources.get(clipId);
    if (!entry) return 0;

    const effectiveVolume = calculateEffectiveVolume({
      clipVolume: clip?.volume ?? clip?.audio?.volume ?? 1,
      clipMute: clip?.mute ?? clip?.audio?.mute ?? false,
      trackVolume: track?.volume ?? 1,
      trackMute: track?.mute ?? false,
      trackSolo: track?.solo ?? false,
      anySoloActive,
      masterVolume,
      masterMute
    });

    const envelope = calculateAudioEnvelope({
      currentTime,
      clipStart: clip?.start ?? 0,
      clipDuration: clip?.duration ?? 5,
      fadeIn: clip?.fadeIn ?? clip?.audio?.fadeIn ?? 0,
      fadeOut: clip?.fadeOut ?? clip?.audio?.fadeOut ?? 0
    });

    const targetGain = effectiveVolume * envelope;

    if (entry.clipGain?.gain) {
      if (typeof entry.clipGain.gain.setValueAtTime === 'function' && this.audioContext?.currentTime !== undefined) {
        try {
          entry.clipGain.gain.setValueAtTime(targetGain, this.audioContext.currentTime);
        } catch {
          entry.clipGain.gain.value = targetGain;
        }
      } else {
        entry.clipGain.gain.value = targetGain;
      }
    }

    return targetGain;
  }

  /**
   * Returns audio tracks from the recording destination stream.
   * @returns {Array<MediaStreamTrack>}
   */
  getRecordAudioTracks() {
    if (this.recordDestination?.stream && typeof this.recordDestination.stream.getAudioTracks === 'function') {
      return this.recordDestination.stream.getAudioTracks();
    }
    return [];
  }

  /**
   * Resumes audio context if in suspended state.
   */
  async resume() {
    if (this.audioContext && typeof this.audioContext.resume === 'function' && this.audioContext.state === 'suspended') {
      return await this.audioContext.resume();
    }
  }

  /**
   * Disconnects all audio nodes and closes the audio context.
   */
  async close() {
    for (const clipId of Array.from(this.sources.keys())) {
      this.detachSource(clipId);
    }

    for (const trackGain of this.trackGains.values()) {
      try {
        trackGain.disconnect();
      } catch {
        // Disconnect gracefully
      }
    }
    this.trackGains.clear();

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Disconnect gracefully
      }
    }

    if (this.audioContext && typeof this.audioContext.close === 'function') {
      try {
        await this.audioContext.close();
      } catch {
        // Close gracefully
      }
    }

    this.initialized = false;
  }
}
