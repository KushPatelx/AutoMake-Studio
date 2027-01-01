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

// ============================================================================
// BLACK PANTHER: VIBRANIUM KING
// ACT 0 Civil War Hunter  -> cold obsidian + brushed titanium, disciplined
// ACT 1 Panther Habit 2.0 -> kinetic purple, Busan neon cyan/magenta on drops
// ACT 2 Ancestral Plane   -> royal violet aurora + Wakandan gold, crown halo
// Performance rules: no feTurbulence, no full-res blur, quarter-res backdrop,
// hero uses objectFit "contain" so the photo is never cropped.
// ============================================================================
const OBSIDIAN = "#040207";
const PURPLE = "#9B2CFF";
const ULTRA = "#5B14B8";
const CORE = "#F2E6FF";
const TITANIUM = "#CBD5E1";
const GOLD = "#F5C542";
const CYAN = "#38BDF8";
const MAGENTA = "#FF2A85";
const WHITE = "#FFFFFF";

const ACTS = [
  { main: TITANIUM, deep: "#141A28", core: WHITE, hot: "#7A2FD6", alt: CYAN },
  { main: PURPLE, deep: ULTRA, core: CORE, hot: ULTRA, alt: CYAN },
  { main: "#B26BFF", deep: "#2E0C66", core: "#FFF1CC", hot: GOLD, alt: GOLD },
];
type Palette = (typeof ACTS)[number];
const CLAW_PAL: Palette = {
  main: TITANIUM,
  deep: ULTRA,
  core: WHITE,
  hot: PURPLE,
  alt: CYAN,
};

const GRADES = [
  "contrast(1.2) saturate(0.7)",
  "contrast(1.24) saturate(1.18)",
  "contrast(1.18) saturate(1.08) sepia(0.08)",
];

const OVERLAP_FRAMES = 10;
const DROP_EVERY = 4; // every Nth beat is a drop, match to your track
const SURPRISE_EVERY = 5; // 3D royal card lift, only occasionally

// transition ids
// 0 nanite triangle suit-up | 1 vibranium kinetic blast | 2 triple claw carve
// 3 kimoyo bead EMP ripple  | 4 busan sonic whip        | 5 ancestral aurora veil
// 6 3D royal card lift (surprise shots only)
const ORDER = [0, 2, 1, 3, 4, 5];
const HIT_AT = [6, 4, 6, 5, 6, 6, 5];
const HIT_POW = [0.7, 1, 0.8, 0.7, 0.75, 0.5, 0.6];

const actAt = (i: number, total: number) => {
  if (total <= 1) return 2;
  const r = i / (total - 1);
  return r < 0.3 ? 0 : r < 0.7 ? 1 : 2;
};
const isSurprise = (i: number, total: number) =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;
// count only normal cuts so the surprise never swallows one of the 6
const typeAt = (i: number, total: number) => {
  if (isSurprise(i, total)) return 6;
  let k = 0;
  for (let j = 1; j < i; j++) if (!isSurprise(j, total)) k++;
  return ORDER[k % ORDER.length];
};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const n1 = (v: number) => v.toFixed(1);
const rad = (d: number) => (d * Math.PI) / 180;

type Pt = { x: number; y: number };

// works whether beatFrames is a period or a list of beat frames
const beatClock = (g: number, beats: unknown) => {
  if (Array.isArray(beats)) {
    const list = beats as number[];
    let i = -1;
    while (i + 1 < list.length && list[i + 1] <= g) i++;
    return {
      beatNo: Math.max(0, i),
      hitAge: Math.floor(i < 0 ? 999 : g - list[i]),
      toNext: i + 1 < list.length ? list[i + 1] - g : 999,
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

// layered glowing stroke
const Glow: React.FC<{ d: string; pal: Palette; w?: number; op?: number }> = ({
  d,
  pal,
  w = 1,
  op = 1,
}) => (
  <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={op}>
    <path d={d} stroke={pal.hot} strokeWidth={40 * w} opacity={0.28} />
    <path d={d} stroke={pal.main} strokeWidth={15 * w} opacity={0.8} />
    <path d={d} stroke={pal.core} strokeWidth={4.5 * w} />
  </g>
);

const circle = (x: number, y: number, r: number) =>
  `M${n1(x - r)} ${n1(y)} a${n1(r)} ${n1(r)} 0 1 0 ${n1(r * 2)} 0 a${n1(r)} ${n1(r)} 0 1 0 ${n1(-r * 2)} 0 Z`;

const line = (pts: Pt[]) =>
  `M${pts.map((p) => `${n1(p.x)} ${n1(p.y)}`).join(" L")}`;

// ----- T0: nanite triangles that cascade from the top and lock -----
const TRI_NX = 5;
const TRI_NY = 8;
const triGrid = (index: number, t: number) => {
  const cw = 1080 / TRI_NX;
  const ch = 1920 / TRI_NY;
  const out: string[] = [];
  for (let j = 0; j < TRI_NY; j++) {
    for (let i = 0; i < TRI_NX; i++) {
      const x0 = i * cw;
      const y0 = j * ch;
      const flip = (i + j) % 2 === 0;
      const tris = flip
        ? [
            [
              [x0, y0],
              [x0 + cw, y0],
              [x0, y0 + ch],
            ],
            [
              [x0 + cw, y0],
              [x0 + cw, y0 + ch],
              [x0, y0 + ch],
            ],
          ]
        : [
            [
              [x0, y0],
              [x0 + cw, y0],
              [x0 + cw, y0 + ch],
            ],
            [
              [x0, y0],
              [x0 + cw, y0 + ch],
              [x0, y0 + ch],
            ],
          ];
      tris.forEach((tri, k) => {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
        const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const delay =
          (j / TRI_NY) * 0.45 + random(`tg-${index}-${i}-${j}-${k}`) * 0.25;
        const s = easeOut(clamp01(t * 1.7 - delay)) * 1.04;
        const q = tri.map(
          (p) => `${n1(cx + (p[0] - cx) * s)} ${n1(cy + (p[1] - cy) * s)}`,
        );
        out.push(`M${q[0]} L${q[1]} L${q[2]} Z`);
      });
    }
  }
  return out.join(" ");
};

// ----- T1: ground-punch origin -----
const BX = 540;
const BY = 1440;

// ----- T2: three parallel claw slashes -----
const clawGeo = (t: number, side: number) => {
  const a = rad(side > 0 ? 58 : 122);
  const d = { x: Math.cos(a), y: Math.sin(a) };
  const n = { x: -Math.sin(a), y: Math.cos(a) };
  const L = 2600;
  const at = (o: number, s: number): Pt => ({
    x: 540 + n.x * o + d.x * s,
    y: 960 + n.y * o + d.y * s,
  });
  const bands = [-1, 0, 1].map((k, bi) => {
    const delay = (side > 0 ? bi : 2 - bi) * 0.14;
    const p = easeOut(clamp01((t * 1.5 - delay) / 0.7));
    const reach = easeOut(clamp01(t * 3 - delay * 2));
    const h = 8 + p * 760;
    const head = -L + 2 * L * reach;
    const o = k * 440;
    return { o, h, head, p, reach, k };
  });
  const clip = bands
    .map((b) => {
      const c = [
        at(b.o + b.h, -L),
        at(b.o + b.h, b.head),
        at(b.o - b.h, b.head),
        at(b.o - b.h, -L),
      ];
      return `M${c.map((q) => `${n1(q.x)} ${n1(q.y)}`).join(" L")} Z`;
    })
    .join(" ");
  return { clip, bands, at, d, n, L };
};

// ----- T3: kimoyo bead origins (rotates corner each cut) -----
const BEAD = [
  [110, 1700],
  [970, 220],
  [970, 1700],
  [110, 220],
];

// ----- T5: aurora veil edge (rises from the bottom like a horizon) -----
const veilEdge = (t: number, side: number, shift: number): Pt[] => {
  const y0 = 2100 - easeIO(t) * 2500;
  return Array.from({ length: 25 }, (_, i) => {
    const x = -20 + (i * 1120) / 24;
    return {
      x,
      y:
        y0 +
        side * 0.22 * (x - 540) +
        Math.sin(x * 0.011 + t * 7 + side) * 46 -
        shift,
    };
  });
};

const toPoly = (pts: Pt[]) => pts.map((p) => `${n1(p.x)},${n1(p.y)}`).join(" ");

// ============================================================================
// SCENE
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
  const isLast = index === total - 1;

  const act = actAt(index, total);
  const pal = ACTS[act];
  const accent = brand.color || PURPLE;
  const brandName = brand.name || "T'CHALLA";

  // ================================================
  // 01. VIBRANIUM CHARGE-RELEASE BEAT LOOP
  // ================================================
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7) : 0;
  // pre-drop tension: the last ~8 frames before every 4th beat
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;
  const absorb = isDrop ? 0 : kick;
  const charge = clamp01(kick * 0.5 + build * 0.9 + drop);

  // ================================================
  // 02. TRANSITION STATE
  // ================================================
  const surprise = isSurprise(index, total);
  const incType = isFirst ? -1 : typeAt(index, total);
  const nxtType = isLast ? -1 : typeAt(index + 1, total);
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const wipe = !isFirst && frame < OVERLAP_FRAMES && t < 0.999;
  const side = index % 2 === 0 ? 1 : -1;
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);

  const impactAge = isFirst ? -1 : frame - HIT_AT[incType];
  const impact =
    impactAge >= 0 && impactAge < 16
      ? Math.exp(-impactAge / 4) * HIT_POW[incType]
      : 0;

  // the OUTGOING image never moves, it only scales up, so no black gap can show
  let tx = 0;
  let ty = 0;
  let rx = 0;
  let ry = 0;
  let skx = 0;
  let sc = 1;
  let opacity = 1;
  let bright = 1;
  let clipPath: string | undefined;

  let triD = "";
  let claw: ReturnType<typeof clawGeo> | null = null;
  const bead = BEAD[index % 4];
  const blastR = easeOut(clamp01((t - 0.3) / 0.7)) * 1900;
  const empR = easeOut(clamp01((t - 0.12) / 0.88)) * 2200;
  const rest = 1 - easeOut(t);

  if (wipe) {
    sc = 1 + rest * 0.16;
    if (incType === 0) {
      triD = triGrid(index, t);
      clipPath = `path("${triD}")`;
    } else if (incType === 1) {
      if (t < 0.3) opacity = 0;
      else
        clipPath =
          blastR > 1 ? `path("${circle(BX, BY, blastR)}")` : "inset(100%)";
      sc = 1 + (1 - easeOut(clamp01((t - 0.3) / 0.7))) * 0.2;
    } else if (incType === 2) {
      claw = clawGeo(t, side);
      clipPath = `path("${claw.clip}")`;
      sc = 1 + rest * 0.1;
    } else if (incType === 3) {
      if (t < 0.12) opacity = 0;
      else
        clipPath =
          empR > 1
            ? `path("${circle(bead[0], bead[1], empR)}")`
            : "inset(100%)";
    } else if (incType === 4) {
      tx = rest * 1080 * side;
      skx = side * rest * 8;
      sc = 1;
    } else if (incType === 5) {
      const e0 = veilEdge(t, side, 0);
      clipPath = `polygon(${e0.map((p) => `${n1(p.x)}px ${n1(p.y)}px`).join(", ")}, 1100px 2300px, -20px 2300px)`;
      sc = 1 + rest * 0.1;
    } else if (incType === 6) {
      ry = rest * 82 * side;
      rx = rest * 10;
      tx = rest * 520 * side;
      opacity = clamp01(t * 2.2);
      sc = 1;
    }
  }
  if (exit > 0) {
    sc *= 1 + easeIn(exit) * (nxtType === 1 ? 0.14 : 0.07);
    bright *= nxtType === 1 ? 1 + exit * 0.3 : 1 - exit * 0.28;
  }

  // ================================================
  // 03. PREDATOR VELOCITY RAMP + CAMERA (resting scale <= 1: photo never cut)
  // ================================================
  const look = index % 5;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  // silent glide -> explosive pounce: fast in, slow float, fast out
  const drift = interpolate(u, [0, 0.22, 0.78, 1], [0, 0.45, 0.55, 1], CLAMP);
  const land = spring({
    frame,
    fps,
    config: { damping: 200, stiffness: 90, mass: 0.8 },
  });
  const settle = isFirst ? 0 : 1 - land;

  let cs = 0.93 + drift * 0.06;
  let cx = 0;
  let cy = 0;
  let cr = 0;
  if (isLast)
    cs = 0.88 + u * 0.1; // majestic slow push-in
  else if (look === 1) cs = 0.99 - drift * 0.06;
  else if (look === 2) {
    cs = 0.95;
    cx = (-28 + drift * 56) * side;
  } else if (look === 3) {
    cs = 0.95;
    cy = 36 - drift * 72;
  } else if (look === 4) {
    cs = 0.94;
    cr = (2.2 - drift * 4.4) * side;
  }

  // drop recoil: zero-latency cosine peak at hitAge 0, damped, one direction per beat
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const dirA = random(`bp-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`bp-px-${beatNo}`) * Math.PI * 2;
  const phY = random(`bp-py-${beatNo}`) * Math.PI * 2;
  const phR = random(`bp-pr-${beatNo}`) * Math.PI * 2;
  const thump = isDrop ? Math.cos(hitAge * 1.18) * Math.exp(-hitAge / 5.2) : 0;
  const thumpPow = 44;
  const vibDecay = isDrop ? Math.exp(-hitAge / 7) : 0;
  // decoupled 2D vibration: X, Y and rotation out of phase
  const vibX =
    (Math.cos(hitAge * 2.65) * 0.64 + Math.sin(hitAge * 4.35 + phX) * 0.36) *
    beatDir *
    22 *
    vibDecay;
  const vibY =
    (Math.cos(hitAge * 3.05 + 0.7) * 0.64 +
      Math.sin(hitAge * 4.9 + phY) * 0.36) *
    20 *
    vibDecay;
  const vibR =
    (Math.cos(hitAge * 2.4) * 0.66 + Math.sin(hitAge * 4.05 + phR) * 0.34) *
    1.9 *
    vibDecay *
    beatDir;
  const hitWave = impactAge >= 0 ? Math.cos(impactAge * 1.6) * impact * 22 : 0;

  const shakeX =
    Math.cos(dirA) * thump * thumpPow + vibX + hitWave * 0.5 * side;
  const shakeY =
    (Math.sin(dirA) * 0.5 + 0.7) * thump * thumpPow +
    vibY +
    hitWave +
    absorb * 9; // grounded inward recoil on normal beats
  const shakeR = thump * 2.2 * beatDir + vibR + hitWave * 0.03 * side;
  const skewPunch = isDrop
    ? Math.cos(hitAge * 2.4) * vibDecay * 1.6 * beatDir
    : 0;

  const punch = drop * 0.085 + impact * 0.04 - absorb * 0.012 - build * 0.035;

  const orbitY = surprise ? (-17 + easeIO(u) * 34) * side : 0;
  const orbitX = surprise ? 8 - drift * 16 : 0;
  const camX = cx + shakeX;
  const camY = cy + shakeY - settle * 46 + Math.sin(g * 0.06 + index) * 4;
  const camR = cr + shakeR + settle * 3 * side;
  const camScale = (surprise ? 0.86 + drift * 0.05 : cs) + punch;
  const move = `translate(${n1(camX)}px, ${n1(camY)}px) rotate(${camR.toFixed(2)}deg) skewX(${skewPunch.toFixed(2)}deg) scale(${camScale.toFixed(3)})`;
  const camTransform = surprise
    ? `perspective(1500px) rotateX(${n1(orbitX)}deg) rotateY(${n1(orbitY)}deg) ${move}`
    : move;

  // ================================================
  // 04. GRADE + RESTRAINED CHROMATIC SPLIT
  // ================================================
  const grade = `${GRADES[act]} brightness(${(
    1 +
    kick * 0.04 +
    drop * 0.1 +
    impact * 0.05 -
    build * 0.2
  ).toFixed(2)})`;
  const tint = (deg: number) =>
    `grayscale(1) sepia(1) saturate(6) hue-rotate(${deg}deg) brightness(0.75)`;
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
  const split = drop * 30 + impact * 16;
  const whip = wipe && incType === 4 ? rest : 0;

  // ================================================
  // 05. SIGNATURE FX: triangle lattice, veins, sparks, halo
  // ================================================
  const litTick = Math.floor(g / 5);
  const lattice = Array.from({ length: 11 * 2 * 2 }, (_, k) => {
    const rightSide = k >= 22;
    const kk = k % 22;
    const row = Math.floor(kk / 2);
    const c = kk % 2;
    const x = 22 + c * 58;
    const y = 120 + row * 172 + c * 86;
    const pts = rightSide
      ? `${1080 - x},${y - 44} ${1080 - x - 52},${y} ${1080 - x},${y + 44}`
      : `${x},${y - 44} ${x + 52},${y} ${x},${y + 44}`;
    const lit = (row * 3 + c * 5 + litTick) % 9 === 0;
    return { pts, lit };
  });
  const veins =
    act >= 1
      ? [0, 1].map((s) => {
          const base = s === 0 ? 118 : 962;
          const dir = s === 0 ? 1 : -1;
          return line(
            Array.from({ length: 25 }, (_, j) => ({
              x: base + dir * (j % 2 ? 26 : 0),
              y: j * 80,
            })),
          );
        })
      : [];

  // border-biased rising sparks / titanium shards / golden dust
  const sparks = Array.from({ length: 30 }, (_, i) => {
    const seed = i * 71 + index * 29;
    const left = i % 2 === 0;
    const speed = 4 + (i % 5) * 2 + drop * 8;
    const y = 2000 - ((g * speed + random(`sp-y-${seed}`) * 2100) % 2120);
    const x =
      (left
        ? 10 + random(`sp-x-${seed}`) * 190
        : 880 + random(`sp-x-${seed}`) * 190) +
      Math.sin(g * 0.05 + i * 1.4) * 26;
    const kind = i % 3 === 0 ? 1 : act === 2 && i % 3 === 1 ? 2 : 0; // 1 shard, 2 gold dust
    return { x, y, speed, kind, i };
  });

  // 3D Z-space embers rushing the lens (surprise shots only)
  const zEmbers = surprise
    ? Array.from({ length: 14 }, (_, i) => {
        const z =
          1 -
          ((random(`bz-${i}`) + g * (0.007 + random(`bzs-${i}`) * 0.007)) % 1);
        const persp = 1 / (0.22 + z);
        const a = random(`bza-${i}`) * Math.PI * 2 + g * 0.004;
        const r = (190 + random(`bzr-${i}`) * 260) * persp;
        return {
          x: 540 + Math.cos(a) * r - orbitY * persp * 5,
          y: 960 + Math.sin(a) * r * 1.2 + orbitX * persp * 5,
          s: (2 + random(`bzw-${i}`) * 2.4) * persp,
          op: Math.min(1, Math.sin((1 - z) * Math.PI) * 0.95),
          i,
        };
      })
    : [];

  // final shot: vibranium triangle halo + faint crown / tooth silhouette
  const haloIn = isLast ? easeOut(clamp01((frame - OVERLAP_FRAMES) / 22)) : 0;
  const halo =
    haloIn > 0
      ? Array.from({ length: 20 }, (_, i) => {
          const a = rad(i * 18 + g * 0.35);
          const R = 480;
          const tipR = R + 48;
          const hw = 0.05;
          const p = (r: number, aa: number) =>
            `${n1(540 + Math.cos(aa) * r)},${n1(880 + Math.sin(aa) * r)}`;
          return `${p(R, a - hw)} ${p(tipR, a)} ${p(R, a + hw)}`;
        })
      : [];
  const crown =
    haloIn > 0
      ? Array.from({ length: 9 }, (_, i) => {
          const k = i - 4;
          const a = rad(-90 + k * 15);
          const R = 585;
          const h = 130 - Math.abs(k) * 11;
          const hw = 0.052;
          const p = (r: number, aa: number) =>
            `${n1(540 + Math.cos(aa) * r)},${n1(980 + Math.sin(aa) * r)}`;
          return `${p(R, a - hw)} ${p(R + h, a)} ${p(R, a + hw)}`;
        })
      : [];

  // ================================================
  // 06. EDGE LIGHT
  // ================================================
  const flareCol = act === 0 ? CYAN : PURPLE;
  const flash = Math.min(
    0.3,
    (isDrop && hitAge < 3 ? 0.2 - hitAge * 0.065 : 0) +
      (!isFirst && incType === 1 && frame >= 3 && frame < 6
        ? 0.3 * (1 - (frame - 3) / 3)
        : 0) +
      (!isFirst && incType === 2 && frame === 1 ? 0.16 : 0),
  );

  const veilCols = [GOLD, MAGENTA, PURPLE, ULTRA];
  const veilScale = [0.7, 0.85, 1][act];

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        backgroundColor: isFirst ? OBSIDIAN : "transparent",
      }}
    >
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: `perspective(1800px) translate(${n1(tx)}px, ${n1(ty)}px) rotateX(${n1(rx)}deg) rotateY(${n1(ry)}deg) skewX(${n1(skx)}deg) scale(${sc.toFixed(3)})`,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
        }}
      >
        <AbsoluteFill style={{ backgroundColor: OBSIDIAN, overflow: "hidden" }}>
          {/* quarter-res blurred backdrop fills the edges for any aspect ratio */}
          <AbsoluteFill
            style={{
              transform: `translate(${n1(-camX * 0.3)}px, ${n1(-camY * 0.3)}px) scale(1.3)`,
            }}
          >
            <div
              style={{
                width: 270,
                height: 480,
                transform: "scale(4)",
                transformOrigin: "0 0",
              }}
            >
              {photo("blur(7px) brightness(0.4) saturate(1.2)", {
                objectFit: "cover",
              })}
            </div>
          </AbsoluteFill>

          {/* HERO + CAMERA RIG */}
          <AbsoluteFill
            style={{ transform: camTransform, transformOrigin: "50% 50%" }}
          >
            {surprise &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`depth-${k}`}
                  style={{
                    opacity: 0.52 - k * 0.13,
                    transform: `translate(${n1(-orbitY * k * 2.2)}px, ${n1(orbitX * k * 2.2)}px) scale(${1 + k * 0.012})`,
                  }}
                >
                  {photo("brightness(0.4) saturate(1.7)")}
                </AbsoluteFill>
              ))}

            {/* busan sonic afterimages trail the whip */}
            {whip > 0.04 &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={`ghost-${k}`}
                  style={{
                    mixBlendMode: "screen",
                    opacity: 0.32 / k,
                    transform: `translateX(${n1(side * k * 100 * whip)}px)`,
                  }}
                >
                  {photo(tint(k === 1 ? 235 : 150))}
                </AbsoluteFill>
              ))}

            {photo(grade)}

            {/* purple (left) / silver-cyan (right) edge split on drops */}
            {split > 8 && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.26, split * 0.0065),
                    transform: `translate(${n1(-split)}px, ${n1(split * 0.1)}px)`,
                  }}
                >
                  {photo(tint(235))}
                </AbsoluteFill>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.24, split * 0.006),
                    transform: `translate(${n1(split)}px, ${n1(-split * 0.1)}px)`,
                  }}
                >
                  {photo(tint(150))}
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* act colour on the edges only, face zone stays clear */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent 52%, ${pal.deep}99 82%, ${OBSIDIAN}EE 100%)`,
              opacity: 0.88 + drop * 0.12,
            }}
          />
          {act === 0 && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(170deg, ${TITANIUM}44 0%, transparent 38%, ${ULTRA}44 100%)`,
                mixBlendMode: "soft-light",
                opacity: 0.6,
              }}
            />
          )}
          {act === 2 && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(180deg, ${PURPLE}66 0%, ${MAGENTA}33 10%, transparent 24%, transparent 74%, ${GOLD}44 100%)`,
                mixBlendMode: "screen",
                opacity: 0.45 + kick * 0.15 + drop * 0.2,
              }}
            />
          )}

          {/* pre-drop tension: obsidian squeeze + flaring purple rim */}
          {build > 0.02 && (
            <AbsoluteFill
              style={{
                background:
                  "radial-gradient(ellipse at 50% 46%, transparent 38%, rgba(4,2,7,0.92) 100%)",
                opacity: build * 0.55,
              }}
            />
          )}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 50%, transparent 60%, ${PURPLE} 140%)`,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.7,
                0.08 + kick * 0.14 + build * 0.55 + drop * 0.35,
              ),
            }}
          />

          {/* busan neon rim accents on drops */}
          {act >= 1 && drop > 0.05 && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: 18 + drop * 26,
                  background: `linear-gradient(90deg, ${act === 1 ? CYAN : GOLD}, transparent)`,
                  opacity: drop * 0.7,
                  mixBlendMode: "screen",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  top: 0,
                  bottom: 0,
                  width: 18 + drop * 26,
                  background: `linear-gradient(270deg, ${MAGENTA}, transparent)`,
                  opacity: drop * 0.7,
                  mixBlendMode: "screen",
                }}
              />
            </>
          )}

          {/* SVG FX (screen blend, all border-biased) */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* wakandan triangle lattice on both edges, glows with charge */}
              <g strokeLinejoin="round">
                {lattice.map((l, i) => (
                  <polygon
                    key={`lat-${i}`}
                    points={l.pts}
                    fill={l.lit ? pal.main : "none"}
                    fillOpacity={l.lit ? 0.18 + charge * 0.3 : 0}
                    stroke={pal.main}
                    strokeWidth={2}
                    opacity={(act === 0 ? 0.14 : 0.2) + charge * 0.5}
                  />
                ))}
              </g>

              {/* vein textures (act 1 and 2) */}
              {veins.map((d, i) => (
                <path
                  key={`vein-${i}`}
                  d={d}
                  fill="none"
                  stroke={pal.main}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={0.14 + charge * 0.3}
                />
              ))}

              {/* act 0: brushed steel claw highlights in the corners */}
              {act === 0 &&
                [0, 1, 2].map((k) => (
                  <g key={`claw-${k}`} opacity={0.22 + kick * 0.3}>
                    <line
                      x1={860 + k * 46}
                      y1={60}
                      x2={1040 + k * 46}
                      y2={250}
                      stroke={TITANIUM}
                      strokeWidth={2.5}
                    />
                    <line
                      x1={220 - k * 46}
                      y1={1860}
                      x2={40 - k * 46}
                      y2={1670}
                      stroke={TITANIUM}
                      strokeWidth={2.5}
                    />
                  </g>
                ))}

              {/* sparks, titanium shards, golden ancestral dust */}
              {sparks.map((s) => {
                if (s.kind === 1) {
                  return (
                    <polygon
                      key={`sp-${s.i}`}
                      points="0,-9 4,0 0,9 -4,0"
                      transform={`translate(${n1(s.x)} ${n1(s.y)}) rotate(${n1(g * (3 + (s.i % 4)))})`}
                      fill={TITANIUM}
                      opacity={0.7}
                    />
                  );
                }
                if (s.kind === 2) {
                  return (
                    <circle
                      key={`sp-${s.i}`}
                      cx={s.x}
                      cy={s.y}
                      r={2 + (s.i % 3)}
                      fill={GOLD}
                      opacity={0.55 + 0.2 * Math.sin(g * 0.2 + s.i)}
                    />
                  );
                }
                return (
                  <line
                    key={`sp-${s.i}`}
                    x1={s.x}
                    y1={s.y}
                    x2={s.x}
                    y2={s.y + s.speed * 2.2}
                    stroke={s.i % 4 === 1 ? pal.core : pal.main}
                    strokeWidth={2 + (s.i % 3)}
                    strokeLinecap="round"
                    opacity={0.75}
                  />
                );
              })}

              {/* expanding purple-white shockwave ring on the drop */}
              {isDrop && hitAge < 14 && (
                <g fill="none" opacity={1 - hitAge / 14}>
                  <circle
                    cx={540}
                    cy={1100}
                    r={340 + easeOut(hitAge / 14) * 760}
                    stroke={PURPLE}
                    strokeWidth={30 * (1 - hitAge / 16)}
                    opacity={0.5}
                  />
                  <circle
                    cx={540}
                    cy={1100}
                    r={340 + easeOut(hitAge / 14) * 760}
                    stroke={WHITE}
                    strokeWidth={4}
                  />
                  <circle
                    cx={540}
                    cy={1100}
                    r={300 + easeOut(hitAge / 14) * 700}
                    stroke={act === 0 ? TITANIUM : pal.alt}
                    strokeWidth={3}
                    opacity={0.6}
                  />
                </g>
              )}

              {/* 3D z-space embers (surprise shots) */}
              {zEmbers.map((e) => (
                <g key={`ze-${e.i}`} opacity={e.op}>
                  <circle
                    cx={e.x}
                    cy={e.y}
                    r={e.s * 2.6}
                    fill={PURPLE}
                    opacity={0.25}
                  />
                  <circle
                    cx={e.x}
                    cy={e.y}
                    r={e.s}
                    fill={e.i % 3 === 0 ? WHITE : CORE}
                  />
                </g>
              ))}

              {/* finale: vibranium triangle halo and crown silhouette */}
              {haloIn > 0 && (
                <g
                  opacity={haloIn * (0.55 + kick * 0.25)}
                  strokeLinejoin="round"
                >
                  {halo.map((pts, i) => (
                    <polygon
                      key={`halo-${i}`}
                      points={pts}
                      fill="none"
                      stroke={i % 3 === 0 ? GOLD : PURPLE}
                      strokeWidth={3}
                    />
                  ))}
                  <circle
                    cx={540}
                    cy={880}
                    r={472}
                    fill="none"
                    stroke={PURPLE}
                    strokeWidth={14}
                    opacity={0.18}
                  />
                  <circle
                    cx={540}
                    cy={880}
                    r={472}
                    fill="none"
                    stroke={CORE}
                    strokeWidth={2}
                    opacity={0.6}
                  />
                  <circle
                    cx={540}
                    cy={880}
                    r={420}
                    fill="none"
                    stroke={GOLD}
                    strokeWidth={2}
                    strokeDasharray="4 24"
                    opacity={0.7}
                  />
                  {crown.map((pts, i) => (
                    <polygon
                      key={`crown-${i}`}
                      points={pts}
                      fill={GOLD}
                      fillOpacity={0.12}
                      stroke={GOLD}
                      strokeWidth={2.5}
                      strokeOpacity={0.5}
                    />
                  ))}
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* sleek anamorphic violet-white flare, kept low so the face stays clear */}
          {drop > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: -100,
                right: -100,
                top: 1500,
                height: 3 + drop * 7,
                background: `linear-gradient(90deg, transparent, ${flareCol}88 24%, ${CORE} 50%, ${flareCol}88 76%, transparent)`,
                mixBlendMode: "screen",
                opacity: drop * 0.85,
              }}
            />
          )}

          {flash > 0.01 && (
            <AbsoluteFill
              style={{
                background: CORE,
                mixBlendMode: "screen",
                opacity: flash,
              }}
            />
          )}
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ============================================
          TRANSITION LIGHT (outside the clip so it is never cut)
      ============================================ */}
      {wipe && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <defs>
              <radialGradient id={`bead-${index}`} cx="35%" cy="30%" r="75%">
                <stop offset="0%" stopColor="#6B5A9E" />
                <stop offset="55%" stopColor="#1B1430" />
                <stop offset="100%" stopColor="#07040F" />
              </radialGradient>
            </defs>

            {/* T0 nanite triangles: metal plating + glowing purple seams */}
            {incType === 0 && (
              <g
                opacity={interpolate(t, [0, 0.1, 0.85, 1], [0, 1, 1, 0], CLAMP)}
              >
                <path
                  d={triD}
                  fill={TITANIUM}
                  fillOpacity={0.2 * (1 - t)}
                  stroke={PURPLE}
                  strokeWidth={10}
                  strokeOpacity={0.35}
                  strokeLinejoin="round"
                />
                <path
                  d={triD}
                  fill="none"
                  stroke={CORE}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* T1 kinetic blast: inward charge, then concentric rings */}
            {incType === 1 && (
              <g>
                {t < 0.3 &&
                  (() => {
                    const c = clamp01(t / 0.3);
                    const rc = 520 * (1 - easeIn(c)) + 40;
                    return (
                      <g opacity={0.4 + c * 0.6}>
                        {Array.from({ length: 18 }, (_, i) => {
                          const a = (i / 18) * Math.PI * 2;
                          return (
                            <line
                              key={`in-${i}`}
                              x1={BX + Math.cos(a) * (rc + 260)}
                              y1={BY + Math.sin(a) * (rc + 260)}
                              x2={BX + Math.cos(a) * rc}
                              y2={BY + Math.sin(a) * rc}
                              stroke={i % 2 ? PURPLE : CORE}
                              strokeWidth={3 + (i % 3)}
                              strokeLinecap="round"
                            />
                          );
                        })}
                        <circle
                          cx={BX}
                          cy={BY}
                          r={rc}
                          fill="none"
                          stroke={PURPLE}
                          strokeWidth={22}
                          opacity={0.5}
                        />
                        <circle
                          cx={BX}
                          cy={BY}
                          r={rc}
                          fill="none"
                          stroke={WHITE}
                          strokeWidth={4}
                        />
                        <circle cx={BX} cy={BY} r={18 + c * 26} fill={CORE} />
                      </g>
                    );
                  })()}
                {t >= 0.3 && (
                  <g fill="none" opacity={1 - ((t - 0.3) / 0.7) * 0.8}>
                    <circle
                      cx={BX}
                      cy={BY}
                      r={blastR}
                      stroke={PURPLE}
                      strokeWidth={46}
                      opacity={0.5}
                    />
                    <circle
                      cx={BX}
                      cy={BY}
                      r={blastR}
                      stroke={WHITE}
                      strokeWidth={6}
                    />
                    <circle
                      cx={BX}
                      cy={BY}
                      r={blastR * 0.72}
                      stroke={TITANIUM}
                      strokeWidth={10}
                      opacity={0.7}
                    />
                    <circle
                      cx={BX}
                      cy={BY}
                      r={blastR * 0.46}
                      stroke={PURPLE}
                      strokeWidth={16}
                      opacity={0.5}
                    />
                  </g>
                )}
              </g>
            )}

            {/* T2 triple vibranium claw carve */}
            {incType === 2 && claw && (
              <g opacity={t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45}>
                {claw.bands.map((b, bi) =>
                  [-1, 1].map((sg) => {
                    const a0 = claw!.at(b.o + sg * b.h, -claw!.L);
                    const a1 = claw!.at(b.o + sg * b.h, b.head);
                    return (
                      <Glow
                        key={`ce-${bi}-${sg}`}
                        d={`M${n1(a0.x)} ${n1(a0.y)} L${n1(a1.x)} ${n1(a1.y)}`}
                        pal={CLAW_PAL}
                        w={0.5}
                      />
                    );
                  }),
                )}
                {claw.bands.flatMap((b, bi) =>
                  Array.from({ length: 9 }, (_, i) => {
                    const pos = b.head - random(`cs-${index}-${bi}-${i}`) * 900;
                    const off =
                      (random(`cso-${index}-${bi}-${i}`) - 0.5) *
                      2 *
                      (b.h * 0.9 + 30);
                    const q = claw!.at(b.o + off, pos);
                    return (
                      <circle
                        key={`cspark-${bi}-${i}`}
                        cx={q.x + t * 40}
                        cy={q.y + t * t * 140}
                        r={2 + (i % 3)}
                        fill={i % 2 ? PURPLE : CORE}
                        opacity={0.85}
                      />
                    );
                  }),
                )}
              </g>
            )}

            {/* T3 kimoyo bead EMP: dark metallic node, then concentric rings */}
            {incType === 3 && (
              <g>
                {t < 0.3 && (
                  <g>
                    <circle
                      cx={bead[0]}
                      cy={bead[1]}
                      r={34 + t * 60}
                      fill="none"
                      stroke={CYAN}
                      strokeWidth={4}
                      opacity={0.7}
                    />
                    <circle
                      cx={bead[0]}
                      cy={bead[1]}
                      r={30}
                      fill={`url(#bead-${index})`}
                      stroke={CYAN}
                      strokeWidth={2.5}
                    />
                  </g>
                )}
                {empR > 4 && (
                  <g fill="none" opacity={1 - t * 0.7}>
                    {[0, 1, 2, 3].map((k) => {
                      const r = empR - k * 120;
                      return r > 6 ? (
                        <g key={`emp-${k}`}>
                          <circle
                            cx={bead[0]}
                            cy={bead[1]}
                            r={r}
                            stroke={k % 2 ? CYAN : PURPLE}
                            strokeWidth={26 - k * 5}
                            opacity={0.3}
                          />
                          <circle
                            cx={bead[0]}
                            cy={bead[1]}
                            r={r}
                            stroke={k === 0 ? WHITE : CORE}
                            strokeWidth={k === 0 ? 5 : 2.5}
                            opacity={1 - k * 0.2}
                          />
                        </g>
                      ) : null;
                    })}
                  </g>
                )}
              </g>
            )}

            {/* T4 busan sonic whip: neon edge and shock lines */}
            {incType === 4 &&
              (() => {
                const edgeX = side > 0 ? tx : 1080 + tx;
                return (
                  <g opacity={1 - t}>
                    {Array.from({ length: 22 }, (_, i) => {
                      const y = random(`bw-${index}-${i}`) * 1920;
                      const len = 240 + random(`bwl-${index}-${i}`) * 560;
                      return (
                        <line
                          key={`bw-${i}`}
                          x1={edgeX}
                          y1={y}
                          x2={edgeX + side * len}
                          y2={y}
                          stroke={
                            i % 3 === 0 ? CYAN : i % 3 === 1 ? PURPLE : MAGENTA
                          }
                          strokeWidth={2 + (i % 3) * 1.5}
                          strokeLinecap="round"
                          opacity={0.75}
                        />
                      );
                    })}
                    <Glow
                      d={`M${n1(edgeX)} -20 L${n1(edgeX)} 1940`}
                      pal={{ ...CLAW_PAL, hot: CYAN, main: PURPLE }}
                      w={0.8}
                    />
                  </g>
                );
              })()}

            {/* T5 ancestral aurora veil: curtain glowing above the rising horizon */}
            {incType === 5 && (
              <g
                opacity={interpolate(t, [0, 0.1, 0.8, 1], [0, 1, 1, 0], CLAMP)}
              >
                {veilCols.map((col, k) => (
                  <polygon
                    key={`vb-${k}`}
                    points={`${toPoly(veilEdge(t, side, (k + 1) * 85))} ${toPoly([...veilEdge(t, side, k * 85)].reverse())}`}
                    fill={col}
                    opacity={(0.5 - k * 0.1) * veilScale}
                  />
                ))}
                {Array.from({ length: 22 }, (_, i) => {
                  const x = random(`vx-${index}-${i}`) * 1080;
                  const y0 =
                    2100 -
                    easeIO(t) * 2500 +
                    side * 0.22 * (x - 540) +
                    Math.sin(x * 0.011 + t * 7 + side) * 46;
                  const len = 80 + random(`vl-${index}-${i}`) * 260;
                  return (
                    <line
                      key={`vs-${i}`}
                      x1={x}
                      y1={y0}
                      x2={x}
                      y2={y0 - len}
                      stroke={veilCols[i % 4]}
                      strokeWidth={2 + (i % 3)}
                      strokeLinecap="round"
                      opacity={0.5 * veilScale}
                    />
                  );
                })}
                <Glow d={line(veilEdge(t, side, 0))} pal={pal} w={0.9} />
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* ============================================
          SAFE ZONE: BRAND + PROGRESS (hidden once next cut takes over)
      ============================================ */}
      {frame < duration || isLast ? (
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
              gap: 14,
              padding: "10px 26px 10px 18px",
              backgroundColor: "rgba(4, 2, 7, 0.88)",
              borderLeft: `6px solid ${accent}`,
              borderRight: `3px solid ${TITANIUM}`,
              clipPath:
                "polygon(0 0, 95% 0, 100% 34%, 100% 100%, 5% 100%, 0 66%)",
              transform: `translateX(${n1(-settle * 50)}px) scale(${(1 + drop * 0.04).toFixed(3)})`,
              transformOrigin: "left center",
            }}
          >
            {/* silver V-claw inside a vibranium triangle, panther teeth below */}
            <svg width="46" height="42" viewBox="0 0 46 42">
              <path
                d="M23 2 L44 38 L2 38 Z"
                fill="none"
                stroke={TITANIUM}
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
              <path
                d="M11 14 L23 31 L35 14"
                fill="none"
                stroke={accent}
                strokeWidth={3.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M13 35 L16 29 L19 35 Z M20.5 35 L23 28 L25.5 35 Z M27 35 L30 29 L33 35 Z"
                fill={CORE}
              />
            </svg>
            <span
              style={{
                fontFamily,
                fontWeight: 800,
                fontSize: 28,
                letterSpacing: 4,
                color: WHITE,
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
      ) : null}
    </AbsoluteFill>
  );
};

export const BlackPantherVibraniumKing: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={OBSIDIAN} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
