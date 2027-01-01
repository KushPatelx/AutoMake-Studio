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
import { loadFont } from "@remotion/google-fonts/Bangers";

const { fontFamily } = loadFont("normal", {
  weights: ["400"],
  subsets: ["latin"],
});

// ============================================================================
// GOHAN: BEAST AWAKENING
// The edit tells his arc: ACT 0 hidden potential -> ACT 1 SSJ2 rage -> ACT 2 Beast
// ============================================================================
const VOID = "#05040C";
const WHITE = "#FFFFFF";

const ACTS = [
  { main: "#3FA9FF", deep: "#12306B", core: "#E4F6FF", spark: "#FFFFFF" }, // potential
  { main: "#FFC81E", deep: "#B45300", core: "#FFF6C4", spark: "#4FD8FF" }, // SSJ2
  { main: "#B14CFF", deep: "#3A0A6B", core: "#F4ECFF", spark: "#FF2D55" }, // Beast
];
type Palette = (typeof ACTS)[number];

const OVERLAP_FRAMES = 10;
const DROP_EVERY = 4; // every Nth beat is a drop, match to your track
const SURPRISE_EVERY = 5; // 3D orbit shot, only occasionally
const DRILL_EVERY = 8; // occasional Special Beam Cannon on the flank (in beats)
const DRILL_LIFE = 22;

// transition ids
// 0 SSJ2 spark rip   | 1 Masenko          | 2 father-son kamehameha | 3 awakening eyes
// 4 rage shatter     | 5 beam cannon      | 6 zanzoken dash         | 7 meteor slam
// 8 3D flip (surprise shots) | 9 ascension (only when the act changes)
const ORDER = [1, 0, 7, 3, 2, 6, 5, 4];
// frame inside the transition where the new image "hits", and how hard
const HIT_AT = [2, 4, 5, 3, 6, 4, 6, 5, 6, 4];
const HIT_POW = [0.8, 0.9, 1, 0.65, 0.85, 0.85, 0.55, 1.25, 0.6, 1.35];

const actAt = (i: number, total: number) => {
  if (total <= 1) return 2;
  const r = i / (total - 1);
  return r < 0.3 ? 0 : r < 0.68 ? 1 : 2;
};
const isAscend = (i: number, total: number) =>
  i > 0 && actAt(i, total) !== actAt(i - 1, total);
const isSurprise = (i: number, total: number) =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3 && !isAscend(i, total);
// count only the normal cuts, so special cuts never swallow one of the 8
const typeAt = (i: number, total: number) => {
  if (isAscend(i, total)) return 9;
  if (isSurprise(i, total)) return 8;
  let k = 0;
  for (let j = 1; j < i; j++) {
    if (!isAscend(j, total) && !isSurprise(j, total)) k++;
  }
  return ORDER[k % ORDER.length];
};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const n1 = (v: number) => v.toFixed(1);

type Pt = { x: number; y: number };

const bolt = (seed: string, a: Pt, b: Pt, rough: number, iters = 4): Pt[] => {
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
const str = (pts: Pt[]) => pts.map((p) => `${n1(p.x)},${n1(p.y)}`).join(" ");

// works whether beatFrames is a period or a list of beat frames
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

// layered glowing stroke used for lightning, beams and transition edges
const Glow: React.FC<{ d: string; pal: Palette; w?: number; op?: number }> = ({
  d,
  pal,
  w = 1,
  op = 1,
}) => (
  <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={op}>
    <path d={d} stroke={pal.deep} strokeWidth={44 * w} opacity={0.4} />
    <path d={d} stroke={pal.main} strokeWidth={18 * w} opacity={0.85} />
    <path d={d} stroke={WHITE} strokeWidth={5 * w} />
  </g>
);
const line = (pts: Pt[]) =>
  `M${pts.map((p) => `${n1(p.x)} ${n1(p.y)}`).join(" L")}`;

// ----- real 3D rock: an octahedron rotated, depth sorted and shaded -----
const OCT_V = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0.8, 0],
  [0, -0.8, 0],
  [0, 0, 0.9],
  [0, 0, -0.9],
];
const OCT_F = [
  [0, 2, 4],
  [2, 1, 4],
  [1, 3, 4],
  [3, 0, 4],
  [2, 0, 5],
  [1, 2, 5],
  [3, 1, 5],
  [0, 3, 5],
];
const Rock3D: React.FC<{
  x: number;
  y: number;
  r: number;
  ax: number;
  ay: number;
  rim: string;
  op?: number;
}> = ({ x, y, r, ax, ay, rim, op = 1 }) => {
  const v = OCT_V.map(([px, py, pz]) => {
    const y1 = py * Math.cos(ax) - pz * Math.sin(ax);
    const z1 = py * Math.sin(ax) + pz * Math.cos(ax);
    return [
      px * Math.cos(ay) + z1 * Math.sin(ay),
      y1,
      -px * Math.sin(ay) + z1 * Math.cos(ay),
    ];
  });
  const faces = OCT_F.map((f) => ({
    pts: f
      .map((i) => `${n1(x + v[i][0] * r)},${n1(y + v[i][1] * r)}`)
      .join(" "),
    z: (v[f[0]][2] + v[f[1]][2] + v[f[2]][2]) / 3,
    light: (v[f[0]][1] + v[f[1]][1] + v[f[2]][1]) / 3,
  })).sort((a, b) => a.z - b.z);
  return (
    <g opacity={op}>
      {faces.map((f, i) => {
        const l = Math.round(34 - f.light * 52 + f.z * 18);
        return (
          <polygon
            key={i}
            points={f.pts}
            fill={`rgb(${l + 8},${l + 4},${l + 14})`}
            stroke={rim}
            strokeWidth={1.4}
            strokeOpacity={0.55}
          />
        );
      })}
    </g>
  );
};

// ----- Special Beam Cannon: drill spiral shooting up one flank -----
const Drill: React.FC<{ age: number; side: number; pal: Palette }> = ({
  age,
  side,
  pal,
}) => {
  const head = easeOut(clamp01(age / (DRILL_LIFE * 0.65)));
  const fade = 1 - clamp01((age - DRILL_LIFE * 0.65) / (DRILL_LIFE * 0.35));
  const cx = side > 0 ? 150 : 930;
  const top = 1960 - head * 2100;
  const helix = (phase: number) =>
    line(
      Array.from({ length: 46 }, (_, i) => {
        const y = 1960 - (i / 45) * (1960 - top);
        const a = y * 0.028 + age * 0.9 + phase;
        return { x: cx + Math.sin(a) * 70, y };
      }),
    );
  return (
    <g opacity={fade}>
      <Glow d={`M${cx} 1960 L${cx} ${n1(top)}`} pal={pal} w={1.1} />
      <Glow d={helix(0)} pal={pal} w={0.45} />
      <Glow d={helix(Math.PI)} pal={pal} w={0.45} />
      <circle cx={cx} cy={top} r={54} fill={pal.main} opacity={0.45} />
      <circle cx={cx} cy={top} r={22} fill={WHITE} />
    </g>
  );
};

// path() instead of circle(): circle() left black square corners in Chromium test frames
const circlePath = (x: number, y: number, r: number) =>
  `path("M${n1(x - r)} ${y} a${n1(r)} ${n1(r)} 0 1 0 ${n1(r * 2)} 0 a${n1(r)} ${n1(r)} 0 1 0 ${n1(-r * 2)} 0 Z")`;

// ----- clip shape of the INCOMING image for each transition -----
const revealClip = (type: number, t: number, index: number, side: number) => {
  if (type === 0) {
    const spine = bolt(
      `rip-${index}`,
      { x: -60, y: 1040 },
      { x: 1140, y: 880 },
      150,
      5,
    );
    const h = easeIO(t) * 1300;
    const top = spine.map((p) => `${n1(p.x)} ${n1(p.y - h)}`);
    const bot = [...spine].reverse().map((p) => `${n1(p.x)} ${n1(p.y + h)}`);
    return `path("M${top.concat(bot).join(" L")} Z")`;
  }
  if (type === 1) {
    const reach = easeOut(clamp01(t / 0.45)) * 2000;
    const hw = 34 + easeIn(clamp01((t - 0.35) / 0.65)) * 720;
    return `path("M${n1(540 - hw)} -20 L${n1(540 + hw)} -20 L${n1(540 + hw)} ${n1(reach)} Q540 ${n1(reach + Math.min(hw, 220))} ${n1(540 - hw)} ${n1(reach)} Z")`;
  }
  if (type === 2) {
    const reach = easeOut(clamp01(t / 0.5)) * 570;
    const h = 46 + easeIn(clamp01((t - 0.45) / 0.55)) * 1000;
    const y0 = n1(960 - h);
    const hh = n1(h * 2);
    return `path("M-10 ${y0} h${n1(reach + 10)} v${hh} h${n1(-reach - 10)} Z M${n1(1080 - reach)} ${y0} h${n1(reach + 10)} v${hh} h${n1(-reach - 10)} Z")`;
  }
  if (type === 3) {
    const h = 36 + easeIn(t) * 4500;
    return `path("M-200 960 Q540 ${n1(960 - h)} 1280 960 Q540 ${n1(960 + h)} -200 960 Z")`;
  }
  if (type === 4) {
    const n = 14;
    const d = Array.from({ length: n }, (_, k) => {
      const s = easeOut(clamp01(t * 1.65 - random(`sh-${index}-${k}`) * 0.65));
      const a0 = (k / n) * Math.PI * 2;
      const a1 = ((k + 1) / n) * Math.PI * 2 + 0.012;
      const R = s * 1300;
      return `M540 960 L${n1(540 + Math.cos(a0) * R)} ${n1(960 + Math.sin(a0) * R)} L${n1(540 + Math.cos(a1) * R)} ${n1(960 + Math.sin(a1) * R)} Z`;
    }).join(" ");
    return `path("${d}")`;
  }
  if (type === 5) {
    return circlePath(
      540 + side * 60,
      900,
      easeIn(clamp01((t - 0.28) / 0.72)) * 1220,
    );
  }
  if (type === 9) {
    return circlePath(540, 1100, easeOut(clamp01((t - 0.4) / 0.6)) * 1420);
  }
  return undefined;
};

// ----- unclipped light drawn on top of each transition -----
const TransitionFx: React.FC<{
  type: number;
  t: number;
  index: number;
  side: number;
  pal: Palette;
}> = ({ type, t, index, side, pal }) => {
  const bell = Math.sin(t * Math.PI);
  const tick = Math.floor(t * 5);
  if (type === 0) {
    const spine = bolt(
      `rip-${index}`,
      { x: -60, y: 1040 },
      { x: 1140, y: 880 },
      150,
      5,
    );
    const h = easeIO(t) * 1300;
    return (
      <g>
        {[-1, 1].map((s) => (
          <Glow
            key={s}
            d={line(spine.map((p) => ({ x: p.x, y: p.y + s * h })))}
            pal={pal}
            w={1.3}
          />
        ))}
      </g>
    );
  }
  if (type === 1) {
    const reach = easeOut(clamp01(t / 0.45)) * 2000;
    const hw = 34 + easeIn(clamp01((t - 0.35) / 0.65)) * 720;
    const gold = ACTS[1];
    return (
      <g opacity={1 - easeIn(t)}>
        <rect
          x={540 - hw * 0.35}
          y={-20}
          width={hw * 0.7}
          height={reach}
          fill={gold.core}
          opacity={0.65 * (1 - t)}
        />
        {[-1, 1].map((s) => (
          <Glow
            key={s}
            d={`M${540 + s * hw} -20 L${540 + s * hw} ${reach}`}
            pal={gold}
            w={1.2}
          />
        ))}
        <circle
          cx={540}
          cy={reach}
          r={90 + hw * 0.2}
          fill={gold.main}
          opacity={0.5}
        />
        <circle cx={540} cy={reach} r={44 + hw * 0.08} fill={WHITE} />
      </g>
    );
  }
  if (type === 2) {
    const reach = easeOut(clamp01(t / 0.5)) * 570;
    const h = 46 + easeIn(clamp01((t - 0.45) / 0.55)) * 1000;
    const burst = clamp01((t - 0.45) / 0.55);
    return (
      <g opacity={1 - easeIn(t)}>
        {[
          { x: -20, head: reach, p: ACTS[0] },
          { x: 1100, head: 1080 - reach, p: ACTS[1] },
        ].map((b, i) => (
          <g key={i}>
            <Glow
              d={`M${b.x} 960 L${b.head} 960`}
              pal={b.p}
              w={2.4 * (1 - burst * 0.7)}
            />
            <circle cx={b.head} cy={960} r={80} fill={b.p.main} opacity={0.6} />
            <circle cx={b.head} cy={960} r={36} fill={WHITE} />
          </g>
        ))}
        {burst > 0 && (
          <g>
            <Glow d={`M0 ${960 - h} L1080 ${960 - h}`} pal={ACTS[0]} />
            <Glow d={`M0 ${960 + h} L1080 ${960 + h}`} pal={ACTS[1]} />
            <circle
              cx={540}
              cy={960}
              r={burst * 760}
              fill="none"
              stroke={WHITE}
              strokeWidth={16 * (1 - burst)}
            />
          </g>
        )}
      </g>
    );
  }
  if (type === 3) {
    const h = 36 + easeIn(t) * 4500;
    const eye = ACTS[2];
    const red = { ...eye, main: eye.spark, deep: "#6B0018" };
    return (
      <g opacity={1 - easeIn(t)}>
        <Glow d={`M-200 960 Q540 ${960 - h} 1280 960`} pal={red} />
        <Glow d={`M-200 960 Q540 ${960 + h} 1280 960`} pal={red} />
        <rect
          x={0}
          y={956}
          width={1080}
          height={8}
          fill={WHITE}
          opacity={1 - clamp01(t * 2.5)}
        />
      </g>
    );
  }
  if (type === 4) {
    return (
      <g opacity={bell}>
        {Array.from({ length: 14 }, (_, k) => {
          const a = (k / 14) * Math.PI * 2;
          const r = easeOut(t) * 1400;
          return (
            <Glow
              key={k}
              d={line(
                bolt(
                  `crk-${index}-${k}`,
                  { x: 540, y: 960 },
                  { x: 540 + Math.cos(a) * r, y: 960 + Math.sin(a) * r },
                  46,
                  3,
                ),
              )}
              pal={pal}
              w={0.35}
            />
          );
        })}
      </g>
    );
  }
  if (type === 5) {
    const beam = ACTS[2];
    const cx = 540 + side * 60;
    const reach = easeOut(clamp01(t / 0.32));
    const R = easeIn(clamp01((t - 0.28) / 0.72)) * 1220;
    const helix = (phase: number) =>
      line(
        Array.from({ length: 40 }, (_, i) => {
          const k = (i / 39) * reach;
          const y = 1960 - k * 1060;
          const x0 =
            (side > 0 ? -60 : 1140) + (cx - (side > 0 ? -60 : 1140)) * k;
          return {
            x: x0 + Math.sin(k * 26 + t * 18 + phase) * 80 * (1 - k * 0.6),
            y,
          };
        }),
      );
    return (
      <g opacity={1 - easeIn(t)}>
        <Glow d={helix(0)} pal={beam} w={0.8} />
        <Glow d={helix(Math.PI)} pal={{ ...beam, main: "#FFC81E" }} w={0.8} />
        <circle
          cx={cx}
          cy={900}
          r={R + 20}
          fill="none"
          stroke={beam.main}
          strokeWidth={38}
          opacity={0.6}
        />
        <circle
          cx={cx}
          cy={900}
          r={R + 20}
          fill="none"
          stroke={WHITE}
          strokeWidth={6}
        />
      </g>
    );
  }
  if (type === 6) {
    return (
      <g opacity={1 - t}>
        {Array.from({ length: 22 }, (_, i) => {
          const y = random(`zy-${index}-${i}`) * 1920;
          const x = random(`zx-${index}-${i}`) * 1080;
          return (
            <line
              key={i}
              x1={x}
              y1={y}
              x2={x + side * (300 + (i % 5) * 140)}
              y2={y}
              stroke={i % 3 === 0 ? pal.main : WHITE}
              strokeWidth={2 + (i % 4)}
              strokeLinecap="round"
            />
          );
        })}
      </g>
    );
  }
  if (type === 7) {
    const land = clamp01((t - 0.55) / 0.45);
    const fallY = easeIn(clamp01(t / 0.55)) * 1920;
    return (
      <g>
        {land === 0 && (
          <Glow d={`M0 ${fallY} L1080 ${fallY}`} pal={pal} w={1.4} />
        )}
        {land > 0 && (
          <g opacity={1 - land}>
            {Array.from({ length: 9 }, (_, i) => (
              <Glow
                key={i}
                d={line(
                  bolt(
                    `slam-${index}-${i}`,
                    { x: 540, y: 1920 },
                    { x: -80 + i * 155, y: 1380 + random(`sl-${i}`) * 260 },
                    60,
                    4,
                  ),
                )}
                pal={pal}
                w={0.55}
              />
            ))}
            {Array.from({ length: 12 }, (_, i) => {
              const dir = (i / 11 - 0.5) * 2;
              return (
                <Rock3D
                  key={i}
                  x={540 + dir * (200 + land * 520)}
                  y={1860 - land * (260 + (i % 4) * 150)}
                  r={28 + (i % 4) * 12}
                  ax={land * 5 + i}
                  ay={land * 4 + i * 2}
                  rim={pal.main}
                />
              );
            })}
          </g>
        )}
      </g>
    );
  }
  if (type === 9) {
    const charge = clamp01(t / 0.4);
    const boom = clamp01((t - 0.4) / 0.6);
    return (
      <g>
        {boom === 0 &&
          Array.from({ length: 30 }, (_, i) => {
            const a = (i / 30) * Math.PI * 2;
            const r = 120 + (1 - easeIn(charge)) * 900;
            return (
              <line
                key={i}
                x1={540 + Math.cos(a) * r}
                y1={1100 + Math.sin(a) * r}
                x2={540 + Math.cos(a) * (r + 220)}
                y2={1100 + Math.sin(a) * (r + 220)}
                stroke={i % 2 ? pal.main : WHITE}
                strokeWidth={3 + (i % 3) * 2}
                strokeLinecap="round"
              />
            );
          })}
        <g opacity={boom === 0 ? charge : 1 - easeIn(boom)}>
          <rect
            x={540 - 90 - boom * 220}
            y={0}
            width={180 + boom * 440}
            height={1920}
            fill={pal.main}
            opacity={0.3}
          />
          {[-1, 1].map((s) => (
            <Glow
              key={s}
              d={line(
                bolt(
                  `asc-${index}-${s}-${tick}`,
                  { x: 540 + s * (110 + boom * 260), y: -40 },
                  { x: 540 + s * (170 + boom * 320), y: 1960 },
                  90,
                  5,
                ),
              )}
              pal={pal}
            />
          ))}
          <circle
            cx={540}
            cy={1100}
            r={50 + charge * 70 + boom * 1200}
            fill="none"
            stroke={pal.main}
            strokeWidth={60 * (1 - boom * 0.7)}
            opacity={0.7}
          />
          <circle
            cx={540}
            cy={1100}
            r={50 + charge * 70 + boom * 1200}
            fill="none"
            stroke={WHITE}
            strokeWidth={9}
          />
        </g>
      </g>
    );
  }
  return null;
};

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
  const accent = brand.color || pal.main;

  // ----- beat -----
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7) : 0;
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  // ----- transition state -----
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
      ? Math.exp(-impactAge / 3.8) * HIT_POW[incType]
      : 0;

  // Outer wrapper rule: the OUTGOING image only ever scales UP, never moves,
  // so a black gap can never show while images change.
  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rx = 0;
  let ry = 0;
  let opacity = 1;
  let bright = 1;
  let clipPath: string | undefined;

  if (wipe) {
    clipPath = revealClip(incType, t, index, side);
    sc = 1 + (1 - easeOut(t)) * 0.2;
    if (incType === 5 && t <= 0.28) opacity = 0;
    if (incType === 9) {
      if (t <= 0.4) opacity = 0;
      bright = 1 + (1 - t) * 0.9;
    }
    if (incType === 6) {
      tx = (1 - easeOut(t)) * 1080 * side;
      sc = 1;
    }
    if (incType === 7) {
      const fall = easeIn(clamp01(t / 0.55));
      ty = (fall - 1) * 1920;
      sc = t > 0.55 ? 1 + Math.sin(((t - 0.55) / 0.45) * Math.PI) * 0.08 : 1;
    }
    if (incType === 8) {
      ry = (1 - easeOut(t)) * 82 * side;
      rx = (1 - easeOut(t)) * 12;
      tx = (1 - easeOut(t)) * 520 * side;
      opacity = clamp01(t * 2.2);
      sc = 1;
    }
  }
  if (exit > 0) {
    const big = nxtType === 9 || nxtType === 7;
    sc *= 1 + easeIn(exit) * (big ? 0.2 : 0.09);
    bright *= nxtType === 9 ? 1 + exit * 0.7 : 1 - exit * 0.3;
  }

  // ----- per image camera move, resting scale stays <= 1 so photos are not cut -----
  const look = isLast ? 0 : index % 6;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.22, 0.78, 1], [0, 0.45, 0.55, 1], CLAMP);
  const land = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 210, mass: 0.65 },
  });
  const enterArc = isFirst ? 0 : 1 - land;
  const localBeat = Math.max(
    0,
    beatNo - beatClock(seg.start, beatFrames).beatNo,
  );

  let cs = 0.94 + drift * 0.06; // slow push
  let cx = 0;
  let cy = 0;
  let cr = 0;
  if (look === 1)
    cs = 1 - drift * 0.06; // pull out
  else if (look === 2) {
    cs = 0.95;
    cx = (-30 + drift * 60) * side; // glide
  } else if (look === 3) {
    cs = 0.95;
    cy = 38 - drift * 76; // rise
  } else if (look === 4) {
    cs = localBeat % 2 === 0 ? 0.93 : 1.0; // hard beat cuts
    cr = localBeat % 2 === 0 ? -1.4 : 1.4;
  } else if (look === 5) {
    cs = 0.94;
    cr = (2.6 - drift * 5.2) * side; // roll
  }

  // ----- shake: damped waves, one direction per beat (strong but not random jitter) -----
  const dirA = random(`gh-dir-${beatNo}`) * Math.PI * 2;
  const power = (isDrop ? 48 : 15) * (act === 0 ? 0.75 : 1);
  const thump =
    Math.cos(hitAge * 1.5) * Math.exp(-hitAge / (isDrop ? 5.6 : 2.8));
  const buzzEnv = isDrop ? Math.exp(-hitAge / 6.5) * (act === 2 ? 20 : 15) : 0;
  const hitWave = impactAge >= 0 ? Math.cos(impactAge * 2.1) * impact * 36 : 0;
  const shakeX =
    Math.cos(dirA) * thump * power +
    Math.sin(hitAge * 2.7) * buzzEnv +
    hitWave * 0.5 * side;
  const shakeY =
    (Math.sin(dirA) * 0.6 + 0.6) * thump * power +
    Math.cos(hitAge * 3.3) * buzzEnv +
    hitWave;
  const shakeR =
    thump * (isDrop ? 2.8 : 0.8) * (beatNo % 2 ? 1 : -1) +
    Math.sin(hitAge * 2.4) * buzzEnv * 0.09 +
    hitWave * 0.04 * side;

  // bass skew so the vibration reads even on dark photos
  const shakeSkew =
    Math.cos(hitAge * 2.4) *
    Math.exp(-hitAge / (isDrop ? 6.5 : 3)) *
    (isDrop ? 1.8 : 0.45) *
    (beatNo % 2 ? 1 : -1);

  // drop = 4 frame punch-in "cut" then snap back
  const punchCut = isDrop && hitAge < 4 ? 0.1 : 0;
  const punch =
    kick * 0.04 + drop * 0.065 + punchCut + impact * 0.07 - build * 0.04;

  const camX = cx + shakeX + Math.sin(enterArc * Math.PI) * 90 * side;
  const camY = cy + shakeY - enterArc * 70 + Math.sin(g * 0.07 + index) * 5;
  const camR = cr + shakeR + enterArc * 5 * side;

  const orbitY = surprise ? (-18 + drift * 36) * side : 0;
  const orbitX = surprise ? 8 - drift * 16 : 0;
  const move = `translate(${n1(camX)}px, ${n1(camY)}px) rotate(${camR.toFixed(2)}deg) skewX(${shakeSkew.toFixed(2)}deg) scale(${((surprise ? 0.86 + drift * 0.05 : cs) + punch).toFixed(3)})`;
  const camTransform = surprise
    ? `perspective(1500px) rotateX(${n1(orbitX)}deg) rotateY(${n1(orbitY)}deg) ${move}`
    : move;

  // ----- grade -----
  const grades = [
    "contrast(1.18) saturate(1.1)",
    "contrast(1.28) saturate(1.28)",
    "contrast(1.36) saturate(1.12)",
  ];
  const negative = isDrop && act === 2 && hitAge === 1;
  const grade = `${negative ? "invert(1) " : ""}${grades[act]} brightness(${(1 + kick * 0.07 + drop * 0.1 + impact * 0.07 - build * 0.16).toFixed(2)})`;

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
  const split = drop * 38 + impact * 26;
  const zanzo = wipe && incType === 6 ? 1 - easeOut(t) : 0;

  // ----- aura flames on bottom + both flanks -----
  const fTick = Math.floor(g / 2);
  const auraPow = (act === 0 ? 0.6 : 1) * (0.7 + kick * 0.35 + drop * 0.55);
  // curved tongues that lick upward, no hard zig-zag edges
  const sideFlame = (left: boolean, depth: number) => {
    const bx = left ? -20 : 1100;
    const dir = left ? 1 : -1;
    let d = `M${bx} 1990`;
    for (let i = 0; i < 9; i++) {
      const y = 1990 - i * 240;
      const w =
        (55 + random(`af-${left}-${i}-${fTick}`) * 95) * depth * auraPow;
      const tipX = bx + dir * w;
      const tipY = y - 300 - random(`ay-${left}-${i}-${fTick}`) * 80;
      d += ` C${n1(bx + dir * w * 0.9)} ${y - 60} ${n1(bx + dir * w * 0.25)} ${y - 170} ${n1(tipX)} ${n1(tipY)}`;
      d += ` C${n1(bx + dir * w * 0.3)} ${n1(tipY + 90)} ${n1(bx + dir * 14)} ${y - 170} ${n1(bx + dir * 20)} ${y - 240}`;
    }
    return `${d} L${bx} -200 Z`;
  };
  const groundFlame = (depth: number) => {
    let d = "M-20 1990 L-20 1900";
    for (let i = 0; i < 8; i++) {
      const x = -20 + i * 140;
      const h = (110 + random(`gf-${i}-${fTick}`) * 170) * depth * auraPow;
      const tx2 = x + 70 + (random(`gt-${i}-${fTick}`) - 0.5) * 90;
      d += ` C${x + 60} 1890 ${n1(tx2 - 40)} ${n1(1900 - h * 0.5)} ${n1(tx2)} ${n1(1900 - h)}`;
      d += ` C${n1(tx2 - 5)} ${n1(1900 - h * 0.45)} ${x + 95} 1870 ${x + 140} 1900`;
    }
    return `${d} L1100 1990 Z`;
  };

  // ----- SSJ2 / Beast sparks hugging the flanks, centre stays clear -----
  const sparks =
    act > 0
      ? Array.from({ length: 4 }, (_, i) => i)
          .filter((i) => random(`sp-on-${fTick}-${i}`) > (isDrop ? 0.15 : 0.62))
          .map((i) => {
            const k = `sp-${fTick}-${index}-${i}`;
            const x =
              i % 2 === 0
                ? 40 + random(`${k}-x`) * 200
                : 840 + random(`${k}-x`) * 200;
            const y = 320 + random(`${k}-y`) * 1250;
            return line(
              bolt(
                k,
                { x, y },
                {
                  x: x + (random(`${k}-dx`) - 0.5) * 190,
                  y: y + 130 + random(`${k}-dy`) * 190,
                },
                55,
                4,
              ),
            );
          })
      : [];

  // ----- occasional beam cannon drill -----
  let drillAge = -1;
  let drillNo = 0;
  for (let a = 0; a < DRILL_LIFE && g - a >= 0; a++) {
    const c = beatClock(g - a, beatFrames);
    if (c.hitAge === 0 && c.beatNo % DRILL_EVERY === 2) {
      drillAge = a;
      drillNo = c.beatNo;
      break;
    }
  }

  // ----- rocks lifted by his ki (true 3D) -----
  const rocks = Array.from({ length: 10 }, (_, i) => {
    const left = i % 2 === 0;
    const speed = 3 + (i % 4) * 1.6 + drop * 9;
    return {
      x:
        (left ? 30 + random(`rk-${i}`) * 210 : 840 + random(`rk-${i}`) * 210) +
        Math.sin(g * 0.04 + i) * 24,
      y: 2040 - ((g * speed + random(`rky-${i}`) * 2200) % 2160),
      r: 16 + (i % 4) * 10,
      ax: g * 0.045 + i,
      ay: g * 0.032 + i * 2.1,
    };
  });

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: `perspective(1800px) translate(${n1(tx)}px, ${n1(ty)}px) rotateX(${n1(rx)}deg) rotateY(${n1(ry)}deg) scale(${sc.toFixed(3)})`,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
        }}
      >
        <AbsoluteFill style={{ backgroundColor: VOID, overflow: "hidden" }}>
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
              {photo("blur(7px) brightness(0.45) saturate(1.3)", {
                objectFit: "cover",
              })}
            </div>
          </AbsoluteFill>

          {/* HERO */}
          <AbsoluteFill style={{ transform: camTransform }}>
            {/* 3D depth stack, surprise shots only */}
            {surprise &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={k}
                  style={{
                    opacity: 0.55 - k * 0.14,
                    transform: `translate(${n1(-orbitY * k * 2.2)}px, ${n1(orbitX * k * 2.2)}px) scale(${1 + k * 0.012})`,
                  }}
                >
                  {photo("brightness(0.5) saturate(1.8)")}
                </AbsoluteFill>
              ))}

            {/* zanzoken afterimages */}
            {zanzo > 0.03 &&
              [2, 1].map((k) => (
                <AbsoluteFill
                  key={k}
                  style={{
                    opacity: 0.4 / k,
                    transform: `translateX(${n1(side * k * 150 * zanzo)}px)`,
                  }}
                >
                  {photo("brightness(1.2) saturate(1.6)")}
                </AbsoluteFill>
              ))}

            {photo(grade)}

            {/* spirit echo bursting out on the drop */}
            {isDrop && hitAge < 9 && (
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: drop * 0.24,
                  transform: `scale(${(1.04 + hitAge * 0.025).toFixed(3)})`,
                  transformOrigin: "50% 42%",
                }}
              >
                {photo("contrast(1.4) brightness(0.65)")}
              </AbsoluteFill>
            )}

            {split > 9 &&
              [-1, 1].map((s) => (
                <AbsoluteFill
                  key={s}
                  style={{
                    mixBlendMode: "screen",
                    opacity: Math.min(0.24, split * 0.006),
                    transform: `translateX(${n1(s * split)}px)`,
                  }}
                >
                  {photo(
                    `grayscale(1) sepia(1) saturate(6) hue-rotate(${s < 0 ? -50 : 175}deg) brightness(0.72)`,
                  )}
                </AbsoluteFill>
              ))}
          </AbsoluteFill>

          {/* act colour lives on the edges only, no full wash over the photo */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent 52%, ${pal.deep}88 82%, ${VOID}E6 100%)`,
              opacity: 0.8 + drop * 0.2,
            }}
          />

          {/* ENERGY FX */}
          <AbsoluteFill style={{ mixBlendMode: "screen" }}>
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <g opacity={0.4 + kick * 0.2 + drop * 0.25}>
                {[true, false].map((left) => (
                  <g key={String(left)}>
                    <path
                      d={sideFlame(left, 1)}
                      fill={pal.main}
                      opacity={0.4}
                      stroke={pal.main}
                      strokeWidth={18}
                      strokeOpacity={0.25}
                    />
                    <path
                      d={sideFlame(left, 0.5)}
                      fill={pal.core}
                      opacity={0.45}
                    />
                  </g>
                ))}
                <path
                  d={groundFlame(1)}
                  fill={pal.main}
                  opacity={0.5}
                  stroke={pal.main}
                  strokeWidth={18}
                  strokeOpacity={0.25}
                />
                <path d={groundFlame(0.55)} fill={pal.core} opacity={0.5} />
              </g>

              {sparks.map((d, i) => (
                <Glow
                  key={i}
                  d={d}
                  pal={{ ...pal, main: pal.spark }}
                  w={0.34}
                />
              ))}

              {!isLast && drillAge >= 0 && (
                <Drill
                  age={drillAge}
                  side={Math.floor(drillNo / DRILL_EVERY) % 2 === 0 ? 1 : -1}
                  pal={pal}
                />
              )}

              {/* shockwave rings on the drop */}
              {isDrop && hitAge < 14 && (
                <g fill="none" opacity={1 - hitAge / 14}>
                  <circle
                    cx={540}
                    cy={960}
                    r={220 + easeOut(hitAge / 14) * 820}
                    stroke={pal.main}
                    strokeWidth={34 * (1 - hitAge / 16)}
                    opacity={0.65}
                  />
                  <circle
                    cx={540}
                    cy={960}
                    r={180 + easeOut(hitAge / 14) * 780}
                    stroke={WHITE}
                    strokeWidth={4}
                  />
                </g>
              )}

              {/* anime focus lines */}
              {drop > 0.25 &&
                Array.from({ length: 30 }, (_, i) => {
                  const a = random(`fo-${beatNo}-${i}`) * Math.PI * 2;
                  const r0 =
                    560 + random(`for-${beatNo}-${i}`) * 220 + hitAge * 40;
                  return (
                    <polygon
                      key={i}
                      points={`${n1(540 + Math.cos(a) * r0)},${n1(960 + Math.sin(a) * r0)} ${n1(540 + Math.cos(a - 0.013) * 1500)},${n1(960 + Math.sin(a - 0.013) * 1500)} ${n1(540 + Math.cos(a + 0.013) * 1500)},${n1(960 + Math.sin(a + 0.013) * 1500)}`}
                      fill={i % 3 === 0 ? pal.main : WHITE}
                      opacity={drop}
                    />
                  );
                })}

              {/* Beast claw slashes on the drop, in the corners */}
              {act === 2 &&
                isDrop &&
                hitAge < 8 &&
                [0, 1, 2].map((k) => {
                  const p = easeOut(clamp01(hitAge / 3));
                  const x = beatNo % 8 === 0 ? 40 + k * 85 : 780 + k * 85;
                  return (
                    <Glow
                      key={k}
                      d={`M${x + 170} 170 Q${x + 110} ${170 + p * 260} ${x + 170 - p * 260} ${170 + p * 520}`}
                      pal={{ ...pal, main: pal.spark, deep: "#6B0018" }}
                      w={0.6}
                      op={1 - hitAge / 8}
                    />
                  );
                })}

              {/* rising ki embers */}
              {Array.from({ length: 30 }, (_, i) => {
                const speed = 7 + (i % 5) * 3 + drop * 12;
                const y =
                  2000 - ((g * speed + random(`em-${i}`) * 2100) % 2120);
                const x =
                  random(`emx-${i}`) * 1080 + Math.sin(g * 0.06 + i) * 36;
                return (
                  <line
                    key={i}
                    x1={x}
                    y1={y}
                    x2={x}
                    y2={y + speed * 2.2}
                    stroke={i % 3 === 0 ? WHITE : pal.main}
                    strokeWidth={2 + (i % 3)}
                    strokeLinecap="round"
                    opacity={0.75}
                  />
                );
              })}
            </svg>
          </AbsoluteFill>

          {/* 3D rocks (normal blend so they stay solid) */}
          <svg
            width="1080"
            height="1920"
            viewBox="0 0 1080 1920"
            style={{ position: "absolute" }}
          >
            {rocks.map((r, i) => (
              <Rock3D key={i} {...r} rim={pal.main} op={0.9} />
            ))}
            {/* surprise shots: debris flies out of the screen toward the lens */}
            {surprise &&
              Array.from({ length: 12 }, (_, i) => {
                const z =
                  1 - ((random(`z-${i}`) + g * (0.011 + (i % 3) * 0.003)) % 1);
                const persp = 1 / (0.24 + z);
                const a = random(`za-${i}`) * Math.PI * 2;
                const rad = (210 + random(`zr-${i}`) * 200) * persp;
                return (
                  <Rock3D
                    key={`z-${i}`}
                    x={540 + Math.cos(a) * rad}
                    y={960 + Math.sin(a) * rad * 1.4}
                    r={13 * persp}
                    ax={g * 0.09 + i}
                    ay={g * 0.07 + i}
                    rim={pal.core}
                    op={Math.sin((1 - z) * Math.PI)}
                  />
                );
              })}
          </svg>

          {/* flash on drop and on image impact */}
          <AbsoluteFill
            style={{
              background: pal.core,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.45,
                (isDrop && hitAge < 3 ? 0.3 - hitAge * 0.1 : 0) +
                  (impactAge >= 0 && impactAge < 4
                    ? 0.24 * HIT_POW[Math.max(0, incType)] * (1 - impactAge / 4)
                    : 0),
              ),
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* transition light, outside the clip */}
      {wipe && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <TransitionFx
              type={incType}
              t={t}
              index={index}
              side={side}
              pal={pal}
            />
          </svg>
        </AbsoluteFill>
      )}

      {/* watermark + progress */}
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
            padding: "10px 24px",
            backgroundColor: "rgba(5,4,12,0.86)",
            borderLeft: `6px solid ${accent}`,
            borderRight: `3px solid ${pal.spark}`,
          }}
        >
          {/* four-star ball, the one on kid Gohan's hat */}
          <svg width="32" height="32" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="15" fill="#FF9F1C" />
            <circle cx="11" cy="9" r="4" fill="#FFE0A3" opacity={0.8} />
            {[
              [12, 14],
              [20, 14],
              [12, 22],
              [20, 22],
            ].map(([x, y]) => (
              <polygon
                key={`${x}-${y}`}
                transform={`translate(${x} ${y})`}
                points="0,-4 1.2,-1.2 4,-1 1.8,1 2.5,4 0,2.2 -2.5,4 -1.8,1 -4,-1 -1.2,-1.2"
                fill="#D7261E"
              />
            ))}
          </svg>
          <span
            style={{
              fontFamily,
              fontSize: 34,
              letterSpacing: 5,
              color: WHITE,
              textTransform: "uppercase",
              lineHeight: 1,
            }}
          >
            {brand.name || "APEX"}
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
    </AbsoluteFill>
  );
};

export const GohanBeastAwakening: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={VOID} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
