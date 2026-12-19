import test from 'node:test';
import assert from 'node:assert/strict';

import { rgb, toHex, mix, hexA, lum, rgb2hsl, hsl2hex } from '../src/lib/color.js';
import { parseH, serH, splitTokenPunctuation } from '../src/lib/richtext.js';
import { saveSettings, loadSettings, clearSettings, createDebouncedSaver } from '../src/lib/storage.js';

test('color utilities: rgb and toHex conversions', () => {
  const c = rgb('#7c6fff');
  assert.deepEqual(c, [124, 111, 255]);
  assert.equal(toHex([124, 111, 255]), '#7c6fff');
});

test('color utilities: mix and hexA', () => {
  const mixed = mix('#000000', '#ffffff', 0.5);
  assert.equal(mixed, '#808080');
  const rgba = hexA('#7c6fff', 0.5);
  assert.equal(rgba, 'rgba(124,111,255,0.5)');
});

test('color utilities: luminance calculation', () => {
  const lDark = lum('#000000');
  const lWhite = lum('#ffffff');
  assert.equal(lDark, 0);
  assert.equal(lWhite, 1);
  assert.ok(lum('#7c6fff') > 0.3);
});

test('color utilities: rgb2hsl and hsl2hex roundtrip', () => {
  const [h, s, l] = rgb2hsl(124, 111, 255);
  assert.ok(h > 0 && h < 1);
  assert.ok(s > 0 && s <= 1);
  assert.ok(l > 0 && l <= 1);
  const hex = hsl2hex(h, s, l);
  const back = rgb(hex);
  assert.ok(Math.abs(back[0] - 124) <= 2);
  assert.ok(Math.abs(back[1] - 111) <= 2);
  assert.ok(Math.abs(back[2] - 255) <= 2);
});

test('richtext parser: basic text, bold tag, and colored word tags', () => {
  const tokens = parseH('خبر *عاجل* عن {1|GTA6}');
  assert.ok(tokens.length >= 4);
  const starToken = tokens.find(t => t[0] === 'عاجل');
  assert.ok(starToken);
  assert.equal(starToken[1], 'h');
  const tagToken = tokens.find(t => t[0] === 'GTA6');
  assert.ok(tagToken);
  assert.equal(tagToken[1], 1);
});

test('richtext serializer: roundtrip formatting', () => {
  const original = 'خبر *عاجل* {2|جديد}';
  const parsed = parseH(original);
  const serialized = serH(parsed);
  assert.ok(serialized.includes('*عاجل*'));
  assert.ok(serialized.includes('{2|جديد}'));
});

test('richtext serializer: attaches punctuation without extra spaces (? and !)', () => {
  const case1 = parseH('IS IT {1|REAL}?');
  assert.equal(serH(case1), 'IS IT {1|REAL}?');

  const case2 = parseH('IS IT *CONFIRMED*?!');
  assert.equal(serH(case2), 'IS IT *CONFIRMED*?!');

  const case3 = parseH('PORT IS {2|ALMOST}!! FINISHED');
  assert.equal(serH(case3), 'PORT IS {2|ALMOST}!! FINISHED');

  const case4 = parseH('هل هذا *حقيقي*؟ نعم!');
  assert.equal(serH(case4), 'هل هذا *حقيقي*؟ نعم!');
});

test('splitTokenPunctuation: cleanly separates trailing punctuation from word token', () => {
  const t1 = splitTokenPunctuation(['ALMOST!!', 2, 10, 18]);
  assert.equal(t1.length, 2);
  assert.deepEqual(t1[0], ['ALMOST', 2, 10, 16]);
  assert.deepEqual(t1[1], ['!!', 2, 16, 18]);

  const t2 = splitTokenPunctuation(['REAL?', null]);
  assert.equal(t2.length, 2);
  assert.deepEqual(t2[0], ['REAL', null]);
  assert.deepEqual(t2[1], ['?', null]);

  const t3 = splitTokenPunctuation(['NORMAL', null]);
  assert.equal(t3.length, 1);
  assert.deepEqual(t3[0], ['NORMAL', null]);
});

test('storage engine: save, load, and clear lifecycle', () => {
  const mockStorage = new Map();
  globalThis.localStorage = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k),
  };

  const dummyState = { nm: 'HOOD MEDIA TEST', cc: '#ff4d5e', segs: [{ t: 0, h: 'Test', d: 'Details' }] };
  const ok = saveSettings(dummyState);
  assert.equal(ok, true);

  const loaded = loadSettings();
  assert.deepEqual(loaded, dummyState);

  clearSettings();
  assert.equal(loadSettings(), null);
});

test('storage engine: debounced saver', async () => {
  const mockStorage = new Map();
  globalThis.localStorage = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k),
  };

  const debounced = createDebouncedSaver(50);
  debounced({ testVal: 1 });
  debounced({ testVal: 2 });
  debounced({ testVal: 3 });

  // Before timer fires
  assert.equal(loadSettings(), null);

  // Wait for debounce delay
  await new Promise(r => setTimeout(r, 80));
  assert.deepEqual(loadSettings(), { testVal: 3 });
});
