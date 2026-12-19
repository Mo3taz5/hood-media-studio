/**
 * Hood Media Studio — AI Studio Tools Registry & Command Execution Engine
 * Declarative catalog of 14 interactive editor tools for the AI Studio Copilot.
 * Allows the AI agent to automate layout, styling, filters, AI computer vision, export, and publishing.
 */

/**
 * Complete registry of 14 Hood Media Studio tools with schemas and bilingual descriptions.
 */
export const STUDIO_TOOLS_REGISTRY = {
  setAspectRatio: {
    id: 'setAspectRatio',
    name: 'Set Aspect Ratio',
    nameAr: 'ضبط مقاس الكادر',
    description: 'Set canvas aspect ratio (1350 for 4:5 feed post or 1920 for 9:16 vertical reels/story).',
    descriptionAr: 'ضبط مقاس الكادر (4:5 فيد بوست أو 9:16 ريلز/ستوري).',
    params: {
      ratio: {
        type: 'string',
        enum: ['1350', '1920'],
        required: true,
        description: 'Aspect ratio: "1350" (4:5 feed post, 1080x1350) or "1920" (9:16 story/reels, 1080x1920)',
      },
    },
  },
  setLanguage: {
    id: 'setLanguage',
    name: 'Set Language',
    nameAr: 'تغيير لغة القالب',
    description: 'Switch template language and mirror layout (ar, en, pt-br, es, hi, zh).',
    descriptionAr: 'تغيير لغة القالب وانعكاس التصميم.',
    params: {
      language: {
        type: 'string',
        enum: ['ar', 'en', 'pt-br', 'es', 'hi', 'zh'],
        required: true,
        description: 'Broadcast language code',
      },
    },
  },
  setAccentColor: {
    id: 'setAccentColor',
    name: 'Set Accent Color',
    nameAr: 'ضبط لون الثيم',
    description: 'Set vibrant accent theme color and neon glow for the broadcast.',
    descriptionAr: 'ضبط لون الثيم والإضاءة النيون للخبر.',
    params: {
      color: {
        type: 'string',
        required: true,
        description: 'Hex color string (e.g. #ff4d5e, #7c6fff, #28d7ff)',
      },
    },
  },
  setContent: {
    id: 'setContent',
    name: 'Set Content',
    nameAr: 'تحديث نصوص الخبر',
    description: 'Update news headline, details, tag badge, or game name.',
    descriptionAr: 'تحديث نصوص الخبر والعنوان الرئيسي.',
    params: {
      headline: {
        type: 'string',
        required: true,
        description: 'Main news headline (with optional *word* highlights)',
      },
      details: {
        type: 'string',
        required: false,
        description: 'Concise 1-2 sentence news details',
      },
      tag: {
        type: 'string',
        required: false,
        description: 'Badge tag (e.g. عاجل, BREAKING, LEAK)',
      },
      name: {
        type: 'string',
        required: false,
        description: 'Official game title',
      },
    },
  },
  setMediaFit: {
    id: 'setMediaFit',
    name: 'Set Media Fit',
    nameAr: 'ملاءمة الصورة',
    description: 'Fit media inside the frame (contain, cover, stretch).',
    descriptionAr: 'ملاءمة الصورة داخل الإطار.',
    params: {
      fit: {
        type: 'string',
        enum: ['contain', 'cover', 'stretch'],
        required: true,
        description: 'Media fitting mode',
      },
    },
  },
  setVideoPreset: {
    id: 'setVideoPreset',
    name: 'Set Video Preset',
    nameAr: 'فلتر الألوان للفيديو',
    description: 'Apply color grading preset (normal, cyberpunk, cinematic, noir, vibrant).',
    descriptionAr: 'فلتر الألوان للفيديو والصورة.',
    params: {
      preset: {
        type: 'string',
        enum: ['normal', 'cyberpunk', 'cinematic', 'noir', 'vibrant'],
        required: true,
        description: 'Color grading profile',
      },
    },
  },
  setSubtitleMotion: {
    id: 'setSubtitleMotion',
    name: 'Set Subtitle Motion',
    nameAr: 'نمط حركة النصوص',
    description: 'Select subtitle animation style (pop, slide, fade, typewriter).',
    descriptionAr: 'نمط حركة النصوص والترجمة.',
    params: {
      style: {
        type: 'string',
        enum: ['pop', 'slide', 'fade', 'typewriter'],
        required: true,
        description: 'Motion animation style',
      },
    },
  },
  triggerAutoEnhance: {
    id: 'triggerAutoEnhance',
    name: 'Trigger Auto Enhance',
    nameAr: 'تحسين التباين التلقائي',
    description: 'Automatically optimize dynamic range, contrast, and color vibrancy.',
    descriptionAr: 'تفعيل تحسين التباين وتشبع الألوان التلقائي.',
    params: {},
  },
  triggerObjectDetection: {
    id: 'triggerObjectDetection',
    name: 'Trigger Object Detection',
    nameAr: 'كشف الأشخاص والمجسمات',
    description: 'Run AI object detection on active media canvas.',
    descriptionAr: 'كشف الأشخاص والمجسمات تلقائياً.',
    params: {},
  },
  setSelectionTool: {
    id: 'setSelectionTool',
    name: 'Set Selection Tool',
    nameAr: 'أداة التحديد',
    description: 'Activate editor selection tool (rect, ellipse, lasso, polygon, wand, sam-box).',
    descriptionAr: 'أداة التحديد في محرر الصور.',
    params: {
      tool: {
        type: 'string',
        enum: ['rect', 'ellipse', 'lasso', 'polygon', 'wand', 'sam-box'],
        required: true,
        description: 'Selection tool type',
      },
    },
  },
  triggerInpaint: {
    id: 'triggerInpaint',
    name: 'Trigger Inpaint',
    nameAr: 'الممحاة السحرية',
    description: 'Run smart content-aware fill inpainting on masked selection.',
    descriptionAr: 'الممحاة السحرية الذكية وإزالة العناصر غير المرغوبة.',
    params: {},
  },
  exportRetina: {
    id: 'exportRetina',
    name: 'Export Retina',
    nameAr: 'تصدير الصورة بجودة عالية',
    description: 'Export high-resolution broadcast graphic (scale 1 or 2, format png or webp).',
    descriptionAr: 'تصدير الصورة بجودة عالية.',
    params: {
      scale: {
        type: 'number',
        enum: [1, 2],
        required: false,
        default: 2,
        description: 'Export pixel ratio (1 = 1080w, 2 = 2160w retina)',
      },
      format: {
        type: 'string',
        enum: ['png', 'webp'],
        required: false,
        default: 'png',
        description: 'Image file format',
      },
    },
  },
  quickPublish: {
    id: 'quickPublish',
    name: 'Quick Publish',
    nameAr: 'النشر السريع',
    description: 'Publish media and post to social network or webhook.',
    descriptionAr: 'النشر السريع.',
    params: {
      platform: {
        type: 'string',
        enum: ['twitter', 'instagram', 'facebook', 'whatsapp', 'telegram', 'webhook'],
        required: true,
        description: 'Target destination platform',
      },
    },
  },
  saveProject: {
    id: 'saveProject',
    name: 'Save Project',
    nameAr: 'حفظ المشروع',
    description: 'Save project bundle package file (.hood).',
    descriptionAr: 'حفظ حزمة المشروع (.hood).',
    params: {
      fileName: {
        type: 'string',
        required: false,
        description: 'Custom bundle file name',
      },
    },
  },
};

/**
 * Formatted Markdown documentation of all 14 studio tools for inclusion in AI agent prompts.
 */
export const STUDIO_TOOLS_PROMPT_DOCS = `
### AI STUDIO COPILOT TOOL DIRECTIVES
You have access to 14 Hood Media Studio tools to automate the user's broadcast editing.
When the user asks you to adjust layout, theme colors, aspect ratios, filters, or publish, you can include executable studio tools in your JSON response under an optional "tools" array:
"tools": [
  { "tool": "setAccentColor", "params": { "color": "#28d7ff" } },
  { "tool": "setAspectRatio", "params": { "ratio": "1920" } }
]

AVAILABLE STUDIO TOOLS (14 TOOLS):
1. setAspectRatio: { ratio: '1350' | '1920' } - ضبط مقاس الكادر (1350 = 4:5 فيد بوست 1080x1350, 1920 = 9:16 ريلز/ستوري 1080x1920).
2. setLanguage: { language: 'ar'|'en'|'pt-br'|'es'|'hi'|'zh' } - تغيير لغة القالب وانعكاس التصميم (RTL/LTR).
3. setAccentColor: { color: string } - ضبط لون الثيم والإضاءة النيون للخبر (#HEX).
4. setContent: { headline: string, details?: string, tag?: string, name?: string } - تحديث نصوص الخبر والعنوان الرئيسي مع تمييز الكلمات (*كلمة*).
5. setMediaFit: { fit: 'contain'|'cover'|'stretch' } - ملاءمة الصورة داخل الإطار.
6. setVideoPreset: { preset: 'normal'|'cyberpunk'|'cinematic'|'noir'|'vibrant' } - فلتر الألوان للفيديو والصورة.
7. setSubtitleMotion: { style: 'pop'|'slide'|'fade'|'typewriter' } - نمط حركة النصوص والترجمة.
8. triggerAutoEnhance: {} - تفعيل تحسين التباين وتشبع الألوان التلقائي.
9. triggerObjectDetection: {} - كشف الأشخاص والمجسمات تلقائياً في الصورة.
10. setSelectionTool: { tool: 'rect'|'ellipse'|'lasso'|'polygon'|'wand'|'sam-box' } - أداة التحديد في محرر الصور.
11. triggerInpaint: {} - الممحاة السحرية الذكية وإزالة العناصر غير المرغوبة في التحديد.
12. exportRetina: { scale?: 1|2, format?: 'png'|'webp' } - تصدير الصورة بجودة عالية.
13. quickPublish: { platform: 'twitter'|'instagram'|'facebook'|'whatsapp'|'telegram'|'webhook' } - النشر السريع على المنصات.
14. saveProject: { fileName?: string } - حفظ حزمة المشروع (.hood).
`;

/**
 * Safely parses and sanitizes studio tool commands from AI response objects, arrays, or JSON strings.
 * Discards unknown tools and normalizes parameters according to tool schemas.
 *
 * @param {any} aiResponse
 * @returns {Array<{ tool: string, params: object }>}
 */
export function parseAiStudioCommands(aiResponse) {
  if (!aiResponse) return [];

  let rawList = [];

  // Case 1: String input (try parsing JSON or extracting tools)
  if (typeof aiResponse === 'string') {
    let cleaned = aiResponse.trim();
    // Strip markdown code fences if present
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch && fenceMatch[1]) {
      cleaned = fenceMatch[1].trim();
    }

    try {
      const parsed = JSON.parse(cleaned);
      return parseAiStudioCommands(parsed);
    } catch {
      // Regex extraction fallback for tools array inside text
      const toolsMatch = cleaned.match(/"tools"\s*:\s*(\[[\s\S]*?\])/);
      if (toolsMatch && toolsMatch[1]) {
        try {
          const parsedTools = JSON.parse(toolsMatch[1]);
          return parseAiStudioCommands(parsedTools);
        } catch {
          return [];
        }
      }
      return [];
    }
  }

  // Case 2: Array of tool objects
  if (Array.isArray(aiResponse)) {
    rawList = aiResponse;
  } else if (typeof aiResponse === 'object') {
    // Case 3: Object with tools, actions, or commands property
    if (Array.isArray(aiResponse.tools)) {
      rawList = aiResponse.tools;
    } else if (Array.isArray(aiResponse.actions)) {
      rawList = aiResponse.actions;
    } else if (Array.isArray(aiResponse.commands)) {
      rawList = aiResponse.commands;
    } else {
      return [];
    }
  } else {
    return [];
  }

  const validated = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;

    const toolName = item.tool || item.name || item.action;
    if (typeof toolName !== 'string' || !STUDIO_TOOLS_REGISTRY[toolName]) {
      continue; // Filter unknown tools
    }

    const rawParams = (item.params && typeof item.params === 'object' && !Array.isArray(item.params))
      ? item.params
      : {};

    const params = {};

    switch (toolName) {
      case 'setAspectRatio': {
        let ratio = String(rawParams.ratio ?? '1350').trim();
        if (ratio === '9:16' || ratio === 'story' || ratio === 'reels') ratio = '1920';
        if (ratio === '4:5' || ratio === 'post' || ratio === 'feed') ratio = '1350';
        if (!['1350', '1920'].includes(ratio)) ratio = '1350';
        params.ratio = ratio;
        break;
      }

      case 'setLanguage': {
        let lang = String(rawParams.language ?? 'ar').trim().toLowerCase();
        if (!['ar', 'en', 'pt-br', 'es', 'hi', 'zh'].includes(lang)) lang = 'ar';
        params.language = lang;
        break;
      }

      case 'setAccentColor': {
        let color = String(rawParams.color ?? '#7c6fff').trim();
        if (!color.startsWith('#') && /^[0-9a-fA-F]{3,6}$/.test(color)) {
          color = `#${color}`;
        }
        if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color)) {
          color = '#7c6fff';
        }
        params.color = color.toLowerCase();
        break;
      }

      case 'setContent': {
        const headline = typeof rawParams.headline === 'string' ? rawParams.headline.trim() : '';
        params.headline = headline;
        if (typeof rawParams.details === 'string') {
          params.details = rawParams.details.trim();
        }
        if (typeof rawParams.tag === 'string') {
          params.tag = rawParams.tag.trim();
        }
        if (typeof rawParams.name === 'string') {
          params.name = rawParams.name.trim();
        }
        break;
      }

      case 'setMediaFit': {
        let fit = String(rawParams.fit ?? 'cover').trim().toLowerCase();
        if (!['contain', 'cover', 'stretch'].includes(fit)) fit = 'cover';
        params.fit = fit;
        break;
      }

      case 'setVideoPreset': {
        let preset = String(rawParams.preset ?? 'normal').trim().toLowerCase();
        if (!['normal', 'cyberpunk', 'cinematic', 'noir', 'vibrant'].includes(preset)) preset = 'normal';
        params.preset = preset;
        break;
      }

      case 'setSubtitleMotion': {
        let style = String(rawParams.style ?? 'pop').trim().toLowerCase();
        if (!['pop', 'slide', 'fade', 'typewriter'].includes(style)) style = 'pop';
        params.style = style;
        break;
      }

      case 'triggerAutoEnhance':
      case 'triggerObjectDetection':
      case 'triggerInpaint': {
        // Zero-param triggers
        break;
      }

      case 'setSelectionTool': {
        let tool = String(rawParams.tool ?? 'rect').trim().toLowerCase();
        if (!['rect', 'ellipse', 'lasso', 'polygon', 'wand', 'sam-box'].includes(tool)) tool = 'rect';
        params.tool = tool;
        break;
      }

      case 'exportRetina': {
        const scale = Number(rawParams.scale) === 1 ? 1 : 2;
        let format = String(rawParams.format ?? 'png').trim().toLowerCase();
        if (!['png', 'webp'].includes(format)) format = 'png';
        params.scale = scale;
        params.format = format;
        break;
      }

      case 'quickPublish': {
        let platform = String(rawParams.platform ?? 'twitter').trim().toLowerCase();
        if (!['twitter', 'instagram', 'facebook', 'whatsapp', 'telegram', 'webhook'].includes(platform)) {
          platform = 'twitter';
        }
        params.platform = platform;
        break;
      }

      case 'saveProject': {
        if (typeof rawParams.fileName === 'string' && rawParams.fileName.trim()) {
          params.fileName = rawParams.fileName.trim();
        }
        break;
      }

      default:
        break;
    }

    validated.push({
      tool: toolName,
      params,
    });
  }

  return validated;
}

/**
 * Validates tool existence and dispatches execution to studioContext[actionName](params).
 *
 * @param {string} actionName
 * @param {object} [params={}]
 * @param {object} [studioContext={}]
 * @returns {Promise<{ success: boolean, action: string, params: object, result?: any, message: string }>}
 */
export async function executeStudioAction(actionName, params = {}, studioContext = {}) {
  const safeParams = params && typeof params === 'object' ? params : {};

  if (!actionName || typeof actionName !== 'string' || !STUDIO_TOOLS_REGISTRY[actionName]) {
    return {
      success: false,
      action: actionName || 'unknown',
      params: safeParams,
      message: `Unknown studio tool: "${actionName}".`,
    };
  }

  if (!studioContext || typeof studioContext[actionName] !== 'function') {
    return {
      success: false,
      action: actionName,
      params: safeParams,
      message: `Handler for action "${actionName}" not implemented in studio context.`,
    };
  }

  try {
    const result = await studioContext[actionName](safeParams);
    return {
      success: true,
      action: actionName,
      params: safeParams,
      result,
      message: `Action "${actionName}" executed successfully.`,
    };
  } catch (err) {
    return {
      success: false,
      action: actionName,
      params: safeParams,
      message: err?.message || String(err),
    };
  }
}
