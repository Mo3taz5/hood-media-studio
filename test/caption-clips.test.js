import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCaptionClip,
  getActiveCaptionAtTime,
  trimCaption,
  normalizeCaptions
} from '../src/lib/caption-clips.js';

test('createCaptionClip sets accurate start and duration bounds', () => {
  const cap = createCaptionClip({ t: 2.5, duration: 4.0, h: 'BREAKING NEWS', d: 'Details here' });
  assert.equal(cap.t, 2.5);
  assert.equal(cap.duration, 4.0);
  assert.equal(cap.h, 'BREAKING NEWS');
  assert.equal(cap.d, 'Details here');
  assert.ok(cap.id.startsWith('cap_'));
});

test('getActiveCaptionAtTime returns caption ONLY during active [t, t + duration) range and null in gaps', () => {
  const captions = [
    createCaptionClip({ id: 'c1', t: 2.0, duration: 3.0, h: 'First Caption' }),
    createCaptionClip({ id: 'c2', t: 7.0, duration: 2.5, h: 'Second Caption' })
  ];

  // Gaps: strictly null!
  assert.equal(getActiveCaptionAtTime(captions, 0.5), null);
  assert.equal(getActiveCaptionAtTime(captions, 1.99), null);
  assert.equal(getActiveCaptionAtTime(captions, 5.0), null);
  assert.equal(getActiveCaptionAtTime(captions, 6.5), null);
  assert.equal(getActiveCaptionAtTime(captions, 9.5), null);
  assert.equal(getActiveCaptionAtTime(captions, 12.0), null);

  // Active ranges
  assert.equal(getActiveCaptionAtTime(captions, 2.0)?.id, 'c1');
  assert.equal(getActiveCaptionAtTime(captions, 3.5)?.id, 'c1');
  assert.equal(getActiveCaptionAtTime(captions, 4.99)?.id, 'c1');
  assert.equal(getActiveCaptionAtTime(captions, 7.0)?.id, 'c2');
  assert.equal(getActiveCaptionAtTime(captions, 8.5)?.id, 'c2');
  assert.equal(getActiveCaptionAtTime(captions, 9.49)?.id, 'c2');
});

test('trimCaption adjusts start and duration independently with safe minimums', () => {
  let captions = [createCaptionClip({ id: 'c1', t: 2.0, duration: 4.0 })];

  // Trim duration (right handle)
  captions = trimCaption(captions, 'c1', { newDuration: 6.0 });
  assert.equal(captions[0].duration, 6.0);

  // Trim start (left handle): locks out point (2.0 + 6.0 = 8.0)
  captions = trimCaption(captions, 'c1', { newStart: 3.5 });
  assert.equal(captions[0].t, 3.5);
  assert.equal(captions[0].duration, 4.5);
});

test('normalizeCaptions converts legacy segments into first-class caption clips with explicit duration', () => {
  const legacySegs = [
    { t: 0, h: 'Intro' },
    { t: 4, h: 'Main Event' }
  ];

  const normalized = normalizeCaptions(legacySegs, 12);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].t, 0);
  assert.equal(normalized[0].duration, 4);
  assert.equal(normalized[1].t, 4);
  assert.equal(normalized[1].duration, 6); // capped at 6 or distance to end
});

test('getActiveCaptionAtTime supports continuous legacy segments without duration field', () => {
  const legacySegs = [
    { t: 0, h: 'Headline 1', d: 'Details 1' },
    { t: 5, h: 'Headline 2', d: 'Details 2' }
  ];

  // At t=0, 2.5, 4.9 -> Headline 1 remains active
  assert.equal(getActiveCaptionAtTime(legacySegs, 0)?.h, 'Headline 1');
  assert.equal(getActiveCaptionAtTime(legacySegs, 2.5)?.h, 'Headline 1');
  assert.equal(getActiveCaptionAtTime(legacySegs, 4.99)?.h, 'Headline 1');

  // At t=5, 7.5, 12 -> Headline 2 remains active
  assert.equal(getActiveCaptionAtTime(legacySegs, 5.0)?.h, 'Headline 2');
  assert.equal(getActiveCaptionAtTime(legacySegs, 7.5)?.h, 'Headline 2');
  assert.equal(getActiveCaptionAtTime(legacySegs, 15.0)?.h, 'Headline 2');
});

