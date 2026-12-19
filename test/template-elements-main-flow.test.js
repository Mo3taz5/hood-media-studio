import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATE_ELEMENT_IDS,
  DEFAULT_TEMPLATE_ELEMENT,
  createDefaultTemplateElementsState,
  normalizeTemplateElementsState,
  clampElementOffset,
  clampElementScale,
  computeElementBoundingBox,
  computeAllTemplateBoundingBoxes,
  hitTestTemplateElement,
  applyElementDelta,
  resetTemplateElement,
  resetAllTemplateElements,
  serializeTemplateElements,
  deserializeTemplateElements
} from '../src/lib/template-elements.js';

test('template-elements-flow: full life-cycle simulation: drag delta, nudging, hit-test and round-trip', () => {
  // 1. Initial State
  let state = createDefaultTemplateElementsState();
  assert.equal(Object.keys(state).length, 7);
  for (const id of TEMPLATE_ELEMENT_IDS) {
    assert.deepEqual(state[id], DEFAULT_TEMPLATE_ELEMENT);
  }

  // 2. Simulated Base Canvas Layout Boxes for 1080x1350 Canvas
  const simulatedLayoutMetrics = {
    brand: { x: 700, y: 34, width: 340, height: 116 },
    tag: { x: 34, y: 34, width: 180, height: 64 },
    source: { x: 34, y: 112, width: 220, height: 52 },
    headline: { x: 60, y: 720, width: 960, height: 180 },
    details: { x: 60, y: 920, width: 960, height: 260 },
    platforms: { x: 600, y: 1220, width: 380, height: 88 },
    footer: { x: 60, y: 1210, width: 960, height: 60 }
  };

  let boxes = computeAllTemplateBoundingBoxes(state, simulatedLayoutMetrics);

  // 3. Hit-Testing Detection
  // Direct click inside tag pill (x: 50, y: 50)
  const hitTag = hitTestTemplateElement(50, 50, boxes);
  assert.ok(hitTag);
  assert.equal(hitTag.id, 'tag');

  // Click near tag border within padding margin (x: 25, y: 30) -> padding is 12px
  const hitTagPadding = hitTestTemplateElement(25, 30, boxes, 12);
  assert.ok(hitTagPadding);
  assert.equal(hitTagPadding.id, 'tag');

  // Click empty space (x: 500, y: 500)
  const hitEmpty = hitTestTemplateElement(500, 500, boxes);
  assert.equal(hitEmpty, null);

  // 4. Drag Simulation: user drags brand box by dx=+45, dy=-20
  state.brand = applyElementDelta(state.brand, 45, -20);
  assert.equal(state.brand.xOffset, 45);
  assert.equal(state.brand.yOffset, -20);

  // 5. Arrow Key Nudge Simulation: user nudges tag box with Shift+ArrowRight (+10px) and ArrowDown (+2px)
  state.tag.xOffset = clampElementOffset(state.tag.xOffset + 10);
  state.tag.yOffset = clampElementOffset(state.tag.yOffset + 2);
  assert.equal(state.tag.xOffset, 10);
  assert.equal(state.tag.yOffset, 2);

  // 6. Scale and Align adjustments
  state.headline.scale = clampElementScale(1.15);
  state.headline.align = 'center';
  assert.equal(state.headline.scale, 1.15);
  assert.equal(state.headline.align, 'center');

  // 7. Hide an element
  state.source.visible = false;

  // 8. Recompute Bounding Boxes
  boxes = computeAllTemplateBoundingBoxes(state, simulatedLayoutMetrics);
  assert.equal(boxes.brand.x, 745);
  assert.equal(boxes.brand.y, 14);
  assert.equal(boxes.tag.x, 44);
  assert.equal(boxes.tag.y, 36);
  assert.equal(boxes.source.visible, false);

  // Hidden element is ignored by hit-testing
  const hitHiddenSource = hitTestTemplateElement(50, 130, boxes);
  assert.equal(hitHiddenSource, null);

  // 9. Centered headline scaling check
  // base x: 60, width: 960 => center: 60 + 480 = 540
  // new width: 960 * 1.15 = 1104 => x: 540 - 1104/2 = 540 - 552 = -12
  assert.equal(boxes.headline.x, -12);
  assert.equal(boxes.headline.width, 1104);

  // 10. Reset Single Element
  state = resetTemplateElement(state, 'brand');
  assert.equal(state.brand.xOffset, 0);
  assert.equal(state.brand.yOffset, 0);
  assert.equal(state.tag.xOffset, 10); // tag remains modified

  // 11. Serialization & Deserialization
  const serialized = serializeTemplateElements(state);
  const jsonString = JSON.stringify(serialized);
  const restored = deserializeTemplateElements(jsonString);

  assert.deepEqual(restored.tag, state.tag);
  assert.deepEqual(restored.headline, state.headline);
  assert.equal(restored.source.visible, false);

  // 12. Global Reset All
  state = resetAllTemplateElements();
  assert.equal(state.tag.xOffset, 0);
  assert.equal(state.headline.scale, 1.0);
  assert.equal(state.source.visible, true);
});
