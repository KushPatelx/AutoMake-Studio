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
// TUNE THESE TO YOUR BRAZILIAN / AFRO-DRILL / TRAP-PHONK TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat unlocks a deeper recoil & optics bass swell
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // bouncy, effortless bass recoil & smooth 2D vibration (0.75 calmer, 1.25 harder)
const AURA = 1.16; // rim aura, star glints, paparazzi flares & golden victory rays intensity
const SURPRISE_EVERY = 4; // triggers a Full-Circle 3D Card-Lift Flip shot every Nth cut

// ============================================================================
// LAMINE YAMAL "304 CROWN" FOUR-ACT PALETTE
// Street Twilight Slate -> Euro La Roja / Blaugrana -> #10 Luxury HDR -> 2026 Royal Gold
// ============================================================================
const MIDNIGHT_OBSIDIAN = "#05070E";
const TWILIGHT_SLATE = "#0A0E17";
const CONCRETE_MIST = "#263248";
const STREETLAMP_AMBER = "#F5A623";

const LA_ROJA_SCARLET = "#D91E2A";
const SCARLET_DEEP = "#610A11";
const BLAUGRANA_BLUE = "#004D98";
const BLAUGRANA_GARNET = "#A50044";
const GARNET_DEEP = "#4D0220";
const PLATINUM_WHITE = "#F4F7FC";

const CROWN_GOLD = "#F5C542";
const MOLTEN_10_GOLD = "#FFD21F";
const GOLD_DEEP = "#6E4A06";

const WC_MIDNIGHT_NAVY = "#060D21";
const PURE_CHAMPION_WHITE = "#FFFDF7";
const WARM_CREAM = "#FFF5D6";

// ~1/3 second active overlap so outgoing & incoming frames curve, snap & glide together
const OVERLAP_FRAMES = 10;

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number =>
  t * t * t * (t * (t * 6 - 15) + 10);

type Pt = { x: number; y: number };

/**
 * Resolves which of Lamine Yamal's 4 career acts a cut belongs to:
 * 1: Concrete Roots & 2007 Prophecy (Rocafonda 08304, La Masia & 2023 Debut)
 * 2: Teenage World-Breaker (Euro 2024 & 2024-25 Clásico Sweep)
 * 3: The #10 & Crown Era (2025-26 Season, Triple Kopa & Ballon d'Or Podium)
 * 4: World Champion at 19 & Messi-Pace Dominance (July-Dec 2026)
 */
const actAt = (i: number, total: number): 1 | 2 | 3 | 4 => {
  if (total <= 1 || i === total - 1) return 4;
  const p = i / (total - 1);
  if (p < 0.25) return 1;
  if (p < 0.52) return 2;
  if (p < 0.78) return 3;
  return 4;
};

// 8 Bespoke Signature Transitions + Finale Full-Circle Portal (Mode 8):
// 0: Trivela Outside-Foot Swerve Wipe (opposite-curve S-bend ribbon pulls incoming inward)
// 1: Munich Top-Bins 3D Curler Arc (3D ball bends lower-right -> top-left -> net ripple reveal)
// 2: "304" Three-Beat Editorial Split-Snap (3 slanted panels snap sequentially with gold hairlines)
// 3: Blaugrana Star-Bracket Prism Glint (metallic blue/garnet/white 4-pt stars + horizontal glint)
// 4: Crown-Drop Royal Curtain (minimalist golden crown drops on bass -> center curtain parting)
// 5: Double-Feint Shoulder Drop (icy tilt right bait -> explosive snap left with speed echoes)
// 6: Blonde-Switch Era-Bridge Flash (warm platinum-gold bloom + diagonal chromatic sweep at Act shifts)
// 7: Full-Circle 3D Card-Lift Flip (Surprise 3D perspective launch + parallax slabs + Z-particles)
// 8: Finale 2007->2026 Golden Circular Portal (expanding golden portal closing the full circle)
const SKILL_ROTATION = [0, 2, 1, 3, 5, 4];

const isSurprise3D = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const transitionAt = (i: number, total: number): number => {
  if (i <= 0) return -1;
  // Final shot transitions in via the expanding golden Full-Circle Portal (2007 -> 2026)
  if (total > 2 && i === total - 1) return 8;
  // Automatically place Blonde-Switch Era-Bridge Flash at major career chapter boundaries
  if (total >= 5 && actAt(i, total) !== actAt(i - 1, total)) return 6;
  // Every 4th cut unleashes a Full-Circle 3D Card-Lift Flip surprise shot
  if (isSurprise3D(i, total)) return 7;
  return SKILL_ROTATION[(i - 1) % SKILL_ROTATION.length];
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
// 3D SHADED MODERN MATCH FOOTBALL FOR MUNICH TOP-BINS CURLER ARC (MODE 1)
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

const MatchBall3D: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  rot: number;
  op?: number;
}> = ({ id, x, y, r, rot, op = 1 }) => {
  if (r <= 2 || op <= 0.01) return null;

  const ax = (rot * Math.PI) / 180;
  const ay = ax * 0.74;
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
        <radialGradient id={`ly-ball-base-${id}`} cx="32%" cy="26%" r="74%">
          <stop offset="0%" stopColor={PURE_CHAMPION_WHITE} />
          <stop offset="56%" stopColor="#E6ECF4" />
          <stop offset="100%" stopColor="#64748B" />
        </radialGradient>
        <radialGradient id={`ly-ball-shade-${id}`} cx="28%" cy="24%" r="76%">
          <stop offset="0%" stopColor={PURE_CHAMPION_WHITE} stopOpacity="0.48" />
          <stop offset="54%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#05070E" stopOpacity="0.72" />
        </radialGradient>
        <clipPath id={`ly-ball-clip-${id}`}>
          <circle cx="0" cy="0" r="100" />
        </clipPath>
      </defs>

      {/* Silky Crimson-Gold Slipstream Cushion */}
      <circle r={126} fill={CROWN_GOLD} opacity={0.22} />
      <circle r={100} fill={`url(#ly-ball-base-${id})`} />

      {/* Rotating Crimson, Cobalt & Gold Geometric Tournament Panels */}
      <g clipPath={`url(#ly-ball-clip-${id})`}>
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
            const rad = k % 2 === 0 ? 0.39 : 0.28;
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
              ? LA_ROJA_SCARLET
              : i % 3 === 1
                ? BLAUGRANA_BLUE
                : "#111827";
          return (
            <polygon
              key={i}
              points={pts}
              fill={panelFill}
              stroke={CROWN_GOLD}
              strokeWidth={2.4}
            />
          );
        })}
      </g>

      <circle r={100} fill={`url(#ly-ball-shade-${id})`} />
      <circle
        r={99}
        fill="none"
        stroke={CROWN_GOLD}
        strokeWidth={3.0}
        opacity={0.86}
      />
    </g>
  );
};

// ============================================================================
// GEOMETRY HELPERS: TRIVELA S-CURVE, STAR-BRACKET FLARES & ROYAL CROWN
// ============================================================================

/**
 * Opposite-curve S-bend trajectory whipping around the outside flank for
 * Mode 0 (Trivela Outside-Foot Swerve Wipe).
 */
const trivelaSwervePt = (q: number, dir: number): Pt => {
  const m = 1 - q;
  // S-bend cubic: enters low outside, whips wide around the flank, cuts razor-sharp inward
  const x =
    m * m * m * 1240 +
    3 * m * m * q * 1160 +
    3 * m * q * q * 160 +
    q * q * q * -180;
  const y =
    m * m * m * 1760 +
    3 * m * m * q * 1020 +
    3 * m * q * q * 820 +
    q * q * q * 180;
  return { x: dir > 0 ? x : 1080 - x, y };
};

const trivelaRibbonPoly = (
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
    const a = trivelaSwervePt(Math.max(0, q - 0.012), dir);
    const b = trivelaSwervePt(Math.min(1, q + 0.012), dir);
    const p = trivelaSwervePt(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.18)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

/**
 * Munich Top-Bins parabolic left-footed curler curve (lower-right -> top-left corner).
 */
const munichCurlPt = (q: number): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * 1020 +
    3 * m * m * q * 1140 +
    3 * m * q * q * 620 +
    q * q * q * 185;
  const y =
    m * m * m * 1820 +
    3 * m * m * q * 1180 +
    3 * m * q * q * 340 +
    q * q * q * 310;
  return { x, y };
};

/**
 * Sharp 4-point metallic diamond star flare (Blaugrana star-brackets & award-night flashes).
 */
const DiamondStarFlare: React.FC<{
  x: number;
  y: number;
  r: number;
  op: number;
  color: string;
  rot?: number;
}> = ({ x, y, r, op, color, rot = 0 }) => {
  if (r <= 1 || op <= 0.02) return null;
  const thin = Math.max(1.8, r * 0.085);
  const diag = r * 0.44;
  const diagThin = thin * 0.68;
  return (
    <g
      transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`}
      opacity={op}
    >
      <circle r={r * 0.36} fill={color} opacity={0.44} />
      <polygon
        points={`${(-r).toFixed(1)},0 0,${(-thin).toFixed(1)} ${r.toFixed(1)},0 0,${thin.toFixed(1)}`}
        fill={color}
      />
      <polygon
        points={`0,${(-r).toFixed(1)} ${thin.toFixed(1)},0 0,${r.toFixed(1)} ${(-thin).toFixed(1)},0`}
        fill={color}
      />
      <polygon
        points={`${(-r * 0.72).toFixed(1)},0 0,${(-thin * 0.45).toFixed(1)} ${(r * 0.72).toFixed(1)},0 0,${(thin * 0.45).toFixed(1)}`}
        fill={PURE_CHAMPION_WHITE}
      />
      <polygon
        points={`0,${(-r * 0.72).toFixed(1)} ${(thin * 0.45).toFixed(1)},0 0,${(r * 0.72).toFixed(1)} ${(-thin * 0.45).toFixed(1)},0`}
        fill={PURE_CHAMPION_WHITE}
      />
      <g transform="rotate(45)">
        <polygon
          points={`${(-diag).toFixed(1)},0 0,${(-diagThin).toFixed(1)} ${diag.toFixed(1)},0 0,${diagThin.toFixed(1)}`}
          fill={PURE_CHAMPION_WHITE}
          opacity={0.76}
        />
        <polygon
          points={`0,${(-diag).toFixed(1)} ${diagThin.toFixed(1)},0 0,${diag.toFixed(1)} ${(-diagThin).toFixed(1)},0`}
          fill={PURE_CHAMPION_WHITE}
          opacity={0.76}
        />
      </g>
      <circle r={r * 0.13} fill={PURE_CHAMPION_WHITE} />
    </g>
  );
};

/**
 * Sleek minimalist geometric crown outline used for Crown-Drop Royal Curtain (Mode 4)
 * and the subtle translucent crown resting behind Yamal on the finale coronation shot.
 */
const MinimalRoyalCrown: React.FC<{
  x: number;
  y: number;
  scale: number;
  stroke: string;
  strokeWidth?: number;
  op: number;
}> = ({ x, y, scale, stroke, strokeWidth = 3.2, op }) => {
  if (op <= 0.01) return null;
  return (
    <g
      transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scale.toFixed(3)})`}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={op}
    >
      {/* Clean Architectural 5-Point Royal Crown Silhouette */}
      <polygon points="-92,38 -112,-34 -46,8 0,-58 46,8 112,-34 92,38" />
      <line x1="-92" y1="54" x2="92" y2="54" />
      {/* Crown Peak Star/Pearl Accents */}
      <circle cx="0" cy="-70" r="5" fill={PURE_CHAMPION_WHITE} stroke="none" />
      <circle cx="-112" cy="-46" r="3.6" fill={stroke} stroke="none" />
      <circle cx="112" cy="-46" r="3.6" fill={stroke} stroke="none" />
    </g>
  );
};

// ============================================================================
// MAIN LAMINE YAMAL "304 CROWN" SCENE (ZERO-LAG 60FPS, NON-CROP CONTAIN)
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
  const brandName = brand.name || "YAMAL // 304";

  // ==========================================================================
  // 00. FOUR-ACT STORY PROGRESSION (2007 Rocafonda -> Euro 2024 -> #10 -> 2026 WC)
  // ==========================================================================
  const act = actAt(index, total);
  const isAct1 = act === 1; // Concrete Roots & 2007 Prophecy
  const isAct2 = act === 2; // Teenage World-Breaker (Euro 2024 & Clásico Sweep)
  const isAct3 = act === 3; // The #10 & Crown Era (Triple Kopa & Ballon d'Or Podium)
  const isAct4 = act === 4; // World Champion at 19 & Messi-Pace Dominance (2026)

  const actPrimary = isAct1
    ? STREETLAMP_AMBER
    : isAct2
      ? LA_ROJA_SCARLET
      : isAct3
        ? MOLTEN_10_GOLD
        : CROWN_GOLD;

  const actSecondary = isAct1
    ? CONCRETE_MIST
    : isAct2
      ? BLAUGRANA_BLUE
      : isAct3
        ? BLAUGRANA_GARNET
        : PURE_CHAMPION_WHITE;

  const accent = brand.color || (isAct2 ? CROWN_GOLD : actPrimary);

  // ==========================================================================
  // 01. BOUNCY PHONK BEAT ENGINE & PRE-DROP TOUCHLINE STEP-BACK TENSION
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.1), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  // Quiet coronation on finale: drops aggressive flash & shake intensity
  const drop = isDrop ? Math.exp(-hitAge / 6.8) * (isLast ? 0.36 : 1) : 0;

  // 7-frame pre-drop touchline step-back (stops dead to read defender before exploding)
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. EIGHT BESPOKE LAMINE YAMAL TRANSITIONS + FINALE GOLDEN PORTAL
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

  // Selective Full-Circle 3D Card-Lift Flip shots every 4th cut
  const is3DCardShot = isSurprise3D(index, total);

  // Velocity speed-ramps ("Unbothered Float -> Killer Snap") for viral pacing contrast
  const isUnbotheredHold = isLast || isAct1 || (!isAct2 && index % 3 === 1);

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

  // Mode 0: Trivela Outside-Foot Swerve Wipe
  const trivHead = easeOut(clamp01(t * 1.2));
  const trivTail = easeIO(clamp01((t - 0.16) / 0.84));
  const trivFront = interpolate(easeOut(t), [0, 1], [-520, 1620], CLAMP);

  // Mode 1: Munich Top-Bins 3D Curler Arc (lower-right -> top-left corner hit at t = 0.48!)
  const munichHitT = 0.48;
  const munichFlyP = clamp01(t / 0.78);
  const munichBallPos = munichCurlPt(easeOut(munichFlyP));
  const munichBallR =
    42 +
    Math.sin(munichFlyP * Math.PI) * 48 +
    easeIn(clamp01(t / 0.62)) * 185;
  const munichImpactP = clamp01((t - munichHitT) / (1 - munichHitT));
  const munichRevealR = t < munichHitT ? 0 : easeOut(munichImpactP) * 2180;

  // Mode 2: "304" Three-Beat Editorial Split-Snap (3 slanted panels snapping at t = 0, 0.18, 0.36)
  const panelSlant = 90 * side;
  const panelBounds = [
    { xL: -120, xR: 360, delay: 0.0 },
    { xL: 358, xR: 722, delay: 0.18 },
    { xL: 720, xR: 1200, delay: 0.36 },
  ];

  // Mode 3: Blaugrana Star-Bracket Prism Glint (diagonal stars ignite -> horizontal glint reveal)
  const glintInsetV = Math.max(0, 50 - easeIO(t) * 52);

  // Mode 4: Crown-Drop Royal Curtain (crown drops t = 0..0.30 -> curtain parts center-out)
  const crownDropT = 0.26;
  const crownDropP = easeIn(clamp01(t / crownDropT));
  const curtainOpenP = easeIO(clamp01((t - crownDropT) / (1 - crownDropT)));
  const curtainInsetPct =
    t < crownDropT ? 50 : Math.max(0, 50 - curtainOpenP * 52);

  // Mode 5: Double-Feint Shoulder Drop (icy tilt right bait t < 0.28 -> explosive snap left!)
  const feintBaitT = 0.28;
  const feintSnapP = easeOut(clamp01((t - feintBaitT) / (1 - feintBaitT)));

  // Mode 6: Blonde-Switch Era-Bridge Flash (warm platinum-gold diagonal chromatic sweep)
  const blondeFront = interpolate(e, [0, 1], [-540, 1660], CLAMP);
  const blondeSlope = 380;

  // Mode 8: Finale 2007->2026 Expanding Golden Circular Portal
  const portalR = easeIO(t) * 1680;

  const is3DCardWipe = wipe && incType === 7;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Trivela Outside-Foot Swerve Wipe: bends & pulls incoming inward along outside-boot sweep
      if (side > 0) {
        const inv = 1080 - trivFront;
        clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 260).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
      } else {
        clipPath = `polygon(-380px 1920px, -380px 0px, ${(trivFront - 260).toFixed(1)}px 0px, ${(trivFront + 340).toFixed(1)}px 1920px)`;
      }
      tx = (1 - easeOut(t)) * 180 * side;
      rot = (1 - easeOut(t)) * -5.2 * side;
      sc = 1 + (1 - easeOut(t)) * 0.14;
      bright = 1 + bell * 0.24;
    } else if (incType === 1) {
      // Munich Top-Bins 3D Curler Arc -> opens radially from top-left goal corner
      clipPath = `circle(${munichRevealR.toFixed(1)}px at 185px 310px)`;
      if (t < munichHitT) opacity = 0;
      sc = 1 + (1 - easeOut(munichImpactP)) * 0.16;
      bright = 1 + (1 - munichImpactP) * 0.36;
    } else if (incType === 2) {
      // "304" Three-Beat Editorial Split-Snap: 3 staggered slanted panels snap cleanly together
      const d = panelBounds
        .map((pb, k) => {
          const localP = easeOut(clamp01((t - pb.delay) / 0.56));
          if (localP <= 0.01) return "";
          const h = localP * 1940;
          const y0 = k % 2 === 0 ? -10 : 1930 - h;
          const y1 = y0 + h;
          const topShift = (y0 / 1920 - 0.5) * panelSlant;
          const botShift = (y1 / 1920 - 0.5) * panelSlant;
          return `M ${(pb.xL + topShift).toFixed(1)} ${y0.toFixed(1)} L ${(pb.xR + topShift).toFixed(1)} ${y0.toFixed(1)} L ${(pb.xR + botShift).toFixed(1)} ${y1.toFixed(1)} L ${(pb.xL + botShift).toFixed(1)} ${y1.toFixed(1)} Z`;
        })
        .filter(Boolean)
        .join(" ");
      clipPath = d ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - e) * 0.1;
    } else if (incType === 3) {
      // Blaugrana Star-Bracket Prism Glint -> crisp horizontal light glint slice-reveal
      clipPath = `inset(${glintInsetV.toFixed(2)}% 0% ${glintInsetV.toFixed(2)}% 0%)`;
      sc = 1 + (1 - e) * 0.13;
      bright = 1 + bell * 0.34;
    } else if (incType === 4) {
      // Crown-Drop Royal Curtain -> parts cleanly outward from center after crown drop
      clipPath = `inset(0% ${curtainInsetPct.toFixed(2)}% 0% ${curtainInsetPct.toFixed(2)}%)`;
      if (t < crownDropT) opacity = 0;
      sc = 1 + (1 - curtainOpenP) * 0.14;
      bright = 1 + (1 - curtainOpenP) * 0.3;
    } else if (incType === 5) {
      // Double-Feint Shoulder Drop (Touchline Freeze Whip)
      if (t < feintBaitT) {
        opacity = 0;
      } else {
        const rem = 1 - feintSnapP;
        tx = rem * 960 * -side;
        ty = -Math.sin(rem * Math.PI) * 85;
        sx = 1 + Math.sin(rem * Math.PI) * 0.24;
        sy = 1 - Math.sin(rem * Math.PI) * 0.07;
        rot = rem * -8 * side;
        bright = 1 + Math.sin(rem * Math.PI) * 0.28;
      }
    } else if (incType === 6) {
      // Blonde-Switch Era-Bridge Flash -> warm platinum-gold diagonal chromatic sweep
      if (side > 0) {
        clipPath = `polygon(-420px 0px, ${(blondeFront + blondeSlope).toFixed(1)}px 0px, ${blondeFront.toFixed(1)}px 1920px, -420px 1920px)`;
      } else {
        const inv = 1080 - blondeFront;
        clipPath = `polygon(${(inv - blondeSlope).toFixed(1)}px 0px, 1500px 0px, 1500px 1920px, ${inv.toFixed(1)}px 1920px)`;
      }
      sc = 1 + (1 - e) * 0.14;
      bright = 1 + bell * 0.42;
    } else if (incType === 7) {
      // Full-Circle 3D Card-Lift Flip (launches forward out of tilted 3D perspective depth)
      const rem = 1 - easeOut(t);
      flipY = rem * 84 * side;
      flipX = rem * -20;
      tx = rem * 380 * side;
      ty = rem * 180 - bell * 115;
      sc = 0.72 + easeOut(t) * 0.28 + bell * 0.08;
      opacity = smooth(clamp01(t * 2.4));
    } else if (incType === 8) {
      // Finale 2007 -> 2026 Expanding Golden Circular Portal
      clipPath = `circle(${portalR.toFixed(1)}px at 540px 960px)`;
      sc = 1 + (1 - e) * 0.12;
      bright = 1 + bell * 0.32;
    }
  }

  // Active outgoing interaction matched specifically to the upcoming Yamal transition!
  if (exit > 0) {
    if (nxtType === 5) {
      // Double-Feint Shoulder Drop: holds icy tilt toward +side to bait fullback, then snaps away!
      const bait =
        exit < 0.45
          ? easeIO(exit / 0.45) * 85 * side
          : 85 * side - easeIn((exit - 0.45) / 0.55) * 620 * side;
      tx += bait;
      rot += (exit < 0.45 ? 3.5 : -7.5) * exit * side;
    } else if (nxtType === 4) {
      // Crown-Drop bass weight subtly compresses outgoing before curtains part
      ty += easeIn(exit) * 45;
      bright *= 1 - exit * 0.28;
    } else if (nxtType === 6 || nxtType === 8) {
      sc *= 1 + easeIn(exit) * 0.1;
      bright *= 1 + exit * 0.24;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.22;
    }
  }

  // ==========================================================================
  // 03. AUDACIOUS TEENAGE ROYALTY CAMERA: UNBOTHERED FLOAT -> KILLER SNAP
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Silky slow-motion calm holds contrasted with explosive dribble velocity ramps
  const drift = isUnbotheredHold
    ? easeIO(u)
    : interpolate(u, [0, 0.18, 0.82, 1], [0, 0.44, 0.56, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: isAct2
      ? { damping: 15.5, stiffness: 230, mass: 0.58 }
      : { damping: 18, stiffness: 205, mass: 0.66 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 88 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 72 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -44 + Math.pow(exit, 2.3) * 44;
  const swerveR = enterArc * 2.5 * side - Math.pow(exit, 2.3) * 2.6 * side;

  // Curated Framing Contrast: close-up portraits, slight dribble tilts & wide celebrations
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  let baseTilt = 0;
  if (isLast) {
    // Finale: unhurried majestic slow push-in
    cs = 0.88 + smooth(u) * 0.13;
  } else if (look === 1) {
    cs = 0.99 - drift * 0.05; // Confident close-up portrait pulling back gently
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
    baseTilt = isAct2 || isAct3 ? -1.4 * side : -0.8 * side; // Dynamic dribble/curler tilt
  } else if (look === 3) {
    cs = 0.94 + drift * 0.04;
    panY = 20 - drift * 40;
  }

  // Act 2 & 3 carry sleekest snap; Act 1 & Finale breathe with calm authority
  const energyMult = isLast ? 0.42 : isAct2 ? 1.1 : isAct3 ? 1.04 : 0.88;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`ly-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`ly-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`ly-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`ly-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency bass recoil (instant peak at hitAge === 0, bouncy & confident)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.2 : 2.7));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.14 : 1.46)) * thumpDecay;
  const thumpPow = (isDrop ? 30 : 10.5) * energyMult * SHAKE;
  const thumpX = Math.cos(ang) * 0.72 * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.46 + 0.58) * thumpWave * thumpPow;

  // 2) Signature transition impulse synced to Munich Top-Bins (frame 5), Crown-Drop (frame 3), Feint (frame 3)
  const impactAge = !isFirst
    ? incType === 1
      ? frame - 5
      : incType === 4 || incType === 5
        ? frame - 3
        : incType === 0 || incType === 3 || incType === 6
          ? frame
          : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops & signature transitions (zero buzzing)
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.2) : 0;
  const vibAmp = (18 * vibDecay + impactVib * 14) * energyMult * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.4) * 0.68 + Math.sin(hitAge * 3.95 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.8 + 0.65) * 0.68 +
    Math.sin(hitAge * 4.5 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.15) * 0.7 + Math.sin(hitAge * 3.65 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Pre-drop Touchline Step-Back lateral pull right before heavy drops
  const stepBackX = -Math.sin(build * Math.PI) * 13 * side;

  // 5) Unbothered composed float between beats (freezes calm during pre-drop step-back)
  const calm = 1 - build * 0.84;
  const floatX = Math.sin(g * 0.066 + index * 1.2) * 3.4 * calm;
  const floatY = Math.cos(g * 0.058 + index * 1.5) * 3.4 * calm;
  const floatR = Math.sin(g * 0.048 + index) * 0.3 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX + stepBackX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    baseTilt +
    (thumpWave * (isDrop ? 1.8 : 0.58) * beatDir * energyMult +
      vibWaveR * (1.18 * vibDecay + impactVib * 0.82) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 0.9 * beatDir +
      impactVib * 0.62 * side +
      (wipe && incType === 5 && t >= feintBaitT
        ? (1 - feintSnapP) * 5.2 * -side
        : 0)) *
    SHAKE;

  // Restrained Optics Bass Swell strictly on major 4th-beat drops + Pre-drop step-back inhale
  const opticsSwell = drop * 0.048 * (isLast ? 0.25 : 1);
  const punch =
    kick * 0.03 +
    drop * 0.064 +
    opticsSwell +
    impactVib * 0.04 -
    build * 0.042;
  const activeScale = (is3DCardShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 7 Full-Circle 3D Card-Lift shots
  const orbitRy = is3DCardShot ? (-14 + drift * 28) * side : 0;
  const orbitRx = is3DCardShot ? 7 - drift * 14 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DCardShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.32).toFixed(1)}px, ${(-camY * 0.32).toFixed(1)}px) scale(1.36)`;

  // ==========================================================================
  // 04. FOUR-ACT EDITORIAL GRADING + ULTRA-BRIEF B&W ACCENT IMPACT POPS
  // ==========================================================================
  // Peak landmark drops (every 8th beat in Acts 2-3): crisp 1.5-frame B&W + single scarlet/gold rim accent!
  const isBWAccentPop =
    !isLast && (isAct2 || isAct3) && isDrop && beatNo % 8 === 0 && hitAge < 1.6;

  const actBaseGrade = isAct1
    ? "contrast(1.22) saturate(0.96) sepia(0.1)" // Act 1: Soft nostalgic twilight concrete + warm amber
    : isAct2
      ? "contrast(1.36) saturate(1.28)" // Act 2: High-contrast Euro 2024 & Clásico vibrancy
      : isAct3
        ? "contrast(1.42) saturate(1.22)" // Act 3: Ultra-clean glossy #10 luxury HDR editorial
        : "contrast(1.34) saturate(1.18)"; // Act 4: Monumental 2026 Royal Gold & White

  const grade = isBWAccentPop
    ? "grayscale(1) contrast(1.85) brightness(1.06)"
    : `${actBaseGrade} brightness(${(0.97 + kick * 0.045 + drop * 0.17 - build * 0.12).toFixed(2)})`;

  // Restrained Blaugrana / Royal Gold chromatic edge split strictly on impact peaks
  const split = isLast ? 0 : drop * 30 + impactVib * 16;

  // Non-crop hero portrait (keeps Yamal's face, grin, 304 hand gesture, boots & trophies intact)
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
  // 05. BORDER-BIASED LIVING ATMOSPHERE PER ACT (CENTER ZONE 100% CLEAR)
  // ==========================================================================
  // 1) Act-specific border particles:
  //    Act 1: Soft drifting warm amber dust motes
  //    Act 2: High-speed scarlet/cobalt sparks
  //    Act 3: Metallic gold diamond glints
  //    Act 4: Slowly descending golden championship confetti & stardust
  const particleCount = isAct4 ? 32 : isAct3 ? 24 : 22;
  const borderParticles = Array.from({ length: particleCount }, (_, i) => {
    const seed = i * 97 + index * 43;
    const isLeft = i % 2 === 0;
    const speed = isAct4
      ? 3.6 + (i % 4) * 1.8 + drop * 6
      : isAct2
        ? 9.2 + (i % 5) * 3.6 + drop * 14
        : isAct3
          ? 5.0 + (i % 4) * 2.2 + drop * 9
          : 3.4 + (i % 4) * 1.4;
    // Act 4 golden confetti drifts gracefully DOWNWARD; Acts 1-3 drift upward
    const travel = (g * speed + random(`ly-py-${seed}`) * 2120) % 2160;
    const y = isAct4 ? -100 + travel : 2000 - travel;
    const x =
      (isLeft
        ? 14 + random(`ly-px-${seed}`) * 184
        : 882 + random(`ly-px-${seed}`) * 184) +
      Math.sin(g * (isAct4 ? 0.036 : 0.046) + i * 1.7) * 28;
    const size = 2.0 + (i % 4) * 1.25;
    const spin = g * (2.2 + (i % 4) * 1.1) * (isLeft ? 1 : -1) + i * 28;
    const col = isAct1
      ? i % 3 === 0
        ? WARM_CREAM
        : STREETLAMP_AMBER
      : isAct2
        ? i % 4 === 0
          ? PLATINUM_WHITE
          : i % 3 === 0
            ? BLAUGRANA_BLUE
            : i % 2 === 0
              ? LA_ROJA_SCARLET
              : CROWN_GOLD
        : isAct3
          ? i % 4 === 0
            ? PLATINUM_WHITE
            : i % 3 === 0
              ? BLAUGRANA_GARNET
              : MOLTEN_10_GOLD
          : i % 3 === 0
            ? PURE_CHAMPION_WHITE
            : i % 2 === 0
              ? CROWN_GOLD
              : MOLTEN_10_GOLD;
    return { x, y, size, spin, col, tail: speed * 2.3 };
  });

  // 2) Outer-Corner Flash Starbursts (Act 2 stadium flashes + Act 3 award-night paparazzi glamour)
  const flashTick = Math.floor(g / 3);
  const showFlashes = (isAct2 || isAct3) && !isLast;
  const cornerFlashes = showFlashes
    ? [0, 1, 2, 3].map((k) => {
        const isLeft = k % 2 === 0;
        const trig = random(`ly-fl-${flashTick}-${k}`);
        const active =
          (isAct3 && trig > 0.56) ||
          (isAct2 && (drop > 0.3 || trig > 0.74));
        const x = isLeft
          ? 34 + random(`ly-fx-${flashTick}-${k}`) * 164
          : 882 + random(`ly-fx-${flashTick}-${k}`) * 164;
        const y =
          185 + k * 425 + (random(`ly-fy-${flashTick}-${k}`) - 0.5) * 175;
        const ageInTick = (g % 3) / 3;
        const r = active ? (36 + (k % 3) * 18) * (1 - ageInTick * 0.45) : 0;
        const op = active ? (0.82 - ageInTick * 0.44) * AURA : 0;
        const color = isAct3
          ? k % 2 === 0
            ? WARM_CREAM
            : MOLTEN_10_GOLD
          : k % 2 === 0
            ? PLATINUM_WHITE
            : BLAUGRANA_BLUE;
        return { x, y, r, op, color };
      })
    : [];

  // 3) Restrained Optics Bass Swell Ring strictly on major 4th-beat drops
  const swellOn = !isLast && isDrop && hitAge < 13;
  const swellT = swellOn ? hitAge / 13 : 0;
  const swellEase = easeOut(clamp01(swellT));

  // 4) Diagonal Anamorphic Stadium Lens Streak on key drop frames & transitions
  const flareOpacity = Math.min(
    0.88,
    (drop * 0.8 +
      impactVib * 0.6 +
      (isAct2 ? kick * 0.2 : 0) +
      (isLast ? 0.34 + kick * 0.14 : 0) +
      (wipe && (incType === 1 || incType === 3 || incType === 6 || incType === 8)
        ? bell * 0.78
        : 0)) *
      AURA,
  );

  // 5) Subtle Echo Ghost Afterimage during Act 2-3 high-velocity drops
  const dropGhostPower =
    !isLast && (isAct2 || isAct3) && !isBWAccentPop && drop > 0.24
      ? drop * 0.54
      : 0;

  // 6) Seamless Finale Loop Fade: gradually dims outer corners into cool Rocafonda twilight slate
  const loopTwilight = isLast
    ? smooth(
        interpolate(
          frame,
          [Math.max(0, duration - 12), duration],
          [0, 1],
          CLAMP,
        ),
      )
    : 0;

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${(sc * sx).toFixed(3)}, ${(sc * sy).toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* MODE 5 (DOUBLE-FEINT SHOULDER DROP): TWO TRANSLUCENT COBALT / GARNET / GOLD SPEED ECHOES */}
      {wipe &&
        incType === 5 &&
        t >= feintBaitT &&
        t < 0.9 &&
        [2, 1].map((k) => {
          const lag = k * 0.16;
          const gOp = clamp01((0.9 - t) * 1.35) * (0.38 - k * 0.1);
          const hue = k === 1 ? 182 : -48; // Cobalt blue + Blaugrana garnet echoes
          return (
            <AbsoluteFill
              key={`ly-feint-echo-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: gOp,
                transform: `translate(${(tx * (1 + lag)).toFixed(1)}px, ${(ty * (1 + lag)).toFixed(1)}px) rotate(${(rot * (1 + lag * 0.5)).toFixed(2)}deg) scale(${(sc * (1 + k * 0.015)).toFixed(3)})`,
              }}
            >
              {photo(
                `grayscale(1) sepia(1) saturate(5.6) hue-rotate(${hue}deg) brightness(0.8)`,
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
          filter:
            bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
          boxShadow: is3DCardWipe
            ? `inset 0 0 0 3.5px ${CROWN_GOLD}, 0 24px 60px rgba(0,0,0,0.86)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{
            backgroundColor: isAct1
              ? TWILIGHT_SLATE
              : isAct4
                ? WC_MIDNIGHT_NAVY
                : MIDNIGHT_OBSIDIAN,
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
                  ? "blur(9px) brightness(0.46) saturate(0.88) sepia(0.12)"
                  : isAct2
                    ? "blur(9px) brightness(0.5) saturate(1.32) contrast(1.08)"
                    : isAct3
                      ? "blur(9px) brightness(0.44) saturate(1.24) contrast(1.12)"
                      : "blur(9px) brightness(0.52) saturate(1.18) contrast(1.06)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle Four-Act Atmospheric Backdrop Tint */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `radial-gradient(ellipse at 50% 40%, ${CONCRETE_MIST}68 0%, ${TWILIGHT_SLATE}cc 76%)`
                : isAct2
                  ? `linear-gradient(145deg, ${SCARLET_DEEP}58 0%, ${BLAUGRANA_BLUE}52 52%, ${GOLD_DEEP}4c 100%)`
                  : isAct3
                    ? `linear-gradient(142deg, ${GARNET_DEEP}5c 0%, ${MIDNIGHT_OBSIDIAN}b4 50%, ${BLAUGRANA_BLUE}52 100%)`
                    : `radial-gradient(ellipse at 50% 22%, ${CROWN_GOLD}50 0%, ${WC_MIDNIGHT_NAVY}cc 72%)`,
              mixBlendMode: "soft-light",
              opacity: 0.62,
              pointerEvents: "none",
            }}
          />

          {/* SUBJECT-BACK RIM GLOW & CROWN HALO (NEVER WASHES OUT SKIN TONES) */}
          <AbsoluteFill
            style={{
              background: isAct4
                ? `radial-gradient(circle at 50% 42%, ${WARM_CREAM}5c 0%, ${CROWN_GOLD}64 30%, ${GOLD_DEEP}2a 56%, transparent 80%)`
                : isAct3
                  ? `radial-gradient(circle at 50% 44%, ${MOLTEN_10_GOLD}54 0%, ${BLAUGRANA_GARNET}46 32%, ${BLAUGRANA_BLUE}32 54%, transparent 78%)`
                  : isAct2
                    ? `radial-gradient(circle at 50% 44%, ${LA_ROJA_SCARLET}4e 0%, ${BLAUGRANA_BLUE}44 36%, transparent 76%)`
                    : `radial-gradient(circle at 50% 42%, ${STREETLAMP_AMBER}38 0%, ${CONCRETE_MIST}36 42%, transparent 74%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.95,
                ((isLast ? 0.72 : isAct4 ? 0.62 : isAct3 ? 0.56 : isAct2 ? 0.5 : 0.36) +
                  kick * 0.18 +
                  drop * 0.24) *
                  AURA,
              ),
              transform: `scale(${(1 + Math.sin(g * 0.055) * 0.04 + kick * 0.035 + drop * 0.065).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* BEHIND-HERO VOLUMETRIC VICTORY SPOTLIGHT RAYS & FINALE TRANSLUCENT GOLDEN CROWN */}
          {(isAct2 || isAct4) && (
            <AbsoluteFill
              style={{ mixBlendMode: "screen", pointerEvents: "none" }}
            >
              <svg width="1080" height="1920" viewBox="0 0 1080 1920">
                <defs>
                  <linearGradient
                    id={`ly-godray-${index}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={PURE_CHAMPION_WHITE}
                      stopOpacity="0.62"
                    />
                    <stop
                      offset="46%"
                      stopColor={CROWN_GOLD}
                      stopOpacity="0.3"
                    />
                    <stop
                      offset="100%"
                      stopColor={CROWN_GOLD}
                      stopOpacity="0"
                    />
                  </linearGradient>
                  <linearGradient
                    id={`ly-flood-${index}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={PLATINUM_WHITE}
                      stopOpacity="0.52"
                    />
                    <stop
                      offset="55%"
                      stopColor={BLAUGRANA_BLUE}
                      stopOpacity="0.16"
                    />
                    <stop
                      offset="100%"
                      stopColor={BLAUGRANA_BLUE}
                      stopOpacity="0"
                    />
                  </linearGradient>
                </defs>

                {/* ACT 2: SHARP STADIUM FLOODLIGHT CONES */}
                {isAct2 &&
                  [-1, 1].map((s) => {
                    const sway = Math.sin(g * 0.03 + s) * 65;
                    const x = 540 + s * 460;
                    return (
                      <polygon
                        key={`ly-flc-${s}`}
                        points={`${x - 24},-20 ${x + 24},-20 ${(x - s * 240 + sway + 160).toFixed(1)},1460 ${(x - s * 240 + sway - 160).toFixed(1)},1460`}
                        fill={`url(#ly-flood-${index})`}
                        opacity={(0.18 + kick * 0.18 + drop * 0.24) * AURA}
                      />
                    );
                  })}

                {/* ACT 4: DESCENDING WARM VOLUMETRIC VICTORY GOD-RAYS */}
                {isAct4 && (
                  <g
                    opacity={Math.min(
                      0.92,
                      ((isLast ? 0.64 : 0.46) + kick * 0.14 + drop * 0.2) *
                        AURA,
                    )}
                  >
                    {[-2, -1, 0, 1, 2].map((rIdx) => {
                      const sway = Math.sin(g * 0.02 + rIdx * 1.1) * 18;
                      const topX = 540 + rIdx * 116 + sway * 0.6;
                      const botX = 540 + rIdx * 240 + sway * 1.3;
                      const topW = rIdx === 0 ? 90 : 44;
                      const botW = rIdx === 0 ? 260 : 132;
                      return (
                        <polygon
                          key={`ly-vray-${rIdx}`}
                          points={`${(topX - topW).toFixed(1)},-20 ${(topX + topW).toFixed(1)},-20 ${(botX + botW).toFixed(1)},1740 ${(botX - botW).toFixed(1)},1740`}
                          fill={`url(#ly-godray-${index})`}
                          opacity={rIdx === 0 ? 0.58 : 0.32}
                        />
                      );
                    })}
                  </g>
                )}

                {/* FINALE CORONATION ONLY: ONE SUBTLE TRANSLUCENT GOLDEN CROWN & HALO RING BEHIND YAMAL */}
                {isLast && (
                  <g opacity={(0.52 + kick * 0.16) * (1 - loopTwilight * 0.55) * AURA}>
                    {/* Subtle Full-Circle Golden Halo Ring (2007 -> 2026) */}
                    <g
                      transform={`translate(540, 790) rotate(${(g * 0.24).toFixed(2)})`}
                      fill="none"
                    >
                      <circle
                        r={415 + kick * 10}
                        stroke={CROWN_GOLD}
                        strokeWidth={4.5}
                        strokeDasharray="320 90 140 90"
                        opacity={0.72}
                      />
                      <circle
                        r={448 + kick * 12}
                        stroke={WARM_CREAM}
                        strokeWidth={2}
                        strokeDasharray="175 135"
                        opacity={0.5}
                      />
                    </g>

                    {/* Oversized Translucent Minimalist Royal Crown Resting Softly Behind Him */}
                    <MinimalRoyalCrown
                      x={540}
                      y={655}
                      scale={2.45}
                      stroke={CROWN_GOLD}
                      strokeWidth={2.4}
                      op={0.56}
                    />
                  </g>
                )}
              </svg>
            </AbsoluteFill>
          )}

          {/* NON-CROP HERO PORTRAIT + 3D PARALLAX SLABS + ECHO GHOSTS + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 7 Surprise Shots: Subtle Dark Stacked 3D Depth Parallax Slabs */}
            {is3DCardShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`ly-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.44 - k * 0.12,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.4) contrast(1.28) saturate(1.15)")}
                </AbsoluteFill>
              ))}

            {/* Subtle Blaugrana/Gold Echo Ghost on Act 2-3 Drops */}
            {dropGhostPower > 0.14 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: dropGhostPower * 0.32,
                  transform: `translate(${(-side * (22 + dropGhostPower * 30)).toFixed(1)}px, 0px) scale(1.02)`,
                  pointerEvents: "none",
                }}
              >
                {photo(
                  isAct3
                    ? "grayscale(1) sepia(1) saturate(5.4) hue-rotate(-10deg) brightness(0.82)"
                    : "grayscale(1) sepia(1) saturate(5.4) hue-rotate(182deg) brightness(0.8)",
                )}
              </AbsoluteFill>
            )}

            {photo(grade)}

            {/* Crisp Drop Zoom-Echo */}
            {isDrop && hitAge < 7 && !isLast && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.32,
                  transform: `scale(${(1.036 + hitAge * 0.015).toFixed(3)})`,
                  transformOrigin: "50% 45%",
                }}
              >
                {photo("contrast(1.38) brightness(0.88)")}
              </AbsoluteFill>
            )}

            {/* Restrained Chromatic Edge Split strictly on impact peaks */}
            {split > 8 && !isBWAccentPop && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.36, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.8) hue-rotate(-52deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.35, split * 0.0092),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    isAct3 || isAct4
                      ? "grayscale(1) sepia(1) saturate(5.2) hue-rotate(-6deg) brightness(0.84)"
                      : "grayscale(1) sepia(1) saturate(5.8) hue-rotate(180deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Four-Act Rim Lighting + Act 1 Faint Amber Streetlamp Light Leaks */}
          <AbsoluteFill
            style={{
              background: isBWAccentPop
                ? `linear-gradient(135deg, ${(isAct3 ? MOLTEN_10_GOLD : LA_ROJA_SCARLET)}72 0%, transparent 40%, transparent 65%, ${(isAct3 ? MOLTEN_10_GOLD : LA_ROJA_SCARLET)}58 100%)`
                : isAct1
                  ? `radial-gradient(ellipse at ${(10 + Math.sin(g * 0.028) * 6).toFixed(1)}% 20%, ${STREETLAMP_AMBER}5c 0%, transparent 46%), radial-gradient(ellipse at 92% 84%, ${CONCRETE_MIST}62 0%, transparent 48%)`
                  : isAct2
                    ? `linear-gradient(136deg, ${LA_ROJA_SCARLET}4e 0%, transparent 36%, transparent 64%, ${BLAUGRANA_BLUE}52 100%)`
                    : isAct3
                      ? `linear-gradient(138deg, ${BLAUGRANA_GARNET}4c 0%, transparent 34%, transparent 62%, ${BLAUGRANA_BLUE}4e 100%), radial-gradient(ellipse at 88% 16%, ${MOLTEN_10_GOLD}48 0%, transparent 46%)`
                      : `linear-gradient(150deg, ${CROWN_GOLD}4e 0%, transparent 38%, transparent 64%, ${PURE_CHAMPION_WHITE}3a 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                (isBWAccentPop
                  ? 0.85
                  : (isAct1 ? 0.54 : 0.4) + kick * 0.2 + drop * 0.26) * AURA,
              ),
              pointerEvents: "none",
            }}
          />

          {/* Pre-Drop Touchline Step-Back Vignette (cool twilight mist in Act 1, tightens on build) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${(52 - build * 9 + drop * 5).toFixed(1)}%, rgba(10,14,23,${(0.28 + build * 0.2 - drop * 0.05).toFixed(2)}) 78%, rgba(5,7,14,0.72) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* FOREGROUND BORDER FX: ACT PARTICLES, PAPARAZZI STARBURSTS, 3D Z-SPARKS & OPTICS BASS SWELL */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. RESTRAINED OPTICS BASS SWELL REFRACTION RING ON 4TH-BEAT DROPS */}
              {swellOn && (
                <g transform="translate(540, 960)" opacity={(1 - swellT) * 0.72}>
                  <circle
                    r={220 + swellEase * 780}
                    fill="none"
                    stroke={actPrimary}
                    strokeWidth={22 * (1 - swellEase * 0.65)}
                    opacity={0.38}
                  />
                  <circle
                    r={220 + swellEase * 780}
                    fill="none"
                    stroke={PLATINUM_WHITE}
                    strokeWidth={3.5 * (1 - swellEase * 0.5)}
                    opacity={0.78}
                  />
                </g>
              )}

              {/* 2. MODE 7 SURPRISE SHOTS: GLOWING GOLD / GARNET Z-SPACE PARTICLES DRIFTING PAST LENS */}
              {is3DCardShot &&
                Array.from({ length: 24 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`ly-zp-${i}`) +
                      g * (0.0066 + random(`ly-zs-${i}`) * 0.0062)) %
                      1);
                  const persp = 1 / (0.23 + z);
                  const a = random(`ly-za-${i}`) * Math.PI * 2 + g * 0.0032;
                  const rad = (205 + random(`ly-zr-${i}`) * 270) * persp;
                  const r = (1.8 + random(`ly-zw-${i}`) * 2.3) * persp;
                  const op = Math.min(
                    0.94,
                    Math.sin((1 - z) * Math.PI) * 0.9 * AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 4 === 0
                      ? PURE_CHAMPION_WHITE
                      : i % 3 === 0
                        ? BLAUGRANA_GARNET
                        : CROWN_GOLD;
                  return (
                    <g key={`ly-z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.7).toFixed(1)}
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

              {/* 3. ACT 2 STADIUM & ACT 3 AWARD-NIGHT PAPARAZZI FLASH STARBURSTS ON OUTER FLANKS */}
              {cornerFlashes.map((fl, i) => (
                <DiamondStarFlare
                  key={`ly-cfl-${i}`}
                  x={fl.x}
                  y={fl.y}
                  r={fl.r}
                  op={fl.op}
                  color={fl.color}
                />
              ))}

              {/* 4. ACT-SPECIFIC BORDER ATMOSPHERE PARTICLES (AMBER DUST / SPARKS / DIAMONDS / CONFETTI) */}
              {borderParticles.map((pt, i) => {
                if (isAct4) {
                  // Championship Golden Confetti Flakes & Soft Stardust drifting down edges
                  if (i % 2 === 0) {
                    const cw = pt.size * 2.4;
                    const ch = pt.size * 1.15;
                    return (
                      <rect
                        key={`ly-pt-${i}`}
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
                  return (
                    <g key={`ly-pt-${i}`} opacity={0.82}>
                      <circle
                        cx={pt.x.toFixed(1)}
                        cy={pt.y.toFixed(1)}
                        r={(pt.size * 2.3).toFixed(1)}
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
                }

                if (isAct3 && i % 2 === 0) {
                  // Metallic Gold Diamond / 4-Point Glints near borders
                  const sx0 = pt.size * 1.3;
                  const sy0 = pt.size * 2.2;
                  return (
                    <polygon
                      key={`ly-pt-${i}`}
                      points={`0,${(-sy0).toFixed(1)} ${sx0.toFixed(1)},0 0,${sy0.toFixed(1)} ${(-sx0).toFixed(1)},0`}
                      fill={pt.col}
                      transform={`translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)}) rotate(${pt.spin.toFixed(1)})`}
                      opacity={0.84}
                    />
                  );
                }

                if (isAct1) {
                  // Soft Drifting Warm Amber Streetlamp Dust Motes
                  return (
                    <g key={`ly-pt-${i}`} opacity={0.74}>
                      <circle
                        cx={pt.x.toFixed(1)}
                        cy={pt.y.toFixed(1)}
                        r={(pt.size * 2.4).toFixed(1)}
                        fill={pt.col}
                        opacity={0.24}
                      />
                      <circle
                        cx={pt.x.toFixed(1)}
                        cy={pt.y.toFixed(1)}
                        r={pt.size.toFixed(1)}
                        fill={pt.col}
                      />
                    </g>
                  );
                }

                // Act 2: High-Speed Scarlet & Cobalt Sparks
                return (
                  <line
                    key={`ly-pt-${i}`}
                    x1={pt.x.toFixed(1)}
                    y1={pt.y.toFixed(1)}
                    x2={pt.x.toFixed(1)}
                    y2={(pt.y + pt.tail).toFixed(1)}
                    stroke={pt.col}
                    strokeWidth={pt.size}
                    strokeLinecap="round"
                    opacity={0.84}
                  />
                );
              })}
            </svg>
          </AbsoluteFill>

          {/* Sleek Slanted Stadium Anamorphic Lens Streak on Key Drop Frames */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: -120,
                right: -120,
                top: isLast ? 830 : 905 + Math.sin(g * 0.08) * 12,
                height: 50,
                background: isAct2
                  ? `linear-gradient(180deg, transparent 0%, ${BLAUGRANA_BLUE}66 24%, ${LA_ROJA_SCARLET}cc 42%, ${PLATINUM_WHITE} 50%, ${CROWN_GOLD}cc 58%, ${BLAUGRANA_BLUE}66 76%, transparent 100%)`
                  : isAct3
                    ? `linear-gradient(180deg, transparent 0%, ${BLAUGRANA_GARNET}62 24%, ${MOLTEN_10_GOLD}dd 43%, ${PLATINUM_WHITE} 50%, ${MOLTEN_10_GOLD}dd 57%, ${BLAUGRANA_BLUE}62 76%, transparent 100%)`
                    : `linear-gradient(180deg, transparent 0%, ${CROWN_GOLD}58 26%, ${WARM_CREAM}dd 44%, ${PURE_CHAMPION_WHITE} 50%, ${WARM_CREAM}dd 56%, ${CROWN_GOLD}58 74%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `rotate(${(side * -5).toFixed(1)}deg) scaleY(${(0.3 + drop * 0.8 + impactVib * 0.52 + (isLast ? 0.22 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Glossy Editorial Diagonal Sheen sweeping across Acts 2-4 & 3D Shots */}
          {(isAct2 || isAct3 || isAct4 || is3DCardShot) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 40%, ${actPrimary}42 48%, ${PLATINUM_WHITE}5c 50%, ${actSecondary}34 53%, transparent 62%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.52 : 0.36) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Crisp Brief Exposure Pop on Major Drops (platinum-gold, zero prolonged strobe spam) */}
          <AbsoluteFill
            style={{
              background: isAct2 ? PLATINUM_WHITE : WARM_CREAM,
              mixBlendMode: "overlay",
              opacity: isBWAccentPop
                ? 0.36
                : !isLast && isDrop && hitAge < 2.2
                  ? 0.42 * (1 - hitAge / 2.2)
                  : kick * 0.045,
              pointerEvents: "none",
            }}
          />

          {/* Subtle Editorial Hairline Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `2px solid ${isDrop ? PLATINUM_WHITE : actPrimary}`,
              opacity: 0.26 + kick * 0.18 + drop * 0.3,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />

          {/* Seamless Finale Loop Transition: cools & dims outer corners into Rocafonda twilight slate */}
          {loopTwilight > 0.01 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 45%, rgba(10,14,23,0.18) 28%, ${CONCRETE_MIST}88 72%, ${TWILIGHT_SLATE} 100%)`,
                opacity: loopTwilight * 0.78,
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          MINIMAL SAFE-ZONE WATERMARK (TINY GOLDEN CROWN/STAR EMBLEM) + PROGRESS BAR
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
            backgroundColor: "rgba(5, 7, 14, 0.88)",
            borderLeft: `5px solid ${isAct2 ? LA_ROJA_SCARLET : CROWN_GOLD}`,
            borderRight: `3px solid ${isAct3 || isAct2 ? BLAUGRANA_BLUE : PURE_CHAMPION_WHITE}`,
            transform: `scale(${(1 + kick * 0.02 + drop * 0.036).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Tiny Minimalist Golden Crown & Star Vector Emblem */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            <polygon
              points="4,17.5 2.5,8.5 8.5,12.5 12,5 15.5,12.5 21.5,8.5 20,17.5"
              fill={CROWN_GOLD}
              stroke={PURE_CHAMPION_WHITE}
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <line
              x1="4.5"
              y1="20"
              x2="19.5"
              y2="20"
              stroke={CROWN_GOLD}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="12" cy="3.2" r="1.4" fill={PURE_CHAMPION_WHITE} />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: PURE_CHAMPION_WHITE,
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
          UNCLIPPED LAMINE YAMAL SIGNATURE TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: TRIVELA OUTSIDE-FOOT SWERVE WIPE — GARNET, COBALT & GOLD S-BEND RIBBON */}
            {incType === 0 && (
              <g opacity={1 - easeIn(t) * 0.36}>
                <polygon
                  points={trivelaRibbonPoly(trivTail, trivHead, 225, side)}
                  fill={BLAUGRANA_BLUE}
                  opacity={0.36}
                />
                <polygon
                  points={trivelaRibbonPoly(trivTail, trivHead, 140, side)}
                  fill={BLAUGRANA_GARNET}
                  opacity={0.74}
                />
                <polygon
                  points={trivelaRibbonPoly(trivTail, trivHead, 74, side)}
                  fill={MOLTEN_10_GOLD}
                  opacity={0.94}
                />
                <polygon
                  points={trivelaRibbonPoly(trivTail, trivHead, 20, side)}
                  fill={PURE_CHAMPION_WHITE}
                />
                {/* Fine Gold Sparks Shed Along Outside-Foot Trajectory */}
                {Array.from({ length: 20 }, (_, k) => {
                  const born = random(`triv-b-${index}-${k}`) * 0.6;
                  const life = t - born;
                  if (life < 0 || life > 0.44) return null;
                  const o = trivelaSwervePt(
                    easeOut(clamp01(born * 1.2)),
                    side,
                  );
                  const a = random(`triv-a-${index}-${k}`) * Math.PI * 2;
                  const dist =
                    20 + life * (170 + random(`triv-s-${index}-${k}`) * 210);
                  const rad = (2.0 + (k % 4) * 1.4) * (1 - life / 0.44);
                  return (
                    <circle
                      key={`triv-sp-${k}`}
                      cx={(o.x + Math.cos(a) * dist).toFixed(1)}
                      cy={(o.y + Math.sin(a) * dist).toFixed(1)}
                      r={rad.toFixed(1)}
                      fill={
                        k % 3 === 0
                          ? PURE_CHAMPION_WHITE
                          : k % 2 === 0
                            ? MOLTEN_10_GOLD
                            : BLAUGRANA_GARNET
                      }
                      opacity={1 - life / 0.44}
                    />
                  );
                })}
              </g>
            )}

            {/* MODE 1: MUNICH TOP-BINS 3D CURLER ARC — 3D BALL + SLIPSTREAM + TOP-LEFT NET RIPPLE */}
            {incType === 1 && (
              <g>
                {/* Upper-Corner Goal-Net Geometric Ripple Shockwave upon Top-Bins Impact! */}
                {munichRevealR > 5 && (
                  <g fill="none" opacity={1 - easeIn(munichImpactP) * 0.48}>
                    {/* Subtle Corner Goal-Net Diamond Mesh Flash */}
                    {munichImpactP < 0.65 && (
                      <g
                        stroke={PURE_CHAMPION_WHITE}
                        strokeWidth={2}
                        opacity={0.55 * (1 - munichImpactP / 0.65)}
                      >
                        {[0, 1, 2, 3, 4].map((m) => (
                          <g key={`net-${m}`}>
                            <line
                              x1={20 + m * 88}
                              y1={40}
                              x2={20 + m * 88 + 180}
                              y2={560}
                            />
                            <line
                              x1={20}
                              y1={120 + m * 88}
                              x2={520}
                              y2={40 + m * 88}
                            />
                          </g>
                        ))}
                      </g>
                    )}

                    <circle
                      cx={185}
                      cy={310}
                      r={munichRevealR}
                      stroke={LA_ROJA_SCARLET}
                      strokeWidth={44 * (1 - munichImpactP * 0.5)}
                      opacity={0.46}
                    />
                    <circle
                      cx={185}
                      cy={310}
                      r={munichRevealR}
                      stroke={CROWN_GOLD}
                      strokeWidth={14 * (1 - munichImpactP * 0.4)}
                    />
                    <circle
                      cx={185}
                      cy={310}
                      r={munichRevealR}
                      stroke={PURE_CHAMPION_WHITE}
                      strokeWidth={4}
                    />
                  </g>
                )}

                {/* Silky Crimson-Gold Slipstream Wake Trailing Behind Left-Footed Curler */}
                {t < 0.84 && (
                  <g
                    fill="none"
                    strokeLinecap="round"
                    opacity={clamp01((0.84 - t) / 0.34)}
                  >
                    {(() => {
                      const wakePts = Array.from({ length: 16 }, (_, k) => {
                        const qt = clamp01(t - k * 0.024);
                        const qp = easeOut(clamp01(qt / 0.78));
                        const wp = munichCurlPt(qp);
                        return `${wp.x.toFixed(1)},${wp.y.toFixed(1)}`;
                      }).join(" ");
                      return (
                        <>
                          <polyline
                            points={wakePts}
                            stroke={LA_ROJA_SCARLET}
                            strokeWidth={34}
                            opacity={0.44}
                          />
                          <polyline
                            points={wakePts}
                            stroke={CROWN_GOLD}
                            strokeWidth={14}
                            opacity={0.88}
                          />
                          <polyline
                            points={wakePts}
                            stroke={PURE_CHAMPION_WHITE}
                            strokeWidth={4}
                          />
                        </>
                      );
                    })()}
                  </g>
                )}

                {/* 3D Rotating Match Football */}
                {t < 0.84 && (
                  <MatchBall3D
                    id={`${index}`}
                    x={munichBallPos.x}
                    y={munichBallPos.y}
                    r={munichBallR}
                    rot={-frame * 36}
                    op={t < 0.56 ? 1 : clamp01((0.84 - t) / 0.28)}
                  />
                )}
              </g>
            )}

            {/* MODE 2: "304" THREE-BEAT EDITORIAL SPLIT-SNAP — THIN GLOWING GOLD HAIRLINE SEAMS */}
            {incType === 2 && (
              <g opacity={bell * 1.05}>
                {[360, 720].map((seamX, k) => (
                  <g key={`304-seam-${k}`}>
                    <line
                      x1={(seamX - panelSlant * 0.5).toFixed(1)}
                      y1={-20}
                      x2={(seamX + panelSlant * 0.5).toFixed(1)}
                      y2={1940}
                      stroke={CROWN_GOLD}
                      strokeWidth={14}
                      opacity={0.42}
                    />
                    <line
                      x1={(seamX - panelSlant * 0.5).toFixed(1)}
                      y1={-20}
                      x2={(seamX + panelSlant * 0.5).toFixed(1)}
                      y2={1940}
                      stroke={PURE_CHAMPION_WHITE}
                      strokeWidth={3.2}
                    />
                  </g>
                ))}
              </g>
            )}

            {/* MODE 3: BLAUGRANA STAR-BRACKET PRISM GLINT — DIAGONAL 4-PT STARS + HORIZONTAL LIGHT GLINT */}
            {incType === 3 && (
              <g>
                {/* Simultaneous Metallic Blue, Garnet & White 4-Point Diamond Star Flares along Diagonal */}
                {[
                  { x: 250, y: 1240, col: BLAUGRANA_BLUE, r: 130 },
                  { x: 540, y: 960, col: PLATINUM_WHITE, r: 165 },
                  { x: 830, y: 680, col: BLAUGRANA_GARNET, r: 130 },
                ].map((st, k) => (
                  <DiamondStarFlare
                    key={`sb-star-${k}`}
                    x={st.x}
                    y={st.y}
                    r={st.r * (0.45 + bell * 0.9)}
                    op={bell * 1.1}
                    color={st.col}
                    rot={t * 36 * (k % 2 === 0 ? 1 : -1)}
                  />
                ))}

                {/* Crisp Sweeping Horizontal Light Glint Seams */}
                {[glintInsetV, 100 - glintInsetV].map((pct, k) => {
                  const y = (pct / 100) * 1920;
                  return (
                    <g key={`sb-line-${k}`} opacity={bell}>
                      <line
                        x1={0}
                        y1={y.toFixed(1)}
                        x2={1080}
                        y2={y.toFixed(1)}
                        stroke={k === 0 ? BLAUGRANA_BLUE : BLAUGRANA_GARNET}
                        strokeWidth={24}
                        opacity={0.5}
                      />
                      <line
                        x1={0}
                        y1={y.toFixed(1)}
                        x2={1080}
                        y2={y.toFixed(1)}
                        stroke={PLATINUM_WHITE}
                        strokeWidth={4.5}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* MODE 4: CROWN-DROP ROYAL CURTAIN — MINIMALIST GOLDEN CROWN DROPS + CURTAIN PARTING */}
            {incType === 4 && (
              <g>
                {/* Dropping Minimalist Golden Crown Outline */}
                {t < 0.72 && (
                  <MinimalRoyalCrown
                    x={540}
                    y={
                      t < crownDropT
                        ? 210 + crownDropP * 750
                        : 960 + (t - crownDropT) * 120
                    }
                    scale={1.45 + (t >= crownDropT ? (t - crownDropT) * 0.45 : 0)}
                    stroke={MOLTEN_10_GOLD}
                    strokeWidth={4.5}
                    op={
                      t < crownDropT
                        ? 0.95
                        : clamp01(1 - (t - crownDropT) / 0.46)
                    }
                  />
                )}

                {/* Center-Out Parting Royal Gold Stage Curtain Seams */}
                {t >= crownDropT && (
                  <g opacity={1 - curtainOpenP * 0.65}>
                    {[curtainInsetPct, 100 - curtainInsetPct].map((pct, k) => {
                      const x = (pct / 100) * 1080;
                      return (
                        <g key={`cr-curt-${k}`}>
                          <line
                            x1={x.toFixed(1)}
                            y1={0}
                            x2={x.toFixed(1)}
                            y2={1920}
                            stroke={CROWN_GOLD}
                            strokeWidth={24}
                            opacity={0.46}
                          />
                          <line
                            x1={x.toFixed(1)}
                            y1={0}
                            x2={x.toFixed(1)}
                            y2={1920}
                            stroke={PURE_CHAMPION_WHITE}
                            strokeWidth={4.5}
                          />
                        </g>
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* MODE 5: DOUBLE-FEINT SHOULDER DROP — CRISP SPEED-SNAP RIBBON */}
            {incType === 5 && t >= feintBaitT && (
              <g fill="none" strokeLinecap="round" opacity={bell * 0.95}>
                <path
                  d={
                    side > 0
                      ? "M 1180 1120 Q 540 820 -120 960"
                      : "M -100 1120 Q 540 820 1200 960"
                  }
                  stroke={BLAUGRANA_BLUE}
                  strokeWidth={26}
                  opacity={0.56}
                  strokeDasharray="600 1800"
                  strokeDashoffset={1800 - feintSnapP * 2400}
                />
                <path
                  d={
                    side > 0
                      ? "M 1180 1180 Q 540 880 -120 1020"
                      : "M -100 1180 Q 540 880 1200 1020"
                  }
                  stroke={CROWN_GOLD}
                  strokeWidth={11}
                  strokeDasharray="500 1800"
                  strokeDashoffset={1840 - feintSnapP * 2400}
                />
              </g>
            )}

            {/* MODE 6: BLONDE-SWITCH ERA-BRIDGE FLASH — WARM PLATINUM-GOLD DIAGONAL CHROMATIC SWEEP */}
            {incType === 6 && (
              <g opacity={bell * 1.1}>
                {(() => {
                  const xTop =
                    side > 0
                      ? blondeFront + blondeSlope
                      : 1080 - blondeFront - blondeSlope;
                  const xBot = side > 0 ? blondeFront : 1080 - blondeFront;
                  return (
                    <>
                      <polygon
                        points={`${(xTop - 190).toFixed(1)},-40 ${(xTop + 190).toFixed(1)},-40 ${(xBot + 190).toFixed(1)},1960 ${(xBot - 190).toFixed(1)},1960`}
                        fill={BLAUGRANA_BLUE}
                        opacity={0.28}
                      />
                      <polygon
                        points={`${(xTop - 105).toFixed(1)},-40 ${(xTop + 105).toFixed(1)},-40 ${(xBot + 105).toFixed(1)},1960 ${(xBot - 105).toFixed(1)},1960`}
                        fill={MOLTEN_10_GOLD}
                        opacity={0.58}
                      />
                      <polygon
                        points={`${(xTop - 32).toFixed(1)},-40 ${(xTop + 32).toFixed(1)},-40 ${(xBot + 32).toFixed(1)},1960 ${(xBot - 32).toFixed(1)},1960`}
                        fill={PLATINUM_WHITE}
                        opacity={0.9}
                      />
                    </>
                  );
                })()}
              </g>
            )}

            {/* MODE 8: FINALE 2007->2026 EXPANDING GOLDEN CIRCULAR PORTAL */}
            {incType === 8 && (
              <g fill="none" opacity={bell * 1.15}>
                <circle
                  cx={540}
                  cy={960}
                  r={portalR}
                  stroke={GOLD_DEEP}
                  strokeWidth={56 * (1 - t * 0.45)}
                  opacity={0.46}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={portalR}
                  stroke={CROWN_GOLD}
                  strokeWidth={18 * (1 - t * 0.35)}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={portalR * 0.88}
                  stroke={WARM_CREAM}
                  strokeWidth={5}
                  strokeDasharray="190 95"
                />
                <circle
                  cx={540}
                  cy={960}
                  r={portalR}
                  stroke={PURE_CHAMPION_WHITE}
                  strokeWidth={4.5}
                />
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP BRIEF PLATINUM-GOLD BLOOM ON ERA-BRIDGE, MUNICH HIT, STAR-BRACKET & FINALE PORTAL */}
      {!isFirst &&
        ((incType === 1 && frame >= 5 && frame < 8) ||
          (incType === 3 && frame >= 2 && frame < 6) ||
          (incType === 6 && frame >= 2 && frame < 7) ||
          (incType === 8 && frame >= 2 && frame < 7)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 6 || incType === 3 ? PLATINUM_WHITE : WARM_CREAM,
              mixBlendMode: "screen",
              opacity:
                0.38 *
                (1 -
                  clamp01(
                    (frame - (incType === 1 ? 5 : 2)) / 4.2,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const LamineYamal304Crown: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={MIDNIGHT_OBSIDIAN}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);