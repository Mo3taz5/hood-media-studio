/**
 * Hood Media Studio - Outro & End Screen Engine
 * Location: D:\studio\src\lib\outro-engine.js
 *
 * Provides pure mathematical calculations, transition curves, easing functions,
 * and 5 distinct gamer-grade visual effect renderers for automatic reel outro screens:
 *   1. Zoom Punch & Glow (تكبير نابض مع توهج نيون)
 *   2. Cinematic Drift (انجراف سينمائي بطيء)
 *   3. Blur & Focus (تلاشي ضبابي سلس مع بلوم)
 *   4. Cyberpunk Glitch Burst (وميض رقمي سايبر جليتش)
 *   5. Rhythmic Pulse (نبض إيقاعي متزامن)
 */

export const OUTRO_EFFECTS = {
  'zoom-glow': {
    id: 'zoom-glow',
    labelAr: 'تكبير نابض مع توهج نيون (Zoom Punch & Glow)',
    labelEn: 'Zoom Punch & Glow'
  },
  'cinematic-drift': {
    id: 'cinematic-drift',
    labelAr: 'انجراف سينمائي بطيء (Cinematic Drift)',
    labelEn: 'Cinematic Drift'
  },
  'blur-fade': {
    id: 'blur-fade',
    labelAr: 'تلاشي ضبابي سلس (Smooth Blur & Focus)',
    labelEn: 'Smooth Blur & Focus'
  },
  'glitch-burst': {
    id: 'glitch-burst',
    labelAr: 'وميض رقمي سايبر (Cyberpunk Glitch Burst)',
    labelEn: 'Cyberpunk Glitch Burst'
  },
  'pulse-zoom': {
    id: 'pulse-zoom',
    labelAr: 'نبض إيقاعي (Rhythmic Pulse)',
    labelEn: 'Rhythmic Pulse'
  }
};

export const OUTRO_TRANSITIONS = {
  'crossfade': { id: 'crossfade', labelAr: 'تداخل سلس (Crossfade)', labelEn: 'Crossfade' },
  'dip-black': { id: 'dip-black', labelAr: 'تعتيم أسود (Dip to Black)', labelEn: 'Dip to Black' },
  'cut': { id: 'cut', labelAr: 'قطع مباشر (Direct Cut)', labelEn: 'Direct Cut' }
};

/**
 * Returns a clean, initialized default outro configuration object.
 * @returns {object}
 */
export function createDefaultOutroConfig() {
  return {
    enabled: false,
    image: null,
    imageDataUrl: '',
    duration: 2.5,
    effect: 'zoom-glow',
    transition: 'crossfade',
    transitionDuration: 0.45,
    bgStyle: 'blur' // 'blur' | 'gradient' | 'black'
  };
}

/**
 * Clamps the outro duration between 0.5s and 10.0s.
 * @param {number} dur
 * @returns {number}
 */
export function clampOutroDuration(dur) {
  if (dur === null || dur === undefined || dur === '') return 2.5;
  const n = Number(dur);
  if (isNaN(n)) return 2.5;
  return Math.min(10.0, Math.max(0.5, Math.round(n * 10) / 10));
}

/**
 * Calculates total export duration factoring in the outro if enabled and has an image.
 * @param {number} mainDuration Duration of main reel video
 * @param {object} outroConfig Outro configuration
 * @returns {number}
 */
export function computeOutroExportDuration(mainDuration, outroConfig) {
  const base = Math.max(0, Number(mainDuration) || 0);
  if (!outroConfig || !outroConfig.enabled || (!outroConfig.image && !outroConfig.imageDataUrl)) {
    return base;
  }
  const outroDur = clampOutroDuration(outroConfig.duration);
  return Math.round((base + outroDur) * 100) / 100;
}

/**
 * Determines whether outro is active at a given timeline position.
 * @param {number} time Current playback or export time in seconds
 * @param {number} mainDuration Duration of main video in seconds
 * @param {object} outroConfig Outro configuration
 * @returns {boolean}
 */
export function isOutroActiveAtTime(time, mainDuration, outroConfig) {
  if (!outroConfig || !outroConfig.enabled || (!outroConfig.image && !outroConfig.imageDataUrl)) {
    return false;
  }
  const t = Number(time) || 0;
  const mainDur = Math.max(0, Number(mainDuration) || 0);
  const totalDur = computeOutroExportDuration(mainDur, outroConfig);
  return t >= mainDur && t <= totalDur + 0.05;
}

/**
 * Calculates progress (0.0 to 1.0) of the outro at current time.
 * @param {number} time Current time in seconds
 * @param {number} mainDuration Duration of main video in seconds
 * @param {number} outroDuration Duration of outro in seconds
 * @returns {number} Value clamped between 0.0 and 1.0
 */
export function getOutroProgressAtTime(time, mainDuration, outroDuration) {
  const t = Number(time) || 0;
  const m = Math.max(0, Number(mainDuration) || 0);
  const dur = clampOutroDuration(outroDuration);
  if (t <= m) return 0.0;
  if (t >= m + dur) return 1.0;
  return Math.min(1.0, Math.max(0.0, (t - m) / dur));
}

/**
 * Standard cubic ease-out calculation.
 * @param {number} t
 * @returns {number}
 */
export function easeOutCubic(t) {
  const f = t - 1.0;
  return f * f * f + 1.0;
}

/**
 * Elastic punch easing curve.
 * @param {number} t
 * @returns {number}
 */
export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const f = t - 1;
  return 1 + c3 * Math.pow(f, 3) + c1 * Math.pow(f, 2);
}

/**
 * Computes destination aspect-fit bounding rectangle.
 * @param {number} srcW
 * @param {number} srcH
 * @param {number} maxW
 * @param {number} maxH
 * @returns {{ w: number, h: number }}
 */
export function computeAspectFit(srcW, srcH, maxW, maxH) {
  if (!srcW || !srcH || !maxW || !maxH) return { w: maxW || 100, h: maxH || 100 };
  const ratio = Math.min(maxW / srcW, maxH / srcH);
  return {
    w: Math.round(srcW * ratio),
    h: Math.round(srcH * ratio)
  };
}

/**
 * Computes destination aspect-cover bounding rectangle.
 * @param {number} srcW
 * @param {number} srcH
 * @param {number} targetW
 * @param {number} targetH
 * @returns {{ w: number, h: number }}
 */
export function computeAspectCover(srcW, srcH, targetW, targetH) {
  if (!srcW || !srcH || !targetW || !targetH) return { w: targetW || 100, h: targetH || 100 };
  const ratio = Math.max(targetW / srcW, targetH / srcH);
  return {
    w: Math.round(srcW * ratio),
    h: Math.round(srcH * ratio)
  };
}

/**
 * Pure rendering function for a single frame of the Outro.
 * Renders into the provided CanvasRenderingContext2D.
 *
 * @param {CanvasRenderingContext2D} ctx Destination canvas 2d context
 * @param {number} W Canvas width
 * @param {number} H Canvas height
 * @param {CanvasImageSource} image Outro image (Image, ImageBitmap, Canvas)
 * @param {number} progress 0.0 to 1.0 progress through the outro duration
 * @param {string} effect One of OUTRO_EFFECTS keys
 * @param {object} options Additional options (transition, accentColor, bgStyle, offscreenCanvas)
 */
export function renderOutroFrame(ctx, W, H, image, progress, effect = 'zoom-glow', options = {}) {
  if (!ctx || !W || !H) return;
  const p = Math.min(1.0, Math.max(0.0, Number(progress) || 0.0));
  const accent = options.accentColor || '#ff0055';
  const transitionType = options.transition || 'crossfade';
  const transDurFrac = Math.min(0.4, (Number(options.transitionDuration) || 0.45) / (Number(options.duration) || 2.5));

  ctx.save();

  // 1. Calculate Transition Opacity & Blackout (Crossfade / Dip to Black / Cut)
  let outroAlpha = 1.0;
  let dipBlackAlpha = 0.0;

  if (transitionType === 'cut') {
    outroAlpha = 1.0;
  } else if (transitionType === 'dip-black') {
    // In first half of transition dip to black, in second half fade in outro
    const half = transDurFrac / 2;
    if (p < half) {
      dipBlackAlpha = Math.min(1.0, p / half);
      outroAlpha = 0.0;
    } else if (p < transDurFrac) {
      dipBlackAlpha = Math.max(0.0, 1.0 - (p - half) / half);
      outroAlpha = Math.min(1.0, (p - half) / half);
    } else {
      outroAlpha = 1.0;
      dipBlackAlpha = 0.0;
    }
  } else {
    // Default 'crossfade'
    outroAlpha = p < transDurFrac ? Math.min(1.0, p / transDurFrac) : 1.0;
  }

  // 2. Draw Outro Background
  ctx.globalAlpha = outroAlpha;
  const bgStyle = options.bgStyle || 'blur';

  if (bgStyle === 'blur' && image && image.width && image.height) {
    // Blurred, darkened backdrop of the image itself
    const cov = computeAspectCover(image.width, image.height, W, H);
    ctx.save();
    ctx.filter = 'blur(32px) brightness(0.35) saturate(1.4)';
    const bgX = Math.round((W - cov.w) / 2);
    const bgY = Math.round((H - cov.h) / 2);
    ctx.drawImage(image, bgX, bgY, cov.w, cov.h);
    ctx.restore();

    // Dark radial gradient overlay for focus
    const radG = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.15, W / 2, H / 2, Math.max(W, H) * 0.7);
    radG.addColorStop(0, 'rgba(7, 7, 15, 0.2)');
    radG.addColorStop(1, 'rgba(7, 7, 15, 0.88)');
    ctx.fillStyle = radG;
    ctx.fillRect(0, 0, W, H);
  } else if (bgStyle === 'black') {
    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, W, H);
  } else {
    // Gaming subtle dark gradient
    const linG = ctx.createLinearGradient(0, 0, 0, H);
    linG.addColorStop(0, '#0a0a14');
    linG.addColorStop(0.5, '#07070f');
    linG.addColorStop(1, '#030308');
    ctx.fillStyle = linG;
    ctx.fillRect(0, 0, W, H);
  }

  // 3. Render Outro Image with Selected Motion & Visual Effect
  if (image && image.width && image.height && outroAlpha > 0.01) {
    const margin = Math.round(Math.min(W, H) * 0.08);
    const maxImgW = W - margin * 2;
    const maxImgH = H - margin * 2;
    const fit = computeAspectFit(image.width, image.height, maxImgW, maxImgH);

    ctx.save();
    ctx.translate(W / 2, H / 2);

    let scale = 1.0;
    let rotationDeg = 0;
    let offsetX = 0;
    let offsetY = 0;
    let filterStr = 'none';
    let glowSize = 0;
    let glowAlpha = 0;
    let isGlitching = false;

    switch (effect) {
      case 'cinematic-drift': {
        // Smooth, dignified drift: zooms from 0.98 to 1.10 with very subtle slow pan
        const smoothP = easeOutCubic(p);
        scale = 0.98 + smoothP * 0.12;
        offsetY = Math.sin(p * Math.PI) * -12;
        glowSize = Math.round(18 + Math.sin(p * Math.PI * 2) * 8);
        glowAlpha = 0.35 + p * 0.25;
        break;
      }

      case 'blur-fade': {
        // Heavy blur on entrance melting into crystal clear clarity + subtle zoom
        const blurAmount = Math.max(0, (1.0 - Math.min(1.0, p / 0.45)) * 24);
        const brightness = 1.0 + Math.max(0, (1.0 - p) * 0.35);
        if (blurAmount > 0.5) {
          filterStr = `blur(${blurAmount.toFixed(1)}px) brightness(${brightness.toFixed(2)})`;
        }
        scale = 1.08 - easeOutCubic(p) * 0.08;
        glowSize = 25;
        glowAlpha = 0.4;
        break;
      }

      case 'glitch-burst': {
        // High-energy cyberpunk glitch: initial twitch, RGB chromatic offset, then sharp lock
        if (p < 0.28) {
          isGlitching = true;
          const jitter = (1.0 - p / 0.28);
          offsetX = (Math.random() - 0.5) * 36 * jitter;
          offsetY = (Math.random() - 0.5) * 20 * jitter;
          scale = 1.15 - p * 0.4 + (Math.random() - 0.5) * 0.08;
        } else {
          scale = 1.0 + Math.sin((p - 0.28) * Math.PI) * 0.03;
        }
        glowSize = isGlitching ? 40 : 20;
        glowAlpha = isGlitching ? 0.8 : 0.4;
        break;
      }

      case 'pulse-zoom': {
        // Rhythmic gamer pulse (heartbeat cadence)
        const pulseCycle = (p * 4) % 1.0;
        const pulseStrength = Math.exp(-pulseCycle * 3.5);
        scale = 1.0 + pulseStrength * 0.08 + Math.sin(p * Math.PI * 2) * 0.02;
        glowSize = Math.round(20 + pulseStrength * 30);
        glowAlpha = 0.4 + pulseStrength * 0.5;
        break;
      }

      case 'zoom-glow':
      default: {
        // Default: Punch Zoom on entrance, settle with a radiant breathing glow
        const punch = (1.0 - Math.min(1.0, p / 0.35));
        const punchScale = easeOutBack(Math.min(1.0, p / 0.45));
        scale = 0.85 + punchScale * 0.20 + (1.0 - punchScale) * 0.05;
        glowSize = Math.round(25 + Math.sin(p * Math.PI * 3) * 12 + punch * 20);
        glowAlpha = 0.5 + Math.sin(p * Math.PI * 2) * 0.25;
        break;
      }
    }

    ctx.translate(offsetX, offsetY);
    if (rotationDeg !== 0) ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.scale(scale, scale);

    if (filterStr !== 'none') {
      ctx.filter = filterStr;
    }

    const drawX = Math.round(-fit.w / 2);
    const drawY = Math.round(-fit.h / 2);

    // 4. Draw Radiant Aura / Specular Glow behind image
    if (glowSize > 0) {
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = glowSize;
      ctx.globalAlpha = Math.min(1.0, glowAlpha * outroAlpha);
      ctx.drawImage(image, drawX, drawY, fit.w, fit.h);
      ctx.restore();
    }

    // 5. Draw Glitch RGB Chromatic Aberration if active
    if (isGlitching) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      // Red shift
      ctx.shadowColor = '#ff0055';
      ctx.shadowBlur = 15;
      ctx.drawImage(image, drawX - 8, drawY, fit.w, fit.h);
      // Cyan shift
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur = 15;
      ctx.drawImage(image, drawX + 8, drawY, fit.w, fit.h);
      ctx.restore();
    }

    // 6. Draw Primary Image
    ctx.drawImage(image, drawX, drawY, fit.w, fit.h);

    // 7. Subtle Corner Chamfer / Vignette Frame
    ctx.restore();
  }

  // 8. If Dip-Black transition active, draw black matte on top
  if (dipBlackAlpha > 0.001) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${dipBlackAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Serializes outro settings for saving into project file.
 * @param {object} config
 * @returns {object} Clean JSON-serializable object
 */
export function serializeOutroConfig(config) {
  if (!config) return createDefaultOutroConfig();
  return {
    enabled: Boolean(config.enabled),
    imageDataUrl: typeof config.imageDataUrl === 'string' ? config.imageDataUrl : '',
    duration: clampOutroDuration(config.duration),
    effect: OUTRO_EFFECTS[config.effect] ? config.effect : 'zoom-glow',
    transition: OUTRO_TRANSITIONS[config.transition] ? config.transition : 'crossfade',
    transitionDuration: Math.min(1.5, Math.max(0.1, Number(config.transitionDuration) || 0.45)),
    bgStyle: config.bgStyle === 'black' ? 'black' : (config.bgStyle === 'gradient' ? 'gradient' : 'blur')
  };
}

/**
 * Deserializes raw outro settings from project file.
 * @param {object} raw
 * @returns {object}
 */
export function deserializeOutroConfig(raw) {
  const def = createDefaultOutroConfig();
  if (!raw || typeof raw !== 'object') return def;

  return {
    enabled: Boolean(raw.enabled),
    image: null,
    imageDataUrl: typeof raw.imageDataUrl === 'string' ? raw.imageDataUrl : '',
    duration: clampOutroDuration(raw.duration),
    effect: OUTRO_EFFECTS[raw.effect] ? raw.effect : def.effect,
    transition: OUTRO_TRANSITIONS[raw.transition] ? raw.transition : def.transition,
    transitionDuration: Math.min(1.5, Math.max(0.1, Number(raw.transitionDuration) || def.transitionDuration)),
    bgStyle: raw.bgStyle === 'black' ? 'black' : (raw.bgStyle === 'gradient' ? 'gradient' : 'blur')
  };
}
