import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyProjectBundle } from '../src/lib/project-tabs.js';
import {
  HOOD_PROJECT_FORMAT,
  createProjectBundle,
  parseProjectBundle
} from '../src/lib/project-io.js';

/**
 * Helper function replicating the studio canvas gradient and shadow glow metrics formula
 * from src/main.js (renderTemplate).
 */
function calculateGlowMetrics(go, now = 0) {
  const goFactor = Math.max(0, Math.min(1, (typeof go === 'number' ? go : 0.8)));
  const pMix1 = 1 - (0.18 * goFactor);
  const pMix2 = 1 - (0.24 * goFactor);
  const gAlpha1 = Math.min(0.95, 0.45 + 0.35 * goFactor);
  const gAlpha2 = Math.min(0.98, 0.58 + 0.32 * goFactor);
  const shadowBlur = Math.round((20 + 8 * Math.sin(now * 3)) * goFactor);
  const shadowColor = goFactor > 0.05 ? 'accent' : 'transparent';
  const hasAccentTint = pMix1 < 1.0;
  return { goFactor, pMix1, pMix2, gAlpha1, gAlpha2, shadowBlur, shadowColor, hasAccentTint };
}

test('glow-opacity: go = 0 (0%) completely shuts off glow and accent beam tint', () => {
  const m = calculateGlowMetrics(0, 0);

  assert.strictEqual(m.goFactor, 0);
  assert.strictEqual(m.pMix1, 1.0);
  assert.strictEqual(m.pMix2, 1.0);
  assert.strictEqual(m.hasAccentTint, false);
  assert.strictEqual(m.shadowBlur, 0);
  assert.strictEqual(m.shadowColor, 'transparent');
  assert.strictEqual(m.gAlpha1, 0.45);
  assert.strictEqual(m.gAlpha2, 0.58);

  // Even with animated oscillation time, blur remains strictly 0 when go = 0
  const mPulse = calculateGlowMetrics(0, 2.5);
  assert.strictEqual(mPulse.shadowBlur, 0);
});

test('glow-opacity: go = 0.5 (50%) produces calibrated soft ray and moderate glow', () => {
  const m = calculateGlowMetrics(0.5, 0);

  assert.strictEqual(m.goFactor, 0.5);
  assert.ok(Math.abs(m.pMix1 - 0.91) < 1e-6);
  assert.ok(Math.abs(m.pMix2 - 0.88) < 1e-6);
  assert.strictEqual(m.shadowBlur, 10);
  assert.strictEqual(m.shadowColor, 'accent');
  assert.strictEqual(m.hasAccentTint, true);
  assert.ok(Math.abs(m.gAlpha1 - 0.625) < 1e-6);
  assert.ok(Math.abs(m.gAlpha2 - 0.74) < 1e-6);
});

test('glow-opacity: go = 0.8 (80% default) delivers signature Hood accent beam', () => {
  const m = calculateGlowMetrics(0.8, 0);

  assert.strictEqual(m.goFactor, 0.8);
  assert.ok(Math.abs(m.pMix1 - 0.856) < 1e-6);
  assert.ok(Math.abs(m.pMix2 - 0.808) < 1e-6);
  assert.strictEqual(m.shadowBlur, 16);
  assert.strictEqual(m.shadowColor, 'accent');
  assert.strictEqual(m.hasAccentTint, true);
  assert.ok(Math.abs(m.gAlpha1 - 0.73) < 1e-6);
  assert.ok(Math.abs(m.gAlpha2 - 0.836) < 1e-6);
});

test('glow-opacity: go = 1.0 (100%) produces maximum neon ray intensity and maximum blur', () => {
  const m = calculateGlowMetrics(1.0, 0);

  assert.strictEqual(m.goFactor, 1.0);
  assert.ok(Math.abs(m.pMix1 - 0.82) < 1e-6);
  assert.ok(Math.abs(m.pMix2 - 0.76) < 1e-6);
  assert.strictEqual(m.shadowBlur, 20);
  assert.strictEqual(m.shadowColor, 'accent');
  assert.strictEqual(m.hasAccentTint, true);
  assert.ok(Math.abs(m.gAlpha1 - 0.8) < 1e-6);
  assert.ok(Math.abs(m.gAlpha2 - 0.9) < 1e-6);
});

test('glow-opacity: clamping negative and over-range values, with graceful fallback', () => {
  // Clamping negative to 0.0
  const mNegative = calculateGlowMetrics(-0.5, 0);
  assert.strictEqual(mNegative.goFactor, 0.0);
  assert.strictEqual(mNegative.shadowBlur, 0);
  assert.strictEqual(mNegative.shadowColor, 'transparent');

  // Clamping excessive positive to 1.0
  const mOver = calculateGlowMetrics(1.8, 0);
  assert.strictEqual(mOver.goFactor, 1.0);
  assert.strictEqual(mOver.shadowBlur, 20);

  // Undefined falls back to 0.8 (default)
  const mUndef = calculateGlowMetrics(undefined, 0);
  assert.strictEqual(mUndef.goFactor, 0.8);
  assert.strictEqual(mUndef.shadowBlur, 16);

  // Null falls back to 0.8
  const mNull = calculateGlowMetrics(null, 0);
  assert.strictEqual(mNull.goFactor, 0.8);

  // String / non-number types fall back to 0.8
  const mString = calculateGlowMetrics('half', 0);
  assert.strictEqual(mString.goFactor, 0.8);
});

test('glow-opacity: bundle initialization defaults go to 0.8 in English and Arabic', () => {
  const enBundle = createEmptyProjectBundle('English Test', 'en');
  assert.strictEqual(enBundle.settings.style.go, 0.8);

  const arBundle = createEmptyProjectBundle('تجربة عربية', 'ar');
  assert.strictEqual(arBundle.settings.style.go, 0.8);
});

test('glow-opacity: saving custom go persists cleanly and round-trips via createProjectBundle & parseProjectBundle', () => {
  const customGlowProject = {
    title: 'Custom Glow Report',
    lang: 'ar',
    mode: 'image',
    settings: {
      nm: 'شبكة الأخبار',
      tg: 'خاص',
      cc: '#00e5ff',
      style: {
        hc: '#ffffff',
        dc: '#ffffff',
        bc: '#07070f',
        bo: 0.92,
        go: 0.35,
        hs: 88,
        ff: 'Cairo'
      },
      segs: [{ t: 0, h: 'عنوان *حصري*', d: 'تفاصيل خاصة' }]
    }
  };

  const bundle = createProjectBundle(customGlowProject);
  assert.strictEqual(bundle.format, HOOD_PROJECT_FORMAT);
  assert.strictEqual(bundle.settings.style.go, 0.35);

  const serialized = JSON.stringify(bundle);
  const parsed = parseProjectBundle(serialized);

  assert.strictEqual(parsed.valid, true);
  assert.strictEqual(parsed.settings.style.go, 0.35);
  assert.strictEqual(parsed.metadata.title, 'Custom Glow Report');
  assert.strictEqual(parsed.metadata.lang, 'ar');
});

test('glow-opacity: legacy projects without go property parse safely without throwing', () => {
  const legacyBundle = {
    format: HOOD_PROJECT_FORMAT,
    version: '1.0.0',
    metadata: { title: 'Legacy Project', lang: 'en', mode: 'image' },
    settings: {
      nm: 'Old Project',
      style: {
        hc: '#ffffff',
        dc: '#ffffff',
        bc: '#07070f',
        bo: 0.90
        // Notice 'go' is missing here
      },
      segs: [{ t: 0, h: 'Legacy Headline', d: 'Content' }]
    }
  };

  const parsed = parseProjectBundle(legacyBundle);
  assert.strictEqual(parsed.valid, true);
  assert.strictEqual(parsed.settings.style.go, undefined);

  // When rendering such bundle, calculateGlowMetrics safely falls back to 0.8
  const fallbackMetrics = calculateGlowMetrics(parsed.settings.style.go, 0);
  assert.strictEqual(fallbackMetrics.goFactor, 0.8);
  assert.strictEqual(fallbackMetrics.shadowBlur, 16);
});
