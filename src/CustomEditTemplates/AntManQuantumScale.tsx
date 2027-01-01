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
// TUNE THESE TO YOUR DARK CINEMATIC PHONK / TRAP-HYBRID BASS TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat triggers a seismic Giant-Man / Quantum drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // disciplined micro-step & seismic slam power (0.75 calmer, 1.25 brutal)
const AURA = 1.18; // Pym molecular rings, quantum astrolabe & border particle intensity
const SURPRISE_EVERY = 4; // triggers a 3D Orbital Scale-Shift Card Flip shot
// ============================================================================
// ANT-MAN FOUR-ACT PALETTE: Heist Crimson -> Giant Cobalt -> Quantum Prism -> Doomsday Embers
// ============================================================================
const OBSIDIAN = "#06070B";
const SLATE_VOID = "#0A0E16";
const PYM_RED = "#E11D2E";
const PYM_RED_HOT = "#FF1F4B";
const PYM_RED_DEEP = "#5E0712";
const TITANIUM_SILVER = "#DCE4EE";
const BRUSHED_STEEL = "#64748B";
const GROW_BLUE = "#2563EB";
const GROW_BLUE_HOT = "#4F9BFF";
const GROW_BLUE_DEEP = "#0C2260";
const QUANTUM_CYAN = "#00E5FF";
const MULTIVERSE_VIOLET = "#9333EA";
const QUANTUM_AMBER = "#FFB020";
const GOLD_DEEP = "#6B4200";
const DOOM_EMERALD = "#10B981";
const CASSIE_GOLD = "#F5C542";
const PURE_WHITE = "#F8FBFF";
// Exact 10-frame active overlap (~1/3 sec at 30fps) so shots shrink, expand, clone & warp together
const OVERLAP_FRAMES = 10;
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
type Pt = { x: number; y: number };
/**
 * Resolves which of Scott Lang's 4 MCU eras a shot belongs to:
 * 1: Heist Grit & Subatomic Drop (Ant-Man 2015)
 * 2: Titan Emergence & Time Heist (Civil War, Ant-Man & the Wasp, Endgame)
 * 3: Probability Storm & Subatomic Overload (Quantumania 2023)
 * 4: Father's Final Stand & Infinite Scale (Avengers: Doomsday Climax)
 */
const actAt = (i: number, total: number): 1 | 2 | 3 | 4 => {
  if (total <= 1 || i === total - 1) return 4;
  const p = i / (total - 1);
  if (p < 0.25) return 1;
  if (p < 0.52) return 2;
  if (p < 0.78) return 3;
  return 4;
};
// 8 Bespoke Ant-Man Signature Transitions:
// 0: Red Pym Disc Shrink-Implosion (3D crimson disc slice -> subatomic pinpoint -> red ring snap)
// 1: Blue Pym Disc Giant-Man Expansion (electric-blue disc -> colossal >100% slam + ground ellipse)
// 2: Subatomic Quantum-Tunnel Dive (concentric hex/circle tunnel rings rushing hyper-speed)
// 3: Probability Storm Clone-Merge (4-5 staggered translucent clones collapse into solid hero)
// 4: Helmet Visor Shutter & Red LED Lock (curved titanium blades slam -> crimson scanline -> pop open)
// 5: Pym-Particle Molecular Dispersion (diagonal wave of shrinking/expanding hex/square micro-cells)
// 6: Swarm Vector Whip-Stream (streamlined crimson-gold micro-streaks whip diagonally in curved vortex)
// 7: 3D Orbital Scale-Shift Card Flip (surprise 3D perspective launch from tiny depth + Z-particles)
const SKILL_ORDER = [0, 1, 4, 2, 3, 5, 6];
const isSurprise3D = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;
const transitionAt = (i: number, total: number): number => {
  if (i <= 0) return -1;
  // Finale enters cleanly through a glowing Helmet Visor Shutter (Mode 4)
  if (total > 2 && i === total - 1) return 4;
  if (isSurprise3D(i, total)) return 7;
  return SKILL_ORDER[(i - 1) % SKILL_ORDER.length];
};
/**
 * Resolves exact beat timing whether beatFrames is a numeric period or an array of beat frames.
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
// ============================================================================
// GEOMETRY & 3D VECTOR HELPERS (PYM DISCS, HEX RINGS, MOLECULAR CELLS, PLASMA)
// ============================================================================
/**
 * Generates a regular hexagonal SVG path centered at (cx, cy).
 */
const hexPath = (cx: number, cy: number, r: number, rotDeg = 0): string => {
  const rad = (rotDeg * Math.PI) / 180;
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = rad + (i * Math.PI) / 3;
    const cmd = i === 0 ? "M" : "L";
    return `${cmd} ${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  });
  return `${pts.join(" ")} Z`;
};
/**
 * Builds a micro-grid of hexagonal/square cells that expand in a diagonal atomic wave
 * radiating from a corner impact point for Mode 5 (Pym-Particle Molecular Dispersion).
 */
const buildMolecularGridPath = (
  t: number,
  side: number,
): { clipD: string; activeEdgeD: string } => {
  const cols = 6;
  const rows = 10;
  const cw = 1080 / cols;
  const ch = 1920 / rows;
  const originX = side > 0 ? 0 : 1080;
  const originY = 0;
  const maxDist = Math.hypot(1080, 1920);
  const clipParts: string[] = [];
  const edgeParts: string[] = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cx = (c + 0.5) * cw;
      const cy = (r + 0.5) * ch;
      const distNorm = Math.hypot(cx - originX, cy - originY) / maxDist;
      const delay = distNorm * 0.54;
      const localP = clamp01((t - delay) / 0.44);
      if (localP <= 0.01) continue;
      const s = easeOut(localP) * 1.03;
      const hw = cw * 0.5 * s;
      const hh = ch * 0.5 * s;
      const d = `M ${(cx - hw).toFixed(1)} ${(cy - hh).toFixed(1)} h ${(hw * 2).toFixed(1)} v ${(hh * 2).toFixed(1)} h ${(-hw * 2).toFixed(1)} Z`;
      clipParts.push(d);
      if (localP < 0.94) {
        edgeParts.push(d);
      }
    }
  }
  return {
    clipD: clipParts.join(" "),
    activeEdgeD: edgeParts.join(" "),
  };
};
/**
 * Generates jagged Act 3 Quantum plasma arc vertices via midpoint displacement.
 */
const quantumArcPts = (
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
    const segs = pts.length - 1;
    for (let i = 0; i < segs; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const env = Math.sin(((i + 0.5) / segs) * Math.PI);
      const off =
        (random(`${seed}-${it}-${i}`) - 0.5) * 2 * disp * (0.28 + env * 0.85);
      next.push(
        {
          x: (p.x + q.x) / 2 - ((q.y - p.y) / len) * off,
          y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.54;
  }
  return pts;
};
const taperedPlasmaPoly = (pts: Pt[], maxHalfW: number): string => {
  if (pts.length < 2) return "";
  const left: string[] = [];
  const right: string[] = [];
  const n = pts.length - 1;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const hw = Math.max(0.3, maxHalfW * Math.pow(Math.sin(k * Math.PI), 0.72));
    const p = pts[i];
    left.push(`${(p.x + nx * hw).toFixed(1)},${(p.y + ny * hw).toFixed(1)}`);
    right.unshift(
      `${(p.x - nx * hw).toFixed(1)},${(p.y - ny * hw).toFixed(1)}`,
    );
  }
  return left.concat(right).join(" ");
};
const QuantumPlasmaArc: React.FC<{
  pts: Pt[];
  outer: string;
  mid: string;
  w?: number;
  op?: number;
}> = ({ pts, outer, mid, w = 1, op = 1 }) => {
  if (op <= 0.01 || pts.length < 2) return null;
  return (
    <g opacity={op}>
      <polygon
        points={taperedPlasmaPoly(pts, 16 * w)}
        fill={outer}
        opacity={0.2}
      />
      <polygon
        points={taperedPlasmaPoly(pts, 7 * w)}
        fill={mid}
        opacity={0.86}
      />
      <polygon
        points={taperedPlasmaPoly(pts, 2.2 * w)}
        fill={PURE_WHITE}
        opacity={0.96}
      />
    </g>
  );
};
/**
 * Custom 3D-shaded Pym Disc (Red = Shrink, Blue = Grow) with machined chrome bevel,
 * concentric Pym energy grooves, glowing molecular core, and perspective foreshortening.
 */
const PymDisc3D: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  rot: number;
  tilt: number;
  kind: "red" | "blue";
  op?: number;
}> = ({ id, x, y, r, rot, tilt, kind, op = 1 }) => {
  if (r <= 2 || op <= 0.01) return null;
  const s = r / 100;
  const scaleX = Math.max(0.38, Math.cos(tilt));
  const rimShift = -Math.sin(tilt) * 14;
  const mainCol = kind === "red" ? PYM_RED_HOT : GROW_BLUE_HOT;
  const deepCol = kind === "red" ? PYM_RED_DEEP : GROW_BLUE_DEEP;
  return (
    <g
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(rot * 0.25).toFixed(1)}) scale(${(s * scaleX).toFixed(3)}, ${s.toFixed(3)})`}
      opacity={op}
    >
      <defs>
        <radialGradient id={`pym-chrome-${id}`} cx="32%" cy="28%" r="74%">
          <stop offset="0%" stopColor={PURE_WHITE} />
          <stop offset="46%" stopColor={TITANIUM_SILVER} />
          <stop offset="86%" stopColor="#475569" />
          <stop offset="100%" stopColor="#1E293B" />
        </radialGradient>
        <radialGradient id={`pym-core-${id}`} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor={PURE_WHITE} />
          <stop offset="38%" stopColor={mainCol} />
          <stop offset="100%" stopColor={deepCol} />
        </radialGradient>
      </defs>
      ​{/* Outer Pym Particle Halo */}
      <circle r={126} fill={mainCol} opacity={0.28} />​
      {/* Machined 3D Rim Thickness */}
      <circle cx={rimShift.toFixed(1)} cy="3" r={101} fill="#334155" />​
      {/* Brushed Titanium Disc Chassis */}
      <circle r={100} fill={`url(#pym-chrome-${id})`} />
      <circle r={82} fill="#0F172A" />​
      {/* Glowing Pym Ring & Rotating Molecular Segments */}
      <g transform={`rotate(${rot.toFixed(1)})`}>
        <circle
          r={70}
          fill="none"
          stroke={mainCol}
          strokeWidth={11}
          strokeDasharray="62 24"
        />
        <circle
          r={70}
          fill="none"
          stroke={PURE_WHITE}
          strokeWidth={2.6}
          strokeDasharray="62 24"
          opacity={0.85}
        />
        {/* 4 Radial Pym Emitter Fins */}
        {[0, 90, 180, 270].map((deg) => (
          <rect
            key={deg}
            x="-6"
            y="-94"
            width="12"
            height="26"
            rx="2"
            fill={TITANIUM_SILVER}
            transform={`rotate(${deg})`}
          />
        ))}
      </g>
      ​{/* Blazing Central Pym Particle Core */}
      <circle r={42} fill={`url(#pym-core-${id})`} />
      <circle
        r={42}
        fill="none"
        stroke={PURE_WHITE}
        strokeWidth={2.2}
        opacity={0.85}
      />
      <circle r={16} fill={PURE_WHITE} opacity={0.94} />
    </g>
  );
};
// ============================================================================
// SWARM VECTOR WHIP-STREAM CURVE GEOMETRY (MODE 6 — SLEEK MICRO-STREAK VORTEX)
// ============================================================================
const swarmCurvePt = (q: number, dir: number, laneOffset: number): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * -200 +
    3 * m * m * q * 480 +
    3 * m * q * q * 760 +
    q * q * q * 1280;
  const y =
    m * m * m * (1660 + laneOffset) +
    3 * m * m * q * (1180 + laneOffset * 0.65) +
    3 * m * q * q * (540 + laneOffset * 0.55) +
    q * q * q * (140 + laneOffset);
  return { x: dir > 0 ? x : 1080 - x, y };
};
// ============================================================================
// MAIN ANT-MAN QUANTUM SCALE SCENE (ZERO-LAG 60FPS, NON-CROP CONTAIN FRAMING)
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
  const brandName = brand.name || "ANT-MAN // PYM";
  // ==========================================================================
  // 00. FOUR-ACT MCU EVOLUTION
  //     Act 1: 2015 Heist -> Act 2: Giant-Man/Endgame ->
  //     Act 3: Quantumania Probability Storm -> Act 4: Avengers Doomsday Stand
  // ==========================================================================
  const act = actAt(index, total);
  const isAct1 = act === 1;
  const isAct2 = act === 2;
  const isAct3 = act === 3;
  const isAct4 = act === 4;
  const actPrimary = isAct1
    ? PYM_RED
    : isAct2
      ? GROW_BLUE_HOT
      : isAct3
        ? QUANTUM_CYAN
        : PYM_RED;
  const actSecondary = isAct1
    ? TITANIUM_SILVER
    : isAct2
      ? PYM_RED
      : isAct3
        ? MULTIVERSE_VIOLET
        : CASSIE_GOLD;
  const accent = brand.color || (isAct3 ? QUANTUM_CYAN : PYM_RED);
  // ==========================================================================
  // 01. HYBRID BEAT ENGINE & PRE-DROP SUBATOMIC SHRINK INHALE
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;
  const kick = Math.max(Math.exp(-hitAge / 2.9), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 6.8) * (isLast ? 0.45 : 1) : 0;
  // 7-frame pre-drop inhale: shrinks scale inward & tightens Pym rings around center
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;
  // ==========================================================================
  // 02. EIGHT BESPOKE ANT-MAN PYM & QUANTUM SIGNATURE TRANSITIONS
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
      : interpolate(
          frame,
          [duration, duration + OVERLAP_FRAMES],
          [0, 1],
          CLAMP,
        );
  const side = index % 2 === 0 ? 1 : -1;
  // Selective 3D Orbital Scale-Shift Card Flip on Mode 7 surprise shots
  const is3DScaleShot = isSurprise3D(index, total);
  // Micro-to-Macro Velocity Ramps: contrast frantic agile cuts with heavy Giant-Man / emotional holds
  const isTitanHold = isLast || isAct4 || (isAct2 && index % 2 === 1);
  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;
  // Mode 0: Red Pym Disc Shrink-Implosion (disc slices diagonally -> sucks to pinpoint -> snaps open at t=0.40)
  const redHitT = 0.4;
  const redDiscP = easeOut(clamp01(t / 0.62));
  const redDiscX = side > 0 ? -160 + redDiscP * 1400 : 1240 - redDiscP * 1400;
  const redDiscY = 1480 - redDiscP * 1040;
  const redOpenP = clamp01((t - redHitT) / (1 - redHitT));
  const redRevealR = t < redHitT ? 0 : easeOut(redOpenP) * 1760;
  // Mode 1: Blue Pym Disc Giant-Man Expansion (blue disc edge flash -> explodes past 100% into colossal slam!)
  const blueHitT = 0.24;
  const blueGrowP = clamp01((t - blueHitT) / (1 - blueHitT));
  const blueOvershoot =
    t < blueHitT
      ? 0.08
      : blueGrowP < 0.62
        ? 0.14 + easeOut(blueGrowP / 0.62) * 1.12 // Explodes violently up to 1.26x titan scale!
        : 1.26 - easeIO((blueGrowP - 0.62) / 0.38) * 0.26; // Slams cleanly back to 1.0x!
  // Mode 2: Subatomic Quantum-Tunnel Dive (concentric hex/circular rings rush past camera)
  const tunnelR = easeIn(t) * 1780 + t * 80;
  // Mode 3: Probability Storm Clone-Merge (4-5 staggered clones vibrate then collapse at t = 0.64!)
  const mergeSnapT = 0.64;
  const mergeCollapse = easeIn(clamp01(t / mergeSnapT));
  // Mode 4: Helmet Visor Shutter & Red LED Lock (blades slam shut t=0..0.34 -> LED flash -> pop open!)
  const visorLockT = 0.36;
  const visorCloseP = easeIn(clamp01(t / visorLockT));
  const visorOpenP = easeOut(clamp01((t - visorLockT) / (1 - visorLockT)));
  const visorInsetV = t < visorLockT ? 50 : Math.max(0, 50 - visorOpenP * 51);
  // Mode 5: Pym-Particle Molecular Dispersion (diagonal atomic cell wave)
  const molData =
    incType === 5 && wipe && t < 0.999
      ? buildMolecularGridPath(t, side)
      : { clipD: "", activeEdgeD: "" };
  // Mode 6: Swarm Vector Whip-Stream diagonal reveal front
  const swarmFront = interpolate(easeOut(t), [0, 1], [-520, 1620], CLAMP);
  const is3DCardWipe = wipe && incType === 7;
  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Red Pym Disc Shrink-Implosion -> crisp red shockwave snap open
      clipPath = `circle(${redRevealR.toFixed(1)}px at 540px 960px)`;
      if (t < redHitT) opacity = 0;
      sc = 0.45 + easeOut(redOpenP) * 0.55;
      bright = 1 + (1 - redOpenP) * 0.48;
    } else if (incType === 1) {
      // Blue Pym Disc Giant-Man Expansion -> microscopic to colossal titan slam!
      if (t < blueHitT) {
        opacity = 0;
      } else {
        sc = blueOvershoot;
        ty = (1 - easeOut(blueGrowP)) * 180;
        opacity = clamp01(blueGrowP * 4.5);
        bright = 1 + (1 - blueGrowP) * 0.44;
      }
    } else if (incType === 2) {
      // Subatomic Quantum-Tunnel Dive -> hexagonal portal expands through center pixel
      clipPath =
        tunnelR > 4
          ? `path("${hexPath(540, 960, tunnelR, (1 - t) * 48 * side)}")`
          : "inset(100%)";
      sc = 0.35 + easeOut(t) * 0.65;
      rot = (1 - easeOut(t)) * 18 * side;
      bright = 1 + bell * 0.38;
    } else if (incType === 3) {
      // Probability Storm Clone-Merge -> main hero locks in solid right as variants collapse!
      if (t < mergeSnapT) {
        const rem = 1 - mergeCollapse;
        tx = Math.sin(frame * 3.9) * rem * 42 * side;
        sc = 0.88 + mergeCollapse * 0.14;
        opacity = 0.25 + mergeCollapse * 0.75;
      } else {
        const post = easeOut((t - mergeSnapT) / (1 - mergeSnapT));
        sc = 1.12 - post * 0.12;
        bright = 1 + (1 - post) * 0.46;
      }
    } else if (incType === 4) {
      // Helmet Visor Shutter & Red LED Lock -> vertical mechanical slit pops open!
      clipPath = `inset(${visorInsetV.toFixed(2)}% 0% ${visorInsetV.toFixed(2)}% 0%)`;
      if (t < visorLockT) opacity = 0;
      sc = 1 + (1 - visorOpenP) * 0.12;
      bright = 1 + (1 - visorOpenP) * 0.36;
    } else if (incType === 5) {
      // Pym-Particle Molecular Dispersion -> diagonal micro-cell re-bonding
      clipPath = molData.clipD ? `path("${molData.clipD}")` : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.1;
      bright = 1 + bell * 0.24;
    } else if (incType === 6) {
      // Swarm Vector Whip-Stream diagonal curved clear
      if (side > 0) {
        clipPath = `polygon(-380px 1920px, -380px 0px, ${(swarmFront - 240).toFixed(1)}px 0px, ${(swarmFront + 340).toFixed(1)}px 1920px)`;
      } else {
        const inv = 1080 - swarmFront;
        clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 240).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
      }
      sc = 1 + (1 - easeOut(t)) * 0.14;
      rot = (1 - easeOut(t)) * -5 * side;
    } else if (incType === 7) {
      // 3D Orbital Scale-Shift Card Flip -> launches from tiny tilted depth straight forward!
      const settle = easeOut(t);
      const rem = 1 - settle;
      flipY = rem * 88 * side;
      flipX = rem * -24;
      tx = rem * 380 * side;
      ty = rem * 220 - bell * 120;
      sc = 0.22 + settle * 0.78 + bell * 0.08;
      opacity = smooth(clamp01(t * 2.5));
    }
  }
  // Reactive outgoing physics matched strictly to Ant-Man's scale-shifting transitions!
  if (exit > 0) {
    if (nxtType === 0) {
      // Red Pym Disc Shrink-Implosion violently sucks outgoing photo down to a subatomic pinpoint!
      const shrinkP = easeIn(clamp01(exit / 0.65));
      sc *= Math.max(0.04, 1 - shrinkP * 0.96);
      rot += shrinkP * 24 * side;
      bright *= 1 + shrinkP * 0.6;
    } else if (nxtType === 1) {
      // Blue Pym Disc Giant-Man Expansion shakes outgoing downward under sudden mass
      sc *= 1 + easeIn(exit) * 0.18;
      bright *= 1 - exit * 0.28;
    } else if (nxtType === 2) {
      // Quantum-Tunnel Dive pulls outgoing hyper-fast into the center pixel
      sc *= 1 + easeIn(exit) * 0.68;
      rot -= easeIn(exit) * 14 * side;
      bright *= 1 + exit * 0.25;
    } else if (nxtType === 3) {
      // Probability Storm outgoing vibrates as quantum variants fracture off it
      tx += Math.sin(frame * 4.4) * exit * 26;
      bright *= 1 - exit * 0.22;
    } else if (nxtType === 4) {
      // Helmet Visor Shutter calmly dims behind closing titanium blades
      sc *= 1 - easeIn(exit) * 0.05;
      bright *= 1 - exit * 0.35;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.22;
    }
  }
  // ==========================================================================
  // 03. EXTREME SCALE WHIPLASH CAMERA: MICRO-STEP KICKS vs SEISMIC GIANT-MAN SLAMS
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Micro-to-Macro velocity ramps: snappy agile glides vs heavy monumental slow-mo holds
  const drift = isTitanHold
    ? easeIO(u)
    : interpolate(u, [0, 0.18, 0.82, 1], [0, 0.44, 0.56, 1], CLAMP);
  const land = spring({
    frame,
    fps,
    config: isTitanHold
      ? { damping: 20, stiffness: 185, mass: 0.78 } // Monumental titan mass settle
      : { damping: 14.5, stiffness: 245, mass: 0.52 }, // Agile micro-scale snap
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 86 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 70 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -46 + Math.pow(exit, 2.3) * 46;
  const swerveR = enterArc * 2.6 * side - Math.pow(exit, 2.3) * 2.8 * side;
  // Deliberate Framing Variety: tight helmet/eye punches, low-angle Giant-Man tilts & clean portraits
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  let baseTilt = 0;
  if (isLast) {
    // Finale: unhurried, deeply emotional slow push-in
    cs = 0.88 + smooth(u) * 0.13;
  } else if (look === 1) {
    cs = 1.0 - drift * 0.05; // Tight intense helmet/visor punch pulling out slightly
    panY = 16 - drift * 24;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
    baseTilt = isAct2 ? -1.8 * side : -1.0 * side; // Low-angle Giant-Man monumental tilt
  } else if (look === 3) {
    cs = 0.94 + drift * 0.05;
    panY = 22 - drift * 44; // Rising vertical low-angle hero sweep
  }
  // Act 2 Giant-Man carries heaviest seismic mass; Finale softens to emotional poise
  const massMult = isLast ? 0.48 : isAct2 ? 1.18 : isAct3 ? 1.08 : 0.96;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`am-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`am-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`am-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`am-phr-${beatNo}`) * Math.PI * 2;
  // 1) Zero-latency impact recoil:
  //    - Normal beats: agile "micro-step" snap (crisp, fast decay, zero sluggish wobble)
  //    - 4th-beat drops: colossal downward Giant-Man seismic slam!
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.6 : 2.3));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.08 : 1.56)) * thumpDecay;
  const thumpPow = (isDrop ? 38 : 11) * massMult * SHAKE;
  const thumpX = Math.cos(ang) * (isDrop ? 0.56 : 0.78) * thumpWave * thumpPow;
  // Strong downward bias on drops to mimic a 65-foot Giant-Man footfall!
  const thumpY =
    (isDrop ? Math.sin(ang) * 0.28 + 0.84 : Math.sin(ang) * 0.45 + 0.45) *
    thumpWave *
    thumpPow;
  // 2) Transition slam impulse synced to Blue-Disc Expansion (frame 5), Clone-Merge (frame 6), Red-Disc (frame 4)
  const impactAge = !isFirst
    ? incType === 1
      ? frame - 5
      : incType === 3
        ? frame - 6
        : incType === 0 || incType === 4
          ? frame - 4
          : incType === 2 || incType === 6
            ? frame
            : -1
    : -1;
  const isGiantSlamImpact =
    !isFirst && incType === 1 && impactAge >= 0 && impactAge < 12;
  const impactVib =
    impactAge >= 0 && impactAge < 11 ? Math.exp(-impactAge / 3.5) : 0;
  // 3) Smooth decoupled 2D seismic vibration STRICTLY on 4th-beat drops & Giant-Man/Clone slams (zero buzz)
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.4) : 0;
  const vibAmp =
    (21 * vibDecay + impactVib * (incType === 1 ? 24 : 15)) * massMult * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.35) * 0.68 + Math.sin(hitAge * 3.85 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.75 + 0.65) * 0.68 + Math.sin(hitAge * 4.4 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.15) * 0.7 + Math.sin(hitAge * 3.6 + phR) * 0.3;
  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;
  // 4) Composed breathing float between beats (coils still during pre-drop subatomic shrink)
  const calm = 1 - build * 0.86;
  const floatX = Math.sin(g * 0.064 + index * 1.2) * 3.2 * calm;
  const floatY = Math.cos(g * 0.056 + index * 1.5) * 3.2 * calm;
  const floatR = Math.sin(g * 0.046 + index) * 0.26 * calm;
  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    baseTilt +
    (thumpWave * (isDrop ? 2.1 : 0.65) * beatDir +
      vibWaveR * (1.3 * vibDecay + impactVib * 0.9) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 1.0 * beatDir + impactVib * 0.68 * side) * SHAKE;
  // Extreme Scale Fisheye / Barrel Lens Punch strictly on Blue-Disc Giant-Man slams & major drops!
  const barrelSwell =
    (drop * 0.055 + (isGiantSlamImpact ? impactVib * 0.075 : 0)) *
    (isLast ? 0.3 : 1);
  // Pre-drop subatomic shrink (-build * 0.054) -> explosive macro detonation outward!
  const punch =
    kick * 0.03 + drop * 0.07 + barrelSwell + impactVib * 0.042 - build * 0.054;
  const activeScale = (is3DScaleShot ? 0.9 + drift * 0.05 : cs) + punch;
  // Selective 3D orbital tilt on Mode 7 Surprise Card-Flip shots
  const orbitRy = is3DScaleShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = is3DScaleShot ? 8 - drift * 16 : 0;
  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DScaleShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.32).toFixed(1)}px, ${(-camY * 0.32).toFixed(1)}px) scale(1.36)`;
  // ==========================================================================
  // 04. FOUR-ACT CINEMATIC GRADING + 1-2 FRAME MONOCHROME-CRIMSON IMPACT POPS
  // ==========================================================================
  // Ultra-brief 1-2 frame high-contrast impact frame strictly on peak Giant-Man & Probability slams
  const isPeakDropSnap =
    !isLast && (isAct2 || isAct3) && isDrop && beatNo % 8 === 0 && hitAge < 1.5;
  const isSlamImpactFrame =
    !isFirst &&
    ((incType === 1 && frame === 5) || (incType === 3 && frame === 6));
  const isImpactPopFrame = isPeakDropSnap || isSlamImpactFrame;
  const actBaseGrade = isAct1
    ? "contrast(1.38) saturate(0.84)" // Act 1: Sleek San Francisco heist grit
    : isAct2
      ? "contrast(1.42) saturate(1.18)" // Act 2: High-contrast Giant-Man & Endgame heroism
      : isAct3
        ? "contrast(1.44) saturate(1.32)" // Act 3: Electric Quantumania psychedelic HDR
        : "contrast(1.34) saturate(0.96)"; // Act 4: Haunting monumental Doomsday cinema
  const grade = isImpactPopFrame
    ? "grayscale(1) contrast(2.2) brightness(1.06)"
    : `${actBaseGrade} brightness(${(0.96 + kick * 0.05 + drop * 0.2 - build * 0.14).toFixed(2)})`;
  // Tight Red/Cyan or Prismatic Chromatic Edge Split strictly on high-energy drops & slams
  const split = isLast ? drop * 14 : drop * 36 + impactVib * 20;
  // Non-crop hero framing (preserves antennae, Giant-Man silhouette & Quantum vistas 100%)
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
  // 05. HEAVY STACKED VFX ARSENAL (DISCIPLINED HIERARCHY, CENTER ZONE CLEAR)
  // ==========================================================================
  const boltTick = Math.floor(g / 2);
  // 1) Act 3 Quantum Realm Plasma Arcs flickering along outer flanks on drops & beats
  const quantumBoltsOn =
    isAct3 && ((isDrop && hitAge < 8) || (beatNo % 2 === 0 && hitAge < 4));
  const quantumFlankArcs = quantumBoltsOn
    ? [0, 1].map((k) => {
        const s = `am-qa-${boltTick}-${k}`;
        const isLeft = k === 0;
        const x0 = isLeft
          ? 20 + random(`${s}-a`) * 165
          : 1060 - random(`${s}-a`) * 165;
        const x1 = isLeft
          ? 14 + random(`${s}-b`) * 175
          : 1066 - random(`${s}-b`) * 175;
        const y0 = 150 + random(`${s}-y0`) * 480;
        const y1 = y0 + 560 + random(`${s}-y1`) * 640;
        return {
          pts: quantumArcPts(s, { x: x0, y: y0 }, { x: x1, y: y1 }, 74, 4),
          isCyan: k === 0,
        };
      })
    : [];
  // 2) Grounded Horizontal Giant-Man Footfall Shockwave Ellipse (Mode 1 & Act 2 Drops)
  const footfallAge =
    !isFirst && incType === 1 && frame >= 5 && frame < 20
      ? frame - 5
      : isAct2 && isDrop && hitAge < 15
        ? hitAge
        : -1;
  const footfallOn = footfallAge >= 0 && footfallAge < 15;
  const footfallT = footfallOn ? footfallAge / 15 : 0;
  const footfallEase = easeOut(clamp01(footfallT));
  // 3) Radial Pym / Quantum Shockwave Ring on drops & Red-Disc / Clone-Merge snaps
  const ringAge =
    !isFirst && incType === 0 && frame >= 4 && frame < 19
      ? frame - 4
      : !isFirst && incType === 3 && frame >= 6 && frame < 20
        ? frame - 6
        : isDrop && hitAge < 15
          ? hitAge
          : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));
  // 4) Dynamic Particle Atmosphere per Act (border-biased, zero face clutter):
  //    Act 1: Crisp floating crimson/silver molecular sparks
  //    Act 2: Seismic rising dust debris + diagonal white battlefield sparks
  //    Act 3: Swirling subatomic cyan/violet/amber quantum sparks
  //    Act 4: Solemn upward-drifting warm gold-and-crimson embers
  const particleCount = isAct3 ? 34 : isAct2 ? 28 : 24;
  const borderParticles = Array.from({ length: particleCount }, (_, i) => {
    const seed = i * 97 + index * 43;
    const isLeft = i % 2 === 0;
    const speed = isLast
      ? 3.2 + (i % 4) * 1.5
      : isAct3
        ? 9.5 + (i % 5) * 3.8 + drop * 15
        : isAct2
          ? 8.5 + (i % 5) * 3.5 + drop * 14
          : 5.8 + (i % 4) * 2.4 + drop * 10;
    const y = 2000 - ((g * speed + random(`am-py-${seed}`) * 2120) % 2160);
    const x =
      (isLeft
        ? 14 + random(`am-px-${seed}`) * 184
        : 882 + random(`am-px-${seed}`) * 184) +
      Math.sin(g * 0.048 + i * 1.6) * 28;
    const size = 1.9 + (i % 4) * 1.25;
    const col = isAct1
      ? i % 3 === 0
        ? TITANIUM_SILVER
        : i % 2 === 0
          ? PYM_RED
          : QUANTUM_AMBER
      : isAct2
        ? i % 3 === 0
          ? PURE_WHITE
          : i % 2 === 0
            ? GROW_BLUE_HOT
            : PYM_RED
        : isAct3
          ? i % 4 === 0
            ? QUANTUM_AMBER
            : i % 3 === 0
              ? MULTIVERSE_VIOLET
              : i % 2 === 0
                ? QUANTUM_CYAN
                : PYM_RED_HOT
          : i % 4 === 0
            ? TITANIUM_SILVER
            : i % 2 === 0
              ? CASSIE_GOLD
              : PYM_RED;
    return { x, y, size, col, tail: speed * 2.4, isDot: isAct3 || isAct4 };
  });
  // 5) Probability Ghost Echoes intensity on drops & Act 3 beats (translucent red/cyan clones)
  const probEchoPower =
    !isLast && (isAct3 || drop > 0.25)
      ? Math.max(drop * 0.65, isAct3 ? kick * 0.34 : 0)
      : 0;
  // 6) Anamorphic Pym Visor Flare along the top-third helmet visor axis!
  const flareOpacity = Math.min(
    0.9,
    (drop * 0.82 +
      impactVib * 0.62 +
      (isLast ? 0.32 + kick * 0.16 : 0) +
      (wipe &&
      (incType === 0 || incType === 1 || incType === 3 || incType === 4)
        ? bell * 0.78
        : 0)) *
      AURA,
  );
  // 7) Quiet Loop-Friendly Shadow Fade on final 12 frames of the finale shot
  const loopFade = isLast
    ? smooth(
        interpolate(
          frame,
          [Math.max(0, duration - 12), duration],
          [0, 1],
          CLAMP,
        ),
      )
    : 0;
  // Pre-drop shrinking molecular ring radius (pulls tight inward during build, bursts on drop!)
  const pymHaloScale = 1 - build * 0.24 + kick * 0.04 + drop * 0.12;
  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* MODE 3: PROBABILITY STORM CLONE-MERGE — 4 STAGGERED TRANSLUCENT VARIANTS COLLAPSING IN! */}
      {wipe &&
        incType === 3 &&
        t < mergeSnapT + 0.12 &&
        [-2, -1, 1, 2].map((lane) => {
          const spread = (1 - mergeCollapse) * 290 * lane;
          const depthScale = 1 - Math.abs(lane) * 0.08 * (1 - mergeCollapse);
          const cloneOp =
            (t < mergeSnapT
              ? 0.44
              : clamp01(1 - (t - mergeSnapT) / 0.12) * 0.44) *
            (1.1 - Math.abs(lane) * 0.22);
          const hue =
            lane < 0
              ? lane === -2
                ? 172 // Quantum Cyan variant
                : 245 // Multiverse Violet variant
              : lane === 2
                ? -52 // Pym Crimson variant
                : -10; // Molten Amber variant
          return (
            <AbsoluteFill
              key={`prob-var-${lane}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: cloneOp,
                transform: `translate(${spread.toFixed(1)}px, ${(Math.sin(frame * 2.5 + lane) * (1 - mergeCollapse) * 28).toFixed(1)}px) scale(${depthScale.toFixed(3)})`,
              }}
            >
              {photo(
                `grayscale(1) sepia(1) saturate(5.8) hue-rotate(${hue}deg) brightness(0.84)`,
              )}
            </AbsoluteFill>
          );
        })}
      ​{/* MAIN SCENE WRAPPER */}
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: outerTransform,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
          boxShadow: is3DCardWipe
            ? `inset 0 0 0 3.5px ${actPrimary}, 0 24px 60px rgba(0,0,0,0.88)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{
            backgroundColor: isAct4 ? SLATE_VOID : OBSIDIAN,
            overflow: "hidden",
          }}
        >
          {/* QUARTER-RES BLURRED COUNTER-DRIFTING PARALLAX BACKDROP (ZERO-LAG 60FPS) */}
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
                isAct1
                  ? "blur(9px) brightness(0.42) saturate(0.76) contrast(1.12)"
                  : isAct2
                    ? "blur(9px) brightness(0.48) saturate(1.18) contrast(1.1)"
                    : isAct3
                      ? "blur(9px) brightness(0.5) saturate(1.36) contrast(1.12)"
                      : "blur(9px) brightness(0.46) saturate(0.95) contrast(1.08)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>
          ​{/* Subtle Four-Act Atmospheric Depth Tint */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `radial-gradient(ellipse at 50% 42%, ${PYM_RED_DEEP}58 0%, ${OBSIDIAN}cc 76%)`
                : isAct2
                  ? `linear-gradient(148deg, ${PYM_RED_DEEP}54 0%, transparent 48%, ${GROW_BLUE_DEEP}66 100%)`
                  : isAct3
                    ? `linear-gradient(142deg, ${MULTIVERSE_VIOLET}4e 0%, ${QUANTUM_CYAN}3c 50%, ${GOLD_DEEP}56 100%)`
                    : `radial-gradient(ellipse at 50% 36%, ${CASSIE_GOLD}40 0%, ${SLATE_VOID}aa 64%, ${DOOM_EMERALD}2e 100%)`,
              mixBlendMode: "soft-light",
              opacity: 0.62,
              pointerEvents: "none",
            }}
          />
          ​{/* DUAL-TONE PYM / QUANTUM / CASSIE BACKLIGHT HALO BEHIND HERO */}
          <AbsoluteFill
            style={{
              background: isLast
                ? `radial-gradient(circle at 50% 42%, ${CASSIE_GOLD}5c 0%, ${PYM_RED}42 36%, transparent 76%)`
                : isAct3
                  ? `radial-gradient(circle at 50% 44%, ${QUANTUM_CYAN}58 0%, ${MULTIVERSE_VIOLET}4e 32%, ${PYM_RED_HOT}34 56%, transparent 80%)`
                  : isAct2
                    ? `radial-gradient(circle at 50% 44%, ${GROW_BLUE_HOT}54 0%, ${PYM_RED}48 34%, transparent 76%)`
                    : isAct4
                      ? `radial-gradient(circle at 50% 42%, ${CASSIE_GOLD}48 0%, ${PYM_RED}3a 36%, ${DOOM_EMERALD}22 60%, transparent 80%)`
                      : `radial-gradient(circle at 50% 44%, ${PYM_RED}4c 0%, ${TITANIUM_SILVER}24 38%, transparent 74%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                ((isLast ? 0.66 : isAct3 ? 0.64 : isAct2 ? 0.52 : 0.44) +
                  kick * 0.18 +
                  drop * 0.26) *
                  AURA,
              ),
              transform: `scale(${pymHaloScale.toFixed(3)})`,
              pointerEvents: "none",
            }}
          />
          ​
          {/* BEHIND-HERO PYM MOLECULAR RINGS / ACT 3 QUANTUM ASTROLABE / FINALE SINGLE FADING RING */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* ACT 1 & ACT 2: DUAL-TONE RED (SHRINK) & BLUE (GROW) MOLECULAR RINGS */}
              {(isAct1 || isAct2) && (
                <g
                  transform={`translate(540, 940) scale(${pymHaloScale.toFixed(3)})`}
                  fill="none"
                  strokeLinecap="round"
                >
                  <g transform={`rotate(${(g * 0.36).toFixed(2)})`}>
                    <circle
                      r={475 + kick * 12 + drop * 22}
                      stroke={PYM_RED}
                      strokeWidth={5}
                      strokeDasharray="280 100 120 100"
                      opacity={Math.min(
                        0.82,
                        (0.36 + kick * 0.18 + build * 0.24 + drop * 0.26) *
                          AURA,
                      )}
                    />
                  </g>
                  <g transform={`rotate(${(-g * 0.48).toFixed(2)})`}>
                    <circle
                      r={425 + kick * 8 + drop * 18}
                      stroke={isAct2 ? GROW_BLUE_HOT : TITANIUM_SILVER}
                      strokeWidth={isAct2 ? 4.5 : 2.5}
                      strokeDasharray="210 95 90 95"
                      opacity={Math.min(
                        0.78,
                        (0.32 + kick * 0.16 + build * 0.24 + drop * 0.24) *
                          AURA,
                      )}
                    />
                    {/* Subtle Quantum Tunnel Teal-Gold Ring in Act 2 Time Heist */}
                    {isAct2 && (
                      <path
                        d={hexPath(0, 0, 520 + drop * 24, g * 0.22)}
                        stroke={QUANTUM_CYAN}
                        strokeWidth={2.2}
                        strokeDasharray="140 80"
                        opacity={0.34 + drop * 0.28}
                      />
                    )}
                  </g>
                </g>
              )}
              ​
              {/* ACT 3 QUANTUMANIA: MULTI-AXIS SPINNING CYAN-VIOLET-GOLD QUANTUM ASTROLABE RINGS */}
              {isAct3 && (
                <g
                  transform={`translate(540, 940) scale(${pymHaloScale.toFixed(3)})`}
                  fill="none"
                  strokeLinecap="round"
                >
                  <g transform={`rotate(${(g * 0.55).toFixed(2)})`}>
                    <ellipse
                      rx={520 + drop * 24}
                      ry={240 + kick * 12}
                      stroke={QUANTUM_CYAN}
                      strokeWidth={4.5}
                      strokeDasharray="240 80 120 80"
                      opacity={0.62 * AURA}
                    />
                  </g>
                  <g transform={`rotate(${(-g * 0.48 + 60).toFixed(2)})`}>
                    <ellipse
                      rx={510 + drop * 22}
                      ry={235 + kick * 10}
                      stroke={MULTIVERSE_VIOLET}
                      strokeWidth={4.5}
                      strokeDasharray="210 90 110 90"
                      opacity={0.58 * AURA}
                    />
                  </g>
                  <g transform={`rotate(${(g * 0.36 - 60).toFixed(2)})`}>
                    <ellipse
                      rx={495 + drop * 20}
                      ry={230 + kick * 10}
                      stroke={QUANTUM_AMBER}
                      strokeWidth={3.5}
                      strokeDasharray="180 100"
                      opacity={0.54 * AURA}
                    />
                  </g>
                  <path
                    d={hexPath(0, 0, 440 + kick * 12 + drop * 20, -g * 0.35)}
                    stroke={PYM_RED_HOT}
                    strokeWidth={3}
                    opacity={0.48 + drop * 0.28}
                  />
                </g>
              )}
              ​
              {/* ACT 4 & FINALE: SINGLE SUBTLE FADING PYM ORBITAL RING BEHIND SCOTT */}
              {isAct4 && (
                <g
                  transform={`translate(540, ${isLast ? 800 : 920}) rotate(${(g * 0.24).toFixed(2)})`}
                  fill="none"
                  opacity={(isLast ? 0.46 * (1 - loopFade * 0.7) : 0.38) * AURA}
                >
                  <circle
                    r={(isLast ? 410 : 460) + kick * 10}
                    stroke={CASSIE_GOLD}
                    strokeWidth={3.5}
                    strokeDasharray="260 110 120 110"
                  />
                  <circle
                    r={(isLast ? 438 : 492) + kick * 12}
                    stroke={PYM_RED}
                    strokeWidth={2}
                    strokeDasharray="160 160"
                    opacity={0.72}
                  />
                </g>
              )}
            </svg>
          </AbsoluteFill>
          ​
          {/* NON-CROP HERO PORTRAIT + 3D DEPTH SLABS + PROBABILITY ECHOES + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 7 Surprise Shots: Stacked 3D Depth Parallax Shadow Slabs Behind Hero */}
            {is3DScaleShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`am-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.46 - k * 0.13,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.38) contrast(1.35) saturate(1.15)")}
                </AbsoluteFill>
              ))}
            ​{/* Probability Ghost Echoes on Drops & Act 3 Quantumania Beats */}
            {probEchoPower > 0.14 && !isImpactPopFrame && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: probEchoPower * 0.32,
                    transform: `translate(${(-side * (24 + probEchoPower * 34)).toFixed(1)}px, 0px) scale(1.018)`,
                    pointerEvents: "none",
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.8) hue-rotate(-52deg) brightness(0.78)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: probEchoPower * 0.3,
                    transform: `translate(${(side * (24 + probEchoPower * 34)).toFixed(1)}px, 0px) scale(1.018)`,
                    pointerEvents: "none",
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.8) hue-rotate(168deg) brightness(0.8)",
                  )}
                </AbsoluteFill>
              </>
            )}
            ​{photo(grade)}​{/* Crisp Drop & Giant-Man Slam Zoom-Echo */}
            {((isDrop && hitAge < 7 && !isLast) || isGiantSlamImpact) && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: Math.max(drop * 0.36, impactVib * 0.38),
                  transform: `scale(${(1.038 + (isGiantSlamImpact ? impactAge : hitAge) * 0.017).toFixed(3)})`,
                  transformOrigin: "50% 44%",
                }}
              >
                {photo("contrast(1.4) brightness(0.88)")}
              </AbsoluteFill>
            )}
            ​
            {/* Tight Red/Cyan or Prismatic Chromatic Edge Split strictly on Drops & Slams */}
            {split > 8 && !isImpactPopFrame && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.4, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.09).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(6.0) hue-rotate(-52deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.38, split * 0.0092),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.09).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    isAct2
                      ? "grayscale(1) sepia(1) saturate(5.8) hue-rotate(182deg) brightness(0.78)"
                      : "grayscale(1) sepia(1) saturate(5.8) hue-rotate(165deg) brightness(0.8)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>
          ​
          {/* Four-Act Rim Lighting (Heist Crimson -> Giant Cobalt -> Quantum Prism -> Doomsday Emerald-Gold) */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `linear-gradient(142deg, ${PYM_RED}48 0%, transparent 36%, transparent 66%, ${QUANTUM_AMBER}34 100%)`
                : isAct2
                  ? `linear-gradient(138deg, ${PYM_RED}4e 0%, transparent 36%, transparent 64%, ${GROW_BLUE}52 100%)`
                  : isAct3
                    ? `linear-gradient(135deg, ${QUANTUM_CYAN}50 0%, transparent 34%, transparent 62%, ${MULTIVERSE_VIOLET}54 100%), radial-gradient(ellipse at 86% 16%, ${QUANTUM_AMBER}46 0%, transparent 45%)`
                    : isLast
                      ? `linear-gradient(155deg, ${CASSIE_GOLD}48 0%, transparent 40%, transparent 66%, ${PYM_RED}3c 100%)`
                      : `linear-gradient(145deg, ${PYM_RED}42 0%, transparent 38%, transparent 64%, ${DOOM_EMERALD}42 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(1, (0.36 + kick * 0.2 + drop * 0.28) * AURA),
              pointerEvents: "none",
            }}
          />
          ​{/* Pre-Drop Subatomic Compression Vignette */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${(52 - build * 10 + drop * 6).toFixed(1)}%, rgba(6,7,11,${(0.3 + build * 0.22 - drop * 0.06).toFixed(2)}) 78%, rgba(6,7,11,0.72) 100%)`,
              pointerEvents: "none",
            }}
          />
          ​
          {/* FOREGROUND STACKED VFX SVG: QUANTUM PLASMA ARCS, GIANT-MAN FOOTFALL, 3D Z-ORBS, BORDER PARTICLES & IMPACT LINES */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. ACT 1 SUBTLE AMBER-RED SHRINKING SCALE GRIDS ON OUTER CORNERS */}
              {isAct1 && (
                <g
                  fill="none"
                  stroke={PYM_RED}
                  strokeWidth={1.6}
                  opacity={(0.26 + kick * 0.2 + build * 0.28) * AURA}
                >
                  {[0, 1, 2].map((k) => {
                    const sz = (120 - k * 34) * (1 - build * 0.28);
                    return (
                      <g key={`grd-${k}`}>
                        <rect
                          x={22 + k * 14}
                          y={1620 + k * 14}
                          width={sz}
                          height={sz}
                          stroke={k === 1 ? QUANTUM_AMBER : PYM_RED}
                        />
                        <rect
                          x={1058 - sz - k * 14}
                          y={220 + k * 14}
                          width={sz}
                          height={sz}
                          stroke={k === 1 ? TITANIUM_SILVER : PYM_RED}
                        />
                      </g>
                    );
                  })}
                </g>
              )}
              ​
              {/* 2. ACT 3 QUANTUMANIA: CYAN-MAGENTA PLASMA ARCS FLICKERING ALONG OUTER FLANKS */}
              {quantumFlankArcs.map((arc, i) => (
                <QuantumPlasmaArc
                  key={`qarc-${i}`}
                  pts={arc.pts}
                  outer={arc.isCyan ? GROW_BLUE_DEEP : PYM_RED_DEEP}
                  mid={arc.isCyan ? QUANTUM_CYAN : PYM_RED_HOT}
                  w={isDrop ? 1.05 : 0.72}
                  op={(isDrop ? Math.exp(-hitAge / 5.5) : kick * 0.85) * AURA}
                />
              ))}
              ​
              {/* 3. MODE 7 SURPRISE SHOTS & ACT 3: DENSE Z-SPACE QUANTUM ORBS FLYING PAST LENS */}
              {(is3DScaleShot || isAct3) &&
                Array.from({ length: is3DScaleShot ? 26 : 18 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`am-zp-${i}`) +
                      g * (0.0072 + random(`am-zs-${i}`) * 0.0068)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`am-za-${i}`) * Math.PI * 2 + g * 0.0038;
                  const rad = (205 + random(`am-zr-${i}`) * 270) * persp;
                  const r = (1.8 + random(`am-zw-${i}`) * 2.4) * persp;
                  const op = Math.min(
                    0.95,
                    Math.sin((1 - z) * Math.PI) *
                      (is3DScaleShot ? 0.94 : 0.76) *
                      AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col = isAct3
                    ? i % 4 === 0
                      ? QUANTUM_AMBER
                      : i % 3 === 0
                        ? MULTIVERSE_VIOLET
                        : i % 2 === 0
                          ? QUANTUM_CYAN
                          : PYM_RED_HOT
                    : i % 3 === 0
                      ? PURE_WHITE
                      : i % 2 === 0
                        ? PYM_RED_HOT
                        : GROW_BLUE_HOT;
                  return (
                    <g key={`am-z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.8).toFixed(1)}
                        fill={col}
                        opacity={0.28}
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
              ​
              {/* 4. GROUNDED HORIZONTAL GIANT-MAN FOOTFALL SHOCKWAVE ELLIPSE (MODE 1 & ACT 2 DROPS) */}
              {footfallOn && (
                <g fill="none" opacity={1 - footfallT}>
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={100 + footfallEase * 920}
                    ry={24 + footfallEase * 230}
                    stroke={GROW_BLUE_DEEP}
                    strokeWidth={46 * (1 - footfallEase * 0.6)}
                    opacity={0.55}
                  />
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={100 + footfallEase * 920}
                    ry={24 + footfallEase * 230}
                    stroke={GROW_BLUE_HOT}
                    strokeWidth={14 * (1 - footfallEase * 0.5)}
                    opacity={0.95}
                  />
                  <ellipse
                    cx={540}
                    cy={1710}
                    rx={100 + footfallEase * 920}
                    ry={24 + footfallEase * 230}
                    stroke={PURE_WHITE}
                    strokeWidth={3.8}
                  />
                </g>
              )}
              ​
              {/* 5. RADIAL PYM / QUANTUM SHOCKWAVE RING ON DROPS & SIZE-SHIFT SNAPS */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={isAct3 ? MULTIVERSE_VIOLET : PYM_RED_DEEP}
                    strokeWidth={38 * (1 - ringEase * 0.6)}
                    opacity={0.48}
                  />
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={actPrimary}
                    strokeWidth={11 * (1 - ringEase * 0.5)}
                    opacity={0.94}
                  />
                  <circle
                    r={142 + ringEase * 735}
                    fill="none"
                    stroke={actSecondary}
                    strokeWidth={4 * (1 - ringEase * 0.5)}
                    strokeDasharray="175 95"
                    strokeDashoffset={-g * 12 * side}
                    opacity={0.84}
                  />
                </g>
              )}
              ​
              {/* 6. ACT-SPECIFIC BORDER PARTICLES (MOLECULAR SPECKS / SEISMIC DEBRIS / QUANTUM ORBS / DOOMSDAY EMBERS) */}
              {borderParticles.map((pt, i) =>
                pt.isDot && i % 2 === 0 ? (
                  <g key={`am-pt-${i}`} opacity={0.84}>
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={(pt.size * 2.4).toFixed(1)}
                      fill={pt.col}
                      opacity={0.28}
                    />
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={pt.size.toFixed(1)}
                      fill={pt.col}
                    />
                  </g>
                ) : (
                  <line
                    key={`am-pt-${i}`}
                    x1={pt.x.toFixed(1)}
                    y1={pt.y.toFixed(1)}
                    x2={(pt.x + (isAct2 ? side * 10 : 0)).toFixed(1)}
                    y2={(pt.y + pt.tail).toFixed(1)}
                    stroke={pt.col}
                    strokeWidth={pt.size}
                    strokeLinecap="round"
                    opacity={0.82}
                  />
                ),
              )}
              ​
              {/* 7. MONOCHROME + CRIMSON RADIAL IMPACT SPEED-LINES ON PEAK GIANT-MAN & PROBABILITY SLAMS */}
              {(isImpactPopFrame ||
                (isAct2 && drop > 0.34) ||
                (isAct3 && drop > 0.28)) && (
                <g opacity={isImpactPopFrame ? 0.94 : drop * 0.78}>
                  {Array.from({ length: 26 }, (_, i) => {
                    const a =
                      (i / 26) * Math.PI * 2 +
                      random(`am-sp-${beatNo}-${i}`) * 0.12;
                    const r0 =
                      535 + random(`am-spr-${beatNo}-${i}`) * 220 + hitAge * 38;
                    const pts = `${(540 + Math.cos(a) * r0).toFixed(1)},${(960 + Math.sin(a) * r0).toFixed(1)} ${(540 + Math.cos(a - 0.011) * 1460).toFixed(1)},${(960 + Math.sin(a - 0.011) * 1460).toFixed(1)} ${(540 + Math.cos(a + 0.011) * 1460).toFixed(1)},${(960 + Math.sin(a + 0.011) * 1460).toFixed(1)}`;
                    const col = isImpactPopFrame
                      ? i % 3 === 0
                        ? PYM_RED_HOT
                        : PURE_WHITE
                      : i % 3 === 0
                        ? actSecondary
                        : i % 2 === 0
                          ? actPrimary
                          : PURE_WHITE;
                    return (
                      <polygon key={`am-spl-${i}`} points={pts} fill={col} />
                    );
                  })}
                </g>
              )}
            </svg>
          </AbsoluteFill>
          ​
          {/* Horizontal Anamorphic Pym Visor Flare along the Top-Third Helmet Visor Axis! */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: isLast ? 640 : 620 + Math.sin(g * 0.09) * 12,
                height: 52,
                background: isAct3
                  ? `linear-gradient(180deg, transparent 0%, ${MULTIVERSE_VIOLET}68 24%, ${QUANTUM_CYAN}dd 43%, ${PURE_WHITE} 50%, ${PYM_RED_HOT}dd 57%, ${QUANTUM_AMBER}68 76%, transparent 100%)`
                  : isAct2
                    ? `linear-gradient(180deg, transparent 0%, ${GROW_BLUE}6e 26%, ${PYM_RED_HOT}dd 44%, ${PURE_WHITE} 50%, ${PYM_RED_HOT}dd 56%, ${GROW_BLUE}6e 74%, transparent 100%)`
                    : `linear-gradient(180deg, transparent 0%, ${PYM_RED}68 28%, ${TITANIUM_SILVER}dd 44%, ${PURE_WHITE} 50%, ${TITANIUM_SILVER}dd 56%, ${PYM_RED}68 72%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.32 + drop * 0.84 + impactVib * 0.58 + (isLast ? 0.22 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}
          ​
          {/* Sleek Diagonal Titanium / Prismatic Light Sheen across Acts & 3D Cuts */}
          {(isAct2 || isAct3 || is3DScaleShot || isLast) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 40%, ${actPrimary}44 48%, ${PURE_WHITE}5a 50%, ${actSecondary}38 53%, transparent 62%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.5 : 0.36) * AURA,
                pointerEvents: "none",
              }}
            />
          )}
          ​
          {/* Crisp Beat-Synced Impact Exposure Pop (zero prolonged strobe spam) */}
          <AbsoluteFill
            style={{
              background: isImpactPopFrame ? PYM_RED_HOT : actPrimary,
              mixBlendMode: "overlay",
              opacity: isImpactPopFrame
                ? 0.44
                : !isLast && isDrop && hitAge < 2.5
                  ? 0.42 * (1 - hitAge / 2.5)
                  : kick * 0.05,
              pointerEvents: "none",
            }}
          />
          ​{/* Hairline Pym / Quantum Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? PURE_WHITE : build > 0.45 ? PYM_RED_HOT : actPrimary}`,
              opacity: 0.28 + kick * 0.2 + build * 0.24 + drop * 0.32,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
          ​
          {/* Seamless Finale Loop Fade: gently dims into deep obsidian shadows to loop into Act 1 heist */}
          {loopFade > 0.01 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 45%, rgba(6,7,11,0.35) 0%, ${OBSIDIAN} 88%)`,
                opacity: loopFade * 0.78,
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>
      ​
      {/* ====================================================================
          MINIMAL SAFE-ZONE WATERMARK (CRIMSON-SILVER HEX MOLECULE PYM EMBLEM) + PROGRESS BAR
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
            backgroundColor: "rgba(6, 7, 11, 0.9)",
            borderLeft: `5px solid ${PYM_RED}`,
            borderRight: `3px solid ${isAct3 ? QUANTUM_CYAN : isAct2 ? GROW_BLUE_HOT : TITANIUM_SILVER}`,
            transform: `scale(${(1 + kick * 0.022 + drop * 0.038).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Sleek Minimalist Crimson-Silver Hexagonal / Pym Molecule Emblem */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            <polygon
              points="12,1.5 21,6.7 21,17.3 12,22.5 3,17.3 3,6.7"
              fill="none"
              stroke={TITANIUM_SILVER}
              strokeWidth="1.7"
            />
            <circle
              cx="12"
              cy="12"
              r="5.2"
              fill="none"
              stroke={PYM_RED_HOT}
              strokeWidth="1.6"
            />
            <circle cx="12" cy="12" r="2.2" fill={PURE_WHITE} />
            <circle cx="12" cy="3.5" r="1.4" fill={PYM_RED_HOT} />
            <circle cx="19.2" cy="16.2" r="1.4" fill={GROW_BLUE_HOT} />
            <circle cx="4.8" cy="16.2" r="1.4" fill={QUANTUM_CYAN} />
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
        ​
        <div style={{ position: "absolute", bottom: 6, left: 16, right: 16 }}>
          <ProgressBar
            progress={(g / Math.max(1, totalFrames)) * 100}
            accent={accent}
            height={5}
          />
        </div>
      </AbsoluteFill>
      ​
      {/* ====================================================================
          UNCLIPPED ANT-MAN PYM PARTICLE & QUANTUM TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: RED PYM DISC SHRINK-IMPLOSION — 3D CRIMSON DISC + MOLECULAR SHRINK RINGS */}
            {incType === 0 && (
              <g>
                {/* Inward Red Molecular Shrink Rings pulling to blazing subatomic pinpoint */}
                {t < redHitT + 0.12 && (
                  <g
                    fill="none"
                    opacity={
                      t < redHitT ? 0.92 : clamp01(1 - (t - redHitT) / 0.12)
                    }
                  >
                    {[0, 1, 2].map((k) => {
                      const inP = easeIn(clamp01(t / redHitT));
                      const r = Math.max(
                        18,
                        (760 - inP * 730) * (1 - k * 0.24),
                      );
                      return (
                        <circle
                          key={`rs-in-${k}`}
                          cx={540}
                          cy={960}
                          r={r}
                          stroke={
                            k === 0
                              ? PYM_RED_HOT
                              : k === 1
                                ? TITANIUM_SILVER
                                : PURE_WHITE
                          }
                          strokeWidth={12 - k * 3}
                        />
                      );
                    })}
                    <circle
                      cx={540}
                      cy={960}
                      r={18 + (t / redHitT) * 32}
                      fill={PURE_WHITE}
                    />
                  </g>
                )}
                ​{/* Outward Red Ring Snap Reveal */}
                {redRevealR > 5 && (
                  <g fill="none" opacity={1 - easeIn(redOpenP) * 0.45}>
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR}
                      stroke={PYM_RED_DEEP}
                      strokeWidth={54 * (1 - redOpenP * 0.5)}
                      opacity={0.5}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR}
                      stroke={PYM_RED_HOT}
                      strokeWidth={18 * (1 - redOpenP * 0.4)}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={redRevealR}
                      stroke={PURE_WHITE}
                      strokeWidth={4.5}
                    />
                  </g>
                )}
                ​
                {/* Custom 3D-Shaded Red Pym Disc slicing diagonally across the frame */}
                {t < 0.72 && (
                  <PymDisc3D
                    id={`red-${index}`}
                    x={redDiscX}
                    y={redDiscY}
                    r={64 + Math.sin((t / 0.72) * Math.PI) * 72}
                    rot={frame * 38 * side}
                    tilt={0.72 * side}
                    kind="red"
                    op={t < 0.5 ? 1 : clamp01((0.72 - t) / 0.22)}
                  />
                )}
              </g>
            )}
            ​
            {/* MODE 1: BLUE PYM DISC GIANT-MAN EXPANSION — ELECTRIC BLUE DISC + SEISMIC FLOOR ELLIPSE */}
            {incType === 1 && (
              <g>
                {/* Electric-Blue 3D Pym Disc flashing at frame edge to trigger Giant-Man expansion */}
                {t < 0.58 && (
                  <PymDisc3D
                    id={`blue-${index}`}
                    x={side > 0 ? 180 + t * 220 : 900 - t * 220}
                    y={1420 - t * 320}
                    r={76 + Math.sin((t / 0.58) * Math.PI) * 62}
                    rot={-frame * 40 * side}
                    tilt={-0.65 * side}
                    kind="blue"
                    op={t < 0.34 ? 1 : clamp01((0.58 - t) / 0.24)}
                  />
                )}
                ​
                {/* Colossal Blue Expansion Ring + Grounded Horizontal Shockwave Ellipse */}
                {t >= blueHitT && (
                  <g fill="none" opacity={1 - easeIn(blueGrowP) * 0.5}>
                    <circle
                      cx={540}
                      cy={960}
                      r={120 + easeOut(blueGrowP) * 1120}
                      stroke={GROW_BLUE_HOT}
                      strokeWidth={34 * (1 - blueGrowP * 0.55)}
                      opacity={0.75}
                    />
                    <ellipse
                      cx={540}
                      cy={1710}
                      rx={140 + easeOut(blueGrowP) * 900}
                      ry={30 + easeOut(blueGrowP) * 215}
                      stroke={GROW_BLUE_HOT}
                      strokeWidth={22 * (1 - blueGrowP * 0.5)}
                    />
                    <ellipse
                      cx={540}
                      cy={1710}
                      rx={140 + easeOut(blueGrowP) * 900}
                      ry={30 + easeOut(blueGrowP) * 215}
                      stroke={PURE_WHITE}
                      strokeWidth={5}
                    />
                  </g>
                )}
              </g>
            )}
            ​
            {/* MODE 2: SUBATOMIC QUANTUM-TUNNEL DIVE — HYPER-SPEED CONCENTRIC HEX & CIRCLE RINGS */}
            {incType === 2 && (
              <g fill="none" opacity={bell * 1.15}>
                {[0, 1, 2, 3, 4].map((k) => {
                  const localP = clamp01(t * 1.45 - k * 0.14);
                  if (localP <= 0.01) return null;
                  const r = 60 + easeIn(localP) * 1450;
                  const col = [
                    QUANTUM_CYAN,
                    QUANTUM_AMBER,
                    TITANIUM_SILVER,
                    PYM_RED_HOT,
                    MULTIVERSE_VIOLET,
                  ][k];
                  return k % 2 === 0 ? (
                    <path
                      key={`qt-hex-${k}`}
                      d={hexPath(
                        540,
                        960,
                        r,
                        (1 - localP) * 55 * side + k * 15,
                      )}
                      stroke={col}
                      strokeWidth={14 * (1 - localP * 0.45)}
                      opacity={0.92}
                    />
                  ) : (
                    <circle
                      key={`qt-cir-${k}`}
                      cx={540}
                      cy={960}
                      r={r}
                      stroke={col}
                      strokeWidth={10 * (1 - localP * 0.45)}
                      strokeDasharray="180 65"
                      opacity={0.86}
                    />
                  );
                })}
              </g>
            )}
            ​
            {/* MODE 3: PROBABILITY STORM CLONE-MERGE — COLLAPSING PRISMATIC ALIGNMENT LINES */}
            {incType === 3 && (
              <g opacity={bell * 1.1}>
                {t >= mergeSnapT - 0.06 && (
                  <g
                    fill="none"
                    opacity={clamp01((1 - t) / (1 - mergeSnapT + 0.06))}
                  >
                    {(() => {
                      const sp = easeOut(
                        clamp01(
                          (t - mergeSnapT + 0.06) / (1 - mergeSnapT + 0.06),
                        ),
                      );
                      return (
                        <>
                          <circle
                            cx={540}
                            cy={960}
                            r={120 + sp * 940}
                            stroke={QUANTUM_CYAN}
                            strokeWidth={28 * (1 - sp * 0.55)}
                          />
                          <circle
                            cx={540}
                            cy={960}
                            r={100 + sp * 820}
                            stroke={MULTIVERSE_VIOLET}
                            strokeWidth={14 * (1 - sp * 0.5)}
                          />
                          <circle
                            cx={540}
                            cy={960}
                            r={120 + sp * 940}
                            stroke={PURE_WHITE}
                            strokeWidth={4.5}
                          />
                        </>
                      );
                    })()}
                  </g>
                )}
              </g>
            )}
            ​
            {/* MODE 4: HELMET VISOR SHUTTER & RED LED LOCK — CURVED TITANIUM BLADES + CRIMSON SCANLINE */}
            {incType === 4 && (
              <g>
                {(() => {
                  const bladeH =
                    t < visorLockT ? visorCloseP * 965 : (1 - visorOpenP) * 965;
                  return (
                    <>
                      {/* Upper & Lower Brushed-Titanium Curved Mechanical Visor Blades */}
                      <path
                        d={`M 0 0 L 1080 0 L 1080 ${(bladeH - 42).toFixed(1)} Q 540 ${(bladeH + 42).toFixed(1)} 0 ${(bladeH - 42).toFixed(1)} Z`}
                        fill="#111622"
                        stroke={TITANIUM_SILVER}
                        strokeWidth={4}
                      />
                      <path
                        d={`M 0 1920 L 1080 1920 L 1080 ${(1920 - bladeH + 42).toFixed(1)} Q 540 ${(1920 - bladeH - 42).toFixed(1)} 0 ${(1920 - bladeH + 42).toFixed(1)} Z`}
                        fill="#111622"
                        stroke={TITANIUM_SILVER}
                        strokeWidth={4}
                      />
                      ​
                      {/* Razor-Thin Crimson LED Horizontal Scanline Igniting at the Seam! */}
                      {t >= visorLockT - 0.14 && t < 0.84 && (
                        <g
                          opacity={clamp01(1 - Math.abs(t - visorLockT) / 0.34)}
                        >
                          <line
                            x1={0}
                            y1={960}
                            x2={1080}
                            y2={960}
                            stroke={PYM_RED_HOT}
                            strokeWidth={34}
                            opacity={0.55}
                          />
                          <line
                            x1={0}
                            y1={960}
                            x2={1080}
                            y2={960}
                            stroke={PYM_RED_HOT}
                            strokeWidth={11}
                          />
                          <line
                            x1={0}
                            y1={960}
                            x2={1080}
                            y2={960}
                            stroke={PURE_WHITE}
                            strokeWidth={3.5}
                          />
                        </g>
                      )}
                    </>
                  );
                })()}
              </g>
            )}
            ​
            {/* MODE 5: PYM-PARTICLE MOLECULAR DISPERSION — ACTIVE ATOMIC RE-BONDING CELL SEAMS */}
            {incType === 5 && molData.activeEdgeD && (
              <g opacity={bell * 1.1}>
                <path
                  d={molData.activeEdgeD}
                  fill="none"
                  stroke={isAct3 ? QUANTUM_CYAN : PYM_RED_HOT}
                  strokeWidth={6}
                  opacity={0.72}
                />
                <path
                  d={molData.activeEdgeD}
                  fill="none"
                  stroke={PURE_WHITE}
                  strokeWidth={2}
                />
              </g>
            )}
            ​
            {/* MODE 6: SWARM VECTOR WHIP-STREAM — STREAMLINED CRIMSON & GOLD MICRO-STREAK VORTEX */}
            {incType === 6 && (
              <g strokeLinecap="round" opacity={1 - easeIn(t) * 0.35}>
                {Array.from({ length: 46 }, (_, k) => {
                  const lane = (random(`sw-ln-${index}-${k}`) - 0.5) * 640;
                  const offset = random(`sw-of-${index}-${k}`) * 0.38;
                  const head = easeOut(clamp01(t * 1.48 - offset));
                  const tail = Math.max(0, head - (0.09 + (k % 4) * 0.035));
                  if (head <= tail + 0.008) return null;
                  const p0 = swarmCurvePt(tail, side, lane);
                  const p1 = swarmCurvePt(head, side, lane);
                  const col =
                    k % 5 === 0
                      ? PURE_WHITE
                      : k % 2 === 0
                        ? PYM_RED_HOT
                        : QUANTUM_AMBER;
                  return (
                    <line
                      key={`sw-st-${k}`}
                      x1={p0.x.toFixed(1)}
                      y1={p0.y.toFixed(1)}
                      x2={p1.x.toFixed(1)}
                      y2={p1.y.toFixed(1)}
                      stroke={col}
                      strokeWidth={k % 5 === 0 ? 5.5 : 3.2 + (k % 3) * 1.6}
                      opacity={0.88}
                    />
                  );
                })}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}
      ​
      {/* CRISP BRIEF IGNITION FLASH ON PYM SCALE SNAPS (ZERO PROLONGED STROBE SPAM) */}
      {!isFirst &&
        ((incType === 0 && frame >= 4 && frame < 8) ||
          (incType === 1 && frame >= 4 && frame < 9) ||
          (incType === 3 && frame >= 6 && frame < 10) ||
          (incType === 4 && frame >= 3 && frame < 7)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 1
                  ? GROW_BLUE_HOT
                  : incType === 3
                    ? QUANTUM_CYAN
                    : PYM_RED_HOT,
              mixBlendMode: "screen",
              opacity:
                0.38 *
                (1 -
                  clamp01(
                    (frame - (incType === 3 ? 6 : incType === 4 ? 3 : 4)) / 4.2,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};
export const AntManQuantumScale: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={OBSIDIAN} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
