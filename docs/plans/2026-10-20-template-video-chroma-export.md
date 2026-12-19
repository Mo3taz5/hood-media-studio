# Template Video Chroma & Transparent Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow users to export the animated Hood News template as a standalone video overlay (Chroma Green `#00FF00`, Chroma Blue `#0000FF`, or Transparent Alpha WebM) with full text transition animations, Cairo typography, detail cards, and brand chrome, without requiring any background video file, for direct 2nd-layer compositing in Premiere Pro, CapCut, and DaVinci Resolve.

**Architecture:** A pure mathematical helper module (`src/lib/template-video-export.js`) calculates timeline duration from subtitle segments and provides chroma cutout logic. `draw(t)` in `src/main.js` supports an active template export mode that fills the video viewport with pure chroma green/blue or clears alpha, while skipping contaminating gradient washes. `exportVideo` is enhanced to support template-only exports without requiring a background video file. A professional dark-elevation modal in `index.html` and `src/style.css` provides one-click export controls with format and duration selection.

**Tech Stack:** JavaScript (ES Modules), HTML5 Canvas 2D API, MediaStream Recording API (`cv.captureStream`), Node.js built-in test runner (`node --test`), CSS 4-tier dark elevation design system (`AI-Design-Playbook.md`).

**Spec:** User request: "مش زابطه طب شو رايك ترجع للاصلي الستوديو وضيف خيار تصدير القالب كفيديو يعني كل شيء يكون زي بالقالب والكلا والانيميشن تاع تغيير النص بالفيديو بس ما في فيديو وفاضي يعني زي كانو معمول جرين سكرين ازاله بالجزء الي لازم يكون فيه فيديو عشان اقدر احطه عاي فيديو كفيديو ثاني طبقه فو بمحرر ثاني وتزبط"

## Global Constraints
- Target workspace: `D:\studio`
- Zero regression on existing 302 unit tests in `D:\studio`
- Clean Chroma Green `#00FF00` with 0 fringe/bleed for Premiere Pro Ultra Key & CapCut Chroma Key
- Transparent Alpha WebM (`video/webm;codecs=vp9`) support for native transparency
- Cairo font for Arabic with 0 letter-spacing and 4-tier dark elevation tokens
- ESLint: 0 errors (`npm run lint`), Production build: clean (`npm run build`)
- Mandatory audit gate: `inspector_general` must inspect and pass before delivery

---

### Task 1: Mathematical Logic & Duration Calculation Engine (`src/lib/template-video-export.js`)

**Files:**
- Create: `D:\studio\src\lib\template-video-export.js`
- Test: `D:\studio\test\template-video-export.test.js`

**Interfaces:**
- Produces:
  - `getTemplateOverlayDuration(segs, outPoint, fallbackDuration = 10): number`
  - `getChromaFillStyle(mode: 'green' | 'blue' | 'alpha'): string`
  - `getExportMimeType(format: 'mp4' | 'webm', isAlpha: boolean): string[]`
  - `formatDurationDisplay(seconds: number): string`

- [ ] **Step 1: Write the failing unit tests**
Create `D:\studio\test\template-video-export.test.js` testing duration calculation from caption segments, duration overrides, chroma fill styles, and MIME type lists.

- [ ] **Step 2: Run tests to verify they fail**
Run: `node --test test/template-video-export.test.js`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement `src/lib/template-video-export.js`**
Write pure calculation helpers for template video export:
- Calculate cumulative and normalized caption durations.
- Chroma fill colors: `#00ff00` for green screen, `#0000ff` for blue screen, `transparent` for alpha.
- Recommended MIME types prioritizing VP9 with alpha for WebM when alpha is requested.

- [ ] **Step 4: Run tests to verify they pass**
Run: `node --test test/template-video-export.test.js`
Expected: PASS

---

### Task 2: Canvas Chroma Rendering & Video Viewport Cutout in `draw(t)`

**Files:**
- Modify: `D:\studio\src\main.js:1480-1610`
- Test: `D:\studio\test\template-video-export.test.js`

**Interfaces:**
- Consumes: `getChromaFillStyle` from `src/lib/template-video-export.js`
- Modifies: `draw(t)` to support `templateExportConfig`

- [ ] **Step 1: Add unit test verifying chroma cutout canvas operations**
Add test in `test/template-video-export.test.js` verifying that mock canvas context receives chroma fill or clearRect according to export mode.

- [ ] **Step 2: Update `draw(t)` in `src/main.js`**
When `templateExportConfig` is active:
- Inside `poly(m, m, iw, ih, CH); x.clip();`:
  - If `mode === 'alpha'`: `x.clearRect(0, 0, W, H);`
  - If `mode === 'green'`: `x.fillStyle = '#00ff00'; x.fillRect(0, 0, W, H);`
  - If `mode === 'blue'`: `x.fillStyle = '#0000ff'; x.fillRect(0, 0, W, H);`
- If `!templateExportConfig.includeGradient`:
  - Skip `g2` bottom gradient so that the green screen remains 100% pure chroma `#00FF00` without color pollution.
- Outer cyber-chamfer frame, Brand Box, Tag, Source, Animated Headlines, Detail Cards, Gaming Platform badges, Footer, and Progress Bar render over the chroma canvas with full fidelity.

- [ ] **Step 3: Run full test suite**
Run: `npm test`
Expected: 302+ tests passing.

---

### Task 3: Template-Only Video Export Pipeline in `exportVideo`

**Files:**
- Modify: `D:\studio\src\main.js:2344-2460`
- Test: `D:\studio\test\template-video-export.test.js`

**Interfaces:**
- Produces: `exportTemplateVideo(options: { mode: 'green' | 'blue' | 'alpha', fps?: number, bitrate?: number, includeGradient?: boolean })`

- [ ] **Step 1: Write unit test for template export duration resolution**
Test that `exportTemplateVideo` accurately sets timeline duration, out point, and cleans up state on completion.

- [ ] **Step 2: Implement `exportTemplateVideo` in `src/main.js`**
- Bypass the `!vd.videoWidth && !hasTimelineVideo` guard when exporting template video.
- Compute duration via `getTemplateOverlayDuration(segs, +$('to')?.value)`.
- Set `templateExportConfig = { active: true, mode: options.mode || 'green', includeGradient: !!options.includeGradient }`.
- Set `timelineTime = 0`.
- Record canvas stream via `cv.captureStream(fps)`.
- Advance playback clock and invoke `draw(recCurrentTime)` at 30 or 60 FPS.
- Finalize blob as MP4 or WebM (with alpha if mode is alpha).
- Trigger download e.g. `hood-template-overlay-greenscreen.mp4`.
- Reset `templateExportConfig = null` and redraw preview.

- [ ] **Step 3: Run full test suite**
Run: `npm test`
Expected: PASS

---

### Task 4: UI Controls & Export Modal in `index.html` & `src/style.css`

**Files:**
- Modify: `D:\studio\index.html`
- Modify: `D:\studio\src\style.css`
- Modify: `D:\studio\src\main.js`

**Interfaces:**
- Modal ID: `#modalTemplateVideoExport`
- Trigger Button: `#btnExportTemplateVideo` in top header and `#btnExportTemplateVideoSidebar` in video export section.
- Selectors: Mode radio pills (`green`, `blue`, `alpha`), FPS (`30`, `60`), Format (`mp4`, `webm`), Gradient toggle (`chkChromaGradient`).

- [ ] **Step 1: Add HTML modal structure in `index.html`**
Add `#modalTemplateVideoExport` with bilingual labels (Arabic & English), preset cards (🟩 شاشة خضراء كروما, ⬛ شاشة شفافة WebM Alpha, 🟦 شاشة زرقاء كروما), duration readout, and action buttons.

- [ ] **Step 2: Add CSS styling in `src/style.css`**
Style the modal using 4-tier dark elevation tokens (`--surface-1: #0f1221`, `--surface-2: #171b30`, `--surface-3: #202642`, `--ac: #7c6fff`, `--ac-glow: rgba(124,111,255,0.35)`), Cairo font, neon green/blue badge accents, and backdrop blur.

- [ ] **Step 3: Wire event listeners in `src/main.js`**
Wire open/close events for modal, dynamic duration recalculation when segments change, and execution of `exportTemplateVideo`.

- [ ] **Step 4: Run linter and tests**
Run: `npm run lint` and `npm test`
Expected: 0 errors, all tests pass.

---

### Task 5: Iron Audit & Anti-Hallucination Verification

**Files:**
- Audit all modified files
- Dispatch: `inspector_general`

- [ ] **Step 1: Terminal verification**
Run `npm test`, `npm run lint`, and `npm run build` in `D:\studio`.
Confirm 0 errors and production build success.

- [ ] **Step 2: Dispatch `inspector_general`**
Execute the mandatory Iron Audit Gate. Receive official PASS verdict.
