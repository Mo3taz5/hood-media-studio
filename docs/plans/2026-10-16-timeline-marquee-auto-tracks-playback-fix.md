# Architectural Blueprint & Phased Implementation Plan: Timeline Multi-Selection, Marquee Box Select, Playback Freeze Elimination & Smart Auto-Track Allocation

**Document Path**: `D:\studio\docs\plans\2026-10-16-timeline-marquee-auto-tracks-playback-fix.md`  
**Architect**: Principal System Architect & Strategic Planner, Mo3taz Hood Corporation  
**Status**: APPROVED & ACTIVE  

---

## 1. Executive Summary & Root-Cause Diagnosis

The user expressed acute frustration with three core operational failures in Hood Media Studio's video editor:
1. **Lack of timeline multi-selection and box/marquee select**: Unable to select, drag, or delete multiple clips together across tracks.
2. **Video playback freeze and crash after splitting/editing**: After splitting a clip or editing segments, playback freezes, audio desyncs, and video decoding hangs.
3. **Improper track dumping on import/drop**: Adding or dropping a new video and audio file dumps them onto `V1` and `A1` on top of existing clips instead of auto-spawning dedicated new tracks (`V2`, `V3`, `A2`, `A3`).
4. **Demand for modern open-source NLE benchmarking**: The user specifically challenged why the editor isn't structured like proven open-source video editors (Olive, OpenShot, Remotion).

### The "Smoking Gun" Root Cause Isolated (Playback Freeze):
In `src/lib/multitrack-state.js` (`splitClip` and `duplicateClip`), Part 1 and Part 2 of a split clip both point to the **exact same DOM `HTMLVideoElement` / `HTMLAudioElement` instance**:
```javascript
// src/lib/multitrack-state.js line 711
videoElement: clip.videoElement,
audioElement: clip.audioElement,
```
In `src/main.js` (`syncMultitrackPlayback`):
```javascript
// Lines 2237-2255: Loops through clips independently per animation frame
const isActive = (t >= clip.start && t < (clip.start + clip.duration));
if (isActive) {
  if (isPlaying) {
    if (el.paused) el.play().catch(() => {}); // Part 1 calls play()!
  }
} else {
  if (!el.paused) el.pause(); // Part 2 immediately calls pause() on SAME element!
}
```
At any timestamp `t` inside Part 1, Part 1 calls `el.play()`, and in the very same microtask loop Part 2 calls `el.pause()` on the identical `HTMLVideoElement`. This triggers continuous Promise rejections (`AbortError: The play() request was interrupted by a call to pause()`) 60 times per second, starving the Chromium hardware decoder thread, dropping frames, and permanently freezing video playback.

---

## 2. Open-Source NLE Architecture Benchmark

| NLE Architecture | Timeline Selection Model | Media Element / Buffer Management | Track Allocation on Drop |
| :--- | :--- | :--- | :--- |
| **Olive Video Editor** (C++/Qt/GLSL) | Transactional `QSet<TimelineItem*>`; 2D AABB marquee selection box across all track lanes; group delta movement with negative-time clamping. | Strict `MediaReader` virtualization. Each cut maintains an independent stream cursor and FIFO decoded frame queue; shared cached demuxer. | Automatically detects collisions; if target track has clips at drop point, auto-spawns next track layer (`V2`, `A2`) or ripple-shifts. |
| **OpenShot** (Python/C++ libopenshot) | Multi-clip selection with rubberband box select; batch transform matrix. | Pull-based `GetFrame(frame_number)` reader pool. Video elements are never commanded directly with conflicting imperative `play()`/`pause()`. | Dynamic track manager: unlimited tracks stacked vertically; drag-and-drop auto-provisions layers. |
| **Remotion** (React/TypeScript) | Declarative state array of `<Sequence>` objects with composite bounding boxes. | Frame-driven deterministic rendering: `time = frame / fps`. Decoupled from imperative DOM video tags. | Layer-based composition: each added asset creates a new track layer in the sequence tree. |
| **Hood Media Studio (Target NLE Engine)** | `selectedClipIds: Set<string>` in `multitrack-state.js`; interactive `.tl-marquee-box` with AABB intersection; lockstep multi-drag and batch delete/duplicate. | **Two-Tier Defense**: (1) Element-deduplicated aggregation in `syncMultitrackPlayback` (only 1 play/pause command per physical element per tick); (2) Cloned dedicated media elements in `splitClip` & `duplicateClip`. | Smart Track Allocation Engine: detects track occupancy; auto-spawns `V2..Vn` and matching `A2..An` dynamically on video/audio drops. |

---

## 3. Phased Implementation Plan

- **Phase 1**: NLE State Engine Upgrade (`src/lib/multitrack-state.js` & `test/multitrack-state.test.js`)
- **Phase 2**: Media Loader Element Cloning (`src/lib/media-loader.js`)
- **Phase 3**: Playback Freeze Elimination (`src/main.js`)
- **Phase 4**: Marquee Drag Selection & Multi-Clip UI (`src/timeline.js` & `src/style.css`)
- **Phase 5**: Smart Track Allocation on Import & Drop (`src/timeline.js` & `src/main.js`)
- **Phase 6**: Full Integration Test & Inspector General Quality Gate
