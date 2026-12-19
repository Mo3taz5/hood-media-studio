import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSMPTE } from '../src/timeline.js';

test('formatSMPTE: formats seconds into broadcast SMPTE timecode at 30fps and custom fps', () => {
  // Zero time
  assert.strictEqual(formatSMPTE(0), '00:00:00:00');
  assert.strictEqual(formatSMPTE(0, 30), '00:00:00:00');

  // Simple seconds
  assert.strictEqual(formatSMPTE(5), '00:00:05:00');
  assert.strictEqual(formatSMPTE(59), '00:00:59:00');

  // Minutes and seconds
  assert.strictEqual(formatSMPTE(60), '00:01:00:00');
  assert.strictEqual(formatSMPTE(83), '00:01:23:00');

  // Hours
  assert.strictEqual(formatSMPTE(3600), '01:00:00:00');
  assert.strictEqual(formatSMPTE(3661), '01:01:01:00');

  // Fractional frames at 30fps
  // 0.5s at 30fps = 15 frames
  assert.strictEqual(formatSMPTE(0.5, 30), '00:00:00:15');
  // 1/30s = 1 frame
  assert.strictEqual(formatSMPTE(1 / 30, 30), '00:00:00:01');
  // 10.8s at 30fps = 10s + 24 frames
  assert.strictEqual(formatSMPTE(10.8, 30), '00:00:10:24');

  // Fractional frames at 60fps
  assert.strictEqual(formatSMPTE(0.5, 60), '00:00:00:30');

  // Safe boundary fallbacks
  assert.strictEqual(formatSMPTE(-10), '00:00:00:00');
  assert.strictEqual(formatSMPTE(null), '00:00:00:00');
  assert.strictEqual(formatSMPTE(undefined), '00:00:00:00');
  assert.strictEqual(formatSMPTE(NaN), '00:00:00:00');
});
