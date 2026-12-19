/**
 * Hood Media Studio — Canvas & Video Dimensions Engine
 * Pure mathematical dimension calculations, aspect ratio presets,
 * resolution scaling, and layout offset budgeting.
 */

export const DIMENSION_PRESETS = {
  '16:9': {
    id: '16:9',
    labelAr: '16:9 بالعرض (يوتيوب / كمبيوتر / أفقي)',
    labelEn: '16:9 Landscape (YouTube / PC / TV)',
    width: 1920,
    height: 1080,
    aspect: 16 / 9,
    category: 'landscape',
    badge: '16:9',
    resolutions: [
      { label: '4K UHD (3840×2160)', w: 3840, h: 2160 },
      { label: '2K QHD (2560×1440)', w: 2560, h: 1440 },
      { label: '1080p FHD (1920×1080)', w: 1920, h: 1080, default: true },
      { label: '720p HD (1280×720)', w: 1280, h: 720 },
    ],
  },
  '9:16': {
    id: '9:16',
    labelAr: '9:16 بالطول (ريلز / تيك توك / شورتس)',
    labelEn: '9:16 Vertical (Reels / TikTok / Shorts)',
    width: 1080,
    height: 1920,
    aspect: 9 / 16,
    category: 'vertical',
    badge: '9:16',
    resolutions: [
      { label: '1080p Vertical (1080×1920)', w: 1080, h: 1920, default: true },
      { label: '720p Vertical (720×1280)', w: 720, h: 1280 },
    ],
  },
  '4:5': {
    id: '4:5',
    labelAr: '4:5 بالطول (فيد إنستغرام)',
    labelEn: '4:5 Portrait (Instagram Feed)',
    width: 1080,
    height: 1350,
    aspect: 4 / 5,
    category: 'portrait',
    badge: '4:5',
    resolutions: [
      { label: 'Standard Feed (1080×1350)', w: 1080, h: 1350, default: true },
    ],
  },
  '1:1': {
    id: '1:1',
    labelAr: '1:1 مربع (إنستغرام / فيد مربع)',
    labelEn: '1:1 Square (Instagram / Square Feed)',
    width: 1080,
    height: 1080,
    aspect: 1,
    category: 'square',
    badge: '1:1',
    resolutions: [
      { label: '1080p Square (1080×1080)', w: 1080, h: 1080, default: true },
    ],
  },
  '21:9': {
    id: '21:9',
    labelAr: '21:9 سينمائي (ألترا وايد / شاشات عريضة)',
    labelEn: '21:9 Ultrawide (Cinematic Gaming)',
    width: 2560,
    height: 1080,
    aspect: 21 / 9,
    category: 'ultrawide',
    badge: '21:9',
    resolutions: [
      { label: 'Ultrawide FHD (2560×1080)', w: 2560, h: 1080, default: true },
      { label: 'Ultrawide QHD (3440×1440)', w: 3440, h: 1440 },
    ],
  },
};

export const MIN_CANVAS_DIM = 240;
export const MAX_CANVAS_DIM = 7680;

/**
 * Parses a format or dimension string into explicit width and height.
 * Handles legacy values ('1350', '1920'), preset keys ('16:9', '9:16'),
 * and resolution strings ('1920x1080', '1080x1920').
 *
 * @param {string|number} rawFormat
 * @param {number} [fallbackW=1080]
 * @param {number} [fallbackH=1350]
 * @returns {{ width: number, height: number, presetId: string, aspect: number }}
 */
export function parseDimensionValue(rawFormat, fallbackW = 1080, fallbackH = 1350) {
  if (!rawFormat && rawFormat !== 0) {
    return {
      width: fallbackW,
      height: fallbackH,
      presetId: findMatchingPresetKey(fallbackW, fallbackH),
      aspect: fallbackW / fallbackH,
    };
  }

  const str = String(rawFormat).trim().toLowerCase();

  // Preset key lookup ('16:9', '9:16', '4:5', '1:1', '21:9')
  if (DIMENSION_PRESETS[str]) {
    const p = DIMENSION_PRESETS[str];
    return {
      width: p.width,
      height: p.height,
      presetId: p.id,
      aspect: p.aspect,
    };
  }

  // Legacy single height string ('1350' -> 1080x1350, '1920' -> 1080x1920, '1080' -> 1080x1080)
  if (/^\d+$/.test(str)) {
    const h = parseInt(str, 10);
    const w = 1080;
    return {
      width: w,
      height: h,
      presetId: findMatchingPresetKey(w, h),
      aspect: w / h,
    };
  }

  // WxH format ('1920x1080', '1080x1920', '1080*1350')
  const match = str.match(/^(\d+)\s*[x*×,:]\s*(\d+)$/);
  if (match) {
    const w = parseInt(match[1], 10);
    const h = parseInt(match[2], 10);
    const clampedW = Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, w));
    const clampedH = Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, h));
    return {
      width: clampedW,
      height: clampedH,
      presetId: findMatchingPresetKey(clampedW, clampedH),
      aspect: clampedW / clampedH,
    };
  }

  // Custom or unparsed fallback
  return {
    width: fallbackW,
    height: fallbackH,
    presetId: findMatchingPresetKey(fallbackW, fallbackH),
    aspect: fallbackW / fallbackH,
  };
}

/**
 * Identifies if a given width and height match any known preset.
 * @param {number} width
 * @param {number} height
 * @returns {string} Preset ID or 'custom'
 */
export function findMatchingPresetKey(width, height) {
  if (!width || !height) return 'custom';

  for (const [key, preset] of Object.entries(DIMENSION_PRESETS)) {
    if (preset.width === width && preset.height === height) {
      return key;
    }
    // Also check alternate resolutions of the preset
    const matchedRes = preset.resolutions.find(r => r.w === width && r.h === height);
    if (matchedRes) {
      return key;
    }
  }

  // Check aspect ratio tolerance for approximate matches
  const targetRatio = width / height;
  for (const [key, preset] of Object.entries(DIMENSION_PRESETS)) {
    if (Math.abs(preset.aspect - targetRatio) < 0.015) {
      return key;
    }
  }

  return 'custom';
}

/**
 * Calculates greatest common divisor for aspect ratio simplification.
 */
function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Formats width and height into a simplified aspect ratio string (e.g. "16:9", "4:5", "1:1").
 * @param {number} width
 * @param {number} height
 * @returns {string} Simplified aspect ratio e.g. "16:9"
 */
export function formatAspectRatioString(width, height) {
  if (!width || !height) return '1:1';
  const divisor = gcd(Math.round(width), Math.round(height));
  const simW = Math.round(width) / divisor;
  const simH = Math.round(height) / divisor;

  // Standard approximations
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.02) return '16:9';
  if (Math.abs(ratio - 9 / 16) < 0.02) return '9:16';
  if (Math.abs(ratio - 4 / 5) < 0.02) return '4:5';
  if (Math.abs(ratio - 5 / 4) < 0.02) return '5:4';
  if (Math.abs(ratio - 1) < 0.01) return '1:1';
  if (Math.abs(ratio - 21 / 9) < 0.05 || Math.abs(ratio - 64 / 27) < 0.02) return '21:9';
  if (Math.abs(ratio - 4 / 3) < 0.02) return '4:3';
  if (Math.abs(ratio - 3 / 4) < 0.02) return '3:4';

  if (simW <= 32 && simH <= 32) {
    return `${simW}:${simH}`;
  }
  return ratio > 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}

/**
 * Swaps width and height (portrait <-> landscape orientation flip).
 * @param {number} width
 * @param {number} height
 * @returns {{ width: number, height: number }}
 */
export function swapDimensions(width, height) {
  return {
    width: Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, height)),
    height: Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, width)),
  };
}

/**
 * Scales width and height by a scalar multiplier (e.g. 0.5x, 1.5x, 2x).
 * @param {number} width
 * @param {number} height
 * @param {number} factor
 * @returns {{ width: number, height: number }}
 */
export function scaleDimensions(width, height, factor) {
  const f = Math.max(0.1, Math.min(8.0, Number(factor) || 1.0));
  const newW = Math.round(width * f);
  const newH = Math.round(height * f);
  return {
    width: Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, newW)),
    height: Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, newH)),
  };
}

/**
 * Clamps width and height within allowed bounds.
 * @param {number} width
 * @param {number} height
 * @returns {{ width: number, height: number }}
 */
export function clampDimensions(width, height) {
  const w = Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, Number(width) || 1080));
  const h = Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_DIM, Number(height) || 1350));
  return { width: Math.round(w), height: Math.round(h) };
}

/**
 * Calculates top offset (TO) and bottom offset (BO) based on canvas dimensions and orientation.
 * High vertical canvases (e.g. 9:16 Shorts/Reels @ 1080x1920) require top/bottom safe margins
 * to avoid TikTok/Instagram UI chrome (profile avatar, like buttons, caption area).
 * Landscape or square canvases require zero top/bottom offsets so headlines and cards have maximum breathing room.
 *
 * @param {number} width
 * @param {number} height
 * @returns {{ topOffset: number, bottomOffset: number, isVerticalStory: boolean, isLandscape: boolean }}
 */
export function computeLayoutOffsets(width, height) {
  const isVerticalStory = height > 1400 && height > width;
  const isLandscape = width > height;

  const topOffset = isVerticalStory ? 150 : 0;
  const bottomOffset = isVerticalStory ? 280 : 0;

  return {
    topOffset,
    bottomOffset,
    isVerticalStory,
    isLandscape,
  };
}
