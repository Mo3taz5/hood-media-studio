// Pure client-side Telea inpainting algorithm for photo object / watermark removal.
// Reference: Alexandru Telea, "An Image Inpainting Technique Based on the Fast Marching Method" (2004).

export function inpaintTelea(imageData, maskData, radius = 5) {
  const { width, height, data } = imageData;
  const mask = maskData.data; // assume alpha or red channel > 128 means inpaint
  const total = width * height;

  // 0: KNOWN, 1: BAND (boundary), 2: INSIDE (needs inpainting)
  const flag = new Uint8Array(total);
  const T = new Float32Array(total);
  T.fill(1e6);

  // Initialize status
  let insideCount = 0;
  for (let i = 0; i < total; i++) {
    // Check if mask has pixel marked (either red channel > 128 or alpha > 128)
    const isMasked = mask[i * 4] > 128 || mask[i * 4 + 3] > 128;
    if (isMasked) {
      flag[i] = 2; // INSIDE
      insideCount++;
    } else {
      flag[i] = 0; // KNOWN
      T[i] = 0;
    }
  }

  if (insideCount === 0 || insideCount === total) {
    return imageData; // Nothing to inpaint or everything masked
  }

  // Find narrow band of pixels on the boundary
  const band = [];
  const dx = [-1, 1, 0, 0];
  const dy = [0, 0, -1, 1];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (flag[idx] === 2) {
        let isBoundary = false;
        for (let k = 0; k < 4; k++) {
          const nx = x + dx[k], ny = y + dy[k];
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const nidx = ny * width + nx;
            if (flag[nidx] === 0) {
              isBoundary = true;
              break;
            }
          }
        }
        if (isBoundary) {
          flag[idx] = 1; // BAND
          T[idx] = 0;
          band.push(idx);
        }
      }
    }
  }

  // Inpaint priority queue processing (Fast Marching approximation)
  // Process boundary pixels from outside inwards
  const r2 = radius * radius;

  while (band.length > 0) {
    // Pick pixel with smallest T
    let minIdx = 0;
    for (let i = 1; i < band.length; i++) {
      if (T[band[i]] < T[band[minIdx]]) minIdx = i;
    }
    const cur = band[minIdx];
    band[minIdx] = band[band.length - 1];
    band.pop();

    flag[cur] = 0; // marked as known

    const cx = cur % width;
    const cy = Math.floor(cur / width);

    // Compute pixel color from known neighbors in radius
    let rSum = 0, gSum = 0, bSum = 0, wSum = 0;

    const y0 = Math.max(0, cy - radius);
    const y1 = Math.min(height - 1, cy + radius);
    const x0 = Math.max(0, cx - radius);
    const x1 = Math.min(width - 1, cx + radius);

    for (let ny = y0; ny <= y1; ny++) {
      for (let nx = x0; nx <= x1; nx++) {
        const nidx = ny * width + nx;
        if (flag[nidx] === 0) {
          const distSq = (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy);
          if (distSq <= r2 && distSq > 0) {
            const dist = Math.sqrt(distSq);
            // Telea weighting: distance + directional gradient weight
            const w = 1 / (dist * (1 + Math.abs(T[nidx] - T[cur])));
            const pxIdx = nidx * 4;
            rSum += data[pxIdx] * w;
            gSum += data[pxIdx + 1] * w;
            bSum += data[pxIdx + 2] * w;
            wSum += w;
          }
        }
      }
    }

    if (wSum > 0) {
      const curPx = cur * 4;
      data[curPx] = Math.round(rSum / wSum);
      data[curPx + 1] = Math.round(gSum / wSum);
      data[curPx + 2] = Math.round(bSum / wSum);
      data[curPx + 3] = 255;
    }

    // Add unvisited inside neighbors to band
    for (let k = 0; k < 4; k++) {
      const nx = cx + dx[k], ny = cy + dy[k];
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nidx = ny * width + nx;
        if (flag[nidx] === 2) {
          flag[nidx] = 1;
          T[nidx] = T[cur] + 1;
          band.push(nidx);
        }
      }
    }
  }

  return imageData;
}
