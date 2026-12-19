import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEffectiveVolume,
  calculateAudioEnvelope,
  MultiAudioMixer
} from '../src/lib/audio-mixer.js';

test('calculateEffectiveVolume computes multi-tier gains with mutes, solos, and master bounds', () => {
  // 1. Normal unmuted calculation
  const normal = calculateEffectiveVolume({
    clipVolume: 0.8,
    trackVolume: 0.5,
    masterVolume: 1.0
  });
  assert.equal(Math.round(normal * 100) / 100, 0.4);

  // 2. Volume clipping (max 2.0)
  const clamped = calculateEffectiveVolume({
    clipVolume: 1.8,
    trackVolume: 1.5,
    masterVolume: 1.0
  });
  assert.equal(clamped, 2.0);

  // 3. Clip mute overrides everything
  const clipMuted = calculateEffectiveVolume({
    clipVolume: 1.0,
    clipMute: true,
    trackVolume: 1.0,
    masterVolume: 1.0
  });
  assert.equal(clipMuted, 0);

  // 4. Track mute overrides everything
  const trackMuted = calculateEffectiveVolume({
    clipVolume: 1.0,
    trackVolume: 1.0,
    trackMute: true,
    masterVolume: 1.0
  });
  assert.equal(trackMuted, 0);

  // 5. Master mute overrides everything
  const masterMuted = calculateEffectiveVolume({
    clipVolume: 1.0,
    trackVolume: 1.0,
    masterMute: true
  });
  assert.equal(masterMuted, 0);

  // 6. Track solo isolation
  // When another track is soloed, this non-soloed track must be silent (0)
  const isolated = calculateEffectiveVolume({
    clipVolume: 1.0,
    trackVolume: 1.0,
    trackSolo: false,
    anySoloActive: true
  });
  assert.equal(isolated, 0);

  // When another track is soloed, but this track IS also soloed, sound passes
  const allowedSolo = calculateEffectiveVolume({
    clipVolume: 0.7,
    trackVolume: 1.0,
    trackSolo: true,
    anySoloActive: true
  });
  assert.equal(allowedSolo, 0.7);

  // 7. Non-positive or invalid inputs return 0
  assert.equal(calculateEffectiveVolume({ clipVolume: -1 }), 0);
  assert.equal(calculateEffectiveVolume({ clipVolume: 'invalid' }), 0);
});

test('calculateAudioEnvelope produces exact linear ramps for fade-in and fade-out', () => {
  const clipStart = 2;
  const clipDuration = 8; // clip runs from 2.0s to 10.0s
  const fadeIn = 2;       // ramp from 2.0s to 4.0s
  const fadeOut = 2;      // ramp down from 8.0s to 10.0s

  // Before clip starts
  assert.equal(calculateAudioEnvelope({ currentTime: 1.5, clipStart, clipDuration, fadeIn, fadeOut }), 0);

  // Exact start (0% volume ramp)
  assert.equal(calculateAudioEnvelope({ currentTime: 2.0, clipStart, clipDuration, fadeIn, fadeOut }), 0);

  // Midpoint of fade-in (50% ramp)
  assert.equal(calculateAudioEnvelope({ currentTime: 3.0, clipStart, clipDuration, fadeIn, fadeOut }), 0.5);

  // End of fade-in (100% full volume)
  assert.equal(calculateAudioEnvelope({ currentTime: 4.0, clipStart, clipDuration, fadeIn, fadeOut }), 1.0);

  // Plateau phase in middle
  assert.equal(calculateAudioEnvelope({ currentTime: 6.0, clipStart, clipDuration, fadeIn, fadeOut }), 1.0);

  // Beginning of fade-out (100% volume)
  assert.equal(calculateAudioEnvelope({ currentTime: 8.0, clipStart, clipDuration, fadeIn, fadeOut }), 1.0);

  // Midpoint of fade-out (50% ramp down)
  assert.equal(calculateAudioEnvelope({ currentTime: 9.0, clipStart, clipDuration, fadeIn, fadeOut }), 0.5);

  // At or after clip ends
  assert.equal(calculateAudioEnvelope({ currentTime: 10.0, clipStart, clipDuration, fadeIn, fadeOut }), 0);
  assert.equal(calculateAudioEnvelope({ currentTime: 11.0, clipStart, clipDuration, fadeIn, fadeOut }), 0);

  // Clip without fades stays at 1.0 for the entire span
  assert.equal(calculateAudioEnvelope({ currentTime: 5.0, clipStart: 0, clipDuration: 10 }), 1.0);
});

test('MultiAudioMixer manages node graph routing, dynamic volume syncing, and lifecycle', async () => {
  // Construct mock Web Audio context
  function createMockGain() {
    const targets = [];
    return {
      gain: {
        value: 1,
        setValueAtTime(v) { this.value = v; }
      },
      connect(dest) { targets.push(dest); },
      disconnect(dest) {
        if (dest) {
          const idx = targets.indexOf(dest);
          if (idx >= 0) targets.splice(idx, 1);
        } else {
          targets.length = 0;
        }
      },
      getTargets() { return targets; }
    };
  }

  function createMockSource() {
    const targets = [];
    return {
      connect(dest) { targets.push(dest); },
      disconnect(dest) {
        if (dest) {
          const idx = targets.indexOf(dest);
          if (idx >= 0) targets.splice(idx, 1);
        } else {
          targets.length = 0;
        }
      },
      getTargets() { return targets; }
    };
  }

  const mockSpeaker = { id: 'speakers' };
  const mockAudioTrack = { kind: 'audio', label: 'mix-out' };

  const mockCtx = {
    currentTime: 1.0,
    state: 'running',
    destination: mockSpeaker,
    createGain: createMockGain,
    createMediaElementSource: () => createMockSource(),
    createMediaStreamDestination: () => ({
      stream: {
        getAudioTracks: () => [mockAudioTrack]
      }
    }),
    async resume() { this.state = 'running'; },
    async close() { this.state = 'closed'; }
  };

  const mixer = new MultiAudioMixer({ audioContext: mockCtx });
  mixer.init();

  assert.equal(mixer.initialized, true);
  assert.ok(mixer.masterGain);
  assert.ok(mixer.speakerGain);
  assert.equal(mixer.destination, mockSpeaker);

  // MasterGain connected to speakerGain and recording destination
  const masterTargets = mixer.masterGain.getTargets();
  assert.equal(masterTargets.length, 2);
  assert.equal(masterTargets[0], mixer.speakerGain);
  assert.equal(mixer.speakerGain.getTargets()[0], mockSpeaker);

  // Test speaker mute isolation: muting speakers does not affect masterGain or recording
  mixer.muteSpeakers(true);
  assert.equal(mixer.speakerGain.gain.value, 0);
  assert.equal(mixer.masterGain.gain.value, 1);
  mixer.muteSpeakers(false);
  assert.equal(mixer.speakerGain.gain.value, 1);

  // Attach a source (e.g. background music on track a2)
  const mockMedia = { src: 'music.mp3' };
  const entry = mixer.attachTrackSource('clip_music_1', mockMedia, 'a2');

  assert.ok(entry);
  assert.equal(entry.clipId, 'clip_music_1');
  assert.equal(entry.trackId, 'a2');
  assert.ok(entry.sourceNode);
  assert.ok(entry.clipGain);
  assert.ok(entry.trackGain);

  // Verify graph routing: sourceNode -> clipGain -> trackGain -> masterGain
  assert.equal(entry.sourceNode.getTargets()[0], entry.clipGain);
  assert.equal(entry.clipGain.getTargets()[0], entry.trackGain);
  assert.equal(entry.trackGain.getTargets()[0], mixer.masterGain);

  // Test dynamic syncVolume
  const clip = { start: 0, duration: 10, volume: 0.8, fadeIn: 2, fadeOut: 2 };
  const track = { volume: 0.5, mute: false, solo: false };

  // At currentTime = 1.0s (halfway into 2s fade-in)
  // effectiveVolume = 0.8 * 0.5 = 0.4
  // envelope = 1.0 / 2.0 = 0.5
  // targetGain = 0.4 * 0.5 = 0.2
  const gainAt1 = mixer.syncVolume('clip_music_1', {
    clip,
    track,
    anySoloActive: false,
    masterVolume: 1.0,
    currentTime: 1.0
  });

  assert.equal(Math.round(gainAt1 * 100) / 100, 0.2);
  assert.equal(Math.round(entry.clipGain.gain.value * 100) / 100, 0.2);

  // When track is muted
  track.mute = true;
  const mutedGain = mixer.syncVolume('clip_music_1', {
    clip,
    track,
    anySoloActive: false,
    masterVolume: 1.0,
    currentTime: 1.0
  });
  assert.equal(mutedGain, 0);
  assert.equal(entry.clipGain.gain.value, 0);

  // Test getRecordAudioTracks
  const tracks = mixer.getRecordAudioTracks();
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].kind, 'audio');

  // Test detachSource
  const detached = mixer.detachSource('clip_music_1');
  assert.equal(detached, true);
  assert.equal(mixer.sources.size, 0);

  // Test close
  await mixer.close();
  assert.equal(mockCtx.state, 'closed');
  assert.equal(mixer.initialized, false);
});

test('MultiAudioMixer supports dynamic track gain creation, setTrackVolume, and detachTrack', async () => {
  function createMockGain() {
    const targets = [];
    return {
      gain: {
        value: 1,
        setValueAtTime(v) { this.value = v; }
      },
      connect(dest) { targets.push(dest); },
      disconnect(dest) {
        if (dest) {
          const idx = targets.indexOf(dest);
          if (idx >= 0) targets.splice(idx, 1);
        } else {
          targets.length = 0;
        }
      },
      getTargets() { return targets; }
    };
  }

  function createMockSource() {
    const targets = [];
    return {
      connect(dest) { targets.push(dest); },
      disconnect(dest) {
        if (dest) {
          const idx = targets.indexOf(dest);
          if (idx >= 0) targets.splice(idx, 1);
        } else {
          targets.length = 0;
        }
      },
      getTargets() { return targets; }
    };
  }

  const mockCtx = {
    currentTime: 0,
    state: 'running',
    destination: { id: 'speakers' },
    createGain: createMockGain,
    createMediaElementSource: () => createMockSource(),
    async close() { this.state = 'closed'; }
  };

  const mixer = new MultiAudioMixer({ audioContext: mockCtx });
  mixer.init();

  // Test dynamic creation of trackGain for ANY track ID (e.g. a4, a5, v2)
  const trackGainA4 = mixer.getOrCreateTrackGain('a4');
  assert.ok(trackGainA4);
  assert.equal(mixer.trackGains.has('a4'), true);
  // Verify connected to masterGain
  assert.equal(trackGainA4.getTargets()[0], mixer.masterGain);

  // Test setTrackVolume
  const appliedVol = mixer.setTrackVolume('a4', 0.65);
  assert.equal(appliedVol, 0.65);
  assert.equal(trackGainA4.gain.value, 0.65);

  // Attach a source on track a4
  const mockMedia = { src: 'dialogue.mp3' };
  const entry = mixer.attachTrackSource('clip_diag_1', mockMedia, 'a4');
  assert.ok(entry);
  assert.equal(entry.trackId, 'a4');
  assert.equal(mixer.sources.has('clip_diag_1'), true);

  // Detach track a4: should disconnect trackGain and detach any clips on this track
  const detached = mixer.detachTrack('a4');
  assert.equal(detached, true);
  assert.equal(mixer.trackGains.has('a4'), false);
  assert.equal(mixer.sources.has('clip_diag_1'), false);

  // Detaching non-existent track returns false
  assert.equal(mixer.detachTrack('non_existent'), false);

  await mixer.close();
});

