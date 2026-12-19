import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LANGUAGES,
  getLanguage,
  getSupportedLanguages,
  loadLanguageFont,
  getLayoutCoordinates,
  multiLangWrap,
  multiLangHwrap,
  detectTextDirection,
} from '../src/lib/i18n-templates.js';

test('i18n-templates: all 6 gaming news languages are registered with proper metadata', () => {
  const supported = getSupportedLanguages();
  assert.equal(supported.length, 6);
  assert.equal(LANGUAGES.length, 6);

  const ids = supported.map(l => l.id);
  assert.deepEqual(ids, ['ar', 'en', 'pt-br', 'es', 'hi', 'zh']);

  // Verify individual language configs
  const ar = supported.find(l => l.id === 'ar');
  assert.equal(ar.dir, 'rtl');
  assert.equal(ar.tag, 'عاجل');
  assert.equal(ar.source, 'المصدر: ');
  assert.ok(ar.font.includes('Cairo'));

  const en = supported.find(l => l.id === 'en');
  assert.equal(en.dir, 'ltr');
  assert.equal(en.tag, 'BREAKING');
  assert.equal(en.source, 'SOURCE: ');
  assert.ok(en.font.includes('Anton'));

  const ptBr = supported.find(l => l.id === 'pt-br');
  assert.equal(ptBr.dir, 'ltr');
  assert.equal(ptBr.tag, 'URGENTE');
  assert.equal(ptBr.source, 'FONTE: ');
  assert.ok(ptBr.font.includes('Anton'));

  const es = supported.find(l => l.id === 'es');
  assert.equal(es.dir, 'ltr');
  assert.equal(es.tag, 'ÚLTIMA HORA');
  assert.equal(es.source, 'FUENTE: ');
  assert.ok(es.font.includes('Anton'));

  const hi = supported.find(l => l.id === 'hi');
  assert.equal(hi.dir, 'ltr');
  assert.equal(hi.tag, 'ताज़ा खबर');
  assert.equal(hi.source, 'स्रोत: ');
  assert.ok(hi.font.includes('Noto Sans Devanagari'));

  const zh = supported.find(l => l.id === 'zh');
  assert.equal(zh.dir, 'ltr');
  assert.equal(zh.tag, '快讯');
  assert.equal(zh.source, '来源: ');
  assert.ok(zh.font.includes('Noto Sans SC'));
});

test('i18n-templates: getLanguage retrieves target and cleanly falls back to Arabic', () => {
  // Direct matches
  assert.equal(getLanguage('ar').id, 'ar');
  assert.equal(getLanguage('en').id, 'en');
  assert.equal(getLanguage('pt-br').id, 'pt-br');
  assert.equal(getLanguage('es').id, 'es');
  assert.equal(getLanguage('hi').id, 'hi');
  assert.equal(getLanguage('zh').id, 'zh');

  // Case insensitivity
  assert.equal(getLanguage('PT-BR').id, 'pt-br');
  assert.equal(getLanguage('En').id, 'en');
  assert.equal(getLanguage('ZH').id, 'zh');

  // Fallbacks to 'ar'
  assert.equal(getLanguage('de').id, 'ar');
  assert.equal(getLanguage('fr').id, 'ar');
  assert.equal(getLanguage('').id, 'ar');
  assert.equal(getLanguage(null).id, 'ar');
  assert.equal(getLanguage(undefined).id, 'ar');
});

test('i18n-templates: getLayoutCoordinates computes mirrored RTL coordinates', () => {
  const coords = getLayoutCoordinates('ar', {
    W: 1080,
    H: 1350,
    margin: 16,
    topOffset: 0,
    bottomOffset: 0,
    brandWidth: 320,
    brandHeight: 116,
    tagWidth: 240,
    sourceWidth: 260,
  });

  assert.equal(coords.isRtl, true);
  assert.equal(coords.dir, 'rtl');
  assert.equal(coords.canvasDirection, 'rtl');
  assert.equal(coords.textAlign, 'right');
  assert.equal(coords.headlineAlign, 'right');

  // Brand Box: Right side in RTL (W - margin - 18 - brandWidth) -> 1080 - 16 - 18 - 320 = 726
  assert.equal(coords.brandBox.x, 726);
  assert.equal(coords.brandBox.y, 34); // margin + 18
  assert.equal(coords.brandBox.width, 320);
  assert.equal(coords.brandBox.height, 116);

  // Tag Pill: Top-left in RTL (margin + 18) -> 16 + 18 = 34
  assert.equal(coords.tagPill.x, 34);
  assert.equal(coords.tagPill.y, 34);
  assert.equal(coords.tagPill.textX, 34 + 120);

  // Source Badge: Below tag pill, left in RTL (margin + 18) -> 34
  assert.equal(coords.sourceBadge.x, 34);
  assert.equal(coords.sourceBadge.y, 112); // margin + 96 = 16 + 96 = 112

  // Footer: Handle at left (margin + 44) -> 60, align left
  assert.equal(coords.footer.handle.x, 60);
  assert.equal(coords.footer.handle.align, 'left');

  // Footer: Platforms at right (W - margin - 44 - 46 - n * 150) -> 1080 - 16 - 44 - 46 = 974
  assert.equal(coords.footer.platforms.getX(0), 974);
  assert.equal(coords.footer.platforms.getX(1), 974 - 150);
  assert.equal(coords.footer.platforms.align, 'right');
});

test('i18n-templates: getLayoutCoordinates computes mirrored LTR coordinates', () => {
  const coords = getLayoutCoordinates('en', {
    W: 1080,
    H: 1350,
    margin: 16,
    topOffset: 0,
    bottomOffset: 0,
    brandWidth: 320,
    brandHeight: 116,
    tagWidth: 240,
    sourceWidth: 260,
  });

  assert.equal(coords.isRtl, false);
  assert.equal(coords.dir, 'ltr');
  assert.equal(coords.canvasDirection, 'ltr');
  assert.equal(coords.textAlign, 'left');
  assert.equal(coords.headlineAlign, 'left');

  // Brand Box: Left side in LTR (margin + 18) -> 16 + 18 = 34
  assert.equal(coords.brandBox.x, 34);
  assert.equal(coords.brandBox.y, 34);
  assert.equal(coords.brandBox.width, 320);

  // Tag Pill: Top-right in LTR (W - margin - 18 - tagWidth) -> 1080 - 16 - 18 - 240 = 806
  assert.equal(coords.tagPill.x, 806);
  assert.equal(coords.tagPill.y, 34);
  assert.equal(coords.tagPill.textX, 806 + 120);

  // Source Badge: Top-right in LTR (W - margin - 18 - sourceWidth) -> 1080 - 16 - 18 - 260 = 786
  assert.equal(coords.sourceBadge.x, 786);
  assert.equal(coords.sourceBadge.y, 112);

  // Footer: Handle at right (W - margin - 44) -> 1080 - 16 - 44 = 1020, align right
  assert.equal(coords.footer.handle.x, 1020);
  assert.equal(coords.footer.handle.align, 'right');

  // Footer: Platforms at left (margin + 44 + 46 + n * 150) -> 16 + 44 + 46 = 106
  assert.equal(coords.footer.platforms.getX(0), 106);
  assert.equal(coords.footer.platforms.getX(1), 106 + 150);
  assert.equal(coords.footer.platforms.align, 'left');
});

test('i18n-templates: getLayoutCoordinates respects language object input and vertical offsets', () => {
  const langObj = getLanguage('es');
  const coords = getLayoutCoordinates(langObj, {
    topOffset: 150,
    bottomOffset: 280,
    margin: 20,
    brandWidth: 300,
    tagWidth: 200,
    sourceWidth: 220,
  });

  assert.equal(coords.lang.id, 'es');
  assert.equal(coords.isRtl, false);

  // Check top offset addition
  assert.equal(coords.brandBox.y, 20 + 18 + 150);
  assert.equal(coords.tagPill.y, 20 + 18 + 150);
  assert.equal(coords.sourceBadge.y, 20 + 96 + 150);

  // Check bottom offset addition
  const expectedFy = 1350 - 20 - 62 - 280;
  assert.equal(coords.footer.y, expectedFy);
  assert.equal(coords.footer.handle.y, expectedFy + 6);
  assert.equal(coords.footer.platforms.y, expectedFy + 4);
});

test('i18n-templates: loadLanguageFont gracefully handles headless environments', async () => {
  // In Node environment without document.fonts, returns empty array without throwing
  const loaded = await loadLanguageFont('en');
  assert.deepEqual(loaded, []);

  // When document.fonts is mocked
  const calls = [];
  globalThis.document = {
    fonts: {
      load: async font => {
        calls.push(font);
        return [{ family: font }];
      },
    },
  };

  const mockedLoaded = await loadLanguageFont('hi');
  assert.equal(mockedLoaded.length, 2);
  assert.ok(calls.some(c => c.includes('Noto Sans Devanagari')));

  // Cleanup mock
  delete globalThis.document;
});

test('i18n-templates: all 6 languages have flag, lhFactor, and gaming news samples', () => {
  LANGUAGES.forEach(lang => {
    assert.ok(lang.flag, `Language ${lang.id} must have flag`);
    assert.ok(typeof lang.lhFactor === 'number' && lang.lhFactor >= 1.15, `Language ${lang.id} must have valid lhFactor`);
    assert.ok(lang.sample && typeof lang.sample.h === 'string' && lang.sample.h.length > 0, `Language ${lang.id} must have sample headline`);
    assert.ok(lang.sample && typeof lang.sample.d === 'string' && lang.sample.d.length > 0, `Language ${lang.id} must have sample detail`);
    // Sample headline should contain rich text markup
    assert.ok(lang.sample.h.includes('*'), `Language ${lang.id} sample headline should include rich text formatting`);
  });
});

test('i18n-templates: multiLangWrap wraps English and Arabic text by words', () => {
  const dummyMeasure = txt => txt.length * 10;
  // English wrapping
  const enLines = multiLangWrap('First Second Third Fourth Fifth', '30px font', 160, dummyMeasure, 'en');
  assert.ok(enLines.length >= 2);
  assert.equal(enLines.join(' '), 'First Second Third Fourth Fifth');

  // Arabic wrapping
  const arLines = multiLangWrap('السطر الأول من الخبر السطر الثاني للتفاصيل', '30px font', 180, dummyMeasure, 'ar');
  assert.ok(arLines.length >= 2);
  assert.equal(arLines.join(' '), 'السطر الأول من الخبر السطر الثاني للتفاصيل');
});

test('i18n-templates: multiLangWrap wraps CJK text character-by-character without artificial spaces', () => {
  const dummyMeasure = txt => txt.length * 20;
  const cjkText = '赛博朋克新作重大更新上线包含全新光线追踪模式';
  const cjkLines = multiLangWrap(cjkText, '30px font', 120, dummyMeasure, 'zh');
  assert.ok(cjkLines.length >= 3);
  // Rejoining lines should produce the original text without injected spaces
  assert.equal(cjkLines.join(''), cjkText);
});

test('i18n-templates: multiLangHwrap tokenizes and wraps rich text correctly', () => {
  const dummyMeasure = txt => txt.length * 10;
  // Arabic rich-text
  const arHL = multiLangHwrap('إطلاق *لعبة جديدة* اليوم حصرياً', 50, 180, 'Cairo', dummyMeasure, 'ar');
  assert.ok(arHL.length >= 2);
  // Flatten words
  const allArWords = arHL.flat();
  assert.ok(allArWords.some(([w, f]) => w === 'لعبة' && (f === 'h' || f === 1)));
  assert.ok(allArWords.some(([w, f]) => w === 'جديدة' && (f === 'h' || f === 1)));
  assert.ok(allArWords.some(([w, f]) => w === 'إطلاق' && f === null));

  // CJK rich-text
  const zhHL = multiLangHwrap('最终幻想 *重制版* 开启测试', 50, 60, 'Noto Sans SC', dummyMeasure, 'zh');
  assert.ok(zhHL.length >= 2);
  const allZhWords = zhHL.flat();
  assert.ok(allZhWords.some(([w, f]) => (w === '重' || w === '制' || w === '版') && (f === 'h' || f === 1)));
});

test('i18n-templates: detectTextDirection accurately identifies script direction', () => {
  // English / Latin script with punctuation and numbers
  assert.equal(detectTextDirection('PC {4|PS5} PORT IS {2|ALMOST!!} FINISHED'), 'ltr');
  assert.equal(detectTextDirection('IS IT REAL?'), 'ltr');
  assert.equal(detectTextDirection('WHAT A GAME!! 2026'), 'ltr');

  // Arabic script
  assert.equal(detectTextDirection('تسريب ضخم يكشف عن *موعد إطلاق* لعبة GTA 6'), 'rtl');
  assert.equal(detectTextDirection('هل هذا حقيقي؟'), 'rtl');

  // Neutral / Fallback
  assert.equal(detectTextDirection('12345', 'ltr'), 'ltr');
  assert.equal(detectTextDirection('', 'rtl'), 'rtl');
});

test('i18n-templates: LTR rich text tokens maintain forward left-to-right order without collision', () => {
  const dummyMeasure = txt => txt.length * 12;
  const input = 'YOU CAN {5|NOW RUN WIDNOWS} {4|7 ON PS5} 🤯 🤯 🤯 🤯';
  assert.equal(detectTextDirection(input), 'ltr');

  const wrapped = multiLangHwrap(input, 60, 250, 'Impact', dummyMeasure, 'en');
  assert.ok(wrapped.length >= 2);

  // Line 1 tokens must start with 'YOU' and 'CAN' followed by 'NOW'
  const line0Words = wrapped[0].map(([w]) => w);
  assert.equal(line0Words[0], 'YOU');
  assert.equal(line0Words[1], 'CAN');
  assert.equal(line0Words[2], 'NOW');

  // Verify LTR layout cursor simulation advances forward (cu += ws + sp)
  const line0 = wrapped[0];
  const ch = [];
  line0.forEach(([w, f]) => {
    const last = ch[ch.length - 1];
    if (last && last.f === f) last.t += ' ' + w;
    else ch.push({ t: w, f });
  });

  const ws = ch.map(c => dummyMeasure(c.t));
  const sp = dummyMeasure(' ');
  let cu = 100;
  const positions = [];
  ch.forEach((c, k) => {
    positions.push(cu);
    cu += ws[k] + (k < ch.length - 1 ? sp : 0);
  });

  // Each chunk in LTR must start strictly after the previous chunk
  for (let k = 1; k < positions.length; k++) {
    assert.ok(positions[k] >= positions[k - 1] + ws[k - 1]);
  }
});
