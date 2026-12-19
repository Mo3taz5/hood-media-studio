import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAMING_HASHTAG_PACKS,
  PLATFORM_LIMITS,
  formatPlatformCaption,
  copyImageBlobToClipboard,
  canUseWebShareWithFiles,
  sharePostViaWebShare,
  buildSocialShareUrls,
  prepareQuickPublish,
  formatDiscordWebhookPayload,
  formatGenericWebhookPayload,
  sendSocialWebhook,
  getPublisherConfig,
  savePublisherConfig
} from '../src/lib/social-publish.js';

const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function setMockNavigator(mockNav) {
  Object.defineProperty(globalThis, 'navigator', {
    value: mockNav,
    configurable: true,
    writable: true,
    enumerable: true
  });
}

function restoreNavigator() {
  if (origNavDesc) {
    Object.defineProperty(globalThis, 'navigator', origNavDesc);
  } else {
    delete globalThis.navigator;
  }
}

test('social-publish: GAMING_HASHTAG_PACKS and PLATFORM_LIMITS are properly configured', () => {
  assert.ok(Array.isArray(GAMING_HASHTAG_PACKS.general));
  assert.ok(Array.isArray(GAMING_HASHTAG_PACKS.playstation));
  assert.ok(Array.isArray(GAMING_HASHTAG_PACKS.xbox));
  assert.ok(Array.isArray(GAMING_HASHTAG_PACKS.pc));
  assert.ok(Array.isArray(GAMING_HASHTAG_PACKS.trending));

  assert.ok(GAMING_HASHTAG_PACKS.general.includes('#Gaming'));
  assert.ok(GAMING_HASHTAG_PACKS.playstation.includes('#PS5'));
  assert.ok(GAMING_HASHTAG_PACKS.xbox.includes('#Xbox'));
  assert.ok(GAMING_HASHTAG_PACKS.pc.includes('#Steam'));
  assert.ok(GAMING_HASHTAG_PACKS.trending.includes('#GTA6'));

  assert.strictEqual(PLATFORM_LIMITS.twitter, 280);
  assert.strictEqual(PLATFORM_LIMITS.x, 280);
  assert.strictEqual(PLATFORM_LIMITS.instagram, 2200);
  assert.strictEqual(PLATFORM_LIMITS.facebook, 63206);
  assert.strictEqual(PLATFORM_LIMITS.threads, 500);
  assert.strictEqual(PLATFORM_LIMITS.general, 1000);
});

test('social-publish: buildSocialShareUrls constructs valid intent URLs with encoded parameters and web links', () => {
  const caption = 'عنوان تجريبي: تسريب لعبة GTA 6! #GTA6 #Gaming';
  const urls = buildSocialShareUrls({ caption });

  assert.ok(urls.twitter.includes('twitter.com/intent/tweet'));
  assert.ok(urls.twitter.includes(encodeURIComponent(caption)));

  assert.ok(urls.x.includes('x.com/intent/post'));
  assert.ok(urls.x.includes(encodeURIComponent(caption)));

  assert.ok(urls.facebook.includes('facebook.com/sharer/sharer.php'));
  assert.ok(urls.facebook.includes(encodeURIComponent(caption)));
  assert.strictEqual(urls.facebookComposer, 'https://www.facebook.com/');
  assert.strictEqual(urls.metaBusinessSuite, 'https://business.facebook.com/latest/composer');

  assert.strictEqual(urls.instagram, 'https://www.instagram.com/');
  assert.strictEqual(urls.instagramWeb, 'https://www.instagram.com/');

  assert.ok(urls.whatsapp.includes('api.whatsapp.com/send'));
  assert.ok(urls.whatsapp.includes(encodeURIComponent(caption)));

  assert.ok(urls.telegram.includes('t.me/share/url'));
  assert.ok(urls.telegram.includes(encodeURIComponent(caption)));

  assert.ok(urls.threads.includes('threads.net/intent/post'));
  assert.ok(urls.bluesky.includes('bsky.app/intent/compose'));
});

test('social-publish: formatPlatformCaption strips rich-text and strictly enforces <= 280 chars on Twitter/X', () => {
  const shortResult = formatPlatformCaption({
    headline: 'تسريب *موعد إطلاق* لعبة GTA 6!',
    tag: 'عاجل',
    details: 'الإطلاق في خريف 2025\nاللعبة تدعم دقة 4K',
    game: 'GTA 6',
    platform: 'twitter'
  });

  assert.ok(shortResult.includes('🚨 [عاجل] تسريب موعد إطلاق لعبة GTA 6!'));
  assert.ok(!shortResult.includes('*')); // Rich text stripped
  assert.ok(shortResult.includes('▪️ الإطلاق في خريف 2025'));
  assert.ok(shortResult.length <= 280);

  // Extremely long headline scenario - should gracefully truncate with ellipsis and preserve hashtags
  const longHeadline = 'تسريب ضخم جداً وغير مسبوق من داخل استوديوهات روكستار جيمز يكشف عن تفاصيل القصة الكاملة وخريطة فايس سيتي الضخمة وتفاصيل اللعب التعاوني ودعم تقنيات تتبع الأشعة المتقدمة والفيزياء الواقعية للمياه والمركبات في لعبة الأكشن والمغامرات المنتظرة عالمياً حول العالم';
  const longResult = formatPlatformCaption({
    headline: longHeadline,
    tag: 'تسريب',
    details: 'تفاصيل إضافية طويلة جداً لن تتسع في التغريدة بالتأكيد',
    game: 'GTA 6',
    platform: 'x'
  });

  assert.ok(longResult.length <= 280, `Expected <= 280 chars, got ${longResult.length}`);
  assert.ok(longResult.includes('…'), 'Should contain ellipsis when truncated');
  assert.ok(longResult.includes('#GTA6') || longResult.includes('#Gaming'));
});

test('social-publish: formatPlatformCaption formats Instagram posts with bullets, CTA, and 10-15 hashtags', () => {
  const caption = formatPlatformCaption({
    headline: 'تأكيد موعد إصدار *Witcher 4*',
    tag: 'رسمي',
    details: 'محرك Unreal Engine 5\nقصة جديدة بالكامل\nبطل جديد للقصة',
    game: 'The Witcher 4',
    platform: 'instagram'
  });

  assert.ok(caption.includes('🚨 [رسمي] تأكيد موعد إصدار Witcher 4 🎮'));
  assert.ok(caption.includes('▪️ محرك Unreal Engine 5'));
  assert.ok(caption.includes('▪️ قصة جديدة بالكامل'));
  assert.ok(caption.includes('▪️ بطل جديد للقصة'));
  assert.ok(caption.includes('🎮 اللعبة: The Witcher 4'));
  assert.ok(caption.includes('💬 شاركونا رأيكم بالتعليقات! هل أنتم متحمسون؟ 👇'));

  const tags = caption.split('\n\n').pop().split(/\s+/).filter(t => t.startsWith('#'));
  assert.ok(tags.length >= 10 && tags.length <= 15, `Expected 10-15 hashtags, got ${tags.length}`);
});

test('social-publish: formatPlatformCaption formats Facebook posts with discussion question and full story', () => {
  const caption = formatPlatformCaption({
    headline: 'كابكوم تعلن تطوير *Resident Evil 9*',
    tag: 'إعلان',
    details: 'عودة شخصية ليون كينيدي\nرعب نفسي وبقاء بجرافيكس خارق',
    game: 'Resident Evil 9',
    platform: 'facebook'
  });

  assert.ok(caption.includes('🚨 [إعلان] كابكوم تعلن تطوير Resident Evil 9'));
  assert.ok(caption.includes('▪️ عودة شخصية ليون كينيدي'));
  assert.ok(caption.includes('▪️ رعب نفسي وبقاء بجرافيكس خارق'));
  assert.ok(caption.includes('🎮 اللعبة: Resident Evil 9'));
  assert.ok(caption.includes('📢 شاركونا رأيكم في التعليقات، وما هي توقعاتكم للعبة؟'));
  assert.ok(caption.includes('#Gaming'));
});

test('social-publish: formatPlatformCaption formats balanced general posts', () => {
  const caption = formatPlatformCaption({
    headline: 'مؤتمر بلايستيشن الجديد',
    tag: 'تغطية',
    details: 'الكشف عن ألعاب جديدة للـ PS5',
    game: 'Spider-Man 3',
    platform: 'general'
  });

  assert.ok(caption.includes('🚨 [تغطية] مؤتمر بلايستيشن الجديد'));
  assert.ok(caption.includes('▪️ الكشف عن ألعاب جديدة للـ PS5'));
  assert.ok(caption.includes('🎮 اللعبة: Spider-Man 3'));
  assert.ok(caption.includes('💬 شاركونا رأيكم في التعليقات!'));
  assert.ok(caption.includes('#Gaming'));
});

test('social-publish: copyImageBlobToClipboard writes PNG item to clipboard and returns true', async () => {
  let writtenItems = null;
  globalThis.ClipboardItem = class MockClipboardItem {
    constructor(data) {
      this.data = data;
    }
  };
  setMockNavigator({
    clipboard: {
      write: async (items) => {
        writtenItems = items;
      }
    }
  });

  try {
    const dummyBlob = new Blob(['fake image data'], { type: 'image/png' });
    const result = await copyImageBlobToClipboard(dummyBlob);

    assert.strictEqual(result, true);
    assert.ok(writtenItems);
    assert.strictEqual(writtenItems.length, 1);
    assert.strictEqual(writtenItems[0].data['image/png'], dummyBlob);
  } finally {
    delete globalThis.ClipboardItem;
    restoreNavigator();
  }
});

test('social-publish: copyImageBlobToClipboard returns false when clipboard is unsupported or throws', async () => {
  assert.strictEqual(await copyImageBlobToClipboard(null), false);

  setMockNavigator({ clipboard: {} });
  try {
    assert.strictEqual(await copyImageBlobToClipboard(new Blob([])), false);
  } finally {
    restoreNavigator();
  }

  globalThis.ClipboardItem = class {};
  setMockNavigator({
    clipboard: {
      write: async () => {
        throw new Error('Permission denied');
      }
    }
  });

  try {
    assert.strictEqual(await copyImageBlobToClipboard(new Blob([])), false);
  } finally {
    delete globalThis.ClipboardItem;
    restoreNavigator();
  }
});

test('social-publish: canUseWebShareWithFiles and sharePostViaWebShare handle native file sharing', async () => {
  let sharedData = null;
  setMockNavigator({
    share: async (data) => {
      sharedData = data;
    },
    canShare: ({ files } = {}) => Boolean(files && files.length > 0)
  });

  const file = new File(['data'], 'test.png', { type: 'image/png' });
  try {
    assert.strictEqual(canUseWebShareWithFiles(file), true);

    const blob = new Blob(['img bytes'], { type: 'image/png' });
    const ok = await sharePostViaWebShare({
      title: 'خبر ألعاب',
      text: 'كابكوم تعلن موعد الإصدار',
      imageBlob: blob,
      fileName: 're9.png'
    });

    assert.strictEqual(ok, true);
    assert.strictEqual(sharedData.title, 'خبر ألعاب');
    assert.strictEqual(sharedData.text, 'كابكوم تعلن موعد الإصدار');
    assert.ok(sharedData.files && sharedData.files.length === 1);
    assert.strictEqual(sharedData.files[0].name, 're9.png');
  } finally {
    restoreNavigator();
  }

  assert.strictEqual(canUseWebShareWithFiles(file), false);
  assert.strictEqual(await sharePostViaWebShare(), false);
});

test('social-publish: prepareQuickPublish coordinates caption copy, image blob copy, and fallback download', async () => {
  let copiedTextValue = '';
  let writtenItems = null;
  let clicked = false;
  let downloadedName = '';

  globalThis.ClipboardItem = class MockClipboardItem {
    constructor(data) { this.data = data; }
  };
  setMockNavigator({
    clipboard: {
      writeText: async (text) => { copiedTextValue = text; },
      write: async (items) => { writtenItems = items; }
    }
  });

  const mockAnchor = {
    href: '',
    download: '',
    click() { clicked = true; }
  };
  globalThis.document = {
    body: {
      appendChild(el) { downloadedName = el.download; },
      removeChild() {}
    },
    createElement(tag) {
      if (tag === 'a') return mockAnchor;
      return {};
    }
  };
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = () => 'blob:mock-url';
  URL.revokeObjectURL = () => {};

  try {
    const blob = new Blob(['png data'], { type: 'image/png' });
    const result = await prepareQuickPublish({
      caption: 'تجربة سريعة للنشر 🎮',
      imageBlob: blob,
      platform: 'x',
      fileName: 'hood-post-test.png'
    });

    assert.strictEqual(result.platform, 'x');
    assert.ok(result.targetUrl.includes('x.com/intent/post'));
    assert.strictEqual(result.metaSuiteUrl, 'https://business.facebook.com/latest/composer');
    assert.strictEqual(result.copiedText, true);
    assert.strictEqual(result.copiedImage, true);
    assert.strictEqual(result.downloaded, true);
    assert.strictEqual(copiedTextValue, 'تجربة سريعة للنشر 🎮');
    assert.strictEqual(downloadedName, 'hood-post-test.png');
    assert.strictEqual(clicked, true);
    assert.ok(writtenItems);
  } finally {
    delete globalThis.ClipboardItem;
    delete globalThis.document;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    restoreNavigator();
  }
});

test('social-publish: formatDiscordWebhookPayload produces valid rich embed structure', () => {
  const payload = formatDiscordWebhookPayload({
    title: 'خبر عاجل: إعلان Resident Evil 9',
    caption: 'كابكوم تؤكد موعد الإصدار الرسمي وميزات الجيل الجديد!',
    game: 'Resident Evil 9',
    tags: 'عاجل',
    accentColor: '#ff4d5e'
  });

  assert.ok(payload.content.includes('Resident Evil 9'));
  assert.strictEqual(Array.isArray(payload.embeds), true);
  assert.strictEqual(payload.embeds.length, 1);

  const embed = payload.embeds[0];
  assert.strictEqual(embed.title, 'خبر عاجل: إعلان Resident Evil 9');
  assert.strictEqual(embed.color, 0xff4d5e); // Hex #ff4d5e parsed to integer
  assert.strictEqual(embed.fields.length, 2);
  assert.strictEqual(embed.fields[0].value, 'Resident Evil 9');
  assert.strictEqual(embed.fields[1].value, 'عاجل');
  assert.ok(embed.footer.text.includes('Hood Media Studio'));
});

test('social-publish: formatGenericWebhookPayload formats JSON correctly for n8n/Make', () => {
  const payload = formatGenericWebhookPayload({
    title: 'إطلاق GTA 5 مجاناً',
    caption: 'سارع بالحصول على نسختك قبل انتهاء العرض!',
    game: 'Grand Theft Auto V',
    tags: 'عرض خاص',
    language: 'ar',
    accentColor: '#2ee59d',
    imageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  });

  assert.strictEqual(payload.source, 'hood-media-studio');
  assert.strictEqual(payload.version, '1.0');
  assert.strictEqual(payload.game, 'Grand Theft Auto V');
  assert.strictEqual(payload.tags, 'عرض خاص');
  assert.strictEqual(payload.accentColor, '#2ee59d');
  assert.strictEqual(payload.language, 'ar');
  assert.ok(payload.image.startsWith('data:image/png;base64,'));
  assert.ok(payload.timestamp);
});

test('social-publish: getPublisherConfig and savePublisherConfig handle localStorage persistence', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: k => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); }
  };

  const initial = getPublisherConfig();
  assert.strictEqual(initial.webhookType, 'discord');
  assert.strictEqual(initial.webhookUrl, '');

  savePublisherConfig({
    webhookUrl: 'https://discord.com/api/webhooks/123/xyz',
    webhookType: 'discord',
    autoCopyCaption: true
  });

  const updated = getPublisherConfig();
  assert.strictEqual(updated.webhookUrl, 'https://discord.com/api/webhooks/123/xyz');
  assert.strictEqual(updated.webhookType, 'discord');
  assert.strictEqual(updated.autoCopyCaption, true);

  delete globalThis.localStorage;
});

test('social-publish: sendSocialWebhook dispatches POST request with correct payload', async () => {
  let calledUrl = '';
  let calledOptions = null;

  const mockFetcher = async (url, opts) => {
    calledUrl = url;
    calledOptions = opts;
    return {
      ok: true,
      status: 204,
      text: async () => ''
    };
  };

  const res = await sendSocialWebhook('https://discord.com/api/webhooks/test', {
    title: 'Test Headline',
    caption: 'Test Caption',
    game: 'Cyberpunk 2077'
  }, {
    type: 'discord',
    fetcher: mockFetcher
  });

  assert.strictEqual(res.success, true);
  assert.strictEqual(res.status, 204);
  assert.strictEqual(calledUrl, 'https://discord.com/api/webhooks/test');
  assert.strictEqual(calledOptions.method, 'POST');
  assert.strictEqual(calledOptions.headers['Content-Type'], 'application/json');

  const body = JSON.parse(calledOptions.body);
  assert.strictEqual(body.embeds[0].title, 'Test Headline');
});

test('social-publish: sendSocialWebhook throws descriptive error when webhook fails', async () => {
  const mockFetcher = async () => {
    return {
      ok: false,
      status: 400,
      text: async () => 'Invalid Webhook Token'
    };
  };

  await assert.rejects(
    async () => {
      await sendSocialWebhook('https://discord.com/api/webhooks/fail', { title: 'Fail' }, { fetcher: mockFetcher });
    },
    /فشل إرسال Webhook \(رمز الاستجابة 400\): Invalid Webhook Token/
  );
});
