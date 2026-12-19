import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cleanAndParseJson,
  getAiConfig,
  saveAiConfig,
  buildGeminiPayload,
  buildOpenRouterPayload,
  validateAiNewsResponse,
  convertImageInputToBase64,
  analyzeGamingNewsImage,
  executeCopilotInstruction,
  SUPPORTED_LANG_IDS,
  AI_CONFIG_KEY,
  DEFAULT_AI_CONFIG,
  GEMINI_MODELS,
} from '../src/lib/ai-agent.js';

test('ai-agent: cleanAndParseJson parses pristine JSON string', () => {
  const payload = { game: 'Grand Theft Auto VI', category: 'LEAK', suggestedAccent: '#ff4d5e' };
  const raw = JSON.stringify(payload);
  const parsed = cleanAndParseJson(raw);
  assert.deepEqual(parsed, payload);
});

test('ai-agent: cleanAndParseJson strips markdown code blocks (```json ... ``` and ``` ... ```)', () => {
  const payload = { game: 'Elden Ring', category: 'UPDATE' };
  const wrappedWithJsonTag = `\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\``;
  assert.deepEqual(cleanAndParseJson(wrappedWithJsonTag), payload);

  const wrappedWithoutTag = `\`\`\`\n${JSON.stringify(payload)}\n\`\`\``;
  assert.deepEqual(cleanAndParseJson(wrappedWithoutTag), payload);
});

test('ai-agent: cleanAndParseJson handles surrounding text and extracts valid JSON', () => {
  const payload = { game: 'Cyberpunk 2077', category: 'RELEASE' };
  const rawWithFluff = `
    Here is the detailed gaming analysis:
    \`\`\`json
    ${JSON.stringify(payload)}
    \`\`\`
    Hope this helps your production broadcast!
  `;
  assert.deepEqual(cleanAndParseJson(rawWithFluff), payload);

  const rawWithoutFences = `Analysis complete: {"game":"DOOM","category":"BREAKING"} - broadcast ready.`;
  assert.deepEqual(cleanAndParseJson(rawWithoutFences), { game: 'DOOM', category: 'BREAKING' });
});

test('ai-agent: cleanAndParseJson throws descriptive error on invalid JSON or non-string input', () => {
  assert.throws(
    () => cleanAndParseJson('invalid { not json at all }'),
    /Failed to parse AI JSON response/
  );

  assert.throws(
    () => cleanAndParseJson(12345),
    /cleanAndParseJson requires a string input/
  );
});

test('ai-agent: getAiConfig and saveAiConfig lifecycle and localStorage persistence', () => {
  const mockStorage = new Map();
  globalThis.localStorage = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k),
  };

  // 1. Initial state defaults
  const initial = getAiConfig();
  assert.equal(initial.provider, 'gemini');
  assert.equal(initial.geminiModel, DEFAULT_AI_CONFIG.geminiModel);
  assert.equal(initial.openrouterModel, DEFAULT_AI_CONFIG.openrouterModel);

  // 2. Save custom config
  const updated = saveAiConfig({
    provider: 'openrouter',
    openrouterKey: 'sk-or-v1-custom-key',
    openrouterModel: 'anthropic/claude-3.5-sonnet',
  });

  assert.equal(updated.provider, 'openrouter');
  assert.equal(updated.openrouterKey, 'sk-or-v1-custom-key');
  assert.equal(updated.openrouterModel, 'anthropic/claude-3.5-sonnet');

  // 3. Verify persistence in localStorage
  assert.ok(mockStorage.has(AI_CONFIG_KEY));
  const retrieved = getAiConfig();
  assert.equal(retrieved.provider, 'openrouter');
  assert.equal(retrieved.openrouterKey, 'sk-or-v1-custom-key');
  assert.equal(retrieved.openrouterModel, 'anthropic/claude-3.5-sonnet');
});

test('ai-agent: getAiConfig resolves fallback from environment variables', () => {
  const mockStorage = new Map();
  globalThis.localStorage = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k),
  };

  const originalProcess = globalThis.process;
  globalThis.process = {
    env: {
      VITE_GEMINI_API_KEY: 'env-gemini-secret-123',
      VITE_OPENROUTER_API_KEY: 'env-openrouter-secret-456',
      VITE_OPENROUTER_MODEL: 'meta-llama/llama-3.2-90b-vision-instruct',
    },
  };

  try {
    const config = getAiConfig();
    assert.equal(config.geminiKey, 'env-gemini-secret-123');
    assert.equal(config.openrouterKey, 'env-openrouter-secret-456');
    assert.equal(config.openrouterModel, 'meta-llama/llama-3.2-90b-vision-instruct');
  } finally {
    globalThis.process = originalProcess;
  }
});

test('ai-agent: buildGeminiPayload creates compliant parts with inline_data', () => {
  const payload = buildGeminiPayload({
    prompt: 'Analyze this screenshot',
    mimeType: 'image/png',
    base64Data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    options: { temperature: 0.1 },
  });

  assert.ok(Array.isArray(payload.contents));
  assert.equal(payload.contents.length, 1);
  const parts = payload.contents[0].parts;
  assert.equal(parts.length, 2);

  // Text part
  assert.equal(parts[0].text, 'Analyze this screenshot');

  // Inline data part
  assert.equal(parts[1].inline_data.mime_type, 'image/png');
  assert.ok(parts[1].inline_data.data.startsWith('iVBORw0KGgo'));

  // Generation config
  assert.equal(payload.generationConfig.temperature, 0.1);
  assert.equal(payload.generationConfig.response_mime_type, 'application/json');
});

test('ai-agent: buildOpenRouterPayload creates compliant messages with image_url', () => {
  const payload = buildOpenRouterPayload({
    prompt: 'Identify the gaming protagonist',
    mimeType: 'image/jpeg',
    base64Data: 'dGVzdC1iYXNlNjQ=',
    model: 'google/gemini-2.0-flash-001',
    options: { temperature: 0.25 },
  });

  assert.equal(payload.model, 'google/gemini-2.0-flash-001');
  assert.equal(payload.temperature, 0.25);
  assert.ok(Array.isArray(payload.messages));
  assert.equal(payload.messages[0].role, 'user');

  const content = payload.messages[0].content;
  assert.equal(content[0].type, 'text');
  assert.equal(content[0].text, 'Identify the gaming protagonist');
  assert.equal(content[1].type, 'image_url');
  assert.equal(content[1].image_url.url, 'data:image/jpeg;base64,dGVzdC1iYXNlNjQ=');
});

test('ai-agent: validateAiNewsResponse validates and guarantees all 6 languages (ar, en, pt-br, es, hi, zh)', () => {
  const mockValid = {
    game: 'Grand Theft Auto VI',
    category: 'BREAKING',
    suggestedAccent: '#ff4d5e',
    socialCaption: 'GTA 6 release date leaked! #Gaming #GTA6',
    tags: {
      ar: 'عاجل',
      en: 'BREAKING',
      'pt-br': 'URGENTE',
      es: 'ÚLTIMA HORA',
      hi: 'ताज़ा खबर',
      zh: '快讯',
    },
    translations: {
      ar: { h: 'الكشف عن *موعد إطلاق* لعبة GTA 6', d: 'روكستار تؤكد نافذة الخريف القادمة.' },
      en: { h: 'GTA 6 *Launch Date* Confirmed', d: 'Rockstar officially confirms fall release window.' },
      'pt-br': { h: 'Data de *Lançamento Oficial* Revelada', d: 'Rockstar confirma janela de lançamento no outono.' },
      es: { h: 'Fecha de *Lanzamiento Oficial* Confirmada', d: 'Rockstar confirma la ventana de lanzamiento.' },
      hi: { h: 'GTA 6 की *रिलीज़ तारीख* घोषित', d: 'रॉकस्टार ने आधिकारिक पुष्टि की।' },
      zh: { h: 'GTA 6 *正式发售窗口* 确定', d: 'R星官方确认秋季发售。' },
    },
  };

  const res = validateAiNewsResponse(mockValid);
  assert.equal(res.game, 'Grand Theft Auto VI');
  assert.equal(res.category, 'BREAKING');
  assert.equal(res.suggestedAccent, '#ff4d5e');
  assert.equal(res.socialCaption, 'GTA 6 release date leaked! #Gaming #GTA6');

  // Verify tags for all 6 languages
  for (const langId of SUPPORTED_LANG_IDS) {
    assert.ok(res.tags[langId], `Missing tag for language: ${langId}`);
  }

  // Verify translations for all 6 languages with h and d
  for (const langId of SUPPORTED_LANG_IDS) {
    assert.ok(res.translations[langId], `Missing translation for language: ${langId}`);
    assert.ok(typeof res.translations[langId].h === 'string' && res.translations[langId].h.length > 0);
    assert.ok(typeof res.translations[langId].d === 'string' && res.translations[langId].d.length > 0);
    assert.ok(res.translations[langId].h.includes('*'), `Headline must contain rich-text *highlight* in ${langId}`);
  }
});

test('ai-agent: validateAiNewsResponse auto-fills missing languages and guarantees rich-text highlights', () => {
  const sparseInput = {
    game: 'Witcher 4',
    category: 'leak',
    suggestedAccent: 'invalid-hex-color',
    translations: {
      en: { h: 'The Next Witcher Enters Full Production', d: 'CD Projekt RED begins active development.' },
    },
  };

  const res = validateAiNewsResponse(sparseInput);
  assert.equal(res.game, 'Witcher 4');
  assert.equal(res.category, 'LEAK');
  assert.equal(res.suggestedAccent, '#7c6fff'); // Fallback hex

  // All 6 languages must still be populated
  for (const langId of SUPPORTED_LANG_IDS) {
    assert.ok(res.translations[langId], `Auto-filled translation missing for ${langId}`);
    assert.ok(res.translations[langId].h.includes('*'), `Headline must contain highlight for ${langId}`);
    assert.ok(res.translations[langId].d.length > 0);
  }
});

test('ai-agent: convertImageInputToBase64 handles Data URL string and Blob instances', async () => {
  // 1. Data URL input
  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const fromDataUrl = await convertImageInputToBase64(dataUrl);
  assert.equal(fromDataUrl.mimeType, 'image/png');
  assert.ok(fromDataUrl.base64Data.startsWith('iVBORw0KGgo'));

  // 2. Blob input
  const blob = new Blob(['sample-pixel-data'], { type: 'image/webp' });
  const fromBlob = await convertImageInputToBase64(blob);
  assert.equal(fromBlob.mimeType, 'image/webp');
  assert.ok(typeof fromBlob.base64Data === 'string' && fromBlob.base64Data.length > 0);
});

test('ai-agent: analyzeGamingNewsImage end-to-end integration with mock fetchers', async () => {
  const dummyPayload = {
    game: 'Half-Life 3',
    category: 'ANNOUNCEMENT',
    suggestedAccent: '#28d7ff',
    socialCaption: 'Valve announces Half-Life 3! #Gaming #HalfLife3',
    tags: {
      ar: 'عاجل',
      en: 'BREAKING',
      'pt-br': 'URGENTE',
      es: 'ÚLTIMA HORA',
      hi: 'ताज़ा खबर',
      zh: '快讯',
    },
    translations: {
      ar: { h: 'الإعلان الرسمي عن *لعبة Half-Life 3*', d: 'فالف تكشف عن مغامرة غوردن فريمان الجديدة.' },
      en: { h: 'Valve Officially Reveals *Half-Life 3*', d: 'Gordon Freeman returns in new flagship title.' },
      'pt-br': { h: 'Valve Revela Oficialmente *Half-Life 3*', d: 'Gordon Freeman retorna.' },
      es: { h: 'Valve Revela Oficialmente *Half-Life 3*', d: 'Gordon Freeman regresa.' },
      hi: { h: 'Valve ने *Half-Life 3* की घोषणा की', d: 'नया गेम जल्द आ रहा है।' },
      zh: { h: 'V社正式公布 *半条命3*', d: '戈登·弗里曼回归。' },
    },
  };

  // 1. Mock Gemini Fetcher
  const mockGeminiFetcher = async (url, opts) => {
    assert.ok(url.includes('generativelanguage.googleapis.com'));
    assert.equal(opts.method, 'POST');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: `\`\`\`json\n${JSON.stringify(dummyPayload)}\n\`\`\`` }],
            },
          },
        ],
      }),
    };
  };

  const geminiRes = await analyzeGamingNewsImage('data:image/png;base64,AAAA', {
    provider: 'gemini',
    apiKey: 'mock-gemini-key',
    fetcher: mockGeminiFetcher,
  });

  assert.equal(geminiRes.game, 'Half-Life 3');
  assert.equal(geminiRes.category, 'ANNOUNCEMENT');
  assert.equal(geminiRes.suggestedAccent, '#28d7ff');
  assert.equal(geminiRes.translations.en.h, 'Valve Officially Reveals *Half-Life 3*');

  // 2. Mock OpenRouter Fetcher
  const mockOpenRouterFetcher = async (url, opts) => {
    assert.ok(url.includes('openrouter.ai'));
    assert.equal(opts.method, 'POST');
    assert.ok(opts.headers.Authorization.includes('mock-openrouter-key'));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify(dummyPayload),
            },
          },
        ],
      }),
    };
  };

  const openRouterRes = await analyzeGamingNewsImage('data:image/png;base64,AAAA', {
    provider: 'openrouter',
    apiKey: 'mock-openrouter-key',
    fetcher: mockOpenRouterFetcher,
  });

  assert.equal(openRouterRes.game, 'Half-Life 3');
  assert.equal(openRouterRes.category, 'ANNOUNCEMENT');
  assert.equal(openRouterRes.translations.ar.h, 'الإعلان الرسمي عن *لعبة Half-Life 3*');
});

test('ai-agent: provider error handling throws informative errors for missing keys or API failures', async () => {
  // Missing Gemini key
  await assert.rejects(
    () => analyzeGamingNewsImage('data:image/png;base64,AAAA', {
      provider: 'gemini',
      apiKey: '',
      config: { geminiKey: '' },
    }),
    /Google Gemini API Key is missing/
  );

  // Missing OpenRouter key
  await assert.rejects(
    () => analyzeGamingNewsImage('data:image/png;base64,AAAA', {
      provider: 'openrouter',
      apiKey: '',
      config: { openrouterKey: '' },
    }),
    /OpenRouter API Key is missing/
  );

  // Failed API call status 429
  const mockRateLimitedFetcher = async () => ({
    ok: false,
    status: 429,
    statusText: 'Too Many Requests',
    text: async () => 'Rate limit exceeded for tier.',
  });

  await assert.rejects(
    () => analyzeGamingNewsImage('data:image/png;base64,AAAA', {
      provider: 'gemini',
      apiKey: 'mock-key',
      fetcher: mockRateLimitedFetcher,
    }),
    /Gemini API error \(Status 429\)/
  );
});

test('ai-agent: validateAiNewsResponse validates and extracts studio tools commands', () => {
  const payloadWithTools = {
    game: 'Cyberpunk 2077',
    category: 'UPDATE',
    tools: [
      { tool: 'setAspectRatio', params: { ratio: '1920' } },
      { tool: 'setAccentColor', params: { color: '#00e5ff' } },
      { tool: 'invalidTool', params: {} },
    ],
  };

  const validated = validateAiNewsResponse(payloadWithTools);
  assert.ok(Array.isArray(validated.tools));
  assert.equal(validated.tools.length, 2);
  assert.equal(validated.tools[0].tool, 'setAspectRatio');
  assert.equal(validated.tools[0].params.ratio, '1920');
  assert.equal(validated.tools[1].tool, 'setAccentColor');
  assert.equal(validated.tools[1].params.color, '#00e5ff');
});

test('ai-agent: executeCopilotInstruction supports text-only prompts without image', async () => {
  const dummyPayload = {
    game: 'Grand Theft Auto VI',
    category: 'BREAKING',
    suggestedAccent: '#ff7700',
    tools: [
      { tool: 'setLanguage', params: { language: 'en' } },
      { tool: 'setVideoPreset', params: { preset: 'cyberpunk' } },
    ],
    translations: {
      en: { h: '*GTA VI* Official Launch Window', d: 'Rockstar Games confirms fall release.' },
      ar: { h: 'نافذة إطلاق *GTA VI* الرسمية', d: 'روكستار جيمز تؤكد موعد الخريف.' },
    },
  };

  let capturedUrl = '';
  let capturedBody = null;
  const mockFetcher = async (url, opts) => {
    capturedUrl = url;
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify(dummyPayload) }],
            },
          },
        ],
      }),
    };
  };

  const res = await executeCopilotInstruction('Set language to English and style to Cyberpunk', {
    provider: 'gemini',
    apiKey: 'mock-gemini-key',
    fetcher: mockFetcher,
  });

  assert.ok(capturedUrl.includes('generateContent'));
  assert.ok(capturedBody.contents[0].parts[0].text.includes('USER COPILOT INSTRUCTION'));
  // Verify that parts has NO inline_data since no image was supplied
  assert.equal(capturedBody.contents[0].parts.length, 1);
  assert.equal(res.game, 'Grand Theft Auto VI');
  assert.equal(res.tools.length, 2);
  assert.equal(res.tools[0].tool, 'setLanguage');
  assert.equal(res.tools[1].tool, 'setVideoPreset');
});

test('ai-agent: GEMINI_MODELS contains all flagship Google vision and reasoning models', () => {
  assert.ok(Array.isArray(GEMINI_MODELS));
  assert.ok(GEMINI_MODELS.length >= 8);

  const expectedModels = [
    'gemini-2.5-flash',
    'gemini-2.5-pro',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
    'gemini-2.0-flash-thinking-exp-01-21',
    'gemini-2.0-pro-exp-02-05',
    'gemini-1.5-pro',
    'gemini-1.5-flash',
  ];

  for (const expectedId of expectedModels) {
    const found = GEMINI_MODELS.find(m => m.id === expectedId);
    assert.ok(found, `Gemini model ${expectedId} should exist in GEMINI_MODELS`);
    assert.equal(typeof found.name, 'string');
    assert.equal(found.isVision, true);
  }

  const defaultModel = GEMINI_MODELS.find(m => m.isDefault);
  assert.ok(defaultModel);
  assert.equal(defaultModel.id, 'gemini-2.5-flash');
});
