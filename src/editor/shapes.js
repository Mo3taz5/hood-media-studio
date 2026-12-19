// Vector shapes and callout badges for Photo Editor.
import { mk } from './mask.js';

export function createShapeCanvas(type, options = {}) {
  const {
    fill = '#7c6fff',
    stroke = '#ffffff',
    strokeWidth = 6,
    width = 300,
    height = 200,
  } = options;

  const pad = strokeWidth * 2;
  const W = width + pad * 2;
  const H = height + pad * 2;
  const out = mk(W, H);
  const c = out.getContext('2d');

  c.save();
  c.translate(pad, pad);
  c.fillStyle = fill;
  c.strokeStyle = stroke;
  c.lineWidth = strokeWidth;
  c.lineJoin = 'round';
  c.lineCap = 'round';

  if (type === 'arrow') {
    // High-visibility gaming pointer arrow pointing from bottom-left to top-right
    c.beginPath();
    c.moveTo(width * 0.1, height * 0.85);
    c.lineTo(width * 0.55, height * 0.45);
    c.lineTo(width * 0.45, height * 0.25);
    c.lineTo(width * 0.95, height * 0.1);
    c.lineTo(width * 0.8, height * 0.6);
    c.lineTo(width * 0.65, height * 0.5);
    c.lineTo(width * 0.2, height * 0.9);
    c.closePath();
    if (fill) c.fill();
    if (strokeWidth > 0) c.stroke();
  } else if (type === 'callout') {
    // Comic / gaming callout badge with tail
    const r = 24;
    c.beginPath();
    c.moveTo(r, 0);
    c.lineTo(width - r, 0);
    c.arcTo(width, 0, width, r, r);
    c.lineTo(width, height * 0.7 - r);
    c.arcTo(width, height * 0.7, width - r, height * 0.7, r);
    c.lineTo(width * 0.5, height * 0.7);
    c.lineTo(width * 0.35, height);
    c.lineTo(width * 0.3, height * 0.7);
    c.lineTo(r, height * 0.7);
    c.arcTo(0, height * 0.7, 0, height * 0.7 - r, r);
    c.lineTo(0, r);
    c.arcTo(0, 0, r, 0, r);
    c.closePath();
    if (fill) c.fill();
    if (strokeWidth > 0) c.stroke();
  } else if (type === 'rect') {
    const r = 20;
    c.beginPath();
    c.roundRect(0, 0, width, height, r);
    if (fill) c.fill();
    if (strokeWidth > 0) c.stroke();
  } else if (type === 'circle') {
    c.beginPath();
    c.ellipse(width / 2, height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    if (fill) c.fill();
    if (strokeWidth > 0) c.stroke();
  }

  c.restore();
  return out;
}
