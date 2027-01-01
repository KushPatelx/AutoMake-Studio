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

/* =====================================================================
   FUTURE TRUNKS "HOPE SLASH": lone survivor of a ruined timeline.
   Cold storm grit colliding with blinding energy. Heavy VFX, strict
   hierarchy: everything dense lives on the flanks/corners, the centre
   (glare, face, sword grip) stays legible.
   Acts (auto-evolve across the photo order):
     1 ruined future   steel/slate + lavender, rain, ash, emerald eye-rim
     2 executioner     steel silver + SSJ gold, sparks, cyan time glints
     3 rage overload  gold outer / electric-blue inner, dual lightning
     4 final hope      indigo sky, spirit cyan, hope white, gold
   Perf: no full-res blur, no grain generator. Backdrop = tiny blurred
   copy scaled up. Ink frames use one backdrop-filter for 1-2 frames only.
   NOTE: OVERLAP_FRAMES = 10 is 1/3 sec at 30fps. At 60fps use 20.
   ===================================================================== */

const OVERLAP_FRAMES = 10;
// every Nth beat is a drop; match this to the track
const DROP_EVERY = 4;

const WHITE = "#F5F8FF";
const ICE = "#EAF6FF";
const HOT = "#FFF3C8";
const EYE = "#2CFF9A";
const VIOLET = "#8B4DFF";

type Pal = {
  base: string;
  c1: string;
  c2: string;
  glow: string;
  gold: string;
  leak: string;
  ra: string; // rim light A
  rb: string; // rim light B
  h1: number; // hue-rotate (from sepia base) for ghost tint 1
  h2: number;
};

const PALS: Pal[] = [
  { base: "#06080D", c1: "#7E8DAA", c2: "#9A7CE8", glow: "#C5D0E6", gold: "#D6DEEC", leak: "#3F4F73", ra: "#5C6C90", rb: "#8E6FD8", h1: 150, h2: 235 },
  { base: "#0A0B0E", c1: "#FFD21F", c2: "#22D3EE", glow: "#FFE45C", gold: "#FFD21F", leak: "#7A6A2A", ra: "#FFC400", rb: "#22D3EE", h1: 10, h2: 150 },
  { base: "#070611", c1: "#FFB800", c2: "#2E7BFF", glow: "#FFD34D", gold: "#FFC21A", leak: "#7A3A20", ra: "#C4162A", rb: "#2E7BFF", h1: 10, h2: 185 },
  { base: "#050A22", c1: "#7FE8FF", c2: "#FFD36B", glow: "#F2FBFF", gold: "#FFD36B", leak: "#2A4A8A", ra: "#6FE6FF", rb: "#FFD36B", h1: 150, h2: 10 },
];

const GRADES = [
  "saturate(0.45) contrast(1.32) brightness(0.92)", // cold dead-timeline grit
  "contrast(1.38) saturate(0.92) brightness(1.02)", // metallic steel + gold
  "contrast(1.4) saturate(1.3)", // rage overload
  "contrast(1.15) saturate(1.12) brightness(1.04)", // hope light
];

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const actOf = (i: number, total: number) =>
  Math.min(3, Math.floor((i / Math.max(1, total)) * 4));

/* 8 transitions
   0 burning-attack seal ignition   1 shining-sword cross-carve
   2 HOPE time-machine warp         3 heat-dome skyward eruption
   4 rage lightning fissure         5 galick gun twin-beam
   6 3D broadsword sweep / card lift 7 final hope slash
   Chapter shifts get the time-machine (2). The climax (entering the last
   act and the final shot) gets the Sword of Hope (7). The rest rotate. */
const ORDER = [0, 1, 3, 4, 5, 6];
const typeAt = (i: number, total: number) => {
  if (i < 1) return -1;
  if (total >= 4 && i === total - 1) return 7;
  if (total >= 4 && actOf(i, total) !== actOf(i - 1, total))
    return actOf(i, total) === 3 ? 7 : 2;
  return ORDER[(i - 1) % ORDER.length];
};

// center stays clean: all edge FX are masked away from face / glare / grip
const CENTER_CLEAR =
  "radial-gradient(ellipse 62% 52% at 50% 46%, transparent 52%, #000 86%)";

type Pt = { x: number; y: number };

// jagged lightning via midpoint displacement
const bolt = (seed: string, a: Pt, b: Pt, rough: number, iters = 5): Pt[] => {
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
    disp *= 0.55;
  }
  return pts;
};
const str = (pts: Pt[]) =>
  pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

// dual-tone bolt: wide glow, mid colour, white core
const Lightning: React.FC<{
  pts: Pt[];
  w?: number;
  glow: string;
  mid: string;
  op?: number;
}> = ({ pts, w = 1, glow, mid, op = 1 }) => (
  <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={op}>
    <polyline points={str(pts)} stroke={glow} strokeWidth={30 * w} opacity={0.26} />
    <polyline points={str(pts)} stroke={mid} strokeWidth={11 * w} opacity={0.7} />
    <polyline points={str(pts)} stroke={WHITE} strokeWidth={3.5 * w} />
  </g>
);

// reads the beat position whether beatFrames is a period or a list of beat frames
const beatClock = (g: number, beats: unknown) => {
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

// sweep boundary: bowed diagonal. s>0 sweeps in from the left.
const ribbonX = (k: number, D: number, s: number) => {
  const x = D - 780 * k + Math.sin(Math.PI * k) * 140;
  return s > 0 ? x : 1080 - x;
};

const edgeX = (i: number, seed: string, g: number) =>
  (i % 2 === 0
    ? 14 + random(`${seed}-${i}`) * 170
    : 896 + random(`${seed}-${i}`) * 170) + Math.sin(g * 0.05 + i) * 22;

const hexPts = (cx: number, cy: number, r: number, rotDeg: number) =>
  Array.from({ length: 6 }, (_, k) => {
    const a = ((k * 60 + rotDeg) * Math.PI) / 180;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

type Ghost = { dx: number; dy: number; op: number; hue: number };
type Half = { clip: string; dx: number; dy: number; rt: number };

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
  const isLast = index === total - 1;
  const act = actOf(index, total);
  const pal = PALS[act];
  const gold = brand.color || pal.gold;
  // calm = icy slow-motion freeze-hold on the glare; makes explosions heavier
  const calm = isLast || (index > 0 && index % 5 === 4);
  // surprise 3D tilt shots with Z-space sparks
  const tilted = !isFirst && !isLast && index % 4 === 3 && !calm;

  // ===== BEAT ENGINE (zero latency: peak lands on the exact beat frame) =====
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const isDrop = !isLast && beatNo > 0 && beatNo % DROP_EVERY === 0;
  const kick = Math.exp(-hitAge / 3) * (calm ? 0.4 : 1);
  const drop = isDrop ? Math.exp(-hitAge / 7) * (calm ? 0.3 : 1) : 0;
  // pre-drop inhale in the 8 frames before a drop
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;
  const period = hitAge < 900 && toNext < 900 ? hitAge + toNext : 15;
  const ph = clamp01(hitAge / Math.max(1, period));

  // ===== TRANSITION STATE =====
  const incType = isFirst ? -1 : typeAt(index, total);
  const nxtType = isLast ? -1 : typeAt(index + 1, total);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const tin = clamp01(frame / OVERLAP_FRAMES); // matches outgoing `exit`
  const e = easeIO(t);
  const bell = Math.sin(t * Math.PI);
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);
  const side = index % 2 === 0 ? 1 : -1; // >0 = right flank
  const lift = incType === 6 && index % 2 === 1;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let sxv = 1;
  let rot = 0;
  let rotY = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;
  let mask: string | undefined;
  const ghosts: Ghost[] = [];

  // fissure spine is shared by the outgoing halves and the incoming gap
  const fisIdx = incType === 4 ? index : index + 1;
  const spine =
    incType === 4 || nxtType === 4
      ? bolt(
          `fis-${fisIdx}`,
          { x: 700, y: -40 },
          { x: 380, y: 1960 },
          150,
          5,
        )
      : [];
  const px = (p: Pt, dx = 0) => `${(p.x + dx).toFixed(1)}px ${p.y.toFixed(1)}px`;
  const gapIn1 = tin < 0.55 ? 0 : 4 + easeIn((tin - 0.55) / 0.45) * 560;
  const gapIn4 = tin < 0.3 ? 0 : 6 + easeIn((tin - 0.3) / 0.7) * 700;
  const uB = clamp01((t - 0.35) / 0.65); // pillar / blade progress

  if (wipe) {
    if (incType === 0) {
      // BURNING ATTACK: seals tick at the corners, solar sphere detonates
      if (t < 0.5) opacity = 0;
      else {
        const r = easeOut((t - 0.5) / 0.5) * 1700;
        mask = `radial-gradient(circle at 540px 960px, #000 ${r}px, transparent ${r + 70}px)`;
      }
    } else if (incType === 1) {
      // CROSS-CARVE: incoming shows through the gap between the blast-apart halves
      if (tin < 0.55) opacity = 0;
      else {
        const half = Math.max(0, 540 - gapIn1);
        clipPath = `inset(0px ${half}px 0px ${half}px)`;
      }
    } else if (incType === 2) {
      // HOPE TIME WARP: horizontal time-stretch + clock portal
      const r = e * 1700;
      mask = `radial-gradient(circle at 540px 960px, #000 ${r}px, transparent ${r + 90}px)`;
      sxv = 1 + (1 - e) * 0.55;
      tx = side * (1 - e) * 110;
      [1, 2].forEach((k) =>
        ghosts.push({
          dx: -side * (1 - e) * 110 * k,
          dy: 0,
          op: 0.34 - k * 0.1,
          hue: k === 1 ? pal.h2 : pal.h1,
        }),
      );
    } else if (incType === 3) {
      // HEAT DOME: golden pillar blasts skyward out of the bottom
      if (t < 0.35) opacity = 0;
      else {
        const top = (1 - easeOut(uB)) * 1920;
        const half = 540 - (160 + easeIn(uB) * 380);
        clipPath = uB >= 1 ? undefined : `inset(${top}px ${half}px 0px ${half}px)`;
      }
    } else if (incType === 4) {
      // FISSURE: incoming lives in the gap of the torn screen
      if (tin < 0.3) opacity = 0;
      else {
        const left = spine.map((p) => px(p, -gapIn4));
        const right = [...spine].reverse().map((p) => px(p, gapIn4));
        clipPath = `polygon(${left.concat(right).join(", ")})`;
      }
    } else if (incType === 5) {
      // GALICK GUN: twin beams collide, then a band wipes open
      if (t < 0.4) opacity = 0;
      else {
        const u2 = easeOut(clamp01((t - 0.4) / 0.6));
        clipPath = u2 >= 1 ? undefined : `inset(${(1 - u2) * 960}px 0px ${(1 - u2) * 960}px 0px)`;
      }
    } else if (incType === 6) {
      // BROADSWORD SWEEP (+ orbital 3D card lift on odd cuts)
      if (lift) {
        rotY = (1 - easeOut(t)) * -75 * side;
        sc = 0.96 + easeOut(t) * 0.04;
      } else {
        const D = -50 + e * 2000;
        const curve = Array.from({ length: 25 }, (_, i) => {
          const k = i / 24;
          return `${ribbonX(k, D, side).toFixed(1)}px ${(-40 + k * 2000).toFixed(1)}px`;
        });
        const a = side > 0 ? "-40px -40px" : "1120px -40px";
        const b = side > 0 ? "-40px 1960px" : "1120px 1960px";
        clipPath = t >= 1 ? undefined : `polygon(${[a].concat(curve, [b]).join(", ")})`;
      }
    } else if (incType === 7) {
      // FINAL HOPE SLASH: blade of spirit light rises and bisects the frame
      if (t < 0.35) opacity = 0;
      else {
        const top = (1 - easeOut(uB)) * 1920;
        const half = 540 - (55 + easeIn(clamp01((uB - 0.45) / 0.55)) * 485);
        clipPath = uB >= 1 ? undefined : `inset(${top}px ${half}px 0px ${half}px)`;
      }
    }
  }

  // outgoing motion matched to the next transition
  let halves: Half[] | null = null;
  if (exit > 0) {
    if (nxtType === 0) {
      sc *= 1 + easeIn(exit) * 0.025;
      bright *= 1 + exit * 0.15;
    } else if (nxtType === 1) {
      // cleaved in two, then blasted apart
      bright *= 1 + exit * 0.05;
      const gp = exit < 0.55 ? 0 : 4 + easeIn((exit - 0.55) / 0.45) * 560;
      if (gp > 0)
        halves = [
          { clip: "inset(0px 50% 0px 0px)", dx: -gp, dy: 0, rt: 0 },
          { clip: "inset(0px 0px 0px 50%)", dx: gp, dy: 0, rt: 0 },
        ];
    } else if (nxtType === 2) {
      sxv *= 1 + easeIn(exit) * 0.4;
      bright *= 1 + exit * 0.1;
    } else if (nxtType === 3) {
      // shakes hard under dome pressure
      tx += Math.sin(exit * 55) * 16 * exit;
      ty += Math.cos(exit * 47) * 10 * exit;
      bright *= 1 + exit * 0.12;
    } else if (nxtType === 4) {
      // stark eerie dim, then the screen is ripped along the fissure
      bright *= exit < 0.3 ? 0.55 : 1;
      const gp = exit < 0.3 ? 0 : 6 + easeIn((exit - 0.3) / 0.7) * 700;
      if (gp > 0) {
        const sp = spine.map((p) => px(p));
        halves = [
          { clip: `polygon(${sp.concat(["-600px 1960px", "-600px -40px"]).join(", ")})`, dx: -gp, dy: -gp * 0.05, rt: -gp * 0.004 },
          { clip: `polygon(${sp.concat(["1700px 1960px", "1700px -40px"]).join(", ")})`, dx: gp, dy: gp * 0.05, rt: gp * 0.004 },
        ];
      }
    } else if (nxtType === 5) {
      tx += Math.sin(exit * 60) * 8 * exit;
      bright *= 1 - exit * 0.1;
    } else if (nxtType === 6) {
      // dash: blade afterimages peel off along the sweep
      tx -= easeIn(exit) * 80 * -side;
      [1, 2].forEach((k) =>
        ghosts.push({
          dx: -side * easeIn(exit) * 170 * k,
          dy: -easeIn(exit) * 40 * k,
          op: 0.34 - k * 0.1,
          hue: k === 1 ? pal.h1 : pal.h2,
        }),
      );
    } else {
      // Sword of Hope: the ground shakes
      ty += Math.sin(exit * 80) * 12 * exit;
      sc *= 1 - exit * 0.02;
      bright *= 1 + exit * 0.12;
    }
  }

  // ===== CAMERA =====
  const look = isLast ? 0 : index % 8;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.24, 0.76, 1], [0, 0.46, 0.54, 1], CLAMP);
  const land = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 190, mass: 0.7 },
  });
  const enterArc = isFirst || incType === 2 || incType === 6 ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 90 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 70 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -60 + Math.pow(exit, 2.4) * 60;
  const swerveR = enterArc * 3 * side - Math.pow(exit, 2.4) * 3 * side;
  const localBeat = beatNo - beatClock(seg.start, beatFrames).beatNo;

  // resting scale never exceeds 1, the whole photo and sword blade stay visible
  let cs = 0.95 + drift * 0.05;
  let cx = 0;
  let cy = 0;
  if (look === 1 || look === 6) cs = 1 - drift * 0.05;
  else if (look === 4) {
    cs = 0.95;
    cx = -20 + drift * 40;
  } else if (look === 5) {
    cs = 0.95;
    cy = 28 - drift * 56;
  } else if (look === 2) cs = Math.max(0, localBeat) % 2 === 0 ? 0.95 : 1;
  if (act >= 2 && !calm && look === 3) cs = 0.99; // wider heroic power-surge framing
  if (calm && !isLast) {
    cs = 0.96 + drift * 0.03; // icy freeze-hold
    cx = 0;
    cy = 0;
  }
  // finale: unhurried majestic push-in
  if (isLast) cs = 0.925 + easeIO(clamp01(frame / duration)) * 0.075;

  // dash acceleration: lingers, then snaps into each beat
  const wv = beatNo + Math.pow(ph, 4);
  const ramp = calm ? 0 : Math.sin(wv * Math.PI * 0.5) * 12;

  // drop recoil: directional kick + decoupled x/y vibration + sword-slash skew
  const ang = random(`dir-${beatNo}`) * Math.PI * 2;
  const recoil = Math.exp(-hitAge / 6);
  const vx = Math.sin(hitAge * 1.7) * Math.exp(-hitAge / 6);
  const vy = Math.sin(hitAge * 2.3 + 1) * Math.exp(-hitAge / 5);
  const power = isDrop && !calm ? 44 : 0;
  const jx = Math.cos(ang) * power * (0.6 * recoil + 0.4 * vx);
  const jy = Math.sin(ang) * power * (0.6 * recoil + 0.4 * vy);
  const dirSign = beatNo % 2 === 0 ? 1 : -1;
  const dutch = !calm && (look === 2 || look === 5) ? 2.2 * side : 0; // menacing sword-strike tilt
  const jr = calm ? 0 : isDrop ? vx * 1.5 * dirSign : kick * 0.4 * dirSign;
  const skew = isDrop && !calm ? -recoil * 3.2 * dirSign : 0;
  const punch = kick * 0.026 + drop * 0.07 - build * 0.032;
  const camX = cx + jx + swerveX + ramp;
  const camY = cy + jy + swerveY;
  const ry = tilted ? interpolate(u, [0, 1], [-9, 9]) * side + kick * 1.2 * side : 0;
  const rx = tilted ? 3 + kick * 1.2 : 0;
  const camTransform = `translate(${camX}px, ${camY}px) rotate(${jr + swerveR + dutch}deg) skewX(${skew}deg) scale(${cs + punch}) rotateY(${ry}deg) rotateX(${rx}deg)`;

  // ===== GRADE =====
  const bloomPop = isDrop && !calm ? (hitAge === 0 ? 1 : hitAge === 1 ? 0.5 : 0) : 0;
  const grade = `${GRADES[act]} brightness(${(1 + kick * 0.03 + bloomPop * 0.14 - build * 0.1).toFixed(3)})`;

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
  const tint = (hue: number, b = 0.8) =>
    `grayscale(1) sepia(1) saturate(4) hue-rotate(${hue}deg) brightness(${b})`;

  const split = calm ? 0 : drop * 14 + (wipe ? bell * 4 : 0);
  const zoomAmt = isDrop && !calm && hitAge < 5 ? drop * 0.045 : 0;

  // low-res counter-shifting backdrop: cheap blur by scaling a tiny copy up
  const bgDx = -camX * 0.35 + (0.5 - drift) * 50;
  const bgDy = -camY * 0.35;
  const bgScale = 8 * 1.18 - drop * 0.6;

  // ===== MANGA-INK IMPACT FRAME (1-2 frames, hardest drops + cleaves only) =====
  const inkTrans = (incType === 1 && frame === 6) || (incType === 4 && frame === 3);
  const inkDrop =
    isDrop && !calm && act >= 1 && beatNo % (DROP_EVERY * 2) === 0 && hitAge < 2;
  const ink = inkTrans ? 1 : inkDrop ? (hitAge === 0 ? 1 : 0.55) : 0;

  // ===== LIGHTNING (escalates act by act) =====
  const lightOn =
    act === 0
      ? beatNo > 0 && beatNo % 3 === 0 && hitAge < 2 && !calm
      : act === 1
        ? isDrop && hitAge < 5
        : act === 2
          ? (isDrop && hitAge < 7) || (!calm && g % 6 < 2)
          : false;
  const lightSeed = isDrop ? `${beatNo}` : `c${Math.floor(g / 6)}`;
  const bolts = lightOn
    ? [0, 1].map((k) => {
        const s = `st-${lightSeed}-${k}`;
        const left = k === 0;
        const x0 = left ? 40 + random(`${s}-a`) * 240 : 800 + random(`${s}-a`) * 240;
        const x1 = left ? random(`${s}-b`) * 200 : 880 + random(`${s}-b`) * 200;
        const main = bolt(
          s,
          { x: x0, y: -40 },
          { x: x1, y: 1000 + random(`${s}-c`) * 800 },
          150,
          6,
        );
        const forks = [0.3, 0.55, 0.75].map((f, i) => {
          const p = main[Math.floor(main.length * f)];
          const dx = (left ? -1 : 1) * (random(`${s}-f${i}`) * 240 - 50);
          return bolt(
            `${s}-fk${i}`,
            p,
            { x: p.x + dx, y: p.y + 130 + random(`${s}-g${i}`) * 200 },
            55,
            4,
          );
        });
        return { main, forks };
      })
    : [];
  const boltOp = isDrop ? Math.exp(-hitAge / 5) : 0.55;
  // act 3: tiny electric plasma arcs crawling the borders
  const plasma =
    act === 2 && !calm && g % 5 < 2
      ? Array.from({ length: 4 }, (_, i) => {
          const s = `pl-${Math.floor(g / 5)}-${i}`;
          const x = edgeX(i, s, 0);
          const y = 200 + random(`${s}-y`) * 1500;
          const dir = x < 540 ? 1 : -1;
          return bolt(s, { x, y }, { x: x + dir * (120 + random(`${s}-l`) * 120), y: y + (random(`${s}-d`) - 0.5) * 160 }, 40, 4);
        })
      : [];

  // ===== MISC STATE =====
  const popFrame = incType === 0 ? 5 : incType === 3 ? 4 : incType === 5 ? 4 : incType === 7 ? 6 : -1;
  const popOn = !isFirst && popFrame >= 0 && frame >= popFrame && frame < popFrame + 3;
  const softT = isLast ? clamp01((g - (totalFrames - 16)) / 16) : 0;
  const openT = isFirst ? clamp01(1 - g / 14) : 0;
  const dustN = act === 0 ? 12 : act === 1 ? 14 : act === 2 ? 14 : 18;
  const shockP = isDrop && !calm && hitAge < 14 ? hitAge / 14 : -1;
  const streakCols = [pal.c1, pal.c2];
  const inhale = build > 0.15;

  // ===== SCENE BODY (rendered once, or twice when outgoing halves split) =====
  const body = (
    <AbsoluteFill style={{ backgroundColor: pal.base, overflow: "hidden" }}>
      {/* BACKDROP: tiny blurred copy, counter-shifting parallax */}
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: 540 - 68,
            top: 960 - 120,
            width: 136,
            height: 240,
            transform: `translate(${bgDx}px, ${bgDy}px) scale(${bgScale})`,
            transformOrigin: "50% 50%",
          }}
        >
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "blur(3px) brightness(0.4) saturate(1.2)",
            }}
          />
        </div>
      </AbsoluteFill>

      {/* DUAL-TONE AURA ENGINE: rings + halo behind the hero (acts 2-4) */}
      {act >= 1 && (
        <AbsoluteFill style={{ mixBlendMode: "screen" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <defs>
              <radialGradient id={`aura-${index}`}>
                <stop offset="0%" stopColor={act === 3 ? ICE : pal.c1} stopOpacity="0.7" />
                <stop offset="60%" stopColor={pal.c1} stopOpacity="0.25" />
                <stop offset="100%" stopColor={pal.c1} stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle
              cx={540}
              cy={900}
              r={620 + drop * 120}
              fill={`url(#aura-${index})`}
              opacity={(isLast ? 0.5 : 0.34) + drop * 0.35}
            />
            {[0, 1, 2].map((k) => {
              const pulse = Math.sin(g * 0.1 - k * 1.2) * 14 + drop * 50;
              // act 3: gold outer, electric-blue inner. act 4: cyan / white / gold
              const col =
                act === 1
                  ? pal.c1
                  : act === 2
                    ? k === 0
                      ? pal.c1
                      : pal.c2
                    : [pal.c1, WHITE, pal.c2][k];
              return (
                <circle
                  key={k}
                  cx={540}
                  cy={900}
                  r={(act === 2 ? 430 - k * 70 : 400 + k * 80) + pulse}
                  fill="none"
                  stroke={col}
                  strokeWidth={14 - k * 3}
                  opacity={0.4 + kick * 0.2}
                />
              );
            })}
          </svg>
        </AbsoluteFill>
      )}

      {/* HERO */}
      <AbsoluteFill style={{ perspective: 1600 }}>
        <AbsoluteFill
          style={{ transform: camTransform, transformOrigin: "50% 50%" }}
        >
          {ghosts.map((gh, i) => (
            <AbsoluteFill
              key={i}
              style={{
                opacity: gh.op,
                mixBlendMode: "screen",
                transform: `translate(${gh.dx}px, ${gh.dy}px)`,
              }}
            >
              {photo(tint(gh.hue))}
            </AbsoluteFill>
          ))}

          {photo(grade)}

          {/* tight chromatic split strictly on impact peaks */}
          {split > 3 &&
            [-1, 1].map((d) => (
              <AbsoluteFill
                key={d}
                style={{
                  mixBlendMode: "screen",
                  opacity: Math.min(0.28, split * 0.02),
                  transform: `translateX(${d * split}px)`,
                }}
              >
                {photo(tint(d < 0 ? pal.h1 : pal.h2, 0.7))}
              </AbsoluteFill>
            ))}

          {zoomAmt > 0.004 &&
            [1, 2].map((k) => (
              <AbsoluteFill
                key={k}
                style={{
                  opacity: 0.22 / k,
                  transform: `scale(${1 + k * zoomAmt})`,
                  transformOrigin: "50% 45%",
                }}
              >
                {photo(grade)}
              </AbsoluteFill>
            ))}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* storm vignette: squeezes inward as the drop charges */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at 50% 44%, transparent ${56 - build * 14}%, rgba(0,0,0,${(0.28 + build * 0.3).toFixed(2)}) 82%, rgba(0,0,0,${(0.62 + build * 0.25).toFixed(2)}) 100%)`,
        }}
      />

      {/* rim light in the act colours (corners only) */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(125deg, ${pal.ra} 0%, transparent 32%, transparent 68%, ${pal.rb} 100%)`,
          mixBlendMode: "screen",
          opacity: 0.16 + kick * 0.16,
        }}
      />

      {/* act 1: emerald Super Saiyan eye-glow rim flash on beat hits */}
      {act === 0 && !calm && beatNo % 2 === 0 && (
        <AbsoluteFill
          style={{
            boxShadow: `inset 0 0 150px 10px ${EYE}`,
            mixBlendMode: "screen",
            opacity: kick * 0.5,
          }}
        />
      )}

      {/* EDGE FX: masked so the glare / face / sword grip stay legible */}
      <AbsoluteFill
        style={{
          mixBlendMode: "screen",
          maskImage: CENTER_CLEAR,
          WebkitMaskImage: CENTER_CLEAR,
        }}
      >
        <svg width="1080" height="1920" viewBox="0 0 1080 1920">
          <defs>
            <linearGradient id={`pil-${index}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={pal.c1} stopOpacity="0.7" />
              <stop offset="100%" stopColor={WHITE} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* ACT 1: slanted storm rain streaks */}
          {act === 0 &&
            Array.from({ length: 24 }, (_, i) => {
              const y = ((g * (22 + (i % 4) * 5) + random(`rn-${i}`) * 2300) % 2300) - 200;
              const x = edgeX(i, "rx", 0) + 40;
              return (
                <line
                  key={i}
                  x1={x}
                  y1={y}
                  x2={x - 46}
                  y2={y + 130}
                  stroke={i % 3 === 0 ? pal.glow : pal.c1}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  opacity={0.5}
                />
              );
            })}

          {/* ACT 2: high-velocity golden sparks + metallic slash glints */}
          {act === 1 &&
            Array.from({ length: 22 }, (_, i) => {
              const y = 2000 - ((g * (28 + (i % 5) * 8) + random(`sk-${i}`) * 2100) % 2100);
              const x = edgeX(i, "kx", 0);
              return (
                <line
                  key={i}
                  x1={x}
                  y1={y}
                  x2={x + 14}
                  y2={y - 44}
                  stroke={i % 3 === 0 ? WHITE : pal.c1}
                  strokeWidth={3.5}
                  strokeLinecap="round"
                  opacity={0.85}
                />
              );
            })}
          {act === 1 &&
            hitAge < 4 &&
            [0, 1, 2].map((k) => {
              const left = (beatNo + k) % 2 === 0;
              const x = left ? 20 + random(`gl-${beatNo}-${k}`) * 180 : 880 + random(`gl-${beatNo}-${k}`) * 180;
              const y = 300 + random(`gy-${beatNo}-${k}`) * 1300;
              return (
                <line
                  key={k}
                  x1={x}
                  y1={y}
                  x2={x + 250}
                  y2={y - 190}
                  stroke={WHITE}
                  strokeWidth={4}
                  strokeLinecap="round"
                  opacity={kick}
                />
              );
            })}

          {/* ACT 3: rising molten flames, plasma arcs, outer radial speed lines */}
          {act === 2 &&
            Array.from({ length: 12 }, (_, i) => {
              const x = edgeX(i, "fx", g * 0.3);
              const h = 260 + random(`fh-${i}`) * 320 + Math.sin(g * 0.25 + i * 2) * 60 + drop * 180;
              const wd = 34 + random(`fw-${i}`) * 40;
              return (
                <polygon
                  key={i}
                  points={`${x - wd},1940 ${x + Math.sin(g * 0.3 + i) * 18},${1940 - h} ${x + wd},1940`}
                  fill={i % 3 === 0 ? pal.c2 : pal.c1}
                  opacity={0.5}
                />
              );
            })}
          {plasma.map((p, i) => (
            <Lightning key={i} pts={p} w={0.35} glow={pal.c2} mid={ICE} />
          ))}
          {act === 2 &&
            drop > 0.2 &&
            Array.from({ length: 34 }, (_, i) => {
              const a = random(`sl-${beatNo}-${i}`) * Math.PI * 2;
              const r0 = 560 + random(`slr-${beatNo}-${i}`) * 220 + hitAge * 40;
              return (
                <polygon
                  key={i}
                  points={`${540 + Math.cos(a) * r0},${960 + Math.sin(a) * r0} ${540 + Math.cos(a - 0.011) * 1500},${960 + Math.sin(a - 0.011) * 1500} ${540 + Math.cos(a + 0.011) * 1500},${960 + Math.sin(a + 0.011) * 1500}`}
                  fill={i % 4 === 0 ? pal.c1 : WHITE}
                  opacity={drop * 0.8}
                />
              );
            })}

          {/* ACT 4: spirit orbs converge before drops, soar upward after */}
          {act === 3 &&
            Array.from({ length: 36 }, (_, i) => {
              const bx = edgeX(i, "ox", 0);
              const by = 100 + random(`oy-${i}`) * 1700;
              const rising = hitAge < 12 && beatNo > 0 && (beatNo % DROP_EVERY === 0);
              if (rising) {
                return (
                  <circle
                    key={i}
                    cx={bx}
                    cy={by - hitAge * (9 + (i % 5) * 3)}
                    r={3 + (i % 3) * 2}
                    fill={i % 2 === 0 ? pal.c2 : WHITE}
                    opacity={Math.max(0.2, 1 - hitAge / 12)}
                  />
                );
              }
              const p = easeIn(build) * 0.55;
              return (
                <circle
                  key={i}
                  cx={bx + (540 - bx) * p}
                  cy={by + (960 - by) * p + Math.sin(g * 0.05 + i) * 14}
                  r={4 + (i % 3) * 2 + build * 3}
                  fill={pal.c1}
                  opacity={0.55 + build * 0.4}
                />
              );
            })}

          {/* spirit pillars (final shot, and pulsing on act 4 drops) */}
          {(isLast || act === 3) &&
            [70, 190, 890, 1010].map((x, i) => (
              <rect
                key={x}
                x={x - 22}
                y={1920 - (950 + Math.sin(g * 0.05 + i) * 90)}
                width={44}
                height={950 + Math.sin(g * 0.05 + i) * 90}
                fill={`url(#pil-${index})`}
                opacity={isLast ? 0.5 : drop * 0.7}
              />
            ))}

          {/* charging ki: inward-pulling energy lines before a drop */}
          {inhale &&
            Array.from({ length: 28 }, (_, i) => {
              const a = (i / 28) * Math.PI * 2 + random(`in-${i}`) * 0.1;
              const r0 = 1500 - build * 760;
              return (
                <line
                  key={i}
                  x1={540 + Math.cos(a) * r0}
                  y1={960 + Math.sin(a) * r0 * 1.3}
                  x2={540 + Math.cos(a) * (r0 - 140)}
                  y2={960 + Math.sin(a) * (r0 - 140) * 1.3}
                  stroke={i % 3 === 0 ? pal.c2 : pal.c1}
                  strokeWidth={3}
                  strokeLinecap="round"
                  opacity={build * 0.7}
                />
              );
            })}

          {/* bio-lightning along both flanks */}
          {bolts.map((b, i) => (
            <g key={i}>
              <Lightning pts={b.main} w={act === 2 ? 0.9 : 0.55} glow={act === 2 ? pal.c2 : pal.c1} mid={act === 2 ? pal.c1 : pal.glow} op={boltOp} />
              {act >= 1 && <Lightning pts={b.forks[1]} w={0.38} glow={pal.c2} mid={pal.c1} op={boltOp} />}
              {act === 2 && <Lightning pts={b.forks[0]} w={0.3} glow={pal.c2} mid={pal.c1} op={boltOp} />}
            </g>
          ))}

          {/* embers / dust / ash along the borders */}
          {Array.from({ length: dustN }, (_, i) => {
            const sp = (act === 0 ? 4 : 9) + (i % 5) * 3;
            const y = 1990 - ((g * sp * (isLast ? 0.7 : 1) + random(`dy-${i}`) * 2100) % 2100);
            return (
              <circle
                key={`d${i}`}
                cx={edgeX(i, "dx", g)}
                cy={y}
                r={2.2 + (i % 4) * 1.5 + kick * 1.2}
                fill={act === 0 ? pal.glow : i % 4 === 0 && act === 2 ? VIOLET : i % 3 === 0 ? WHITE : pal.c1}
                opacity={act === 0 ? 0.5 : 0.75}
              />
            );
          })}

          {/* 3D surprise shots: Z-space sparks rush at the lens, tracking the tilt */}
          {tilted &&
            Array.from({ length: 26 }, (_, i) => {
              const p = (g * 0.024 + random(`zp-${i}`)) % 1;
              const a = random(`za-${i}`) * Math.PI * 2;
              const dist = 340 + p * p * 900;
              return (
                <circle
                  key={`z${i}`}
                  cx={540 + Math.cos(a) * dist * 0.9 + ry * 4}
                  cy={960 + Math.sin(a) * dist * 1.4}
                  r={2 + p * 12}
                  fill={i % 2 === 0 ? pal.c1 : pal.c2}
                  opacity={Math.sin(p * Math.PI) * 0.85}
                />
              );
            })}
        </svg>
      </AbsoluteFill>

      {/* anamorphic steel / energy streaks on drops (top and bottom bands) */}
      {drop > 0.08 &&
        [260, 1640].map((y, i) => (
          <div
            key={y}
            style={{
              position: "absolute",
              left: -300,
              width: 1680,
              top: y,
              height: 3 + drop * 7,
              transform: `rotate(${i === 0 ? -12 : 12}deg) translateX(${(hitAge - 3) * 60 * (i === 0 ? 1 : -1)}px)`,
              background: `linear-gradient(90deg, transparent, ${streakCols[0]}66 25%, ${streakCols[i % 2]} 48%, ${WHITE} 50%, ${streakCols[1]} 52%, ${streakCols[1]}66 75%, transparent)`,
              boxShadow: `0 0 26px 4px ${pal.glow}55`,
              mixBlendMode: "screen",
              opacity: drop,
            }}
          />
        ))}

      {/* expanding shockwave: starts outside the face zone, never lingers */}
      {shockP >= 0 && act >= 1 && (
        <AbsoluteFill style={{ mixBlendMode: "screen" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <ellipse
              cx={540}
              cy={960}
              rx={430 + easeOut(shockP) * 900}
              ry={560 + easeOut(shockP) * 700}
              fill="none"
              stroke={pal.c2}
              strokeWidth={30 * (1 - shockP)}
              opacity={(1 - shockP) * 0.7}
            />
            <ellipse
              cx={540}
              cy={960}
              rx={430 + easeOut(shockP) * 900}
              ry={560 + easeOut(shockP) * 700}
              fill="none"
              stroke={WHITE}
              strokeWidth={5}
              opacity={1 - shockP}
            />
          </svg>
        </AbsoluteFill>
      )}

      {/* energy bloom on the beat (no flat white strobe) */}
      <AbsoluteFill
        style={{
          background: act === 0 ? ICE : HOT,
          mixBlendMode: "screen",
          opacity: bloomPop > 0 ? bloomPop * 0.18 : kick * 0.04,
        }}
      />

      {/* tension: brief cyan-white eye-flash pulse before the fissure rips */}
      {exit > 0.15 && exit < 0.3 && nxtType === 4 && (
        <AbsoluteFill
          style={{ background: ICE, mixBlendMode: "screen", opacity: 0.22 }}
        />
      )}

      {/* FINALE: divine golden-cyan rings behind Trunks */}
      {isLast && (
        <AbsoluteFill style={{ mixBlendMode: "screen" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {[0, 1].map((k) => (
              <g key={k} fill="none" opacity={0.55 * easeOut(clamp01(frame / 24))}>
                <circle
                  cx={540}
                  cy={900}
                  r={470 + k * 100 + Math.sin(g * 0.07 - k) * 14}
                  stroke={k === 0 ? pal.c2 : pal.c1}
                  strokeWidth={22}
                  opacity={0.22}
                />
                <circle
                  cx={540}
                  cy={900}
                  r={470 + k * 100 + Math.sin(g * 0.07 - k) * 14}
                  stroke={k === 0 ? HOT : ICE}
                  strokeWidth={4}
                />
              </g>
            ))}
          </svg>
        </AbsoluteFill>
      )}

      {/* loop: chill the outer edges at the end, same storm at the start */}
      {(softT > 0 || openT > 0) && (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 50%, transparent 38%, ${PALS[0].leak} 100%)`,
            opacity: Math.max(softT * 0.85, openT * 0.7),
          }}
        />
      )}
    </AbsoluteFill>
  );

  const baseTransform = `${rotY !== 0 ? `perspective(1600px) rotateY(${rotY}deg) ` : ""}translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${sc * sxv}, ${sc})`;
  const filterStr = bright !== 1 ? `brightness(${bright})` : undefined;

  // ink-frame speed lines (black / white wedges, outer ring only)
  const inkSeed = inkTrans ? `t${index}` : `${beatNo}`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {halves ? (
        halves.map((h, i) => (
          <AbsoluteFill
            key={i}
            style={{
              overflow: "hidden",
              clipPath: h.clip,
              transform: `translate(${tx + h.dx}px, ${ty + h.dy}px) rotate(${rot + h.rt}deg) scale(${sc * sxv}, ${sc})`,
              filter: filterStr,
            }}
          >
            {body}
          </AbsoluteFill>
        ))
      ) : (
        <AbsoluteFill
          style={{
            overflow: "hidden",
            opacity,
            clipPath,
            maskImage: mask,
            WebkitMaskImage: mask,
            transform: baseTransform,
            filter: filterStr,
          }}
        >
          {body}
        </AbsoluteFill>
      )}

      {/* ===== MANGA-INK IMPACT FRAME ===== */}
      {ink > 0 && (
        <AbsoluteFill
          style={{
            backdropFilter: "grayscale(1) contrast(2.6) brightness(1.08)",
            opacity: ink,
            pointerEvents: "none",
          }}
        >
          <AbsoluteFill
            style={{ maskImage: CENTER_CLEAR, WebkitMaskImage: CENTER_CLEAR }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <rect width="1080" height="1920" fill="#000" opacity={0.35} />
              {Array.from({ length: 56 }, (_, i) => {
                const a = (i / 56) * Math.PI * 2 + random(`ik-${inkSeed}-${i}`) * 0.08;
                const wdt = 0.012 + random(`iw-${inkSeed}-${i}`) * 0.03;
                const r0 = 400 + random(`ir-${inkSeed}-${i}`) * 200;
                return (
                  <polygon
                    key={i}
                    points={`${540 + Math.cos(a) * r0},${960 + Math.sin(a) * r0 * 1.3} ${540 + Math.cos(a - wdt) * 1600},${960 + Math.sin(a - wdt) * 1600} ${540 + Math.cos(a + wdt) * 1600},${960 + Math.sin(a + wdt) * 1600}`}
                    fill={i % 2 === 0 ? "#000" : "#fff"}
                  />
                );
              })}
            </svg>
          </AbsoluteFill>
        </AbsoluteFill>
      )}

      {/* ===== WATERMARK + PROGRESS ===== */}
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
            padding: "10px 22px 10px 14px",
            backgroundColor: "rgba(4,6,10,0.7)",
            borderLeft: `3px solid ${gold}`,
            boxShadow: `0 0 ${10 + kick * 14}px ${pal.c2}44`,
          }}
        >
          <svg
            width={26}
            height={26}
            viewBox="0 0 26 26"
            style={{ transform: `scale(${1 + kick * 0.12})` }}
          >
            <defs>
              <linearGradient id={`crest-${index}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#E8EEF8" />
                <stop offset="50%" stopColor="#8D9BB5" />
                <stop offset="100%" stopColor="#F4F7FC" />
              </linearGradient>
            </defs>
            <polygon points="13,1 25,13 13,25 1,13" fill="none" stroke={`url(#crest-${index})`} strokeWidth={2.4} />
            <line x1={13} y1={5} x2={13} y2={21} stroke={gold} strokeWidth={2.6} strokeLinecap="round" />
            <line x1={8} y1={15} x2={18} y2={15} stroke={`url(#crest-${index})`} strokeWidth={2.2} strokeLinecap="round" />
          </svg>
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 27,
              letterSpacing: 5,
              color: WHITE,
              textTransform: "uppercase",
              lineHeight: 1,
            }}
          >
            {brand.name || "FUTURE TRUNKS"}
          </span>
        </div>
        <div style={{ position: "absolute", bottom: 6, left: 16, right: 16 }}>
          <ProgressBar
            progress={(g / Math.max(1, totalFrames)) * 100}
            accent={gold}
            height={5}
          />
        </div>
      </AbsoluteFill>

      {/* ===== TRANSITION OVERLAYS (outside the mask so never clipped) ===== */}
      {wipe && (
        <AbsoluteFill
          style={{ pointerEvents: "none", opacity: t > 0.85 ? (1 - t) * 6.6 : 1 }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* 0 burning attack: rapid-seal flashes, then a solar sphere */}
            {incType === 0 && (
              <g>
                {[
                  { x: 120, y: 190 },
                  { x: 960, y: 1730 },
                  { x: 960, y: 220 },
                ].map((c, k) => {
                  const f = frame - k * 2;
                  if (f < 0 || f >= 2) return null;
                  const s = 1 - f * 0.25;
                  return (
                    <g key={k} transform={`translate(${c.x} ${c.y}) scale(${s})`}>
                      <polygon points={hexPts(0, 0, 110, k * 15)} fill="none" stroke={pal.c1} strokeWidth={8} />
                      <polygon points={hexPts(0, 0, 70, 30 + k * 15)} fill="none" stroke={WHITE} strokeWidth={4} />
                      <polygon points="0,-40 30,0 0,40 -30,0" fill={HOT} opacity={0.9} />
                      {[0, 90, 180, 270].map((a) => (
                        <line key={a} x1={0} y1={-130} x2={0} y2={-190} stroke={pal.c1} strokeWidth={6} transform={`rotate(${a})`} />
                      ))}
                    </g>
                  );
                })}
                {t >= 0.5 &&
                  (() => {
                    const r = easeOut((t - 0.5) / 0.5) * 1700;
                    return (
                      <g>
                        <circle cx={540} cy={960} r={r} fill={HOT} opacity={0.35 * (1 - (t - 0.5) * 1.4)} />
                        <circle cx={540} cy={960} r={r} fill="none" stroke={pal.c1} strokeWidth={40} opacity={0.6} />
                        <circle cx={540} cy={960} r={r} fill="none" stroke={WHITE} strokeWidth={6} />
                      </g>
                    );
                  })()}
              </g>
            )}

            {/* 1 shining sword: vertical cleave, two diagonal slashes, golden ki flash */}
            {incType === 1 && (
              <g>
                {tin < 0.3 && (
                  <g opacity={clamp01(tin / 0.1)}>
                    <line x1={540} y1={0} x2={540} y2={1920} stroke={pal.c1} strokeWidth={22} opacity={0.55} />
                    <line x1={540} y1={0} x2={540} y2={1920} stroke={WHITE} strokeWidth={5} />
                  </g>
                )}
                {tin >= 0.2 &&
                  tin < 0.6 &&
                  [0, 1].map((k) => {
                    const p = easeOut(clamp01((tin - 0.2 - k * 0.1) / 0.2));
                    const a = k === 0 ? { x: -60, y: 260 } : { x: 1140, y: 260 };
                    const b = k === 0 ? { x: 1140, y: 1700 } : { x: -60, y: 1700 };
                    const ex = a.x + (b.x - a.x) * p;
                    const ey = a.y + (b.y - a.y) * p;
                    return (
                      <g key={k} opacity={1 - clamp01((tin - 0.45) / 0.15)}>
                        <line x1={a.x} y1={a.y} x2={ex} y2={ey} stroke="#9FB0C8" strokeWidth={26} strokeLinecap="round" opacity={0.6} />
                        <line x1={a.x} y1={a.y} x2={ex} y2={ey} stroke={WHITE} strokeWidth={6} strokeLinecap="round" />
                        {Array.from({ length: 5 }, (_, s) => (
                          <circle key={s} cx={ex - (s + 1) * 40 * (b.x > a.x ? 1 : -1) * 0.6} cy={ey - (s + 1) * 36 * 0.8 + (s % 2) * 14} r={4 + (s % 3)} fill={s % 2 === 0 ? "#E23A3A" : pal.c1} />
                        ))}
                      </g>
                    );
                  })}
                {tin >= 0.55 && tin < 0.75 && (
                  <rect width={1080} height={1920} fill={HOT} opacity={0.3 * (1 - (tin - 0.55) / 0.2)} />
                )}
              </g>
            )}

            {/* 2 HOPE time warp: clock / portal rings in cyan-silver */}
            {incType === 2 && (
              <g fill="none">
                {[0, 1, 2].map((k) => {
                  const r = e * 1700 - k * 130 + 40;
                  if (r < 10) return null;
                  return (
                    <g key={k} opacity={bell * (1 - k * 0.25)}>
                      <circle cx={540} cy={960} r={r} stroke={PALS[1].c2} strokeWidth={14 - k * 3} opacity={0.6} />
                      <circle cx={540} cy={960} r={r} stroke="#DCE6F5" strokeWidth={3} />
                      <circle
                        cx={540}
                        cy={960}
                        r={r - 26}
                        stroke={pal.c2}
                        strokeWidth={10}
                        strokeDasharray="4 22"
                        transform={`rotate(${(k % 2 === 0 ? 1 : -1) * frame * 24} 540 960)`}
                        opacity={0.8}
                      />
                    </g>
                  );
                })}
                {[0, 1, 2, 3].map((i) => (
                  <line key={i} x1={0} x2={1080} y1={380 + i * 380} y2={380 + i * 380} stroke="#DCE6F5" strokeWidth={3} opacity={bell * 0.5} />
                ))}
              </g>
            )}

            {/* 3 heat dome: hemisphere swells, shakes, erupts into a pillar */}
            {incType === 3 && (
              <g>
                {t < 0.4 && (
                  <g>
                    <ellipse
                      cx={540 + Math.sin(frame * 3.1) * 12}
                      cy={1960}
                      rx={300 + (t / 0.4) * 900}
                      ry={220 + (t / 0.4) * 800}
                      fill={pal.c1}
                      opacity={0.35}
                    />
                    <ellipse cx={540} cy={1960} rx={300 + (t / 0.4) * 900} ry={220 + (t / 0.4) * 800} fill="none" stroke={HOT} strokeWidth={10} opacity={0.9} />
                  </g>
                )}
                {t >= 0.35 &&
                  (() => {
                    const top = (1 - easeOut(uB)) * 1920;
                    const half = 540 - (160 + easeIn(uB) * 380);
                    return (
                      <g>
                        <rect x={half - 10} y={top} width={1080 - half * 2 + 20} height={1920 - top} fill="none" stroke={pal.c1} strokeWidth={28} opacity={0.6} />
                        <line x1={half} y1={top} x2={half} y2={1920} stroke={WHITE} strokeWidth={5} />
                        <line x1={1080 - half} y1={top} x2={1080 - half} y2={1920} stroke={WHITE} strokeWidth={5} />
                        <ellipse cx={540} cy={top} rx={(1080 - half * 2) / 2 + 40} ry={50} fill={HOT} opacity={0.8} />
                        {Array.from({ length: 14 }, (_, i) => {
                          const sx0 = half + random(`sh-${i}`) * (1080 - half * 2);
                          const dy = -frame * (14 + (i % 4) * 6);
                          return (
                            <polygon
                              key={i}
                              points="0,-14 10,10 -10,10"
                              fill={i % 2 === 0 ? pal.c1 : WHITE}
                              transform={`translate(${sx0} ${top + dy * 0.6 + 20}) rotate(${i * 40 + frame * 30})`}
                            />
                          );
                        })}
                      </g>
                    );
                  })()}
              </g>
            )}

            {/* 4 fissure: dual-tone crackling edges (gold outer, blue core) */}
            {incType === 4 && tin >= 0.25 && (
              <g>
                {[-1, 1].map((s) => (
                  <Lightning
                    key={s}
                    pts={spine.map((p) => ({ x: p.x + s * gapIn4, y: p.y }))}
                    w={1.6}
                    glow={pal.c2}
                    mid={pal.c1}
                  />
                ))}
                {[0.3, 0.55, 0.75].map((f, i) => {
                  const p = spine[Math.floor(spine.length * f)];
                  const dx = (i % 2 === 0 ? -1 : 1) * (80 + random(`ff-${index}-${i}`) * 200);
                  return (
                    <Lightning
                      key={i}
                      pts={bolt(`ffk-${index}-${i}`, { x: p.x + (i % 2 === 0 ? -gapIn4 : gapIn4), y: p.y }, { x: p.x + dx + (i % 2 === 0 ? -gapIn4 : gapIn4), y: p.y + 160 }, 50, 4)}
                      w={0.6}
                      glow={pal.c2}
                      mid={pal.c1}
                    />
                  );
                })}
              </g>
            )}

            {/* 5 galick gun: violet twin beams collide, then sweep open */}
            {incType === 5 && (
              <g>
                {t < 0.45 &&
                  (() => {
                    const reach = easeOut(clamp01(t / 0.4)) * 540;
                    return [0, 1].map((s) => {
                      const x = s === 0 ? 0 : 1080 - reach;
                      return (
                        <g key={s}>
                          <rect x={x} y={960 - 90} width={reach} height={180} fill={VIOLET} opacity={0.4} />
                          <rect x={x} y={960 - 50} width={reach} height={100} fill="#B28CFF" opacity={0.85} />
                          <rect x={x} y={960 - 18} width={reach} height={36} fill={WHITE} />
                          {Array.from({ length: 6 }, (_, i) => (
                            <circle
                              key={i}
                              cx={(s === 0 ? reach : 1080 - reach) + (random(`gs-${s}-${i}-${frame}`) - 0.5) * 80}
                              cy={960 + (random(`gy-${s}-${i}-${frame}`) - 0.5) * 200}
                              r={4 + (i % 3) * 2}
                              fill={i % 2 === 0 ? WHITE : "#B28CFF"}
                            />
                          ))}
                        </g>
                      );
                    });
                  })()}
                {t >= 0.4 &&
                  (() => {
                    const u2 = easeOut(clamp01((t - 0.4) / 0.6));
                    const dy = (1 - u2) * 960;
                    return (
                      <g>
                        {[960 - dy, 960 + dy].map((y, i) => (
                          <g key={i}>
                            <line x1={0} x2={1080} y1={y} y2={y} stroke={VIOLET} strokeWidth={34} opacity={0.55} />
                            <line x1={0} x2={1080} y1={y} y2={y} stroke={WHITE} strokeWidth={6} />
                          </g>
                        ))}
                      </g>
                    );
                  })()}
              </g>
            )}

            {/* 6 broadsword: shaded 3D blade arc with sparks (+ slabs and depth sparks on lift) */}
            {incType === 6 && (
              <g opacity={bell + 0.15}>
                {!lift &&
                  (() => {
                    const D = -50 + e * 2000;
                    const layers = [
                      { c: "#1D2433", w: 170, o: 0.95 },
                      { c: "#9FB0C8", w: 100, o: 0.95 },
                      { c: "#DCE6F5", w: 36, o: 1 },
                    ];
                    return (
                      <g>
                        {layers.map((l, li) => {
                          const left: string[] = [];
                          const right: string[] = [];
                          for (let i = 0; i <= 24; i++) {
                            const k = i / 24;
                            const cxp = ribbonX(k, D, side);
                            const hw = (Math.pow(Math.sin(Math.PI * k), 1.1) * l.w) / 2;
                            const y = -40 + k * 2000;
                            left.push(`${(cxp - hw).toFixed(1)},${y.toFixed(1)}`);
                            right.unshift(`${(cxp + hw).toFixed(1)},${y.toFixed(1)}`);
                          }
                          return <polygon key={li} points={left.concat(right).join(" ")} fill={l.c} opacity={l.o} />;
                        })}
                        {Array.from({ length: 18 }, (_, i) => {
                          const k = random(`bk-${index}-${i}`);
                          const cxp = ribbonX(k, D, side);
                          const y = -40 + k * 2000;
                          const d = (frame + 1) * (14 + (i % 4) * 5);
                          return (
                            <line
                              key={i}
                              x1={cxp}
                              y1={y}
                              x2={cxp - side * d}
                              y2={y - d * 0.6}
                              stroke={i % 2 === 0 ? WHITE : pal.c1}
                              strokeWidth={4}
                              strokeLinecap="round"
                            />
                          );
                        })}
                      </g>
                    );
                  })()}
                {lift && (
                  <g>
                    {[0, 1].map((k) => (
                      <polygon
                        key={k}
                        points={
                          side > 0
                            ? `${40 + k * 60},0 ${200 + k * 60},0 ${140 + k * 60},1920 ${-20 + k * 60},1920`
                            : `${1040 - k * 60},0 ${880 - k * 60},0 ${940 - k * 60},1920 ${1100 - k * 60},1920`
                        }
                        fill="#000"
                        opacity={0.28 * (1 - t) * (1 - k * 0.4)}
                      />
                    ))}
                    {Array.from({ length: 22 }, (_, i) => {
                      const p = clamp01(t * 1.1 + random(`lp-${i}`) * 0.3);
                      const a = random(`la-${i}`) * Math.PI * 2;
                      const dist = 380 + p * p * 900;
                      return (
                        <circle
                          key={i}
                          cx={540 + Math.cos(a) * dist * 0.9}
                          cy={960 + Math.sin(a) * dist * 1.4}
                          r={2 + p * 12}
                          fill={i % 2 === 0 ? pal.c1 : WHITE}
                          opacity={Math.sin(p * Math.PI)}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            )}

            {/* 7 final hope slash: motes converge, a blade of light slices upward */}
            {incType === 7 && (
              <g>
                {t < 0.5 &&
                  Array.from({ length: 44 }, (_, i) => {
                    const a = random(`hm-${i}`) * Math.PI * 2;
                    const edgeR = 900 + random(`hr-${i}`) * 300;
                    const sx0 = 540 + Math.cos(a) * edgeR;
                    const sy0 = 960 + Math.sin(a) * edgeR * 1.3;
                    const p = easeIn(clamp01(t / 0.42));
                    return (
                      <circle
                        key={i}
                        cx={sx0 + (540 - sx0) * p}
                        cy={sy0 + (1760 - sy0) * p}
                        r={4 + (i % 3) * 2}
                        fill={i % 3 === 0 ? PALS[3].c2 : PALS[3].c1}
                        opacity={0.9}
                      />
                    );
                  })}
                {t >= 0.3 &&
                  (() => {
                    const top = (1 - easeOut(uB)) * 1920;
                    const bw = 55 + easeIn(clamp01((uB - 0.45) / 0.55)) * 485;
                    return (
                      <g>
                        <polygon points={`540,${top - 100} ${540 + bw + 30},${top} ${540 + bw + 30},1960 ${540 - bw - 30},1960 ${540 - bw - 30},${top}`} fill={PALS[3].c1} opacity={0.32} />
                        <polygon points={`540,${top - 90} ${540 + bw},${top} ${540 + bw},1960 ${540 - bw},1960 ${540 - bw},${top}`} fill={ICE} opacity={0.7} />
                        <line x1={540 - bw} y1={top} x2={540 - bw} y2={1920} stroke={PALS[3].c2} strokeWidth={8} />
                        <line x1={540 + bw} y1={top} x2={540 + bw} y2={1920} stroke={PALS[3].c2} strokeWidth={8} />
                      </g>
                    );
                  })()}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* one-frame energy pop (warm or ice-white, never a flat strobe) */}
      {popOn && (
        <AbsoluteFill
          style={{
            background: incType === 5 || incType === 7 ? ICE : HOT,
            mixBlendMode: "screen",
            opacity: 0.3 * (1 - (frame - popFrame) / 3),
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const FutureTrunksHopeSlash: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={PALS[0].base} overlap={OVERLAP_FRAMES} Scene={Scene} />
);