/**
 * Hood Media Studio - Resilient Media Element Loader & Factory
 * Part of FilmCraft & EffectCraft Video Compositor
 *
 * Provides non-blocking, timeout-bounded loading for video and audio elements.
 * Handles WebM Infinity/NaN durations, corrupted metadata, and Chromium hidden container hangs.
 */

/**
 * Sanitizes a raw filename or path into a human-readable clip title.
 * @param {string|null|undefined} fileName Raw file path or name
 * @param {string} [fallbackName='Media Clip'] Fallback title if filename cannot be parsed
 * @returns {string} Clean display title
 */
export function formatSafeClipName(fileName, fallbackName = 'Media Clip') {
  const safeFallback = (fallbackName && typeof fallbackName === 'string' && fallbackName.trim())
    ? fallbackName.trim()
    : 'Media Clip';

  if (!fileName || typeof fileName !== 'string' || !fileName.trim()) {
    return safeFallback;
  }

  // Trim outer whitespace first
  const trimmed = fileName.trim();

  // Strip directory paths (both Windows backslash and POSIX forward slash)
  const baseName = trimmed.replace(/^.*[\\/]/, '');

  // Strip file extension (.mp4, .webm, .wav, etc.)
  const withoutExt = baseName.replace(/\.[a-zA-Z0-9]+$/, '');

  // Convert underscores and dashes into spaces and collapse multiple delimiters
  const cleaned = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned || safeFallback;
}

/**
 * Creates and probes a media element with strict timeout bounds and fallback values.
 * Never hangs indefinitely or throws unhandled rejections.
 *
 * @param {File|Blob|string|null|undefined} fileOrUrl Media source file, blob, or URL string
 * @param {'video'|'audio'} [type='video'] Media element type
 * @param {object} [options={}] Configuration options
 * @param {object} [options.mockElement=null] Optional mock element for testing
 * @param {number} [options.timeoutMs=800] Timeout window in milliseconds
 * @param {number} [options.defaultVideoDuration=5] Fallback duration for video in seconds
 * @param {number} [options.defaultAudioDuration=3] Fallback duration for audio in seconds
 * @returns {Promise<{ element: HTMLMediaElement|null, duration: number, sourceDuration: number, width: number, height: number, src: string }>}
 */
export function createSafeMediaElement(fileOrUrl, type = 'video', options = {}) {
  const isVideo = type === 'video';
  const defaultDuration = isVideo
    ? (options.defaultVideoDuration || 5)
    : (options.defaultAudioDuration || 3);
  const timeoutMs = options.timeoutMs ?? 800;

  let url = '';
  if (typeof fileOrUrl === 'string') {
    url = fileOrUrl;
  } else if (fileOrUrl && typeof fileOrUrl === 'object') {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        url = URL.createObjectURL(fileOrUrl);
      } catch {
        url = '';
      }
    }
  }

  // If no source and no mock element provided, return safe default object immediately
  if (!url && !options.mockElement) {
    return Promise.resolve({
      element: null,
      duration: defaultDuration,
      sourceDuration: defaultDuration,
      width: 0,
      height: 0,
      src: ''
    });
  }

  let element = options.mockElement || null;
  if (!element && typeof document !== 'undefined') {
    element = isVideo ? document.createElement('video') : document.createElement('audio');
    element.preload = 'auto';
    element.playsInline = true;
    element.muted = Boolean(options.muted);
    element.crossOrigin = 'anonymous';
  }

  // If running in non-DOM environment without mock element
  if (!element) {
    return Promise.resolve({
      element: null,
      duration: defaultDuration,
      sourceDuration: defaultDuration,
      width: 0,
      height: 0,
      src: url
    });
  }

  return new Promise(resolve => {
    let settled = false;
    let timer = null;

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (typeof element.removeEventListener === 'function') {
        element.removeEventListener('loadedmetadata', onLoaded);
        element.removeEventListener('error', onError);
      }
    };

    const extractMetadata = () => {
      let dur = Number(element.duration);
      if (!Number.isFinite(dur) || Number.isNaN(dur) || dur <= 0) {
        dur = defaultDuration;
      }
      const w = Number(element.videoWidth) || 0;
      const h = Number(element.videoHeight) || 0;
      return { dur, w, h };
    };

    const finish = (fallback = false) => {
      if (settled) return;
      settled = true;
      cleanup();

      const { dur, w, h } = extractMetadata();
      resolve({
        element,
        duration: fallback ? defaultDuration : dur,
        sourceDuration: fallback ? defaultDuration : dur,
        width: fallback ? 0 : w,
        height: fallback ? 0 : h,
        src: url || element.src || ''
      });
    };

    const onLoaded = () => finish(false);
    const onError = () => finish(true);

    if (typeof element.addEventListener === 'function') {
      element.addEventListener('loadedmetadata', onLoaded);
      element.addEventListener('error', onError);
    }

    // Race timeout window to guarantee never hanging
    timer = setTimeout(() => {
      finish(false);
    }, timeoutMs);

    // If metadata was already available on an existing DOM element (readyState >= 1)
    if (typeof element.readyState === 'number' && element.readyState >= 1) {
      if (Number.isFinite(element.duration) && element.duration > 0) {
        Promise.resolve().then(() => finish(false));
      }
    }

    // Attach src if not already present
    if (url && element.src !== url) {
      try {
        element.src = url;
      } catch {
        finish(true);
      }
    }
  });
}

/**
 * Clones or creates an independent media element from an existing media element or source.
 * Guarantees that split clips and duplicates possess distinct DOM media elements,
 * preventing play/pause race conditions and Chromium decoder thread starvation.
 *
 * @param {HTMLMediaElement|null} origElement Existing media element
 * @param {string} [src=''] Media source URL
 * @param {'video'|'audio'} [type='video'] Media element type
 * @param {object} [options={}] Options
 * @returns {HTMLMediaElement|null} Cloned media element
 */
export function cloneSafeMediaElement(origElement, src = '', type = 'video', options = {}) {
  const isVideo = type === 'video';
  const targetSrc = src || origElement?.src || '';

  if (typeof document === 'undefined') {
    return origElement ? { ...origElement } : null;
  }

  const el = isVideo ? document.createElement('video') : document.createElement('audio');
  el.preload = origElement?.preload || 'auto';
  el.playsInline = true;
  el.muted = origElement ? origElement.muted : Boolean(options.muted);
  el.crossOrigin = origElement?.crossOrigin || 'anonymous';
  if (targetSrc) {
    el.src = targetSrc;
  }

  const pool = document.getElementById('hoodMediaPool') || document.body;
  if (pool && typeof pool.appendChild === 'function') {
    pool.appendChild(el);
  }

  return el;
}
