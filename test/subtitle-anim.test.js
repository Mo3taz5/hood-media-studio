import test from 'node:test';
import assert from 'node:assert/strict';
import { getSubtitleMotion } from '../src/lib/subtitle-anim.js';

test('getSubtitleMotion handles pop bounce animation', () => {
  const atStart = getSubtitleMotion('pop', 0, 0.5, 'Test Headline');
  assert.equal(atStart.alpha, 0);
  assert.ok(atStart.scale > 0);
  assert.equal(atStart.translateY, 20);

  const atEnd = getSubtitleMotion('pop', 0.5, 0.5, 'Test Headline');
  assert.equal(atEnd.alpha, 1);
  assert.equal(atEnd.scale, 1);
  assert.equal(atEnd.translateY, 0);
});

test('getSubtitleMotion handles slide animation', () => {
  const atStart = getSubtitleMotion('slide', 0, 0.4, 'Title');
  assert.equal(atStart.alpha, 0);
  assert.equal(atStart.translateY, 36);

  const atEnd = getSubtitleMotion('slide', 0.4, 0.4, 'Title');
  assert.equal(atEnd.alpha, 1);
  assert.equal(atEnd.translateY, 0);
});

test('getSubtitleMotion handles typewriter animation', () => {
  const text = 'Gaming News';
  const mid = getSubtitleMotion('typewriter', 0.25, 0.5, text);
  assert.ok(mid.visibleText.length > 0);
  assert.ok(mid.visibleText.length <= text.length + 1); // includes cursor

  const full = getSubtitleMotion('typewriter', 1.0, 0.5, text);
  assert.equal(full.visibleText, text);
});

test('getSubtitleMotion falls back to fade animation', () => {
  const res = getSubtitleMotion('unknown_style', 0.4, 0.5, 'Fallback');
  assert.ok(res.alpha > 0);
  assert.equal(res.scale, 1);
  assert.equal(res.translateY, 0);
});
