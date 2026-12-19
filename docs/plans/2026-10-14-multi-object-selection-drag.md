# Phased Implementation Plan: Multi-Object Selection & Simultaneous Group Dragging
**Document:** `docs/plans/2026-10-14-multi-object-selection-drag.md`  
**Status:** Approved for Implementation  
**Estimated Timeline:** 4 Bite-Sized Phases  

---

## 1. Primary Objectives & Acceptance Criteria
- [ ] Pure mathematical engine in `src/lib/template-elements.js` for group bounding boxes, group delta translation, and group resets.
- [ ] Multi-selection on canvas via `Ctrl` + Click, `Cmd` + Click, and `Shift` + Click.
- [ ] Normal click on an unselected element selects only that element; normal click on an element *inside* an already-selected group preserves the group and initiates group dragging.
- [ ] Clicking empty canvas deselects all elements.
- [ ] Pointermove translates all elements in `selectedTemplateElementIds` simultaneously in real-time.
- [ ] Master group bounding box drawn on canvas with dashed borders, corner pins, and count badge (`[🎯 تم تحديد X عناصر]`).
- [ ] Keyboard nudging with Arrow keys moves all selected elements together (2px standard, 10px with Shift).
- [ ] `Escape` deselects all; `Ctrl+A`/`Cmd+A` over canvas selects all elements.
- [ ] Sidebar `#tplElemPills` highlights all selected items; `#tplInspectorDock` adapts to Group Mode when 2+ items are selected.
- [ ] 100% test coverage with zero regressions across `npm test`, `npm run lint`, and `npm run build`.

---

## 2. Target File Ledger
| File | Action | Purpose |
|------|--------|---------|
| `src/lib/template-elements.js` | MODIFY | Add group bounding box math, group delta application, group reset, and selection set helpers |
| `test/template-elements.test.js` | MODIFY | Add unit tests for all new pure functions and edge cases |
| `test/multi-select-template.test.js` | CREATE | Dedicated test suite for multi-selection logic and group delta math |
| `src/main.js` | MODIFY | Upgrade selection state to `Set`, handle modifier clicks, group drag, group rendering, keyboard nudging, and dock UI |
| `src/lib/ui-i18n.js` | MODIFY | Add Arabic and English localization keys for multi-selection badges and group actions |
| `src/style.css` | MODIFY | Add styles for group inspector dock, multi-pill states, and group badge |
| `index.html` | MODIFY | Add group inspector template container and group action buttons |

---

## 3. Phased Implementation Tasks

### Phase 1: Pure Mathematical Engine & Unit Tests
**Assigned Subagent:** `test_engineer` & `backend_engineer`  
**Target Files:** `src/lib/template-elements.js`, `test/template-elements.test.js`, `test/multi-select-template.test.js`

#### Tasks:
1. **Selection Set Helper Functions**:
   ```javascript
   export function toggleElementSelection(selectedSet, id);
   export function selectAllTemplateElements();
   export function clearTemplateSelection();
   export function isElementSelected(selectedSet, id);
   ```
2. **`computeGroupBoundingBox(selectedIds, boundingBoxes)`**:
   - Accepts `selectedIds` (`Set` or `Array`) and `boundingBoxes` (`Record<string, Box>`).
   - Filters active, visible boxes with width > 0 and height > 0.
   - Computes envelope `minX`, `minY`, `maxX`, `maxY`, `width`, `height`.
   - Returns `{ x, y, width, height, count, ids }` or `null` if empty.
3. **`applyGroupDelta(elementsState, selectedIds, dx, dy)`**:
   - Pure immutable function. Clones `elementsState`.
   - For every element in `selectedIds`: applies delta with `clampElementOffset`.
   - Preserves scales, alignments, visibility, and unselected elements unchanged.
4. **`resetGroupElements(elementsState, selectedIds)`**:
   - Pure immutable function. Resets each element in `selectedIds` back to `{ ...DEFAULT_TEMPLATE_ELEMENT }`.
5. **Unit Tests**:
   - Add tests to `test/template-elements.test.js` verifying:
     - Group bounding box calculation for 1, 2, 3, and 7 elements.
     - Group bounding box returns null for empty selection or hidden elements.
     - `applyGroupDelta` shifts multiple elements simultaneously and clamps boundaries.
     - `resetGroupElements` resets only targeted elements.
     - `toggleElementSelection` cleanly adds and removes elements without mutation.
   - Create `test/multi-select-template.test.js` with end-to-end mathematical workflows.
6. **Verification Gate**:
   - Run `npm test` -> All tests pass.

---

### Phase 2: Canvas Multi-Selection & Synchronous Group Drag Engine
**Assigned Subagent:** `electron_native` (Runtime Specialist)  
**Target Files:** `src/main.js`

#### Tasks:
1. **State Refactoring in `src/main.js`**:
   - Define `let selectedTemplateElementIds = new Set(['brand']);`
   - Maintain `selectedTemplateElementId` as a getter/sync helper for single-item backward compatibility.
2. **Canvas `pointerdown` Multi-Select Logic**:
   - Determine if modifier is pressed: `const isMulti = e.ctrlKey || e.metaKey || e.shiftKey;`
   - If `hitTpl`:
     - If `isMulti`:
       - Toggle `hitTpl.id` in `selectedTemplateElementIds`.
       - Update `selectedTemplateElementId = hitTpl.id`.
       - Sync UI and redraw.
     - Else (normal click):
       - If `selectedTemplateElementIds.has(hitTpl.id)` and `selectedTemplateElementIds.size > 1`:
         - **PRESERVE GROUP**: Keep entire group intact so dragging moves the whole group!
       - Else:
         - Set `selectedTemplateElementIds = new Set([hitTpl.id])`.
         - `selectedTemplateElementId = hitTpl.id`.
     - Initialize `templateDragState`:
       ```javascript
       const origPositions = new Map();
       for (const id of selectedTemplateElementIds) {
         const el = templateElementsState[id] || DEFAULT_TEMPLATE_ELEMENT;
         origPositions.set(id, { origX: el.xOffset || 0, origY: el.yOffset || 0 });
       }
       templateDragState = {
         startX: px,
         startY: py,
         origPositions,
         hasMoved: false
       };
       ```
   - If click on empty canvas and `!isMulti`:
     - `selectedTemplateElementIds.clear()`;
     - `selectedTemplateElementId = null`;
     - Sync UI and redraw.
3. **Canvas `pointermove` Synchronous Dragging**:
   - If `templateDragState`:
     - Calculate `dx = px - templateDragState.startX` and `dy = py - templateDragState.startY`.
     - If `Math.hypot(dx, dy) > 2`, set `templateDragState.hasMoved = true`.
     - Update all selected elements simultaneously:
       ```javascript
       for (const [id, orig] of templateDragState.origPositions) {
         const elem = templateElementsState[id];
         if (elem) {
           elem.xOffset = clampElementOffset(orig.origX + dx);
           elem.yOffset = clampElementOffset(orig.origY + dy);
         }
       }
       ```
     - Update inspector sliders if single element.
     - Call `draw()` and `notifyChange()`.
4. **Canvas `pointerup`**:
   - Clear `templateDragState = null`.
   - Call `notifyChange()`.
5. **Keyboard Controls (`keydown`)**:
   - Arrow keys (Left, Right, Up, Down):
     - `const step = e.shiftKey ? 10 : 2;`
     - Shifts all elements in `selectedTemplateElementIds` together!
   - `Escape`:
     - Clears selection.
   - `Ctrl+A` / `Cmd+A`:
     - When not in text input and template interactive mode is on: selects all 7 elements (`selectAllTemplateElements()`).
6. **Verification Gate**:
   - Verify drag mechanics with mock events in tests; verify zero syntax errors.

---

### Phase 3: Canvas Master Group Visual Overlay & Tactical HUD
**Assigned Subagent:** `ui_designer` / `art_director`  
**Target Files:** `src/main.js`, `src/style.css`

#### Tasks:
1. **Canvas HUD Overlay in `draw(t)`**:
   - If `selectedTemplateElementIds.size === 1`:
     - Draw current single element dashed box with 8 handles and element name badge (existing behavior).
   - If `selectedTemplateElementIds.size >= 2`:
     - For EACH selected element:
       - Draw light secondary dashed border (`rgba(124, 111, 255, 0.45)`, width 1.5, dash `[4, 4]`).
     - Compute Master Group Bounding Box:
       - `const grpBox = computeGroupBoundingBox(selectedTemplateElementIds, currentTemplateBoxes);`
     - Draw Master Enclosing Box:
       - Outer dashed accent rectangle (`#7c6fff`, width: 2.5, dash `[8, 6]`, shadow blur: 10, shadowColor: `rgba(124, 111, 255, 0.7)`).
       - 8 Handles (4 corners + 4 midpoints) with white fills and accent borders.
       - Floating Tactical Group Badge:
         - Text: Arabic: `🎯 تم تحديد ${count} عناصر — اسحب للتحريك الجماعي` / English: `🎯 ${count} Elements Selected — Drag to Move Group`.
         - Styled with rounded pill background (`#7c6fff`), white bold Cairo text, perfectly centered.
2. **Verification Gate**:
   - Inspect canvas rendering fidelity; ensure smooth 60fps performance during group drag.

---

### Phase 4: Sidebar Inspector Dock Multi-Mode & Localization
**Assigned Subagent:** `ui_designer` & `localization_specialist`  
**Target Files:** `index.html`, `src/main.js`, `src/style.css`, `src/lib/ui-i18n.js`

#### Tasks:
1. **Sidebar Element Selector Pills (`#tplElemPills`)**:
   - Support multi-pill highlighting:
     ```javascript
     $('tplElemPills').querySelectorAll('.tpl-pill').forEach(btn => {
       btn.classList.toggle('on', selectedTemplateElementIds.has(btn.dataset.elem));
     });
     ```
   - Clicking a pill with `Ctrl` or `Shift` toggles its selection in `selectedTemplateElementIds`.
   - Clicking without modifier selects only that element.
2. **Adaptive Inspector Dock (`#tplInspectorDock`)**:
   - When 0 elements selected:
     - Shows helper placeholder: `انقر على أي عنصر في الكادر لتحديده (اضغط CTRL أو SHIFT للتحديد المتعدد)`.
   - When 1 element selected:
     - Displays normal single element controls (X, Y, Scale, Align, Visibility, Quick Anchor, Reset).
   - When 2+ elements selected:
     - Displays **Group Mode Inspector**:
       - Group Badge: `🎯 مجموعة عناصر (${count}): [🏢 🏷️ 📢]`.
       - Relative Group Nudging Buttons (Up, Down, Left, Right).
       - Group Align Tools: Align Left, Align Center, Align Right, Align Top, Align Middle, Align Bottom.
       - Bulk Reset Button: `↺ إعادة ضبط العناصر المحددة (${count})`.
3. **Styles in `src/style.css`**:
   - Adhere to `AI-Design-Playbook.md` 4-tier dark elevation tokens.
   - Arabic Cairo font with `letter-spacing: normal` (never tracked out).
   - Tactical HUD badges with subtle glow.
4. **Localization in `src/lib/ui-i18n.js`**:
   - Add keys for `tplGroupSelected`, `tplGroupNudge`, `tplGroupReset`, `tplGroupAlign`, `tplSelectHint`.
5. **Verification Gate**:
   - Run `npm test` -> 100% pass.
   - Run `npm run lint` -> 0 errors.
   - Run `npm run build` -> Clean Vite production bundle.

---

## 4. Subagent Delegation Briefs for Commander
1. **Track A (Engine & Math)**: Dispatch `backend_engineer` / `test_engineer` for Phase 1 (`src/lib/template-elements.js` & `test/`).
2. **Track B (Canvas Runtime & Drag)**: Dispatch `electron_native` for Phase 2 (`src/main.js` pointer and keyboard events).
3. **Track C (Visuals & UI Dock)**: Dispatch `ui_designer` & `localization_specialist` for Phases 3 & 4 (`src/main.js`, `index.html`, `src/style.css`, `src/lib/ui-i18n.js`).
4. **Final Gate (Iron Audit)**: Dispatch `inspector_general` for strict compliance audit before user release.
