/**
 * Hood Media Studio — Template Elements Control Engine
 * Mathematical state management, bounding box computations,
 * hit-testing, and delta transformations for overlay template elements.
 */

export const TEMPLATE_ELEMENT_IDS = Object.freeze([
  'brand',
  'tag',
  'source',
  'headline',
  'details',
  'platforms',
  'footer',
]);

export const DEFAULT_TEMPLATE_ELEMENT = Object.freeze({
  xOffset: 0,
  yOffset: 0,
  scale: 1.0,
  align: 'auto',
  visible: true,
  anchor: 'auto',
});

export const HIT_TEST_PRIORITY = Object.freeze([
  'tag',
  'source',
  'platforms',
  'brand',
  'footer',
  'details',
  'headline',
]);

/**
 * Clamps and rounds element position offset.
 * @param {number} val
 * @param {number} [min=-1200]
 * @param {number} [max=1200]
 * @returns {number}
 */
export function clampElementOffset(val, min = -1200, max = 1200) {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : Number(val);
  const safe = Number.isFinite(num) ? Math.round(num) : 0;
  return Math.min(Math.max(safe, min), max);
}

/**
 * Clamps and rounds element scale factor to 2 decimal places.
 * @param {number} val
 * @param {number} [min=0.5]
 * @param {number} [max=2.0]
 * @returns {number}
 */
export function clampElementScale(val, min = 0.5, max = 2.0) {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : Number(val);
  const safe = Number.isFinite(num) ? num : 1.0;
  const clamped = Math.min(Math.max(safe, min), max);
  return Math.round(clamped * 100) / 100;
}

/**
 * Creates a brand new default state dictionary for all 7 template elements.
 * @returns {Record<string, { xOffset: number, yOffset: number, scale: number, align: string, visible: boolean, anchor: string }>}
 */
export function createDefaultTemplateElementsState() {
  const state = {};
  for (const id of TEMPLATE_ELEMENT_IDS) {
    state[id] = { ...DEFAULT_TEMPLATE_ELEMENT };
  }
  return state;
}

/**
 * Normalizes, sanitizes, and repairs any raw template elements state.
 * Gracefully handles null, undefined, primitives, corrupted items, and legacy structures.
 * @param {unknown} raw
 * @returns {Record<string, { xOffset: number, yOffset: number, scale: number, align: string, visible: boolean, anchor: string }>}
 */
export function normalizeTemplateElementsState(raw) {
  const result = {};
  const source = raw && typeof raw === 'object' ? raw : {};

  for (const id of TEMPLATE_ELEMENT_IDS) {
    const item = source[id] && typeof source[id] === 'object' ? source[id] : {};

    let visible = DEFAULT_TEMPLATE_ELEMENT.visible;
    if (item.visible === false || item.visible === 'false') {
      visible = false;
    } else if (item.visible === true || item.visible === 'true') {
      visible = true;
    } else if (item.visible !== undefined && item.visible !== null) {
      visible = Boolean(item.visible);
    }

    result[id] = {
      xOffset: clampElementOffset(item.xOffset ?? DEFAULT_TEMPLATE_ELEMENT.xOffset),
      yOffset: clampElementOffset(item.yOffset ?? DEFAULT_TEMPLATE_ELEMENT.yOffset),
      scale: clampElementScale(item.scale ?? DEFAULT_TEMPLATE_ELEMENT.scale),
      align: typeof item.align === 'string' && item.align ? item.align : DEFAULT_TEMPLATE_ELEMENT.align,
      visible,
      anchor: typeof item.anchor === 'string' && item.anchor ? item.anchor : DEFAULT_TEMPLATE_ELEMENT.anchor,
    };
  }

  return result;
}

/**
 * Computes bounding box for a single element given its base box and current state.
 * @param {string} id
 * @param {{ x: number, y: number, width: number, height: number }} baseBox
 * @param {{ xOffset?: number, yOffset?: number, scale?: number, align?: string, visible?: boolean }} elemState
 * @returns {{ id: string, x: number, y: number, width: number, height: number, visible: boolean }}
 */
export function computeElementBoundingBox(id, baseBox, elemState) {
  const state = elemState || DEFAULT_TEMPLATE_ELEMENT;
  const bb = baseBox || { x: 0, y: 0, width: 0, height: 0 };
  const bx = Number.isFinite(bb.x) ? bb.x : 0;
  const by = Number.isFinite(bb.y) ? bb.y : 0;
  const bw = Number.isFinite(bb.width) ? bb.width : 0;
  const bh = Number.isFinite(bb.height) ? bb.height : 0;

  const scale = Number.isFinite(state.scale) ? state.scale : 1.0;
  const xOffset = Number.isFinite(state.xOffset) ? state.xOffset : 0;
  const yOffset = Number.isFinite(state.yOffset) ? state.yOffset : 0;

  const w = bw * scale;
  const h = bh * scale;

  let x;
  if (state.align === 'center') {
    const cx = bx + (bw / 2) + xOffset;
    x = cx - (w / 2);
  } else {
    x = bx + xOffset;
  }
  const y = by + yOffset;

  return {
    id,
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(w),
    height: Math.round(h),
    visible: state.visible !== false,
  };
}

/**
 * Computes bounding boxes for all active template elements.
 * @param {Record<string, any>} elementsState
 * @param {Record<string, { x: number, y: number, width: number, height: number }>} layoutMetrics
 * @returns {Record<string, { id: string, x: number, y: number, width: number, height: number, visible: boolean }>}
 */
export function computeAllTemplateBoundingBoxes(elementsState, layoutMetrics) {
  const normState = normalizeTemplateElementsState(elementsState);
  const metrics = layoutMetrics && typeof layoutMetrics === 'object' ? layoutMetrics : {};
  const result = {};

  for (const id of TEMPLATE_ELEMENT_IDS) {
    const baseBox = metrics[id];
    if (baseBox && typeof baseBox === 'object') {
      result[id] = computeElementBoundingBox(id, baseBox, normState[id]);
    }
  }

  return result;
}

/**
 * Hit-tests canvas coordinates (px, py) against bounding boxes.
 * Evaluates priority order (pills before text blocks).
 * Respects element visibility and optional selection padding.
 * @param {number} px
 * @param {number} py
 * @param {Record<string, any> | Array<any>} boundingBoxes
 * @param {number} [padding=12]
 * @returns {{ id: string, box: any } | null}
 */
export function hitTestTemplateElement(px, py, boundingBoxes, padding = 12) {
  if (!Number.isFinite(px) || !Number.isFinite(py) || !boundingBoxes) {
    return null;
  }

  const boxMap = {};
  if (Array.isArray(boundingBoxes)) {
    for (const b of boundingBoxes) {
      if (b && b.id) {
        boxMap[b.id] = b;
      }
    }
  } else if (typeof boundingBoxes === 'object') {
    for (const [key, val] of Object.entries(boundingBoxes)) {
      if (val && typeof val === 'object') {
        boxMap[key] = { id: key, ...val };
      }
    }
  }

  const pad = Number.isFinite(padding) ? padding : 12;

  // Test in strict priority order first
  for (const id of HIT_TEST_PRIORITY) {
    const box = boxMap[id];
    if (!box || box.visible === false) {
      continue;
    }

    const minX = box.x - pad;
    const maxX = box.x + box.width + pad;
    const minY = box.y - pad;
    const maxY = box.y + box.height + pad;

    if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
      return { id, box };
    }
  }

  // Fallback for any non-standard elements present in boxMap
  for (const [id, box] of Object.entries(boxMap)) {
    if (HIT_TEST_PRIORITY.includes(id) || !box || box.visible === false) {
      continue;
    }

    const minX = box.x - pad;
    const maxX = box.x + box.width + pad;
    const minY = box.y - pad;
    const maxY = box.y + box.height + pad;

    if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
      return { id, box };
    }
  }

  return null;
}

/**
 * Pure state updater: returns a new element state object with delta added to offsets.
 * @param {{ xOffset?: number, yOffset?: number, scale?: number, align?: string, visible?: boolean, anchor?: string }} elemState
 * @param {number} dx
 * @param {number} dy
 * @returns {{ xOffset: number, yOffset: number, scale: number, align: string, visible: boolean, anchor: string }}
 */
export function applyElementDelta(elemState, dx, dy) {
  const current = elemState || DEFAULT_TEMPLATE_ELEMENT;
  const currentX = Number.isFinite(current.xOffset) ? current.xOffset : 0;
  const currentY = Number.isFinite(current.yOffset) ? current.yOffset : 0;
  const deltaX = Number.isFinite(dx) ? dx : 0;
  const deltaY = Number.isFinite(dy) ? dy : 0;

  return {
    ...current,
    xOffset: clampElementOffset(currentX + deltaX),
    yOffset: clampElementOffset(currentY + deltaY),
  };
}

/**
 * Resets a single template element to default configuration.
 * @param {Record<string, any>} state
 * @param {string} id
 * @returns {Record<string, any>}
 */
export function resetTemplateElement(state, id) {
  const norm = normalizeTemplateElementsState(state);
  return {
    ...norm,
    [id]: { ...DEFAULT_TEMPLATE_ELEMENT },
  };
}

/**
 * Resets all template elements to default configuration.
 * @returns {Record<string, any>}
 */
export function resetAllTemplateElements() {
  return createDefaultTemplateElementsState();
}

/**
 * Serializes template elements state into a clean, minimal JSON-serializable dictionary.
 * Strips transient runtime properties or extraneous fields.
 * @param {Record<string, any>} state
 * @returns {Record<string, { xOffset: number, yOffset: number, scale: number, align: string, visible: boolean, anchor: string }>}
 */
export function serializeTemplateElements(state) {
  const norm = normalizeTemplateElementsState(state);
  const serialized = {};

  for (const id of TEMPLATE_ELEMENT_IDS) {
    const elem = norm[id];
    serialized[id] = {
      xOffset: elem.xOffset,
      yOffset: elem.yOffset,
      scale: elem.scale,
      align: elem.align,
      visible: elem.visible,
      anchor: elem.anchor,
    };
  }

  return serialized;
}

/**
 * Deserializes raw template elements state or JSON string into a validated state.
 * @param {unknown} raw
 * @returns {Record<string, { xOffset: number, yOffset: number, scale: number, align: string, visible: boolean, anchor: string }>}
 */
export function deserializeTemplateElements(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  }
  return normalizeTemplateElementsState(parsed);
}

/**
 * Toggles an element ID in a selection set or list.
 * Pure function. Given a Set or Array and an id, returns a new Set.
 * If id was in selectedSet, removes it. Otherwise adds it.
 * @param {Set<string> | Array<string>} selectedSet
 * @param {string} id
 * @returns {Set<string>}
 */
export function toggleElementSelection(selectedSet, id) {
  const next = new Set(selectedSet || []);
  if (!id) return next;
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

/**
 * Returns a Set containing all 7 element IDs from TEMPLATE_ELEMENT_IDS.
 * @returns {Set<string>}
 */
export function selectAllTemplateElements() {
  return new Set(TEMPLATE_ELEMENT_IDS);
}

/**
 * Returns a new empty Set.
 * @returns {Set<string>}
 */
export function clearTemplateSelection() {
  return new Set();
}

/**
 * Returns boolean checking if id is in selectedSet.
 * @param {Set<string> | Array<string>} selectedSet
 * @param {string} id
 * @returns {boolean}
 */
export function isElementSelected(selectedSet, id) {
  if (!selectedSet || !id) return false;
  if (typeof selectedSet.has === 'function') {
    return selectedSet.has(id);
  }
  if (Array.isArray(selectedSet) || typeof selectedSet.includes === 'function') {
    return selectedSet.includes(id);
  }
  return false;
}

/**
 * Computes bounding box enveloping all selected elements.
 * Accepts selectedIds (iterable: Set or Array) and boundingBoxes (Record<string, Box> or array of boxes).
 * Gathers boxes for each ID in selectedIds.
 * Filters boxes where box && box.visible !== false && box.width > 0 && box.height > 0.
 * If no valid boxes found, returns null.
 * Computes outer envelope:
 *   minX = Math.min(...boxes.map(b => b.x))
 *   minY = Math.min(...boxes.map(b => b.y))
 *   maxX = Math.max(...boxes.map(b => b.x + b.width))
 *   maxY = Math.max(...boxes.map(b => b.y + b.height))
 * Returns { x: minX, y: minY, width: maxX - minX, height: maxY - minY, count: validBoxes.length, ids: validBoxes.map(b => b.id) }
 * @param {Iterable<string>} selectedIds
 * @param {Record<string, any> | Array<any>} boundingBoxes
 * @returns {{ x: number, y: number, width: number, height: number, count: number, ids: string[] } | null}
 */
export function computeGroupBoundingBox(selectedIds, boundingBoxes) {
  if (!selectedIds || !boundingBoxes) return null;

  const boxMap = {};
  if (Array.isArray(boundingBoxes)) {
    for (const b of boundingBoxes) {
      if (b && b.id) {
        boxMap[b.id] = b;
      }
    }
  } else if (typeof boundingBoxes === 'object') {
    for (const [key, val] of Object.entries(boundingBoxes)) {
      if (val && typeof val === 'object') {
        boxMap[key] = val.id ? val : { id: key, ...val };
      }
    }
  }

  const ids = Array.isArray(selectedIds) || selectedIds instanceof Set ? selectedIds : Array.from(selectedIds);
  const validBoxes = [];

  for (const id of ids) {
    const box = boxMap[id];
    if (
      box &&
      box.visible !== false &&
      Number.isFinite(box.x) &&
      Number.isFinite(box.y) &&
      Number.isFinite(box.width) &&
      Number.isFinite(box.height) &&
      box.width > 0 &&
      box.height > 0
    ) {
      validBoxes.push(box);
    }
  }

  if (validBoxes.length === 0) {
    return null;
  }

  const minX = Math.min(...validBoxes.map((b) => b.x));
  const minY = Math.min(...validBoxes.map((b) => b.y));
  const maxX = Math.max(...validBoxes.map((b) => b.x + b.width));
  const maxY = Math.max(...validBoxes.map((b) => b.y + b.height));

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    count: validBoxes.length,
    ids: validBoxes.map((b) => b.id),
  };
}

/**
 * Pure immutable function. Clones elementsState.
 * For each id in selectedIds:
 *   If elementsState[id] exists:
 *     Updates xOffset = clampElementOffset((elem.xOffset || 0) + dx)
 *     Updates yOffset = clampElementOffset((elem.yOffset || 0) + dy)
 * Returns the updated state object without mutating original.
 * @param {Record<string, any>} elementsState
 * @param {Iterable<string>} selectedIds
 * @param {number} dx
 * @param {number} dy
 * @returns {Record<string, any>}
 */
export function applyGroupDelta(elementsState, selectedIds, dx, dy) {
  const source = elementsState && typeof elementsState === 'object' ? elementsState : {};
  const next = { ...source };
  if (!selectedIds) return next;

  const ids = Array.isArray(selectedIds) || selectedIds instanceof Set ? selectedIds : Array.from(selectedIds);
  const deltaX = Number.isFinite(dx) ? dx : 0;
  const deltaY = Number.isFinite(dy) ? dy : 0;

  for (const id of ids) {
    if (next[id] && typeof next[id] === 'object') {
      const elem = next[id];
      const currentX = Number.isFinite(elem.xOffset) ? elem.xOffset : 0;
      const currentY = Number.isFinite(elem.yOffset) ? elem.yOffset : 0;
      next[id] = {
        ...elem,
        xOffset: clampElementOffset(currentX + deltaX),
        yOffset: clampElementOffset(currentY + deltaY),
      };
    }
  }

  return next;
}

/**
 * Pure immutable function. Clones elementsState.
 * For each id in selectedIds:
 *   If elementsState[id] exists:
 *     Resets to { ...DEFAULT_TEMPLATE_ELEMENT }.
 * Returns updated state object.
 * @param {Record<string, any>} elementsState
 * @param {Iterable<string>} selectedIds
 * @returns {Record<string, any>}
 */
export function resetGroupElements(elementsState, selectedIds) {
  const source = elementsState && typeof elementsState === 'object' ? elementsState : {};
  const next = { ...source };
  if (!selectedIds) return next;

  const ids = Array.isArray(selectedIds) || selectedIds instanceof Set ? selectedIds : Array.from(selectedIds);
  for (const id of ids) {
    if (next[id] !== undefined) {
      next[id] = { ...DEFAULT_TEMPLATE_ELEMENT };
    }
  }

  return next;
}

