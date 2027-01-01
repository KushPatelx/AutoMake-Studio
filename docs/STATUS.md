# AUTOMAKE STUDIO - STATUS (changes with every slice)

## Git
- `main`: `bdaa1c9` (tag `v3.4.1-stable`) - stable v3.4 app + all 53 custom edit templates.
- `feature/video-clips`: Slice 3.5 (`555f29c`) -> 26 custom templates (`16afca0`, tag `v3.5-clips-base`) -> 4.1a (`aa9e4b9`) -> 4.1b (`8729030`) -> 4.2 -> 4.3.

## Completed Slices
- v3.1-v3.4: Tempo sections, DP beat tracking, song player, drop detection, autosave projects.
- 3.5: Clips foundation (ffmpeg detect, upload, proxy, thumbnails, ClipLibrary in Section 4).
- 4.1a: Core `<MediaLayer>` (`OffthreadVideo`, `Loop`, `still`), 50/30 limits, 4 built-in templates + Edit Master Prompt upgraded, `docs/` added.
- 4.1b: Unified Media Deck UI (`EditMediaDeck.tsx`), ClipLibrary "+ Add to Edit", per-clip Trim/Mute/Volume/Loop/Continue controls, Template Clips-Ready badges, 50-image cap.
- 4.2: Clip render engine (`/api/render-edit` unified `media[]`, zero-copy proxy streaming, low concurrency RAM guard, separate clip ETA bucket).

## In Progress / Delivered
- **4.3 (Delivered, pending local verify + commit):**
  - `src/editShared.tsx`: `assignSectionTemplates`, `groupTemplateRuns`, `MultiTemplateVideo` wrapper (shared top-level `<Audio>`, continuous global cut index/total/beatFrames, scoped per-run backgrounds so all 53 existing custom templates intermix with zero edits).
  - `src/Root.tsx`: Registered `Edit-Multi` composition with full built-in + custom template map for server rendering.
  - `src/app/pages/EditStudio.tsx`: Per-section template dropdown in Tempo Sections, lazy-loading of all referenced custom templates, multi-template preview & render support, mixed-template badge + per-template Images-Only notice.
  - `server/server.mjs`: `/api/render-edit` forwards `defaultTemplate` and per-segment `templateCompId`.

## Next
- **4.4:** Projects autosave with clips + missing-clip recovery + section templates persistence.
- **4.5:** Full behavioural stress test & PR merge to `main` (`v4.0-stable`).

## Known Gaps
- Clips in Edit Sequence are not persisted in `project.json` yet (arrives in 4.4; tempo sections including `templateId` already save with projects).
- HDR clips may look flat (tone-mapping parked).
