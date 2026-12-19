// Smart Auto-Enhance engine: dynamic range histogram stretching, auto-contrast, and vibrance boosting.
// Pure client-side execution in Canvas 2D / ImageData.

export function autoEnhance(imageData) {
  const { width, height, data } = imageData;
  const total = width * height;
  if (total === 0) return imageData;

  // 1. Build luminance / channel histograms
  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);

  for (let i = 0; i < total * 4; i += 4) {
    histR[data[i]]++;
    histG[data[i + 1]]++;
    histB[data[i + 2]]++;
  }

  // 2. Compute 1st and 99th percentile cutoff for clipping-resistant stretch
  const lowThreshold = Math.floor(total * 0.01);
  const highThreshold = Math.floor(total * 0.99);

  function getCutoffs(hist) {
    let count = 0, minVal = 0, maxVal = 255;
    for (let i = 0; i < 256; i++) {
      count += hist[i];
      if (count >= lowThreshold) { minVal = i; break; }
    }
    count = 0;
    for (let i = 255; i >= 0; i--) {
      count += hist[i];
      if (count >= (total - highThreshold)) { maxVal = i; break; }
    }
    return [minVal, Math.max(minVal + 1, maxVal)];
  }

  const [minR, maxR] = getCutoffs(histR);
  const [minG, maxG] = getCutoffs(histG);
  const [minB, maxB] = getCutoffs(histB);

  // 3. Apply stretch mapping with slight vibrance boost
  const mapR = new Uint8Array(256);
  const mapG = new Uint8Array(256);
  const mapB = new Uint8Array(256);

  for (let i = 0; i < 256; i++) {
    mapR[i] = Math.max(0, Math.min(255, Math.round(((i - minR) / (maxR - minR)) * 255)));
    mapG[i] = Math.max(0, Math.min(255, Math.round(((i - minG) / (maxG - minG)) * 255)));
    mapB[i] = Math.max(0, Math.min(255, Math.round(((i - minB) / (maxB - minB)) * 255)));
  }

  // Vibrance factor: +20% boost on desaturated colors while preserving already vibrant hues
  const vibrance = 0.22;

  for (let i = 0; i < total * 4; i += 4) {
    let r = mapR[data[i]];
    let g = mapG[data[i + 1]];
    let b = mapB[data[i + 2]];

    // Vibrance computation
    const maxChannel = Math.max(r, g, b);
    const minChannel = Math.min(r, g, b);
    const sat = (maxChannel - minChannel) / (maxChannel || 1);

    if (sat < 0.85) {
      const avg = (r + g + b) / 3;
      const boost = (1 - sat) * vibrance;
      r = Math.max(0, Math.min(255, Math.round(r + (r - avg) * boost)));
      g = Math.max(0, Math.min(255, Math.round(g + (g - avg) * boost)));
      b = Math.max(0, Math.min(255, Math.round(b + (b - avg) * boost)));
    }

    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }

  return imageData;
}
