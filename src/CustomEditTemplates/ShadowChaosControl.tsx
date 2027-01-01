import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CLAMP, SAFE, ProgressBar } from "../shared";
import {
  EditProps,
  EditSceneProps,
  EditVideo,
  beatPulseAt,
} from "../editShared";
import { loadFont } from "@remotion/google-fonts/Montserrat";

const { fontFamily } = loadFont("normal", {
  weights: ["600", "800"],
  subsets: ["latin"],
});

// ULTIMATE LIFEFORM palette
const OBSIDIAN = "#050507";
const CRIMSON = "#E0142A";
const EMERALD = "#2BFF88";
const SPEAR_GOLD = "#FFC02E";
const SPEAR_AMBER = "#FF8A1F";
const BONE = "#F6F1EA";

const OVERLAP_FRAMES = 10;

// 5 transitions rotate through the cuts (first cut = Chaos Control):
// 0 chaos control | 1 chaos spear | 2 chaos blast | 3 spin-dash orb | 4 3D card slam
const TRANSITION_COUNT = 5;
const LANCE_ANGLES = [30, 150, 210, 330, 60, 120, 240, 300]; // 8 directions

type Pt = { x: number; y: number };

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

const genBolt = (
  seed: string,
  a: Pt,
  b: Pt,
  rough: number,
  iters: number,
): Pt[] => {
  let pts: Pt[] = [a, b];
  let disp = rough;
  for (let it = 0; it < iters; it++) {
    const next: Pt[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const off = (random(`${seed}-${it}-${i}`) - 0.5) * 2 * disp;
      next.push(
        {
          x: (p.x + q.x) / 2 + (-dy / len) * off,
          y: (p.y + q.y) / 2 + (dx / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.55;
  }
  return pts;
};
const toPts = (pts: Pt[]) =>
  pts.map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(" ");

const polyLen = (pts: Pt[]) =>
  pts
    .slice(1)
    .reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

const partialPts = (pts: Pt[], prog: number): Pt[] => {
  let target = polyLen(pts) * prog;
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (target >= seg) {
      out.push(pts[i]);
      target -= seg;
    } else {
      const f = seg === 0 ? 0 : target / seg;
      out.push({
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f,
      });
      break;
    }
  }
  return out;
};
const pointAt = (pts: Pt[], prog: number): Pt => {
  const p = partialPts(pts, clamp01(prog));
  return p[p.length - 1];
};

// Spin-dash orb path: bounces off the walls, then homes in on the centre
const orbPath = (side: number): Pt[] => {
  const k = 0.22;
  let x = side > 0 ? -60 : 1140;
  let y = 1500;
  let vy = -1;
  const pts: Pt[] = [{ x, y }];
  for (let i = 0; i < 3; i++) {
    const wall = vy < 0 ? 140 : 1780;
    const dy = Math.abs(wall - y);
    x += side * dy * k;
    y = wall;
    pts.push({ x, y });
    vy = -vy;
  }
  pts.push({ x: 540, y: 960 });
  return pts;
};

const Scene: React.FC<EditSceneProps> = ({
  src,
  seg,
  index,
  total,
  totalFrames,
  bpm,
  beatFrames,
  brand,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const duration = Math.max(1, seg.duration);
  const span = duration + OVERLAP_FRAMES;
  const isFirst = index === 0;

  const accent = brand.color || CRIMSON;
  const brandName = brand.name || "SHADOW";

  const incType = isFirst ? -1 : (index - 1) % TRANSITION_COUNT;
  const nxtType = index % TRANSITION_COUNT;
  const dir = index % 2 === 0 ? 1 : -1;

  // ================================================
  // 01. CHAOS CONTROL TIME-STOP: when the NEXT cut is Chaos Control the
  //     outgoing scene freezes completely (2 visible frames) in high contrast
  // ================================================
  const frozen = nxtType === 0 && frame >= duration;
  const f = frozen ? duration : frame; // effective frame (all motion uses f)
  const g = seg.start + f;
  const T30 = (g * 30) / fps; // 30fps-equivalent clock, keeps speed identical at 60fps
  const freezeStep = frozen ? Math.min(frame - duration, 2) : 0; // 0,1 then done
  const showFreeze = frozen && frame - duration < 2;

  // ================================================
  // 02. BEAT SYNC (beatPulseAt CONTRACT)
  // ================================================
  const pulse = beatPulseAt(g, beatFrames, 1);
  const thud = beatPulseAt(g, beatFrames, 3.1);
  const roar = beatPulseAt(g + 3, beatFrames, 2.2);
  const sub = beatPulseAt(g + 5, beatFrames, 1.6);

  let beatSince = -1;
  for (let k = 0; k <= 12; k++) {
    const v = beatPulseAt(g - k, beatFrames, 3.1);
    if (
      v > 0.7 &&
      v >= beatPulseAt(g - k - 1, beatFrames, 3.1) &&
      v >= beatPulseAt(g - k + 1, beatFrames, 3.1)
    ) {
      beatSince = k;
      break;
    }
  }
  const beatId = beatSince >= 0 ? g - beatSince : -1;

  const directions = [
    { x: -1, y: 0, rot: -7 },
    { x: 1, y: 0, rot: 7 },
    { x: 0, y: -1, rot: 4 },
    { x: 0, y: 1, rot: -4 },
    { x: -0.85, y: -0.75, rot: -10 },
    { x: 0.85, y: -0.75, rot: 10 },
    { x: -0.85, y: 0.75, rot: 9 },
    { x: 0.85, y: 0.75, rot: -9 },
  ];
  const vec = directions[index % directions.length]; // 8 entry directions

  // ================================================
  // 03. VELOCITY RAMP + LANDING
  // ================================================
  const u = Math.min(1, Math.max(0, f / span));
  const ramp =
    u < 0.2
      ? interpolate(u, [0, 0.2], [0, 0.42], CLAMP)
      : u < 0.78
        ? interpolate(u, [0.2, 0.78], [0.42, 0.58], CLAMP)
        : interpolate(u, [0.78, 1], [0.58, 1], CLAMP);

  const exitCut = interpolate(
    f,
    [duration, duration + OVERLAP_FRAMES],
    [0, 1],
    CLAMP,
  );
  const landSpring = spring({
    frame: f,
    fps,
    config: { damping: 20, stiffness: 180, mass: 0.7 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - landSpring);
  const exitArc = Math.pow(exitCut, 2.2);
  const warpEnergy = Math.min(1, enterArc + exitArc);

  // ================================================
  // 04. TRANSITION ENGINE
  // ================================================
  const wipeActive = !isFirst && frame < OVERLAP_FRAMES;
  const wipeT = interpolate(frame, [0, OVERLAP_FRAMES - 1], [0, 1], CLAMP);

  let maskImage: string | undefined;
  let clipPath: string | undefined;
  let wrapOpacity = 1;
  let wrapScale = 1;
  let wrapTransform: string | undefined;

  // --- T0 CHAOS CONTROL: hidden 2 frames (time-stop), blink, teleport zoom ---
  const blinkTable = [14, 38, 50, 38, 22, 8, 0];
  const blinkPct =
    incType === 0 && frame < blinkTable.length ? blinkTable[frame] : 0;

  // --- T1 CHAOS SPEAR: 3 golden lances slice the frame open ---
  const lanceL = LANCE_ANGLES[index % LANCE_ANGLES.length];
  const lanceA = (lanceL * Math.PI) / 180;
  const lanceD = { x: Math.sin(lanceA), y: -Math.cos(lanceA) };
  const lanceN = { x: Math.cos(lanceA), y: Math.sin(lanceA) };
  const lanceGrad =
    Math.abs(1080 * Math.sin(lanceA)) + Math.abs(1920 * Math.cos(lanceA));
  const lances = [20, 50, 80].map((c, i) => {
    const delay = i * 1.2;
    return {
      c,
      prog: clamp01((frame - delay) / 4),
      h: easeOut(clamp01((frame - delay - 1) / 6)) * 30,
    };
  });

  // --- T2 CHAOS BLAST ---
  const blastP = clamp01(frame / 6);
  const blastR = easeOut(blastP) * 1650;

  // --- T3 SPIN-DASH ORB ---
  const orbPts = incType === 3 ? orbPath(dir) : [];
  const orbProg = clamp01((frame + 1) / 5);
  const orbImpactR = easeOut(clamp01((frame - 5) / 4)) * 1600;

  // --- T4 3D CARD: alternates Y-flip slam and X-lift slam ---
  const cardVariant = Math.floor(Math.max(0, index - 1) / TRANSITION_COUNT) % 2;
  const cardP = clamp01(frame / (cardVariant === 0 ? 6 : 7));
  const cardE = easeOut(cardP);

  if (wipeActive) {
    if (incType === 0) {
      wrapOpacity = frame < 2 ? 0 : 1;
      wrapScale =
        frame >= 2 ? 1 + (1 - easeOut(clamp01((frame - 2) / 5))) * 0.25 : 1;
    } else if (incType === 1) {
      const layers = lances.filter((l) => l.h >= 1.6);
      if (layers.length === 0) clipPath = "inset(100%)";
      else
        maskImage = layers
          .map(
            (l) =>
              `linear-gradient(${lanceL}deg, transparent ${l.c - l.h}%, #000 ${
                l.c - l.h + 1.2
              }%, #000 ${l.c + l.h - 1.2}%, transparent ${l.c + l.h}%)`,
          )
          .join(",");
    } else if (incType === 2) {
      if (blastR < 20) clipPath = "inset(100%)";
      else
        maskImage = `radial-gradient(circle at 540px 960px, #000 ${blastR}px, transparent ${
          blastR + 50
        }px)`;
      wrapScale = 1 + (1 - easeOut(blastP)) * 0.3;
    } else if (incType === 3) {
      if (frame < 5) wrapOpacity = 0;
      else if (orbImpactR < 20) clipPath = "inset(100%)";
      else
        maskImage = `radial-gradient(circle at 540px 960px, #000 ${orbImpactR}px, transparent ${
          orbImpactR + 50
        }px)`;
    } else if (incType === 4) {
      if (cardVariant === 0) {
        wrapTransform = `perspective(1700px) rotateY(${(1 - cardE) * 90 * dir}deg) translate3d(0, 0, ${
          -(1 - cardE) * 300
        }px)`;
      } else {
        wrapTransform = `perspective(1700px) rotateX(${(1 - cardE) * 75}deg) translate3d(0, ${
          (1 - cardE) * 320
        }px, ${-(1 - cardE) * 400}px)`;
      }
    }
  }
  if (exitCut > 0 && nxtType === 4) {
    wrapTransform = `scale(${1 - easeOut(exitCut) * 0.06})`;
  }

  // Strobe rhythm per transition
  const flashSeq: Record<number, number[]> = {
    0: [0, 0, 0, 0.55, 0.25, 0.1],
    1: [0.35, 0, 0.15],
    2: [0.85, 0.45, 0.2, 0.08],
    3: [0, 0, 0, 0, 0, 0.8, 0.4, 0.2, 0.08],
    4: [0, 0, 0, 0, 0, 0, 0.6, 0.3, 0.12],
  };
  const cutStrobe = isFirst ? 0 : ((flashSeq[incType] ?? [])[frame] ?? 0);
  const strobeColor =
    incType === 2 && frame >= 1
      ? CRIMSON
      : incType === 1 || incType === 3
        ? SPEAR_GOLD
        : BONE;

  const cutImpact = isFirst
    ? 0
    : incType === 0
      ? frame >= 3
        ? Math.exp(-(frame - 3) / 3) * 0.8
        : 0
      : incType === 1
        ? Math.exp(-frame / 3) * 0.5
        : incType === 2
          ? Math.exp(-frame / 3)
          : incType === 3
            ? frame >= 5
              ? Math.exp(-(frame - 5) / 3)
              : 0
            : frame >= 6
              ? Math.exp(-(frame - 6) / 3)
              : 0;

  // ================================================
  // 05. CAMERA: zero-latency recoil + decoupled smooth phonk vibration
  //     recoil  = direct from the beat pulse (no spring, so no lag)
  //     vibrate = decaying sine waves (NOT random noise) so it feels
  //               punchy but never jittery
  // ================================================
  const hit = Math.min(1.2, thud + cutImpact);
  const vibEnv = hit * hit;
  const vibX =
    Math.sin(T30 * 2.1) * vibEnv * 14 + Math.sin(T30 * 3.7 + 1) * vibEnv * 6;
  const vibY =
    Math.cos(T30 * 1.7) * vibEnv * 11 + Math.sin(T30 * 4.3) * vibEnv * 4;
  const vibRot = Math.sin(T30 * 2.6) * vibEnv * 0.7;

  const recoilY = hit * 18;
  const recoilScale = hit * 0.055 + pulse * 0.01;

  const orbitOn = index % 3 === 2;
  const orbitY = orbitOn ? Math.sin(T30 * 0.045) * 6 : 0;
  const orbitX = orbitOn ? Math.cos(T30 * 0.035) * 3 : 0;

  const baseScale = interpolate(ramp, [0, 1], [1.18, 1.3], CLAMP);
  const strikeZoom =
    index % 2 === 0
      ? enterArc * 0.22 + exitArc * 0.04
      : enterArc * 0.07 + exitArc * 0.22;
  const totalScale = Math.max(
    1.16,
    baseScale +
      strikeZoom +
      recoilScale +
      (orbitOn ? 0.06 : 0) +
      (showFreeze ? freezeStep * 0.03 : 0),
  );

  const camX =
    -vec.x * enterArc * 120 + vec.x * exitArc * 80 + Math.sin(T30 * 0.07) * 5;
  const camY =
    -vec.y * enterArc * 150 +
    vec.y * exitArc * 90 +
    Math.cos(T30 * 0.06) * 4 +
    recoilY;
  const camRot =
    vec.rot * 0.3 * enterArc -
    vec.rot * 0.3 * exitArc +
    Math.sin(T30 * 0.05) * 0.7 +
    vibRot;

  // ================================================
  // 06. GRADE + RED / EMERALD CHROMATIC SPLIT ON DROPS
  // ================================================
  const lamp = isFirst ? 0 : Math.exp(-frame / 4) * 0.1;
  const gradeNormal = `contrast(${1.2 + hit * 0.08}) saturate(${
    1.0 + pulse * 0.08
  }) brightness(${1.06 + lamp + hit * 0.08})`;
  const gradeFreeze = "grayscale(1) contrast(2) brightness(1.15)";
  const heroFilter = showFreeze ? gradeFreeze : gradeNormal;
  const splitAmt = hit * 22 + warpEnergy * 6;
  const zBoost =
    (incType === 4 && wipeActive ? 1 : 0) + (orbitOn ? 0.6 : 0) + thud * 0.8;

  // ================================================
  // 07. EMERALD ARC (occasional) + SKATE TRAIL + Z-SPACE SPARKS
  // ================================================
  const arcOn =
    !wipeActive &&
    beatId >= 0 &&
    beatSince < 9 &&
    random(`ea-${beatId}`) > 0.66;
  const arc = arcOn
    ? (() => {
        const side = random(`eas-${beatId}`) > 0.5 ? 1 : -1;
        const seedA = `arc-${beatId}-${Math.floor(g / 2)}`;
        const a = {
          x: side > 0 ? -20 : 1100,
          y: 300 + random(`ea0-${beatId}`) * 500,
        };
        const b = {
          x: side > 0 ? 1100 : -20,
          y: 900 + random(`ea1-${beatId}`) * 600,
        };
        const pts = genBolt(seedA, a, b, 80, 5);
        const op = beatSince < 6 ? 1 : 1 - (beatSince - 6) / 3;
        return { pts: toPts(pts), a, op };
      })()
    : null;

  const skate = Array.from({ length: 16 }, (_, i) => {
    const t = T30 - i * 1.6;
    return {
      x: 540 + Math.sin(t * 0.055) * 430,
      y: 1560 + Math.sin(t * 0.11) * 70,
      i,
    };
  });
  const skateSparks = Array.from({ length: 10 }, (_, i) => {
    const bucket = Math.floor(T30 / 2);
    const k = `sk-${bucket}-${i}`;
    const base = skate[Math.min(15, Math.floor(random(`${k}-b`) * 6))];
    const dx = (random(`${k}-dx`) - 0.5) * 70;
    const dy = 10 + random(`${k}-dy`) * 60;
    return { x1: base.x, y1: base.y, x2: base.x + dx, y2: base.y + dy };
  });

  const zSparks = Array.from({ length: 36 }, (_, i) => {
    const seed = `z-${i}`;
    const ang = random(`${seed}-a`) * Math.PI * 2;
    const speed = 0.006 + random(`${seed}-s`) * 0.01;
    const p = (T30 * speed * (1 + zBoost * 0.6) + random(`${seed}-o`)) % 1;
    const p0 = Math.max(0, p - 0.035);
    const r = Math.pow(p, 1.7) * 950;
    const r0 = Math.pow(p0, 1.7) * 950;
    const col = i % 6 === 0 ? EMERALD : i % 3 === 0 ? SPEAR_GOLD : CRIMSON;
    return {
      x1: 540 + Math.cos(ang) * r0,
      y1: 900 + Math.sin(ang) * r0,
      x2: 540 + Math.cos(ang) * r,
      y2: 900 + Math.sin(ang) * r,
      w: 1 + p * 3.2,
      op: Math.min(1, p * 1.6) * (0.4 + Math.min(0.5, zBoost * 0.4)),
      col,
    };
  });

  // ================================================
  // 08. PARTICLES (44, light and fast)
  // ================================================
  const particles = Array.from({ length: 44 }, (_, i) => {
    const seed = i * 97 + index * 31;
    const kind = i % 4; // 0 ember, 1 ash shard, 2 gold spark, 3 emerald mote
    const sway =
      Math.sin(T30 * 0.06 + i * 1.3) * (40 + (i % 4) * 20) +
      Math.cos(T30 * 0.03 + i) * 20;
    const rawX = random(`px-${seed}`) * 1080 + sway + camX * 0.18;
    const x = (((rawX % 1160) + 1160) % 1160) - 40;
    const speed =
      kind === 1 ? 2 + (i % 3) * 0.7 : 3.4 + (i % 5) * 1.0 + warpEnergy * 5;
    const raw = (T30 * speed + random(`py-${seed}`) * 2000) % 2120;
    const y = kind === 1 ? raw - 100 : 1980 - raw;
    const size =
      kind === 0
        ? 5 + (i % 3) * 2
        : kind === 1
          ? 8 + (i % 4) * 3
          : kind === 2
            ? 6 + (i % 3) * 2
            : 4;
    const rot = T30 * (3 + (i % 4) * 2) * (i % 2 === 0 ? 1 : -1);
    const flick = 0.55 + random(`pf-${seed}-${Math.floor(T30 / 2)}`) * 0.45;
    const col =
      kind === 0
        ? accent
        : kind === 1
          ? "#4A1118"
          : kind === 2
            ? SPEAR_GOLD
            : EMERALD;
    return { x, y, size, rot, flick, col, kind };
  });

  const split = splitAmt > 1.5;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          backgroundColor: OBSIDIAN,
          overflow: "hidden",
          WebkitMaskImage: maskImage,
          maskImage,
          clipPath,
          opacity: wrapOpacity,
          transform:
            wrapTransform ??
            (wrapScale !== 1 ? `scale(${wrapScale})` : undefined),
        }}
      >
        {/* RGB channel filters (red / emerald split) */}
        <svg
          width="0"
          height="0"
          style={{ position: "absolute", pointerEvents: "none" }}
        >
          <defs>
            <filter id={`sr-${index}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
              />
            </filter>
            <filter id={`sg-${index}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
              />
            </filter>
            <filter id={`sb-${index}`} colorInterpolationFilters="sRGB">
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
              />
            </filter>
          </defs>
        </svg>

        {/* LAYER 01: BACKDROP (no blur, zero-lag) */}
        <AbsoluteFill
          style={{
            transform: `translate3d(${-orbitY * 6}px, 0, 0) scale(${totalScale * 1.24}) rotate(${
              -camRot * 0.45
            }deg)`,
            opacity: 0.4,
          }}
        >
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "contrast(1.4) saturate(0.7) brightness(0.4)",
            }}
          />
        </AbsoluteFill>

        {/* LAYER 02: HERO (camera rig -> vibration rig, decoupled) */}
        <AbsoluteFill style={{ perspective: orbitOn ? "1500px" : undefined }}>
          <AbsoluteFill
            style={{
              transformOrigin: "center center",
              transform: `translate3d(${camX}px, ${camY}px, 0) rotate(${camRot}deg) scale(${totalScale}) rotateY(${orbitY}deg) rotateX(${orbitX}deg)`,
            }}
          >
            <AbsoluteFill
              style={{ transform: `translate3d(${vibX}px, ${vibY}px, 0)` }}
            >
              {split ? (
                <AbsoluteFill
                  style={{ backgroundColor: "#000", isolation: "isolate" }}
                >
                  {[
                    { id: "sr", dx: -1, dy: -0.2 },
                    { id: "sg", dx: 0.9, dy: 0.2 },
                    { id: "sb", dx: 0, dy: 0 },
                  ].map((ch) => (
                    <AbsoluteFill
                      key={ch.id}
                      style={{
                        mixBlendMode: "screen",
                        transform: `translate3d(${ch.dx * splitAmt * dir}px, ${ch.dy * splitAmt}px, 0)`,
                      }}
                    >
                      <Img
                        src={src}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          filter: `${heroFilter} url(#${ch.id}-${index})`,
                        }}
                      />
                    </AbsoluteFill>
                  ))}
                </AbsoluteFill>
              ) : (
                <Img
                  src={src}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter: heroFilter,
                  }}
                />
              )}
              <AbsoluteFill
                style={{ mixBlendMode: "overlay", opacity: 0.28 + pulse * 0.1 }}
              >
                <Img
                  src={src}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter: "grayscale(1) contrast(1.8) brightness(1.02)",
                  }}
                />
              </AbsoluteFill>
            </AbsoluteFill>
          </AbsoluteFill>
        </AbsoluteFill>

        {/* LAYER 03: PHONK GRADE (obsidian shadows, crimson lights) */}
        <AbsoluteFill
          style={{
            background: `linear-gradient(160deg, #0A0A18AA 0%, transparent 46%, ${accent}66 100%)`,
            mixBlendMode: "soft-light",
            opacity: 0.65 + pulse * 0.25,
            pointerEvents: "none",
          }}
        />
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 112%, ${accent}66 0%, transparent 58%)`,
            mixBlendMode: "screen",
            opacity: 0.35 + sub * 0.3,
            pointerEvents: "none",
          }}
        />
        {showFreeze && (
          <AbsoluteFill
            style={{
              backgroundColor: "#6A0A16",
              mixBlendMode: "multiply",
              opacity: 0.45,
              pointerEvents: "none",
            }}
          />
        )}

        {/* LAYER 04: Z-SPACE SPARKS + SKATE TRAIL + EMERALD ARC */}
        <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {zSparks.map((s, i) => (
              <line
                key={`z-${i}`}
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                stroke={s.col}
                strokeWidth={s.w}
                strokeLinecap="round"
                opacity={s.op}
              />
            ))}

            {/* air-shoe hover-skate crimson trail */}
            <g strokeLinecap="round">
              {skate.slice(0, -1).map((p, i) => {
                const q = skate[i + 1];
                const k = 1 - i / 15;
                return (
                  <g key={`sk-${i}`}>
                    <line
                      x1={p.x}
                      y1={p.y}
                      x2={q.x}
                      y2={q.y}
                      stroke={accent}
                      strokeWidth={(10 + thud * 8) * k + 1}
                      opacity={0.75 * k}
                    />
                    <line
                      x1={p.x}
                      y1={p.y}
                      x2={q.x}
                      y2={q.y}
                      stroke={SPEAR_GOLD}
                      strokeWidth={3 * k + 0.5}
                      opacity={0.8 * k}
                    />
                  </g>
                );
              })}
              {skateSparks.map((s, i) => (
                <line
                  key={`ss-${i}`}
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  stroke={i % 2 === 0 ? SPEAR_GOLD : accent}
                  strokeWidth={2.5}
                  opacity={0.85}
                />
              ))}
            </g>

            {/* Chaos Emerald energy arc */}
            {arc && (
              <g
                opacity={arc.op}
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <polyline
                  points={arc.pts}
                  stroke={EMERALD}
                  strokeWidth={18}
                  opacity={0.22}
                />
                <polyline
                  points={arc.pts}
                  stroke={EMERALD}
                  strokeWidth={6}
                  opacity={0.9}
                />
                <polyline points={arc.pts} stroke={BONE} strokeWidth={2.2} />
                <g
                  transform={`translate(${arc.a.x < 0 ? 50 : 1030} ${arc.a.y})`}
                >
                  <circle r={60} fill={EMERALD} opacity={0.22} />
                  <polygon
                    points="0,-34 24,0 0,34 -24,0"
                    fill={EMERALD}
                    stroke={BONE}
                    strokeWidth={2}
                  />
                </g>
              </g>
            )}
          </svg>
        </AbsoluteFill>

        {/* LAYER 05: PARTICLES */}
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          {particles.map((p, i) => (
            <div
              key={`sh-pt-${i}`}
              style={{
                position: "absolute",
                left: p.x,
                top: p.y,
                width: p.size,
                height: p.kind === 2 || p.kind === 1 ? p.size * 2 : p.size,
                backgroundColor: p.col,
                borderRadius: p.kind === 0 || p.kind === 3 ? "50%" : 0,
                clipPath:
                  p.kind === 2
                    ? "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)"
                    : p.kind === 1
                      ? "polygon(20% 0%, 100% 30%, 80% 100%, 0% 70%)"
                      : undefined,
                boxShadow:
                  p.kind === 0 || p.kind === 3
                    ? `0 0 ${p.size * 2}px ${p.col}88`
                    : undefined,
                transform: `rotate(${p.rot}deg)`,
                opacity: p.kind === 1 ? 0.7 : 0.55 + p.flick * 0.4 + sub * 0.1,
              }}
            />
          ))}
        </AbsoluteFill>

        {/* LAYER 06: VIGNETTE, DROP TINT, EXIT DIM */}
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 46%, transparent ${
              40 + pulse * 2
            }%, rgba(5,5,7,0.45) 74%, rgba(5,5,7,0.92) 100%)`,
            pointerEvents: "none",
          }}
        />
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 50%, transparent 40%, ${accent} 125%)`,
            opacity: Math.min(0.45, hit * 0.36),
            pointerEvents: "none",
          }}
        />
        {exitCut > 0 && !frozen && (
          <AbsoluteFill
            style={{
              backgroundColor: OBSIDIAN,
              opacity: exitCut * 0.5,
              pointerEvents: "none",
            }}
          />
        )}

        {/* LAYER 07: SAFE ZONE WATERMARK + TELEMETRY */}
        <AbsoluteFill
          style={{
            top: SAFE.top,
            bottom: SAFE.bottom,
            left: SAFE.left,
            right: SAFE.right,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 16,
              left: 16,
              display: "flex",
              alignItems: "center",
              gap: 12,
              transform: `translateX(${enterArc * -50}px)`,
            }}
          >
            <div style={{ width: 5, height: 30, backgroundColor: accent }} />
            <span
              style={{
                fontFamily,
                fontWeight: 800,
                fontSize: 30,
                letterSpacing: 6,
                color: "#FFFFFF",
                textTransform: "uppercase",
                lineHeight: 1,
                textShadow: "0 2px 12px rgba(0,0,0,0.6)",
              }}
            >
              {brandName}
            </span>
          </div>

          <div
            style={{
              position: "absolute",
              bottom: 26,
              left: 16,
              display: "flex",
              flexDirection: "column",
              gap: 3,
              padding: "8px 20px",
              backgroundColor: "rgba(5, 5, 7, 0.86)",
              borderLeft: `6px solid ${accent}`,
              borderTop: `2px solid ${SPEAR_GOLD}`,
              transform: `translateX(${enterArc * -50}px)`,
            }}
          >
            <div
              style={{
                fontFamily,
                fontSize: 24,
                fontWeight: 800,
                color: accent,
                letterSpacing: 4,
                lineHeight: 1.05,
              }}
            >
              {`CUT ${(index + 1).toString().padStart(2, "0")}/${total
                .toString()
                .padStart(2, "0")}`}
            </div>
            <div
              style={{
                fontFamily,
                fontSize: 14,
                fontWeight: 600,
                color: BONE,
                letterSpacing: 3,
                opacity: 0.9,
              }}
            >
              {`TC ${(g / fps).toFixed(2)}S // ${bpm} BPM`}
            </div>
          </div>

          <div style={{ position: "absolute", bottom: 6, left: 16, right: 16 }}>
            <ProgressBar
              progress={(g / Math.max(1, totalFrames)) * 100}
              accent={accent}
              height={6}
            />
          </div>
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ============================================
          TRANSITION OVERLAYS (outside the mask so never clipped)
      ============================================ */}
      {wipeActive && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          {/* T0: blink bars (eyelids close, black frame, open) */}
          {incType === 0 && blinkPct > 0 && (
            <>
              <AbsoluteFill
                style={{
                  height: `${blinkPct}%`,
                  backgroundColor: OBSIDIAN,
                  bottom: undefined,
                }}
              />
              <AbsoluteFill
                style={{
                  height: `${blinkPct}%`,
                  backgroundColor: OBSIDIAN,
                  top: undefined,
                  bottom: 0,
                }}
              />
            </>
          )}
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* T0: frozen-time clock ring + spatial ripple */}
            {incType === 0 && frame < 5 && (
              <g opacity={frame < 2 ? 1 : Math.max(0, 1 - (frame - 2) / 3)}>
                {[0, 1, 2].map((i) => (
                  <circle
                    key={`rip-${i}`}
                    cx={540}
                    cy={960}
                    r={(frame + 1) * 130 + i * 90}
                    fill="none"
                    stroke={i === 0 ? accent : i === 1 ? EMERALD : BONE}
                    strokeWidth={i === 0 ? 8 : 4}
                    opacity={0.7 - i * 0.15}
                  />
                ))}
                {frame < 3 && (
                  <g
                    transform="translate(540 960)"
                    fill="none"
                    stroke={SPEAR_GOLD}
                  >
                    <circle r={330} strokeWidth={4} />
                    {Array.from({ length: 12 }, (_, i) => {
                      const a = (i / 12) * Math.PI * 2;
                      return (
                        <line
                          key={`ck-${i}`}
                          x1={Math.cos(a) * 300}
                          y1={Math.sin(a) * 300}
                          x2={Math.cos(a) * 330}
                          y2={Math.sin(a) * 330}
                          strokeWidth={i % 3 === 0 ? 6 : 3}
                        />
                      );
                    })}
                    <line x1={0} y1={0} x2={0} y2={-240} strokeWidth={6} />
                    <line
                      x1={0}
                      y1={0}
                      x2={170}
                      y2={60}
                      strokeWidth={6}
                      stroke={accent}
                    />
                  </g>
                )}
              </g>
            )}

            {/* T1: chaos spear lances */}
            {incType === 1 && (
              <g strokeLinecap="round">
                {lances.map((l, i) => {
                  const off = ((l.c - 50) / 100) * lanceGrad;
                  const cx = 540 + lanceD.x * off;
                  const cy = 960 + lanceD.y * off;
                  const edgeOp = 1 - wipeT * 0.5;
                  const edges =
                    l.h >= 1.6
                      ? [-1, 1].map((sg) => {
                          const eo = off + sg * (l.h / 100) * lanceGrad;
                          const ex = 540 + lanceD.x * eo;
                          const ey = 960 + lanceD.y * eo;
                          return (
                            <line
                              key={`le-${i}-${sg}`}
                              x1={ex - lanceN.x * 2400}
                              y1={ey - lanceN.y * 2400}
                              x2={ex + lanceN.x * 2400}
                              y2={ey + lanceN.y * 2400}
                              stroke={SPEAR_GOLD}
                              strokeWidth={4}
                              opacity={0.8 * edgeOp}
                            />
                          );
                        })
                      : null;
                  if (l.prog <= 0 || l.prog >= 1)
                    return <g key={`ln-${i}`}>{edges}</g>;
                  const hx = cx + lanceN.x * (-1500 + l.prog * 3000);
                  const hy = cy + lanceN.y * (-1500 + l.prog * 3000);
                  const tip = { x: hx + lanceN.x * 50, y: hy + lanceN.y * 50 };
                  const mid = {
                    x: hx - lanceN.x * 120,
                    y: hy - lanceN.y * 120,
                  };
                  const tail = {
                    x: hx - lanceN.x * 480,
                    y: hy - lanceN.y * 480,
                  };
                  const poly = (w: number) =>
                    `${tip.x},${tip.y} ${mid.x + lanceD.x * 18 * w},${mid.y + lanceD.y * 18 * w} ${
                      tail.x + lanceD.x * 3 * w
                    },${tail.y + lanceD.y * 3 * w} ${tail.x - lanceD.x * 3 * w},${
                      tail.y - lanceD.y * 3 * w
                    } ${mid.x - lanceD.x * 18 * w},${mid.y - lanceD.y * 18 * w}`;
                  return (
                    <g key={`ln-${i}`}>
                      {edges}
                      <polygon
                        points={poly(2.2)}
                        fill={SPEAR_AMBER}
                        opacity={0.25}
                      />
                      <polygon points={poly(1)} fill={SPEAR_GOLD} />
                      <line
                        x1={tail.x}
                        y1={tail.y}
                        x2={tip.x}
                        y2={tip.y}
                        stroke={BONE}
                        strokeWidth={3}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* T2: chaos blast shockwave */}
            {incType === 2 && (
              <g opacity={Math.max(0, 1 - frame / 9)}>
                <circle
                  cx={540}
                  cy={960}
                  r={Math.max(1, blastR - 40)}
                  fill="none"
                  stroke={OBSIDIAN}
                  strokeWidth={70}
                  opacity={0.85}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={blastR + 20}
                  fill="none"
                  stroke={accent}
                  strokeWidth={34}
                  opacity={0.9}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={blastR + 20}
                  fill="none"
                  stroke={BONE}
                  strokeWidth={4}
                />
                {Array.from({ length: 28 }, (_, i) => {
                  const a =
                    (i / 28) * Math.PI * 2 + random(`bl-${index}-${i}`) * 0.1;
                  const r1 = Math.max(0, blastR - 180);
                  const r2 = blastR + 60 + random(`bl2-${index}-${i}`) * 160;
                  return (
                    <line
                      key={`bs-${i}`}
                      x1={540 + Math.cos(a) * r1}
                      y1={960 + Math.sin(a) * r1}
                      x2={540 + Math.cos(a) * r2}
                      y2={960 + Math.sin(a) * r2}
                      stroke={i % 2 === 0 ? accent : OBSIDIAN}
                      strokeWidth={3 + (i % 3)}
                      strokeLinecap="round"
                      opacity={0.8}
                    />
                  );
                })}
              </g>
            )}

            {/* T3: spin-dash orb ricochet, then homing impact */}
            {incType === 3 &&
              (() => {
                const orbOp = frame < 5 ? 1 : Math.max(0, 1 - (frame - 5) / 2);
                const head = pointAt(orbPts, orbProg);
                return (
                  <g>
                    {orbOp > 0 &&
                      Array.from({ length: 8 }, (_, i) => {
                        const p = pointAt(orbPts, orbProg - i * 0.035);
                        const k = 1 - i / 8;
                        return (
                          <circle
                            key={`ot-${i}`}
                            cx={p.x}
                            cy={p.y}
                            r={40 * k + 6}
                            fill={i % 2 === 0 ? accent : SPEAR_GOLD}
                            opacity={0.5 * k * orbOp}
                          />
                        );
                      })}
                    {orbOp > 0 && (
                      <g
                        transform={`translate(${head.x} ${head.y})`}
                        opacity={orbOp}
                      >
                        <circle r={70} fill={accent} opacity={0.3} />
                        <g transform={`rotate(${frame * 55})`}>
                          {Array.from({ length: 8 }, (_, i) => (
                            <line
                              key={`spk-${i}`}
                              x1={0}
                              y1={0}
                              x2={Math.cos((i / 8) * Math.PI * 2) * 62}
                              y2={Math.sin((i / 8) * Math.PI * 2) * 62}
                              stroke={i % 2 === 0 ? accent : SPEAR_GOLD}
                              strokeWidth={6}
                              strokeLinecap="round"
                            />
                          ))}
                        </g>
                        <circle
                          r={40}
                          fill={SPEAR_GOLD}
                          stroke={accent}
                          strokeWidth={8}
                        />
                        <circle r={16} fill={BONE} />
                      </g>
                    )}
                    {frame >= 5 && (
                      <g opacity={Math.max(0, 1 - (frame - 5) / 4)}>
                        {Array.from({ length: 18 }, (_, i) => {
                          const a = (i / 18) * Math.PI * 2;
                          const r1 = (frame - 4) * 60;
                          return (
                            <line
                              key={`hi-${i}`}
                              x1={540 + Math.cos(a) * r1}
                              y1={960 + Math.sin(a) * r1}
                              x2={540 + Math.cos(a) * (r1 + 120)}
                              y2={960 + Math.sin(a) * (r1 + 120)}
                              stroke={i % 2 === 0 ? accent : SPEAR_GOLD}
                              strokeWidth={5}
                              strokeLinecap="round"
                            />
                          );
                        })}
                        <circle
                          cx={540}
                          cy={960}
                          r={(frame - 4) * 90}
                          fill="none"
                          stroke={BONE}
                          strokeWidth={4}
                        />
                      </g>
                    )}
                  </g>
                );
              })()}

            {/* T4: card slam dust ring on landing */}
            {incType === 4 && frame >= 6 && (
              <g opacity={Math.max(0, 1 - (frame - 6) / 4)}>
                <circle
                  cx={540}
                  cy={cardVariant === 0 ? 960 : 1500}
                  r={(frame - 5) * 110}
                  fill="none"
                  stroke={SPEAR_GOLD}
                  strokeWidth={10}
                />
                <circle
                  cx={540}
                  cy={cardVariant === 0 ? 960 : 1500}
                  r={(frame - 5) * 110}
                  fill="none"
                  stroke={accent}
                  strokeWidth={26}
                  opacity={0.4}
                />
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* STROBE */}
      {cutStrobe > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: strobeColor,
            opacity: cutStrobe,
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const ShadowChaosControl: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg="#050507" overlap={OVERLAP_FRAMES} Scene={Scene} />
);
