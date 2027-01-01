# AUTOMAKE STUDIO - STATUS (changes with every slice)

## Git
- `main`: `bdaa1c9` (tag `v3.4.1-stable`) - stable v3.4 app + all 53 custom edit templates.
- `feature/video-clips`: Slice 3.5 (`555f29c`) -> 26 custom templates (`16afca0`, tag `v3.5-clips-base`) -> 4.1a -> 4.1b.

## Completed Slices
- v3.1-v3.4: Tempo sections, DP beat tracking, song player, drop detection, autosave projects.
- 3.5: Clips foundation (ffmpeg detect, upload, proxy, thumbnails, ClipLibrary in Section 4).
- 4.1a: Core `<MediaLayer>` (`OffthreadVideo`, `Loop`, `still`), 50/30 limits, 4 built-in templates + Edit Master Prompt upgraded, `docs/` added.

## In Progress / Delivered
- **4.1b (Delivered, pending local verify + commit):**
  - `src/app/EditMediaDeck.tsx`: Unified drag-and-drop sequence of Images (max 50) + Clips (max 30), inline clip inspector (Trim start, Mute/Unmute + Volume slider, Loop vs Hold, Continue-from-previous cut, + Next cut duplicate).
  - `src/app/ClipLibrary.tsx`: "+ Add to Edit" button per ready clip + usage count badge.
  - `src/app/pages/EditStudio.tsx`: Unified sequence integration, Lock & Preview with clips, Template "Clips Ready" / "Images Only" badges, clean 4.2 render guard when clips are present.
  - `server/server.mjs`: Image upload cap 30 -> 50, `GET /api/edit-templates/meta`, static validator warnings on custom template inject.

## Next
- **4.2:** Clip render engine (`/api/render-edit` accepts `media[]`, zero-copy proxy serving, low concurrency = 2, RAM guard, separate clip ETA bucket).
- **4.3:** Tempo section-wise template intermixing (`Edit-Multi` wrapper with shared audio).
- **4.4:** Projects autosave with clips + missing-clip recovery.
- **4.5:** Full behavioural stress test & PR merge to `main` (`v4.0-stable`).

## Known Gaps
- Clip rendering arrives in 4.2 (preview works now; image-only edits render normally up to 50 images).
- Clips in Edit Sequence are not saved to `project.json` yet (arrives in 4.4).
- HDR clips may look flat (tone-mapping parked).
