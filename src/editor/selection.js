// Photoshop-Grade Selection Engine for Hood Media Studio
// Pure client-side raster selection routines: Marquee, Lasso, Magic Wand, Boolean ops, Feathering & Contour tracing.

export function createSelectionMask(w, h) {
  return new Uint8Array(w * h);
}

// 1. Rectangular Marquee Rasterizer
export function rasterizeRect(w, h, box, argY0, argX1, argY1) {
  const mask = new Uint8Array(w * h);
  let minX, maxX, minY, maxY;
  if (box && typeof box === 'object') {
    minX = Math.max(0, Math.min(w - 1, Math.floor(Math.min(box.x0, box.x1))));
    maxX = Math.max(0, Math.min(w - 1, Math.ceil(Math.max(box.x0, box.x1))));
    minY = Math.max(0, Math.min(h - 1, Math.floor(Math.min(box.y0, box.y1))));
    maxY = Math.max(0, Math.min(h - 1, Math.ceil(Math.max(box.y0, box.y1))));
  } else {
    const x0 = Number(box) || 0, y0 = Number(argY0) || 0;
    const x1 = Number(argX1) || 0, y1 = Number(argY1) || 0;
    minX = Math.max(0, Math.min(w - 1, Math.floor(Math.min(x0, x1))));
    maxX = Math.max(0, Math.min(w - 1, Math.ceil(Math.max(x0, x1))));
    minY = Math.max(0, Math.min(h - 1, Math.floor(Math.min(y0, y1))));
    maxY = Math.max(0, Math.min(h - 1, Math.ceil(Math.max(y0, y1))));
  }

  for (let y = minY; y <= maxY; y++) {
    const rowOffset = y * w;
    for (let x = minX; x <= maxX; x++) {
      mask[rowOffset + x] = 255;
    }
  }
  return mask;
}

// 2. Elliptical Marquee Rasterizer
export function rasterizeEllipse(w, h, box, argY0, argX1, argY1) {
  const mask = new Uint8Array(w * h);
  let minX, maxX, minY, maxY;
  if (box && typeof box === 'object') {
    minX = Math.min(box.x0, box.x1); maxX = Math.max(box.x0, box.x1);
    minY = Math.min(box.y0, box.y1); maxY = Math.max(box.y0, box.y1);
  } else {
    const x0 = Number(box) || 0, y0 = Number(argY0) || 0;
    const x1 = Number(argX1) || 0, y1 = Number(argY1) || 0;
    minX = Math.min(x0, x1); maxX = Math.max(x0, x1);
    minY = Math.min(y0, y1); maxY = Math.max(y0, y1);
  }
  const rx = (maxX - minX) / 2;
  const ry = (maxY - minY) / 2;
  if (rx <= 0 || ry <= 0) return mask;

  const cx = minX + rx;
  const cy = minY + ry;
  const rx2 = rx * rx;
  const ry2 = ry * ry;

  const startY = Math.max(0, Math.floor(minY));
  const endY = Math.min(h - 1, Math.ceil(maxY));
  const startX = Math.max(0, Math.floor(minX));
  const endX = Math.min(w - 1, Math.ceil(maxX));

  for (let y = startY; y <= endY; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const rowOffset = y * w;
    for (let x = startX; x <= endX; x++) {
      const dx = x - cx;
      if ((dx * dx) / rx2 + dy2 / ry2 <= 1.0) {
        mask[rowOffset + x] = 255;
      }
    }
  }
  return mask;
}

// 3. Polygon / Lasso Rasterizer (Ray Casting scanline)
export function rasterizePolygon(w, h, points) {
  const mask = new Uint8Array(w * h);
  if (!points || points.length < 3) return mask;

  let minX = w - 1, maxX = 0, minY = h - 1, maxY = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const startY = Math.max(0, Math.floor(minY));
  const endY = Math.min(h - 1, Math.ceil(maxY));
  const n = points.length;

  for (let y = startY; y <= endY; y++) {
    // Collect intersection x coordinates for scanline y
    const nodeX = [];
    const scanY = y + 0.5;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const pi = points[i];
      const pj = points[j];
      if ((pi.y < scanY && pj.y >= scanY) || (pj.y < scanY && pi.y >= scanY)) {
        const x = pi.x + ((scanY - pi.y) / (pj.y - pi.y)) * (pj.x - pi.x);
        nodeX.push(x);
      }
    }

    if (!nodeX.length) continue;
    nodeX.sort((a, b) => a - b);

    const rowOffset = y * w;
    for (let i = 0; i < nodeX.length; i += 2) {
      if (i + 1 >= nodeX.length) break;
      const x0 = Math.max(0, Math.ceil(nodeX[i]));
      const x1 = Math.min(w - 1, Math.floor(nodeX[i + 1]));
      for (let x = x0; x <= x1; x++) {
        mask[rowOffset + x] = 255;
      }
    }
  }
  return mask;
}

// 4. Photoshop Magic Wand Tool (BFS Flood Fill or Global Color Similarity)
export function magicWandFill(imageData, startX, startY, options = {}, argContig) {
  const { width: w, height: h, data } = imageData;
  const mask = new Uint8Array(w * h);
  const opts = typeof options === 'number'
    ? { tolerance: options, contiguous: argContig !== false }
    : (options || {});
  const tolerance = Math.max(0, Math.min(100, opts.tolerance ?? 32));
  const contiguous = opts.contiguous !== false;

  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return mask;

  const targetIdx = (sy * w + sx) * 4;
  const tr = data[targetIdx];
  const tg = data[targetIdx + 1];
  const tb = data[targetIdx + 2];
  const ta = data[targetIdx + 3];

  // Tolerance scaled from 0-100 to max RGB Euclidean distance (sqrt(255^2 * 3) ~ 441.67)
  const maxDist = tolerance * 4.4167;
  const maxDistSq = maxDist * maxDist;

  const matchPixel = (idx) => {
    const dr = data[idx] - tr;
    const dg = data[idx + 1] - tg;
    const db = data[idx + 2] - tb;
    const da = data[idx + 3] - ta;
    return (dr * dr + dg * dg + db * db + da * da * 0.5) <= maxDistSq;
  };

  if (!contiguous) {
    // Global color range selection
    for (let y = 0; y < h; y++) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x++) {
        const idx = (rowOffset + x) * 4;
        if (matchPixel(idx)) {
          mask[rowOffset + x] = 255;
        }
      }
    }
    return mask;
  }

  // Contiguous BFS scanline flood fill
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;

  const startCoord = sy * w + sx;
  queue[tail++] = startCoord;
  visited[startCoord] = 1;
  mask[startCoord] = 255;

  const dx = [-1, 1, 0, 0];
  const dy = [0, 0, -1, 1];

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = Math.floor(curr / w);

    for (let d = 0; d < 4; d++) {
      const nx = cx + dx[d];
      const ny = cy + dy[d];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
        const ncoord = ny * w + nx;
        if (!visited[ncoord]) {
          visited[ncoord] = 1;
          const nidx = ncoord * 4;
          if (matchPixel(nidx)) {
            mask[ncoord] = 255;
            queue[tail++] = ncoord;
          }
        }
      }
    }
  }

  return mask;
}

// 5. Boolean Selection Combinator (New, Add, Subtract, Intersect)
export function combineMasks(target, incoming, mode = 'new') {
  const len = target.length;
  if (!incoming || incoming.length !== len) return target;

  switch (mode) {
    case 'add':
      for (let i = 0; i < len; i++) {
        if (incoming[i]) target[i] = 255;
      }
      break;
    case 'subtract':
      for (let i = 0; i < len; i++) {
        if (incoming[i]) target[i] = 0;
      }
      break;
    case 'intersect':
      for (let i = 0; i < len; i++) {
        target[i] = (target[i] && incoming[i]) ? 255 : 0;
      }
      break;
    case 'new':
    default:
      target.set(incoming);
      break;
  }
  return target;
}

// 6. Invert Selection Mask
export function invertMask(mask) {
  for (let i = 0; i < mask.length; i++) {
    mask[i] = mask[i] ? 0 : 255;
  }
  return mask;
}

// 7. Calculate Bounding Box of Mask
export function getMaskBounds(mask, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[rowOffset + x] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// 8. Edge Feathering / Separable Alpha Blur
export function featherMask(mask, w, h, radius = 2) {
  if (radius <= 0) return mask;
  const rad = Math.min(20, Math.floor(radius));
  const temp = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  const kernelSize = rad * 2 + 1;

  // Horizontal blur pass
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    let sum = 0;
    for (let x = -rad; x <= rad; x++) {
      const cx = Math.max(0, Math.min(w - 1, x));
      sum += mask[rowOffset + cx];
    }
    for (let x = 0; x < w; x++) {
      temp[rowOffset + x] = Math.round(sum / kernelSize);
      const removeX = Math.max(0, Math.min(w - 1, x - rad));
      const addX = Math.max(0, Math.min(w - 1, x + rad + 1));
      sum += mask[rowOffset + addX] - mask[rowOffset + removeX];
    }
  }

  // Vertical blur pass
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -rad; y <= rad; y++) {
      const cy = Math.max(0, Math.min(h - 1, y));
      sum += temp[cy * w + x];
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = Math.round(sum / kernelSize);
      const removeY = Math.max(0, Math.min(h - 1, y - rad));
      const addY = Math.max(0, Math.min(h - 1, y + rad + 1));
      sum += temp[addY * w + x] - temp[removeY * w + x];
    }
  }

  return out;
}

// 9. Extract Boundary Edges for 60 FPS Marching Ants Rendering
// Returns array of line segments: [{ x0, y0, x1, y1 }, ...]
export function extractBoundarySegments(mask, w, h, maxSegments = 6000) {
  const segments = [];
  if (!mask || !mask.length) return segments;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[rowOffset + x] > 12) {
        // Check top edge
        if (y === 0 || mask[(y - 1) * w + x] <= 12) {
          segments.push({ x0: x, y0: y, x1: x + 1, y1: y });
        }
        // Check bottom edge
        if (y === h - 1 || mask[(y + 1) * w + x] <= 12) {
          segments.push({ x0: x, y0: y + 1, x1: x + 1, y1: y + 1 });
        }
        // Check left edge
        if (x === 0 || mask[rowOffset + x - 1] <= 12) {
          segments.push({ x0: x, y0: y, x1: x, y1: y + 1 });
        }
        // Check right edge
        if (x === w - 1 || mask[rowOffset + x + 1] <= 12) {
          segments.push({ x0: x + 1, y0: y, x1: x + 1, y1: y + 1 });
        }
        if (segments.length >= maxSegments) return segments;
      }
    }
  }
  return segments;
}

// 10. Expand Selection (Dilation)
export function expandMask(mask, w, h, pixels = 1) {
  if (!mask || !mask.length) return createSelectionMask(w, h);
  const px = Math.min(50, Math.max(0, Math.round(pixels)));
  if (px <= 0) return new Uint8Array(mask);

  const out = new Uint8Array(mask);
  const pxSq = px * px + 0.25;
  const offsets = [];
  for (let dy = -px; dy <= px; dy++) {
    for (let dx = -px; dx <= px; dx++) {
      if (dx * dx + dy * dy <= pxSq) {
        offsets.push({ dx, dy });
      }
    }
  }

  // Iterate over boundary pixels of the foreground mask
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[rowOffset + x] > 128) {
        const isBoundary = (
          x === 0 || mask[rowOffset + x - 1] <= 128 ||
          x === w - 1 || mask[rowOffset + x + 1] <= 128 ||
          y === 0 || mask[(y - 1) * w + x] <= 128 ||
          y === h - 1 || mask[(y + 1) * w + x] <= 128
        );
        if (isBoundary) {
          for (let i = 0; i < offsets.length; i++) {
            const nx = x + offsets[i].dx;
            const ny = y + offsets[i].dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
              out[ny * w + nx] = 255;
            }
          }
        }
      }
    }
  }
  return out;
}

// 11. Contract Selection (Erosion)
export function contractMask(mask, w, h, pixels = 1) {
  if (!mask || !mask.length) return createSelectionMask(w, h);
  const px = Math.min(50, Math.max(0, Math.round(pixels)));
  if (px <= 0) return new Uint8Array(mask);

  const out = new Uint8Array(mask);
  const pxSq = px * px + 0.25;
  const offsets = [];
  for (let dy = -px; dy <= px; dy++) {
    for (let dx = -px; dx <= px; dx++) {
      if (dx * dx + dy * dy <= pxSq) {
        offsets.push({ dx, dy });
      }
    }
  }

  // Iterate over unselected boundary pixels that border selected pixels
  for (let y = 0; y < h; y++) {
    const rowOffset = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[rowOffset + x] <= 128) {
        const bordersForeground = (
          (x > 0 && mask[rowOffset + x - 1] > 128) ||
          (x < w - 1 && mask[rowOffset + x + 1] > 128) ||
          (y > 0 && mask[(y - 1) * w + x] > 128) ||
          (y < h - 1 && mask[(y + 1) * w + x] > 128)
        );
        if (bordersForeground) {
          for (let i = 0; i < offsets.length; i++) {
            const nx = x + offsets[i].dx;
            const ny = y + offsets[i].dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
              out[ny * w + nx] = 0;
            }
          }
        }
      }
    }
  }
  return out;
}

// 12. Smooth Selection (Contour Smoothing & Noise Removal via Thresholded Blur)
export function smoothMask(mask, w, h, radius = 2) {
  if (!mask || !mask.length) return createSelectionMask(w, h);
  const rad = Math.min(20, Math.max(1, Math.round(radius)));
  const blurred = featherMask(mask, w, h, rad);
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    out[i] = blurred[i] >= 128 ? 255 : 0;
  }
  return out;
}

// 13. Fill Internal Holes in Mask (Boundary Seeded Flood Fill)
export function fillMaskHoles(mask, w, h) {
  if (!mask || !mask.length) return createSelectionMask(w, h);
  const size = w * h;
  const visited = new Uint8Array(size);
  const queue = new Int32Array(size);
  let head = 0, tail = 0;

  // Seed with all border pixels that are unselected (background)
  for (let x = 0; x < w; x++) {
    const topIdx = x;
    if (mask[topIdx] <= 128 && !visited[topIdx]) {
      visited[topIdx] = 1;
      queue[tail++] = topIdx;
    }
    const btmIdx = (h - 1) * w + x;
    if (mask[btmIdx] <= 128 && !visited[btmIdx]) {
      visited[btmIdx] = 1;
      queue[tail++] = btmIdx;
    }
  }

  for (let y = 0; y < h; y++) {
    const leftIdx = y * w;
    if (mask[leftIdx] <= 128 && !visited[leftIdx]) {
      visited[leftIdx] = 1;
      queue[tail++] = leftIdx;
    }
    const rightIdx = y * w + (w - 1);
    if (mask[rightIdx] <= 128 && !visited[rightIdx]) {
      visited[rightIdx] = 1;
      queue[tail++] = rightIdx;
    }
  }

  // 4-way flood fill outward from boundary background
  while (head < tail) {
    const idx = queue[head++];
    const cx = idx % w;
    const cy = (idx / w) | 0;

    // Left
    if (cx > 0) {
      const nIdx = idx - 1;
      if (!visited[nIdx] && mask[nIdx] <= 128) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
    // Right
    if (cx < w - 1) {
      const nIdx = idx + 1;
      if (!visited[nIdx] && mask[nIdx] <= 128) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
    // Up
    if (cy > 0) {
      const nIdx = idx - w;
      if (!visited[nIdx] && mask[nIdx] <= 128) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
    // Down
    if (cy < h - 1) {
      const nIdx = idx + w;
      if (!visited[nIdx] && mask[nIdx] <= 128) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  // Any pixel that is <= 128 but was NOT reached from outside boundary is an internal hole!
  const out = new Uint8Array(mask);
  for (let i = 0; i < size; i++) {
    if (out[i] <= 128 && visited[i] === 0) {
      out[i] = 255;
    }
  }
  return out;
}

