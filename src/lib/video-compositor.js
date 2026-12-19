// EffectCraft Video Compositor: Layer stacking, Transform & PiP positioning, Blend Modes, and Chroma Keying

export const PRESET_TRANSFORMS = {
  fullscreen: { layout: 'fullscreen', scale: 1.0, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  fit: { layout: 'fit', scale: 1.0, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  cover: { layout: 'cover', scale: 1.0, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  center: { layout: 'center', scale: 0.5, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'pip-br': { layout: 'pip-br', scale: 0.35, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'pip-tr': { layout: 'pip-tr', scale: 0.35, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'pip-tl': { layout: 'pip-tl', scale: 0.35, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'pip-bl': { layout: 'pip-bl', scale: 0.35, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'split-left': { layout: 'split-left', scale: 1.0, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'split-right': { layout: 'split-right', scale: 1.0, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'pip-top-center': { layout: 'pip-top-center', scale: 0.35, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' },
  'pip-bottom-center': { layout: 'pip-bottom-center', scale: 0.35, x: 0, y: 0, opacity: 1.0, blendMode: 'source-over' }
};

export function getPresetTransform(name) {
  const p = PRESET_TRANSFORMS[name] || PRESET_TRANSFORMS.fit;
  return {
    ...p,
    scaleX: p.scaleX ?? p.scale ?? 1.0,
    scaleY: p.scaleY ?? p.scale ?? 1.0
  };
}

export function sortVideoClipsByLayer(clips = [], trackOrder = null) {
  const getLayerNum = id => {
    const m = String(id).match(/\d+/);
    return m ? parseInt(m[0], 10) : 1;
  };

  return [...clips].sort((a, b) => {
    if (Array.isArray(trackOrder)) {
      const idxA = trackOrder.indexOf(a.trackId);
      const idxB = trackOrder.indexOf(b.trackId);
      if (idxA !== -1 && idxB !== -1 && idxA !== idxB) {
        return idxB - idxA;
      }
    }

    const numA = getLayerNum(a.trackId);
    const numB = getLayerNum(b.trackId);
    if (numA !== numB) return numA - numB;
    return 0;
  });
}

export function computeClipPlacement(clip, canvasW, canvasH, vidW = 1920, vidH = 1080, options = {}) {
  const tf = clip?.transform || {};
  const isV1 = clip?.trackId === 'v1';
  const hasBaseBounds = Boolean(options?.baseBounds && options.baseBounds.width > 0 && options.baseBounds.height > 0);
  const isSpecialLayout = typeof tf.layout === 'string' && (tf.layout.startsWith('pip-') || tf.layout.startsWith('split-'));
  const shouldUseBaseBounds = hasBaseBounds && (isV1 || tf.useBaseBounds || tf.layout === 'canvas-bounds' || tf.layout === 'custom') && !isSpecialLayout;

  const layout = tf.layout || (clip?.trackId === 'v2' ? 'pip-br' : (shouldUseBaseBounds ? 'canvas-bounds' : 'fit'));
  const scale = Number(tf.scale) || 1.0;
  const scaleX = Number(tf.scaleX !== undefined ? tf.scaleX : (tf.scale ?? 1.0)) || 1.0;
  const scaleY = Number(tf.scaleY !== undefined ? tf.scaleY : (tf.scale ?? 1.0)) || 1.0;
  const offsetX = Number(tf.x) || 0;
  const offsetY = Number(tf.y) || 0;
  const aspect = vidW && vidH ? vidW / vidH : 16 / 9;
  const rotation = Number(tf.rot || tf.rotation || 0);

  let baseW = canvasW;
  let baseH = canvasH;
  let baseX = 0;
  let baseY = 0;

  if (shouldUseBaseBounds) {
    baseW = options.baseBounds.width * scaleX;
    baseH = options.baseBounds.height * scaleY;
    baseX = options.baseBounds.x - (scaleX !== 1.0 ? (baseW - options.baseBounds.width) / 2 : 0);
    baseY = options.baseBounds.y - (scaleY !== 1.0 ? (baseH - options.baseBounds.height) / 2 : 0);
  } else if (layout === 'fullscreen') {
    baseW = canvasW * scaleX;
    baseH = canvasH * scaleY;
    baseX = (canvasW - baseW) / 2;
    baseY = (canvasH - baseH) / 2;
  } else if (layout === 'cover') {
    const scaleFactor = Math.max(canvasW / vidW, canvasH / vidH);
    baseW = vidW * scaleFactor * scaleX;
    baseH = vidH * scaleFactor * scaleY;
    baseX = (canvasW - baseW) / 2;
    baseY = (canvasH - baseH) / 2;
  } else if (layout === 'fit') {
    const scaleFactor = Math.min(canvasW / vidW, canvasH / vidH);
    baseW = vidW * scaleFactor * scaleX;
    baseH = vidH * scaleFactor * scaleY;
    baseX = (canvasW - baseW) / 2;
    baseY = (canvasH - baseH) / 2;
  } else if (layout === 'center') {
    baseW = canvasW * scaleX;
    baseH = (canvasW / aspect) * scaleY;
    baseX = (canvasW - baseW) / 2;
    baseY = (canvasH - baseH) / 2;
  } else if (layout === 'split-left') {
    baseW = (canvasW / 2) * scaleX;
    baseH = canvasH * scaleY;
    baseX = 0;
    baseY = (canvasH - baseH) / 2;
  } else if (layout === 'split-right') {
    baseW = (canvasW / 2) * scaleX;
    baseH = canvasH * scaleY;
    baseX = canvasW / 2;
    baseY = (canvasH - baseH) / 2;
  } else if (layout.startsWith('pip-')) {
    const padding = Math.round(canvasW * 0.04);
    baseW = canvasW * scaleX;
    baseH = (canvasW / aspect) * scaleY;

    if (layout === 'pip-br') {
      baseX = canvasW - baseW - padding;
      baseY = canvasH - baseH - padding;
    } else if (layout === 'pip-tr') {
      baseX = canvasW - baseW - padding;
      baseY = padding;
    } else if (layout === 'pip-tl') {
      baseX = padding;
      baseY = padding;
    } else if (layout === 'pip-bl') {
      baseX = padding;
      baseY = canvasH - baseH - padding;
    } else if (layout === 'pip-top-center') {
      baseX = (canvasW - baseW) / 2;
      baseY = padding;
    } else if (layout === 'pip-bottom-center') {
      baseX = (canvasW - baseW) / 2;
      baseY = canvasH - baseH - padding;
    }
  }

  return {
    x: Math.round(baseX + offsetX),
    y: Math.round(baseY + offsetY),
    width: Math.round(baseW),
    height: Math.round(baseH),
    rotation
  };
}

function parseHexColor(hex) {
  let clean = String(hex || '#00ff00').trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const val = parseInt(clean, 16);
  if (isNaN(val)) return { r: 0, g: 255, b: 0 };
  return {
    r: (val >> 16) & 255,
    g: (val >> 8) & 255,
    b: val & 255
  };
}

export function applyVideoChromaKey(videoElement, width, height, { tolerance = 0.25, chromaColor = '#00ff00', offscreenCanvas = null } = {}) {
  const oc = offscreenCanvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
  if (!oc) return videoElement;

  oc.width = width;
  oc.height = height;
  const octx = oc.getContext('2d', { willReadFrequently: true });
  octx.drawImage(videoElement, 0, 0, width, height);

  const imgData = octx.getImageData(0, 0, width, height);
  const d = imgData.data;
  const tolVal = Math.round(tolerance * 120);

  const target = parseHexColor(chromaColor);
  const isGreenChroma = target.g > target.r && target.g > target.b;
  const isBlueChroma = target.b > target.r && target.b > target.g;
  const isRedChroma = target.r > target.g && target.r > target.b;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    if (isGreenChroma) {
      const maxRB = Math.max(r, b);
      const diff = g - maxRB;
      if (diff > tolVal && g > 65) {
        const alphaFactor = Math.max(0, 1 - (diff - tolVal) / 40);
        d[i + 3] = Math.round(d[i + 3] * alphaFactor);
        if (d[i + 3] > 0) d[i + 1] = maxRB; // green spill suppression
      }
    } else if (isBlueChroma) {
      const maxRG = Math.max(r, g);
      const diff = b - maxRG;
      if (diff > tolVal && b > 65) {
        const alphaFactor = Math.max(0, 1 - (diff - tolVal) / 40);
        d[i + 3] = Math.round(d[i + 3] * alphaFactor);
        if (d[i + 3] > 0) d[i + 2] = maxRG; // blue spill suppression
      }
    } else if (isRedChroma) {
      const maxGB = Math.max(g, b);
      const diff = r - maxGB;
      if (diff > tolVal && r > 65) {
        const alphaFactor = Math.max(0, 1 - (diff - tolVal) / 40);
        d[i + 3] = Math.round(d[i + 3] * alphaFactor);
        if (d[i + 3] > 0) d[i] = maxGB; // red spill suppression
      }
    } else {
      const dist = Math.sqrt(
        (r - target.r) * (r - target.r) +
        (g - target.g) * (g - target.g) +
        (b - target.b) * (b - target.b)
      );
      const threshold = tolerance * 255;
      if (dist < threshold) {
        const ramp = threshold * 0.3 || 1;
        const alphaFactor = Math.max(0, Math.min(1, (dist - (threshold - ramp)) / ramp));
        d[i + 3] = Math.round(d[i + 3] * alphaFactor);
      }
    }
  }

  octx.putImageData(imgData, 0, 0);
  return oc;
}

export function renderVideoClip(ctx, clip, canvasW, canvasH, options = {}) {
  const vid = clip.videoElement;
  if (!vid || !vid.videoWidth || clip.visible === false) return;

  const tf = clip.transform || {};
  const opacity = Math.max(0, Math.min(1, tf.opacity ?? 1.0));
  if (opacity <= 0.001) return;

  const placement = computeClipPlacement(clip, canvasW, canvasH, vid.videoWidth, vid.videoHeight, options);
  if (placement.width <= 0 || placement.height <= 0) return;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = tf.blendMode || 'source-over';

  if (placement.rotation) {
    const cx = placement.x + placement.width / 2;
    const cy = placement.y + placement.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate((placement.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  let renderSource = vid;
  if (tf.chromaKey) {
    renderSource = applyVideoChromaKey(vid, placement.width, placement.height, {
      tolerance: tf.chromaTolerance ?? 0.25,
      chromaColor: tf.chromaColor || '#00ff00',
      offscreenCanvas: options.offscreenCanvas || null
    });
    ctx.drawImage(renderSource, placement.x, placement.y, placement.width, placement.height);
  } else {
    ctx.drawImage(renderSource, placement.x, placement.y, placement.width, placement.height);
  }

  ctx.restore();
}

export function compositeVideoLayers(ctx, canvasW, canvasH, activeVideoClips = [], options = {}, trackOrder = null) {
  const order = trackOrder || options?.trackOrder || null;
  const sortedClips = sortVideoClipsByLayer(activeVideoClips, order);
  for (const clip of sortedClips) {
    renderVideoClip(ctx, clip, canvasW, canvasH, options);
  }
}

