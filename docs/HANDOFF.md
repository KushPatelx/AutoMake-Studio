# AUTOMAKE STUDIO - HANDOFF (slow-changing info)

Repo: https://github.com/KushPatelx/AutoMake-Studio (public)
Owner: Kush (Windows 11 laptop, i5-1135G7 4c/8t, 15.7 GB RAM with ~1.5 GB free, Node v25.5.0, Gyan.FFmpeg).
Local web app that turns facts, images, music, and video clips into vertical YouTube Shorts (Remotion 4.0.541, 1080x1920, 30 fps, max 60s in Edit Studio).

## 1. Git workflow & safety
- `main`: stable fallback branch. Tagged `v3.4.1-stable` (full v3.4 app + all 53 custom edit templates, zero video-clips code).
- `feature/video-clips`: active branch for Slice 3.5 (tagged `v3.5-clips-base`) and all 4.x slices.
- One slice (or clean sub-slice) = one commit on `feature/video-clips`. Always verify `git status -sb` before committing.
- Never commit runtime/generated folders: `renders/`, `projects/`, `clips/`, `public/assets/edit/`, `public/assets/facts/`, `public/assets/images/*.png`, `public/assets/audio/custom.mp3`, `out/`, `node_modules/`.
- Merge `feature/video-clips` -> `main` via GitHub PR only after Slice 4.5 passes full behavioural testing (`v4.0-stable`).
- Delivery rule: always ship complete replacement files in a downloadable `.zip` (exact repo relative paths) + one-shot PowerShell `Expand-Archive -Force` command + local type-check/syntax verify commands.

## 2. Locked 4.x product decisions
- Unified Edit Sequence: Section 4 (Clip Library) has "+ Add to Edit" per ready clip; Section 2 is a unified drag-and-drop sequence of Images (up to 50) and Clips (up to 30).
- Max Edit Studio video length stays 60s (1800 frames, Shorts focus).
- Clip audio defaults to Muted, with per-clip Unmute toggle and Volume slider (0..100%).
- Tempo Section-wise template intermixing (Slice 4.3): each Tempo Section can optionally switch to a different built-in or custom edit template.
- Keep all files strictly ASCII-only (use unicode escapes for emojis). Preserve Lock & Preview frozen snapshot rules.

## 3. Architecture & Template Contract
- Frontend: Vite + React 18 + Tailwind (CDN) on port 5173. Server: Express + multer + Remotion renderer on port 4000.
- Edit Template Contract (`src/editShared.tsx`):
  - `EditProps`: `{ images?, media?, segments?, audio?, audioStartSec?, muteAudio?, bpm?, beatFrames?, brand?, durationInFrames? }`.
  - `EditSceneProps`: `{ src, media?, seg, index, total, totalFrames, bpm, beatFrames, brand }`.
  - Backward compatibility: for clip cuts, `EditVideo` passes the clip thumbnail URL in `src` so all 53 existing `<Img src={src} />` custom templates never crash.
  - Clips-ready templates use `<MediaLayer src={src} media={media} seg={seg} style={...} />` from `src/editShared.tsx`. Secondary/duplicate layers (trails, echoes, RGB split, aged cards) pass `still` so each active cut uses at most 1 video decoder.
  - Deterministic rules: `random(seed)` only (never `Math.random()`), no `backdrop-filter`, Google fonts via `@remotion/google-fonts`, use `beatPulseAt(g, beatFrames)`.

## 4. 4.x Roadmap
- **4.1a** (Core Media Engine): `MAX_EDIT_IMAGES = 50`, `MAX_EDIT_CLIPS = 30`, `EditMediaItem`, `<MediaLayer>` (`OffthreadVideo` + `Loop` + `still`), 4 built-in templates upgraded, `EditTemplateMasterPrompt.txt` updated, `docs/` added.
- **4.1b** (Unified Media Deck UI & Preview): `src/app/EditMediaDeck.tsx` (unified Images + Clips drag-and-drop sequence, Trim start, Mute/Volume, Loop/Hold, Continue-from-previous toggle), "+ Add to Edit" in `ClipLibrary.tsx`, Template Clips-Ready badge, Lock & Preview clip playback, server 50-image cap sync.
- **4.2** (Clip Render Engine & RAM Safety): `/api/render-edit` accepts `media[]` (images + clip proxy URLs), auto concurrency drop to 2 when clips are present, low-RAM check, separate clip render-time ETA bucket, beat-sync parity.
- **4.3** (Tempo Section-Wise Template Intermixing): Section template picker, `MultiTemplateVideo` (`Edit-Multi` composition) with shared top-level `<Audio>`, works with all 53 existing + future templates untouched.
- **4.4** (Projects Autosave & Missing-Clip Recovery): Save unified sequence + clip IDs + trim/mute/volume/loop + section templates in `project.json` without duplicating MP4s; graceful missing-clip recovery UI.
- **4.5** (Stress Test, Polish & Merge): Heavy real-world testing by user -> PR merge to `main` (`v4.0-stable`).
