import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATE_ELEMENT_IDS,
  DEFAULT_TEMPLATE_ELEMENT,
  createDefaultTemplateElementsState,
  computeAllTemplateBoundingBoxes,
  toggleElementSelection,
  selectAllTemplateElements,
  clearTemplateSelection,
  isElementSelected,
  computeGroupBoundingBox,
  applyGroupDelta,
  resetGroupElements,
  serializeTemplateElements,
  deserializeTemplateElements,
} from '../src/lib/template-elements.js';

describe('Multi-Object Selection & Group Operations Lifecycle', () => {
  const simulatedLayoutMetrics = {
    brand: { x: 700, y: 34, width: 340, height: 116 },
    tag: { x: 34, y: 34, width: 180, height: 64 },
    source: { x: 34, y: 112, width: 220, height: 52 },
    headline: { x: 60, y: 720, width: 960, height: 180 },
    details: { x: 60, y: 920, width: 960, height: 260 },
    platforms: { x: 600, y: 1220, width: 380, height: 88 },
    footer: { x: 60, y: 1210, width: 960, height: 60 },
  };

  it('executes full end-to-end multi-selection, synchronous box expansion, group translation, and reset', () => {
    // 1. Initialize State and Boxes
    let state = createDefaultTemplateElementsState();
    let boxes = computeAllTemplateBoundingBoxes(state, simulatedLayoutMetrics);
    let selection = clearTemplateSelection();

    assert.equal(selection.size, 0);
    assert.equal(computeGroupBoundingBox(selection, boxes), null);

    // 2. Click Headline: Single element selection
    selection = toggleElementSelection(selection, 'headline');
    assert.equal(selection.size, 1);
    assert.ok(isElementSelected(selection, 'headline'));
    assert.ok(!isElementSelected(selection, 'details'));

    let group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.x, 60);
    assert.equal(group.y, 720);
    assert.equal(group.width, 960);
    assert.equal(group.height, 180);
    assert.equal(group.count, 1);
    assert.deepEqual(group.ids, ['headline']);

    // 3. Shift/Ctrl+Click Details: Add second element
    selection = toggleElementSelection(selection, 'details');
    assert.equal(selection.size, 2);
    assert.ok(isElementSelected(selection, 'headline'));
    assert.ok(isElementSelected(selection, 'details'));

    // Envelope expands to enclose both headline (y: 720, h: 180 -> bottom: 900)
    // and details (y: 920, h: 260 -> bottom: 1180)
    group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.x, 60);
    assert.equal(group.y, 720);
    assert.equal(group.width, 960);
    assert.equal(group.height, 460); // 1180 - 720
    assert.equal(group.count, 2);
    assert.deepEqual(group.ids, ['headline', 'details']);

    // 4. Shift/Ctrl+Click Tag: Add third element at top-left
    selection = toggleElementSelection(selection, 'tag');
    assert.equal(selection.size, 3);
    assert.ok(isElementSelected(selection, 'tag'));

    // Tag is at (x: 34, y: 34, w: 180, h: 64)
    // minX becomes 34, minY becomes 34, maxX is 1020 (60+960), maxY is 1180 (920+260)
    group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.x, 34);
    assert.equal(group.y, 34);
    assert.equal(group.width, 986); // 1020 - 34
    assert.equal(group.height, 1146); // 1180 - 34
    assert.equal(group.count, 3);

    // 5. Ctrl+Click Details to Deselect: Selection contracts back to headline & tag
    selection = toggleElementSelection(selection, 'details');
    assert.equal(selection.size, 2);
    assert.ok(!isElementSelected(selection, 'details'));
    assert.ok(isElementSelected(selection, 'headline'));
    assert.ok(isElementSelected(selection, 'tag'));

    group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.x, 34);
    assert.equal(group.y, 34);
    assert.equal(group.width, 986);
    assert.equal(group.height, 866); // headline bottom (900) - tag top (34)
    assert.equal(group.count, 2);
    assert.deepEqual(group.ids, ['headline', 'tag']);

    // 6. Group Translation: Drag both selected elements by dx=+50, dy=-20
    state = applyGroupDelta(state, selection, 50, -20);
    assert.equal(state.headline.xOffset, 50);
    assert.equal(state.headline.yOffset, -20);
    assert.equal(state.tag.xOffset, 50);
    assert.equal(state.tag.yOffset, -20);

    // Ensure unselected elements remain at default
    assert.equal(state.brand.xOffset, 0);
    assert.equal(state.source.xOffset, 0);
    assert.equal(state.details.xOffset, 0);
    assert.equal(state.footer.xOffset, 0);

    // 7. Synchronous Bounding Box Recomputation after Drag
    boxes = computeAllTemplateBoundingBoxes(state, simulatedLayoutMetrics);
    group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.x, 84); // 34 + 50
    assert.equal(group.y, 14); // 34 - 20
    assert.equal(group.width, 986);
    assert.equal(group.height, 866);

    // 8. Extreme Drag with Boundary Clamping
    state = applyGroupDelta(state, selection, 2000, -2000);
    assert.equal(state.headline.xOffset, 1200);
    assert.equal(state.headline.yOffset, -1200);
    assert.equal(state.tag.xOffset, 1200);
    assert.equal(state.tag.yOffset, -1200);

    // 9. Reset Selected Group Elements
    state = resetGroupElements(state, selection);
    assert.deepEqual(state.headline, DEFAULT_TEMPLATE_ELEMENT);
    assert.deepEqual(state.tag, DEFAULT_TEMPLATE_ELEMENT);

    // 10. Select All Elements
    selection = selectAllTemplateElements();
    assert.equal(selection.size, 7);
    for (const id of TEMPLATE_ELEMENT_IDS) {
      assert.ok(isElementSelected(selection, id));
    }

    // Recompute boxes and verify group envelope over all 7 elements
    boxes = computeAllTemplateBoundingBoxes(state, simulatedLayoutMetrics);
    group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.count, 7);
    assert.equal(group.x, 34); // left-most element (tag/source: x=34)
    assert.equal(group.y, 34); // top-most element (tag/brand: y=34)
    assert.equal(group.width, 1006); // maxX(brand: 700+340=1040) - 34 = 1006
    assert.equal(group.height, 1274); // maxY(platforms: 1220+88=1308) - 34 = 1274

    // 11. Hide an element and verify automatic exclusion from group bounding box
    state.platforms.visible = false;
    boxes = computeAllTemplateBoundingBoxes(state, simulatedLayoutMetrics);
    group = computeGroupBoundingBox(selection, boxes);
    assert.ok(group);
    assert.equal(group.count, 6);
    // maxY is now footer: 1210 + 60 = 1270. Height: 1270 - 34 = 1236
    assert.equal(group.height, 1236);

    // 12. Clear Selection
    selection = clearTemplateSelection();
    assert.equal(selection.size, 0);
    assert.equal(computeGroupBoundingBox(selection, boxes), null);

    // 13. State Serialization Round-trip
    const serialized = serializeTemplateElements(state);
    const restored = deserializeTemplateElements(JSON.stringify(serialized));
    assert.equal(restored.platforms.visible, false);
    assert.equal(restored.headline.xOffset, 0);
  });
});
