/**
 * Hood Media Studio - Project Bundle IO Engine (.hood)
 * Serializes complete studio state, typography, layers, languages, and media
 * into portable .hood package files for instant saving and loading.
 */

export const HOOD_PROJECT_FORMAT = 'hood-studio-project';
export const HOOD_PROJECT_VERSION = '1.0.0';

/**
 * Serialize studio project data and optional media and logo into a .hood package.
 */
export function createProjectBundle(projectData = {}, mediaDataUrl = null, logoDataUrl = null) {
  const timestamp = Date.now();
  const title = (projectData.title || projectData.settings?.nm || 'hood-project').trim();

  const bundle = {
    format: HOOD_PROJECT_FORMAT,
    version: HOOD_PROJECT_VERSION,
    timestamp,
    created: new Date(timestamp).toISOString(),
    metadata: {
      title,
      lang: projectData.lang || projectData.settings?.lang || 'en',
      mode: projectData.mode || 'image'
    },
    settings: projectData.settings || {},
    media: (mediaDataUrl || projectData.mediaDataUrl) ? {
      type: projectData.mediaType || 'image',
      dataUrl: mediaDataUrl || projectData.mediaDataUrl
    } : null,
    logo: (logoDataUrl || projectData.logoDataUrl) ? {
      type: 'image',
      dataUrl: logoDataUrl || projectData.logoDataUrl
    } : null
  };

  return bundle;
}

/**
 * Validate and parse a .hood project bundle JSON string or object.
 */
export function parseProjectBundle(rawInput) {
  if (!rawInput) {
    throw new Error('بيانات المشروع فارغة.');
  }

  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      throw new Error('ملف المشروع تالف أو ليس بصيغة JSON صالحة.');
    }
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('تنسيق ملف المشروع غير صالح.');
  }

  // Support both official .hood format and raw drafts
  let settings = null;
  if (parsed.format === HOOD_PROJECT_FORMAT) {
    settings = parsed.settings;
  } else if (parsed.settings && typeof parsed.settings === 'object') {
    settings = parsed.settings;
  } else if (parsed.segs || parsed.nm || parsed.tg || parsed.cc || parsed.fm) {
    settings = parsed;
  }

  if (!settings || typeof settings !== 'object') {
    throw new Error('ملف المشروع لا يحتوي على إعدادات استوديو صالحة.');
  }

  // Extract media from top-level or settings fallback
  let media = parsed.media || null;
  if (!media && settings.media) {
    media = typeof settings.media === 'string' ? { type: 'image', dataUrl: settings.media } : settings.media;
  }

  // Extract logo from top-level or settings fallback
  let logo = parsed.logo || null;
  if (!logo && settings.logo) {
    logo = typeof settings.logo === 'string' ? { type: 'image', dataUrl: settings.logo } : settings.logo;
  }

  return {
    valid: true,
    version: parsed.version || '1.0.0',
    metadata: parsed.metadata || { title: settings.nm || 'hood-project', lang: settings.lang || 'en', mode: 'image' },
    settings,
    media,
    logo
  };
}

/**
 * Convert bundle to downloadable Blob.
 */
export function bundleToBlob(bundle) {
  const jsonStr = JSON.stringify(bundle, null, 2);
  return new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
}
