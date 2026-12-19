import test from 'node:test';
import assert from 'node:assert/strict';
import { getUiStrings, UI_STRINGS } from '../src/lib/ui-i18n.js';

test('ui-i18n: provides complete translations for English and Arabic', () => {
  assert.ok(UI_STRINGS.en);
  assert.ok(UI_STRINGS.ar);

  const en = getUiStrings('en');
  assert.equal(en.tabs.image, 'Image');
  assert.equal(en.topActions.export, 'Export');
  assert.equal(en.workspaceTabs.newTab, 'New Project');
  assert.equal(en.sidebar.glowOpacity, 'News Accent Ray & Glow Opacity');
  assert.equal(en.sidebar.canvasDimensions, 'Frame Size & Aspect Ratio');
  assert.equal(en.sidebar.dimensions, 'Dimensions (px)');
  assert.equal(en.sidebar.dimW, 'Width W');
  assert.equal(en.sidebar.dimH, 'Height H');

  const ar = getUiStrings('ar');
  assert.equal(ar.tabs.image, 'صورة');
  assert.equal(ar.topActions.export, 'تصدير');
  assert.equal(ar.workspaceTabs.newTab, 'مشروع جديد');
  assert.equal(ar.sidebar.glowOpacity, 'شفافية شعاع وتوهج لون الخبر');
  assert.equal(ar.sidebar.canvasDimensions, 'مقاس وأبعاد الكادر');
  assert.equal(ar.sidebar.dimensions, 'الأبعاد (بكسل)');
  assert.equal(ar.sidebar.dimW, 'العرض W');
  assert.equal(ar.sidebar.dimH, 'الارتفاع H');

  // Fallback to English for other languages
  const fallback = getUiStrings('pt-br');
  assert.equal(fallback.tabs.image, 'Image');
  assert.equal(fallback.workspaceTabs.newTab, 'New Project');
});

test('ui-i18n: provides templateElements translations for English and Arabic', () => {
  const en = getUiStrings('en');
  const ar = getUiStrings('ar');

  assert.ok(en.sidebar.templateElements);
  assert.equal(en.sidebar.templateElements.title, 'Template Elements & Layout');
  assert.equal(en.sidebar.templateElements.interactiveMode, 'Interactive Move Mode');
  assert.equal(en.sidebar.templateElements.selectElement, 'Selected Element:');
  assert.equal(en.sidebar.templateElements.brandElement, 'Brand & Logo');
  assert.equal(en.sidebar.templateElements.tagElement, 'Tag Pill');
  assert.equal(en.sidebar.templateElements.sourceElement, 'Source Badge');
  assert.equal(en.sidebar.templateElements.headlineElement, 'Main Headline');
  assert.equal(en.sidebar.templateElements.detailsElement, 'Detail Cards');
  assert.equal(en.sidebar.templateElements.platformsElement, 'Platform Badges');
  assert.equal(en.sidebar.templateElements.footerElement, 'Footer Handle');
  assert.equal(en.sidebar.templateElements.visible, 'Show Element');
  assert.equal(en.sidebar.templateElements.quickAnchor, 'Quick Anchor');
  assert.equal(en.sidebar.templateElements.resetElement, 'Reset This Element');
  assert.equal(en.sidebar.templateElements.resetAll, 'Reset All Elements');
  assert.equal(en.sidebar.tplGroupMode, 'Multi-Selection & Group Drag Mode (Drag elements together or use nudge buttons)');
  assert.equal(en.sidebar.tplGroupNudge, 'Group Nudge Selected Elements:');
  assert.equal(en.sidebar.tplResetGroup, '↺ Reset Selected Elements');
  assert.equal(en.sidebar.tplDeselectAll, '✕ Clear Selection');

  assert.ok(ar.sidebar.templateElements);
  assert.equal(ar.sidebar.templateElements.title, 'عناصر وتخطيط القالب');
  assert.equal(ar.sidebar.templateElements.interactiveMode, 'تحريك وتحديد عناصر القالب على الكادر');
  assert.equal(ar.sidebar.templateElements.selectElement, 'العنصر المحدد للتعديل:');
  assert.equal(ar.sidebar.templateElements.brandElement, 'الشعار والهوية');
  assert.equal(ar.sidebar.templateElements.tagElement, 'التاغ');
  assert.equal(ar.sidebar.templateElements.sourceElement, 'المصدر');
  assert.equal(ar.sidebar.templateElements.headlineElement, 'العنوان');
  assert.equal(ar.sidebar.templateElements.detailsElement, 'الكروت');
  assert.equal(ar.sidebar.templateElements.platformsElement, 'المنصات');
  assert.equal(ar.sidebar.templateElements.footerElement, 'التذييل');
  assert.equal(ar.sidebar.templateElements.visible, 'إظهار العنصر');
  assert.equal(ar.sidebar.templateElements.quickAnchor, 'إرساء سريع');
  assert.equal(ar.sidebar.templateElements.resetElement, 'إعادة ضبط هذا العنصر');
  assert.equal(ar.sidebar.templateElements.resetAll, 'إعادة ضبط كل مواقع القالب');
  assert.equal(ar.sidebar.tplGroupMode, '🎯 وضع التحديد والتحريك الجماعي (اسحب العناصر معاً على الكادر أو استخدم أزرار التحريك)');
  assert.equal(ar.sidebar.tplGroupNudge, 'تحريك جماعي للعناصر المحددة:');
  assert.equal(ar.sidebar.tplResetGroup, '↺ إعادة ضبط العناصر المحددة');
  assert.equal(ar.sidebar.tplDeselectAll, '✕ إلغاء التحديد');
});
