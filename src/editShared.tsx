import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Loop,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useVideoConfig,
} from "remotion";
import { BrandConfig, CLAMP, DEFAULT_BRAND } from "./shared";

// ------------------------------------------------------------------ EDIT MODE CONTRACT
// Fact mode ko 3 scenes milte hain. Edit mode ko milta hai: images/clips ki list, cuts (segments),
// music, BPM aur brand. Template khud decide karta hai ki cut pe kya hoga.
export const EDIT_FPS = 30;
export const MAX_EDIT_SECONDS = 60;
export const MAX_EDIT_IMAGES = 50;
export const MAX_EDIT_CLIPS = 30;
export const MAX_EDIT_MEDIA = MAX_EDIT_IMAGES + MAX_EDIT_CLIPS;

export type EditMediaItem =
  | {
      kind: "image";
      src: string;
    }
  | {
      kind: "clip";
      clipId?: string;
      src: string; // proxy mp4 url (e.g. http://localhost:4000/api/clips/<id>/proxy)
      thumb?: string; // thumbnail url (used by legacy <Img> templates and still/trail passes)
      durationSec?: number; // proxy duration in seconds
      inSec?: number; // trim start in seconds (default 0)
      muted?: boolean; // default true
      volume?: number; // 0..1 when unmuted (default 1)
      overrun?: "loop" | "hold"; // when cut is longer than remaining clip (default "loop")
    };

export type EditSegment = {
  imageIndex: number; // images[] / media[] me index (kept for backward compatibility)
  mediaIndex?: number; // optional alias for media[] index
  start: number; // frame jahan ye cut shuru hota hai
  duration: number; // frames
  clipInSec?: number; // optional per-cut trim start override (for Continue mode)
  templateCompId?: string; // optional per-cut composition id (Slice 4.3 template intermixing)
};

export type EditProps = {
  images?: string[];
  media?: EditMediaItem[];
  segments?: EditSegment[];
  audio?: string; // "none" ya path / blob url
  audioStartSec?: number; // gaane me kahan se shuru karna hai
  muteAudio?: boolean; // internal flag (used when MultiTemplateVideo owns the shared audio track)
  activeFrom?: number; // internal: multi-template run start frame (scopes bg without shifting frames)
  activeDuration?: number; // internal: multi-template run duration in frames
  cutIndexOffset?: number; // internal: global cut index offset for continuous CUT numbering
  globalTotalCuts?: number; // internal: total cuts across the entire edit
  bpm?: number; // base tempo (purane templates iska use karte hain)
  beatFrames?: number[]; // har beat ka frame number (tempo sections ke saath bhi sahi). Naye templates iska use karein.
  brand?: BrandConfig;
  durationInFrames?: number; // sirf Root ke calculateMetadata ke liye
};

export type MultiTemplateEditProps = EditProps & {
  defaultTemplate?: string;
  templateMap?: Record<string, React.ComponentType<EditProps>>;
};

export type EditSceneProps = {
  src: string; // resolved image url (for clips, resolved thumbnail so legacy <Img> templates never crash)
  media?: EditMediaItem; // full resolved media item (image or clip); use with <MediaLayer>
  seg: EditSegment;
  index: number; // cut number (0 se)
  total: number; // total cuts
  totalFrames: number; // poore video ke frames
  bpm: number;
  beatFrames: number[]; // har beat ka frame number: beatPulseAt(g, beatFrames) use karo
  brand: BrandConfig;
};

export const resolveSrc = (s: string) =>
  /^(blob:|http|data:)/.test(s) ? s : staticFile(s);

// ------------------------------------------------------------------ shared media layer (images + clips)
export type MediaLayerProps = {
  src: string;
  media?: EditMediaItem;
  seg?: EditSegment;
  style?: React.CSSProperties;
  className?: string;
  still?: boolean; // true for motion trails / echoes / duplicate passes -> lightweight thumbnail
};

export const MediaLayer: React.FC<MediaLayerProps> = ({
  src,
  media,
  seg,
  style,
  className,
  still = false,
}) => {
  const { fps } = useVideoConfig();
  const baseStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    ...style,
  };

  if (!media || media.kind !== "clip") {
    return <Img src={media?.src || src} style={baseStyle} className={className} />;
  }

  if (still) {
    return <Img src={media.thumb || src} style={baseStyle} className={className} />;
  }

  const durSec = Number(media.durationSec) || 0;
  const rawIn = seg?.clipInSec !== undefined ? seg.clipInSec : (media.inSec ?? 0);
  const clampedIn =
    durSec > 0.2
      ? Math.min(Math.max(0, rawIn), Math.max(0, durSec - 0.15))
      : Math.max(0, rawIn);
  const startFrom = Math.round(clampedIn * fps);
  const muted = media.muted !== false;
  const volume = muted ? 0 : Math.min(1, Math.max(0, media.volume ?? 1));
  const overrun = media.overrun ?? "loop";

  const videoEl = (
    <OffthreadVideo
      src={media.src}
      startFrom={startFrom}
      muted={muted}
      volume={volume}
      style={baseStyle}
      className={className}
    />
  );

  if (overrun === "loop" && durSec > 0.2) {
    const availFrames = Math.max(1, Math.floor((durSec - clampedIn) * fps));
    return (
      <Loop durationInFrames={availFrames} layout="none">
        {videoEl}
      </Loop>
    );
  }

  return videoEl;
};

// Beat pulse: har beat pe 1 se 0 tak girta hai. g = poore video ka frame (audio start = beat 0)
export const beatPulse = (g: number, bpm: number, power = 3, fps = EDIT_FPS) => {
  const beat = (fps * 60) / Math.max(1, bpm);
  return Math.pow(1 - (g % beat) / beat, power);
};

// Tempo sections ke saath bhi sahi: beatFrames = video ke har beat ka frame. 1 beat pe, phir 0 tak girta hai.
export const beatPulseAt = (g: number, beatFrames: number[], power = 3) => {
  const n = beatFrames.length;
  if (n === 0) return 0;
  let lo = 0;
  let hi = n - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beatFrames[mid] <= g) {
      idx = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  let last: number;
  let next: number;
  if (idx === -1) {
    next = beatFrames[0];
    last = next - (n > 1 ? beatFrames[1] - beatFrames[0] : 15);
  } else {
    last = beatFrames[idx];
    next =
      idx + 1 < n
        ? beatFrames[idx + 1]
        : last + (n > 1 ? beatFrames[idx] - beatFrames[idx - 1] : 15);
  }
  const span = Math.max(1, next - last);
  return Math.pow(Math.max(0, 1 - (g - last) / span), power);
};

// Sections na hon ya template ko beatFrames na mile to constant BPM se banao
export const constantBeatFrames = (
  bpm: number,
  durationInFrames: number,
  fps = EDIT_FPS,
): number[] => {
  const step = (fps * 60) / Math.min(300, Math.max(40, bpm || 120));
  const out: number[] = [];
  for (let t = 0; t < durationInFrames; t += step) out.push(Math.round(t));
  return out;
};

// ------------------------------------------------------------------ tempo sections
// Section gaane ke time (song seconds) me hota hai: "yaha se BPM, cut speed, aur optional template badalta hai".
export type TempoSection = {
  id: string;
  startSec: number;
  bpm: number;
  beatsPerCut: number;
  templateId?: string; // optional override template id (empty/undefined = main template)
};
export const MAX_SECTIONS = 12;

export type TimelineResult = {
  segments: EditSegment[];
  durationInFrames: number;
  beatFrames: number[];
  cutSeconds: number;
};

const clampBpm = (b: number) => Math.min(300, Math.max(40, Number(b) || 120));

type Region = { start: number; end: number; bpm: number; n: number; anchor: number };

// Cuts beats pe girte hain. Har section ka apna beat grid hai (anchor = section ka start),
// aur section shuru hote hi ek cut zaroor lagta hai.
export const buildTimelineSections = (opts: {
  imageCount: number;
  mediaCount?: number;
  baseBpm: number;
  baseBeatsPerCut: number;
  sections: TempoSection[];
  audioStartSec: number; // gaane ka wo point jahan se video shuru hota hai
  totalSeconds: number | null; // null = auto (ek item = ek cut)
  // Agar diya (gaane ke seconds me), to beats yahi hain (gaane ko follow karo): BPM ki jagah ye use hote hain.
  // Sections me tab sirf "cut every" (aur optional template) kaam karta hai.
  trackedBeats?: number[];
  fps?: number;
}): TimelineResult => {
  const fps = opts.fps ?? EDIT_FPS;
  const maxSec = MAX_EDIT_SECONDS;
  const baseBeat = 60 / clampBpm(opts.baseBpm);
  const baseN = Math.max(1, Math.round(opts.baseBeatsPerCut) || 1);
  const count = opts.mediaCount ?? opts.imageCount;

  if (count <= 0) {
    return { segments: [], durationInFrames: 30, beatFrames: [], cutSeconds: baseBeat * baseN };
  }

  // song time -> video time, sorted, duplicates hatao
  const secs = opts.sections
    .map((s) => ({
      start: s.startSec - opts.audioStartSec,
      bpm: clampBpm(s.bpm),
      n: Math.max(1, Math.round(s.beatsPerCut) || 1),
    }))
    .sort((a, b) => a.start - b.start)
    .filter((s, i, arr) => i === 0 || Math.abs(s.start - arr[i - 1].start) > 1e-6);

  // jo section video shuru hone se pehle hi khatam ho gaya wo kaam ka nahi
  const relevant = secs.filter(
    (s, i) => (i + 1 < secs.length ? secs[i + 1].start : Infinity) > 1e-6,
  );

  const regions: Region[] = [];
  const firstStart = relevant.length ? relevant[0].start : Infinity;
  if (firstStart > 1e-6) {
    regions.push({
      start: 0,
      end: Math.min(firstStart, maxSec),
      bpm: 60 / baseBeat,
      n: baseN,
      anchor: 0,
    });
  }
  relevant.forEach((s, i) => {
    const end = i + 1 < relevant.length ? relevant[i + 1].start : maxSec;
    regions.push({
      start: Math.max(0, s.start),
      end: Math.min(end, maxSec),
      bpm: s.bpm,
      n: s.n,
      anchor: s.start,
    });
  });

  const boundaries: number[] = [];
  const beats: number[] = [];
  const tracked =
    opts.trackedBeats && opts.trackedBeats.length > 1
      ? opts.trackedBeats
          .map((t) => t - opts.audioStartSec)
          .filter((t) => t >= -1e-9 && t < maxSec)
      : null;
  for (const r of regions) {
    if (r.end <= r.start + 1e-9) continue;
    if (tracked) {
      // gaane ke asli beats: region me jo beats aate hain unme se har n-wa cut banega
      boundaries.push(r.start);
      let k = 0;
      for (const t of tracked) {
        if (t < r.start - 1e-9 || t >= r.end - 1e-9) continue;
        beats.push(t);
        if (k % r.n === 0 && t > r.start + 1e-9) boundaries.push(t);
        k++;
      }
      continue;
    }
    const beat = 60 / r.bpm;
    boundaries.push(r.start);
    for (let k = Math.max(0, Math.ceil((r.start - r.anchor) / beat - 1e-9)); ; k++) {
      const t = r.anchor + k * beat;
      if (t >= r.end - 1e-9) break;
      beats.push(t);
      if (k % r.n === 0 && t > r.start + 1e-9) boundaries.push(t);
    }
  }

  // sort, duplicates aur bahut paas ke cuts (4 frame se kam) hatao
  const minGap = 4 / fps;
  const b: number[] = [];
  for (const t of [...boundaries].sort((x, y) => x - y)) {
    if (t >= maxSec - 1e-9) continue;
    if (b.length === 0 || t - b[b.length - 1] >= minGap - 1e-9) b.push(t);
  }
  if (b.length === 0) b.push(0);

  let durationSec: number;
  if (opts.totalSeconds == null) {
    durationSec = b.length > count ? b[count] : maxSec;
  } else {
    durationSec = Math.min(maxSec, opts.totalSeconds);
  }
  const durationInFrames = Math.max(30, Math.min(maxSec * fps, Math.round(durationSec * fps)));

  const segments: EditSegment[] = [];
  for (let i = 0; i < b.length; i++) {
    const start = Math.round(b[i] * fps);
    if (start >= durationInFrames) break;
    const nextT = i + 1 < b.length ? Math.round(b[i + 1] * fps) : durationInFrames;
    const end = Math.min(durationInFrames, nextT);
    if (end <= start) continue;
    const mIdx = segments.length % count;
    segments.push({ imageIndex: mIdx, mediaIndex: mIdx, start, duration: end - start });
    if (opts.totalSeconds == null && segments.length >= count) break;
  }

  const beatFrames: number[] = [];
  for (const t of beats) {
    const f = Math.round(t * fps);
    if (
      f >= 0 &&
      f < durationInFrames &&
      (beatFrames.length === 0 || f > beatFrames[beatFrames.length - 1])
    ) {
      beatFrames.push(f);
    }
  }
  const cutSeconds = segments.length ? segments[0].duration / fps : baseBeat * baseN;
  return { segments, durationInFrames, beatFrames, cutSeconds };
};

// ------------------------------------------------------------------ template intermixing helpers (Slice 4.3)
// Assigns each segment its active composition id based on TempoSection overrides (midpoint matching).
export const assignSectionTemplates = (opts: {
  segments: EditSegment[];
  sections: TempoSection[];
  audioStartSec: number;
  mainCompId: string;
  resolveCompId: (templateId: string) => string;
  fps?: number;
}): EditSegment[] => {
  const fps = opts.fps ?? EDIT_FPS;
  const sorted = [...opts.sections]
    .map((s) => ({
      startSec: s.startSec - opts.audioStartSec,
      compId: s.templateId ? opts.resolveCompId(s.templateId) : opts.mainCompId,
    }))
    .sort((a, b) => a.startSec - b.startSec);

  return opts.segments.map((seg) => {
    const midSec = (seg.start + seg.duration * 0.5) / fps;
    let compId = opts.mainCompId;
    for (const s of sorted) {
      if (s.startSec <= midSec + 1e-6) compId = s.compId;
      else break;
    }
    return { ...seg, templateCompId: compId };
  });
};

export type TemplateRun = {
  compId: string;
  start: number;
  duration: number;
  firstIndex: number;
  segments: EditSegment[];
};

// Groups adjacent segments sharing the same template into contiguous runs with zero gaps.
export const groupTemplateRuns = (
  segments: EditSegment[],
  defaultCompId: string,
  totalFrames: number,
): TemplateRun[] => {
  const runs: TemplateRun[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const compId = seg.templateCompId || defaultCompId;
    const prev = runs[runs.length - 1];
    if (prev && prev.compId === compId) {
      prev.segments.push(seg);
    } else {
      runs.push({
        compId,
        start: seg.start,
        duration: seg.duration,
        firstIndex: i,
        segments: [seg],
      });
    }
  }
  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
    const start = r === 0 ? 0 : run.segments[0].start;
    const nextStart = r + 1 < runs.length ? runs[r + 1].segments[0].start : totalFrames;
    run.start = start;
    run.duration = Math.max(1, nextStart - start);
  }
  return runs;
};

// ------------------------------------------------------------------ timeline builder (purana, constant tempo)
export const buildTimeline = (opts: {
  imageCount: number;
  mediaCount?: number;
  bpm: number;
  beatsPerCut: number;
  totalSeconds: number | null; // null = auto (items x cut length)
  fps?: number;
}): { segments: EditSegment[]; durationInFrames: number; cutSeconds: number } => {
  const fps = opts.fps ?? EDIT_FPS;
  const bpm = Math.min(300, Math.max(40, opts.bpm || 120));
  const cutF = Math.max(4, ((fps * 60) / bpm) * Math.max(1, opts.beatsPerCut));
  const maxFrames = MAX_EDIT_SECONDS * fps;
  const itemCount = opts.mediaCount ?? opts.imageCount;

  if (itemCount <= 0) {
    return { segments: [], durationInFrames: 30, cutSeconds: cutF / fps };
  }

  const wanted =
    opts.totalSeconds == null
      ? Math.round(itemCount * cutF)
      : Math.round(opts.totalSeconds * fps);
  const durationInFrames = Math.max(30, Math.min(maxFrames, wanted));
  const count = Math.max(1, Math.ceil(durationInFrames / cutF - 0.001));

  const segments: EditSegment[] = [];
  for (let i = 0; i < count; i++) {
    const start = Math.round(i * cutF);
    const end = Math.min(durationInFrames, Math.round((i + 1) * cutF));
    if (end <= start) continue;
    const mIdx = i % itemCount;
    segments.push({ imageIndex: mIdx, mediaIndex: mIdx, start, duration: end - start });
  }
  return { segments, durationInFrames, cutSeconds: cutF / fps };
};

// ------------------------------------------------------------------ video wrapper
export const EditVideo: React.FC<
  EditProps & {
    Scene: React.FC<EditSceneProps>;
    bg?: string; // color ya gradient (CSS background)
    overlap?: number; // crossfade ke liye har cut thoda lamba chalta hai
  }
> = ({
  images = [] as string[],
  media,
  segments = [] as EditSegment[],
  audio = "none",
  audioStartSec = 0,
  muteAudio = false,
  activeFrom,
  activeDuration,
  cutIndexOffset = 0,
  globalTotalCuts,
  bpm = 128,
  beatFrames,
  brand,
  Scene,
  bg = "#000",
  overlap = 0,
}) => {
  const { fps, durationInFrames } = useVideoConfig();
  const b = { ...DEFAULT_BRAND, ...(brand || {}) };
  const isSlice = activeFrom !== undefined && activeDuration !== undefined;

  const mediaList: EditMediaItem[] =
    media && media.length > 0
      ? media.map((m) =>
          m.kind === "clip"
            ? {
                ...m,
                src: resolveSrc(m.src),
                thumb: m.thumb ? resolveSrc(m.thumb) : undefined,
              }
            : { kind: "image", src: resolveSrc(m.src) },
        )
      : images.map((s) => ({ kind: "image", src: resolveSrc(s) }));

  const ready = mediaList.length > 0 && segments.length > 0;
  // template ko hamesha beatFrames milte hain (sections na hon to constant BPM se bante hain)
  const beats =
    beatFrames && beatFrames.length > 0
      ? beatFrames
      : constantBeatFrames(bpm, durationInFrames, fps);
  const totalCuts = globalTotalCuts ?? segments.length;

  return (
    <AbsoluteFill style={isSlice ? undefined : { background: bg }}>
      {isSlice && (
        <Sequence from={activeFrom} durationInFrames={activeDuration}>
          <AbsoluteFill style={{ background: bg }} />
        </Sequence>
      )}

      {!muteAudio && audio && audio !== "none" && (
        <Audio
          src={resolveSrc(audio)}
          startFrom={Math.round(Math.max(0, audioStartSec) * fps)}
          volume={(f) =>
            interpolate(f, [durationInFrames - 15, durationInFrames], [1, 0], CLAMP)
          }
        />
      )}

      {ready ? (
        segments.map((seg, i) => {
          const idx = seg.mediaIndex ?? seg.imageIndex;
          const item = mediaList[idx] ?? mediaList[0];
          const legacySrc = item.kind === "clip" ? (item.thumb ?? item.src) : item.src;
          const globalIdx = cutIndexOffset + i;
          return (
            <Sequence
              key={globalIdx}
              from={seg.start}
              durationInFrames={seg.duration + (i < segments.length - 1 ? overlap : 0)}
            >
              <Scene
                src={legacySrc}
                media={item}
                seg={seg}
                index={globalIdx}
                total={totalCuts}
                totalFrames={durationInFrames}
                bpm={bpm}
                beatFrames={beats}
                brand={b}
              />
            </Sequence>
          );
        })
      ) : !isSlice ? (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            color: "#8b8b99",
            fontFamily: "Arial, sans-serif",
            fontSize: 44,
            textAlign: "center",
            padding: 80,
          }}
        >
          Add images or clips to see your edit
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ multi-template wrapper (Slice 4.3)
// Renders contiguous tempo-section runs through any combination of built-in & custom edit templates
// while keeping one shared audio track, true global beatFrames, and continuous cut numbering.
export const MultiTemplateVideo: React.FC<MultiTemplateEditProps> = ({
  images = [],
  media,
  segments = [],
  audio = "none",
  audioStartSec = 0,
  bpm = 128,
  beatFrames,
  brand,
  durationInFrames: propDuration,
  defaultTemplate = "Edit-PhonkGlitch",
  templateMap = {},
}) => {
  const { fps, durationInFrames } = useVideoConfig();
  const totalFrames = durationInFrames || propDuration || 300;
  const fallbackComp =
    templateMap[defaultTemplate] || Object.values(templateMap)[0];

  const runs = groupTemplateRuns(segments, defaultTemplate, totalFrames);

  if (!fallbackComp || runs.length === 0) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: "#000",
          justifyContent: "center",
          alignItems: "center",
          color: "#8b8b99",
          fontFamily: "Arial, sans-serif",
          fontSize: 44,
          textAlign: "center",
          padding: 80,
        }}
      >
        Add images or clips to see your edit
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {audio && audio !== "none" && (
        <Audio
          src={resolveSrc(audio)}
          startFrom={Math.round(Math.max(0, audioStartSec) * fps)}
          volume={(f) =>
            interpolate(f, [totalFrames - 15, totalFrames], [1, 0], CLAMP)
          }
        />
      )}

      {runs.map((run, rIdx) => {
        const Comp = templateMap[run.compId] || fallbackComp;
        return (
          <Comp
            key={`${run.compId}-${rIdx}`}
            images={images}
            media={media}
            segments={run.segments}
            audio="none"
            audioStartSec={audioStartSec}
            muteAudio={true}
            activeFrom={run.start}
            activeDuration={run.duration}
            cutIndexOffset={run.firstIndex}
            globalTotalCuts={segments.length}
            bpm={bpm}
            beatFrames={beatFrames}
            brand={brand}
            durationInFrames={totalFrames}
          />
        );
      })}
    </AbsoluteFill>
  );
};
