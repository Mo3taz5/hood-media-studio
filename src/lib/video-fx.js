// Video color grading filters, vignettes, and gaming LUT presets.

export const COLOR_PRESETS = {
  normal: { name: 'طبيعي', bright: 100, contrast: 100, sat: 100, vignette: 0 },
  cyberpunk: { name: 'سايبر بانك (Neon)', bright: 105, contrast: 125, sat: 140, vignette: 35 },
  cinematic: { name: 'سينمائي دافئ', bright: 98, contrast: 115, sat: 110, vignette: 25 },
  noir: { name: 'ألعاب Noir', bright: 95, contrast: 135, sat: 20, vignette: 50 },
  vibrant: { name: 'مشبع ساطع', bright: 108, contrast: 110, sat: 130, vignette: 15 },
};

export function getVideoFilterString(opts = {}) {
  const {
    bright = 100,
    contrast = 100,
    sat = 100,
  } = opts;

  const filters = [];
  if (bright !== 100) filters.push(`brightness(${bright}%)`);
  if (contrast !== 100) filters.push(`contrast(${contrast}%)`);
  if (sat !== 100) filters.push(`saturate(${sat}%)`);
  return filters.length ? filters.join(' ') : 'none';
}

export function drawVignette(ctx, x, y, w, h, intensity = 0) {
  if (intensity <= 0) return;
  const radius = Math.max(w, h) * 0.7;
  const grad = ctx.createRadialGradient(
    x + w / 2, y + h / 2, radius * 0.4,
    x + w / 2, y + h / 2, radius
  );
  const alpha = Math.min(0.85, (intensity / 100) * 0.9);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `rgba(0,0,0,${alpha})`);

  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}
