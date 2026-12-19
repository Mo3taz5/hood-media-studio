/**
 * Hood Media Studio - Deterministic Frame-by-Frame Video Rendering Engine
 * Inspired by Adobe Premiere Pro and After Effects offline render pipelines.
 *
 * Utilizes WebCodecs (VideoEncoder, VideoFrame) and lightweight muxers (mp4-muxer, webm-muxer)
 * to render video decoupled from wall-clock time. Every single frame is sampled at exact
 * mathematical timestamps, guaranteeing zero dropped frames, zero stutter, and pristine
 * 60fps/30fps smoothness even under 100% CPU/GPU workload.
 */

import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';

/**
 * Checks whether the browser supports the WebCodecs VideoEncoder and VideoFrame APIs.
 *
 * @returns {boolean} True if WebCodecs is available in the current environment
 */
export function isWebCodecsSupported() {
  return typeof window !== 'undefined' &&
    typeof window.VideoEncoder === 'function' &&
    typeof window.VideoFrame === 'function';
}

/**
 * Checks whether the browser supports the WebCodecs AudioEncoder and AudioData APIs.
 *
 * @returns {boolean} True if AudioEncoder is available
 */
export function isAudioEncoderSupported() {
  return typeof window !== 'undefined' &&
    typeof window.AudioEncoder === 'function' &&
    typeof window.AudioData === 'function';
}

/**
 * Computes the total number of frames required to render a given duration at the specified FPS.
 * Follows NLE standards: totalFrames = round(duration * fps).
 *
 * @param {number} duration Video duration in seconds
 * @param {number} fps Target frame rate (e.g. 30, 60)
 * @returns {number} Integer total frame count (minimum 1)
 */
export function computeTotalRenderFrames(duration, fps) {
  const dur = Math.max(0, Number(duration) || 0);
  const rate = Math.max(1, Number(fps) || 30);
  return Math.max(1, Math.round(dur * rate));
}

/**
 * Returns exact mathematical timestamps for a given frame index.
 *
 * @param {number} frameIndex 0-indexed frame number
 * @param {number} fps Frame rate
 * @returns {{ frameIndex: number, seconds: number, microseconds: number }}
 */
export function getExactFrameTimestamp(frameIndex, fps) {
  const idx = Math.max(0, Number(frameIndex) || 0);
  const rate = Math.max(1, Number(fps) || 30);
  const seconds = idx / rate;
  const microseconds = Math.round(idx * (1_000_000 / rate));
  return {
    frameIndex: idx,
    seconds,
    microseconds
  };
}

/**
 * Clamps and validates target framerate.
 *
 * @param {number|string} fps Input frame rate
 * @returns {number} 60, 24, or 30 (default)
 */
export function clampFps(fps) {
  const n = Number(fps);
  if (n === 60) return 60;
  if (n === 24) return 24;
  return 30;
}

/**
 * Resolves the appropriate AVC/H.264 codec string and level based on video dimensions and framerate.
 * Level 3.0 (0x1E) is limited to 414,720 pixels (SD).
 * 1080x1920 (2,088,960 coded area) requires Level 4.2 (0x2A), Level 5.1 (0x33), or Level 5.2 (0x34).
 *
 * @param {number} width
 * @param {number} height
 * @param {number} fps
 * @returns {string} Fully qualified avc1 codec string
 */
export function getAvcCodecString(width = 1080, height = 1920, fps = 30) {
  const w = Number(width) || 1080;
  const h = Number(height) || 1920;
  const area = w * h;
  const rate = Number(fps) || 30;

  // Level 5.2: 4K UHD or high framerate 1080p60+
  if (area > 2088960 || rate > 30) {
    return 'avc1.42E034';
  }
  // Level 5.1: 1080p full HD vertical reel (1080x1920 = 2,073,600 px)
  if (area > 921600) {
    return 'avc1.42E033';
  }
  // Level 3.1: 720p (1280x720)
  if (area > 414720) {
    return 'avc1.42E01F';
  }
  // Level 3.0: Standard Definition (640x480)
  return 'avc1.42E01E';
}

/**
 * Returns an ordered array of AVC codec candidates for browser capability probing.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} fps
 * @returns {string[]}
 */
export function getAvcCodecCandidates(width = 1080, height = 1920, fps = 30) {
  const primary = getAvcCodecString(width, height, fps);
  const pool = [
    primary,
    'avc1.42E034', // Constrained Baseline Level 5.2
    'avc1.42E033', // Constrained Baseline Level 5.1
    'avc1.42E02A', // Constrained Baseline Level 4.2
    'avc1.4D0033', // Main Profile Level 5.1
    'avc1.640033', // High Profile Level 5.1
    'avc1.4D002A', // Main Profile Level 4.2
    'avc1.64002A', // High Profile Level 4.2
    'avc1.420033', // Baseline Level 5.1
    'avc1.42002A'  // Baseline Level 4.2
  ];
  return Array.from(new Set(pool));
}

/**
 * Resolves VideoEncoder and Muxer configurations ensuring even dimensions (H.264 requirement)
 * and correct codec tokens.
 *
 * @param {object} options
 * @param {number} [options.width=1080] Canvas width
 * @param {number} [options.height=1920] Canvas height
 * @param {number} [options.fps=30] Target framerate
 * @param {number} [options.bitrate=6000000] Target bitrate in bps
 * @param {string} [options.format='mp4'] 'mp4' or 'webm'
 * @param {boolean} [options.isAlpha=false] True if alpha channel transparency is requested
 * @returns {object} Formatted encoder and muxer configurations
 */
export function resolveVideoEncoderConfig({
  width = 1080,
  height = 1920,
  fps = 30,
  bitrate = 6_000_000,
  format = 'mp4',
  isAlpha = false
} = {}) {
  const safeFps = clampFps(fps);
  // H.264/AVC requires dimensions divisible by 2
  const rawW = Number(width) || 1080;
  const rawH = Number(height) || 1920;
  const safeWidth = Math.max(2, Math.floor(rawW / 2) * 2);
  const safeHeight = Math.max(2, Math.floor(rawH / 2) * 2);
  const fmt = String(format || 'mp4').toLowerCase();
  const isMp4 = fmt === 'mp4' && !isAlpha;

  if (isMp4) {
    const avcCodec = getAvcCodecString(safeWidth, safeHeight, safeFps);
    return {
      format: 'mp4',
      encoderConfig: {
        codec: avcCodec,
        width: safeWidth,
        height: safeHeight,
        bitrate: Math.max(500_000, Number(bitrate) || 6_000_000),
        framerate: safeFps,
        hardwareAcceleration: 'no-preference'
      },
      muxerVideoConfig: {
        codec: 'avc',
        width: safeWidth,
        height: safeHeight,
        frameRate: safeFps
      }
    };
  }

  return {
    format: 'webm',
    encoderConfig: {
      codec: 'vp09.00.10.08', // VP9 Profile 0 Level 1.0 8-bit
      width: safeWidth,
      height: safeHeight,
      bitrate: Math.max(500_000, Number(bitrate) || 6_000_000),
      framerate: safeFps,
      ...(isAlpha ? { alpha: 'keep' } : {})
    },
    muxerVideoConfig: {
      codec: 'V_VP9',
      width: safeWidth,
      height: safeHeight,
      frameRate: safeFps,
      ...(isAlpha ? { alpha: true } : {})
    }
  };
}

/**
 * Deterministically seeks an HTMLMediaElement to a precise timestamp and waits
 * until the browser fires 'seeked' and decodes the exact frame. Includes safety timeout.
 *
 * @param {HTMLVideoElement|object} video Video element to seek
 * @param {number} targetTime Target timestamp in seconds
 * @param {number} [timeoutMs=400] Safety timeout in milliseconds
 * @returns {Promise<void>}
 */
export async function seekVideoElementDeterministic(video, targetTime, timeoutMs = 400) {
  if (!video || typeof video.currentTime === 'undefined') {
    return;
  }
  const t = Math.max(0, Number(targetTime) || 0);

  // If already at or extremely close to target time, avoid redundant seek
  if (Math.abs(video.currentTime - t) < 0.005) {
    return;
  }

  return new Promise((resolve) => {
    let timer = null;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (typeof video.removeEventListener === 'function') {
        video.removeEventListener('seeked', onSeeked);
      }
    };

    const onSeeked = () => {
      cleanup();
      resolve();
    };

    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, timeoutMs);

    if (typeof video.addEventListener === 'function') {
      video.addEventListener('seeked', onSeeked, { once: true });
    }

    try {
      video.currentTime = t;
    } catch {
      cleanup();
      resolve();
    }
  });
}

/**
 * Seeks multiple video elements in parallel to a target timestamp.
 *
 * @param {Array<HTMLVideoElement|object>} videoElements
 * @param {number} targetTime
 * @param {number} [timeoutMs=400]
 * @returns {Promise<void>}
 */
export async function seekAllVideoElementsDeterministic(videoElements, targetTime, timeoutMs = 400) {
  if (!Array.isArray(videoElements) || videoElements.length === 0) {
    return;
  }
  const valid = videoElements.filter(v => v && typeof v.currentTime === 'number');
  if (valid.length === 0) return;
  await Promise.all(valid.map(v => seekVideoElementDeterministic(v, targetTime, timeoutMs)));
}

/**
 * Renders video frames deterministically one-by-one and encodes them via WebCodecs.
 * Emulates the offline render pipelines of Premiere Pro and After Effects.
 *
 * @param {object} options
 * @param {HTMLCanvasElement|object} options.canvas Source canvas element
 * @param {number} [options.width] Override canvas width
 * @param {number} [options.height] Override canvas height
 * @param {number} options.duration Total video duration in seconds
 * @param {number} [options.fps=30] Target framerate (30 or 60)
 * @param {number} [options.bitrate=6000000] Target video bitrate in bps
 * @param {string} [options.format='mp4'] 'mp4' or 'webm'
 * @param {boolean} [options.isAlpha=false] True for transparent WebM
 * @param {Array<HTMLVideoElement>} [options.videoElementsToSync=[]] Videos to seek in lockstep
 * @param {Function} options.onRenderFrame Async callback (currentTime, frameIndex, totalFrames) => Promise<void>
 * @param {Function} [options.onProgress] Callback ({ currentFrame, totalFrames, percent, currentTime, totalDuration, fps })
 * @param {AbortSignal} [options.signal] AbortSignal for user cancellation
 * @param {Function} [options.videoEncoderFactory] Test injection factory for VideoEncoder
 * @param {Function} [options.videoFrameFactory] Test injection factory for VideoFrame
 * @param {Function} [options.muxerFactory] Test injection factory for Muxer
 * @returns {Promise<Blob>} Final exported video Blob
 */
export async function renderVideoFrameByFrame({
  canvas,
  width,
  height,
  duration,
  fps = 30,
  bitrate = 6_000_000,
  format = 'mp4',
  isAlpha = false,
  videoElementsToSync = [],
  onRenderFrame,
  onProgress,
  signal,
  videoEncoderFactory = null,
  videoFrameFactory = null,
  muxerFactory = null
}) {
  const cWidth = width || canvas?.width || 1080;
  const cHeight = height || canvas?.height || 1920;
  const config = resolveVideoEncoderConfig({
    width: cWidth,
    height: cHeight,
    fps,
    bitrate,
    format,
    isAlpha
  });

  const totalFrames = computeTotalRenderFrames(duration, config.encoderConfig.framerate);

  let muxer;
  if (typeof muxerFactory === 'function') {
    muxer = muxerFactory(config);
  } else if (config.format === 'mp4') {
    muxer = new Mp4Muxer({
      target: new Mp4ArrayBufferTarget(),
      video: config.muxerVideoConfig,
      fastStart: 'in-memory'
    });
  } else {
    muxer = new WebmMuxer({
      target: new WebmArrayBufferTarget(),
      video: config.muxerVideoConfig
    });
  }

  let encoderError = null;
  const EncoderClass = videoEncoderFactory || (typeof window !== 'undefined' ? window.VideoEncoder : null);
  const FrameClass = videoFrameFactory || (typeof window !== 'undefined' ? window.VideoFrame : null);

  if (!EncoderClass || !FrameClass) {
    throw new Error('WebCodecs (VideoEncoder / VideoFrame) is not supported in this environment.');
  }

  // Probe browser for the highest supported AVC codec profile/level
  if (typeof EncoderClass.isConfigSupported === 'function' && config.format === 'mp4') {
    const candidates = getAvcCodecCandidates(cWidth, cHeight, config.encoderConfig.framerate);
    for (const cand of candidates) {
      try {
        const support = await EncoderClass.isConfigSupported({
          ...config.encoderConfig,
          codec: cand
        });
        if (support && (support.supported || support === true)) {
          config.encoderConfig.codec = cand;
          break;
        }
      } catch {
        // continue to next candidate
      }
    }
  }

  const videoEncoder = new EncoderClass({
    output: (chunk, meta) => {
      if (typeof muxer.addVideoChunk === 'function') {
        muxer.addVideoChunk(chunk, meta);
      }
    },
    error: (err) => {
      encoderError = err;
    }
  });

  if (typeof videoEncoder.configure === 'function') {
    try {
      await videoEncoder.configure(config.encoderConfig);
    } catch (confErr) {
      if (config.format === 'mp4') {
        const fallbackCandidates = getAvcCodecCandidates(cWidth, cHeight, config.encoderConfig.framerate)
          .filter(c => c !== config.encoderConfig.codec);
        let configured = false;
        for (const fallbackCodec of fallbackCandidates) {
          try {
            await videoEncoder.configure({
              ...config.encoderConfig,
              codec: fallbackCodec
            });
            config.encoderConfig.codec = fallbackCodec;
            configured = true;
            break;
          } catch {
            // continue
          }
        }
        if (!configured) {
          throw confErr;
        }
      } else {
        throw confErr;
      }
    }
  }

  const frameDurationMicro = Math.round(1_000_000 / config.encoderConfig.framerate);
  const keyFrameInterval = Math.max(1, config.encoderConfig.framerate * 2);

  // Exact deterministic frame loop
  for (let frameIndex = 0; frameIndex < totalFrames; frameIndex++) {
    if (signal?.aborted) {
      try {
        if (typeof videoEncoder.close === 'function') videoEncoder.close();
      } catch { /* ignore */ }
      const abortErr = new Error('Export aborted by user');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    if (encoderError) {
      try {
        if (typeof videoEncoder.close === 'function') videoEncoder.close();
      } catch { /* ignore */ }
      throw encoderError;
    }

    // Backpressure control: prevent unbounded queue growth
    if (videoEncoder.encodeQueueSize && videoEncoder.encodeQueueSize > 12) {
      await new Promise(r => setTimeout(r, 10));
    }

    const { seconds: currentTime, microseconds: timestamp } = getExactFrameTimestamp(
      frameIndex,
      config.encoderConfig.framerate
    );

    // Step 1: Deterministically seek all active video elements
    if (videoElementsToSync && videoElementsToSync.length > 0) {
      await seekAllVideoElementsDeterministic(videoElementsToSync, currentTime);
    }

    // Step 2: Render frame onto canvas
    if (typeof onRenderFrame === 'function') {
      await onRenderFrame(currentTime, frameIndex, totalFrames);
    }

    // Step 3: Wrap canvas frame with microsecond timestamp
    const frame = new FrameClass(canvas, {
      timestamp,
      duration: frameDurationMicro
    });

    const isKeyFrame = (frameIndex === 0) || (frameIndex % keyFrameInterval === 0);
    videoEncoder.encode(frame, { keyFrame: isKeyFrame });

    if (typeof frame.close === 'function') {
      frame.close();
    }

    // Step 4: Progress notification
    if (typeof onProgress === 'function') {
      const currentCount = frameIndex + 1;
      const percent = Math.min(100, Math.round((currentCount / totalFrames) * 100));
      onProgress({
        currentFrame: currentCount,
        totalFrames,
        percent,
        currentTime,
        totalDuration: duration,
        fps: config.encoderConfig.framerate
      });
    }

    // Step 5: Yield periodically to ensure UI stays interactive
    if (frameIndex % 5 === 0) {
      await new Promise(r => setTimeout(r, 0));
    }
  }

  if (typeof videoEncoder.flush === 'function') {
    await videoEncoder.flush();
  }
  if (typeof videoEncoder.close === 'function') {
    videoEncoder.close();
  }

  if (typeof muxer.finalize === 'function') {
    muxer.finalize();
  }

  const rawBuffer = muxer.target?.buffer || new ArrayBuffer(0);
  const mimeType = config.format === 'mp4' ? 'video/mp4' : 'video/webm';
  return new Blob([rawBuffer], { type: mimeType });
}
