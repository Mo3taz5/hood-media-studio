import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTimelineState,
  createVideoClip,
  createAudioClip,
  addTrack,
  removeTrack,
  reorderTracks,
  duplicateTrack,
  lockTrack,
  addClipsBatch,
  addClip,
  removeClip,
  findClip,
  updateClip,
  getActiveClipsAtTime,
  setTrackProperty,
  computeTrackEffectiveMute,
  isAnySoloActive,
  serializeTimelineState,
  deserializeTimelineState,
  moveClip,
  duplicateClip,
  deleteClipSafely,
  rippleDeleteClip,
  splitClip,
  getSelectedClipIds,
  setSelectedClipIds,
  toggleClipSelection,
  selectAllClips,
  clearClipSelection,
  deleteClipsBatch,
  moveClipsBatch,
  duplicateClipsBatch,
  getOrCreateAvailableTrack
} from '../src/lib/multitrack-state.js';


test('createDefaultTimelineState initializes complete 5-track timeline hierarchy', () => {
  const state = createDefaultTimelineState();

  assert.equal(state.duration, 10);
  assert.equal(state.currentTime, 0);
  assert.equal(state.timeIn, 0);
  assert.equal(state.timeOut, 10);
  assert.equal(state.masterVolume, 1.0);
  assert.equal(state.masterMute, false);
  assert.equal(state.selectedClipId, null);

  const trackKeys = Object.keys(state.tracks);
  assert.deepEqual(trackKeys, ['v2', 'v1', 'a1', 'a2', 'a3']);

  assert.equal(state.tracks.v1.type, 'video');
  assert.equal(state.tracks.v1.name, 'V1 (Main Video)');
  assert.equal(state.tracks.v1.visible, true);
  assert.equal(state.tracks.v1.mute, false);
  assert.equal(state.tracks.v1.solo, false);
  assert.deepEqual(state.tracks.v1.clips, []);

  assert.equal(state.tracks.v2.type, 'video');
  assert.equal(state.tracks.v2.name, 'V2 (Overlay / PiP)');
  assert.equal(state.tracks.v2.visible, true);

  assert.equal(state.tracks.a1.type, 'audio');
  assert.equal(state.tracks.a1.name, 'A1 (Video Audio)');

  assert.equal(state.tracks.a2.type, 'audio');
  assert.equal(state.tracks.a2.name, 'A2 (Music BGM)');

  assert.equal(state.tracks.a3.type, 'audio');
  assert.equal(state.tracks.a3.name, 'A3 (SFX / Voice)');
});

test('createVideoClip generates unique IDs and appropriate defaults for V1 and V2', () => {
  const clipV1 = createVideoClip('v1');
  assert.match(clipV1.id, /^clip_v_\d+_[a-z0-9]+$/);
  assert.equal(clipV1.trackId, 'v1');
  assert.equal(clipV1.name, 'Main Video');
  assert.equal(clipV1.start, 0);
  assert.equal(clipV1.duration, 5);
  assert.equal(clipV1.sourceOffset, 0);
  assert.equal(clipV1.sourceDuration, 5);
  assert.equal(clipV1.transform.scale, 1.0);
  assert.equal(clipV1.transform.layout, 'fit');
  assert.equal(clipV1.transform.blendMode, 'source-over');
  assert.equal(clipV1.transform.opacity, 1.0);
  assert.equal(clipV1.transform.chromaKey, false);
  assert.equal(clipV1.audio.volume, 1.0);
  assert.equal(clipV1.audio.mute, false);

  const clipV2 = createVideoClip('v2', {
    name: 'Facecam PiP',
    start: 2,
    duration: 6,
    transform: { chromaKey: true, chromaColor: '#00ff00', layout: 'pip-br' }
  });
  assert.equal(clipV2.trackId, 'v2');
  assert.equal(clipV2.name, 'Facecam PiP');
  assert.equal(clipV2.start, 2);
  assert.equal(clipV2.duration, 6);
  assert.equal(clipV2.transform.scale, 0.4); // V2 defaults to 40% PiP
  assert.equal(clipV2.transform.layout, 'pip-br');
  assert.equal(clipV2.transform.chromaKey, true);
  assert.equal(clipV2.transform.chromaColor, '#00ff00');

  const mockVideoEl = { videoWidth: 1920, videoHeight: 1080 };
  const clipWithVideo = createVideoClip('v2', { videoElement: mockVideoEl });
  assert.equal(clipWithVideo.videoElement, mockVideoEl);
});

test('createAudioClip generates unique IDs and proper audio track defaults', () => {
  const clipBgm = createAudioClip('a2');
  assert.match(clipBgm.id, /^clip_a_\d+_[a-z0-9]+$/);
  assert.equal(clipBgm.trackId, 'a2');
  assert.equal(clipBgm.name, 'Background Music');
  assert.equal(clipBgm.volume, 1.0);
  assert.equal(clipBgm.mute, false);

  const mockAudioEl = { duration: 30 };
  const clipWithAudio = createAudioClip('a2', { audioElement: mockAudioEl });
  assert.equal(clipWithAudio.audioElement, mockAudioEl);
  assert.equal(clipBgm.loop, false);
  assert.equal(clipBgm.fadeIn, 0);
  assert.equal(clipBgm.fadeOut, 0);
  assert.equal(clipBgm.peaks, null);

  const clipSfx = createAudioClip('a3', {
    name: 'Laser Blast',
    start: 1.5,
    duration: 0.8,
    volume: 0.75,
    fadeIn: 0.1,
    fadeOut: 0.2
  });
  assert.equal(clipSfx.name, 'Laser Blast');
  assert.equal(clipSfx.start, 1.5);
  assert.equal(clipSfx.duration, 0.8);
  assert.equal(clipSfx.volume, 0.75);
  assert.equal(clipSfx.fadeIn, 0.1);
  assert.equal(clipSfx.fadeOut, 0.2);
});

test('addClip, findClip, updateClip, and removeClip manage clip lifecycle and recalculate duration', () => {
  const state = createDefaultTimelineState();
  const v1Clip = createVideoClip('v1', { id: 'clip_main_1', start: 0, duration: 8 });
  const a2Clip = createAudioClip('a2', { id: 'clip_music_1', start: 4, duration: 9 }); // Ends at 13s

  addClip(state, 'v1', v1Clip);
  assert.equal(state.tracks.v1.clips.length, 1);
  assert.equal(state.duration, 10); // Still 10 because 8 <= 10

  addClip(state, 'a2', a2Clip);
  assert.equal(state.tracks.a2.clips.length, 1);
  assert.equal(state.duration, 13); // Recalculated because 4 + 9 = 13 > 10
  assert.equal(state.timeOut, 13);

  // findClip
  const found = findClip(state, 'clip_main_1');
  assert.equal(found.track.id, 'v1');
  assert.equal(found.clip.id, 'clip_main_1');

  const notFound = findClip(state, 'non_existent_id');
  assert.equal(notFound.track, null);
  assert.equal(notFound.clip, null);

  // updateClip
  updateClip(state, 'clip_main_1', { duration: 15 });
  assert.equal(found.clip.duration, 15);
  assert.equal(state.duration, 15); // Recalculated to 15

  // removeClip
  state.selectedClipId = 'clip_main_1';
  removeClip(state, 'clip_main_1');
  assert.equal(state.tracks.v1.clips.length, 0);
  assert.equal(state.selectedClipId, null);
});

test('getActiveClipsAtTime retrieves overlapping clips and orders video tracks correctly (V1 before V2)', () => {
  const state = createDefaultTimelineState();

  const v1 = createVideoClip('v1', { id: 'v1_clip', start: 0, duration: 6 });
  const v2 = createVideoClip('v2', { id: 'v2_clip', start: 2, duration: 5 }); // active from 2 to 7
  const a1 = createAudioClip('a1', { id: 'a1_clip', start: 0, duration: 6 });
  const a2 = createAudioClip('a2', { id: 'a2_clip', start: 5, duration: 4 }); // active from 5 to 9

  addClip(state, 'v1', v1);
  addClip(state, 'v2', v2);
  addClip(state, 'a1', a1);
  addClip(state, 'a2', a2);

  // At time = 1s: v1 and a1 active
  const active1 = getActiveClipsAtTime(state, 1);
  assert.equal(active1.videoClips.length, 1);
  assert.equal(active1.videoClips[0].id, 'v1_clip');
  assert.equal(active1.audioClips.length, 1);
  assert.equal(active1.audioClips[0].id, 'a1_clip');

  // At time = 3s: both v1 and v2 active, a1 active. v1 must come before v2
  const active3 = getActiveClipsAtTime(state, 3);
  assert.equal(active3.videoClips.length, 2);
  assert.equal(active3.videoClips[0].id, 'v1_clip');
  assert.equal(active3.videoClips[1].id, 'v2_clip');
  assert.equal(active3.audioClips.length, 1);
  assert.equal(active3.audioClips[0].id, 'a1_clip');

  // At time = 5.5s: v1 (0-6), v2 (2-7), a1 (0-6), a2 (5-9) all active
  const active5 = getActiveClipsAtTime(state, 5.5);
  assert.equal(active5.videoClips.length, 2);
  assert.equal(active5.audioClips.length, 2);

  // At time = 8s: only a2 active
  const active8 = getActiveClipsAtTime(state, 8);
  assert.equal(active8.videoClips.length, 0);
  assert.equal(active8.audioClips.length, 1);
  assert.equal(active8.audioClips[0].id, 'a2_clip');

  // At time = 12s: none active
  const active12 = getActiveClipsAtTime(state, 12);
  assert.equal(active12.videoClips.length, 0);
  assert.equal(active12.audioClips.length, 0);
});

test('Track solo and mute properties isolate audio tracks properly', () => {
  const state = createDefaultTimelineState();

  // Test setTrackProperty
  setTrackProperty(state, 'a2', 'volume', 0.8);
  setTrackProperty(state, 'a2', 'solo', true);
  assert.equal(state.tracks.a2.volume, 0.8);
  assert.equal(state.tracks.a2.solo, true);

  const soloActive = isAnySoloActive(state);
  assert.equal(soloActive, true);

  // a2 is soloed, so it should NOT be effectively muted
  assert.equal(computeTrackEffectiveMute(state.tracks.a2, soloActive), false);

  // a1 is NOT soloed, so with soloActive=true, it MUST be effectively muted
  assert.equal(computeTrackEffectiveMute(state.tracks.a1, soloActive), true);

  // If a2 is also directly muted, even though soloed, it should be effectively muted
  state.tracks.a2.mute = true;
  assert.equal(computeTrackEffectiveMute(state.tracks.a2, soloActive), true);

  // If solo is cleared
  state.tracks.a2.solo = false;
  state.tracks.a2.mute = false;
  assert.equal(isAnySoloActive(state), false);
  assert.equal(computeTrackEffectiveMute(state.tracks.a1, false), false);
  assert.equal(computeTrackEffectiveMute(state.tracks.a2, false), false);
});

test('serializeTimelineState strips non-serializable DOM elements and deserializeTimelineState restores state hierarchy', () => {
  const state = createDefaultTimelineState();
  const mockVideoEl = { tagName: 'VIDEO', src: 'blob:http://localhost/mock-vid' };
  const mockAudioEl = { tagName: 'AUDIO', src: 'blob:http://localhost/mock-aud' };

  const v1Clip = createVideoClip('v1', {
    id: 'v1_test',
    name: 'Primary Video',
    start: 0,
    duration: 8,
    src: 'https://hood.media/videos/clip1.mp4'
  });
  v1Clip.videoElement = mockVideoEl; // Attach circular/DOM element

  const v2Clip = createVideoClip('v2', {
    id: 'v2_test',
    name: 'PiP Overlay',
    start: 2,
    duration: 5,
    transform: { layout: 'pip-br', scale: 0.35, chromaKey: true, chromaTolerance: 0.3 }
  });
  v2Clip.videoElement = mockVideoEl;

  const a2Clip = createAudioClip('a2', {
    id: 'a2_test',
    name: 'Epic BGM',
    start: 1,
    duration: 7,
    volume: 0.85,
    fadeIn: 1.5,
    fadeOut: 2.0
  });
  a2Clip.audioElement = mockAudioEl;

  addClip(state, 'v1', v1Clip);
  addClip(state, 'v2', v2Clip);
  addClip(state, 'a2', a2Clip);
  setTrackProperty(state, 'v2', 'visible', true);
  setTrackProperty(state, 'a2', 'volume', 0.9);

  // Serialize
  const serialized = serializeTimelineState(state);
  assert.ok(serialized);
  assert.equal(serialized.duration, 10);
  assert.equal(serialized.tracks.v1.clips.length, 1);
  assert.equal(serialized.tracks.v2.clips.length, 1);
  assert.equal(serialized.tracks.a2.clips.length, 1);

  // Verify non-serializable DOM elements were stripped
  assert.equal(serialized.tracks.v1.clips[0].videoElement, undefined);
  assert.equal(serialized.tracks.v2.clips[0].videoElement, undefined);
  assert.equal(serialized.tracks.a2.clips[0].audioElement, undefined);

  // Verify JSON round-trip safely without throwing
  const jsonString = JSON.stringify(serialized);
  const parsedJson = JSON.parse(jsonString);

  // Deserialize
  const restored = deserializeTimelineState(parsedJson);
  assert.equal(restored.duration, 10);
  assert.equal(restored.tracks.v1.clips.length, 1);
  assert.equal(restored.tracks.v1.clips[0].name, 'Primary Video');
  assert.equal(restored.tracks.v2.clips[0].transform.layout, 'pip-br');
  assert.equal(restored.tracks.v2.clips[0].transform.chromaKey, true);
  assert.equal(restored.tracks.a2.clips[0].fadeIn, 1.5);
  assert.equal(restored.tracks.a2.clips[0].fadeOut, 2.0);
  assert.equal(restored.tracks.a2.volume, 0.9);

  // Test deserialize with null/empty fallback
  const fallback = deserializeTimelineState(null);
  assert.equal(fallback.duration, 10);
  assert.ok(fallback.tracks.v1);
});

test('addTrack auto-generates IDs and places tracks in trackOrder correctly', () => {
  const state = createDefaultTimelineState();
  assert.deepEqual(state.trackOrder, ['v2', 'v1', 'a1', 'a2', 'a3']);

  // Add Video track -> should get id 'v3' and be prepended before other video tracks
  const { trackId: v3Id, track: v3Track } = addTrack(state, { type: 'video', name: 'V3 (Top VFX)' });
  assert.equal(v3Id, 'v3');
  assert.equal(v3Track.name, 'V3 (Top VFX)');
  assert.equal(state.trackCounters.video, 3);
  assert.equal(state.tracks.v3, v3Track);
  assert.deepEqual(state.trackOrder, ['v3', 'v2', 'v1', 'a1', 'a2', 'a3']);

  // Add Audio track -> should get id 'a4' and be appended after existing audio tracks
  const { trackId: a4Id, track: a4Track } = addTrack(state, { type: 'audio', name: 'A4 (Dialogue Dub)' });
  assert.equal(a4Id, 'a4');
  assert.equal(a4Track.name, 'A4 (Dialogue Dub)');
  assert.equal(state.trackCounters.audio, 4);
  assert.equal(state.tracks.a4, a4Track);
  assert.deepEqual(state.trackOrder, ['v3', 'v2', 'v1', 'a1', 'a2', 'a3', 'a4']);
});

test('removeTrack removes track, cleans selectedClipId, and recalculates duration', () => {
  const state = createDefaultTimelineState();
  const c1 = createVideoClip('v1', { id: 'c1', start: 0, duration: 6 });
  const c2 = createVideoClip('v2', { id: 'c2', start: 5, duration: 15 }); // ends at 20s
  addClip(state, 'v1', c1);
  addClip(state, 'v2', c2);

  assert.equal(state.duration, 20);
  state.selectedClipId = 'c2';

  // Remove track v2
  removeTrack(state, 'v2');
  assert.equal(state.tracks.v2, undefined);
  assert.equal(state.trackOrder.includes('v2'), false);
  assert.equal(state.selectedClipId, null);
  // Recalculated duration: maxEnd is 6, so duration reverts to base minimum 10
  assert.equal(state.duration, 10);
});

test('reorderTracks, duplicateTrack, and lockTrack maintain timeline consistency', () => {
  const state = createDefaultTimelineState();

  // lockTrack
  lockTrack(state, 'v1', true);
  assert.equal(state.tracks.v1.locked, true);
  lockTrack(state, 'v1', false);
  assert.equal(state.tracks.v1.locked, false);

  // duplicateTrack
  const clip1 = createVideoClip('v1', { id: 'v1_c1', name: 'Base Intro', start: 0, duration: 5 });
  addClip(state, 'v1', clip1);

  const { newTrackId } = duplicateTrack(state, 'v1');
  assert.equal(newTrackId, 'v3');
  assert.ok(state.tracks.v3);
  assert.equal(state.tracks.v3.clips.length, 1);
  assert.notEqual(state.tracks.v3.clips[0].id, 'v1_c1');
  assert.equal(state.tracks.v3.clips[0].trackId, 'v3');
  assert.equal(state.tracks.v3.clips[0].name, 'Base Intro');

  // Verify adjacent placement in trackOrder
  const v1Idx = state.trackOrder.indexOf('v1');
  const v3Idx = state.trackOrder.indexOf('v3');
  assert.equal(v3Idx, v1Idx + 1);

  // reorderTracks
  const newOrder = ['a1', 'a2', 'a3', 'v1', 'v2', 'v3'];
  reorderTracks(state, newOrder);
  assert.deepEqual(state.trackOrder, newOrder);
});

test('addClipsBatch efficiently handles 100+ clips in sequence and stack modes', () => {
  const state = createDefaultTimelineState();
  const clips100 = Array.from({ length: 120 }, (_, i) => ({
    name: `Cut ${i}`,
    duration: 2
  }));

  // Sequence mode: 120 clips of 2s each starting at 0 -> total 240s
  addClipsBatch(state, 'v1', clips100, { mode: 'sequence', startTime: 0 });
  assert.equal(state.tracks.v1.clips.length, 120);
  assert.equal(state.tracks.v1.clips[0].start, 0);
  assert.equal(state.tracks.v1.clips[1].start, 2);
  assert.equal(state.tracks.v1.clips[119].start, 238);
  assert.equal(state.duration, 240);

  // Stack mode: 50 clips all starting at time = 10s
  const clipsStack = Array.from({ length: 50 }, (_, i) => ({
    name: `Layer ${i}`,
    duration: 3
  }));
  addClipsBatch(state, 'v2', clipsStack, { mode: 'stack', startTime: 10 });
  assert.equal(state.tracks.v2.clips.length, 50);
  assert.equal(state.tracks.v2.clips[0].start, 10);
  assert.equal(state.tracks.v2.clips[49].start, 10);
});

test('getActiveClipsAtTime sorts 5+ dynamic video tracks in bottom-to-top rendering order', () => {
  const state = createDefaultTimelineState();
  // Default has v2 and v1. Add v3, v4, v5, and v10.
  addTrack(state, { type: 'video', name: 'V3' });
  addTrack(state, { type: 'video', name: 'V4' });
  addTrack(state, { type: 'video', name: 'V5' });
  state.tracks.v10 = {
    id: 'v10',
    type: 'video',
    name: 'V10 (Special Overlay)',
    visible: true,
    mute: false,
    solo: false,
    volume: 1.0,
    locked: false,
    clips: []
  };
  state.trackOrder.unshift('v10');

  // Add clips on v1, v2, v3, v4, v5, v10 that are all active at t = 2s
  addClip(state, 'v1', createVideoClip('v1', { id: 'c_v1', start: 0, duration: 5 }));
  addClip(state, 'v2', createVideoClip('v2', { id: 'c_v2', start: 0, duration: 5 }));
  addClip(state, 'v3', createVideoClip('v3', { id: 'c_v3', start: 0, duration: 5 }));
  addClip(state, 'v4', createVideoClip('v4', { id: 'c_v4', start: 0, duration: 5 }));
  addClip(state, 'v5', createVideoClip('v5', { id: 'c_v5', start: 0, duration: 5 }));
  addClip(state, 'v10', createVideoClip('v10', { id: 'c_v10', start: 0, duration: 5 }));

  const active = getActiveClipsAtTime(state, 2);
  assert.equal(active.videoClips.length, 6);

  const activeTrackIds = active.videoClips.map(c => c.trackId);
  // Stacking order: V1 bottom -> V2 -> V3 -> V4 -> V5 -> V10 top
  assert.deepEqual(activeTrackIds, ['v1', 'v2', 'v3', 'v4', 'v5', 'v10']);
});

test('serializeTimelineState and deserializeTimelineState roundtrip with dynamic tracks and counters', () => {
  const state = createDefaultTimelineState();
  addTrack(state, { type: 'video', name: 'V3 (VFX)' });
  addTrack(state, { type: 'audio', name: 'A4 (Ambience)' });
  lockTrack(state, 'v3', true);

  addClip(state, 'v3', createVideoClip('v3', { id: 'fx1', name: 'Smoke Overlay', start: 2, duration: 6 }));
  addClip(state, 'a4', createAudioClip('a4', { id: 'amb1', name: 'Rain Loop', start: 0, duration: 10 }));

  const serialized = serializeTimelineState(state);
  assert.deepEqual(serialized.trackOrder, state.trackOrder);
  assert.equal(serialized.trackCounters.video, 3);
  assert.equal(serialized.trackCounters.audio, 4);
  assert.equal(serialized.tracks.v3.locked, true);

  const restored = deserializeTimelineState(serialized);
  assert.deepEqual(restored.trackOrder, state.trackOrder);
  assert.equal(restored.trackCounters.video, 3);
  assert.equal(restored.trackCounters.audio, 4);
  assert.ok(restored.tracks.v3);
  assert.ok(restored.tracks.a4);
  assert.equal(restored.tracks.v3.locked, true);
  assert.equal(restored.tracks.v3.clips.length, 1);
  assert.equal(restored.tracks.v3.clips[0].name, 'Smoke Overlay');
  assert.equal(restored.tracks.a4.clips.length, 1);
  assert.equal(restored.tracks.a4.clips[0].name, 'Rain Loop');
});

test('moveClip moves clip within the same track and updates timeline duration', () => {
  const state = createDefaultTimelineState();
  const clip = createVideoClip('v1', { id: 'v1_move_1', start: 2, duration: 4 });
  addClip(state, 'v1', clip);
  assert.equal(state.duration, 10);

  // Move within same track, expanding past base duration 10 (8 + 7 = 15s)
  const result = moveClip(state, 'v1_move_1', { newStart: 8, newDuration: 7 });
  assert.equal(result, state);
  assert.equal(clip.start, 8);
  assert.equal(clip.duration, 7);
  assert.equal(clip.trackId, 'v1');
  assert.equal(state.tracks.v1.clips.length, 1);
  assert.equal(state.duration, 15);
});

test('moveClip moves clip across compatible tracks (v1 to v2, a1 to a2)', () => {
  const state = createDefaultTimelineState();
  const vClip = createVideoClip('v1', { id: 'v_cross_1', start: 1, duration: 5 });
  const aClip = createAudioClip('a1', { id: 'a_cross_1', start: 0, duration: 4 });
  addClip(state, 'v1', vClip);
  addClip(state, 'a1', aClip);

  // Move video clip from v1 to v2
  moveClip(state, 'v_cross_1', { newTrackId: 'v2', newStart: 3, newDuration: 6 });
  assert.equal(state.tracks.v1.clips.some(c => c.id === 'v_cross_1'), false);
  assert.equal(state.tracks.v2.clips.some(c => c.id === 'v_cross_1'), true);
  assert.equal(vClip.trackId, 'v2');
  assert.equal(vClip.start, 3);
  assert.equal(vClip.duration, 6);

  // Move audio clip from a1 to a2
  moveClip(state, 'a_cross_1', { newTrackId: 'a2', newStart: 2, newDuration: 5 });
  assert.equal(state.tracks.a1.clips.some(c => c.id === 'a_cross_1'), false);
  assert.equal(state.tracks.a2.clips.some(c => c.id === 'a_cross_1'), true);
  assert.equal(aClip.trackId, 'a2');
  assert.equal(aClip.start, 2);
  assert.equal(aClip.duration, 5);
});

test('moveClip rejects or safely ignores invalid cross-type moves and invalid tracks', () => {
  const state = createDefaultTimelineState();
  const vClip = createVideoClip('v1', { id: 'v_lock', start: 1, duration: 4 });
  const aClip = createAudioClip('a1', { id: 'a_lock', start: 2, duration: 3 });
  addClip(state, 'v1', vClip);
  addClip(state, 'a1', aClip);

  // Attempt moving video clip to audio track 'a1' -> should be rejected/safely ignored
  moveClip(state, 'v_lock', { newTrackId: 'a1' });
  assert.equal(vClip.trackId, 'v1');
  assert.equal(state.tracks.v1.clips.some(c => c.id === 'v_lock'), true);
  assert.equal(state.tracks.a1.clips.some(c => c.id === 'v_lock'), false);

  // Attempt moving audio clip to video track 'v2' -> should be rejected/safely ignored
  moveClip(state, 'a_lock', { newTrackId: 'v2' });
  assert.equal(aClip.trackId, 'a1');
  assert.equal(state.tracks.a1.clips.some(c => c.id === 'a_lock'), true);
  assert.equal(state.tracks.v2.clips.some(c => c.id === 'a_lock'), false);

  // Attempt moving to nonexistent track -> stays on current track
  moveClip(state, 'v_lock', { newTrackId: 'v_nonexistent' });
  assert.equal(vClip.trackId, 'v1');

  // Attempt moving nonexistent clip -> returns state safely
  const res = moveClip(state, 'ghost_clip', { newStart: 5 });
  assert.equal(res, state);
});

test('moveClip clamps negative start to 0 and enforces minimum duration >= 0.1', () => {
  const state = createDefaultTimelineState();
  const clip = createVideoClip('v1', { id: 'v_clamp', start: 5, duration: 4 });
  addClip(state, 'v1', clip);

  // Negative start clamps to 0
  moveClip(state, 'v_clamp', { newStart: -10 });
  assert.equal(clip.start, 0);

  // Zero duration clamps to 0.1
  moveClip(state, 'v_clamp', { newDuration: 0 });
  assert.equal(clip.duration, 0.1);

  // Negative duration clamps to 0.1
  moveClip(state, 'v_clamp', { newDuration: -3.5 });
  assert.equal(clip.duration, 0.1);

  // Very small duration (< 0.1) clamps to 0.1
  moveClip(state, 'v_clamp', { newDuration: 0.05 });
  assert.equal(clip.duration, 0.1);
});

test('duplicateClip clones clip, offsets start immediately after source, appends to track, and selects it', () => {
  const state = createDefaultTimelineState();
  const orig = createVideoClip('v1', {
    id: 'v_orig_1',
    name: 'Intro Hook',
    start: 2,
    duration: 6,
    transform: { scale: 0.85, layout: 'pip-br', chromaKey: true }
  });
  addClip(state, 'v1', orig);

  const { state: returnedState, newClip } = duplicateClip(state, 'v_orig_1');
  assert.equal(returnedState, state);
  assert.ok(newClip);
  assert.notEqual(newClip.id, 'v_orig_1');
  assert.equal(newClip.name, 'Intro Hook (Copy)');
  assert.equal(newClip.trackId, 'v1');
  assert.equal(newClip.start, 8); // 2 + 6 = 8
  assert.equal(newClip.duration, 6);
  assert.equal(newClip.transform.scale, 0.85);
  assert.equal(newClip.transform.layout, 'pip-br');
  assert.equal(newClip.transform.chromaKey, true);

  // Appended to same track
  assert.equal(state.tracks.v1.clips.length, 2);
  assert.equal(state.tracks.v1.clips[1].id, newClip.id);

  // Selection updated to new duplicate
  assert.equal(state.selectedClipId, newClip.id);

  // Duration auto-recalculated (8 + 6 = 14s > base 10s)
  assert.equal(state.duration, 14);
});

test('duplicateClip returns { state, newClip: null } when clip is not found', () => {
  const state = createDefaultTimelineState();
  const result = duplicateClip(state, 'missing_clip_id');
  assert.equal(result.state, state);
  assert.equal(result.newClip, null);
});

test('deleteClipSafely removes clip, clears selectedClipId if active, and triggers recalculateDuration', () => {
  const state = createDefaultTimelineState();
  const c1 = createVideoClip('v1', { id: 'c_del_1', start: 0, duration: 5 });
  const c2 = createVideoClip('v2', { id: 'c_del_2', start: 5, duration: 15 }); // Ends at 20s
  addClip(state, 'v1', c1);
  addClip(state, 'v2', c2);

  assert.equal(state.duration, 20);
  state.selectedClipId = 'c_del_2';

  // Delete c_del_2
  const res = deleteClipSafely(state, 'c_del_2');
  assert.equal(res, state);
  assert.equal(state.tracks.v2.clips.length, 0);
  assert.equal(state.selectedClipId, null);
  assert.equal(state.duration, 10); // Recalculated to base 10 (c1 ends at 5)

  // Deleting clip when another clip is selected retains selection
  state.selectedClipId = 'c_del_1';
  deleteClipSafely(state, 'nonexistent_clip');
  assert.equal(state.selectedClipId, 'c_del_1');
});

test('rippleDeleteClip removes clip, shifts subsequent clips left by deleted duration, and recalculates duration', () => {
  const state = createDefaultTimelineState();
  // Given track v1 with clip A (0 to 4s), clip B (4 to 8s), and clip C (10 to 14s)
  const clipA = createVideoClip('v1', { id: 'clipA', name: 'A', start: 0, duration: 4 });
  const clipB = createVideoClip('v1', { id: 'clipB', name: 'B', start: 4, duration: 4 });
  const clipC = createVideoClip('v1', { id: 'clipC', name: 'C', start: 10, duration: 4 });

  // And clip D on track v2 (5 to 11s) to ensure other tracks are untouched
  const clipD = createVideoClip('v2', { id: 'clipD', name: 'D', start: 5, duration: 6 });

  addClip(state, 'v1', clipA);
  addClip(state, 'v1', clipB);
  addClip(state, 'v1', clipC);
  addClip(state, 'v2', clipD);

  assert.equal(state.duration, 14);
  state.selectedClipId = 'clipB';

  // Ripple delete clip B (duration 4s)
  const res = rippleDeleteClip(state, 'clipB');
  assert.equal(res, state);

  // Clip B removed from track v1
  assert.equal(state.tracks.v1.clips.some(c => c.id === 'clipB'), false);
  assert.equal(state.tracks.v1.clips.length, 2);

  // Clip A (before B) stays at 0s
  const foundA = findClip(state, 'clipA').clip;
  assert.equal(foundA.start, 0);
  assert.equal(foundA.duration, 4);

  // Clip C (after B, originally start 10) shifts left by 4s -> new start = 6s
  const foundC = findClip(state, 'clipC').clip;
  assert.equal(foundC.start, 6);
  assert.equal(foundC.duration, 4);

  // Clip D on track v2 remains completely untouched at start: 5
  const foundD = findClip(state, 'clipD').clip;
  assert.equal(foundD.start, 5);
  assert.equal(foundD.duration, 6);

  // Selected clip was clipB -> must be cleared to null
  assert.equal(state.selectedClipId, null);

  // Duration recalculated: clipC ends at 6+4=10, clipD ends at 5+6=11 -> duration is 11
  assert.equal(state.duration, 11);
});

test('rippleDeleteClip returns state safely on nonexistent clip ID', () => {
  const state = createDefaultTimelineState();
  const res = rippleDeleteClip(state, 'ghost_clip_id');
  assert.equal(res, state);
});

test('moveClip shifts linked audio clip when video clip is moved', () => {
  const state = createDefaultTimelineState();
  const vClip = createVideoClip('v1', { id: 'v1_c', start: 0, duration: 5, linkedClipId: 'a1_c' });
  const aClip = createAudioClip('a1', { id: 'a1_c', start: 0, duration: 5, linkedClipId: 'v1_c' });
  addClip(state, 'v1', vClip);
  addClip(state, 'a1', aClip);

  moveClip(state, 'v1_c', { newStart: 3 });

  assert.equal(state.tracks.v1.clips[0].start, 3);
  assert.equal(state.tracks.a1.clips[0].start, 3);
});

test('splitClip splits both video and linked audio clip simultaneously', () => {
  const state = createDefaultTimelineState();
  const vClip = createVideoClip('v1', { id: 'v1_c', start: 0, duration: 10, linkedClipId: 'a1_c' });
  const aClip = createAudioClip('a1', { id: 'a1_c', start: 0, duration: 10, linkedClipId: 'v1_c' });
  addClip(state, 'v1', vClip);
  addClip(state, 'a1', aClip);

  splitClip(state, 'v1_c', 4);

  assert.equal(state.tracks.v1.clips.length, 2);
  assert.equal(state.tracks.a1.clips.length, 2);
  assert.equal(state.tracks.v1.clips[0].duration, 4);
  assert.equal(state.tracks.a1.clips[0].duration, 4);
  assert.equal(state.tracks.v1.clips[1].start, 4);
  assert.equal(state.tracks.a1.clips[1].start, 4);
  assert.equal(state.tracks.v1.clips[1].linkedClipId, state.tracks.a1.clips[1].id);
  assert.equal(state.tracks.a1.clips[1].linkedClipId, state.tracks.v1.clips[1].id);
});

test('deleteClipSafely deletes both video and linked audio clip simultaneously', () => {
  const state = createDefaultTimelineState();
  const vClip = createVideoClip('v1', { id: 'v1_del', start: 0, duration: 5, linkedClipId: 'a1_del' });
  const aClip = createAudioClip('a1', { id: 'a1_del', start: 0, duration: 5, linkedClipId: 'v1_del' });
  addClip(state, 'v1', vClip);
  addClip(state, 'a1', aClip);

  deleteClipSafely(state, 'v1_del');

  assert.equal(state.tracks.v1.clips.length, 0);
  assert.equal(state.tracks.a1.clips.length, 0);
});

test('selectedClipIds manages multi-clip selection and synchronizes selectedClipId', () => {
  const state = createDefaultTimelineState();
  assert.ok(state.selectedClipIds instanceof Set);
  assert.equal(state.selectedClipIds.size, 0);

  // Set selection with multiple IDs
  setSelectedClipIds(state, ['clip1', 'clip2', 'clip3']);
  assert.equal(state.selectedClipIds.size, 3);
  assert.equal(state.selectedClipId, 'clip1');
  assert.deepEqual(getSelectedClipIds(state), ['clip1', 'clip2', 'clip3']);

  // Toggle selection (single select)
  toggleClipSelection(state, 'clip4', false);
  assert.equal(state.selectedClipIds.size, 1);
  assert.ok(state.selectedClipIds.has('clip4'));
  assert.equal(state.selectedClipId, 'clip4');

  // Toggle selection (additive Shift/Ctrl)
  toggleClipSelection(state, 'clip5', true);
  assert.equal(state.selectedClipIds.size, 2);
  assert.ok(state.selectedClipIds.has('clip4') && state.selectedClipIds.has('clip5'));

  // Toggle off
  toggleClipSelection(state, 'clip4', true);
  assert.equal(state.selectedClipIds.size, 1);
  assert.ok(!state.selectedClipIds.has('clip4'));
  assert.ok(state.selectedClipIds.has('clip5'));

  // Clear selection
  clearClipSelection(state);
  assert.equal(state.selectedClipIds.size, 0);
  assert.equal(state.selectedClipId, null);
});

test('deleteClipsBatch removes multiple clips and linked audio/video simultaneously', () => {
  const state = createDefaultTimelineState();
  const v1 = createVideoClip('v1', { id: 'v1_1', start: 0, duration: 4, linkedClipId: 'a1_1' });
  const a1 = createAudioClip('a1', { id: 'a1_1', start: 0, duration: 4, linkedClipId: 'v1_1' });
  const v2 = createVideoClip('v2', { id: 'v2_1', start: 2, duration: 3, linkedClipId: 'a2_1' });
  const a2 = createAudioClip('a2', { id: 'a2_1', start: 2, duration: 3, linkedClipId: 'v2_1' });
  const vKeep = createVideoClip('v1', { id: 'v_keep', start: 5, duration: 4 });

  addClip(state, 'v1', v1);
  addClip(state, 'a1', a1);
  addClip(state, 'v2', v2);
  addClip(state, 'a2', a2);
  addClip(state, 'v1', vKeep);

  setSelectedClipIds(state, ['v1_1', 'v2_1']);
  deleteClipsBatch(state, ['v1_1', 'v2_1'], { deleteLinked: true });

  assert.equal(state.tracks.v1.clips.length, 1);
  assert.equal(state.tracks.v1.clips[0].id, 'v_keep');
  assert.equal(state.tracks.a1.clips.length, 0);
  assert.equal(state.tracks.v2.clips.length, 0);
  assert.equal(state.tracks.a2.clips.length, 0);
  assert.equal(state.selectedClipIds.size, 0);
});

test('moveClipsBatch moves multiple clips in lockstep with zero-floor clamping', () => {
  const state = createDefaultTimelineState();
  const c1 = createVideoClip('v1', { id: 'c1', start: 2, duration: 3 });
  const c2 = createVideoClip('v2', { id: 'c2', start: 4, duration: 5 });
  addClip(state, 'v1', c1);
  addClip(state, 'v2', c2);

  // Move right by +2.5s
  moveClipsBatch(state, ['c1', 'c2'], 2.5);
  assert.equal(c1.start, 4.5);
  assert.equal(c2.start, 6.5);

  // Move left with clamping (cannot go below 0)
  moveClipsBatch(state, ['c1', 'c2'], -10.0);
  assert.equal(c1.start, 0.0);
  assert.equal(c2.start, 2.0); // Preserves relative 2.0s offset!
});

test('duplicateClipsBatch duplicates multiple clips and updates selection', () => {
  const state = createDefaultTimelineState();
  const c1 = createVideoClip('v1', { id: 'c1', start: 0, duration: 3 });
  const c2 = createVideoClip('v2', { id: 'c2', start: 1, duration: 4 });
  addClip(state, 'v1', c1);
  addClip(state, 'v2', c2);

  const { newClips } = duplicateClipsBatch(state, ['c1', 'c2']);
  assert.equal(newClips.length, 2);
  assert.equal(state.tracks.v1.clips.length, 2);
  assert.equal(state.tracks.v2.clips.length, 2);
  assert.equal(state.selectedClipIds.size, 2);
  assert.ok(state.selectedClipIds.has(newClips[0].id));
  assert.ok(state.selectedClipIds.has(newClips[1].id));
});

test('getOrCreateAvailableTrack uses empty track or dynamically provisions new track', () => {
  const state = createDefaultTimelineState();
  // Initially v1 is empty
  const res1 = getOrCreateAvailableTrack(state, 'video');
  assert.equal(res1.trackId, 'v1');
  assert.equal(res1.createdNew, false);

  // Occupy v1 with a clip
  addClip(state, 'v1', createVideoClip('v1', { id: 'v1_occupy' }));

  // v2 is currently empty
  const res2 = getOrCreateAvailableTrack(state, 'video');
  assert.equal(res2.trackId, 'v2');
  assert.equal(res2.createdNew, false);

  // Occupy v2
  addClip(state, 'v2', createVideoClip('v2', { id: 'v2_occupy' }));

  // Now both v1 and v2 are occupied -> must auto-spawn v3!
  const res3 = getOrCreateAvailableTrack(state, 'video');
  assert.equal(res3.trackId, 'v3');
  assert.equal(res3.createdNew, true);
  assert.ok(state.tracks.v3);
  assert.ok(state.trackOrder.includes('v3'));
});

test('splitClip assigns cloned media elements to Part 2 to prevent element sharing collisions', () => {
  const state = createDefaultTimelineState();
  const mockVideoEl = { src: 'video.mp4', currentTime: 0, play: () => {}, pause: () => {} };
  const mockAudioEl = { src: 'audio.mp3', currentTime: 0, play: () => {}, pause: () => {} };

  const vClip = createVideoClip('v1', {
    id: 'v_orig',
    start: 0,
    duration: 8,
    src: 'video.mp4',
    videoElement: mockVideoEl,
    audioElement: mockAudioEl,
    linkedClipId: 'a_orig'
  });
  const aClip = createAudioClip('a1', {
    id: 'a_orig',
    start: 0,
    duration: 8,
    src: 'video.mp4',
    audioElement: mockAudioEl,
    linkedClipId: 'v_orig'
  });

  addClip(state, 'v1', vClip);
  addClip(state, 'a1', aClip);

  const { newClipId } = splitClip(state, 'v_orig', 3.0);
  assert.ok(newClipId);

  const part2Clip = state.tracks.v1.clips.find(c => c.id === newClipId);
  assert.ok(part2Clip);
  // Part 2 must NOT point to the exact same object reference as Part 1!
  assert.notEqual(part2Clip.videoElement, vClip.videoElement);
});




