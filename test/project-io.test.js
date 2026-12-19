import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOOD_PROJECT_FORMAT,
  HOOD_PROJECT_VERSION,
  createProjectBundle,
  parseProjectBundle,
  bundleToBlob
} from '../src/lib/project-io.js';

test('project-io: createProjectBundle creates compliant package structure', () => {
  const settings = {
    nm: 'GTA 6 News',
    tg: 'عاجل',
    cc: '#ff4d5e',
    lang: 'ar',
    segs: [{ t: 0, h: 'عنوان *الخبر*', d: 'التفاصيل هنا' }]
  };

  const fakeDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const fakeLogoUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAAUSURBVBhXY/jPwPD/PwMDAwMDAwMBFgHzG982bAAAAABJRU5ErkJggg==';

  const bundle = createProjectBundle({
    title: 'GTA 6 Special',
    lang: 'ar',
    mode: 'image',
    settings
  }, fakeDataUrl, fakeLogoUrl);

  assert.strictEqual(bundle.format, HOOD_PROJECT_FORMAT);
  assert.strictEqual(bundle.version, HOOD_PROJECT_VERSION);
  assert.strictEqual(bundle.metadata.title, 'GTA 6 Special');
  assert.strictEqual(bundle.metadata.lang, 'ar');
  assert.strictEqual(bundle.settings.nm, 'GTA 6 News');
  assert.strictEqual(bundle.media.type, 'image');
  assert.strictEqual(bundle.media.dataUrl, fakeDataUrl);
  assert.strictEqual(bundle.logo.type, 'image');
  assert.strictEqual(bundle.logo.dataUrl, fakeLogoUrl);
  assert.ok(bundle.timestamp > 0);
  assert.ok(bundle.created);
});

test('project-io: parseProjectBundle validates and parses .hood format cleanly with media and logo', () => {
  const jsonStr = JSON.stringify({
    format: HOOD_PROJECT_FORMAT,
    version: '1.0.0',
    metadata: { title: 'Test Project', lang: 'en', mode: 'image' },
    settings: {
      nm: 'Test Name',
      segs: [{ t: 0, h: 'Headline', d: 'Details' }]
    },
    media: {
      type: 'image',
      dataUrl: 'data:image/png;base64,1234'
    },
    logo: {
      type: 'image',
      dataUrl: 'data:image/png;base64,5678'
    }
  });

  const parsed = parseProjectBundle(jsonStr);
  assert.strictEqual(parsed.valid, true);
  assert.strictEqual(parsed.metadata.title, 'Test Project');
  assert.strictEqual(parsed.settings.nm, 'Test Name');
  assert.strictEqual(parsed.media.dataUrl, 'data:image/png;base64,1234');
  assert.strictEqual(parsed.logo.dataUrl, 'data:image/png;base64,5678');
});

test('project-io: parseProjectBundle extracts media and logo from settings fallback', () => {
  const jsonStr = JSON.stringify({
    format: HOOD_PROJECT_FORMAT,
    settings: {
      nm: 'Fallback Test',
      media: 'data:image/png;base64,mediaFallback',
      logo: 'data:image/png;base64,logoFallback'
    }
  });

  const parsed = parseProjectBundle(jsonStr);
  assert.strictEqual(parsed.valid, true);
  assert.strictEqual(parsed.media.dataUrl, 'data:image/png;base64,mediaFallback');
  assert.strictEqual(parsed.logo.dataUrl, 'data:image/png;base64,logoFallback');
});

test('project-io: parseProjectBundle rejects invalid or malformed data', () => {
  assert.throws(() => parseProjectBundle(''), /بيانات المشروع فارغة/);
  assert.throws(() => parseProjectBundle('not json at all'), /ملف المشروع تالف/);
  assert.throws(() => parseProjectBundle({ format: 'random' }), /لا يحتوي على إعدادات/);
});

test('project-io: bundleToBlob creates valid Blob instance', () => {
  const bundle = createProjectBundle({ title: 'Blob test' });
  const blob = bundleToBlob(bundle);

  assert.ok(blob instanceof Blob);
  assert.strictEqual(blob.type, 'application/json;charset=utf-8');
});

test('project-io: preserves timelineState across package creation and parsing', () => {
  const timelineState = {
    duration: 15,
    currentTime: 2,
    timeIn: 0,
    timeOut: 15,
    masterVolume: 0.9,
    masterMute: false,
    tracks: {
      v1: { id: 'v1', type: 'video', clips: [{ id: 'c1', name: 'Intro', start: 0, duration: 5 }] },
      v2: { id: 'v2', type: 'video', clips: [{ id: 'c2', name: 'PiP', start: 2, duration: 4 }] }
    }
  };

  const bundle = createProjectBundle({
    title: 'Multi-Track Vid',
    mode: 'video',
    settings: {
      nm: 'Video Post',
      timelineState
    }
  });

  const parsed = parseProjectBundle(bundle);
  assert.strictEqual(parsed.valid, true);
  assert.ok(parsed.settings.timelineState);
  assert.strictEqual(parsed.settings.timelineState.duration, 15);
  assert.strictEqual(parsed.settings.timelineState.tracks.v1.clips[0].name, 'Intro');
  assert.strictEqual(parsed.settings.timelineState.tracks.v2.clips[0].name, 'PiP');
});

test('project-io: preserves video dimensions and export format across project package serialization', () => {
  const bundle = createProjectBundle({
    title: 'Landscape 16:9 Video Post',
    mode: 'video',
    settings: {
      nm: 'GTA 6 YouTube Trailer',
      w: 1920,
      h: 1080,
      fm: '1920x1080',
      videoExportFormat: 'mp4'
    }
  });

  const parsed = parseProjectBundle(bundle);
  assert.strictEqual(parsed.valid, true);
  assert.strictEqual(parsed.settings.w, 1920);
  assert.strictEqual(parsed.settings.h, 1080);
  assert.strictEqual(parsed.settings.fm, '1920x1080');
  assert.strictEqual(parsed.settings.videoExportFormat, 'mp4');
});

test('project-io: preserves templateElements across project package serialization', () => {
  const customTemplateElements = {
    brand: { xOffset: 45, yOffset: -20, scale: 1.15, align: 'auto', visible: true, anchor: 'auto' },
    tag: { xOffset: -30, yOffset: 15, scale: 1.0, align: 'auto', visible: true, anchor: 'auto' },
    source: { xOffset: 0, yOffset: 0, scale: 0.9, align: 'auto', visible: false, anchor: 'auto' },
    headline: { xOffset: 10, yOffset: -50, scale: 1.05, align: 'center', visible: true, anchor: 'auto' },
    details: { xOffset: -15, yOffset: 25, scale: 0.95, align: 'right', visible: true, anchor: 'auto' },
    platforms: { xOffset: 60, yOffset: 0, scale: 1.2, align: 'auto', visible: true, anchor: 'auto' },
    footer: { xOffset: 0, yOffset: -15, scale: 1.0, align: 'auto', visible: true, anchor: 'auto' },
  };

  const bundle = createProjectBundle({
    title: 'Custom Elements Layout Project',
    mode: 'image',
    settings: {
      nm: 'Custom Layout Post',
      templateElements: customTemplateElements,
    }
  });

  const parsed = parseProjectBundle(bundle);
  assert.strictEqual(parsed.valid, true);
  assert.ok(parsed.settings.templateElements);
  assert.strictEqual(parsed.settings.templateElements.brand.xOffset, 45);
  assert.strictEqual(parsed.settings.templateElements.brand.yOffset, -20);
  assert.strictEqual(parsed.settings.templateElements.brand.scale, 1.15);
  assert.strictEqual(parsed.settings.templateElements.source.visible, false);
  assert.strictEqual(parsed.settings.templateElements.headline.align, 'center');
});


