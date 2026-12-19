import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getAdaptiveCardMetrics,
  computeArrangementLayout,
} from '../src/lib/card-layout.js';

test('card-layout: getAdaptiveCardMetrics shrinks cards smoothly as line count increases', () => {
  const m1 = getAdaptiveCardMetrics(1, 'auto');
  const m3 = getAdaptiveCardMetrics(3, 'auto');
  const m6 = getAdaptiveCardMetrics(6, 'auto');
  const m8 = getAdaptiveCardMetrics(8, 'auto');
  const m11 = getAdaptiveCardMetrics(11, 'auto');

  // Height shrinks progressively
  assert.ok(m1.baseBh >= 68, '1 line should have large card height');
  assert.ok(m3.baseBh < m1.baseBh, '3 lines should be smaller than 1');
  assert.ok(m6.baseBh < m3.baseBh, '6 lines should be smaller than 3');
  assert.ok(m8.baseBh < m6.baseBh, '8 lines should be smaller than 6');
  assert.ok(m11.baseBh <= 36, '11 lines should have sleek compact height <= 36');

  // Font size shrinks progressively
  assert.ok(m1.baseDs >= 36);
  assert.ok(m11.baseDs <= 20);

  // Card padding shrinks to avoid bulky cards
  assert.ok(m11.paddingX < m1.paddingX);
});

test('card-layout: getAdaptiveCardMetrics supports compact, standard, and custom modes', () => {
  const comp = getAdaptiveCardMetrics(5, 'compact');
  assert.equal(comp.baseBh, 42);
  assert.equal(comp.baseDs, 22);

  const std = getAdaptiveCardMetrics(5, 'standard');
  assert.equal(std.baseBh, 68);
  assert.equal(std.baseDs, 36);

  const custom = getAdaptiveCardMetrics(5, 'custom', 55, 10);
  assert.equal(custom.baseBh, 55);
  assert.equal(custom.baseGap, 10);
});

test('card-layout: computeArrangementLayout switches to 2-columns when 2col or auto with >= 7 lines', () => {
  const lines11 = Array.from({ length: 11 }, (_, i) => `Line ${i}`);

  const autoLayout = computeArrangementLayout({
    lines: lines11,
    layoutMode: 'auto',
  });
  assert.equal(autoLayout.is2Col, true, 'Auto mode with 11 lines should split into 2 columns');
  assert.equal(autoLayout.rowCount, 6, '11 lines in 2 columns should form 6 rows');

  const oneColLayout = computeArrangementLayout({
    lines: lines11,
    layoutMode: '1col',
  });
  assert.equal(oneColLayout.is2Col, false, '1col mode should stay in 1 column');
  assert.equal(oneColLayout.rowCount, 11);
});

test('card-layout: computeArrangementLayout strictly prevents cards from violating safe zone top and budget', () => {
  const lines11 = Array.from({ length: 11 }, (_, i) => `News Detail Note ${i}`);

  const layout = computeArrangementLayout({
    lines: lines11,
    headlineCount: 2,
    baseHeadlineSize: 88,
    availHeight: 900,
    safeZoneTop: 200,
    footerY: 1250,
  });

  assert.ok(layout.hy >= 200, `Headline hy (${layout.hy}) must be >= safeZoneTop (200)`);
  assert.ok(layout.top > layout.hy, 'Cards top must be below headline hy');
  assert.ok(layout.detailTotalHeight <= 520, 'Detail total height must be capped within reasonable budget');
});
