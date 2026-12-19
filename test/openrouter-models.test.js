import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CURATED_FREE_MODELS,
  OPENROUTER_MODELS_CACHE_KEY,
  DEFAULT_MODELS_CACHE_TTL_MS,
  isFreeModel,
  isVisionModel,
  fetchOpenRouterModels,
  filterAndRankFreeModels,
} from '../src/lib/openrouter-models.js';

test('openrouter-models: CURATED_FREE_MODELS contains all required models with full metadata', () => {
  assert.ok(Array.isArray(CURATED_FREE_MODELS));
  assert.ok(CURATED_FREE_MODELS.length >= 10);

  const requiredModelIds = [
    'google/gemini-2.0-flash-exp:free',
    'qwen/qwen-2.5-vl-72b-instruct:free',
    'meta-llama/llama-3.2-11b-vision-instruct:free',
    'meta-llama/llama-3.2-90b-vision-instruct:free',
    'mistralai/mistral-small-24b-instruct-2501:free',
    'google/gemini-2.0-pro-exp-02-05:free',
    'deepseek/deepseek-r1:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'deepseek/deepseek-chat:free',
    'openrouter/free',
  ];

  for (const id of requiredModelIds) {
    const found = CURATED_FREE_MODELS.find(m => m.id === id);
    assert.ok(found, `Required curated model ${id} should exist`);
    assert.equal(typeof found.name, 'string');
    assert.ok(found.name.length > 0);
    assert.equal(typeof found.description, 'string');
    assert.ok(found.description.length > 0);
    assert.equal(typeof found.context_length, 'number');
    assert.ok(found.context_length > 0);
    assert.equal(found.isFree, true);
    assert.equal(typeof found.isVision, 'boolean');
  }

  // Verify vision flags on specific models
  assert.equal(CURATED_FREE_MODELS.find(m => m.id === 'google/gemini-2.0-flash-exp:free').isVision, true);
  assert.equal(CURATED_FREE_MODELS.find(m => m.id === 'qwen/qwen-2.5-vl-72b-instruct:free').isVision, true);
  assert.equal(CURATED_FREE_MODELS.find(m => m.id === 'meta-llama/llama-3.2-11b-vision-instruct:free').isVision, true);
  assert.equal(CURATED_FREE_MODELS.find(m => m.id === 'mistralai/mistral-small-24b-instruct-2501:free').isVision, true);
  assert.equal(CURATED_FREE_MODELS.find(m => m.id === 'deepseek/deepseek-r1:free').isVision, false);
  assert.equal(CURATED_FREE_MODELS.find(m => m.id === 'deepseek/deepseek-chat:free').isVision, false);
});

test('openrouter-models: isFreeModel accurately detects free models and rejects paid models', () => {
  // Free by :free suffix
  assert.equal(isFreeModel({ id: 'google/gemini-2.0-flash-exp:free' }), true);
  assert.equal(isFreeModel({ id: 'qwen/qwen-2.5-vl-72b-instruct:free' }), true);
  assert.equal(isFreeModel({ id: 'custom-org/model:free' }), true);

  // Free by openrouter/free
  assert.equal(isFreeModel({ id: 'openrouter/free' }), true);

  // Free by pricing prompt: 0 and completion: 0 (numeric)
  assert.equal(isFreeModel({ id: 'org/model-a', pricing: { prompt: 0, completion: 0 } }), true);

  // Free by pricing strings '0'
  assert.equal(isFreeModel({ id: 'org/model-b', pricing: { prompt: '0', completion: '0' } }), true);
  assert.equal(isFreeModel({ id: 'org/model-c', pricing: { prompt: '0.000000', completion: '0.000000' } }), true);

  // Rejects paid models with non-zero pricing
  assert.equal(isFreeModel({ id: 'openai/gpt-4o', pricing: { prompt: 0.000005, completion: 0.000015 } }), false);
  assert.equal(isFreeModel({ id: 'anthropic/claude-3.5-sonnet', pricing: { prompt: '0.000003', completion: '0.000015' } }), false);

  // Rejects models where prompt is free but completion is paid
  assert.equal(isFreeModel({ id: 'org/partial-free', pricing: { prompt: 0, completion: 0.000002 } }), false);

  // Rejects missing/malformed objects
  assert.equal(isFreeModel(null), false);
  assert.equal(isFreeModel(undefined), false);
  assert.equal(isFreeModel('not an object'), false);
  assert.equal(isFreeModel({ id: 'openai/gpt-4o' }), false);
});

test('openrouter-models: isVisionModel identifies multimodal vision models and rejects text-only models', () => {
  // Direct isVision flag
  assert.equal(isVisionModel({ isVision: true }), true);

  // Architecture input_modalities array containing 'image'
  assert.equal(
    isVisionModel({ id: 'custom/model', architecture: { input_modalities: ['text', 'image'] } }),
    true
  );

  // Architecture modality string containing 'image'
  assert.equal(
    isVisionModel({ id: 'custom/model', architecture: { modality: 'text+image->text' } }),
    true
  );

  // Regex patterns in id or name
  assert.equal(isVisionModel({ id: 'google/gemini-flash' }), true);
  assert.equal(isVisionModel({ id: 'meta-llama/llama-3.2-11b-vision-instruct' }), true);
  assert.equal(isVisionModel({ id: 'qwen/qwen-2.5-vl-7b' }), true);
  assert.equal(isVisionModel({ id: 'mistralai/pixtral-12b' }), true);
  assert.equal(isVisionModel({ name: 'Omni Vision Pro' }), true);
  assert.equal(isVisionModel({ id: 'vendor/multimodal-model' }), true);

  // Rejects text-only models
  assert.equal(isVisionModel({ id: 'deepseek/deepseek-r1:free', name: 'DeepSeek R1' }), false);
  assert.equal(isVisionModel({ id: 'meta-llama/llama-3.3-70b-instruct:free' }), false);
  assert.equal(isVisionModel({ id: 'mistralai/mistral-7b-instruct' }), false);
  assert.equal(isVisionModel(null), false);
  assert.equal(isVisionModel({}), false);
});

test('openrouter-models: fetchOpenRouterModels parses API response and normalizes free models', async () => {
  const mockApiResponse = {
    data: [
      {
        id: 'google/gemini-2.0-flash-exp:free',
        name: 'Gemini Flash Exp Free',
        description: 'Google vision experimental',
        context_length: 1048576,
        architecture: { input_modalities: ['text', 'image'] },
        pricing: { prompt: '0', completion: '0' },
      },
      {
        id: 'deepseek/deepseek-r1:free',
        name: 'DeepSeek R1 Reasoning',
        description: 'DeepSeek reasoning model',
        context_length: 65536,
        architecture: { input_modalities: ['text'] },
        pricing: { prompt: '0', completion: '0' },
      },
      {
        id: 'openai/gpt-4o',
        name: 'GPT-4o Paid',
        pricing: { prompt: '0.000005', completion: '0.000015' },
      },
    ],
  };

  const mockFetcher = async () => ({
    ok: true,
    json: async () => mockApiResponse,
  });

  const models = await fetchOpenRouterModels({ fetcher: mockFetcher, forceRefresh: true });
  assert.equal(models.length, 2);

  const gemini = models.find(m => m.id === 'google/gemini-2.0-flash-exp:free');
  assert.ok(gemini);
  assert.equal(gemini.isFree, true);
  assert.equal(gemini.isVision, true);

  const deepseek = models.find(m => m.id === 'deepseek/deepseek-r1:free');
  assert.ok(deepseek);
  assert.equal(deepseek.isFree, true);
  assert.equal(deepseek.isVision, false);
  assert.equal(deepseek.isReasoning, true);
});

test('openrouter-models: fetchOpenRouterModels handles network failures by falling back to CURATED_FREE_MODELS', async () => {
  const failingFetcher = async () => {
    throw new Error('Network timeout');
  };

  const models = await fetchOpenRouterModels({ fetcher: failingFetcher, forceRefresh: true });
  assert.deepEqual(models, CURATED_FREE_MODELS);

  const httpErrorFetcher = async () => ({
    ok: false,
    status: 503,
  });

  const fallbackModels = await fetchOpenRouterModels({ fetcher: httpErrorFetcher, forceRefresh: true });
  assert.deepEqual(fallbackModels, CURATED_FREE_MODELS);
});

test('openrouter-models: fetchOpenRouterModels respects localStorage cache within TTL', async () => {
  const mockStorage = new Map();
  globalThis.localStorage = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k),
  };

  const cachedData = [
    { id: 'cached/model:free', name: 'Cached Model', isFree: true, isVision: true, context_length: 8192 },
  ];

  localStorage.setItem(
    OPENROUTER_MODELS_CACHE_KEY,
    JSON.stringify({
      timestamp: Date.now(),
      data: cachedData,
    })
  );

  let fetchCalled = false;
  const mockFetcher = async () => {
    fetchCalled = true;
    return { ok: true, json: async () => ({ data: [] }) };
  };

  // Cache hit
  const retrieved = await fetchOpenRouterModels({ fetcher: mockFetcher, forceRefresh: false });
  assert.equal(fetchCalled, false);
  assert.deepEqual(retrieved, cachedData);

  // Forced refresh bypasses cache
  const refreshed = await fetchOpenRouterModels({ fetcher: mockFetcher, forceRefresh: true });
  assert.equal(fetchCalled, true);
  // When fetch returns empty data, it returns CURATED_FREE_MODELS
  assert.deepEqual(refreshed, CURATED_FREE_MODELS);
});

test('openrouter-models: fetchOpenRouterModels reads cache stored as { models: [...] } and verifies cache writes', async () => {
  const mockStorage = new Map();
  globalThis.localStorage = {
    getItem: k => mockStorage.get(k) || null,
    setItem: (k, v) => mockStorage.set(k, String(v)),
    removeItem: k => mockStorage.delete(k),
  };

  const cachedModels = [
    { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini Flash Exp', isFree: true, isVision: true, context_length: 1048576 },
  ];

  localStorage.setItem(
    OPENROUTER_MODELS_CACHE_KEY,
    JSON.stringify({
      timestamp: Date.now(),
      models: cachedModels,
    })
  );

  let fetchCalled = false;
  const mockFetcher = async () => {
    fetchCalled = true;
    return { ok: true, json: async () => ({ data: [] }) };
  };

  const retrieved = await fetchOpenRouterModels({ fetcher: mockFetcher, forceRefresh: false });
  assert.equal(fetchCalled, false);
  assert.deepEqual(retrieved, cachedModels);

  // Test successful fetch writes both models and data keys
  const mockApiResponse = {
    data: [
      {
        id: 'test/free-model:free',
        name: 'Test Free',
        pricing: { prompt: '0', completion: '0' },
      },
    ],
  };
  const successFetcher = async () => ({
    ok: true,
    json: async () => mockApiResponse,
  });

  await fetchOpenRouterModels({ fetcher: successFetcher, forceRefresh: true });
  const rawWritten = localStorage.getItem(OPENROUTER_MODELS_CACHE_KEY);
  assert.ok(rawWritten);
  const parsedWritten = JSON.parse(rawWritten);
  assert.ok(Array.isArray(parsedWritten.models));
  assert.ok(Array.isArray(parsedWritten.data));
  assert.equal(parsedWritten.models[0].id, 'test/free-model:free');
});

test('openrouter-models: filterAndRankFreeModels ranks vision first, then reasoning, then text', () => {
  const sampleModels = [
    { id: 'text-model-1:free', name: 'Text Alpha', isVision: false, isReasoning: false, context_length: 32000 },
    { id: 'reasoning-model-1:free', name: 'DeepSeek R1', isVision: false, isReasoning: true, context_length: 64000 },
    { id: 'vision-model-1:free', name: 'Gemini Flash', isVision: true, isReasoning: false, context_length: 128000 },
    { id: 'vision-model-2:free', name: 'Qwen VL', isVision: true, isReasoning: false, context_length: 32000 },
    { id: 'text-model-2:free', name: 'Llama Text', isVision: false, isReasoning: false, context_length: 128000 },
  ];

  const ranked = filterAndRankFreeModels(sampleModels);

  // Top 2 must be vision models
  assert.equal(ranked[0].isVision, true);
  assert.equal(ranked[1].isVision, true);
  // Within vision models, larger context length first
  assert.equal(ranked[0].id, 'vision-model-1:free'); // 128k > 32k
  assert.equal(ranked[1].id, 'vision-model-2:free');

  // Next must be reasoning model
  assert.equal(ranked[2].id, 'reasoning-model-1:free');

  // Finally standard text models, sorted by context length
  assert.equal(ranked[3].id, 'text-model-2:free'); // 128k
  assert.equal(ranked[4].id, 'text-model-1:free'); // 32k
});

test('openrouter-models: filterAndRankFreeModels filters by visionOnly and searchQuery', () => {
  const sampleModels = [
    { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini Flash', description: 'Multimodal speed', isVision: true },
    { id: 'qwen/qwen-2.5-vl-72b-instruct:free', name: 'Qwen VL 72B', description: 'Visual understanding', isVision: true },
    { id: 'deepseek/deepseek-r1:free', name: 'DeepSeek R1', description: 'Reasoning logic', isVision: false, isReasoning: true },
    { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Llama 3.3', description: 'General text', isVision: false },
  ];

  // Vision only filter
  const visionFiltered = filterAndRankFreeModels(sampleModels, { visionOnly: true });
  assert.equal(visionFiltered.length, 2);
  assert.ok(visionFiltered.every(m => m.isVision));

  // Search query filter (matches name)
  const qwenSearch = filterAndRankFreeModels(sampleModels, { searchQuery: 'qwen' });
  assert.equal(qwenSearch.length, 1);
  assert.equal(qwenSearch[0].id, 'qwen/qwen-2.5-vl-72b-instruct:free');

  // Search query filter (matches description)
  const reasoningSearch = filterAndRankFreeModels(sampleModels, { searchQuery: 'logic' });
  assert.equal(reasoningSearch.length, 1);
  assert.equal(reasoningSearch[0].id, 'deepseek/deepseek-r1:free');

  // Empty search query returns all
  const allModels = filterAndRankFreeModels(sampleModels, { searchQuery: '' });
  assert.equal(allModels.length, 4);

  // Defaults to CURATED_FREE_MODELS when passed null
  const defaultList = filterAndRankFreeModels(null);
  assert.ok(defaultList.length >= 10);
});
