import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATE_ELEMENT_IDS,
  DEFAULT_TEMPLATE_ELEMENT,
  HIT_TEST_PRIORITY,
  clampElementOffset,
  clampElementScale,
  createDefaultTemplateElementsState,
  normalizeTemplateElementsState,
  computeElementBoundingBox,
  computeAllTemplateBoundingBoxes,
  hitTestTemplateElement,
  applyElementDelta,
  resetTemplateElement,
  resetAllTemplateElements,
  serializeTemplateElements,
  deserializeTemplateElements,
  toggleElementSelection,
  selectAllTemplateElements,
  clearTemplateSelection,
  isElementSelected,
  computeGroupBoundingBox,
  applyGroupDelta,
  resetGroupElements,
} from '../src/lib/template-elements.js';

describe('Template Elements Control Engine', () => {
  describe('Constants and Defaults', () => {
    it('TEMPLATE_ELEMENT_IDS contains all 7 expected elements and is immutable', () => {
      assert.equal(TEMPLATE_ELEMENT_IDS.length, 7);
      const expected = ['brand', 'tag', 'source', 'headline', 'details', 'platforms', 'footer'];
      assert.deepEqual([...TEMPLATE_ELEMENT_IDS], expected);
      assert.ok(Object.isFrozen(TEMPLATE_ELEMENT_IDS), 'TEMPLATE_ELEMENT_IDS should be frozen');
    });

    it('DEFAULT_TEMPLATE_ELEMENT provides standard default configuration and is immutable', () => {
      assert.deepEqual(DEFAULT_TEMPLATE_ELEMENT, {
        xOffset: 0,
        yOffset: 0,
        scale: 1.0,
        align: 'auto',
        visible: true,
        anchor: 'auto',
      });
      assert.ok(Object.isFrozen(DEFAULT_TEMPLATE_ELEMENT), 'DEFAULT_TEMPLATE_ELEMENT should be frozen');
    });

    it('HIT_TEST_PRIORITY specifies small interactive pills before large text blocks', () => {
      assert.equal(HIT_TEST_PRIORITY.length, 7);
      assert.ok(HIT_TEST_PRIORITY.indexOf('tag') < HIT_TEST_PRIORITY.indexOf('headline'));
      assert.ok(HIT_TEST_PRIORITY.indexOf('source') < HIT_TEST_PRIORITY.indexOf('details'));
      assert.ok(HIT_TEST_PRIORITY.indexOf('platforms') < HIT_TEST_PRIORITY.indexOf('details'));
    });
  });

  describe('State Creation & Normalization', () => {
    it('createDefaultTemplateElementsState returns a fresh object with all 7 keys initialized', () => {
      const state = createDefaultTemplateElementsState();
      assert.equal(Object.keys(state).length, 7);

      for (const id of TEMPLATE_ELEMENT_IDS) {
        assert.ok(state[id], `Missing element ${id}`);
        assert.deepEqual(state[id], DEFAULT_TEMPLATE_ELEMENT);
      }

      // Verify shallow copy independence
      state.brand.xOffset = 150;
      assert.equal(DEFAULT_TEMPLATE_ELEMENT.xOffset, 0);
      assert.equal(state.tag.xOffset, 0);
    });

    it('normalizeTemplateElementsState handles null, undefined, and primitive values gracefully', () => {
      const fromNull = normalizeTemplateElementsState(null);
      const fromUndefined = normalizeTemplateElementsState(undefined);
      const fromString = normalizeTemplateElementsState('invalid');
      const fromNumber = normalizeTemplateElementsState(42);

      for (const s of [fromNull, fromUndefined, fromString, fromNumber]) {
        assert.equal(Object.keys(s).length, 7);
        for (const id of TEMPLATE_ELEMENT_IDS) {
          assert.equal(s[id].xOffset, 0);
          assert.equal(s[id].yOffset, 0);
          assert.equal(s[id].scale, 1.0);
          assert.equal(s[id].visible, true);
        }
      }
    });

    it('normalizeTemplateElementsState fills missing keys and normalizes partial state', () => {
      const partial = {
        headline: { xOffset: 45, yOffset: -20, scale: 1.15, visible: false },
      };
      const normalized = normalizeTemplateElementsState(partial);

      assert.equal(normalized.headline.xOffset, 45);
      assert.equal(normalized.headline.yOffset, -20);
      assert.equal(normalized.headline.scale, 1.15);
      assert.equal(normalized.headline.visible, false);

      // Remaining elements must exist with default values
      assert.equal(normalized.brand.xOffset, 0);
      assert.equal(normalized.brand.visible, true);
      assert.equal(normalized.footer.scale, 1.0);
    });

    it('normalizeTemplateElementsState cleans corrupted, non-numeric, and string boolean fields', () => {
      const corrupted = {
        tag: {
          xOffset: 'not-a-number',
          yOffset: 2500, // exceeds max limit
          scale: '1.458',
          visible: 'false',
          align: 'center',
        },
        source: {
          xOffset: -5000, // below min limit
          scale: 0.1, // below min scale
          visible: 0,
        },
      };

      const normalized = normalizeTemplateElementsState(corrupted);

      // Tag sanitation
      assert.equal(normalized.tag.xOffset, 0); // fallback for NaN
      assert.equal(normalized.tag.yOffset, 1200); // clamped to max
      assert.equal(normalized.tag.scale, 1.46); // parsed and rounded to 2 decimals
      assert.equal(normalized.tag.visible, false); // 'false' string sanitized to false boolean
      assert.equal(normalized.tag.align, 'center');

      // Source sanitation
      assert.equal(normalized.source.xOffset, -1200); // clamped to min
      assert.equal(normalized.source.scale, 0.5); // clamped to min scale
      assert.equal(normalized.source.visible, false); // 0 falsy sanitized to boolean
    });
  });

  describe('Clamping & Numerical Constraints', () => {
    it('clampElementOffset clamps values within standard and custom bounds', () => {
      assert.equal(clampElementOffset(0), 0);
      assert.equal(clampElementOffset(500), 500);
      assert.equal(clampElementOffset(-500), -500);
      assert.equal(clampElementOffset(1500), 1200);
      assert.equal(clampElementOffset(-2000), -1200);

      // Floating points rounded to integer
      assert.equal(clampElementOffset(45.6), 46);
      assert.equal(clampElementOffset(-12.4), -12);

      // Custom bounds
      assert.equal(clampElementOffset(150, -50, 100), 100);
      assert.equal(clampElementOffset(-100, -50, 100), -50);

      // Fallbacks
      assert.equal(clampElementOffset(NaN), 0);
      assert.equal(clampElementOffset('abc'), 0);
      assert.equal(clampElementOffset(null), 0);
    });

    it('clampElementScale clamps values within bounds and rounds to 2 decimals', () => {
      assert.equal(clampElementScale(1.0), 1.0);
      assert.equal(clampElementScale(0.5), 0.5);
      assert.equal(clampElementScale(2.0), 2.0);
      assert.equal(clampElementScale(0.2), 0.5);
      assert.equal(clampElementScale(3.5), 2.0);

      // Decimal rounding
      assert.equal(clampElementScale(1.234), 1.23);
      assert.equal(clampElementScale(1.236), 1.24);

      // Custom bounds
      assert.equal(clampElementScale(0.8, 0.9, 1.5), 0.9);
      assert.equal(clampElementScale(1.8, 0.9, 1.5), 1.5);

      // Fallbacks
      assert.equal(clampElementScale(NaN), 1.0);
      assert.equal(clampElementScale(undefined), 1.0);
      assert.equal(clampElementScale('invalid'), 1.0);
    });
  });

  describe('Bounding Box Computations', () => {
    it('computeElementBoundingBox calculates standard offset and scale coordinates', () => {
      const baseBox = { x: 100, y: 200, width: 400, height: 60 };
      const elemState = { xOffset: 25, yOffset: -10, scale: 1.5, align: 'auto', visible: true };

      const computed = computeElementBoundingBox('headline', baseBox, elemState);

      assert.equal(computed.id, 'headline');
      assert.equal(computed.x, 125); // 100 + 25
      assert.equal(computed.y, 190); // 200 - 10
      assert.equal(computed.width, 600); // 400 * 1.5
      assert.equal(computed.height, 90); // 60 * 1.5
      assert.equal(computed.visible, true);
    });

    it('computeElementBoundingBox centers scaled box symmetrically when align is center', () => {
      const baseBox = { x: 100, y: 200, width: 400, height: 60 };
      const elemState = { xOffset: 0, yOffset: 0, scale: 1.2, align: 'center', visible: true };

      const computed = computeElementBoundingBox('tag', baseBox, elemState);

      // cx = 100 + 400 / 2 + 0 = 300
      // w = 400 * 1.2 = 480
      // x = 300 - 480 / 2 = 60
      assert.equal(computed.x, 60);
      assert.equal(computed.width, 480);
      assert.equal(computed.y, 200);
      assert.equal(computed.height, 72);
    });

    it('computeElementBoundingBox handles missing or null baseBox without throwing', () => {
      const computed = computeElementBoundingBox('brand', null, null);
      assert.equal(computed.id, 'brand');
      assert.equal(computed.x, 0);
      assert.equal(computed.y, 0);
      assert.equal(computed.width, 0);
      assert.equal(computed.height, 0);
      assert.equal(computed.visible, true);
    });

    it('computeAllTemplateBoundingBoxes calculates boxes for all configured layout metrics', () => {
      const state = createDefaultTemplateElementsState();
      state.brand.xOffset = 10;
      state.tag.scale = 1.1;

      const layoutMetrics = {
        brand: { x: 50, y: 50, width: 200, height: 50 },
        tag: { x: 50, y: 120, width: 100, height: 30 },
        headline: { x: 50, y: 180, width: 600, height: 100 },
      };

      const boxes = computeAllTemplateBoundingBoxes(state, layoutMetrics);

      assert.ok(boxes.brand);
      assert.equal(boxes.brand.x, 60); // 50 + 10
      assert.equal(boxes.brand.width, 200);

      assert.ok(boxes.tag);
      assert.equal(boxes.tag.width, 110); // 100 * 1.1

      assert.ok(boxes.headline);
      assert.equal(boxes.headline.x, 50);

      // Unconfigured layout metric keys should not be generated
      assert.equal(boxes.footer, undefined);
    });
  });

  describe('Hit-Testing & Interaction Detection', () => {
    const boundingBoxes = {
      tag: { id: 'tag', x: 50, y: 100, width: 120, height: 40, visible: true },
      headline: { id: 'headline', x: 40, y: 90, width: 700, height: 180, visible: true },
      footer: { id: 'footer', x: 50, y: 800, width: 500, height: 40, visible: false },
    };

    it('identifies direct interior hits', () => {
      const hit = hitTestTemplateElement(80, 115, boundingBoxes);
      assert.ok(hit);
      assert.equal(hit.id, 'tag');
    });

    it('identifies boundary hits expanded by padding margin', () => {
      // 5px to the left of tag box (x=50), padding is 12 -> 50 - 5 = 45 is inside (minX = 38)
      const hit = hitTestTemplateElement(45, 115, boundingBoxes, 12);
      assert.ok(hit);
      assert.equal(hit.id, 'tag');
    });

    it('honors priority order: small pills win over overlapping large text blocks', () => {
      // Point (60, 110) is inside BOTH 'tag' (50, 100, 120x40) and 'headline' (40, 90, 700x180)
      const hit = hitTestTemplateElement(60, 110, boundingBoxes);
      assert.ok(hit);
      assert.equal(hit.id, 'tag', 'Tag should take priority over headline');
    });

    it('ignores hidden elements during hit testing', () => {
      // Footer is at y=800, height=40, but visible: false
      const hit = hitTestTemplateElement(100, 810, boundingBoxes);
      assert.equal(hit, null, 'Hidden footer should not register hits');
    });

    it('returns null when clicking empty canvas space outside all boxes and padding', () => {
      const hit = hitTestTemplateElement(950, 500, boundingBoxes);
      assert.equal(hit, null);
    });

    it('supports array representation of bounding boxes', () => {
      const list = [
        { id: 'source', x: 200, y: 100, width: 80, height: 30, visible: true },
        { id: 'brand', x: 50, y: 50, width: 150, height: 40, visible: true },
      ];

      const hit = hitTestTemplateElement(220, 110, list);
      assert.ok(hit);
      assert.equal(hit.id, 'source');
    });
  });

  describe('Delta Transformations & State Mutators', () => {
    it('applyElementDelta increments offsets cleanly without mutating original object', () => {
      const original = { xOffset: 20, yOffset: 30, scale: 1.2, align: 'auto', visible: true, anchor: 'auto' };
      const updated = applyElementDelta(original, 15, -10);

      assert.equal(updated.xOffset, 35);
      assert.equal(updated.yOffset, 20);
      assert.equal(updated.scale, 1.2);

      // Verify immutability
      assert.equal(original.xOffset, 20);
      assert.equal(original.yOffset, 30);
    });

    it('applyElementDelta clamps offsets at maximum boundaries', () => {
      const element = { xOffset: 1190, yOffset: -1190 };
      const updated = applyElementDelta(element, 50, -50);

      assert.equal(updated.xOffset, 1200);
      assert.equal(updated.yOffset, -1200);
    });

    it('resetTemplateElement resets specified element to default while keeping others intact', () => {
      const state = createDefaultTemplateElementsState();
      state.brand.xOffset = 80;
      state.tag.yOffset = -50;

      const resetState = resetTemplateElement(state, 'brand');

      assert.equal(resetState.brand.xOffset, 0);
      assert.equal(resetState.tag.yOffset, -50);
      // Original object not mutated
      assert.equal(state.brand.xOffset, 80);
    });

    it('resetAllTemplateElements returns fresh default state across all 7 elements', () => {
      const defaults = resetAllTemplateElements();
      assert.equal(Object.keys(defaults).length, 7);
      for (const id of TEMPLATE_ELEMENT_IDS) {
        assert.deepEqual(defaults[id], DEFAULT_TEMPLATE_ELEMENT);
      }
    });
  });

  describe('Serialization & Round-trip', () => {
    it('serializeTemplateElements produces clean dictionary and strips extra runtime metadata', () => {
      const dirty = createDefaultTemplateElementsState();
      dirty.headline._selected = true;
      dirty.headline.isDragging = false;
      dirty.headline.tempCache = { buffer: true };

      const serialized = serializeTemplateElements(dirty);

      assert.equal(serialized.headline._selected, undefined);
      assert.equal(serialized.headline.isDragging, undefined);
      assert.equal(serialized.headline.tempCache, undefined);
      assert.equal(serialized.headline.xOffset, 0);
      assert.equal(serialized.headline.scale, 1.0);
    });

    it('round-trip serialize and deserialize preserves state accurately', () => {
      const state = createDefaultTemplateElementsState();
      state.brand.xOffset = 120;
      state.brand.scale = 1.35;
      state.tag.visible = false;
      state.headline.align = 'center';

      const serialized = serializeTemplateElements(state);
      const jsonString = JSON.stringify(serialized);
      const restored = deserializeTemplateElements(jsonString);

      assert.deepEqual(restored, serialized);
      assert.equal(restored.brand.xOffset, 120);
      assert.equal(restored.brand.scale, 1.35);
      assert.equal(restored.tag.visible, false);
      assert.equal(restored.headline.align, 'center');
    });

    it('deserializeTemplateElements gracefully recovers from invalid JSON strings', () => {
      const fallback = deserializeTemplateElements('{ bad json: ...');
      assert.equal(Object.keys(fallback).length, 7);
      assert.equal(fallback.brand.xOffset, 0);
      assert.equal(fallback.tag.scale, 1.0);
    });
  });

  describe('Multi-Object Selection & Group Operations', () => {
    describe('Selection Helpers', () => {
      it('toggleElementSelection adds unselected element and removes selected element', () => {
        const initial = new Set(['brand']);

        // Add 'tag'
        const withTag = toggleElementSelection(initial, 'tag');
        assert.ok(withTag.has('brand'));
        assert.ok(withTag.has('tag'));
        assert.equal(withTag.size, 2);
        // Original Set not mutated
        assert.equal(initial.size, 1);
        assert.ok(!initial.has('tag'));

        // Remove 'brand'
        const withoutBrand = toggleElementSelection(withTag, 'brand');
        assert.ok(!withoutBrand.has('brand'));
        assert.ok(withoutBrand.has('tag'));
        assert.equal(withoutBrand.size, 1);
      });

      it('toggleElementSelection accepts Array and returns a new Set', () => {
        const fromArray = toggleElementSelection(['source', 'headline'], 'footer');
        assert.ok(fromArray instanceof Set);
        assert.equal(fromArray.size, 3);
        assert.ok(fromArray.has('source'));
        assert.ok(fromArray.has('headline'));
        assert.ok(fromArray.has('footer'));

        const removed = toggleElementSelection(['source', 'headline'], 'source');
        assert.equal(removed.size, 1);
        assert.ok(removed.has('headline'));
        assert.ok(!removed.has('source'));
      });

      it('toggleElementSelection handles null, undefined, or empty id safely', () => {
        const empty = toggleElementSelection(null, 'brand');
        assert.ok(empty instanceof Set);
        assert.equal(empty.size, 1);
        assert.ok(empty.has('brand'));

        const noId = toggleElementSelection(new Set(['brand']), null);
        assert.equal(noId.size, 1);
        assert.ok(noId.has('brand'));
      });

      it('selectAllTemplateElements returns a Set containing all 7 TEMPLATE_ELEMENT_IDS', () => {
        const all = selectAllTemplateElements();
        assert.ok(all instanceof Set);
        assert.equal(all.size, 7);
        for (const id of TEMPLATE_ELEMENT_IDS) {
          assert.ok(all.has(id));
        }

        // Mutation does not corrupt source constant
        all.delete('brand');
        assert.equal(all.size, 6);
        assert.equal(TEMPLATE_ELEMENT_IDS.length, 7);
      });

      it('clearTemplateSelection returns a fresh empty Set', () => {
        const cleared = clearTemplateSelection();
        assert.ok(cleared instanceof Set);
        assert.equal(cleared.size, 0);
      });

      it('isElementSelected verifies membership in Set or Array', () => {
        const setSelection = new Set(['headline', 'tag']);
        assert.equal(isElementSelected(setSelection, 'headline'), true);
        assert.equal(isElementSelected(setSelection, 'tag'), true);
        assert.equal(isElementSelected(setSelection, 'footer'), false);

        const arraySelection = ['brand', 'footer'];
        assert.equal(isElementSelected(arraySelection, 'brand'), true);
        assert.equal(isElementSelected(arraySelection, 'details'), false);

        assert.equal(isElementSelected(null, 'brand'), false);
        assert.equal(isElementSelected(undefined, 'brand'), false);
        assert.equal(isElementSelected(setSelection, null), false);
      });
    });

    describe('computeGroupBoundingBox', () => {
      const sampleBoxes = {
        brand: { id: 'brand', x: 50, y: 50, width: 200, height: 60, visible: true },
        tag: { id: 'tag', x: 50, y: 130, width: 140, height: 40, visible: true },
        headline: { id: 'headline', x: 50, y: 190, width: 800, height: 120, visible: true },
        footer: { id: 'footer', x: 50, y: 850, width: 600, height: 50, visible: false },
        collapsed: { id: 'collapsed', x: 50, y: 500, width: 0, height: 0, visible: true },
      };

      it('computes combined bounding box enveloping multiple valid elements', () => {
        // Enveloping brand (50,50 200x60 -> right: 250, bottom: 110)
        // and headline (50,190 800x120 -> right: 850, bottom: 310)
        const group = computeGroupBoundingBox(['brand', 'headline'], sampleBoxes);

        assert.ok(group);
        assert.equal(group.x, 50);
        assert.equal(group.y, 50);
        assert.equal(group.width, 800); // maxX(850) - minX(50)
        assert.equal(group.height, 260); // maxY(310) - minY(50)
        assert.equal(group.count, 2);
        assert.deepEqual(group.ids, ['brand', 'headline']);
      });

      it('computes correct envelope for a single element', () => {
        const group = computeGroupBoundingBox(new Set(['tag']), sampleBoxes);

        assert.ok(group);
        assert.equal(group.x, 50);
        assert.equal(group.y, 130);
        assert.equal(group.width, 140);
        assert.equal(group.height, 40);
        assert.equal(group.count, 1);
        assert.deepEqual(group.ids, ['tag']);
      });

      it('filters out hidden boxes and boxes with non-positive dimensions', () => {
        // footer is visible: false, collapsed has 0 width/height
        const group = computeGroupBoundingBox(['brand', 'footer', 'collapsed'], sampleBoxes);

        assert.ok(group);
        assert.equal(group.count, 1);
        assert.deepEqual(group.ids, ['brand']);
        assert.equal(group.x, 50);
        assert.equal(group.width, 200);
      });

      it('returns null when selection is empty or contains no valid boxes', () => {
        assert.equal(computeGroupBoundingBox([], sampleBoxes), null);
        assert.equal(computeGroupBoundingBox(new Set(), sampleBoxes), null);
        assert.equal(computeGroupBoundingBox(['footer'], sampleBoxes), null); // hidden
        assert.equal(computeGroupBoundingBox(['nonexistent'], sampleBoxes), null);
        assert.equal(computeGroupBoundingBox(null, sampleBoxes), null);
        assert.equal(computeGroupBoundingBox(['brand'], null), null);
      });

      it('supports boundingBoxes provided as an Array', () => {
        const boxArray = [
          { id: 'source', x: 100, y: 200, width: 150, height: 40, visible: true },
          { id: 'details', x: 100, y: 260, width: 400, height: 80, visible: true },
        ];
        const group = computeGroupBoundingBox(['source', 'details'], boxArray);

        assert.ok(group);
        assert.equal(group.x, 100);
        assert.equal(group.y, 200);
        assert.equal(group.width, 400); // maxX(500) - minX(100)
        assert.equal(group.height, 140); // maxY(340) - minY(200)
        assert.equal(group.count, 2);
      });
    });

    describe('applyGroupDelta', () => {
      it('applies translation deltas to selected elements while preserving unselected elements', () => {
        const state = createDefaultTemplateElementsState();
        state.brand.xOffset = 10;
        state.brand.yOffset = 20;
        state.tag.xOffset = 50;
        state.tag.yOffset = 50;
        state.headline.xOffset = 0;

        const updated = applyGroupDelta(state, ['brand', 'tag'], 15, -10);

        // Selected elements updated
        assert.equal(updated.brand.xOffset, 25);
        assert.equal(updated.brand.yOffset, 10);
        assert.equal(updated.tag.xOffset, 65);
        assert.equal(updated.tag.yOffset, 40);

        // Unselected element untouched
        assert.equal(updated.headline.xOffset, 0);

        // Immutability: original state intact
        assert.equal(state.brand.xOffset, 10);
        assert.equal(state.brand.yOffset, 20);
      });

      it('clamps offsets at maximum boundaries (-1200, 1200)', () => {
        const state = createDefaultTemplateElementsState();
        state.source.xOffset = 1190;
        state.source.yOffset = -1190;

        const updated = applyGroupDelta(state, new Set(['source']), 50, -50);
        assert.equal(updated.source.xOffset, 1200);
        assert.equal(updated.source.yOffset, -1200);
      });

      it('handles null, empty, or missing parameters gracefully', () => {
        const state = createDefaultTemplateElementsState();
        const same1 = applyGroupDelta(state, null, 10, 10);
        assert.equal(same1.brand.xOffset, 0);

        const same2 = applyGroupDelta(null, ['brand'], 10, 10);
        assert.deepEqual(same2, {});
      });
    });

    describe('resetGroupElements', () => {
      it('resets only selected elements back to DEFAULT_TEMPLATE_ELEMENT', () => {
        const state = createDefaultTemplateElementsState();
        state.brand.xOffset = 150;
        state.brand.scale = 1.4;
        state.tag.yOffset = -80;
        state.tag.visible = false;
        state.headline.xOffset = 300;
        state.headline.scale = 1.25;

        const reset = resetGroupElements(state, ['brand', 'tag']);

        // Selected are reset
        assert.deepEqual(reset.brand, DEFAULT_TEMPLATE_ELEMENT);
        assert.deepEqual(reset.tag, DEFAULT_TEMPLATE_ELEMENT);

        // Unselected remains customized
        assert.equal(reset.headline.xOffset, 300);
        assert.equal(reset.headline.scale, 1.25);

        // Original object not mutated
        assert.equal(state.brand.xOffset, 150);
      });

      it('handles Set input and preserves immutability', () => {
        const state = createDefaultTemplateElementsState();
        state.footer.xOffset = 99;
        const reset = resetGroupElements(state, new Set(['footer']));
        assert.equal(reset.footer.xOffset, 0);
        assert.equal(state.footer.xOffset, 99);
      });
    });
  });
});

