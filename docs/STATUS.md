# AUTOMAKE STUDIO - STATUS (changes with every slice)

## Git
- `main`: `bdaa1c9` (tag `v3.4.1-stable`) - stable v3.4 app + all 53 custom edit templates.
- `feature/video-clips`: Slice 3.5 (`555f29c`) -> 26 custom templates (`16afca0`, tag `v3.5-clips-base`) -> 4.1a (`aa9e4b9`) -> 4.1b (`8729030`) -> 4.2 (`b17349f`) -> 4.3 -> 4.4.

## Completed Slices
- v3.1-v3.4: Tempo sections, DP beat tracking, song player, drop detection, autosave projects.
- 3.5: Clips foundation (ffmpeg detect, upload, proxy, thumbnails, ClipLibrary in Section 4).
- 4.1a: Core `<MediaLayer>` (`OffthreadVideo`, `Loop`, `still`), 50/30 limits, 4 built-in templates + Edit Master Prompt upgraded, `docs/` added.
- 4.1b: Unified Media Deck UI (`EditMediaDeck.tsx`), ClipLibrary "+ Add to Edit", per-clip Trim/Mute/Volume/Loop/Continue controls, Template Clips-Ready badges, 50-image cap.
- 4.2: Clip render engine (`/api/render-edit` unified `media[]`, zero-copy proxy streaming, low concurrency RAM guard, separate clip ETA bucket).
- 4.3: Tempo section-wise template intermixing (`MultiTemplateVideo`, `Edit-Multi` composition, per-section template picker, zero changes needed to 53 existing custom templates).

## In Progress / Delivered
- **4.4 (Delivered, pending local verify + commit):**
  - `src/app/pages/EditStudio.tsx`: `EditSaved.sequence` persists unified image + clip order and per-clip trim/mute/volume/overrun/continue settings by global `clipId` (zero MP4 duplication), keeps backward compatibility with legacy v3.4 `imageIds[]` projects, sanitizes deleted section templates on load, blocks Lock if missing clips exist.
  - `src/app/ClipLibrary.tsx`: Emits live `onClipsChange` list so deletions/uploads immediately reconcile with the Edit Sequence.
  - `src/app/EditMediaDeck.tsx`: Missing-clip red card state, top warning banner with "Remove missing", and inline recovery inspector ("Replace clip" from ready library clips or "Remove cut").

## Next
- **4.5:** Full end-to-end behavioural stress testing by user (clips + images + beat sync + multi-template + autosave/recovery + draft & final renders), bug fixes if any, and GitHub PR merge to `main` (`v4.0-stable`).

## Known Gaps
- Full 4.x suite has passed static syntax & Vite build checks; real-world browser/Remotion behavioural testing happens in 4.5.
- HDR clips may look flat (tone-mapping parked).
