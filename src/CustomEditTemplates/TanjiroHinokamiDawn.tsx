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
// TUNE THESE TO YOUR JAPANESE-PHONK / SHAMISEN-808 / DARK ANIME PHONK TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat unleashes a Total Concentration drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // disciplined Water thump & Hinokami recoil power (0.75 calmer, 1.25 brutal)
const AURA = 1.18; // elemental aura, Hanafuda halo, Ukiyo-e waves & solar ember intensity
const SURPRISE_EVERY = 4; // triggers a 3D Blade-Guard Card-Lift Flip shot every Nth cut

// ============================================================================
// TANJIRO KAMADO FOUR-ACT PALETTE
// Snowy Ukiyo-e Water -> Blood-Eyed Hinokami -> Bright Red Blade -> Selfless Dawn
// ============================================================================
const MOUNTAIN_SLATE = "#060A12";
const HOKUSAI_INDIGO = "#1D4ED8";
const INDIGO_DEEP = "#0B1E54";
const SEAFOAM_CYAN = "#7DD3FC";
const FROST_WHITE = "#F4F9FF";

const ICHIMATSU_EMERALD = "#0F7A54";
const ICHIMATSU_DARK = "#070B09";

const VERMILION_FLAME = "#E11D2E";
const MOLTEN_AMBER = "#FF7A00";
const BLOOD_CRIMSON_DEEP = "#4C0510";
const EXPLODING_MAGENTA = "#FF2E88";

const BRIGHT_RED_BLADE = "#FF1F2D";
const SUN_GOD_GOLD = "#FFD026";
const SOOT_OBSIDIAN = "#0B0404";
const GOLD_DEEP = "#6B3800";

const MOONLIGHT_SLATE = "#08101E";
const COMPASS_ICE = "#5EEBFF";
const TRANSPARENT_SILVER = "#E2ECFF";
const DAWN_GOLD = "#FFC845";
const DAWN_WHITE = "#FFFBF2";

// Exact 10-frame active overlap (~1/3 sec at 30fps) so shots slice, ignite, ripple & morph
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
 * Resolves which of Tanjiro Kamado's 4 saga acts a cut belongs to:
 * 1: Snowy Tragedy & Ukiyo-e Water (Mt. Sagiri to Early Missions)
 * 2: The Dance Awakes & Blood-Eyed Rage (Ep. 19 Mt. Natagumo to Entertainment District)
 * 3: Bright Red Blade & Solar Dragon (Swordsmith Village)
 * 4: Transparent World, Selfless State & The Dawn (Infinity Castle Peak & Sunrise Horizon)
 */
const actAt = (i: number, total: number): 1 | 2 | 3 | 4 => {
  if (total <= 1 || i === total - 1) return 4;
  const p = i / (total - 1);
  if (p < 0.25) return 1;
  if (p < 0.52) return 2;
  if (p < 0.78) return 3;
  return 4;
};

// 8 Bespoke Tanjiro Signature Transitions:
// 0: Elemental Clash (Constant Flux Water Crest -> Golden Cracks -> Hinokami Ignition)
// 1: Opening Thread ("Sukima no Ito") Taut-Snap Diagonal Slice
// 2: Dragon Sun Halo Head Dance Vortex (Clockwise Coiling Flame Dragon Sweep)
// 3: Ichimatsu Checkered Haori Flip-Matrix (Black/Emerald Cascade + Gold Hairline Seams)
// 4: Exploding Blood -> Bright Red Blade Slash (Magenta Droplets -> Incandescent Cleave)
// 5: Transparent World & Selfless State "Compass Shatter" (Snowflake Compass -> Crystal Shards)
// 6: Setting Sun Transformation (Ninth Form) Inverted Arc Cleave + Ink Impact Flash
// 7: 3D Blade-Guard Card-Lift Flip (Surprise 3D Depth Lift + Flame Tsuba Gleam + Z-Embers)
const SKILL_ORDER = [1, 0, 3, 2, 4, 5, 6];

const isSurprise3D = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const transitionAt = (i: number, total: number): number => {
  if (i <= 0) return -1;
  // Final Sunrise / Dawn monument enters through the Setting Sun Transformation Inverted Arc Cleave
  if (total > 2 && i === total - 1) return 6;
  // Transition into Act 4 (Infinity Castle) showcases the Compass Shatter
  if (total >= 6 && actAt(i, total) === 4 && actAt(i - 1, total) !== 4) return 5;
  // Transition into Act 2 (Ep. 19 awakening) showcases the Elemental Clash (Water -> Hinokami)
  if (total >= 6 && actAt(i, total) === 2 && actAt(i - 1, total) === 1) return 0;
  // Every 4th cut unleashes a 3D Blade-Guard Card-Lift Flip surprise shot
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
// GEOMETRY HELPERS: UKIYO-E WAVE, SUN DRAGON COIL, ICHIMATSU MATRIX, COMPASS SHARDS
// ============================================================================

/**
 * Sweeping diagonal Ukiyo-e Water / Hinokami Flame trajectory for Mode 0 (Elemental Clash).
 */
const clashCurvePt = (q: number, dir: number): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * -180 +
    3 * m * m * q * 480 +
    3 * m * q * q * 780 +
    q * q * q * 1260;
  const y =
    m * m * m * 1720 +
    3 * m * m * q * 1240 +
    3 * m * q * q * 540 +
    q * q * q * 180;
  return { x: dir > 0 ? x : 1080 - x, y };
};

const clashRibbonPoly = (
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
    const a = clashCurvePt(Math.max(0, q - 0.012), dir);
    const b = clashCurvePt(Math.min(1, q + 0.012), dir);
    const p = clashCurvePt(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.15)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

/**
 * Conic sector clip-path polygon for Mode 2 (Dragon Sun Halo Head Dance Vortex).
 */
const vortexSweepPolygon = (startDeg: number, sweepDeg: number): string => {
  if (sweepDeg <= 1) return "inset(100%)";
  if (sweepDeg >= 359) return "none";
  const steps = Math.max(10, Math.ceil(sweepDeg / 14));
  const rad = 1650;
  const pts: string[] = ["540px 960px"];
  for (let i = 0; i <= steps; i++) {
    const a = ((startDeg + (sweepDeg * i) / steps) * Math.PI) / 180;
    pts.push(
      `${(540 + Math.cos(a) * rad).toFixed(1)}px ${(960 + Math.sin(a) * rad).toFixed(1)}px`,
    );
  }
  return `polygon(${pts.join(", ")})`;
};

/**
 * Coiling spiral flame ribbon along perimeter for Mode 2 (Dragon Sun Halo Head Dance).
 */
const dragonCoilPoly = (
  startDeg: number,
  sweepDeg: number,
  radius: number,
  maxHalfW: number,
): string => {
  if (sweepDeg <= 4) return "";
  const steps = 28;
  const outer: string[] = [];
  const inner: string[] = [];
  const tailDeg = Math.max(0, sweepDeg - 190);

  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const deg = startDeg + tailDeg + (sweepDeg - tailDeg) * k;
    const rad = (deg * Math.PI) / 180;
    const r = radius + Math.sin(k * Math.PI * 3) * 42;
    const hw = Math.sin(Math.PI * Math.pow(k, 0.85)) * maxHalfW;
    const cx = 540 + Math.cos(rad) * r;
    const cy = 960 + Math.sin(rad) * r;
    outer.push(
      `${(cx + Math.cos(rad) * hw).toFixed(1)},${(cy + Math.sin(rad) * hw).toFixed(1)}`,
    );
    inner.unshift(
      `${(cx - Math.cos(rad) * hw).toFixed(1)},${(cy - Math.sin(rad) * hw).toFixed(1)}`,
    );
  }
  return outer.concat(inner).join(" ");
};

/**
 * Builds Tanjiro's Ichimatsu Checkered Haori diagonal flip-matrix (Mode 3).
 * Returns clip-path for revealed squares plus active emerald/black tiles & molten-gold seams.
 */
const buildIchimatsuMatrix = (
  t: number,
  side: number,
): {
  clipD: string;
  emeraldOverlayD: string;
  blackOverlayD: string;
  goldSeamD: string;
} => {
  const cols = 4;
  const rows = 8;
  const cw = 1080 / cols;
  const ch = 1920 / rows;

  const clipParts: string[] = [];
  const emeraldParts: string[] = [];
  const blackParts: string[] = [];
  const seamParts: string[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const diagIdx =
        side > 0 ? r * 0.65 + c * 0.9 : r * 0.65 + (cols - 1 - c) * 0.9;
      const delay = (diagIdx / (rows * 0.65 + cols * 0.9)) * 0.52;
      const localP = clamp01((t - delay) / 0.44);
      if (localP <= 0.01) continue;

      const x0 = c * cw;
      const y0 = r * ch;
      const openW = easeOut(localP) * (cw + 2);
      const cx = x0 + cw / 2;
      const d = `M ${(cx - openW / 2).toFixed(1)} ${y0.toFixed(1)} h ${openW.toFixed(1)} v ${(ch + 2).toFixed(1)} h ${(-openW).toFixed(1)} Z`;
      clipParts.push(d);

      // Active flipping squares display crisp translucent Ichimatsu pattern & gold hairline seams
      if (localP < 0.92) {
        if ((r + c) % 2 === 0) {
          emeraldParts.push(d);
        } else {
          blackParts.push(d);
        }
        seamParts.push(d);
      }
    }
  }

  return {
    clipD: clipParts.join(" "),
    emeraldOverlayD: emeraldParts.join(" "),
    blackOverlayD: blackParts.join(" "),
    goldSeamD: seamParts.join(" "),
  };
};

/**
 * Builds the shattering crystal shard clip-path & outlines for Mode 5 (Compass Shatter).
 */
const buildCompassShatter = (
  index: number,
  shatterP: number,
): { clipD: string; shardSeamD: string } => {
  const nx = 4;
  const ny = 6;
  const pt = (i: number, j: number): Pt => ({
    x:
      (i * 1080) / nx +
      (i > 0 && i < nx ? (random(`tk-cx-${index}-${i}-${j}`) - 0.5) * 120 : 0),
    y:
      (j * 1920) / ny +
      (j > 0 && j < ny ? (random(`tk-cy-${index}-${i}-${j}`) - 0.5) * 140 : 0),
  });

  const clipParts: string[] = [];
  const seamParts: string[] = [];

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const tris: [Pt, Pt, Pt][] = [
        [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1)],
        [pt(i, j), pt(i + 1, j + 1), pt(i, j + 1)],
      ];
      tris.forEach((tri, k) => {
        const cx = (tri[0].x + tri[1].x + tri[2].x) / 3;
        const cy = (tri[0].y + tri[1].y + tri[2].y) / 3;
        const distNorm = Math.hypot(cx - 540, cy - 960) / 1150;
        const delay =
          distNorm * 0.42 + random(`tk-cd-${index}-${i}-${j}-${k}`) * 0.14;
        const localP = clamp01((shatterP - delay) / 0.46);
        if (localP <= 0.01) return;
        const s = easeOut(localP) * 1.04;
        const q = tri.map(
          (p) =>
            `${(cx + (p.x - cx) * s).toFixed(1)} ${(cy + (p.y - cy) * s).toFixed(1)}`,
        );
        const d = `M${q[0]} L${q[1]} L${q[2]} Z`;
        clipParts.push(d);
        if (localP < 0.94) {
          seamParts.push(d);
        }
      });
    }
  }

  return {
    clipD: clipParts.join(" "),
    shardSeamD: seamParts.join(" "),
  };
};

/**
 * Massive Inverted Sweeping Solar Crescent path for Mode 6 (Setting Sun Transformation).
 */
const settingSunPt = (q: number, dir: number): Pt => {
  // Inverted U-sweep: dives vertically down one flank, arcs beneath center, whips skyward on opposite side
  const a = dir > 0 ? -0.15 * Math.PI + q * 1.3 * Math.PI : 1.15 * Math.PI - q * 1.3 * Math.PI;
  const rx = 560;
  const ry = 880;
  return {
    x: 540 + Math.cos(a) * rx,
    y: 860 + Math.sin(a) * ry,
  };
};

const settingSunCrescentPoly = (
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
    const a = settingSunPt(Math.max(0, q - 0.014), dir);
    const b = settingSunPt(Math.min(1, q + 0.014), dir);
    const p = settingSunPt(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.1)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

/**
 * Razor-sharp tapered blade cleave polygon for Opening Thread (Mode 1) & Bright Red Blade (Mode 4).
 */
const taperedKatanaPoly = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tail: number,
  head: number,
  maxHalfW: number,
): string => {
  if (head <= tail + 0.01) return "";
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = 18;
  const up: string[] = [];
  const down: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const q = tail + (head - tail) * k;
    const px = x0 + dx * q;
    const py = y0 + dy * q;
    const hw = Math.sin(Math.PI * Math.pow(k, 0.85)) * maxHalfW;
    up.push(`${(px + nx * hw).toFixed(1)},${(py + ny * hw).toFixed(1)}`);
    down.unshift(`${(px - nx * hw).toFixed(1)},${(py - ny * hw).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

/**
 * Geometric Akaza Snowflake / Compass Needle grid for Mode 5 (Compass Shatter).
 */
const CompassSnowflakeGrid: React.FC<{
  r: number;
  rot: number;
  op: number;
}> = ({ r, rot, op }) => {
  if (r <= 2 || op <= 0.01) return null;
  return (
    <g
      transform={`translate(540, 960) rotate(${rot.toFixed(1)})`}
      fill="none"
      stroke={COMPASS_ICE}
      opacity={op}
    >
      {/* Concentric Geometric Compass Rings */}
      <circle r={r} strokeWidth={4.5} opacity={0.85} />
      <circle
        r={r * 0.72}
        strokeWidth={2.5}
        strokeDasharray="24 14"
        opacity={0.75}
      />
      <circle r={r * 0.36} strokeWidth={3} stroke={FROST_WHITE} opacity={0.9} />

      {/* 12-Point Snowflake Needle Arms */}
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2;
        const isMain = k % 2 === 0;
        const armR = isMain ? r * 1.06 : r * 0.78;
        const ex = Math.cos(a) * armR;
        const ey = Math.sin(a) * armR;
        const branchR = armR * 0.66;
        const bx = Math.cos(a) * branchR;
        const by = Math.sin(a) * branchR;
        const wingLen = r * 0.16;
        return (
          <g key={`cm-arm-${k}`}>
            <line
              x1="0"
              y1="0"
              x2={ex.toFixed(1)}
              y2={ey.toFixed(1)}
              stroke={isMain ? FROST_WHITE : COMPASS_ICE}
              strokeWidth={isMain ? 3.5 : 2}
            />
            {isMain && (
              <>
                <line
                  x1={bx.toFixed(1)}
                  y1={by.toFixed(1)}
                  x2={(bx + Math.cos(a + 0.55) * wingLen).toFixed(1)}
                  y2={(by + Math.sin(a + 0.55) * wingLen).toFixed(1)}
                  stroke={COMPASS_ICE}
                  strokeWidth={2.6}
                />
                <line
                  x1={bx.toFixed(1)}
                  y1={by.toFixed(1)}
                  x2={(bx + Math.cos(a - 0.55) * wingLen).toFixed(1)}
                  y2={(by + Math.sin(a - 0.55) * wingLen).toFixed(1)}
                  stroke={COMPASS_ICE}
                  strokeWidth={2.6}
                />
              </>
            )}
          </g>
        );
      })}
    </g>
  );
};

// ============================================================================
// MAIN TANJIRO HINOKAMI DAWN SCENE (60FPS ZERO-LAG, NON-CROP CONTAIN FRAMING)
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
  const brandName = brand.name || "KAMADO // DAWN";

  // ==========================================================================
  // 00. FOUR-ACT SAGA PROGRESSION
  //     Act 1: Snowy Ukiyo-e Water -> Act 2: Hinokami & Blood-Eyed Rage ->
  //     Act 3: Bright Red Blade & Solar Dragon -> Act 4: Selfless State & Dawn
  // ==========================================================================
  const act = actAt(index, total);
  const isAct1 = act === 1;
  const isAct2 = act === 2;
  const isAct3 = act === 3;
  const isAct4 = act === 4;

  // Inside Act 4, earlier cuts embody the hushed Selfless State / Transparent World;
  // the final shot blossoms into the radiant Rising Sun Dawn!
  const isSelflessCut = isAct4 && !isLast;

  const actPrimary = isAct1
    ? SEAFOAM_CYAN
    : isAct2
      ? VERMILION_FLAME
      : isAct3
        ? BRIGHT_RED_BLADE
        : isSelflessCut
          ? COMPASS_ICE
          : DAWN_GOLD;

  const actSecondary = isAct1
    ? HOKUSAI_INDIGO
    : isAct2
      ? MOLTEN_AMBER
      : isAct3
        ? SUN_GOD_GOLD
        : isSelflessCut
          ? BRIGHT_RED_BLADE
          : VERMILION_FLAME;

  const accent = brand.color || (isAct1 ? SEAFOAM_CYAN : isSelflessCut ? COMPASS_ICE : VERMILION_FLAME);

  // ==========================================================================
  // 01. TOTAL CONCENTRATION BREATHING BEAT ENGINE (PRE-DROP INHALE -> RELEASE)
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.0), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  // Finale melts away chaotic violent spikes into serene golden majesty
  const drop = isDrop ? Math.exp(-hitAge / 6.8) * (isLast ? 0.42 : 1) : 0;

  // 7-frame Total Concentration Breathing inhale right before every 4th-beat drop!
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. EIGHT BESPOKE TANJIRO SIGNATURE TRANSITIONS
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

  // Selective 3D Blade-Guard Card-Lift Flip on Mode 7 surprise cuts
  const is3DTsubaShot = isSurprise3D(index, total);

  // Dual-Physics Velocity Ramps ("Flow -> Snap -> Stillness"):
  // Act 1 Water glides fluidly; Act 2/3 Hinokami snaps sharply; Selfless State & Finale hold dead-still calm
  const isStillnessHold =
    isLast || isSelflessCut || (isAct2 && index % 3 === 1);

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Elemental Clash (Water crest sweeps t=0..0.38 -> golden cracks -> Hinokami erupts t>=0.38!)
  const clashIgniteT = 0.38;
  const clashHead = easeOut(clamp01(t * 1.24));
  const clashTail = easeIO(clamp01((t - 0.16) / 0.84));
  const clashBurstP = clamp01((t - clashIgniteT) / (1 - clashIgniteT));
  const clashDiag = interpolate(easeOut(clashBurstP), [0, 1], [-520, 1620], CLAMP);

  // Mode 1: Opening Thread ("Sukima no Ito") Taut-Snap Cut (thread draws & pulls taut t<0.34 -> slices clean!)
  const threadSnapT = 0.34;
  const threadDrawP = easeOut(clamp01(t / threadSnapT));
  const threadOpenP = clamp01((t - threadSnapT) / (1 - threadSnapT));
  const thX0 = side > 0 ? -80 : 1160;
  const thY0 = 1520;
  const thX1 = side > 0 ? 1160 : -80;
  const thY1 = 340;
  const thDx = thX1 - thX0;
  const thDy = thY1 - thY0;
  const thLen = Math.hypot(thDx, thDy) || 1;
  const thNx = -thDy / thLen;
  const thNy = thDx / thLen;
  const threadHalfOpen = t < threadSnapT ? 0 : easeOut(threadOpenP) * 1280;

  // Mode 2: Dragon Sun Halo Head Dance Vortex (clockwise coiling sun dragon sweep)
  const vortexStartDeg = (index * 70) % 360;
  const vortexSweepDeg = easeIO(t) * 362;

  // Mode 3: Ichimatsu Checkered Haori Flip-Matrix
  const ichimatsuData =
    incType === 3 && wipe && t < 0.999
      ? buildIchimatsuMatrix(t, side)
      : { clipD: "", emeraldOverlayD: "", blackOverlayD: "", goldSeamD: "" };

  // Mode 4: Exploding Blood -> Bright Red Blade Slash (magenta droplets t<0.28 -> incandescent blade cleave!)
  const bladeFireT = 0.28;
  const bladeSlashP = clamp01((t - bladeFireT) / (1 - bladeFireT));
  const brX0 = side > 0 ? -120 : 1200;
  const brY0 = 1660;
  const brX1 = side > 0 ? 1200 : -120;
  const brY1 = 220;
  const brDx = brX1 - brX0;
  const brDy = brY1 - brY0;
  const brLen = Math.hypot(brDx, brDy) || 1;
  const brNx = -brDy / brLen;
  const brNy = brDx / brLen;
  const bladeHalfOpen = t < bladeFireT ? 0 : easeOut(bladeSlashP) * 1320;

  // Mode 5: Transparent World & Selfless State "Compass Shatter" (snowflake expands & freezes t<0.36 -> shatters!)
  const compassShatterT = 0.36;
  const compassGrowP = easeOut(clamp01(t / 0.22));
  const compassShatterP = clamp01((t - compassShatterT) / (1 - compassShatterT));
  const compassData =
    incType === 5 && wipe && t >= compassShatterT && t < 0.999
      ? buildCompassShatter(index, compassShatterP)
      : { clipD: "", shardSeamD: "" };

  // Mode 6: Setting Sun Transformation (Ninth Form) Inverted Arc Cleave
  const sunHead = easeOut(clamp01(t * 1.24));
  const sunTail = easeIO(clamp01((t - 0.16) / 0.84));
  const sunInsetTop = Math.max(0, 100 - easeOut(t) * 104);

  const is3DCardWipe = wipe && incType === 7;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Elemental Clash: Constant Flux Water -> Hinokami Flame diagonal eruption
      if (t < clashIgniteT) {
        opacity = 0;
      } else {
        if (side > 0) {
          clipPath = `polygon(-380px 1920px, -380px 0px, ${(clashDiag - 240).toFixed(1)}px 0px, ${(clashDiag + 340).toFixed(1)}px 1920px)`;
        } else {
          const inv = 1080 - clashDiag;
          clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 240).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
        }
        sc = 1 + (1 - easeOut(clashBurstP)) * 0.16;
        bright = 1 + (1 - clashBurstP) * 0.48;
      }
    } else if (incType === 1) {
      // Opening Thread ("Sukima no Ito") Taut-Snap Cut: slices cleanly along the exact thread angle!
      if (t < threadSnapT) {
        opacity = 0;
      } else {
        const p1 = `${(thX0 + thNx * threadHalfOpen).toFixed(1)}px ${(thY0 + thNy * threadHalfOpen).toFixed(1)}px`;
        const p2 = `${(thX1 + thNx * threadHalfOpen).toFixed(1)}px ${(thY1 + thNy * threadHalfOpen).toFixed(1)}px`;
        const p3 = `${(thX1 - thNx * threadHalfOpen).toFixed(1)}px ${(thY1 - thNy * threadHalfOpen).toFixed(1)}px`;
        const p4 = `${(thX0 - thNx * threadHalfOpen).toFixed(1)}px ${(thY0 - thNy * threadHalfOpen).toFixed(1)}px`;
        clipPath = `polygon(${p1}, ${p2}, ${p3}, ${p4})`;
        sc = 1 + (1 - easeOut(threadOpenP)) * 0.14;
        bright = 1 + (1 - threadOpenP) * 0.42;
      }
    } else if (incType === 2) {
      // Dragon Sun Halo Head Dance Vortex (clockwise rotational solar sweep)
      const poly = vortexSweepPolygon(vortexStartDeg, vortexSweepDeg);
      clipPath = poly === "none" ? undefined : poly;
      rot = (1 - easeOut(t)) * 12;
      sc = 1 + (1 - easeOut(t)) * 0.16;
      bright = 1 + bell * 0.34;
    } else if (incType === 3) {
      // Ichimatsu Checkered Haori Flip-Matrix
      clipPath = ichimatsuData.clipD
        ? `path("${ichimatsuData.clipD}")`
        : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.1;
    } else if (incType === 4) {
      // Exploding Blood -> Bright Red Blade Slash (tears screen diagonally into 2 parted halves!)
      if (t < bladeFireT) {
        opacity = 0;
      } else {
        const p1 = `${(brX0 + brNx * bladeHalfOpen).toFixed(1)}px ${(brY0 + brNy * bladeHalfOpen).toFixed(1)}px`;
        const p2 = `${(brX1 + brNx * bladeHalfOpen).toFixed(1)}px ${(brY1 + brNy * bladeHalfOpen).toFixed(1)}px`;
        const p3 = `${(brX1 - brNx * bladeHalfOpen).toFixed(1)}px ${(brY1 - brNy * bladeHalfOpen).toFixed(1)}px`;
        const p4 = `${(brX0 - brNx * bladeHalfOpen).toFixed(1)}px ${(brY0 - brNy * bladeHalfOpen).toFixed(1)}px`;
        clipPath = `polygon(${p1}, ${p2}, ${p3}, ${p4})`;
        sc = 1 + (1 - easeOut(bladeSlashP)) * 0.18;
        rot = (1 - easeOut(bladeSlashP)) * -5 * side;
        bright = 1 + (1 - bladeSlashP) * 0.5;
      }
    } else if (incType === 5) {
      // Transparent World & Selfless State "Compass Shatter"
      if (t < compassShatterT) {
        opacity = 0;
      } else {
        clipPath = compassData.clipD
          ? `path("${compassData.clipD}")`
          : "inset(100%)";
        sc = 1 + (1 - easeOut(compassShatterP)) * 0.14;
        bright = 1 + (1 - compassShatterP) * 0.36;
      }
    } else if (incType === 6) {
      // Setting Sun Transformation (Ninth Form) Inverted Arc Cleave
      clipPath = `inset(0% 0% ${sunInsetTop.toFixed(2)}% 0%)`;
      ty = (1 - easeOut(t)) * -180;
      rot = (1 - easeOut(t)) * -6.5 * side;
      sc = 1 + (1 - easeOut(t)) * 0.18;
      bright = 1 + bell * 0.44;
    } else if (incType === 7) {
      // 3D Blade-Guard Card-Lift Flip (launches forward out of tilted 3D depth)
      const settle = easeOut(t);
      const rem = 1 - settle;
      flipY = rem * 84 * side;
      flipX = rem * -20;
      tx = rem * 380 * side;
      ty = rem * 180 - bell * 120;
      sc = 0.74 + settle * 0.26 + bell * 0.08;
      opacity = smooth(clamp01(t * 2.4));
    }
  }

  // Reactive outgoing interaction matched specifically to the upcoming Tanjiro form!
  if (exit > 0) {
    if (nxtType === 1 || nxtType === 5) {
      // Opening Thread & Compass Shatter: hushed darkening tension lock before the snap!
      sc *= 1 - easeIO(exit) * 0.04;
      bright *= 1 - exit * 0.38;
    } else if (nxtType === 0 || nxtType === 2) {
      // Elemental Clash & Dragon Sun Halo: rotational heat surge on outgoing shot
      rot += easeIn(exit) * 8 * side;
      sc *= 1 + easeIn(exit) * 0.1;
      bright *= 1 + exit * 0.18;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
      bright *= 1 - exit * 0.22;
    }
  }

  // ==========================================================================
  // 03. DUAL-PHYSICS CAMERA: FLUID WATER -> HINOKAMI SNAP -> SELFLESS STILLNESS
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Fluid liquid ease in Act 1, explosive snap ramps in Acts 2-3, eerie calm stillness in Selfless/Finale
  const drift = isStillnessHold
    ? easeIO(u)
    : isAct1
      ? smooth(u)
      : interpolate(u, [0, 0.17, 0.83, 1], [0, 0.45, 0.55, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: isAct1
      ? { damping: 19, stiffness: 190, mass: 0.7 } // Liquid Water Breathing glide
      : isStillnessHold
        ? { damping: 21, stiffness: 180, mass: 0.75 } // Dead-still Selfless State poise
        : { damping: 14.5, stiffness: 245, mass: 0.54 }, // Razor-fast Hinokami Kagura snap
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 86 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 70 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -46 + Math.pow(exit, 2.3) * 46;
  const swerveR = enterArc * 2.6 * side - Math.pow(exit, 2.3) * 2.8 * side;

  // Curated Shot Framing: determined close-ups (mark/earrings), slanted blade action & centered wide stances
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  let bladeTilt = 0;
  if (isLast) {
    // Finale: unhurried majestic Sunrise push-in
    cs = 0.88 + smooth(u) * 0.13;
  } else if (look === 1) {
    cs = 1.0 - drift * 0.05; // Determined close-up framing forehead mark & hanafuda earrings
    panY = 14 - drift * 22;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
    bladeTilt = isAct2 || isAct3 ? -1.6 * side : -0.9 * side; // Dynamic slanted blade angle
  } else if (look === 3) {
    cs = 0.94 + drift * 0.04;
    panY = 20 - drift * 40;
  }

  // Phase-matched recoil authority: Water smooth -> Hinokami brutal -> Selfless razor-quiet -> Dawn serene
  const phaseWeight = isLast
    ? 0.44
    : isSelflessCut
      ? 0.72
      : isAct3
        ? 1.15
        : isAct2
          ? 1.08
          : 0.86;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`tk-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`tk-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`tk-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`tk-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency impact response (peaks immediately at hitAge === 0)
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.2 : 2.6));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.14 : 1.48)) * thumpDecay;
  const thumpPow = (isDrop ? 34 : 10.5) * phaseWeight * SHAKE;
  const thumpX = Math.cos(ang) * 0.72 * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.46 + 0.58) * thumpWave * thumpPow;

  // 2) Katana-cleave impact impulse synced to exact transition strike frames
  const impactAge = !isFirst
    ? incType === 0 || incType === 1 || incType === 5
      ? frame - 3
      : incType === 4
        ? frame - 3
        : incType === 6 || incType === 2
          ? frame - 1
          : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops & katana cleaves (zero buzzing jitter)
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.2) : 0;
  const vibAmp = (20 * vibDecay + impactVib * 17) * phaseWeight * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.45) * 0.68 + Math.sin(hitAge * 4.0 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.85 + 0.65) * 0.68 +
    Math.sin(hitAge * 4.55 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.2) * 0.7 + Math.sin(hitAge * 3.7 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Grounded poise float between beats (turns dead-still during Total Concentration inhale & Selfless State)
  const calm = (1 - build * 0.9) * (isSelflessCut ? 0.35 : 1);
  const floatX = Math.sin(g * 0.064 + index * 1.2) * 3.2 * calm;
  const floatY = Math.cos(g * 0.056 + index * 1.5) * 3.2 * calm;
  const floatR = Math.sin(g * 0.046 + index) * 0.26 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    bladeTilt +
    (thumpWave * (isDrop ? 1.95 : 0.48) * beatDir +
      vibWaveR * (1.3 * vibDecay + impactVib * 0.92) * beatDir) *
      SHAKE +
    floatR +
    swerveR;

  // Directional Sword-Skew matching slash trajectory + drop recoil
  const vibSkew =
    (vibWaveR * vibDecay * 1.1 * beatDir +
      impactVib * 0.95 * side +
      (wipe && (incType === 1 || incType === 4 || incType === 6)
        ? (1 - easeOut(t)) * 4.6 * side
        : 0)) *
    SHAKE;

  // Restrained Optics Bass Swell on major 4th-beat drops + Total Concentration pre-drop inhale (-build * 0.046)
  const opticsSwell = drop * 0.05 * (isLast ? 0.25 : 1);
  const punch =
    kick * 0.03 +
    drop * 0.068 +
    opticsSwell +
    impactVib * 0.044 -
    build * 0.046;
  const activeScale = (is3DTsubaShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital perspective tilt on Mode 7 Blade-Guard surprise shots
  const orbitRy = is3DTsubaShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = is3DTsubaShot ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DTsubaShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`;

  // ==========================================================================
  // 04. UFOTABLE FOUR-ACT COLOR GRADING + 1-2 FRAME SAKUGA INK IMPACT FRAMES
  // ==========================================================================
  const isPeakRageDrop =
    !isLast && (isAct2 || isAct3) && isDrop && beatNo % 8 === 0 && hitAge < 1.5;
  const isBladeCleavePop =
    !isFirst &&
    ((incType === 4 && frame === 3) ||
      (incType === 6 && frame >= 2 && frame < 4) ||
      (incType === 1 && frame === 3));
  const isSakugaInkFrame = isPeakRageDrop || isBladeCleavePop;
  const isCrimsonInkAccent =
    isSakugaInkFrame && (incType === 4 || incType === 6 || isAct2 || isAct3);

  const actBaseGrade = isAct1
    ? "contrast(1.32) saturate(0.94)" // Act 1: Crisp snowy mountain slate & Ukiyo-e cobalt
    : isAct2
      ? "contrast(1.46) saturate(1.26)" // Act 2: Deep Entertainment District blood-eyed fury
      : isAct3
        ? "contrast(1.44) saturate(1.3)" // Act 3: Incandescent Bright Red Blade & Solar Dragon
        : isSelflessCut
          ? "contrast(1.42) saturate(0.68)" // Early Act 4: Hushed crystalline Selfless State clarity
          : "contrast(1.32) saturate(1.2)"; // Finale: Radiant warm breaking-dawn sunlight

  const grade = isSakugaInkFrame
    ? "grayscale(1) contrast(2.25) brightness(1.06)"
    : `${actBaseGrade} brightness(${(0.96 + kick * 0.05 + drop * 0.2 - build * 0.14).toFixed(2)})`;

  // Tight Elemental Chromatic Split: Cyan/Indigo (Water), Crimson/Gold (Sun), Red/White (Transparent World)
  const split = isLast ? drop * 12 : drop * 36 + impactVib * 20;

  // Non-crop hero framing (preserves face, forehead mark, hanafuda earrings & blade 100%)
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
  // 05. ACT-SPECIFIC BORDER ATMOSPHERE & TOTAL CONCENTRATION BREATHING LINES
  // ==========================================================================
  // Seamless Finale Loop Cooling: gradually returns Dawn gold to cold twilight mountain blue
  const loopCool = isLast
    ? smooth(
        interpolate(
          frame,
          [Math.max(0, duration - 12), duration],
          [0, 1],
          CLAMP,
        ),
      )
    : 0;

  // 1) Act 1 Diagonal Drifting Snow Flecks (returns subtly during final loop-cool moments)
  const showSnow = isAct1 || loopCool > 0.25;
  const snowParticles = showSnow
    ? Array.from({ length: 24 }, (_, i) => {
        const seed = i * 83 + index * 31;
        const isLeft = i % 2 === 0;
        const speed = 5.2 + (i % 4) * 2.4;
        const travel = (g * speed + random(`tk-sy-${seed}`) * 2120) % 2200;
        const x =
          (isLeft
            ? 14 + random(`tk-sx-${seed}`) * 220
            : 846 + random(`tk-sx-${seed}`) * 220) +
          Math.sin(g * 0.035 + i * 1.4) * 32 -
          travel * 0.08;
        const y = -80 + travel;
        const r = 1.8 + (i % 4) * 1.1;
        return {
          x,
          y,
          r,
          op: (isAct1 ? 0.78 : loopCool * 0.65) * (0.65 + (i % 3) * 0.16),
        };
      })
    : [];

  // 2) Act-Specific Elemental Border Particles (Water droplets -> Ash/Blood -> Solar Embers -> Dawn Motes)
  const particleCount = isAct3 ? 36 : isAct2 ? 30 : 26;
  const borderParticles = Array.from({ length: particleCount }, (_, i) => {
    const seed = i * 97 + index * 43;
    const isLeft = i % 2 === 0;
    const speed = isLast
      ? 3.8 + (i % 4) * 1.8
      : isSelflessCut
        ? 1.6 + (i % 3) * 0.8 // Weightless suspended dust during Selfless State!
        : isAct3
          ? 11 + (i % 5) * 4.2 + drop * 16
          : isAct2
            ? 8.5 + (i % 5) * 3.4 + drop * 14
            : 5.5 + (i % 4) * 2.2 + drop * 9;
    const travel = (g * speed + random(`tk-py-${seed}`) * 2120) % 2160;
    // Act 2 includes falling charred ash on every 3rd particle; all solar embers & dawn motes rise
    const isFallingAsh = isAct2 && i % 3 === 0;
    const y = isFallingAsh ? -80 + travel : 2000 - travel;
    const x =
      (isLeft
        ? 12 + random(`tk-px-${seed}`) * 190
        : 878 + random(`tk-px-${seed}`) * 190) +
      Math.sin(g * (isSelflessCut ? 0.022 : 0.05) + i * 1.6) * 28;
    const size = 1.9 + (i % 4) * 1.25;
    const col = isAct1
      ? i % 3 === 0
        ? FROST_WHITE
        : i % 2 === 0
          ? SEAFOAM_CYAN
          : HOKUSAI_INDIGO
      : isAct2
        ? isFallingAsh
          ? "#94A3B8"
          : i % 4 === 0 && (kick > 0.45 || drop > 0.2)
            ? EXPLODING_MAGENTA
            : i % 2 === 0
              ? VERMILION_FLAME
              : MOLTEN_AMBER
        : isAct3
          ? i % 4 === 0
            ? DAWN_WHITE
            : i % 2 === 0
              ? SUN_GOD_GOLD
              : BRIGHT_RED_BLADE
          : isSelflessCut
            ? i % 4 === 0
              ? BRIGHT_RED_BLADE
              : i % 2 === 0
                ? COMPASS_ICE
                : TRANSPARENT_SILVER
            : i % 3 === 0
              ? DAWN_WHITE
              : i % 2 === 0
                ? DAWN_GOLD
                : VERMILION_FLAME;
    return {
      x,
      y,
      size,
      col,
      tail: speed * 2.3,
      isOrb: isAct1 || isSelflessCut || isLast || isFallingAsh,
    };
  });

  // 3) Total Concentration Breathing Inhale Lines (literally pulls ambient breath toward center on build!)
  const inhaleLines =
    build > 0.05
      ? Array.from({ length: 18 }, (_, i) => {
          const a = (i / 18) * Math.PI * 2 + i * 0.19;
          const phase = (random(`tk-in-${i}`) + g * 0.055) % 1;
          const rStart = 940 - phase * 620;
          const rEnd = rStart + 64 + build * 80;
          return {
            x1: 540 + Math.cos(a) * rStart,
            y1: 960 + Math.sin(a) * rStart * 1.16,
            x2: 540 + Math.cos(a) * rEnd,
            y2: 960 + Math.sin(a) * rEnd * 1.16,
            col: isAct1
              ? SEAFOAM_CYAN
              : isSelflessCut
                ? COMPASS_ICE
                : i % 2 === 0
                  ? SUN_GOD_GOLD
                  : VERMILION_FLAME,
            op: Math.sin(phase * Math.PI) * build * 0.9,
          };
        })
      : [];

  // 4) Expanding Elemental Shockwave Ring strictly on drops & major katana cleaves
  const ringAge =
    !isFirst && (incType === 0 || incType === 1 || incType === 4 || incType === 5) && frame >= 3 && frame < 18
      ? frame - 3
      : !isFirst && incType === 6 && frame >= 2 && frame < 17
        ? frame - 2
        : isDrop && hitAge < 15
          ? hitAge
          : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));

  // 5) Fake Rainbow Afterimage Blade Echoes on dash slashes & high-energy Hinokami drops
  const echoPower =
    !isLast && !isSakugaInkFrame && (drop > 0.24 || impactVib > 0.3)
      ? Math.max(drop * 0.56, impactVib * 0.62)
      : 0;

  // 6) Diagonal Anamorphic Katana Flare across drop peaks & cleaves
  const flareOpacity = Math.min(
    0.9,
    (drop * 0.82 +
      impactVib * 0.64 +
      (isLast ? 0.36 + kick * 0.16 : 0) +
      (wipe && (incType === 0 || incType === 1 || incType === 4 || incType === 6)
        ? bell * 0.8
        : 0)) *
      AURA,
  );

  // 7) Ufotable Radial Ink Speed Lines strictly on Sakuga Impact Frames & peak Act 2-3 drops
  const showSpeedLines =
    isSakugaInkFrame || (isAct3 && drop > 0.26) || (isAct2 && drop > 0.34);

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* FAKE RAINBOW / SETTING SUN AFTERIMAGE BLADE ECHOES DURING SLASHES & 3D CARD LIFT */}
      {wipe &&
        (incType === 6 || incType === 4 || incType === 7) &&
        t < 0.88 &&
        [2, 1].map((k) => {
          const lag = k * 0.15;
          const gOp = clamp01((0.88 - t) * 1.25) * (0.36 - k * 0.1);
          const hue = isAct1
            ? 176 // Water cyan echo
            : isSelflessCut
              ? 198 // Selfless pale-silver/ice echo
              : k === 1
                ? -48 // Crimson sun echo
                : -8; // Molten gold echo
          return (
            <AbsoluteFill
              key={`tk-echo-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: gOp,
                transform: `perspective(1650px) translate(${(tx * (1 + lag) + (incType === 4 ? k * 34 * side : 0)).toFixed(1)}px, ${(ty * (1 + lag) + k * 22).toFixed(1)}px) rotateX(${(flipX * (1 + lag * 0.5)).toFixed(2)}deg) rotateY(${(flipY * (1 + lag * 0.5)).toFixed(2)}deg) rotate(${(rot * (1 + lag * 0.5)).toFixed(2)}deg) scale(${(sc * (1 + k * 0.014)).toFixed(3)})`,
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
            ? `inset 0 0 0 3.5px ${SUN_GOD_GOLD}, 0 24px 60px rgba(0,0,0,0.88)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{
            backgroundColor: isAct1
              ? MOUNTAIN_SLATE
              : isAct3
                ? SOOT_OBSIDIAN
                : isSelflessCut
                  ? MOONLIGHT_SLATE
                  : SOOT_OBSIDIAN,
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
                  ? "blur(9px) brightness(0.46) saturate(0.88) contrast(1.1)"
                  : isAct2
                    ? "blur(9px) brightness(0.44) saturate(1.28) contrast(1.14)"
                    : isAct3
                      ? "blur(9px) brightness(0.48) saturate(1.34) contrast(1.12)"
                      : isSelflessCut
                        ? "blur(9px) brightness(0.42) saturate(0.68) contrast(1.15)"
                        : "blur(9px) brightness(0.54) saturate(1.22) contrast(1.06)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle Four-Act Atmospheric Depth Wash */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `radial-gradient(ellipse at 50% 38%, ${HOKUSAI_INDIGO}58 0%, ${MOUNTAIN_SLATE}cc 76%)`
                : isAct2
                  ? `radial-gradient(ellipse at 50% 44%, ${BLOOD_CRIMSON_DEEP}82 0%, ${SOOT_OBSIDIAN}cc 78%)`
                  : isAct3
                    ? `linear-gradient(155deg, ${GOLD_DEEP}62 0%, ${BLOOD_CRIMSON_DEEP}66 56%, ${SOOT_OBSIDIAN}cc 100%)`
                    : isSelflessCut
                      ? `radial-gradient(ellipse at 50% 42%, ${INDIGO_DEEP}66 0%, ${MOONLIGHT_SLATE}d4 76%)`
                      : `radial-gradient(ellipse at 50% 24%, ${DAWN_GOLD}58 0%, ${VERMILION_FLAME}38 56%, ${SOOT_OBSIDIAN}cc 100%)`,
              mixBlendMode: "soft-light",
              opacity: 0.62,
              pointerEvents: "none",
            }}
          />

          {/* SUBJECT-BACK ELEMENTAL AURA & HANAFUDA SUN CORONA */}
          <AbsoluteFill
            style={{
              background: isLast
                ? `radial-gradient(circle at 50% 40%, ${DAWN_WHITE}64 0%, ${DAWN_GOLD}68 28%, ${VERMILION_FLAME}36 54%, transparent 80%)`
                : isSelflessCut
                  ? `radial-gradient(circle at 50% 44%, ${COMPASS_ICE}42 0%, ${BRIGHT_RED_BLADE}28 36%, transparent 74%)`
                  : isAct3
                    ? `radial-gradient(circle at 50% 44%, ${DAWN_WHITE}4c 0%, ${SUN_GOD_GOLD}64 28%, ${BRIGHT_RED_BLADE}46 52%, transparent 80%)`
                    : isAct2
                      ? `radial-gradient(circle at 50% 44%, ${VERMILION_FLAME}58 0%, ${MOLTEN_AMBER}40 34%, ${HOKUSAI_INDIGO}24 58%, transparent 78%)`
                      : `radial-gradient(circle at 50% 44%, ${SEAFOAM_CYAN}4c 0%, ${HOKUSAI_INDIGO}44 36%, transparent 76%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                ((isLast ? 0.72 : isAct3 ? 0.66 : isAct2 ? 0.56 : isSelflessCut ? 0.42 : 0.48) +
                  kick * 0.18 +
                  drop * 0.26) *
                  AURA,
              ),
              transform: `scale(${(1 - build * 0.16 + Math.sin(g * 0.055) * 0.04 + kick * 0.04 + drop * 0.08).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* BEHIND-HERO ELEMENTAL HALOS: WATER MIST -> SOLAR CORONA -> HANAFUDA SUN DISC & DAWN RAYS */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <linearGradient
                  id={`tk-dawnray-${index}`}
                  x1="0"
                  y1="1"
                  x2="0"
                  y2="0"
                >
                  <stop
                    offset="0%"
                    stopColor={DAWN_WHITE}
                    stopOpacity="0.62"
                  />
                  <stop
                    offset="46%"
                    stopColor={DAWN_GOLD}
                    stopOpacity="0.34"
                  />
                  <stop
                    offset="82%"
                    stopColor={VERMILION_FLAME}
                    stopOpacity="0.14"
                  />
                  <stop offset="100%" stopColor={VERMILION_FLAME} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* ACT 1: PULSING UKIYO-E COBALT-CYAN WATER MIST RING BEHIND HERO */}
              {isAct1 && (
                <g
                  transform={`translate(540, 940) rotate(${(g * 0.34).toFixed(2)})`}
                  fill="none"
                  strokeLinecap="round"
                  opacity={(0.42 + kick * 0.18 + drop * 0.26) * AURA}
                >
                  <circle
                    r={460 + kick * 12 + drop * 20}
                    stroke={HOKUSAI_INDIGO}
                    strokeWidth={8}
                    strokeDasharray="320 90 140 90"
                  />
                  <circle
                    r={432 + kick * 10}
                    stroke={SEAFOAM_CYAN}
                    strokeWidth={3.2}
                    strokeDasharray="190 110"
                    strokeDashoffset={-g * 4}
                  />
                </g>
              )}

              {/* ACT 3: BLAZING MOLTEN-GOLD SOLAR CORONA & RADIATING HEAT-HAZE HALO */}
              {isAct3 && (
                <g
                  transform={`translate(540, 940)`}
                  fill="none"
                  strokeLinecap="round"
                  opacity={(0.54 + kick * 0.18 + drop * 0.28) * AURA}
                >
                  <g transform={`rotate(${(g * 0.42).toFixed(2)})`}>
                    <circle
                      r={485 + kick * 14 + drop * 24}
                      stroke={BRIGHT_RED_BLADE}
                      strokeWidth={7}
                      strokeDasharray="280 85 130 85"
                    />
                    <circle
                      r={448 + kick * 12 + drop * 20}
                      stroke={SUN_GOD_GOLD}
                      strokeWidth={4.5}
                      strokeDasharray="200 100"
                    />
                  </g>
                  {/* Radiating Solar Corona Spikes around Perimeter */}
                  <g transform={`rotate(${(-g * 0.25).toFixed(2)})`}>
                    {Array.from({ length: 16 }, (_, k) => {
                      const a = (k / 16) * Math.PI * 2;
                      const r1 = 468 + drop * 18;
                      const r2 = r1 + (k % 2 === 0 ? 58 : 34) + drop * 30;
                      return (
                        <line
                          key={`cor-${k}`}
                          x1={(Math.cos(a) * r1).toFixed(1)}
                          y1={(Math.sin(a) * r1).toFixed(1)}
                          x2={(Math.cos(a) * r2).toFixed(1)}
                          y2={(Math.sin(a) * r2).toFixed(1)}
                          stroke={k % 2 === 0 ? SUN_GOD_GOLD : BRIGHT_RED_BLADE}
                          strokeWidth={k % 2 === 0 ? 3.5 : 2}
                          opacity={0.72}
                        />
                      );
                    })}
                  </g>
                </g>
              )}

              {/* ACT 4 & FINALE: ASCENDING DAWN RAYS + TOWERING HANAFUDA RISING-SUN HORIZON DISC */}
              {isAct4 && (
                <g>
                  {/* Finale Warm Ascending Dawn Sunlight Rays */}
                  {isLast && (
                    <g
                      opacity={Math.min(
                        0.92,
                        (0.58 + kick * 0.14 + drop * 0.18) *
                          (1 - loopCool * 0.65) *
                          AURA,
                      )}
                    >
                      {[-2, -1, 0, 1, 2].map((rIdx) => {
                        const sway = Math.sin(g * 0.02 + rIdx * 1.1) * 18;
                        const botX = 540 + rIdx * 122 + sway * 0.5;
                        const topX = 540 + rIdx * 238 + sway * 1.2;
                        const botW = rIdx === 0 ? 105 : 48;
                        const topW = rIdx === 0 ? 270 : 136;
                        return (
                          <polygon
                            key={`dawn-ray-${rIdx}`}
                            points={`${(botX - botW).toFixed(1)},1940 ${(botX + botW).toFixed(1)},1940 ${(topX + topW).toFixed(1)},-20 ${(topX - topW).toFixed(1)},-20`}
                            fill={`url(#tk-dawnray-${index})`}
                            opacity={rIdx === 0 ? 0.58 : 0.34}
                          />
                        );
                      })}
                    </g>
                  )}

                  {/* Stark Hanafuda-Inspired Red-Sun-Over-Horizon Geometric Disc Behind Tanjiro */}
                  <g
                    transform={`translate(540, ${isLast ? 760 : 880})`}
                    opacity={
                      (isLast
                        ? (0.58 + kick * 0.16) * (1 - loopCool * 0.55)
                        : 0.34 + drop * 0.34) * AURA
                    }
                  >
                    {/* Crisp Glowing Sun Disc Rim */}
                    <circle
                      r={isLast ? 380 + kick * 10 : 320 + drop * 20}
                      fill={isLast ? VERMILION_FLAME : BRIGHT_RED_BLADE}
                      fillOpacity={isLast ? 0.16 : 0.09}
                      stroke={isLast ? DAWN_GOLD : BRIGHT_RED_BLADE}
                      strokeWidth={isLast ? 6 : 4}
                    />
                    <circle
                      r={isLast ? 412 + kick * 12 : 352 + drop * 24}
                      fill="none"
                      stroke={isLast ? DAWN_WHITE : COMPASS_ICE}
                      strokeWidth={2}
                      strokeDasharray="240 95 110 95"
                      transform={`rotate(${(g * 0.25).toFixed(2)})`}
                      opacity={0.72}
                    />
                    {/* Minimalist Hanafuda Rising-Sun Rays Radiating Above Horizon */}
                    {isLast &&
                      [-54, -27, 0, 27, 54].map((deg) => {
                        const rad = ((deg - 90) * Math.PI) / 180;
                        return (
                          <line
                            key={`hf-ray-${deg}`}
                            x1={(Math.cos(rad) * 384).toFixed(1)}
                            y1={(Math.sin(rad) * 384).toFixed(1)}
                            x2={(Math.cos(rad) * 510).toFixed(1)}
                            y2={(Math.sin(rad) * 510).toFixed(1)}
                            stroke={DAWN_GOLD}
                            strokeWidth={4}
                            strokeLinecap="round"
                            opacity={0.62}
                          />
                        );
                      })}
                    {/* Dark Horizon Line under the Hanafuda Sun */}
                    <line
                      x1={-460}
                      y1={145}
                      x2={460}
                      y2={145}
                      stroke={isLast ? DAWN_GOLD : TRANSPARENT_SILVER}
                      strokeWidth={2.5}
                      opacity={0.55}
                    />
                  </g>
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* NON-CROP HERO PORTRAIT + 3D DEPTH SLABS + FAKE RAINBOW ECHOES + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 7 Surprise Shots: Stacked Dark Parallax Slabs Trailing Behind Hero */}
            {is3DTsubaShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`tk-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.46 - k * 0.13,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.38) contrast(1.36) saturate(1.15)")}
                </AbsoluteFill>
              ))}

            {/* Fake Rainbow Blade Echoes on High-Energy Drops & Cleaves */}
            {echoPower > 0.14 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: echoPower * 0.34,
                  transform: `translate(${(-side * (24 + echoPower * 32)).toFixed(1)}px, 0px) scale(1.02)`,
                  pointerEvents: "none",
                }}
              >
                {photo(
                  isAct1
                    ? "grayscale(1) sepia(1) saturate(5.8) hue-rotate(174deg) brightness(0.82)"
                    : isSelflessCut
                      ? "grayscale(1) contrast(1.55) brightness(0.92)"
                      : "grayscale(1) sepia(1) saturate(5.8) hue-rotate(-36deg) brightness(0.84)",
                )}
              </AbsoluteFill>
            )}

            {photo(grade)}

            {/* Crisp Drop Impact Zoom-Echo */}
            {isDrop && hitAge < 7 && !isLast && (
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

            {/* Tight Elemental Chromatic Split strictly on Drops & Sword Cleaves */}
            {split > 8 && !isSakugaInkFrame && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.4, split * 0.0095),
                    transform: `translate(${(-split).toFixed(1)}px, ${(split * 0.09).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    isAct1
                      ? "grayscale(1) sepia(1) saturate(6.0) hue-rotate(170deg) brightness(0.78)"
                      : "grayscale(1) sepia(1) saturate(6.2) hue-rotate(-52deg) brightness(0.76)",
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
                    isAct1
                      ? "grayscale(1) sepia(1) saturate(5.8) hue-rotate(196deg) brightness(0.74)"
                      : isSelflessCut
                        ? "grayscale(1) contrast(1.65) brightness(0.92)"
                        : "grayscale(1) sepia(1) saturate(5.4) hue-rotate(-8deg) brightness(0.84)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Four-Act Elemental Rim Lighting + Act 2 Scarlet Blood-Eyed Rage Haze on Heavy Hits */}
          <AbsoluteFill
            style={{
              background: isCrimsonInkAccent
                ? `linear-gradient(135deg, ${BRIGHT_RED_BLADE}74 0%, transparent 38%, transparent 64%, ${BRIGHT_RED_BLADE}62 100%)`
                : isAct1
                  ? `linear-gradient(142deg, ${HOKUSAI_INDIGO}48 0%, transparent 36%, transparent 64%, ${SEAFOAM_CYAN}44 100%)`
                  : isAct2
                    ? `linear-gradient(138deg, ${VERMILION_FLAME}56 0%, transparent 34%, transparent 62%, ${(drop > 0.28 ? EXPLODING_MAGENTA : MOLTEN_AMBER)}4c 100%)`
                    : isAct3
                      ? `linear-gradient(135deg, ${BRIGHT_RED_BLADE}58 0%, transparent 34%, transparent 62%, ${SUN_GOD_GOLD}52 100%)`
                      : isSelflessCut
                        ? `linear-gradient(145deg, ${COMPASS_ICE}44 0%, transparent 38%, transparent 64%, ${BRIGHT_RED_BLADE}34 100%)`
                        : `linear-gradient(150deg, ${DAWN_GOLD}52 0%, transparent 38%, transparent 64%, ${VERMILION_FLAME}3c 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                (isCrimsonInkAccent
                  ? 0.88
                  : (isAct2 && drop > 0.25 ? 0.56 : 0.38) + kick * 0.2 + drop * 0.28) *
                  AURA,
              ),
              pointerEvents: "none",
            }}
          />

          {/* Total Concentration Vignette (deep crimson shadow in Act 2; squeezes inward on build!) */}
          <AbsoluteFill
            style={{
              background: isAct2
                ? `radial-gradient(ellipse at 50% 45%, transparent ${(48 - build * 10 + drop * 5).toFixed(1)}%, rgba(76,5,16,${(0.36 + build * 0.22).toFixed(2)}) 78%, rgba(11,4,4,0.82) 100%)`
                : `radial-gradient(ellipse at 50% 45%, transparent ${(52 - build * 10 + drop * 6).toFixed(1)}%, rgba(6,10,18,${(0.28 + build * 0.22 - drop * 0.05).toFixed(2)}) 78%, rgba(6,10,18,0.74) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* FOREGROUND BORDER VFX SVG: TOTAL CONCENTRATION BREATH, SNOW, ELEMENTAL PARTICLES, 3D EMBERS & INK LINES */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. TOTAL CONCENTRATION BREATHING INHALE LINES (PRE-DROP TENSION!) */}
              {inhaleLines.map((ln, i) => (
                <line
                  key={`tk-inh-${i}`}
                  x1={ln.x1.toFixed(1)}
                  y1={ln.y1.toFixed(1)}
                  x2={ln.x2.toFixed(1)}
                  y2={ln.y2.toFixed(1)}
                  stroke={ln.col}
                  strokeWidth={2.4 + build * 2}
                  strokeLinecap="round"
                  opacity={ln.op}
                />
              ))}

              {/* 2. ACT 1 SUBTLE CURLING HOKUSAI WOODBLOCK WATER ARCS IN OUTER CORNERS */}
              {isAct1 && (
                <g
                  fill="none"
                  strokeLinecap="round"
                  opacity={(0.36 + kick * 0.2 + drop * 0.26) * AURA}
                >
                  <path
                    d="M -30 1840 Q 95 1620 205 1705 Q 250 1745 205 1795"
                    stroke={SEAFOAM_CYAN}
                    strokeWidth={5}
                    strokeDasharray="180 60"
                    strokeDashoffset={-g * 4}
                  />
                  <path
                    d="M 1110 240 Q 980 420 875 340 Q 830 300 875 250"
                    stroke={HOKUSAI_INDIGO}
                    strokeWidth={6}
                    strokeDasharray="170 65"
                    strokeDashoffset={g * 4}
                  />
                </g>
              )}

              {/* 3. MODE 7 SURPRISE SHOTS: Z-SPACE SOLAR EMBERS FLYING STRAIGHT TOWARD LENS */}
              {is3DTsubaShot &&
                Array.from({ length: 24 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`tk-zp-${i}`) +
                      g * (0.0074 + random(`tk-zs-${i}`) * 0.0068)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`tk-za-${i}`) * Math.PI * 2 + g * 0.0038;
                  const rad = (200 + random(`tk-zr-${i}`) * 270) * persp;
                  const r = (1.9 + random(`tk-zw-${i}`) * 2.4) * persp;
                  const op = Math.min(
                    0.96,
                    Math.sin((1 - z) * Math.PI) * 0.94 * AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 4 === 0
                      ? DAWN_WHITE
                      : i % 3 === 0
                        ? actSecondary
                        : actPrimary;
                  return (
                    <g key={`tk-z3d-${i}`} opacity={op}>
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

              {/* 4. EXPANDING ELEMENTAL SHOCKWAVE RING ON DROPS & CLEAVES */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={actSecondary}
                    strokeWidth={38 * (1 - ringEase * 0.6)}
                    opacity={0.46}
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
                    stroke={DAWN_WHITE}
                    strokeWidth={3.5 * (1 - ringEase * 0.5)}
                    strokeDasharray="175 95"
                    strokeDashoffset={-g * 12 * side}
                    opacity={0.85}
                  />
                </g>
              )}

              {/* 5. ACT 1 DRIFTING SNOW FLECKS (RETURNS SUBTLY ON FINALE LOOP COOLING) */}
              {snowParticles.map((sn, i) => (
                <g key={`tk-sn-${i}`} opacity={sn.op}>
                  <circle
                    cx={sn.x.toFixed(1)}
                    cy={sn.y.toFixed(1)}
                    r={(sn.r * 2.2).toFixed(1)}
                    fill={SEAFOAM_CYAN}
                    opacity={0.22}
                  />
                  <circle
                    cx={sn.x.toFixed(1)}
                    cy={sn.y.toFixed(1)}
                    r={sn.r.toFixed(1)}
                    fill={FROST_WHITE}
                  />
                </g>
              ))}

              {/* 6. ACT-SPECIFIC BORDER PARTICLES (WATER DROPLETS / ASH & BLOOD / SOLAR EMBERS / DAWN MOTES) */}
              {borderParticles.map((pt, i) =>
                pt.isOrb ? (
                  <g key={`tk-pt-${i}`} opacity={0.84}>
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
                ) : (
                  <line
                    key={`tk-pt-${i}`}
                    x1={pt.x.toFixed(1)}
                    y1={pt.y.toFixed(1)}
                    x2={pt.x.toFixed(1)}
                    y2={(pt.y + pt.tail).toFixed(1)}
                    stroke={pt.col}
                    strokeWidth={pt.size}
                    strokeLinecap="round"
                    opacity={0.86}
                  />
                ),
              )}

              {/* 7. UFOTABLE RADIAL SAKUGA INK SPEED-LINES ON IMPACT FRAMES & PEAK DROPS */}
              {showSpeedLines && (
                <g opacity={isSakugaInkFrame ? 0.94 : drop * 0.8}>
                  {Array.from({ length: 28 }, (_, i) => {
                    const a =
                      (i / 28) * Math.PI * 2 +
                      random(`tk-sp-${beatNo}-${i}`) * 0.13;
                    const r0 =
                      535 +
                      random(`tk-spr-${beatNo}-${i}`) * 220 +
                      hitAge * 38;
                    const pts = `${(540 + Math.cos(a) * r0).toFixed(1)},${(960 + Math.sin(a) * r0).toFixed(1)} ${(540 + Math.cos(a - 0.011) * 1460).toFixed(1)},${(960 + Math.sin(a - 0.011) * 1460).toFixed(1)} ${(540 + Math.cos(a + 0.011) * 1460).toFixed(1)},${(960 + Math.sin(a + 0.011) * 1460).toFixed(1)}`;
                    const col = isSakugaInkFrame
                      ? isCrimsonInkAccent && i % 3 === 0
                        ? BRIGHT_RED_BLADE
                        : DAWN_WHITE
                      : i % 3 === 0
                        ? actSecondary
                        : i % 2 === 0
                          ? actPrimary
                          : DAWN_WHITE;
                    return <polygon key={`tk-spl-${i}`} points={pts} fill={col} />;
                  })}
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* Sleek Diagonal Anamorphic Katana Blade Flare across Drop Peaks */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: -120,
                right: -120,
                top: isLast ? 820 : 900 + Math.sin(g * 0.09) * 14,
                height: 54,
                background: isAct1
                  ? `linear-gradient(180deg, transparent 0%, ${HOKUSAI_INDIGO}68 24%, ${SEAFOAM_CYAN}dd 44%, ${FROST_WHITE} 50%, ${SEAFOAM_CYAN}dd 56%, ${HOKUSAI_INDIGO}68 76%, transparent 100%)`
                  : isSelflessCut
                    ? `linear-gradient(180deg, transparent 0%, ${COMPASS_ICE}64 26%, ${BRIGHT_RED_BLADE}bb 44%, ${FROST_WHITE} 50%, ${BRIGHT_RED_BLADE}bb 56%, ${COMPASS_ICE}64 74%, transparent 100%)`
                    : `linear-gradient(180deg, transparent 0%, ${VERMILION_FLAME}6e 24%, ${SUN_GOD_GOLD}ee 43%, ${DAWN_WHITE} 50%, ${SUN_GOD_GOLD}ee 57%, ${VERMILION_FLAME}6e 76%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `rotate(${(side * -7.5).toFixed(1)}deg) scaleY(${(0.32 + drop * 0.85 + impactVib * 0.6 + (isLast ? 0.24 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Mode 7 Rengoku Flame-Tsuba Brushed-Gold Gleam & Diagonal Dawn Sheen */}
          {(is3DTsubaShot || isAct3 || isLast) && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 39%, ${SUN_GOD_GOLD}4a 48%, ${DAWN_WHITE}62 50%, ${VERMILION_FLAME}38 53%, transparent 63%)`,
                transform: `translateX(${(-1300 + smooth(u) * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: (isLast ? 0.56 : is3DTsubaShot ? 0.54 : 0.36) * AURA,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Crisp Brief Elemental Drop Bloom (no prolonged ugly strobe spam) */}
          <AbsoluteFill
            style={{
              background: isCrimsonInkAccent ? BRIGHT_RED_BLADE : actPrimary,
              mixBlendMode: "overlay",
              opacity: isSakugaInkFrame
                ? 0.42
                : !isLast && isDrop && hitAge < 2.4
                  ? 0.42 * (1 - hitAge / 2.4)
                  : kick * 0.05,
              pointerEvents: "none",
            }}
          />

          {/* Hairline Elemental Perimeter Border (subtle Ichimatsu emerald-gold glints on beats) */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? DAWN_WHITE : build > 0.45 ? SUN_GOD_GOLD : actPrimary}`,
              opacity: 0.28 + kick * 0.2 + build * 0.24 + drop * 0.32,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />

          {/* Seamless Finale Loop Cooling: cools golden dawn back into Act 1 twilight mountain blue */}
          {loopCool > 0.01 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 44%, rgba(6,10,18,0.22) 26%, ${INDIGO_DEEP}88 72%, ${MOUNTAIN_SLATE} 100%)`,
                opacity: loopCool * 0.8,
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          MINIMAL SAFE-ZONE WATERMARK (HANAFUDA RISING-SUN DISC EMBLEM) + PROGRESS BAR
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
            backgroundColor: "rgba(6, 10, 18, 0.88)",
            borderLeft: `5px solid ${isAct1 ? SEAFOAM_CYAN : VERMILION_FLAME}`,
            borderRight: `3px solid ${isAct1 ? ICHIMATSU_EMERALD : SUN_GOD_GOLD}`,
            transform: `scale(${(1 + kick * 0.022 + drop * 0.038).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Minimalist Red-Sun-Disc / Hanafuda Earring Geometric Emblem */}
          <svg width="20" height="26" viewBox="0 0 20 26">
            <rect
              x="1.5"
              y="1.5"
              width="17"
              height="23"
              rx="2"
              fill={DAWN_WHITE}
              stroke={isAct1 ? SEAFOAM_CYAN : SUN_GOD_GOLD}
              strokeWidth="1.2"
            />
            {/* Rising Crimson Sun Disc */}
            <circle cx="10" cy="9.5" r="4.8" fill={VERMILION_FLAME} />
            {/* Minimalist Sun Rays */}
            <line
              x1="10"
              y1="14.5"
              x2="10"
              y2="20"
              stroke={VERMILION_FLAME}
              strokeWidth="1.4"
            />
            <line
              x1="6.5"
              y1="14"
              x2="4"
              y2="19.5"
              stroke={VERMILION_FLAME}
              strokeWidth="1.2"
            />
            <line
              x1="13.5"
              y1="14"
              x2="16"
              y2="19.5"
              stroke={VERMILION_FLAME}
              strokeWidth="1.2"
            />
            {/* Dark Mountain Horizon Base */}
            <path d="M 2 20.5 Q 10 17.5 18 20.5 L 18 24 L 2 24 Z" fill={MOUNTAIN_SLATE} />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: DAWN_WHITE,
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
          UNCLIPPED TANJIRO SIGNATURE TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: ELEMENTAL CLASH — HOKUSAI WATER CREST -> GOLDEN CRACKS -> HINOKAMI FLAME! */}
            {incType === 0 && (
              <g>
                {/* Phase 1 (t < 0.44): Swirling Hokusai Indigo-and-Foam-White Water Crest */}
                {t < 0.48 && (
                  <g opacity={t < clashIgniteT ? 1 : clamp01((0.48 - t) / 0.1)}>
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 240, side)}
                      fill={HOKUSAI_INDIGO}
                      opacity={0.78}
                    />
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 128, side)}
                      fill={SEAFOAM_CYAN}
                      opacity={0.92}
                    />
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 38, side)}
                      fill={FROST_WHITE}
                    />
                    {/* Golden Ignition Cracks splitting the water core right before Hinokami erupts! */}
                    {t > 0.22 && (
                      <polygon
                        points={clashRibbonPoly(clashTail, clashHead, 16, side)}
                        fill={SUN_GOD_GOLD}
                      />
                    )}
                  </g>
                )}

                {/* Phase 2 (t >= 0.36): Violent Molten Vermilion-Gold Hinokami Solar Flame Eruption! */}
                {t >= clashIgniteT - 0.02 && (
                  <g opacity={1 - easeIn(clashBurstP) * 0.36}>
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 275, side)}
                      fill={VERMILION_FLAME}
                      opacity={0.44}
                    />
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 152, side)}
                      fill={MOLTEN_AMBER}
                      opacity={0.9}
                    />
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 72, side)}
                      fill={SUN_GOD_GOLD}
                    />
                    <polygon
                      points={clashRibbonPoly(clashTail, clashHead, 22, side)}
                      fill={DAWN_WHITE}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 1: OPENING THREAD ("SUKIMA NO ITO") — RAZOR LUMINOUS WHITE SCENT THREAD -> SNAP! */}
            {incType === 1 && (
              <g>
                {/* Stage 1: Single Luminous White Thread shoots diagonally & pulls taut with metallic spark */}
                {t < threadSnapT + 0.14 && (
                  <g
                    opacity={
                      t < threadSnapT
                        ? 1
                        : clamp01(1 - (t - threadSnapT) / 0.14)
                    }
                  >
                    {(() => {
                      const ex = thX0 + thDx * threadDrawP;
                      const ey = thY0 + thDy * threadDrawP;
                      // Micro harmonic curve before snapping razor-straight at t = threadSnapT
                      const slack = Math.sin((1 - threadDrawP) * Math.PI) * 58;
                      const mx = (thX0 + ex) / 2 + thNx * slack;
                      const my = (thY0 + ey) / 2 + thNy * slack;
                      const d = `M ${thX0} ${thY0} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
                      return (
                        <>
                          <path
                            d={d}
                            fill="none"
                            stroke={SEAFOAM_CYAN}
                            strokeWidth={16}
                            opacity={0.45}
                            strokeLinecap="round"
                          />
                          <path
                            d={d}
                            fill="none"
                            stroke={FROST_WHITE}
                            strokeWidth={4.5}
                            strokeLinecap="round"
                          />
                          {/* Micro Metallic Taut-Snap Spark at Center */}
                          {t > 0.22 && (
                            <g transform="translate(540, 930)">
                              <polygon
                                points="-140,0 0,-8 140,0 0,8"
                                fill={FROST_WHITE}
                              />
                              <polygon
                                points="0,-110 -7,0 0,110 7,0"
                                fill={SEAFOAM_CYAN}
                              />
                              <circle r={18} fill={FROST_WHITE} />
                            </g>
                          )}
                        </>
                      );
                    })()}
                  </g>
                )}

                {/* Stage 2: Clean Diagonal Parting Katana Seams */}
                {t >= threadSnapT && (
                  <g opacity={1 - threadOpenP * 0.72}>
                    {[-1, 1].map((sDir) => (
                      <line
                        key={`th-edge-${sDir}`}
                        x1={(thX0 + thNx * threadHalfOpen * sDir).toFixed(1)}
                        y1={(thY0 + thNy * threadHalfOpen * sDir).toFixed(1)}
                        x2={(thX1 + thNx * threadHalfOpen * sDir).toFixed(1)}
                        y2={(thY1 + thNy * threadHalfOpen * sDir).toFixed(1)}
                        stroke={FROST_WHITE}
                        strokeWidth={6}
                      />
                    ))}
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: DRAGON SUN HALO HEAD DANCE VORTEX — COILING VERMILION-GOLD SUN DRAGON ARCS */}
            {incType === 2 && (
              <g opacity={bell * 1.15}>
                <polygon
                  points={dragonCoilPoly(vortexStartDeg, vortexSweepDeg, 490, 82)}
                  fill={VERMILION_FLAME}
                  opacity={0.55}
                />
                <polygon
                  points={dragonCoilPoly(vortexStartDeg, vortexSweepDeg, 490, 44)}
                  fill={SUN_GOD_GOLD}
                  opacity={0.92}
                />
                <polygon
                  points={dragonCoilPoly(vortexStartDeg, vortexSweepDeg, 490, 14)}
                  fill={DAWN_WHITE}
                />
                {/* Leading Radial Flame Edge */}
                {(() => {
                  const rad = ((vortexStartDeg + vortexSweepDeg) * Math.PI) / 180;
                  return (
                    <g strokeLinecap="round">
                      <line
                        x1={540}
                        y1={960}
                        x2={(540 + Math.cos(rad) * 1400).toFixed(1)}
                        y2={(960 + Math.sin(rad) * 1400).toFixed(1)}
                        stroke={VERMILION_FLAME}
                        strokeWidth={34}
                        opacity={0.48}
                      />
                      <line
                        x1={540}
                        y1={960}
                        x2={(540 + Math.cos(rad) * 1400).toFixed(1)}
                        y2={(960 + Math.sin(rad) * 1400).toFixed(1)}
                        stroke={SUN_GOD_GOLD}
                        strokeWidth={11}
                      />
                    </g>
                  );
                })()}
              </g>
            )}

            {/* MODE 3: ICHIMATSU CHECKERED HAORI FLIP-MATRIX — EMERALD/BLACK TILES + GOLD SEAMS */}
            {incType === 3 && ichimatsuData.goldSeamD && (
              <g opacity={bell * 1.15}>
                {ichimatsuData.emeraldOverlayD && (
                  <path
                    d={ichimatsuData.emeraldOverlayD}
                    fill={ICHIMATSU_EMERALD}
                    fillOpacity={0.42}
                  />
                )}
                {ichimatsuData.blackOverlayD && (
                  <path
                    d={ichimatsuData.blackOverlayD}
                    fill={ICHIMATSU_DARK}
                    fillOpacity={0.52}
                  />
                )}
                <path
                  d={ichimatsuData.goldSeamD}
                  fill="none"
                  stroke={SUN_GOD_GOLD}
                  strokeWidth={3.2}
                />
              </g>
            )}

            {/* MODE 4: EXPLODING BLOOD -> BRIGHT RED BLADE SLASH */}
            {incType === 4 && (
              <g>
                {/* Stage 1 (t < 0.36): Vibrant Magenta-Crimson Exploding Blood Droplets flashing along blade axis */}
                {t < bladeFireT + 0.12 && (
                  <g
                    opacity={
                      t < bladeFireT
                        ? 1
                        : clamp01(1 - (t - bladeFireT) / 0.12)
                    }
                  >
                    {Array.from({ length: 14 }, (_, k) => {
                      const q = 0.08 + (k / 13) * 0.84;
                      const off = (random(`eb-o-${index}-${k}`) - 0.5) * 110;
                      const px = brX0 + brDx * q + brNx * off;
                      const py = brY0 + brDy * q + brNy * off;
                      const r = 10 + (k % 4) * 8;
                      return (
                        <g key={`eb-dr-${k}`}>
                          <circle
                            cx={px.toFixed(1)}
                            cy={py.toFixed(1)}
                            r={(r * 2.2).toFixed(1)}
                            fill={EXPLODING_MAGENTA}
                            opacity={0.42}
                          />
                          <circle
                            cx={px.toFixed(1)}
                            cy={py.toFixed(1)}
                            r={r.toFixed(1)}
                            fill={k % 2 === 0 ? EXPLODING_MAGENTA : BRIGHT_RED_BLADE}
                          />
                          <circle
                            cx={px.toFixed(1)}
                            cy={py.toFixed(1)}
                            r={(r * 0.36).toFixed(1)}
                            fill={DAWN_WHITE}
                          />
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* Stage 2 (t >= 0.28): Incandescent Bright Red Nichirin Blade Cleave + Red-Gold Embers */}
                {t >= bladeFireT && (
                  <g opacity={1 - easeIn(bladeSlashP) * 0.45}>
                    <polygon
                      points={taperedKatanaPoly(
                        brX0,
                        brY0,
                        brX1,
                        brY1,
                        0,
                        easeOut(clamp01(bladeSlashP * 1.9)),
                        68,
                      )}
                      fill={BRIGHT_RED_BLADE}
                      opacity={0.78}
                    />
                    <polygon
                      points={taperedKatanaPoly(
                        brX0,
                        brY0,
                        brX1,
                        brY1,
                        0,
                        easeOut(clamp01(bladeSlashP * 1.9)),
                        18,
                      )}
                      fill={DAWN_WHITE}
                    />
                    {/* Parting Incandescent Seams */}
                    {[-1, 1].map((sDir) => (
                      <line
                        key={`br-edge-${sDir}`}
                        x1={(brX0 + brNx * bladeHalfOpen * sDir).toFixed(1)}
                        y1={(brY0 + brNy * bladeHalfOpen * sDir).toFixed(1)}
                        x2={(brX1 + brNx * bladeHalfOpen * sDir).toFixed(1)}
                        y2={(brY1 + brNy * bladeHalfOpen * sDir).toFixed(1)}
                        stroke={BRIGHT_RED_BLADE}
                        strokeWidth={14}
                        opacity={0.75}
                      />
                    ))}
                  </g>
                )}
              </g>
            )}

            {/* MODE 5: TRANSPARENT WORLD & SELFLESS STATE "COMPASS SHATTER" */}
            {incType === 5 && (
              <g>
                {/* Translucent Cyan Snowflake / Compass Grid expanding & freezing before shatter */}
                {t < compassShatterT + 0.2 && (
                  <CompassSnowflakeGrid
                    r={120 + compassGrowP * 440}
                    rot={t < 0.22 ? t * 45 : 10}
                    op={
                      t < compassShatterT
                        ? 0.92
                        : clamp01(1 - (t - compassShatterT) / 0.2)
                    }
                  />
                )}

                {/* Shattering Crystal Shard Seams flying outward */}
                {t >= compassShatterT && compassData.shardSeamD && (
                  <g opacity={1 - easeIn(compassShatterP) * 0.55}>
                    <path
                      d={compassData.shardSeamD}
                      fill="none"
                      stroke={COMPASS_ICE}
                      strokeWidth={7}
                      opacity={0.78}
                    />
                    <path
                      d={compassData.shardSeamD}
                      fill="none"
                      stroke={FROST_WHITE}
                      strokeWidth={2.2}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 6: SETTING SUN TRANSFORMATION (NINTH FORM) — MASSIVE INVERTED SOLAR CRESCENT */}
            {incType === 6 && (
              <g opacity={1 - easeIn(t) * 0.35}>
                <polygon
                  points={settingSunCrescentPoly(sunTail, sunHead, 260, side)}
                  fill={BRIGHT_RED_BLADE}
                  opacity={0.44}
                />
                <polygon
                  points={settingSunCrescentPoly(sunTail, sunHead, 140, side)}
                  fill={VERMILION_FLAME}
                  opacity={0.88}
                />
                <polygon
                  points={settingSunCrescentPoly(sunTail, sunHead, 64, side)}
                  fill={SUN_GOD_GOLD}
                />
                <polygon
                  points={settingSunCrescentPoly(sunTail, sunHead, 18, side)}
                  fill={DAWN_WHITE}
                />
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP BRIEF ELEMENTAL FLASH ON KEY TECHNIQUE DETONATIONS (ZERO PROLONGED STROBES) */}
      {!isFirst &&
        ((incType === 0 && frame >= 4 && frame < 8) ||
          (incType === 1 && frame >= 3 && frame < 7) ||
          (incType === 4 && frame >= 3 && frame < 7) ||
          (incType === 5 && frame >= 4 && frame < 8) ||
          (incType === 6 && frame >= 2 && frame < 6)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 1 || incType === 5
                  ? COMPASS_ICE
                  : incType === 4
                    ? BRIGHT_RED_BLADE
                    : DAWN_GOLD,
              mixBlendMode: "screen",
              opacity:
                0.38 *
                (1 -
                  clamp01(
                    (frame -
                      (incType === 6
                        ? 2
                        : incType === 1 || incType === 4
                          ? 3
                          : 4)) /
                      4.2,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const TanjiroHinokamiDawn: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={MOUNTAIN_SLATE}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);