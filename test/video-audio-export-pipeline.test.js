import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MultiAudioMixer, calculateEffectiveVolume } from '../src/lib/audio-mixer.js';
import {
  createDefaultTimelineState,
  createVideoClip,
  createAudioClip,
  addClipsBatch
} from '../src/lib/multitrack-state.js';

describe('Video & Audio Export and Timeline Stacking Pipeline', () => {
  it('audio mixer: muteSpeakers isolates speaker output while recordDestination stays active', () => {
    let speakerGainVal = 1;
    let masterGainVal = 1;

    const mockCtx = {
      state: 'running',
      resume: async () => {},
      createGain: () => ({
        gain: {
          get value() { return 1; },
          set value(v) { /* track or clip gain */ }
        },
        connect: () => {},
        disconnect: () => {}
      }),
      createMediaStreamDestination: () => ({
        stream: {
          getAudioTracks: () => [{ kind: 'audio', id: 'rec_track_1', enabled: true }]
        }
      }),
      createMediaElementSource: () => ({
        connect: () => {},
        disconnect: () => {}
      }),
      destination: {}
    };

    const mixer = new MultiAudioMixer({ audioContext: mockCtx });
    mixer.init();

    // Mock masterGain and speakerGain values
    Object.defineProperty(mixer.masterGain.gain, 'value', {
      get: () => masterGainVal,
      set: v => { masterGainVal = v; }
    });
    Object.defineProperty(mixer.speakerGain.gain, 'value', {
      get: () => speakerGainVal,
      set: v => { speakerGainVal = v; }
    });

    mixer.setMasterVolume(0.85);
    assert.equal(masterGainVal, 0.85, 'Master gain must be set to 0.85');

    // Mute speakers during video export
    mixer.muteSpeakers(true);
    assert.equal(speakerGainVal, 0, 'Speaker gain must be 0 to silence hardware speakers during export');
    assert.equal(masterGainVal, 0.85, 'Master gain must NOT be zeroed, keeping full audio stream recording active');

    // Unmute after export
    mixer.muteSpeakers(false);
    assert.equal(speakerGainVal, 1, 'Speaker gain gate must restore to 1 (pass-through)');

    const recTracks = mixer.getRecordAudioTracks();
    assert.equal(recTracks.length, 1);
    assert.equal(recTracks[0].id, 'rec_track_1');
  });

  it('multitrack state: video and audio clips retain DOM media elements for real rendering', () => {
    const dummyVideo = { tagName: 'VIDEO', videoWidth: 1920, videoHeight: 1080, currentTime: 0 };
    const dummyAudio = { tagName: 'AUDIO', currentTime: 0 };

    const vClip = createVideoClip('v2', {
      name: 'Overlay 1',
      start: 2,
      duration: 6,
      src: 'blob:video-1',
      videoElement: dummyVideo
    });

    assert.equal(vClip.videoElement, dummyVideo, 'Video element reference must be retained');
    assert.equal(vClip.src, 'blob:video-1');

    const aClip = createAudioClip('a2', {
      name: 'BGM Track',
      start: 0,
      duration: 15,
      src: 'blob:audio-1',
      audioElement: dummyAudio
    });

    assert.equal(aClip.audioElement, dummyAudio, 'Audio element reference must be retained');
    assert.equal(aClip.src, 'blob:audio-1');
  });

  it('batch addition retains media elements across multiple stacked clips', () => {
    const state = createDefaultTimelineState();
    const v1 = { tagName: 'VIDEO', videoWidth: 1280 };
    const v2 = { tagName: 'VIDEO', videoWidth: 1920 };

    const batch = [
      { name: 'Clip 1', duration: 4, src: 'blob:v1', videoElement: v1 },
      { name: 'Clip 2', duration: 5, src: 'blob:v2', videoElement: v2 }
    ];

    addClipsBatch(state, 'v2', batch, { mode: 'sequence', startTime: 0 });

    const track = state.tracks.v2;
    assert.equal(track.clips.length, 2);
    assert.equal(track.clips[0].videoElement, v1);
    assert.equal(track.clips[1].videoElement, v2);
    assert.equal(track.clips[0].start, 0);
    assert.equal(track.clips[1].start, 4);
  });

  it('calculateEffectiveVolume produces full amplitude when master is active and not muted', () => {
    const vol = calculateEffectiveVolume({
      clipVolume: 1.0,
      clipMute: false,
      trackVolume: 1.0,
      trackMute: false,
      masterVolume: 1.0,
      masterMute: false
    });
    assert.equal(vol, 1.0, 'Effective volume must be 1.0');

    const mutedVol = calculateEffectiveVolume({
      clipVolume: 1.0,
      clipMute: false,
      trackVolume: 1.0,
      trackMute: false,
      masterVolume: 1.0,
      masterMute: true
    });
    assert.equal(mutedVol, 0, 'Effective volume must be 0 when masterMute is true');
  });
});
