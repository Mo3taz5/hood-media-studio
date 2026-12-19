/**
 * Hood Media Studio — Card Layout & Arrangement Engine
 * Computes line-count adaptive sizing, height budget constraints,
 * and single-column vs 2-column grid arrangements for detail cards.
 */

/**
 * Returns adaptive base metrics for detail cards based on line count and density mode.
 * @param {number} lineCount - Total number of detail lines
 * @param {string} [densityMode='auto'] - 'auto' | 'compact' | 'standard' | 'custom'
 * @param {number} [customHeight=null] - Custom card height in pixels (28 - 84)
 * @param {number} [customGap=null] - Custom card gap in pixels (2 - 16)
 * @returns {{ baseBh: number, baseDs: number, baseGap: number, paddingX: number, barW: number, radius: number }}
 */
export function getAdaptiveCardMetrics(lineCount = 1, densityMode = 'auto', customHeight = null, customGap = null) {
  const count = Math.max(1, lineCount);

  if (densityMode === 'compact') {
    return {
      baseBh: 42,
      baseDs: 22,
      baseGap: 4,
      paddingX: 36,
      barW: 6,
      radius: 12,
    };
  }

  if (densityMode === 'standard') {
    return {
      baseBh: 68,
      baseDs: 36,
      baseGap: 7,
      paddingX: 70,
      barW: 8,
      radius: 16,
    };
  }

  if (densityMode === 'custom' && customHeight != null) {
    const bh = Math.max(28, Math.min(84, Math.round(customHeight)));
    const ds = Math.max(16, Math.round(bh * 0.54));
    const gap = customGap != null ? Math.max(2, Math.min(20, Math.round(customGap))) : Math.max(2, Math.round(bh * 0.1));
    const pad = Math.max(20, Math.round(bh * 0.8));
    const bar = Math.max(3, Math.round(bh * 0.11));
    const rad = Math.max(6, Math.round(bh * 0.22));
    return {
      baseBh: bh,
      baseDs: ds,
      baseGap: gap,
      paddingX: pad,
      barW: bar,
      radius: rad,
    };
  }

  // 'auto' mode: dynamically adapts based on line count
  if (count <= 2) {
    return {
      baseBh: 70,
      baseDs: 38,
      baseGap: 8,
      paddingX: 80,
      barW: 8,
      radius: 18,
    };
  }
  if (count <= 4) {
    return {
      baseBh: 58,
      baseDs: 30,
      baseGap: 6,
      paddingX: 60,
      barW: 7,
      radius: 15,
    };
  }
  if (count <= 6) {
    return {
      baseBh: 48,
      baseDs: 25,
      baseGap: 5,
      paddingX: 46,
      barW: 6,
      radius: 13,
    };
  }
  if (count <= 9) {
    return {
      baseBh: 40,
      baseDs: 21,
      baseGap: 4,
      paddingX: 36,
      barW: 5,
      radius: 11,
    };
  }
  // 10+ lines (tight sleek list pills)
  return {
    baseBh: 34,
    baseDs: 18,
    baseGap: 3,
    paddingX: 28,
    barW: 4,
    radius: 9,
  };
}

/**
 * Solves multi-element scaling and placement for detail cards and headline.
 * @param {Object} options
 * @returns {Object} Layout metrics and calculated positions
 */
export function computeArrangementLayout(options = {}) {
  const {
    lines = [],
    headlineCount = 1,
    baseHeadlineSize = 82,
    lhFactor = 1.3,
    availHeight = 1000,
    safeZoneTop = 180,
    footerY = 1250,
    layoutMode = 'auto',
    densityMode = 'auto',
    customCardHeight = null,
    customGap = null,
    yOffset = 0,
    align = 'center',
    isRtl = true,
    canvasWidth = 1080,
    margin = 16,
  } = options;

  const count = lines.length;
  const is2Col = layoutMode === '2col' || (layoutMode === 'auto' && count >= 7);
  const rowCount = is2Col ? Math.ceil(count / 2) : count;

  // Get base metrics adapted for this line count
  const metrics = getAdaptiveCardMetrics(rowCount, densityMode, customCardHeight, customGap);
  const baseBh = metrics.baseBh;
  const baseDs = metrics.baseDs;
  const baseGap = metrics.baseGap;
  const baseSep = Math.max(18, Math.round(34 * Math.min(1.0, baseBh / 60)));

  // Maximum budget for detail cards: never consume more than 48% of available space or 520px
  const maxDetailBudget = Math.min(availHeight * 0.48, 520);

  // Iteratively scale if detail rows exceed budget or total exceeds availHeight
  let scale = 1.0;
  let finalBh = baseBh;
  let finalDs = baseDs;
  let finalGap = baseGap;
  let finalSep = baseSep;
  let finalFs = baseHeadlineSize;
  let finalLh2 = Math.round(baseHeadlineSize * lhFactor);

  for (let sVal = 1.0; sVal >= 0.45; sVal -= 0.04) {
    const curFs = Math.max(26, Math.round(baseHeadlineSize * sVal));
    const curLh2 = Math.round(curFs * lhFactor);
    const curBh = Math.max(26, Math.round(baseBh * Math.max(0.60, sVal)));
    const curDs = Math.max(16, Math.round(baseDs * Math.max(0.60, sVal)));
    const curGap = Math.max(2, Math.round(baseGap * Math.max(0.60, sVal)));
    const curSep = Math.max(16, Math.round(baseSep * Math.max(0.65, sVal)));

    const curDetailH = rowCount ? (rowCount * (curBh + curGap) - curGap) : 0;
    const curTotalH = headlineCount * curLh2 + curSep + curDetailH;

    finalBh = curBh;
    finalDs = curDs;
    finalGap = curGap;
    finalSep = curSep;
    finalFs = curFs;
    finalLh2 = curLh2;
    scale = sVal;

    const fitsInBudget = curDetailH <= maxDetailBudget || curBh <= 30;
    const fitsInAvail = curTotalH <= (availHeight - 16);

    if (fitsInBudget && fitsInAvail) {
      break;
    }
  }

  const detailTotalH = rowCount ? (rowCount * (finalBh + finalGap) - finalGap) : 0;
  const clampedYOffset = Math.max(-250, Math.min(250, Number(yOffset) || 0));

  // Anchor text vertically: default bottom-anchored right above footer + user Y-offset
  let top = footerY - 68 - detailTotalH + clampedYOffset;
  let hy = top - finalSep - headlineCount * finalLh2;

  // Strict Safe Zone Clamping: Mathematically guarantees text never flies into header
  if (hy < safeZoneTop) {
    hy = safeZoneTop;
    top = hy + headlineCount * finalLh2 + finalSep;
  }

  // Ensure bottom doesn't sink into footer
  const contentBottom = top + detailTotalH;
  if (contentBottom > (footerY - 40)) {
    const shift = contentBottom - (footerY - 40);
    top -= shift;
    hy -= shift;
    if (hy < safeZoneTop) {
      hy = safeZoneTop;
    }
  }

  const iw = canvasWidth - 2 * margin;
  const colGap = 16;
  const colWidth = is2Col ? Math.floor((iw - 40 - colGap) / 2) : iw - 60;

  return {
    scale,
    is2Col,
    rowCount,
    cardHeight: finalBh,
    cardFontSize: finalDs,
    cardGap: finalGap,
    separator: finalSep,
    headlineFontSize: finalFs,
    headlineLineHeight: finalLh2,
    detailTotalHeight: detailTotalH,
    top,
    hy,
    align,
    colWidth,
    colGap,
    metrics,
  };
}
