/**
 * Hood Media Studio — AI Gaming News Journalist Engine
 * High-performance provider abstraction for Google Gemini & OpenRouter vision models.
 * Generates structured 6-language gaming news broadcasts with rich-text word highlights.
 */

import { LANGUAGES } from './i18n-templates.js';
import { STUDIO_TOOLS_PROMPT_DOCS, parseAiStudioCommands } from './studio-tools.js';

export const AI_CONFIG_KEY = 'hood_ai_config';

export const DEFAULT_AI_CONFIG = {
  provider: 'gemini',
  geminiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openrouterKey: '',
  openrouterModel: 'google/gemini-2.0-flash-exp:free',
};

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (افتراضي - فائق السرعة والاستنتاج)', isVision: true, isDefault: true },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro (الأقوى في التحليل العميق والتفكير)', isVision: true },
  { id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash (مستقر وعالي الكفاءة للوسائط)', isVision: true },
  { id: 'gemini-2.0-flash-lite', name: 'Gemini 2.0 Flash-Lite (خفيف جداً وأدنى تأخير)', isVision: true },
  { id: 'gemini-2.0-flash-thinking-exp-01-21', name: 'Gemini 2.0 Flash Thinking (استنتاج تتابعي تجريبي)', isVision: true },
  { id: 'gemini-2.0-pro-exp-02-05', name: 'Gemini 2.0 Pro Exp (الرائد فائق الدقة التجريبي)', isVision: true },
  { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro (سياق 2M لتحليل الصور العملاقة)', isVision: true },
  { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash (كلاسيكي موثوق)', isVision: true },
  { id: 'gemini-1.5-flash-8b', name: 'Gemini 1.5 Flash-8B (خفيف وسريع جداً)', isVision: true },
];

export const SUPPORTED_LANG_IDS = ['ar', 'en', 'pt-br', 'es', 'hi', 'zh'];

export const DEFAULT_TAGS = {
  ar: 'عاجل',
  en: 'BREAKING',
  'pt-br': 'URGENTE',
  es: 'ÚLTIMA HORA',
  hi: 'ताज़ा खबर',
  zh: '快讯',
};

export const GAMING_NEWS_PROMPT = `You are an elite Gaming News Journalist, AI Studio Copilot, and Visual Media Director for Mo3taz Hood Corporation (Hood Media Studio).
Analyze the provided gaming asset and/or user instructions.
Identify the game title, event nature (release date, announcement, rumor, leak, review score, update, or controversy), and generate high-impact gaming news broadcast metadata.

${STUDIO_TOOLS_PROMPT_DOCS}

CRITICAL REQUIREMENTS:
1. Return strictly valid, raw JSON matching the schema below with NO conversational filler or markdown explanations outside the JSON.
2. Output MUST contain translations for all 6 languages: "ar", "en", "pt-br", "es", "hi", "zh".
3. Rich Text Highlighting: In each headline "h", surround the most impactful 1-3 words with asterisks (*word*). For example: "*Official Release* Date Revealed" or "*موعد الإطلاق* الرسمي".
4. Visual Accent Color: "suggestedAccent" must be a vibrant hex color code matching the game aesthetics (e.g., #ff4d5e, #7c6fff, #ff9a2e, #2ee59d, #28d7ff, #ffd23f).
5. Social Caption: Engaging copy with popular gaming hashtags.
6. Studio Actions: When requested or appropriate, output executable tools in the "tools" array matching the studio tools documentation above.

JSON SCHEMA:
{
  "game": "Game Title",
  "category": "BREAKING | LEAK | UPDATE | RELEASE | REVIEW",
  "suggestedAccent": "#HEXCOLOR",
  "socialCaption": "Compelling social post with hashtags #Gaming #GameTitle",
  "tags": {
    "ar": "عاجل",
    "en": "BREAKING",
    "pt-br": "URGENTE",
    "es": "ÚLTIMA HORA",
    "hi": "ताज़ा खबर",
    "zh": "快讯"
  },
  "translations": {
    "ar": { "h": "عنوان مع *كلمة مميزة*", "d": "تفاصيل الخبر في سطر أو سطرين" },
    "en": { "h": "Headline with *Key Highlights*", "d": "Concise 1-2 sentence details" },
    "pt-br": { "h": "Manchete com *Destaque*", "d": "Detalhes concisos da notícia" },
    "es": { "h": "Titular con *Palabras Clave*", "d": "Detalles concisos de la noticia" },
    "hi": { "h": "शीर्षक *मुख्य शब्द*", "d": "संक्षिप्त समाचार विवरण" },
    "zh": { "h": "头条包含 *重点词汇*", "d": "新闻简要详情" }
  },
  "tools": [
    {
      "tool": "setAccentColor",
      "params": { "color": "#7c6fff" }
    }
  ]
}`;

/**
 * Retrieves the stored AI configuration, with fallback to environment variables.
 * @returns {typeof DEFAULT_AI_CONFIG}
 */
export function getAiConfig() {
  let stored = {};
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(AI_CONFIG_KEY);
      if (raw) {
        stored = JSON.parse(raw);
      }
    }
  } catch {
    stored = {};
  }

  // Fallbacks from environment variables (Vite import.meta.env or Node globalThis.process.env)
  const envGeminiKey =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) ||
    (typeof globalThis !== 'undefined' && globalThis.process?.env?.VITE_GEMINI_API_KEY) ||
    '';

  const envOpenrouterKey =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_OPENROUTER_API_KEY) ||
    (typeof globalThis !== 'undefined' && globalThis.process?.env?.VITE_OPENROUTER_API_KEY) ||
    '';

  const envOpenrouterModel =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_OPENROUTER_MODEL) ||
    (typeof globalThis !== 'undefined' && globalThis.process?.env?.VITE_OPENROUTER_MODEL) ||
    '';

  return {
    provider: stored.provider || DEFAULT_AI_CONFIG.provider,
    geminiKey: stored.geminiKey || envGeminiKey || DEFAULT_AI_CONFIG.geminiKey,
    geminiModel: stored.geminiModel || DEFAULT_AI_CONFIG.geminiModel,
    openrouterKey: stored.openrouterKey || envOpenrouterKey || DEFAULT_AI_CONFIG.openrouterKey,
    openrouterModel: stored.openrouterModel || envOpenrouterModel || DEFAULT_AI_CONFIG.openrouterModel,
  };
}

/**
 * Persists the AI configuration into localStorage.
 * @param {Partial<typeof DEFAULT_AI_CONFIG>} cfg
 * @returns {typeof DEFAULT_AI_CONFIG}
 */
export function saveAiConfig(cfg = {}) {
  const current = getAiConfig();
  const merged = {
    provider: cfg.provider || current.provider || DEFAULT_AI_CONFIG.provider,
    geminiKey: cfg.geminiKey !== undefined ? cfg.geminiKey : current.geminiKey,
    geminiModel: cfg.geminiModel || current.geminiModel || DEFAULT_AI_CONFIG.geminiModel,
    openrouterKey: cfg.openrouterKey !== undefined ? cfg.openrouterKey : current.openrouterKey,
    openrouterModel: cfg.openrouterModel || current.openrouterModel || DEFAULT_AI_CONFIG.openrouterModel,
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(merged));
    }
  } catch {
    /* localStorage disabled or quota exceeded */
  }

  return merged;
}

/**
 * Converts various image inputs (Data URL, Blob, File) into a normalized base64 and mime type.
 * @param {string|Blob|File} imageInput
 * @returns {Promise<{ mimeType: string, base64Data: string }>}
 */
export async function convertImageInputToBase64(imageInput) {
  if (!imageInput) {
    throw new Error('Image input is required (Base64 data URL, Blob, or File).');
  }

  // Case 1: String
  if (typeof imageInput === 'string') {
    const dataUrlMatch = imageInput.match(/^data:([^;]+);base64,(.+)$/s);
    if (dataUrlMatch) {
      return {
        mimeType: dataUrlMatch[1].trim(),
        base64Data: dataUrlMatch[2].trim(),
      };
    }
    // Raw Base64 string fallback
    return {
      mimeType: 'image/jpeg',
      base64Data: imageInput.trim(),
    };
  }

  // Case 2: Blob / File
  const isBlobLike =
    (typeof Blob !== 'undefined' && imageInput instanceof Blob) ||
    (typeof File !== 'undefined' && imageInput instanceof File) ||
    (typeof imageInput.arrayBuffer === 'function');

  if (isBlobLike) {
    const mimeType = imageInput.type || 'image/jpeg';
    const buffer = await imageInput.arrayBuffer();

    let base64Data = '';
    if (typeof globalThis.Buffer !== 'undefined') {
      base64Data = globalThis.Buffer.from(buffer).toString('base64');
    } else if (typeof globalThis.btoa === 'function') {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const chunkSize = 8192;
      for (let i = 0; i < bytes.byteLength; i += chunkSize) {
        const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
        binary += String.fromCharCode.apply(null, sub);
      }
      base64Data = globalThis.btoa(binary);
    } else {
      throw new Error('No base64 encoding mechanism available in the current environment.');
    }

    return {
      mimeType,
      base64Data,
    };
  }

  throw new Error('Unsupported image input type. Expected Data URL string, Blob, or File.');
}

/**
 * Pure function that strips markdown code fences and trims raw text into parsed JSON safely.
 * @param {string} rawText
 * @returns {any}
 */
export function cleanAndParseJson(rawText) {
  if (typeof rawText !== 'string') {
    throw new Error('cleanAndParseJson requires a string input');
  }

  let cleaned = rawText.trim();

  // Pattern 1: Extract markdown code fence ```json ... ``` or ``` ... ```
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  // Pattern 2: Extract outermost JSON object { ... }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Failed to parse AI JSON response: ${err.message}. Raw output: ${rawText.slice(0, 200)}`);
  }
}

/**
 * Constructs the payload for Google Gemini GenerateContent REST API.
 * @param {object} params
 * @returns {object}
 */
export function buildGeminiPayload({ prompt, mimeType, base64Data, options = {} }) {
  const parts = [{ text: prompt }];
  if (mimeType && base64Data) {
    parts.push({
      inline_data: {
        mime_type: mimeType,
        data: base64Data,
      },
    });
  }

  return {
    contents: [
      {
        parts,
      },
    ],
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      response_mime_type: 'application/json',
      ...options.generationConfig,
    },
  };
}

/**
 * Constructs the payload for OpenRouter Chat Completions REST API.
 * @param {object} params
 * @returns {object}
 */
export function buildOpenRouterPayload({ prompt, mimeType, base64Data, model, options = {} }) {
  const content = [{ type: 'text', text: prompt }];
  if (mimeType && base64Data) {
    content.push({
      type: 'image_url',
      image_url: {
        url: `data:${mimeType};base64,${base64Data}`,
      },
    });
  }

  return {
    model: model || 'google/gemini-2.0-flash-001',
    messages: [
      {
        role: 'user',
        content,
      },
    ],
    temperature: options.temperature ?? 0.2,
  };
}

/**
 * Dispatches vision request to Google Gemini API.
 * @param {object} params
 * @returns {Promise<string>}
 */
export async function callGeminiVision({
  apiKey,
  model = 'gemini-2.5-flash',
  mimeType,
  base64Data,
  prompt = GAMING_NEWS_PROMPT,
  fetcher = fetch,
  options = {},
}) {
  if (!apiKey) {
    throw new Error('Google Gemini API Key is missing. Set it in AI Settings or VITE_GEMINI_API_KEY.');
  }

  const cleanModel = model.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${globalThis.encodeURIComponent(cleanModel)}:generateContent?key=${globalThis.encodeURIComponent(apiKey)}`;

  const payload = buildGeminiPayload({ prompt, mimeType, base64Data, options });

  const res = await fetcher(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => '');
    throw new Error(`Gemini API error (Status ${res.status}): ${errorBody || res.statusText}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini API returned an empty or invalid response candidate.');
  }
  return text;
}

/**
 * Dispatches vision request to OpenRouter API.
 * @param {object} params
 * @returns {Promise<string>}
 */
export async function callOpenRouterVision({
  apiKey,
  model = 'google/gemini-2.0-flash-001',
  mimeType,
  base64Data,
  prompt = GAMING_NEWS_PROMPT,
  fetcher = fetch,
  options = {},
}) {
  if (!apiKey) {
    throw new Error('OpenRouter API Key is missing. Set it in AI Settings or VITE_OPENROUTER_API_KEY.');
  }

  const url = 'https://openrouter.ai/api/v1/chat/completions';
  const payload = buildOpenRouterPayload({ prompt, mimeType, base64Data, model, options });

  const res = await fetcher(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://hood.mo3taz.com',
      'X-Title': 'Hood Media Studio',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => '');
    throw new Error(`OpenRouter API error (Status ${res.status}): ${errorBody || res.statusText}`);
  }

  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('OpenRouter API returned an empty response choice.');
  }
  return text;
}

/**
 * Validates and normalizes structured response from AI models.
 * Guarantees that all 6 languages (ar, en, pt-br, es, hi, zh) exist with headlines and descriptions.
 * @param {any} data
 * @returns {object}
 */
export function validateAiNewsResponse(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('AI news response must be a non-null object.');
  }

  // 1. Game Title
  const game = typeof data.game === 'string' && data.game.trim()
    ? data.game.trim()
    : 'Gaming News';

  // 2. Category
  const category = typeof data.category === 'string' && data.category.trim()
    ? data.category.trim().toUpperCase()
    : 'BREAKING';

  // 3. Accent Color (validate hex #RRGGBB or #RGB)
  let suggestedAccent = '#7c6fff';
  if (typeof data.suggestedAccent === 'string') {
    const cleanedHex = data.suggestedAccent.trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cleanedHex)) {
      suggestedAccent = cleanedHex.toLowerCase();
    }
  }

  // 4. Social Caption
  const socialCaption = typeof data.socialCaption === 'string' && data.socialCaption.trim()
    ? data.socialCaption.trim()
    : `🔥 ${game}: ${category}\n\n#Gaming #${game.replace(/\s+/g, '')}`;

  // 5. Tags for all 6 languages
  const rawTags = (data.tags && typeof data.tags === 'object') ? data.tags : {};
  const tags = {};
  for (const langId of SUPPORTED_LANG_IDS) {
    const langObj = LANGUAGES.find(l => l.id === langId);
    const defaultTag = langObj?.tag || DEFAULT_TAGS[langId] || 'NEWS';
    tags[langId] = (typeof rawTags[langId] === 'string' && rawTags[langId].trim())
      ? rawTags[langId].trim()
      : defaultTag;
  }

  // 6. Translations for all 6 languages
  const rawTranslations = (data.translations && typeof data.translations === 'object')
    ? data.translations
    : {};
  const translations = {};

  // Find a fallback headline/description if some language is missing
  const fallbackH = rawTranslations.en?.h || rawTranslations.ar?.h || `${game} *Update*`;
  const fallbackD = rawTranslations.en?.d || rawTranslations.ar?.d || 'Latest details announced.';

  for (const langId of SUPPORTED_LANG_IDS) {
    const entry = rawTranslations[langId];
    let h = (entry && typeof entry.h === 'string' && entry.h.trim()) ? entry.h.trim() : fallbackH;
    let d = (entry && typeof entry.d === 'string' && entry.d.trim()) ? entry.d.trim() : fallbackD;

    // Ensure rich-text highlights exist in headline
    if (!h.includes('*')) {
      const words = h.split(/\s+/);
      if (words.length > 2) {
        words[0] = `*${words[0]}*`;
        h = words.join(' ');
      } else if (words.length > 0) {
        h = `*${h}*`;
      }
    }

    translations[langId] = { h, d };
  }

  // 7. Studio Tools parsed commands
  const tools = parseAiStudioCommands(data);

  return {
    game,
    category,
    suggestedAccent,
    socialCaption,
    tags,
    translations,
    tools,
  };
}

/**
 * End-to-end analysis of gaming news image or text-based studio copilot prompt.
 * Accepts Data URL, Blob, File, or null/undefined (for text copilot) and dispatches to configured AI provider.
 * @param {string|Blob|File|null} [imageInput=null]
 * @param {object} [options={}]
 * @returns {Promise<ReturnType<typeof validateAiNewsResponse>>}
 */
export async function analyzeGamingNewsImage(imageInput = null, options = {}) {
  let mimeType = null;
  let base64Data = null;

  if (imageInput) {
    const converted = await convertImageInputToBase64(imageInput);
    mimeType = converted.mimeType;
    base64Data = converted.base64Data;
  }

  const config = options.config || getAiConfig();
  const provider = options.provider || config.provider || 'gemini';
  let prompt = options.customPrompt || GAMING_NEWS_PROMPT;

  const userInstruction = (options.userPrompt || options.instruction || '').trim();
  if (userInstruction) {
    prompt += `\n\nUSER COPILOT INSTRUCTION:\n${userInstruction}\nFollow the user's specific request while strictly adhering to the JSON schema and studio tools!`;
  }

  let rawText = '';
  if (provider === 'gemini') {
    rawText = await callGeminiVision({
      apiKey: options.apiKey || config.geminiKey,
      model: options.model || config.geminiModel,
      mimeType,
      base64Data,
      prompt,
      fetcher: options.fetcher || fetch,
      options,
    });
  } else if (provider === 'openrouter') {
    rawText = await callOpenRouterVision({
      apiKey: options.apiKey || config.openrouterKey,
      model: options.model || config.openrouterModel,
      mimeType,
      base64Data,
      prompt,
      fetcher: options.fetcher || fetch,
      options,
    });
  } else {
    throw new Error(`Unsupported AI provider: "${provider}". Expected "gemini" or "openrouter".`);
  }

  const parsed = cleanAndParseJson(rawText);
  return validateAiNewsResponse(parsed);
}

/**
 * Convenience method to execute a natural language studio instruction with or without image asset.
 * @param {string} instruction
 * @param {object} [options={}]
 * @returns {Promise<ReturnType<typeof validateAiNewsResponse>>}
 */
export async function executeCopilotInstruction(instruction, options = {}) {
  return analyzeGamingNewsImage(options.imageInput || null, {
    ...options,
    userPrompt: instruction,
  });
}
