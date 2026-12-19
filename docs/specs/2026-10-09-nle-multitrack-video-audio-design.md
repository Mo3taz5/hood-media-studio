# Multi-Track NLE Video & Audio Compositor (FilmCraft + EffectCraft Architecture)
## Specification & Architectural Design

### 1. Overview & Vision
Combine the Non-Linear Editing (NLE) multi-track timeline capabilities of **FilmCraft** (Adobe Premiere Pro alternative) with the layer compositing, transformations, blend modes, and visual effects of **EffectCraft** (Adobe After Effects alternative) into **Hood Media Studio** (`D:\studio`).

This transforms the studio's video editor from a single-video, single-audio player into a full-fledged client-side multi-track video and audio production suite capable of:
1. **Stacking multiple video tracks** (V1 Base Video, V2 Overlay / Picture-in-Picture / Facecam / B-Roll / Green Screen Overlay).
2. **Stacking multiple audio tracks** (A1 Video Audio, A2 Background Music BGM, A3 Sound Effects SFX / Voiceover).
3. **Animated Subtitles & Text Track** (Text segments with kinetic typography and rich-text coloring).
4. **EffectCraft Compositor Engine**:
   - Per-clip Transform (Position X/Y, Scale, Rotation, Opacity, Blend Modes).
   - Per-clip Chroma Key (0ms client-side green screen removal on overlay video clips).
   - Entrance / Exit Transitions (Fade in/out, Slide, Pop).
5. **FilmCraft Audio Mixing Engine**:
   - Multi-source Web Audio API mixing (`AudioContext` with individual `GainNode`s per track and clip).
   - Independent volume sliders (0% - 200%), Track Mute (`M`), Track Solo (`S`), Audio Loop.
   - Live synchronization during playback and 100% mixed audio in canvas `MediaRecorder` export.
6. **Unified Clip Inspector & Effect Controls Dock**:
   - Clicking any clip on the timeline opens an inspector panel with real-time parameter tweaking.
7. **Complete Project & Tab Persistence**:
   - Storing all multi-track video and audio clip configurations in `.hood` packages and workspace tabs.

---

### 2. Architecture & Data Structures

#### 2.1 Timeline State Model (`timelineState`)
```typescript
interface TimelineState {
  duration: number;        // Master timeline duration (seconds)
  currentTime: number;     // Master playhead position (seconds)
  timeIn: number;          // Master loop/export in-point
  timeOut: number;         // Master loop/export out-point
  masterVolume: number;    // Master output volume (0.0 - 2.0)
  masterMute: boolean;     // Master mute flag
  selectedClipId: string | null; // Currently active clip in Inspector

  tracks: {
    v2: VideoTrack;        // Video Track 2 (Overlays / PiP / B-Roll)
    v1: VideoTrack;        // Video Track 1 (Primary footage / gameplay)
    subtitles: TextTrack;  // Subtitle / Text Track (kinetic captions)
    a1: AudioTrack;        // Audio Track 1 (Primary video original sound)
    a2: AudioTrack;        // Audio Track 2 (Background Music BGM)
    a3: AudioTrack;        // Audio Track 3 (Sound Effects SFX / Voice)
  };
}

interface VideoClip {
  id: string;
  name: string;
  trackId: 'v1' | 'v2';
  start: number;          // Timeline start time (seconds)
  duration: number;       // Clip duration on timeline (seconds)
  sourceOffset: number;   // In-point in source video (seconds)
  sourceDuration: number; // Native duration of media
  src: string;            // Blob URL or DataURL
  videoElement: HTMLVideoElement | null;
  
  // EffectCraft Transform & Compositing
  transform: {
    x: number;            // Normalized -0.5 to 0.5 or px offset
    y: number;            // Normalized -0.5 to 0.5 or px offset
    scale: number;        // 0.1 to 3.0 (default 1.0)
    opacity: number;      // 0.0 to 1.0 (default 1.0)
    blendMode: string;    // 'normal' | 'screen' | 'multiply' | 'overlay'
    chromaKey: boolean;   // Enable green screen removal on this clip
    chromaColor: string;  // '#00ff00'
    chromaTolerance: number; // 0.1 to 0.5
  };

  // Audio settings for video clip
  audio: {
    volume: number;       // 0.0 to 2.0 (default 1.0)
    mute: boolean;
    fadeIn: number;       // seconds
    fadeOut: number;      // seconds
  };
}

interface AudioClip {
  id: string;
  name: string;
  trackId: 'a1' | 'a2' | 'a3';
  start: number;          // Timeline start time (seconds)
  duration: number;       // Clip duration (seconds)
  sourceOffset: number;   // Trim in-point
  sourceDuration: number; // Original audio length
  src: string;            // Audio DataURL or Blob URL
  audioElement: HTMLAudioElement | null;
  peaks: number[] | null; // Pre-computed waveform peaks
  
  volume: number;         // 0.0 to 2.0 (default 1.0)
  mute: boolean;
  loop: boolean;
  fadeIn: number;         // seconds
  fadeOut: number;        // seconds
}
```

---

### 3. Audio & Video Engine Pipelines

#### 3.1 Web Audio Mixing Engine (`MultiAudioMixer`)
- Creates a single master `AudioContext`.
- For each audio/video element:
  - Creates `MediaElementAudioSourceNode`.
  - Routes through Clip Gain Node (`clipGain`).
  - Routes through Track Gain Node (`trackGain`).
  - Connects to Master Gain Node (`masterGain`).
  - Connects to both `AudioContext.destination` (speaker playback) and `MediaStreamAudioDestinationNode` (export recording).
- Handles Mute and Solo states mathematically:
  - If any track has `solo === true`, all tracks with `solo === false` have gain set to 0.
- Synchronizes playback: `play()`, `pause()`, `seek(time)`.

#### 3.2 Canvas Multi-Video Compositor (`MultiVideoCompositor`)
- Evaluates all active video clips at `currentTime`:
  1. Draw V1 (Base Video): Render with aspect-ratio fitting (`contain` / `cover`), color preset filters, and vignette.
  2. Draw V2 (Overlay Video / PiP):
     - Calculate transform: Center point + offset $(X, Y)$, scaled by `scale`.
     - Apply `globalAlpha = clip.transform.opacity`.
     - Apply `globalCompositeOperation = clip.transform.blendMode`.
     - If `chromaKey === true`: Process frame through client-side green screen shader/chroma keyer.
     - Draw onto canvas context.
  3. Draw Subtitles / Text Track: Kinetic subtitle animation with rich-text highlights.
  4. Draw HUD Chrome: Brand box, tag badge, platform icons.

---

### 4. UI Architecture & Timeline Ergonomics

#### 4.1 Multi-Track Timeline (`.tl`)
```
┌────────────────────────────────────────────────────────┐
│ [✂ Split] [🗑 Delete] [➕ Video] [➕ Audio] [🔍 Zoom]   │
├────────┬───────────────────────────────────────────────┤
│ V2 👁 M│ [  Clip: Reaction Overlay / PiP  ]            │
├────────┼───────────────────────────────────────────────┤
│ V1 👁 M│ [=========== Clip: Main Gameplay ============]│
├────────┼───────────────────────────────────────────────┤
│ TXT    │ [ Subtitle 1 ] [ Subtitle 2 ] [ Subtitle 3 ]  │
├────────┼───────────────────────────────────────────────┤
│ A1 🔊 M│ [========= Original Video Audio Wave ========]│
├────────┼───────────────────────────────────────────────┤
│ A2 🎵 M│ [~~~~~~~~ BGM: Synthwave Night.mp3 ~~~~~~~~~]│
├────────┼───────────────────────────────────────────────┤
│ A3 💥 M│          [ SFX: Impact ]      [ SFX: Swoosh ] │
└────────┴───────────────────────────────────────────────┘
```

#### 4.2 Clip Inspector Panel (`#clipInspector`)
- Displays contextual controls depending on whether a Video, Audio, or Text clip is selected:
  - **Video Clip**:
    - Preset Layouts: Fullscreen, Top-Right PiP, Bottom-Right PiP, Center Pop.
    - Sliders: Position X/Y, Scale (10%-200%), Opacity (0%-100%).
    - Blend Mode dropdown: Normal, Screen, Multiply, Overlay.
    - Green Screen Chroma Key toggle + tolerance slider.
    - Volume slider + Mute toggle.
  - **Audio Clip**:
    - Volume slider (0% - 200%).
    - Fade In & Fade Out sliders.
    - Loop audio toggle.
    - Waveform display preview.

---

### 5. Verification Strategy & Test Suites
1. `test/multitrack-state.test.js`:
   - Adding/removing video and audio clips.
   - Boundary clamping, time offsets, and duration calculation.
   - Track solo/mute logic.
2. `test/audio-mixer.test.js`:
   - Gain calculations for clip volume, track mute, and solo.
   - Fade-in and fade-out envelope math.
3. `test/video-compositor.test.js`:
   - Transform matrix calculation for PiP positioning and scaling.
   - Layer ordering (V1 drawn below V2).
   - Chroma keying on video frames.
4. `test/project-tabs.test.js` & `test/project-io.test.js`:
   - Serialization and restoration of multi-track data in `.hood` packages and tabs.
