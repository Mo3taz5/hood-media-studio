import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSafeClipName,
  createSafeMediaElement
} from '../src/lib/media-loader.js';

test('formatSafeClipName extracts clean basename without extension and replaces underscores/dashes with spaces', () => {
  assert.equal(formatSafeClipName('my_cinematic_trailer.mp4'), 'my cinematic trailer');
  assert.equal(formatSafeClipName('gameplay-highlight-reel.mov'), 'gameplay highlight reel');
  assert.equal(formatSafeClipName('boss_fight-final_stage.webm'), 'boss fight final stage');
  assert.equal(formatSafeClipName('epic_soundtrack_theme.wav'), 'epic soundtrack theme');
});

test('formatSafeClipName cleans whitespace and collapses multiple underscores or dashes', () => {
  assert.equal(formatSafeClipName('  __epic--clutch__kill--01.mp4  '), 'epic clutch kill 01');
  assert.equal(formatSafeClipName('clip____name---part__2.mp3'), 'clip name part 2');
  assert.equal(formatSafeClipName('audio_track_01.mp3'), 'audio track 01');
});

test('formatSafeClipName strips path prefixes from both Windows and POSIX paths', () => {
  assert.equal(formatSafeClipName('C:\\Users\\Gamer\\Videos\\highlight_reel.mp4'), 'highlight reel');
  assert.equal(formatSafeClipName('/home/user/media/audio/sound_effect.wav'), 'sound effect');
  assert.equal(formatSafeClipName('D:/project/assets/overlay_vfx.webm'), 'overlay vfx');
});

test('formatSafeClipName falls back to fallbackName when fileName is null, undefined, or empty', () => {
  assert.equal(formatSafeClipName('', 'Default Video'), 'Default Video');
  assert.equal(formatSafeClipName(null, 'Fallback Audio'), 'Fallback Audio');
  assert.equal(formatSafeClipName(undefined, 'Fallback Clip'), 'Fallback Clip');
  assert.equal(formatSafeClipName('   ', 'Fallback Track'), 'Fallback Track');
});

test('formatSafeClipName returns default generic name when both inputs are missing', () => {
  assert.equal(formatSafeClipName(null, null), 'Media Clip');
  assert.equal(formatSafeClipName('', ''), 'Media Clip');
  assert.equal(formatSafeClipName(undefined, undefined), 'Media Clip');
});

test('createSafeMediaElement resolves with fallback values for null or invalid inputs in Node.js environment', async () => {
  const videoFallback = await createSafeMediaElement(null, 'video');
  assert.ok(videoFallback);
  assert.equal(videoFallback.element, null);
  assert.equal(videoFallback.duration, 5);
  assert.equal(videoFallback.sourceDuration, 5);
  assert.equal(videoFallback.width, 0);
  assert.equal(videoFallback.height, 0);

  const audioFallback = await createSafeMediaElement('', 'audio');
  assert.ok(audioFallback);
  assert.equal(audioFallback.duration, 3);
  assert.equal(audioFallback.sourceDuration, 3);

  const undefinedFallback = await createSafeMediaElement(undefined, 'video');
  assert.equal(undefinedFallback.duration, 5);
});

test('createSafeMediaElement resolves parsed metadata when mock element fires loadedmetadata with finite duration', async () => {
  const listeners = {};
  const mockElement = {
    duration: 12.5,
    videoWidth: 1920,
    videoHeight: 1080,
    src: '',
    addEventListener(event, fn) {
      listeners[event] = fn;
    },
    removeEventListener(event) {
      delete listeners[event];
    }
  };

  const loadPromise = createSafeMediaElement('blob:test-video', 'video', {
    mockElement,
    timeoutMs: 100
  });

  // Simulate loadedmetadata event
  assert.ok(typeof listeners.loadedmetadata === 'function');
  listeners.loadedmetadata();

  const result = await loadPromise;
  assert.equal(result.duration, 12.5);
  assert.equal(result.sourceDuration, 12.5);
  assert.equal(result.width, 1920);
  assert.equal(result.height, 1080);
  assert.equal(result.element, mockElement);
});

test('createSafeMediaElement falls back to default duration if mock element duration is Infinity, NaN, or 0', async () => {
  // Test Infinity (typical WebM streaming bug)
  const listenersInf = {};
  const mockInf = {
    duration: Infinity,
    videoWidth: 1280,
    videoHeight: 720,
    addEventListener(event, fn) { listenersInf[event] = fn; },
    removeEventListener(event) { delete listenersInf[event]; }
  };
  const promiseInf = createSafeMediaElement('blob:webm-inf', 'video', { mockElement: mockInf, timeoutMs: 100 });
  listenersInf.loadedmetadata();
  const resInf = await promiseInf;
  assert.equal(resInf.duration, 5, 'Infinity duration must fall back to 5s for video');
  assert.equal(resInf.width, 1280);

  // Test NaN
  const listenersNaN = {};
  const mockNaN = {
    duration: NaN,
    addEventListener(event, fn) { listenersNaN[event] = fn; },
    removeEventListener(event) { delete listenersNaN[event]; }
  };
  const promiseNaN = createSafeMediaElement('blob:nan', 'video', { mockElement: mockNaN, timeoutMs: 100 });
  listenersNaN.loadedmetadata();
  const resNaN = await promiseNaN;
  assert.equal(resNaN.duration, 5, 'NaN duration must fall back to 5s for video');

  // Test 0
  const listenersZero = {};
  const mockZero = {
    duration: 0,
    addEventListener(event, fn) { listenersZero[event] = fn; },
    removeEventListener(event) { delete listenersZero[event]; }
  };
  const promiseZero = createSafeMediaElement('blob:zero', 'video', { mockElement: mockZero, timeoutMs: 100 });
  listenersZero.loadedmetadata();
  const resZero = await promiseZero;
  assert.equal(resZero.duration, 5, '0 duration must fall back to 5s for video');

  // Test Audio fallback duration is 3s
  const listenersAudioInf = {};
  const mockAudioInf = {
    duration: Infinity,
    addEventListener(event, fn) { listenersAudioInf[event] = fn; },
    removeEventListener(event) { delete listenersAudioInf[event]; }
  };
  const promiseAudio = createSafeMediaElement('blob:audio-inf', 'audio', { mockElement: mockAudioInf, timeoutMs: 100 });
  listenersAudioInf.loadedmetadata();
  const resAudio = await promiseAudio;
  assert.equal(resAudio.duration, 3, 'Infinity duration must fall back to 3s for audio');
});

test('createSafeMediaElement resolves gracefully with fallback duration if mock element fires error', async () => {
  const listeners = {};
  const mockElement = {
    addEventListener(event, fn) { listeners[event] = fn; },
    removeEventListener(event) { delete listeners[event]; }
  };

  const loadPromise = createSafeMediaElement('blob:corrupted', 'video', {
    mockElement,
    timeoutMs: 100
  });

  assert.ok(typeof listeners.error === 'function');
  listeners.error();

  const result = await loadPromise;
  assert.equal(result.duration, 5, 'Error event must fall back gracefully to default duration');
  assert.equal(result.width, 0);
  assert.equal(result.height, 0);
});

test('createSafeMediaElement resolves with fallback values after timeout window when metadata never fires', async () => {
  const listeners = {};
  const hangingElement = {
    addEventListener(event, fn) { listeners[event] = fn; },
    removeEventListener(event) { delete listeners[event]; }
  };

  const startTime = Date.now();
  const result = await createSafeMediaElement('blob:hanging-element', 'video', {
    mockElement: hangingElement,
    timeoutMs: 40
  });
  const elapsed = Date.now() - startTime;

  assert.ok(elapsed >= 35, 'Must have waited for timeout window');
  assert.equal(result.duration, 5, 'Hanging element must resolve with default duration on timeout');
  assert.equal(result.width, 0);
  assert.equal(result.height, 0);
});
