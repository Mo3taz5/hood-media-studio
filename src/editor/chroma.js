// Instant Client-Side Chroma Key & Color Background Removal Engine
// 0ms Pure Canvas 2D ImageData processing for Green Screen, White Studio, Black, and Custom Hex Keys.

export function parseHexColor(hex) {
  if (!hex || typeof hex !== 'string') return { r: 0, g: 255, b: 0 };
  let c = hex.trim().replace(/^#/, '');
  if (c.length === 3) {
    c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  }
  const num = parseInt(c, 16);
  if (isNaN(num)) return { r: 0, g: 255, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

/**
 * Instant chroma keying and solid background removal.
 * @param {ImageData} imageData Canvas ImageData object
 * @param {Object} options Configuration
 * @param {'green'|'white'|'black'|'custom'} options.mode Chroma key mode
 * @param {string} options.color Target color hex for custom mode (default #00ff00)
 * @param {number} options.tolerance Threshold sensitivity 0..100 (default 30)
 * @param {number} options.smoothness Edge feather falloff 0..100 (default 10)
 * @param {boolean} options.spillSuppression Clamp spilled green/color on character edges
 * @returns {ImageData} The keyed ImageData
 */
export function removeChromaBackground(imageData, {
  mode = 'green',
  color = '#00ff00',
  tolerance = 30,
  smoothness = 10,
  spillSuppression = true
} = {}) {
  if (!imageData || !imageData.data) return imageData;

  const data = imageData.data;
  const len = data.length;
  const tol = Math.max(1, Math.min(100, Number(tolerance) || 30));
  const smooth = Math.max(0, Math.min(100, Number(smoothness) || 10));

  if (mode === 'green') {
    // Professional green-screen keying using green dominance delta: G - max(R, B)
    const thresh = tol * 0.9; // 0.9 to 90 range
    const ramp = Math.max(1, smooth * 0.8);

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxRB = Math.max(r, b);
      const delta = g - maxRB;

      if (delta > thresh) {
        if (delta >= thresh + ramp) {
          // Fully background
          data[i + 3] = 0;
        } else {
          // Smooth falloff
          const factor = (thresh + ramp - delta) / ramp;
          data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
        }
      }

      // Spill suppression: Despill greenish tint on edge hair/clothing
      if (spillSuppression && g > maxRB) {
        data[i + 1] = maxRB;
      }
    }
  } else if (mode === 'white') {
    // High luminance, low saturation keying for studio white backgrounds
    const lumaThresh = 255 - (tol * 1.5);
    const maxChroma = 20 + (tol * 0.4);
    const ramp = Math.max(1, smooth * 1.2);

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      if (luma >= lumaThresh && chroma <= maxChroma) {
        const excess = luma - lumaThresh;
        if (excess >= ramp) {
          data[i + 3] = 0;
        } else {
          const factor = 1 - (excess / ramp);
          data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
        }
      }
    }
  } else if (mode === 'black') {
    // Low luminance keying for dark studio/black backgrounds
    const lumaThresh = tol * 1.4;
    const maxChroma = 20 + (tol * 0.4);
    const ramp = Math.max(1, smooth * 1.2);

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      if (luma <= lumaThresh && chroma <= maxChroma) {
        const deficit = lumaThresh - luma;
        if (deficit >= ramp) {
          data[i + 3] = 0;
        } else {
          const factor = 1 - (deficit / ramp);
          data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
        }
      }
    }
  } else {
    // Custom color Euclidean RGB distance keying
    const target = parseHexColor(color);
    const maxDist = 441.67; // sqrt(3 * 255^2)
    const distThresh = (tol / 100) * (maxDist * 0.45);
    const ramp = Math.max(1, (smooth / 100) * (maxDist * 0.25));

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const dr = r - target.r;
      const dg = g - target.g;
      const db = b - target.b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);

      if (dist <= distThresh) {
        data[i + 3] = 0;
      } else if (dist <= distThresh + ramp) {
        const factor = (dist - distThresh) / ramp;
        data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
      }
    }
  }

  return imageData;
}
