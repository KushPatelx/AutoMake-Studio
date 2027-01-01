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
// TUNE THESE TO YOUR TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat hits as a heavy weighted gravity drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // stoic downward recoil & subwoofer vibration (0.7 calmer, 1.25 harder)
const AURA = 1; // Namekian / Shenron ki aura, debris rim & flare intensity
const SURPRISE_EVERY = 5; // triggers a 3D orbital monolith depth shot every Nth cut

// ============================================================================
// DUAL-FORM PALETTE: Namekian Sage <-> Orange Piccolo (Shenron Awakening)
// ============================================================================
const OBSIDIAN = "#020503";
const NAMEK_EMERALD = "#10E872";
const EMERALD_DEEP = "#054A25";
const DEMON_PURPLE = "#7E22CE";
const PURPLE_DEEP = "#2E0754";
const CAPE_WHITE = "#F4F7F5";

const SHENRON_ORANGE = "#FF6B00";
const ORANGE_DEEP = "#7C2200";
const DRAGON_GOLD = "#FFD026";
const CRIMSON_GLINT = "#FF1A3C";
const WHITE = "#FFFFFF";

// 12-frame overlap gives Hellzone convergence, Makankosappo drill & 3D slabs commanding weight
const OVERLAP_FRAMES = 12;

// 8 Distinct Entry Directions so consecutive cuts always enter from fresh angles
const ENTRY_DIRS: Array<{ x: number; y: number }> = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0.78, y: 0.78 },
  { x: -0.78, y: -0.78 },
  { x: 0, y: 1 },
  { x: 0.78, y: -0.78 },
  { x: -0.78, y: 0.78 },
];

// Dual-Form Style Presets
const SAGE_FORM = {
  main: NAMEK_EMERALD,
  secondary: DEMON_PURPLE,
  deep: EMERALD_DEEP,
  hot: CAPE_WHITE,
  grade: "contrast(1.38) saturate(1.16)",
};

const ORANGE_FORM = {
  main: SHENRON_ORANGE,
  secondary: DRAGON_GOLD,
  deep: ORANGE_DEEP,
  hot: DRAGON_GOLD,
  grade: "contrast(1.42) saturate(1.26)",
};

// 8 Signature Piccolo Transitions + Mode 8 (3D Orbital Monolith Depth Shot):
// 0: Hellzone Grenade Convergence (8 perimeter ki orbs lock -> converge -> detonate)
// 1: Weighted Cape Sweep & Gravity Slam (White-purple fabric sweep -> heavy downward slam)
// 2: Makankosappo (Special Beam Cannon) Corkscrew Pierce (Golden laser + rotating purple/gold helix)
// 3: Namekian Regeneration Cellular Stitch (7 organic emerald cells rapidly knit together)
// 4: Orange Piccolo Awakening Eruption (Vertical Shenron dragon-ki pillar -> jagged flame ring)
// 5: 3D Monolith Slab Lift & Flip Slam (Heavy stone-tablet lift, flip with ghost slabs & slam)
// 6: Telekinetic Directional Whip-Rush (Heavy high-G glide from entryDir + ki wake)
// 7: 3-Pillar Namekian Monolith Shutter (Alternating vertical/horizontal stone-ki columns)
// 8: 3D Orbital Depth Shot (Surprise 3D monolith turn + orbiting depth stack + Z-rocks)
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
 * Reads beat timing whether beatFrames is a numeric period or an array of beat frames.
 */
const beatClock = (frameNo: number, beats: unknown) => {
  const g = Math.max(0, frameNo - BEAT_OFFSET);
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

/**
 * Generates jagged Demon Clan / Shenron lightning bolts via midpoint displacement.
 */
const demonBolt = (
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
 * Multi-layer Demon Clan / Dragon lightning bolt (outer glow + mid hue + white core).
 */
const DemonLightning: React.FC<{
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
      strokeWidth={28 * w}
      opacity={0.32}
    />
    <polyline
      points={ptsStr(pts)}
      stroke={mid}
      strokeWidth={10 * w}
      opacity={0.86}
    />
    <polyline points={ptsStr(pts)} stroke={WHITE} strokeWidth={2.8 * w} />
  </g>
);

/**
 * Glowing Ki Orb used for Hellzone Grenade convergence (Mode 0).
 */
const HellzoneOrb: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  core: string;
  mid: string;
  outer: string;
  op?: number;
}> = ({ id, x, y, r, core, mid, outer, op = 1 }) => {
  if (r <= 1 || op <= 0.01) return null;
  const gId = `hz-orb-${id}`;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} opacity={op}>
      <defs>
        <radialGradient id={gId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={WHITE} stopOpacity="1" />
          <stop offset="32%" stopColor={core} stopOpacity="0.96" />
          <stop offset="65%" stopColor={mid} stopOpacity="0.65" />
          <stop offset="100%" stopColor={outer} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={r * 2.15} fill={`url(#${gId})`} />
      <circle r={r * 0.44} fill={WHITE} />
    </g>
  );
};

/**
 * Builds a diagonal energy slice ribbon path for Makankosappo (Mode 2).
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
 * Generates tight rotating helical corkscrew coil points around Makankosappo core.
 */
const corkscrewPts = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reach: number,
  phase: number,
  coilAmp: number,
): string => {
  const steps = 40;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  return Array.from({ length: steps + 1 }, (_, i) => {
    const k = (i / steps) * reach;
    const taper = Math.sin(clamp01(i / steps) * Math.PI * 0.92 + 0.08);
    const wave = Math.sin(k * Math.PI * 10 - phase) * coilAmp * taper;
    const px = x0 + dx * k + nx * wave;
    const py = y0 + dy * k + ny * wave;
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  }).join(" ");
};

/**
 * Generates an organic multi-lobe Namekian regeneration cell path (Mode 3).
 */
const regenCellPath = (
  cx: number,
  cy: number,
  r: number,
  seed: number,
  phase: number,
): string => {
  const steps = 24;
  const pts: string[] = [];
  for (let k = 0; k < steps; k++) {
    const theta = (k / steps) * Math.PI * 2;
    const lobe =
      1 +
      0.19 * Math.sin(theta * 3 + seed + phase) +
      0.13 * Math.cos(theta * 5 - seed * 1.4 - phase * 0.7) +
      0.07 * Math.sin(theta * 7 + seed * 2.1);
    const px = cx + Math.cos(theta) * r * lobe;
    const py = cy + Math.sin(theta) * r * lobe;
    pts.push(`${k === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return `${pts.join(" ")} Z`;
};

/**
 * Generates a jagged Shenron Dragon-Ki aura flame ring for Orange Piccolo Awakening (Mode 4).
 */
const shenronFlameRing = (
  cx: number,
  cy: number,
  r: number,
  seed: number,
  phase: number,
): string => {
  const spikes = 36;
  const pts: string[] = [];
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const jag =
      i % 2 === 0
        ? 1.12 + 0.12 * Math.sin(a * 5 + phase + seed)
        : 0.88 + 0.07 * Math.cos(a * 7 - phase);
    const px = cx + Math.cos(a) * r * jag;
    const py = cy + Math.sin(a) * r * jag;
    pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return `${pts.join(" ")} Z`;
};

/**
 * Builds a faceted angular Namekian rock polygon centered at (0,0) for telekinesis debris.
 */
const rockPolygon = (size: number, seed: number): string => {
  const sides = 6;
  return Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2;
    const r = size * (0.68 + random(`rk-${seed}-${k}`) * 0.52);
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
};

// ============================================================================
// MAIN PICCOLO NAMEKIAN AURA SCENE (FULL-BLEED 9:16, ZERO-LAG 60FPS ENGINE)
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
  const isLast = total > 1 && index === total - 1;
  const brandName = brand.name || "PICCOLO // NAMEK";

  // Beat-sync clock & Aura Farming Pre-Drop Tension ("Calm Buildup -> Heavy Slam")
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7.0) : 0;
  // 8-frame stoic meditation buildup right before every 4th-beat drop
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  // ==========================================================================
  // 01. 8 SIGNATURE PICCOLO TRANSITIONS + DUAL-FORM EVOLUTION
  // ==========================================================================
  const surprise = isSurprise(index, total);
  const incType = isFirst ? -1 : typeAt(index, total);
  const nxtType = isLast || total < 2 ? -1 : typeAt(index + 1, total);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const e = easeIO(t);
  const bell = Math.sin(t * Math.PI);
  const exit =
    nxtType < 0
      ? 0
      : interpolate(
          frame,
          [duration, duration + OVERLAP_FRAMES],
          [0, 1],
          CLAMP,
        );
  const side = index % 2 === 0 ? 1 : -1;

  // Dual-Form Evolution: Orange Piccolo locks on Mode 4 Awakening, Finale, and every 3rd cut
  const isOrangeForm = incType === 4 || isLast || index % 3 === 2;
  const form = isOrangeForm ? ORANGE_FORM : SAGE_FORM;
  const accent = brand.color || form.main;

  const entryDir = ENTRY_DIRS[index % ENTRY_DIRS.length];
  const nextDir = ENTRY_DIRS[(index + 1) % ENTRY_DIRS.length];

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Hellzone Grenade Convergence (8 orbs hover -> lock -> converge -> detonate at t=0.52)
  const hzHoverEnd = 0.28;
  const hzHitT = 0.52;
  const hzConvP = easeIn(clamp01((t - hzHoverEnd) / (hzHitT - hzHoverEnd)));
  const hzBlastP = clamp01((t - hzHitT) / (1 - hzHitT));
  const hzRevealR = t < hzHitT ? 0 : easeOut(hzBlastP) * 1720;
  const hellzoneOrbs = Array.from({ length: 8 }, (_, k) => {
    const ang = (k / 8) * Math.PI * 2 + index * 0.4;
    const baseRx = 440 + (k % 2) * 55;
    const baseRy = 760 + ((k + 1) % 2) * 90;
    const hoverX = 540 + Math.cos(ang) * baseRx;
    const hoverY = 960 + Math.sin(ang) * baseRy;
    const bob = Math.sin(t * Math.PI * 3 + k) * 18 * (1 - hzConvP);
    return {
      x: hoverX + (540 - hoverX) * hzConvP,
      y: hoverY + bob + (960 - hoverY - bob) * hzConvP,
      r: 34 + (k % 3) * 7,
    };
  });

  // Mode 1: Weighted Cape Sweep & Heavy Top-Down Gravity Slam (lands at t = 0.56)
  const slamFallP = easeIn(clamp01(t / 0.56));

  // Mode 2: Makankosappo (Special Beam Cannon) Corkscrew Pierce
  const sbcX0 = side > 0 ? -120 : 1200;
  const sbcY0 = 1780;
  const sbcX1 = side > 0 ? 1200 : -120;
  const sbcY1 = 140;
  const sbcReach = easeOut(clamp01(t * 2.15));
  const sbcHalfW = 20 + easeIn(clamp01((t - 0.16) / 0.84)) * 1380;

  // Mode 3: Namekian Regeneration Cellular Stitch (7 clean emerald healing nodes)
  const regenNodes = [
    { x: 540, y: 950, delay: 0.0 },
    { x: 210, y: 400, delay: 0.06 },
    { x: 870, y: 460, delay: 0.1 },
    { x: 170, y: 1020, delay: 0.14 },
    { x: 910, y: 1120, delay: 0.08 },
    { x: 270, y: 1580, delay: 0.16 },
    { x: 820, y: 1600, delay: 0.12 },
  ].map((nd, k) => {
    const p = clamp01((t - nd.delay) / (1 - nd.delay));
    const r = p > 0 ? 48 + Math.pow(p, 1.32) * 840 : 0;
    return {
      x: nd.x + (random(`nrx-${index}-${k}`) - 0.5) * 85,
      y: nd.y + (random(`nry-${index}-${k}`) - 0.5) * 100,
      r,
      seed: index * 17.3 + k * 5.1,
    };
  });
  let regenPathStr = "";

  // Mode 4: Orange Piccolo Awakening Eruption (compression -> dragon-ki detonation at t=0.40)
  const eruptPeakT = 0.4;
  const chargeP = clamp01(t / eruptPeakT);
  const eruptP = clamp01((t - eruptPeakT) / (1 - eruptPeakT));
  const eruptR = t < eruptPeakT ? 0 : easeOut(eruptP) * 1840;

  // Mode 5: 3D Monolith Slab Lift & Flip Slam
  const liftBell = Math.sin(t * Math.PI);
  const is3DMonolithWipe = wipe && (incType === 5 || incType === 8);

  // Mode 7: Alternating Vertical / Horizontal 3-Pillar Monolith Shutter
  const isHorizShutter = Math.floor(index / 8) % 2 === 1;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Hellzone Grenade Convergence Detonation
      clipPath = `circle(${hzRevealR.toFixed(1)}px at 540px 960px)`;
      if (t < hzHitT) opacity = 0;
      sc = 1.32 - easeOut(hzBlastP) * 0.32;
      bright = 1 + (1 - hzBlastP) * 0.85;
    } else if (incType === 1) {
      // Weighted Cape Sweep & Top-Down Gravity Slam
      ty = (slamFallP - 1) * 1920;
      // Heavy compression rebound right when weighted clothing slams the floor
      sc = t > 0.56 ? 1 + Math.sin(((t - 0.56) / 0.44) * Math.PI) * 0.08 : 1.06;
      bright = t > 0.56 ? 1 + (1 - (t - 0.56) / 0.44) * 0.4 : 1;
    } else if (incType === 2) {
      // Makankosappo Corkscrew Pierce
      const d = beamRibbonPath(sbcX0, sbcY0, sbcX1, sbcY1, sbcReach, sbcHalfW);
      clipPath = sbcReach > 0.01 ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.16;
      rot = (1 - easeOut(t)) * -5 * side;
    } else if (incType === 3) {
      // Namekian Regeneration Cellular Stitch
      regenPathStr = regenNodes
        .filter((n) => n.r > 1)
        .map((n) => regenCellPath(n.x, n.y, n.r, n.seed, t * 2.2))
        .join(" ");
      clipPath = regenPathStr ? `path("${regenPathStr}")` : "inset(100%)";
      sc = 1 + (1 - e) * 0.1;
    } else if (incType === 4) {
      // Orange Piccolo Awakening Eruption
      clipPath = `circle(${eruptR.toFixed(1)}px at 540px 1180px)`;
      if (t < eruptPeakT) opacity = 0;
      sc = 1.36 - easeOut(eruptP) * 0.36;
      bright = 1 + (1 - eruptP) * 0.9;
    } else if (incType === 5) {
      // 3D Monolith Slab Lift, Mid-Air Flip & Heavy Slam
      const settle = easeOut(t);
      const rem = 1 - settle;
      ty = rem * 380 - liftBell * 210;
      tx = rem * 200 * side;
      flipX = rem * 76 + liftBell * 15;
      flipY = rem * -60 * side;
      rot = rem * 9 * side;
      sc = 0.78 + settle * 0.22 + liftBell * 0.12;
      opacity = smooth(clamp01(t * 2.5));
      bright = 1 + (t > 0.7 ? (1 - t) * 0.85 : 0);
    } else if (incType === 6) {
      // Telekinetic Directional Whip-Rush
      const dashRem = 1 - easeOut(t);
      tx = dashRem * 1120 * entryDir.x;
      ty = dashRem * 1640 * entryDir.y - Math.sin(dashRem * Math.PI) * 130;
      rot = dashRem * 11 * (entryDir.x !== 0 ? Math.sign(entryDir.x) : side);
      sc = 1 + dashRem * 0.18;
      bright = 1 + bell * 0.32;
    } else if (incType === 7) {
      // 3-Pillar Namekian Monolith Shutter
      const d = [0, 1, 2]
        .map((k) => {
          const delay = Math.abs(k - 1) * 0.14;
          const p = easeIO(clamp01((t - delay) / (1 - delay)));
          if (p <= 0.01) return "";
          if (isHorizShutter) {
            const h = 640;
            const w = p * 1080;
            const x = k === 1 ? 540 - w / 2 : k === 0 ? 0 : 1080 - w;
            return `M ${x.toFixed(1)} ${k * h} h ${w.toFixed(1)} v ${h + 2} h ${-w.toFixed(1)} Z`;
          }
          const w = 360;
          const h = p * 1920;
          const y = k === 1 ? 960 - h / 2 : k === 0 ? 0 : 1920 - h;
          return `M ${k * w} ${y.toFixed(1)} h ${w + 2} v ${h.toFixed(1)} h ${-(w + 2)} Z`;
        })
        .filter(Boolean)
        .join(" ");
      clipPath = d ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - e) * 0.1;
    } else if (incType === 8) {
      // 3D Orbital Depth Shot Flip
      const rem = 1 - easeOut(t);
      flipY = rem * 80 * (entryDir.x !== 0 ? Math.sign(entryDir.x) : side);
      flipX = rem * 26 * entryDir.y;
      tx = rem * 420 * entryDir.x;
      ty = rem * 420 * entryDir.y;
      sc = 0.88 + easeOut(t) * 0.12 + liftBell * 0.08;
      opacity = smooth(clamp01(t * 2.1));
    }
  }

  // Grounded outgoing motion matched cleanly to the upcoming transition
  if (exit > 0) {
    if (nxtType === 0 || nxtType === 4) {
      // Slight aura-compression before Hellzone detonation or Orange Awakening
      sc *= 1 + easeIn(exit) * 0.14;
      bright *= 1 - exit * 0.18;
    } else if (nxtType === 1) {
      // Pushed downward as the Weighted Clothing Slam crushes down from above
      ty += easeIn(exit) * 280;
      bright *= 1 - exit * 0.35;
    } else if (nxtType === 5) {
      sc *= 1 - easeIn(exit) * 0.1;
      flipX -= easeIn(exit) * 14;
      bright *= 1 - exit * 0.3;
    } else if (nxtType === 6) {
      tx -= easeIn(exit) * 600 * nextDir.x;
      ty -= easeIn(exit) * 800 * nextDir.y;
      rot -= easeIn(exit) * 7 * side;
    } else {
      tx -= easeIn(exit) * 110 * nextDir.x;
      ty -= easeIn(exit) * 110 * nextDir.y;
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.22;
    }
  }

  // ==========================================================================
  // 02. STOIC FULL-BLEED 9:16 CAMERA: MONOLITHIC PUSH/PULL & BREATHING FRAMING
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Smooth heroic push-in or monolithic pull-out so every stoic pose has time to soak
  const drift = smooth(u);
  const look = index % 4;
  let lookScaleOffset = (drift - 0.5) * 0.08;
  let lookPanX = 0;
  let lookPanY = 0;
  if (look === 1) {
    lookScaleOffset = (0.5 - drift) * 0.08; // slow monolithic pull-out
  } else if (look === 2) {
    lookPanY = 26 - drift * 52; // low-angle heroic rise
  } else if (look === 3) {
    lookPanX = (-24 + drift * 48) * side; // stoic lateral glide
  }

  const land = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 205, mass: 0.72 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    enterArc * 95 * entryDir.x - Math.pow(exit, 2.3) * 75 * nextDir.x;
  const swerveY =
    enterArc * 110 * entryDir.y - Math.pow(exit, 2.3) * 75 * nextDir.y;
  const swerveR =
    enterArc * 3.0 * (entryDir.x !== 0 ? Math.sign(entryDir.x) : side) -
    Math.pow(exit, 2.3) * 3.0 * side;

  // Breathing re-frame strictly on every 2nd beat (6-frame smooth settle — zero restlessness)
  const FRAMING = [
    { s: 1.15, x: 0, y: 0, r: 0 },
    { s: 1.22, x: 0, y: 16, r: -0.8 },
    { s: 1.18, x: -18, y: -6, r: 1.0 },
    { s: 1.23, x: 16, y: -12, r: -0.9 },
    { s: 1.17, x: 18, y: 10, r: 0.8 },
  ];
  const frStep = Math.floor(beatNo / 2);
  const fromFr =
    FRAMING[(frStep + index + FRAMING.length - 1) % FRAMING.length];
  const toFr = FRAMING[(frStep + index) % FRAMING.length];
  const frSnap = beatNo % 2 === 0 ? easeOut(clamp01((hitAge + 1) / 6)) : 1;
  const mix = (a: number, b: number) => a + (b - a) * frSnap;

  // ==========================================================================
  // 03. CALM BUILDUP -> HEAVY WEIGHTED GRAVITY RECOIL (ZERO FRANTIC JITTER)
  // ==========================================================================
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`pc-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`pc-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`pc-phy-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency downward gravity recoil (Weighted Cape Slam feel: peaks at hitAge === 0)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 6.0 : 2.9));
  const thumpWave = Math.cos(hitAge * (isDrop ? 0.78 : 1.02)) * thumpDecay;
  const thumpPow = (isDrop ? 26 : 8.5) * SHAKE;
  const thumpX = Math.cos(ang) * 0.48 * thumpWave * thumpPow;
  // Strong downward bias (0.78) so every heavy drop lands like dropping weighted armor!
  const thumpY = (Math.sin(ang) * 0.25 + 0.78) * thumpWave * thumpPow;

  // 2) Transition slam tremor synced to Hellzone blast / Weighted Slam / Orange Eruption / 3D Slam
  const transHitAge = !isFirst
    ? incType === 0
      ? frame - 6
      : incType === 1
        ? frame - 6
        : incType === 4
          ? frame - 5
          : incType === 5
            ? frame - 8
            : frame
    : -1;
  const transVib =
    transHitAge >= 0 && transHitAge < 12 ? Math.exp(-transHitAge / 4.0) : 0;

  // 3) Deep low-frequency subwoofer 2D vibration (heavy on drops/slams, ultra-calm otherwise)
  const vibDecay = Math.exp(-hitAge / (isDrop ? 6.0 : 2.2));
  const vibAmp = ((isDrop ? 10.5 : 1.5) * vibDecay + transVib * 10.5) * SHAKE;
  const vibWaveX = Math.cos(hitAge * 1.25 + phX * 0.2);
  const vibWaveY = Math.cos(hitAge * 1.48 + 0.55 + phY * 0.2);

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Composed stoic breathing float (steadies down during pre-drop aura farming!)
  const calmFactor = 1 - build * 0.75;
  const floatX = Math.sin(g * 0.062 + index * 1.1) * 3.2 * calmFactor;
  const floatY = Math.cos(g * 0.056 + index * 1.5) * 3.2 * calmFactor;
  const floatR = Math.sin(g * 0.045 + index) * 0.26 * calmFactor;

  const camX =
    mix(fromFr.x, toFr.x) + lookPanX + thumpX + vibX + floatX + swerveX;
  const camY =
    mix(fromFr.y, toFr.y) + lookPanY + thumpY + vibY + floatY + swerveY;
  const totalRot =
    mix(fromFr.r, toFr.r) +
    (thumpWave * (isDrop ? 1.3 : 0.35) * beatDir +
      vibWaveX *
        ((isDrop ? 0.5 : 0.12) * vibDecay + transVib * 0.48) *
        beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    ((isDrop ? vibWaveX * vibDecay * 0.55 : 0) * beatDir +
      transVib * 0.4 * side) *
    SHAKE;

  // Pre-drop slow telekinetic push-in (+build * 0.042), then weighty gravity bass punch!
  const punch = kick * 0.032 + drop * 0.095 + transVib * 0.042 + build * 0.042;
  const desiredScale = mix(fromFr.s, toFr.s) + lookScaleOffset + punch;
  const safeCoverFloor =
    1.04 +
    Math.max(Math.abs(camX) / 540, Math.abs(camY) / 960) * 1.65 +
    Math.abs(totalRot) * 0.028 +
    Math.abs(vibSkew) * 0.022;
  const activeScale = surprise
    ? Math.max(1.06, 1.08 + drift * 0.06 + punch)
    : Math.max(desiredScale, safeCoverFloor);

  // 3D Orbital Camera Tilt on surprise monolith shots
  const orbitRy = surprise ? (-15 + drift * 30) * side : 0;
  const orbitRx = surprise ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${totalRot.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = surprise
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;

  // Subtle Emerald (-X) & Shenron Orange (+X) chromatic split strictly on heavy drops & cuts
  const split = drop * 34 + (wipe ? bell * 20 : 0);

  // Dark-contrast aura farming grade during pre-drop buildup -> luminous impact on drop
  const grade = `${form.grade} brightness(${(1 + kick * 0.04 + drop * 0.2 - build * 0.14).toFixed(2)})`;

  // Full-bleed 9:16 cover framing (face-safe 35% vertical anchor)
  const photo = (filter: string, style: React.CSSProperties = {}) => (
    <Img
      src={src}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "cover",
        objectPosition: "50% 35%",
        filter,
        ...style,
      }}
    />
  );

  // ==========================================================================
  // 04. SIGNATURE PICCOLO FX: TELEKINESIS ROCKS, DEMON LIGHTNING & GROUND SLAMS
  // ==========================================================================
  const boltTick = Math.floor(g / 2);

  // 1) Crisp Demon Clan / Shenron lightning strictly on heavy drops (zero spam)
  const boltOn = isDrop && hitAge < 8;
  const flankBolts = boltOn
    ? [0, 1].map((k) => {
        const s = `pc-lt-${boltTick}-${k}`;
        const left = k === 0;
        const x0 = left
          ? 24 + random(`${s}-a`) * 175
          : 880 + random(`${s}-a`) * 175;
        const x1 = left
          ? 16 + random(`${s}-b`) * 185
          : 876 + random(`${s}-b`) * 185;
        const y0 = 150 + random(`${s}-y0`) * 480;
        const y1 = y0 + 600 + random(`${s}-y1`) * 660;
        return demonBolt(s, { x: x0, y: y0 }, { x: x1, y: y1 }, 80, 4);
      })
    : [];

  // 2) Grounded Weighted-Clothing / Gravity Slam Elliptical Shockwave (Mode 1 + Heavy Drops)
  const floorWaveAge =
    !isFirst && incType === 1 && frame >= 6 && frame < 22
      ? frame - 6
      : isDrop
        ? hitAge
        : -1;
  const floorWaveOn = floorWaveAge >= 0 && floorWaveAge < 16;
  const floorWaveT = floorWaveOn ? floorWaveAge / 16 : 0;
  const floorWaveEase = easeOut(clamp01(floorWaveT));

  // 3) Radial Detonation Ring (Mode 0 Hellzone / Mode 4 Orange Awakening / Mode 5 3D Slam)
  const radialWaveAge =
    !isFirst && incType === 0 && frame >= 6 && frame < 21
      ? frame - 6
      : !isFirst && incType === 4 && frame >= 5 && frame < 20
        ? frame - 5
        : !isFirst && incType === 5 && frame >= 8 && frame < 22
          ? frame - 8
          : -1;
  const radialWaveOn = radialWaveAge >= 0 && radialWaveAge < 15;
  const radialWaveT = radialWaveOn ? radialWaveAge / 15 : 0;
  const radialWaveEase = easeOut(clamp01(radialWaveT));

  // 4) 16 Border-Biased Floating Telekinesis Namekian Rocks (accelerate upward during pre-drop aura farming!)
  const telekinesisRocks = Array.from({ length: 16 }, (_, i) => {
    const seed = i * 113 + index * 37;
    const isLeft = i % 2 === 0;
    const baseSpeed = 3.2 + (i % 4) * 1.4;
    // Rocks levitate smoothly upward, surging gently during pre-drop meditation & heavy drops
    const y =
      2020 -
      ((g * baseSpeed +
        build * 55 +
        drop * 35 +
        random(`rk-y-${seed}`) * 2080) %
        2140);
    const x =
      (isLeft
        ? 18 + random(`rk-x-${seed}`) * 155
        : 907 + random(`rk-x-${seed}`) * 155) +
      Math.sin(g * 0.035 + i * 1.8) * 16;
    const size = 9 + (i % 4) * 5.5;
    const rotDeg = g * (0.9 + (i % 3) * 0.55) * (isLeft ? 1 : -1) + i * 40;
    return {
      x,
      y,
      size,
      rotDeg,
      poly: rockPolygon(size, seed),
      rim: isOrangeForm
        ? i % 2 === 0
          ? SHENRON_ORANGE
          : DRAGON_GOLD
        : i % 3 === 0
          ? DEMON_PURPLE
          : NAMEK_EMERALD,
      op: 0.72 + build * 0.2 + drop * 0.14,
    };
  });

  // 5) 26 Border-Biased Rising Namekian / Dragon Ki Embers (center face zone 100% clean)
  const kiEmbers = Array.from({ length: 26 }, (_, i) => {
    const seed = i * 89 + index * 47;
    const isLeft = i % 2 === 0;
    const speed = 7.5 + (i % 5) * 3.2 + build * 6 + drop * 14;
    const y = 2000 - ((g * speed + random(`pc-ey-${seed}`) * 2100) % 2140);
    const x =
      (isLeft
        ? 12 + random(`pc-ex-${seed}`) * 188
        : 880 + random(`pc-ex-${seed}`) * 188) +
      Math.sin(g * 0.05 + i * 1.6) * 28;
    const r = 1.8 + (i % 4) * 1.25;
    const col = isOrangeForm
      ? i % 4 === 0
        ? CRIMSON_GLINT
        : i % 2 === 0
          ? SHENRON_ORANGE
          : DRAGON_GOLD
      : i % 4 === 0
        ? CAPE_WHITE
        : i % 3 === 0
          ? DEMON_PURPLE
          : NAMEK_EMERALD;
    return { x, y, r, col, tail: speed * 2.5 };
  });

  // 6) Horizontal Anamorphic Ki Flare (strictly on drops & key signature transitions)
  const flareOpacity = Math.min(
    0.88,
    (drop * 0.84 +
      (wipe && (incType === 0 || incType === 2 || incType === 4)
        ? bell * 0.86
        : 0)) *
      AURA,
  );

  const outerTransform = `perspective(1550px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* 3D TRAILING MONOLITH GHOST SLABS DURING 3D FLIP TRANSITIONS */}
      {is3DMonolithWipe &&
        t < 0.88 &&
        [2, 1].map((k) => {
          const lag = k * 0.14;
          const gOpacity = clamp01((0.88 - t) * 1.2) * (0.34 - k * 0.1);
          return (
            <AbsoluteFill
              key={`slab-ghost-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: gOpacity,
                transform: `perspective(1550px) translate(${(tx * (1 + lag)).toFixed(1)}px, ${(ty * (1 + lag) + k * 22).toFixed(1)}px) rotateX(${(flipX * (1 + lag * 0.5)).toFixed(2)}deg) rotateY(${(flipY * (1 + lag * 0.5)).toFixed(2)}deg) rotate(${(rot * (1 + lag)).toFixed(2)}deg) scale(${(sc * (1 - k * 0.03)).toFixed(3)})`,
                border: `4px solid ${k === 1 ? form.main : form.secondary}`,
              }}
            >
              {photo(
                `grayscale(1) sepia(1) saturate(5.5) hue-rotate(${isOrangeForm ? -12 : 95}deg) brightness(0.7)`,
              )}
            </AbsoluteFill>
          );
        })}

      {/* MAIN SCENE WRAPPER */}
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: outerTransform,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
          boxShadow: is3DMonolithWipe
            ? `inset 0 0 0 5px ${form.main}, 0 24px 60px rgba(0,0,0,0.88)`
            : undefined,
        }}
      >
        <AbsoluteFill style={{ backgroundColor: OBSIDIAN, overflow: "hidden" }}>
          {/* FULL-BLEED 9:16 AUTO-CROPPED HERO + 3D DEPTH STACK ON SURPRISE SHOTS */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 48%" }}
          >
            {surprise &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 2.0).toFixed(1)}px, ${(orbitRx * k * 2.0).toFixed(1)}px) scale(${(1 + k * 0.011).toFixed(3)})`,
                    opacity: 0.54 - k * 0.14,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.4) saturate(1.45)")}
                </AbsoluteFill>
              ))}

            {photo(grade)}

            {/* Single Crisp Impact Zoom-Echo on Heavy Drops */}
            {isDrop && hitAge < 7 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.34,
                  transform: `scale(${(1.035 + hitAge * 0.015).toFixed(3)})`,
                  transformOrigin: "50% 45%",
                }}
              >
                {photo("contrast(1.4) brightness(0.86)")}
              </AbsoluteFill>
            )}

            {/* Subtle Namekian Emerald (-X) & Shenron Orange (+X) Chromatic Split on Drops */}
            {split > 10 && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.38, split * 0.009),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(6) hue-rotate(96deg) brightness(0.74)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.36, split * 0.0085),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(6) hue-rotate(-14deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Dual-Form Edge Aura Wash (Namekian Sage <-> Molten Shenron Orange) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 94%, ${form.main}48 0%, transparent 54%), linear-gradient(${135 + index * 30}deg, ${form.main}3a 0%, transparent 38%, transparent 64%, ${form.secondary}34 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(1, (0.34 + kick * 0.2 + drop * 0.32) * AURA),
              pointerEvents: "none",
            }}
          />

          {/* Cold Composure Vignette (deepens slightly during pre-drop aura farming) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${46 - build * 6}%, rgba(2,5,3,${(0.5 + build * 0.14).toFixed(2)}) 78%, rgba(1,2,1,0.95) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* NORMAL BLEND SVG: FLOATING TELEKINESIS NAMEKIAN ROCKS (SOLID DARK STONE + KI RIM) */}
          <AbsoluteFill style={{ pointerEvents: "none" }}>
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {telekinesisRocks.map((rk, i) => (
                <g
                  key={`tele-rk-${i}`}
                  transform={`translate(${rk.x.toFixed(1)}, ${rk.y.toFixed(1)}) rotate(${rk.rotDeg.toFixed(1)})`}
                  opacity={rk.op}
                >
                  <polygon
                    points={rk.poly}
                    fill="#0D120F"
                    stroke={rk.rim}
                    strokeWidth={1.8 + build * 1.4}
                    strokeOpacity={0.55 + build * 0.4 + drop * 0.35}
                  />
                </g>
              ))}
            </svg>
          </AbsoluteFill>

          {/* SCREEN BLEND SVG: DEMON LIGHTNING, GROUND SLAM SHOCKWAVE, 3D Z-ROCKS & KI EMBERS */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. SUBTLE DEMON CLAN / SHENRON FLANK LIGHTNING (STRICTLY ON HEAVY DROPS) */}
              {flankBolts.map((pts, i) => (
                <DemonLightning
                  key={`pc-bolt-${i}`}
                  pts={pts}
                  outer={form.deep}
                  mid={isOrangeForm ? DRAGON_GOLD : NAMEK_EMERALD}
                  w={0.95}
                  op={Math.exp(-hitAge / 5.5) * AURA}
                />
              ))}

              {/* 2. 3D Z-SPACE LEVITATING ROCKS & KI SPARKS ON SURPRISE ORBIT SHOTS */}
              {surprise &&
                Array.from({ length: 22 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`pc-zp-${i}`) +
                      g * (0.0068 + random(`pc-zs-${i}`) * 0.0065)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`pc-za-${i}`) * Math.PI * 2 + g * 0.0035;
                  const rad = (185 + random(`pc-zr-${i}`) * 265) * persp;
                  const r = (2.2 + random(`pc-zw-${i}`) * 2.6) * persp;
                  const op = Math.min(
                    1,
                    Math.sin((1 - z) * Math.PI) * 0.92 * AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 4 === 0
                      ? WHITE
                      : i % 3 === 0
                        ? form.secondary
                        : form.main;
                  return (
                    <g key={`z3d-${i}`} opacity={op}>
                      <polygon
                        points={`${px.toFixed(1)},${(py - r * 1.5).toFixed(1)} ${(px + r * 1.1).toFixed(1)},${py.toFixed(1)} ${px.toFixed(1)},${(py + r * 1.5).toFixed(1)} ${(px - r * 1.1).toFixed(1)},${py.toFixed(1)}`}
                        fill={col}
                      />
                    </g>
                  );
                })}

              {/* 3. GROUNDED WEIGHTED-CLOTHING / GRAVITY SLAM SHOCKWAVE ELLIPSE */}
              {floorWaveOn && (
                <g fill="none" opacity={1 - floorWaveT}>
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={90 + floorWaveEase * 880}
                    ry={22 + floorWaveEase * 220}
                    stroke={form.deep}
                    strokeWidth={44 * (1 - floorWaveEase * 0.6)}
                    opacity={0.55}
                  />
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={90 + floorWaveEase * 880}
                    ry={22 + floorWaveEase * 220}
                    stroke={form.main}
                    strokeWidth={14 * (1 - floorWaveEase * 0.5)}
                    opacity={0.95}
                  />
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={90 + floorWaveEase * 880}
                    ry={22 + floorWaveEase * 220}
                    stroke={CAPE_WHITE}
                    strokeWidth={3.5}
                  />
                </g>
              )}

              {/* 4. RADIAL DETONATION / 3D MONOLITH SLAM SHOCKWAVE RING */}
              {radialWaveOn && (
                <g transform="translate(540, 960)" opacity={1 - radialWaveT}>
                  <circle
                    r={160 + radialWaveEase * 820}
                    fill="none"
                    stroke={form.deep}
                    strokeWidth={42 * (1 - radialWaveEase * 0.6)}
                    opacity={0.5}
                  />
                  <circle
                    r={160 + radialWaveEase * 820}
                    fill="none"
                    stroke={form.main}
                    strokeWidth={13 * (1 - radialWaveEase * 0.5)}
                    opacity={0.94}
                  />
                  <circle
                    r={138 + radialWaveEase * 740}
                    fill="none"
                    stroke={form.secondary}
                    strokeWidth={5 * (1 - radialWaveEase * 0.5)}
                    strokeDasharray="185 95"
                    strokeDashoffset={-g * 12 * side}
                    opacity={0.82}
                  />
                  <circle
                    r={160 + radialWaveEase * 820}
                    fill="none"
                    stroke={WHITE}
                    strokeWidth={3}
                  />
                </g>
              )}

              {/* 5. 26 BORDER-BIASED RISING NAMEKIAN / DRAGON KI EMBERS */}
              {kiEmbers.map((m, i) => (
                <line
                  key={i}
                  x1={m.x.toFixed(1)}
                  y1={m.y.toFixed(1)}
                  x2={m.x.toFixed(1)}
                  y2={(m.y + m.tail).toFixed(1)}
                  stroke={m.col}
                  strokeWidth={m.r}
                  strokeLinecap="round"
                  opacity={0.82}
                />
              ))}
            </svg>
          </AbsoluteFill>

          {/* Horizontal Anamorphic Namekian / Shenron Ki Flare */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 906 + Math.sin(g * 0.1) * 12,
                height: 58,
                background: `linear-gradient(180deg, transparent 0%, ${form.main}77 28%, ${form.hot}dd 44%, ${WHITE} 50%, ${form.hot}dd 56%, ${form.main}77 72%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.35 + drop * 0.85 + (wipe ? bell * 0.72 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Subtle Diagonal Specular Sheen on Orange Piccolo & 3D Orbital Cuts */}
          {(surprise || isOrangeForm) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 38%, ${form.main}48 48%, ${WHITE}58 50%, ${form.secondary}44 53%, transparent 64%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (surprise ? 0.56 : 0.3) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Weighted Drop Overlay Pop */}
          <AbsoluteFill
            style={{
              background: form.main,
              mixBlendMode: "overlay",
              opacity: isDrop && hitAge < 3 ? 0.5 - hitAge * 0.15 : kick * 0.07,
              pointerEvents: "none",
            }}
          />

          {/* Stoic Namekian / Shenron Hairline Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `3px solid ${isDrop ? WHITE : form.main}`,
              opacity: 0.34 + kick * 0.24 + drop * 0.36,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          SAFE-ZONE CLEAN WATERMARK (MINIMALIST DEMON / SHENRON CREST) + PROGRESS BAR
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
            backgroundColor: "rgba(2, 5, 3, 0.9)",
            borderLeft: `5px solid ${form.main}`,
            borderRight: `3px solid ${form.secondary}`,
          }}
        >
          {/* Minimalist Namekian Dragon / Demon Crest */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            <circle
              cx="12"
              cy="12"
              r="9.5"
              fill="none"
              stroke={form.main}
              strokeWidth="2.2"
            />
            <polygon
              points="12,3.5 16.5,12 12,20.5 7.5,12"
              fill={form.secondary}
              stroke={CAPE_WHITE}
              strokeWidth="1"
            />
            <circle
              cx="12"
              cy="12"
              r="2.4"
              fill={isOrangeForm ? CRIMSON_GLINT : WHITE}
            />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: CAPE_WHITE,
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
          UNCLIPPED PICCOLO SIGNATURE TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: HELLZONE GRENADE — 8 ORBS HOVER, CONVERGE & DETONATE */}
            {incType === 0 && (
              <g>
                {t < hzHitT + 0.14 &&
                  hellzoneOrbs.map((orb, k) => {
                    const orbOp =
                      t < hzHitT ? 1 : clamp01(1 - (t - hzHitT) / 0.14);
                    return (
                      <g key={`hz-${k}`} opacity={orbOp}>
                        {t > hzHoverEnd && (
                          <line
                            x1={orb.x.toFixed(1)}
                            y1={orb.y.toFixed(1)}
                            x2={540}
                            y2={960}
                            stroke={k % 2 === 0 ? DRAGON_GOLD : NAMEK_EMERALD}
                            strokeWidth={3}
                            opacity={0.45 * hzConvP}
                          />
                        )}
                        <HellzoneOrb
                          id={`${index}-${k}`}
                          x={orb.x}
                          y={orb.y}
                          r={orb.r}
                          core={DRAGON_GOLD}
                          mid={k % 2 === 0 ? SHENRON_ORANGE : NAMEK_EMERALD}
                          outer={EMERALD_DEEP}
                        />
                      </g>
                    );
                  })}

                {hzRevealR > 5 && (
                  <g opacity={1 - easeIn(hzBlastP) * 0.45}>
                    <circle
                      cx={540}
                      cy={960}
                      r={hzRevealR}
                      fill="none"
                      stroke={EMERALD_DEEP}
                      strokeWidth={74 * (1 - hzBlastP * 0.5)}
                      opacity={0.55}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={hzRevealR}
                      fill="none"
                      stroke={DRAGON_GOLD}
                      strokeWidth={24 * (1 - hzBlastP * 0.4)}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={hzRevealR * 0.85}
                      fill="none"
                      stroke={NAMEK_EMERALD}
                      strokeWidth={10}
                      strokeDasharray="170 85"
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={hzRevealR}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={6}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 1: WEIGHTED CAPE SWEEP (WHITE-PURPLE FABRIC ARC) + GRAVITY SLAM */}
            {incType === 1 && (
              <g>
                {t < 0.72 && (
                  <g
                    fill="none"
                    strokeLinecap="round"
                    opacity={clamp01(1 - (t - 0.35) / 0.37)}
                  >
                    {(() => {
                      const sweepD =
                        side > 0
                          ? "M -140 1280 Q 540 520 1220 820"
                          : "M 1220 1280 Q 540 520 -140 820";
                      const p = easeOut(clamp01(t / 0.65));
                      return (
                        <>
                          <path
                            d={sweepD}
                            stroke={DEMON_PURPLE}
                            strokeWidth={96}
                            opacity={0.52}
                            strokeDasharray="780 1900"
                            strokeDashoffset={1900 - p * 2650}
                          />
                          <path
                            d={sweepD}
                            stroke={CAPE_WHITE}
                            strokeWidth={34}
                            opacity={0.92}
                            strokeDasharray="680 1900"
                            strokeDashoffset={1900 - p * 2650}
                          />
                          <path
                            d={sweepD}
                            stroke={NAMEK_EMERALD}
                            strokeWidth={8}
                            strokeDasharray="520 1900"
                            strokeDashoffset={1960 - p * 2650}
                          />
                        </>
                      );
                    })()}
                  </g>
                )}

                {t > 0.52 && (
                  <g fill="none" opacity={clamp01((1 - t) / 0.48)}>
                    {(() => {
                      const sp = easeOut(clamp01((t - 0.52) / 0.48));
                      return (
                        <>
                          <ellipse
                            cx={540}
                            cy={1710}
                            rx={110 + sp * 900}
                            ry={26 + sp * 230}
                            stroke={form.main}
                            strokeWidth={36 * (1 - sp * 0.6)}
                          />
                          <ellipse
                            cx={540}
                            cy={1710}
                            rx={110 + sp * 900}
                            ry={26 + sp * 230}
                            stroke={CAPE_WHITE}
                            strokeWidth={6}
                          />
                        </>
                      );
                    })()}
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: MAKANKOSAPPO (SPECIAL BEAM CANNON) GOLDEN CORE + PURPLE/GOLD HELIX */}
            {incType === 2 && sbcReach > 0.02 && (
              <g opacity={clamp01(1 - (t - 0.35) / 0.65)}>
                {(() => {
                  const ex = sbcX0 + (sbcX1 - sbcX0) * sbcReach;
                  const ey = sbcY0 + (sbcY1 - sbcY0) * sbcReach;
                  const coilGold = corkscrewPts(
                    sbcX0,
                    sbcY0,
                    sbcX1,
                    sbcY1,
                    sbcReach,
                    t * 24,
                    112,
                  );
                  const coilPurple = corkscrewPts(
                    sbcX0,
                    sbcY0,
                    sbcX1,
                    sbcY1,
                    sbcReach,
                    t * 24 + Math.PI,
                    86,
                  );
                  return (
                    <>
                      <line
                        x1={sbcX0}
                        y1={sbcY0}
                        x2={ex.toFixed(1)}
                        y2={ey.toFixed(1)}
                        stroke={PURPLE_DEEP}
                        strokeWidth={76}
                        strokeLinecap="round"
                        opacity={0.48}
                      />
                      <line
                        x1={sbcX0}
                        y1={sbcY0}
                        x2={ex.toFixed(1)}
                        y2={ey.toFixed(1)}
                        stroke={DRAGON_GOLD}
                        strokeWidth={22}
                        strokeLinecap="round"
                      />
                      <line
                        x1={sbcX0}
                        y1={sbcY0}
                        x2={ex.toFixed(1)}
                        y2={ey.toFixed(1)}
                        stroke={WHITE}
                        strokeWidth={7}
                        strokeLinecap="round"
                      />
                      {/* Tight Rotating Purple Counter-Helix */}
                      <polyline
                        points={coilPurple}
                        fill="none"
                        stroke={DEMON_PURPLE}
                        strokeWidth={18}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.85}
                      />
                      {/* Primary Razor-Sharp Golden Corkscrew Coil */}
                      <polyline
                        points={coilGold}
                        fill="none"
                        stroke={DRAGON_GOLD}
                        strokeWidth={16}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.94}
                      />
                      <polyline
                        points={coilGold}
                        fill="none"
                        stroke={WHITE}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx={ex.toFixed(1)}
                        cy={ey.toFixed(1)}
                        r={46}
                        fill={WHITE}
                      />
                    </>
                  );
                })()}
              </g>
            )}

            {/* MODE 3: NAMEKIAN REGENERATION CELLULAR STITCHING (CLEAN EMERALD BIO-SEAM) */}
            {incType === 3 && regenPathStr && (
              <g opacity={Math.min(1, bell * 1.4)}>
                <path
                  d={regenPathStr}
                  fill="none"
                  stroke={EMERALD_DEEP}
                  strokeWidth={34}
                  strokeLinejoin="round"
                  opacity={0.48}
                />
                <path
                  d={regenPathStr}
                  fill="none"
                  stroke={NAMEK_EMERALD}
                  strokeWidth={13}
                  strokeLinejoin="round"
                  opacity={0.95}
                />
                <path
                  d={regenPathStr}
                  fill="none"
                  stroke={CAPE_WHITE}
                  strokeWidth={4}
                  strokeDasharray="16 14"
                  strokeDashoffset={-t * 140}
                  strokeLinecap="round"
                  opacity={0.9}
                />
              </g>
            )}

            {/* MODE 4: ORANGE PICCOLO AWAKENING ERUPTION — VERTICAL DRAGON-KI PILLAR + FLAME RING */}
            {incType === 4 && (
              <g>
                {t < eruptPeakT + 0.16 && (
                  <g
                    opacity={
                      t < eruptPeakT
                        ? 0.45 + chargeP * 0.55
                        : clamp01(1 - (t - eruptPeakT) / 0.16)
                    }
                  >
                    <rect
                      x={540 - (75 + chargeP * 195)}
                      y={0}
                      width={(75 + chargeP * 195) * 2}
                      height={1920}
                      fill={SHENRON_ORANGE}
                      opacity={0.42}
                    />
                    <rect
                      x={540 - (28 + chargeP * 80)}
                      y={0}
                      width={(28 + chargeP * 80) * 2}
                      height={1920}
                      fill={DRAGON_GOLD}
                      opacity={0.82}
                    />
                    <rect
                      x={540 - (10 + chargeP * 32)}
                      y={0}
                      width={(10 + chargeP * 32) * 2}
                      height={1920}
                      fill={WHITE}
                      opacity={0.9}
                    />
                    {[0, 1].map((k) => (
                      <DemonLightning
                        key={`or-lt-${k}`}
                        pts={demonBolt(
                          `pc-or-${index}-${k}-${boltTick}`,
                          { x: k === 0 ? 190 : 890, y: 1920 },
                          { x: 540, y: 980 },
                          82,
                          4,
                        )}
                        outer={ORANGE_DEEP}
                        mid={DRAGON_GOLD}
                        w={1.05}
                      />
                    ))}
                  </g>
                )}

                {eruptR > 10 && (
                  <g opacity={1 - easeIn(eruptP) * 0.42}>
                    <path
                      d={shenronFlameRing(
                        540,
                        1180,
                        eruptR,
                        index * 2.9,
                        t * 7,
                      )}
                      fill="none"
                      stroke={ORANGE_DEEP}
                      strokeWidth={74 * (1 - eruptP * 0.5)}
                      opacity={0.55}
                    />
                    <path
                      d={shenronFlameRing(
                        540,
                        1180,
                        eruptR,
                        index * 2.9,
                        t * 7,
                      )}
                      fill="none"
                      stroke={SHENRON_ORANGE}
                      strokeWidth={26 * (1 - eruptP * 0.4)}
                    />
                    <path
                      d={shenronFlameRing(
                        540,
                        1180,
                        eruptR,
                        index * 2.9,
                        t * 7,
                      )}
                      fill="none"
                      stroke={DRAGON_GOLD}
                      strokeWidth={10}
                    />
                    <path
                      d={shenronFlameRing(
                        540,
                        1180,
                        eruptR,
                        index * 2.9,
                        t * 7,
                      )}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={4}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 5: 3D MONOLITH SLAB SLAM RING */}
            {incType === 5 && t > 0.6 && (
              <g opacity={clamp01((1 - t) / 0.4)}>
                {(() => {
                  const p = easeOut(clamp01((t - 0.6) / 0.4));
                  return (
                    <>
                      <circle
                        cx={540}
                        cy={960}
                        r={120 + p * 820}
                        fill="none"
                        stroke={form.main}
                        strokeWidth={32 * (1 - p * 0.6)}
                      />
                      <circle
                        cx={540}
                        cy={960}
                        r={120 + p * 820}
                        fill="none"
                        stroke={CAPE_WHITE}
                        strokeWidth={5}
                      />
                    </>
                  );
                })()}
              </g>
            )}

            {/* MODE 6: TELEKINETIC DIRECTIONAL KI WAKE */}
            {incType === 6 && (
              <g fill="none" strokeLinecap="round" opacity={bell}>
                {(() => {
                  const sx0 = 540 - entryDir.x * 680;
                  const sy0 = 960 - entryDir.y * 1080;
                  const ex0 = 540 + entryDir.x * 680;
                  const ey0 = 960 + entryDir.y * 1080;
                  const mx0 = 540 - entryDir.y * 340;
                  const my0 = 960 + entryDir.x * 340;
                  const d = `M ${sx0.toFixed(1)} ${sy0.toFixed(1)} Q ${mx0.toFixed(1)} ${my0.toFixed(1)} ${ex0.toFixed(1)} ${ey0.toFixed(1)}`;
                  return (
                    <>
                      <path
                        d={d}
                        stroke={form.main}
                        strokeWidth={46}
                        opacity={0.56}
                        strokeDasharray="700 1800"
                        strokeDashoffset={1800 - e * 2500}
                      />
                      <path
                        d={d}
                        stroke={form.secondary}
                        strokeWidth={16}
                        strokeDasharray="580 1800"
                        strokeDashoffset={1850 - e * 2500}
                      />
                      <path
                        d={d}
                        stroke={CAPE_WHITE}
                        strokeWidth={5}
                        strokeDasharray="460 1800"
                        strokeDashoffset={1800 - e * 2500}
                      />
                    </>
                  );
                })()}
              </g>
            )}

            {/* MODE 7: 3-PILLAR NAMEKIAN MONOLITH SHUTTER SEAMS */}
            {incType === 7 &&
              [1, 2].map((i) =>
                isHorizShutter ? (
                  <g key={`mn-h-${i}`} opacity={bell}>
                    <line
                      x1={0}
                      y1={i * 640}
                      x2={1080}
                      y2={i * 640}
                      stroke={form.main}
                      strokeWidth={20}
                      opacity={0.62}
                    />
                    <line
                      x1={0}
                      y1={i * 640}
                      x2={1080}
                      y2={i * 640}
                      stroke={CAPE_WHITE}
                      strokeWidth={4}
                    />
                  </g>
                ) : (
                  <g key={`mn-v-${i}`} opacity={bell}>
                    <line
                      x1={i * 360}
                      y1={0}
                      x2={i * 360}
                      y2={1920}
                      stroke={form.main}
                      strokeWidth={20}
                      opacity={0.62}
                    />
                    <line
                      x1={i * 360}
                      y1={0}
                      x2={i * 360}
                      y2={1920}
                      stroke={CAPE_WHITE}
                      strokeWidth={4}
                    />
                  </g>
                ),
              )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP IMPACT FLASHES FOR HELLZONE DETONATION, WEIGHTED SLAM & ORANGE AWAKENING */}
      {!isFirst &&
        ((incType === 0 && frame >= 6 && frame < 10) ||
          (incType === 1 && frame >= 6 && frame < 10) ||
          (incType === 4 && frame >= 5 && frame < 10)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 4
                  ? `radial-gradient(circle at 540px 1180px, ${WHITE} 0%, ${SHENRON_ORANGE} 48%, transparent 82%)`
                  : incType === 0
                    ? DRAGON_GOLD
                    : CAPE_WHITE,
              mixBlendMode: "screen",
              opacity:
                0.5 * (1 - clamp01((frame - (incType === 4 ? 5 : 6)) / 4.5)),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const PiccoloNamekianAura: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={OBSIDIAN} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
