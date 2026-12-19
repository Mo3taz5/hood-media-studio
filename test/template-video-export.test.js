import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTemplateOverlayDuration,
  getChromaFillStyle,
  getExportMimeType,
  formatDurationDisplay,
  resolveTemplateVideoExportConfig,
  shouldDrawSelectionGizmos
} from '../src/lib/template-video-export.js';

test('getTemplateOverlayDuration computes total duration accurately from subtitle segments', () => {
  const segs = [
    { t: 0, duration: 4.0, h: 'Segment 1' },
    { t: 4.0, duration: 3.5, h: 'Segment 2' },
    { t: 7.5, duration: 4.5, h: 'Segment 3' }
  ];

  // Expected end of last segment is 7.5 + 4.5 = 12.0s
  const dur = getTemplateOverlayDuration(segs);
  assert.equal(dur, 12.0);
});

test('getTemplateOverlayDuration respects outPoint when greater than segments duration', () => {
  const segs = [
    { t: 0, duration: 4.0, h: 'Segment 1' }
  ];

  const dur = getTemplateOverlayDuration(segs, 15.0);
  assert.equal(dur, 15.0);
});

test('getTemplateOverlayDuration clamps to minimum safe duration when empty', () => {
  const dur = getTemplateOverlayDuration([], 0, 8.0);
  assert.equal(dur, 8.0);
});

test('getChromaFillStyle returns correct chroma color tokens', () => {
  assert.equal(getChromaFillStyle('green'), '#00ff00');
  assert.equal(getChromaFillStyle('greenscreen'), '#00ff00');
  assert.equal(getChromaFillStyle('blue'), '#0000ff');
  assert.equal(getChromaFillStyle('bluescreen'), '#0000ff');
  assert.equal(getChromaFillStyle('alpha'), 'transparent');
  assert.equal(getChromaFillStyle('unknown'), '#00ff00'); // default fallback
});

test('getExportMimeType selects appropriate codecs for mp4 and webm alpha', () => {
  const mp4List = getExportMimeType('mp4', false);
  assert.ok(mp4List[0].includes('mp4'));

  const webmAlphaList = getExportMimeType('webm', true);
  // VP9 supports alpha channel
  assert.ok(webmAlphaList[0].includes('vp9'));
});

test('formatDurationDisplay formats seconds into human-readable strings', () => {
  assert.equal(formatDurationDisplay(12.5), '12.5 ثانية (00:12)');
  assert.equal(formatDurationDisplay(65.0), '65.0 ثانية (01:05)');
});

test('resolveTemplateVideoExportConfig builds consistent configuration objects', () => {
  const config = resolveTemplateVideoExportConfig({
    mode: 'green',
    fps: 60,
    includeGradient: false
  });

  assert.equal(config.mode, 'green');
  assert.equal(config.fps, 60);
  assert.equal(config.includeGradient, false);
  assert.equal(config.fillStyle, '#00ff00');
  assert.equal(config.active, true);
});

test('shouldDrawSelectionGizmos strictly returns false during export or recording', () => {
  // In editor mode (not exporting, not recording) with active selection: true
  assert.equal(shouldDrawSelectionGizmos({ isExporting: false, isRecording: false, isInteractive: true, selectionSize: 1 }), true);
  assert.equal(shouldDrawSelectionGizmos({ isExporting: false, isRecording: false, isInteractive: true, selectionSize: 3 }), true);

  // During export (EX=true): MUST be false
  assert.equal(shouldDrawSelectionGizmos({ isExporting: true, isRecording: false, isInteractive: true, selectionSize: 1 }), false);

  // During recording (REC=true): MUST be false (prevents placeholder on frame 0)
  assert.equal(shouldDrawSelectionGizmos({ isExporting: false, isRecording: true, isInteractive: true, selectionSize: 1 }), false);
  assert.equal(shouldDrawSelectionGizmos({ isExporting: true, isRecording: true, isInteractive: true, selectionSize: 1 }), false);

  // When interactive mode is toggled off: false
  assert.equal(shouldDrawSelectionGizmos({ isExporting: false, isRecording: false, isInteractive: false, selectionSize: 1 }), false);

  // When selection is empty: false
  assert.equal(shouldDrawSelectionGizmos({ isExporting: false, isRecording: false, isInteractive: true, selectionSize: 0 }), false);
});

