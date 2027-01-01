# AUTOMAKE STUDIO - STATUS (changes with every slice)

## Git
- `main`: `bdaa1c9` (tag `v3.4.1-stable`) - stable v3.4 app + all 53 custom edit templates.
- `feature/video-clips`: Slice 3.5 (`555f29c`) + 26 custom templates (`16afca0`, tag `v3.5-clips-base`).

## Completed Slices
- v3.1-v3.4: Tempo sections, DP beat tracking, song player, drop detection, autosave projects.
- 3.5: Clips foundation (ffmpeg detect, upload, proxy, thumbnails, ClipLibrary in Section 4).

## In Progress / Delivered
- **4.1a (Delivered, pending local verify + commit):**
  - `src/editShared.tsx`: `MAX_EDIT_IMAGES = 50`, `MAX_EDIT_CLIPS = 30`, `EditMediaItem`, `MediaLayer` (`OffthreadVideo`, `Loop`, `still` mode), `muteAudio` hook, backward-compatible thumbnail fallback for legacy `<Img>` templates.
  - Upgraded all 4 built-in templates (`CinematicZoom`, `PhonkGlitch`, `PolaroidStack`, `WhipPan`) to `<MediaLayer>`.
  - Updated `src/app/prompts/EditTemplateMasterPrompt.txt` for `<MediaLayer>` + `still` best practice.
  - Added `docs/HANDOFF.md` and `docs/STATUS.md`.

## Next
- **4.1b:** Unified Media Deck (`EditMediaDeck.tsx`), ClipLibrary "+ Add to Edit", per-clip Trim/Mute/Volume/Loop/Continue controls, Template Clips-Ready badge, Lock & Preview with clips, server 50-image upload cap.
- **4.2:** Clip render engine, low concurrency (2) + RAM guard, clip ETA bucket.
- **4.3:** Tempo section-wise template intermixing.
- **4.4:** Projects autosave with clips + missing-clip recovery.
- **4.5:** Full behavioural stress test & PR merge to `main`.

## Known Gaps
- 4.1a sets `MAX_EDIT_IMAGES = 50` in `editShared.tsx`; server multer cap (30 -> 50) updates in 4.1b.
- Clips cannot be added to the Edit Sequence yet until 4.1b lands; clip rendering arrives in 4.2.
- HDR clips may look flat (tone-mapping parked).
