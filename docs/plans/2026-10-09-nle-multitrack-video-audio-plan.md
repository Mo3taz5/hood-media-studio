# Multi-Track NLE Video & Audio Compositor (FilmCraft + EffectCraft) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a professional multi-track video and audio non-linear editing (NLE) and compositing suite in Hood Media Studio combining FilmCraft (Premiere Pro timeline & audio mixer) and EffectCraft (After Effects layer stacking, PiP, transform & chroma FX).

**Architecture:** A modular state engine (`src/lib/multitrack-state.js`) manages V1/V2 video tracks and A1/A2/A3 audio tracks with timeline clips. An audio mixer (`src/lib/audio-mixer.js`) mixes multiple streams with Web Audio API Gain nodes for live playback and video export. A canvas compositor (`src/lib/video-compositor.js`) composites layered video clips with transforms, blend modes, and chroma keying onto the HTML5 canvas. The UI timeline (`src/timeline.js`) and clip inspector (`index.html`, `src/style.css`) provide full interactive timeline and effect controls.

**Tech Stack:** Vanilla JavaScript (ES2022), Web Audio API (`AudioContext`, `GainNode`, `MediaStreamAudioDestinationNode`), HTML5 Canvas 2D (`CanvasRenderingContext2D`), MediaRecorder API, CSS 4-tier dark elevation tokens, Node.js Test Runner.

**Spec:** `D:/studio/docs/specs/2026-10-09-nle-multitrack-video-audio-design.md`

## Global Constraints
- 100% Client-Side execution (zero external paid APIs or cloud dependencies).
- Strict adherence to `AI-Design-Playbook.md`: 4-tier dark elevation tokens (`--surface-1` through `--surface-active`), Cairo Arabic font, no letter-spacing on Arabic, high contrast.
- Zero mock debris: Every function, test, and feature must be fully operational and verified.
- 100% backwards compatibility with existing single-video workflows, drafts, and `.hood` project files.

---

### Task 1: Multi-Track Data Models & State Engine

**Files:**
- Create: `D:\studio\src\lib\multitrack-state.js`
- Test: `D:\studio\test\multitrack-state.test.js`

**Interfaces:**
- Consumes: Standard JavaScript objects and time calculations.
- Produces: `createDefaultTimelineState()`, `addVideoClip(state, trackId, clipData)`, `addAudioClip(state, trackId, clipData)`, `removeClip(state, clipId)`, `updateClip(state, clipId, patch)`, `getTrackClips(state, trackId)`, `getActiveClipsAtTime(state, time)`, `setTrackMute(state, trackId, mute)`, `setTrackSolo(state, trackId, solo)`.

- [ ] **Step 1: Write the unit tests for multitrack state engine**
Create `test/multitrack-state.test.js` testing initial state, clip insertion on V1/V2 and A1/A2/A3, boundary clamping, active clip querying at specific timestamps, and track mute/solo calculations.

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test test/multitrack-state.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/multitrack-state.js`**
Implement the complete state machine with immutable update helpers for clips, tracks, and inspector selections.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test test/multitrack-state.test.js`
Expected: PASS with 100% assertions green.

- [ ] **Step 5: Commit**
Stage and verify git diff for Task 1.

---

### Task 2: Web Audio Multi-Track Mixer & Envelope Engine

**Files:**
- Create: `D:\studio\src\lib\audio-mixer.js`
- Test: `D:\studio\test\audio-mixer.test.js`

**Interfaces:**
- Consumes: `AudioContext`, HTMLMediaElement, `TimelineState`.
- Produces: `MultiAudioMixer` class: `init()`, `attachElement(clipId, element, trackId)`, `detachElement(clipId)`, `setClipVolume(clipId, vol)`, `setTrackVolume(trackId, vol)`, `setTrackMute(trackId, muted)`, `setTrackSolo(trackId, solo)`, `calculateEffectiveGain(clip, track, masterMute, soloActive)`, `getExportAudioDestination()`, `syncPlayback(time, isPlaying)`.

- [ ] **Step 1: Write the unit tests for audio mixing logic**
Create `test/audio-mixer.test.js` testing gain calculation formula, solo isolation math (un-soloed tracks drop to 0 gain when solo is active), fade-in/fade-out envelope calculation, and mute prioritization.

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test test/audio-mixer.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/audio-mixer.js`**
Implement the Web Audio mixer managing routing graphs, dynamic gain nodes, and synchronized playback for multiple audio/video streams.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test test/audio-mixer.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**
Stage and verify git diff for Task 2.

---

### Task 3: EffectCraft Canvas Multi-Video Compositor & Chroma Engine

**Files:**
- Create: `D:\studio\src\lib\video-compositor.js`
- Test: `D:\studio\test\video-compositor.test.js`

**Interfaces:**
- Consumes: CanvasRenderingContext2D, video elements, clip transform data.
- Produces: `compositeVideoLayers(ctx, width, height, activeVideoClips, options)`, `computeClipBoundingBox(clip, canvasWidth, canvasHeight)`, `applyVideoChromaKey(videoElement, width, height, options)`.

- [ ] **Step 1: Write unit tests for video compositor math**
Create `test/video-compositor.test.js` testing layer stacking order (V1 bottom, V2 top), transform positioning (center, PiP corner coordinates), scale factors, opacity clamping, and blend modes.

- [ ] **Step 2: Run test to verify it fails**
Run: `node --test test/video-compositor.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/video-compositor.js`**
Implement the video compositor drawing stacked layers onto Canvas 2D with offscreen rendering for chroma keying and transformations.

- [ ] **Step 4: Run test to verify it passes**
Run: `node --test test/video-compositor.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**
Stage and verify git diff for Task 3.

---

### Task 4: UI Architecture: Multi-Track Timeline & Clip Inspector

**Files:**
- Modify: `D:\studio\index.html`
- Modify: `D:\studio\src\style.css`

**Interfaces:**
- Consumes: 4-tier dark elevation tokens, Cairo font, SVG icons.
- Produces: Multi-lane timeline UI with tracks `V2`, `V1`, `TXT`, `A1`, `A2`, `A3`; Add Video / Add Audio buttons; Track header controls (Mute, Solo, Visibility); Interactive Clip Inspector dock (`#clipInspector`) with Transform, PiP presets, Opacity, Blend Mode, and Volume.

- [ ] **Step 1: Update `index.html`**
Add timeline lane structures for V2, V1, TXT, A1, A2, A3 with track headers and file inputs (`#inputAddVideo`, `#inputAddAudio`), and the Clip Inspector dock.

- [ ] **Step 2: Update `src/style.css`**
Style multi-track timeline rows, track names with Mute/Solo badges, clip items with thumbnails and waveforms, and the Clip Inspector panel adhering to `AI-Design-Playbook.md`.

- [ ] **Step 3: Verify lint and build**
Run: `npm run lint` and `npm run build`
Expected: 0 errors.

- [ ] **Step 4: Commit**
Stage and verify git diff for Task 4.

---

### Task 5: Timeline Interaction & Scrubbing Engine

**Files:**
- Modify: `D:\studio\src\timeline.js`
- Test: `D:\studio\test\timeline.test.js` (or integration tests)

**Interfaces:**
- Consumes: `initTimeline` options, `TimelineState`.
- Produces: Drag-to-move clips across time, trim handles (`.hl`, `.hr`) on any clip, clip selection, snap to edges across all tracks, timeline zoom/pan, playhead synchronization.

- [ ] **Step 1: Overhaul `src/timeline.js`**
Update `src/timeline.js` to render and manage multi-track clips, drag-and-drop movement, trimming, and click-to-inspect.

- [ ] **Step 2: Verify timeline tests & layout**
Run: `npm test`
Expected: PASS.

- [ ] **Step 3: Commit**
Stage and verify git diff for Task 5.

---

### Task 6: Studio Orchestrator Integration & Video Export

**Files:**
- Modify: `D:\studio\src\main.js`
- Modify: `D:\studio\src\lib\project-io.js`
- Modify: `D:\studio\src\lib\project-tabs.js`
- Test: `D:\studio\test\project-io.test.js`
- Test: `D:\studio\test\project-tabs.test.js`

**Interfaces:**
- Consumes: `multitrack-state`, `audio-mixer`, `video-compositor`, `timeline`.
- Produces: Full playback loop syncing all video and audio elements, multi-track export via `captureStream` with all mixed audio tracks, `.hood` project serialization of multi-track data.

- [ ] **Step 1: Update project serialization**
Update `project-io.js` and `project-tabs.js` to serialize and restore `timelineState` with all video and audio clips.

- [ ] **Step 2: Wire playback and canvas compositor in `src/main.js`**
Wire `MultiVideoCompositor` and `MultiAudioMixer` into `draw(t)`, `loop()`, and `exportVideo()`.

- [ ] **Step 3: Run comprehensive test suite**
Run: `npm test`, `npm run lint`, and `npm run build`.
Expected: 100% passing tests, 0 lint errors, clean build.

- [ ] **Step 4: Commit**
Stage and verify git diff for Task 6.

---

### Task 7: Independent Audit Gate (Inspector General)

**Mandate:**
Dispatch `inspector_general` for the mandatory Iron Audit verifying zero hallucinations, physical code inspection, terminal evidence, and zero mock debris.
