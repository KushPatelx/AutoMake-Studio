import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Film, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { clipApi, ClipMeta, FfmpegStatus } from "./clipApi";
import { fmtClock } from "./songTime";
import { InfoTip } from "./InfoTip";

const fmtSize = (b: number) =>
  b >= 1024 * 1024 * 1024 ? `${(b / 1024 / 1024 / 1024).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 / 1024))} MB`;

type UploadItem = { key: string; name: string; pct: number };

// Video clips ki library: upload, halka proxy banne ka progress, thumbnail, preview, delete, aur "+ Add to Edit".
export const ClipLibrary: React.FC<{
  active?: boolean;
  disabled?: boolean;
  onAddToEdit?: (clip: ClipMeta) => void;
  onClipsChange?: (clips: ClipMeta[]) => void;
  clipCounts?: Record<string, number>;
  totalClipsInEdit?: number;
  maxClipsInEdit?: number;
}> = ({
  active = true,
  disabled = false,
  onAddToEdit,
  onClipsChange,
  clipCounts = {},
  totalClipsInEdit = 0,
  maxClipsInEdit = 30,
}) => {
  const [status, setStatus] = useState<FfmpegStatus | "offline" | null>(null);
  const [checking, setChecking] = useState(false);
  const [clips, setClips] = useState<ClipMeta[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<ClipMeta | null>(null);
  const alive = useRef(true);
  const onClipsChangeRef = useRef(onClipsChange);
  onClipsChangeRef.current = onClipsChange;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refreshList = useCallback(async () => {
    try {
      const l = await clipApi.list();
      if (alive.current) {
        setClips(l);
        onClipsChangeRef.current?.(l);
      }
    } catch {
      /* server offline: purani list dikhti rahe */
    }
  }, []);

  const checkStatus = useCallback(async (refresh = false) => {
    setChecking(true);
    try {
      const st = await clipApi.status(refresh);
      if (alive.current) setStatus(st);
    } catch {
      if (alive.current) setStatus("offline");
    }
    if (alive.current) setChecking(false);
  }, []);

  useEffect(() => {
    void checkStatus();
    void refreshList();
  }, [checkStatus, refreshList]);

  // jab tak kuch process ho raha hai (ya upload chal raha hai), list refresh hoti rehti hai
  const busy = uploads.length > 0 || clips.some((c) => c.status === "queued" || c.status === "processing");
  useEffect(() => {
    if (!busy || !active) return;
    const id = window.setInterval(() => void refreshList(), 1200);
    return () => window.clearInterval(id);
  }, [busy, active, refreshList]);

  const addFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setMessage("");
    for (const file of Array.from(list)) {
      const key = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setUploads((u) => [...u, { key, name: file.name, pct: 0 }]);
      try {
        await clipApi.upload(file, (pct) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, pct } : x))));
      } catch (e: any) {
        setMessage(`${file.name}: ${String(e?.message || e)}`);
      }
      setUploads((u) => u.filter((x) => x.key !== key));
      await refreshList();
    }
  };

  const remove = async (c: ClipMeta) => {
    if (!window.confirm(`Delete "${c.name}" from the library?`)) return;
    try {
      await clipApi.remove(c.id);
      await refreshList();
    } catch (e: any) {
      setMessage(String(e?.message || e));
    }
  };

  const ready = status && status !== "offline" && status.available;
  const editClipLimitHit = totalClipsInEdit >= maxClipsInEdit;

  return (
    <div>
      {/* ---- video engine (ffmpeg) status ---- */}
      {status === null ? (
        <div className="text-xs text-gray-500 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking the video engine...
        </div>
      ) : status === "offline" ? (
        <div className="text-xs text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5" /> Server is offline. Start it with npm run server.
          <button onClick={() => checkStatus()} className="underline">
            Check again
          </button>
        </div>
      ) : status.available ? (
        <div className="text-xs text-[#39FF14] flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" /> Video engine ready ({status.source})
        </div>
      ) : (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">
          <div className="font-bold flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4" /> ffmpeg was not found, so clips cannot be used yet
          </div>
          <div className="text-amber-200/90">
            ffmpeg is a free tool that prepares your clips. Install it, then restart the server:
          </div>
          <ol className="list-decimal pl-5 mt-1.5 space-y-0.5 text-amber-200/90">
            <li>
              Open PowerShell and run <code className="font-bold">winget install Gyan.FFmpeg</code>
            </li>
            <li>Close the server window, open a NEW PowerShell, and run npm run server again</li>
            <li>Come back here and press Check again</li>
          </ol>
          <button
            onClick={() => checkStatus(true)}
            disabled={checking}
            className="mt-2 font-bold px-3 py-1.5 rounded-lg bg-amber-400/20 border border-amber-400/40 inline-flex items-center gap-1.5"
          >
            {checking && <Loader2 className="w-3 h-3 animate-spin" />} Check again
          </button>
          {status.notes.length > 0 && (
            <details className="mt-2 text-[10px] text-amber-200/70">
              <summary className="cursor-pointer">What the app tried</summary>
              <ul className="mt-1 space-y-0.5">
                {status.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* ---- upload ---- */}
      <label
        className={`mt-4 flex flex-col items-center justify-center gap-1.5 border-2 border-dashed rounded-xl p-5 transition ${
          ready ? "border-white/20 hover:border-[#8b5cf6] cursor-pointer" : "border-white/10 opacity-40 pointer-events-none"
        }`}
      >
        <Upload className="w-5 h-5 text-[#c4b5fd]" />
        <span className="text-sm font-bold">Add video clips</span>
        <span className="text-[11px] text-gray-500">MP4, MOV, WebM, MKV. Up to 10 minutes each.</span>
        <input
          type="file"
          accept="video/*,.mkv,.mov"
          multiple
          className="hidden"
          onChange={(e) => {
            void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {uploads.map((u) => (
        <div key={u.key} className="mt-2 rounded-lg bg-black/30 border border-white/10 p-2.5">
          <div className="flex justify-between text-[11px] mb-1">
            <span className="truncate pr-2">Uploading {u.name}</span>
            <span>{u.pct}%</span>
          </div>
          <div className="h-1.5 rounded bg-white/10 overflow-hidden">
            <div className="h-full bg-[#8b5cf6]" style={{ width: `${u.pct}%` }} />
          </div>
        </div>
      ))}

      {message && (
        <div className="mt-2 text-[11px] text-red-300 bg-red-950/30 rounded-lg p-2 break-words">{message}</div>
      )}

      {/* ---- library ---- */}
      <div className="mt-4 text-[11px] text-gray-400 font-bold uppercase tracking-wider flex items-center justify-between">
        <span className="inline-flex items-center">
          Library ({clips.length})
          <InfoTip title="Clip library">
            When you add a clip, the app makes a lightweight 30fps proxy copy so it plays smoothly and renders faster.
            Press "+ Add to Edit" on any ready clip to add it to Section 2 (you can add the same clip multiple times
            for different cuts).
          </InfoTip>
        </span>
        {onAddToEdit && (
          <span className="text-[10px] text-cyan-300 font-bold">
            In edit: {totalClipsInEdit}/{maxClipsInEdit}
          </span>
        )}
      </div>

      {clips.length === 0 ? (
        <div className="text-[11px] text-gray-500 mt-2">No clips yet.</div>
      ) : (
        <div className="grid grid-cols-3 gap-2 mt-2">
          {clips.map((c) => {
            const used = clipCounts[c.id] || 0;
            return (
              <div key={c.id} className="rounded-lg overflow-hidden border border-white/10 bg-black/40 flex flex-col">
                <div
                  className={`relative aspect-[9/16] bg-black ${c.status === "ready" ? "cursor-pointer" : ""}`}
                  onClick={() => c.status === "ready" && setPreview(c)}
                >
                  {c.status === "ready" ? (
                    <img src={clipApi.thumbUrl(c.id)} className="w-full h-full object-cover" draggable={false} />
                  ) : c.status === "error" ? (
                    <div className="absolute inset-0 p-2 text-[10px] text-red-300 overflow-hidden">
                      <AlertTriangle className="w-4 h-4 mb-1" />
                      {c.error || "Could not process this clip"}
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2">
                      <Loader2 className="w-5 h-5 animate-spin text-[#c4b5fd]" />
                      <div className="text-[10px] text-gray-300">
                        {c.status === "queued" ? "Waiting..." : `Preparing ${Math.round(c.progress * 100)}%`}
                      </div>
                      <div className="w-full h-1 rounded bg-white/10 overflow-hidden">
                        <div className="h-full bg-[#8b5cf6]" style={{ width: `${Math.round(c.progress * 100)}%` }} />
                      </div>
                    </div>
                  )}
                  {c.status === "ready" && c.duration !== undefined && (
                    <span className="absolute bottom-1 left-1 text-[10px] font-bold bg-black/70 px-1.5 rounded">
                      {fmtClock(c.duration)}
                    </span>
                  )}
                  {c.status === "ready" && (
                    <span className="absolute top-1 left-1 bg-black/60 rounded p-0.5">
                      <Film className="w-3 h-3" />
                    </span>
                  )}
                  {used > 0 && (
                    <span className="absolute bottom-1 right-1 text-[9px] font-black bg-cyan-500 text-black px-1.5 rounded">
                      x{used}
                    </span>
                  )}
                  {(c.status === "ready" || c.status === "error") && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void remove(c);
                      }}
                      className="absolute top-1 right-1 bg-black/70 rounded p-1 hover:bg-red-600"
                      title="Delete clip"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div className="p-1.5 flex-1 flex flex-col justify-between gap-1.5">
                  <div>
                    <div className="text-[10px] font-bold truncate" title={c.name}>
                      {c.name}
                    </div>
                    {c.status === "ready" && (
                      <div className="text-[9px] text-gray-500">
                        {c.width}x{c.height} &middot; {c.fps}fps &middot; {fmtSize(c.size)}
                        {c.hasAudio === false && " &middot; no sound"}
                        {c.hdr && <span className="text-amber-400"> &middot; HDR</span>}
                      </div>
                    )}
                  </div>
                  {onAddToEdit && c.status === "ready" && (
                    <button
                      disabled={disabled || editClipLimitHit}
                      onClick={() => onAddToEdit(c)}
                      className="w-full py-1 px-1.5 rounded-md text-[10px] font-bold bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 inline-flex items-center justify-center gap-1 transition"
                    >
                      <Plus className="w-3 h-3" /> Add to Edit
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---- preview ---- */}
      {preview && (
        <div className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setPreview(null)}
              className="absolute -top-3 -right-3 z-10 bg-white text-black rounded-full p-1.5"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
            <video
              src={clipApi.proxyUrl(preview.id)}
              controls
              autoPlay
              playsInline
              className="max-h-[80vh] max-w-[90vw] rounded-xl bg-black"
            />
            <div className="text-center text-xs text-gray-300 mt-2">{preview.name}</div>
          </div>
        </div>
      )}
    </div>
  );
};
