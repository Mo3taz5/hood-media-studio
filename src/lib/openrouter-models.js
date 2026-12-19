/**
 * Hood Media Studio — OpenRouter Free Models & Multimodal Registry
 * High-performance curation, discovery, and ranking engine for OpenRouter free models.
 * Prioritizes vision-capable and reasoning models for the AI Studio Copilot.
 */

export const OPENROUTER_MODELS_CACHE_KEY = 'hood_openrouter_models_cache';
export const DEFAULT_MODELS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Curated list of top-tier free models available on OpenRouter.
 * Guarantees zero-downtime offline fallbacks for the studio copilot.
 */
export const CURATED_FREE_MODELS = [
  {
    id: 'google/gemini-2.0-flash-exp:free',
    name: 'Gemini 2.0 Flash Exp',
    description: 'Next-gen multimodal speed & vision capabilities from Google DeepMind with massive context window.',
    context_length: 1048576,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'qwen/qwen-2.5-vl-72b-instruct:free',
    name: 'Qwen 2.5 VL 72B',
    description: 'State-of-the-art visual understanding, text-in-image OCR, and spatial reasoning across complex graphics.',
    context_length: 32768,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'meta-llama/llama-3.2-11b-vision-instruct:free',
    name: 'Llama 3.2 11B Vision',
    description: 'Lightweight, highly capable multimodal model for visual analysis, chart comprehension, and gaming OCR.',
    context_length: 131072,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'meta-llama/llama-3.2-90b-vision-instruct:free',
    name: 'Llama 3.2 90B Vision',
    description: 'High-capacity flagship multimodal model by Meta with deep visual understanding of media assets.',
    context_length: 131072,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'mistralai/mistral-small-24b-instruct-2501:free',
    name: 'Mistral Small 24B',
    description: 'Multimodal and multilingual instruction-following model by Mistral AI, proficient in visual details and reasoning.',
    context_length: 32768,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'google/gemini-2.0-pro-exp-02-05:free',
    name: 'Gemini 2.0 Pro Exp',
    description: 'Top-tier frontier reasoning, code synthesis, and ultra-high fidelity multimodal perception from Google DeepMind.',
    context_length: 2097152,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'deepseek/deepseek-r1:free',
    name: 'DeepSeek R1 (Reasoning)',
    description: 'Advanced open-weights reasoning model specializing in logic, math, and verified multi-step thinking.',
    context_length: 65536,
    isVision: false,
    isFree: true,
    isReasoning: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    name: 'Llama 3.3 70B Instruct',
    description: 'Flagship open-source language model matching industry-leading benchmarks in reasoning and multilingual synthesis.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'deepseek/deepseek-chat:free',
    name: 'DeepSeek V3 (Chat)',
    description: 'Fast, versatile general-purpose conversational LLM with expansive multi-turn synthesis abilities.',
    context_length: 65536,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'openrouter/free',
    name: 'OpenRouter Free Auto-Router',
    description: 'Automatically routes requests to currently available high-throughput free models dynamically.',
    context_length: 32768,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'google/gemma-4-31b-it:free',
    name: 'Gemma 4 31B (Google)',
    description: 'High-capability Google open weights model with multimodal image comprehension.',
    context_length: 131072,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    name: 'Gemma 4 26B A4B (Google)',
    description: 'Efficient Mixture-of-Experts vision and instruction model from Google.',
    context_length: 131072,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'google/gemma-2-27b-it:free',
    name: 'Gemma 2 27B (Google)',
    description: 'Powerful general instruction-following open weights model from Google DeepMind.',
    context_length: 8192,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'google/gemma-2-9b-it:free',
    name: 'Gemma 2 9B (Google)',
    description: 'Fast, highly accurate compact open weights model by Google.',
    context_length: 8192,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    name: 'NVIDIA Nemotron 3 Nano Omni',
    description: 'State-of-the-art multimodal vision perception and reasoning engine from NVIDIA.',
    context_length: 65536,
    isVision: true,
    isFree: true,
    isReasoning: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    name: 'NVIDIA Nemotron 3.5 Lightning',
    description: 'Ultra-low latency high-throughput instruction model engineered by NVIDIA.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'nvidia/nemotron-3-super-120b-a12b:free',
    name: 'NVIDIA Nemotron 3 Super 120B',
    description: 'Large-scale frontier open weights model from NVIDIA for complex text synthesis.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA Nemotron 3 Ultra 550B',
    description: 'Massive enterprise scale foundation model by NVIDIA for comprehensive domain analysis.',
    context_length: 65536,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'dots-studio/dots-3-note-preview:free',
    name: 'Dots Studio Dots3-Note Preview',
    description: 'Specialized document OCR, visual notes, and graphics comprehension model.',
    context_length: 32768,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'thinkingmachines/inkling:free',
    name: 'Thinking Machines Inkling',
    description: 'Creative multimodal art and graphic design analytical model.',
    context_length: 32768,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'thinkingmachines/inkling-small:free',
    name: 'Thinking Machines Inkling Small',
    description: 'Compact high-speed visual analytics model.',
    context_length: 32768,
    isVision: true,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'multimodal', input_modalities: ['text', 'image'] },
  },
  {
    id: 'qwen/qwen-2.5-72b-instruct:free',
    name: 'Qwen 2.5 72B Instruct',
    description: 'Top-tier open-source Chinese and English multilingual reasoning model by Alibaba Cloud.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'qwen/qwen-2.5-7b-instruct:free',
    name: 'Qwen 2.5 7B Instruct',
    description: 'Ultra-fast lightweight instruction follower by Alibaba Cloud.',
    context_length: 32768,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'meta-llama/llama-3.1-70b-instruct:free',
    name: 'Llama 3.1 70B Instruct',
    description: 'Benchmark-leading 70B language model by Meta with deep world knowledge.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'meta-llama/llama-3.1-8b-instruct:free',
    name: 'Llama 3.1 8B Instruct',
    description: 'Popular high-performance community model for rapid text processing.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'meta-llama/llama-3.2-3b-instruct:free',
    name: 'Llama 3.2 3B Instruct',
    description: 'Extremely fast edge-optimized instruction model by Meta.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'meta-llama/llama-3.2-1b-instruct:free',
    name: 'Llama 3.2 1B Instruct',
    description: 'Instantaneous response micro-model by Meta.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'deepseek/deepseek-r1-distill-llama-70b:free',
    name: 'DeepSeek R1 Distill Llama 70B',
    description: 'DeepSeek reasoning distilled into Meta Llama 70B architecture.',
    context_length: 131072,
    isVision: false,
    isFree: true,
    isReasoning: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'mistralai/mistral-nemo:free',
    name: 'Mistral NeMo 12B',
    description: '12B multilingual model co-developed by Mistral AI and NVIDIA.',
    context_length: 128000,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
  {
    id: 'liquid/lfm-2.5-2.6b:free',
    name: 'LiquidAI LFM 2.5 2.6B',
    description: 'Innovative Liquid Foundation Model architecture for dynamic adaptive inference.',
    context_length: 32768,
    isVision: false,
    isFree: true,
    pricing: { prompt: '0', completion: '0' },
    architecture: { modality: 'text->text', input_modalities: ['text'] },
  },
];

const VISION_REGEX = /(vision|vl|-vl|\bvl\b|gemini|omni|pixtral|qwen.*vl|llama.*vision|dots|multimodal|gemma-4|inkling|lyria)/i;

/**
 * Checks if a given OpenRouter model is free.
 * @param {object} model
 * @returns {boolean}
 */
export function isFreeModel(model) {
  if (!model || typeof model !== 'object') return false;

  const id = typeof model.id === 'string' ? model.id : '';
  if (id.endsWith(':free') || id === 'openrouter/free' || id.endsWith('/free')) {
    return true;
  }

  if (model.pricing && typeof model.pricing === 'object') {
    const promptPrice = Number(model.pricing.prompt);
    const completionPrice = Number(model.pricing.completion);
    if (!Number.isNaN(promptPrice) && !Number.isNaN(completionPrice) && promptPrice === 0 && completionPrice === 0) {
      return true;
    }
  }

  return false;
}

/**
 * Checks if a given OpenRouter model supports visual/image input modalities.
 * @param {object} model
 * @returns {boolean}
 */
export function isVisionModel(model) {
  if (!model || typeof model !== 'object') return false;
  if (model.isVision === true) return true;

  const inputModalities = model.architecture?.input_modalities;
  if (Array.isArray(inputModalities) && inputModalities.includes('image')) {
    return true;
  }

  const modality = model.architecture?.modality;
  if (typeof modality === 'string' && modality.includes('image')) {
    return true;
  }

  const id = typeof model.id === 'string' ? model.id : '';
  const name = typeof model.name === 'string' ? model.name : '';

  return VISION_REGEX.test(id) || VISION_REGEX.test(name);
}

/**
 * Fetches models from OpenRouter API, normalizes, filters for free models, and caches locally.
 * Gracefully returns curated list on failure.
 *
 * @param {object} [options]
 * @param {Function} [options.fetcher] - Custom fetch function (default globalThis.fetch)
 * @param {boolean} [options.forceRefresh=false] - Bypass cache
 * @param {number} [options.cacheTtlMs=3600000] - Cache validity duration in milliseconds
 * @returns {Promise<Array<object>>}
 */
export async function fetchOpenRouterModels({
  fetcher,
  forceRefresh = false,
  cacheTtlMs = DEFAULT_MODELS_CACHE_TTL_MS,
} = {}) {
  const activeFetcher = fetcher || (typeof fetch !== 'undefined' ? fetch : globalThis.fetch);

  // 1. Inspect localStorage cache if not forcing refresh
  if (!forceRefresh) {
    try {
      if (typeof localStorage !== 'undefined') {
        const cachedRaw = localStorage.getItem(OPENROUTER_MODELS_CACHE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          const now = Date.now();
          const modelsList = Array.isArray(parsed.models) ? parsed.models : (Array.isArray(parsed.data) ? parsed.data : null);
          if (
            parsed &&
            typeof parsed.timestamp === 'number' &&
            now - parsed.timestamp < cacheTtlMs &&
            modelsList &&
            modelsList.length > 0
          ) {
            return modelsList;
          }
        }
      }
    } catch (err) {
      console.warn('Error reading OpenRouter models cache from localStorage:', err);
    }
  }

  // 2. Fallback if fetcher is missing
  if (typeof activeFetcher !== 'function') {
    return CURATED_FREE_MODELS;
  }

  // 3. Query OpenRouter API
  try {
    const response = await activeFetcher('https://openrouter.ai/api/v1/models');
    if (!response || !response.ok) {
      throw new Error(`OpenRouter models API returned HTTP ${response?.status || 'unknown'}`);
    }

    const payload = await response.json();
    const rawModels = Array.isArray(payload?.data) ? payload.data : [];

    // Filter free models
    const freeModels = rawModels.filter(isFreeModel);

    if (freeModels.length === 0) {
      return CURATED_FREE_MODELS;
    }

    // Normalize models with metadata flags
    const normalized = freeModels.map(m => {
      const isVision = isVisionModel(m);
      const isReasoning = Boolean(
        m.id?.includes('r1') ||
        m.id?.includes('reasoning') ||
        m.name?.toLowerCase().includes('reasoning') ||
        m.description?.toLowerCase().includes('reasoning')
      );
      return {
        id: m.id,
        name: m.name || m.id,
        description: m.description || '',
        context_length: m.context_length || m.top_provider?.context_length || 4096,
        isFree: true,
        isVision,
        isReasoning,
        pricing: m.pricing || { prompt: '0', completion: '0' },
        architecture: m.architecture || {},
      };
    });

    // 4. Update cache
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(
          OPENROUTER_MODELS_CACHE_KEY,
          JSON.stringify({
            timestamp: Date.now(),
            models: normalized,
            data: normalized,
          })
        );
      }
    } catch (err) {
      console.warn('Failed to cache OpenRouter models to localStorage:', err);
    }

    return normalized;
  } catch (err) {
    console.warn('Failed to fetch OpenRouter models, falling back to curated list:', err);
    return CURATED_FREE_MODELS;
  }
}

/**
 * Filters and ranks free models prioritizing Vision models, then reasoning, then general text.
 *
 * @param {Array<object>} [models=CURATED_FREE_MODELS]
 * @param {object} [options]
 * @param {boolean} [options.visionOnly=false]
 * @param {string} [options.searchQuery='']
 * @returns {Array<object>}
 */
export function filterAndRankFreeModels(
  models = CURATED_FREE_MODELS,
  { visionOnly = false, searchQuery = '' } = {}
) {
  const sourceList = Array.isArray(models) && models.length > 0 ? models : CURATED_FREE_MODELS;
  let filtered = [...sourceList];

  if (visionOnly) {
    filtered = filtered.filter(m => isVisionModel(m) || m.isVision === true);
  }

  if (searchQuery && typeof searchQuery === 'string') {
    const query = searchQuery.trim().toLowerCase();
    if (query.length > 0) {
      filtered = filtered.filter(m => {
        const id = (m.id || '').toLowerCase();
        const name = (m.name || '').toLowerCase();
        const desc = (m.description || '').toLowerCase();
        return id.includes(query) || name.includes(query) || desc.includes(query);
      });
    }
  }

  // Model Rank: Vision (3) > Reasoning (2) > Text (1)
  function getModelRank(m) {
    if (m.isVision || isVisionModel(m)) return 3;
    if (m.isReasoning || /r1|reasoning/i.test(m.id || '') || /reasoning/i.test(m.description || '')) return 2;
    return 1;
  }

  filtered.sort((a, b) => {
    const rankDiff = getModelRank(b) - getModelRank(a);
    if (rankDiff !== 0) return rankDiff;

    // Secondary sort: larger context length first
    const ctxA = Number(a.context_length) || 0;
    const ctxB = Number(b.context_length) || 0;
    if (ctxB !== ctxA) return ctxB - ctxA;

    // Tertiary sort: alphabetical by name
    const nameA = a.name || a.id || '';
    const nameB = b.name || b.id || '';
    return nameA.localeCompare(nameB);
  });

  return filtered;
}
