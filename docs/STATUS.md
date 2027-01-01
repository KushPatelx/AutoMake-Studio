# AUTOMAKE STUDIO - STATUS (changes with every slice)

## Git
- `main`: `bdaa1c9` (tag `v3.4.1-stable`) - stable v3.4 app + all 53 custom edit templates.
- `feature/video-clips`: Slice 3.5 (`555f29c`) -> 26 custom templates (`16afca0`, tag `v3.5-clips-base`) -> 4.1a (`aa9e4b9`) -> 4.1b -> 4.2.

## Completed Slices
- v3.1-v3.4: Tempo sections, DP beat tracking, song player, drop detection, autosave projects.
- 3.5: Clips foundation (ffmpeg detect, upload, proxy, thumbnails, ClipLibrary in Section 4).
- 4.1a: Core `<MediaLayer>` (`OffthreadVideo`, `Loop`, `still`), 50/30 limits, 4 built-in templates + Edit Master Prompt upgraded, `docs/` added.
- 4.1b: Unified Media Deck UI (`EditMediaDeck.tsx`), ClipLibrary "+ Add to Edit", per-clip Trim/Mute/Volume/Loop/Continue controls, Template Clips-Ready badges, 50-image cap.

## In Progress / Delivered
- **4.2 (Delivered, pending local verify + commit):**
  - `server/server.mjs`: `/api/render-edit` accepts unified `media[]` (images 0..50 + clips 0..30, supports clip-only and mixed edits), zero-copy proxy streaming from `/api/clips/:id/proxy`, preserves per-cut `clipInSec`, auto concurrency drop (2 threads for clips, 1 if free RAM < 900 MB, env `CLIP_RENDER_CONCURRENCY`), `freeMemMB` + `clipConcurrency` in `/api/info`.
  - `src/app/renderTime.ts`: Separate render-history ETA bucket for `hasClips` edits.
  - `src/app/pages/EditStudio.tsx`: Full clip render enabled (Draft + Final), interleaved image/clip payload mapping, low-RAM info banner when locked with clips, concurrency shown in render summary.

## Next
- **4.3:** Tempo section-wise template intermixing (`Edit-Multi` wrapper with shared top-level audio, zero changes needed to existing 53 templates).
- **4.4:** Projects autosave with clips + missing-clip recovery + section templates persistence.
- **4.5:** Full behavioural stress test & PR merge to `main` (`v4.0-stable`).

## Known Gaps
- Clips in Edit Sequence are not persisted in `project.json` yet (arrives in 4.4).
- HDR clips may look flat (tone-mapping parked).
