# Premiere Pro Multi-Track NLE Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Hood Media Studio into a true Adobe Premiere Pro multitrack NLE sequence engine with sequence-driven canvas compositing, bidirectional audio-video linking, multi-file drag-and-drop ingestion, and first-class trimmable caption clips.

**Architecture:**
- State: Equal-tier video (`V1-Vn`) and audio (`A1-An`) tracks with bidirectional `linkedClipId` contracts.
- Captions: First-class clips with explicit `t` (start) and `duration` (length), rendered with knurled trim handles on timeline and strict `[start, start+duration]` canvas gating.
- Compositor: Canvas renders only active clips at time `t`, completely abolishing the archaic phantom `vd` fallback.
- Ingestion: Multi-file drag-and-drop batch parser with sequence (adjacent) and stack (parallel) modes.

**Tech Stack:** Native ES Modules, Canvas 2D API, Web Audio API, Node.js Test Runner (`node --test`).

**Spec:** User anger report & Premiere Pro multitrack workflow benchmark (V1-V7 above, A1-A7 below, linked clips, trimmable text track).

## Global Constraints
- Target workspace: `D:\studio`
- Zero third-party dependencies: use native standard library and existing Vite project setup.
- Minimal surgical diffs: preserve existing Arabic typography, card arrangement engine, and AI features.
- Verification: Every phase verified with `node --test` tests passing with 100% green exit code.

---

### Task 1: Equal Track Hierarchy & Clip Linking in `multitrack-state.js`

**Files:**
- Modify: `D:\studio\src\lib\multitrack-state.js`
- Test: `D:\studio\test\multitrack-state.test.js`

**Interfaces:**
- Consumes: `createVideoClip(trackId, data)`, `createAudioClip(trackId, data)`
- Produces: `linkedClipId` contract, `moveClip(state, id, opts)`, `splitClip(state, id, splitTime)`, `deleteClipSafely(state, id, opts)` with linked synchronization.

---

### Task 2: Premiere Pro Style Caption / Text Clip Engine

**Files:**
- Create: `D:\studio\src\lib\caption-clips.js`
- Test: `D:\studio\test\caption-clips.test.js`

**Interfaces:**
- Produces:
  - `createCaptionClip(data): CaptionClip`
  - `getActiveCaptionAtTime(captions, t): CaptionClip|null`
  - `trimCaption(captions, clipId, { newStart, newDuration }): CaptionClip[]`
  - `normalizeCaptions(rawSegs, totalDuration): CaptionClip[]`

---

### Task 3: Multi-File Drag & Drop Ingestion Engine

**Files:**
- Modify: `D:\studio\src\main.js`
- Modify: `D:\studio\src\timeline.js`
- Test: `D:\studio\test\multitrack-state.test.js`

**Interfaces:**
- Consumes: `createVideoClip`, `createAudioClip`, `createSafeMediaElement`
- Produces: `handleDroppedMediaFiles(files, options)` processing multi-file video/audio with automatic audio extraction and linking.

---

### Task 4: Abolition of Phantom `vd` Fallback & True Sequence Canvas Compositing

**Files:**
- Modify: `D:\studio\src\main.js`
- Test: `D:\studio\test\nle-engine.test.js`

**Interfaces:**
- Consumes: `getActiveClipsAtTime`, `getActiveCaptionAtTime`, `compositeVideoLayers`
- Produces: Strictly sequence-driven `draw(t)` with zero phantom `vd` fallback, range-gated captions, and decoupled `loop()` timeline clock.

---

### Task 5: Premiere Pro Style Caption Track with Dual Knurled Trim Handles

**Files:**
- Modify: `D:\studio\src\timeline.js`
- Modify: `D:\studio\src\style.css`
- Test: `D:\studio\test\caption-clips.test.js`

**Interfaces:**
- Consumes: `CaptionClip`, `trimCaption`, `drag`
- Produces: Visual timeline caption blocks with left knurled trim handle (`.hl`), right knurled trim handle (`.hr`), and draggable body.

---

### Task 6: On-Canvas Visual Transform Handles for Video Clips

**Files:**
- Modify: `D:\studio\src\main.js`
- Modify: `D:\studio\src\lib\video-compositor.js`
- Test: `D:\studio\test\video-compositor.test.js`

**Interfaces:**
- Produces: `drawTransformGizmo(ctx, bounds, options)`, `hitTestGizmoHandle(x, y, bounds)`

---

### Task 7: Full NLE Sequence Verification & Regression Suite

**Files:**
- Test: `D:\studio\test\nle-engine.test.js`
- Test: `D:\studio\test\multitrack-state.test.js`
- Test: `D:\studio\test\audio-mixer.test.js`
