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
// TUNE THESE TO YOUR OMINOUS SLOWED PHONK / HEAVY DISTORTED ANIME 808 TRACK
// ============================================================================
const DROP_EVERY = 4; // every Nth beat detonates a crushing Conqueror's Haki drop
const BEAT_OFFSET = 0; // frames: + if hits land early, - if they land late
const SHAKE = 1; // composed footstep thump & crushing sword-recoil scale (0.75 calmer, 1.25 brutal)
const AURA = 1.2; // Haoshoku ink lightning, pressure rings, cracks & border ember intensity
const SURPRISE_EVERY = 4; // triggers a 3D Sovereign Cloak-Sweep Card Flip shot every Nth cut

// ============================================================================
// RED-HAIRED SHANKS FOUR-ACT PALETTE
// Sunset Maritime -> Royal Figarland / East Blue -> Marineford Crimson -> Final Saga Void
// ============================================================================
const VOID_OBSIDIAN = "#040104";
const ROYAL_OBSIDIAN = "#050206";
const OCEAN_SLATE = "#0F172A";
const SUNSET_GOLD = "#F59E0B";
const ORO_AMBER = "#B45309";
const HAIR_CRIMSON = "#DC2626";

const MARBLE_NAVY = "#1E293B";
const IMPERIAL_GOLD = "#F5C542";
const EAST_BLUE_EMERALD = "#064E3B";
const STRAW_GOLD = "#FACC15";

const HAKI_CRIMSON = "#E11D2E";
const HAKI_DEEP = "#4A040E";
const MAGMA_ORANGE = "#FF6A00";
const STEEL_WHITE = "#F8FAFC";

const SUPREME_SCARLET = "#FF1638";
const HAKI_MAGENTA = "#FF2A5F";
const FINAL_GOLD = "#FFD21F";
const PURE_WHITE = "#FFFFFF";

// ~1/3 second active overlap so outgoing & incoming frames cleave, suppress & split together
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
 * Resolves which of Shanks' 4 mythic saga acts a shot belongs to:
 * 1: God Valley, Straw Hat Origins & Cabin Boy Days
 * 2: The Hidden Blade, Severed Contract & The Bet on the New Era
 * 3: Yonko Balance & Silencing Marineford
 * 4: Wi-Fi Haki, Divine Departure & Final Saga Sovereign
 */
const actAt = (i: number, total: number): 1 | 2 | 3 | 4 => {
  if (total <= 1 || i === total - 1) return 4;
  const p = i / (total - 1);
  if (p < 0.25) return 1;
  if (p < 0.52) return 2;
  if (p < 0.78) return 3;
  return 4;
};

// 8 Bespoke Shanks Signature Transitions:
// 0: Observation-Killer Sensory Blindout (tunnel silence -> crimson eye-flash slit -> snap open)
// 1: Gryphon Draw -> Divine Departure (Kamusari) Cleave (steel glint -> crimson-black crescent)
// 2: Conqueror's Sky-Split Horizon Part (slanted horizon tension -> sky & sea part opposite ways)
// 3: Wi-Fi Haki Sniper Beam Strike (corner-to-center jagged ink bolt -> tremor lock -> shatter)
// 4: Three-Claw Scar Slash Wipe (3 parallel slanted crimson-white gashes pulling strips apart)
// 5: Twin-Mirror Figarland Fracture (vertical gold seam royal vs pirate -> crimson-gold shards)
// 6: Severed-Contract Ash Peel & Straw-Hat Breeze (dark seal ash off left, sunlit motes from right)
// 7: 3D Sovereign Cloak-Sweep Card Flip (surprise 3D flip + obsidian cloak slabs + Z-space Haki sparks)
const SKILL_ORDER = [1, 0, 4, 2, 3, 6];

const isSurprise3D = (i: number, total: number): boolean =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const transitionAt = (i: number, total: number): number => {
  if (i <= 0) return -1;
  // Final sovereign monument enters via an explosive Divine Departure cleave (Mode 1)
  if (total > 2 && i === total - 1) return 1;
  // Chapter-shift cuts entering Act 2 or Act 3 intentionally trigger Twin-Mirror Figarland Fracture!
  if (
    total >= 6 &&
    ((actAt(i, total) === 2 && actAt(i - 1, total) === 1) ||
      (actAt(i, total) === 3 && actAt(i - 1, total) === 2))
  ) {
    return 5;
  }
  // Entering Act 4 unleashes Conqueror's Sky-Split Horizon Part
  if (total >= 6 && actAt(i, total) === 4 && actAt(i - 1, total) === 3) {
    return 2;
  }
  // Every 4th cut unleashes a 3D Sovereign Cloak-Sweep Card Flip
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
// AUTHENTIC DUAL-LAYER CONQUEROR'S HAKI (HAOSHOKU) INK LIGHTNING ENGINE
// Thick jagged pitch-black ink cores wrapped in blood-crimson & white-hot rims
// Rendered in normal blend so obsidian cores stay pitch-black against bright shots!
// ============================================================================
const haoshokuBoltPts = (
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
        (random(`${seed}-${it}-${i}`) - 0.5) * 2 * disp * (0.28 + env * 0.88);
      next.push(
        {
          x: (p.x + q.x) / 2 - ((q.y - p.y) / len) * off,
          y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.53;
  }
  return pts;
};

const curvedHaoshokuPts = (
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
  let disp = rough * 0.44;
  for (let it = 0; it < 3; it++) {
    const next: Pt[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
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

const slicePts = (pts: Pt[], prog: number): Pt[] => {
  if (prog >= 0.99 || pts.length < 2) return pts;
  const exact = clamp01(prog) * (pts.length - 1);
  const idx = Math.floor(exact);
  const frac = exact - idx;
  const out = pts.slice(0, idx + 1);
  if (idx + 1 < pts.length && frac > 0.01) {
    const a = pts[idx];
    const b = pts[idx + 1];
    out.push({ x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac });
  }
  return out;
};

const taperedInkBoltPoly = (pts: Pt[], maxHalfW: number): string => {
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
    const profile =
      Math.pow(Math.sin(k * Math.PI), 0.7) * (1.14 - k * 0.54);
    const hw = Math.max(0.3, maxHalfW * profile);
    const p = pts[i];
    left.push(`${(p.x + nx * hw).toFixed(1)},${(p.y + ny * hw).toFixed(1)}`);
    right.unshift(
      `${(p.x - nx * hw).toFixed(1)},${(p.y - ny * hw).toFixed(1)}`,
    );
  }
  return left.concat(right).join(" ");
};

/**
 * Authentic Haoshoku Ink Lightning Bolt:
 * Feathered blood-crimson outer glow + magenta-red hot rim + sharp white-hot edge glint +
 * thick jagged pitch-black ink core.
 */
const HaoshokuInkBolt: React.FC<{
  pts: Pt[];
  op: number;
  scale?: number;
}> = ({ pts, op, scale = 1 }) => {
  if (op <= 0.01 || pts.length < 2) return null;
  return (
    <g opacity={op}>
      <polygon
        points={taperedInkBoltPoly(pts, 24 * scale)}
        fill={SUPREME_SCARLET}
        opacity={0.16}
      />
      <polygon
        points={taperedInkBoltPoly(pts, 13.5 * scale)}
        fill={HAKI_CRIMSON}
        opacity={0.44}
      />
      <polygon
        points={taperedInkBoltPoly(pts, 8.2 * scale)}
        fill={HAKI_MAGENTA}
        opacity={0.92}
      />
      <polygon
        points={taperedInkBoltPoly(pts, 6.1 * scale)}
        fill={PURE_WHITE}
        opacity={0.78}
      />
      <polygon
        points={taperedInkBoltPoly(pts, 4.4 * scale)}
        fill={VOID_OBSIDIAN}
        opacity={0.98}
      />
    </g>
  );
};

// ============================================================================
// GEOMETRY HELPERS: KAMUSARI CRESCENT, CLAW SLASHES, FIGARLAND SHARDS, PRESSURE CRACKS
// ============================================================================

/**
 * Sweeping diagonal crescent curve for Mode 1 (Divine Departure / Kamusari Cleave).
 */
const kamusariPt = (q: number, dir: number): Pt => {
  const m = 1 - q;
  const x =
    m * m * m * -200 +
    3 * m * m * q * 620 +
    3 * m * q * q * 920 +
    q * q * q * 1280;
  const y =
    m * m * m * 1740 +
    3 * m * m * q * 1200 +
    3 * m * q * q * 540 +
    q * q * q * 160;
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
    const a = kamusariPt(Math.max(0, q - 0.012), dir);
    const b = kamusariPt(Math.min(1, q + 0.012), dir);
    const p = kamusariPt(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const halfW = (Math.sin(Math.PI * Math.pow(k, 1.2)) * maxWidth) / 2;
    const nx = (-(b.y - a.y) / len) * halfW;
    const ny = ((b.x - a.x) / len) * halfW;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

/**
 * Diagonal ribbon clip-path for each of Blackbeard's 3 parallel claw slashes (Mode 4).
 */
const clawStripPath = (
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

const taperedSlashPoly = (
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
  const steps = 16;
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
 * Builds Twin-Mirror Figarland Fracture shards shattering outward from the central
 * vertical gold mirror line (Mode 5 — Royal Mary Geoise vs. Stormy Pirate Crimson).
 */
const buildFigarlandMirrorShatter = (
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
    isRoyalSide: boolean;
    op: number;
  }>;
} => {
  const cols = 4;
  const rows = 8;
  const cw = 1080 / cols;
  const ch = 1920 / rows;
  const clipParts: string[] = [];
  const shards: Array<{
    pts: string;
    cx: number;
    cy: number;
    dx: number;
    dy: number;
    rot: number;
    isRoyalSide: boolean;
    op: number;
  }> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const y0 = r * ch;
      const cx = x0 + cw / 2;
      const cy = y0 + ch / 2;
      const isRoyalSide = cx < 540;
      const distFromSpine = Math.abs(cx - 540) / 540;
      const delay =
        distFromSpine * 0.36 + random(`sh-fm-${index}-${c}-${r}`) * 0.14;
      const localP = clamp01((shatterP - delay) / 0.52);

      if (localP > 0.01) {
        const s = easeOut(localP) * 1.04;
        const hw = (cw / 2) * s;
        const hh = (ch / 2) * s;
        clipParts.push(
          `M ${(cx - hw).toFixed(1)} ${(cy - hh).toFixed(1)} h ${(hw * 2).toFixed(1)} v ${(hh * 2).toFixed(1)} h ${(-hw * 2).toFixed(1)} Z`,
        );
      }

      if (shatterP > 0.02 && localP < 0.95) {
        const fly = easeIn(localP);
        const dir = isRoyalSide ? -1 : 1;
        const spd = 280 + random(`sh-fs-${index}-${c}-${r}`) * 380;
        const hw = cw * 0.44;
        const hh = ch * 0.44;
        const pts = `${(-hw).toFixed(1)},${(-hh).toFixed(1)} ${hw.toFixed(1)},${(-hh * 0.85).toFixed(1)} ${(hw * 0.9).toFixed(1)},${hh.toFixed(1)} ${(-hw * 0.85).toFixed(1)},${(hh * 0.9).toFixed(1)}`;
        shards.push({
          pts,
          cx,
          cy,
          dx: dir * fly * spd,
          dy: (random(`sh-fy-${index}-${c}-${r}`) - 0.5) * fly * 280,
          rot: dir * fly * 68,
          isRoyalSide,
          op: clamp01(1 - localP * 0.94) * 0.72,
        });
      }
    }
  }

  return { clipD: clipParts.join(" "), shards };
};

/**
 * Generates deterministic atmospheric Haki pressure hairline cracks creeping inward
 * from the 4 outer corners on Moby Dick / Marineford / Wi-Fi Haki drops.
 */
const cornerCrackPaths = (
  seed: number,
  reach: number,
): Array<{ d: string; subD: string }> => {
  if (reach <= 0.02) return [];
  const corners = [
    { x: 0, y: 0, dx: 1, dy: 1 },
    { x: 1080, y: 0, dx: -1, dy: 1 },
    { x: 0, y: 1920, dx: 1, dy: -1 },
    { x: 1080, y: 1920, dx: -1, dy: -1 },
  ];

  return corners.map((c, idx) => {
    const len = (170 + (idx % 2) * 55) * reach;
    const p1x = c.x + c.dx * len * 0.36;
    const p1y = c.y + c.dy * len * 0.28 + (random(`ck1-${seed}-${idx}`) - 0.5) * 28;
    const p2x = c.x + c.dx * len * 0.68 + (random(`ck2-${seed}-${idx}`) - 0.5) * 30;
    const p2y = c.y + c.dy * len * 0.66;
    const p3x = c.x + c.dx * len;
    const p3y = c.y + c.dy * len * 0.95;

    const b1x = p1x + c.dx * len * 0.34;
    const b1y = p1y + c.dy * len * 0.06;
    const b2x = p2x + c.dx * len * 0.06;
    const b2y = p2y + c.dy * len * 0.3;

    return {
      d: `M ${c.x} ${c.y} L ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${p3x.toFixed(1)} ${p3y.toFixed(1)}`,
      subD: `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${b1x.toFixed(1)} ${b1y.toFixed(1)} M ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${b2x.toFixed(1)} ${b2y.toFixed(1)}`,
    };
  });
};

// ============================================================================
// MAIN SHANKS "AKAGAMI HAKI" SCENE (ZERO-LAG 60FPS, NON-CROP CONTAIN FRAMING)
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
  const brandName = brand.name || "SHANKS // AKAGAMI";

  // ==========================================================================
  // 00. FOUR-ACT MYTHIC EVOLUTION
  //     Act 1: God Valley & Cabin Boy -> Act 2: Hidden Blade & New Era ->
  //     Act 3: Marineford Yonko -> Act 4: Wi-Fi Haki, Kamusari & Final Saga
  // ==========================================================================
  const act = actAt(index, total);
  const isAct1 = act === 1;
  const isAct2 = act === 2;
  const isAct3 = act === 3;
  const isAct4 = act === 4;

  const storyProg = total > 1 ? index / (total - 1) : 1;
  // Early Act 2 carries cold Mary Geoise Figarland marble-navy; late Act 2 shifts to East Blue emerald/gold
  const isMaryGeoiseSubAct = isAct2 && storyProg < 0.39;
  // Mid Act 3 flashes brief Akainu molten-orange magma contrast on clash cuts
  const isMagmaClashCut = isAct3 && index % 2 === 1;

  const actPrimary = isAct1
    ? SUNSET_GOLD
    : isMaryGeoiseSubAct
      ? IMPERIAL_GOLD
      : isAct2
        ? STRAW_GOLD
        : isAct3
          ? HAKI_CRIMSON
          : SUPREME_SCARLET;

  const actSecondary = isAct1
    ? HAIR_CRIMSON
    : isMaryGeoiseSubAct
      ? MARBLE_NAVY
      : isAct2
        ? EAST_BLUE_EMERALD
        : isMagmaClashCut
          ? MAGMA_ORANGE
          : FINAL_GOLD;

  const accent = brand.color || (isAct1 ? SUNSET_GOLD : SUPREME_SCARLET);

  // ==========================================================================
  // 01. "HAND ON THE HILT" BEAT ENGINE & PRE-DROP SILENCE TENSION
  // ==========================================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const sharedPulse = Array.isArray(beatFrames)
    ? beatPulseAt(g, beatFrames, 1.8)
    : 0;

  const kick = Math.max(Math.exp(-hitAge / 3.0), sharedPulse * 0.85);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  // Finale stays sovereign & unhurried, softening sharp rapid drop spikes
  const drop = isDrop ? Math.exp(-hitAge / 6.8) * (isLast ? 0.44 : 1) : 0;

  // 7-frame pre-drop "Hand on the Hilt" inhale: dims ambient light, slows particles & squeezes void!
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 7) : 0;

  // ==========================================================================
  // 02. EIGHT BESPOKE SHANKS SIGNATURE TRANSITIONS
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

  // Selective 3D Sovereign Cloak-Sweep Card Flip every 4th cut
  const is3DCloakShot = isSurprise3D(index, total);

  // Intentional Shot Rhythm: silent poised holds magnifying Kamusari & Sky-Split explosions
  const isSovereignHold =
    isLast || isAct2 || (!isAct1 && index % 3 === 1);

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let flipX = 0;
  let flipY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // Mode 0: Observation-Killer Sensory Blindout (tunnel silence t<0.34 -> crimson eye slit -> snap open!)
  const obsOpenT = 0.34;
  const obsOpenP = easeOut(clamp01((t - obsOpenT) / (1 - obsOpenT)));
  const obsInsetV = t < obsOpenT ? 50 : Math.max(0, 50 - obsOpenP * 51);

  // Mode 1: Gryphon Draw -> Divine Departure (Kamusari) Cleave (steel glint t<0.24 -> crescent cleave!)
  const kamFireT = 0.24;
  const kamP = clamp01((t - kamFireT) / (1 - kamFireT));
  const kamHead = easeOut(clamp01(kamP * 1.28));
  const kamTail = easeIO(clamp01((kamP - 0.16) / 0.84));
  const kamDiag = interpolate(easeOut(kamP), [0, 1], [-520, 1620], CLAMP);

  // Mode 2: Conqueror's Sky-Split Horizon Part (slanted horizon tension t<0.28 -> sky & sea part!)
  const skyCrackT = 0.28;
  const skyPartP = easeOut(clamp01((t - skyCrackT) / (1 - skyCrackT)));
  const skyHalfGap = t < skyCrackT ? 0 : skyPartP * 1080;
  const skyTilt = 140 * side;

  // Mode 3: Wi-Fi Haki Sniper Beam Strike (corner bolt strikes focal point t<0.38 -> pressure shatter!)
  const wifiHitT = 0.38;
  const wifiDrawP = easeOut(clamp01(t / 0.26));
  const wifiBurstP = clamp01((t - wifiHitT) / (1 - wifiHitT));
  const wifiOrigin: Pt = { x: side > 0 ? -40 : 1120, y: 180 };
  const wifiTarget: Pt = { x: 540, y: 880 };
  const wifiRevealR = t < wifiHitT ? 0 : easeOut(wifiBurstP) * 1760;
  const wifiBolt =
    incType === 3 && wipe
      ? haoshokuBoltPts(`sh-wifi-${index}`, wifiOrigin, wifiTarget, 105, 5)
      : [];

  // Mode 4: Three-Claw Scar Slash Wipe (3 parallel slanted crimson-white claw gashes)
  const clawStartX = side > 0 ? -120 : 1200;
  const clawEndX = side > 0 ? 1200 : -120;
  const clawSpecs = [-295, 0, 295].map((yOff, k) => {
    const delay = k * 0.085;
    const reach = easeOut(clamp01((t - delay) * 2.2));
    const tail = easeIO(clamp01((t - delay - 0.16) / 0.72));
    const openHalfW =
      t > delay
        ? 18 + easeIn(clamp01((t - delay - 0.12) / (0.88 - delay))) * 560
        : 0;
    return {
      x0: clawStartX,
      y0: 500 + yOff,
      x1: clawEndX,
      y1: 1420 + yOff,
      reach,
      tail,
      openHalfW,
    };
  });

  // Mode 5: Twin-Mirror Figarland Fracture (vertical gold mirror seam t<0.30 -> crimson-gold shards!)
  const mirrorBreakT = 0.3;
  const mirrorBreakP = clamp01((t - mirrorBreakT) / (1 - mirrorBreakT));
  const mirrorData =
    incType === 5 && wipe && t < 0.999
      ? buildFigarlandMirrorShatter(index, mirrorBreakP)
      : { clipD: "", shards: [] };

  // Mode 6: Severed-Contract Ash Peel & Straw-Hat Breeze (peels from right->left as ash leaves left!)
  const ashFront = interpolate(easeOut(t), [0, 1], [-460, 1620], CLAMP);

  const is3DCardWipe = wipe && incType === 7;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      // Observation-Killer Sensory Blindout -> crimson eye slit snaps open vertically!
      clipPath = `inset(${obsInsetV.toFixed(2)}% 0% ${obsInsetV.toFixed(2)}% 0%)`;
      if (t < obsOpenT) opacity = 0;
      sc = 1 + (1 - obsOpenP) * 0.18;
      bright = 1 + (1 - obsOpenP) * 0.42;
    } else if (incType === 1) {
      // Gryphon Draw -> Divine Departure (Kamusari) Cleave
      if (t < kamFireT) {
        opacity = 0;
      } else {
        if (side > 0) {
          clipPath = `polygon(-380px 1920px, -380px 0px, ${(kamDiag - 240).toFixed(1)}px 0px, ${(kamDiag + 340).toFixed(1)}px 1920px)`;
        } else {
          const inv = 1080 - kamDiag;
          clipPath = `polygon(1460px 1920px, 1460px 0px, ${(inv + 240).toFixed(1)}px 0px, ${(inv - 340).toFixed(1)}px 1920px)`;
        }
        sc = 1 + (1 - easeOut(kamP)) * 0.18;
        rot = (1 - easeOut(kamP)) * -5 * side;
        bright = 1 + (1 - kamP) * 0.46;
      }
    } else if (incType === 2) {
      // Conqueror's Sky-Split Horizon Part -> upper sky & lower sea part exposing incoming shot!
      if (t < skyCrackT) {
        opacity = 0;
      } else {
        const yLTop = 960 - skyTilt - skyHalfGap;
        const yRTop = 960 + skyTilt - skyHalfGap;
        const yRBot = 960 + skyTilt + skyHalfGap;
        const yLBot = 960 - skyTilt + skyHalfGap;
        clipPath = `polygon(-40px ${yLTop.toFixed(1)}px, 1120px ${yRTop.toFixed(1)}px, 1120px ${yRBot.toFixed(1)}px, -40px ${yLBot.toFixed(1)}px)`;
        sc = 1 + (1 - skyPartP) * 0.16;
        bright = 1 + (1 - skyPartP) * 0.46;
      }
    } else if (incType === 3) {
      // Wi-Fi Haki Sniper Beam Strike -> radial pressure shatter from focal hit point!
      clipPath = `circle(${wifiRevealR.toFixed(1)}px at ${wifiTarget.x}px ${wifiTarget.y}px)`;
      if (t < wifiHitT) opacity = 0;
      sc = 1.24 - easeOut(wifiBurstP) * 0.24;
      bright = 1 + (1 - wifiBurstP) * 0.46;
    } else if (incType === 4) {
      // Three-Claw Scar Slash Wipe -> 3 parallel diagonal strips pull apart!
      const d = clawSpecs
        .map((cl) =>
          cl.reach > 0.01 && cl.openHalfW > 1
            ? clawStripPath(cl.x0, cl.y0, cl.x1, cl.y1, cl.reach, cl.openHalfW)
            : "",
        )
        .filter(Boolean)
        .join(" ");
      clipPath = d ? `path("${d}")` : "inset(100%)";
      sc = 1 + (1 - easeOut(t)) * 0.14;
      rot = (1 - easeOut(t)) * -4.2 * side;
    } else if (incType === 5) {
      // Twin-Mirror Figarland Fracture -> crimson-gold shards blow away from center mirror line
      if (t < mirrorBreakT) {
        opacity = 0;
      } else {
        clipPath = mirrorData.clipD ? `path("${mirrorData.clipD}")` : "inset(100%)";
        sc = 1 + (1 - easeOut(mirrorBreakP)) * 0.14;
        bright = 1 + (1 - mirrorBreakP) * 0.4;
      }
    } else if (incType === 6) {
      // Severed-Contract Ash Peel & Straw-Hat Breeze -> warm sunlit breeze enters from right!
      const inv = 1080 - ashFront;
      clipPath = `polygon(${(inv + 220).toFixed(1)}px 0px, 1480px 0px, 1480px 1920px, ${(inv - 220).toFixed(1)}px 1920px)`;
      sc = 1 + (1 - easeOut(t)) * 0.1;
      bright = 1 + bell * 0.24;
    } else if (incType === 7) {
      // 3D Sovereign Cloak-Sweep Card Flip
      const rem = 1 - easeOut(t);
      flipY = rem * 84 * side;
      flipX = rem * -18;
      tx = rem * 380 * side;
      ty = rem * 160 - bell * 115;
      sc = 0.74 + easeOut(t) * 0.26 + bell * 0.08;
      opacity = smooth(clamp01(t * 2.4));
    }
  }

  // Reactive outgoing physics matched strictly to Shanks' signature intimidation mechanics!
  if (exit > 0) {
    if (nxtType === 0) {
      // Observation-Killer crushes outgoing brightness straight into pitch-black tunnel silence!
      sc *= 1 - easeIO(exit) * 0.06;
      bright *= Math.max(0.05, 1 - exit * 1.48);
    } else if (nxtType === 3) {
      // Wi-Fi Haki Sniper Strike locks outgoing rigid and vibrates it violently under pressure!
      tx += Math.sin(frame * 4.8) * exit * 28;
      ty += Math.cos(frame * 4.2) * exit * 22;
      bright *= 1 - exit * 0.28;
    } else if (nxtType === 2 || nxtType === 1) {
      // Sky-Split & Kamusari push outgoing tension taut right before cleaving!
      sc *= 1 + easeIn(exit) * 0.1;
      bright *= 1 + exit * 0.15;
    } else {
      sc *= 1 + easeIn(exit) * 0.07;
      bright *= 1 - exit * 0.24;
    }
  }

  // ==========================================================================
  // 03. "QUIET SOVEREIGN TERROR" CAMERA: COMPOSED FOOTSTEPS vs CRUSHING DROPS
  // ==========================================================================
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // Poised slow holds on smirks & glares contrasted with brisk Act 1 / explosive Kamusari ramps
  const drift = isSovereignHold
    ? easeIO(u)
    : interpolate(u, [0, 0.18, 0.82, 1], [0, 0.45, 0.55, 1], CLAMP);

  const land = spring({
    frame,
    fps,
    config: isSovereignHold
      ? { damping: 21, stiffness: 185, mass: 0.74 } // Sovereign unbothered weight
      : { damping: 15, stiffness: 240, mass: 0.56 }, // Razor blade-draw snap
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 86 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 70 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -46 + Math.pow(exit, 2.3) * 46;
  const swerveR = enterArc * 2.6 * side - Math.pow(exit, 2.3) * 2.8 * side;

  // Intentional Shot Rhythm: menacing close-ups (smirk/eye scar), blade-ready tilts & wide deck stances
  const look = index % 4;
  let cs = 0.94 + drift * 0.05;
  let panX = 0;
  let panY = 0;
  let bladeTilt = 0;
  if (isLast) {
    // Finale: unhurried commanding sovereign slow push-in
    cs = 0.88 + smooth(u) * 0.13;
  } else if (look === 1) {
    cs = 1.0 - drift * 0.05; // Unbothered close-up glare pulling gently back
    panY = 14 - drift * 22;
  } else if (look === 2) {
    cs = 0.95;
    panX = (-20 + drift * 40) * side;
    bladeTilt = isAct3 || isAct4 ? -1.5 * side : -0.9 * side; // Slanted blade-ready silhouette
  } else if (look === 3) {
    cs = 0.94 + drift * 0.04;
    panY = 20 - drift * 40;
  }

  // Act 3 Marineford & Act 4 Final Saga carry supreme Haki weight; Finale softens into majesty
  const sovereignWeight = isLast
    ? 0.48
    : isAct4
      ? 1.16
      : isAct3
        ? 1.1
        : isAct2
          ? 0.94
          : 0.9;
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`sh-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`sh-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`sh-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`sh-phr-${beatNo}`) * Math.PI * 2;

  // 1) Zero-latency impact response:
  //    - Normal beats: heavy composed footsteps (grounded micro-thump, minimal tilt, zero restless shake)
  //    - 4th-beat drops: crushing directional sword recoil!
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.6 : 2.4));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.1 : 1.5)) * thumpDecay;
  const thumpPow = (isDrop ? 38 : 9.5) * sovereignWeight * SHAKE;
  const thumpX = Math.cos(ang) * (isDrop ? 0.65 : 0.45) * thumpWave * thumpPow;
  const thumpY =
    (isDrop ? Math.sin(ang) * 0.35 + 0.78 : 0.85) * thumpWave * thumpPow;

  // 2) Signature transition recoil synced to exact Kamusari / Sky-Split / Wi-Fi Haki / Eye-Slit hits
  const impactAge = !isFirst
    ? incType === 3
      ? frame - 4
      : incType === 0 || incType === 2 || incType === 5
        ? frame - 3
        : incType === 1
          ? frame - 2
          : incType === 4
            ? frame
            : -1
    : -1;
  const impactVib =
    impactAge >= 0 && impactAge < 10 ? Math.exp(-impactAge / 3.4) : 0;

  // 3) Smooth decoupled 2D vibration STRICTLY on 4th-beat drops, Sky-Splits & Kamusari (zero buzzing jitter)
  const vibDecay = isDrop ? Math.exp(-hitAge / 6.4) : 0;
  const vibAmp = (21 * vibDecay + impactVib * 18) * sovereignWeight * SHAKE;
  const vibWaveX =
    Math.cos(hitAge * 2.4) * 0.68 + Math.sin(hitAge * 3.9 + phX) * 0.32;
  const vibWaveY =
    Math.cos(hitAge * 2.8 + 0.65) * 0.68 +
    Math.sin(hitAge * 4.45 + phY) * 0.32;
  const vibWaveR =
    Math.cos(hitAge * 2.15) * 0.7 + Math.sin(hitAge * 3.65 + phR) * 0.3;

  const vibX = vibWaveX * beatDir * vibAmp;
  const vibY = vibWaveY * (beatNo % 3 === 0 ? -1 : 1) * vibAmp;

  // 4) Composed breathing poise (freezes dead still when Shanks places his right hand on Gryphon!)
  const calm = 1 - build * 0.92;
  const floatX = Math.sin(g * 0.06 + index * 1.2) * 3.0 * calm;
  const floatY = Math.cos(g * 0.054 + index * 1.5) * 3.0 * calm;
  const floatR = Math.sin(g * 0.044 + index) * 0.24 * calm;

  const camX = panX + thumpX + vibX + floatX + swerveX;
  const camY = panY + thumpY + vibY + floatY + swerveY;
  const camR =
    bladeTilt +
    (thumpWave * (isDrop ? 2.0 : 0.36) * beatDir +
      vibWaveR * (1.3 * vibDecay + impactVib * 0.95) * beatDir) *
      SHAKE +
    floatR +
    swerveR;
  // Slight diagonal blade-skew decaying cleanly on drops & Kamusari/Claw cuts
  const vibSkew =
    (vibWaveR * vibDecay * 1.12 * beatDir +
      impactVib * 0.92 * side +
      (wipe && (incType === 1 || incType === 4) ? (1 - easeOut(t)) * 4.4 * side : 0)) *
    SHAKE;

  // Restrained Wide-Angle Pressure Swell strictly on major drops + "Hand on the Hilt" inhale pull-back!
  const pressureSwell = drop * 0.054 * (isLast ? 0.28 : 1);
  const punch =
    kick * 0.028 +
    drop * 0.068 +
    pressureSwell +
    impactVib * 0.044 -
    build * 0.046;
  const activeScale = (is3DCloakShot ? 0.9 + drift * 0.05 : cs) + punch;

  // Selective 3D orbital tilt on Mode 7 Sovereign Cloak-Sweep shots
  const orbitRy = is3DCloakShot ? (-15 + drift * 30) * side : 0;
  const orbitRx = is3DCloakShot ? 8 - drift * 16 : 0;

  const baseMove = `translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg) skewX(${vibSkew.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;
  const camTransform = is3DCloakShot
    ? `perspective(1500px) rotateX(${orbitRx.toFixed(2)}deg) rotateY(${orbitRy.toFixed(2)}deg) ${baseMove}`
    : baseMove;
  const bgTransform = `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`;

  // ==========================================================================
  // 04. FOUR-ACT CINEMA GRADING + 1-2 FRAME MANGA-INK SAKUGA IMPACT POPS
  //     + ACT 4 OBSERVATION-KILLER SILENCE DESATURATION DIPS
  // ==========================================================================
  const isFlagshipDrop =
    !isLast && (isAct3 || isAct4) && isDrop && beatNo % 8 === 0 && hitAge < 1.5;
  const isKamusariOrSplitPop =
    !isFirst &&
    ((incType === 1 && frame === 3) || (incType === 2 && frame === 3));
  const isMangaInkFrame = isFlagshipDrop || isKamusariOrSplitPop;

  // Act 4 pre-drop "Observation-Killer" silence dip briefly drains saturation before crimson blast!
  const obsSilenceDesat =
    (isAct4 || isAct3) && build > 0.08 ? Math.max(0.45, 1 - build * 0.55) : 1;

  const actBaseSat = isAct1
    ? 1.12
    : isMaryGeoiseSubAct
      ? 0.8
      : isAct2
        ? 1.02
        : isAct3
          ? 1.2
          : 1.24;
  const actBaseContrast = isAct1
    ? 1.24
    : isAct2
      ? 1.38
      : isAct3
        ? 1.44
        : 1.48;
  const actSepia = isAct1 ? 0.1 : 0;

  const grade = isMangaInkFrame
    ? "grayscale(1) contrast(2.3) brightness(1.06)"
    : `contrast(${actBaseContrast.toFixed(2)}) saturate(${(actBaseSat * obsSilenceDesat).toFixed(2)})${actSepia > 0 ? ` sepia(${actSepia})` : ""} brightness(${(0.96 + kick * 0.045 + drop * 0.21 - build * 0.2).toFixed(2)})`;

  // Tight Crimson/Obsidian or Steel-Cyan/Red Chromatic Split strictly on peak hits
  const split = isLast ? drop * 14 : drop * 38 + impactVib * 20;

  // Non-crop hero portrait (keeps crimson hair, cloak, 3 scars & Gryphon blade 100% intact)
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
  // 05. HEAVY STACKED VFX ARSENAL: HAOSHOKU INK LIGHTNING, CRACKS & MULTI-ACT PARTICLES
  // ==========================================================================
  // Seamless Finale Loop Sunset Cooling: cools closing frames into deep sunset ocean twilight -> Act 1
  const loopSunset = isLast
    ? smooth(
        interpolate(
          frame,
          [Math.max(0, duration - 12), duration],
          [0, 1],
          CLAMP,
        ),
      )
    : 0;

  // 1) Dual-Layer Conqueror's Haki Ink Lightning (Thick Pitch-Black Cores + Blood-Crimson Rims)
  //    Escalates cleanly across acts: rare in Act 1-2, commanding in Act 3, roaring in Act 4!
  const boltTick = Math.floor(g / 2);
  const hakiBoltsAllowed = isAct4
    ? (isDrop && hitAge < 9) || (beatNo % 2 === 0 && hitAge < 5)
    : isAct3
      ? (isDrop && hitAge < 8) || (beatNo % 4 === 2 && hitAge < 4)
      : isDrop && hitAge < 5;

  const hakiStrikeDraw = easeOut(clamp01((hitAge + 0.85) / 2.2));
  const hakiFlicker =
    hitAge < 1.6
      ? 1
      : hitAge < 2.6
        ? 0.45
        : hitAge < 4.2
          ? 0.94
          : clamp01(1 - (hitAge - 4.2) / 4.8);

  const hakiBolts = hakiBoltsAllowed
    ? (isAct4 && isDrop ? [0, 1, 2, 3] : [0, 1]).map((k) => {
        const isLeft = k % 2 === 0;
        const lane = Math.floor(k / 2);
        const s = `sh-hk-${boltTick}-${k}`;
        const x0 = isLeft
          ? -20 + lane * 45 + random(`${s}-a`) * 150
          : 1100 - lane * 45 - random(`${s}-a`) * 150;
        const y0 = 130 + random(`${s}-y0`) * 380;
        const x1 = isLeft
          ? 30 + lane * 40 + random(`${s}-b`) * 175
          : 1050 - lane * 40 - random(`${s}-b`) * 175;
        const y1 = y0 + 720 + random(`${s}-y1`) * 640;
        const cx = isLeft
          ? 235 + random(`${s}-cx`) * 85
          : 845 - random(`${s}-cx`) * 85;
        const cy = (y0 + y1) / 2 + (random(`${s}-cy`) - 0.5) * 160;
        const main = curvedHaoshokuPts(
          s,
          { x: x0, y: y0 },
          { x: cx, y: cy },
          { x: x1, y: y1 },
          78,
        );
        const midPt = main[Math.floor(main.length * 0.48)];
        const fork = haoshokuBoltPts(
          `${s}-fk`,
          midPt,
          {
            x: midPt.x + (isLeft ? 1 : -1) * (85 + random(`${s}-fx`) * 110),
            y: midPt.y + 160 + random(`${s}-fy`) * 180,
          },
          44,
          3,
        );
        return { main, fork };
      })
    : [];

  // 2) Atmospheric Pressure Cracks creeping inward at outer corners on heavy drops (Acts 3-4 & Wi-Fi Haki)
  const crackStrength =
    !isFirst && incType === 3 && frame < 14
      ? clamp01(1 - frame / 14)
      : (isAct3 || isAct4) && isDrop && hitAge < 12
        ? clamp01(1 - hitAge / 12)
        : 0;
  const cornerCracks =
    crackStrength > 0.04
      ? cornerCrackPaths(beatNo + index, easeOut(crackStrength))
      : [];

  // 3) Downward Mist Crush offset on heavy drops (visibly pushes air/ash downward under Haki weight!)
  const mistCrushY = isDrop ? (1 - Math.exp(-hitAge / 4.0)) * 125 : 0;

  // 4) Dynamic Multi-Act Border Particle Ecosystem (Center Face Zone Clear; slows on pre-drop build!):
  //    Act 1: Warm sunlit sea-spray flecks + drifting Oro Jackson golden dust motes
  //    Act 2: Falling stormy ocean rain + left-flank dark-contract ash + straw-gold embers
  //    Act 3: Rising Marineford soot + hot magma sparks on clash frames + swirling dark crimson cloak embers
  //    Act 4: Dense roaring black-core crimson Haki sparks + red-gold finale embers
  const particleCount = isAct4 ? 38 : isAct3 ? 34 : 26;
  const borderParticles = Array.from({ length: particleCount }, (_, i) => {
    const seed = i * 97 + index * 43;
    const isLeft = i % 2 === 0;
    const baseSpd = isLast
      ? 4.0 + (i % 4) * 1.8
      : isAct4
        ? 9.5 + (i % 5) * 3.8
        : isAct3
          ? 7.8 + (i % 5) * 3.2
          : 5.2 + (i % 4) * 2.2;
    // "Hand on the Hilt" pre-drop build smoothly decelerates particles into eerie suspension!
    const freezePull = build * build * baseSpd * 3.8;
    const rawTravel =
      g * baseSpd - freezePull + random(`sh-py-${seed}`) * 2120;
    const travel = ((rawTravel % 2160) + 2160) % 2160;

    // Act 3/4 heavy drops push ambient ash slightly downward (`mistCrushY`) under Haki air weight
    const isLeftContractAsh = isAct2 && isLeft && i % 4 === 0;
    const y = isLeftContractAsh
      ? 400 + ((g * 3.2 + random(`sh-ca-${seed}`) * 1200) % 1300)
      : 2000 - travel + (isAct3 || isAct4 ? mistCrushY * 0.55 : 0);
    const x =
      (isLeft
        ? 12 + random(`sh-px-${seed}`) * 194
        : 874 + random(`sh-px-${seed}`) * 194) +
      Math.sin(g * 0.044 + i * 1.6) * 28 -
      (isLeftContractAsh ? (g * 2.4) % 90 : 0);
    const size = (1.8 + (i % 4) * 1.3) * (1 + drop * 0.35);

    const isBlackCoreSpark = isAct4 && !isLast && i % 3 === 0;
    const col = isAct1
      ? i % 3 === 0
        ? STEEL_WHITE
        : i % 2 === 0
          ? SUNSET_GOLD
          : HAIR_CRIMSON
      : isAct2
        ? isLeftContractAsh
          ? "#1C1917"
          : i % 3 === 0
            ? STRAW_GOLD
            : isMaryGeoiseSubAct
              ? IMPERIAL_GOLD
              : "#94A3B8"
        : isAct3
          ? isMagmaClashCut && i % 4 === 0
            ? MAGMA_ORANGE
            : i % 3 === 0
              ? "#64748B"
              : HAKI_CRIMSON
          : isLast
            ? i % 3 === 0
              ? FINAL_GOLD
              : i % 2 === 0
                ? SUPREME_SCARLET
                : PURE_WHITE
            : i % 4 === 0
              ? FINAL_GOLD
              : i % 2 === 0
                ? SUPREME_SCARLET
                : HAKI_MAGENTA;

    return {
      x,
      y,
      size,
      col,
      isBlackCoreSpark,
      isLeftContractAsh,
      tail: baseSpd * (1 - build * 0.6) * 2.3,
    };
  });

  // 5) Act 1 Sunlit Sea-Spray / Act 2 Stormy Ocean Rain Streaks along outer borders
  const showOceanStreaks = isAct1 || isAct2 || loopSunset > 0.25;
  const oceanStreaks = showOceanStreaks
    ? Array.from({ length: isAct2 ? 24 : 16 }, (_, i) => {
        const seed = i * 83 + index * 31;
        const isLeft = i % 2 === 0;
        const spd = isAct2 ? 36 + (i % 4) * 14 : 18 + (i % 4) * 8;
        const freezePull = build * build * spd * 3.8;
        const raw =
          g * spd - freezePull + random(`sh-oy-${seed}`) * 2140;
        const travel = ((raw % 2260) + 2260) % 2260;
        const baseX = isLeft
          ? -20 + random(`sh-ox-${seed}`) * 250
          : 850 + random(`sh-ox-${seed}`) * 250;
        const x = baseX - travel * (isAct2 ? 0.16 : -0.1);
        const y = isAct2 ? -120 + travel : 2020 - travel;
        const len = (isAct2 ? 52 : 34) * (1 - build * 0.5) + (i % 3) * 18;
        return {
          x,
          y,
          len,
          col: isAct2 ? "#CBD5E1" : i % 2 === 0 ? SUNSET_GOLD : STEEL_WHITE,
          op: (isAct2 ? 0.34 : isAct1 ? 0.28 : loopSunset * 0.24) + drop * 0.12,
        };
      })
    : [];

  // 6) Expanding Conqueror's Haki Shockwave Ring strictly on drops & Kamusari/Wi-Fi hits
  const ringAge =
    !isFirst && incType === 3 && frame >= 4 && frame < 19
      ? frame - 4
      : !isFirst && (incType === 1 || incType === 2) && frame >= 3 && frame < 18
        ? frame - 3
        : isDrop && hitAge < 15
          ? hitAge
          : -1;
  const ringOn = ringAge >= 0 && ringAge < 15;
  const ringT = ringOn ? ringAge / 15 : 0;
  const ringEase = easeOut(clamp01(ringT));

  // 7) Observation-Killer Afterimage Echoes on fast blade draws & Kamusari drops
  const echoPower =
    !isLast && !isMangaInkFrame && (isAct3 || isAct4) && (drop > 0.24 || impactVib > 0.3)
      ? Math.max(drop * 0.54, impactVib * 0.6)
      : 0;

  // 8) Wide Horizontal Anamorphic Red-Steel Flare across eye glints & blade flashes
  const flareOpacity = Math.min(
    0.92,
    (drop * 0.84 +
      impactVib * 0.66 +
      (isLast ? 0.38 + kick * 0.16 : 0) +
      (wipe && (incType === 0 || incType === 1 || incType === 2 || incType === 3)
        ? bell * 0.84
        : 0)) *
      AURA,
  );

  // 9) Outer Radial Anime Speed-Lines on Manga-Ink Impact Frames & peak Act 4 drops
  const showSpeedLines = isMangaInkFrame || (isAct4 && !isLast && drop > 0.24);

  const outerTransform = `perspective(1650px) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotateX(${flipX.toFixed(2)}deg) rotateY(${flipY.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* MODE 1 (KAMUSARI) & MODE 7 (3D CLOAK SWEEP): DARK OBSIDIAN-CRIMSON AFTERIMAGE SLABS */}
      {wipe &&
        (incType === 1 || incType === 7) &&
        t < 0.88 &&
        [2, 1].map((k) => {
          const lag = k * 0.15;
          const gOp = clamp01((0.88 - t) * 1.25) * (0.4 - k * 0.11);
          return (
            <AbsoluteFill
              key={`sh-cloak-ghost-${k}`}
              style={{
                overflow: "hidden",
                pointerEvents: "none",
                mixBlendMode: incType === 7 ? "normal" : "screen",
                opacity: gOp,
                transform: `perspective(1650px) translate(${(tx * (1 + lag) + (incType === 1 ? k * 34 * side : 0)).toFixed(1)}px, ${(ty * (1 + lag) + k * 24).toFixed(1)}px) rotateX(${(flipX * (1 + lag * 0.5)).toFixed(2)}deg) rotateY(${(flipY * (1 + lag * 0.5)).toFixed(2)}deg) rotate(${(rot * (1 + lag * 0.5)).toFixed(2)}deg) scale(${(sc * (1 + k * 0.015)).toFixed(3)})`,
                border:
                  incType === 7
                    ? `3px solid ${k === 1 ? SUPREME_SCARLET : HAKI_DEEP}`
                    : undefined,
              }}
            >
              {photo(
                incType === 7
                  ? "brightness(0.32) contrast(1.5) saturate(0.6)"
                  : "grayscale(1) sepia(1) saturate(6.4) hue-rotate(-52deg) brightness(0.76)",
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
            ? `inset 0 0 0 3.5px ${SUPREME_SCARLET}, 0 24px 60px rgba(0,0,0,0.92)`
            : undefined,
        }}
      >
        <AbsoluteFill
          style={{
            backgroundColor: isAct1
              ? OCEAN_SLATE
              : isAct2
                ? ROYAL_OBSIDIAN
                : VOID_OBSIDIAN,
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
                  ? "blur(9px) brightness(0.48) saturate(1.12) sepia(0.12)"
                  : isAct2
                    ? "blur(9px) brightness(0.4) saturate(0.86) contrast(1.14)"
                    : isAct3
                      ? "blur(9px) brightness(0.42) saturate(1.2) contrast(1.16)"
                      : "blur(9px) brightness(0.44) saturate(1.26) contrast(1.18)",
                { objectFit: "cover" },
              )}
            </div>
          </AbsoluteFill>

          {/* Subtle Four-Act Atmospheric Depth Wash */}
          <AbsoluteFill
            style={{
              background: isAct1
                ? `linear-gradient(150deg, ${SUNSET_GOLD}52 0%, ${ORO_AMBER}38 42%, ${OCEAN_SLATE}cc 100%)`
                : isMaryGeoiseSubAct
                  ? `radial-gradient(ellipse at 50% 34%, ${MARBLE_NAVY}78 0%, ${IMPERIAL_GOLD}28 52%, ${ROYAL_OBSIDIAN}dd 100%)`
                  : isAct2
                    ? `linear-gradient(148deg, ${EAST_BLUE_EMERALD}62 0%, ${ROYAL_OBSIDIAN}c4 56%, ${STRAW_GOLD}34 100%)`
                    : isAct3
                      ? `radial-gradient(ellipse at 50% 42%, ${HAKI_DEEP}8c 0%, ${isMagmaClashCut ? MAGMA_ORANGE : HAKI_CRIMSON}34 52%, ${VOID_OBSIDIAN}dc 100%)`
                      : `radial-gradient(ellipse at 50% 36%, ${HAKI_DEEP}84 0%, ${VOID_OBSIDIAN}e0 76%)`,
              mixBlendMode: "soft-light",
              opacity: 0.64,
              pointerEvents: "none",
            }}
          />

          {/* SOVEREIGN BACKLIGHT HORIZON GLOW (PARTING STORM CLOUDS BEHIND CLOAK ON FINALE) */}
          <AbsoluteFill
            style={{
              background: isLast
                ? `radial-gradient(ellipse at 50% 44%, ${FINAL_GOLD}56 0%, ${SUPREME_SCARLET}5c 30%, ${HAKI_DEEP}46 58%, transparent 82%)`
                : isAct4
                  ? `radial-gradient(circle at 50% 44%, ${SUPREME_SCARLET}5c 0%, ${HAKI_DEEP}58 34%, ${FINAL_GOLD}24 58%, transparent 80%)`
                  : isAct3
                    ? `radial-gradient(circle at 50% 44%, ${HAKI_CRIMSON}58 0%, ${(isMagmaClashCut ? MAGMA_ORANGE : STEEL_WHITE)}30 36%, transparent 78%)`
                    : isAct2
                      ? `radial-gradient(circle at 50% 42%, ${(isMaryGeoiseSubAct ? IMPERIAL_GOLD : STRAW_GOLD)}42 0%, ${EAST_BLUE_EMERALD}36 40%, transparent 76%)`
                      : `radial-gradient(circle at 50% 40%, ${SUNSET_GOLD}50 0%, ${HAIR_CRIMSON}32 38%, transparent 76%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                ((isLast ? 0.7 : isAct4 ? 0.62 : isAct3 ? 0.56 : 0.44) +
                  kick * 0.16 +
                  drop * 0.28) *
                  (1 - build * 0.35) *
                  AURA,
              ),
              transform: `scale(${(1 - build * 0.16 + Math.sin(g * 0.052) * 0.04 + kick * 0.035 + drop * 0.08).toFixed(3)})`,
              pointerEvents: "none",
            }}
          />

          {/* BEHIND-HERO ROTATING SOVEREIGNTY HAKI PRESSURE RINGS (ACTS 3 & 4 + FINALE) */}
          {(isAct3 || isAct4) && (
            <AbsoluteFill
              style={{ mixBlendMode: "screen", pointerEvents: "none" }}
            >
              <svg width="1080" height="1920" viewBox="0 0 1080 1920">
                <defs>
                  <linearGradient
                    id={`sh-horizon-${index}`}
                    x1="0"
                    y1="0"
                    x2="1"
                    y2="0"
                  >
                    <stop offset="0%" stopColor={SUPREME_SCARLET} stopOpacity="0" />
                    <stop offset="30%" stopColor={HAKI_CRIMSON} stopOpacity="0.46" />
                    <stop offset="50%" stopColor={STEEL_WHITE} stopOpacity="0.68" />
                    <stop offset="70%" stopColor={HAKI_CRIMSON} stopOpacity="0.46" />
                    <stop offset="100%" stopColor={SUPREME_SCARLET} stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* Act 3 Marineford / Finale Sky-Splitting Horizon Light Band Behind Shanks */}
                {(isAct3 || isLast) && (
                  <rect
                    x={0}
                    y={isLast ? 730 : 840}
                    width={1080}
                    height={isLast ? 90 : 54}
                    fill={`url(#sh-horizon-${index})`}
                    opacity={
                      (isLast ? 0.56 * (1 - loopSunset * 0.65) : 0.24 + drop * 0.45) *
                      AURA
                    }
                  />
                )}

                {/* Thin Slow-Rotating Crimson & Gold Sovereign Pressure Rings Behind Hero */}
                <g
                  transform={`translate(540, ${isLast ? 790 : 940})`}
                  fill="none"
                  strokeLinecap="round"
                  opacity={
                    (isLast
                      ? (0.62 + kick * 0.16) * (1 - loopSunset * 0.55)
                      : 0.34 + drop * 0.44) * AURA
                  }
                >
                  <g transform={`rotate(${(g * 0.26).toFixed(2)})`}>
                    <circle
                      r={(isLast ? 420 : 485) + kick * 10 + drop * 22}
                      stroke={SUPREME_SCARLET}
                      strokeWidth={isLast ? 5.5 : 4.5}
                      strokeDasharray="310 95 140 95"
                    />
                  </g>
                  <g transform={`rotate(${(-g * 0.38).toFixed(2)})`}>
                    <circle
                      r={(isLast ? 380 : 440) + kick * 8 + drop * 18}
                      stroke={FINAL_GOLD}
                      strokeWidth={2.8}
                      strokeDasharray="210 110 100 110"
                      opacity={0.78}
                    />
                  </g>
                  <g transform={`rotate(${(g * 0.18).toFixed(2)})`}>
                    <circle
                      r={(isLast ? 462 : 530) + drop * 26}
                      stroke={STEEL_WHITE}
                      strokeWidth={1.8}
                      strokeDasharray="140 160"
                      opacity={0.5}
                    />
                  </g>
                </g>
              </svg>
            </AbsoluteFill>
          )}

          {/* NON-CROP HERO PORTRAIT + 3D DEPTH SLABS + OBSERVATION-KILLER ECHOES + CHROMATIC SPLIT */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {/* Mode 7 Surprise Shots: Two Dark Obsidian-Crimson Parallax Depth Slabs Behind Hero */}
            {is3DCloakShot &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`sh-depth-${k}`}
                  style={{
                    transform: `translate(${(-orbitRy * k * 1.95).toFixed(1)}px, ${(orbitRx * k * 1.95).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                    opacity: 0.48 - k * 0.14,
                    pointerEvents: "none",
                  }}
                >
                  {photo("brightness(0.32) contrast(1.45) saturate(0.8)")}
                </AbsoluteFill>
              ))}

            {/* Observation-Killer Silhouette Echoes on Blade Draws & Kamusari Drops */}
            {echoPower > 0.14 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: echoPower * 0.34,
                  transform: `translate(${(-side * (24 + echoPower * 34)).toFixed(1)}px, 0px) scale(1.02)`,
                  pointerEvents: "none",
                }}
              >
                {photo(
                  "grayscale(1) sepia(1) saturate(6.4) hue-rotate(-52deg) brightness(0.76)",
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
                {photo("contrast(1.42) brightness(0.88)")}
              </AbsoluteFill>
            )}

            {/* Restrained Crimson (-X) & Steel-Cyan/Gold (+X) Chromatic Split strictly on Peak Hits */}
            {split > 8 && !isMangaInkFrame && (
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
                    opacity: Math.min(0.36, split * 0.009),
                    transform: `translate(${split.toFixed(1)}px, ${(-split * 0.08).toFixed(1)}px)`,
                  }}
                >
                  {photo(
                    isAct3
                      ? "grayscale(1) sepia(1) saturate(5.2) hue-rotate(174deg) brightness(0.78)"
                      : "grayscale(1) sepia(1) saturate(5.2) hue-rotate(-8deg) brightness(0.82)",
                  )}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Four-Act Rim Lighting Atmosphere */}
          <AbsoluteFill
            style={{
              background: isMangaInkFrame
                ? `linear-gradient(135deg, ${SUPREME_SCARLET}78 0%, transparent 38%, transparent 64%, ${SUPREME_SCARLET}62 100%)`
                : isAct1
                  ? `radial-gradient(ellipse at ${(12 + Math.sin(g * 0.028) * 6).toFixed(1)}% 20%, ${SUNSET_GOLD}5c 0%, transparent 48%), linear-gradient(142deg, transparent 58%, ${HAIR_CRIMSON}46 100%)`
                  : isMaryGeoiseSubAct
                    ? `linear-gradient(138deg, ${IMPERIAL_GOLD}42 0%, transparent 36%, transparent 66%, ${MARBLE_NAVY}68 100%)`
                    : isAct2
                      ? `linear-gradient(142deg, ${EAST_BLUE_EMERALD}52 0%, transparent 38%, transparent 64%, ${STRAW_GOLD}48 100%)`
                      : isAct3
                        ? `linear-gradient(136deg, ${HAKI_CRIMSON}58 0%, transparent 34%, transparent 62%, ${(isMagmaClashCut ? MAGMA_ORANGE : STEEL_WHITE)}42 100%)`
                        : `linear-gradient(138deg, ${SUPREME_SCARLET}5e 0%, transparent 34%, transparent 62%, ${FINAL_GOLD}48 100%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.96,
                (isMangaInkFrame ? 0.9 : 0.38 + kick * 0.18 + drop * 0.3) * AURA,
              ),
              pointerEvents: "none",
            }}
          />

          {/* "Hand on the Hilt" Pitch-Black Vignette Squeeze (tightens dramatically on pre-drop build!) */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent ${(52 - build * 14 + drop * 6).toFixed(1)}%, rgba(4,1,4,${(0.32 + build * 0.34 - drop * 0.06).toFixed(2)}) 76%, rgba(3,0,4,${(0.76 + build * 0.2).toFixed(2)}) 100%)`,
              pointerEvents: "none",
            }}
          />

          {/* ================================================================
              NORMAL-BLEND SVG: TRUE PITCH-BLACK CONQUEROR'S HAKI INK LIGHTNING,
              ATMOSPHERIC PRESSURE CRACKS & BLACK-CORE SPARKS
          ================================================================ */}
          <AbsoluteFill style={{ pointerEvents: "none" }}>
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. ATMOSPHERIC PRESSURE CRACKS CREEPING INWARD AT CORNERS (MOBY DICK / MARINEFORD / WI-FI) */}
              {cornerCracks.length > 0 && (
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {cornerCracks.map((ck, i) => (
                    <g key={`pck-${i}`} opacity={crackStrength * 0.92}>
                      <path
                        d={ck.d}
                        stroke={SUPREME_SCARLET}
                        strokeWidth={8.5}
                        opacity={0.44}
                      />
                      <path
                        d={ck.d}
                        stroke={VOID_OBSIDIAN}
                        strokeWidth={3.6}
                      />
                      <path
                        d={ck.subD}
                        stroke={HAKI_CRIMSON}
                        strokeWidth={2.2}
                        opacity={0.78}
                      />
                    </g>
                  ))}
                </g>
              )}

              {/* 2. DUAL-LAYER CONQUEROR'S HAKI INK LIGHTNING DOWN BOTH FLANKS */}
              {hakiBolts.length > 0 && hakiFlicker > 0.02 && (
                <g
                  transform={`translate(${(camX * 0.28).toFixed(1)}, ${(camY * 0.22).toFixed(1)})`}
                >
                  {hakiBolts.map((b, i) => (
                    <g key={`hk-fl-${i}`}>
                      <HaoshokuInkBolt
                        pts={slicePts(b.main, hakiStrikeDraw)}
                        op={
                          hakiFlicker *
                          (isAct4 ? 0.98 : isAct3 ? 0.88 : 0.65) *
                          AURA
                        }
                        scale={isAct4 && isDrop ? 1.18 : 0.92}
                      />
                      {hakiStrikeDraw > 0.5 && (
                        <HaoshokuInkBolt
                          pts={b.fork}
                          op={hakiFlicker * 0.78 * AURA}
                          scale={0.55}
                        />
                      )}
                    </g>
                  ))}
                </g>
              )}

              {/* 3. ACT 4 BLACK-CORE CRIMSON HAKI SPARKS & ACT 2 LEFT-FLANK DARK CONTRACT ASH */}
              {borderParticles
                .filter((pt) => pt.isBlackCoreSpark || pt.isLeftContractAsh)
                .map((pt, i) => (
                  <g key={`bc-sp-${i}`} opacity={0.88}>
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={(pt.size * 2.4).toFixed(1)}
                      fill={pt.isLeftContractAsh ? IMPERIAL_GOLD : SUPREME_SCARLET}
                      opacity={0.45}
                    />
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={(pt.size * 1.15).toFixed(1)}
                      fill={VOID_OBSIDIAN}
                      stroke={pt.isLeftContractAsh ? HAKI_CRIMSON : HAKI_MAGENTA}
                      strokeWidth={1.3}
                    />
                  </g>
                ))}
            </svg>
          </AbsoluteFill>

          {/* ================================================================
              SCREEN-BLEND SVG: OCEAN SPRAY/RAIN, MULTI-ACT EMBERS, 3D Z-SPARKS,
              SHOCKWAVES & MANGA-INK RADIAL SPEED LINES
          ================================================================ */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* 1. ACT 1 SUNLIT SEA-SPRAY & ACT 2 STORMY OCEAN RAIN STREAKS */}
              <g strokeLinecap="round">
                {oceanStreaks.map((st, i) => (
                  <line
                    key={`oc-${i}`}
                    x1={st.x.toFixed(1)}
                    y1={st.y.toFixed(1)}
                    x2={(st.x - st.len * (isAct2 ? 0.18 : -0.14)).toFixed(1)}
                    y2={(st.y + st.len).toFixed(1)}
                    stroke={st.col}
                    strokeWidth={isAct2 ? 1.7 : 1.5}
                    opacity={st.op}
                  />
                ))}
              </g>

              {/* 2. MODE 7 SURPRISE SHOTS: Z-SPACE BLACK-RED HAKI SPARKS RUSHING PAST LENS */}
              {is3DCloakShot &&
                Array.from({ length: 26 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`sh-zp-${i}`) +
                      g * (0.0076 + random(`sh-zs-${i}`) * 0.0068)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`sh-za-${i}`) * Math.PI * 2 + g * 0.0038;
                  const rad = (200 + random(`sh-zr-${i}`) * 270) * persp;
                  const r = (1.9 + random(`sh-zw-${i}`) * 2.5) * persp;
                  const op = Math.min(
                    0.96,
                    Math.sin((1 - z) * Math.PI) * 0.94 * AURA,
                  );
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  const col =
                    i % 4 === 0
                      ? PURE_WHITE
                      : i % 3 === 0
                        ? FINAL_GOLD
                        : SUPREME_SCARLET;
                  return (
                    <g key={`sh-z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.8).toFixed(1)}
                        fill={SUPREME_SCARLET}
                        opacity={0.34}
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

              {/* 3. EXPANDING CONQUEROR'S HAKI SHOCKWAVE RING ON DROPS & CLEAVES */}
              {ringOn && (
                <g transform="translate(540, 960)" opacity={1 - ringT}>
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={HAKI_DEEP}
                    strokeWidth={42 * (1 - ringEase * 0.6)}
                    opacity={0.5}
                  />
                  <circle
                    r={165 + ringEase * 820}
                    fill="none"
                    stroke={actPrimary}
                    strokeWidth={12 * (1 - ringEase * 0.5)}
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

              {/* 4. MULTI-ACT LUMINOUS BORDER EMBERS (GOLD DUST / STRAW EMBERS / MAGMA / FINAL RED-GOLD) */}
              {borderParticles
                .filter((pt) => !pt.isBlackCoreSpark && !pt.isLeftContractAsh)
                .map((pt, i) =>
                  isAct1 || isLast || (isAct2 && i % 2 === 0) ? (
                    <g key={`sh-pt-${i}`} opacity={0.84}>
                      <circle
                        cx={pt.x.toFixed(1)}
                        cy={pt.y.toFixed(1)}
                        r={(pt.size * 2.5).toFixed(1)}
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
                      key={`sh-pt-${i}`}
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

              {/* 5. OUTER RADIAL MANGA-INK SPEED-LINES ON IMPACT FRAMES & PEAK ACT 4 DROPS */}
              {showSpeedLines && (
                <g opacity={isMangaInkFrame ? 0.95 : drop * 0.82}>
                  {Array.from({ length: 28 }, (_, i) => {
                    const a =
                      (i / 28) * Math.PI * 2 +
                      random(`sh-sp-${beatNo}-${i}`) * 0.13;
                    const r0 =
                      535 +
                      random(`sh-spr-${beatNo}-${i}`) * 220 +
                      hitAge * 38;
                    const pts = `${(540 + Math.cos(a) * r0).toFixed(1)},${(960 + Math.sin(a) * r0).toFixed(1)} ${(540 + Math.cos(a - 0.011) * 1460).toFixed(1)},${(960 + Math.sin(a - 0.011) * 1460).toFixed(1)} ${(540 + Math.cos(a + 0.011) * 1460).toFixed(1)},${(960 + Math.sin(a + 0.011) * 1460).toFixed(1)}`;
                    const col = isMangaInkFrame
                      ? i % 3 === 0
                        ? SUPREME_SCARLET
                        : STEEL_WHITE
                      : i % 3 === 0
                        ? FINAL_GOLD
                        : i % 2 === 0
                          ? SUPREME_SCARLET
                          : PURE_WHITE;
                    return <polygon key={`sh-spl-${i}`} points={pts} fill={col} />;
                  })}
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* Wide Horizontal Anamorphic Red-Steel Flare across Eye Glints & Blade Flashes */}
          {flareOpacity > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: isLast ? 760 : 660 + Math.sin(g * 0.09) * 12,
                height: 52,
                background: isAct1
                  ? `linear-gradient(180deg, transparent 0%, ${HAIR_CRIMSON}62 26%, ${SUNSET_GOLD}dd 44%, ${PURE_WHITE} 50%, ${SUNSET_GOLD}dd 56%, ${HAIR_CRIMSON}62 74%, transparent 100%)`
                  : `linear-gradient(180deg, transparent 0%, ${SUPREME_SCARLET}72 24%, ${HAKI_MAGENTA}dd 43%, ${STEEL_WHITE} 50%, ${HAKI_MAGENTA}dd 57%, ${SUPREME_SCARLET}72 76%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOpacity,
                transform: `scaleY(${(0.32 + drop * 0.86 + impactVib * 0.62 + (isLast ? 0.24 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* Crisp Brief Impact Exposure Pop (zero prolonged strobe spam) */}
          <AbsoluteFill
            style={{
              background: isMangaInkFrame ? SUPREME_SCARLET : actPrimary,
              mixBlendMode: "overlay",
              opacity: isMangaInkFrame
                ? 0.44
                : !isLast && isDrop && hitAge < 2.3
                  ? 0.4 * (1 - hitAge / 2.3)
                  : kick * 0.045,
              pointerEvents: "none",
            }}
          />

          {/* Hairline Sovereign Crimson / Gold Perimeter Frame */}
          <AbsoluteFill
            style={{
              border: `2.5px solid ${isDrop ? STEEL_WHITE : build > 0.45 ? SUPREME_SCARLET : actPrimary}`,
              opacity: 0.28 + kick * 0.18 + build * 0.24 + drop * 0.34,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />

          {/* Seamless Finale Loop Sunset Twilight: cools closing frames smoothly back into Act 1 */}
          {loopSunset > 0.01 && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(180deg, ${OCEAN_SLATE} 0%, ${ORO_AMBER}66 54%, ${OCEAN_SLATE} 100%)`,
                opacity: loopSunset * 0.78,
                pointerEvents: "none",
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ====================================================================
          MINIMAL SAFE-ZONE WATERMARK (THREE-SLASH SCAR + SABER HILT EMBLEM) + PROGRESS BAR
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
            backgroundColor: "rgba(4, 1, 4, 0.9)",
            borderLeft: `5px solid ${SUPREME_SCARLET}`,
            borderRight: `3px solid ${isAct1 || isAct2 ? SUNSET_GOLD : FINAL_GOLD}`,
            transform: `scale(${(1 + kick * 0.022 + drop * 0.038).toFixed(3)})`,
            transformOrigin: "left center",
          }}
        >
          {/* Minimalist Crimson-and-Black Three-Slash Scar & Gryphon Saber Hilt Emblem */}
          <svg width="24" height="24" viewBox="0 0 24 24">
            <circle
              cx="12"
              cy="12"
              r="10.2"
              fill={VOID_OBSIDIAN}
              stroke={FINAL_GOLD}
              strokeWidth="1.4"
            />
            {/* Three Parallel Crimson Left-Eye Scar Gashes */}
            <path
              d="M 5.5 6.5 Q 9 12 7 18"
              fill="none"
              stroke={SUPREME_SCARLET}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M 10.5 5.2 Q 13.8 12 11.8 18.8"
              fill="none"
              stroke={SUPREME_SCARLET}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M 15.5 6.5 Q 18.5 12 16.5 18"
              fill="none"
              stroke={SUPREME_SCARLET}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 25,
              letterSpacing: 3.5,
              color: STEEL_WHITE,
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
          UNCLIPPED SHANKS SIGNATURE TRANSITION VFX OVERLAYS
      ==================================================================== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.86 ? (1 - t) / 0.14 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: OBSERVATION-KILLER SENSORY BLINDOUT — RAZOR CRIMSON EYE-FLASH SLIT */}
            {incType === 0 && (
              <g>
                {/* Tunnel-Silence Razor Horizontal Crimson Eye-Flash across Upper Frame */}
                {t < obsOpenT + 0.24 && (
                  <g
                    opacity={
                      t < obsOpenT
                        ? clamp01(t / 0.14)
                        : clamp01(1 - (t - obsOpenT) / 0.24)
                    }
                  >
                    <polygon
                      points="-40,660 540,636 1120,660 540,684"
                      fill={SUPREME_SCARLET}
                      opacity={0.72}
                    />
                    <polygon
                      points="40,660 540,653 1040,660 540,667"
                      fill={PURE_WHITE}
                    />
                  </g>
                )}

                {/* Vertical Snap-Open Crimson Seams */}
                {t >= obsOpenT && (
                  <g opacity={1 - obsOpenP * 0.7}>
                    {[obsInsetV, 100 - obsInsetV].map((pct, k) => {
                      const y = (pct / 100) * 1920;
                      return (
                        <g key={`obs-sm-${k}`}>
                          <line
                            x1={0}
                            y1={y.toFixed(1)}
                            x2={1080}
                            y2={y.toFixed(1)}
                            stroke={SUPREME_SCARLET}
                            strokeWidth={22}
                            opacity={0.55}
                          />
                          <line
                            x1={0}
                            y1={y.toFixed(1)}
                            x2={1080}
                            y2={y.toFixed(1)}
                            stroke={PURE_WHITE}
                            strokeWidth={4.5}
                          />
                        </g>
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* MODE 1: GRYPHON DRAW -> DIVINE DEPARTURE (KAMUSARI) CLEAVE */}
            {incType === 1 && (
              <g>
                {/* Stage 1 (t < 0.34): Crisp Cold-Steel Horizontal Blade Glint Unsheathing Gryphon */}
                {t < kamFireT + 0.12 && (
                  <g
                    opacity={
                      t < kamFireT
                        ? 0.96
                        : clamp01(1 - (t - kamFireT) / 0.12)
                    }
                  >
                    {(() => {
                      const drawReach = easeOut(clamp01(t / kamFireT));
                      const x0 = side > 0 ? -40 : 1120;
                      const x1 = x0 + (side > 0 ? 1160 : -1160) * drawReach;
                      return (
                        <>
                          <line
                            x1={x0}
                            y1={1160}
                            x2={x1.toFixed(1)}
                            y2={1160}
                            stroke="#38BDF8"
                            strokeWidth={18}
                            opacity={0.45}
                            strokeLinecap="round"
                          />
                          <line
                            x1={x0}
                            y1={1160}
                            x2={x1.toFixed(1)}
                            y2={1160}
                            stroke={STEEL_WHITE}
                            strokeWidth={5.5}
                            strokeLinecap="round"
                          />
                          <circle
                            cx={x1.toFixed(1)}
                            cy={1160}
                            r={26 * (1 - drawReach * 0.3)}
                            fill={PURE_WHITE}
                          />
                        </>
                      );
                    })()}
                  </g>
                )}

                {/* Stage 2 (t >= 0.24): Monstrous Crimson-Black & White-Core Kamusari Crescent! */}
                {t >= kamFireT && (
                  <g opacity={1 - easeIn(kamP) * 0.36}>
                    <polygon
                      points={kamusariCrescentPoly(kamTail, kamHead, 265, side)}
                      fill={SUPREME_SCARLET}
                      opacity={0.44}
                    />
                    <polygon
                      points={kamusariCrescentPoly(kamTail, kamHead, 152, side)}
                      fill={HAKI_MAGENTA}
                      opacity={0.9}
                    />
                    <polygon
                      points={kamusariCrescentPoly(kamTail, kamHead, 82, side)}
                      fill={VOID_OBSIDIAN}
                      opacity={0.96}
                    />
                    <polygon
                      points={kamusariCrescentPoly(kamTail, kamHead, 26, side)}
                      fill={PURE_WHITE}
                    />

                    {/* Dark Haki Sparks Peeling Off Kamusari Wake */}
                    {Array.from({ length: 24 }, (_, k) => {
                      const born = random(`sk-b-${index}-${k}`) * 0.56;
                      const life = kamP - born;
                      if (life < 0 || life > 0.48) return null;
                      const o = kamusariPt(
                        easeOut(clamp01(born * 1.28)),
                        side,
                      );
                      const a = random(`sk-a-${index}-${k}`) * Math.PI * 2;
                      const dist =
                        24 + life * (200 + random(`sk-s-${index}-${k}`) * 240);
                      const rad = (2.6 + (k % 4) * 1.8) * (1 - life / 0.48);
                      return (
                        <circle
                          key={`sk-sp-${k}`}
                          cx={(o.x + Math.cos(a) * dist).toFixed(1)}
                          cy={(o.y + Math.sin(a) * dist).toFixed(1)}
                          r={rad.toFixed(1)}
                          fill={k % 3 === 0 ? VOID_OBSIDIAN : SUPREME_SCARLET}
                          stroke={k % 3 === 0 ? SUPREME_SCARLET : PURE_WHITE}
                          strokeWidth={1.3}
                          opacity={1 - life / 0.48}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* MODE 2: CONQUEROR'S SKY-SPLIT HORIZON PART — SLANTED WHITE-CRIMSON CLASH SEAM */}
            {incType === 2 && (
              <g>
                {/* Pre-Crack Slanted Horizon Tension Line */}
                {t < skyCrackT + 0.12 && (
                  <g
                    opacity={
                      t < skyCrackT
                        ? 0.96
                        : clamp01(1 - (t - skyCrackT) / 0.12)
                    }
                  >
                    <line
                      x1={-40}
                      y1={960 - skyTilt}
                      x2={1120}
                      y2={960 + skyTilt}
                      stroke={SUPREME_SCARLET}
                      strokeWidth={36 * (0.4 + (t / skyCrackT) * 0.9)}
                      opacity={0.58}
                    />
                    <line
                      x1={-40}
                      y1={960 - skyTilt}
                      x2={1120}
                      y2={960 + skyTilt}
                      stroke={PURE_WHITE}
                      strokeWidth={8}
                    />
                  </g>
                )}

                {/* Parting Upper Sky & Lower Sea Horizon Edges */}
                {t >= skyCrackT && (
                  <g opacity={1 - skyPartP * 0.65}>
                    {[-1, 1].map((sDir) => (
                      <g key={`sky-ed-${sDir}`}>
                        <line
                          x1={-40}
                          y1={(960 - skyTilt + sDir * skyHalfGap).toFixed(1)}
                          x2={1120}
                          y2={(960 + skyTilt + sDir * skyHalfGap).toFixed(1)}
                          stroke={SUPREME_SCARLET}
                          strokeWidth={30}
                          opacity={0.54}
                        />
                        <line
                          x1={-40}
                          y1={(960 - skyTilt + sDir * skyHalfGap).toFixed(1)}
                          x2={1120}
                          y2={(960 + skyTilt + sDir * skyHalfGap).toFixed(1)}
                          stroke={PURE_WHITE}
                          strokeWidth={6}
                        />
                      </g>
                    ))}
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: WI-FI HAKI SNIPER BEAM STRIKE — CORNER-TO-FOCAL-POINT INK BOLT + PRESSURE RINGS */}
            {incType === 3 && (
              <g>
                {t < 0.72 && (
                  <HaoshokuInkBolt
                    pts={slicePts(wifiBolt, wifiDrawP)}
                    op={t < wifiHitT ? 1 : clamp01((0.72 - t) / 0.34)}
                    scale={1.55}
                  />
                )}

                {/* Radiating Target Pressure Rings at Focal Point */}
                {t > 0.22 && (
                  <g
                    transform={`translate(${wifiTarget.x}, ${wifiTarget.y})`}
                    fill="none"
                    opacity={1 - easeIn(wifiBurstP) * 0.45}
                  >
                    <circle
                      r={t < wifiHitT ? 95 + (t - 0.22) * 450 : wifiRevealR}
                      stroke={SUPREME_SCARLET}
                      strokeWidth={24 * (1 - wifiBurstP * 0.45)}
                    />
                    <circle
                      r={
                        (t < wifiHitT ? 95 + (t - 0.22) * 450 : wifiRevealR) *
                        0.82
                      }
                      stroke={VOID_OBSIDIAN}
                      strokeWidth={10}
                      strokeDasharray="120 65"
                    />
                    <circle
                      r={t < wifiHitT ? 95 + (t - 0.22) * 450 : wifiRevealR}
                      stroke={PURE_WHITE}
                      strokeWidth={4.5}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 4: THREE-CLAW SCAR SLASH WIPE — 3 PARALLEL SLANTED CRIMSON-WHITE GASHES */}
            {incType === 4 && (
              <g>
                {clawSpecs.map((cl, k) => {
                  const slashOp = clamp01(1 - (t - k * 0.085) * 0.92);
                  if (cl.reach <= 0.02 || slashOp <= 0.02) return null;
                  return (
                    <g key={`scar-cl-${k}`} opacity={slashOp}>
                      <polygon
                        points={taperedSlashPoly(
                          cl.x0,
                          cl.y0,
                          cl.x1,
                          cl.y1,
                          cl.tail,
                          cl.reach,
                          52,
                        )}
                        fill={SUPREME_SCARLET}
                        opacity={0.55}
                      />
                      <polygon
                        points={taperedSlashPoly(
                          cl.x0,
                          cl.y0,
                          cl.x1,
                          cl.y1,
                          cl.tail,
                          cl.reach,
                          18,
                        )}
                        fill={VOID_OBSIDIAN}
                        opacity={0.82}
                      />
                      <polygon
                        points={taperedSlashPoly(
                          cl.x0,
                          cl.y0,
                          cl.x1,
                          cl.y1,
                          cl.tail,
                          cl.reach,
                          7,
                        )}
                        fill={PURE_WHITE}
                      />
                    </g>
                  );
                })}
              </g>
            )}

            {/* MODE 5: TWIN-MIRROR FIGARLAND FRACTURE — ROYAL MARBLE-GOLD vs STORMY PIRATE CRIMSON */}
            {incType === 5 && (
              <g>
                {/* Vertical Dividing Gold Mirror Seam contrasting Royal Left vs Pirate Right */}
                {t < mirrorBreakT + 0.14 && (
                  <g
                    opacity={
                      t < mirrorBreakT
                        ? 0.95
                        : clamp01(1 - (t - mirrorBreakT) / 0.14)
                    }
                  >
                    <rect
                      x={0}
                      y={0}
                      width={540}
                      height={1920}
                      fill={IMPERIAL_GOLD}
                      opacity={0.18}
                    />
                    <rect
                      x={540}
                      y={0}
                      width={540}
                      height={1920}
                      fill={SUPREME_SCARLET}
                      opacity={0.22}
                    />
                    <line
                      x1={540}
                      y1={0}
                      x2={540}
                      y2={1920}
                      stroke={IMPERIAL_GOLD}
                      strokeWidth={22}
                      opacity={0.62}
                    />
                    <line
                      x1={540}
                      y1={0}
                      x2={540}
                      y2={1920}
                      stroke={PURE_WHITE}
                      strokeWidth={5}
                    />
                  </g>
                )}

                {/* Shattering Royal-Gold & Pirate-Crimson Shards Flying Outward */}
                {mirrorData.shards.map((sh, k) => (
                  <polygon
                    key={`fm-sh-${k}`}
                    points={sh.pts}
                    fill={sh.isRoyalSide ? IMPERIAL_GOLD : SUPREME_SCARLET}
                    stroke={PURE_WHITE}
                    strokeWidth={1.8}
                    transform={`translate(${(sh.cx + sh.dx).toFixed(1)}, ${(sh.cy + sh.dy).toFixed(1)}) rotate(${sh.rot.toFixed(1)})`}
                    opacity={sh.op}
                  />
                ))}
              </g>
            )}

            {/* MODE 6: SEVERED-CONTRACT ASH PEEL & STRAW-HAT BREEZE */}
            {incType === 6 && (
              <g opacity={bell * 1.1}>
                {(() => {
                  const inv = 1080 - ashFront;
                  return (
                    <>
                      {/* Warm Sunlit Straw-Hat Breeze Seam Sweeping Inward from Right */}
                      <line
                        x1={(inv + 220).toFixed(1)}
                        y1={0}
                        x2={(inv - 220).toFixed(1)}
                        y2={1920}
                        stroke={STRAW_GOLD}
                        strokeWidth={24}
                        opacity={0.5}
                      />
                      <line
                        x1={(inv + 220).toFixed(1)}
                        y1={0}
                        x2={(inv - 220).toFixed(1)}
                        y2={1920}
                        stroke={PURE_WHITE}
                        strokeWidth={4.5}
                      />
                      {/* Dark Abyssal Seal Fragments & Glowing Ember Ash Sweeping Off Left */}
                      {Array.from({ length: 28 }, (_, k) => {
                        const ry = 80 + k * 66;
                        const seamX = inv + 220 - (ry / 1920) * 440;
                        const drift =
                          (random(`ac-d-${index}-${k}`) * 260 + t * 240) *
                          (k % 2 === 0 ? -1 : 0.7);
                        const sz = 4 + (k % 4) * 3.5;
                        const isDarkSeal = k % 2 === 0;
                        return (
                          <polygon
                            key={`ac-fr-${k}`}
                            points={`0,${(-sz).toFixed(1)} ${(sz * 0.85).toFixed(1)},0 0,${sz.toFixed(1)} ${(-sz * 0.85).toFixed(1)},0`}
                            fill={isDarkSeal ? VOID_OBSIDIAN : STRAW_GOLD}
                            stroke={isDarkSeal ? SUPREME_SCARLET : PURE_WHITE}
                            strokeWidth={1.4}
                            transform={`translate(${(seamX + drift).toFixed(1)}, ${ry.toFixed(1)}) rotate(${(t * 140 + k * 24).toFixed(1)})`}
                          />
                        );
                      })}
                    </>
                  );
                })()}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* CRISP RESTRAINED IMPACT POP ON KAMUSARI, SKY-SPLIT, WI-FI HAKI & FIGARLAND SHATTER */}
      {!isFirst &&
        ((incType === 1 && frame >= 3 && frame < 7) ||
          (incType === 2 && frame >= 3 && frame < 7) ||
          (incType === 3 && frame >= 4 && frame < 8) ||
          (incType === 5 && frame >= 3 && frame < 7)) && (
          <AbsoluteFill
            style={{
              background:
                incType === 5
                  ? IMPERIAL_GOLD
                  : incType === 2
                    ? STEEL_WHITE
                    : SUPREME_SCARLET,
              mixBlendMode: "screen",
              opacity:
                0.38 *
                (1 -
                  clamp01(
                    (frame - (incType === 3 ? 4 : 3)) / 4.2,
                  )),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const ShanksAkagamiHaki: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={VOID_OBSIDIAN}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);