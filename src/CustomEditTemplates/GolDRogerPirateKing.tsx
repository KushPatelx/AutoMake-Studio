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
const DROP_EVERY = 4; // every Nth beat triggers a heavy Conqueror's Haki / Golden drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // disciplined bass recoil & phonk vibration multiplier
const AURA = 1.15; // golden rays, 3D particle flow & Haki aura intensity
const SURPRISE_EVERY = 4; // triggers a 3D Regal Card Flip & orbital depth shot

// ============================================================================
// PIRATE KING PALETTE: Void Obsidian, Conqueror's Crimson, Molten Gold, White
// ============================================================================
const VOID_BLACK = "#040205";
const HAKI_CRIMSON = "#E11D2E";
const HAKI_DEEP = "#3A050F";
const DIVINE_ROSE = "#FF2A5F";
const MOLTEN_GOLD = "#FFD21F";
const AMBER_GOLD = "#F59E0B";
const CHAMPAGNE_GOLD = "#FFE999";
const CLASH_VIOLET = "#9333EA";
const PURE_WHITE = "#FFFBEB";

// Exact 10-frame overlap for smooth non-fade transitions
const OVERLAP_FRAMES = 10;

// 7 Diverse Non-Fade Overlap Transitions:
// 0: Divine Departure (Kamusari) Crescent Slash
// 1: Conqueror's Haki Sky-Split
// 2: No-Touch Haki Clash Detonation
// 3: 3D Pirate King Gold Doubloon Ricochet
// 4: Supreme King Haki Implosion
// 5: Twin Cutlass Cross-Carve
// 6: 3D Regal Card Flip & Orbital Depth (Surprise shots)
const ORDER = [0, 1, 2, 3, 4, 5];

const isSurprise = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const transitionAt = (i: number, total: number): number => {
  if (total > 2 && i === total - 1) return 0;
  if (isSurprise(i, total)) return 6;
  return ORDER[(Math.max(1, i) - 1) % ORDER.length];
};

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

type Pt = { x: number; y: number };

/**
 * Resolves exact beat state whether beatFrames is a numeric period or an array of beat frames.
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
// CINEMA-GRADE SAKUGA CONQUEROR'S HAKI LIGHTNING (WANO-STYLE CURVED WHIPS)
// Sweeping bezier arcs + sharp electric kinks + tapered crimson-black ribbons
// + detached crackling sparks, zero chunky zigzags & zero continuous spam.
// ============================================================================

/**
 * Generates high-resolution micro-jagged lightning vertices via midpoint displacement.
 */
const fineBoltPts = (
  seed: string,
  a: Pt,
  b: Pt,
  rough: number,
  iters = 5,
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
        (random(`${seed}-${it}-${i}`) - 0.5) * 2 * disp * (0.25 + env * 0.9);
      next.push(
        {
          x: (p.x + q.x) / 2 - ((q.y - p.y) / len) * off,
          y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.52;
  }
  return pts;
};

/**
 * Generates an organic sweeping Wano-style Conqueror's Haki whip along a quadratic arc
 * with sharp angular anime kinks (looks like curving plasma whips, not straight weather bolts).
 */
const curvedHakiWhipPts = (
  seed: string,
  start: Pt,
  ctrl: Pt,
  end: Pt,
  rough: number,
): Pt[] => {
  const anchors = 6;
  const spine: Pt[] = [];
  for (let i = 0; i <= anchors; i++) {
    const u = i / anchors;
    const m = 1 - u;
    const bx = m * m * start.x + 2 * m * u * ctrl.x + u * u * end.x;
    const by = m * m * start.y + 2 * m * u * ctrl.y + u * u * end.y;
    const tx = 2 * m * (ctrl.x - start.x) + 2 * u * (end.x - ctrl.x);
    const ty = 2 * m * (ctrl.y - start.y) + 2 * u * (end.y - ctrl.y);
    const len = Math.hypot(tx, ty) || 1;
    const env = Math.sin(u * Math.PI);
    const jag =
      i === 0 || i === anchors
        ? 0
        : (random(`${seed}-k-${i}`) - 0.5) * 2 * rough * env;
    spine.push({
      x: bx - (ty / len) * jag,
      y: by + (tx / len) * jag,
    });
  }

  let pts = spine;
  let disp = rough * 0.42;
  for (let it = 0; it < 3; it++) {
    const next: Pt[] = [pts[0]];
    const segs = pts.length - 1;
    for (let i = 0; i < segs; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const off = (random(`${seed}-s-${it}-${i}`) - 0.5) * 2 * disp;
      next.push(
        {
          x: (p.x + q.x) / 2 - ((q.y - p.y) / len) * off,
          y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.5;
  }
  return pts;
};

/**
 * Slices a lightning spine to progress [0..1] so the whip lashes smoothly across the frame.
 */
const slicePts = (pts: Pt[], prog: number): Pt[] => {
  if (prog >= 0.99 || pts.length < 2) return pts;
  const exact = clamp01(prog) * (pts.length - 1);
  const idx = Math.floor(exact);
  const frac = exact - idx;
  const out = pts.slice(0, idx + 1);
  if (idx + 1 < pts.length && frac > 0.01) {
    const a = pts[idx];
    const b = pts[idx + 1];
    out.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
    });
  }
  return out;
};

/**
 * Builds a sleek, needle-tapered polygon ribbon along a lightning spine
 * (zero blunt ends — smoothly tapers from energetic root to razor whip tip).
 */
const needleBoltPoly = (pts: Pt[], maxHalfW: number): string => {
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

    // Energetic curved whip profile: full near base, razor-sharp at tail
    const profile = Math.pow(Math.sin(k * Math.PI), 0.72) * (1.12 - k * 0.58);
    const hw = Math.max(0.25, maxHalfW * profile);
    const p = pts[i];
    left.push(`${(p.x + nx * hw).toFixed(1)},${(p.y + ny * hw).toFixed(1)}`);
    right.unshift(
      `${(p.x - nx * hw).toFixed(1)},${(p.y - ny * hw).toFixed(1)}`,
    );
  }
  return left.concat(right).join(" ");
};

type HakiSpark = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
  birth: number;
};

type SakugaStrike = {
  seed: string;
  main: Pt[];
  branches: Array<{ pts: Pt[]; startAt: number }>;
  sparks: HakiSpark[];
};

/**
 * Constructs a high-craft Wano Conqueror's Haki whip with delicate forked tendrils
 * and detached crackling crimson-black spark droplets snapped off the bends.
 */
const buildSakugaStrike = (
  seed: string,
  start: Pt,
  ctrl: Pt,
  end: Pt,
  rough: number,
  sideDir: number,
): SakugaStrike => {
  const main = curvedHakiWhipPts(seed, start, ctrl, end, rough);
  const branches: Array<{ pts: Pt[]; startAt: number }> = [];

  [0.28, 0.56].forEach((stop, idx) => {
    const origin =
      main[Math.min(main.length - 2, Math.floor(main.length * stop))];
    const dir = idx === 0 ? sideDir : -sideDir * 0.85;
    const bx = origin.x + dir * (95 + random(`${seed}-bx-${idx}`) * 135);
    const by = origin.y + 150 + random(`${seed}-by-${idx}`) * 190;
    const bcx = (origin.x + bx) / 2 + dir * 55;
    const bcy = (origin.y + by) / 2 - 40;
    branches.push({
      pts: curvedHakiWhipPts(
        `${seed}-br-${idx}`,
        origin,
        { x: bcx, y: bcy },
        { x: bx, y: by },
        rough * 0.48,
      ),
      startAt: stop,
    });
  });

  // Detached plasma droplets snapping off sharp bends along the whip
  const sparks: HakiSpark[] = Array.from({ length: 8 }, (_, i) => {
    const stop = 0.14 + (i / 8) * 0.76;
    const pt = main[Math.min(main.length - 1, Math.floor(main.length * stop))];
    const ang = random(`${seed}-sa-${i}`) * Math.PI * 2;
    const spd = 22 + random(`${seed}-ss-${i}`) * 46;
    return {
      x: pt.x,
      y: pt.y,
      dx: Math.cos(ang) * spd,
      dy: Math.sin(ang) * spd,
      r: 2.2 + (i % 3) * 1.4,
      birth: stop * 0.55,
    };
  });

  return { seed, main, branches, sparks };
};

/**
 * High-Craft Anime-Cinema Conqueror's Haki Renderer:
 * - Pure tapered polygon ribbons (zero blunt polyline ends!)
 * - Feathered volumetric crimson outer aura
 * - Razor-sharp hot-crimson jacket tightly hugging a true ink-black Haki core
 */
const CinemaLightning: React.FC<{
  pts: Pt[];
  op: number;
  scale?: number;
  isHaki?: boolean;
}> = ({ pts, op, scale = 1, isHaki = true }) => {
  if (op <= 0.01 || pts.length < 2) return null;
  const outerCol = isHaki ? HAKI_CRIMSON : AMBER_GOLD;
  const midCol = isHaki ? DIVINE_ROSE : MOLTEN_GOLD;

  return (
    <g opacity={op}>
      {/* Soft feathered volumetric outer aura ribbon */}
      <polygon
        points={needleBoltPoly(pts, 20 * scale)}
        fill={outerCol}
        opacity={0.11}
      />
      <polygon
        points={needleBoltPoly(pts, 10.5 * scale)}
        fill={outerCol}
        opacity={0.28}
      />
      {/* Electric hot-crimson / gold jacket hugging the core */}
      <polygon
        points={needleBoltPoly(pts, 5.4 * scale)}
        fill={midCol}
        opacity={0.86}
      />

      {/* Razor tapered core: true ink-black Conqueror's Haki OR white-hot gold filament */}
      {isHaki ? (
        <>
          <polygon
            points={needleBoltPoly(pts, 3.2 * scale)}
            fill={VOID_BLACK}
            opacity={0.98}
          />
          <polygon
            points={needleBoltPoly(pts, 0.85 * scale)}
            fill={PURE_WHITE}
            opacity={0.62}
          />
        </>
      ) : (
        <polygon
          points={needleBoltPoly(pts, 2.4 * scale)}
          fill={PURE_WHITE}
          opacity={0.96}
        />
      )}
    </g>
  );
};

const CinemaStrikeGroup: React.FC<{
  strike: SakugaStrike;
  op: number;
  drawProg?: number;
  ageNorm?: number;
  scale?: number;
  isHaki?: boolean;
}> = ({ strike, op, drawProg = 1, ageNorm = 0, scale = 1, isHaki = true }) => {
  if (op <= 0.01) return null;
  const mainSliced = slicePts(strike.main, drawProg);

  return (
    <g>
      <CinemaLightning pts={mainSliced} op={op} scale={scale} isHaki={isHaki} />
      {strike.branches.map((br, i) => {
        const brProg = clamp01((drawProg - br.startAt) / (1 - br.startAt));
        if (brProg <= 0.05) return null;
        return (
          <CinemaLightning
            key={`${strike.seed}-b-${i}`}
            pts={slicePts(br.pts, brProg)}
            op={op * 0.78}
            scale={scale * 0.56}
            isHaki={isHaki}
          />
        );
      })}
      {/* Detached crackling crimson-black Haki droplets snapping off the whip */}
      {strike.sparks.map((sp, i) => {
        if (drawProg < sp.birth) return null;
        const life = clamp01(ageNorm - sp.birth * 0.3);
        const sx = sp.x + sp.dx * life;
        const sy = sp.y + sp.dy * life;
        const sr = sp.r * (1 - life * 0.55) * scale;
        return (
          <g key={`${strike.seed}-sp-${i}`} opacity={op * (1 - life * 0.65)}>
            <circle
              cx={sx.toFixed(1)}
              cy={sy.toFixed(1)}
              r={(sr * 2.4).toFixed(1)}
              fill={isHaki ? HAKI_CRIMSON : MOLTEN_GOLD}
              opacity={0.45}
            />
            <circle
              cx={sx.toFixed(1)}
              cy={sy.toFixed(1)}
              r={sr.toFixed(1)}
              fill={isHaki ? VOID_BLACK : PURE_WHITE}
              stroke={isHaki ? DIVINE_ROSE : PURE_WHITE}
              strokeWidth={1.2}
            />
          </g>
        );
      })}
    </g>
  );
};

// ============================================================================
// DIVINE DEPARTURE (KAMUSARI) CRESCENT GEOMETRY & RIBBON HELPERS
// ============================================================================
const kamusariCurvePt = (q: number, dir: number): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * -180 +
    3 * m * m * q * 640 +
    3 * m * q * q * 940 +
    q * q * q * 1260;
  const y =
    m * m * m * 1760 +
    3 * m * m * q * 1220 +
    3 * m * q * q * 560 +
    q * q * q * 180;
  return { x: dir > 0 ? x : 1080 - x, y };
};

const kamusariCrescentPoly = (
  tail: number,
  head: number,
  maxWidth: number,
  dir: number,
): string => {
  if (head <= tail + 0.005) return "";
  const up: string[] = [];
  const down: string[] = [];
  const steps = 28;

  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const q = tail + (head - tail) * k;
    const a = kamusariCurvePt(Math.max(0, q - 0.012), dir);
    const b = kamusariCurvePt(Math.min(1, q + 0.012), dir);
    const p = kamusariCurvePt(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.25)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }

  return up.concat(down).join(" ");
};

const bladeRibbonPath = (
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

// ============================================================================
// CUSTOM 3D-SHADED SPINNING PIRATE KING GOLD DOUBLOON / CREST (MODE 3)
// ============================================================================
const PirateKingDoubloon3D: React.FC<{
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
  const scaleX = Math.max(0.45, Math.abs(Math.cos(tilt)));
  const edgeShift = -Math.sin(tilt) * 13;

  return (
    <g
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(rot * 0.25).toFixed(1)}) scale(${(s * scaleX).toFixed(3)}, ${s.toFixed(3)})`}
      opacity={op}
    >
      <defs>
        <radialGradient id={`rg-coin-face-${id}`} cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor={PURE_WHITE} />
          <stop offset="35%" stopColor={MOLTEN_GOLD} />
          <stop offset="78%" stopColor={AMBER_GOLD} />
          <stop offset="100%" stopColor="#4A2B00" />
        </radialGradient>
        <radialGradient id={`rg-coin-inner-${id}`} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor={CHAMPAGNE_GOLD} />
          <stop offset="55%" stopColor="#C9870C" />
          <stop offset="100%" stopColor="#5C3600" />
        </radialGradient>
        <linearGradient
          id={`rg-coin-sheen-${id}`}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop offset="0%" stopColor={PURE_WHITE} stopOpacity="0.52" />
          <stop offset="36%" stopColor={PURE_WHITE} stopOpacity="0.06" />
          <stop offset="56%" stopColor={PURE_WHITE} stopOpacity="0.34" />
          <stop offset="100%" stopColor={VOID_BLACK} stopOpacity="0.52" />
        </linearGradient>
        <clipPath id={`rg-coin-clip-${id}`}>
          <circle cx="0" cy="0" r="100" />
        </clipPath>
      </defs>

      <circle r={120} fill={MOLTEN_GOLD} opacity={0.24} />
      <circle cx={edgeShift.toFixed(1)} cy="3" r={101} fill="#6E4400" />
      <circle r={100} fill={`url(#rg-coin-face-${id})`} />
      <circle
        r={84}
        fill={`url(#rg-coin-inner-${id})`}
        stroke="#4A2B00"
        strokeWidth="2.4"
      />
      <circle
        r={76}
        fill="none"
        stroke={PURE_WHITE}
        strokeWidth="1.3"
        strokeDasharray="10 8"
        opacity="0.65"
      />

      <g
        clipPath={`url(#rg-coin-clip-${id})`}
        transform={`rotate(${rot.toFixed(1)})`}
      >
        <polygon
          points="-110,-26 110,-8 110,8 -110,26"
          fill={PURE_WHITE}
          opacity="0.2"
        />
        <line
          x1="-44"
          y1="-42"
          x2="44"
          y2="46"
          stroke="#4A2B00"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <line
          x1="44"
          y1="-42"
          x2="-44"
          y2="46"
          stroke="#4A2B00"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <line
          x1="-44"
          y1="-42"
          x2="44"
          y2="46"
          stroke={PURE_WHITE}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <line
          x1="44"
          y1="-42"
          x2="-44"
          y2="46"
          stroke={PURE_WHITE}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <polygon
          points="-38,24 -44,-18 -18,2 0,-36 18,2 44,-18 38,24"
          fill={MOLTEN_GOLD}
          stroke="#4A2B00"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <rect
          x="-38"
          y="20"
          width="76"
          height="13"
          rx="3"
          fill={HAKI_CRIMSON}
          stroke="#4A2B00"
          strokeWidth="2.4"
        />
        <circle cx="0" cy="-36" r="4.8" fill={PURE_WHITE} />
        <circle cx="-44" cy="-18" r="3.8" fill={HAKI_CRIMSON} />
        <circle cx="44" cy="-18" r="3.8" fill={HAKI_CRIMSON} />
      </g>

      <circle r={100} fill={`url(#rg-coin-sheen-${id})`} />
      <circle
        r={99}
        fill="none"
        stroke={PURE_WHITE}
        strokeWidth="2.2"
        opacity="0.82"
      />
    </g>
  );
};

// ============================================================================
// MAIN GOL D. ROGER PIRATE KING SCENE (60FPS ZERO-LAG, NON-CROP CONTAIN)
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
  const brandName = brand.name || "ROGER // PIRATE KING";

  // ==========================================================================
  // 00. DURATION-WISE PROGRESSION: Golden Dawn (0-30%) -> Mid Haki (30-68%) -> Golden Age (68-100%)
  // ==========================================================================
  const timelineProg = clamp01(g / Math.max(1, totalFrames));
  const isStartGolden = timelineProg < 0.3;
  const isEndGolden = timelineProg >= 0.68 || isLast;
  const isGoldenPhase = isStartGolden || isEndGolden;
  const isMidHaki = !isGoldenPhase;

  const actAccent = isGoldenPhase ? MOLTEN_GOLD : HAKI_CRIMSON;
  const accent = brand.color || actAccent;

  // ==========================================================================
  // 01. HYBRID BEAT CLOCK & PRE-DROP TENSION BUILD-UP
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.1), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 6.8) : 0;

  // 7-frame pre-drop inhale: subtle zoom pull-back + vignette tension before drop
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. 7 DIVERSE NON-FADE OVERLAP TRANSITIONS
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

  // Selective 3D Orbital Depth on Mode 6 Regal Card-Flip cuts
  const isRegal3DShot = incType === 6 && !isLast;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Divine Departure (Kamusari) Crescent Slash
  const kamHead = easeOut(clamp01(t * 1.24));
  const kamTail = easeIO(clamp01((t - 0.16) / 0.84));
  const kamDiag = interpolate(easeOut(t), [0, 1], [-520, 1620], CLAMP);

  // Mode 1: Conqueror's Haki Sky-Split spine
  const splitSpine =
    incType === 1 && wipe
      ? fineBoltPts(
          `rg-split-${index}`,
          { x: 580, y: -40 },
          { x: 500, y: 1960 },
          115,
          5,
        )
      : [];
  const splitHalf = easeIn(t) * 880 + t * 48;

  // Mode 2: No-Touch Haki Clash Detonation (collides & freezes 2 frames, blasts at t = 0.44)
  const clashCollideP = easeIn(clamp01(t / 0.36));
  const clashFreeze = t >= 0.34 && t < 0.48;
  const clashBlastP = clamp01((t - 0.44) / 0.56);
  const clashRevealR = t < 0.44 ? 0 : easeOut(clashBlastP) * 1760;

  // Mode 3: 3D Pirate King Gold Doubloon Ricochet (hits lens at t = 0.45)
  const coinHitT = 0.45;
  const coinFlyP = clamp01(t / 0.82);
  const coinX =
    540 +
    (1 - easeOut(coinFlyP)) * 500 * side +
    Math.sin(coinFlyP * Math.PI * 1.25) * 135 * -side;
  const coinY =
    1760 - easeOut(coinFlyP) * 840 - Math.sin(coinFlyP * Math.PI) * 190;
  const coinR = 46 + easeIn(clamp01(t / 0.72)) * 415;
  const coinTilt = (1 - easeOut(coinFlyP)) * 0.92 * side;
  const coinImpactP = clamp01((t - coinHitT) / (1 - coinHitT));
  const coinRevealR = t < coinHitT ? 0 : easeOut(coinImpactP) * 1760;

  // Mode 4: Supreme King Haki Implosion (compresses inward until t = 0.34, explodes outward)
  const impHitT = 0.34;
  const impInP = easeIn(clamp01(t / impHitT));
  const impOutP = clamp01((t - impHitT) / (1 - impHitT));
  const impRevealR = t < impHitT ? 0 : easeOut(impOutP) * 1760;

  // Mode 5: Twin Cutlass Cross-Carve
  const cut1Reach = easeOut(clamp01(t * 2.2));
  const cut1HalfW = 18 + easeIn(clamp01((t - 0.14) / 0.86)) * 1360;
  const cut2Reach = easeOut(clamp01((t - 0.1) * 2.3));
  const cut2HalfW =
    t > 0.1 ? 18 + easeIn(clamp01((t - 0.24) / 0.76)) * 1360 : 0;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Divine Departure (Kamusari) diagonal cleave unveil
      if (side > 0) {
        clipPath = `polygon(-380px 1920px, -380px 0px, ${(kamDiag - 240).toFixed(1)}px 0px, ${(kamDiag + 340).toFixed(1)}px 1920px)`;
      } else {
        const inv = 1080 - kamDiag;
        clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 240).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
      }
      sc = 1 + (1 - easeOut(t)) * 0.16;
      rot = (1 - easeOut(t)) * -5 * side;
      bright = 1 + bell * 0.34;
    } else if (incType === 1) {
      // Conqueror's Haki Sky-Split parting fissure
      const leftEdge = splitSpine.map(
        (p) => `${(p.x - splitHalf).toFixed(1)}px ${p.y.toFixed(1)}px`,
      );
      const rightEdge = [...splitSpine]
        .reverse()
        .map((p) => `${(p.x + splitHalf).toFixed(1)}px ${p.y.toFixed(1)}px`);
      clipPath = `polygon(${leftEdge.concat(rightEdge).join(", ")})`;
      sc = 1 + (1 - easeOut(t)) * 0.16;
      bright = 1 + (1 - t) * 0.4;
    } else if (incType === 2) {
      // No-Touch Haki Clash Detonation
      clipPath = `circle(${clashRevealR.toFixed(1)}px at 540px 960px)`;
      if (t < 0.44) opacity = 0;
      sc = 1.28 - easeOut(clashBlastP) * 0.28;
      bright = 1 + (1 - clashBlastP) * 0.52;
    } else if (incType === 3) {
      // 3D Pirate King Gold Doubloon Ricochet radial golden burst
      clipPath = `circle(${coinRevealR.toFixed(1)}px at ${coinX.toFixed(1)}px ${coinY.toFixed(1)}px)`;
      if (t < coinHitT) opacity = 0;
      sc = 1 + (1 - easeOut(coinImpactP)) * 0.16;
      bright = 1 + (1 - coinImpactP) * 0.42;
    } else if (incType === 4) {
      // Supreme King Haki Implosion -> Outward Detonation
      clipPath = `circle(${impRevealR.toFixed(1)}px at 540px 960px)`;
      if (t < impHitT) opacity = 0;
      sc = 1.32 - easeOut(impOutP) * 0.32;
      bright = 1 + (1 - impOutP) * 0.48;
    } else if (incType === 5) {
      // Twin Cutlass Cross-Carve X-pattern reveal
      const s1 =
        cut1Reach > 0.01
          ? bladeRibbonPath(-120, 200, 1200, 1720, cut1Reach, cut1HalfW)
          : "";
      const s2 =
        cut2Reach > 0.01
          ? bladeRibbonPath(1200, 200, -120, 1720, cut2Reach, cut2HalfW)
          : "";
      const d = `${s1} ${s2}`.trim();
      clipPath = d ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.16;
      rot = (1 - easeOut(t)) * 5.5 * side;
    } else if (incType === 6) {
      // 3D Regal Card Flip & Orbital Depth Entry
      const rem = 1 - easeOut(t);
      flipY = rem * 82 * side;
      flipX = rem * 12 * side;
      tx = rem * 360 * side;
      ty = -bell * 95;
      sc = 0.9 + easeOut(t) * 0.1 + bell * 0.06;
      opacity = smooth(clamp01(t * 2.2));
    }
  }

  // Grounded outgoing motion matched cleanly to the next transition
  if (exit > 0) {
    if (nxtType === 4) {
      sc *= 1 - easeIn(exit) * 0.14;
      bright *= 1 - exit * 0.28;
    } else if (nxtType === 0 || nxtType === 2) {
      sc *= 1 + easeIn(exit) * 0.12;
      bright *= 1 + exit * 0.18;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.22;
    }
  }

  // ==========================================================================
  // 03. NON-CROP CONTAIN CAMERA + ZERO-LATENCY BASS RECOIL & 2D PHONK VIBRATION
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.24, 0.76, 1], [0, 0.46, 0.54, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: { damping: 17.5, stiffness: 215, mass: 0.64 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 95 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 75 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -52 + Math.pow(exit, 2.3) * 52;
  const swerveR = enterArc * 2.8 * side - Math.pow(exit, 2.3) * 3.0 * side;

  // Confident non-crop contain framing; Finale executes a majestic slow push-in
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  if (isLast) {
    cs = 0.89 + easeOut(u) * 0.12;
  } else if (look === 1) {
    cs = 0.99 - drift * 0.05;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-22 + drift * 44) * side;
  } else if (look === 3) {
    cs = 0.95;
    panY = 22 - drift * 44;
  }

  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`rg-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`rg-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`rg-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`rg-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency bass recoil (cosine impulse peaks cleanly at hitAge === 0)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.2 : 2.7));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.16 : 1.48)) * thumpDecay;
  const thumpPow = (isDrop ? 32 : 11) * SHAKE;
  const thumpX = Math.cos(ang) * 0.72 * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.46 + 0.6) * thumpWave * thumpPow;

  // 2) Transition impact tremor synced to exact Kamusari / Clash / Doubloon / Implosion frames
  const impactAge = !isFirst
    ? incType === 2 || incType === 3
      ? frame - 4
      : incType === 4
        ? frame - 3
        : incType === 0 || incType === 1 || incType === 5
          ? frame
          : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D phonk vibration STRICTLY on 4th-beat drops & impact hits
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.4) : 0;
  const vibAmp = (20 * vibDecay + impactVib * 16) * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.45) * 0.68 + Math.sin(hitAge * 4.05 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.85 + 0.65) * 0.68 +
    Math.sin(hitAge * 4.55 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.2) * 0.7 + Math.sin(hitAge * 3.7 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Composed sovereign breathing float between beats
  const calm = 1 - build * 0.82;
  const floatX = Math.sin(g * 0.068 + index * 1.2) * 3.5 * calm;
  const floatY = Math.cos(g * 0.06 + index * 1.5) * 3.5 * calm;
  const floatR = Math.sin(g * 0.048 + index) * 0.3 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    (thumpWave * (isDrop ? 1.9 : 0.5) * beatDir +
      vibWaveR * (1.3 * vibDecay + impactVib * 0.9) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 1.05 * beatDir + impactVib * 0.7 * side) * SHAKE;

  // Pre-drop inhale (-build * 0.038) -> Heavy Pirate King drop punch
  const punch = kick * 0.034 + drop * 0.1 + impactVib * 0.042 - build * 0.038;
  const activeScale = (isRegal3DShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 6 Regal Card-Flip shots
  const orbitRy = isRegal3DShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = isRegal3DShot ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = isRegal3DShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`;

  // Duration-wise cinematic color grade (Golden Dawn -> Aggressive Mid Haki -> Golden Age Climax)
  const baseGrade = isEndGolden
    ? "contrast(1.38) saturate(1.24)"
    : isStartGolden
      ? "contrast(1.36) saturate(1.2)"
      : "contrast(1.44) saturate(1.16)";
  const grade = `${baseGrade} brightness(${(0.97 + kick * 0.05 + drop * 0.22 - build * 0.13).toFixed(2)})`;

  // Bold Crimson (-X) & Molten Gold (+X) chromatic split strictly on drops & impacts
  const split = drop * 38 + impactVib * 18;

  // Non-crop hero framing (full portrait preserved over quarter-res blurred photo backdrop)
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
  // 04. INTERMITTENT ALTERNATING CONQUEROR'S HAKI LIGHTNING (NEVER CONTINUOUS!)
  //     - Mid Haki (30%-68%): Alternates Left/Right single whip on beat 2,
  //       twin opposing whips on heavy 4th-beat drop (beats 1 & 3 stay clean).
  //     - Golden Dawn & Climax: Rare single alternating Haki whip ONLY on
  //       every 4th-beat drop so Golden Rays & 3D flow stay dominant!
  // ==========================================================================
  const isHalfDrop = beatNo > 0 && beatNo % DROP_EVERY === 2;
  const strikeAllowed = hitAge < 7 && (isDrop || (isMidHaki && isHalfDrop));

  // Photographic Sakuga whip ignition (fast lash-in frames 0-2 -> crisp re-flash -> clean fade)
  const strikeDraw = easeOut(clamp01((hitAge + 0.85) / 2.2));
  const strikeAgeNorm = clamp01(hitAge / 7);
  const strikeFlicker =
    hitAge < 1.6
      ? 1
      : hitAge < 2.6
        ? 0.42
        : hitAge < 4.0
          ? 0.92
          : clamp01(1 - (hitAge - 4.0) / 3.0);

  // Alternate Left (0) and Right (1) flanks cleanly between strikes; twin whips only on Mid-Haki drops
  const altIndex = isMidHaki
    ? Math.floor(beatNo / 2)
    : Math.floor(beatNo / DROP_EVERY);
  const flankList = isMidHaki && isDrop ? [0, 1] : [altIndex % 2 === 0 ? 0 : 1];

  const selectiveStrikes = strikeAllowed
    ? flankList.map((k) => {
        const isLeft = k === 0;
        const s = `rg-whip-${beatNo}-${k}`;
        const x0 = isLeft
          ? -30 + random(`${s}-a`) * 150
          : 1110 - random(`${s}-a`) * 150;
        const y0 = 140 + random(`${s}-y0`) * 360;
        const x1 = isLeft
          ? 40 + random(`${s}-b`) * 180
          : 1040 - random(`${s}-b`) * 180;
        const y1 = y0 + 780 + random(`${s}-y1`) * 620;
        // Graceful outward-sweeping control point keeps center face 100% unobstructed
        const cx = isLeft
          ? 240 + random(`${s}-cx`) * 95
          : 840 - random(`${s}-cx`) * 95;
        const cy = (y0 + y1) / 2 + (random(`${s}-cy`) - 0.5) * 180;
        return buildSakugaStrike(
          s,
          { x: x0, y: y0 },
          { x: cx, y: cy },
          { x: x1, y: y1 },
          76,
          isLeft ? 1 : -1,
        );
      })
    : [];

  // ==========================================================================
  // 05. CREATIVE GOLDEN AGE ATMOSPHERE: 3D GOLDEN PARTICLE RIVER, BOKEH & GOD-RAYS
  // ==========================================================================
  // 1) One-way Conqueror's Haki / Golden Shockwave Ring on drops & key clash transitions
  const ringAge =
    !isFirst && (incType === 2 || incType === 3) && frame >= 4 && frame < 19
      ? frame - 4
      : !isFirst && incType === 4 && frame >= 3 && frame < 18
        ? frame - 3
        : isDrop && hitAge < 15
          ? hitAge
          : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));

  // 2) Flowing Golden Wind-River Ribbon Curves (graceful golden currents gliding through golden phases)
  const goldenStreamOp = isGoldenPhase
    ? Math.min(0.62, (0.28 + kick * 0.16 + drop * 0.22) * AURA)
    : 0.12 + drop * 0.14;

  // 3) Near-Camera Large Soft Golden Bokeh Orbs (cinematic foreground depth-of-field!)
  const bokehCount = isGoldenPhase ? 12 : 6;
  const foregroundBokeh = Array.from({ length: bokehCount }, (_, i) => {
    const seed = i * 131 + 17;
    const isLeft = i % 2 === 0;
    const speed = 3.2 + (i % 4) * 1.4;
    const y = 2060 - ((g * speed + random(`bk-y-${seed}`) * 2240) % 2300);
    const driftWave = Math.sin(g * 0.024 + i * 1.9) * 48;
    const x =
      (isLeft
        ? -20 + random(`bk-x-${seed}`) * 240
        : 860 + random(`bk-x-${seed}`) * 240) +
      driftWave -
      camX * 0.55;
    const r = 18 + (i % 4) * 14 + drop * 6;
    const op = (0.14 + (i % 3) * 0.06 + drop * 0.08) * AURA;
    return { x, y, r, op, warm: i % 3 !== 0 };
  });

  // 4) Flowing 3D Golden Dust & Diamond Flakes Stream (graceful upward-diagonal curl current!)
  const goldFlowCount = isGoldenPhase ? 38 : 22;
  const goldenFlowParticles = Array.from({ length: goldFlowCount }, (_, i) => {
    const z =
      1 -
      ((random(`gf-z-${i}`) + g * (0.0052 + random(`gf-zs-${i}`) * 0.0055)) %
        1);
    const persp = 1 / (0.24 + z);
    const flowT = (random(`gf-p-${i}`) + g * (0.0038 + (i % 5) * 0.0009)) % 1;
    const baseAngle = random(`gf-a-${i}`) * Math.PI * 2 + g * 0.0028;
    const radialDist = (225 + random(`gf-r-${i}`) * 285) * persp;
    const windSwayX = Math.sin(flowT * Math.PI * 2 + i * 1.3) * 55 * persp;
    const windLiftY = (0.5 - flowT) * 260 * persp;

    const parX = orbitRy * 4.5 + camX * 0.34;
    const parY = orbitRx * 4.5 - camY * 0.34;

    const px =
      540 + Math.cos(baseAngle) * radialDist + windSwayX - parX * persp * 0.6;
    const py =
      960 + Math.sin(baseAngle) * radialDist + windLiftY + parY * persp * 0.6;
    const size =
      (1.8 + random(`gf-sz-${i}`) * 2.6) *
      persp *
      (1 + kick * 0.14 + drop * 0.2);
    const op = Math.min(
      0.95,
      Math.sin((1 - z) * Math.PI) * (isGoldenPhase ? 0.92 : 0.72) * AURA,
    );
    const spinDeg = g * (2.2 + (i % 4) * 1.1) * (i % 2 === 0 ? 1 : -1) + i * 28;
    const kind = i % 3; // 0: glowing gold orb, 1: 3D spinning gold diamond flake, 2: 4-point star glint
    const col = isGoldenPhase
      ? i % 4 === 0
        ? PURE_WHITE
        : i % 2 === 0
          ? MOLTEN_GOLD
          : CHAMPAGNE_GOLD
      : i % 4 === 0
        ? PURE_WHITE
        : i % 3 === 0
          ? HAKI_CRIMSON
          : MOLTEN_GOLD;

    return { px, py, size, op, spinDeg, kind, col };
  });

  // 5) Horizontal Anamorphic Golden / Crimson Flare strictly on drops & key transitions
  const flareOpacity = Math.min(
    0.88,
    (drop * 0.78 +
      impactVib * 0.6 +
      (isLast ? 0.38 + kick * 0.22 : 0) +
      (wipe && (incType === 0 || incType === 2 || incType === 3)
        ? bell * 0.72
        : 0)) *
      AURA,
  );

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: outerTransform,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
          boxShadow:
            wipe && incType === 6
              ? `inset 0 0 0 3.5px ${MOLTEN_GOLD}, 0 24px 60px rgba(0,0,0,0.86)`
              : undefined,
        }}
      >
        <AbsoluteFill
          style={{ backgroundColor: VOID_BLACK, overflow: "hidden" }}
        >
          {/* QUARTER-RES BLURRED PHOTO BACKDROP (CLEARLY VISIBLE BEHIND NON-9:16 IMAGES!) */}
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
                isGoldenPhase
                  ? "blur(10px) brightness(0.72) saturate(1.36) contrast(1.08)"
                  : "blur(10px) brightness(0.64) saturate(1.28) contrast(1.12)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Soft Translucent Mood Tint (never covers the blurred photo with solid color) */}
          <AbsoluteFill
            style={{
              background: isGoldenPhase
                ? `radial-gradient(ellipse at 50% 24%, ${MOLTEN_GOLD}55 0%, ${AMBER_GOLD}30 62%, transparent 100%)`
                : `radial-gradient(ellipse at 50% 42%, ${HAKI_CRIMSON}3c 0%, ${HAKI_DEEP}42 70%, transparent 100%)`,
              mixBlendMode: "soft-light",
              opacity: 0.4,
              pointerEvents: "none",
            }}
          />

          {/* RADIANT GOLDEN AGE / CONQUEROR'S AURA HALO BEHIND ROGER */}
          <AbsoluteFill
            style={{
              background: isGoldenPhase
                ? `radial-gradient(circle at 50% 40%, ${PURE_WHITE}58 0%, ${MOLTEN_GOLD}64 28%, ${AMBER_GOLD}28 56%, transparent 80%)`
                : `radial-gradient(circle at 50% 44%, ${DIVINE_ROSE}40 0%, ${HAKI_CRIMSON}44 32%, ${MOLTEN_GOLD}22 58%, transparent 80%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                1,
                ((isEndGolden ? 0.66 : isStartGolden ? 0.56 : 0.44) +
                  kick * 0.2 +
                  drop * 0.26) *
                  AURA,
              ),
              transform: `scale(${(1 + Math.sin(g * 0.055) * 0.05 + kick * 0.04 + drop * 0.07).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* BEHIND-SUBJECT VOLUMETRIC GOLDEN SUNBURST RAYS + GRAND LINE COMPASS FILIGREE */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <linearGradient
                  id={`rg-godray-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={PURE_WHITE} stopOpacity="0.64" />
                  <stop
                    offset="42%"
                    stopColor={CHAMPAGNE_GOLD}
                    stopOpacity="0.34"
                  />
                  <stop
                    offset="75%"
                    stopColor={MOLTEN_GOLD}
                    stopOpacity="0.12"
                  />
                  <stop offset="100%" stopColor={MOLTEN_GOLD} stopOpacity="0" />
                </linearGradient>
                <linearGradient
                  id={`rg-diag-ray-${index}`}
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={CHAMPAGNE_GOLD}
                    stopOpacity="0.46"
                  />
                  <stop
                    offset="55%"
                    stopColor={MOLTEN_GOLD}
                    stopOpacity="0.16"
                  />
                  <stop offset="100%" stopColor={MOLTEN_GOLD} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* 1. VOLUMETRIC GOLDEN SUNBURST RAYS (STRONG IN GOLDEN PHASES, SUBTLE IN MID HAKI) */}
              <g
                opacity={Math.min(
                  1,
                  ((isEndGolden ? 0.62 : isStartGolden ? 0.5 : 0.16) +
                    kick * 0.18 +
                    drop * 0.24) *
                    AURA,
                )}
              >
                {[-3, -2, -1, 0, 1, 2, 3].map((rIdx) => {
                  const sway = Math.sin(g * 0.022 + rIdx * 1.1) * 22;
                  const topX = 540 + rIdx * 102 + sway * 0.6;
                  const botX = 540 + rIdx * 238 + sway * 1.4;
                  const topW = rIdx === 0 ? 92 : 44;
                  const botW = rIdx === 0 ? 265 : 138;
                  return (
                    <polygon
                      key={`sunray-${rIdx}`}
                      points={`${(topX - topW).toFixed(1)},-20 ${(topX + topW).toFixed(1)},-20 ${(botX + botW).toFixed(1)},1780 ${(botX - botW).toFixed(1)},1780`}
                      fill={`url(#rg-godray-${index})`}
                      opacity={rIdx === 0 ? 0.58 : 0.34}
                    />
                  );
                })}

                {/* Soft Angled Golden Cathedral Shafts sweeping diagonally from top corners */}
                {isGoldenPhase && (
                  <>
                    <polygon
                      points="-60,-20 260,-20 1120,1480 760,1480"
                      fill={`url(#rg-diag-ray-${index})`}
                      opacity={0.32 + Math.sin(g * 0.03) * 0.08}
                    />
                    <polygon
                      points="820,-20 1140,-20 320,1480 -40,1480"
                      fill={`url(#rg-diag-ray-${index})`}
                      opacity={0.26 + Math.cos(g * 0.03) * 0.08}
                    />
                  </>
                )}
              </g>

              {/* 2. DELICATE ROTATING GRAND LINE NAUTICAL COMPASS HALO BEHIND ROGER */}
              <g
                transform={`translate(540, ${isLast ? 820 : 940})`}
                fill="none"
                strokeLinecap="round"
              >
                <g transform={`rotate(${(g * 0.22).toFixed(2)})`}>
                  <circle
                    r={isLast ? 430 + kick * 12 : 545 + kick * 10 + drop * 16}
                    stroke={isGoldenPhase ? MOLTEN_GOLD : HAKI_CRIMSON}
                    strokeWidth={2.5}
                    strokeDasharray="18 14"
                    opacity={Math.min(
                      0.65,
                      (isGoldenPhase ? 0.42 : 0.28) * AURA,
                    )}
                  />
                  {/* Cardinal Compass Points on Outer Ring */}
                  {isGoldenPhase &&
                    [0, 90, 180, 270].map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const rIn = isLast ? 410 : 520;
                      const rOut = isLast ? 465 : 580;
                      return (
                        <line
                          key={`cp-${deg}`}
                          x1={(Math.cos(rad) * rIn).toFixed(1)}
                          y1={(Math.sin(rad) * rIn).toFixed(1)}
                          x2={(Math.cos(rad) * rOut).toFixed(1)}
                          y2={(Math.sin(rad) * rOut).toFixed(1)}
                          stroke={CHAMPAGNE_GOLD}
                          strokeWidth={3}
                          opacity={0.55}
                        />
                      );
                    })}
                </g>

                <g transform={`rotate(${(-g * 0.34).toFixed(2)})`}>
                  <circle
                    r={isLast ? 485 + drop * 18 : 615 + drop * 20}
                    stroke={isGoldenPhase ? CHAMPAGNE_GOLD : MOLTEN_GOLD}
                    strokeWidth={3.5 + drop * 2}
                    strokeDasharray="380 260 140 240"
                    opacity={Math.min(
                      0.78,
                      ((isLast ? 0.52 : 0.34) + kick * 0.14 + drop * 0.22) *
                        AURA,
                    )}
                  />
                </g>
              </g>
            </svg>
          </AbsoluteFill>

          {/* NON-CROP HERO PORTRAIT + 3D DEPTH PARALLAX + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {isRegal3DShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`rg-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.46 - k * 0.12,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.42) saturate(1.22)")}
                </AbsoluteFill>
              ))}

            {photo(grade)}

            {/* Crisp Drop Impact Zoom-Echo */}
            {isDrop && hitAge < 7 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.36,
                  transform: `scale(${(1.038 + hitAge * 0.017).toFixed(3)})`,
                  transformOrigin: "50% 44%",
                }}
              >
                {photo("contrast(1.4) brightness(0.88)")}
              </AbsoluteFill>
            )}

            {/* Crimson (-X) & Molten Gold (+X) Chromatic Split on Drops */}
            {split > 8 && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.4, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.09).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(6.2) hue-rotate(-52deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.38, split * 0.009),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.09).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.4) hue-rotate(-6deg) brightness(0.84)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Warm Golden / Conqueror's Crimson Atmospheric Rim Wash */}
          <AbsoluteFill
            style={{
              background: isGoldenPhase
                ? `linear-gradient(150deg, ${MOLTEN_GOLD}52 0%, transparent 38%, transparent 62%, ${CHAMPAGNE_GOLD}38 100%)`
                : `linear-gradient(135deg, ${HAKI_CRIMSON}4c 0%, transparent 36%, transparent 62%, ${MOLTEN_GOLD}40 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(1, (0.36 + kick * 0.2 + drop * 0.26) * AURA),
              pointerEvents: "none",
            }}
          />

          {/* Soft Balanced Vignette (keeps blurred photo visible behind non-9:16 images!) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 46%, transparent ${(54 - build * 7 + drop * 5).toFixed(1)}%, rgba(5,3,6,${(0.22 + build * 0.14 - drop * 0.05).toFixed(2)}) 80%, rgba(5,3,6,0.58) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* INTERMITTENT ALTERNATING WANO CONQUEROR'S HAKI WHIPS (NEVER CONTINUOUS!) */}
          {selectiveStrikes.length > 0 && strikeFlicker > 0.02 && (
            <AbsoluteFill
              style={{
                pointerEvents: "none",
                transform: `translate(${(camX * 0.35).toFixed(1)}px, ${(camY * 0.28).toFixed(1)}px)`,
              }}
            >
              <svg width="1080" height="1920" viewBox="0 0 1080 1920">
                {selectiveStrikes.map((st, i) => (
                  <CinemaStrikeGroup
                    key={`drop-haki-${i}`}
                    strike={st}
                    op={strikeFlicker * (isGoldenPhase ? 0.82 : 0.96)}
                    drawProg={strikeDraw}
                    ageNorm={strikeAgeNorm}
                    scale={isDrop ? 1.18 : 0.96}
                    isHaki={true}
                  />
                ))}
              </svg>
            </AbsoluteFill>
          )}

          {/* FOREGROUND 3D FLOWING GOLDEN PARTICLE RIVER, BOKEH & SHOCKWAVE RINGS */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <radialGradient
                  id={`rg-bokeh-warm-${index}`}
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop
                    offset="0%"
                    stopColor={CHAMPAGNE_GOLD}
                    stopOpacity="0.9"
                  />
                  <stop
                    offset="55%"
                    stopColor={MOLTEN_GOLD}
                    stopOpacity="0.45"
                  />
                  <stop offset="100%" stopColor={MOLTEN_GOLD} stopOpacity="0" />
                </radialGradient>
                <radialGradient
                  id={`rg-bokeh-soft-${index}`}
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor={PURE_WHITE} stopOpacity="0.85" />
                  <stop
                    offset="55%"
                    stopColor={CHAMPAGNE_GOLD}
                    stopOpacity="0.35"
                  />
                  <stop offset="100%" stopColor={AMBER_GOLD} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* 1. GRACEFUL FLOWING GOLDEN WIND-CURRENT LIGHT RIBBONS ALONG PERIMETER */}
              <g fill="none" strokeLinecap="round" opacity={goldenStreamOp}>
                <path
                  d="M -120 1560 Q 320 1180 180 680 T 260 -80"
                  stroke={MOLTEN_GOLD}
                  strokeWidth={6}
                  strokeDasharray="240 420"
                  strokeDashoffset={g * 14}
                  opacity={0.45}
                />
                <path
                  d="M 1200 1620 Q 780 1200 920 680 T 820 -80"
                  stroke={CHAMPAGNE_GOLD}
                  strokeWidth={5}
                  strokeDasharray="210 450"
                  strokeDashoffset={g * 12 + 180}
                  opacity={0.42}
                />
              </g>

              {/* 2. 3D FLOWING GOLDEN PARTICLE RIVER (DEPTH-PARALLAX ORBS, DIAMONDS & STAR GLINTS) */}
              {goldenFlowParticles.map((pt, i) => {
                if (pt.kind === 1) {
                  // Spinning 3D Golden Diamond Flake
                  const sx = pt.size * 1.35;
                  const sy = pt.size * 2.25;
                  return (
                    <g
                      key={`gflow-${i}`}
                      transform={`translate(${pt.px.toFixed(1)}, ${pt.py.toFixed(1)}) rotate(${pt.spinDeg.toFixed(1)})`}
                      opacity={pt.op}
                    >
                      <polygon
                        points={`0,${(-sy * 1.45).toFixed(1)} ${(sx * 1.45).toFixed(1)},0 0,${(sy * 1.45).toFixed(1)} ${(-sx * 1.45).toFixed(1)},0`}
                        fill={MOLTEN_GOLD}
                        opacity={0.26}
                      />
                      <polygon
                        points={`0,${(-sy).toFixed(1)} ${sx.toFixed(1)},0 0,${sy.toFixed(1)} ${(-sx).toFixed(1)},0`}
                        fill={pt.col}
                      />
                    </g>
                  );
                }

                if (pt.kind === 2) {
                  // Crisp 4-Point Pirate Treasure Star Glint
                  const arm = pt.size * 3.1;
                  const thin = Math.max(0.9, pt.size * 0.45);
                  return (
                    <g
                      key={`gflow-${i}`}
                      transform={`translate(${pt.px.toFixed(1)}, ${pt.py.toFixed(1)}) rotate(${(pt.spinDeg * 0.5).toFixed(1)})`}
                      opacity={pt.op}
                    >
                      <polygon
                        points={`${(-arm).toFixed(1)},0 0,${(-thin).toFixed(1)} ${arm.toFixed(1)},0 0,${thin.toFixed(1)}`}
                        fill={pt.col}
                      />
                      <polygon
                        points={`0,${(-arm).toFixed(1)} ${thin.toFixed(1)},0 0,${arm.toFixed(1)} ${(-thin).toFixed(1)},0`}
                        fill={PURE_WHITE}
                      />
                    </g>
                  );
                }

                // Soft Volumetric Golden Orb
                return (
                  <g key={`gflow-${i}`} opacity={pt.op}>
                    <circle
                      cx={pt.px.toFixed(1)}
                      cy={pt.py.toFixed(1)}
                      r={(pt.size * 3.0).toFixed(1)}
                      fill={
                        pt.col === HAKI_CRIMSON ? HAKI_CRIMSON : MOLTEN_GOLD
                      }
                      opacity={0.24}
                    />
                    <circle
                      cx={pt.px.toFixed(1)}
                      cy={pt.py.toFixed(1)}
                      r={pt.size.toFixed(1)}
                      fill={pt.col}
                    />
                  </g>
                );
              })}

              {/* 3. FOREGROUND NEAR-CAMERA SOFT GOLDEN BOKEH DEPTH-OF-FIELD ORBS */}
              {foregroundBokeh.map((bk, i) => (
                <circle
                  key={`bokeh-${i}`}
                  cx={bk.x.toFixed(1)}
                  cy={bk.y.toFixed(1)}
                  r={bk.r.toFixed(1)}
                  fill={
                    bk.warm
                      ? `url(#rg-bokeh-warm-${index})`
                      : `url(#rg-bokeh-soft-${index})`
                  }
                  opacity={bk.op}
                />
              ))}

              {/* 4. ONE-WAY SHOCKWAVE RING ON DROPS & KEY CLASH IMPACTS */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={165 + ringEase * 810}
                    fill="none"
                    stroke={isGoldenPhase ? AMBER_GOLD : HAKI_DEEP}
                    strokeWidth={34 * (1 - ringEase * 0.6)}
                    opacity={0.45}
                  />
                  <circle
                    r={165 + ringEase * 810}
                    fill="none"
                    stroke={isGoldenPhase ? MOLTEN_GOLD : HAKI_CRIMSON}
                    strokeWidth={10 * (1 - ringEase * 0.5)}
                    opacity={0.92}
                  />
                  <circle
                    r={145 + ringEase * 735}
                    fill="none"
                    stroke={CHAMPAGNE_GOLD}
                    strokeWidth={3.5 * (1 - ringEase * 0.5)}
                    strokeDasharray="185 95"
                    strokeDashoffset={-g * 12 * side}
                    opacity={0.82}
                  />
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* Sleek Horizontal Anamorphic Golden / Crimson Flare */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: isLast ? 850 : 908 + Math.sin(g * 0.09) * 12,
                height: 54,
                background: isGoldenPhase
                  ? `linear-gradient(180deg, transparent 0%, ${AMBER_GOLD}58 26%, ${MOLTEN_GOLD}ee 44%, ${PURE_WHITE} 50%, ${MOLTEN_GOLD}ee 56%, ${AMBER_GOLD}58 74%, transparent 100%)`
                  : `linear-gradient(180deg, transparent 0%, ${HAKI_CRIMSON}66 26%, ${MOLTEN_GOLD}ee 44%, ${PURE_WHITE} 50%, ${MOLTEN_GOLD}ee 56%, ${HAKI_CRIMSON}66 74%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.32 + drop * 0.82 + impactVib * 0.58 + (isLast ? 0.25 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Silky Golden Diagonal Light Sheen across Golden Phases & 3D Regal Cuts */}
          {(isGoldenPhase || isRegal3DShot) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 39%, ${MOLTEN_GOLD}48 48%, ${PURE_WHITE}62 50%, ${CHAMPAGNE_GOLD}3c 53%, transparent 63%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.58 : 0.44) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Crisp Golden / Haki Drop Highlight Pop */}
          <AbsoluteFill
            style={{
              background: isGoldenPhase ? CHAMPAGNE_GOLD : HAKI_CRIMSON,
              mixBlendMode: "overlay",
              opacity:
                isDrop && hitAge < 3 ? 0.48 - hitAge * 0.14 : kick * 0.06,
              pointerEvents: "none",
            }}
          />

          {/* Clean Luxury Hairline Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? PURE_WHITE : actAccent}`,
              opacity: 0.3 + kick * 0.22 + drop * 0.32,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          SAFE-ZONE CLEAN WATERMARK (PIRATE CROWN + CROSSED BLADES) + PROGRESS BAR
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
            backgroundColor: "rgba(5, 3, 6, 0.88)",
            borderLeft: `5px solid ${HAKI_CRIMSON}`,
            borderRight: `3px solid ${MOLTEN_GOLD}`,
            transform: `scale(${(1 + kick * 0.025 + drop * 0.04).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          <svg width="26" height="24" viewBox="0 0 26 24">
            <line
              x1="4"
              y1="21"
              x2="22"
              y2="5"
              stroke={PURE_WHITE}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <line
              x1="22"
              y1="21"
              x2="4"
              y2="5"
              stroke={PURE_WHITE}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <polygon
              points="4,17 2.5,7 9,12 13,4 17,12 23.5,7 22,17"
              fill={MOLTEN_GOLD}
              stroke={VOID_BLACK}
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <rect
              x="4"
              y="16.5"
              width="18"
              height="3.2"
              rx="1"
              fill={HAKI_CRIMSON}
            />
            <circle cx="13" cy="4" r="1.8" fill={PURE_WHITE} />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: PURE_WHITE,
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
          UNCLIPPED GOL D. ROGER TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.85 ? (1 - t) / 0.15 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: DIVINE DEPARTURE (KAMUSARI) — SLEEK CRESCENT SLASH + FINE SPARKS */}
            {incType === 0 && (
              <g>
                <g opacity={1 - easeIn(t) * 0.38}>
                  <polygon
                    points={kamusariCrescentPoly(kamTail, kamHead, 220, side)}
                    fill={isGoldenPhase ? AMBER_GOLD : HAKI_CRIMSON}
                    opacity={0.34}
                  />
                  <polygon
                    points={kamusariCrescentPoly(kamTail, kamHead, 120, side)}
                    fill={isGoldenPhase ? MOLTEN_GOLD : DIVINE_ROSE}
                    opacity={0.86}
                  />
                  {!isGoldenPhase && (
                    <polygon
                      points={kamusariCrescentPoly(kamTail, kamHead, 58, side)}
                      fill={VOID_BLACK}
                      opacity={0.92}
                    />
                  )}
                  <polygon
                    points={kamusariCrescentPoly(kamTail, kamHead, 30, side)}
                    fill={CHAMPAGNE_GOLD}
                    opacity={0.95}
                  />
                  <polygon
                    points={kamusariCrescentPoly(kamTail, kamHead, 10, side)}
                    fill={PURE_WHITE}
                  />
                </g>

                {Array.from({ length: 26 }, (_, k) => {
                  const born = random(`kam-b-${index}-${k}`) * 0.62;
                  const life = t - born;
                  if (life < 0 || life > 0.46) return null;
                  const o = kamusariCurvePt(
                    easeOut(clamp01(born * 1.24)),
                    side,
                  );
                  const a = random(`kam-a-${index}-${k}`) * Math.PI * 2;
                  const dist =
                    24 + life * (190 + random(`kam-s-${index}-${k}`) * 240);
                  const rad = (2.2 + (k % 4) * 1.6) * (1 - life / 0.46);
                  const col = isGoldenPhase
                    ? k % 3 === 0
                      ? PURE_WHITE
                      : MOLTEN_GOLD
                    : k % 3 === 0
                      ? MOLTEN_GOLD
                      : HAKI_CRIMSON;
                  return (
                    <circle
                      key={`kam-sp-${k}`}
                      cx={(o.x + Math.cos(a) * dist).toFixed(1)}
                      cy={(o.y + Math.sin(a) * dist).toFixed(1)}
                      r={rad.toFixed(1)}
                      fill={col}
                      opacity={1 - life / 0.46}
                    />
                  );
                })}
              </g>
            )}

            {/* MODE 1: SKY-SPLIT — RAZOR-SHARP PARTING PLASMA SEAM */}
            {incType === 1 && (
              <g opacity={1 - easeIn(t) * 0.45}>
                {[-1, 1].map((sDir) => (
                  <CinemaLightning
                    key={`skysplit-${sDir}`}
                    pts={splitSpine.map((p) => ({
                      x: p.x + sDir * splitHalf,
                      y: p.y,
                    }))}
                    op={0.95}
                    scale={1.15}
                    isHaki={!isGoldenPhase}
                  />
                ))}
              </g>
            )}

            {/* MODE 2: NO-TOUCH HAKI CLASH DETONATION */}
            {incType === 2 && (
              <g>
                {t < 0.56 && (
                  <g opacity={t < 0.44 ? 1 : clamp01((0.56 - t) / 0.12)}>
                    {(() => {
                      const leftX = -180 + clashCollideP * 680;
                      const rightX = 1260 - clashCollideP * 680;
                      return (
                        <>
                          <circle
                            cx={leftX.toFixed(1)}
                            cy={960}
                            r={230}
                            fill={HAKI_CRIMSON}
                            opacity={0.38}
                          />
                          <circle
                            cx={leftX.toFixed(1)}
                            cy={960}
                            r={105}
                            fill={MOLTEN_GOLD}
                            opacity={0.82}
                          />
                          <circle
                            cx={rightX.toFixed(1)}
                            cy={960}
                            r={230}
                            fill={CLASH_VIOLET}
                            opacity={0.38}
                          />
                          <circle
                            cx={rightX.toFixed(1)}
                            cy={960}
                            r={105}
                            fill={PURE_WHITE}
                            opacity={0.76}
                          />

                          {clashFreeze && (
                            <g>
                              <ellipse
                                cx={540}
                                cy={960}
                                rx={30}
                                ry={175}
                                fill={VOID_BLACK}
                                stroke={PURE_WHITE}
                                strokeWidth={3.5}
                              />
                              <CinemaLightning
                                pts={fineBoltPts(
                                  `nt-clash-${index}`,
                                  { x: 540, y: 280 },
                                  { x: 540, y: 1640 },
                                  75,
                                  5,
                                )}
                                op={0.95}
                                scale={1.1}
                                isHaki={!isGoldenPhase}
                              />
                            </g>
                          )}
                        </>
                      );
                    })()}
                  </g>
                )}

                {clashRevealR > 5 && (
                  <g fill="none" opacity={1 - easeIn(clashBlastP) * 0.42}>
                    <circle
                      cx={540}
                      cy={960}
                      r={clashRevealR}
                      stroke={HAKI_CRIMSON}
                      strokeWidth={54 * (1 - clashBlastP * 0.5)}
                      opacity={0.44}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={clashRevealR}
                      stroke={MOLTEN_GOLD}
                      strokeWidth={16 * (1 - clashBlastP * 0.4)}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={clashRevealR * 0.86}
                      stroke={CLASH_VIOLET}
                      strokeWidth={7}
                      strokeDasharray="175 90"
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={clashRevealR}
                      stroke={PURE_WHITE}
                      strokeWidth={4}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: 3D PIRATE KING GOLD DOUBLOON RICOCHET + RADIAL GOLDEN BURST */}
            {incType === 3 && (
              <g>
                {coinRevealR > 5 && (
                  <g fill="none" opacity={1 - easeIn(coinImpactP) * 0.45}>
                    <circle
                      cx={coinX.toFixed(1)}
                      cy={coinY.toFixed(1)}
                      r={coinRevealR}
                      stroke={AMBER_GOLD}
                      strokeWidth={44 * (1 - coinImpactP * 0.5)}
                      opacity={0.42}
                    />
                    <circle
                      cx={coinX.toFixed(1)}
                      cy={coinY.toFixed(1)}
                      r={coinRevealR}
                      stroke={MOLTEN_GOLD}
                      strokeWidth={13 * (1 - coinImpactP * 0.4)}
                    />
                    <circle
                      cx={coinX.toFixed(1)}
                      cy={coinY.toFixed(1)}
                      r={coinRevealR}
                      stroke={PURE_WHITE}
                      strokeWidth={3.5}
                    />
                  </g>
                )}

                {t < 0.84 &&
                  [4, 3, 2, 1].map((k) => {
                    const qt = clamp01(t - k * 0.04);
                    const qp = clamp01(qt / 0.82);
                    const wx =
                      540 +
                      (1 - easeOut(qp)) * 500 * side +
                      Math.sin(qp * Math.PI * 1.25) * 135 * -side;
                    const wy =
                      1760 - easeOut(qp) * 840 - Math.sin(qp * Math.PI) * 190;
                    const wr =
                      (46 + easeIn(clamp01(qt / 0.72)) * 415) * (1 - k * 0.09);
                    return (
                      <circle
                        key={`cwake-${k}`}
                        cx={wx.toFixed(1)}
                        cy={wy.toFixed(1)}
                        r={wr.toFixed(1)}
                        fill={k === 1 ? PURE_WHITE : MOLTEN_GOLD}
                        opacity={(0.22 - k * 0.04) * clamp01((0.84 - t) / 0.34)}
                      />
                    );
                  })}

                {t < 0.84 && (
                  <PirateKingDoubloon3D
                    id={`${index}`}
                    x={coinX}
                    y={coinY}
                    r={coinR}
                    rot={frame * 30 * side}
                    tilt={coinTilt}
                    op={t < 0.55 ? 1 : clamp01((0.84 - t) / 0.29)}
                  />
                )}
              </g>
            )}

            {/* MODE 4: SUPREME KING HAKI IMPLOSION */}
            {incType === 4 && (
              <g fill="none">
                {t < impHitT + 0.14 && (
                  <g
                    opacity={
                      t < impHitT ? 0.92 : clamp01(1 - (t - impHitT) / 0.14)
                    }
                  >
                    {[0, 1, 2].map((k) => {
                      const r = Math.max(
                        24,
                        (760 - impInP * 710) * (1 - k * 0.22),
                      );
                      return (
                        <circle
                          key={`imp-in-${k}`}
                          cx={540}
                          cy={960}
                          r={r}
                          stroke={
                            k === 0
                              ? isGoldenPhase
                                ? MOLTEN_GOLD
                                : HAKI_CRIMSON
                              : k === 1
                                ? CHAMPAGNE_GOLD
                                : PURE_WHITE
                          }
                          strokeWidth={12 - k * 3}
                        />
                      );
                    })}
                  </g>
                )}

                {impRevealR > 5 && (
                  <g opacity={1 - easeIn(impOutP) * 0.45}>
                    <circle
                      cx={540}
                      cy={960}
                      r={impRevealR}
                      stroke={isGoldenPhase ? AMBER_GOLD : HAKI_CRIMSON}
                      strokeWidth={48 * (1 - impOutP * 0.5)}
                      opacity={0.44}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={impRevealR}
                      stroke={MOLTEN_GOLD}
                      strokeWidth={14 * (1 - impOutP * 0.4)}
                    />
                    <circle
                      cx={540}
                      cy={960}
                      r={impRevealR}
                      stroke={PURE_WHITE}
                      strokeWidth={4}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 5: TWIN CUTLASS CROSS-CARVE */}
            {incType === 5 && (
              <g>
                {cut1Reach > 0.02 && (
                  <g opacity={clamp01(1 - t * 0.85)} strokeLinecap="round">
                    <line
                      x1={-120}
                      y1={200}
                      x2={(-120 + 1320 * cut1Reach).toFixed(1)}
                      y2={(200 + 1520 * cut1Reach).toFixed(1)}
                      stroke={isGoldenPhase ? AMBER_GOLD : HAKI_CRIMSON}
                      strokeWidth={34}
                      opacity={0.44}
                    />
                    <line
                      x1={-120}
                      y1={200}
                      x2={(-120 + 1320 * cut1Reach).toFixed(1)}
                      y2={(200 + 1520 * cut1Reach).toFixed(1)}
                      stroke={MOLTEN_GOLD}
                      strokeWidth={11}
                    />
                    <line
                      x1={-120}
                      y1={200}
                      x2={(-120 + 1320 * cut1Reach).toFixed(1)}
                      y2={(200 + 1520 * cut1Reach).toFixed(1)}
                      stroke={PURE_WHITE}
                      strokeWidth={3.5}
                    />
                  </g>
                )}

                {cut2Reach > 0.02 && (
                  <g
                    opacity={clamp01(1 - (t - 0.1) * 0.9)}
                    strokeLinecap="round"
                  >
                    <line
                      x1={1200}
                      y1={200}
                      x2={(1200 - 1320 * cut2Reach).toFixed(1)}
                      y2={(200 + 1520 * cut2Reach).toFixed(1)}
                      stroke={isGoldenPhase ? AMBER_GOLD : HAKI_CRIMSON}
                      strokeWidth={34}
                      opacity={0.44}
                    />
                    <line
                      x1={1200}
                      y1={200}
                      x2={(1200 - 1320 * cut2Reach).toFixed(1)}
                      y2={(200 + 1520 * cut2Reach).toFixed(1)}
                      stroke={MOLTEN_GOLD}
                      strokeWidth={11}
                    />
                    <line
                      x1={1200}
                      y1={200}
                      x2={(1200 - 1320 * cut2Reach).toFixed(1)}
                      y2={(200 + 1520 * cut2Reach).toFixed(1)}
                      stroke={PURE_WHITE}
                      strokeWidth={3.5}
                    />
                  </g>
                )}

                {t > 0.16 && t < 0.78 && (
                  <g
                    transform={`translate(540, 960) rotate(${(t * 90).toFixed(1)}) scale(${(0.85 + bell * 0.65).toFixed(2)})`}
                    opacity={bell}
                  >
                    <polygon
                      points="-260,0 0,-16 260,0 0,16"
                      fill={PURE_WHITE}
                    />
                    <polygon
                      points="0,-260 -16,0 0,260 16,0"
                      fill={MOLTEN_GOLD}
                    />
                    <circle r={38} fill={MOLTEN_GOLD} opacity={0.55} />
                  </g>
                )}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP IMPACT FLASHES ON KEY TRANSITIONS */}
      {!isFirst &&
        ((incType === 0 && frame >= 1 && frame < 5) ||
          (incType === 1 && frame < 5) ||
          (incType === 2 && frame >= 4 && frame < 9) ||
          (incType === 3 && frame >= 4 && frame < 8) ||
          (incType === 4 && frame >= 3 && frame < 8)) && (
          <AbsoluteFill
            style={{
              background: isGoldenPhase ? CHAMPAGNE_GOLD : PURE_WHITE,
              mixBlendMode: "screen",
              opacity:
                0.38 *
                (1 -
                  clamp01(
                    (frame -
                      (incType === 2 || incType === 3
                        ? 4
                        : incType === 4
                          ? 3
                          : incType === 0
                            ? 1
                            : 0)) /
                      4.5,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const GolDRogerPirateKing: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={VOID_BLACK}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);
