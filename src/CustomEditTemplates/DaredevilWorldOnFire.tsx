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
// TUNE THESE TO YOUR DARK PHONK / INDUSTRIAL TRAP-PHONK TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat detonates a heavy sensory/boxing drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // disciplined jab & heavy body-shot recoil (0.75 calmer, 1.25 brutal)
const AURA = 1.18; // fiery World-On-Fire glow, sonar bursts & particle intensity
const SURPRISE_EVERY = 4; // triggers a 3D Sensory Orbit & Shadow-Depth Lift shot

// ============================================================================
// DAREDEVIL "WORLD ON FIRE" FOUR-ACT PALETTE
// Noir Rain & Sodium -> Cathedral Ruby & Candle -> Born Again Crimson -> 2026 Black DD
// ============================================================================
const NOIR_OBSIDIAN = "#050406";
const ALLEY_CHARCOAL = "#0D0B10";
const SODIUM_AMBER = "#D97706";
const FLUORESCENT_WARM = "#F5B952";
const BLOOD_CRIMSON = "#B91C1C";

const CATHEDRAL_RUBY = "#991B1B";
const RUBY_DEEP = "#45080D";
const CANDLE_GOLD = "#F59E0B";
const STAINED_VIOLET = "#6D28D9";
const BONE_WHITE = "#F4F1EE";

const VINTAGE_YELLOW = "#EAB308";
const DAREDEVIL_CRIMSON = "#E6192E";
const GALLERY_BLOOD = "#880E1B";
const CONCRETE_SLATE = "#94A3B8";

const REBELLION_BLACK = "#030305";
const RAZOR_CRIMSON = "#FF1F38";
const COURTROOM_WHITE = "#E2E8F0";
const PURE_WHITE = "#FFFFFF";

// ~1/3 second active overlap so shots scan, shatter, flicker, and whip-pull together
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
 * Resolves which of Matt Murdock's 4 narrative acts a shot belongs to:
 * 1: Black Mask, Rain & Fluorescent Hallways (Netflix S1-S2 Roots)
 * 2: Broken Faith, Rope Wraps & Unyielding Grit (Netflix S3)
 * 3: Yellow Flashback & Born Again Blood-Art Reckoning (2022-2025)
 * 4: Black Tactical "DD" Rebellion & Public Reckoning (Born Again S2 - 2026)
 */
const actAt = (i: number, total: number): 1 | 2 | 3 | 4 => {
  if (total <= 1 || i === total - 1) return 4;
  const p = i / (total - 1);
  if (p < 0.25) return 1;
  if (p < 0.52) return 2;
  if (p < 0.78) return 3;
  return 4;
};

// 8 Brand-New Daredevil-Exclusive Transitions:
// 0: Acoustic Radar Point-Cloud Scan (pitch-black pause -> fiery sonar wave & stipple dot-rings)
// 1: Raindrop Freeze-Shatter Drop (suspended rain + acoustic edge bars -> rushing curtain & puddle ripples)
// 2: Twin Red-Glasses Lens Aperture (Lawyer <-> Devil dual round crimson lenses expanding outward)
// 3: Stained-Glass Cathedral Mosaic Shatter (rose-window fracture lines -> tumbling crystalline shards)
// 4: Twin Billy-Club Ricochet & Taut-Wire Whip (3D bouncing batons + taut grappling cable bowstring snap)
// 5: Blindfold Fabric Peel & Tactile Braille Reveal (dark linen peel + glowing Braille dot-matrix seam)
// 6: Fluorescent Hallway Power-Blackout Cut (2 realistic sodium flickers -> 1-frame crimson silhouette -> slam on)
// 7: 3D Sensory Orbit & Shadow-Depth Lift (3D flip + staggered crimson wireframe slabs + Z-rain/embers)
const SKILL_ORDER = [0, 1, 2, 4, 3, 5, 6];

const isSurprise3D = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const transitionAt = (i: number, total: number): number => {
  if (i <= 0) return -1;
  // Final monument arrives via blazing Acoustic Radar Scan + glowing stained-glass burst
  if (total > 2 && i === total - 1) return 0;
  // Every 4th cut launches a 3D Sensory Orbit & Shadow-Depth Lift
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
// GEOMETRY HELPERS: RED GLASSES LENSES, CATHEDRAL ROSE WINDOW, 3D BILLY CLUBS, ECG
// ============================================================================

/**
 * SVG circle subpath helper for dual expanding round lawyer-glasses lens masks (Mode 2).
 */
const circlePath = (cx: number, cy: number, r: number): string =>
  `M ${(cx - r).toFixed(1)} ${cy.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 1 1 ${(cx + r).toFixed(1)} ${cy.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 1 1 ${(cx - r).toFixed(1)} ${cy.toFixed(1)} Z`;

/**
 * Builds Gothic Rose-Window radial stained-glass fracture shards for Mode 3 (Cathedral Shatter).
 * Returns clip-path revealing incoming shot as shards blow outward, plus shard metadata for tumbling FX.
 */
const buildRoseWindowShatter = (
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
    col: string;
    op: number;
  }>;
} => {
  const sectors = 12;
  const rings = [0, 290, 620, 1280];
  const clipParts: string[] = [];
  const shards: Array<{
    pts: string;
    cx: number;
    cy: number;
    dx: number;
    dy: number;
    rot: number;
    col: string;
    op: number;
  }> = [];

  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    const r0 = rings[rIdx];
    const r1 = rings[rIdx + 1];
    for (let s = 0; s < sectors; s++) {
      const a0 = (s / sectors) * Math.PI * 2 + index * 0.25;
      const a1 = ((s + 1) / sectors) * Math.PI * 2 + index * 0.25;
      const midA = (a0 + a1) / 2;
      const midR = (r0 + r1) / 2;
      const cx = 540 + Math.cos(midA) * midR;
      const cy = 920 + Math.sin(midA) * midR;

      const delay =
        rIdx * 0.14 + random(`dd-rw-${index}-${rIdx}-${s}`) * 0.16;
      const localP = clamp01((shatterP - delay) / 0.56);

      const p1x = 540 + Math.cos(a0) * r0;
      const p1y = 920 + Math.sin(a0) * r0;
      const p2x = 540 + Math.cos(a0) * r1;
      const p2y = 920 + Math.sin(a0) * r1;
      const p3x = 540 + Math.cos(a1) * r1;
      const p3y = 920 + Math.sin(a1) * r1;
      const p4x = 540 + Math.cos(a1) * r0;
      const p4y = 920 + Math.sin(a1) * r0;

      if (localP > 0.01) {
        const scale = easeOut(localP) * 1.04;
        const mPt = (px: number, py: number) =>
          `${(cx + (px - cx) * scale).toFixed(1)} ${(cy + (py - cy) * scale).toFixed(1)}`;
        clipParts.push(
          `M${mPt(p1x, p1y)} L${mPt(p2x, p2y)} L${mPt(p3x, p3y)} L${mPt(p4x, p4y)} Z`,
        );
      }

      // Tumbling stained-glass sliver flying outward toward camera lens
      if (shatterP > 0.02 && localP < 0.96) {
        const fly = easeIn(localP);
        const speed = 260 + random(`dd-rs-${index}-${rIdx}-${s}`) * 460;
        const col =
          (s + rIdx) % 3 === 0
            ? CATHEDRAL_RUBY
            : (s + rIdx) % 3 === 1
              ? CANDLE_GOLD
              : STAINED_VIOLET;
        const sPts = `${(p1x - cx).toFixed(1)},${(p1y - cy).toFixed(1)} ${(p2x - cx).toFixed(1)},${(p2y - cy).toFixed(1)} ${(p3x - cx).toFixed(1)},${(p3y - cy).toFixed(1)} ${(p4x - cx).toFixed(1)},${(p4y - cy).toFixed(1)}`;
        shards.push({
          pts: sPts,
          cx,
          cy,
          dx: Math.cos(midA) * fly * speed,
          dy: Math.sin(midA) * fly * speed,
          rot: fly * (s % 2 === 0 ? 1 : -1) * 75,
          col,
          op: clamp01(1 - localP * 0.95) * 0.68,
        });
      }
    }
  }

  return { clipD: clipParts.join(" "), shards };
};

/**
 * Custom 3D-shaded Daredevil crimson Billy Club baton with machined chrome endcaps & grip tape (Mode 4).
 */
const BillyClub3D: React.FC<{
  id: string;
  x: number;
  y: number;
  rot: number;
  scale?: number;
  op?: number;
}> = ({ id, x, y, rot, scale = 1, op = 1 }) => {
  if (op <= 0.02) return null;
  return (
    <g
      transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${scale.toFixed(3)})`}
      opacity={op}
    >
      <defs>
        <linearGradient id={`bc-body-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF5266" />
          <stop offset="35%" stopColor={DAREDEVIL_CRIMSON} />
          <stop offset="80%" stopColor="#5C060E" />
          <stop offset="100%" stopColor="#1A0204" />
        </linearGradient>
        <linearGradient id={`bc-metal-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={PURE_WHITE} />
          <stop offset="48%" stopColor={COURTROOM_WHITE} />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>

      {/* Motion Kinetic Glow Aura */}
      <rect
        x="-126"
        y="-24"
        width="252"
        height="48"
        rx="24"
        fill={RAZOR_CRIMSON}
        opacity={0.26}
      />
      {/* Main Shaded Crimson Baton Cylinder */}
      <rect
        x="-110"
        y="-14"
        width="220"
        height="28"
        rx="10"
        fill={`url(#bc-body-${id})`}
        stroke="#2B0408"
        strokeWidth="1.8"
      />
      {/* Machined Brushed-Steel Coupling Endcaps */}
      <rect
        x="-114"
        y="-15"
        width="26"
        height="30"
        rx="5"
        fill={`url(#bc-metal-${id})`}
      />
      <rect
        x="88"
        y="-15"
        width="26"
        height="30"
        rx="5"
        fill={`url(#bc-metal-${id})`}
      />
      {/* Tactical Grip Wrapping Grooves */}
      {[-52, -34, -16, 2, 20, 38].map((gx) => (
        <rect
          key={gx}
          x={gx}
          y="-13"
          width="8"
          height="26"
          fill="#140305"
          opacity="0.58"
        />
      ))}
      {/* Specular Highlight Ridge */}
      <line
        x1="-84"
        y1="-7"
        x2="84"
        y2="-7"
        stroke={PURE_WHITE}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.72"
      />
    </g>
  );
};

/**
 * Generates the live bottom-margin crimson Heartbeat ECG waveform polyline.
 * - Calm rhythmic QRS pulses on normal beats
 * - Violent tall glowing spike on heavy drops
 * - Stretches tight & flatlines during pre-drop "holding breath" tension frames (`build`)
 */
const buildEcgWaveform = (
  g: number,
  beatPeriod: number,
  kick: number,
  drop: number,
  build: number,
  isLast: boolean,
): string => {
  const width = 980;
  const baselineY = 26;
  const pts: string[] = [];
  const steps = 110;
  // Scroll speed aligns QRS spikes visually across the bottom bar
  const scroll = g * 7.5;
  const cyclePx = Math.max(110, Math.min(240, beatPeriod * 11));
  const ampScale = isLast
    ? 0.55 + kick * 0.4
    : (1 - build * 0.88) * (0.65 + kick * 0.45 + drop * 0.95);

  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const phase = (((x + scroll) % cyclePx) + cyclePx) % cyclePx;
    const u = phase / cyclePx;

    let dy = 0;
    if (u > 0.36 && u < 0.44) {
      // P-wave subtle atrial bump
      dy = -Math.sin(((u - 0.36) / 0.08) * Math.PI) * 3.5;
    } else if (u >= 0.46 && u < 0.49) {
      // Q-wave dip
      dy = Math.sin(((u - 0.46) / 0.03) * Math.PI) * 4.5;
    } else if (u >= 0.49 && u < 0.54) {
      // R-wave razor heartbeat peak!
      dy = -Math.sin(((u - 0.49) / 0.05) * Math.PI) * (17 + drop * 11);
    } else if (u >= 0.54 && u < 0.58) {
      // S-wave sharp rebound trough
      dy = Math.sin(((u - 0.54) / 0.04) * Math.PI) * (7.5 + drop * 4);
    } else if (u >= 0.64 && u < 0.76) {
      // T-wave recovery swell
      dy = -Math.sin(((u - 0.64) / 0.12) * Math.PI) * 4.2;
    }

    // Taper smoothly to flat baseline near left/right edges
    const edgeFade = Math.min(1, i / 10, (steps - i) / 10);
    const y = baselineY + dy * ampScale * edgeFade;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  return pts.join(" ");
};

/**
 * Minimalist Interlocking Twin-D ("DD") Geometric Emblem for the top-left watermark
 * and subtle finale embossed double-D aura behind Matt.
 */
const DoubleDEmblem: React.FC<{
  stroke: string;
  fill?: string;
  strokeWidth?: number;
}> = ({ stroke, fill = "none", strokeWidth = 2.4 }) => (
  <g
    fill={fill}
    stroke={stroke}
    strokeWidth={strokeWidth}
    strokeLinejoin="miter"
    strokeLinecap="square"
  >
    {/* Left Angular D */}
    <path d="M 3 4 L 11 4 C 16.5 4 19 7.5 19 12 C 19 16.5 16.5 20 11 20 L 3 20 Z" />
    {/* Right Interlocking Angular D */}
    <path d="M 9.5 6.5 L 16.5 6.5 C 21.5 6.5 24 9.5 24 13.5 C 24 17.5 21.5 20.5 16.5 20.5 L 9.5 20.5 Z" />
  </g>
);

// ============================================================================
// MAIN DAREDEVIL "WORLD ON FIRE" SCENE (60FPS PARTICLE-RICH, NON-CROP CONTAIN)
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
  const brandName = brand.name || "DAREDEVIL // DD";

  // ==========================================================================
  // 00. FOUR-ACT SUIT & ATMOSPHERE PROGRESSION
  //     Act 1: Black Mask & Rain -> Act 2: Broken Faith S3 ->
  //     Act 3: Yellow Flashback & Born Again Blood-Art -> Act 4: 2026 Black DD Rebellion
  // ==========================================================================
  const act = actAt(index, total);
  const isAct1 = act === 1;
  const isAct2 = act === 2;
  const isAct3 = act === 3;
  const isAct4 = act === 4;

  // First cut of Act 3 briefly flashes vintage Yellow-Helmet & Crimson throwback warmth
  const isYellowThrowback =
    isAct3 && index > 0 && actAt(index - 1, total) === 2;

  const actPrimary = isAct1
    ? SODIUM_AMBER
    : isAct2
      ? CATHEDRAL_RUBY
      : isYellowThrowback
        ? VINTAGE_YELLOW
        : isAct3
          ? DAREDEVIL_CRIMSON
          : RAZOR_CRIMSON;

  const actSecondary = isAct1
    ? BLOOD_CRIMSON
    : isAct2
      ? CANDLE_GOLD
      : isYellowThrowback
        ? DAREDEVIL_CRIMSON
        : isAct3
          ? CONCRETE_SLATE
          : COURTROOM_WHITE;

  const accent = brand.color || (isAct4 ? RAZOR_CRIMSON : DAREDEVIL_CRIMSON);

  // ==========================================================================
  // 01. ACOUSTIC HEARTBEAT BEAT ENGINE & "HOLDING BREATH" PRE-DROP TENSION
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const approxBeatPeriod = Array.isArray(beatFrames)
    ? 16
    : Math.max(8, Number(beatFrames) || 15);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 2.9), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  // Finale settles into one deep resonant pulse rather than frantic spikes
  const drop = isDrop ? Math.exp(-hitAge / 6.8) * (isLast ? 0.45 : 1) : 0;

  // 7-frame pre-drop "Holding Breath & Listening" tension (freezes rain, draws sonar inward, flattens ECG!)
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. EIGHT BRAND-NEW DAREDEVIL SIGNATURE TRANSITIONS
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

  // Selective 3D Sensory Orbit & Shadow-Depth Lift every 4th cut
  const is3DSensoryShot = isSurprise3D(index, total);

  // Dual-Tempo Velocity Ramps ("Silent Listening -> Exploding Strike")
  const isListeningHold = isLast || isAct1 || (!isAct3 && index % 3 === 1);

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Acoustic Radar Point-Cloud Scan (pitch-black pause t<0.24 -> fiery sonar sweep!)
  const sonarFireT = 0.24;
  const sonarSweepP = clamp01((t - sonarFireT) / (1 - sonarFireT));
  const sonarRevealR = t < sonarFireT ? 0 : easeOut(sonarSweepP) * 1760;

  // Mode 1: Raindrop Freeze-Shatter Drop (suspends rain t<0.30 -> vertical rain curtain & puddle ripples!)
  const rainShatterT = 0.3;
  const rainDropP = easeOut(clamp01((t - rainShatterT) / (1 - rainShatterT)));

  // Mode 2: Twin Red-Glasses Lens Aperture (dual round red glasses lenses expand smoothly!)
  const lensGrowP = easeIO(t);
  const lensR = 38 + lensGrowP * 1120;
  const lensLeftX = 390 - lensGrowP * 60;
  const lensRightX = 690 + lensGrowP * 60;
  const lensY = 790 + lensGrowP * 110;

  // Mode 3: Stained-Glass Cathedral Mosaic Shatter (etch fracture lines t<0.22 -> blow shards outward!)
  // Also layered subtly on Finale Mode 0 arrival for the iconic "Radar + Stained-Glass Burst" finale!
  const glassShatterT = 0.22;
  const glassP = clamp01((t - glassShatterT) / (1 - glassShatterT));
  const roseData =
    wipe && (incType === 3 || (isLast && incType === 0)) && t < 0.999
      ? buildRoseWindowShatter(
          index,
          incType === 3 ? glassP : sonarSweepP,
        )
      : { clipD: "", shards: [] };

  // Mode 4: Twin Billy-Club Ricochet & Taut-Wire Whip (batons bounce t<0.42 -> taut cable bowstring snap!)
  const wireSnapT = 0.42;
  const batonFlyP = easeOut(clamp01(t / 0.56));
  const whipP = easeOut(clamp01((t - wireSnapT) / (1 - wireSnapT)));
  // Baton 1 bounces off left border; Baton 2 bounces off right border
  const b1x = batonFlyP < 0.5 ? 540 - (batonFlyP / 0.5) * 480 : 60 + ((batonFlyP - 0.5) / 0.5) * 200;
  const b1y = 1280 - batonFlyP * 860;
  const b2x = batonFlyP < 0.5 ? 540 + (batonFlyP / 0.5) * 480 : 1020 - ((batonFlyP - 0.5) / 0.5) * 200;
  const b2y = 640 + batonFlyP * 860;

  // Mode 5: Blindfold Fabric Peel & Tactile Braille Reveal (diagonal cloth peel across frame)
  const peelFront = interpolate(easeOut(t), [0, 1], [-480, 1600], CLAMP);
  const peelSlant = 280 * side;

  // Mode 6: Fluorescent Hallway Power-Blackout Cut (2 sodium flickers -> 1-frame crimson shadow -> slam on!)
  const blackoutOnT = 0.44;
  const blackoutFlicker =
    t < 0.14 ? 0.9 : t < 0.24 ? 0.12 : t < 0.33 ? 0.72 : t < blackoutOnT ? 0.0 : 1;

  const is3DCardWipe = wipe && incType === 7;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Acoustic Radar Point-Cloud Scan -> fiery circular sonar materialization
      clipPath = `circle(${sonarRevealR.toFixed(1)}px at 540px 940px)`;
      if (t < sonarFireT) opacity = 0;
      sc = 1 + (1 - easeOut(sonarSweepP)) * 0.16;
      bright = 1 + (1 - sonarSweepP) * 0.42;
    } else if (incType === 1) {
      // Raindrop Freeze-Shatter Drop -> vertical rushing rain curtain reveal
      if (t < rainShatterT) {
        opacity = 0;
      } else {
        const insetBot = Math.max(0, 100 - rainDropP * 102);
        clipPath = `inset(0% 0% ${insetBot.toFixed(2)}% 0%)`;
        ty = (1 - rainDropP) * -190;
        sc = 1 + (1 - rainDropP) * 0.14;
        bright = 1 + (1 - rainDropP) * 0.34;
      }
    } else if (incType === 2) {
      // Twin Red-Glasses Lens Aperture -> dual circular lenses morph outward into full frame
      const dualLensD = `${circlePath(lensLeftX, lensY, lensR)} ${circlePath(lensRightX, lensY, lensR)}`;
      clipPath = `path("${dualLensD}")`;
      sc = 1 + (1 - lensGrowP) * 0.18;
      bright = 1 + bell * 0.28;
    } else if (incType === 3) {
      // Stained-Glass Cathedral Mosaic Shatter -> incoming shot revealed behind exploding shards
      if (t < glassShatterT) {
        opacity = 0;
      } else {
        clipPath = roseData.clipD ? `path("${roseData.clipD}")` : "inset(100%)";
        sc = 1 + (1 - easeOut(glassP)) * 0.14;
        bright = 1 + (1 - glassP) * 0.36;
      }
    } else if (incType === 4) {
      // Twin Billy-Club Ricochet & Taut-Wire Whip -> bowstring whip-launch into place!
      if (t < wireSnapT) {
        opacity = 0;
      } else {
        const rem = 1 - whipP;
        tx = rem * 1080 * side;
        ty = rem * -360 - Math.sin(rem * Math.PI) * 110;
        rot = rem * 11 * side;
        sc = 1 + rem * 0.18;
        bright = 1 + rem * 0.38;
      }
    } else if (incType === 5) {
      // Blindfold Fabric Peel & Tactile Braille Reveal -> sweeping diagonal band peel
      if (side > 0) {
        clipPath = `polygon(-380px 0px, ${(peelFront + peelSlant).toFixed(1)}px 0px, ${peelFront.toFixed(1)}px 1920px, -380px 1920px)`;
      } else {
        const inv = 1080 - peelFront;
        clipPath = `polygon(${(inv - peelSlant).toFixed(1)}px 0px, 1460px 0px, 1460px 1920px, ${inv.toFixed(1)}px 1920px)`;
      }
      sc = 1 + (1 - easeOut(t)) * 0.1;
    } else if (incType === 6) {
      // Fluorescent Hallway Power-Blackout Cut -> slams lights straight onto incoming shot!
      if (t < blackoutOnT) {
        opacity = 0;
      } else {
        const postP = easeOut((t - blackoutOnT) / (1 - blackoutOnT));
        sc = 1.12 - postP * 0.12;
        bright = 1 + (1 - postP) * 0.45;
      }
    } else if (incType === 7) {
      // 3D Sensory Orbit & Shadow-Depth Lift
      const rem = 1 - easeOut(t);
      flipY = rem * 84 * side;
      flipX = rem * -20;
      tx = rem * 380 * side;
      ty = rem * 180 - bell * 120;
      sc = 0.74 + easeOut(t) * 0.26 + bell * 0.08;
      opacity = smooth(clamp01(t * 2.4));
    }
  }

  // Reactive outgoing shot behavior matched cleanly to the incoming Daredevil mechanic
  if (exit > 0) {
    if (nxtType === 0) {
      // Acoustic Radar Scan darkens outgoing into pitch-black sensory void before sonar pulse
      sc *= 1 - easeIO(exit) * 0.05;
      bright *= Math.max(0.06, 1 - exit * 1.45);
    } else if (nxtType === 6) {
      // Fluorescent Hallway Blackout realistic double-flicker dim on outgoing shot!
      const flick =
        exit < 0.25 ? 0.85 : exit < 0.42 ? 0.18 : exit < 0.6 ? 0.7 : 0.08;
      bright *= flick;
    } else if (nxtType === 1) {
      // Raindrop Freeze-Shatter suspends outgoing tight before downward curtain drop
      sc *= 1 - easeIn(exit) * 0.04;
      bright *= 1 - exit * 0.28;
    } else if (nxtType === 4) {
      tx -= easeIn(exit) * 440 * side;
      rot -= easeIn(exit) * 7 * side;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.24;
    }
  }

  // ==========================================================================
  // 03. DUAL-TEMPO CAMERA: SILENT LISTENING -> BOXER'S JAB & HEAVY BODY-SHOT
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Hushed listening drifts contrasted with explosive strike velocity ramps
  const drift = isListeningHold
    ? easeIO(u)
    : interpolate(u, [0, 0.18, 0.82, 1], [0, 0.45, 0.55, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: isListeningHold
      ? { damping: 21, stiffness: 180, mass: 0.74 } // Exhausted saint calm poise
      : { damping: 14.5, stiffness: 245, mass: 0.54 }, // Razor-fast hallway strike snap
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 86 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 70 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -46 + Math.pow(exit, 2.3) * 46;
  const swerveR = enterArc * 2.6 * side - Math.pow(exit, 2.3) * 2.8 * side;

  // Prestige trailer framing variety: close-ups (glasses/jaw), tilted boxing cuts & rooftop silhouettes
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  let boxingTilt = 0;
  if (isLast) {
    // Finale: calm defiant slow push-in
    cs = 0.88 + smooth(u) * 0.13;
  } else if (look === 1) {
    cs = 1.0 - drift * 0.05; // Stark close-up tension frame
    panY = 14 - drift * 22;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
    boxingTilt = isAct2 || isAct3 ? -1.6 * side : -1.0 * side; // Tilted boxing-impact cut
  } else if (look === 3) {
    cs = 0.94 + drift * 0.04;
    panY = 20 - drift * 40;
  }

  const hitWeight = isLast ? 0.48 : isAct3 || isAct4 ? 1.12 : isAct2 ? 1.06 : 0.94;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`dd-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`dd-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`dd-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`dd-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency boxer's jab (normal beats) vs heavy body-shot directional recoil (drops)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.4 : 2.4));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.12 : 1.54)) * thumpDecay;
  const thumpPow = (isDrop ? 35 : 11) * hitWeight * SHAKE;
  const thumpX = Math.cos(ang) * 0.72 * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.46 + 0.62) * thumpWave * thumpPow;

  // 2) Hallway slam / Billy-Club whip / Radar impact tremor synced to exact strike frames
  const impactAge = !isFirst
    ? incType === 4 || incType === 6
      ? frame - 4
      : incType === 1
        ? frame - 3
        : incType === 0 || incType === 3
          ? frame - 2
          : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops & combat impacts (zero buzzing jitter)
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.2) : 0;
  const vibAmp = (20 * vibDecay + impactVib * 17) * hitWeight * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.4) * 0.68 + Math.sin(hitAge * 3.95 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.8 + 0.65) * 0.68 +
    Math.sin(hitAge * 4.5 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.15) * 0.7 + Math.sin(hitAge * 3.65 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Composed predator poise float between beats (stills completely while "holding breath")
  const calm = 1 - build * 0.9;
  const floatX = Math.sin(g * 0.064 + index * 1.2) * 3.2 * calm;
  const floatY = Math.cos(g * 0.056 + index * 1.5) * 3.2 * calm;
  const floatR = Math.sin(g * 0.046 + index) * 0.26 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    boxingTilt +
    (thumpWave * (isDrop ? 2.0 : 0.55) * beatDir +
      vibWaveR * (1.28 * vibDecay + impactVib * 0.9) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 1.05 * beatDir +
      impactVib * 0.78 * side +
      (wipe && incType === 4 && t >= wireSnapT
        ? (1 - whipP) * 5.0 * side
        : 0)) *
    SHAKE;

  // Pre-drop "Holding Breath" scale pull-back (-build * 0.044) -> explosive sensory drop!
  const punch =
    kick * 0.032 + drop * 0.105 + impactVib * 0.044 - build * 0.044;
  const activeScale = (is3DSensoryShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 7 Surprise shots
  const orbitRy = is3DSensoryShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = is3DSensoryShot ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DSensoryShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`;

  // ==========================================================================
  // 04. FRANK MILLER GRAPHIC NOIR IMPACT FRAMES + FOUR-ACT CINEMA GRADING
  // ==========================================================================
  // Exclusively on peak hallway-slam drops & Billy-Club / Blackout hits (zero invert(1)!)
  const isPeakSlamDrop =
    !isLast && !isAct1 && isDrop && beatNo % 8 === 0 && hitAge < 1.5;
  const isCombatImpactFrame =
    !isFirst &&
    ((incType === 4 && frame === 4) || (incType === 6 && frame === 4));
  const isNoirInkFrame = isPeakSlamDrop || isCombatImpactFrame;

  const actBaseGrade = isAct1
    ? "contrast(1.36) saturate(0.76)" // Act 1: Desaturated noir charcoal & wet sodium streetlamp
    : isAct2
      ? "contrast(1.42) saturate(0.96)" // Act 2: Gothic cathedral ruby & candlelit grit
      : isYellowThrowback
        ? "contrast(1.38) saturate(1.18) sepia(0.14)" // Brief yellow-helmet throwback glint
        : isAct3
          ? "contrast(1.44) saturate(1.22)" // Act 3: Vivid Born Again blood-art crimson & slate
          : "contrast(1.48) saturate(1.14)"; // Act 4: Razor-contrast 2026 Black Tactical DD

  const grade = isNoirInkFrame
    ? "grayscale(1) contrast(2.3) brightness(1.06)"
    : `${actBaseGrade} brightness(${(0.95 + kick * 0.05 + drop * 0.2 - build * 0.14).toFixed(2)})`;

  // Sensory-Overload Crimson/Amber chromatic split strictly on hardest drops & combat hits
  const split = isLast ? drop * 12 : drop * 36 + impactVib * 18;

  // Non-crop hero portrait (keeps horns, red glasses, billy clubs & stances 100% intact)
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
  // 05. HIGH-DENSITY SIX-LAYER PARTICLE ECOSYSTEM (60FPS DETERMINISTIC VECTORS)
  //     Center face zone stays crisp; surrounding depth planes feel rich & alive!
  // ==========================================================================

  // Seamless Finale Loop Noir Fade: dissolves light back into rain-soaked Act 1 noir blackness
  const loopNoir = isLast
    ? smooth(
        interpolate(
          frame,
          [Math.max(0, duration - 12), duration],
          [0, 1],
          CLAMP,
        ),
      )
    : 0;

  // ---- LAYER A: DENSE HELL'S KITCHEN RAIN SHEETS (3 PARALLAX DEPTHS, MUSIC-TIED) ----
  // Glitch-free smooth rain suspension:
  // - On Finale (`isLast`), rain hangs almost completely frozen mid-air (`0.06` speed)!
  // - During Mode 1 freeze frames (`t < rainShatterT`) or pre-drop `build`, smooth counter-offset decelerates drops to eerie suspension!
  // - On bass drop (`isDrop`), smooth monotonic surge (`dropCrash`) crashes rain violently downward!
  const rainFreezeAmt =
    wipe && incType === 1 && t < rainShatterT
      ? 1
      : build;
  const dropCrash = isDrop ? (1 - Math.exp(-hitAge / 4.2)) * 185 : 0;

  const makeRainLayer = (
    count: number,
    depthTag: string,
    baseSpeed: number,
    baseLen: number,
    strokeW: number,
    baseOp: number,
    edgeOnly: boolean,
  ) =>
    Array.from({ length: count }, (_, i) => {
      const seed = i * 89 + index * 37;
      const isLeft = i % 2 === 0;
      const spd = isLast ? baseSpeed * 0.06 : baseSpeed * (0.85 + (i % 4) * 0.14);
      const freezePull = isLast ? 0 : rainFreezeAmt * rainFreezeAmt * spd * 4.4;
      const rawTravel =
        g * spd - freezePull + dropCrash * (baseSpeed / 36) + random(`dd-ry-${depthTag}-${seed}`) * 2240;
      const travel = ((rawTravel % 2280) + 2280) % 2280;
      const baseX = edgeOnly
        ? isLeft
          ? -20 + random(`dd-rx-${depthTag}-${seed}`) * 270
          : 830 + random(`dd-rx-${depthTag}-${seed}`) * 270
        : isLeft
          ? -30 + random(`dd-rx-${depthTag}-${seed}`) * 330
          : 780 + random(`dd-rx-${depthTag}-${seed}`) * 330;
      const x = baseX - travel * 0.15 - camX * (strokeW * 0.12);
      const y = -130 + travel;
      // Streaks shorten slightly into gleaming droplets when suspended mid-air!
      const len =
        baseLen *
        (isLast ? 0.42 : 1 - rainFreezeAmt * 0.55 + drop * 0.35) *
        (0.75 + (i % 3) * 0.22);
      const catchWarm = i % 4 === 0;
      const col = catchWarm
        ? isAct1
          ? SODIUM_AMBER
          : isAct4
            ? RAZOR_CRIMSON
            : DAREDEVIL_CRIMSON
        : COURTROOM_WHITE;
      return {
        x,
        y,
        len,
        w: strokeW,
        col,
        op: baseOp * (isAct1 ? 1.15 : isLast ? 0.95 : 0.85) * (0.7 + (i % 3) * 0.15),
      };
    });

  const rainFar = makeRainLayer(24, "far", 16, 26, 1.1, 0.22, false);
  const rainMid = makeRainLayer(28, "mid", 32, 54, 1.8, 0.38, true);
  const rainNear = makeRainLayer(10, "near", 52, 92, 3.2, 0.28, true);

  // ---- LAYER B: FIERY SENSORY EMBERS & RADAR STIPPLE DUST (RICH AMBIENT SWARM) ----
  const emberCount = isLast ? 52 : isAct3 || isAct4 ? 46 : 38;
  const fieryEmbers = Array.from({ length: emberCount }, (_, i) => {
    const seed = i * 101 + index * 47;
    const isLeft = i % 2 === 0;
    const baseSpd = isLast ? 3.8 + (i % 4) * 1.6 : 4.8 + (i % 5) * 2.1;
    const y =
      2010 - (((g * baseSpd + random(`dd-ey-${seed}`) * 2140) % 2180) + 2180) % 2180;
    const radialPush = (isLeft ? -1 : 1) * (kick * 14 + drop * 34);
    const x =
      (isLeft
        ? 10 + random(`dd-ex-${seed}`) * 215
        : 855 + random(`dd-ex-${seed}`) * 215) +
      Math.sin(g * 0.042 + i * 1.6) * 30 +
      radialPush;
    const r = (1.5 + (i % 4) * 1.15) * (1 + kick * 0.25 + drop * 0.45);
    const col = isAct1
      ? i % 3 === 0
        ? FLUORESCENT_WARM
        : i % 2 === 0
          ? SODIUM_AMBER
          : BLOOD_CRIMSON
      : isAct2
        ? i % 3 === 0
          ? CANDLE_GOLD
          : i % 2 === 0
            ? CATHEDRAL_RUBY
            : SODIUM_AMBER
        : isYellowThrowback
          ? i % 2 === 0
            ? VINTAGE_YELLOW
            : DAREDEVIL_CRIMSON
          : isAct3
            ? i % 4 === 0
              ? GALLERY_BLOOD
              : i % 2 === 0
                ? DAREDEVIL_CRIMSON
                : SODIUM_AMBER
            : i % 3 === 0
              ? BONE_WHITE
              : i % 2 === 0
                ? RAZOR_CRIMSON
                : SODIUM_AMBER;
    return {
      x,
      y,
      r,
      col,
      op: Math.min(0.95, (0.58 + kick * 0.24 + drop * 0.3) * AURA),
    };
  });

  // ---- LAYER C: CATHEDRAL INCENSE ASH + COMBAT CONCRETE IMPACT PUFFS ----
  const ashCount = isAct2 || isAct4 ? 22 : 14;
  const incenseAsh = Array.from({ length: ashCount }, (_, i) => {
    const seed = i * 73 + index * 29;
    const isLeft = i % 2 === 0;
    const spd = 2.4 + (i % 4) * 1.1;
    const y =
      -60 + (((g * spd + random(`dd-ay-${seed}`) * 2040) % 2100) + 2100) % 2100;
    const x =
      (isLeft
        ? 16 + random(`dd-ax-${seed}`) * 195
        : 869 + random(`dd-ax-${seed}`) * 195) +
      Math.sin(g * 0.025 + i * 2.1) * 38;
    const size = 2.2 + (i % 4) * 1.4;
    return {
      x,
      y,
      size,
      rot: g * (1.2 + (i % 3) * 0.6) + i * 35,
      op: (isAct2 ? 0.42 : 0.28) + kick * 0.12,
    };
  });

  // Short-lived concrete/plaster impact puff particles on drops & hallway/billy-club hits
  const puffAge =
    impactAge >= 0 && impactAge < 12
      ? impactAge
      : isDrop && hitAge < 11
        ? hitAge
        : -1;
  const concretePuffs =
    puffAge >= 0
      ? Array.from({ length: 18 }, (_, i) => {
          const p = easeOut(clamp01(puffAge / 11));
          const isLeft = i % 2 === 0;
          const ox = isLeft ? 130 : 950;
          const oy = 1380 + (i % 3) * 140;
          const a =
            (isLeft ? -0.9 : Math.PI - 0.9) +
            random(`dd-pf-a-${beatNo}-${i}`) * 1.8;
          const dist = 24 + p * (140 + random(`dd-pf-d-${beatNo}-${i}`) * 240);
          return {
            x: ox + Math.cos(a) * dist,
            y: oy + Math.sin(a) * dist,
            r: (3.2 + (i % 4) * 2.2) * (1 - p * 0.65),
            op: (1 - p) * 0.68,
            spark: i % 3 === 0,
          };
        })
      : [];

  // ---- LAYER D: ACOUSTIC SONAR DOT-BURSTS (ECHOLOCATION STIPPLE WAVES) ----
  const sonarAge =
    !isFirst && incType === 0 && frame >= 2 && frame < 18
      ? frame - 2
      : isDrop && hitAge < 16
        ? hitAge
        : -1;
  const sonarBurstOn = sonarAge >= 0 && sonarAge < 16;
  const sonarBurstT = sonarBurstOn ? sonarAge / 16 : 0;
  const sonarBurstEase = easeOut(clamp01(sonarBurstT));

  // ---- LAYER E: GOTHIC STAINED-GLASS SLIVERS & STEEL-WIRE SPARKS ON DROPS ----
  const showGlassDrops = isAct2 && isDrop && hitAge < 12;
  const act2GlassSlivers = showGlassDrops
    ? Array.from({ length: 16 }, (_, i) => {
        const p = easeOut(clamp01(hitAge / 12));
        const a = (i / 16) * Math.PI * 2 + random(`dd-gl-${beatNo}-${i}`) * 0.2;
        const r = 340 + p * (480 + (i % 4) * 110);
        return {
          x: 540 + Math.cos(a) * r,
          y: 920 + Math.sin(a) * r,
          size: 7 + (i % 4) * 4,
          rot: p * 180 * (i % 2 === 0 ? 1 : -1) + i * 25,
          col: i % 3 === 0 ? CATHEDRAL_RUBY : i % 3 === 1 ? CANDLE_GOLD : STAINED_VIOLET,
          op: (1 - p) * 0.82,
        };
      })
    : [];

  // ---- LIVE HEARTBEAT ECG WAVEFORM TRACE (BOTTOM SAFE MARGIN) ----
  const ecgPoints = buildEcgWaveform(
    g,
    approxBeatPeriod,
    kick,
    drop,
    build,
    isLast,
  );

  // Diagonal Sodium Streetlight / Crimson Siren Anamorphic Flare across outer corners & drops
  const flareOpacity = Math.min(
    0.86,
    (drop * 0.78 +
      impactVib * 0.62 +
      (isLast ? 0.34 + kick * 0.16 : 0) +
      (wipe && (incType === 0 || incType === 2 || incType === 4 || incType === 6)
        ? bell * 0.76
        : 0)) *
      AURA,
  );

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* MODE 7: 3D SENSORY ORBIT — TWO STAGGERED TRANSLUCENT CRIMSON RADAR-ECHO WIREFRAME SLABS */}
      {is3DCardWipe &&
        t < 0.88 &&
        [2, 1].map((k) => {
          const lag = k * 0.15;
          const gOp = clamp01((0.88 - t) * 1.25) * (0.38 - k * 0.1);
          return (
            <AbsoluteFill
              key={`dd-wire-slab-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: gOp,
                transform: `perspective(1650px) translate(${(tx * (1 + lag)).toFixed(1)}px, ${(ty * (1 + lag) + k * 24).toFixed(1)}px) rotateX(${(flipX * (1 + lag * 0.5)).toFixed(2)}deg) rotateY(${(flipY * (1 + lag * 0.5)).toFixed(2)}deg) rotate(${(rot * (1 + lag * 0.5)).toFixed(2)}deg) scale(${(sc * (1 - k * 0.025)).toFixed(3)})`,
                border: `3px dashed ${k === 1 ? RAZOR_CRIMSON : SODIUM_AMBER}`,
              }}
            >
              {photo(
                `grayscale(1) sepia(1) saturate(6.5) hue-rotate(${k === 1 ? -52 : -18}deg) brightness(0.72)`,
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
            ? `inset 0 0 0 3.5px ${RAZOR_CRIMSON}, 0 24px 60px rgba(0,0,0,0.9)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{
            backgroundColor: isAct4 ? REBELLION_BLACK : NOIR_OBSIDIAN,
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
                  ? "blur(9px) brightness(0.4) saturate(0.74) contrast(1.12)"
                  : isAct2
                    ? "blur(9px) brightness(0.42) saturate(0.95) contrast(1.14)"
                    : isAct3
                      ? "blur(9px) brightness(0.44) saturate(1.2) contrast(1.14)"
                      : "blur(9px) brightness(0.38) saturate(1.12) contrast(1.18)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle Four-Act Noir Depth Wash */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `radial-gradient(ellipse at 50% 28%, ${SODIUM_AMBER}42 0%, ${ALLEY_CHARCOAL}cc 72%)`
                : isAct2
                  ? `radial-gradient(ellipse at 50% 40%, ${RUBY_DEEP}82 0%, ${NOIR_OBSIDIAN}d0 78%)`
                  : isYellowThrowback
                    ? `linear-gradient(148deg, ${VINTAGE_YELLOW}4a 0%, ${RUBY_DEEP}68 55%, ${NOIR_OBSIDIAN}cc 100%)`
                    : isAct3
                      ? `linear-gradient(145deg, ${GALLERY_BLOOD}6c 0%, ${NOIR_OBSIDIAN}be 54%, ${CONCRETE_SLATE}36 100%)`
                      : `radial-gradient(ellipse at 50% 42%, ${RUBY_DEEP}64 0%, ${REBELLION_BLACK}de 76%)`,
              mixBlendMode: "soft-light",
              opacity: 0.64,
              pointerEvents: "none",
            }}
          />

          {/* FIERY BACKLIGHT AURA HALO ("WORLD ON FIRE" HEAT PERCEPTION BEHIND HERO) */}
          <AbsoluteFill
            style={{
              background: isLast
                ? `radial-gradient(circle at 50% 42%, ${SODIUM_AMBER}56 0%, ${RAZOR_CRIMSON}58 30%, ${RUBY_DEEP}34 56%, transparent 80%)`
                : isAct4
                  ? `radial-gradient(circle at 50% 44%, ${RAZOR_CRIMSON}5c 0%, ${SODIUM_AMBER}38 34%, transparent 78%)`
                  : isAct3
                    ? `radial-gradient(circle at 50% 44%, ${(isYellowThrowback ? VINTAGE_YELLOW : DAREDEVIL_CRIMSON)}56 0%, ${SODIUM_AMBER}36 36%, transparent 78%)`
                    : isAct2
                      ? `radial-gradient(circle at 50% 44%, ${CANDLE_GOLD}4a 0%, ${CATHEDRAL_RUBY}4e 36%, transparent 76%)`
                      : `radial-gradient(circle at 50% 40%, ${SODIUM_AMBER}42 0%, ${BLOOD_CRIMSON}34 38%, transparent 74%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                ((isLast ? 0.68 : isAct4 || isAct3 ? 0.56 : isAct2 ? 0.5 : 0.36) +
                  kick * 0.18 +
                  drop * 0.28) *
                  AURA,
              ),
              transform: `scale(${(1 - build * 0.16 + Math.sin(g * 0.065) * 0.045 + kick * 0.04 + drop * 0.08).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* BEHIND-HERO SENSORY ARCHITECTURE: FLUORESCENT CORRIDOR CONE / SONAR RINGS / FINALE DD AURA */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <linearGradient
                  id={`dd-fluor-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={FLUORESCENT_WARM}
                    stopOpacity="0.46"
                  />
                  <stop
                    offset="48%"
                    stopColor={SODIUM_AMBER}
                    stopOpacity="0.16"
                  />
                  <stop offset="100%" stopColor={SODIUM_AMBER} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* ACT 1: SUBTLE OVERHEAD BUZZING FLUORESCENT HALLWAY LIGHT CONE */}
              {isAct1 && (
                <g
                  opacity={
                    (0.32 +
                      Math.sin(g * 0.85) * 0.05 +
                      (random(`dd-fl-${Math.floor(g / 2)}`) > 0.84 ? -0.14 : 0) +
                      kick * 0.16) *
                    AURA
                  }
                >
                  <rect
                    x={360}
                    y={12}
                    width={360}
                    height={10}
                    rx={5}
                    fill={FLUORESCENT_WARM}
                  />
                  <polygon
                    points="360,22 720,22 980,1640 100,1640"
                    fill={`url(#dd-fluor-${index})`}
                  />
                </g>
              )}

              {/* PRE-DROP "HOLDING BREATH" INWARD-DRAWING SONAR RINGS TOWARD MATT'S EARS/CENTER */}
              {build > 0.06 && (
                <g fill="none" opacity={build * 0.78}>
                  {[0, 1, 2].map((k) => {
                    const r = Math.max(
                      120,
                      (760 - build * 460) * (1 - k * 0.22),
                    );
                    return (
                      <circle
                        key={`in-son-${k}`}
                        cx={540}
                        cy={840}
                        r={r}
                        stroke={k === 0 ? RAZOR_CRIMSON : SODIUM_AMBER}
                        strokeWidth={k === 0 ? 4 : 2.5}
                        strokeDasharray="6 14"
                      />
                    );
                  })}
                </g>
              )}

              {/* ACT 4 & FINALE: FIERY CIRCULAR SONAR HALO + FAINTLY EMBOSSED CRIMSON DOUBLE-D AURA */}
              {isAct4 && (
                <g
                  transform={`translate(540, ${isLast ? 800 : 900})`}
                  fill="none"
                  opacity={
                    (isLast
                      ? (0.58 + kick * 0.16) * (1 - loopNoir * 0.6)
                      : 0.34 + drop * 0.3) * AURA
                  }
                >
                  {/* Fiery Dotted Sonar Stipple Halo Rings */}
                  <g transform={`rotate(${(g * 0.28).toFixed(2)})`}>
                    <circle
                      r={(isLast ? 400 : 460) + kick * 10 + drop * 18}
                      stroke={RAZOR_CRIMSON}
                      strokeWidth={isLast ? 5.5 : 4}
                      strokeDasharray="10 18"
                    />
                    <circle
                      r={(isLast ? 438 : 500) + kick * 12}
                      stroke={SODIUM_AMBER}
                      strokeWidth={2.8}
                      strokeDasharray="240 110 120 110"
                      opacity={0.72}
                    />
                  </g>
                  <g transform={`rotate(${(-g * 0.36).toFixed(2)})`}>
                    <circle
                      r={(isLast ? 364 : 420) + drop * 16}
                      stroke={COURTROOM_WHITE}
                      strokeWidth={1.8}
                      strokeDasharray="4 16"
                      opacity={0.62}
                    />
                  </g>

                  {/* Finale Only: Faintly Embossed Crimson Double-D Emblem Behind Matt */}
                  {isLast && (
                    <g
                      transform="translate(-225, -205) scale(16.5)"
                      opacity={0.22 + kick * 0.12}
                    >
                      <DoubleDEmblem
                        stroke={RAZOR_CRIMSON}
                        strokeWidth={0.95}
                      />
                    </g>
                  )}
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* NON-CROP HERO PORTRAIT + 3D DEPTH SLABS + THERMAL RIM + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 7 Surprise Shots: Stacked Dark Parallax Shadow Slabs Behind Hero */}
            {is3DSensoryShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`dd-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.46 - k * 0.13,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.36) contrast(1.4) saturate(1.1)")}
                </AbsoluteFill>
              ))}

            {photo(grade)}

            {/* Crisp Drop Impact Zoom-Echo */}
            {isDrop && hitAge < 7 && !isLast && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.34,
                  transform: `scale(${(1.038 + hitAge * 0.017).toFixed(3)})`,
                  transformOrigin: "50% 44%",
                }}
              >
                {photo("contrast(1.42) brightness(0.88)")}
              </AbsoluteFill>
            )}

            {/* Sensory-Overload Crimson (-X) & Molten Amber (+X) Chromatic Split on Hard Drops */}
            {split > 8 && !isNoirInkFrame && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.4, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(6.4) hue-rotate(-52deg) brightness(0.76)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.38, split * 0.0092),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.6) hue-rotate(-14deg) brightness(0.82)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Four-Act Edge Rim Glow & Grounded Streetlight / Siren Reflections in Outer Corners */}
          <AbsoluteFill
            style={{
              background: isNoirInkFrame
                ? `linear-gradient(135deg, ${RAZOR_CRIMSON}78 0%, transparent 38%, transparent 64%, ${RAZOR_CRIMSON}64 100%)`
                : isAct1
                  ? `radial-gradient(ellipse at ${(12 + Math.sin(g * 0.03) * 6).toFixed(1)}% 18%, ${SODIUM_AMBER}56 0%, transparent 46%), linear-gradient(148deg, transparent 58%, ${BLOOD_CRIMSON}46 100%)`
                  : isAct2
                    ? `linear-gradient(140deg, ${CATHEDRAL_RUBY}54 0%, transparent 36%, transparent 64%, ${CANDLE_GOLD}4a 100%)`
                    : isAct3
                      ? `linear-gradient(136deg, ${(isYellowThrowback ? VINTAGE_YELLOW : DAREDEVIL_CRIMSON)}56 0%, transparent 34%, transparent 64%, ${GALLERY_BLOOD}52 100%)`
                      : `linear-gradient(138deg, ${RAZOR_CRIMSON}5c 0%, transparent 34%, transparent 64%, ${COURTROOM_WHITE}36 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                (isNoirInkFrame ? 0.9 : 0.4 + kick * 0.2 + drop * 0.3) * AURA,
              ),
              pointerEvents: "none",
            }}
          />

          {/* Fiery Obsidian Vignette (tightens inward during pre-drop "Holding Breath"!) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${(50 - build * 10 + drop * 6).toFixed(1)}%, rgba(5,4,6,${(0.34 + build * 0.24 - drop * 0.06).toFixed(2)}) 78%, rgba(3,2,4,0.82) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* ================================================================
              SIX-LAYER DETERMINISTIC PARTICLE ECOSYSTEM + SONAR BURSTS (60FPS)
          ================================================================ */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* LAYER A1 & A2: FAR & MID HELL'S KITCHEN RAIN SHEETS */}
              <g strokeLinecap="round">
                {rainFar.map((rn, i) => (
                  <line
                    key={`rf-${i}`}
                    x1={rn.x.toFixed(1)}
                    y1={rn.y.toFixed(1)}
                    x2={(rn.x - rn.len * 0.16).toFixed(1)}
                    y2={(rn.y + rn.len).toFixed(1)}
                    stroke={rn.col}
                    strokeWidth={rn.w}
                    opacity={rn.op}
                  />
                ))}
                {rainMid.map((rn, i) => (
                  <line
                    key={`rm-${i}`}
                    x1={rn.x.toFixed(1)}
                    y1={rn.y.toFixed(1)}
                    x2={(rn.x - rn.len * 0.16).toFixed(1)}
                    y2={(rn.y + rn.len).toFixed(1)}
                    stroke={rn.col}
                    strokeWidth={rn.w}
                    opacity={rn.op}
                  />
                ))}
              </g>

              {/* LAYER C1: CATHEDRAL INCENSE ASH MOTES (CORNERS) */}
              {incenseAsh.map((as, i) => (
                <rect
                  key={`ash-${i}`}
                  x={(-as.size / 2).toFixed(1)}
                  y={(-as.size / 2).toFixed(1)}
                  width={as.size.toFixed(1)}
                  height={(as.size * 0.72).toFixed(1)}
                  rx="0.8"
                  fill={BONE_WHITE}
                  transform={`translate(${as.x.toFixed(1)}, ${as.y.toFixed(1)}) rotate(${as.rot.toFixed(1)})`}
                  opacity={as.op}
                />
              ))}

              {/* LAYER B: FIERY SENSORY EMBERS & RADAR STIPPLE DUST (SWARM AROUND BORDERS) */}
              {fieryEmbers.map((em, i) => (
                <g key={`emb-${i}`} opacity={em.op}>
                  <circle
                    cx={em.x.toFixed(1)}
                    cy={em.y.toFixed(1)}
                    r={(em.r * 2.5).toFixed(1)}
                    fill={em.col}
                    opacity={0.26}
                  />
                  <circle
                    cx={em.x.toFixed(1)}
                    cy={em.y.toFixed(1)}
                    r={em.r.toFixed(1)}
                    fill={em.col}
                  />
                </g>
              ))}

              {/* LAYER C2: CONCRETE / PLASTER IMPACT PUFFS ON DROPS & HALLWAY/CLUB HITS */}
              {concretePuffs.map((pf, i) => (
                <circle
                  key={`pf-${i}`}
                  cx={pf.x.toFixed(1)}
                  cy={pf.y.toFixed(1)}
                  r={pf.r.toFixed(1)}
                  fill={pf.spark ? FLUORESCENT_WARM : CONCRETE_SLATE}
                  opacity={pf.op}
                />
              ))}

              {/* LAYER D: ACOUSTIC SONAR DOT-BURSTS (CONCENTRIC RED-GOLD STIPPLE ECHO RINGS) */}
              {sonarBurstOn && (
                <g
                  transform="translate(540, 940)"
                  fill="none"
                  opacity={(1 - sonarBurstT) * 0.94}
                >
                  {/* Dense Concentric Echolocation Stipple Dot-Rings */}
                  <circle
                    r={145 + sonarBurstEase * 840}
                    stroke={RAZOR_CRIMSON}
                    strokeWidth={8.5 * (1 - sonarBurstEase * 0.45)}
                    strokeDasharray="4 16"
                    strokeLinecap="round"
                  />
                  <circle
                    r={110 + sonarBurstEase * 720}
                    stroke={SODIUM_AMBER}
                    strokeWidth={5.5 * (1 - sonarBurstEase * 0.45)}
                    strokeDasharray="3 14"
                    strokeLinecap="round"
                  />
                  <circle
                    r={145 + sonarBurstEase * 840}
                    stroke={RUBY_DEEP}
                    strokeWidth={32 * (1 - sonarBurstEase * 0.6)}
                    opacity={0.38}
                  />
                  {/* Sensory-Overload Flank Acoustic Ripples on Hard Drops */}
                  {isDrop &&
                    [-1, 1].map((sDir) => (
                      <circle
                        key={`fl-ac-${sDir}`}
                        cx={sDir * 520}
                        cy={0}
                        r={45 + sonarBurstEase * 440}
                        stroke={DAREDEVIL_CRIMSON}
                        strokeWidth={3.5 * (1 - sonarBurstEase * 0.5)}
                        strokeDasharray="6 14"
                        opacity={0.68}
                      />
                    ))}
                </g>
              )}

              {/* LAYER E: ACT 2 TUMBLING CATHEDRAL STAINED-GLASS SLIVERS ON DROPS */}
              {act2GlassSlivers.map((gl, i) => (
                <polygon
                  key={`gl-${i}`}
                  points={`0,${(-gl.size).toFixed(1)} ${(gl.size * 0.72).toFixed(1)},0 0,${gl.size.toFixed(1)} ${(-gl.size * 0.55).toFixed(1)},0`}
                  fill={gl.col}
                  stroke={BONE_WHITE}
                  strokeWidth={1.1}
                  transform={`translate(${gl.x.toFixed(1)}, ${gl.y.toFixed(1)}) rotate(${gl.rot.toFixed(1)})`}
                  opacity={gl.op}
                />
              ))}

              {/* LAYER F: MODE 7 SURPRISE SHOTS — 3D Z-SPACE SENSORY RAIN ORBS & EMBERS */}
              {is3DSensoryShot &&
                Array.from({ length: 28 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`dd-zp-${i}`) +
                      g * (0.0076 + random(`dd-zs-${i}`) * 0.007)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`dd-za-${i}`) * Math.PI * 2 + g * 0.0038;
                  const rad = (200 + random(`dd-zr-${i}`) * 270) * persp;
                  const r = (1.8 + random(`dd-zw-${i}`) * 2.5) * persp;
                  const op = Math.min(
                    0.96,
                    Math.sin((1 - z) * Math.PI) * 0.94 * AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 4 === 0
                      ? BONE_WHITE
                      : i % 3 === 0
                        ? SODIUM_AMBER
                        : RAZOR_CRIMSON;
                  return (
                    <g key={`dd-z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.8).toFixed(1)}
                        fill={col}
                        opacity={0.3}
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

              {/* LAYER A3: FAST FOREGROUND CORNER RAIN STREAKS */}
              <g strokeLinecap="round">
                {rainNear.map((rn, i) => (
                  <line
                    key={`rn-${i}`}
                    x1={rn.x.toFixed(1)}
                    y1={rn.y.toFixed(1)}
                    x2={(rn.x - rn.len * 0.16).toFixed(1)}
                    y2={(rn.y + rn.len).toFixed(1)}
                    stroke={rn.col}
                    strokeWidth={rn.w}
                    opacity={rn.op}
                  />
                ))}
              </g>

              {/* FRANK MILLER GRAPHIC NOIR COMIC-INK RADIAL CROSS-CUT LINES ON PEAK IMPACT FRAMES */}
              {isNoirInkFrame && (
                <g opacity={0.94}>
                  {Array.from({ length: 28 }, (_, i) => {
                    const a =
                      (i / 28) * Math.PI * 2 +
                      random(`dd-nk-${beatNo}-${i}`) * 0.12;
                    const r0 = 520 + random(`dd-nkr-${beatNo}-${i}`) * 220;
                    const pts = `${(540 + Math.cos(a) * r0).toFixed(1)},${(960 + Math.sin(a) * r0).toFixed(1)} ${(540 + Math.cos(a - 0.012) * 1460).toFixed(1)},${(960 + Math.sin(a - 0.012) * 1460).toFixed(1)} ${(540 + Math.cos(a + 0.012) * 1460).toFixed(1)},${(960 + Math.sin(a + 0.012) * 1460).toFixed(1)}`;
                    return (
                      <polygon
                        key={`dd-nkl-${i}`}
                        points={pts}
                        fill={i % 3 === 0 ? RAZOR_CRIMSON : BONE_WHITE}
                      />
                    );
                  })}
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* Grounded Diagonal Amber Streetlight / Crimson Siren Anamorphic Streak */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: -120,
                right: -120,
                top: isLast ? 830 : 890 + Math.sin(g * 0.09) * 14,
                height: 52,
                background: isAct1
                  ? `linear-gradient(180deg, transparent 0%, ${SODIUM_AMBER}68 26%, ${FLUORESCENT_WARM}dd 44%, ${BONE_WHITE} 50%, ${FLUORESCENT_WARM}dd 56%, ${SODIUM_AMBER}68 74%, transparent 100%)`
                  : `linear-gradient(180deg, transparent 0%, ${RAZOR_CRIMSON}6e 26%, ${SODIUM_AMBER}dd 44%, ${BONE_WHITE} 50%, ${SODIUM_AMBER}dd 56%, ${RAZOR_CRIMSON}6e 74%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `rotate(${(side * -6.5).toFixed(1)}deg) scaleY(${(0.3 + drop * 0.84 + impactVib * 0.56 + (isLast ? 0.22 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Crisp Brief Crimson-Amber Drop Exposure Bloom (zero ugly white strobe spam) */}
          <AbsoluteFill
            style={{
              background: isNoirInkFrame ? RAZOR_CRIMSON : actPrimary,
              mixBlendMode: "overlay",
              opacity: isNoirInkFrame
                ? 0.44
                : !isLast && isDrop && hitAge < 2.4
                  ? 0.4 * (1 - hitAge / 2.4)
                  : kick * 0.05,
              pointerEvents: "none",
            }}
          />

          {/* Hairline Sensory Crimson Perimeter Frame */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? BONE_WHITE : build > 0.45 ? SODIUM_AMBER : actPrimary}`,
              opacity: 0.28 + kick * 0.2 + build * 0.22 + drop * 0.34,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />

          {/* Seamless Finale Loop Fade: dissolves light smoothly down into Act 1 rain-soaked noir black */}
          {loopNoir > 0.01 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 45%, rgba(5,4,6,0.32) 0%, ${NOIR_OBSIDIAN} 88%)`,
                opacity: loopNoir * 0.84,
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          MINIMAL SAFE-ZONE WATERMARK (TWIN-D EMBLEM) + LIVE HEARTBEAT ECG + PROGRESS BAR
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
            backgroundColor: "rgba(5, 4, 6, 0.9)",
            borderLeft: `5px solid ${RAZOR_CRIMSON}`,
            borderRight: `3px solid ${isAct1 ? SODIUM_AMBER : isAct4 ? COURTROOM_WHITE : CANDLE_GOLD}`,
            transform: `scale(${(1 + kick * 0.022 + drop * 0.038).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Sleek Minimalist Twin-D ("DD") Geometric Vector Emblem */}
          <svg width="26" height="24" viewBox="0 0 26 24">
            <DoubleDEmblem
              stroke={isAct4 ? RAZOR_CRIMSON : DAREDEVIL_CRIMSON}
              strokeWidth={2.2}
            />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: BONE_WHITE,
              textTransform: "uppercase",
              lineHeight: 1,
            }}
          >
            {brandName}
          </span>
        </div>

        {/* ULTRA-THIN LIVE CRIMSON HEARTBEAT ECG TRACE + SLIM ACCENT PROGRESS BAR */}
        <div style={{ position: "absolute", bottom: 6, left: 16, right: 16 }}>
          <svg
            width="100%"
            height="40"
            viewBox="0 0 980 40"
            preserveAspectRatio="none"
            style={{ display: "block", marginBottom: 4, overflow: "visible" }}
          >
            {/* Soft Crimson Glow Bloom on Heavy Drop Spikes */}
            <polyline
              points={ecgPoints}
              fill="none"
              stroke={RAZOR_CRIMSON}
              strokeWidth={4.5 + drop * 5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.22 + drop * 0.45}
            />
            {/* Razor-Thin Primary Heartbeat Trace */}
            <polyline
              points={ecgPoints}
              fill="none"
              stroke={isDrop && hitAge < 3 ? BONE_WHITE : RAZOR_CRIMSON}
              strokeWidth={1.8 + drop * 1.1}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.78 + kick * 0.22}
            />
          </svg>
          <ProgressBar
            progress={(g / Math.max(1, totalFrames)) * 100}
            accent={accent}
            height={5}
          />
        </div>
      </AbsoluteFill>

      {/* ====================================================================
          UNCLIPPED DAREDEVIL SIGNATURE TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: ACOUSTIC RADAR POINT-CLOUD SCAN (WORLD ON FIRE SIGNATURE + FINALE STAINED-GLASS) */}
            {incType === 0 && (
              <g>
                {/* Sweeping Molten-Crimson & Amber Sonar Wave + Dense Stipple Dot-Rings */}
                {sonarRevealR > 4 && (
                  <g
                    transform="translate(540, 940)"
                    fill="none"
                    opacity={1 - easeIn(sonarSweepP) * 0.42}
                  >
                    <circle
                      r={sonarRevealR}
                      stroke={RUBY_DEEP}
                      strokeWidth={58 * (1 - sonarSweepP * 0.5)}
                      opacity={0.48}
                    />
                    <circle
                      r={sonarRevealR}
                      stroke={RAZOR_CRIMSON}
                      strokeWidth={14 * (1 - sonarSweepP * 0.4)}
                      strokeDasharray="10 16"
                      strokeLinecap="round"
                    />
                    <circle
                      r={sonarRevealR * 0.88}
                      stroke={SODIUM_AMBER}
                      strokeWidth={8 * (1 - sonarSweepP * 0.4)}
                      strokeDasharray="5 14"
                      strokeLinecap="round"
                    />
                    <circle
                      r={sonarRevealR}
                      stroke={BONE_WHITE}
                      strokeWidth={3.5}
                      strokeDasharray="4 22"
                      strokeLinecap="round"
                    />
                    {/* Radiating Point-Cloud Contour Stipples Mapping the Frame */}
                    {Array.from({ length: 36 }, (_, k) => {
                      const a = (k / 36) * Math.PI * 2 + index * 0.3;
                      const dotR = sonarRevealR * (0.72 + (k % 3) * 0.12);
                      return (
                        <circle
                          key={`pc-dot-${k}`}
                          cx={(Math.cos(a) * dotR).toFixed(1)}
                          cy={(Math.sin(a) * dotR).toFixed(1)}
                          r={3.5 + (k % 3) * 2}
                          fill={k % 3 === 0 ? BONE_WHITE : k % 2 === 0 ? SODIUM_AMBER : RAZOR_CRIMSON}
                        />
                      );
                    })}
                  </g>
                )}

                {/* Finale Only: Layered Glowing Stained-Glass Burst alongside the Radar Scan! */}
                {isLast &&
                  roseData.shards.map((sh, k) => (
                    <polygon
                      key={`fin-sh-${k}`}
                      points={sh.pts}
                      fill={sh.col}
                      stroke={CANDLE_GOLD}
                      strokeWidth={2}
                      transform={`translate(${(sh.cx + sh.dx).toFixed(1)}, ${(sh.cy + sh.dy).toFixed(1)}) rotate(${sh.rot.toFixed(1)})`}
                      opacity={sh.op * 0.72}
                    />
                  ))}
              </g>
            )}

            {/* MODE 1: RAINDROP FREEZE-SHATTER DROP — EDGE AUDIO BARS -> RUSHING CURTAIN & PUDDLE RIPPLES */}
            {incType === 1 && (
              <g>
                {/* Pre-Drop Edge Acoustic Bars Compressing Inward while Rain Suspends */}
                {t < rainShatterT + 0.12 && (
                  <g
                    opacity={
                      t < rainShatterT
                        ? 0.92
                        : clamp01(1 - (t - rainShatterT) / 0.12)
                    }
                  >
                    {Array.from({ length: 12 }, (_, k) => {
                      const y = 320 + k * 116;
                      const barLen =
                        (44 + Math.sin(k * 1.4 + index) * 28) *
                        (1 + (t / rainShatterT) * 1.1);
                      return (
                        <g key={`ac-bar-${k}`}>
                          <rect
                            x={12}
                            y={y}
                            width={barLen}
                            height={5}
                            rx={2.5}
                            fill={RAZOR_CRIMSON}
                          />
                          <rect
                            x={1068 - barLen}
                            y={y}
                            width={barLen}
                            height={5}
                            rx={2.5}
                            fill={SODIUM_AMBER}
                          />
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* Shattering Vertical Rain Curtain + Expanding Puddle-Ripple Rings */}
                {t >= rainShatterT && (
                  <g opacity={1 - rainDropP * 0.65}>
                    <line
                      x1={0}
                      y1={rainDropP * 1920}
                      x2={1080}
                      y2={rainDropP * 1920}
                      stroke={RAZOR_CRIMSON}
                      strokeWidth={26}
                      opacity={0.48}
                    />
                    <line
                      x1={0}
                      y1={rainDropP * 1920}
                      x2={1080}
                      y2={rainDropP * 1920}
                      stroke={COURTROOM_WHITE}
                      strokeWidth={5}
                    />
                    {/* Expanding Circular Puddle Ripples */}
                    {[
                      { cx: 280, cy: 1480 },
                      { cx: 790, cy: 1360 },
                      { cx: 540, cy: 1640 },
                    ].map((rp, k) => (
                      <ellipse
                        key={`pud-${k}`}
                        cx={rp.cx}
                        cy={rp.cy}
                        rx={40 + rainDropP * (280 + k * 80)}
                        ry={12 + rainDropP * (72 + k * 20)}
                        fill="none"
                        stroke={k === 1 ? SODIUM_AMBER : COURTROOM_WHITE}
                        strokeWidth={4 * (1 - rainDropP * 0.5)}
                      />
                    ))}
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: TWIN RED-GLASSES LENS APERTURE (LAWYER <-> DEVIL DUALITY) */}
            {incType === 2 && (
              <g opacity={bell * 1.15}>
                {/* Left & Right Round Crimson-Tinted Glasses Frames */}
                <circle
                  cx={lensLeftX.toFixed(1)}
                  cy={lensY.toFixed(1)}
                  r={lensR.toFixed(1)}
                  fill="none"
                  stroke={DAREDEVIL_CRIMSON}
                  strokeWidth={22 * (1 - lensGrowP * 0.45)}
                  opacity={0.62}
                />
                <circle
                  cx={lensLeftX.toFixed(1)}
                  cy={lensY.toFixed(1)}
                  r={lensR.toFixed(1)}
                  fill="none"
                  stroke={COURTROOM_WHITE}
                  strokeWidth={5}
                />
                <circle
                  cx={lensRightX.toFixed(1)}
                  cy={lensY.toFixed(1)}
                  r={lensR.toFixed(1)}
                  fill="none"
                  stroke={DAREDEVIL_CRIMSON}
                  strokeWidth={22 * (1 - lensGrowP * 0.45)}
                  opacity={0.62}
                />
                <circle
                  cx={lensRightX.toFixed(1)}
                  cy={lensY.toFixed(1)}
                  r={lensR.toFixed(1)}
                  fill="none"
                  stroke={COURTROOM_WHITE}
                  strokeWidth={5}
                />
                {/* Sharp Metallic Nose-Bridge Glint between the two round frames */}
                {t < 0.52 && (
                  <g opacity={1 - t / 0.52}>
                    <line
                      x1={485}
                      y1={lensY}
                      x2={595}
                      y2={lensY}
                      stroke={COURTROOM_WHITE}
                      strokeWidth={7}
                      strokeLinecap="round"
                    />
                    <polygon
                      points="460,790 540,778 620,790 540,802"
                      fill={PURE_WHITE}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: STAINED-GLASS CATHEDRAL MOSAIC SHATTER — ROSE-WINDOW FRACTURES & TUMBLING SHARDS */}
            {incType === 3 && (
              <g>
                {/* Glowing Gothic Rose-Window Fracture Grid */}
                {t < glassShatterT + 0.18 && (
                  <g
                    transform="translate(540, 920)"
                    fill="none"
                    stroke={CANDLE_GOLD}
                    opacity={
                      t < glassShatterT
                        ? 0.94
                        : clamp01(1 - (t - glassShatterT) / 0.18)
                    }
                  >
                    <circle r={290} strokeWidth={5} />
                    <circle r={620} strokeWidth={4} stroke={CATHEDRAL_RUBY} />
                    {Array.from({ length: 12 }, (_, s) => {
                      const a = (s / 12) * Math.PI * 2 + index * 0.25;
                      return (
                        <line
                          key={`rw-sp-${s}`}
                          x1={0}
                          y1={0}
                          x2={(Math.cos(a) * 1240).toFixed(1)}
                          y2={(Math.sin(a) * 1240).toFixed(1)}
                          stroke={s % 2 === 0 ? CANDLE_GOLD : CATHEDRAL_RUBY}
                          strokeWidth={3.5}
                        />
                      );
                    })}
                  </g>
                )}

                {/* Tumbling Ruby, Violet & Gold Stained-Glass Shards blowing toward lens */}
                {roseData.shards.map((sh, k) => (
                  <polygon
                    key={`rw-sh-${k}`}
                    points={sh.pts}
                    fill={sh.col}
                    stroke={CANDLE_GOLD}
                    strokeWidth={2.2}
                    transform={`translate(${(sh.cx + sh.dx).toFixed(1)}, ${(sh.cy + sh.dy).toFixed(1)}) rotate(${sh.rot.toFixed(1)})`}
                    opacity={sh.op}
                  />
                ))}
              </g>
            )}

            {/* MODE 4: TWIN BILLY-CLUB RICOCHET & TAUT-WIRE BOWSTRING WHIP */}
            {incType === 4 && (
              <g>
                {/* Stretched Steel Grappling Cable pulling taut between batons then snapping! */}
                {t < 0.78 && (
                  <g opacity={t < wireSnapT ? 0.95 : clamp01((0.78 - t) / 0.36)}>
                    {(() => {
                      const slack =
                        t < wireSnapT
                          ? Math.sin((1 - t / wireSnapT) * Math.PI) * 180
                          : Math.sin((t - wireSnapT) * 28) * 35;
                      const mx = (b1x + b2x) / 2 + slack;
                      const my = (b1y + b2y) / 2 - slack * 0.4;
                      const d = `M ${b1x.toFixed(1)} ${b1y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b2x.toFixed(1)} ${b2y.toFixed(1)}`;
                      return (
                        <>
                          <path
                            d={d}
                            fill="none"
                            stroke={RAZOR_CRIMSON}
                            strokeWidth={14}
                            opacity={0.42}
                          />
                          <path
                            d={d}
                            fill="none"
                            stroke={COURTROOM_WHITE}
                            strokeWidth={4}
                          />
                        </>
                      );
                    })()}

                    {/* Two 3D-Shaded Spinning Crimson Billy Clubs */}
                    <BillyClub3D
                      id={`l-${index}`}
                      x={b1x}
                      y={b1y}
                      rot={frame * 46}
                      scale={1.08}
                    />
                    <BillyClub3D
                      id={`r-${index}`}
                      x={b2x}
                      y={b2y}
                      rot={-frame * 46}
                      scale={1.08}
                    />

                    {/* Metallic White-Orange Ricochet Spark Bursts at Border Impact Points */}
                    {batonFlyP > 0.38 &&
                      [
                        { x: 45, y: 850 },
                        { x: 1035, y: 1070 },
                      ].map((sp, sIdx) => (
                        <g
                          key={`bc-sp-${sIdx}`}
                          opacity={clamp01(1 - (batonFlyP - 0.38) / 0.62)}
                        >
                          {Array.from({ length: 8 }, (_, k) => {
                            const a =
                              (sIdx === 0 ? -1.1 : Math.PI - 1.1) +
                              (k / 7) * 2.2;
                            const d0 = 16 + (batonFlyP - 0.38) * 120;
                            const d1 = d0 + 68;
                            return (
                              <line
                                key={k}
                                x1={(sp.x + Math.cos(a) * d0).toFixed(1)}
                                y1={(sp.y + Math.sin(a) * d0).toFixed(1)}
                                x2={(sp.x + Math.cos(a) * d1).toFixed(1)}
                                y2={(sp.y + Math.sin(a) * d1).toFixed(1)}
                                stroke={k % 2 === 0 ? PURE_WHITE : FLUORESCENT_WARM}
                                strokeWidth={3.2}
                                strokeLinecap="round"
                              />
                            );
                          })}
                        </g>
                      ))}
                  </g>
                )}
              </g>
            )}

            {/* MODE 5: BLINDFOLD FABRIC PEEL & TACTILE BRAILLE DOT-MATRIX REVEAL */}
            {incType === 5 && (
              <g opacity={bell * 1.1}>
                {(() => {
                  const xTop =
                    side > 0
                      ? peelFront + peelSlant
                      : 1080 - peelFront - peelSlant;
                  const xBot = side > 0 ? peelFront : 1080 - peelFront;
                  return (
                    <>
                      {/* Dark Linen Blindfold Edge Band */}
                      <polygon
                        points={`${(xTop - 110).toFixed(1)},-20 ${(xTop + 25).toFixed(1)},-20 ${(xBot + 25).toFixed(1)},1940 ${(xBot - 110).toFixed(1)},1940`}
                        fill="#0A090D"
                        opacity={0.86}
                      />
                      <line
                        x1={xTop.toFixed(1)}
                        y1={-20}
                        x2={xBot.toFixed(1)}
                        y2={1940}
                        stroke={RAZOR_CRIMSON}
                        strokeWidth={8}
                        opacity={0.8}
                      />
                      {/* Glowing Embossed Tactile Braille-Inspired Dot-Matrix Trailing the Seam */}
                      {Array.from({ length: 18 }, (_, r) => {
                        const ry = 80 + r * 102;
                        const rx = xTop + (xBot - xTop) * (ry / 1920);
                        const pattern = (r + index) % 4;
                        return (
                          <g key={`br-${r}`} fill={BONE_WHITE}>
                            <circle
                              cx={(rx - 22 * side).toFixed(1)}
                              cy={ry}
                              r={4.2}
                              opacity={0.9}
                            />
                            {pattern !== 1 && (
                              <circle
                                cx={(rx - 44 * side).toFixed(1)}
                                cy={ry}
                                r={3.4}
                                fill={SODIUM_AMBER}
                                opacity={0.85}
                              />
                            )}
                            {pattern !== 2 && (
                              <circle
                                cx={(rx - 22 * side).toFixed(1)}
                                cy={ry + 22}
                                r={3.6}
                                fill={RAZOR_CRIMSON}
                                opacity={0.9}
                              />
                            )}
                            {pattern === 0 && (
                              <circle
                                cx={(rx - 44 * side).toFixed(1)}
                                cy={ry + 22}
                                r={3.2}
                                opacity={0.8}
                              />
                            )}
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </g>
            )}

            {/* MODE 6: FLUORESCENT HALLWAY POWER-BLACKOUT CUT — REALISTIC SODIUM FLICKER CONE */}
            {incType === 6 && t < blackoutOnT + 0.16 && (
              <g>
                {/* Pitch-Crimson Silhouette Blackout Frame right before lights slam back on */}
                {t >= 0.33 && t < blackoutOnT && (
                  <rect
                    x={0}
                    y={0}
                    width={1080}
                    height={1920}
                    fill={RUBY_DEEP}
                    opacity={0.78}
                  />
                )}
                {/* Flickering Overhead Hallway Sodium Lamp */}
                <g opacity={blackoutFlicker * 0.78}>
                  <rect
                    x={310}
                    y={16}
                    width={460}
                    height={14}
                    rx={6}
                    fill={FLUORESCENT_WARM}
                  />
                  <polygon
                    points="310,30 770,30 1040,1780 40,1780"
                    fill={SODIUM_AMBER}
                    opacity={0.24}
                  />
                </g>
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP RESTRAINED CRIMSON-AMBER IMPACT POP ON SIGNATURE DETONATIONS (ZERO STROBE SPAM) */}
      {!isFirst &&
        ((incType === 0 && frame >= 2 && frame < 6) ||
          (incType === 1 && frame >= 3 && frame < 7) ||
          (incType === 4 && frame >= 4 && frame < 8) ||
          (incType === 6 && frame >= 4 && frame < 8)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 6 ? FLUORESCENT_WARM : RAZOR_CRIMSON,
              mixBlendMode: "screen",
              opacity:
                0.36 *
                (1 -
                  clamp01(
                    (frame -
                      (incType === 0 ? 2 : incType === 1 ? 3 : 4)) /
                      4.2,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const DaredevilWorldOnFire: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={NOIR_OBSIDIAN}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);