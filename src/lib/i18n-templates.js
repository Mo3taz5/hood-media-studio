/**
 * Hood Media Studio — Multi-lingual Registry & Font Architecture
 * Manages language definitions, font stacks, localization strings,
 * native presets, line-height geometry, and layout geometry for RTL and LTR rendering modes.
 */

import { parseH, isCJK, expandTokensForWrapping } from './richtext.js';

export { isCJK };

export const LANGUAGES = [
  {
    id: 'ar',
    name: 'العربية',
    flag: '🇸🇦',
    dir: 'rtl',
    font: "'Cairo', Tahoma, Arial, sans-serif",
    tag: 'عاجل',
    source: 'المصدر: ',
    lhFactor: 1.38,
    sample: {
      h: 'تسريب ضخم يكشف عن *موعد إطلاق* لعبة GTA 6 المرتقبة!',
      d: 'المصادر تؤكد الكشف الرسمي قريباً\nدعم كامل للجيل الحالي ورسومات ثورية',
    },
  },
  {
    id: 'en',
    name: 'English',
    flag: '🇺🇸',
    dir: 'ltr',
    font: "'Anton', 'Oswald', 'Montserrat', Impact, sans-serif",
    tag: 'BREAKING',
    source: 'SOURCE: ',
    lhFactor: 1.22,
    sample: {
      h: 'MASSIVE LEAK REVEALS *OFFICIAL LAUNCH* DATE FOR GTA 6!',
      d: 'Rockstar confirms reveal trailer coming soon\nNext-gen graphics & groundbreaking physics engine',
    },
  },
  {
    id: 'pt-br',
    name: 'Português (Brasil)',
    flag: '🇧🇷',
    dir: 'ltr',
    font: "'Anton', 'Oswald', 'Montserrat', sans-serif",
    tag: 'URGENTE',
    source: 'FONTE: ',
    lhFactor: 1.25,
    sample: {
      h: 'VAZAMENTO REVELA DATA DE *LANÇAMENTO OFICIAL* DE GTA 6!',
      d: 'Fontes confirmam anúncio em breve\nGráficos revolucionários para a nova geração',
    },
  },
  {
    id: 'es',
    name: 'Español',
    flag: '🇪🇸',
    dir: 'ltr',
    font: "'Anton', 'Oswald', 'Montserrat', sans-serif",
    tag: 'ÚLTIMA HORA',
    source: 'FUENTE: ',
    lhFactor: 1.25,
    sample: {
      h: '¡FILTRACIÓN REVELA LA *FECHA OFICIAL* DE GTA 6!',
      d: 'Fuentes confirman presentación inminente\nMotor gráfico renovado para la nueva generación',
    },
  },
  {
    id: 'hi',
    name: 'हिन्दी',
    flag: '🇮🇳',
    dir: 'ltr',
    font: "'Noto Sans Devanagari', 'Poppins', sans-serif",
    tag: 'ताज़ा खबर',
    source: 'स्रोत: ',
    lhFactor: 1.55,
    sample: {
      h: 'GTA 6 की *रिलीज़ तारीख* का बड़ा खुलासा हुआ!',
      d: 'रॉकस्टार जल्द करेगा आधिकारिक घोषणा\nनेक्स्ट-जेन ग्राफिक्स और नई गेमप्ले तकनीक',
    },
  },
  {
    id: 'zh',
    name: '简体中文',
    flag: '🇨🇳',
    dir: 'ltr',
    font: "'Noto Sans SC', 'Microsoft YaHei', sans-serif",
    tag: '快讯',
    source: '来源: ',
    lhFactor: 1.42,
    sample: {
      h: '重大爆料！《GTA 6》*官方发售日*正式曝光！',
      d: 'R星确认即将发布全新实机预告片\n次世代顶级画质与超强物理引擎',
    },
  },
];

/**
 * Retrieves a language configuration by id with case-insensitive fallback to 'ar'.
 * @param {string} id - Language identifier (e.g., 'ar', 'en', 'pt-br', 'es', 'hi', 'zh')
 * @returns {typeof LANGUAGES[number]} Language specification
 */
export function getLanguage(id) {
  if (!id || typeof id !== 'string') {
    return LANGUAGES[0];
  }
  const cleanId = id.trim().toLowerCase();
  const matched = LANGUAGES.find(l => l.id.toLowerCase() === cleanId);
  return matched || LANGUAGES[0];
}

/**
 * Returns a list of all supported language objects.
 * @returns {Array<typeof LANGUAGES[number]>}
 */
export function getSupportedLanguages() {
  return LANGUAGES.slice();
}

/**
 * Detects the dominant script direction (RTL or LTR) of a given text.
 * Strips rich-text tags ({1|...}, *...*) and inspects character codepoints.
 * If text contains Latin or alphanumeric characters and no Arabic, returns 'ltr'.
 * If text contains Arabic/Persian/Hebrew characters, returns 'rtl'.
 * Falls back to fallbackDir if text is empty or neutral.
 * @param {string} text - Input text string
 * @param {string} [fallbackDir='ltr'] - Fallback direction if neutral
 * @returns {'ltr' | 'rtl'}
 */
export function detectTextDirection(text, fallbackDir = 'ltr') {
  if (!text || typeof text !== 'string') return fallbackDir;
  const clean = text.replace(/\{[1-6]\|/g, '').replace(/[{}*]/g, '').trim();
  const rtlMatches = clean.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g);
  const ltrMatches = clean.match(/[a-zA-Z\u00C0-\u024F\u0400-\u04FF]/g);
  const rtlCount = rtlMatches ? rtlMatches.length : 0;
  const ltrCount = ltrMatches ? ltrMatches.length : 0;
  if (rtlCount > 0 && rtlCount >= ltrCount) return 'rtl';
  if (ltrCount > 0) return 'ltr';
  return fallbackDir;
}

/**
 * Dynamically loads the required web fonts for a specific language.
 * Safe for server/node environments without document.fonts.
 * @param {string} langId - Language identifier
 * @returns {Promise<FontFace[]>}
 */
export async function loadLanguageFont(langId) {
  const lang = getLanguage(langId);
  if (typeof document === 'undefined' || !document.fonts || typeof document.fonts.load !== 'function') {
    return [];
  }
  const primaryFont = lang.font.split(',')[0].trim().replace(/['"]/g, '');
  try {
    return await Promise.all([
      document.fonts.load(`700 40px "${primaryFont}"`),
      document.fonts.load(`900 60px "${primaryFont}"`),
    ]);
  } catch {
    return [];
  }
}

/**
 * Wraps text into lines according to language rules (supporting CJK character wrapping and word wrapping).
 * @param {string} text - Raw plain text line
 * @param {string} font - Canvas font specifier
 * @param {number} maxWidth - Maximum line width in pixels
 * @param {Function|CanvasRenderingContext2D} measureOrCtx - Measure function (str => width) or canvas context
 * @param {string} [langId='ar'] - Language identifier
 * @returns {string[]} Array of wrapped lines
 */
export function multiLangWrap(text, font, maxWidth, measureOrCtx, langId = 'ar') {
  if (!text || !text.trim()) return [];
  const measure = typeof measureOrCtx === 'function'
    ? measureOrCtx
    : (str) => {
        if (measureOrCtx && typeof measureOrCtx.measureText === 'function') {
          if (font && measureOrCtx.font !== font) measureOrCtx.font = font;
          return measureOrCtx.measureText(str).width;
        }
        return str.length * 20;
      };

  const isChinese = langId === 'zh' || isCJK(text);

  if (isChinese) {
    const lines = [];
    let curLine = '';
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (/\s/.test(ch)) {
        if (curLine) curLine += ' ';
        i++;
        continue;
      }
      if (!isCJK(ch) && /[a-zA-Z0-9_]/.test(ch)) {
        let word = '';
        while (i < text.length && /[a-zA-Z0-9_]/.test(text[i])) {
          word += text[i];
          i++;
        }
        const test = curLine ? (curLine + (curLine.endsWith(' ') || isCJK(curLine.slice(-1)) ? '' : ' ') + word) : word;
        if (curLine && measure(test) > maxWidth) {
          lines.push(curLine.trim());
          curLine = word;
        } else {
          curLine = test;
        }
      } else {
        const test = curLine + ch;
        if (curLine && measure(test) > maxWidth) {
          lines.push(curLine.trim());
          curLine = ch;
        } else {
          curLine = test;
        }
        i++;
      }
    }
    if (curLine.trim()) lines.push(curLine.trim());
    return lines;
  }

  // Standard word-by-word wrapping for Arabic, English, Spanish, Portuguese, Hindi
  const words = text.trim().split(/\s+/);
  const lines = [];
  let curLine = '';
  for (const word of words) {
    const candidate = curLine ? `${curLine} ${word}` : word;
    if (curLine && measure(candidate) > maxWidth) {
      lines.push(curLine);
      curLine = word;
    } else {
      curLine = candidate;
    }
  }
  if (curLine) lines.push(curLine);
  return lines;
}

/**
 * Wraps rich-text headline tokens into lines respecting formatting tags, language scripts, and max width.
 * @param {string|Array} textOrTokens - Rich text string or parsed tokens from parseH
 * @param {number} fontSize - Font size in pixels
 * @param {number} maxWidth - Maximum line width in pixels
 * @param {string} fontFace - Font family name
 * @param {Function|CanvasRenderingContext2D} measureOrCtx - Measure function or canvas context
 * @param {string} [langId='ar'] - Language identifier
 * @returns {Array<Array<[string, string|number|null]>>} Array of lines with formatted token chunks
 */
export function multiLangHwrap(textOrTokens, fontSize, maxWidth, fontFace, measureOrCtx, langId = 'ar') {
  const rawTokens = typeof textOrTokens === 'string' ? parseH(textOrTokens) : textOrTokens;
  if (!rawTokens || rawTokens.length === 0) return [];

  const font = `900 ${fontSize}px ${fontFace}`;
  const measure = typeof measureOrCtx === 'function'
    ? measureOrCtx
    : (str) => {
        if (measureOrCtx && typeof measureOrCtx.measureText === 'function') {
          if (measureOrCtx.font !== font) measureOrCtx.font = font;
          return measureOrCtx.measureText(str).width;
        }
        return str.length * (fontSize * 0.55);
      };

  const isChinese = langId === 'zh' || rawTokens.some(t => isCJK(t[0]));
  const tokens = isChinese ? expandTokensForWrapping(rawTokens) : rawTokens.slice();

  const lines = [];
  let curLine = [];

  const measureLineTokens = (toks) => {
    let s = '';
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i][0];
      if (i === 0) {
        s = w;
      } else {
        const prev = toks[i - 1][0];
        const needSpace = !isCJK(prev) || !isCJK(w);
        s += (needSpace ? ' ' : '') + w;
      }
    }
    return measure(s);
  };

  for (const token of tokens) {
    const candidate = curLine.concat([token]);
    if (curLine.length > 0 && measureLineTokens(candidate) > maxWidth) {
      lines.push(curLine);
      curLine = [token];
    } else {
      curLine.push(token);
    }
  }
  if (curLine.length > 0) {
    lines.push(curLine);
  }

  return lines;
}

/**
 * Calculates canvas layout coordinates mirrored across RTL and LTR reading modes.
 * @param {string|object} langId - Language identifier or object
 * @param {object} [options={}] - Layout configuration options
 * @returns {object} Layout metrics and coordinates
 */
export function getLayoutCoordinates(langId, options = {}) {
  const lang = typeof langId === 'object' && langId !== null && langId.id
    ? getLanguage(langId.id)
    : getLanguage(langId);

  const isRtl = lang.dir === 'rtl';
  const W = options.W ?? options.width ?? 1080;
  const H = options.H ?? options.height ?? 1350;
  const margin = options.margin ?? options.m ?? 16;
  const TO = options.topOffset ?? options.TO ?? 0;
  const BO = options.bottomOffset ?? options.BO ?? 0;
  const brandWidth = options.brandWidth ?? options.lw ?? 320;
  const brandHeight = options.brandHeight ?? options.lgh ?? 116;
  const tagWidth = options.tagWidth ?? options.w ?? 240;
  const tagHeight = options.tagHeight ?? 64;
  const sourceWidth = options.sourceWidth ?? options.sw2 ?? 260;
  const sourceHeight = options.sourceHeight ?? 52;
  const platformSpacing = options.platformSpacing ?? 150;
  const progress = options.progress ?? 0;

  // Brand Box: In RTL placed at right (W - margin - 18 - brandWidth); in LTR placed at left (margin + 18)
  const brandX = isRtl
    ? W - margin - 18 - brandWidth
    : margin + 18;
  const brandY = margin + 18 + TO;

  // Tag Pill: In RTL placed at top-left (margin + 18); in LTR placed at top-right (W - margin - 18 - tagWidth)
  const tagX = isRtl
    ? margin + 18
    : W - margin - 18 - tagWidth;
  const tagY = margin + 18 + TO;

  // Source Badge: Placed below tag pill
  const sourceX = isRtl
    ? margin + 18
    : W - margin - 18 - sourceWidth;
  const sourceY = margin + 96 + TO;

  // Footer & Handles
  const fy = H - margin - 62 - BO;
  const trackWidth = (W - 2 * margin) - 88;

  // Handle: In RTL at left (margin + 44); in LTR at right (W - margin - 44)
  const handleX = isRtl
    ? margin + 44
    : W - margin - 44;

  return {
    lang,
    isRtl,
    dir: lang.dir,
    direction: lang.dir,
    canvasDirection: lang.dir,
    textAlign: isRtl ? 'right' : 'left',
    headlineAlign: isRtl ? 'right' : 'left',
    brandBox: {
      x: brandX,
      y: brandY,
      width: brandWidth,
      height: brandHeight,
      cy: brandY + brandHeight / 2,
    },
    tagPill: {
      x: tagX,
      y: tagY,
      width: tagWidth,
      height: tagHeight,
      textX: tagX + tagWidth / 2,
      textY: margin + 52 + TO,
      align: 'center',
    },
    sourceBadge: {
      x: sourceX,
      y: sourceY,
      width: sourceWidth,
      height: sourceHeight,
      textX: sourceX + sourceWidth / 2,
      textY: sourceY + 27,
      align: 'center',
    },
    footer: {
      y: fy,
      handle: {
        x: handleX,
        y: fy + 6,
        align: isRtl ? 'left' : 'right',
        textAlign: isRtl ? 'left' : 'right',
      },
      platforms: {
        y: fy + 4,
        align: isRtl ? 'right' : 'left',
        getX: (n = 0) => isRtl
          ? W - margin - 44 - 46 - n * platformSpacing
          : margin + 44 + 46 + n * platformSpacing,
      },
      progressBar: {
        track: {
          x: margin + 44,
          y: fy - 58,
          width: trackWidth,
          height: 4,
        },
        active: {
          x: isRtl ? W - margin - 44 - trackWidth * progress : margin + 44,
          y: fy - 58,
          width: trackWidth * progress,
          height: 4,
        },
      },
    },
  };
}
