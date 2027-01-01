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
  weights: ["800"],
  subsets: ["latin"],
});

// ============================================================================
// TUNE THESE TO YOUR TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat triggers a heavy Vibranium drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // disciplined bass recoil & impact vibration multiplier
const AURA = 1; // metallic sheen, rim lighting & Worthy lightning strength

// ============================================================================
// CAPTAIN AMERICA PALETTE: Stealth Navy, Vibranium Cobalt, Crimson, Titanium, Worthy Cyan
// ============================================================================
const OBSIDIAN_NAVY = "#040812";
const STEALTH_SLATE = "#152238";
const VIBRANIUM_BLUE = "#1D63ED";
const BLUE_DEEP = "#0A286B";
const SHIELD_RED = "#D91E2A";
const RED_DEEP = "#660A12";
const TITANIUM_SILVER = "#E8EEF5";
const BRUSHED_STEEL = "#94A3B8";
const WORTHY_CYAN = "#56E0FF";
const WHITE = "#FFFFFF";

// Exact 10-frame overlap for smooth non-fade transitions
const OVERLAP_FRAMES = 10;

// 6 Diverse Non-Fade Overlap Transitions:
// 0: 3D Vibranium Shield Ricochet (curved 3D shield throw -> lens impact wave reveal)
// 1: Vibranium Kinetic Absorption Pulse (concentric steel-blue & silver radial wipe)
// 2: Heavy Shield-Bash Slam (armored top-down / lateral slam + grounded tremor)
// 3: Tactical 4-Column Steel Shutter (Winter Soldier armored vertical panels)
// 4: 5-Point Star Geometric Aperture (rotating brushed titanium star mask expansion)
// 5: Worthy Thunder-Split (Act 3 climax) / 3D Card Flip with Depth Parallax (Act 1-2)
const ORDER = [3, 0, 2, 1, 4, 5];

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number =>
  t * t * t * (t * (t * 6 - 15) + 10);

type Pt = { x: number; y: number };

/**
 * Resolves exact beat state whether beatFrames is a period (number) or timestamp array.
 */
const beatClock = (frameNo: number, beats: unknown) => {
  const g = Math.max(0, frameNo - BEAT_OFFSET);
  if (Array.isArray(beats) && beats.length > 0) {
    const list = beats as number[];
    let i = -1;
    while (i + 1 < list.length && list[i + 1] <= g) i++;
    const age = i < 0 ? 999 : Math.max(0, g - list[i]);
    const toNext = i + 1 < list.length ? Math.max(0, list[i + 1] - g) : 999;
    return {
      beatNo: Math.max(0, i),
      hitAge: age,
      toNext,
      nextNo: i + 1,
    };
  }
  const bf = Math.max(1, Number(beats) || 15);
  const beatNo = Math.floor(g / bf);
  return {
    beatNo,
    hitAge: Math.max(0, g - beatNo * bf),
    toNext: Math.max(0, (beatNo + 1) * bf - g),
    nextNo: beatNo + 1,
  };
};

/**
 * Generates deterministic jagged Worthy lightning filaments via midpoint displacement.
 */
const thunderBolt = (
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
 * Refined Endgame Worthy cyan-blue lightning filament stroke (never cartoonish).
 */
const WorthyLightning: React.FC<{
  pts: Pt[];
  w?: number;
  op?: number;
}> = ({ pts, w = 1, op = 1 }) => (
  <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={op}>
    <polyline
      points={ptsStr(pts)}
      stroke={VIBRANIUM_BLUE}
      strokeWidth={22 * w}
      opacity={0.28}
    />
    <polyline
      points={ptsStr(pts)}
      stroke={WORTHY_CYAN}
      strokeWidth={7.5 * w}
      opacity={0.82}
    />
    <polyline points={ptsStr(pts)} stroke={WHITE} strokeWidth={2.2 * w} />
  </g>
);

/**
 * Builds a clean 5-point star SVG path (centered at cx, cy) for aperture mask & emblem.
 */
const starPath = (
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotDeg = 0,
): string => {
  const rad = ((rotDeg - 90) * Math.PI) / 180;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = rad + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    const cmd = i === 0 ? "M" : "L";
    pts.push(
      `${cmd} ${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`,
    );
  }
  return `${pts.join(" ")} Z`;
};

/**
 * Custom 3D-shaded rotating Vibranium Shield for Transition Mode 0.
 * Features brushed metallic radial shading, concentric crimson/titanium/navy bands,
 * embossed faceted center star, and subtle 3D foreshortening tilt during flight.
 */
const VibraniumShield3D: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  rot: number;
  tilt: number;
  op?: number;
}> = ({ id, x, y, r, rot, tilt, op = 1 }) => {
  if (r <= 2 || op <= 0.01) return null;
  const s = r / 100;
  const scaleX = Math.max(0.55, Math.cos(tilt));
  const rimShift = -Math.sin(tilt) * 10;

  return (
    <g
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(rot * 0.18).toFixed(1)}) scale(${(s * scaleX).toFixed(3)}, ${s.toFixed(3)})`}
      opacity={op}
    >
      <defs>
        <radialGradient id={`cap-red-${id}`} cx="34%" cy="30%" r="74%">
          <stop offset="0%" stopColor="#FF4B55" />
          <stop offset="48%" stopColor={SHIELD_RED} />
          <stop offset="100%" stopColor="#5C060D" />
        </radialGradient>
        <radialGradient id={`cap-silv-${id}`} cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor={TITANIUM_SILVER} />
          <stop offset="100%" stopColor="#5B697D" />
        </radialGradient>
        <radialGradient id={`cap-navy-${id}`} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="45%" stopColor="#123A8C" />
          <stop offset="100%" stopColor="#040D24" />
        </radialGradient>
        <linearGradient id={`cap-sheen-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.46" />
          <stop offset="32%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.32" />
          <stop offset="72%" stopColor="#000000" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#020612" stopOpacity="0.62" />
        </linearGradient>
        <clipPath id={`cap-clip-${id}`}>
          <circle cx="0" cy="0" r="100" />
        </clipPath>
      </defs>

      {/* Subtle Vibranium kinetic rim halo */}
      <circle r={116} fill={VIBRANIUM_BLUE} opacity={0.22} />

      {/* 3D Machined Titanium Edge Thickness */}
      <circle cx={rimShift.toFixed(1)} cy="2" r={101} fill="#334155" />

      {/* Concentric Armored Vibranium Bands */}
      <circle r={100} fill={`url(#cap-red-${id})`} />
      <circle r={81} fill={`url(#cap-silv-${id})`} />
      <circle r={62} fill={`url(#cap-red-${id})`} />
      <circle r={43} fill={`url(#cap-navy-${id})`} />

      {/* Fine Machined Concentric Grooves */}
      <g fill="none" stroke="#020612" strokeOpacity="0.42" strokeWidth="1.2">
        <circle r={81} />
        <circle r={62} />
        <circle r={43} />
      </g>

      {/* Rotating Brushed-Metal Specular Glint + Embossed Center Star */}
      <g clipPath={`url(#cap-clip-${id})`} transform={`rotate(${rot.toFixed(1)})`}>
        {/* Anisotropic brushed metal light cone */}
        <polygon
          points="-110,-28 110,-10 110,10 -110,28"
          fill={WHITE}
          opacity="0.16"
        />
        {/* Embossed Titanium 5-Point Star */}
        <path
          d={starPath(0, 0, 39, 15.5, 0)}
          fill={`url(#cap-silv-${id})`}
          stroke="#475569"
          strokeWidth="1.8"
        />
        {/* Facet ridge lines for subtle 3D bevel */}
        {[0, 1, 2, 3, 4].map((k) => {
          const a = ((-90 + k * 72) * Math.PI) / 180;
          return (
            <line
              key={k}
              x1="0"
              y1="0"
              x2={(Math.cos(a) * 38).toFixed(1)}
              y2={(Math.sin(a) * 38).toFixed(1)}
              stroke={WHITE}
              strokeWidth="1.4"
              opacity="0.72"
            />
          );
        })}
      </g>

      {/* Global Spherical Dome Shading Overlay */}
      <circle r={100} fill={`url(#cap-sheen-${id})`} />
      <circle
        r={99.2}
        fill="none"
        stroke={TITANIUM_SILVER}
        strokeWidth="2.4"
        opacity="0.82"
      />
    </g>
  );
};

/**
 * Determines the transition index for cut i:
 * - Final shot always showcases Act 3 Worthy Thunder-Split (mode 5).
 * - Other cuts cycle cleanly through the 6 non-fade transitions.
 */
const transitionAt = (i: number, total: number): number => {
  if (total > 2 && i === total - 1) return 5;
  return ORDER[(Math.max(1, i) - 1) % ORDER.length];
};

// ============================================================================
// MAIN CAPTAIN AMERICA WORTHY SCENE (ZERO-LAG 60FPS, NON-CROP CONTAIN FRAMING)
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
  const brandName = brand.name || "CAP // WORTHY";

  // ==========================================================================
  // 00. 3-ACT VISUAL PROGRESSION (Winter Soldier -> Civil War -> Endgame Worthy)
  // ==========================================================================
  const storyProg = total > 1 ? index / (total - 1) : 1;
  const act: 1 | 2 | 3 =
    isLast || storyProg >= 0.72 ? 3 : storyProg >= 0.34 ? 2 : 1;
  const isStealthAct = act === 1;
  const isLeaderAct = act === 2;
  const isWorthyAct = act === 3;

  const actAccent = isWorthyAct
    ? WORTHY_CYAN
    : isLeaderAct
      ? SHIELD_RED
      : VIBRANIUM_BLUE;
  const accent = brand.color || actAccent;

  // ==========================================================================
  // 01. HYBRID BEAT ENGINE (Zero-Latency Beat Clock + Pre-Drop Tension Build-Up)
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.1), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 6.8) : 0;

  // 7-frame pre-drop inhale: subtle zoom pull-back + brightness dip before Vibranium drop
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. 6 DIVERSE NON-FADE OVERLAP TRANSITIONS
  // ==========================================================================
  const incType = isFirst ? -1 : transitionAt(index, total);
  const nxtType = isLast || total < 2 ? -1 : transitionAt(index + 1, total);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const e = easeIO(t);
  const bell = Math.sin(t * Math.PI);
  const exit =
    nxtType < 0
      ? 0
      : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);
  const side = index % 2 === 0 ? 1 : -1;

  // Mode 5 behaves as 3D Card Flip with depth parallax in Acts 1-2, and Worthy Thunder-Split in Act 3
  const isThunderSplit = incType === 5 && isWorthyAct;
  const is3DCardFlip = incType === 5 && !isWorthyAct;

  // Selective 3D orbital depth framing on 3D Card Flip shots
  const is3DOrbitShot = is3DCardFlip && !isLast;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: 3D Vibranium Shield Ricochet flight trajectory (curves in & hits lens at t = 0.44)
  const shieldHitT = 0.44;
  const shieldFlyP = clamp01(t / 0.78);
  const shieldX =
    540 + (1 - easeOut(shieldFlyP)) * 520 * side + Math.sin(t * Math.PI * 1.4) * 110 * -side;
  const shieldY =
    1740 - easeOut(shieldFlyP) * 800 - Math.sin(shieldFlyP * Math.PI) * 180;
  const shieldR = 46 + easeIn(clamp01(t / 0.72)) * 410;
  const shieldTilt = (1 - easeOut(shieldFlyP)) * 0.85 * side;
  const shieldImpactP = clamp01((t - shieldHitT) / (1 - shieldHitT));
  const shieldRevealR = t < shieldHitT ? 0 : easeOut(shieldImpactP) * 1720;

  // Mode 1: Vibranium Kinetic Absorption Pulse radial wipe
  const pulseRevealR = easeIO(t) * 1620;

  // Mode 2: Heavy Shield-Bash Slam (alternates top-down armored slam & lateral shield bash)
  const isTopSlam = Math.floor(index / 6) % 2 === 0;
  const slamLandT = 0.56;
  const slamMoveP = easeIn(clamp01(t / slamLandT));

  // Mode 4: 5-Point Star Geometric Aperture
  const starOuterR = easeOut(t) * 2650;
  const starRot = (1 - easeOut(t)) * 54 * side;

  // Mode 5 (Act 3): Worthy Thunder-Split jagged vertical lightning spine
  const splitSpine = isThunderSplit
    ? thunderBolt(`cap-split-${index}`, { x: 580, y: -40 }, { x: 500, y: 1960 }, 135, 5)
    : [];
  const splitHalf = easeIn(t) * 860 + t * 50;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // 3D Vibranium Shield Ricochet -> circular impact wave reveal from shield hit point
      clipPath = `circle(${shieldRevealR.toFixed(1)}px at ${shieldX.toFixed(1)}px ${shieldY.toFixed(1)}px)`;
      if (t < shieldHitT) opacity = 0;
      sc = 1 + (1 - easeOut(shieldImpactP)) * 0.16;
      bright = 1 + (1 - shieldImpactP) * 0.4;
    } else if (incType === 1) {
      // Vibranium Kinetic Absorption Pulse
      clipPath = `circle(${pulseRevealR.toFixed(1)}px at 540px 960px)`;
      sc = 1.24 - easeOut(t) * 0.24;
      bright = 1 + bell * 0.35;
    } else if (incType === 2) {
      // Heavy Shield-Bash Slam (top-down or lateral)
      if (isTopSlam) {
        ty = (slamMoveP - 1) * 1920;
      } else {
        tx = (1 - slamMoveP) * 1080 * side;
      }
      sc =
        t > slamLandT
          ? 1 + Math.sin(((t - slamLandT) / (1 - slamLandT)) * Math.PI) * 0.065
          : 1.05;
    } else if (incType === 3) {
      // Tactical 4-Column Steel Shutter (Winter Soldier armored panels)
      const w = 270;
      const d = [0, 1, 2, 3]
        .map((k) => {
          const delay = k * 0.1;
          const p = easeIO(clamp01((t - delay) / (1 - delay)));
          if (p <= 0.01) return "";
          const h = p * 1920;
          const y = k % 2 === 0 ? 0 : 1920 - h;
          return `M ${k * w} ${y.toFixed(1)} h ${w + 2} v ${h.toFixed(1)} h ${-(w + 2)} Z`;
        })
        .filter(Boolean)
        .join(" ");
      clipPath = d ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - e) * 0.09;
    } else if (incType === 4) {
      // 5-Point Star Geometric Aperture
      clipPath =
        starOuterR > 3
          ? `path("${starPath(540, 960, starOuterR, starOuterR * 0.42, starRot)}")`
          : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.18;
    } else if (isThunderSplit) {
      // Act 3 Climax: Worthy Thunder-Split lightning fissure
      const leftEdge = splitSpine.map(
        (p) => `${(p.x - splitHalf).toFixed(1)}px ${p.y.toFixed(1)}px`,
      );
      const rightEdge = [...splitSpine]
        .reverse()
        .map((p) => `${(p.x + splitHalf).toFixed(1)}px ${p.y.toFixed(1)}px`);
      clipPath = `polygon(${leftEdge.concat(rightEdge).join(", ")})`;
      sc = 1 + (1 - easeOut(t)) * 0.16;
      bright = 1 + (1 - t) * 0.42;
    } else if (is3DCardFlip) {
      // Act 1-2 Surprise: Clean 3D Perspective Card Flip Entry
      const rem = 1 - easeOut(t);
      flipY = rem * 84 * side;
      flipX = rem * 12 * side;
      tx = rem * 380 * side;
      sc = 0.9 + easeOut(t) * 0.1 + bell * 0.06;
      opacity = smooth(clamp01(t * 2.2));
    }
  }

  // Grounded outgoing motion matched cleanly to the next transition
  if (exit > 0) {
    if (nxtType === 2) {
      if (Math.floor((index + 1) / 6) % 2 === 0) {
        ty += easeIn(exit) * 240;
      } else {
        tx -= easeIn(exit) * 420 * side;
      }
      bright *= 1 - exit * 0.3;
    } else if (nxtType === 0 || nxtType === 1) {
      sc *= 1 + easeIn(exit) * 0.1;
      bright *= 1 - exit * 0.22;
    } else {
      sc *= 1 + easeIn(exit) * 0.07;
      bright *= 1 - exit * 0.24;
    }
  }

  // ==========================================================================
  // 03. NON-CROP CONTAIN CAMERA + DISCIPLINED ZERO-LATENCY BASS RECOIL
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.24, 0.76, 1], [0, 0.46, 0.54, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 210, mass: 0.66 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 90 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 75 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -55 + Math.pow(exit, 2.3) * 55;
  const swerveR = enterArc * 2.8 * side - Math.pow(exit, 2.3) * 3.0 * side;

  // Subtle disciplined framing drift per shot; Finale gets a majestic slow push-in
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  if (isLast) {
    cs = 0.9 + easeOut(u) * 0.11;
  } else if (look === 1) {
    cs = 0.99 - drift * 0.05;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
  } else if (look === 3) {
    cs = 0.95;
    panY = 24 - drift * 48;
  }

  // Act 2 & 3 carry slightly heavier tactical weight than Stealth Act 1
  const actWeight = isWorthyAct ? 1.12 : isLeaderAct ? 1.06 : 0.92;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`cap-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`cap-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`cap-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`cap-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency cosine bass recoil (peaks at exact hitAge === 0)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.2 : 2.6));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.15 : 1.48)) * thumpDecay;
  const thumpPow = (isDrop ? 30 : 10.5) * actWeight * SHAKE;
  const thumpX = Math.cos(ang) * 0.72 * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.45 + 0.62) * thumpWave * thumpPow;

  // 2) Shield-impact / slam tremor synced strictly to impact frames
  const impactAge = !isFirst
    ? incType === 0
      ? frame - 4
      : incType === 2
        ? frame - 5
        : incType === 1 || isThunderSplit
          ? frame
          : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops & shield-impact frames
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.2) : 0;
  const vibAmp = (18 * vibDecay + impactVib * 16) * actWeight * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.45) * 0.68 + Math.sin(hitAge * 4.0 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.85 + 0.65) * 0.68 +
    Math.sin(hitAge * 4.55 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.2) * 0.7 + Math.sin(hitAge * 3.7 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Composed cinematic camera breathing (stabilizes during pre-drop tension)
  const calm = 1 - build * 0.8;
  const floatX = Math.sin(g * 0.068 + index * 1.2) * 3.5 * calm;
  const floatY = Math.cos(g * 0.062 + index * 1.5) * 3.5 * calm;
  const floatR = Math.sin(g * 0.05 + index) * 0.3 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    (thumpWave * (isDrop ? 1.85 : 0.5) * beatDir +
      vibWaveR * (1.25 * vibDecay + impactVib * 0.9) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 0.95 * beatDir + impactVib * 0.65 * side) * SHAKE;

  // Pre-drop inhale (-build * 0.036) -> Disciplined Vibranium zoom punch on drop
  const punch =
    kick * 0.032 + drop * 0.095 + impactVib * 0.04 - build * 0.036;
  const activeScale = (is3DOrbitShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 5 Card-Flip shots
  const orbitRy = is3DOrbitShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = is3DOrbitShot ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DOrbitShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`;

  // 3-Act Gritty Cinematic Color Grade (no negative invert(1) ever)
  const actBaseGrade = isStealthAct
    ? "contrast(1.36) saturate(0.74)" // Act 1: Cold Winter Soldier desaturated steel-navy
    : isLeaderAct
      ? "contrast(1.42) saturate(1.18)" // Act 2: High-contrast Civil War crimson & cobalt
      : "contrast(1.44) saturate(1.12)"; // Act 3: Endgame Worthy heroic contrast
  const grade = `${actBaseGrade} brightness(${(0.96 + kick * 0.05 + drop * 0.2 - build * 0.14).toFixed(2)})`;

  // Natural Crimson Red (-X) & Vibranium Blue (+X) Chromatic Split strictly on drops & impacts
  const split = drop * 34 + impactVib * 18;

  // Non-crop hero framing (full portrait preserved cleanly over quarter-res blurred fill)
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
  // 04. SIGNATURE CAPTAIN AMERICA FX (3-ACT EVOLVING ATMOSPHERE)
  // ==========================================================================
  const boltTick = Math.floor(g / 2);

  // 1) Act 3 Endgame Climax ONLY: Subtle Worthy cyan-blue lightning filaments on flanks
  const worthyBoltsOn =
    isWorthyAct && ((isDrop && hitAge < 9) || (isLast && hitAge < 5));
  const worthyBolts = worthyBoltsOn
    ? [0, 1].map((k) => {
        const s = `cap-wl-${boltTick}-${k}`;
        const left = k === 0;
        const x0 = left
          ? 24 + random(`${s}-a`) * 160
          : 896 + random(`${s}-a`) * 160;
        const x1 = left
          ? 16 + random(`${s}-b`) * 170
          : 894 + random(`${s}-b`) * 170;
        const y0 = 160 + random(`${s}-y0`) * 520;
        const y1 = y0 + 540 + random(`${s}-y1`) * 620;
        return thunderBolt(s, { x: x0, y: y0 }, { x: x1, y: y1 }, 72, 4);
      })
    : [];

  // 2) One-way Vibranium Kinetic Shockwave Ring on drops & shield impacts
  const ringAge =
    !isFirst && (incType === 0 || incType === 1) && frame >= 3 && frame < 18
      ? frame - 3
      : isDrop && hitAge < 15
        ? hitAge
        : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));

  // 3) Grounded Armored Slam Shockwave Ellipse (Mode 2 Shield-Bash landing)
  const slamWaveAge =
    !isFirst && incType === 2 && frame >= 5 && frame < 19 ? frame - 5 : -1;
  const slamWaveOn = slamWaveAge >= 0 && slamWaveAge < 14;
  const slamWaveT = slamWaveOn ? slamWaveAge / 14 : 0;
  const slamWaveEase = easeOut(clamp01(slamWaveT));

  // 4) 24 Border-Biased Battlefield Embers & Metallic Steel Sparks (center face zone 100% clear)
  const sparks = Array.from({ length: 24 }, (_, i) => {
    const seed = i * 97 + index * 41;
    const isLeft = i % 2 === 0;
    const speed = 7 + (i % 5) * 3.4 + drop * 14 + impactVib * 12;
    const y = 2000 - ((g * speed + random(`cap-ey-${seed}`) * 2100) % 2140);
    const x =
      (isLeft
        ? 14 + random(`cap-ex-${seed}`) * 185
        : 881 + random(`cap-ex-${seed}`) * 185) +
      Math.sin(g * 0.048 + i * 1.6) * 28;
    const r = 1.8 + (i % 4) * 1.15;
    const col = isWorthyAct
      ? i % 4 === 0
        ? WORTHY_CYAN
        : i % 3 === 0
          ? TITANIUM_SILVER
          : i % 2 === 0
            ? SHIELD_RED
            : VIBRANIUM_BLUE
      : isLeaderAct
        ? i % 3 === 0
          ? SHIELD_RED
          : i % 2 === 0
            ? TITANIUM_SILVER
            : VIBRANIUM_BLUE
        : i % 3 === 0
          ? TITANIUM_SILVER
          : BRUSHED_STEEL;
    return { x, y, r, col, tail: speed * 2.5 };
  });

  // 5) 14 Faint Diagonal Battlefield Ash / Smoke Streaks (borders & outer sweep, zero clutter)
  const ashStreaks = Array.from({ length: 14 }, (_, i) => {
    const seed = i * 71 + index * 29;
    const speed = 11 + (i % 4) * 5;
    const travel = (g * speed + random(`cap-as-${seed}`) * 2200) % 2300;
    const isLeft = i % 2 === 0;
    const baseX = isLeft
      ? -40 + random(`cap-ax-${seed}`) * 280
      : 820 + random(`cap-ax-${seed}`) * 280;
    const x = baseX + Math.sin(g * 0.02 + i) * 35;
    const y = 2040 - travel;
    const len = 42 + (i % 4) * 26;
    return {
      x,
      y,
      len,
      op: (isStealthAct ? 0.24 : 0.16) + drop * 0.14,
    };
  });

  // 6) Sleek Brushed-Steel / Worthy Anamorphic Metallic Lens Flare
  const flareOpacity = Math.min(
    0.88,
    (drop * 0.78 +
      impactVib * 0.62 +
      (isLast ? 0.34 + kick * 0.24 : 0) +
      (wipe && (incType === 0 || incType === 2 || isThunderSplit)
        ? bell * 0.72
        : 0)) *
      AURA,
  );

  // Subtle brushed-steel diagonal light sweep on drops, 3D flips, and finale
  const showLightSweep = is3DOrbitShot || isLast || isLeaderAct;

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: outerTransform,
          filter:
            bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
          boxShadow: is3DCardFlip
            ? `inset 0 0 0 4px ${TITANIUM_SILVER}, 0 22px 54px rgba(0,0,0,0.85)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{ backgroundColor: OBSIDIAN_NAVY, overflow: "hidden" }}
        >
          {/* QUARTER-RES BLURRED BACKDROP (270x480 SCALED 4x — STRICT 60FPS ZERO LAG) */}
          <AbsoluteFill style={{ transform: bgTransform }}>
            <div
              style={{
                width: 270,
                height: 480,
                transform: "scale(4)",
                transformOrigin: "0 0",
              }}
            >
              {photo(
                isStealthAct
                  ? "blur(7px) brightness(0.38) saturate(0.68)"
                  : "blur(7px) brightness(0.42) saturate(1.18)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle Act-Matched Tactical Backdrop Wash */}
          <AbsoluteFill
            style={{
              background: isWorthyAct
                ? `radial-gradient(ellipse at 50% 42%, ${BLUE_DEEP}66 0%, ${OBSIDIAN_NAVY}cc 78%)`
                : isLeaderAct
                  ? `linear-gradient(145deg, ${RED_DEEP}55 0%, transparent 45%, ${BLUE_DEEP}66 100%)`
                  : `radial-gradient(ellipse at 50% 38%, ${STEALTH_SLATE}88 0%, ${OBSIDIAN_NAVY}dd 78%)`,
              opacity: 0.65,
              pointerEvents: "none",
            }}
          />

          {/* NON-CROP HERO PORTRAIT + 3D DEPTH PARALLAX ON CARD-FLIP SHOTS */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {is3DOrbitShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`cap-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.85).toFixed(1)}px, ${(orbitRx * k * 1.85).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.48 - k * 0.12,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.42) saturate(1.2)")}
                </AbsoluteFill>
              ))}

            {photo(grade)}

            {/* Crisp Drop Impact Zoom-Echo */}
            {isDrop && hitAge < 7 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.34,
                  transform: `scale(${(1.035 + hitAge * 0.016).toFixed(3)})`,
                  transformOrigin: "50% 46%",
                }}
              >
                {photo("contrast(1.38) brightness(0.86)")}
              </AbsoluteFill>
            )}

            {/* Natural Crimson Red (-X) & Vibranium Blue (+X) Chromatic Split on Drops */}
            {split > 8 && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.36, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.8) hue-rotate(-52deg) brightness(0.74)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.36, split * 0.0095),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.8) hue-rotate(178deg) brightness(0.74)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* 3-Act Rim Lighting Atmosphere (Stealth Cold -> Civil War Crimson/Cobalt -> Worthy Cyan) */}
          <AbsoluteFill
            style={{
              background: isWorthyAct
                ? `linear-gradient(135deg, ${WORTHY_CYAN}3a 0%, transparent 38%, transparent 64%, ${SHIELD_RED}38 100%)`
                : isLeaderAct
                  ? `linear-gradient(135deg, ${SHIELD_RED}44 0%, transparent 38%, transparent 64%, ${VIBRANIUM_BLUE}44 100%)`
                  : `linear-gradient(155deg, ${TITANIUM_SILVER}24 0%, transparent 40%, transparent 66%, ${VIBRANIUM_BLUE}30 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(1, (0.34 + kick * 0.22 + drop * 0.28) * AURA),
              pointerEvents: "none",
            }}
          />

          {/* Gritty Cinematic Vignette (tightens subtly during pre-drop inhale) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${(48 - build * 7).toFixed(1)}%, rgba(4,8,18,${(0.46 + build * 0.14).toFixed(2)}) 78%, rgba(2,4,10,0.92) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* SVG FX: WORTHY FLANK LIGHTNING, VIBRANIUM SHOCKWAVES, ASH STREAKS & METALLIC SPARKS */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. ACT 3 ENDGAME CLIMAX: SUBTLE WORTHY CYAN LIGHTNING FILAMENTS ON FLANKS */}
              {worthyBolts.map((pts, i) => (
                <WorthyLightning
                  key={`cap-wb-${i}`}
                  pts={pts}
                  w={isDrop ? 0.95 : 0.62}
                  op={(isDrop ? Math.exp(-hitAge / 6) : kick * 0.72) * AURA}
                />
              ))}

              {/* 2. ONE-WAY VIBRANIUM KINETIC ABSORPTION SHOCKWAVE RING */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={160 + ringEase * 800}
                    fill="none"
                    stroke={BLUE_DEEP}
                    strokeWidth={38 * (1 - ringEase * 0.6)}
                    opacity={0.48}
                  />
                  <circle
                    r={160 + ringEase * 800}
                    fill="none"
                    stroke={isWorthyAct ? WORTHY_CYAN : VIBRANIUM_BLUE}
                    strokeWidth={11 * (1 - ringEase * 0.5)}
                    opacity={0.92}
                  />
                  <circle
                    r={140 + ringEase * 725}
                    fill="none"
                    stroke={TITANIUM_SILVER}
                    strokeWidth={4 * (1 - ringEase * 0.5)}
                    strokeDasharray="175 95"
                    strokeDashoffset={-g * 12 * side}
                    opacity={0.84}
                  />
                </g>
              )}

              {/* 3. GROUNDED SHIELD-BASH SLAM SHOCKWAVE (MODE 2 LANDING) */}
              {slamWaveOn && (
                <g fill="none" opacity={1 - slamWaveT}>
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={90 + slamWaveEase * 860}
                    ry={22 + slamWaveEase * 210}
                    stroke={VIBRANIUM_BLUE}
                    strokeWidth={32 * (1 - slamWaveEase * 0.6)}
                    opacity={0.55}
                  />
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={90 + slamWaveEase * 860}
                    ry={22 + slamWaveEase * 210}
                    stroke={TITANIUM_SILVER}
                    strokeWidth={4}
                  />
                </g>
              )}

              {/* 4. FAINT DIAGONAL BATTLEFIELD ASH / SMOKE STREAKS (BORDERS ONLY) */}
              {ashStreaks.map((as, i) => (
                <line
                  key={`ash-${i}`}
                  x1={as.x.toFixed(1)}
                  y1={as.y.toFixed(1)}
                  x2={(as.x + as.len * 0.55).toFixed(1)}
                  y2={(as.y - as.len).toFixed(1)}
                  stroke={TITANIUM_SILVER}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                  opacity={as.op}
                />
              ))}

              {/* 5. 24 BORDER-BIASED BATTLEFIELD EMBERS & METALLIC STEEL SPARKS */}
              {sparks.map((sp, i) => (
                <line
                  key={`sp-${i}`}
                  x1={sp.x.toFixed(1)}
                  y1={sp.y.toFixed(1)}
                  x2={sp.x.toFixed(1)}
                  y2={(sp.y + sp.tail).toFixed(1)}
                  stroke={sp.col}
                  strokeWidth={sp.r}
                  strokeLinecap="round"
                  opacity={0.82}
                />
              ))}
            </svg>
          </AbsoluteFill>

          {/* Sleek Brushed-Steel / Worthy Horizontal Anamorphic Metallic Lens Flare */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: isLast ? 860 : 912 + Math.sin(g * 0.09) * 12,
                height: 54,
                background: `linear-gradient(180deg, transparent 0%, ${(isWorthyAct ? WORTHY_CYAN : VIBRANIUM_BLUE)}66 30%, ${TITANIUM_SILVER}dd 44%, ${WHITE} 50%, ${TITANIUM_SILVER}dd 56%, ${(isWorthyAct ? WORTHY_CYAN : VIBRANIUM_BLUE)}66 70%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.32 + drop * 0.78 + impactVib * 0.55 + (isLast ? 0.25 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Brushed-Steel Diagonal Anamorphic Light Sweep */}
          {showLightSweep && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 40%, ${(isWorthyAct ? WORTHY_CYAN : TITANIUM_SILVER)}44 48%, ${WHITE}58 50%, ${VIBRANIUM_BLUE}38 53%, transparent 62%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.56 : is3DOrbitShot ? 0.5 : 0.28) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Disciplined Metallic Drop Highlight Flash */}
          <AbsoluteFill
            style={{
              background: isWorthyAct ? WORTHY_CYAN : TITANIUM_SILVER,
              mixBlendMode: "overlay",
              opacity: isDrop && hitAge < 3 ? 0.44 - hitAge * 0.13 : kick * 0.06,
              pointerEvents: "none",
            }}
          />

          {/* Clean Tactical Perimeter Hairline Border */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? TITANIUM_SILVER : actAccent}`,
              opacity: 0.3 + kick * 0.22 + drop * 0.32,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          SAFE-ZONE CLEAN WATERMARK (CIRCULAR SHIELD/STAR EMBLEM) + PROGRESS BAR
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
            backgroundColor: "rgba(4, 8, 18, 0.9)",
            borderLeft: `5px solid ${SHIELD_RED}`,
            borderRight: `3px solid ${isWorthyAct ? WORTHY_CYAN : VIBRANIUM_BLUE}`,
            transform: `scale(${(1 + kick * 0.025 + drop * 0.04).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Minimalist Circular Vibranium Shield & Star Vector Emblem */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10.5" fill={SHIELD_RED} />
            <circle cx="12" cy="12" r="8.2" fill={TITANIUM_SILVER} />
            <circle cx="12" cy="12" r="6.1" fill={SHIELD_RED} />
            <circle cx="12" cy="12" r="4.1" fill={VIBRANIUM_BLUE} />
            <path d={starPath(12, 12, 3.6, 1.5, 0)} fill={WHITE} />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: TITANIUM_SILVER,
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
          UNCLIPPED CAPTAIN AMERICA TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.85 ? (1 - t) / 0.15 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: 3D VIBRANIUM SHIELD RICOCHET + EXPANDING IMPACT WAVE */}
            {incType === 0 && (
              <g>
                {/* Expanding Vibranium Kinetic Wave on Lens Impact */}
                {shieldRevealR > 5 && (
                  <g
                    fill="none"
                    opacity={1 - easeIn(shieldImpactP) * 0.45}
                  >
                    <circle
                      cx={shieldX.toFixed(1)}
                      cy={shieldY.toFixed(1)}
                      r={shieldRevealR}
                      stroke={BLUE_DEEP}
                      strokeWidth={54 * (1 - shieldImpactP * 0.5)}
                      opacity={0.45}
                    />
                    <circle
                      cx={shieldX.toFixed(1)}
                      cy={shieldY.toFixed(1)}
                      r={shieldRevealR}
                      stroke={VIBRANIUM_BLUE}
                      strokeWidth={16 * (1 - shieldImpactP * 0.4)}
                    />
                    <circle
                      cx={shieldX.toFixed(1)}
                      cy={shieldY.toFixed(1)}
                      r={shieldRevealR}
                      stroke={TITANIUM_SILVER}
                      strokeWidth={4.5}
                    />
                  </g>
                )}

                {/* Subtle Curved Kinetic Wake Behind Flying Shield */}
                {t < 0.82 &&
                  [3, 2, 1].map((k) => {
                    const qt = clamp01(t - k * 0.045);
                    const qp = clamp01(qt / 0.78);
                    const wx =
                      540 +
                      (1 - easeOut(qp)) * 520 * side +
                      Math.sin(qt * Math.PI * 1.4) * 110 * -side;
                    const wy =
                      1740 -
                      easeOut(qp) * 800 -
                      Math.sin(qp * Math.PI) * 180;
                    const wr =
                      (46 + easeIn(clamp01(qt / 0.72)) * 410) *
                      (1 - k * 0.1);
                    return (
                      <circle
                        key={`swake-${k}`}
                        cx={wx.toFixed(1)}
                        cy={wy.toFixed(1)}
                        r={wr.toFixed(1)}
                        fill={k === 1 ? TITANIUM_SILVER : VIBRANIUM_BLUE}
                        opacity={(0.22 - k * 0.05) * clamp01((0.82 - t) / 0.35)}
                      />
                    );
                  })}

                {/* Custom 3D-Shaded Rotating Vibranium Shield */}
                {t < 0.82 && (
                  <VibraniumShield3D
                    id={`${index}`}
                    x={shieldX}
                    y={shieldY}
                    r={shieldR}
                    rot={frame * 34 * side}
                    tilt={shieldTilt}
                    op={t < 0.54 ? 1 : clamp01((0.82 - t) / 0.28)}
                  />
                )}
              </g>
            )}

            {/* MODE 1: VIBRANIUM KINETIC ABSORPTION PULSE (CONCENTRIC STEEL-BLUE & SILVER RINGS) */}
            {incType === 1 && (
              <g fill="none" opacity={bell * 1.15}>
                <circle
                  cx={540}
                  cy={960}
                  r={pulseRevealR}
                  stroke={BLUE_DEEP}
                  strokeWidth={58 * (1 - t * 0.45)}
                  opacity={0.48}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={pulseRevealR}
                  stroke={VIBRANIUM_BLUE}
                  strokeWidth={18 * (1 - t * 0.35)}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={pulseRevealR * 0.88}
                  stroke={TITANIUM_SILVER}
                  strokeWidth={7}
                  strokeDasharray="190 90"
                  opacity={0.9}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={pulseRevealR}
                  stroke={WHITE}
                  strokeWidth={4}
                />
              </g>
            )}

            {/* MODE 2: HEAVY SHIELD-BASH SLAM HORIZONTAL METALLIC STREAK */}
            {incType === 2 && t >= slamLandT - 0.06 && (
              <g opacity={clamp01((1 - t) / (1 - slamLandT + 0.06))}>
                <line
                  x1={0}
                  y1={isTopSlam ? 1710 : 960}
                  x2={1080}
                  y2={isTopSlam ? 1710 : 960}
                  stroke={VIBRANIUM_BLUE}
                  strokeWidth={34}
                  opacity={0.5}
                />
                <line
                  x1={0}
                  y1={isTopSlam ? 1710 : 960}
                  x2={1080}
                  y2={isTopSlam ? 1710 : 960}
                  stroke={TITANIUM_SILVER}
                  strokeWidth={8}
                />
                <line
                  x1={0}
                  y1={isTopSlam ? 1710 : 960}
                  x2={1080}
                  y2={isTopSlam ? 1710 : 960}
                  stroke={WHITE}
                  strokeWidth={2.5}
                />
              </g>
            )}

            {/* MODE 3: TACTICAL 4-COLUMN STEEL SHUTTER THIN BRUSHED-SILVER SEAM GLINTS */}
            {incType === 3 &&
              [1, 2, 3].map((i) => (
                <g key={`shutter-seam-${i}`} opacity={bell * 0.85}>
                  <line
                    x1={i * 270}
                    y1={0}
                    x2={i * 270}
                    y2={1920}
                    stroke={VIBRANIUM_BLUE}
                    strokeWidth={10}
                    opacity={0.42}
                  />
                  <line
                    x1={i * 270}
                    y1={0}
                    x2={i * 270}
                    y2={1920}
                    stroke={TITANIUM_SILVER}
                    strokeWidth={2.8}
                  />
                </g>
              ))}

            {/* MODE 4: 5-POINT STAR GEOMETRIC APERTURE TITANIUM RIM */}
            {incType === 4 && starOuterR > 3 && (
              <g fill="none" opacity={bell * 1.1}>
                <path
                  d={starPath(540, 960, starOuterR, starOuterR * 0.42, starRot)}
                  stroke={VIBRANIUM_BLUE}
                  strokeWidth={28}
                  strokeLinejoin="miter"
                  opacity={0.46}
                />
                <path
                  d={starPath(540, 960, starOuterR, starOuterR * 0.42, starRot)}
                  stroke={TITANIUM_SILVER}
                  strokeWidth={8}
                  strokeLinejoin="miter"
                />
                <path
                  d={starPath(540, 960, starOuterR, starOuterR * 0.42, starRot)}
                  stroke={WHITE}
                  strokeWidth={2.5}
                  strokeLinejoin="miter"
                />
              </g>
            )}

            {/* MODE 5 (ACT 3 CLIMAX): WORTHY THUNDER-SPLIT ELECTRIC-CYAN LIGHTNING FISSURE */}
            {isThunderSplit && (
              <g opacity={1 - easeIn(t) * 0.45}>
                {[-1, 1].map((sDir) => (
                  <WorthyLightning
                    key={`tsplit-${sDir}`}
                    pts={splitSpine.map((p) => ({
                      x: p.x + sDir * splitHalf,
                      y: p.y,
                    }))}
                    w={1.45}
                  />
                ))}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP IMPACT FLASH ON SHIELD RICOCHET HIT, BASH SLAM & WORTHY THUNDER-SPLIT */}
      {!isFirst &&
        ((incType === 0 && frame >= 4 && frame < 8) ||
          (incType === 2 && frame >= 5 && frame < 9) ||
          (isThunderSplit && frame < 5)) && (
          <AbsoluteFill
            style={{
              background: isThunderSplit ? WORTHY_CYAN : TITANIUM_SILVER,
              mixBlendMode: "screen",
              opacity:
                0.38 *
                (1 -
                  clamp01(
                    (frame -
                      (incType === 0 ? 4 : incType === 2 ? 5 : 0)) /
                      4.5,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const CaptainAmericaWorthy: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={OBSIDIAN_NAVY}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);