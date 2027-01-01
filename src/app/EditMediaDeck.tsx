import React, { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Link2,
  Loader2,
  Repeat,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  EDIT_FPS,
  EditMediaItem,
  EditSegment,
  MAX_EDIT_CLIPS,
  MAX_EDIT_IMAGES,
} from "../editShared";
import { fmtClock } from "./songTime";

export type ImageSeqItem = {
  kind: "image";
  id: string;
  file: File;
  url: string;
};

export type ClipSeqItem = {
  kind: "clip";
  id: string;
  clipId: string;
  name: string;
  proxyUrl: string;
  thumbUrl: string;
  durationSec: number;
  hasAudio: boolean;
  inSec: number;
  muted: boolean;
  volume: number; // 0..1
  overrun: "loop" | "hold";
  continuePrev: boolean;
};

export type SequenceItem = ImageSeqItem | ClipSeqItem;

const round2 = (v: number) => Math.round(v * 100) / 100;

// Pure helper: builds EditMediaItem[] and resolves per-cut clipInSec for "Continue from previous" cuts.
export function resolveSequenceMediaAndSegments(
  items: SequenceItem[],
  baseSegments: EditSegment[],
  fps = EDIT_FPS,
): { media: EditMediaItem[]; legacyImages: string[]; segments: EditSegment[] } {
  const media: EditMediaItem[] = items.map((it) =>
    it.kind === "image"
      ? { kind: "image", src: it.url }
      : {
          kind: "clip",
          clipId: it.clipId,
          src: it.proxyUrl,
          thumb: it.thumbUrl,
          durationSec: it.durationSec,
          inSec: it.inSec,
          muted: it.muted,
          volume: it.volume,
          overrun: it.overrun,
        },
  );

  const legacyImages = items.map((it) => (it.kind === "image" ? it.url : it.thumbUrl));

  let prevClipId: string | null = null;
  let prevEndSec = 0;

  const segments: EditSegment[] = baseSegments.map((seg) => {
    const idx = seg.mediaIndex ?? seg.imageIndex;
    const item = items[idx];
    if (!item || item.kind !== "clip") {
      prevClipId = null;
      prevEndSec = 0;
      return { ...seg, mediaIndex: idx };
    }

    const dur = Math.max(0, item.durationSec || 0);
    const maxStart = dur > 0.2 ? Math.max(0, dur - 0.15) : 0;
    let startSec = item.inSec;

    if (item.continuePrev && prevClipId === item.clipId) {
      if (dur > 0.2 && item.overrun === "loop") {
        startSec = ((prevEndSec % dur) + dur) % dur;
      } else {
        startSec = Math.min(maxStart, Math.max(0, prevEndSec));
      }
    } else if (dur > 0.2) {
      startSec = Math.min(maxStart, Math.max(0, startSec));
    }

    startSec = round2(startSec);
    prevClipId = item.clipId;
    prevEndSec = startSec + seg.duration / fps;

    return {
      ...seg,
      mediaIndex: idx,
      clipInSec: startSec,
    };
  });

  return { media, legacyImages, segments };
}

export const EditMediaDeck: React.FC<{
  items: SequenceItem[];
  imageCount: number;
  clipCount: number;
  processing: boolean;
  locked: boolean;
  onAddImages: (files: FileList | null) => void;
  onRemove: (idx: number) => void;
  onMove: (from: number, to: number) => void;
  onUpdateClip: (id: string, patch: Partial<ClipSeqItem>) => void;
  onDuplicateClip: (idx: number) => void;
}> = ({
  items,
  imageCount,
  clipCount,
  processing,
  locked,
  onAddImages,
  onRemove,
  onMove,
  onUpdateClip,
  onDuplicateClip,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  const selectedIndex = useMemo(
    () => items.findIndex((it) => it.kind === "clip" && it.id === selectedClipId),
    [items, selectedClipId],
  );
  const selectedClip =
    selectedIndex >= 0 && items[selectedIndex].kind === "clip"
      ? (items[selectedIndex] as ClipSeqItem)
      : null;

  const prevItem = selectedIndex > 0 ? items[selectedIndex - 1] : null;
  const canContinuePrev =
    !!selectedClip &&
    !!prevItem &&
    prevItem.kind === "clip" &&
    prevItem.clipId === selectedClip.clipId;

  const maxTrim = selectedClip ? Math.max(0, round2(selectedClip.durationSec - 0.15)) : 0;

  return (
    <div>
      <label
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl p-5 cursor-pointer transition ${
          imageCount >= MAX_EDIT_IMAGES
            ? "opacity-40 pointer-events-none"
            : "border-white/20 hover:border-[#8b5cf6]"
        }`}
      >
        {processing ? (
          <Loader2 className="w-6 h-6 animate-spin text-[#c4b5fd]" />
        ) : (
          <Upload className="w-6 h-6 text-[#c4b5fd]" />
        )}
        <span className="text-sm font-bold">
          {processing ? "Optimizing images..." : "Click to add images"}
        </span>
        <span className="text-[11px] text-gray-500 text-center">
          Up to {MAX_EDIT_IMAGES} images (JPG/PNG/WebP, resized to 1080x1920). Add up to{" "}
          {MAX_EDIT_CLIPS} video clips from Section 4 below.
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            onAddImages(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {items.length > 0 && (
        <>
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mt-4">
            {items.map((it, i) => {
              const isClip = it.kind === "clip";
              const isSelected = isClip && it.id === selectedClipId;
              const prevSame =
                isClip && i > 0 && items[i - 1].kind === "clip" && (items[i - 1] as ClipSeqItem).clipId === it.clipId;
              return (
                <div
                  key={it.id}
                  draggable={!locked}
                  onDragStart={() => !locked && setDragIndex(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null) onMove(dragIndex, i);
                    setDragIndex(null);
                  }}
                  onClick={() => {
                    if (isClip) setSelectedClipId((cur) => (cur === it.id ? null : it.id));
                  }}
                  className={`relative aspect-[9/16] rounded-lg overflow-hidden border transition ${
                    dragIndex === i
                      ? "border-[#8b5cf6] opacity-50"
                      : isSelected
                        ? "border-cyan-400 ring-2 ring-cyan-400/50"
                        : isClip
                          ? "border-cyan-500/40 cursor-pointer"
                          : "border-white/15 cursor-grab"
                  }`}
                >
                  <img
                    src={isClip ? it.thumbUrl : it.url}
                    className="w-full h-full object-cover"
                    draggable={false}
                  />
                  <span className="absolute top-1 left-1 text-[10px] font-black bg-black/75 px-1.5 rounded">
                    {i + 1}
                  </span>
                  {isClip && (
                    <span
                      className="absolute top-1 left-7 bg-cyan-500/90 text-black rounded px-1 py-0.5 text-[9px] font-black inline-flex items-center gap-0.5"
                      title="Video clip - click card to adjust trim/audio"
                    >
                      <Film className="w-2.5 h-2.5" />
                    </span>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedClipId === it.id) setSelectedClipId(null);
                      onRemove(i);
                    }}
                    className="absolute top-1 right-1 bg-black/75 rounded p-0.5 hover:bg-red-600"
                    title="Remove from edit"
                  >
                    <X className="w-3 h-3" />
                  </button>

                  {isClip && (
                    <div className="absolute bottom-6 inset-x-1 flex items-center justify-between gap-1 text-[9px] font-bold">
                      <span className="bg-black/75 px-1 rounded text-cyan-200 truncate">
                        {it.continuePrev && prevSame ? "cont." : `${it.inSec.toFixed(1)}s`}
                      </span>
                      <span className="bg-black/75 p-0.5 rounded text-gray-200">
                        {it.muted ? <VolumeX className="w-2.5 h-2.5 text-gray-400" /> : <Volume2 className="w-2.5 h-2.5 text-[#39FF14]" />}
                      </span>
                    </div>
                  )}

                  <div className="absolute bottom-0 inset-x-0 flex justify-between bg-black/65">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMove(i, i - 1);
                      }}
                      className="p-0.5 hover:text-[#c4b5fd]"
                      title="Move left"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMove(i, i + 1);
                      }}
                      className="p-0.5 hover:text-[#c4b5fd]"
                      title="Move right"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-[11px] text-gray-500 mt-2">
            Drag to reorder, or use arrows.{" "}
            {clipCount > 0 && "Click any clip card (cyan border) to set start trim, audio volume, loop, or continue."}
          </div>

          {/* Inline inspector for the selected clip */}
          {selectedClip && (
            <div className="mt-3 rounded-xl border border-cyan-400/40 bg-cyan-950/20 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-cyan-200 truncate">
                    Cut #{selectedIndex + 1}: {selectedClip.name}
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Clip length {fmtClock(selectedClip.durationSec)} ({selectedClip.durationSec.toFixed(1)}s)
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onDuplicateClip(selectedIndex)}
                    disabled={clipCount >= MAX_EDIT_CLIPS}
                    title="Add next cut continuing this same clip"
                    className="text-[10px] font-bold px-2 py-1 rounded-md bg-cyan-400/15 border border-cyan-400/40 text-cyan-100 hover:bg-cyan-400/25 disabled:opacity-40 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> + Next cut
                  </button>
                  <button
                    onClick={() => setSelectedClipId(null)}
                    className="text-gray-400 hover:text-white p-1"
                    title="Close clip settings"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Continue from previous toggle */}
              {canContinuePrev && (
                <label className="flex items-center gap-2 text-xs text-cyan-100 cursor-pointer select-none bg-black/30 rounded-lg px-2.5 py-2 border border-white/10">
                  <input
                    type="checkbox"
                    checked={selectedClip.continuePrev}
                    onChange={(e) => onUpdateClip(selectedClip.id, { continuePrev: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  <Link2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>Continue from previous cut (auto-advance trim start)</span>
                </label>
              )}

              {/* Trim start (inSec) */}
              <div className={selectedClip.continuePrev && canContinuePrev ? "opacity-45 pointer-events-none" : ""}>
                <div className="flex items-center justify-between text-[11px] text-gray-300 mb-1">
                  <span className="font-bold uppercase tracking-wider text-[10px] text-gray-400">
                    Start clip at
                  </span>
                  <span className="font-mono text-cyan-200">
                    {selectedClip.continuePrev && canContinuePrev
                      ? "Auto (from previous cut)"
                      : `${selectedClip.inSec.toFixed(2)}s / ${selectedClip.durationSec.toFixed(1)}s`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={maxTrim}
                    step={0.05}
                    value={Math.min(selectedClip.inSec, maxTrim)}
                    onChange={(e) => onUpdateClip(selectedClip.id, { inSec: round2(Number(e.target.value)) })}
                    className="flex-1 accent-cyan-400"
                  />
                  <input
                    type="number"
                    min={0}
                    max={maxTrim}
                    step={0.1}
                    value={selectedClip.inSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v)) {
                        onUpdateClip(selectedClip.id, {
                          inSec: round2(Math.min(maxTrim, Math.max(0, v))),
                        });
                      }
                    }}
                    className="w-20 bg-black/50 border border-white/15 rounded-md px-2 py-1 text-xs font-mono text-right focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Audio mute + volume & Overrun (Loop vs Hold) */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-lg bg-black/30 border border-white/10 p-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      Clip audio
                    </span>
                    <button
                      disabled={!selectedClip.hasAudio}
                      onClick={() => onUpdateClip(selectedClip.id, { muted: !selectedClip.muted })}
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 disabled:opacity-40 ${
                        selectedClip.muted
                          ? "border-white/15 text-gray-300 bg-white/5"
                          : "border-[#39FF14]/50 text-[#39FF14] bg-[#39FF14]/10"
                      }`}
                    >
                      {selectedClip.muted ? (
                        <>
                          <VolumeX className="w-3 h-3" /> Muted
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3" /> {Math.round(selectedClip.volume * 100)}%
                        </>
                      )}
                    </button>
                  </div>
                  {!selectedClip.hasAudio ? (
                    <div className="text-[10px] text-gray-500">This clip has no audio track.</div>
                  ) : !selectedClip.muted ? (
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedClip.volume}
                      onChange={(e) => onUpdateClip(selectedClip.id, { volume: round2(Number(e.target.value)) })}
                      className="w-full accent-[#39FF14]"
                    />
                  ) : (
                    <div className="text-[10px] text-gray-500">Muted by default so your music stays clean.</div>
                  )}
                </div>

                <div className="rounded-lg bg-black/30 border border-white/10 p-2.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                    If cut is longer than clip
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onUpdateClip(selectedClip.id, { overrun: "loop" })}
                      className={`flex-1 text-[11px] font-bold py-1.5 px-2 rounded-md border inline-flex items-center justify-center gap-1 ${
                        selectedClip.overrun === "loop"
                          ? "border-cyan-400 bg-cyan-400/20 text-cyan-100"
                          : "border-white/15 text-gray-400 hover:border-white/30"
                      }`}
                    >
                      <Repeat className="w-3 h-3" /> Loop
                    </button>
                    <button
                      onClick={() => onUpdateClip(selectedClip.id, { overrun: "hold" })}
                      className={`flex-1 text-[11px] font-bold py-1.5 px-2 rounded-md border inline-flex items-center justify-center gap-1 ${
                        selectedClip.overrun === "hold"
                          ? "border-cyan-400 bg-cyan-400/20 text-cyan-100"
                          : "border-white/15 text-gray-400 hover:border-white/30"
                      }`}
                    >
                      <Square className="w-3 h-3" /> Hold frame
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
