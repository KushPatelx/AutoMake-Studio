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
// TUNE THESE TO YOUR SLOWED BRAZILIAN PHONK / DARK STADIUM 808 TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat triggers a heavy grounded R9 bass drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // nimble micro-punch & heavy grounded recoil scale (0.75 calmer, 1.25 harder)
const AURA = 1.18; // liquid-chrome streaks, god-rays, backlight halo & border dust intensity
const SURPRISE_EVERY = 4; // triggers a 3D Mythic Heavy-Strider Card Flip every Nth cut

// ============================================================================
// R9 "O FENÔMENO" FOUR-ACT PALETTE
// 90s Prodigy -> Inter Liquid Chrome -> Yokohama Gold & Galáctico White -> Legacy
// ============================================================================
const OBSIDIAN_PITCH = "#04060A";
const CHARCOAL_90S = "#080A10";
const BARCA_GARNET = "#A50044";
const BARCA_COBALT = "#004D98";
const NOSTALGIA_AMBER = "#F5A623";

const INTER_BLUE = "#0047AB";
const INTER_DEEP = "#041A47";
const MERCURIAL_CHROME = "#DDE7F0";
const CHROME_STEEL = "#8EA3B8";
const MUTED_SLATE = "#1B2432";

const SELECAO_GOLD = "#FFD000";
const SELECAO_EMERALD = "#009B3A";
const EMERALD_DEEP = "#024A1D";
const GALACTICO_WHITE = "#F8FAFC";
const CHAMPAGNE_GOLD = "#F5C542";
const GOLD_DEEP = "#6E4A05";

const MILAN_CRIMSON = "#C8102E";
const WARM_IVORY = "#FFF7E2";
const PURE_WHITE = "#FFFFFF";

// Exact 10-frame active overlap (~1/3 sec at 30fps) so cuts slice, streak, shatter & collide
const OVERLAP_FRAMES = 10;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

type Pt = { x: number; y: number };

/**
 * Resolves which of Ronaldo Nazário's 4 mythic acts a cut belongs to:
 * 1: Teenage Prodigy & Unstoppable Blur (Cruzeiro, PSV & Barcelona 1993-1997)
 * 2: Il Fenomeno, Paris Mystery & Shattered Knees (Inter Milan 1997-2001)
 * 3: Yokohama Redemption & Galáctico Royalty (2002 World Cup & Real Madrid 2002-2006)
 * 4: Eternal "Real Ronaldo" Legacy (AC Milan, Corinthians & 2011 Farewell)
 */
const actAt = (i: number, total: number): 1 | 2 | 3 | 4 => {
  if (total <= 1 || i === total - 1) return 4;
  const p = i / (total - 1);
  if (p < 0.25) return 1;
  if (p < 0.52) return 2;
  if (p < 0.78) return 3;
  return 4;
};

// 8 Bespoke Signature R9 Transitions + Finale Circular Shockwave (Mode 8):
// 0: Liquid Mercury ("Mercurial") Slipstream Wipe (molten chrome, cobalt & yellow ribbons)
// 1: Double Pedalada (Step-Over) Hypnotic Shutter (left-right slice-feints + echo silhouettes)
// 2: 14-Second Flash-Start Kick-Off Cut (upper hairline spark stillness -> supersonic launch)
// 3: Shattered-Knee Fracture -> Golden Resurrection Bridge (Act 2 -> Act 3 comeback explosion)
// 4: Compostela "Freight Train" Momentum Sweep (3 staggered diagonal ghosts + turf sparks)
// 5: 3D Yokohama Chrome-Gold Football Launch (3D silver-gold ball + emerald-chrome vapor)
// 6: Old Trafford Standing-Ovation Floodlight Part (gold-white spotlights + center parting)
// 7: 3D Mythic Heavy-Strider Card Flip (surprise 3D perspective slam + chrome slabs + Z-embers)
// 8: Finale Golden-and-Chrome Circular Shockwave (majestic coronation arrival)
const SKILL_ROTATION = [0, 1, 4, 5, 2, 6, 3];

const isSurprise3D = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const transitionAt = (i: number, total: number): number => {
  if (i <= 0) return -1;
  // Final coronation shot enters through the sweeping golden-and-chrome circular shockwave
  if (total > 2 && i === total - 1) return 8;
  // Moving out of Act 2's darkest injury era into Act 3's 2002 Yokohama comeback triggers Mode 3!
  if (total >= 5 && actAt(i, total) === 3 && actAt(i - 1, total) === 2)
    return 3;
  // Every 4th cut unleashes the 3D Mythic Heavy-Strider Card Flip
  if (isSurprise3D(i, total)) return 7;
  return SKILL_ROTATION[(i - 1) % SKILL_ROTATION.length];
};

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
// 3D SHADED YOKOHAMA CHROME-GOLD FOOTBALL FOR MODE 5 LAUNCH
// ============================================================================
const PHI = 1.6180339;
const BALL_VERTS: number[][] = [-1, 1]
  .flatMap((a) =>
    [-PHI, PHI].flatMap((b) => [
      [0, a, b],
      [a, b, 0],
      [b, 0, a],
    ]),
  )
  .map((v) => {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  });

const YokohamaChromeBall3D: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  rot: number;
  op?: number;
}> = ({ id, x, y, r, rot, op = 1 }) => {
  if (r <= 2 || op <= 0.01) return null;

  const ax = (rot * Math.PI) / 180;
  const ay = ax * 0.72;
  const cosX = Math.cos(ax);
  const sinX = Math.sin(ax);
  const cosY = Math.cos(ay);
  const sinY = Math.sin(ay);

  const spin = (v: number[]): number[] => {
    const y1 = v[1] * cosX - v[2] * sinX;
    const z1 = v[1] * sinX + v[2] * cosX;
    return [v[0] * cosY + z1 * sinY, y1, -v[0] * sinY + z1 * cosY];
  };

  return (
    <g
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(r / 100).toFixed(3)})`}
      opacity={op}
    >
      <defs>
        <radialGradient id={`r9-ball-base-${id}`} cx="32%" cy="26%" r="74%">
          <stop offset="0%" stopColor={PURE_WHITE} />
          <stop offset="48%" stopColor={MERCURIAL_CHROME} />
          <stop offset="86%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </radialGradient>
        <radialGradient id={`r9-ball-shade-${id}`} cx="28%" cy="24%" r="76%">
          <stop offset="0%" stopColor={PURE_WHITE} stopOpacity="0.52" />
          <stop offset="52%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#04060A" stopOpacity="0.72" />
        </radialGradient>
        <clipPath id={`r9-ball-clip-${id}`}>
          <circle cx="0" cy="0" r="100" />
        </clipPath>
      </defs>

      {/* Liquid-Chrome & Gold Vapor Halo */}
      <circle r={126} fill={SELECAO_GOLD} opacity={0.22} />
      <circle r={100} fill={`url(#r9-ball-base-${id})`} />

      {/* Classic 2002 Fevernova-Inspired Gold, Emerald & Obsidian Trigonometric Panels */}
      <g clipPath={`url(#r9-ball-clip-${id})`}>
        {BALL_VERTS.map((v, i) => {
          const sv = spin(v);
          if (sv[2] < 0.06) return null;

          const ref = Math.abs(v[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
          const ax0 = v[1] * ref[2] - v[2] * ref[1];
          const ay0 = v[2] * ref[0] - v[0] * ref[2];
          const az0 = v[0] * ref[1] - v[1] * ref[0];
          const aLen = Math.hypot(ax0, ay0, az0) || 1;
          const a = [ax0 / aLen, ay0 / aLen, az0 / aLen];
          const b = [
            v[1] * a[2] - v[2] * a[1],
            v[2] * a[0] - v[0] * a[2],
            v[0] * a[1] - v[1] * a[0],
          ];

          const pts = Array.from({ length: 6 }, (_, k) => {
            const ang = (k * Math.PI * 2) / 6;
            const rad = k % 2 === 0 ? 0.42 : 0.22;
            const px =
              v[0] + (a[0] * Math.cos(ang) + b[0] * Math.sin(ang)) * rad;
            const py =
              v[1] + (a[1] * Math.cos(ang) + b[1] * Math.sin(ang)) * rad;
            const pz =
              v[2] + (a[2] * Math.cos(ang) + b[2] * Math.sin(ang)) * rad;
            const pLen = Math.hypot(px, py, pz) || 1;
            const q = spin([px / pLen, py / pLen, pz / pLen]);
            return `${(q[0] * 98).toFixed(1)},${(q[1] * 98).toFixed(1)}`;
          }).join(" ");

          const panelFill =
            i % 3 === 0
              ? CHAMPAGNE_GOLD
              : i % 3 === 1
                ? SELECAO_EMERALD
                : "#1E293B";
          return (
            <polygon
              key={i}
              points={pts}
              fill={panelFill}
              stroke={MERCURIAL_CHROME}
              strokeWidth={2.4}
            />
          );
        })}
      </g>

      <circle r={100} fill={`url(#r9-ball-shade-${id})`} />
      <circle
        r={99}
        fill="none"
        stroke={CHAMPAGNE_GOLD}
        strokeWidth={3.0}
        opacity={0.86}
      />
    </g>
  );
};

// ============================================================================
// GEOMETRY HELPERS: MERCURIAL RIBBON, SHATTERED-KNEE FRACTURE, STARBURSTS
// ============================================================================

/**
 * Aerodynamic diagonal curve for Mode 0 (Liquid Mercury Slipstream Wipe).
 */
const mercuryCurvePt = (q: number, dir: number, yShift = 0): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * -200 +
    3 * m * m * q * 440 +
    3 * m * q * q * 780 +
    q * q * q * 1280;
  const y =
    m * m * m * (1680 + yShift) +
    3 * m * m * q * (1140 + yShift * 0.7) +
    3 * m * q * q * (580 + yShift * 0.6) +
    q * q * q * (160 + yShift);
  return { x: dir > 0 ? x : 1080 - x, y };
};

const mercuryRibbonPoly = (
  tail: number,
  head: number,
  maxWidth: number,
  dir: number,
  yShift = 0,
): string => {
  if (head <= tail + 0.005) return "";
  const up: string[] = [];
  const down: string[] = [];
  const steps = 26;

  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const q = tail + (head - tail) * k;
    const a = mercuryCurvePt(Math.max(0, q - 0.012), dir, yShift);
    const b = mercuryCurvePt(Math.min(1, q + 0.012), dir, yShift);
    const p = mercuryCurvePt(q, dir, yShift);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.12)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

/**
 * Builds radial hairline fracture shards radiating from lower-center (540, 1320)
 * for Mode 3 (Shattered-Knee Fracture -> Golden Resurrection Bridge).
 */
const buildResurrectionFracture = (
  index: number,
  shatterP: number,
): {
  clipD: string;
  shards: Array<{
    pts: string;
    cx: number;
    cy: number;
    dx: number;
    dy: number;
    rot: number;
    isGold: boolean;
    op: number;
  }>;
} => {
  const ox = 540;
  const oy = 1320;
  const sectors = 12;
  const rings = [0, 340, 760, 1520];
  const clipParts: string[] = [];
  const shards: Array<{
    pts: string;
    cx: number;
    cy: number;
    dx: number;
    dy: number;
    rot: number;
    isGold: boolean;
    op: number;
  }> = [];

  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    const r0 = rings[rIdx];
    const r1 = rings[rIdx + 1];
    for (let s = 0; s < sectors; s++) {
      const a0 = (s / sectors) * Math.PI * 2 + index * 0.22;
      const a1 = ((s + 1) / sectors) * Math.PI * 2 + index * 0.22;
      const midA = (a0 + a1) / 2;
      const midR = (r0 + r1) / 2;
      const cx = ox + Math.cos(midA) * midR;
      const cy = oy + Math.sin(midA) * midR;

      const delay = rIdx * 0.13 + random(`r9-fr-${index}-${rIdx}-${s}`) * 0.15;
      const localP = clamp01((shatterP - delay) / 0.56);

      const p1x = ox + Math.cos(a0) * r0;
      const p1y = oy + Math.sin(a0) * r0;
      const p2x = ox + Math.cos(a0) * r1;
      const p2y = oy + Math.sin(a0) * r1;
      const p3x = ox + Math.cos(a1) * r1;
      const p3y = oy + Math.sin(a1) * r1;
      const p4x = ox + Math.cos(a1) * r0;
      const p4y = oy + Math.sin(a1) * r0;

      if (localP > 0.01) {
        const scale = easeOut(localP) * 1.04;
        const mPt = (px: number, py: number) =>
          `${(cx + (px - cx) * scale).toFixed(1)} ${(cy + (py - cy) * scale).toFixed(1)}`;
        clipParts.push(
          `M${mPt(p1x, p1y)} L${mPt(p2x, p2y)} L${mPt(p3x, p3y)} L${mPt(p4x, p4y)} Z`,
        );
      }

      if (shatterP > 0.02 && localP < 0.95) {
        const fly = easeIn(localP);
        const speed = 280 + random(`r9-fs-${index}-${rIdx}-${s}`) * 460;
        const sPts = `${(p1x - cx).toFixed(1)},${(p1y - cy).toFixed(1)} ${(p2x - cx).toFixed(1)},${(p2y - cy).toFixed(1)} ${(p3x - cx).toFixed(1)},${(p3y - cy).toFixed(1)} ${(p4x - cx).toFixed(1)},${(p4y - cy).toFixed(1)}`;
        shards.push({
          pts: sPts,
          cx,
          cy,
          dx: Math.cos(midA) * fly * speed,
          dy: Math.sin(midA) * fly * speed,
          rot: fly * (s % 2 === 0 ? 1 : -1) * 72,
          isGold: (s + rIdx) % 2 === 0,
          op: clamp01(1 - localP * 0.94) * 0.72,
        });
      }
    }
  }

  return { clipD: clipParts.join(" "), shards };
};

/**
 * Clean 4-point stadium camera-flash starburst for Act 3 paparazzi & Old Trafford ovation.
 */
const StadiumStarburst: React.FC<{
  x: number;
  y: number;
  r: number;
  op: number;
  tint?: string;
}> = ({ x, y, r, op, tint = WARM_IVORY }) => {
  if (r <= 1 || op <= 0.02) return null;
  const thin = Math.max(1.6, r * 0.072);
  const diag = r * 0.52;
  const diagThin = thin * 0.7;
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} opacity={op}>
      <circle r={r * 0.38} fill={tint} opacity={0.4} />
      <polygon
        points={`${(-r).toFixed(1)},0 0,${(-thin).toFixed(1)} ${r.toFixed(1)},0 0,${thin.toFixed(1)}`}
        fill={PURE_WHITE}
      />
      <polygon
        points={`0,${(-r).toFixed(1)} ${thin.toFixed(1)},0 0,${r.toFixed(1)} ${(-thin).toFixed(1)},0`}
        fill={PURE_WHITE}
      />
      <g transform="rotate(45)">
        <polygon
          points={`${(-diag).toFixed(1)},0 0,${(-diagThin).toFixed(1)} ${diag.toFixed(1)},0 0,${diagThin.toFixed(1)}`}
          fill={tint}
          opacity={0.78}
        />
        <polygon
          points={`0,${(-diag).toFixed(1)} ${diagThin.toFixed(1)},0 0,${diag.toFixed(1)} ${(-diagThin).toFixed(1)},0`}
          fill={tint}
          opacity={0.78}
        />
      </g>
      <circle r={r * 0.13} fill={PURE_WHITE} />
    </g>
  );
};

// ============================================================================
// MAIN RONALDO FENÔMENO 9 SCENE (ZERO-LAG 60FPS, NON-CROP CONTAIN FRAMING)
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
  const brandName = brand.name || "FENÔMENO";

  // ==========================================================================
  // 00. FOUR-ACT MYTHIC PROGRESSION
  //     Act 1: 90s Prodigy -> Act 2: Inter Chrome & Injury ->
  //     Act 3: Yokohama 2002 & Galáctico -> Act 4: Eternal "Real Ronaldo" Legacy
  // ==========================================================================
  const act = actAt(index, total);
  const isAct1 = act === 1;
  const isAct2 = act === 2;
  const isAct3 = act === 3;
  const isAct4 = act === 4;

  const storyProg = total > 1 ? index / (total - 1) : 1;
  // Late Act 2 tightens shadow vignettes & eerie tension (1998 Paris / 1999-2000 knee ruptures)
  const isInjuryTensionCut = isAct2 && storyProg >= 0.4;
  // Act 3 evolves cleanly from 2002 Yokohama Canary Gold/Emerald -> Real Madrid Royal White/Champagne
  const isGalacticoCut = isAct3 && storyProg >= 0.65;
  // Early Act 4 carries Rossoneri Milan crimson-black dignity before timeless warm gold finale
  const isMilanLegacyCut = isAct4 && !isLast && storyProg < 0.88;

  const actPrimary = isAct1
    ? NOSTALGIA_AMBER
    : isAct2
      ? MERCURIAL_CHROME
      : isGalacticoCut
        ? GALACTICO_WHITE
        : isAct3
          ? SELECAO_GOLD
          : isMilanLegacyCut
            ? MILAN_CRIMSON
            : CHAMPAGNE_GOLD;

  const actSecondary = isAct1
    ? BARCA_GARNET
    : isAct2
      ? INTER_BLUE
      : isGalacticoCut
        ? CHAMPAGNE_GOLD
        : isAct3
          ? SELECAO_EMERALD
          : CHAMPAGNE_GOLD;

  const accent =
    brand.color || (isAct2 ? INTER_BLUE : isAct3 ? SELECAO_GOLD : actPrimary);

  // ==========================================================================
  // 01. GROUNDED PHONK BEAT ENGINE & PRE-DROP 90s-NOSTALGIA TENSION PULL
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.0), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  // Finale strips away chaotic rapid drop spikes into majestic golden poise
  const drop = isDrop ? Math.exp(-hitAge / 6.8) * (isLast ? 0.38 : 1) : 0;

  // 7-frame pre-drop nostalgia pull: pulls scale back, muted 90s desaturation dip & chrome-slate vignette
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. EIGHT BESPOKE R9 SIGNATURE TRANSITIONS + FINALE GOLDEN-CHROME SHOCKWAVE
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

  // Selective 3D Mythic Heavy-Strider Card Flip every 4th cut
  const is3DStriderShot = isSurprise3D(index, total);

  // "Shark Walk -> Explosive Detonation" rhythm contrast: calm holds vs explosive bursts
  const isSharkWalkHold =
    isLast || isAct4 || isInjuryTensionCut || (!isAct3 && index % 3 === 1);

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let sx = 1;
  let sy = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Liquid Mercury ("Mercurial") Slipstream Wipe
  const mercHead = easeOut(clamp01(t * 1.22));
  const mercTail = easeIO(clamp01((t - 0.16) / 0.84));
  const mercDiag = interpolate(easeOut(t), [0, 1], [-520, 1620], CLAMP);

  // Mode 1: Double Pedalada (Step-Over) Hypnotic Shutter
  // Feint 1 left (t: 0..0.28), Feint 2 right (t: 0.28..0.54), Center slam-through (t >= 0.54)!
  const pedSlamT = 0.5;
  const pedSlamP = easeOut(clamp01((t - pedSlamT) / (1 - pedSlamT)));
  const pedInsetPct = t < pedSlamT ? 50 : Math.max(0, 50 - pedSlamP * 52);

  // Mode 2: 14-Second Flash-Start Kick-Off Cut (upper hairline spark t < 0.26 -> supersonic launch!)
  const flashLaunchT = 0.26;
  const flashLaunchP = easeOut(
    clamp01((t - flashLaunchT) / (1 - flashLaunchT)),
  );

  // Mode 3: Shattered-Knee Fracture -> Golden Resurrection Bridge (etch cracks t < 0.34 -> blast into gold!)
  const fracBlastT = 0.34;
  const fracBlastP = clamp01((t - fracBlastT) / (1 - fracBlastT));
  const fracData =
    incType === 3 && wipe && t < 0.999
      ? buildResurrectionFracture(index, fracBlastP)
      : { clipD: "", shards: [] };

  // Mode 4: Compostela "Freight Train" Momentum Sweep
  const trainDiag = interpolate(easeOut(t), [0, 1], [-540, 1640], CLAMP);

  // Mode 5: 3D Yokohama Chrome-Gold Football Launch (curved shot trajectory -> lens impact at t = 0.46!)
  const ballHitT = 0.46;
  const ballFlyP = clamp01(t / 0.82);
  const ballX =
    540 +
    (1 - easeOut(ballFlyP)) * 490 * side +
    Math.sin(ballFlyP * Math.PI * 1.15) * 145 * -side;
  const ballY =
    1760 - easeOut(ballFlyP) * 840 - Math.sin(ballFlyP * Math.PI) * 185;
  const ballR = 44 + easeIn(clamp01(t / 0.72)) * 410;
  const ballImpactP = clamp01((t - ballHitT) / (1 - ballHitT));
  const ballRevealR = t < ballHitT ? 0 : easeOut(ballImpactP) * 1780;

  // Mode 6: Old Trafford Standing-Ovation Floodlight Part
  const otInsetPct = Math.max(0, 50 - easeIO(t) * 51);

  // Mode 8: Finale Golden-and-Chrome Circular Shockwave
  const finaleWaveR = easeIO(t) * 1720;

  const is3DCardWipe = wipe && incType === 7;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Liquid Mercury ("Mercurial") Slipstream Wipe with aerodynamic stretch
      if (side > 0) {
        clipPath = `polygon(-380px 1920px, -380px 0px, ${(mercDiag - 240).toFixed(1)}px 0px, ${(mercDiag + 340).toFixed(1)}px 1920px)`;
      } else {
        const inv = 1080 - mercDiag;
        clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 240).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
      }
      sx = 1 + bell * 0.14;
      sc = 1 + (1 - easeOut(t)) * 0.13;
      rot = (1 - easeOut(t)) * -4.2 * side;
      bright = 1 + bell * 0.28;
    } else if (incType === 1) {
      // Double Pedalada (Step-Over) Hypnotic Shutter -> slams straight through center!
      clipPath = `inset(0% ${pedInsetPct.toFixed(2)}% 0% ${pedInsetPct.toFixed(2)}%)`;
      if (t < pedSlamT) opacity = 0;
      sc = 1 + (1 - pedSlamP) * 0.22;
      bright = 1 + (1 - pedSlamP) * 0.42;
    } else if (incType === 2) {
      // 14-Second Flash-Start Kick-Off Cut -> instantaneous supersonic lateral launch!
      if (t < flashLaunchT) {
        opacity = 0;
      } else {
        const rem = 1 - flashLaunchP;
        tx = rem * 1140 * side;
        sx = 1 + Math.sin(rem * Math.PI) * 0.34;
        sy = 1 - Math.sin(rem * Math.PI) * 0.08;
        rot = rem * 7.5 * side;
        bright = 1 + rem * 0.46;
      }
    } else if (incType === 3) {
      // Shattered-Knee Fracture -> Golden Resurrection Bridge!
      if (t < fracBlastT) {
        opacity = 0;
      } else {
        clipPath = fracData.clipD ? `path("${fracData.clipD}")` : "inset(100%)";
        sc = 1.24 - easeOut(fracBlastP) * 0.24;
        bright = 1 + (1 - fracBlastP) * 0.56;
      }
    } else if (incType === 4) {
      // Compostela "Freight Train" Momentum Sweep -> unstoppable diagonal uncover
      if (side > 0) {
        clipPath = `polygon(-380px 1920px, -380px 0px, ${(trainDiag - 220).toFixed(1)}px 0px, ${(trainDiag + 360).toFixed(1)}px 1920px)`;
      } else {
        const inv = 1080 - trainDiag;
        clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 220).toFixed(1)}px 0px, ${(inv - 360).toFixed(1)}px 1920px)`;
      }
      tx = (1 - easeOut(t)) * 320 * side;
      sc = 1 + (1 - easeOut(t)) * 0.16;
      bright = 1 + bell * 0.3;
    } else if (incType === 5) {
      // 3D Yokohama Chrome-Gold Football Launch -> circular shockwave reveal on lens hit
      clipPath = `circle(${ballRevealR.toFixed(1)}px at ${ballX.toFixed(1)}px ${ballY.toFixed(1)}px)`;
      if (t < ballHitT) opacity = 0;
      sc = 1 + (1 - easeOut(ballImpactP)) * 0.16;
      bright = 1 + (1 - ballImpactP) * 0.38;
    } else if (incType === 6) {
      // Old Trafford Standing-Ovation Floodlight Part -> smooth center-out stadium parting
      clipPath = `inset(0% ${otInsetPct.toFixed(2)}% 0% ${otInsetPct.toFixed(2)}%)`;
      sc = 1 + (1 - e) * 0.13;
      bright = 1 + bell * 0.3;
    } else if (incType === 7) {
      // 3D Mythic Heavy-Strider Card Flip -> tilts & slams forward out of perspective depth
      const rem = 1 - easeOut(t);
      flipY = rem * 84 * side;
      flipX = rem * -20;
      tx = rem * 380 * side;
      ty = rem * 180 - bell * 120;
      sc = 0.72 + easeOut(t) * 0.28 + bell * 0.08;
      opacity = smooth(clamp01(t * 2.4));
    } else if (incType === 8) {
      // Finale Golden-and-Chrome Circular Shockwave
      clipPath = `circle(${finaleWaveR.toFixed(1)}px at 540px 960px)`;
      sc = 1 + (1 - e) * 0.12;
      bright = 1 + bell * 0.34;
    }
  }

  // Active outgoing interaction matched specifically to R9's signature moves!
  if (exit > 0) {
    if (nxtType === 1) {
      // Double Pedalada: outgoing jukes left then right like a goalkeeper falling the wrong way!
      const feintWave = Math.sin(exit * Math.PI * 2.5) * 95 * side;
      tx += feintWave;
      rot += Math.sin(exit * Math.PI * 2.5) * 4.5 * side;
    } else if (nxtType === 2) {
      // 14-Second Flash-Start: tense brief stillness then supersonic lateral whip-exit
      if (exit > 0.45) {
        const p = easeIn((exit - 0.45) / 0.55);
        tx -= p * 680 * side;
        sx *= 1 + p * 0.28;
      } else {
        bright *= 1 - exit * 0.35;
      }
    } else if (nxtType === 3) {
      // Shattered-Knee Fracture: dims into cold slate right before golden resurrection explosion
      sc *= 1 - easeIO(exit) * 0.05;
      bright *= 1 - exit * 0.48;
    } else if (nxtType === 4) {
      tx -= easeIn(exit) * 460 * side;
      rot -= easeIn(exit) * 5.5 * side;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.22;
    }
  }

  // ==========================================================================
  // 03. "SHARK WALK -> EXPLOSIVE DETONATION" CAMERA & HEAVY GROUNDED RECOIL
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Hypnotic slow-motion shark-walk holds contrasted with brutal sprint detonation ramps
  const drift = isSharkWalkHold
    ? easeIO(u)
    : interpolate(u, [0, 0.17, 0.83, 1], [0, 0.45, 0.55, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: isSharkWalkHold
      ? { damping: 20, stiffness: 185, mass: 0.74 } // Heavyweight composure settle
      : { damping: 14.5, stiffness: 245, mass: 0.55 }, // Explosive sprinter detonation
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 86 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 70 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -46 + Math.pow(exit, 2.3) * 46;
  const swerveR = enterArc * 2.6 * side - Math.pow(exit, 2.3) * 2.8 * side;

  // Curated Framing Contrast: intense close-up punches, low-angle titan tilts & full celebrations
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  let titanTilt = 0;
  if (isLast) {
    // Finale: unhurried majestic slow push-in
    cs = 0.88 + smooth(u) * 0.13;
  } else if (look === 1) {
    cs = 1.0 - drift * 0.05; // Intense close-up portrait punch (grin, eyes, Cascão look)
    panY = 14 - drift * 22;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
    titanTilt = isAct2 || isAct3 ? -1.6 * side : -1.0 * side; // Dynamic low-angle titan tilt
  } else if (look === 3) {
    cs = 0.94 + drift * 0.04;
    panY = 20 - drift * 40;
  }

  // Heavyweight authority peaks in Act 3 Yokohama/Galáctico; Finale settles serenely
  const powerWeight = isLast
    ? 0.44
    : isAct3
      ? 1.15
      : isInjuryTensionCut
        ? 0.84
        : isAct2
          ? 1.06
          : 0.98;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`r9-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`r9-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`r9-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`r9-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency impact response:
  //    - Normal beats: crisp bouncy nimble micro-punch + subtle groove tilt
  //    - 4th-beat drops: heavy downward-grounded kinetic recoil!
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.5 : 2.5));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.1 : 1.52)) * thumpDecay;
  const thumpPow = (isDrop ? 36 : 11) * powerWeight * SHAKE;
  const thumpX = Math.cos(ang) * (isDrop ? 0.6 : 0.78) * thumpWave * thumpPow;
  const thumpY =
    (isDrop ? Math.sin(ang) * 0.3 + 0.8 : Math.sin(ang) * 0.45 + 0.5) *
    thumpWave *
    thumpPow;

  // 2) Signature skill impact impulse synced to exact Pedalada / Fracture / Ball / Flash-Start hits
  const impactAge = !isFirst
    ? incType === 1 || incType === 5
      ? frame - 5
      : incType === 3
        ? frame - 3
        : incType === 2
          ? frame - 3
          : incType === 0 || incType === 4
            ? frame
            : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops & signature hits (zero jittery buzz)
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.3) : 0;
  const vibAmp = (20 * vibDecay + impactVib * 16) * powerWeight * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.4) * 0.68 + Math.sin(hitAge * 3.95 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.8 + 0.65) * 0.68 + Math.sin(hitAge * 4.5 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.15) * 0.7 + Math.sin(hitAge * 3.65 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Composed shark-like glide float between beats (stills during pre-drop nostalgia pull)
  const calm = 1 - build * 0.88;
  const floatX = Math.sin(g * 0.064 + index * 1.2) * 3.4 * calm;
  const floatY = Math.cos(g * 0.056 + index * 1.5) * 3.4 * calm;
  const floatR = Math.sin(g * 0.046 + index) * 0.28 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    titanTilt +
    (thumpWave * (isDrop ? 2.0 : 0.6) * beatDir * powerWeight +
      vibWaveR * (1.28 * vibDecay + impactVib * 0.88) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 1.05 * beatDir +
      impactVib * 0.72 * side +
      (wipe && incType === 2 && t >= flashLaunchT
        ? (1 - flashLaunchP) * 5.2 * side
        : 0)) *
    SHAKE;

  // Restrained wide-angle mass barrel swell on 4th-beat drops + Pre-drop nostalgia pull (-build * 0.045)
  const massSwell = drop * 0.054 * (isLast ? 0.25 : 1);
  const punch =
    kick * 0.032 + drop * 0.068 + massSwell + impactVib * 0.042 - build * 0.045;
  const activeScale = (is3DStriderShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 7 Heavy-Strider Surprise shots
  const orbitRy = is3DStriderShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = is3DStriderShot ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DStriderShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.32).toFixed(1)}px, ${(-camY * 0.32).toFixed(1)}px) scale(1.36)`;

  // ==========================================================================
  // 04. FOUR-ACT SPORTS-DOCUMENTARY GRADING + 1-2 FRAME MONOCHROME IMPACT POPS
  // ==========================================================================
  // Landmark drops (every 8th beat in Acts 2-3): crisp 1.5-frame high-contrast B&W + gold/chrome rim pop!
  const isMonoImpactPop =
    !isLast && (isAct2 || isAct3) && isDrop && beatNo % 8 === 0 && hitAge < 1.5;

  // Pre-drop fleeting 90s-film desaturation dip -> snaps violently back to full crisp color at drop frame 0!
  const preDropDesat = build > 0.04 ? Math.max(0.55, 1 - build * 0.42) : 1;

  const actBaseSat = isAct1
    ? 1.04
    : isInjuryTensionCut
      ? 0.72
      : isAct2
        ? 0.94
        : isAct3
          ? 1.26
          : isMilanLegacyCut
            ? 1.04
            : 1.12;
  const actBaseContrast = isAct1 ? 1.22 : isAct2 ? 1.4 : isAct3 ? 1.44 : 1.32;
  const actSepia = isAct1 ? 0.12 : isLast ? 0.08 : 0;

  const grade = isMonoImpactPop
    ? "grayscale(1) contrast(2.05) brightness(1.06)"
    : `contrast(${actBaseContrast.toFixed(2)}) saturate(${(actBaseSat * preDropDesat).toFixed(2)})${actSepia > 0 ? ` sepia(${actSepia})` : ""} brightness(${(0.96 + kick * 0.05 + drop * 0.2 - build * 0.13).toFixed(2)})`;

  // Restrained Cobalt/Chrome or Gold/Emerald Chromatic Split strictly on drop peaks & impacts
  const split = isLast ? 0 : drop * 32 + impactVib * 18;

  // Non-crop hero portrait (keeps R9's grin, Cascão haircut, boots, step-overs & trophies 100% intact)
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
  // 05. ERA-AWARE BORDER PARTICLE ECOSYSTEM + LOWER-EDGE TURF IMPACT DUST PUFFS
  // ==========================================================================
  // Seamless Finale Loop Fade: softens closing frames gently into warm obsidian shadows -> Act 1
  const loopWarmDark = isLast
    ? smooth(
        interpolate(
          frame,
          [Math.max(0, duration - 12), duration],
          [0, 1],
          CLAMP,
        ),
      )
    : 0;

  // 1) Era-Aware Border Particles (Center Face Zone 100% Clear):
  //    Act 1: Warm nostalgic amber dust motes
  //    Act 2: Fast cold silver-chrome spark streaks + drifting Inter-blue mist motes
  //    Act 3: Rising blazing canary-gold & royal-white embers + subtle stadium confetti dust
  //    Act 4: Slow floating warm champagne-gold stardust & dignified Milan crimson embers
  const particleCount = isAct3 ? 34 : isAct2 ? 28 : 24;
  const borderParticles = Array.from({ length: particleCount }, (_, i) => {
    const seed = i * 97 + index * 43;
    const isLeft = i % 2 === 0;
    const speed = isLast
      ? 3.4 + (i % 4) * 1.6
      : isAct2
        ? 10 + (i % 5) * 4.2 + drop * 15
        : isAct3
          ? 7.2 + (i % 5) * 3.0 + drop * 12
          : 4.2 + (i % 4) * 1.8 + drop * 8;
    const travel = (g * speed + random(`r9-py-${seed}`) * 2120) % 2160;
    // Act 3 includes subtle drifting downward championship confetti on every 4th particle; embers rise
    const isConfetti = isAct3 && !isGalacticoCut && i % 4 === 0;
    const y = isConfetti ? -80 + travel : 2000 - travel;
    const x =
      (isLeft
        ? 14 + random(`r9-px-${seed}`) * 184
        : 882 + random(`r9-px-${seed}`) * 184) +
      Math.sin(g * 0.045 + i * 1.7) * 26;
    const size = 1.9 + (i % 4) * 1.25;
    const spin = g * (2.2 + (i % 3) * 1.1) * (isLeft ? 1 : -1) + i * 28;
    const col = isAct1
      ? i % 3 === 0
        ? WARM_IVORY
        : i % 4 === 0
          ? BARCA_GARNET
          : NOSTALGIA_AMBER
      : isAct2
        ? i % 3 === 0
          ? INTER_BLUE
          : i % 2 === 0
            ? MERCURIAL_CHROME
            : PURE_WHITE
        : isGalacticoCut
          ? i % 3 === 0
            ? GALACTICO_WHITE
            : CHAMPAGNE_GOLD
          : isAct3
            ? i % 4 === 0
              ? SELECAO_EMERALD
              : i % 3 === 0
                ? GALACTICO_WHITE
                : SELECAO_GOLD
            : isMilanLegacyCut
              ? i % 3 === 0
                ? MILAN_CRIMSON
                : CHAMPAGNE_GOLD
              : i % 3 === 0
                ? MERCURIAL_CHROME
                : CHAMPAGNE_GOLD;
    return {
      x,
      y,
      size,
      spin,
      col,
      tail: speed * 2.4,
      isConfetti,
      isStreak: isAct2 && i % 2 === 0,
    };
  });

  // 2) Lower-Edge Turf & Impact Chrome Dust Puff on Heavy Drop Slams & Mode 4 Compostela Freight Train!
  const turfPuffAge =
    !isFirst && incType === 4 && frame < 11
      ? frame
      : !isLast && isDrop && hitAge < 11
        ? hitAge
        : -1;
  const turfPuffs =
    turfPuffAge >= 0
      ? Array.from({ length: 20 }, (_, i) => {
          const p = easeOut(clamp01(turfPuffAge / 11));
          const isLeft = i % 2 === 0;
          const ox = isLeft ? 430 : 650;
          const oy = 1750 + (i % 3) * 36;
          // Skims horizontally outward near the lower edge like cleats tearing through pitch turf!
          const dir = isLeft ? -1 : 1;
          const distX = 35 + p * (220 + random(`r9-tfx-${beatNo}-${i}`) * 290);
          const liftY =
            -Math.sin(p * Math.PI) *
              (28 + random(`r9-tfy-${beatNo}-${i}`) * 58) -
            p * 26;
          return {
            x: ox + dir * distX,
            y: oy + liftY,
            r: (2.8 + (i % 4) * 1.9) * (1 - p * 0.62),
            op: (1 - p) * 0.74,
            col:
              i % 4 === 0
                ? SELECAO_EMERALD
                : i % 2 === 0
                  ? MERCURIAL_CHROME
                  : CHAMPAGNE_GOLD,
          };
        })
      : [];

  // 3) Outer-Corner Stadium Paparazzi Flash Starbursts (Act 1 faint pops, Act 3 Peak & Mode 6 Old Trafford)
  const flashTick = Math.floor(g / 3);
  const showFlashes =
    (isAct3 && !isLast) || (isAct1 && drop > 0.35) || (wipe && incType === 6);
  const stadiumFlashes = showFlashes
    ? [0, 1, 2, 3].map((k) => {
        const isLeft = k % 2 === 0;
        const trig = random(`r9-fl-${flashTick}-${k}`);
        const active =
          (wipe && incType === 6) ||
          (isAct3 && (trig > 0.56 || drop > 0.32)) ||
          (isAct1 && k < 2 && drop > 0.35);
        const x = isLeft
          ? 34 + random(`r9-fx-${flashTick}-${k}`) * 164
          : 882 + random(`r9-fx-${flashTick}-${k}`) * 164;
        const y =
          185 + k * 425 + (random(`r9-fy-${flashTick}-${k}`) - 0.5) * 175;
        const ageInTick = (g % 3) / 3;
        const r = active ? (38 + (k % 3) * 18) * (1 - ageInTick * 0.45) : 0;
        const op = active
          ? (0.84 - ageInTick * 0.44) *
            (wipe && incType === 6 ? bell * 1.2 : isAct1 ? 0.52 : 0.82) *
            AURA
          : 0;
        return { x, y, r, op };
      })
    : [];

  // 4) Expanding Grounded Shockwave Ring strictly on major drops & Yokohama Ball / Fracture hits
  const ringAge =
    !isFirst && incType === 5 && frame >= 4 && frame < 19
      ? frame - 4
      : !isFirst && incType === 3 && frame >= 3 && frame < 18
        ? frame - 3
        : !isLast && isDrop && hitAge < 15
          ? hitAge
          : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));

  // 5) Sleek Slanted Silver-Gold Anamorphic Mercury Lens Streak across key hits
  const flareOpacity = Math.min(
    0.88,
    (drop * 0.8 +
      impactVib * 0.62 +
      (isLast ? 0.34 + kick * 0.14 : 0) +
      (wipe &&
      (incType === 0 ||
        incType === 2 ||
        incType === 3 ||
        incType === 5 ||
        incType === 6 ||
        incType === 8)
        ? bell * 0.78
        : 0)) *
      AURA,
  );

  // 6) Step-Over Ghost Afterimage intensity on Act 2/3 drops & high-velocity pedaladas
  const dropGhostPower =
    !isLast &&
    !isMonoImpactPop &&
    (isAct2 || isAct3) &&
    (drop > 0.24 || impactVib > 0.3)
      ? Math.max(drop * 0.54, impactVib * 0.6)
      : 0;

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${(sc * sx).toFixed(3)}, ${(sc * sy).toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* STEP-OVER (MODE 1), COMPOSTELA FREIGHT TRAIN (MODE 4) & 3D CARD FLIP (MODE 7) GHOST SILHOUETTES */}
      {wipe &&
        ((incType === 1 && t < 0.88) ||
          (incType === 4 && t < 0.88) ||
          (incType === 7 && t < 0.88)) &&
        [3, 2, 1].map((k) => {
          if (incType === 7 && k === 3) return null;
          const lag = k * 0.14;
          const gOp = clamp01((0.88 - t) * 1.3) * (0.4 - k * 0.09);
          // Mode 1: opposing left-right pedalada feint silhouettes
          // Mode 4: 3 staggered fast diagonal ghost frames streaking edge-to-edge
          // Mode 7: 2 dark brushed-chrome parallax shadow slabs
          const gx =
            incType === 1
              ? (t < 0.26 ? -1 : 1) * (1 - t) * 260 * (k % 2 === 0 ? 1 : -1)
              : incType === 4
                ? (1 - easeOut(clamp01(t * 1.25 - k * 0.1))) * 680 * side
                : tx * (1 + lag);
          const gy =
            incType === 4
              ? (1 - easeOut(clamp01(t * 1.25 - k * 0.1))) * -220
              : incType === 7
                ? ty * (1 + lag) + k * 24
                : 0;
          const filt =
            incType === 7
              ? "brightness(0.38) contrast(1.4) saturate(0.4)"
              : k === 1
                ? isAct2
                  ? "grayscale(1) sepia(1) saturate(5.6) hue-rotate(185deg) brightness(0.8)"
                  : "grayscale(1) sepia(1) saturate(5.2) hue-rotate(-8deg) brightness(0.84)"
                : "grayscale(1) contrast(1.5) brightness(0.9)";
          return (
            <AbsoluteFill
              key={`r9-ghost-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: incType === 7 ? "normal" : "screen",
                opacity: gOp,
                transform: `perspective(1650px) translate(${gx.toFixed(1)}px, ${gy.toFixed(1)}px) rotateX(${(flipX * (1 + lag * 0.5)).toFixed(2)}deg) rotateY(${(flipY * (1 + lag * 0.5)).toFixed(2)}deg) rotate(${(rot * (1 + lag * 0.5)).toFixed(2)}deg) scale(${(sc * (1 + k * 0.014)).toFixed(3)})`,
                border:
                  incType === 7
                    ? `3px solid ${k === 1 ? MERCURIAL_CHROME : CHROME_STEEL}`
                    : undefined,
              }}
            >
              {photo(filt)}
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
          boxShadow: is3DCardWipe
            ? `inset 0 0 0 3.5px ${MERCURIAL_CHROME}, 0 24px 60px rgba(0,0,0,0.88)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{
            backgroundColor: isAct1 ? CHARCOAL_90S : OBSIDIAN_PITCH,
            overflow: "hidden",
          }}
        >
          {/* QUARTER-RES BLURRED COUNTER-DRIFTING PHOTO BACKDROP (ZERO-LAG 60FPS) */}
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
                  ? "blur(9px) brightness(0.46) saturate(0.95) sepia(0.14)"
                  : isAct2
                    ? "blur(9px) brightness(0.4) saturate(0.76) contrast(1.14)"
                    : isAct3
                      ? "blur(9px) brightness(0.5) saturate(1.28) contrast(1.08)"
                      : "blur(9px) brightness(0.46) saturate(1.06) sepia(0.08)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle Four-Act Era Depth Wash */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `linear-gradient(148deg, ${BARCA_GARNET}54 0%, ${BARCA_COBALT}52 54%, ${CHARCOAL_90S}cc 100%)`
                : isAct2
                  ? `radial-gradient(ellipse at 50% 40%, ${isInjuryTensionCut ? MUTED_SLATE : INTER_DEEP}82 0%, ${OBSIDIAN_PITCH}d8 78%)`
                  : isGalacticoCut
                    ? `radial-gradient(ellipse at 50% 24%, ${CHAMPAGNE_GOLD}4c 0%, ${OBSIDIAN_PITCH}c8 74%)`
                    : isAct3
                      ? `linear-gradient(150deg, ${SELECAO_GOLD}48 0%, ${EMERALD_DEEP}58 55%, ${OBSIDIAN_PITCH}cc 100%)`
                      : isMilanLegacyCut
                        ? `linear-gradient(148deg, ${MILAN_CRIMSON}4e 0%, ${GOLD_DEEP}42 58%, ${OBSIDIAN_PITCH}d4 100%)`
                        : `radial-gradient(ellipse at 50% 26%, ${CHAMPAGNE_GOLD}4c 0%, ${GOLD_DEEP}42 60%, ${OBSIDIAN_PITCH}d8 100%)`,
              mixBlendMode: "soft-light",
              opacity: 0.62,
              pointerEvents: "none",
            }}
          />

          {/* DUAL-TONE MERCURIAL HALO & GOLD BACKLIGHT BEHIND HERO (ZERO FACIAL WASH-OUT) */}
          <AbsoluteFill
            style={{
              background: isLast
                ? `radial-gradient(circle at 50% 42%, ${WARM_IVORY}62 0%, ${CHAMPAGNE_GOLD}64 30%, ${MERCURIAL_CHROME}24 56%, transparent 80%)`
                : isAct3
                  ? isGalacticoCut
                    ? `radial-gradient(circle at 50% 42%, ${GALACTICO_WHITE}5c 0%, ${CHAMPAGNE_GOLD}5c 32%, transparent 78%)`
                    : `radial-gradient(circle at 50% 44%, ${SELECAO_GOLD}5c 0%, ${SELECAO_EMERALD}36 36%, ${MERCURIAL_CHROME}22 58%, transparent 78%)`
                  : isAct2
                    ? `radial-gradient(circle at 50% 44%, ${MERCURIAL_CHROME}44 0%, ${INTER_BLUE}4c 36%, transparent 74%)`
                    : isAct4
                      ? `radial-gradient(circle at 50% 42%, ${CHAMPAGNE_GOLD}52 0%, ${MILAN_CRIMSON}2c 38%, transparent 76%)`
                      : `radial-gradient(circle at 50% 44%, ${NOSTALGIA_AMBER}40 0%, ${BARCA_COBALT}36 38%, transparent 74%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.95,
                ((isLast ? 0.72 : isAct3 ? 0.62 : isAct2 ? 0.48 : 0.44) +
                  kick * 0.18 +
                  drop * 0.25) *
                  AURA,
              ),
              transform: `scale(${(1 - build * 0.14 + Math.sin(g * 0.055) * 0.04 + kick * 0.035 + drop * 0.07).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* BEHIND-HERO STADIUM ARCHITECTURE: ACT 2 MERCURIAL ARCS / ACT 3-4 GOD-RAYS & FINALE GOLD RING */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <linearGradient
                  id={`r9-godray-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={PURE_WHITE} stopOpacity="0.62" />
                  <stop
                    offset="46%"
                    stopColor={
                      isGalacticoCut || isAct4 ? CHAMPAGNE_GOLD : SELECAO_GOLD
                    }
                    stopOpacity="0.3"
                  />
                  <stop
                    offset="100%"
                    stopColor={CHAMPAGNE_GOLD}
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>

              {/* ACT 2: METALLIC INTER-BLUE & MERCURIAL LIQUID-CHROME SPEED ARCS */}
              {isAct2 && (
                <g
                  transform={`translate(540, 940)`}
                  fill="none"
                  strokeLinecap="round"
                  opacity={
                    (isInjuryTensionCut
                      ? 0.3
                      : 0.48 + kick * 0.16 + drop * 0.24) * AURA
                  }
                >
                  <g transform={`rotate(${(g * 0.42).toFixed(2)})`}>
                    <circle
                      r={475 + kick * 10 + drop * 20}
                      stroke={MERCURIAL_CHROME}
                      strokeWidth={4.5}
                      strokeDasharray="290 110 130 110"
                    />
                  </g>
                  <g transform={`rotate(${(-g * 0.52).toFixed(2)})`}>
                    <circle
                      r={435 + kick * 8 + drop * 16}
                      stroke={INTER_BLUE}
                      strokeWidth={5.5}
                      strokeDasharray="210 95 100 95"
                    />
                  </g>
                </g>
              )}

              {/* ACT 3 & ACT 4: DESCENDING STADIUM FLOODLIGHT GOD-RAYS */}
              {(isAct3 || isAct4) && (
                <g
                  opacity={Math.min(
                    0.92,
                    ((isLast ? 0.64 : isAct3 ? 0.5 : 0.36) +
                      kick * 0.14 +
                      drop * 0.2) *
                      (1 - loopWarmDark * 0.6) *
                      AURA,
                  )}
                >
                  {[-2, -1, 0, 1, 2].map((rIdx) => {
                    const sway = Math.sin(g * 0.02 + rIdx * 1.1) * 18;
                    const topX = 540 + rIdx * 116 + sway * 0.6;
                    const botX = 540 + rIdx * 242 + sway * 1.3;
                    const topW = rIdx === 0 ? 90 : 44;
                    const botW = rIdx === 0 ? 260 : 134;
                    return (
                      <polygon
                        key={`r9-ray-${rIdx}`}
                        points={`${(topX - topW).toFixed(1)},-20 ${(topX + topW).toFixed(1)},-20 ${(botX + botW).toFixed(1)},1740 ${(botX - botW).toFixed(1)},1740`}
                        fill={`url(#r9-godray-${index})`}
                        opacity={rIdx === 0 ? 0.58 : 0.32}
                      />
                    );
                  })}
                </g>
              )}

              {/* FINALE ONLY: ONE SLEEK MINIMAL PULSING GOLDEN AURA RING BEHIND R9 */}
              {isLast && (
                <g
                  transform={`translate(540, 790)`}
                  fill="none"
                  strokeLinecap="round"
                  opacity={
                    (0.58 + kick * 0.16) * (1 - loopWarmDark * 0.6) * AURA
                  }
                >
                  <g transform={`rotate(${(g * 0.24).toFixed(2)})`}>
                    <circle
                      r={405 + kick * 12}
                      stroke={CHAMPAGNE_GOLD}
                      strokeWidth={5}
                      strokeDasharray="340 90 150 90"
                    />
                  </g>
                  <g transform={`rotate(${(-g * 0.34).toFixed(2)})`}>
                    <circle
                      r={438 + kick * 14}
                      stroke={MERCURIAL_CHROME}
                      strokeWidth={2}
                      strokeDasharray="190 130"
                      opacity={0.62}
                    />
                  </g>
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* NON-CROP HERO PORTRAIT + 3D PARALLAX SLABS + STEP-OVER GHOSTS + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 7 Surprise Shots: Two Dark Brushed-Chrome Parallax Shadow Slabs Behind Hero */}
            {is3DStriderShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`r9-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.46 - k * 0.13,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.38) contrast(1.36) saturate(0.7)")}
                </AbsoluteFill>
              ))}

            {/* Step-Over / Sprint Ghost Afterimage on Peak Act 2 & Act 3 Drops */}
            {dropGhostPower > 0.14 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: dropGhostPower * 0.32,
                  transform: `translate(${(-side * (24 + dropGhostPower * 32)).toFixed(1)}px, 0px) scale(1.02)`,
                  pointerEvents: "none",
                }}
              >
                {photo(
                  isAct2
                    ? "grayscale(1) sepia(1) saturate(5.6) hue-rotate(186deg) brightness(0.82)"
                    : "grayscale(1) sepia(1) saturate(5.0) hue-rotate(-8deg) brightness(0.84)",
                )}
              </AbsoluteFill>
            )}

            {photo(grade)}

            {/* Crisp Drop Zoom-Echo */}
            {isDrop && hitAge < 7 && !isLast && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.34,
                  transform: `scale(${(1.038 + hitAge * 0.016).toFixed(3)})`,
                  transformOrigin: "50% 45%",
                }}
              >
                {photo("contrast(1.4) brightness(0.88)")}
              </AbsoluteFill>
            )}

            {/* Restrained Chromatic Split strictly on Drops & Signature Impacts */}
            {split > 8 && !isMonoImpactPop && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.36, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    isAct2
                      ? "grayscale(1) sepia(1) saturate(5.8) hue-rotate(186deg) brightness(0.76)"
                      : "grayscale(1) sepia(1) saturate(5.4) hue-rotate(-10deg) brightness(0.82)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.34, split * 0.0092),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    isAct2
                      ? "grayscale(1) contrast(1.55) brightness(0.9)"
                      : isAct3 && !isGalacticoCut
                        ? "grayscale(1) sepia(1) saturate(5.2) hue-rotate(88deg) brightness(0.78)"
                        : "grayscale(1) sepia(1) saturate(5.4) hue-rotate(180deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Four-Act Rim Lighting + Act 1 Warm 90s Amber Film-Flare Leaks */}
          <AbsoluteFill
            style={{
              background: isMonoImpactPop
                ? `linear-gradient(135deg, ${isAct3 ? SELECAO_GOLD : MERCURIAL_CHROME}74 0%, transparent 38%, transparent 64%, ${isAct3 ? SELECAO_GOLD : MERCURIAL_CHROME}5c 100%)`
                : isAct1
                  ? `radial-gradient(ellipse at ${(10 + Math.sin(g * 0.028) * 6).toFixed(1)}% 20%, ${NOSTALGIA_AMBER}60 0%, transparent 46%), linear-gradient(142deg, ${BARCA_GARNET}42 0%, transparent 38%, transparent 64%, ${BARCA_COBALT}48 100%)`
                  : isAct2
                    ? `linear-gradient(138deg, ${INTER_BLUE}52 0%, transparent 36%, transparent 64%, ${MERCURIAL_CHROME}3c 100%)`
                    : isGalacticoCut
                      ? `linear-gradient(145deg, ${GALACTICO_WHITE}3c 0%, transparent 38%, transparent 64%, ${CHAMPAGNE_GOLD}50 100%)`
                      : isAct3
                        ? `linear-gradient(138deg, ${SELECAO_GOLD}52 0%, transparent 36%, transparent 64%, ${SELECAO_EMERALD}48 100%)`
                        : isMilanLegacyCut
                          ? `linear-gradient(144deg, ${MILAN_CRIMSON}4c 0%, transparent 38%, transparent 64%, ${CHAMPAGNE_GOLD}44 100%)`
                          : `linear-gradient(150deg, ${CHAMPAGNE_GOLD}4c 0%, transparent 38%, transparent 64%, ${MERCURIAL_CHROME}34 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                (isMonoImpactPop
                  ? 0.88
                  : (isAct1 ? 0.52 : 0.4) + kick * 0.2 + drop * 0.26) * AURA,
              ),
              pointerEvents: "none",
            }}
          />

          {/* Chrome-Slate Vignette (tightens noticeably during late Act 2 injury era & pre-drop tension!) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${(isInjuryTensionCut ? 44 - build * 8 : 52 - build * 10 + drop * 5).toFixed(1)}%, rgba(4,6,10,${(isInjuryTensionCut ? 0.44 + build * 0.22 : 0.28 + build * 0.22 - drop * 0.05).toFixed(2)}) 78%, rgba(4,6,10,0.78) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* FOREGROUND BORDER ECOSYSTEM: PARTICLES, TURF PUFFS, PAPARAZZI, 3D Z-EMBERS & SHOCKWAVES */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. GROUNDED SHOCKWAVE RING ON MAJOR DROPS & YOKOHAMA / FRACTURE HITS */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={isAct2 ? INTER_BLUE : GOLD_DEEP}
                    strokeWidth={36 * (1 - ringEase * 0.6)}
                    opacity={0.44}
                  />
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={actPrimary}
                    strokeWidth={11 * (1 - ringEase * 0.5)}
                    opacity={0.92}
                  />
                  <circle
                    r={142 + ringEase * 735}
                    fill="none"
                    stroke={actSecondary}
                    strokeWidth={4 * (1 - ringEase * 0.5)}
                    strokeDasharray="175 95"
                    strokeDashoffset={-g * 12 * side}
                    opacity={0.82}
                  />
                </g>
              )}

              {/* 2. MODE 7 SURPRISE SHOTS: MOLTEN GOLD & SILVER Z-SPACE EMBERS FLYING TOWARD LENS */}
              {is3DStriderShot &&
                Array.from({ length: 24 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`r9-zp-${i}`) +
                      g * (0.0072 + random(`r9-zs-${i}`) * 0.0066)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`r9-za-${i}`) * Math.PI * 2 + g * 0.0036;
                  const rad = (200 + random(`r9-zr-${i}`) * 270) * persp;
                  const r = (1.8 + random(`r9-zw-${i}`) * 2.4) * persp;
                  const op = Math.min(
                    0.95,
                    Math.sin((1 - z) * Math.PI) * 0.92 * AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 4 === 0
                      ? PURE_WHITE
                      : i % 2 === 0
                        ? CHAMPAGNE_GOLD
                        : MERCURIAL_CHROME;
                  return (
                    <g key={`r9-z3d-${i}`} opacity={op}>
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

              {/* 3. LOWER-EDGE TURF & CHROME IMPACT DUST PUFFS ON HEAVY DROP SLAMS */}
              {turfPuffs.map((pf, i) => (
                <circle
                  key={`r9-tf-${i}`}
                  cx={pf.x.toFixed(1)}
                  cy={pf.y.toFixed(1)}
                  r={pf.r.toFixed(1)}
                  fill={pf.col}
                  opacity={pf.op}
                />
              ))}

              {/* 4. OUTER-CORNER STADIUM CAMERA-FLASH STARBURSTS (ACT 3 PEAK & OLD TRAFFORD) */}
              {stadiumFlashes.map((fl, i) => (
                <StadiumStarburst
                  key={`r9-stf-${i}`}
                  x={fl.x}
                  y={fl.y}
                  r={fl.r}
                  op={fl.op}
                  tint={isGalacticoCut ? GALACTICO_WHITE : WARM_IVORY}
                />
              ))}

              {/* 5. ERA-AWARE BORDER PARTICLES (AMBER DUST / CHROME STREAKS / GOLD EMBERS / CONFETTI) */}
              {borderParticles.map((pt, i) => {
                if (pt.isConfetti) {
                  const cw = pt.size * 2.4;
                  const ch = pt.size * 1.15;
                  return (
                    <rect
                      key={`r9-pt-${i}`}
                      x={(-cw / 2).toFixed(1)}
                      y={(-ch / 2).toFixed(1)}
                      width={cw.toFixed(1)}
                      height={ch.toFixed(1)}
                      rx="0.8"
                      fill={pt.col}
                      transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${pt.spin.toFixed(1)})`}
                      opacity={0.84}
                    />
                  );
                }

                if (pt.isStreak) {
                  return (
                    <line
                      key={`r9-pt-${i}`}
                      x1={pt.x.toFixed(1)}
                      y1={pt.y.toFixed(1)}
                      x2={(pt.x + side * 6).toFixed(1)}
                      y2={(pt.y + pt.tail).toFixed(1)}
                      stroke={pt.col}
                      strokeWidth={pt.size}
                      strokeLinecap="round"
                      opacity={0.82}
                    />
                  );
                }

                return (
                  <g key={`r9-pt-${i}`} opacity={0.84}>
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={(pt.size * 2.4).toFixed(1)}
                      fill={pt.col}
                      opacity={0.26}
                    />
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={pt.size.toFixed(1)}
                      fill={pt.col}
                    />
                  </g>
                );
              })}
            </svg>
          </AbsoluteFill>

          {/* Sleek Slanted Silver-Gold Anamorphic Mercury Lens Streak across Key Hits */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: -120,
                right: -120,
                top: isLast ? 830 : 905 + Math.sin(g * 0.08) * 12,
                height: 52,
                background: isAct2
                  ? `linear-gradient(180deg, transparent 0%, ${INTER_BLUE}6c 26%, ${MERCURIAL_CHROME}ee 44%, ${PURE_WHITE} 50%, ${MERCURIAL_CHROME}ee 56%, ${INTER_BLUE}6c 74%, transparent 100%)`
                  : `linear-gradient(180deg, transparent 0%, ${actPrimary}5e 26%, ${MERCURIAL_CHROME}dd 44%, ${PURE_WHITE} 50%, ${CHAMPAGNE_GOLD}dd 56%, ${actPrimary}5e 74%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `rotate(${(side * -5.8).toFixed(1)}deg) scaleY(${(0.3 + drop * 0.82 + impactVib * 0.56 + (isLast ? 0.22 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Liquid-Chrome / Champagne-Gold Diagonal Specular Sheen */}
          {(isAct2 || isAct3 || isLast || is3DStriderShot) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 40%, ${actPrimary}44 48%, ${PURE_WHITE}5e 50%, ${actSecondary}34 53%, transparent 62%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.54 : 0.36) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Crisp Brief Exposure Bloom on Major Drops (zero prolonged blinding strobe) */}
          <AbsoluteFill
            style={{
              background: isMonoImpactPop
                ? PURE_WHITE
                : isAct2
                  ? MERCURIAL_CHROME
                  : WARM_IVORY,
              mixBlendMode: "overlay",
              opacity: isMonoImpactPop
                ? 0.38
                : !isLast && isDrop && hitAge < 2.2
                  ? 0.42 * (1 - hitAge / 2.2)
                  : kick * 0.045,
              pointerEvents: "none",
            }}
          />

          {/* Subtle Brushed-Chrome / Gold Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `2px solid ${isDrop ? PURE_WHITE : actPrimary}`,
              opacity: 0.26 + kick * 0.18 + drop * 0.3,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />

          {/* Seamless Finale Loop Softener: eases closing frames into warm obsidian shadows -> Act 1 */}
          {loopWarmDark > 0.01 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 45%, rgba(8,10,16,0.28) 20%, ${CHARCOAL_90S} 88%)`,
                opacity: loopWarmDark * 0.8,
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          MINIMAL SAFE-ZONE WATERMARK (BRUSHED-CHROME & GOLD DIAMOND CREST) + PROGRESS BAR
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
            backgroundColor: "rgba(4, 6, 10, 0.9)",
            borderLeft: `5px solid ${isAct2 ? INTER_BLUE : SELECAO_GOLD}`,
            borderRight: `3px solid ${MERCURIAL_CHROME}`,
            transform: `scale(${(1 + kick * 0.022 + drop * 0.036).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Sleek Minimalist Brushed-Chrome & Gold Diamond/Crest Emblem (R9 Heritage) */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            {/* Outer Brushed Chrome Diamond */}
            <polygon
              points="12,1.5 22,12 12,22.5 2,12"
              fill="none"
              stroke={MERCURIAL_CHROME}
              strokeWidth="1.7"
            />
            {/* Inner Seleção Gold Faceted Core */}
            <polygon
              points="12,5.2 18.2,12 12,18.8 5.8,12"
              fill={CHAMPAGNE_GOLD}
              fillOpacity="0.22"
              stroke={CHAMPAGNE_GOLD}
              strokeWidth="1.4"
            />
            {/* Aerodynamic Mercurial Speed Slash Across Crest */}
            <line
              x1="6.5"
              y1="15.5"
              x2="17.5"
              y2="8.5"
              stroke={PURE_WHITE}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="2.1" fill={SELECAO_GOLD} />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: GALACTICO_WHITE,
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
            height={5}
          />
        </div>
      </AbsoluteFill>

      {/* ====================================================================
          UNCLIPPED R9 SIGNATURE TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: LIQUID MERCURY ("MERCURIAL") SLIPSTREAM WIPE — CHROME, COBALT & CANARY RIBBONS */}
            {incType === 0 && (
              <g opacity={1 - easeIn(t) * 0.35}>
                <polygon
                  points={mercuryRibbonPoly(mercTail, mercHead, 235, side, -75)}
                  fill={INTER_BLUE}
                  opacity={0.54}
                />
                <polygon
                  points={mercuryRibbonPoly(mercTail, mercHead, 165, side, 75)}
                  fill={SELECAO_GOLD}
                  opacity={0.78}
                />
                <polygon
                  points={mercuryRibbonPoly(mercTail, mercHead, 128, side, 0)}
                  fill={MERCURIAL_CHROME}
                  opacity={0.94}
                />
                <polygon
                  points={mercuryRibbonPoly(mercTail, mercHead, 32, side, 0)}
                  fill={PURE_WHITE}
                />
              </g>
            )}

            {/* MODE 1: DOUBLE PEDALADA (STEP-OVER) HYPNOTIC SHUTTER — 2 OPPOSING DIAGONAL SLICE-FEINTS */}
            {incType === 1 && (
              <g>
                {/* Feint 1: Left-to-Right Diagonal Slice (t = 0..0.34) */}
                {t < 0.36 && (
                  <g opacity={clamp01(1 - (t - 0.16) / 0.2)}>
                    <line
                      x1={-60}
                      y1={1420}
                      x2={1140}
                      y2={540}
                      stroke={INTER_BLUE}
                      strokeWidth={34}
                      opacity={0.5}
                    />
                    <line
                      x1={-60}
                      y1={1420}
                      x2={1140}
                      y2={540}
                      stroke={MERCURIAL_CHROME}
                      strokeWidth={10}
                    />
                  </g>
                )}

                {/* Feint 2: Opposing Right-to-Left Diagonal Slice (t = 0.22..0.58) */}
                {t > 0.2 && t < 0.62 && (
                  <g opacity={clamp01(1 - (t - 0.42) / 0.2)}>
                    <line
                      x1={1140}
                      y1={1420}
                      x2={-60}
                      y2={540}
                      stroke={SELECAO_GOLD}
                      strokeWidth={34}
                      opacity={0.55}
                    />
                    <line
                      x1={1140}
                      y1={1420}
                      x2={-60}
                      y2={540}
                      stroke={PURE_WHITE}
                      strokeWidth={10}
                    />
                  </g>
                )}

                {/* Center Slam-Through Vertical Seams */}
                {t >= pedSlamT && (
                  <g opacity={1 - pedSlamP * 0.7}>
                    {[pedInsetPct, 100 - pedInsetPct].map((pct, k) => {
                      const x = (pct / 100) * 1080;
                      return (
                        <g key={`ped-sm-${k}`}>
                          <line
                            x1={x.toFixed(1)}
                            y1={0}
                            x2={x.toFixed(1)}
                            y2={1920}
                            stroke={MERCURIAL_CHROME}
                            strokeWidth={22}
                            opacity={0.5}
                          />
                          <line
                            x1={x.toFixed(1)}
                            y1={0}
                            x2={x.toFixed(1)}
                            y2={1920}
                            stroke={PURE_WHITE}
                            strokeWidth={5}
                          />
                        </g>
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: 14-SECOND FLASH-START KICK-OFF CUT — UPPER HAIRLINE SPARK -> SUPERSONIC STREAK */}
            {incType === 2 && (
              <g>
                {/* Tense Stillness Hairline Horizontal Spark Along Upper Seam */}
                {t < flashLaunchT + 0.14 && (
                  <g
                    opacity={
                      t < flashLaunchT
                        ? 0.94
                        : clamp01(1 - (t - flashLaunchT) / 0.14)
                    }
                  >
                    <line
                      x1={0}
                      y1={420}
                      x2={1080}
                      y2={420}
                      stroke={CHAMPAGNE_GOLD}
                      strokeWidth={14}
                      opacity={0.48}
                    />
                    <line
                      x1={0}
                      y1={420}
                      x2={1080}
                      y2={420}
                      stroke={PURE_WHITE}
                      strokeWidth={3.5}
                    />
                    <StadiumStarburst
                      x={540}
                      y={420}
                      r={95 * (t / flashLaunchT)}
                      op={0.92}
                      tint={CHAMPAGNE_GOLD}
                    />
                  </g>
                )}

                {/* Supersonic Lateral White-Gold Launch Streak */}
                {t >= flashLaunchT && (
                  <g strokeLinecap="round" opacity={1 - flashLaunchP * 0.72}>
                    {[620, 960, 1300].map((y, k) => (
                      <g key={`fs-ln-${k}`}>
                        <line
                          x1={0}
                          y1={y}
                          x2={1080}
                          y2={y}
                          stroke={CHAMPAGNE_GOLD}
                          strokeWidth={k === 1 ? 26 : 12}
                          opacity={0.55}
                        />
                        <line
                          x1={0}
                          y1={y}
                          x2={1080}
                          y2={y}
                          stroke={PURE_WHITE}
                          strokeWidth={k === 1 ? 6 : 3}
                        />
                      </g>
                    ))}
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: SHATTERED-KNEE FRACTURE -> GOLDEN RESURRECTION BRIDGE (2002 COMEBACK!) */}
            {incType === 3 && (
              <g>
                {/* Hairline White-Silver Fracture Cracks Etched from Lower Center before Detonation */}
                {t < fracBlastT + 0.14 && (
                  <g
                    transform="translate(540, 1320)"
                    fill="none"
                    opacity={
                      t < fracBlastT
                        ? 0.95
                        : clamp01(1 - (t - fracBlastT) / 0.14)
                    }
                  >
                    <circle
                      r={340 * easeOut(clamp01(t / fracBlastT))}
                      stroke={MERCURIAL_CHROME}
                      strokeWidth={3.2}
                    />
                    <circle
                      r={760 * easeOut(clamp01(t / fracBlastT))}
                      stroke={CHROME_STEEL}
                      strokeWidth={2.2}
                    />
                    {Array.from({ length: 12 }, (_, s) => {
                      const a = (s / 12) * Math.PI * 2 + index * 0.22;
                      const reach = 1420 * easeOut(clamp01(t / fracBlastT));
                      return (
                        <line
                          key={`kn-cr-${s}`}
                          x1={0}
                          y1={0}
                          x2={(Math.cos(a) * reach).toFixed(1)}
                          y2={(Math.sin(a) * reach).toFixed(1)}
                          stroke={s % 2 === 0 ? PURE_WHITE : MERCURIAL_CHROME}
                          strokeWidth={s % 2 === 0 ? 3.5 : 2}
                        />
                      );
                    })}
                  </g>
                )}

                {/* Exploding Chrome & Canary-Gold Resurrection Shards flying outward! */}
                {fracData.shards.map((sh, k) => (
                  <polygon
                    key={`kn-sh-${k}`}
                    points={sh.pts}
                    fill={sh.isGold ? SELECAO_GOLD : MERCURIAL_CHROME}
                    stroke={PURE_WHITE}
                    strokeWidth={2}
                    transform={`translate(${(sh.cx + sh.dx).toFixed(1)}, ${(sh.cy + sh.dy).toFixed(1)}) rotate(${sh.rot.toFixed(1)})`}
                    opacity={sh.op}
                  />
                ))}
              </g>
            )}

            {/* MODE 4: COMPOSTELA "FREIGHT TRAIN" MOMENTUM SWEEP — DIAGONAL MOTION LINES */}
            {incType === 4 && (
              <g strokeLinecap="round" opacity={bell * 0.95}>
                {Array.from({ length: 10 }, (_, k) => {
                  const y0 = 180 + k * 175;
                  const len = 420 + (k % 3) * 180;
                  const x =
                    side > 0
                      ? -160 + e * 1420 - (k % 3) * 120
                      : 1240 - e * 1420 + (k % 3) * 120;
                  return (
                    <line
                      key={`ft-ln-${k}`}
                      x1={x.toFixed(1)}
                      y1={y0}
                      x2={(x + (side > 0 ? len : -len)).toFixed(1)}
                      y2={y0 - 110}
                      stroke={
                        k % 3 === 0
                          ? PURE_WHITE
                          : k % 2 === 0
                            ? MERCURIAL_CHROME
                            : CHAMPAGNE_GOLD
                      }
                      strokeWidth={k % 3 === 0 ? 6 : 3.2}
                    />
                  );
                })}
              </g>
            )}

            {/* MODE 5: 3D YOKOHAMA CHROME-GOLD FOOTBALL LAUNCH + EMERALD-CHROME VAPOR ARCS */}
            {incType === 5 && (
              <g>
                {ballRevealR > 5 && (
                  <g fill="none" opacity={1 - easeIn(ballImpactP) * 0.45}>
                    <circle
                      cx={ballX.toFixed(1)}
                      cy={ballY.toFixed(1)}
                      r={ballRevealR}
                      stroke={SELECAO_EMERALD}
                      strokeWidth={44 * (1 - ballImpactP * 0.5)}
                      opacity={0.44}
                    />
                    <circle
                      cx={ballX.toFixed(1)}
                      cy={ballY.toFixed(1)}
                      r={ballRevealR}
                      stroke={SELECAO_GOLD}
                      strokeWidth={14 * (1 - ballImpactP * 0.4)}
                    />
                    <circle
                      cx={ballX.toFixed(1)}
                      cy={ballY.toFixed(1)}
                      r={ballRevealR}
                      stroke={MERCURIAL_CHROME}
                      strokeWidth={4}
                    />
                  </g>
                )}

                {/* Liquid-Chrome & Emerald-Gold Vapor Arcs Behind Flying Football */}
                {t < 0.84 && (
                  <g
                    fill="none"
                    strokeLinecap="round"
                    opacity={clamp01((0.84 - t) / 0.34)}
                  >
                    {(() => {
                      const wakePts = Array.from({ length: 16 }, (_, k) => {
                        const qt = clamp01(t - k * 0.025);
                        const qp = clamp01(qt / 0.82);
                        const wx =
                          540 +
                          (1 - easeOut(qp)) * 490 * side +
                          Math.sin(qp * Math.PI * 1.15) * 145 * -side;
                        const wy =
                          1760 -
                          easeOut(qp) * 840 -
                          Math.sin(qp * Math.PI) * 185;
                        return `${wx.toFixed(1)},${wy.toFixed(1)}`;
                      }).join(" ");
                      return (
                        <>
                          <polyline
                            points={wakePts}
                            stroke={SELECAO_EMERALD}
                            strokeWidth={34}
                            opacity={0.42}
                          />
                          <polyline
                            points={wakePts}
                            stroke={SELECAO_GOLD}
                            strokeWidth={14}
                            opacity={0.86}
                          />
                          <polyline
                            points={wakePts}
                            stroke={MERCURIAL_CHROME}
                            strokeWidth={5}
                          />
                        </>
                      );
                    })()}
                  </g>
                )}

                {t < 0.84 && (
                  <YokohamaChromeBall3D
                    id={`${index}`}
                    x={ballX}
                    y={ballY}
                    r={ballR}
                    rot={frame * 34 * side}
                    op={t < 0.56 ? 1 : clamp01((0.84 - t) / 0.28)}
                  />
                )}
              </g>
            )}

            {/* MODE 6: OLD TRAFFORD STANDING-OVATION FLOODLIGHT PART — PARTING GOLD-WHITE SEAMS */}
            {incType === 6 && (
              <g opacity={bell * 1.12}>
                {[otInsetPct, 100 - otInsetPct].map((pct, k) => {
                  const x = (pct / 100) * 1080;
                  return (
                    <g key={`ot-seam-${k}`}>
                      <line
                        x1={x.toFixed(1)}
                        y1={0}
                        x2={x.toFixed(1)}
                        y2={1920}
                        stroke={CHAMPAGNE_GOLD}
                        strokeWidth={26}
                        opacity={0.46}
                      />
                      <line
                        x1={x.toFixed(1)}
                        y1={0}
                        x2={x.toFixed(1)}
                        y2={1920}
                        stroke={PURE_WHITE}
                        strokeWidth={5}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* MODE 8: FINALE GOLDEN-AND-CHROME CIRCULAR SHOCKWAVE CORONATION */}
            {incType === 8 && (
              <g fill="none" opacity={bell * 1.15}>
                <circle
                  cx={540}
                  cy={960}
                  r={finaleWaveR}
                  stroke={GOLD_DEEP}
                  strokeWidth={58 * (1 - t * 0.45)}
                  opacity={0.46}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={finaleWaveR}
                  stroke={CHAMPAGNE_GOLD}
                  strokeWidth={18 * (1 - t * 0.35)}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={finaleWaveR * 0.88}
                  stroke={MERCURIAL_CHROME}
                  strokeWidth={6}
                  strokeDasharray="195 95"
                />
                <circle
                  cx={540}
                  cy={960}
                  r={finaleWaveR}
                  stroke={PURE_WHITE}
                  strokeWidth={4.5}
                />
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP RESTRAINED DAYLIGHT / CHROME EXPOSURE POP ON KEY RESURRECTION & LAUNCH CUTS */}
      {!isFirst &&
        ((incType === 2 && frame >= 3 && frame < 7) ||
          (incType === 3 && frame >= 3 && frame < 8) ||
          (incType === 5 && frame >= 4 && frame < 8) ||
          (incType === 8 && frame >= 2 && frame < 7)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 3
                  ? SELECAO_GOLD
                  : incType === 2
                    ? PURE_WHITE
                    : WARM_IVORY,
              mixBlendMode: "screen",
              opacity:
                (incType === 3 ? 0.5 : 0.36) *
                (1 -
                  clamp01(
                    (frame - (incType === 5 ? 4 : incType === 8 ? 2 : 3)) / 4.5,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const RonaldoFenomeno9: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={OBSIDIAN_PITCH}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);
