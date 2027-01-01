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
import { loadFont as loadSerif } from "@remotion/google-fonts/Cinzel";
import { loadFont as loadSans } from "@remotion/google-fonts/Montserrat";

const { fontFamily: asgardFont } = loadSerif("normal", {
  weights: ["600", "900"],
  subsets: ["latin"],
});

const { fontFamily: cleanSansFont } = loadSans("normal", {
  weights: ["800"],
  subsets: ["latin"],
});

const STORM_ABYSS = "#02050B";
const PLASMA_WHITE = "#F5FBFF";
const ELECTRIC_CYAN = "#38E8FF";
const THUNDER_BLUE = "#0077FF";
const DEEP_STORM_BLUE = "#0B2447";
const ASGARD_GOLD = "#E6B655";

// one knob for animation speed (1 = old pace, higher = faster). Beat sync is unaffected.
const SPEED = 1.3;
// transitions are authored on a 14-frame timeline, then played at SPEED
const WIPE_LEN = 14;
// incoming shot is revealed ON TOP of the outgoing one for this many frames
const OVERLAP_FRAMES = Math.round((WIPE_LEN - 1) / SPEED) + 1;

// cut 1 = crack, 2 = bifrost, 3 = cleave, 4 = sky strike, then repeat
const SLAM = 0;
const CRACK = 1;
const BIFROST = 2;
const CLEAVE = 3;

const NORDIC_RUNES = [
  "M -3,-18 L -3,18 M -3,-8 L 10,0 L -3,8",
  "M -8,-18 L 8,-2 L -8,2 L 8,18",
  "M 0,-18 L 0,18 M -11,-6 L 0,-18 L 11,-6",
  "M -6,-18 L -6,18 M -6,-14 L 10,-4 M -6,-2 L 10,8",
  "M -7,-18 L -7,18 M -7,-18 L 8,-8 L -7,0 L 9,18",
  "M 0,-18 L 0,18 M -11,-14 L 0,-2 L 11,-14",
  "M -10,18 L 10,-4 L 0,-18 L -10,-4 L 10,18",
];

// spectrum across the width of the Bifrost, left to right
const SPECTRUM = [
  "#8B5CF6",
  "#3B6BFF",
  "#22D3EE",
  "#34E39A",
  "#FDE047",
  "#FB923C",
  "#F43F8E",
];

type Pt = { x: number; y: number };

// fractal lightning (midpoint displacement)
const genBolt = (
  seed: string,
  a: Pt,
  b: Pt,
  rough: number,
  iters: number,
): Pt[] => {
  let pts: Pt[] = [a, b];
  let disp = rough;
  for (let it = 0; it < iters; it++) {
    const next: Pt[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const off = (random(`${seed}-${it}-${i}`) - 0.5) * 2 * disp;
      next.push(
        {
          x: (p.x + q.x) / 2 + (-dy / len) * off,
          y: (p.y + q.y) / 2 + (dx / len) * off,
        },
        q,
      );
    }
    pts = next;
    disp *= 0.54;
  }
  return pts;
};

const toD = (pts: Pt[]) =>
  pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

// forks that peel off the main channel, thinner than the trunk
const genForks = (seed: string, main: Pt[], count: number, reach: number) =>
  Array.from({ length: count }, (_, i) => {
    const at = Math.floor(
      (0.08 + random(`${seed}-at${i}`) * 0.78) * (main.length - 2),
    );
    const p = main[at];
    const q = main[at + 1];
    const base = Math.atan2(q.y - p.y, q.x - p.x);
    const side = random(`${seed}-sd${i}`) > 0.5 ? 1 : -1;
    const ang = base + side * (0.45 + random(`${seed}-an${i}`) * 0.65);
    const len = reach * (0.35 + random(`${seed}-ln${i}`) * 0.65);
    const end = { x: p.x + Math.cos(ang) * len, y: p.y + Math.sin(ang) * len };
    return genBolt(`${seed}-f${i}`, p, end, len * 0.18, 4);
  });

// one lightning bolt: soft bloom + hot channel + white core + forks
const Bolt: React.FC<{
  seed: string;
  a: Pt;
  b: Pt;
  width?: number;
  forks?: number;
  rough?: number;
  reach?: number;
  opacity?: number;
  grow?: number;
}> = ({
  seed,
  a,
  b,
  width = 7,
  forks = 5,
  rough = 120,
  reach = 360,
  opacity = 1,
  grow = 1,
}) => {
  if (opacity <= 0.01 || grow <= 0.01) return null;
  const full = genBolt(seed, a, b, rough, 6);
  const main = full.slice(0, Math.max(2, Math.ceil(full.length * grow)));
  const branches = genForks(seed, main, forks, reach * grow);
  const d = toD(main);
  const bd = branches.map(toD).join(" ");
  return (
    <g
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
    >
      <g style={{ filter: "blur(16px)" }}>
        <path
          d={d}
          stroke={THUNDER_BLUE}
          strokeWidth={width * 7}
          opacity={0.75}
        />
        <path
          d={bd}
          stroke={THUNDER_BLUE}
          strokeWidth={width * 2.6}
          opacity={0.6}
        />
      </g>
      <path
        d={d}
        stroke={ELECTRIC_CYAN}
        strokeWidth={width * 2.1}
        opacity={0.75}
      />
      <path
        d={bd}
        stroke={ELECTRIC_CYAN}
        strokeWidth={width * 0.8}
        opacity={0.8}
      />
      <path d={d} stroke={PLASMA_WHITE} strokeWidth={width} />
      <path d={bd} stroke={PLASMA_WHITE} strokeWidth={width * 0.3} />
    </g>
  );
};

// full-height Bifrost: spectrum body, flowing filaments, streak texture, white core
const Bifrost: React.FC<{
  g: number;
  half: number;
  power: number;
  headY: number;
  uid: string;
  core: number;
}> = ({ g, half, power, headY, uid, core }) => {
  if (power <= 0.01) return null;
  const sway = Math.sin(g * 0.11) * 8;
  const edge =
    "linear-gradient(90deg, transparent 0%, #000 22%, #000 78%, transparent 100%)";
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        mixBlendMode: "screen",
        opacity: Math.min(1, power),
        clipPath: `inset(0px 0px ${Math.max(0, 1920 - headY).toFixed(0)}px 0px)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: -40,
          height: 2000,
          left: 540 - half + sway,
          width: half * 2,
          overflow: "hidden",
          WebkitMaskImage: edge,
          maskImage: edge,
        }}
      >
        <AbsoluteFill
          style={{
            background: `linear-gradient(90deg, ${SPECTRUM.join(", ")})`,
            opacity: 0.74,
          }}
        />

        {/* stretched noise = energy flowing inside the beam */}
        <svg
          width="270"
          height="480"
          style={{
            position: "absolute",
            left: 0,
            top: -((g * 74) % 720),
            transformOrigin: "0 0",
            transform: `scale(${(half * 2) / 270}, 6)`,
            mixBlendMode: "overlay",
          }}
        >
          <filter
            id={uid}
            x="0"
            y="0"
            width="270"
            height="480"
            filterUnits="userSpaceOnUse"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.085 0.006"
              numOctaves="3"
              seed="11"
            />
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  3.0 0 0 0 -1.35"
            />
          </filter>
          <rect width="270" height="480" filter={`url(#${uid})`} />
        </svg>

        {/* fast light filaments */}
        {Array.from({ length: 64 }, (_, i) => {
          const fx = random(`bf-x-${i}`);
          const len = 260 + random(`bf-l-${i}`) * 760;
          const speed = 70 + random(`bf-s-${i}`) * 130;
          const y = ((g * speed + random(`bf-y-${i}`) * 3200) % 3200) - 1000;
          const w = 2 + random(`bf-w-${i}`) * 9;
          const col =
            i % 5 === 0
              ? PLASMA_WHITE
              : SPECTRUM[Math.floor(fx * SPECTRUM.length)];
          return (
            <div
              key={`fil-${i}`}
              style={{
                position: "absolute",
                left: `${fx * 100}%`,
                top: y,
                width: w,
                height: len,
                borderRadius: w,
                background: `linear-gradient(180deg, transparent, ${col} 55%, ${PLASMA_WHITE} 88%, transparent)`,
                opacity: 0.3 + random(`bf-o-${i}-${Math.floor(g / 2)}`) * 0.45,
              }}
            />
          );
        })}

        {/* white-hot spine */}
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${50 - core * 50}%`,
            width: `${core * 100}%`,
            background: `linear-gradient(90deg, transparent, ${PLASMA_WHITE} 50%, transparent)`,
          }}
        />
      </div>

      {/* wide soft bloom around the column */}
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 540 - half * 1.7 + sway,
          width: half * 3.4,
          background: `linear-gradient(90deg, transparent, ${ELECTRIC_CYAN}40 35%, ${PLASMA_WHITE}1c 50%, ${ASGARD_GOLD}40 65%, transparent)`,
        }}
      />

      {/* crackling rims */}
      <svg width="1080" height="1920" style={{ position: "absolute" }}>
        {[-1, 1].map((sd) => {
          const x = 540 + sd * half * 0.78 + sway;
          const d = toD(
            genBolt(
              `rim-${sd}-${Math.floor(g / 2)}`,
              { x, y: -40 },
              { x, y: 1960 },
              34,
              6,
            ),
          );
          return (
            <g key={`rim-${sd}`} fill="none" strokeLinejoin="round">
              <path
                d={d}
                stroke={sd < 0 ? "#8B5CF6" : "#FB923C"}
                strokeWidth={14}
                opacity={0.35}
              />
              <path
                d={d}
                stroke={PLASMA_WHITE}
                strokeWidth={2.5}
                opacity={0.8}
              />
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

const Scene: React.FC<EditSceneProps> = ({
  src,
  seg,
  index,
  total,
  totalFrames,
  bpm,
  beatFrames,
  brand,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const g = seg.start + frame;
  const tf = frame * SPEED; // transition clock
  const step = Math.round(tf);
  const mg = g * SPEED; // ambient motion clock
  const duration = Math.max(3, seg.duration);
  const accent = brand.color || ELECTRIC_CYAN;
  const brandName = brand.name || "THOR // ASGARD";

  // ---------------- beat sync ----------------
  const pulse = beatPulseAt(g, beatFrames, 1);
  const thunder = Math.pow(beatPulseAt(g, beatFrames, 2.3), 1.4);
  const flashPeak = Math.pow(beatPulseAt(g, beatFrames, 3.8), 1.55);

  // ---------------- transition clock ----------------
  const mode = index % 4;
  const nextMode = (index + 1) % 4;
  const isFirst = index === 0;
  const isBifrost = mode === BIFROST;
  const dir = Math.floor(index / 2) % 2 === 0 ? 1 : -1;

  const wiping = !isFirst && frame < OVERLAP_FRAMES;
  const T = isFirst ? 1 : interpolate(tf, [0, WIPE_LEN - 1], [0, 1], CLAMP);
  const exit = interpolate(
    frame,
    [duration, duration + OVERLAP_FRAMES],
    [0, 1],
    CLAMP,
  );
  const exitFrame = frame - duration;

  const flick = Math.floor(tf / 2);
  const seed = `t-${index}`;

  // frame (inside the transition) where the hit lands
  const hitFrame =
    mode === SLAM ? 3 : mode === CRACK ? 3 : mode === CLEAVE ? 3 : 4;
  const sinceHit = tf - hitFrame;
  const impact = !isFirst && sinceHit >= 0 ? Math.exp(-sinceHit / 4.5) : 0;

  // ---------------- incoming reveal shapes ----------------
  let clipPath: string | undefined;

  // CRACK: jagged fissure that tears open from the centre
  const crackOpen = interpolate(
    tf,
    [3, 6, WIPE_LEN - 1],
    [0.03, 0.2, 1],
    CLAMP,
  );
  const crackSpine = genBolt(
    `${seed}-spine`,
    { x: 540, y: -60 },
    { x: 540, y: 1980 },
    190,
    6,
  );
  const crackSide = (sd: number) =>
    crackSpine.map((p, i) => ({
      x:
        p.x +
        sd * crackOpen * 780 +
        sd * random(`${seed}-j${sd}-${i}`) * 46 * (1 - crackOpen),
      y: p.y,
    }));
  const crackL = crackSide(-1);
  const crackR = crackSide(1);

  // CLEAVE: diagonal cut, new shot opens perpendicular to it
  const cutA = { x: -160, y: dir > 0 ? 1500 : 420 };
  const cutB = { x: 1240, y: dir > 0 ? 420 : 1500 };
  const cutSpine = genBolt(`${seed}-cleave`, cutA, cutB, 90, 5);
  const cutOpen = interpolate(tf, [3, 6, WIPE_LEN - 1], [8, 220, 1900], CLAMP);
  const cutUp = cutSpine.map((p) => ({ x: p.x, y: p.y - cutOpen }));
  const cutDown = cutSpine.map((p) => ({ x: p.x, y: p.y + cutOpen }));

  // SLAM: shockwave circle from the strike point
  const strike = { x: 540, y: 1240 };
  const slamR = interpolate(tf, [3, WIPE_LEN - 1], [0, 1], CLAMP);
  const slamRadius = (1 - Math.pow(1 - slamR, 2.4)) * 1560;

  // BIFROST: beam drops, widens, shot materialises inside it
  const bfReveal = interpolate(T, [0.28, 0.6], [0, 560], CLAMP);

  const polyPx = (a: Pt[], b: Pt[]) =>
    `polygon(${a
      .concat([...b].reverse())
      .map((p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`)
      .join(", ")})`;

  if (wiping) {
    if (mode === CRACK) {
      clipPath = tf < 3 ? "inset(100%)" : polyPx(crackL, crackR);
    } else if (mode === CLEAVE) {
      clipPath = tf < 3 ? "inset(100%)" : polyPx(cutUp, cutDown);
    } else if (mode === SLAM) {
      clipPath = `circle(${slamRadius.toFixed(0)}px at ${strike.x}px ${strike.y}px)`;
    } else if (T < 0.28) {
      clipPath = "inset(100%)";
    } else if (T < 0.6) {
      clipPath = `inset(0px ${(540 - bfReveal).toFixed(0)}px)`;
    }
  }

  // ---------------- camera ----------------
  const land = spring({
    frame: tf,
    fps,
    config: { damping: 15, stiffness: 190, mass: 0.6 },
  });
  const enter = isFirst ? 0 : Math.max(0, 1 - land);
  const drift = interpolate(
    frame,
    [0, duration + OVERLAP_FRAMES],
    [0, 1],
    CLAMP,
  );
  const exitEase = Math.pow(exit, 2.2);

  const shake = thunder * 24 + impact * 52 + (exit > 0 ? exit * 18 : 0);
  const nf = Math.floor(g / 2);
  const camX = (random(`sx-${nf}`) - 0.5) * shake * 1.6;
  const camY =
    (random(`sy-${nf}`) - 0.5) * shake * 1.6 +
    (mode === SLAM ? impact * 46 : 0) -
    (nextMode === BIFROST ? exitEase * 120 : 0);
  const camRot =
    (random(`sr-${nf}`) - 0.5) * (impact * 4 + thunder * 1.6) +
    Math.sin(g * 0.06) * 0.7 +
    (mode === CLEAVE ? enter * -9 * dir : 0);
  const rotY =
    (mode === CLEAVE ? enter * 38 * dir : 0) -
    (nextMode === CLEAVE ? exitEase * 30 * dir : 0);
  const scale =
    1.18 +
    drift * 0.1 +
    enter * (isBifrost ? 0.1 : 0.28) +
    exitEase * 0.16 +
    thunder * 0.09 +
    impact * 0.08;
  const stretchY = 1 + (nextMode === BIFROST ? exitEase * 0.12 : 0);

  // ---------------- grade ----------------
  const wash =
    isBifrost && !isFirst ? interpolate(T, [0.3, 1], [1, 0], CLAMP) : 0;
  const grade = `contrast(${1.28 + thunder * 0.3 + impact * 0.25}) saturate(${
    1.08 + pulse * 0.2
  }) brightness(${0.98 + flashPeak * 0.18 + impact * 0.18 + wash * 0.28 + (nextMode === BIFROST ? exitEase * 0.5 : 0)})`;
  const negative =
    (!isFirst && mode === CRACK && step === 4) ||
    (nextMode === CRACK && exitFrame === 2);

  const split = impact * 30 + thunder * 18 + exitEase * 14;

  // ---------------- Bifrost envelope ----------------
  const restPower = 0.2 + thunder * 0.35;
  const restHalf = 330 + thunder * 150;
  const bfHalf = wiping
    ? interpolate(
        T,
        [0, 0.18, 0.28, 0.55, 0.72, 1],
        [18, 34, 80, 760, 690, restHalf],
        CLAMP,
      )
    : restHalf;
  const bfPower = wiping
    ? interpolate(T, [0, 0.08, 0.68, 1], [0.9, 1, 0.74, restPower], CLAMP)
    : restPower * (1 - exit);
  const bfHead = wiping ? interpolate(T, [0, 0.2], [120, 1960], CLAMP) : 1960;
  const bfCore = wiping
    ? interpolate(T, [0, 0.3, 0.65, 1], [0.7, 0.4, 0.14, 0.08], CLAMP)
    : 0.1;

  // ---------------- strike visibility ----------------
  const strikeFlicker = [
    0.35, 0.55, 0.8, 1, 0.45, 1, 0.9, 0.4, 0.75, 0.5, 0.25, 0.3, 0.12, 0,
  ];
  const boltOp = wiping ? (strikeFlicker[step] ?? 0) : 0;
  const leader = interpolate(tf, [0, 3], [0.15, 1], CLAMP);

  const flashSeq: Record<number, number[]> = {
    [SLAM]: [0, 0, 0.15, 0.95, 0.2, 0.55, 0.28, 0.12],
    [CRACK]: [0, 0.12, 0, 0.95, 0.25, 0.1, 0, 0.45, 0.2],
    [BIFROST]: [0.1, 0.05, 0.05, 0.2, 0.45, 0.2, 0.08],
    [CLEAVE]: [0, 0.2, 0, 0.9, 0.4, 0.15, 0.35, 0.12],
  };
  const flash = isFirst ? 0 : (flashSeq[mode][step] ?? 0);

  // ---------------- debris & sparks ----------------
  const debrisOrigin = mode === SLAM ? strike : { x: 540, y: 960 };
  const debris =
    !isFirst && sinceHit >= 0 && sinceHit < 20
      ? Array.from({ length: 40 }, (_, i) => {
          const k = `${seed}-db-${i}`;
          const ang = random(`${k}-a`) * Math.PI * 2;
          const spd = 18 + random(`${k}-s`) * 48;
          const at = (t: number) => {
            const d = spd * 7 * (1 - Math.exp(-t / 7));
            return {
              x: debrisOrigin.x + Math.cos(ang) * d,
              y: debrisOrigin.y + Math.sin(ang) * d + 0.9 * t * t,
            };
          };
          return {
            p: at(sinceHit),
            q: at(Math.max(0, sinceHit - 1.6)),
            op: Math.max(0, 1 - sinceHit / (11 + random(`${k}-l`) * 9)),
            w: 2 + random(`${k}-w`) * 5,
            col:
              i % 3 === 0
                ? PLASMA_WHITE
                : i % 3 === 1
                  ? ELECTRIC_CYAN
                  : ASGARD_GOLD,
          };
        })
      : [];

  const sparks = Array.from({ length: 36 }, (_, i) => {
    const k = i * 89 + index * 41;
    const left = i % 2 === 0;
    const speed = 11 + (i % 6) * 5.5 + thunder * 16;
    return {
      x:
        (left ? 8 : 875) +
        random(`sp-x-${k}`) * 195 +
        Math.sin(mg * 0.07 + i) * 30,
      y: 2020 - ((mg * speed + random(`sp-y-${k}`) * 2080) % 2140),
      len: 12 + (i % 4) * 6 + thunder * 14,
      rot: -68 + (random(`sp-r-${k}`) - 0.5) * 46,
      col:
        i % 3 === 0
          ? PLASMA_WHITE
          : isBifrost
            ? SPECTRUM[i % 7]
            : ELECTRIC_CYAN,
    };
  });

  const runes = Array.from({ length: 14 }, (_, i) => {
    const k = i * 107 + index * 47;
    const speed = 3.8 + (i % 4) * 1.6 + thunder * 4;
    return {
      x:
        (i % 2 === 0 ? 36 : 895) +
        random(`rn-x-${k}`) * 145 +
        Math.sin(mg * 0.026 + i) * 24,
      y: 2000 - ((mg * speed + random(`rn-y-${k}`) * 2040) % 2120),
      s: 0.82 + (i % 3) * 0.28 + thunder * 0.16,
      d: NORDIC_RUNES[(i + index) % NORDIC_RUNES.length],
      col: isBifrost && i % 2 === 0 ? ASGARD_GOLD : ELECTRIC_CYAN,
    };
  });

  // side strikes on heavy beats during the hold (kept off the subject)
  const ambient = !isBifrost && !wiping && thunder > 0.34;
  const ambientOp = Math.min(0.95, thunder * 1.25);

  const heroImg = (filter: string) => (
    <Img
      src={src}
      style={{ width: "100%", height: "100%", objectFit: "cover", filter }}
    />
  );

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {/* ============ SHOT (everything inside is clipped by the transition) ============ */}
      <AbsoluteFill
        style={{ backgroundColor: STORM_ABYSS, overflow: "hidden", clipPath }}
      >
        <AbsoluteFill
          style={{ transform: `scale(${scale * 1.2})`, opacity: 0.4 }}
        >
          {heroImg(
            "sepia(0.5) hue-rotate(175deg) saturate(2.5) contrast(1.6) brightness(0.35) blur(6px)",
          )}
        </AbsoluteFill>

        <AbsoluteFill
          style={{
            transform: `perspective(1250px) translate3d(${camX}px, ${camY}px, 0) rotateY(${rotY}deg) rotateZ(${camRot}deg) scale(${scale}, ${scale * stretchY})`,
          }}
        >
          <AbsoluteFill style={{ filter: negative ? "invert(1)" : undefined }}>
            {heroImg(grade)}
          </AbsoluteFill>
          <AbsoluteFill
            style={{
              mixBlendMode: "overlay",
              opacity: 0.42 + thunder * 0.2 - wash * 0.3,
            }}
          >
            {heroImg("grayscale(1) contrast(2.3) brightness(0.92)")}
          </AbsoluteFill>
          {split > 3 &&
            [-1, 1].map((sd) => (
              <AbsoluteFill
                key={`echo-${sd}`}
                style={{
                  mixBlendMode: "screen",
                  opacity: Math.min(0.4, split * 0.012),
                  transform: `translate3d(${sd * split}px, 0, 0) scale(${1 + split * 0.0015})`,
                }}
              >
                {heroImg(
                  `sepia(1) hue-rotate(${sd < 0 ? 165 : 215}deg) saturate(5) contrast(1.4)`,
                )}
              </AbsoluteFill>
            ))}
        </AbsoluteFill>

        {/* storm grade: sky glow + light spill from the Bifrost */}
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 4%, ${ELECTRIC_CYAN}55 0%, ${THUNDER_BLUE}30 40%, transparent 72%)`,
            mixBlendMode: "screen",
            opacity: 0.45 + thunder * 0.5,
          }}
        />
        {isBifrost && (
          <AbsoluteFill
            style={{
              background: `linear-gradient(90deg, #8B5CF6, #22D3EE 30%, #FFFFFF 50%, #FDE047 70%, #F43F8E)`,
              mixBlendMode: "soft-light",
              opacity: 0.2 + bfPower * 0.4,
            }}
          />
        )}
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse at 50% 48%, transparent 40%, rgba(2,5,11,0.55) 76%, rgba(1,3,7,0.94) 100%)",
          }}
        />

        {/* storm rain */}
        {(mode === SLAM || mode === CRACK) && (
          <AbsoluteFill style={{ mixBlendMode: "screen" }}>
            {Array.from({ length: 34 }, (_, i) => {
              const k = i * 73 + index * 29;
              const travel =
                (mg * (46 + (i % 4) * 14) + random(`rr-y-${k}`) * 2050) % 2180;
              return (
                <div
                  key={`rain-${i}`}
                  style={{
                    position: "absolute",
                    left: random(`rr-x-${k}`) * 1300 - 40 - travel * 0.18,
                    top: travel - 160,
                    width: 1.5 + (i % 3) * 0.6,
                    height: 70 + (i % 4) * 36,
                    background: `linear-gradient(180deg, transparent, ${ELECTRIC_CYAN}88, ${PLASMA_WHITE})`,
                    transform: "rotate(10deg)",
                    opacity: 0.2 + thunder * 0.25,
                  }}
                />
              );
            })}
          </AbsoluteFill>
        )}

        {/* HUD */}
        <AbsoluteFill
          style={{
            top: SAFE.top,
            bottom: SAFE.bottom,
            left: SAFE.left,
            right: SAFE.right,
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
              padding: "10px 24px",
              backgroundColor: "rgba(2, 5, 11, 0.9)",
              borderLeft: `5px solid ${ELECTRIC_CYAN}`,
              borderRight: `2px solid ${ASGARD_GOLD}`,
              transform: `scale(${1 + thunder * 0.045})`,
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24">
              <polygon
                points="14,1 4,14 11,14 9,23 20,9 13,9"
                fill={PLASMA_WHITE}
                stroke={ELECTRIC_CYAN}
              />
            </svg>
            <span
              style={{
                fontFamily: cleanSansFont,
                color: PLASMA_WHITE,
                fontSize: 23,
                fontWeight: 800,
                letterSpacing: 2.5,
                lineHeight: 1,
              }}
            >
              {brandName}
            </span>
          </div>
          <div
            style={{
              position: "absolute",
              bottom: 26,
              left: 16,
              padding: "8px 18px",
              backgroundColor: "rgba(2, 5, 11, 0.86)",
              borderLeft: `4px solid ${isBifrost ? ASGARD_GOLD : ELECTRIC_CYAN}`,
              fontFamily: asgardFont,
              color: PLASMA_WHITE,
              letterSpacing: 3,
            }}
          >
            <div
              style={{
                fontSize: 21,
                fontWeight: 900,
                color: isBifrost ? ASGARD_GOLD : ELECTRIC_CYAN,
              }}
            >
              {`CUT ${String(index + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}`}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              {`TC ${(g / fps).toFixed(2)}S // ${bpm} BPM`}
            </div>
          </div>
          <div style={{ position: "absolute", bottom: 6, left: 16, right: 16 }}>
            <ProgressBar
              progress={(g / Math.max(1, totalFrames)) * 100}
              accent={accent}
              height={5}
            />
          </div>
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ============ BIFROST (outside the clip, runs through the whole frame) ============ */}
      {isBifrost && !isFirst && (
        <Bifrost
          g={mg}
          half={bfHalf}
          power={bfPower}
          headY={bfHead}
          core={bfCore}
          uid={`bfn-${index}`}
        />
      )}

      {/* the old shot gets charged by the sky just before the Bifrost lands */}
      {nextMode === BIFROST && exit > 0 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: exitEase,
            background: `radial-gradient(ellipse at 50% 0%, ${PLASMA_WHITE} 0%, ${ELECTRIC_CYAN}88 22%, transparent 55%)`,
          }}
        />
      )}

      {/* ============ LIGHTNING, TRANSITION FX, RUNES ============ */}
      <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
        <svg width="1080" height="1920" viewBox="0 0 1080 1920">
          {/* CRACK: stepped leader, return stroke, burning torn edges, arcs across the gap */}
          {wiping && mode === CRACK && (
            <g>
              <Bolt
                seed={`${seed}-main-${flick}`}
                a={{ x: 540, y: -60 }}
                b={{ x: 540, y: 1980 }}
                width={tf < 3 ? 4 : 13}
                forks={9}
                rough={190}
                reach={520}
                grow={leader}
                opacity={tf < 8 ? boltOp : 0}
              />
              {tf >= 3 &&
                [crackL, crackR].map((edge, i) => (
                  <g
                    key={`edge-${i}`}
                    fill="none"
                    strokeLinejoin="round"
                    opacity={1 - Math.pow(T, 4)}
                  >
                    <path
                      d={toD(edge)}
                      stroke={THUNDER_BLUE}
                      strokeWidth={60}
                      opacity={0.5}
                      style={{ filter: "blur(18px)" }}
                    />
                    <path
                      d={toD(edge)}
                      stroke={ELECTRIC_CYAN}
                      strokeWidth={15}
                    />
                    <path d={toD(edge)} stroke={PLASMA_WHITE} strokeWidth={5} />
                  </g>
                ))}
              {tf >= 4 &&
                tf <= 10 &&
                [0, 1, 2, 3].map((i) => {
                  const at = Math.floor(
                    (0.14 + i * 0.23) * (crackL.length - 1),
                  );
                  return (
                    <Bolt
                      key={`bridge-${i}`}
                      seed={`${seed}-br-${i}-${flick}`}
                      a={crackL[at]}
                      b={crackR[at]}
                      width={3.5}
                      forks={2}
                      rough={110}
                      reach={160}
                      opacity={boltOp * 0.85}
                    />
                  );
                })}
            </g>
          )}

          {/* SLAM: triple sky strike, ground fissures, double shockwave */}
          {wiping && mode === SLAM && (
            <g>
              {[-1, 0, 1].map((sd) => (
                <Bolt
                  key={`sky-${sd}`}
                  seed={`${seed}-sky-${sd}-${flick}`}
                  a={{ x: 540 + sd * 430, y: -80 }}
                  b={strike}
                  width={sd === 0 ? 15 : 7}
                  forks={sd === 0 ? 8 : 4}
                  rough={sd === 0 ? 150 : 120}
                  reach={420}
                  grow={leader}
                  opacity={tf < 10 ? boltOp * (sd === 0 ? 1 : 0.75) : 0}
                />
              ))}
              {sinceHit >= 0 &&
                Array.from({ length: 9 }, (_, i) => {
                  const ang =
                    (i / 9) * Math.PI * 2 + random(`${seed}-ga-${i}`) * 0.5;
                  const len = 380 + random(`${seed}-gl-${i}`) * 520;
                  return (
                    <Bolt
                      key={`ground-${i}`}
                      seed={`${seed}-gr-${i}-${flick}`}
                      a={strike}
                      b={{
                        x: strike.x + Math.cos(ang) * len,
                        y: strike.y + Math.sin(ang) * len * 0.55,
                      }}
                      width={4}
                      forks={2}
                      rough={70}
                      reach={180}
                      grow={Math.min(1, (sinceHit + 1) / 3)}
                      opacity={impact}
                    />
                  );
                })}
              {sinceHit >= 0 && (
                <g fill="none" opacity={1 - slamR}>
                  <circle
                    cx={strike.x}
                    cy={strike.y}
                    r={slamRadius}
                    stroke={THUNDER_BLUE}
                    strokeWidth={90}
                    opacity={0.5}
                  />
                  <circle
                    cx={strike.x}
                    cy={strike.y}
                    r={slamRadius}
                    stroke={PLASMA_WHITE}
                    strokeWidth={14}
                  />
                  <circle
                    cx={strike.x}
                    cy={strike.y}
                    r={slamRadius * 0.72}
                    stroke={ELECTRIC_CYAN}
                    strokeWidth={7}
                  />
                </g>
              )}
            </g>
          )}

          {/* CLEAVE: thunder slash, then both lips of the cut fly apart */}
          {wiping && mode === CLEAVE && (
            <g>
              <Bolt
                seed={`${seed}-slash-${flick}`}
                a={dir > 0 ? cutA : cutB}
                b={dir > 0 ? cutB : cutA}
                width={tf < 3 ? 6 : 15}
                forks={9}
                rough={110}
                reach={460}
                grow={leader}
                opacity={tf < 8 ? boltOp : 0}
              />
              {tf >= 3 &&
                [cutUp, cutDown].map((edge, i) => (
                  <g key={`lip-${i}`} opacity={1 - Math.pow(T, 3)}>
                    <Bolt
                      seed={`${seed}-lip-${i}-${flick}`}
                      a={edge[0]}
                      b={edge[edge.length - 1]}
                      width={5}
                      forks={5}
                      rough={80}
                      reach={260}
                    />
                  </g>
                ))}
            </g>
          )}

          {/* BIFROST impact: ground flare, shock rings and spinning rune circle */}
          {isBifrost && !isFirst && T >= 0.18 && (
            <g
              transform="translate(540, 1670) scale(1, 0.24)"
              opacity={wiping ? 1 : (0.35 + thunder * 0.5) * (1 - exit)}
            >
              <circle
                r={430}
                fill={PLASMA_WHITE}
                opacity={wiping ? 0.45 * (1 - T) : 0.06}
                style={{ filter: "blur(60px)" }}
              />
              <g transform={`rotate(${mg * 2.4})`} fill="none">
                <circle
                  r={430}
                  stroke={ASGARD_GOLD}
                  strokeWidth={14}
                  strokeDasharray="95 45"
                />
                <circle
                  r={350}
                  stroke={ELECTRIC_CYAN}
                  strokeWidth={9}
                  strokeDasharray="60 35"
                />
                <circle r={260} stroke={PLASMA_WHITE} strokeWidth={6} />
                {Array.from({ length: 12 }, (_, i) => (
                  <path
                    key={`ring-rune-${i}`}
                    d={NORDIC_RUNES[i % NORDIC_RUNES.length]}
                    transform={`rotate(${i * 30}) translate(0, -305) scale(1.5)`}
                    stroke={ASGARD_GOLD}
                    strokeWidth={3.5}
                  />
                ))}
              </g>
              {wiping &&
                [0, 1, 2].map((i) => {
                  const p = Math.min(
                    1,
                    Math.max(0, (T - 0.2 - i * 0.14) / 0.55),
                  );
                  return p > 0 && p < 1 ? (
                    <circle
                      key={`bring-${i}`}
                      r={120 + p * 900}
                      fill="none"
                      stroke={SPECTRUM[i * 2 + 1]}
                      strokeWidth={34 * (1 - p)}
                      opacity={1 - p}
                    />
                  ) : null;
                })}
            </g>
          )}

          {/* ambient side strikes on beats */}
          {ambient &&
            [0, 1].map((i) => {
              const x = (i === 0) === dir > 0 ? 90 : 990;
              return (
                <Bolt
                  key={`amb-${i}`}
                  seed={`amb-${index}-${i}-${nf}`}
                  a={{ x, y: i === 0 ? -40 : 780 }}
                  b={{
                    x: x + (x < 540 ? 130 : -130),
                    y: i === 0 ? 1080 : 1960,
                  }}
                  width={5}
                  forks={4}
                  rough={90}
                  reach={240}
                  opacity={ambientOp}
                />
              );
            })}

          {/* old shot crackles right before a thunder transition */}
          {exit > 0.05 &&
            nextMode !== BIFROST &&
            [0, 1, 2].map((i) => {
              const y = 300 + random(`pre-${index}-${i}-${nf}`) * 1300;
              const x = i % 2 === 0 ? -30 : 1110;
              return (
                <Bolt
                  key={`pre-${i}`}
                  seed={`preb-${index}-${i}-${nf}`}
                  a={{ x, y }}
                  b={{
                    x: 540 + (x < 540 ? -180 : 180),
                    y: y + (random(`prey-${i}-${nf}`) - 0.5) * 500,
                  }}
                  width={3.5}
                  forks={3}
                  rough={90}
                  reach={200}
                  opacity={exit}
                />
              );
            })}

          {debris.map((d, i) => (
            <line
              key={`db-${i}`}
              x1={d.q.x}
              y1={d.q.y}
              x2={d.p.x}
              y2={d.p.y}
              stroke={d.col}
              strokeWidth={d.w}
              strokeLinecap="round"
              opacity={d.op}
            />
          ))}

          <g opacity={(0.45 + thunder * 0.45) * (1 - exit)}>
            {runes.map((r, i) => (
              <g
                key={`rune-${i}`}
                transform={`translate(${r.x}, ${r.y}) scale(${r.s})`}
                fill="none"
              >
                <path
                  d={r.d}
                  stroke={THUNDER_BLUE}
                  strokeWidth={8}
                  opacity={0.45}
                />
                <path d={r.d} stroke={r.col} strokeWidth={2.8} />
              </g>
            ))}
          </g>

          <g opacity={(0.6 + thunder * 0.4) * (1 - exit)}>
            {sparks.map((s, i) => (
              <line
                key={`spark-${i}`}
                x1={s.x}
                y1={s.y}
                x2={s.x + Math.cos((s.rot * Math.PI) / 180) * s.len}
                y2={s.y + Math.sin((s.rot * Math.PI) / 180) * s.len}
                stroke={s.col}
                strokeWidth={3}
                strokeLinecap="round"
              />
            ))}
          </g>
        </svg>
      </AbsoluteFill>

      {/* ============ FLASH + ANAMORPHIC STREAK ============ */}
      {flash > 0 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: flash,
            background: `radial-gradient(circle at 50% ${mode === SLAM ? 64 : 50}%, ${PLASMA_WHITE} 0%, ${
              isBifrost ? ASGARD_GOLD : ELECTRIC_CYAN
            }cc 40%, ${THUNDER_BLUE}55 100%)`,
          }}
        />
      )}
      {(impact > 0.1 || flashPeak > 0.2) && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: (mode === SLAM && wiping ? strike.y : 960) - 6,
            height: 4 + impact * 16 + flashPeak * 8,
            background: `linear-gradient(90deg, transparent, ${THUNDER_BLUE} 20%, ${PLASMA_WHITE} 50%, ${THUNDER_BLUE} 80%, transparent)`,
            mixBlendMode: "screen",
            opacity: Math.min(0.9, impact + flashPeak * 0.6) * (1 - exit),
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const ThorBifrostThunder: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg="#02050B" overlap={OVERLAP_FRAMES} Scene={Scene} />
);
