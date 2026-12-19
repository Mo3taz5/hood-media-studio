// Pixel helpers for masks produced by the segmentation model (1 = inside the object).
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function cloneCanvas(src) {
  const c = mk(src.width, src.height);
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

// semi-transparent coloured overlay of the mask, for preview
export function tintMask(mask, w, h, rgb) {
  const c = mk(w, h), x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { d[4 * i] = rgb[0]; d[4 * i + 1] = rgb[1]; d[4 * i + 2] = rgb[2]; d[4 * i + 3] = 140; }
  x.putImageData(id, 0, 0);
  return c;
}

function withAlpha(src, mask, keepInside) {
  const w = src.width, h = src.height, c = cloneCanvas(src), x = c.getContext('2d');
  const id = x.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < mask.length; i++) if (!!mask[i] !== keepInside) d[4 * i + 3] = 0;
  x.putImageData(id, 0, 0);
  return c;
}
export const applyKeep = (src, mask) => withAlpha(src, mask, true);     // keep only the object
export const applyRemove = (src, mask) => withAlpha(src, mask, false);  // delete the object

// object cut out into its own tight canvas
export function cropObject(src, mask) {
  const w = src.width, h = src.height;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const kept = applyKeep(src, mask), bw = x1 - x0 + 1, bh = y1 - y0 + 1, c = mk(bw, bh);
  c.getContext('2d').drawImage(kept, x0, y0, bw, bh, 0, 0, bw, bh);
  return { canvas: c, bx: x0, by: y0, bw, bh };
}

// crop transparent borders
export function trimAlpha(src) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[4 * (y * w + x) + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return src;
  const c = mk(x1 - x0 + 1, y1 - y0 + 1);
  c.getContext('2d').drawImage(src, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}
