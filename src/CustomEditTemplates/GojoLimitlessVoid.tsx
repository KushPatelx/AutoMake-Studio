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
import { EditProps, EditSceneProps, EditVideo } from "../editShared";
import { loadFont } from "@remotion/google-fonts/Montserrat";

const { fontFamily } = loadFont("normal", {
  weights: ["800"],
  subsets: ["latin"],
});

// ============================================================================
// GOJO LIMITLESS PALETTE: Unlimited Void, Lapse Blue, Reversal Red, Hollow Purple
// ============================================================================
const VOID_BLACK = "#030208";
const BLUE_LAPSE = "#00A8FF";
const BLUE_DEEP = "#0038FF";
const RED_REVERSAL = "#FF1744";
const RED_DEEP = "#990024";
const HOLLOW_PURPLE = "#A855F7";
const PURPLE_CORE = "#F0ABFC";
const PURPLE_DEEP = "#4C1D95";
const SIX_EYES_ICE = "#7DF9FF";
const WHITE = "#FFFFFF";

// Tuned for "Yala (Slowed)" phonk: smooth 10-frame overlap + heavy 4-beat drops
const OVERLAP_FRAMES = 10;
const DROP_EVERY = 4;
const SURPRISE_EVERY = 5; // triggers a 3D orbit + depth-layer shot every Nth cut

// 8 Gojo Cursed Technique Transitions + 3D Surprise Flip (8)
// 0: Hollow Purple Collision (Lapse Blue + Reversal Red merge -> Erasure Sphere)
// 1: Cursed Technique Lapse: Blue (Gravitational Singularity Pull)
// 2: Cursed Technique Reversal: Red (High-Pressure Repulsion Detonation)
// 3: Domain Expansion: Unlimited Void (Event Horizon Eclipse + Starlight)
// 4: 200% Hollow Purple Annihilation Beam (Diagonal Void Erasure)
// 5: Infinity / Mukagen Spatial Fold (3 Vertical Warping Pillars)
// 6: Six Eyes Crystalline Aperture (Rotating Hexagonal Iris Shutter)
// 7: Limitless Chromatic Whip-Warp (Curved Blue/Red Energy Swerve)
// 8: 3D Limitless Card Flip (Surprise 3D Orbit Shot only)
const ORDER = [0, 1, 2, 3, 4, 5, 6, 7];

const isSurprise = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const typeAt = (i: number, total: number): number =>
  isSurprise(i, total) ? 8 : ORDER[(Math.max(1, i) - 1) % ORDER.length];

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

type Pt = { x: number; y: number };

/**
 * Generates a jagged cursed-energy discharge bolt via midpoint displacement.
 */
const cursedBolt = (
  seed: string,
  a: Pt,
  b: Pt,
  rough: number,
  iters = 4,
): Pt[] => {
  let pts: Pt[] = [a, b];
  let disp = rough;

  for (let it = 0; it < iters; it++) {
    const next: Pt[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const off = (random(`${seed}-${it}-${i}`) - 0.5) * 2 * disp;
      next.push(
        {
          x: (p.x + q.x) / 2 - ((q.y - p.y) / len) * off,
          y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.56;
  }

  return pts;
};

const ptsStr = (pts: Pt[]): string =>
  pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/**
 * Multi-layer glowing cursed lightning stroke (outer aura + mid color + white core).
 */
const CursedLightning: React.FC<{
  pts: Pt[];
  outer: string;
  mid: string;
  w?: number;
  op?: number;
}> = ({ pts, outer, mid, w = 1, op = 1 }) => (
  <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={op}>
    <polyline
      points={ptsStr(pts)}
      stroke={outer}
      strokeWidth={30 * w}
      opacity={0.28}
    />
    <polyline
      points={ptsStr(pts)}
      stroke={mid}
      strokeWidth={10.5 * w}
      opacity={0.78}
    />
    <polyline points={ptsStr(pts)} stroke={WHITE} strokeWidth={3 * w} />
  </g>
);

/**
 * Glowing Cursed Technique Orb for Lapse Blue, Reversal Red, and Hollow Purple.
 */
const CursedOrb: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  core: string;
  mid: string;
  outer: string;
  op?: number;
  rot?: number;
  rays?: boolean;
}> = ({ id, x, y, r, core, mid, outer, op = 1, rot = 0, rays = false }) => {
  if (r <= 1 || op <= 0.01) return null;
  const gId = `gojo-orb-${id}`;
  const r25 = (r * 2.5).toFixed(1);
  const rNeg25 = (-r * 2.5).toFixed(1);
  const r14 = (r * 0.14).toFixed(1);
  const rNeg14 = (-r * 0.14).toFixed(1);

  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} opacity={op}>
      <defs>
        <radialGradient id={gId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={WHITE} stopOpacity="1" />
          <stop offset="30%" stopColor={core} stopOpacity="0.96" />
          <stop offset="60%" stopColor={mid} stopOpacity="0.62" />
          <stop offset="86%" stopColor={outer} stopOpacity="0.2" />
          <stop offset="100%" stopColor={outer} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={r * 2.1} fill={`url(#${gId})`} />
      <circle
        r={r * 1.12}
        fill="none"
        stroke={core}
        strokeWidth={Math.max(2, r * 0.065)}
        strokeDasharray={`${(r * 1.35).toFixed(1)} ${(r * 0.85).toFixed(1)}`}
        transform={`rotate(${rot.toFixed(1)})`}
        opacity={0.86}
      />
      <circle r={r * 0.42} fill={WHITE} opacity={0.96} />
      {rays && (
        <g transform={`rotate(${(rot * 0.7).toFixed(1)})`}>
          <polygon
            points={`${rNeg25},0 0,${rNeg14} ${r25},0 0,${r14}`}
            fill={WHITE}
            opacity={0.9}
          />
          <polygon
            points={`0,${rNeg25} ${r14},0 0,${r25} ${rNeg14},0`}
            fill={core}
            opacity={0.75}
          />
        </g>
      )}
    </g>
  );
};

/**
 * Builds a diagonal erasure ribbon path for the 200% Hollow Purple beam.
 */
const beamRibbonPath = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reach: number,
  halfW: number,
): string => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * halfW;
  const ny = (dx / len) * halfW;
  const ex = x0 + dx * reach;
  const ey = y0 + dy * reach;

  return `M ${(x0 + nx).toFixed(1)} ${(y0 + ny).toFixed(1)} L ${(ex + nx).toFixed(1)} ${(ey + ny).toFixed(1)} L ${(ex - nx).toFixed(1)} ${(ey - ny).toFixed(1)} L ${(x0 - nx).toFixed(1)} ${(y0 - ny).toFixed(1)} Z`;
};

/**
 * Builds a rotating crystalline hexagon path for the Six Eyes aperture transition.
 */
const hexPath = (cx: number, cy: number, r: number, rotDeg: number): string => {
  const rad = (rotDeg * Math.PI) / 180;
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = rad + (i * Math.PI) / 3;
    const cmd = i === 0 ? "M" : "L";
    return `${cmd} ${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  });
  return `${pts.join(" ")} Z`;
};

/**
 * Reads beat timing whether beatFrames is a numeric period or an array of beat frame indices.
 */
const beatClock = (g: number, beats: unknown) => {
  if (Array.isArray(beats)) {
    const list = beats as number[];
    let i = -1;
    while (i + 1 < list.length && list[i + 1] <= g) i++;
    const age = i < 0 ? 999 : g - list[i];
    const toNext = i + 1 < list.length ? list[i + 1] - g : 999;
    return {
      beatNo: Math.max(0, i),
      hitAge: Math.floor(age),
      toNext,
      nextNo: i + 1,
    };
  }
  const bf = Math.max(1, Number(beats) || 15);
  const beatNo = Math.floor(g / bf);
  return {
    beatNo,
    hitAge: Math.floor(g - beatNo * bf),
    toNext: (beatNo + 1) * bf - g,
    nextNo: beatNo + 1,
  };
};

// ============================================================================
// OCCASIONAL TWIN BLUE + RED ORBITING SPIRAL (EVERY 8 BEATS)
// ============================================================================
const ORBIT_EVERY = 8;
const ORBIT_LIFE = 24;

const TwinLimitlessOrbit: React.FC<{
  age: number;
  no: number;
  sceneIdx: number;
}> = ({ age, no, sceneIdx }) => {
  const dir = Math.floor(no / ORBIT_EVERY) % 2 === 0 ? 1 : -1;
  const p = clamp01(age / ORBIT_LIFE);
  const e = easeIO(p);
  const fade = 1 - clamp01((p - 0.65) / 0.35);

  const rx = 440 + Math.sin(p * Math.PI) * 75;
  const ry = 760 + Math.sin(p * Math.PI) * 90;
  const baseAng = e * Math.PI * 2.1 * dir;

  const orbPos = (offset: number, progress: number): Pt => {
    const a = easeIO(clamp01(progress)) * Math.PI * 2.1 * dir + offset;
    return {
      x: 540 + Math.cos(a) * rx,
      y: 960 + Math.sin(a) * ry,
    };
  };

  const blueHead = orbPos(0, p);
  const redHead = orbPos(Math.PI, p);

  const trailPts = (offset: number): string =>
    Array.from({ length: 14 }, (_, k) => {
      const q = clamp01(p - k * 0.02);
      const pt = orbPos(offset, q);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(" ");

  return (
    <g opacity={fade}>
      <polyline
        points={trailPts(0)}
        fill="none"
        stroke={BLUE_LAPSE}
        strokeWidth={20}
        strokeLinecap="round"
        opacity={0.45}
      />
      <polyline
        points={trailPts(0)}
        fill="none"
        stroke={WHITE}
        strokeWidth={4.5}
        strokeLinecap="round"
      />
      <polyline
        points={trailPts(Math.PI)}
        fill="none"
        stroke={RED_REVERSAL}
        strokeWidth={20}
        strokeLinecap="round"
        opacity={0.45}
      />
      <polyline
        points={trailPts(Math.PI)}
        fill="none"
        stroke={WHITE}
        strokeWidth={4.5}
        strokeLinecap="round"
      />

      <CursedOrb
        id={`orb-b-${sceneIdx}-${no}`}
        x={blueHead.x}
        y={blueHead.y}
        r={34}
        core={SIX_EYES_ICE}
        mid={BLUE_LAPSE}
        outer={BLUE_DEEP}
        rot={baseAng * 120}
      />
      <CursedOrb
        id={`orb-r-${sceneIdx}-${no}`}
        x={redHead.x}
        y={redHead.y}
        r={34}
        core="#FF9EB5"
        mid={RED_REVERSAL}
        outer={RED_DEEP}
        rot={-baseAng * 120}
      />
    </g>
  );
};

// ============================================================================
// MAIN GOJO SCENE COMPONENT (OPTIMIZED FOR ZERO-LAG 60FPS PREVIEW & RENDER)
// ============================================================================
const Scene: React.FC<EditSceneProps> = ({
  src,
  seg,
  index,
  total,
  totalFrames,
  beatFrames,
  brand,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const g = seg.start + frame;
  const duration = Math.max(1, seg.duration);
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const brandName = brand.name || "GOJO // LIMITLESS";

  // Slowed phonk beat envelopes (heavier decay tail for Yala Slowed sub-bass)
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.4);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7.8) : 0;
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  // ==========================================================================
  // 01. TRANSITION STATE & DYNAMIC CURSED-TECHNIQUE AURA THEME
  // ==========================================================================
  const surprise = isSurprise(index, total);
  const incType = isFirst ? -1 : typeAt(index, total);
  const nxtType = isLast ? -1 : typeAt(index + 1, total);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const e = easeIO(t);
  const bell = Math.sin(t * Math.PI);
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);
  const side = index % 2 === 0 ? 1 : -1;

  // Aura cycles across Hollow Purple, Lapse Blue, Reversal Red, and Unlimited Void
  const auraMode = incType >= 0 ? incType % 4 : index % 4;
  const isVoidCut = auraMode === 3 || isLast;
  const primaryGlow =
    auraMode === 0
      ? HOLLOW_PURPLE
      : auraMode === 1
        ? BLUE_LAPSE
        : auraMode === 2
          ? RED_REVERSAL
          : SIX_EYES_ICE;
  const deepGlow =
    auraMode === 0
      ? PURPLE_DEEP
      : auraMode === 1
        ? BLUE_DEEP
        : auraMode === 2
          ? RED_DEEP
          : BLUE_DEEP;
  const accent = brand.color || primaryGlow;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Hollow Purple Collision (Blue + Red spiral & collide at t = 0.42)
  const mergeP = easeIn(clamp01(t / 0.44));
  const blueOrbX = interpolate(mergeP, [0, 1], [110, 540], CLAMP);
  const redOrbX = interpolate(mergeP, [0, 1], [970, 540], CLAMP);
  const orbSpiralY = 960 + Math.sin(mergeP * Math.PI) * 145 * side;
  const purpleBurstP = clamp01((t - 0.42) / 0.58);
  const purpleMaskR = easeOut(purpleBurstP) * 1580;

  // Mode 1: Lapse Blue Singularity Pull
  const blueCx = 540 + side * 120;
  const blueCy = 920;
  const blueRevealR = t < 0.34 ? 0 : easeOut(clamp01((t - 0.34) / 0.66)) * 1600;

  // Mode 2: Reversal Red Explosive Repulsion
  const redRevealR = t < 0.3 ? 0 : easeOut(clamp01((t - 0.3) / 0.7)) * 1640;

  // Mode 3: Unlimited Void Event Horizon Eclipse
  const voidR = easeIO(t) * 1600;

  // Mode 4: 200% Hollow Purple Diagonal Annihilation Beam
  const beamReach = easeOut(clamp01(t * 2.15));
  const beamHalfW = 24 + easeIn(clamp01((t - 0.16) / 0.84)) * 1300;

  // Mode 6: Six Eyes Crystalline Hex Aperture
  const hexR = easeOut(t) * 1460;

  // All transitions use GPU-accelerated clipPath / transforms (zero expensive maskImage/blur)
  if (wipe && t < 0.999) {
    if (incType === 0) {
      clipPath = `circle(${purpleMaskR.toFixed(1)}px at 540px 960px)`;
      if (t < 0.42) opacity = 0;
      sc = 1 + (1 - easeOut(purpleBurstP)) * 0.24;
      bright = 1 + (1 - purpleBurstP) * 0.55;
    } else if (incType === 1) {
      clipPath = `circle(${blueRevealR.toFixed(1)}px at ${blueCx}px ${blueCy}px)`;
      if (t < 0.34) opacity = 0;
      rot = (1 - easeOut(t)) * -15 * side;
      sc = 1 + (1 - easeOut(t)) * 0.28;
    } else if (incType === 2) {
      clipPath = `circle(${redRevealR.toFixed(1)}px at 540px 960px)`;
      if (t < 0.3) opacity = 0;
      sc = 1.32 - easeOut(clamp01((t - 0.3) / 0.7)) * 0.32;
      bright = 1 + (1 - t) * 0.52;
    } else if (incType === 3) {
      clipPath = `circle(${voidR.toFixed(1)}px at 540px 960px)`;
      sc = 1 + (1 - e) * 0.16;
    } else if (incType === 4) {
      const x0 = side > 0 ? -80 : 1160;
      const x1 = side > 0 ? 1160 : -80;
      const d = beamRibbonPath(x0, 1780, x1, 140, beamReach, beamHalfW);
      clipPath = beamReach > 0.01 ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.18;
      rot = (1 - easeOut(t)) * 5 * side;
    } else if (incType === 5) {
      const w = 360;
      const d = [0, 1, 2]
        .map((k) => {
          const delay = Math.abs(k - 1) * 0.14;
          const p = easeIO(clamp01((t - delay) / (1 - delay)));
          const h = p * 1920;
          const y = k === 1 ? 960 - h / 2 : k === 0 ? 0 : 1920 - h;
          return p > 0.01
            ? `M ${k * w} ${y.toFixed(1)} h ${w + 2} v ${h.toFixed(1)} h ${-(w + 2)} Z`
            : "";
        })
        .join(" ")
        .trim();
      clipPath = d ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - e) * 0.12;
    } else if (incType === 6) {
      clipPath =
        hexR > 2
          ? `path("${hexPath(540, 960, hexR, (1 - t) * 42 * side)}")`
          : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.2;
    } else if (incType === 7) {
      tx = (1 - easeOut(t)) * 1080 * side;
      ty = -Math.sin((1 - t) * Math.PI) * 195;
      rot = (1 - easeOut(t)) * 12 * side;
    } else if (incType === 8) {
      flipY = (1 - easeOut(t)) * 84 * side;
      flipX = (1 - easeOut(t)) * 10 * side;
      tx = (1 - easeOut(t)) * 420 * side;
      opacity = smooth(clamp01(t * 2));
    }
  }

  // Outgoing reactive motion matched to the next cursed technique (zero full-scene blur)
  if (exit > 0) {
    if (nxtType === 1) {
      sc *= 1 - easeIn(exit) * 0.22;
      rot += easeIn(exit) * 10 * side;
    } else if (nxtType === 0 || nxtType === 2) {
      sc *= 1 + easeIn(exit) * 0.2;
      bright *= 1 + exit * 0.35;
    } else if (nxtType === 7) {
      tx -= easeIn(exit) * 620 * side;
      rot -= easeIn(exit) * 8 * side;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.28;
    }
  }

  // ==========================================================================
  // 02. SMOOTH AURA VELOCITY CURVE + NON-CROP CONTAIN FRAMING
  // ==========================================================================
  const look = isLast ? 0 : index % 6;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.22, 0.78, 1], [0, 0.45, 0.55, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 220, mass: 0.62 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 95 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 90 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -60 + Math.pow(exit, 2.4) * 65;
  const swerveR = enterArc * 3.6 * side - Math.pow(exit, 2.4) * 4.2 * side;
  const localBeat = beatNo - beatClock(seg.start, beatFrames).beatNo;

  let cs = 0.95 + drift * 0.05;
  let cx = 0;
  let cy = 0;
  if (look === 1) {
    cs = 1 - drift * 0.05;
  } else if (look === 2) {
    cs = Math.max(0, localBeat) % 2 === 0 ? 0.94 : 1;
  } else if (look === 3) {
    cs = 0.96;
    cx = -24 + drift * 48;
  } else if (look === 4) {
    cs = 0.96;
    cy = 28 - drift * 56;
  }

  // ==========================================================================
  // 03. STRONG YALA-SLOWED PHONK BASS RECOIL & DECOUPLED 2D VIBRATIONS
  // ==========================================================================
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`gj-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`gj-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`gj-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`gj-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency heavy bass thump (cosine peaks cleanly at hitAge === 0)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.4 : 2.9));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.18 : 1.48)) * thumpDecay;
  const thumpPow = isDrop ? 42 : 17;
  const thumpX = Math.cos(ang) * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.55 + 0.62) * thumpWave * thumpPow;

  // 2) Technique collision / blast impact tremor
  const transHitAge = !isFirst
    ? incType === 0
      ? frame - 4
      : incType === 1 || incType === 2
        ? frame - 3
        : frame
    : -1;
  const transVib =
    transHitAge >= 0 && transHitAge < 11 ? Math.exp(-transHitAge / 3.5) : 0;

  // 3) High-frequency decoupled 2D phonk vibration (X, Y, Rot out of phase)
  const vibDecay = Math.exp(-hitAge / (isDrop ? 7.2 : 3.6));
  const vibAmp = (isDrop ? 31 : 12.5) * vibDecay + transVib * 22;
  const vibWaveX =
    Math.cos(hitAge * 2.65) * 0.64 + Math.sin(hitAge * 4.35 + phX) * 0.36;
  const vibWaveY =
    Math.cos(hitAge * 3.05 + 0.7) * 0.64 + Math.sin(hitAge * 4.9 + phY) * 0.36;
  const vibWaveR =
    Math.cos(hitAge * 2.4) * 0.66 + Math.sin(hitAge * 4.05 + phR) * 0.34;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Smooth levitating Gojo aura float between bass hits
  const floatX = Math.sin(g * 0.08 + index * 1.3) * 5;
  const floatY = Math.cos(g * 0.07 + index * 1.7) * 5;
  const floatR = Math.sin(g * 0.06 + index) * 0.45;

  const jx = thumpX + vibX + floatX;
  const jy = thumpY + vibY + floatY;
  const jr =
    thumpWave * (isDrop ? 2.8 : 0.9) * beatDir +
    vibWaveR * ((isDrop ? 2.15 : 0.72) * vibDecay + transVib * 1.4) * beatDir +
    floatR;
  const vibSkew =
    (isDrop ? vibWaveR * vibDecay * 1.65 : vibWaveR * vibDecay * 0.45) *
      beatDir +
    transVib * 1.0 * side;

  const punch = kick * 0.052 + drop * 0.135 + transVib * 0.052 - build * 0.04;
  const camX = cx + jx + swerveX;
  const camY = cy + jy + swerveY;

  // 3D Orbital Camera Tilt on surprise shots
  const orbitRy = surprise ? (-17 + drift * 34) * side : 0;
  const orbitRx = surprise ? 9 - drift * 18 : 0;
  const activeScale = (surprise ? 0.88 + drift * 0.06 : cs) + punch;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${(jr + swerveR).toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = surprise
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.32).toFixed(1)}px, ${(-camY * 0.32).toFixed(1)}px) scale(1.36)`;

  // Gate chromatic split strictly to heavy drops & peak transition moments (saves GPU fills)
  const split = drop * 44 + (wipe ? bell * 26 : 0);

  // Punchier baked contrast replaces the redundant always-on grayscale overlay <Img>
  const grades = [
    "contrast(1.4) saturate(1.24)",
    "contrast(1.44) saturate(1.2)",
    "contrast(1.42) saturate(1.28)",
    "contrast(1.5) saturate(0.84)",
    "contrast(1.42) saturate(1.25)",
    "grayscale(0.68) contrast(1.54)",
  ];
  const grade = `${grades[look]} brightness(${(1 + kick * 0.06 + drop * 0.24 - build * 0.14).toFixed(2)})`;

  const photo = (filter: string, style: React.CSSProperties = {}) => (
    <Img
      src={src}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        filter,
        ...style,
      }}
    />
  );

  // ==========================================================================
  // 04. SIGNATURE GOJO CURSED TECHNIQUE BACKGROUND FX
  // ==========================================================================
  const strikeOn = isDrop && hitAge < 7;
  const strikes = strikeOn
    ? [0, 1].map((k) => {
        const s = `gj-st-${beatNo}-${k}`;
        const left = k === 0;
        const x0 = left
          ? 55 + random(`${s}-a`) * 240
          : 785 + random(`${s}-a`) * 240;
        const x1 = left ? random(`${s}-b`) * 210 : 870 + random(`${s}-b`) * 210;
        const main = cursedBolt(
          s,
          { x: x0, y: -40 },
          { x: x1, y: 1120 + random(`${s}-c`) * 720 },
          145,
          5,
        );
        const midPt = main[Math.floor(main.length * 0.55)];
        const fork = cursedBolt(
          `${s}-fk`,
          midPt,
          {
            x: midPt.x + (left ? -1 : 1) * (120 + random(`${s}-fx`) * 160),
            y: midPt.y + 180 + random(`${s}-fy`) * 180,
          },
          55,
          3,
        );
        return { main, fork };
      })
    : [];

  // One-way expanding Hollow / Infinity shockwave ring
  const waveAge =
    !isFirst && (incType === 0 || incType === 2) && frame >= 3 && frame < 18
      ? frame - 3
      : isDrop
        ? hitAge
        : -1;
  const waveOn = waveAge >= 0 && waveAge < 15;
  const waveT = waveOn ? waveAge / 15 : 0;
  const waveEase = easeOut(clamp01(waveT));

  // Occasional Twin Blue + Red Orbiting Spiral (every 8 beats)
  let orbitAge = -1;
  let orbitNo = 0;
  for (let a = 0; a < ORBIT_LIFE && g - a >= 0; a++) {
    const c = beatClock(g - a, beatFrames);
    if (c.hitAge === 0 && c.beatNo % ORBIT_EVERY === 2) {
      orbitAge = a;
      orbitNo = c.beatNo;
      break;
    }
  }

  // Unlimited Void Starlight Streaks (Domain Expansion cuts & finale)
  const voidStars = isVoidCut
    ? Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2 + random(`vs-a-${i}`) * 0.14;
        const speed = 22 + (i % 5) * 11 + drop * 28;
        const dist = 360 + ((g * speed + random(`vs-d-${i}`) * 950) % 980);
        const len = 60 + (i % 4) * 45 + drop * 90;
        return {
          x1: 540 + Math.cos(a) * dist,
          y1: 960 + Math.sin(a) * dist * 1.25,
          x2: 540 + Math.cos(a) * (dist + len),
          y2: 960 + Math.sin(a) * (dist + len) * 1.25,
          col: i % 3 === 0 ? WHITE : i % 3 === 1 ? SIX_EYES_ICE : PURPLE_CORE,
          w: 1.6 + (i % 3) * 1.1,
        };
      })
    : [];

  // 22 Border-Biased Rising Cursed Energy Embers
  const embers = Array.from({ length: 22 }, (_, i) => {
    const seed = i * 89 + index * 41;
    const isLeft = i % 2 === 0;
    const speed = 6.5 + (i % 6) * 3 + drop * 11;
    const y = 2000 - ((g * speed + random(`gj-ey-${seed}`) * 2100) % 2140);
    const x =
      (isLeft
        ? 14 + random(`gj-ex-${seed}`) * 190
        : 876 + random(`gj-ex-${seed}`) * 190) +
      Math.sin(g * 0.06 + i * 1.5) * 32;
    const r = 2 + (i % 4) * 1.3;
    const col =
      i % 4 === 0
        ? WHITE
        : i % 3 === 0
          ? primaryGlow
          : i % 2 === 0
            ? BLUE_LAPSE
            : RED_REVERSAL;
    return { x, y, r, col, tail: speed * 2.4 };
  });

  // Six Eyes Anamorphic Flare opacity on drops & major technique transitions
  const flareOpacity = Math.min(
    0.88,
    drop * 0.82 +
      (wipe && (incType === 0 || incType === 2 || incType === 4)
        ? bell * 0.78
        : 0),
  );

  // Stabilize bolt jitter to 15fps sakuga cadence during transitions
  const boltTick = Math.floor(frame / 2);
  const outerTransform = `perspective(1800px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: outerTransform,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
        }}
      >
        <AbsoluteFill
          style={{ backgroundColor: VOID_BLACK, overflow: "hidden" }}
        >
          {/* HERO + QUARTER-RES BLURRED BACKDROP (16x FASTER) + 3D DEPTH STACK */}
          <AbsoluteFill>
            <AbsoluteFill style={{ transform: bgTransform }}>
              <div
                style={{
                  width: 270,
                  height: 480,
                  transform: "scale(4)",
                  transformOrigin: "0 0",
                }}
              >
                {photo("blur(7px) brightness(0.44) saturate(1.28)", {
                  objectFit: "cover",
                })}
              </div>
            </AbsoluteFill>

            <AbsoluteFill
              style={{ transform: camTransform, transformOrigin: "50% 50%" }}
            >
              {/* 3D Stacked Depth Layers behind hero on surprise orbit shots */}
              {surprise &&
                [2, 1].map((k) => (
                  <AbsoluteFill
                    key={`depth-${k}`}
                    style={{
                      transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                      opacity: 0.54 - k * 0.12,
                      pointerEvents: "none",
                    }}
                  >
                    {photo("brightness(0.42) saturate(1.6)")}
                  </AbsoluteFill>
                ))}

              {photo(grade)}

              {/* Crisp Single Drop Zoom-Echo (3x faster than triple smear stack) */}
              {isDrop && hitAge < 7 && (
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: drop * 0.36,
                    transform: `scale(${(1.04 + hitAge * 0.018).toFixed(3)})`,
                    transformOrigin: "50% 44%",
                  }}
                >
                  {photo("contrast(1.38) brightness(0.86)")}
                </AbsoluteFill>
              )}

              {/* Signature Gojo Lapse Blue (-X) & Reversal Red (+X) Chromatic Split */}
              {split > 10 && (
                <>
                  <AbsoluteFill
                    style={{
                      mixBlendMode: "screen",
                      opacity: Math.min(0.4, split * 0.0085),
                      transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.12).toFixed(1)}px)`,
                    }}
                  >
                    {photo(
                      "grayscale(1) sepia(1) saturate(6) hue-rotate(175deg) brightness(0.75)",
                    )}
                  </AbsoluteFill>
                  <AbsoluteFill
                    style={{
                      mixBlendMode: "screen",
                      opacity: Math.min(0.38, split * 0.008),
                      transform: `translate(${split.toFixed(1)}px, ${(-split * 0.12).toFixed(1)}px)`,
                    }}
                  >
                    {photo(
                      "grayscale(1) sepia(1) saturate(6) hue-rotate(-52deg) brightness(0.75)",
                    )}
                  </AbsoluteFill>
                </>
              )}
            </AbsoluteFill>
          </AbsoluteFill>

          {/* Limitless Cursed Energy Atmosphere */}
          <AbsoluteFill
            style={{
              background: isVoidCut
                ? `radial-gradient(ellipse at 50% 44%, transparent 32%, ${PURPLE_DEEP}44 74%, ${BLUE_DEEP}55 100%)`
                : `linear-gradient(135deg, ${BLUE_LAPSE}3c 0%, transparent 36%, transparent 64%, ${auraMode === 2 ? RED_REVERSAL : HOLLOW_PURPLE}44 100%)`,
              mixBlendMode: "screen",
              opacity: 0.34 + kick * 0.24 + drop * 0.26,
              pointerEvents: "none",
            }}
          />

          {/* Deep Unlimited Void Vignette */}
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(ellipse at 50% 44%, transparent 50%, rgba(3,2,8,0.44) 80%, rgba(1,0,5,0.88) 100%)",
              pointerEvents: "none",
            }}
          />

          {/* SVG FX: UNLIMITED VOID, ORBITING BLUE/RED, 3D Z-PARTICLES, LIGHTNING & EMBERS */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. DOMAIN EXPANSION: UNLIMITED VOID STARLIGHT & EVENT HORIZON HALO */}
              {isVoidCut && (
                <g>
                  <g opacity={0.44 + kick * 0.32 + drop * 0.24}>
                    {voidStars.map((st, i) => (
                      <line
                        key={`vs-${i}`}
                        x1={st.x1.toFixed(1)}
                        y1={st.y1.toFixed(1)}
                        x2={st.x2.toFixed(1)}
                        y2={st.y2.toFixed(1)}
                        stroke={st.col}
                        strokeWidth={st.w}
                        strokeLinecap="round"
                      />
                    ))}
                  </g>

                  <g
                    transform={`translate(540, 960) rotate(${(g * 0.45 * side).toFixed(1)})`}
                    opacity={0.38 + kick * 0.28 + drop * 0.32}
                  >
                    <circle
                      r={470 + kick * 16 + drop * 30}
                      fill="none"
                      stroke={BLUE_LAPSE}
                      strokeWidth={18 + drop * 12}
                      opacity={0.28}
                    />
                    <circle
                      r={470 + kick * 16 + drop * 30}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={3.2 + drop * 2.5}
                      strokeDasharray="340 90 140 110"
                    />
                    <circle
                      r={442 + kick * 12}
                      fill="none"
                      stroke={PURPLE_CORE}
                      strokeWidth={2}
                      strokeDasharray="120 180"
                      strokeDashoffset={-g * 6 * side}
                      opacity={0.75}
                    />
                  </g>
                </g>
              )}

              {/* 2. OCCASIONAL TWIN BLUE + RED ORBITING SPIRAL */}
              {!isLast && orbitAge >= 0 && (
                <TwinLimitlessOrbit
                  age={orbitAge}
                  no={orbitNo}
                  sceneIdx={index}
                />
              )}

              {/* 2B. 3D Z-SPACE PARTICLES FLYING TOWARD THE LENS (SURPRISE & VOID SHOTS) */}
              {(surprise || isVoidCut) &&
                Array.from({ length: surprise ? 22 : 14 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`gj-zp-${i}`) +
                      g * (0.0065 + random(`gj-zs-${i}`) * 0.0065)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`gj-za-${i}`) * Math.PI * 2 + g * 0.004;
                  const rad = (185 + random(`gj-zr-${i}`) * 265) * persp;
                  const r = (2 + random(`gj-zw-${i}`) * 2.5) * persp;
                  const op = Math.min(1, Math.sin((1 - z) * Math.PI) * 0.95);
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 3 === 0
                      ? WHITE
                      : i % 2 === 0
                        ? primaryGlow
                        : SIX_EYES_ICE;
                  return (
                    <g key={`z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.6).toFixed(1)}
                        fill={primaryGlow}
                        opacity={0.25}
                      />
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={r.toFixed(1)}
                        fill={col}
                      />
                    </g>
                  );
                })}

              {/* 3. ONE-WAY INFINITY / HOLLOW SHOCKWAVE RING */}
              {waveOn && (
                <g transform="translate(540, 960)" opacity={1 - waveT}>
                  <circle
                    r={165 + waveEase * 760}
                    fill="none"
                    stroke={deepGlow}
                    strokeWidth={36 * (1 - waveEase * 0.6)}
                    opacity={0.45}
                  />
                  <circle
                    r={165 + waveEase * 760}
                    fill="none"
                    stroke={primaryGlow}
                    strokeWidth={10 * (1 - waveEase * 0.5)}
                    opacity={0.92}
                  />
                  <circle
                    r={148 + waveEase * 725}
                    fill="none"
                    stroke={WHITE}
                    strokeWidth={3}
                    strokeDasharray="185 85"
                    strokeDashoffset={-g * 12 * side}
                  />
                </g>
              )}

              {/* 4. FLANK CURSED ENERGY LIGHTNING ON DROPS */}
              {strikes.map((s, i) => (
                <g key={i} opacity={Math.exp(-hitAge / 5)}>
                  <CursedLightning
                    pts={s.main}
                    outer={deepGlow}
                    mid={primaryGlow}
                    w={0.95}
                  />
                  <CursedLightning
                    pts={s.fork}
                    outer={deepGlow}
                    mid={primaryGlow}
                    w={0.45}
                  />
                </g>
              ))}

              {/* 5. BORDER-BIASED RISING CURSED ENERGY EMBERS */}
              {embers.map((m, i) => (
                <line
                  key={i}
                  x1={m.x}
                  y1={m.y}
                  x2={m.x}
                  y2={m.y + m.tail}
                  stroke={m.col}
                  strokeWidth={m.r}
                  strokeLinecap="round"
                  opacity={0.78}
                />
              ))}
            </svg>
          </AbsoluteFill>

          {/* Six Eyes Horizontal Anamorphic Cursed Flare (Pure Gradient, Zero Box-Shadow Lag) */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 906 + Math.sin(g * 0.1) * 16,
                height: 56,
                background: `linear-gradient(180deg, transparent 0%, ${primaryGlow}55 34%, ${WHITE} 50%, ${primaryGlow}55 66%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.35 + drop * 0.75 + (wipe ? bell * 0.45 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* 3D Specular Light Sweep across orbiting surprise shots */}
          {surprise && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 38%, ${primaryGlow}55 48%, ${WHITE}66 50%, ${SIX_EYES_ICE}55 53%, transparent 64%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: 0.58,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Impact Radial Speed Lines on Bass Drops */}
          {drop > 0.22 && (
            <svg
              width="1080"
              height="1920"
              style={{
                position: "absolute",
                opacity: drop,
                mixBlendMode: "screen",
                pointerEvents: "none",
              }}
            >
              {Array.from({ length: 22 }, (_, i) => {
                const a = random(`gj-sp-${beatNo}-${i}`) * Math.PI * 2;
                const r0 =
                  520 + random(`gj-spr-${beatNo}-${i}`) * 240 + hitAge * 45;
                const pts = `${(540 + Math.cos(a) * r0).toFixed(1)},${(960 + Math.sin(a) * r0).toFixed(1)} ${(540 + Math.cos(a - 0.012) * 1400).toFixed(1)},${(960 + Math.sin(a - 0.012) * 1400).toFixed(1)} ${(540 + Math.cos(a + 0.012) * 1400).toFixed(1)},${(960 + Math.sin(a + 0.012) * 1400).toFixed(1)}`;
                return (
                  <polygon
                    key={i}
                    points={pts}
                    fill={
                      i % 4 === 0
                        ? SIX_EYES_ICE
                        : i % 2 === 0
                          ? primaryGlow
                          : WHITE
                    }
                  />
                );
              })}
            </svg>
          )}

          {/* Drop Strobe Flash */}
          <AbsoluteFill
            style={{
              background: primaryGlow,
              mixBlendMode: "overlay",
              opacity:
                isDrop && hitAge < 3 ? 0.58 - hitAge * 0.18 : kick * 0.09,
              pointerEvents: "none",
            }}
          />

          {/* Cursed Energy Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `3px solid ${isDrop ? WHITE : primaryGlow}`,
              opacity: 0.32 + kick * 0.3 + drop * 0.36,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          SAFE-ZONE CLEAN WATERMARK (INFINITY / HOLLOW CREST) + PROGRESS BAR
      ==================================================================== */}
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
            padding: "10px 24px",
            backgroundColor: "rgba(3, 2, 8, 0.88)",
            borderLeft: `5px solid ${BLUE_LAPSE}`,
            borderRight: `3px solid ${HOLLOW_PURPLE}`,
          }}
        >
          <svg width="28" height="22" viewBox="0 0 28 22">
            <circle
              cx="9.5"
              cy="11"
              r="6.5"
              fill="none"
              stroke={BLUE_LAPSE}
              strokeWidth="2.4"
            />
            <circle
              cx="18.5"
              cy="11"
              r="6.5"
              fill="none"
              stroke={RED_REVERSAL}
              strokeWidth="2.4"
            />
            <circle cx="14" cy="11" r="3.4" fill={PURPLE_CORE} />
            <circle cx="14" cy="11" r="1.5" fill={WHITE} />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: WHITE,
              textTransform: "uppercase",
              lineHeight: 1,
            }}
          >
            {brandName}
          </span>
        </div>

        <div style={{ position: "absolute", bottom: 6, left: 16, right: 16 }}>
          <ProgressBar
            progress={(g / Math.max(1, totalFrames)) * 100}
            accent={accent}
            height={6}
          />
        </div>
      </AbsoluteFill>

      {/* ====================================================================
          UNCLIPPED GOJO CURSED TECHNIQUE TRANSITION OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: t > 0.84 ? (1 - t) / 0.16 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: HOLLOW PURPLE — BLUE & RED ORBS CONVERGE & DETONATE */}
            {incType === 0 && (
              <g>
                {t < 0.52 && (
                  <>
                    <CursedOrb
                      id={`hp-b-${index}`}
                      x={blueOrbX}
                      y={orbSpiralY}
                      r={72 * (1 - mergeP * 0.25)}
                      core={SIX_EYES_ICE}
                      mid={BLUE_LAPSE}
                      outer={BLUE_DEEP}
                      op={t < 0.44 ? 1 : (0.52 - t) / 0.08}
                      rot={t * 420}
                    />
                    <CursedOrb
                      id={`hp-r-${index}`}
                      x={redOrbX}
                      y={1920 - orbSpiralY}
                      r={72 * (1 - mergeP * 0.25)}
                      core="#FF9EB5"
                      mid={RED_REVERSAL}
                      outer={RED_DEEP}
                      op={t < 0.44 ? 1 : (0.52 - t) / 0.08}
                      rot={-t * 420}
                    />
                  </>
                )}

                {t >= 0.4 && (
                  <g opacity={1 - easeIn(purpleBurstP) * 0.45}>
                    <circle
                      cx={540}
                      cy={960}
                      r={purpleMaskR}
                      fill="none"
                      stroke={PURPLE_DEEP}
                      strokeWidth={70 * (1 - purpleBurstP * 0.5)}
                      opacity={0.55}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={purpleMaskR}
                      fill="none"
                      stroke={HOLLOW_PURPLE}
                      strokeWidth={22 * (1 - purpleBurstP * 0.4)}
                      opacity={0.95}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={purpleMaskR}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={6}
                    />

                    {purpleBurstP < 0.55 && (
                      <CursedOrb
                        id={`hp-p-${index}`}
                        x={540}
                        y={960}
                        r={125 + purpleBurstP * 240}
                        core={PURPLE_CORE}
                        mid={HOLLOW_PURPLE}
                        outer={PURPLE_DEEP}
                        op={1 - purpleBurstP / 0.55}
                        rot={t * 540}
                        rays
                      />
                    )}

                    {[0, 1, 2, 3].map((k) => {
                      const a = (k / 4) * Math.PI * 2 + index * 0.6;
                      const r1 = Math.max(40, purpleMaskR * 0.55);
                      const r2 = purpleMaskR * 1.12;
                      return (
                        <CursedLightning
                          key={k}
                          pts={cursedBolt(
                            `hp-lt-${index}-${k}-${boltTick}`,
                            {
                              x: 540 + Math.cos(a) * r1,
                              y: 960 + Math.sin(a) * r1,
                            },
                            {
                              x: 540 + Math.cos(a) * r2,
                              y: 960 + Math.sin(a) * r2,
                            },
                            65,
                            3,
                          )}
                          outer={PURPLE_DEEP}
                          mid={HOLLOW_PURPLE}
                          w={0.85}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* MODE 1: CURSED TECHNIQUE LAPSE: BLUE (GRAVITATIONAL SINGULARITY) */}
            {incType === 1 && (
              <g>
                {t < 0.65 &&
                  Array.from({ length: 14 }, (_, k) => {
                    const a = (k / 14) * Math.PI * 2 + t * 2.4 * side;
                    const pull = 1 - easeIn(clamp01(t / 0.65));
                    const r1 = 110 + pull * 620;
                    const r2 = r1 + 180;
                    return (
                      <line
                        key={k}
                        x1={blueCx + Math.cos(a) * r1}
                        y1={blueCy + Math.sin(a) * r1}
                        x2={blueCx + Math.cos(a) * r2}
                        y2={blueCy + Math.sin(a) * r2}
                        stroke={k % 2 === 0 ? BLUE_LAPSE : SIX_EYES_ICE}
                        strokeWidth={4 + (k % 3) * 2}
                        strokeLinecap="round"
                        opacity={1 - t / 0.65}
                      />
                    );
                  })}

                <CursedOrb
                  id={`blue-tr-${index}`}
                  x={blueCx}
                  y={blueCy}
                  r={
                    t < 0.34
                      ? 42 + (t / 0.34) * 95
                      : 137 * (1 - (t - 0.34) / 0.66)
                  }
                  core={SIX_EYES_ICE}
                  mid={BLUE_LAPSE}
                  outer={BLUE_DEEP}
                  op={t < 0.34 ? 1 : clamp01((0.86 - t) / 0.52)}
                  rot={t * 640 * side}
                  rays
                />

                {blueRevealR > 5 && (
                  <g opacity={bell}>
                    <circle
                      cx={blueCx}
                      cy={blueCy}
                      r={blueRevealR}
                      fill="none"
                      stroke={BLUE_DEEP}
                      strokeWidth={44}
                      opacity={0.45}
                    />
                    <circle
                      cx={blueCx}
                      cy={blueCy}
                      r={blueRevealR}
                      fill="none"
                      stroke={BLUE_LAPSE}
                      strokeWidth={14}
                    />
                    <circle
                      cx={blueCx}
                      cy={blueCy}
                      r={blueRevealR}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={4}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: CURSED TECHNIQUE REVERSAL: RED (REPULSION DETONATION) */}
            {incType === 2 && (
              <g>
                <CursedOrb
                  id={`red-tr-${index}`}
                  x={540}
                  y={960}
                  r={
                    t < 0.3
                      ? 115 - (t / 0.3) * 78
                      : 37 + ((t - 0.3) / 0.7) * 210
                  }
                  core="#FFB3C1"
                  mid={RED_REVERSAL}
                  outer={RED_DEEP}
                  op={t < 0.3 ? 1 : clamp01((0.76 - t) / 0.46)}
                  rot={-t * 480}
                  rays
                />

                {redRevealR > 5 && (
                  <g opacity={1 - easeIn(t) * 0.45}>
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR}
                      fill="none"
                      stroke={RED_DEEP}
                      strokeWidth={54 * (1 - t * 0.5)}
                      opacity={0.5}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR}
                      fill="none"
                      stroke={RED_REVERSAL}
                      strokeWidth={18 * (1 - t * 0.4)}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={5}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR * 0.84}
                      fill="none"
                      stroke={RED_REVERSAL}
                      strokeWidth={8}
                      strokeDasharray="160 80"
                      opacity={0.85}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: DOMAIN EXPANSION: UNLIMITED VOID ECLIPSE HORIZON */}
            {incType === 3 && (
              <g opacity={bell * 1.15}>
                <circle
                  cx={540}
                  cy={960}
                  r={voidR}
                  fill="none"
                  stroke={BLUE_LAPSE}
                  strokeWidth={50}
                  opacity={0.38}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={voidR}
                  fill="none"
                  stroke={SIX_EYES_ICE}
                  strokeWidth={16}
                  opacity={0.85}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={voidR}
                  fill="none"
                  stroke={WHITE}
                  strokeWidth={5}
                />
                {Array.from({ length: 20 }, (_, k) => {
                  const a = (k / 20) * Math.PI * 2 + index * 0.3;
                  const r1 = Math.max(40, voidR - 30);
                  const r2 = voidR + 240 + (k % 3) * 110;
                  return (
                    <line
                      key={k}
                      x1={540 + Math.cos(a) * r1}
                      y1={960 + Math.sin(a) * r1}
                      x2={540 + Math.cos(a) * r2}
                      y2={960 + Math.sin(a) * r2}
                      stroke={k % 2 === 0 ? WHITE : SIX_EYES_ICE}
                      strokeWidth={2.5 + (k % 3) * 1.5}
                      strokeLinecap="round"
                      opacity={0.82}
                    />
                  );
                })}
              </g>
            )}

            {/* MODE 4: 200% HOLLOW PURPLE DIAGONAL ANNIHILATION BEAM */}
            {incType === 4 && (
              <g>
                {(() => {
                  const x0 = side > 0 ? -80 : 1160;
                  const x1 = side > 0 ? 1160 : -80;
                  const ex = x0 + (x1 - x0) * beamReach;
                  const ey = 1780 + (140 - 1780) * beamReach;
                  const d = beamRibbonPath(
                    x0,
                    1780,
                    x1,
                    140,
                    beamReach,
                    beamHalfW,
                  );
                  return (
                    <g opacity={bell * 1.1}>
                      <path
                        d={d}
                        fill="none"
                        stroke={PURPLE_DEEP}
                        strokeWidth={50}
                        opacity={0.45}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={HOLLOW_PURPLE}
                        strokeWidth={16}
                      />
                      <path d={d} fill="none" stroke={WHITE} strokeWidth={4} />
                      {t < 0.7 && (
                        <CursedLightning
                          pts={cursedBolt(
                            `hp-beam-${index}-${boltTick}`,
                            { x: x0, y: 1780 },
                            { x: ex, y: ey },
                            75,
                            4,
                          )}
                          outer={PURPLE_DEEP}
                          mid={PURPLE_CORE}
                          w={1.4}
                          op={1 - t / 0.7}
                        />
                      )}
                    </g>
                  );
                })()}
              </g>
            )}

            {/* MODE 5: INFINITY SPATIAL FOLD SEAMS */}
            {incType === 5 &&
              [1, 2].map((i) => (
                <g key={i} opacity={bell}>
                  <line
                    x1={i * 360}
                    y1={0}
                    x2={i * 360}
                    y2={1920}
                    stroke={BLUE_LAPSE}
                    strokeWidth={22}
                    opacity={0.45}
                  />
                  <line
                    x1={i * 360}
                    y1={0}
                    x2={i * 360}
                    y2={1920}
                    stroke={SIX_EYES_ICE}
                    strokeWidth={6}
                  />
                  <line
                    x1={i * 360}
                    y1={0}
                    x2={i * 360}
                    y2={1920}
                    stroke={WHITE}
                    strokeWidth={2}
                  />
                </g>
              ))}

            {/* MODE 6: SIX EYES CRYSTALLINE HEX SHUTTER RIM */}
            {incType === 6 && hexR > 2 && (
              <g opacity={bell}>
                <path
                  d={hexPath(540, 960, hexR, (1 - t) * 42 * side)}
                  fill="none"
                  stroke={BLUE_LAPSE}
                  strokeWidth={32}
                  opacity={0.42}
                />
                <path
                  d={hexPath(540, 960, hexR, (1 - t) * 42 * side)}
                  fill="none"
                  stroke={SIX_EYES_ICE}
                  strokeWidth={10}
                />
                <path
                  d={hexPath(540, 960, hexR, (1 - t) * 42 * side)}
                  fill="none"
                  stroke={WHITE}
                  strokeWidth={3}
                />
              </g>
            )}

            {/* MODE 7: LIMITLESS DUAL BLUE + RED WHIP-WARP ARCS */}
            {incType === 7 && (
              <g fill="none" strokeLinecap="round" opacity={bell}>
                <path
                  d={
                    side > 0
                      ? "M -120 1440 Q 540 540 1200 700"
                      : "M 1200 1440 Q 540 540 -120 700"
                  }
                  stroke={BLUE_LAPSE}
                  strokeWidth={30}
                  opacity={0.62}
                  strokeDasharray="620 1800"
                  strokeDashoffset={1800 - e * 2400}
                />
                <path
                  d={
                    side > 0
                      ? "M -120 1560 Q 540 660 1200 820"
                      : "M 1200 1560 Q 540 660 -120 820"
                  }
                  stroke={RED_REVERSAL}
                  strokeWidth={22}
                  opacity={0.68}
                  strokeDasharray="540 1800"
                  strokeDashoffset={1860 - e * 2400}
                />
                <path
                  d={
                    side > 0
                      ? "M -120 1440 Q 540 540 1200 700"
                      : "M 1200 1440 Q 540 540 -120 700"
                  }
                  stroke={WHITE}
                  strokeWidth={5}
                  strokeDasharray="460 1800"
                  strokeDashoffset={1800 - e * 2400}
                />
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* Brief Cursed Technique Ignition Flash (Hollow Purple / Red / Void) */}
      {!isFirst &&
        ((incType === 0 && frame >= 4 && frame < 9) ||
          (incType === 2 && frame >= 3 && frame < 8) ||
          (incType === 3 && frame < 5)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 0
                  ? PURPLE_CORE
                  : incType === 2
                    ? RED_REVERSAL
                    : SIX_EYES_ICE,
              mixBlendMode: "screen",
              opacity:
                0.42 *
                (1 - (frame - (incType === 0 ? 4 : incType === 2 ? 3 : 0)) / 5),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const GojoLimitlessVoid: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={VOID_BLACK}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);
