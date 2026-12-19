import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultTimelineState,
  createVideoClip,
  createAudioClip,
  addTrack,
  addClip,
  moveClip,
  splitClip,
  deleteClipSafely,
  rippleDeleteClip
} from '../src/lib/multitrack-state.js';
import {
  createCaptionClip,
  getActiveCaptionAtTime,
  trimCaption
} from '../src/lib/caption-clips.js';

test('NLE Engine: Video tracks default to full canvas layout (no forced PiP)', () => {
  const v1Clip = createVideoClip('v1', { name: 'Main Video' });
  const v2Clip = createVideoClip('v2', { name: 'Second Video' });
  const v3Clip = createVideoClip('v3', { name: 'Third Video' });

  assert.equal(v1Clip.transform.layout, 'fit');
  assert.equal(v1Clip.transform.scale, 1.0);

  // Equal tracks: V2 and V3 are full-fledged tracks, not forced into corner boxes
  assert.equal(v2Clip.transform.layout, 'fit');
  assert.equal(v2Clip.transform.scale, 1.0);
  assert.equal(v3Clip.transform.layout, 'fit');
  assert.equal(v3Clip.transform.scale, 1.0);

  // Explicit preset PiP is still respected when user requests it
  const pipClip = createVideoClip('v2', {
    name: 'PiP Video',
    transform: { layout: 'pip-br', scale: 0.35 }
  });
  assert.equal(pipClip.transform.layout, 'pip-br');
  assert.equal(pipClip.transform.scale, 0.35);
});

test('NLE Engine: Linked audio and video clips move in lockstep', () => {
  let state = createDefaultTimelineState();
  const vidClip = createVideoClip('v1', {
    id: 'vid_1',
    start: 2.0,
    duration: 5.0,
    linkedClipId: 'aud_1'
  });
  const audClip = createAudioClip('a1', {
    id: 'aud_1',
    start: 2.0,
    duration: 5.0,
    linkedClipId: 'vid_1'
  });

  state = addClip(state, 'v1', vidClip);
  state = addClip(state, 'a1', audClip);

  // Move video clip to start at 6.0s
  state = moveClip(state, 'vid_1', { newStart: 6.0 });

  const movedVid = state.tracks.v1.clips.find(c => c.id === 'vid_1');
  const movedAud = state.tracks.a1.clips.find(c => c.id === 'aud_1');

  assert.equal(movedVid.start, 6.0);
  assert.equal(movedAud.start, 6.0);
  assert.equal(movedAud.duration, 5.0);
});

test('NLE Engine: Splitting a video clip splits its linked audio clip simultaneously', () => {
  let state = createDefaultTimelineState();
  const vidClip = createVideoClip('v1', {
    id: 'vid_1',
    start: 0.0,
    duration: 10.0,
    sourceOffset: 0.0,
    linkedClipId: 'aud_1'
  });
  const audClip = createAudioClip('a1', {
    id: 'aud_1',
    start: 0.0,
    duration: 10.0,
    sourceOffset: 0.0,
    linkedClipId: 'vid_1'
  });

  state = addClip(state, 'v1', vidClip);
  state = addClip(state, 'a1', audClip);

  // Split at 4.0s
  const { state: splitState, newClipId } = splitClip(state, 'vid_1', 4.0, { splitLinked: true });

  const part1Vid = splitState.tracks.v1.clips.find(c => c.id === 'vid_1');
  const part2Vid = splitState.tracks.v1.clips.find(c => c.id === newClipId);

  assert.ok(part1Vid && part2Vid);
  assert.equal(part1Vid.duration, 4.0);
  assert.equal(part2Vid.start, 4.0);
  assert.equal(part2Vid.duration, 6.0);
  assert.equal(part2Vid.sourceOffset, 4.0);

  // Verify linked audio was also split into matching Part 1 & Part 2
  const part1Aud = splitState.tracks.a1.clips.find(c => c.id === 'aud_1');
  const part2Aud = splitState.tracks.a1.clips.find(c => c.id === part2Vid.linkedClipId);

  assert.ok(part1Aud && part2Aud);
  assert.equal(part1Aud.duration, 4.0);
  assert.equal(part2Aud.start, 4.0);
  assert.equal(part2Aud.duration, 6.0);
  assert.equal(part2Aud.sourceOffset, 4.0);
});

test('NLE Engine: Deleting a video clip deletes its linked audio clip', () => {
  let state = createDefaultTimelineState();
  const vidClip = createVideoClip('v1', { id: 'vid_1', start: 0, duration: 4, linkedClipId: 'aud_1' });
  const audClip = createAudioClip('a1', { id: 'aud_1', start: 0, duration: 4, linkedClipId: 'vid_1' });

  state = addClip(state, 'v1', vidClip);
  state = addClip(state, 'a1', audClip);

  assert.equal(state.tracks.v1.clips.length, 1);
  assert.equal(state.tracks.a1.clips.length, 1);

  state = deleteClipSafely(state, 'vid_1');

  assert.equal(state.tracks.v1.clips.length, 0);
  assert.equal(state.tracks.a1.clips.length, 0);
});

test('NLE Engine: Ripple deleting a video clip ripples linked audio clips', () => {
  let state = createDefaultTimelineState();
  const v1 = createVideoClip('v1', { id: 'v1_clip', start: 0, duration: 3, linkedClipId: 'a1_clip' });
  const a1 = createAudioClip('a1', { id: 'a1_clip', start: 0, duration: 3, linkedClipId: 'v1_clip' });

  const v2 = createVideoClip('v1', { id: 'v2_clip', start: 3, duration: 4, linkedClipId: 'a2_clip' });
  const a2 = createAudioClip('a1', { id: 'a2_clip', start: 3, duration: 4, linkedClipId: 'v2_clip' });

  const v3 = createVideoClip('v1', { id: 'v3_clip', start: 7, duration: 5, linkedClipId: 'a3_clip' });
  const a3 = createAudioClip('a1', { id: 'a3_clip', start: 7, duration: 5, linkedClipId: 'v3_clip' });

  state = addClip(state, 'v1', v1);
  state = addClip(state, 'a1', a1);
  state = addClip(state, 'v1', v2);
  state = addClip(state, 'a1', a2);
  state = addClip(state, 'v1', v3);
  state = addClip(state, 'a1', a3);

  // Ripple delete middle clip (v2_clip, 4s duration)
  state = rippleDeleteClip(state, 'v2_clip');

  assert.equal(state.tracks.v1.clips.length, 2);
  assert.equal(state.tracks.a1.clips.length, 2);

  const remainingV3 = state.tracks.v1.clips.find(c => c.id === 'v3_clip');
  const remainingA3 = state.tracks.a1.clips.find(c => c.id === 'a3_clip');

  // Both shifted left by 4 seconds (from 7s to 3s)
  assert.equal(remainingV3.start, 3.0);
  assert.equal(remainingA3.start, 3.0);
});

test('NLE Engine: First-class trimmable captions support independent durations and gaps', () => {
  let captions = [
    createCaptionClip({ id: 'cap_1', t: 1.0, duration: 3.0, h: 'First Headline' }),
    createCaptionClip({ id: 'cap_2', t: 8.0, duration: 4.0, h: 'Second Headline' })
  ];

  // Lengthen first caption duration to 5.0s (extends to 6.0s)
  captions = trimCaption(captions, 'cap_1', { newDuration: 5.0 });
  assert.equal(captions[0].duration, 5.0);

  // Active during [1.0, 6.0)
  assert.equal(getActiveCaptionAtTime(captions, 3.0)?.id, 'cap_1');
  assert.equal(getActiveCaptionAtTime(captions, 5.9)?.id, 'cap_1');

  // Clean silent gap during [6.0, 8.0)
  assert.equal(getActiveCaptionAtTime(captions, 6.0), null);
  assert.equal(getActiveCaptionAtTime(captions, 7.0), null);
  assert.equal(getActiveCaptionAtTime(captions, 7.99), null);

  // Active during [8.0, 12.0)
  assert.equal(getActiveCaptionAtTime(captions, 8.0)?.id, 'cap_2');
  assert.equal(getActiveCaptionAtTime(captions, 11.5)?.id, 'cap_2');
  assert.equal(getActiveCaptionAtTime(captions, 12.0), null);
});
