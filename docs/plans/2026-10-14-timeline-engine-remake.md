# Video Editor Timeline Engine Complete Remake Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild and remake the Video Editor Timeline engine in Hood Media Studio (`D:\studio`) from the ground up so users can reliably add, move, trim, split, reorder across tracks, and delete any video/audio/text clips with zero state desync, zero dropped pointer events, and instant visual feedback.

**Architecture:** 
1. **Resilient Multitrack State Engine (`src/lib/multitrack-state.js`)**: Pure data layer managing arbitrary tracks (`v1...vn`, `a1...an`), clip placement, auto-duration expansion, track-to-track movement (`moveClip`), clip duplication (`duplicateClip`), safe deletion (`deleteClipSafely`), and gap-closing ripple deletion (`rippleDeleteClip`).
2. **Robust Media Element Loader (`src/lib/media-loader.js`)**: Fast, resilient async loader that never hangs on `onloadedmetadata`, handles timeout fallbacks (800ms race), repairs `Infinity`/`NaN` durations, and attaches media elements reliably.
3. **First-Class Timeline Component (`src/timeline.js`)**: Fully unified DOM renderer where every clip (including primary V1 video) is a first-class `.blk-clip` with visible knurled trim handles (`.hl`, `.hr`), hover delete button (`.clip-btn-del`), horizontal + vertical track-to-track dragging, live snapping, and seamless playhead scrubbing.
4. **Main Studio Synchronization (`src/main.js`)**: Eliminates state desynchronization between `main.js` and `timeline.js` by treating `TL.getState()` as the single source of truth, routing drag-and-drop through timeline add methods, and connecting real-time canvas preview.
5. **Dark Gaming NLE Styling (`src/style.css`)**: 4-tier dark elevation tokens, visible trim handle grips, glowing selection borders, drag-over lane highlights, and Cairo Arabic typography.

**Tech Stack:** Vanilla JavaScript (ES2022+), Web Audio API, HTML5 Canvas, CSS 4-tier dark elevation tokens, Node.js built-in test runner (`node:test`).

---

## Global Constraints
- Target workspace: `D:\studio`.
- 100% test pass rate: all 219+ existing unit tests and new timeline tests must pass cleanly (`npm test`).
- Zero ESLint errors or warnings (`npm run lint`).
- Clean Vite production build (`npm run build`).
- Dark gaming aesthetic following `AI-Design-Playbook.md` (Cairo font, 0 letter-spacing on Arabic).
- Mandatory `inspector_general` audit approval before completion.

---

### Task 1: Multitrack State Enhancements — Track Movement, Safe Delete, Duplication & Auto-Duration
**Files:**
- Modify: `D:\studio\src\lib\multitrack-state.js`
- Test: `D:\studio\test\multitrack-state.test.js`

**Interfaces:**
- `moveClip(state, clipId, { newTrackId, newStart, newDuration })`: moves clip across time or tracks, recalculates duration.
- `duplicateClip(state, clipId)`: deep-clones clip, places it immediately after source, updates duration.
- `deleteClipSafely(state, clipId)`: removes clip, deselects if active, recalculates duration.
- `rippleDeleteClip(state, clipId)`: removes clip and shifts subsequent clips on that track to the left.

- [ ] **Step 1: Write unit tests for new state functions**
Add tests in `test/multitrack-state.test.js` covering `moveClip` (same track & cross-track), `duplicateClip`, `deleteClipSafely`, and `rippleDeleteClip`.

- [ ] **Step 2: Run tests to verify failure**
Run: `node --test test/multitrack-state.test.js`
Expected: FAIL on undefined functions.

- [ ] **Step 3: Implement functions in `src/lib/multitrack-state.js`**
Implement `moveClip`, `duplicateClip`, `deleteClipSafely`, `rippleDeleteClip`, and ensure `recalculateDuration` runs on all state mutations.

- [ ] **Step 4: Run tests to verify pass**
Run: `node --test test/multitrack-state.test.js`
Expected: PASS.

---

### Task 2: Robust Media Loader & Element Factory
**Files:**
- Create: `D:\studio\src\lib\media-loader.js`
- Test: `D:\studio\test\media-loader.test.js`

**Interfaces:**
- `createSafeMediaElement(fileOrUrl, type)`: returns `{ element, duration, sourceDuration, width, height }` with timeout fallback and non-blocking promise race.
- `formatSafeClipName(fileName, fallbackName)`: sanitizes filenames into clean display titles.

- [ ] **Step 1: Write unit tests for media loader**
Create `test/media-loader.test.js` testing duration fallbacks, name sanitization, and URL generation.

- [ ] **Step 2: Run test to verify failure**
Run: `node --test test/media-loader.test.js`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/lib/media-loader.js`**
Implement `createSafeMediaElement` and name formatting with robust fallbacks for video and audio.

- [ ] **Step 4: Run test to verify pass**
Run: `node --test test/media-loader.test.js`
Expected: PASS.

---

### Task 3: Timeline UI Rebuild & CSS Tokens
**Files:**
- Modify: `D:\studio\index.html`
- Modify: `D:\studio\src\style.css`

**Interfaces:**
- Visible knurled trim handles (`.blk-clip .hl`, `.blk-clip .hr`) with grab cursor and hover color.
- Clip delete button (`.clip-btn-del`) visible on hover or selection.
- Drag ghost and drag target indicator (`.lane.drag-target-over`).
- Unified track lane structure with clean header and controls.

- [ ] **Step 1: Update `index.html`**
Clean up `#tlc` markup: remove redundant `#vfull`, `#vclip`, and static hidden lanes. Ensure `#tlDynamicTracks` is the single container for all tracks. Add Action Bar buttons: Duplicate Clip (`#tlDup`), Ripple Delete toggle (`#tlRipple`).

- [ ] **Step 2: Update `src/style.css`**
Add styles for `.blk-clip .hl`, `.blk-clip .hr` (8px wide, high-contrast grab grip, hover highlight), `.clip-btn-del` (hover/selected 18px delete badge), `.lane.drag-target-over`, and selected clip glowing neon borders.

- [ ] **Step 3: Verify build**
Run: `npm run build`
Expected: PASS.

---

### Task 4: Complete Timeline Engine Rebuild (`src/timeline.js`)
**Files:**
- Modify: `D:\studio\src\timeline.js`
- Test: `D:\studio\test\timeline-remake.test.js`

**Interfaces:**
- `addClipDirect(trackId, mediaFileOrData)`: immediately creates clip, updates duration, re-renders, and selects.
- `deleteSelected()`: unambiguously deletes selected clip (whether video, audio, or text).
- `duplicateSelected()`: clones selected clip.
- `splitSelected()`: slices clip at playhead or razor click.
- Two-axis dragging: horizontal time shift + vertical track shift with live snapping.
- Visible trim handles with live duration updates.

- [ ] **Step 1: Write integration tests for new timeline API**
Create `test/timeline-remake.test.js` verifying direct adding, deleting, track shifting, and trimming.

- [ ] **Step 2: Run test to verify failure**
Run: `node --test test/timeline-remake.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement rebuilt `src/timeline.js`**
Rebuild `initTimeline` with unified `.blk-clip` rendering, `addClipDirect`, `deleteSelected`, `duplicateSelected`, cross-track drag & drop, and visible trim handle events.

- [ ] **Step 4: Run test to verify pass**
Run: `node --test test/timeline-remake.test.js`
Expected: PASS.

---

### Task 5: Main Orchestrator Integration & Synchronization (`src/main.js`)
**Files:**
- Modify: `D:\studio\src\main.js`

**Interfaces:**
- Unified state reference: `multitrackState` always mirrors `TL.getState()`.
- Drag-and-drop onto canvas or timeline calls `TL.addClipDirect`.
- Primary video upload (`#im` in video mode) creates first-class V1 clip.
- Delete key and button handlers route to `TL.deleteSelected()`.

- [ ] **Step 1: Update `src/main.js`**
Wire `TL.addClipDirect`, sync timeline changes to canvas and audio mixer, and connect drag-and-drop.

- [ ] **Step 2: Run all tests**
Run: `npm test`
Expected: All tests PASS.

- [ ] **Step 3: Run linter and build**
Run: `npm run lint && npm run build`
Expected: 0 errors.

---

### Task 6: Mandatory Iron Audit & Verification Gate
- [ ] Dispatch `inspector_general` subagent.
- [ ] Verify empirical terminal evidence.
- [ ] Receive binding `[APPROVED]` verdict.
