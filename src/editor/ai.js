import { inpaintTelea } from './inpaint.js';
import { autoEnhance } from './enhance.js';
import { cleanAlphaEdges } from './alpha-clean.js';
import { fillMaskHoles } from './selection.js';

const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1';
let lib = null, sam = null;
const bgPipelines = new Map();

const tf = () => lib || (lib = import(/* @vite-ignore */ TF_URL));

// Automatic background removal: supports 'briaai/RMBG-1.4', 'Xenova/modnet', and 'Xenova/birefnet-general'.
export async function removeBackground(canvas, progress, modelId = 'briaai/RMBG-1.4', options = {}) {
  const { pipeline, RawImage } = await tf();
  if (!bgPipelines.has(modelId)) {
    const pipe = await pipeline('background-removal', modelId, { progress_callback: progress });
    bgPipelines.set(modelId, pipe);
  }
  const bg = bgPipelines.get(modelId);
  const out = await bg(RawImage.fromCanvas(canvas));
  const resCanvas = out.toCanvas();

  // Automatic post-processing alpha cleanup (halo choke, defringing, and edge feather)
  if (options.cleanEdges !== false) {
    const ctx = resCanvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, resCanvas.width, resCanvas.height);
    cleanAlphaEdges(imgData, {
      choke: options.choke ?? 1,
      defringe: options.defringe ?? true,
      feather: options.feather ?? 1
    });
    ctx.putImageData(imgData, 0, 0);
  }

  return resCanvas;
}

// COCO Arabic translation and categorization dictionary
export const COCO_ARABIC_MAP = {
  person: { ar: 'شخص', icon: '👤', category: 'شخص' },
  car: { ar: 'سيارة', icon: '🚗', category: 'مركبة' },
  motorcycle: { ar: 'دراجة نارية', icon: '🏍️', category: 'مركبة' },
  bicycle: { ar: 'دراجة', icon: '🚲', category: 'مركبة' },
  bus: { ar: 'حافلة', icon: '🚌', category: 'مركبة' },
  truck: { ar: 'شاحنة', icon: '🚛', category: 'مركبة' },
  boat: { ar: 'قارب', icon: '🚤', category: 'مركبة' },
  cat: { ar: 'قطة', icon: '🐱', category: 'كائن حي' },
  dog: { ar: 'كلب', icon: '🐶', category: 'كائن حي' },
  bird: { ar: 'طائر', icon: '🐦', category: 'كائن حي' },
  horse: { ar: 'حصان', icon: '🐴', category: 'كائن حي' },
  chair: { ar: 'كرسي', icon: '🪑', category: 'أثاث' },
  couch: { ar: 'أريكة', icon: '🛋️', category: 'أثاث' },
  'dining table': { ar: 'طاولة', icon: '🪵', category: 'أثاث' },
  tv: { ar: 'شاشة', icon: '📺', category: 'أجهزة' },
  laptop: { ar: 'حاسوب محمول', icon: '💻', category: 'أجهزة' },
  'cell phone': { ar: 'هاتف', icon: '📱', category: 'أجهزة' },
  keyboard: { ar: 'لوحة مفاتيح', icon: '⌨️', category: 'أجهزة' },
  mouse: { ar: 'فأرة', icon: '🖱️', category: 'أجهزة' },
  bottle: { ar: 'زجاجة', icon: '🍾', category: 'مجسم' },
  cup: { ar: 'كوب', icon: '☕', category: 'مجسم' },
  backpack: { ar: 'حقيبة', icon: '🎒', category: 'مجسم' },
  handbag: { ar: 'حقيبة يد', icon: '👜', category: 'مجسم' },
  book: { ar: 'كتاب', icon: '📖', category: 'مجسم' },
  clock: { ar: 'ساعة', icon: '⏰', category: 'مجسم' },
};

export function getArabicEntityInfo(label) {
  const norm = String(label || '').toLowerCase();
  if (COCO_ARABIC_MAP[norm]) return COCO_ARABIC_MAP[norm];
  return { ar: norm, icon: '📦', category: 'مجسم' };
}

let detectorPipeline = null;

// Automatic object and person detection using free open-source Transformers.js model
export async function detectObjects(canvas, progress, threshold = 0.45) {
  const { pipeline, RawImage } = await tf();
  if (!detectorPipeline) {
    detectorPipeline = await pipeline('object-detection', 'Xenova/yolos-tiny', { progress_callback: progress });
  }
  const raw = RawImage.fromCanvas(canvas);
  const results = await detectorPipeline(raw, { threshold });

  return (results || []).map((det, index) => {
    const info = getArabicEntityInfo(det.label);
    const box = det.box || {};
    const xmin = Math.max(0, Math.min(canvas.width, Math.round(box.xmin)));
    const ymin = Math.max(0, Math.min(canvas.height, Math.round(box.ymin)));
    const xmax = Math.max(0, Math.min(canvas.width, Math.round(box.xmax)));
    const ymax = Math.max(0, Math.min(canvas.height, Math.round(box.ymax)));
    return {
      id: index + 1,
      label: det.label,
      arabicLabel: info.ar,
      icon: info.icon,
      category: info.category,
      score: Math.round((det.score || 0) * 100),
      box: [xmin, ymin, xmax, ymax],
      w: Math.max(0, xmax - xmin),
      h: Math.max(0, ymax - ymin),
    };
  }).filter(d => d.w > 12 && d.h > 12);
}

// Multi-scale mask selector: resolves ambiguous clothing/texture patterns
export function selectMaskIndex(masksData, numMasks, H, W, scores, granularity = 'whole') {
  if (granularity === 'auto') {
    let best = 0;
    for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
    return best;
  }

  const areas = [];
  for (let i = 0; i < numMasks; i++) {
    let count = 0;
    const start = i * H * W;
    const end = start + H * W;
    for (let j = start; j < end; j++) {
      if (masksData[j] > 0) count++;
    }
    areas.push({ index: i, area: count, score: scores[i] || 0 });
  }

  if (granularity === 'whole') {
    // Prioritize largest non-trivial area to capture whole person & clothes
    const valid = areas.filter(a => a.area > 40 && a.area < H * W * 0.98);
    if (valid.length > 0) {
      valid.sort((a, b) => b.area - a.area);
      return valid[0].index;
    }
    return 0;
  } else if (granularity === 'subpart') {
    // Prioritize detailed subpart (logo / drawing)
    const valid = areas.filter(a => a.area > 20);
    if (valid.length > 0) {
      valid.sort((a, b) => a.area - b.area);
      return valid[0].index;
    }
    return numMasks - 1;
  } else if (granularity === 'part') {
    const valid = areas.filter(a => a.area > 30);
    if (valid.length >= 2) {
      valid.sort((a, b) => a.area - b.area);
      return valid[Math.floor(valid.length / 2)].index;
    }
  }

  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  return best;
}

// Segment Anything (SlimSAM) supporting multi-scale granularity and box prompts
export async function segment(canvas, key, points, labels, progress, options = {}) {
  const { SamModel, AutoProcessor, RawImage } = await tf();
  const { granularity = 'whole', box = null } = options;

  if (!sam) {
    const id = 'Xenova/slimsam-77-uniform';
    sam = {
      model: await SamModel.from_pretrained(id, { progress_callback: progress }),
      proc: await AutoProcessor.from_pretrained(id, { progress_callback: progress }),
    };
  }
  if (sam.key !== key) {
    sam.raw = RawImage.fromCanvas(canvas);
    sam.emb = await sam.model.get_image_embeddings(await sam.proc(sam.raw));
    sam.key = key;
  }

  const procOpts = {};
  if (box && box.length === 4) {
    procOpts.input_boxes = [[[box[0], box[1], box[2], box[3]]]];
  }
  if (points && points.length > 0) {
    procOpts.input_points = [points];
    procOpts.input_labels = [labels];
  }

  const inputs = await sam.proc(sam.raw, procOpts);
  const out = await sam.model({ ...sam.emb, ...inputs });
  const masks = await sam.proc.post_process_masks(out.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes);
  const m = masks[0], H = m.dims[2], W = m.dims[3], sc = out.iou_scores.data;
  const numMasks = m.dims[1] || 3;

  const b = selectMaskIndex(m.data, numMasks, H, W, sc, granularity);
  let rawMask = m.data.slice(b * H * W, (b + 1) * H * W);

  // Auto-fill internal cavities so clothing, hair, and weapons are not perforated
  if (granularity === 'whole' || options.fillHoles) {
    rawMask = fillMaskHoles(rawMask, W, H);
  }

  return { mask: rawMask, width: W, height: H, score: sc[b], selectedIndex: b };
}

// Client-side AI auto enhancement
export function smartEnhanceCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const enhanced = autoEnhance(imgData);
  ctx.putImageData(enhanced, 0, 0);
  return canvas;
}

// Client-side object magic eraser using Telea inpainting algorithm
export function magicEraseCanvas(canvas, maskBuffer, maskWidth, maskHeight, radius = 5) {
  const ctx = canvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  // Convert maskBuffer to mask ImageData
  const maskData = ctx.createImageData(canvas.width, canvas.height);
  const sx = maskWidth / canvas.width;
  const sy = maskHeight / canvas.height;

  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const mx = Math.min(maskWidth - 1, Math.floor(x * sx));
      const my = Math.min(maskHeight - 1, Math.floor(y * sy));
      const isMasked = maskBuffer[my * maskWidth + mx] > 0;
      const idx = (y * canvas.width + x) * 4;
      if (isMasked) {
        maskData.data[idx] = 255;
        maskData.data[idx + 3] = 255;
      }
    }
  }

  inpaintTelea(imgData, maskData, radius);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// Character & Hero Prominence Ranker
// Ranks detected entities by spatial prominence (area 55%, center proximity 35%, confidence 10%)
// and prioritizes humanoid/characters to identify the main hero for 1-click thumbnail actions.
export function rankCharactersByProminence(detectedObjects, canvasWidth, canvasHeight) {
  if (!Array.isArray(detectedObjects) || !detectedObjects.length) return [];
  const W = Math.max(1, Number(canvasWidth) || 1000);
  const H = Math.max(1, Number(canvasHeight) || 1000);
  const totalArea = W * H;
  const maxCenterDist = Math.hypot(0.5, 0.5);

  const candidates = detectedObjects.map((det, index) => {
    const isPerson = (det.label === 'person');
    const w = det.w || (det.box ? Math.max(0, det.box[2] - det.box[0]) : 0);
    const h = det.h || (det.box ? Math.max(0, det.box[3] - det.box[1]) : 0);
    const box = det.box || [0, 0, w, h];

    const area = w * h;
    const areaRatio = Math.min(1, Math.max(0, area / totalArea));

    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    const normDx = (cx - W / 2) / W;
    const normDy = (cy - H / 2) / H;
    const dist = Math.hypot(normDx, normDy) / maxCenterDist;
    const centerScore = Math.max(0, Math.min(1, 1 - dist));

    const confRatio = Math.min(1, Math.max(0, (det.score || 50) / 100));

    let score = (0.55 * areaRatio) + (0.35 * centerScore) + (0.10 * confRatio);
    if (isPerson) {
      score += 1.0;
    }

    return {
      ...det,
      originalIndex: index,
      isPerson,
      areaRatio: Math.round(areaRatio * 1000) / 1000,
      centerScore: Math.round(centerScore * 1000) / 1000,
      prominence: Math.round(score * 1000) / 1000
    };
  });

  candidates.sort((a, b) => b.prominence - a.prominence);

  return candidates.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    isHero: idx === 0
  }));
}

export function findHeroCharacter(detectedObjects, canvasWidth, canvasHeight) {
  const ranked = rankCharactersByProminence(detectedObjects, canvasWidth, canvasHeight);
  return ranked.length > 0 ? ranked[0] : null;
}

