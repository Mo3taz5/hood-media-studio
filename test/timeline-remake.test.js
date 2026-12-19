/**
 * Hood Media Studio - Rebuilt Timeline Engine Method & State Interaction Test Suite
 * Location: D:\studio\test\timeline-remake.test.js
 *
 * Comprehensive TDD verification suite for timeline engine methods,
 * multi-track operations, and priority delete state rules.
 */

import test, { describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { initTimeline, formatSMPTE } from '../src/timeline.js';
import {
  createDefaultTimelineState,
  createVideoClip,
  createAudioClip,
  addClip,
  findClip
} from '../src/lib/multitrack-state.js';

// ============================================================================
// Headless DOM & Video Test Double Fixture
// ============================================================================

function createMockElement(tag = 'div', id = '') {
  const listeners = {};
  const el = {
    tagName: tag.toUpperCase(),
    id,
    className: '',
    title: '',
    textContent: '',
    innerHTML: '',
    value: '0',
    checked: false,
    scrollLeft: 0,
    clientWidth: 1200,
    clientHeight: 400,
    style: {},
    dataset: {},
    children: [],
    classList: {
      _classes: new Set(),
      add(...cls) { cls.forEach(c => this._classes.add(c)); },
      remove(...cls) { cls.forEach(c => this._classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (this._classes.has(c)) this._classes.delete(c);
          else this._classes.add(c);
        } else if (force) {
          this._classes.add(c);
        } else {
          this._classes.delete(c);
        }
      },
      contains(c) { return this._classes.has(c); }
    },
    appendChild(child) {
      if (child) {
        child.parentElement = el;
        this.children.push(child);
      }
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter(c => c !== child);
      return child;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 100 }),
    addEventListener(evt, fn) {
      if (!listeners[evt]) listeners[evt] = [];
      listeners[evt].push(fn);
    },
    removeEventListener(evt, fn) {
      if (listeners[evt]) {
        listeners[evt] = listeners[evt].filter(f => f !== fn);
      }
    },
    dispatchEvent(evt) {
      const fns = listeners[evt.type] || [];
      fns.forEach(fn => fn(evt));
    },
    blur() {},
    setPointerCapture() {},
    releasePointerCapture() {}
  };
  return el;
}

let cleanupDOM = null;

function setupMockDOM() {
  const prevDoc = globalThis.document;
  const prevAddEvt = globalThis.addEventListener;
  const prevRemoveEvt = globalThis.removeEventListener;

  globalThis.document = {
    createElement: (tag) => createMockElement(tag),
    getElementById: () => null,
    querySelectorAll: () => [],
    documentElement: { lang: 'en' },
    body: createMockElement('body')
  };
  globalThis.document.body.dataset = { mode: 'video' };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};

  cleanupDOM = () => {
    globalThis.document = prevDoc;
    globalThis.addEventListener = prevAddEvt;
    globalThis.removeEventListener = prevRemoveEvt;
  };
}

/**
 * Creates an instrumented headless timeline instance with trackable callbacks.
 */
function createInstrumentedTimeline(customOptions = {}) {
  const elements = {
    tl: createMockElement('div', 'tl'),
    ruler: createMockElement('div', 'ruler'),
    ph: createMockElement('div', 'ph'),
    vfull: createMockElement('div', 'vfull'),
    vclip: createMockElement('div', 'vclip'),
    vthumbs: createMockElement('div', 'vthumbs'),
    vwave: createMockElement('canvas', 'vwave'),
    clipInspector: createMockElement('div', 'clipInspector'),
    tlDynamicTracks: createMockElement('div', 'tlDynamicTracks'),
    tlane: createMockElement('div', 'tlane'),
    snap: { checked: false },
    ti: { value: '0' },
    to: { value: '10' },
    vFps: { value: '30' },
    tlSmpteTime: { textContent: '' },
    tlDel: createMockElement('button', 'tlDel'),
    tlSplit: createMockElement('button', 'tlSplit'),
    ciTextSec: createMockElement('div', 'ciTextSec'),
    ciTextHead: createMockElement('input', 'ciTextHead'),
    ciTextDetails: createMockElement('textarea', 'ciTextDetails'),
    ciTextTime: createMockElement('input', 'ciTextTime')
  };

  const segs = customOptions.segs || [
    { t: 0, h: 'Segment 0 Headline', d: 'Line 1\nLine 2' },
    { t: 4, h: 'Segment 1 Headline', d: 'Line A\nLine B' },
    { t: 8, h: 'Segment 2 Headline', d: 'Line X\nLine Y' }
  ];

  let currentTextSel = 0;
  const calls = {
    onSelect: [],
    onEdit: 0,
    split: 0,
    remove: 0,
    play: 0,
    onMultitrackChange: [],
    onSeek: []
  };

  const initialMtState = customOptions.multitrackState || createDefaultTimelineState();

  const timeline = initTimeline({
    $: (id) => elements[id] || null,
    vd: customOptions.vd || { currentTime: 0, duration: 10, src: 'mock.mp4', videoWidth: 1920, videoHeight: 1080 },
    segs,
    getSel: () => currentTextSel,
    onSelect: (idx) => { currentTextSel = idx; calls.onSelect.push(idx); },
    onEdit: () => { calls.onEdit++; },
    split: () => { calls.split++; },
    remove: () => { calls.remove++; },
    play: () => { calls.play++; },
    multitrackState: initialMtState,
    onMultitrackChange: (st) => { calls.onMultitrackChange.push(st); },
    onSeek: customOptions.onSeek || ((t) => { calls.onSeek.push(t); })
  });

  return {
    timeline,
    elements,
    segs,
    calls,
    getTextSel: () => currentTextSel,
    setTextSel: (idx) => { currentTextSel = idx; }
  };
}

// ============================================================================
// TEST SUITE 1: initTimeline Exports and API Surface
// ============================================================================

describe('Suite 1: initTimeline Exports and Public API Surface', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('formatSMPTE is exported and formats broadcast timecodes across frame rates', () => {
    assert.equal(typeof formatSMPTE, 'function', 'formatSMPTE must be an exported function');

    // Basic seconds at default 30fps
    assert.strictEqual(formatSMPTE(0), '00:00:00:00');
    assert.strictEqual(formatSMPTE(5), '00:00:05:00');
    assert.strictEqual(formatSMPTE(59), '00:00:59:00');
    assert.strictEqual(formatSMPTE(60), '00:01:00:00');
    assert.strictEqual(formatSMPTE(3665.5, 30), '01:01:05:15');

    // 60fps frame calculations
    assert.strictEqual(formatSMPTE(0.5, 60), '00:00:00:30');
    assert.strictEqual(formatSMPTE(10.25, 60), '00:00:10:15');

    // Robust boundary clamping
    assert.strictEqual(formatSMPTE(-5), '00:00:00:00');
    assert.strictEqual(formatSMPTE(null), '00:00:00:00');
    assert.strictEqual(formatSMPTE(undefined), '00:00:00:00');
    assert.strictEqual(formatSMPTE(NaN), '00:00:00:00');
  });

  test('initTimeline is exported and returns the full required engine API surface', () => {
    assert.equal(typeof initTimeline, 'function', 'initTimeline must be an exported function');

    const { timeline } = createInstrumentedTimeline();
    assert.ok(timeline, 'initTimeline must return an engine instance');

    // Core state management
    assert.equal(typeof timeline.getState, 'function', 'timeline.getState must be a function');
    assert.equal(typeof timeline.setState, 'function', 'timeline.setState must be a function');

    // Editing operations
    assert.equal(typeof timeline.addClipDirect, 'function', 'timeline.addClipDirect must be a function');
    assert.equal(typeof timeline.deleteSelected, 'function', 'timeline.deleteSelected must be a function');
    assert.equal(typeof timeline.duplicateSelected, 'function', 'timeline.duplicateSelected must be a function');
    assert.equal(typeof timeline.rippleDeleteSelected, 'function', 'timeline.rippleDeleteSelected must be a function');
    assert.equal(typeof timeline.splitClipAt, 'function', 'timeline.splitClipAt must be a function');

    // Selection controls
    assert.equal(typeof timeline.selectClip, 'function', 'timeline.selectClip must be a function');
    assert.equal(typeof timeline.selectTextClip, 'function', 'timeline.selectTextClip must be a function');

    // Viewport & tooling controls
    assert.equal(typeof timeline.render, 'function', 'timeline.render must be a function');
    assert.equal(typeof timeline.layout, 'function', 'timeline.layout must be a function');
    assert.equal(typeof timeline.tick, 'function', 'timeline.tick must be a function');
    assert.equal(typeof timeline.fit, 'function', 'timeline.fit must be a function');
    assert.equal(typeof timeline.setTool, 'function', 'timeline.setTool must be a function');
  });
});

// ============================================================================
// TEST SUITE 2: Direct Clip Addition (addClipDirect)
// ============================================================================

describe('Suite 2: Direct Clip Addition (addClipDirect)', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('addClipDirect on video track v1 creates clip, sets selection, and updates state duration', () => {
    const { timeline } = createInstrumentedTimeline();
    const initialState = timeline.getState();
    assert.equal(initialState.tracks.v1.clips.length, 0);
    assert.equal(initialState.selectedClipId, null);

    const createdClip = timeline.addClipDirect('v1', {
      name: 'Direct Clip',
      duration: 8
    });

    const state = timeline.getState();
    assert.ok(createdClip, 'addClipDirect should return the newly created clip');
    assert.equal(state.tracks.v1.clips.length, 1);

    const clipInTrack = state.tracks.v1.clips[0];
    assert.equal(clipInTrack.name, 'Direct Clip');
    assert.equal(clipInTrack.duration, 8);
    assert.equal(clipInTrack.trackId, 'v1');
    assert.match(clipInTrack.id, /^clip_v_\d+_[a-z0-9]+$/);

    // Selected clip ID must match newly added clip
    assert.equal(state.selectedClipId, clipInTrack.id);

    // State duration recalculation check (baseline >= 10s)
    assert.ok(state.duration >= 10, 'Timeline duration must be at least default sequence duration');
  });

  test('addClipDirect on audio track a2 creates audio clip with audio properties and sets selection', () => {
    const { timeline } = createInstrumentedTimeline();

    const audioClip = timeline.addClipDirect('a2', {
      name: 'Cinematic BGM',
      duration: 16,
      audio: { volume: 0.85, mute: false }
    });

    const state = timeline.getState();
    assert.ok(audioClip);
    assert.equal(state.tracks.a2.clips.length, 1);

    const clipInTrack = state.tracks.a2.clips[0];
    assert.equal(clipInTrack.trackId, 'a2');
    assert.equal(clipInTrack.name, 'Cinematic BGM');
    assert.equal(clipInTrack.duration, 16);
    assert.match(clipInTrack.id, /^clip_a_\d+_[a-z0-9]+$/);

    // State duration recalculated to accommodate 16-second clip
    assert.equal(state.duration, 16, 'Timeline sequence duration must recalculate to encompass 16s audio clip');

    // Selection updated to the new audio clip
    assert.equal(state.selectedClipId, clipInTrack.id);
  });

  test('addClipDirect on nonexistent track gracefully returns null without crashing state', () => {
    const { timeline } = createInstrumentedTimeline();
    const stateBefore = JSON.stringify(timeline.getState());

    const result = timeline.addClipDirect('nonexistent_track_xyz', {
      name: 'Phantom Clip',
      duration: 5
    });

    assert.equal(result, null, 'addClipDirect on invalid track should return null');
    const stateAfter = JSON.stringify(timeline.getState());
    assert.equal(stateBefore, stateAfter, 'State should remain unmutated on invalid track addition');
  });
});

// ============================================================================
// TEST SUITE 3: Priority Delete (deleteSelected)
// ============================================================================

describe('Suite 3: Priority Delete (deleteSelected)', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('PRIORITY INVARIANT: deletes media clip when both video clip AND subtitle segment are selected', () => {
    const { timeline, segs } = createInstrumentedTimeline();

    // 1. Setup video clip on track v1
    const vClip = timeline.addClipDirect('v1', { name: 'Main Target Video', duration: 6 });
    assert.ok(vClip);
    const clipId = vClip.id;

    // 2. Concurrently select video clip AND subtitle segment index 0
    timeline.selectClip(clipId);
    timeline.selectTextClip(0);

    const stateBefore = timeline.getState();
    assert.equal(stateBefore.selectedClipId, clipId, 'Video clip must be selected');
    assert.equal(segs.length, 3, 'Subtitle segments must initially contain 3 entries');

    // 3. Trigger priority delete
    timeline.deleteSelected();

    // 4. Assertions: Video clip deleted, subtitle segment untouched!
    const stateAfter = timeline.getState();
    assert.equal(stateAfter.tracks.v1.clips.some(c => c.id === clipId), false, 'Selected video clip MUST be deleted');
    assert.equal(stateAfter.selectedClipId, null, 'selectedClipId must be cleared');

    // CRITICAL: Subtitles MUST NOT be touched when a media clip is selected!
    assert.equal(segs.length, 3, 'Subtitle segments MUST NOT be deleted when a media clip was selected');
    assert.equal(segs[0].h, 'Segment 0 Headline', 'First subtitle segment must remain completely intact');
  });

  test('deletes subtitle segment when selectedClipId is null and selectedTextIndex is valid (>1 segs)', () => {
    const { timeline, segs, calls } = createInstrumentedTimeline();

    // Ensure no media clip is selected
    timeline.selectClip(null);
    timeline.selectTextClip(1);

    assert.equal(timeline.getState().selectedClipId, null);
    assert.equal(segs.length, 3);
    const removedHeadline = segs[1].h;

    // Trigger delete
    timeline.deleteSelected();

    // Assert subtitle segment was removed
    assert.equal(segs.length, 2, 'Subtitle segment must be spliced when no media clip is selected');
    assert.equal(segs.some(s => s.h === removedHeadline), false, 'Target subtitle segment must be gone');
    assert.ok(calls.onEdit > 0, 'onEdit callback must be fired');
  });

  test('protects lone subtitle segment from deletion when segs.length <= 1', () => {
    const singleSeg = [{ t: 0, h: 'Lone Headline', d: 'Sole Detail' }];
    const { timeline, segs } = createInstrumentedTimeline({ segs: singleSeg });

    timeline.selectClip(null);
    timeline.selectTextClip(0);
    assert.equal(segs.length, 1);

    timeline.deleteSelected();

    assert.equal(segs.length, 1, 'Single subtitle segment must never be deleted');
    assert.equal(segs[0].h, 'Lone Headline');
  });

  test('falls back to remove() callback when neither media clip nor subtitle segment is selected', () => {
    const { timeline, calls } = createInstrumentedTimeline();

    timeline.selectClip(null);
    timeline.selectTextClip(null);

    timeline.deleteSelected();

    assert.equal(calls.remove, 1, 'remove() callback must be called when nothing is selected');
  });
});

// ============================================================================
// TEST SUITE 4: Duplication (duplicateSelected)
// ============================================================================

describe('Suite 4: Duplication (duplicateSelected)', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('duplicateSelected clones clip, positions immediately after original, and selects duplicate', () => {
    const { timeline } = createInstrumentedTimeline();

    // Add initial clip starting at 2s with duration 5s (ends at 7s)
    const state = timeline.getState();
    const origClip = createVideoClip('v1', {
      name: 'Gameplay Clutch',
      start: 2,
      duration: 5,
      transform: { scale: 1.0, layout: 'fit' }
    });
    addClip(state, 'v1', origClip);
    timeline.setState(state);
    timeline.selectClip(origClip.id);

    const duplicate = timeline.duplicateSelected();

    const updatedState = timeline.getState();
    assert.ok(duplicate, 'duplicateSelected should return the cloned clip');
    assert.notEqual(duplicate.id, origClip.id, 'Duplicate must receive a unique clip ID');
    assert.equal(duplicate.trackId, 'v1', 'Duplicate must reside on the same track');
    assert.equal(duplicate.start, 7, 'Duplicate start time must be placed immediately after original end (2 + 5 = 7)');
    assert.equal(duplicate.duration, 5, 'Duplicate duration must match original');

    // Track clips length
    assert.equal(updatedState.tracks.v1.clips.length, 2);
    assert.equal(updatedState.tracks.v1.clips[1].id, duplicate.id);

    // Selection updated to the new duplicate
    assert.equal(updatedState.selectedClipId, duplicate.id, 'selectedClipId must point to the new duplicate');

    // Sequence duration auto-recalculated (7 + 5 = 12s > base 10s)
    assert.equal(updatedState.duration, 12, 'Sequence duration must expand to fit duplicate');
  });

  test('duplicateSelected returns null safely when no clip is selected', () => {
    const { timeline } = createInstrumentedTimeline();
    timeline.selectClip(null);

    const result = timeline.duplicateSelected();
    assert.equal(result, null, 'duplicateSelected must return null when no clip is selected');
  });
});

// ============================================================================
// TEST SUITE 5: Ripple Delete (rippleDeleteSelected)
// ============================================================================

describe('Suite 5: Ripple Delete (rippleDeleteSelected)', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('rippleDeleteSelected removes middle clip and shifts subsequent clips left on that track only', () => {
    const { timeline } = createInstrumentedTimeline();
    const state = timeline.getState();

    // Set up 3 sequential clips on track v1:
    // Clip A: 0s to 4s (dur 4)
    // Clip B: 4s to 10s (dur 6) -> TARGET TO RIPPLE DELETE
    // Clip C: 12s to 16s (dur 4)
    const clipA = createVideoClip('v1', { id: 'clip_a', name: 'Intro', start: 0, duration: 4 });
    const clipB = createVideoClip('v1', { id: 'clip_b', name: 'Middle', start: 4, duration: 6 });
    const clipC = createVideoClip('v1', { id: 'clip_c', name: 'Outro', start: 12, duration: 4 });

    // Clip D on track v2 (5s to 11s) to assert other tracks remain untouched
    const clipD = createVideoClip('v2', { id: 'clip_d', name: 'PiP Overlay', start: 5, duration: 6 });

    addClip(state, 'v1', clipA);
    addClip(state, 'v1', clipB);
    addClip(state, 'v1', clipC);
    addClip(state, 'v2', clipD);

    timeline.setState(state);
    timeline.selectClip('clip_b');

    // Ripple delete middle clip B (duration 6s)
    const success = timeline.rippleDeleteSelected();
    assert.ok(success, 'rippleDeleteSelected should return truthy on successful deletion');

    const updatedState = timeline.getState();

    // 1. Clip B is removed
    assert.equal(updatedState.tracks.v1.clips.some(c => c.id === 'clip_b'), false, 'Clip B must be removed');
    assert.equal(updatedState.tracks.v1.clips.length, 2);

    // 2. Clip A (prior to B) is unchanged
    const foundA = findClip(updatedState, 'clip_a').clip;
    assert.equal(foundA.start, 0);
    assert.equal(foundA.duration, 4);

    // 3. Clip C (after B) is shifted left by Clip B duration (6s): 12 - 6 = 6s
    const foundC = findClip(updatedState, 'clip_c').clip;
    assert.equal(foundC.start, 6, 'Subsequent clip C must ripple left by 6 seconds (12 - 6 = 6)');
    assert.equal(foundC.duration, 4);

    // 4. Other tracks (track v2 Clip D) must remain completely untouched
    const foundD = findClip(updatedState, 'clip_d').clip;
    assert.equal(foundD.start, 5, 'Clip on separate track v2 must not be shifted');
    assert.equal(foundD.duration, 6);

    // 5. Selection is cleared
    assert.equal(updatedState.selectedClipId, null, 'selectedClipId must be cleared after ripple delete');

    // 6. Timeline duration recalculated (clip C ends at 6 + 4 = 10s, clip D on v2 ends at 5 + 6 = 11s -> duration 11)
    assert.equal(updatedState.duration, 11, 'Timeline sequence duration must reflect new track end');
  });

  test('rippleDeleteSelected returns false safely when no clip is selected', () => {
    const { timeline } = createInstrumentedTimeline();
    timeline.selectClip(null);

    const result = timeline.rippleDeleteSelected();
    assert.equal(result, false, 'rippleDeleteSelected should return false when no clip is selected');
  });
});

// ============================================================================
// TEST SUITE 6: Split Clip (splitClipAt)
// ============================================================================

describe('Suite 6: Split Clip (splitClipAt)', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('splitClipAt divides clip into two continuous parts with continuous timing and source offsets', () => {
    const { timeline } = createInstrumentedTimeline();
    const state = timeline.getState();

    // Clip starting at 2s with duration 8s (spans 2s to 10s), source offset 1.5s
    const origClip = createVideoClip('v1', {
      name: 'Action Scene',
      start: 2,
      duration: 8,
      sourceOffset: 1.5,
      sourceDuration: 20
    });
    addClip(state, 'v1', origClip);
    timeline.setState(state);

    // Split at sequence time T = 5s (3 seconds into clip)
    const splitSuccess = timeline.splitClipAt(origClip.id, 5);
    assert.strictEqual(splitSuccess, true, 'splitClipAt should return true on valid cut');

    const updatedState = timeline.getState();
    assert.equal(updatedState.tracks.v1.clips.length, 2, 'Track v1 must contain exactly 2 clips after split');

    const part1 = findClip(updatedState, origClip.id).clip;
    const part2 = updatedState.tracks.v1.clips.find(c => c.id !== origClip.id);

    assert.ok(part1);
    assert.ok(part2);

    // Part 1 Assertions: start 2s, duration 3s, sourceOffset 1.5s
    assert.equal(part1.start, 2);
    assert.equal(part1.duration, 3);
    assert.equal(part1.sourceOffset, 1.5);

    // Part 2 Assertions: start 5s, duration 5s, sourceOffset 4.5s (1.5 + 3)
    assert.equal(part2.start, 5);
    assert.equal(part2.duration, 5);
    assert.equal(part2.sourceOffset, 4.5);
    assert.equal(part2.sourceDuration, 20);

    // Timing continuity assertion: part1.start + part1.duration === part2.start
    assert.equal(part1.start + part1.duration, part2.start, 'Clip boundary must be strictly continuous');

    // Source offset continuity assertion: part1.sourceOffset + part1.duration === part2.sourceOffset
    assert.equal(part1.sourceOffset + part1.duration, part2.sourceOffset, 'Source offsets must be continuous');

    // Selection updated to the new split clip
    assert.equal(updatedState.selectedClipId, part2.id, 'Selection must transition to the new second part');
  });

  test('splitClipAt returns false when split point is outside or within 0.1s boundary threshold', () => {
    const { timeline } = createInstrumentedTimeline();
    const state = timeline.getState();

    const clip = createVideoClip('v1', { start: 2, duration: 6 }); // Spans 2s - 8s
    addClip(state, 'v1', clip);
    timeline.setState(state);

    // Split before clip
    assert.strictEqual(timeline.splitClipAt(clip.id, 1.0), false, 'Cannot split before clip start');

    // Split after clip
    assert.strictEqual(timeline.splitClipAt(clip.id, 9.0), false, 'Cannot split after clip end');

    // Split too close to start edge (<= start + 0.1)
    assert.strictEqual(timeline.splitClipAt(clip.id, 2.05), false, 'Cannot split within 0.1s of start');

    // Split too close to end edge (>= end - 0.1)
    assert.strictEqual(timeline.splitClipAt(clip.id, 7.95), false, 'Cannot split within 0.1s of end');
  });

  test('splitClipAt returns false for nonexistent clip or locked track', () => {
    const { timeline } = createInstrumentedTimeline();
    const state = timeline.getState();

    // Nonexistent clip
    assert.strictEqual(timeline.splitClipAt('ghost_clip_id', 5), false);

    // Clip on locked track
    const lockedClip = createVideoClip('v1', { start: 0, duration: 6 });
    addClip(state, 'v1', lockedClip);
    state.tracks.v1.locked = true;
    timeline.setState(state);

    assert.strictEqual(timeline.splitClipAt(lockedClip.id, 3), false, 'Cannot split clip on a locked track');
  });
});

// ============================================================================
// TEST SUITE 7: Media Loading, onSeek Routing, and Live Caption Sync
// ============================================================================

describe('Suite 7: Media Loading, onSeek Routing, and Live Caption Sync', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('addClipDirect with File-like object resolves Promise with media element and attaches to track', async () => {
    const { timeline } = createInstrumentedTimeline();
    const mockFile = {
      name: 'epic_trailer_highlight.mp4',
      size: 1048576,
      slice: () => {}
    };

    const addPromise = timeline.addClipDirect('v1', mockFile, { startTime: 3.5 });
    assert.ok(addPromise instanceof Promise, 'addClipDirect with File-like object must return a Promise');

    const createdClip = await addPromise;
    assert.ok(createdClip, 'Promise must resolve with the created clip');
    assert.equal(createdClip.trackId, 'v1');
    assert.equal(createdClip.name, 'epic trailer highlight');
    assert.equal(createdClip.start, 3.5);
    assert.ok(createdClip.duration >= 0.1);

    const state = timeline.getState();
    assert.equal(state.tracks.v1.clips.length, 1);
    assert.equal(state.selectedClipId, createdClip.id);
  });

  test('tick() highlights active subtitle segment in textBlocks', () => {
    const segs = [
      { t: 0, h: 'Intro', d: 'Line 1' },
      { t: 4, h: 'Main Story', d: 'Line 2' },
      { t: 8, h: 'Conclusion', d: 'Line 3' }
    ];
    const { timeline, elements } = createInstrumentedTimeline({ segs });
    timeline.render();

    const tlane = elements.tlane;
    assert.ok(tlane.children.length === 3, 'tlane must contain 3 text blocks');

    // At t = 1.0, Intro (segment 0) should be active
    timeline.tick(1.0, false);
    assert.ok(tlane.children[0].classList.contains('live-active'), 'Intro segment must have live-active at t=1.0');
    assert.ok(!tlane.children[1].classList.contains('live-active'), 'Main Story segment must not have live-active at t=1.0');

    // At t = 5.5, Main Story (segment 1) should be active
    timeline.tick(5.5, false);
    assert.ok(!tlane.children[0].classList.contains('live-active'), 'Intro segment must not have live-active at t=5.5');
    assert.ok(tlane.children[1].classList.contains('live-active'), 'Main Story segment must have live-active at t=5.5');
  });

  test('Clip Inspector text input edits subtitle segment and updates textBlock label', () => {
    const segs = [
      { t: 0, h: 'Original Headline', d: 'Original Details' }
    ];
    const { timeline, elements, calls } = createInstrumentedTimeline({ segs });
    timeline.render();
    timeline.selectTextClip(0);

    const ciHead = elements.ciTextHead;
    assert.ok(ciHead.oninput, 'ciTextHead must have oninput listener');

    ciHead.oninput({ target: { value: 'Updated Headline From Inspector' } });
    assert.equal(segs[0].h, 'Updated Headline From Inspector', 'segs[0].h must be updated');
    assert.ok(calls.onEdit > 0, 'onEdit must be triggered');

    // Label on timeline block should also be updated
    const tlane = elements.tlane;
    const labelSpan = tlane.children[0]?.children?.[0];
    if (labelSpan) {
      assert.equal(labelSpan.textContent, 'Updated Headline From Inspector');
    }
  });
});

describe('Suite 8: Multi-Clip Selection, Batch Operations & Smart Track Allocation', () => {
  beforeEach(setupMockDOM);
  afterEach(() => { if (cleanupDOM) cleanupDOM(); });

  test('getSelectedClipIds, setSelectedClipIds, and clearClipSelection work as expected', () => {
    const { timeline } = createInstrumentedTimeline();
    timeline.render();

    const c1 = timeline.addClipDirect('v1', { name: 'Clip 1', duration: 4 });
    const c2 = timeline.addClipDirect('v1', { name: 'Clip 2', duration: 5, start: 4 });

    timeline.setSelectedClipIds([c1.id, c2.id]);
    const sel = timeline.getSelectedClipIds();
    assert.equal(sel.length, 2, 'Should have 2 selected clips');
    assert.ok(sel.includes(c1.id));
    assert.ok(sel.includes(c2.id));

    timeline.clearClipSelection();
    assert.equal(timeline.getSelectedClipIds().length, 0, 'Should have 0 selected clips after clear');
  });

  test('deleteSelected removes all selected clips when multiple are selected', () => {
    const { timeline } = createInstrumentedTimeline();
    timeline.render();

    const c1 = timeline.addClipDirect('v1', { name: 'Clip 1', start: 0, duration: 4 });
    const c2 = timeline.addClipDirect('v1', { name: 'Clip 2', start: 4, duration: 4 });
    const c3 = timeline.addClipDirect('v1', { name: 'Clip 3', start: 8, duration: 4 });

    // Select c1 and c3
    timeline.setSelectedClipIds([c1.id, c3.id]);
    assert.equal(timeline.getSelectedClipIds().length, 2);

    const deleted = timeline.deleteSelected();
    assert.strictEqual(deleted, true);

    const state = timeline.getState();
    const remainingIds = state.tracks.v1.clips.map(c => c.id);
    assert.ok(!remainingIds.includes(c1.id), 'c1 should be deleted');
    assert.ok(!remainingIds.includes(c3.id), 'c3 should be deleted');
    assert.ok(remainingIds.includes(c2.id), 'c2 should remain');
    assert.equal(timeline.getSelectedClipIds().length, 0, 'Selection should be cleared');
  });

  test('duplicateSelected duplicates all selected clips when multiple are selected', () => {
    const { timeline } = createInstrumentedTimeline();
    timeline.render();

    const c1 = timeline.addClipDirect('v1', { name: 'Clip A', start: 0, duration: 3 });
    const c2 = timeline.addClipDirect('v2', { name: 'Clip B', start: 0, duration: 3 });

    timeline.setSelectedClipIds([c1.id, c2.id]);
    const dupResult = timeline.duplicateSelected();
    assert.ok(dupResult, 'Should return duplicate result');

    const state = timeline.getState();
    assert.equal(state.tracks.v1.clips.length, 2, 'v1 should now have 2 clips');
    assert.equal(state.tracks.v2.clips.length, 2, 'v2 should now have 2 clips');

    const sel = timeline.getSelectedClipIds();
    assert.equal(sel.length, 2, 'Should select both new duplicate clips');
  });

  test('addClipDirect on video track auto-provisions linked audio on matching audio track', () => {
    const { timeline } = createInstrumentedTimeline();
    timeline.render();

    const vidClip = timeline.addClipDirect('v2', {
      name: 'Layer 2 Video',
      start: 2,
      duration: 6,
      createLinkedAudio: true
    });

    assert.ok(vidClip);
    assert.ok(vidClip.linkedClipId, 'Clip should have linkedClipId');

    const state = timeline.getState();
    assert.ok(state.tracks.a2, 'Track a2 should be created for v2 linked audio');
    const linkedAudio = state.tracks.a2.clips.find(c => c.id === vidClip.linkedClipId);
    assert.ok(linkedAudio, 'Linked audio clip should exist on a2');
    assert.equal(linkedAudio.start, 2);
    assert.equal(linkedAudio.duration, 6);
  });
});

