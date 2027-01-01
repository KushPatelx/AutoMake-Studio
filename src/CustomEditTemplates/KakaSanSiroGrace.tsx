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
const DROP_EVERY = 4; // every Nth beat hits as a heavenly bass drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // disciplined bass recoil & impact vibration multiplier
const AURA = 1.25; // cathedral god-rays, floodlights, 3D particles & golden aura intensity

// ============================================================================
// KAKÁ SAN SIRO PALETTE: Obsidian, Rossoneri Crimson, Ballon d'Or Gold, Celestial White
// ============================================================================
const SAN_SIRO_OBSIDIAN = "#050304";
const ROSSONERI_RED = "#D61A2A";
const ROSSONERI_DEEP = "#5E0710";
const BALLON_GOLD = "#F5C542";
const GOLD_DEEP = "#7A5208";
const CELESTIAL_WHITE = "#FAFCFF";
const MIST_SILVER = "#CBD5E1";

// Smooth 10-frame overlap for graceful, high-impact non-fade transitions
const OVERLAP_FRAMES = 10;

// 6 Diverse Non-Fade Overlap Transitions:
// 0: Rossoneri Vertical Shutter Wipe (AC Milan crimson-black architectural panels + gold seams)
// 1: 3D Classic 2007 UCL Starball Curve (Rotating 3D starball + golden slipstream -> radial reveal)
// 2: Gliding Speed-Ghost Whip-Pass (Effortless sprint whip-glide + crimson/white speed ghosts)
// 3: Celestial God-Ray Curtain Sweep (Descending golden-white diagonal cathedral beam unveil)
// 4: Golden Finesse Crescent Arc (Tapered gold-white curler blade slicing diagonally + sparks)
// 5: 3D Regal Card Lift & Orbital Depth (3D rotateY entry + stacked depth parallax + Z-space dust)
const ORDER = [0, 1, 2, 4, 3, 5];

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t * t;
const easeIO = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

type Pt = { x: number; y: number };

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

/**
 * Selects transition mode per cut; the final Ballon d'Or climax shot always unveils via
 * the Celestial God-Ray Curtain Sweep (Mode 3) when total > 2.
 */
const transitionAt = (i: number, total: number): number => {
  if (total > 2 && i === total - 1) return 3;
  return ORDER[(Math.max(1, i) - 1) % ORDER.length];
};

// ============================================================================
// 3D CLASSIC 2007 ATHENS UCL STARBALL (ROTATING SHADED SPHERE WITH STAR PANELS)
// ============================================================================
const PHI = 1.6180339;
const STAR_VERTS: number[][] = [-1, 1]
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

const UCLStarball2007: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  rot: number;
  op?: number;
}> = ({ id, x, y, r, rot, op = 1 }) => {
  if (r <= 2 || op <= 0.01) return null;

  const ax = (rot * Math.PI) / 180;
  const ay = ax * 0.65;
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
        <radialGradient id={`kaka-ball-${id}`} cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor={CELESTIAL_WHITE} />
          <stop offset="56%" stopColor="#E5EAF2" />
          <stop offset="100%" stopColor="#64748B" />
        </radialGradient>
        <radialGradient id={`kaka-shade-${id}`} cx="30%" cy="26%" r="76%">
          <stop offset="0%" stopColor={CELESTIAL_WHITE} stopOpacity="0.45" />
          <stop offset="54%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#050304" stopOpacity="0.74" />
        </radialGradient>
        <clipPath id={`kaka-clip-${id}`}>
          <circle cx="0" cy="0" r="100" />
        </clipPath>
      </defs>

      {/* Silky Golden Slipstream Halo */}
      <circle r={120} fill={BALLON_GOLD} opacity={0.22} />

      {/* Silver-White Classic Match Ball Sphere */}
      <circle r={100} fill={`url(#kaka-ball-${id})`} />

      {/* Rotating 2007 UCL Crimson & Gold Star Panels */}
      <g clipPath={`url(#kaka-clip-${id})`}>
        {STAR_VERTS.map((v, i) => {
          const sv = spin(v);
          if (sv[2] < 0.08) return null;

          // Build clean orthonormal tangent basis (a, b) around vertex v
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

          const pts = Array.from({ length: 10 }, (_, k) => {
            const ang = (k * Math.PI) / 5;
            const rad = k % 2 === 0 ? 0.43 : 0.19;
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

          const isCrimsonPanel = i % 2 === 0;
          return (
            <polygon
              key={i}
              points={pts}
              fill={isCrimsonPanel ? ROSSONERI_RED : "#140D10"}
              stroke={BALLON_GOLD}
              strokeWidth={2.4}
            />
          );
        })}
      </g>

      {/* Spherical Rim Lighting & Metallic Specular */}
      <circle r={100} fill={`url(#kaka-shade-${id})`} />
      <circle
        r={99}
        fill="none"
        stroke={BALLON_GOLD}
        strokeWidth={3.2}
        opacity={0.86}
      />
    </g>
  );
};

// ============================================================================
// GOLDEN FINESSE CRESCENT CURVE GEOMETRY (MODE 4)
// ============================================================================
const finesseCurvePt = (q: number, dir: number): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * -180 +
    3 * m * m * q * 620 +
    3 * m * q * q * 920 +
    q * q * q * 1260;
  const y =
    m * m * m * 1720 +
    3 * m * m * q * 1240 +
    3 * m * q * q * 560 +
    q * q * q * 220;
  return { x: dir > 0 ? x : 1080 - x, y };
};

/**
 * Generates a sleek tapered golden curler blade polygon along the finesse curve.
 */
const finesseCrescentPoly = (
  tail: number,
  head: number,
  maxWidth: number,
  dir: number,
): string => {
  if (head <= tail + 0.005) return "";
  const up: string[] = [];
  const down: string[] = [];
  const steps = 26;

  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const q = tail + (head - tail) * k;
    const a = finesseCurvePt(Math.max(0, q - 0.012), dir);
    const b = finesseCurvePt(Math.min(1, q + 0.012), dir);
    const p = finesseCurvePt(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.25)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }

  return up.concat(down).join(" ");
};

// ============================================================================
// MAIN KAKÁ SAN SIRO GRACE SCENE (ZERO-LAG 60FPS, NON-CROP CONTAIN FRAMING)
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
  const brandName = brand.name || "KAKÁ // 22";

  // ==========================================================================
  // 00. 3-ACT VISUAL PROGRESSION (San Siro Night -> Solo Glide -> Ballon d'Or Climax)
  // ==========================================================================
  const storyProg = total > 1 ? index / (total - 1) : 1;
  const act: 1 | 2 | 3 =
    isLast || storyProg >= 0.7 ? 3 : storyProg >= 0.34 ? 2 : 1;
  const isNightAct = act === 1;
  const isGlideAct = act === 2;
  const isCelestialAct = act === 3;

  const actAccent = isCelestialAct
    ? BALLON_GOLD
    : isGlideAct
      ? ROSSONERI_RED
      : BALLON_GOLD;
  const accent = brand.color || actAccent;

  // ==========================================================================
  // 01. HYBRID BEAT CLOCK & PRE-DROP TENSION BUILD-UP
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.2), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 6.8) : 0;

  // 7-frame pre-drop inhale: subtle zoom pull-back + slight dim before heavenly drop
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
      : interpolate(
          frame,
          [duration, duration + OVERLAP_FRAMES],
          [0, 1],
          CLAMP,
        );
  const side = index % 2 === 0 ? 1 : -1;

  // Selective 3D Orbital Depth shots on Mode 5 cuts
  const isRegal3DShot = incType === 5 && !isLast;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 1: 3D Classic 2007 UCL Starball curved finesse trajectory (hits lens at t = 0.45)
  const ballHitT = 0.45;
  const ballFlyP = clamp01(t / 0.82);
  const ballX =
    540 +
    (1 - easeOut(ballFlyP)) * 490 * side +
    Math.sin(ballFlyP * Math.PI * 1.15) * 145 * -side;
  const ballY =
    1760 - easeOut(ballFlyP) * 840 - Math.sin(ballFlyP * Math.PI) * 190;
  const ballR = 46 + easeIn(clamp01(t / 0.74)) * 420;
  const ballImpactP = clamp01((t - ballHitT) / (1 - ballHitT));
  const ballRevealR = t < ballHitT ? 0 : easeOut(ballImpactP) * 1760;

  // Mode 3: Celestial God-Ray Curtain Sweep diagonal front coordinate
  const curtainFront = interpolate(e, [0, 1], [-580, 1680], CLAMP);
  const curtainSlope = 420;

  // Mode 4: Golden Finesse Crescent Arc sweep progress
  const arcHead = easeOut(clamp01(t * 1.18));
  const arcTail = easeIO(clamp01((t - 0.16) / 0.84));
  const diagReveal = interpolate(easeOut(t), [0, 1], [-520, 1620], CLAMP);

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Rossoneri Vertical Shutter Wipe (5 architectural Milan panels)
      const w = 216;
      const d = [0, 1, 2, 3, 4]
        .map((k) => {
          const delay = k * 0.08;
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
    } else if (incType === 1) {
      // 3D Classic 2007 UCL Starball Curve -> smooth circular reveal from curve hit point
      clipPath = `circle(${ballRevealR.toFixed(1)}px at ${ballX.toFixed(1)}px ${ballY.toFixed(1)}px)`;
      if (t < ballHitT) opacity = 0;
      sc = 1 + (1 - easeOut(ballImpactP)) * 0.15;
      bright = 1 + (1 - ballImpactP) * 0.36;
    } else if (incType === 2) {
      // Gliding Speed-Ghost Whip-Pass (effortless horizontal/diagonal Kaká sprint)
      const rem = 1 - easeOut(t);
      tx = rem * 1080 * side;
      ty = -Math.sin(rem * Math.PI) * 145 + rem * 180;
      rot = rem * 7.5 * side;
      sc = 1 + rem * 0.14;
      bright = 1 + bell * 0.25;
    } else if (incType === 3) {
      // Celestial God-Ray Curtain Sweep (diagonal descending golden-white unveil)
      if (side > 0) {
        clipPath = `polygon(-420px 0px, ${(curtainFront + curtainSlope).toFixed(1)}px 0px, ${curtainFront.toFixed(1)}px 1920px, -420px 1920px)`;
      } else {
        const inv = 1080 - curtainFront;
        clipPath = `polygon(${(inv - curtainSlope).toFixed(1)}px 0px, 1500px 0px, 1500px 1920px, ${inv.toFixed(1)}px 1920px)`;
      }
      sc = 1 + (1 - e) * 0.12;
      bright = 1 + bell * 0.3;
    } else if (incType === 4) {
      // Golden Finesse Crescent Arc diagonal slice unveil
      if (side > 0) {
        clipPath = `polygon(-380px 1920px, -380px 0px, ${(diagReveal - 240).toFixed(1)}px 0px, ${(diagReveal + 340).toFixed(1)}px 1920px)`;
      } else {
        const inv = 1080 - diagReveal;
        clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 240).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
      }
      sc = 1 + (1 - easeOut(t)) * 0.14;
      rot = (1 - easeOut(t)) * -4.5 * side;
    } else if (incType === 5) {
      // 3D Regal Card Lift & Orbital Depth entry
      const rem = 1 - easeOut(t);
      flipY = rem * 78 * side;
      flipX = rem * 12 * side;
      tx = rem * 340 * side;
      ty = -bell * 90;
      sc = 0.9 + easeOut(t) * 0.1 + bell * 0.05;
      opacity = smooth(clamp01(t * 2.2));
    }
  }

  // Graceful outgoing motion matched cleanly to the upcoming transition
  if (exit > 0) {
    if (nxtType === 2) {
      tx -= easeIn(exit) * 580 * side;
      ty -= easeIn(exit) * 110;
      rot -= easeIn(exit) * 6 * side;
    } else if (nxtType === 1 || nxtType === 3) {
      sc *= 1 + easeIn(exit) * 0.09;
      bright *= 1 - exit * 0.22;
    } else {
      sc *= 1 + easeIn(exit) * 0.07;
      bright *= 1 - exit * 0.24;
    }
  }

  // ==========================================================================
  // 03. EFFORTLESS GLIDE CAMERA + ZERO-LATENCY BASS RECOIL & SMOOTH VIBRATION
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Silky fast-slow-fast velocity ramp (extra fluid during Act 2 Solo Run Era)
  const drift = isGlideAct
    ? interpolate(u, [0, 0.2, 0.8, 1], [0, 0.44, 0.56, 1], CLAMP)
    : interpolate(u, [0, 0.25, 0.75, 1], [0, 0.46, 0.54, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 205, mass: 0.66 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 95 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 75 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -48 + Math.pow(exit, 2.3) * 48;
  const swerveR = enterArc * 2.6 * side - Math.pow(exit, 2.3) * 2.8 * side;

  // Confident non-crop contain framing; Finale performs a slow majestic push-in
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
  const ang = random(`kaka-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`kaka-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`kaka-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`kaka-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency bass recoil (cosine impulse peaks at exact hitAge === 0)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.2 : 2.7));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.14 : 1.44)) * thumpDecay;
  const thumpPow = (isDrop ? 28 : 9.5) * SHAKE;
  const thumpX = Math.cos(ang) * 0.72 * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.48 + 0.58) * thumpWave * thumpPow;

  // 2) Impact transition tremor synced to Starball Hit (frame 4), Whip-Pass & Crescent
  const impactAge = !isFirst
    ? incType === 1
      ? frame - 4
      : incType === 2 || incType === 4
        ? frame
        : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops & impact transitions
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.2) : 0;
  const vibAmp = (17 * vibDecay + impactVib * 14) * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.4) * 0.68 + Math.sin(hitAge * 3.95 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.8 + 0.65) * 0.68 + Math.sin(hitAge * 4.5 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.15) * 0.7 + Math.sin(hitAge * 3.65 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Effortless gliding float between beats (stabilizes during pre-drop inhale)
  const calm = 1 - build * 0.82;
  const floatX = Math.sin(g * 0.068 + index * 1.2) * 3.6 * calm;
  const floatY = Math.cos(g * 0.06 + index * 1.5) * 3.6 * calm;
  const floatR = Math.sin(g * 0.048 + index) * 0.3 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    (thumpWave * (isDrop ? 1.75 : 0.45) * beatDir +
      vibWaveR * (1.2 * vibDecay + impactVib * 0.85) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  const vibSkew =
    (vibWaveR * vibDecay * 0.9 * beatDir +
      impactVib * 0.65 * side +
      (wipe && incType === 2 ? (1 - easeOut(t)) * 5 * side : 0)) *
    SHAKE;

  // Pre-drop inhale (-build * 0.036) -> Heavenly zoom lift on drop
  const punch = kick * 0.03 + drop * 0.092 + impactVib * 0.038 - build * 0.036;
  const activeScale = (isRegal3DShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 5 Regal Card-Lift shots
  const orbitRy = isRegal3DShot ? (-14 + drift * 28) * side : 0;
  const orbitRx = isRegal3DShot ? 7 - drift * 14 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = isRegal3DShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`;

  // 3-Act Mature Cinematic Grade (never negative invert(1))
  const actGrade = isNightAct
    ? "contrast(1.38) saturate(0.92)" // Act 1: Moody San Siro Night Era
    : isGlideAct
      ? "contrast(1.42) saturate(1.16)" // Act 2: Effortless Glide / Solo Run
      : "contrast(1.36) saturate(1.18)"; // Act 3: 2007 Ballon d'Or Celestial Warmth
  const grade = `${actGrade} brightness(${(0.96 + kick * 0.05 + drop * 0.2 - build * 0.14).toFixed(2)})`;

  // Restrained Rossoneri Crimson (-X) & Ballon d'Or Gold (+X) Chromatic Split on drops
  const split = drop * 32 + impactVib * 16;

  // Non-crop hero framing (preserves full portrait cleanly over quarter-res blurred backdrop)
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
  // 04. SIGNATURE KAKÁ FX: FLOODLIGHTS, GOD-RAYS, RAIN STREAKS & GOLDEN STARDUST
  // ==========================================================================
  // 1) Faint Diagonal San Siro Stadium Rain / Wind Streaks (edges only, strongest in Act 1 & 2)
  const showRain = isNightAct || isGlideAct;
  const rainStreaks = showRain
    ? Array.from({ length: 16 }, (_, i) => {
        const seed = i * 79 + index * 31;
        const isLeft = i % 2 === 0;
        const speed = 32 + (i % 4) * 12;
        const travel = (g * speed + random(`kr-y-${seed}`) * 2140) % 2260;
        const baseX = isLeft
          ? -30 + random(`kr-x-${seed}`) * 250
          : 860 + random(`kr-x-${seed}`) * 250;
        const x = baseX - travel * 0.14;
        const y = -120 + travel;
        const len = 46 + (i % 4) * 24;
        return {
          x,
          y,
          len,
          op: (isNightAct ? 0.24 : 0.14) + drop * 0.12,
        };
      })
    : [];

  // 2) 24 Border-Biased Floating Ballon d'Or Stardust & Rossoneri Sparks (center 100% clear)
  const stardust = Array.from({ length: 24 }, (_, i) => {
    const seed = i * 97 + index * 43;
    const isLeft = i % 2 === 0;
    const speed = isCelestialAct
      ? 4.2 + (i % 4) * 2.2 + drop * 8
      : 7.2 + (i % 5) * 3.0 + drop * 12;
    const y = 2000 - ((g * speed + random(`kd-y-${seed}`) * 2100) % 2140);
    const x =
      (isLeft
        ? 14 + random(`kd-x-${seed}`) * 188
        : 878 + random(`kd-x-${seed}`) * 188) +
      Math.sin(g * 0.042 + i * 1.6) * 28;
    const r = isCelestialAct ? 2.2 + (i % 4) * 1.25 : 1.7 + (i % 4) * 1.1;
    const col = isCelestialAct
      ? i % 3 === 0
        ? CELESTIAL_WHITE
        : BALLON_GOLD
      : isGlideAct
        ? i % 3 === 0
          ? ROSSONERI_RED
          : i % 2 === 0
            ? BALLON_GOLD
            : CELESTIAL_WHITE
        : i % 3 === 0
          ? MIST_SILVER
          : i % 2 === 0
            ? ROSSONERI_RED
            : BALLON_GOLD;
    return { x, y, r, col, tail: isCelestialAct ? speed * 1.6 : speed * 2.4 };
  });

  // 3) One-way Golden Floodlight Ring strictly on drops & Starball lens hit
  const ringAge =
    !isFirst && incType === 1 && frame >= 4 && frame < 19
      ? frame - 4
      : isDrop && hitAge < 15
        ? hitAge
        : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));

  // 4) Sleek Golden-White Anamorphic Floodlight Streak on drops & climax cuts
  const flareOpacity = Math.min(
    0.88,
    (drop * 0.78 +
      impactVib * 0.62 +
      (isGlideAct ? kick * 0.24 : 0) +
      (isLast ? 0.36 + kick * 0.22 : 0) +
      (wipe && (incType === 1 || incType === 3 || incType === 4)
        ? bell * 0.7
        : 0)) *
      AURA,
  );

  // Mid-Act Solo Run Speed Ghost intensity (active during Mode 2 whip-pass & Act 2 beats)
  const whipGhostPower =
    wipe && incType === 2
      ? bell * 0.92
      : isGlideAct && (drop > 0.14 || kick > 0.45)
        ? Math.max(drop * 0.62, kick * 0.34)
        : 0;

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* MODE 2: TRANSLUCENT CRIMSON & WHITE SPEED-GHOST AFTERIMAGES BEHIND GLIDING CARD */}
      {wipe &&
        incType === 2 &&
        t < 0.86 &&
        [2, 1].map((k) => {
          const lag = k * 0.16;
          const gOp = clamp01((0.86 - t) * 1.25) * (0.38 - k * 0.1);
          return (
            <AbsoluteFill
              key={`kaka-whip-ghost-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: gOp,
                transform: `translate(${(tx * (1 + lag)).toFixed(1)}px, ${(ty * (1 + lag)).toFixed(1)}px) rotate(${(rot * (1 + lag * 0.5)).toFixed(2)}deg) scale(${(sc * (1 + k * 0.015)).toFixed(3)})`,
              }}
            >
              {photo(
                k === 1
                  ? "grayscale(1) sepia(1) saturate(6) hue-rotate(-52deg) brightness(0.75)"
                  : "grayscale(1) contrast(1.45) brightness(0.95)",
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
          boxShadow:
            wipe && incType === 5
              ? `inset 0 0 0 3.5px ${BALLON_GOLD}, 0 22px 54px rgba(0,0,0,0.85)`
              : undefined,
        }}
      >
        <AbsoluteFill
          style={{ backgroundColor: SAN_SIRO_OBSIDIAN, overflow: "hidden" }}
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
                isNightAct
                  ? "blur(7px) brightness(0.36) saturate(0.88)"
                  : isCelestialAct
                    ? "blur(7px) brightness(0.45) saturate(1.18)"
                    : "blur(7px) brightness(0.4) saturate(1.14)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle 3-Act Backdrop Tone Wash */}
          <AbsoluteFill
            style={{
              background: isCelestialAct
                ? `radial-gradient(ellipse at 50% 24%, ${BALLON_GOLD}52 0%, ${ROSSONERI_DEEP}3c 56%, ${SAN_SIRO_OBSIDIAN}dd 100%)`
                : isGlideAct
                  ? `linear-gradient(145deg, ${ROSSONERI_DEEP}6e 0%, transparent 45%, ${GOLD_DEEP}58 100%)`
                  : `radial-gradient(ellipse at 50% 38%, ${ROSSONERI_DEEP}62 0%, ${SAN_SIRO_OBSIDIAN}e0 76%)`,
              opacity: 0.72,
              pointerEvents: "none",
            }}
          />

          {/* ALL-ACT ROYAL SAN SIRO AURA GLOW BEHIND PLAYER (EVOLVES ACROSS ACTS) */}
          <AbsoluteFill
            style={{
              background: isCelestialAct
                ? isLast
                  ? `radial-gradient(circle at 50% 40%, ${CELESTIAL_WHITE}70 0%, ${BALLON_GOLD}66 28%, ${ROSSONERI_RED}24 54%, transparent 78%)`
                  : `radial-gradient(circle at 50% 38%, ${CELESTIAL_WHITE}55 0%, ${BALLON_GOLD}58 32%, ${ROSSONERI_RED}22 58%, transparent 80%)`
                : isGlideAct
                  ? `radial-gradient(circle at 50% 44%, ${BALLON_GOLD}52 0%, ${ROSSONERI_RED}48 34%, transparent 76%)`
                  : `radial-gradient(circle at 50% 44%, ${BALLON_GOLD}3c 0%, ${ROSSONERI_RED}40 36%, transparent 74%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                1,
                ((isCelestialAct ? 0.68 : isGlideAct ? 0.56 : 0.46) +
                  kick * 0.24 +
                  drop * 0.28) *
                  AURA,
              ),
              transform: `scale(${(1 + Math.sin(g * 0.06) * 0.05 + kick * 0.05 + drop * 0.08).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* NON-CROP HERO PORTRAIT + 3D DEPTH PARALLAX + MID-ACT SPEED GHOSTS */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 5: Stacked 3D Regal Depth Parallax Layers */}
            {isRegal3DShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`kaka-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.85).toFixed(1)}px, ${(orbitRx * k * 1.85).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.46 - k * 0.12,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.42) saturate(1.18)")}
                </AbsoluteFill>
              ))}

            {/* Act 2 Solo Run Era: Trailing Crimson-Gold Effortless Speed Ghost */}
            {whipGhostPower > 0.12 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: whipGhostPower * 0.34,
                  transform: `translate(${(-side * (26 + whipGhostPower * 34)).toFixed(1)}px, 0px) scale(1.02)`,
                  pointerEvents: "none",
                }}
              >
                {photo(
                  "grayscale(1) sepia(1) saturate(5.2) hue-rotate(-36deg) brightness(0.8)",
                )}
              </AbsoluteFill>
            )}

            {photo(grade)}

            {/* Crisp Drop Impact Zoom-Echo */}
            {isDrop && hitAge < 7 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.32,
                  transform: `scale(${(1.035 + hitAge * 0.015).toFixed(3)})`,
                  transformOrigin: "50% 44%",
                }}
              >
                {photo("contrast(1.36) brightness(0.88)")}
              </AbsoluteFill>
            )}

            {/* Restrained Rossoneri Crimson (-X) & Ballon d'Or Gold (+X) Chromatic Split on Drops */}
            {split > 8 && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.35, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(5.8) hue-rotate(-52deg) brightness(0.75)",
                  )}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.34, split * 0.009),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    "grayscale(1) sepia(1) saturate(4.8) hue-rotate(-4deg) brightness(0.82)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* 3-Act Edge Lighting Atmosphere */}
          <AbsoluteFill
            style={{
              background: isCelestialAct
                ? `linear-gradient(155deg, ${BALLON_GOLD}52 0%, transparent 38%, transparent 64%, ${CELESTIAL_WHITE}3c 100%)`
                : isGlideAct
                  ? `linear-gradient(135deg, ${ROSSONERI_RED}50 0%, transparent 36%, transparent 62%, ${BALLON_GOLD}4a 100%)`
                  : `linear-gradient(150deg, ${ROSSONERI_RED}42 0%, transparent 38%, transparent 66%, ${BALLON_GOLD}32 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(1, (0.42 + kick * 0.24 + drop * 0.3) * AURA),
              pointerEvents: "none",
            }}
          />

          {/* Moody San Siro Vignette (tightens subtly during pre-drop inhale) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 44%, transparent ${(48 - build * 7).toFixed(1)}%, rgba(5,3,4,${(0.45 + build * 0.14).toFixed(2)}) 78%, rgba(2,1,2,0.92) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* SVG FX: SAN SIRO FLOODLIGHTS, CATHEDRAL GOD-RAYS, RAIN, Z-DUST & STARDUST */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <linearGradient
                  id={`kaka-flood-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={CELESTIAL_WHITE}
                    stopOpacity="0.52"
                  />
                  <stop
                    offset="52%"
                    stopColor={isCelestialAct ? BALLON_GOLD : MIST_SILVER}
                    stopOpacity="0.16"
                  />
                  <stop offset="100%" stopColor={BALLON_GOLD} stopOpacity="0" />
                </linearGradient>
                <linearGradient
                  id={`kaka-godray-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={CELESTIAL_WHITE}
                    stopOpacity="0.62"
                  />
                  <stop
                    offset="48%"
                    stopColor={BALLON_GOLD}
                    stopOpacity="0.28"
                  />
                  <stop offset="100%" stopColor={BALLON_GOLD} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* 1. SUBTLE SAN SIRO OVERHEAD STADIUM FLOODLIGHT CONES */}
              {[-1, 1].map((s) => {
                const sway = Math.sin(g * 0.028 + s) * 68;
                const x = 540 + s * 465;
                return (
                  <polygon
                    key={`flood-${s}`}
                    points={`${x - 24},-20 ${x + 24},-20 ${(x - s * 255 + sway + 165).toFixed(1)},1460 ${(x - s * 255 + sway - 165).toFixed(1)},1460`}
                    fill={`url(#kaka-flood-${index})`}
                    opacity={Math.min(
                      1,
                      (isGlideAct ? 0.2 + kick * 0.22 : 0.16 + drop * 0.2) *
                        AURA,
                    )}
                  />
                );
              })}

              {/* 1B. ROTATING SAN SIRO ROYAL AURA HALO RINGS (PERIMETER FRAMING, ZERO FACE CLUTTER) */}
              <g fill="none" strokeLinecap="round">
                {[0, 1, 2].map((k) => {
                  const ringR =
                    575 +
                    k * 72 +
                    Math.sin(g * 0.065 + k * 1.4) * 14 +
                    kick * 10 +
                    drop * 18;
                  const ringCol =
                    k === 0
                      ? BALLON_GOLD
                      : k === 1
                        ? CELESTIAL_WHITE
                        : isCelestialAct
                          ? BALLON_GOLD
                          : ROSSONERI_RED;
                  return (
                    <circle
                      key={`aura-ring-${k}`}
                      cx={540}
                      cy={960}
                      r={ringR}
                      stroke={ringCol}
                      strokeWidth={k === 1 ? 2.2 : 4.5 + drop * 2.5}
                      strokeDasharray={`${500 - k * 95} ${320 + k * 70}`}
                      strokeDashoffset={
                        g * (4.5 - k * 1.1) * (k % 2 === 0 ? 1 : -1)
                      }
                      opacity={Math.min(
                        0.85,
                        ((k === 1 ? 0.26 : 0.34) + kick * 0.14 + drop * 0.22) *
                          AURA,
                      )}
                    />
                  );
                })}
              </g>

              {/* 2. CATHEDRAL GOD-RAYS (SUBTLE IN ACT 2 GLIDE, FULL CELESTIAL RADIANCE IN ACT 3) */}
              {(isCelestialAct || isGlideAct) && (
                <g
                  opacity={Math.min(
                    1,
                    ((isCelestialAct ? 0.52 : 0.22) +
                      kick * 0.22 +
                      drop * 0.28) *
                      AURA,
                  )}
                >
                  {[-2, -1, 0, 1, 2].map((rIdx) => {
                    const topX =
                      540 + rIdx * 115 + Math.sin(g * 0.02 + rIdx) * 18;
                    const botX =
                      540 + rIdx * 235 + Math.sin(g * 0.02 + rIdx) * 36;
                    const topW = rIdx === 0 ? 84 : 46;
                    const botW = rIdx === 0 ? 235 : 132;
                    return (
                      <polygon
                        key={`godray-${rIdx}`}
                        points={`${(topX - topW).toFixed(1)},-20 ${(topX + topW).toFixed(1)},-20 ${(botX + botW).toFixed(1)},1680 ${(botX - botW).toFixed(1)},1680`}
                        fill={`url(#kaka-godray-${index})`}
                        opacity={rIdx === 0 ? 0.56 : 0.3}
                      />
                    );
                  })}

                  {/* Finale Subtle Golden Halo Ring Behind Player */}
                  {isLast && (
                    <g
                      transform={`translate(540, 720) rotate(${(g * 0.35).toFixed(1)})`}
                      fill="none"
                      opacity={0.5 + kick * 0.26}
                    >
                      <circle
                        r={355 + kick * 14}
                        stroke={BALLON_GOLD}
                        strokeWidth={6}
                        strokeDasharray="280 90 120 90"
                      />
                      <circle
                        r={384 + kick * 16}
                        stroke={CELESTIAL_WHITE}
                        strokeWidth={2.2}
                        strokeDasharray="160 140"
                        strokeDashoffset={-g * 4}
                        opacity={0.82}
                      />
                    </g>
                  )}
                </g>
              )}

              {/* 3. PERSISTENT 3D Z-SPACE PARTICLES FLYING TOWARD CAMERA (BOKEH ORBS + 3D SHARDS) */}
              {Array.from(
                { length: isRegal3DShot || isCelestialAct ? 32 : 24 },
                (_, i) => {
                  const z =
                    1 -
                    ((random(`kk-zp-${i}`) +
                      g * (0.0064 + random(`kk-zs-${i}`) * 0.0062)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a =
                    random(`kk-za-${i}`) * Math.PI * 2 +
                    g * 0.0032 * (i % 2 === 0 ? 1 : -1);
                  const rad = (205 + random(`kk-zr-${i}`) * 275) * persp;
                  const r =
                    (1.9 + random(`kk-zw-${i}`) * 2.4) *
                    persp *
                    (1 + kick * 0.14 + drop * 0.22);
                  const op = Math.min(
                    1,
                    Math.sin((1 - z) * Math.PI) *
                      (isRegal3DShot || isCelestialAct ? 0.94 : 0.78) *
                      AURA,
                  );
                  const parX = orbitRy * 5 + camX * 0.32;
                  const parY = orbitRx * 5 - camY * 0.32;
                  const px = 540 + Math.cos(a) * rad - parX * persp * 0.65;
                  const py = 960 + Math.sin(a) * rad + parY * persp * 0.65;
                  const isShard = i % 3 === 1;
                  const coreCol =
                    i % 4 === 0
                      ? CELESTIAL_WHITE
                      : i % 5 === 0 && !isCelestialAct
                        ? ROSSONERI_RED
                        : BALLON_GOLD;
                  const haloCol =
                    i % 5 === 0 && !isCelestialAct
                      ? ROSSONERI_RED
                      : BALLON_GOLD;

                  if (isShard) {
                    const spinDeg =
                      g * (2.6 + (i % 4) * 1.1) * (i % 2 === 0 ? 1 : -1) +
                      i * 35;
                    const sx = r * 1.45;
                    const sy = r * 2.35;
                    return (
                      <g
                        key={`z3d-${i}`}
                        transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${spinDeg.toFixed(1)})`}
                        opacity={op}
                      >
                        <polygon
                          points={`0,${(-sy * 1.45).toFixed(1)} ${(sx * 1.45).toFixed(1)},0 0,${(sy * 1.45).toFixed(1)} ${(-sx * 1.45).toFixed(1)},0`}
                          fill={haloCol}
                          opacity={0.28}
                        />
                        <polygon
                          points={`0,${(-sy).toFixed(1)} ${sx.toFixed(1)},0 0,${sy.toFixed(1)} ${(-sx).toFixed(1)},0`}
                          fill={coreCol}
                        />
                      </g>
                    );
                  }

                  return (
                    <g key={`z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.9).toFixed(1)}
                        fill={haloCol}
                        opacity={0.28}
                      />
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={r.toFixed(1)}
                        fill={coreCol}
                      />
                    </g>
                  );
                },
              )}

              {/* 4. ONE-WAY GOLDEN FLOODLIGHT IMPACT RING ON DROPS & STARBALL HIT */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={165 + ringEase * 790}
                    fill="none"
                    stroke={ROSSONERI_DEEP}
                    strokeWidth={34 * (1 - ringEase * 0.6)}
                    opacity={0.44}
                  />
                  <circle
                    r={165 + ringEase * 790}
                    fill="none"
                    stroke={BALLON_GOLD}
                    strokeWidth={9 * (1 - ringEase * 0.5)}
                    opacity={0.9}
                  />
                  <circle
                    r={146 + ringEase * 720}
                    fill="none"
                    stroke={CELESTIAL_WHITE}
                    strokeWidth={3.2 * (1 - ringEase * 0.5)}
                    strokeDasharray="175 95"
                    strokeDashoffset={-g * 10 * side}
                    opacity={0.82}
                  />
                </g>
              )}

              {/* 5. FAINT DIAGONAL SAN SIRO STADIUM RAIN STREAKS (OUTER BORDERS ONLY) */}
              {rainStreaks.map((rn, i) => (
                <line
                  key={`rain-${i}`}
                  x1={rn.x.toFixed(1)}
                  y1={rn.y.toFixed(1)}
                  x2={(rn.x - rn.len * 0.16).toFixed(1)}
                  y2={(rn.y + rn.len).toFixed(1)}
                  stroke={MIST_SILVER}
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  opacity={rn.op}
                />
              ))}

              {/* 6. 24 BORDER-BIASED BALLON D'OR GOLDEN STARDUST & SPARKS */}
              {stardust.map((st, i) =>
                isCelestialAct && i % 2 === 0 ? (
                  <g key={`dust-${i}`} opacity={0.84}>
                    <circle
                      cx={st.x.toFixed(1)}
                      cy={st.y.toFixed(1)}
                      r={(st.r * 2.2).toFixed(1)}
                      fill={BALLON_GOLD}
                      opacity={0.28}
                    />
                    <circle
                      cx={st.x.toFixed(1)}
                      cy={st.y.toFixed(1)}
                      r={st.r.toFixed(1)}
                      fill={st.col}
                    />
                  </g>
                ) : (
                  <line
                    key={`dust-${i}`}
                    x1={st.x.toFixed(1)}
                    y1={st.y.toFixed(1)}
                    x2={st.x.toFixed(1)}
                    y2={(st.y + st.tail).toFixed(1)}
                    stroke={st.col}
                    strokeWidth={st.r}
                    strokeLinecap="round"
                    opacity={0.82}
                  />
                ),
              )}
            </svg>
          </AbsoluteFill>

          {/* Sleek Golden-White Anamorphic Floodlight Streak */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: isLast ? 840 : 916 + Math.sin(g * 0.08) * 12,
                height: 52,
                background: `linear-gradient(180deg, transparent 0%, ${ROSSONERI_RED}52 28%, ${BALLON_GOLD}dd 44%, ${CELESTIAL_WHITE} 50%, ${BALLON_GOLD}dd 56%, ${ROSSONERI_RED}52 72%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.32 + drop * 0.78 + impactVib * 0.52 + (isLast ? 0.25 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Silky Golden-White Diagonal Specular Sheen on Celestial & 3D Regal Shots */}
          {(isCelestialAct || isRegal3DShot) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 40%, ${BALLON_GOLD}46 48%, ${CELESTIAL_WHITE}5e 50%, ${ROSSONERI_RED}30 53%, transparent 62%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.56 : 0.42) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Warm Heavenly Drop Highlight Flash */}
          <AbsoluteFill
            style={{
              background: isCelestialAct ? CELESTIAL_WHITE : BALLON_GOLD,
              mixBlendMode: "overlay",
              opacity:
                isDrop && hitAge < 3 ? 0.44 - hitAge * 0.13 : kick * 0.06,
              pointerEvents: "none",
            }}
          />

          {/* Clean Rossoneri-Gold Hairline Perimeter Border */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? CELESTIAL_WHITE : actAccent}`,
              opacity: 0.28 + kick * 0.22 + drop * 0.34,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          SAFE-ZONE CLEAN WATERMARK (ROSSONERI CRIMSON-GOLD DIAMOND CREST) + PROGRESS BAR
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
            backgroundColor: "rgba(5, 3, 4, 0.88)",
            borderLeft: `5px solid ${ROSSONERI_RED}`,
            borderRight: `3px solid ${BALLON_GOLD}`,
            transform: `scale(${(1 + kick * 0.025 + drop * 0.04).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Subtle Rossoneri Crimson-Gold Diamond Crest */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            <polygon
              points="12,1.5 22.5,12 12,22.5 1.5,12"
              fill={ROSSONERI_RED}
              stroke={BALLON_GOLD}
              strokeWidth="1.6"
            />
            <polygon
              points="12,5.8 18.2,12 12,18.2 5.8,12"
              fill={SAN_SIRO_OBSIDIAN}
            />
            <polygon
              points="12,8.4 15.6,12 12,15.6 8.4,12"
              fill={BALLON_GOLD}
            />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: CELESTIAL_WHITE,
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
          UNCLIPPED KAKÁ TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.85 ? (1 - t) / 0.15 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: ROSSONERI VERTICAL SHUTTER WIPE — ALTERNATING CRIMSON/BLACK BARS + GOLD SEAMS */}
            {incType === 0 && (
              <g>
                {[0, 1, 2, 3, 4].map((k) => {
                  const delay = k * 0.08;
                  const p = easeIO(clamp01((t - delay) / (1 - delay)));
                  if (p <= 0.01 || p >= 0.99) return null;
                  const edgeY = k % 2 === 0 ? p * 1920 : 1920 - p * 1920;
                  const barH = 38;
                  return (
                    <rect
                      key={`ros-bar-${k}`}
                      x={k * 216}
                      y={k % 2 === 0 ? edgeY - barH : edgeY}
                      width={216}
                      height={barH}
                      fill={k % 2 === 0 ? ROSSONERI_RED : SAN_SIRO_OBSIDIAN}
                      opacity={0.78 * bell}
                    />
                  );
                })}
                {[1, 2, 3, 4].map((i) => (
                  <g key={`ros-seam-${i}`} opacity={bell * 0.9}>
                    <line
                      x1={i * 216}
                      y1={0}
                      x2={i * 216}
                      y2={1920}
                      stroke={ROSSONERI_RED}
                      strokeWidth={9}
                      opacity={0.42}
                    />
                    <line
                      x1={i * 216}
                      y1={0}
                      x2={i * 216}
                      y2={1920}
                      stroke={BALLON_GOLD}
                      strokeWidth={2.5}
                    />
                  </g>
                ))}
              </g>
            )}

            {/* MODE 1: 3D CLASSIC 2007 UCL STARBALL CURVE + SILKY GOLDEN SLIPSTREAM */}
            {incType === 1 && (
              <g>
                {ballRevealR > 5 && (
                  <g fill="none" opacity={1 - easeIn(ballImpactP) * 0.45}>
                    <circle
                      cx={ballX.toFixed(1)}
                      cy={ballY.toFixed(1)}
                      r={ballRevealR}
                      stroke={ROSSONERI_DEEP}
                      strokeWidth={48 * (1 - ballImpactP * 0.5)}
                      opacity={0.45}
                    />
                    <circle
                      cx={ballX.toFixed(1)}
                      cy={ballY.toFixed(1)}
                      r={ballRevealR}
                      stroke={BALLON_GOLD}
                      strokeWidth={14 * (1 - ballImpactP * 0.4)}
                    />
                    <circle
                      cx={ballX.toFixed(1)}
                      cy={ballY.toFixed(1)}
                      r={ballRevealR}
                      stroke={CELESTIAL_WHITE}
                      strokeWidth={4}
                    />
                  </g>
                )}

                {/* Silky Golden Slipstream Wake Behind Curved Starball */}
                {t < 0.84 &&
                  [4, 3, 2, 1].map((k) => {
                    const qt = clamp01(t - k * 0.042);
                    const qp = clamp01(qt / 0.82);
                    const wx =
                      540 +
                      (1 - easeOut(qp)) * 490 * side +
                      Math.sin(qp * Math.PI * 1.15) * 145 * -side;
                    const wy =
                      1760 - easeOut(qp) * 840 - Math.sin(qp * Math.PI) * 190;
                    const wr =
                      (46 + easeIn(clamp01(qt / 0.74)) * 420) * (1 - k * 0.09);
                    return (
                      <circle
                        key={`kwake-${k}`}
                        cx={wx.toFixed(1)}
                        cy={wy.toFixed(1)}
                        r={wr.toFixed(1)}
                        fill={k === 1 ? CELESTIAL_WHITE : BALLON_GOLD}
                        opacity={
                          (0.24 - k * 0.045) * clamp01((0.84 - t) / 0.34)
                        }
                      />
                    );
                  })}

                {t < 0.84 && (
                  <UCLStarball2007
                    id={`${index}`}
                    x={ballX}
                    y={ballY}
                    r={ballR}
                    rot={frame * 30 * side}
                    op={t < 0.55 ? 1 : clamp01((0.84 - t) / 0.29)}
                  />
                )}
              </g>
            )}

            {/* MODE 2: GLIDING SPEED-GHOST WHIP-PASS SLIPSTREAM RIBBON */}
            {incType === 2 && (
              <g fill="none" strokeLinecap="round" opacity={bell * 0.9}>
                <path
                  d={
                    side > 0
                      ? "M -140 1320 Q 540 720 1220 820"
                      : "M 1220 1320 Q 540 720 -140 820"
                  }
                  stroke={ROSSONERI_RED}
                  strokeWidth={26}
                  opacity={0.62}
                  strokeDasharray="620 1800"
                  strokeDashoffset={1800 - e * 2400}
                />
                <path
                  d={
                    side > 0
                      ? "M -140 1380 Q 540 780 1220 880"
                      : "M 1220 1380 Q 540 780 -140 880"
                  }
                  stroke={BALLON_GOLD}
                  strokeWidth={11}
                  opacity={0.85}
                  strokeDasharray="520 1800"
                  strokeDashoffset={1860 - e * 2400}
                />
                <path
                  d={
                    side > 0
                      ? "M -140 1320 Q 540 720 1220 820"
                      : "M 1220 1320 Q 540 720 -140 820"
                  }
                  stroke={CELESTIAL_WHITE}
                  strokeWidth={4.5}
                  strokeDasharray="440 1800"
                  strokeDashoffset={1800 - e * 2400}
                />
              </g>
            )}

            {/* MODE 3: CELESTIAL GOD-RAY CURTAIN SWEEP — DESCENDING GOLDEN-WHITE BEAM */}
            {incType === 3 && (
              <g opacity={bell * 1.05}>
                {(() => {
                  const xTop =
                    side > 0
                      ? curtainFront + curtainSlope
                      : 1080 - curtainFront - curtainSlope;
                  const xBot = side > 0 ? curtainFront : 1080 - curtainFront;
                  return (
                    <>
                      <polygon
                        points={`${(xTop - 150).toFixed(1)},-40 ${(xTop + 150).toFixed(1)},-40 ${(xBot + 150).toFixed(1)},1960 ${(xBot - 150).toFixed(1)},1960`}
                        fill={BALLON_GOLD}
                        opacity={0.3}
                      />
                      <polygon
                        points={`${(xTop - 52).toFixed(1)},-40 ${(xTop + 52).toFixed(1)},-40 ${(xBot + 52).toFixed(1)},1960 ${(xBot - 52).toFixed(1)},1960`}
                        fill={CELESTIAL_WHITE}
                        opacity={0.68}
                      />
                      <line
                        x1={xTop.toFixed(1)}
                        y1={-40}
                        x2={xBot.toFixed(1)}
                        y2={1960}
                        stroke={CELESTIAL_WHITE}
                        strokeWidth={9}
                      />
                    </>
                  );
                })()}
              </g>
            )}

            {/* MODE 4: GOLDEN FINESSE CRESCENT ARC — TAPERED CURLER BLADE + SHED GOLD SPARKS */}
            {incType === 4 && (
              <g>
                <g opacity={1 - easeIn(t) * 0.4}>
                  <polygon
                    points={finesseCrescentPoly(arcTail, arcHead, 220, side)}
                    fill={ROSSONERI_RED}
                    opacity={0.28}
                  />
                  <polygon
                    points={finesseCrescentPoly(arcTail, arcHead, 108, side)}
                    fill={BALLON_GOLD}
                    opacity={0.9}
                  />
                  <polygon
                    points={finesseCrescentPoly(arcTail, arcHead, 32, side)}
                    fill={CELESTIAL_WHITE}
                  />
                </g>

                {/* Fine Gold Sparks Shed Along the Curler Trajectory */}
                {Array.from({ length: 28 }, (_, k) => {
                  const born = random(`karc-b-${index}-${k}`) * 0.65;
                  const life = t - born;
                  if (life < 0 || life > 0.45) return null;
                  const o = finesseCurvePt(easeOut(clamp01(born * 1.18)), side);
                  const a = random(`karc-a-${index}-${k}`) * Math.PI * 2;
                  const dist =
                    24 + life * (190 + random(`karc-s-${index}-${k}`) * 240);
                  const rad = (2.5 + (k % 4) * 1.8) * (1 - life / 0.45);
                  return (
                    <circle
                      key={`karc-sp-${k}`}
                      cx={(o.x + Math.cos(a) * dist).toFixed(1)}
                      cy={(o.y + Math.sin(a) * dist).toFixed(1)}
                      r={rad.toFixed(1)}
                      fill={k % 3 === 0 ? CELESTIAL_WHITE : BALLON_GOLD}
                      opacity={1 - life / 0.45}
                    />
                  );
                })}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* SUBTLE GOLDEN-WHITE IMPACT FLASH ON STARBALL HIT & CELESTIAL CURTAIN */}
      {!isFirst &&
        ((incType === 1 && frame >= 4 && frame < 8) ||
          (incType === 3 && frame >= 3 && frame < 7)) && (
          <AbsoluteFill
            style={{
              background: incType === 3 ? CELESTIAL_WHITE : BALLON_GOLD,
              mixBlendMode: "screen",
              opacity:
                0.34 * (1 - clamp01((frame - (incType === 1 ? 4 : 3)) / 4.2)),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const KakaSanSiroGrace: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={SAN_SIRO_OBSIDIAN}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);
