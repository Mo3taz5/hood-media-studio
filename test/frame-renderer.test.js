import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWebCodecsSupported,
  isAudioEncoderSupported,
  computeTotalRenderFrames,
  getExactFrameTimestamp,
  clampFps,
  getAvcCodecString,
  getAvcCodecCandidates,
  resolveVideoEncoderConfig,
  seekVideoElementDeterministic,
  seekAllVideoElementsDeterministic,
  renderVideoFrameByFrame
} from '../src/lib/frame-renderer.js';

test('isWebCodecsSupported returns false when WebCodecs is not present in Node', () => {
  assert.equal(typeof isWebCodecsSupported(), 'boolean');
  assert.equal(isWebCodecsSupported(), false);
  assert.equal(isAudioEncoderSupported(), false);
});

test('computeTotalRenderFrames computes accurate frame counts', () => {
  assert.equal(computeTotalRenderFrames(10, 30), 300);
  assert.equal(computeTotalRenderFrames(2.5, 60), 150);
  assert.equal(computeTotalRenderFrames(0.5, 24), 12);
  assert.equal(computeTotalRenderFrames(0, 30), 1);
  assert.equal(computeTotalRenderFrames(-5, 30), 1);
  assert.equal(computeTotalRenderFrames(null, 30), 1);
});

test('getExactFrameTimestamp returns microsecond-precise timestamps', () => {
  const f0 = getExactFrameTimestamp(0, 30);
  assert.equal(f0.frameIndex, 0);
  assert.equal(f0.seconds, 0);
  assert.equal(f0.microseconds, 0);

  const f30 = getExactFrameTimestamp(30, 30);
  assert.equal(f30.frameIndex, 30);
  assert.equal(f30.seconds, 1.0);
  assert.equal(f30.microseconds, 1_000_000);

  const f1_60 = getExactFrameTimestamp(1, 60);
  assert.equal(f1_60.frameIndex, 1);
  assert.equal(f1_60.seconds, 1 / 60);
  assert.equal(f1_60.microseconds, Math.round(1_000_000 / 60));
});

test('clampFps validates supported framerates', () => {
  assert.equal(clampFps(60), 60);
  assert.equal(clampFps('60'), 60);
  assert.equal(clampFps(24), 24);
  assert.equal(clampFps(30), 30);
  assert.equal(clampFps(120), 30); // fallback
  assert.equal(clampFps('invalid'), 30);
});

test('getAvcCodecString returns appropriate AVC level for resolution and framerate', () => {
  // SD (<= 414,720 px): Level 3.0
  assert.equal(getAvcCodecString(640, 480, 30), 'avc1.42E01E');
  // 720p (921,600 px): Level 3.1
  assert.equal(getAvcCodecString(1280, 720, 30), 'avc1.42E01F');
  // 1080p full HD vertical reel (1080x1920 = 2,073,600 px) @ 30fps: Level 5.1
  assert.equal(getAvcCodecString(1080, 1920, 30), 'avc1.42E033');
  // 1080p @ 60fps: Level 5.2
  assert.equal(getAvcCodecString(1080, 1920, 60), 'avc1.42E034');
  // 4K (3840x2160): Level 5.2
  assert.equal(getAvcCodecString(3840, 2160, 30), 'avc1.42E034');

  const candidates = getAvcCodecCandidates(1080, 1920, 30);
  assert.ok(candidates.includes('avc1.42E033'));
  assert.ok(candidates.includes('avc1.42E034'));
});

test('resolveVideoEncoderConfig formats MP4 config with even dimensions and Level 5.1 AVC codec', () => {
  const cfg = resolveVideoEncoderConfig({
    width: 1081,
    height: 1919,
    fps: 30,
    bitrate: 8_000_000,
    format: 'mp4'
  });

  assert.equal(cfg.format, 'mp4');
  assert.equal(cfg.encoderConfig.width, 1080, 'Must clamp odd width to even for H.264');
  assert.equal(cfg.encoderConfig.height, 1918, 'Must clamp odd height to even for H.264');
  assert.equal(cfg.encoderConfig.codec, 'avc1.42E033', '1080x1920 requires Level 5.1 codec string to prevent coded area overflow');
  assert.equal(cfg.encoderConfig.framerate, 30);
  assert.equal(cfg.encoderConfig.bitrate, 8_000_000);
  assert.equal(cfg.muxerVideoConfig.codec, 'avc');
  assert.equal(cfg.muxerVideoConfig.width, 1080);
  assert.equal(cfg.muxerVideoConfig.height, 1918);
});

test('resolveVideoEncoderConfig formats WebM config and handles alpha channel', () => {
  const cfgAlpha = resolveVideoEncoderConfig({
    width: 1080,
    height: 1920,
    fps: 60,
    format: 'webm',
    isAlpha: true
  });

  assert.equal(cfgAlpha.format, 'webm');
  assert.equal(cfgAlpha.encoderConfig.codec, 'vp09.00.10.08');
  assert.equal(cfgAlpha.encoderConfig.alpha, 'keep');
  assert.equal(cfgAlpha.muxerVideoConfig.codec, 'V_VP9');
  assert.equal(cfgAlpha.muxerVideoConfig.alpha, true);
});

test('seekVideoElementDeterministic handles immediate match and seeked events', async () => {
  let listeners = {};
  const mockVideo = {
    currentTime: 1.5,
    addEventListener(evt, fn) {
      listeners[evt] = fn;
    },
    removeEventListener(evt) {
      delete listeners[evt];
    }
  };

  // Case 1: already at target time
  await seekVideoElementDeterministic(mockVideo, 1.5);
  assert.equal(mockVideo.currentTime, 1.5);

  // Case 2: seek needed and event fires
  const seekPromise = seekVideoElementDeterministic(mockVideo, 3.2);
  assert.equal(mockVideo.currentTime, 3.2);
  assert.ok(listeners.seeked);
  listeners.seeked(); // simulate browser seeked
  await seekPromise;
});

test('seekAllVideoElementsDeterministic seeks multiple videos in lockstep', async () => {
  const v1 = {
    currentTime: 0,
    addEventListener(evt, fn) { setTimeout(fn, 5); },
    removeEventListener() {}
  };
  const v2 = {
    currentTime: 0,
    addEventListener(evt, fn) { setTimeout(fn, 10); },
    removeEventListener() {}
  };

  await seekAllVideoElementsDeterministic([v1, v2], 4.5);
  assert.equal(v1.currentTime, 4.5);
  assert.equal(v2.currentTime, 4.5);
});

test('renderVideoFrameByFrame executes deterministic render loop with zero dropped frames', async () => {
  const renderedTimestamps = [];
  const framesClosed = [];
  const encodedFrames = [];
  const progressReports = [];

  class MockVideoFrame {
    constructor(canvas, opts) {
      this.canvas = canvas;
      this.timestamp = opts.timestamp;
      this.duration = opts.duration;
      this.closed = false;
    }
    close() {
      this.closed = true;
      framesClosed.push(this.timestamp);
    }
  }

  class MockVideoEncoder {
    constructor({ output }) {
      this.output = output;
      this.configured = false;
      this.flushed = false;
      this.closed = false;
      this.encodeQueueSize = 0;
    }
    configure(cfg) {
      this.configured = true;
      this.cfg = cfg;
    }
    encode(frame, opts) {
      encodedFrames.push({
        timestamp: frame.timestamp,
        isKeyFrame: opts.keyFrame
      });
      // simulate output chunk
      this.output({ data: 'mock_chunk', timestamp: frame.timestamp }, { keyFrame: opts.keyFrame });
    }
    async flush() {
      this.flushed = true;
    }
    close() {
      this.closed = true;
    }
  }

  const chunksAdded = [];
  let finalized = false;
  const mockMuxerFactory = () => ({
    target: { buffer: new Uint8Array([1, 2, 3, 4]).buffer },
    addVideoChunk(chunk, meta) {
      chunksAdded.push({ chunk, meta });
    },
    finalize() {
      finalized = true;
    }
  });

  const mockCanvas = { width: 1080, height: 1920 };
  const fps = 30;
  const duration = 0.2; // 6 frames (0.2 * 30 = 6)

  const blob = await renderVideoFrameByFrame({
    canvas: mockCanvas,
    duration,
    fps,
    bitrate: 6_000_000,
    format: 'mp4',
    onRenderFrame: async (t, idx) => {
      renderedTimestamps.push({ t, idx });
    },
    onProgress: (prog) => {
      progressReports.push(prog);
    },
    videoEncoderFactory: MockVideoEncoder,
    videoFrameFactory: MockVideoFrame,
    muxerFactory: mockMuxerFactory
  });

  // Verify blob returned
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, 'video/mp4');

  // Verify all 6 frames rendered deterministically
  assert.equal(renderedTimestamps.length, 6);
  assert.equal(renderedTimestamps[0].idx, 0);
  assert.equal(renderedTimestamps[0].t, 0);
  assert.equal(renderedTimestamps[5].idx, 5);
  assert.equal(Math.round(renderedTimestamps[5].t * 30), 5);

  // Verify all frames encoded and keyframe applied to frame 0
  assert.equal(encodedFrames.length, 6);
  assert.equal(encodedFrames[0].isKeyFrame, true, 'Frame 0 must be keyframe');

  // Verify zero memory leaks: all VideoFrames closed
  assert.equal(framesClosed.length, 6);

  // Verify progress reached 100%
  assert.ok(progressReports.length >= 6);
  assert.equal(progressReports[progressReports.length - 1].percent, 100);

  // Verify muxer finalized
  assert.equal(chunksAdded.length, 6);
  assert.equal(finalized, true);
});

test('renderVideoFrameByFrame handles abort signal gracefully', async () => {
  const controller = new globalThis.AbortController();

  class MockVideoFrame {
    constructor() {}
    close() {}
  }
  class MockVideoEncoder {
    constructor() {}
    configure() {}
    encode() {}
    close() {}
  }

  const mockCanvas = { width: 1080, height: 1920 };

  let frameCount = 0;
  const renderPromise = renderVideoFrameByFrame({
    canvas: mockCanvas,
    duration: 5,
    fps: 30,
    signal: controller.signal,
    onRenderFrame: async () => {
      frameCount++;
      if (frameCount === 3) {
        controller.abort();
      }
    },
    videoEncoderFactory: MockVideoEncoder,
    videoFrameFactory: MockVideoFrame,
    muxerFactory: () => ({ target: { buffer: new ArrayBuffer(0) }, finalize: () => {} })
  });

  await assert.rejects(renderPromise, { name: 'AbortError' });
});

test('renderVideoFrameByFrame probes EncoderClass.isConfigSupported and selects supported candidate', async () => {
  const probedCodecs = [];
  class MockVideoFrame {
    constructor() {}
    close() {}
  }
  class MockVideoEncoder {
    static async isConfigSupported(cfg) {
      probedCodecs.push(cfg.codec);
      if (cfg.codec === 'avc1.42E02A') {
        return { supported: true };
      }
      return { supported: false };
    }
    constructor({ output }) {
      this.output = output;
    }
    configure(cfg) {
      this.cfg = cfg;
    }
    encode(frame, opts) {
      this.output({ data: 'mock' }, { keyFrame: opts.keyFrame });
    }
    async flush() {}
    close() {}
  }

  const mockCanvas = { width: 1080, height: 1920 };
  const mockMuxerFactory = () => ({
    target: { buffer: new ArrayBuffer(0) },
    addVideoChunk() {},
    finalize() {}
  });

  await renderVideoFrameByFrame({
    canvas: mockCanvas,
    duration: 0.1,
    fps: 30,
    format: 'mp4',
    onRenderFrame: async () => {},
    videoEncoderFactory: MockVideoEncoder,
    videoFrameFactory: MockVideoFrame,
    muxerFactory: mockMuxerFactory
  });

  assert.ok(probedCodecs.length > 1, 'Must probe multiple candidates');
  assert.ok(probedCodecs.includes('avc1.42E033'), 'Must probe initial candidate');
  assert.ok(probedCodecs.includes('avc1.42E02A'), 'Must probe fallback candidates');
});

test('renderVideoFrameByFrame falls back to secondary candidate if configure throws error', async () => {
  const configureAttempts = [];
  class MockVideoFrame {
    constructor() {}
    close() {}
  }
  class MockVideoEncoder {
    constructor({ output }) {
      this.output = output;
    }
    configure(cfg) {
      configureAttempts.push(cfg.codec);
      if (cfg.codec !== 'avc1.42E02A') {
        throw new Error('Unsupported codec level');
      }
    }
    encode(frame, opts) {
      this.output({ data: 'mock' }, { keyFrame: opts.keyFrame });
    }
    async flush() {}
    close() {}
  }

  const mockCanvas = { width: 1080, height: 1920 };
  const mockMuxerFactory = () => ({
    target: { buffer: new ArrayBuffer(0) },
    addVideoChunk() {},
    finalize() {}
  });

  const blob = await renderVideoFrameByFrame({
    canvas: mockCanvas,
    duration: 0.1,
    fps: 30,
    format: 'mp4',
    onRenderFrame: async () => {},
    videoEncoderFactory: MockVideoEncoder,
    videoFrameFactory: MockVideoFrame,
    muxerFactory: mockMuxerFactory
  });

  assert.ok(blob instanceof Blob);
  assert.ok(configureAttempts.length >= 2, 'Should have attempted initial and fallback configure');
  assert.equal(configureAttempts[configureAttempts.length - 1], 'avc1.42E02A');
});
