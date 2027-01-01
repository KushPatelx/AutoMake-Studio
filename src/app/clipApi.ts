import { API } from "./config";

export type ClipMeta = {
  id: string;
  name: string;
  status: "queued" | "processing" | "ready" | "error";
  progress: number; // 0..1
  error?: string;
  duration?: number; // seconds (proxy ki)
  width?: number;
  height?: number;
  fps?: number;
  hasAudio?: boolean;
  hdr?: boolean;
  size: number; // original file ka size
  createdAt: number;
};

export type FfmpegStatus = {
  available: boolean;
  source?: string;
  version?: string;
  notes: string[];
  platform: string;
};

const json = async <T>(res: Response): Promise<T> => {
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      msg = ((await res.json()) as { error?: string }).error || msg;
    } catch {}
    throw new Error(msg);
  }
  return (await res.json()) as T;
};

// Clip library ke saare server calls
export const clipApi = {
  status: async (refresh = false): Promise<FfmpegStatus> =>
    json(await fetch(`${API}/api/clips/status${refresh ? "?refresh=1" : ""}`)),

  list: async (): Promise<ClipMeta[]> => json(await fetch(`${API}/api/clips`)),

  upload: (file: File, onProgress: (pct: number) => void): Promise<ClipMeta> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API}/api/clips`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        try {
          const j = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(j as ClipMeta);
          else reject(new Error(j.error || `HTTP ${xhr.status}`));
        } catch {
          reject(new Error(`HTTP ${xhr.status}`));
        }
      };
      xhr.onerror = () => reject(new Error("Server se connection nahi hua"));
      const fd = new FormData();
      fd.append("clip", file);
      xhr.send(fd);
    }),

  remove: async (id: string): Promise<void> => {
    await json(await fetch(`${API}/api/clips/${id}`, { method: "DELETE" }));
  },

  proxyUrl: (id: string) => `${API}/api/clips/${id}/proxy`,
  thumbUrl: (id: string) => `${API}/api/clips/${id}/thumb`,
};
