// Layer effects engine: sticker contour stroke, glow, drop shadow, and composite filters.
import { mk } from './mask.js';

// Generate a crisp sticker outline around transparent cutout characters/objects
export function createStickerOutline(srcCanvas, strokeWidth, strokeColor) {
  if (strokeWidth <= 0) return srcCanvas;
  const pad = Math.ceil(strokeWidth * 2);
  const out = mk(srcCanvas.width + pad * 2, srcCanvas.height + pad * 2);
  const c = out.getContext('2d');

  // Multi-pass dilation: stamp silhouette in radial circle
  const steps = Math.max(16, Math.ceil(strokeWidth * 3));
  const temp = mk(srcCanvas.width, srcCanvas.height);
  const tc = temp.getContext('2d');
  tc.drawImage(srcCanvas, 0, 0);
  tc.globalCompositeOperation = 'source-in';
  tc.fillStyle = strokeColor;
  tc.fillRect(0, 0, temp.width, temp.height);

  c.save();
  for (let i = 0; i < steps; i++) {
    const angle = (i * 2 * Math.PI) / steps;
    const dx = Math.cos(angle) * strokeWidth + pad;
    const dy = Math.sin(angle) * strokeWidth + pad;
    c.drawImage(temp, dx, dy);
  }
  // Draw original on top centered
  c.drawImage(srcCanvas, pad, pad);
  c.restore();
  return out;
}

// Apply drop shadow and CSS filter stack
export function applyLayerFilters(c, L) {
  const filt = [];
  if (L.bright != null && L.bright !== 100) filt.push(`brightness(${L.bright}%)`);
  if (L.contrast != null && L.contrast !== 100) filt.push(`contrast(${L.contrast}%)`);
  if (L.saturate != null && L.saturate !== 100) filt.push(`saturate(${L.saturate}%)`);
  if (L.blur != null && L.blur > 0) filt.push(`blur(${L.blur}px)`);
  if (L.invert) filt.push('invert(100%)');
  if (L.grayscale) filt.push('grayscale(100%)');
  if (L.sepia) filt.push('sepia(100%)');
  return filt.length ? filt.join(' ') : 'none';
}
