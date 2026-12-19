import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STUDIO_TOOLS_REGISTRY,
  STUDIO_TOOLS_PROMPT_DOCS,
  parseAiStudioCommands,
  executeStudioAction,
} from '../src/lib/studio-tools.js';

const EXPECTED_TOOL_IDS = [
  'setAspectRatio',
  'setLanguage',
  'setAccentColor',
  'setContent',
  'setMediaFit',
  'setVideoPreset',
  'setSubtitleMotion',
  'triggerAutoEnhance',
  'triggerObjectDetection',
  'setSelectionTool',
  'triggerInpaint',
  'exportRetina',
  'quickPublish',
  'saveProject',
];

test('studio-tools: STUDIO_TOOLS_REGISTRY contains all 14 tools with valid metadata and schemas', () => {
  const registeredIds = Object.keys(STUDIO_TOOLS_REGISTRY);
  assert.equal(registeredIds.length, 14);

  for (const toolId of EXPECTED_TOOL_IDS) {
    const tool = STUDIO_TOOLS_REGISTRY[toolId];
    assert.ok(tool, `Tool ${toolId} must exist in registry`);
    assert.equal(tool.id, toolId);
    assert.ok(typeof tool.name === 'string' && tool.name.length > 0);
    assert.ok(typeof tool.nameAr === 'string' && tool.nameAr.length > 0);
    assert.ok(typeof tool.description === 'string' && tool.description.length > 0);
    assert.ok(typeof tool.descriptionAr === 'string' && tool.descriptionAr.length > 0);
    assert.ok(tool.params && typeof tool.params === 'object');
  }

  // Verify specific parameter schemas
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.setAspectRatio.params.ratio.enum, ['1350', '1920']);
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.setLanguage.params.language.enum, ['ar', 'en', 'pt-br', 'es', 'hi', 'zh']);
  assert.equal(STUDIO_TOOLS_REGISTRY.setAccentColor.params.color.required, true);
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.setMediaFit.params.fit.enum, ['contain', 'cover', 'stretch']);
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.setVideoPreset.params.preset.enum, ['normal', 'cyberpunk', 'cinematic', 'noir', 'vibrant']);
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.setSubtitleMotion.params.style.enum, ['pop', 'slide', 'fade', 'typewriter']);
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.setSelectionTool.params.tool.enum, ['rect', 'ellipse', 'lasso', 'polygon', 'wand', 'sam-box']);
  assert.deepEqual(STUDIO_TOOLS_REGISTRY.quickPublish.params.platform.enum, ['twitter', 'instagram', 'facebook', 'whatsapp', 'telegram', 'webhook']);
});

test('studio-tools: STUDIO_TOOLS_PROMPT_DOCS documents all 14 tools and includes example usage', () => {
  assert.ok(typeof STUDIO_TOOLS_PROMPT_DOCS === 'string');
  assert.ok(STUDIO_TOOLS_PROMPT_DOCS.includes('AVAILABLE STUDIO TOOLS (14 TOOLS)'));
  assert.ok(STUDIO_TOOLS_PROMPT_DOCS.includes('"tools": ['));

  for (const toolId of EXPECTED_TOOL_IDS) {
    assert.ok(
      STUDIO_TOOLS_PROMPT_DOCS.includes(toolId),
      `STUDIO_TOOLS_PROMPT_DOCS must mention tool "${toolId}"`
    );
  }
});

test('studio-tools: parseAiStudioCommands parses tools from object, array, and JSON string representations', () => {
  const sampleCommands = [
    { tool: 'setAccentColor', params: { color: '#ff4d5e' } },
    { tool: 'setAspectRatio', params: { ratio: '1920' } },
  ];

  // 1. From object with tools property
  const fromObj = parseAiStudioCommands({ tools: sampleCommands });
  assert.equal(fromObj.length, 2);
  assert.equal(fromObj[0].tool, 'setAccentColor');
  assert.equal(fromObj[0].params.color, '#ff4d5e');
  assert.equal(fromObj[1].tool, 'setAspectRatio');
  assert.equal(fromObj[1].params.ratio, '1920');

  // 2. From array directly
  const fromArr = parseAiStudioCommands(sampleCommands);
  assert.deepEqual(fromArr, fromObj);

  // 3. From object with actions or commands property
  const fromActions = parseAiStudioCommands({ actions: sampleCommands });
  assert.deepEqual(fromActions, fromObj);

  // 4. From raw JSON string
  const rawJson = JSON.stringify({ tools: sampleCommands });
  const fromStr = parseAiStudioCommands(rawJson);
  assert.deepEqual(fromStr, fromObj);

  // 5. From markdown code fence
  const markdownWrapped = `\`\`\`json\n${rawJson}\n\`\`\``;
  const fromMd = parseAiStudioCommands(markdownWrapped);
  assert.deepEqual(fromMd, fromObj);
});

test('studio-tools: parseAiStudioCommands filters invalid or unknown tools and normalizes parameters', () => {
  const mixedTools = [
    { tool: 'unknownTool', params: { something: 'invalid' } },
    { tool: 'setAccentColor', params: { color: '28d7ff' } }, // Missing leading #
    { tool: 'setAspectRatio', params: { ratio: '9:16' } }, // Alias for 1920
    { tool: 'setLanguage', params: { language: 'PT-BR' } }, // Uppercase
    { tool: 'setMediaFit', params: { fit: 'STRETCH' } },
    { tool: 'setSelectionTool', params: { tool: 'sam-box' } },
    { tool: 'exportRetina', params: { scale: 1, format: 'WEBP' } },
    { tool: 'quickPublish', params: { platform: 'DISCORD' } }, // Invalid platform fallback to twitter
    { tool: 'triggerAutoEnhance' },
  ];

  const parsed = parseAiStudioCommands(mixedTools);
  assert.equal(parsed.length, 8); // unknownTool discarded

  // Check accent color normalized with #
  const accent = parsed.find(t => t.tool === 'setAccentColor');
  assert.ok(accent);
  assert.equal(accent.params.color, '#28d7ff');

  // Check aspect ratio alias 9:16 -> 1920
  const ratio = parsed.find(t => t.tool === 'setAspectRatio');
  assert.ok(ratio);
  assert.equal(ratio.params.ratio, '1920');

  // Check language normalized to lowercase
  const lang = parsed.find(t => t.tool === 'setLanguage');
  assert.ok(lang);
  assert.equal(lang.params.language, 'pt-br');

  // Check fit normalized
  const fit = parsed.find(t => t.tool === 'setMediaFit');
  assert.ok(fit);
  assert.equal(fit.params.fit, 'stretch');

  // Check selection tool
  const sel = parsed.find(t => t.tool === 'setSelectionTool');
  assert.ok(sel);
  assert.equal(sel.params.tool, 'sam-box');

  // Check export retina
  const exp = parsed.find(t => t.tool === 'exportRetina');
  assert.ok(exp);
  assert.equal(exp.params.scale, 1);
  assert.equal(exp.params.format, 'webp');

  // Check quick publish fallback
  const pub = parsed.find(t => t.tool === 'quickPublish');
  assert.ok(pub);
  assert.equal(pub.params.platform, 'twitter');

  // Check triggerAutoEnhance has empty params
  const autoEnhance = parsed.find(t => t.tool === 'triggerAutoEnhance');
  assert.ok(autoEnhance);
  assert.deepEqual(autoEnhance.params, {});
});

test('studio-tools: parseAiStudioCommands handles edge cases gracefully', () => {
  assert.deepEqual(parseAiStudioCommands(null), []);
  assert.deepEqual(parseAiStudioCommands(undefined), []);
  assert.deepEqual(parseAiStudioCommands({}), []);
  assert.deepEqual(parseAiStudioCommands('not valid json at all'), []);
  assert.deepEqual(parseAiStudioCommands([null, undefined, 'string', 123]), []);
});

test('studio-tools: executeStudioAction dispatches to studioContext and handles errors cleanly', async () => {
  const executedCalls = [];

  const mockContext = {
    setAccentColor: async params => {
      executedCalls.push({ action: 'setAccentColor', params });
      return { applied: params.color };
    },
    triggerAutoEnhance: async () => {
      executedCalls.push({ action: 'triggerAutoEnhance' });
      return { enhanced: true };
    },
    failingAction: async () => {
      throw new Error('Canvas render failed');
    },
  };

  // 1. Successful execution
  const successRes = await executeStudioAction('setAccentColor', { color: '#ff4d5e' }, mockContext);
  assert.equal(successRes.success, true);
  assert.equal(successRes.action, 'setAccentColor');
  assert.deepEqual(successRes.params, { color: '#ff4d5e' });
  assert.deepEqual(successRes.result, { applied: '#ff4d5e' });
  assert.ok(successRes.message.includes('successfully'));

  // 2. Successful zero-param trigger
  const triggerRes = await executeStudioAction('triggerAutoEnhance', {}, mockContext);
  assert.equal(triggerRes.success, true);
  assert.equal(triggerRes.action, 'triggerAutoEnhance');
  assert.deepEqual(triggerRes.result, { enhanced: true });

  // 3. Unknown tool
  const unknownRes = await executeStudioAction('nonExistentTool', {}, mockContext);
  assert.equal(unknownRes.success, false);
  assert.ok(unknownRes.message.includes('Unknown studio tool'));

  // 4. Missing handler in context
  const missingHandlerRes = await executeStudioAction('setLanguage', { language: 'ar' }, mockContext);
  assert.equal(missingHandlerRes.success, false);
  assert.ok(missingHandlerRes.message.includes('Handler for action "setLanguage" not implemented'));

  // 5. Handler throws error
  // Register temporary test tool
  STUDIO_TOOLS_REGISTRY.testFail = {
    id: 'testFail',
    name: 'Test Fail',
    nameAr: 'اختبار الفشل',
    description: 'Test failing',
    descriptionAr: 'اختبار الفشل',
    params: {},
  };

  const failRes = await executeStudioAction('testFail', {}, {
    testFail: async () => {
      throw new Error('Explosion during processing');
    },
  });

  delete STUDIO_TOOLS_REGISTRY.testFail;

  assert.equal(failRes.success, false);
  assert.equal(failRes.action, 'testFail');
  assert.equal(failRes.message, 'Explosion during processing');
});
