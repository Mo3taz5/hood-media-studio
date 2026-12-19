# Arrangement & Adaptive Card Density Engine Implementation Plan

> **Goal:** Eliminate oversized, bloated detail cards when typing many lines by implementing line-count adaptive sizing, a 45% height budget cap, a 2-column grid arrangement mode, and a dedicated "Arrangement & Layout" controls dock in Hood Media Studio (`D:\studio`).

## Global Constraints
- Target workspace: `D:\studio`
- Strict 4-tier dark elevation tokens (`--surface-1`, `--surface-2`, `--surface-3`, `--surface-active`, `--ac`, `--bd`)
- Strictly NO letter-spacing on Arabic text (`Cairo` font stack, line-height 1.6-1.8)
- Zero mock debris or TODO stubs
- All automated unit tests must pass (`node --test`)
- Zero ESLint errors or warnings
- Vite production build must compile cleanly

---

### Task 1: Mathematical Line-Count Adaptive Sizing & 2-Column Grid Solver
**Files:**
- Create/Modify: `D:\studio\src\lib\card-layout.js`
- Test: `D:\studio\test\card-layout.test.js`

**Interfaces:**
- `getAdaptiveCardMetrics(lineCount, densityMode, customHeight, customGap)`: Returns `{ baseBh, baseDs, baseGap, paddingX, barW, radius }`.
- `computeArrangementLayout({ lines, headlineLines, availHeight, layoutMode, densityMode, customHeight, customGap, yOffset, align, isRtl, canvasWidth })`: Returns exact coordinate layout for headline, columns, and cards.

---

### Task 2: Arrangement & Layout UI Dock in Sidebar
**Files:**
- Modify: `D:\studio\index.html`
- Modify: `D:\studio\src\style.css`

**Controls Added:**
- Accordion `<details class="grp" open><summary>ترتيب وتوزيع النصوص (Arrangement)</summary>`
- `#arrLayout`: Layout Mode (تلقائي ذكي / عمود واحد / عمودين Grid)
- `#arrDensity`: Density Mode (تلقائي متجاوب / مدمج ناعم / قياسي / مخصص)
- `#arrCardHeight`: Custom card height slider (28px - 78px)
- `#arrAlign`: Card alignment buttons (يمين / وسط / يسار)
- `#arrYOffset`: Vertical position slider (-250px to +250px)
- `#arrGap`: Card spacing slider (2px - 16px)

---

### Task 3: Canvas Integration & State Persistence in `src/main.js`
**Files:**
- Modify: `D:\studio\src\main.js`

**Integrations:**
- Wire arrangement controls to DOM and live `draw(t)` loop.
- Support 1-column and 2-column grid rendering on canvas with sub-pixel crisp borders, accent bars, and text centering.
- Guarantee Safe Zone Clamping: text never flies into the header or collides with footer.
- Persist arrangement settings in `getDraftData()` and restore in `loadSettings()`.

---

### Task 4: Unit Test Suite & Verification Gates
**Files:**
- Create: `D:\studio\test\card-layout.test.js`

**Verifications:**
- Test line-count adaptive shrinkage across 1, 2, 4, 8, 11 lines.
- Test 2-column distribution math and column bounding boxes.
- Test height budget enforcement (never exceeding 48% of available space).
- Run `npm test`, `npm run lint`, `npm run build`.

---

### Task 5: The Iron Audit Gate
- Dispatch `inspector_general` for terminal verification and binding approval.
