// Stylized text layer generator for Photo Editor.
import { mk } from './mask.js';

export function createTextLayerCanvas(options = {}) {
  const {
    text = 'نص جديد',
    font = 'Cairo',
    size = 72,
    weight = '900',
    color = '#ffffff',
    strokeColor = '#000000',
    strokeWidth = 0,
    shadowColor = 'rgba(0,0,0,0.8)',
    shadowBlur = 10,
  } = options;

  // Offscreen canvas for measurement
  const testCv = mk(10, 10);
  const tc = testCv.getContext('2d');
  const fontSpec = `${weight} ${size}px "${font}", Cairo, sans-serif`;
  tc.font = fontSpec;

  const lines = (text || 'نص').split('\n');
  let maxWidth = 0;
  for (const l of lines) {
    const w = tc.measureText(l).width;
    if (w > maxWidth) maxWidth = w;
  }

  const lineHeight = size * 1.35;
  const pad = Math.max(30, strokeWidth * 2 + shadowBlur * 2);
  const totalW = Math.max(40, Math.ceil(maxWidth + pad * 2));
  const totalH = Math.max(40, Math.ceil(lines.length * lineHeight + pad * 2));

  const out = mk(totalW, totalH);
  const c = out.getContext('2d');
  c.font = fontSpec;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.direction = 'rtl';

  const centerX = totalW / 2;
  const startY = pad + lineHeight / 2;

  lines.forEach((l, i) => {
    const y = startY + i * lineHeight;
    if (shadowBlur > 0) {
      c.save();
      c.shadowColor = shadowColor;
      c.shadowBlur = shadowBlur;
      c.fillStyle = color;
      c.fillText(l, centerX, y);
      c.restore();
    }
    if (strokeWidth > 0) {
      c.save();
      c.strokeStyle = strokeColor;
      c.lineWidth = strokeWidth;
      c.lineJoin = 'round';
      c.strokeText(l, centerX, y);
      c.restore();
    }
    c.fillStyle = color;
    c.fillText(l, centerX, y);
  });

  return out;
}
