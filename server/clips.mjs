// Clip processing: ffmpeg dhundhna, probe, halka proxy (H.264, constant 30 fps) aur thumbnail.
// Ye module express se alag hai, taaki isko akele test kiya ja sake.
import { execFile, spawn } from "child_process";
import fs from "fs";
import path from "path";

const run = (cmd, args, timeoutMs = 15000) =>
  new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(Object.assign(err, { stderr }));
      else resolve({ stdout: String(stdout), stderr: String(stderr) });
    });
  });

// ---------------------------------------------------------------- ffmpeg dhundhna
// Order: FFMPEG_PATH env, system PATH, phir Remotion ke saath aaya ffmpeg.
const REMOTION_PKGS = {
  "win32-x64": ["@remotion/compositor-win32-x64-msvc"],
  "darwin-arm64": ["@remotion/compositor-darwin-arm64"],
  "darwin-x64": ["@remotion/compositor-darwin-x64"],
  "linux-x64": ["@remotion/compositor-linux-x64-gnu", "@remotion/compositor-linux-x64-musl"],
  "linux-arm64": ["@remotion/compositor-linux-arm64-gnu", "@remotion/compositor-linux-arm64-musl"],
};

export function ffmpegCandidates(root) {
  const exe = process.platform === "win32" ? ".exe" : "";
  const list = [];
  if (process.env.FFMPEG_PATH) {
    const dir = path.dirname(process.env.FFMPEG_PATH);
    list.push({
      source: "FFMPEG_PATH",
      ffmpeg: process.env.FFMPEG_PATH,
      ffprobe: process.env.FFPROBE_PATH || path.join(dir, `ffprobe${exe}`),
    });
  }
  list.push({ source: "system PATH", ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
  for (const pkg of REMOTION_PKGS[`${process.platform}-${process.arch}`] || []) {
    const dir = path.join(root, "node_modules", pkg);
    list.push({
      source: `Remotion (${pkg})`,
      ffmpeg: path.join(dir, `ffmpeg${exe}`),
      ffprobe: path.join(dir, `ffprobe${exe}`),
    });
  }
  return list;
}

// Kaam karne wala pehla candidate, jisme libx264 encoder ho. Warna null (aur reason).
export async function findFfmpeg(root) {
  const notes = [];
  for (const c of ffmpegCandidates(root)) {
    try {
      if (path.isAbsolute(c.ffmpeg) && !fs.existsSync(c.ffmpeg)) {
        notes.push(`${c.source}: file nahi mili`);
        continue;
      }
      const ver = await run(c.ffmpeg, ["-version"], 8000);
      const enc = await run(c.ffmpeg, ["-hide_banner", "-encoders"], 8000);
      if (!/libx264/.test(enc.stdout)) {
        notes.push(`${c.source}: libx264 encoder nahi hai`);
        continue;
      }
      await run(c.ffprobe, ["-version"], 8000);
      return { ...c, version: ver.stdout.split("\n")[0].trim(), notes };
    } catch (e) {
      notes.push(`${c.source}: ${e.code === "ENOENT" ? "mila nahi" : String(e.message).split("\n")[0]}`);
    }
  }
  return { error: "ffmpeg nahi mila", notes };
}

// ---------------------------------------------------------------- probe
export async function probeVideo(ffprobe, file) {
  const { stdout } = await run(
    ffprobe,
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file],
    30000,
  );
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s) => s.codec_type === "video");
  if (!v) throw new Error("Is file me video nahi mila");
  const hasAudio = (j.streams || []).some((s) => s.codec_type === "audio");

  let rotation = 0;
  const side = (v.side_data_list || []).find((d) => d.rotation !== undefined);
  if (side) rotation = Number(side.rotation) || 0;
  else if (v.tags && v.tags.rotate) rotation = Number(v.tags.rotate) || 0;
  const swap = Math.abs(rotation) % 180 === 90;

  const [num, den] = String(v.avg_frame_rate || v.r_frame_rate || "0/1").split("/").map(Number);
  const fps = den ? num / den : 0;
  const duration = Number(j.format?.duration) || Number(v.duration) || 0;
  const transfer = String(v.color_transfer || "");

  return {
    duration,
    width: swap ? v.height : v.width,
    height: swap ? v.width : v.height,
    fps: Math.round(fps * 100) / 100,
    hasAudio,
    codec: v.codec_name,
    hdr: /smpte2084|arib-std-b67/.test(transfer),
  };
}

// ---------------------------------------------------------------- proxy
// 1920 se bada na ho, even size, constant 30 fps, H.264, har 1 sec pe keyframe (seek tez rahe).
export function proxyArgs(input, output, hasAudio) {
  const vf =
    "scale=w='if(gt(iw,ih),min(1920,iw),-2)':h='if(gt(iw,ih),-2,min(1920,ih))',fps=30,format=yuv420p";
  const args = [
    "-y", "-hide_banner", "-loglevel", "error", "-nostdin",
    "-i", input,
    "-map", "0:v:0",
    ...(hasAudio ? ["-map", "0:a:0"] : []),
    "-vf", vf,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-g", "30", "-keyint_min", "30", "-sc_threshold", "0",
    ...(hasAudio ? ["-c:a", "aac", "-b:a", "128k", "-ac", "2", "-ar", "44100"] : ["-an"]),
    "-movflags", "+faststart",
    "-progress", "pipe:1", "-nostats",
    output,
  ];
  return args;
}

export function makeProxy({ ffmpeg, input, output, duration, hasAudio, onProgress }) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, proxyArgs(input, output, hasAudio), { windowsHide: true });
    let err = "";
    let buf = "";
    child.stdout.on("data", (d) => {
      buf += String(d);
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        const m = /^out_time_(?:us|ms)=(\d+)/.exec(line);
        if (m && duration > 0 && onProgress) {
          // out_time_ms aur out_time_us dono microseconds me aate hain
          const sec = Number(m[1]) / 1e6;
          onProgress(Math.max(0, Math.min(0.99, sec / duration)));
        }
      }
    });
    child.stderr.on("data", (d) => {
      err += String(d);
      if (err.length > 8000) err = err.slice(-8000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg fail (code ${code}): ${err.split("\n").filter(Boolean).slice(-3).join(" | ")}`));
    });
  });
}

export async function makeThumb({ ffmpeg, input, output, duration }) {
  const t = Math.max(0, Math.min(1.5, duration * 0.25));
  await run(
    ffmpeg,
    ["-y", "-hide_banner", "-loglevel", "error", "-ss", String(t), "-i", input, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "4", output],
    30000,
  );
  if (!fs.existsSync(output)) throw new Error("Thumbnail nahi bana");
}
