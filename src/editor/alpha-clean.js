// Alpha Channel Cleanup, Halo Elimination & Defringe Pipeline
// Provides Photoshop-grade edge decontamination (choke, defringe color replacement, and alpha feathering).

/**
 * Cleans alpha edges on cutouts to eliminate white/gray fringing and background color bleed.
 * @param {ImageData} imageData Canvas ImageData (mutated in-place and returned)
 * @param {Object} options Configuration
 * @param {number} options.choke Number of pixels to erode alpha boundary (0..5, default 1)
 * @param {boolean} options.defringe Replace semi-transparent edge RGB with nearest opaque interior color (default true)
 * @param {number} options.feather Alpha edge smoothing radius (0..5, default 1)
 * @param {number} options.opaqueThreshold Alpha value considered solid interior (default 240)
 * @returns {ImageData}
 */
export function cleanAlphaEdges(imageData, {
  choke = 1,
  defringe = true,
  feather = 1,
  opaqueThreshold = 240
} = {}) {
  if (!imageData || !imageData.data || !imageData.width || !imageData.height) {
    return imageData;
  }

  const { width: w, height: h, data } = imageData;
  const size = w * h;

  // 1. Choke (Alpha erosion)
  const chokePx = Math.max(0, Math.min(5, Math.round(choke)));
  if (chokePx > 0) {
    const alphaCopy = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      alphaCopy[i] = data[i * 4 + 3];
    }

    const radSq = chokePx * chokePx + 0.25;
    const offsets = [];
    for (let dy = -chokePx; dy <= chokePx; dy++) {
      for (let dx = -chokePx; dx <= chokePx; dx++) {
        if (dx * dx + dy * dy <= radSq) {
          offsets.push({ dx, dy });
        }
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (alphaCopy[idx] > 0) {
          // Check if near transparent pixel (alpha <= 10)
          let nearTransparent = false;
          for (let k = 0; k < offsets.length; k++) {
            const nx = x + offsets[k].dx;
            const ny = y + offsets[k].dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
              if (alphaCopy[ny * w + nx] <= 10) {
                nearTransparent = true;
                break;
              }
            } else {
              // Outside canvas border is transparent
              nearTransparent = true;
              break;
            }
          }

          if (nearTransparent) {
            data[idx * 4 + 3] = 0;
          }
        }
      }
    }
  }

  // 2. Defringe / Color Decontamination
  if (defringe) {
    const searchRad = 3;
    const searchOffsets = [];
    for (let dy = -searchRad; dy <= searchRad; dy++) {
      for (let dx = -searchRad; dx <= searchRad; dx++) {
        const dSq = dx * dx + dy * dy;
        if (dSq > 0 && dSq <= searchRad * searchRad) {
          searchOffsets.push({ dx, dy, dSq });
        }
      }
    }
    searchOffsets.sort((a, b) => a.dSq - b.dSq);

    // Snapshot current colors to prevent cascading pollution
    const rgbCopy = new Uint8ClampedArray(size * 3);
    for (let i = 0; i < size; i++) {
      rgbCopy[i * 3] = data[i * 4];
      rgbCopy[i * 3 + 1] = data[i * 4 + 1];
      rgbCopy[i * 3 + 2] = data[i * 4 + 2];
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pIdx = (y * w + x) * 4;
        const a = data[pIdx + 3];

        // Semi-transparent edge pixel that has color bleed
        if (a > 0 && a < opaqueThreshold) {
          for (let k = 0; k < searchOffsets.length; k++) {
            const nx = x + searchOffsets[k].dx;
            const ny = y + searchOffsets[k].dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
              const nIdx = (ny * w + nx) * 4;
              if (data[nIdx + 3] >= opaqueThreshold) {
                // Found nearest solid interior pixel: copy its true color
                const copyIdx = (ny * w + nx) * 3;
                data[pIdx] = rgbCopy[copyIdx];
                data[pIdx + 1] = rgbCopy[copyIdx + 1];
                data[pIdx + 2] = rgbCopy[copyIdx + 2];
                break;
              }
            }
          }
        }
      }
    }
  }

  // 3. Alpha Feathering (Smooth anti-aliased edge)
  const featherPx = Math.max(0, Math.min(5, Math.round(feather)));
  if (featherPx > 0) {
    const tempA = new Uint8Array(size);
    const kSize = featherPx * 2 + 1;

    // Horizontal pass
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -featherPx; x <= featherPx; x++) {
        const cx = Math.max(0, Math.min(w - 1, x));
        sum += data[(y * w + cx) * 4 + 3];
      }
      for (let x = 0; x < w; x++) {
        tempA[y * w + x] = Math.round(sum / kSize);
        const remX = Math.max(0, Math.min(w - 1, x - featherPx));
        const addX = Math.max(0, Math.min(w - 1, x + featherPx + 1));
        sum += data[(y * w + addX) * 4 + 3] - data[(y * w + remX) * 4 + 3];
      }
    }

    // Vertical pass
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -featherPx; y <= featherPx; y++) {
        const cy = Math.max(0, Math.min(h - 1, y));
        sum += tempA[cy * w + x];
      }
      for (let y = 0; y < h; y++) {
        const val = Math.round(sum / kSize);
        data[(y * w + x) * 4 + 3] = val;
        const remY = Math.max(0, Math.min(h - 1, y - featherPx));
        const addY = Math.max(0, Math.min(h - 1, y + featherPx + 1));
        sum += tempA[addY * w + x] - tempA[remY * w + x];
      }
    }
  }

  return imageData;
}
