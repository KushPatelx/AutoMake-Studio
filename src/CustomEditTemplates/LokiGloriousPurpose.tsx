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
import { loadFont } from "@remotion/google-fonts/Cinzel";

const { fontFamily } = loadFont("normal", {
  weights: ["700"],
  subsets: ["latin"],
});

// ============================================================================
// LOKI: GLORIOUS PURPOSE
// ACT 0 God of Mischief (2012) -> ACT 1 TVA Variant -> ACT 2 God of Stories
// ============================================================================
const VOID = "#020806";
const WHITE = "#FFFFFF";
const GOLD = "#F2C45A";
const EMERALD = "#16E087";

const ACTS = [
  { main: "#16E087", deep: "#04402B", core: "#E6FFF2", spark: "#4FC8FF" }, // mischief + sceptre blue
  { main: "#FF9A2E", deep: "#5A2405", core: "#FFF0D2", spark: "#FFD36B" }, // TVA amber
  { main: "#2CFF9A", deep: "#013B24", core: "#F0FFE0", spark: "#F2C45A" }, // God of Stories
];
type Palette = (typeof ACTS)[number];

const OVERLAP_FRAMES = 11;
const DROP_EVERY = 4; // every Nth beat is a drop, match to your track
const SURPRISE_EVERY = 6; // 3D shot, only occasionally
const DAGGER_EVERY = 8; // occasional dagger throw (in beats)
const DAGGER_LIFE = 16;

// transition ids
// 0 seidr shapeshift | 1 dagger slash | 2 illusion clones | 3 sceptre blast
// 4 tesseract        | 5 time door    | 6 pruning         | 7 time slip
// 8 temporal loom    | 9 golden horns | 10 3D flip        | 11 Yggdrasil ascension
const ORDERS = [
  [3, 1, 4, 0, 2],
  [5, 6, 1, 7, 0],
  [8, 7, 2, 9, 0],
];
const HIT_AT = [6, 3, 4, 4, 6, 5, 6, 5, 6, 5, 6, 5];
const HIT_POW = [0.7, 1.1, 0.6, 1, 0.9, 0.9, 0.85, 0.8, 0.9, 1.15, 0.7, 1.4];

const actAt = (i: number, total: number) => {
  if (total <= 1) return 2;
  const r = i / (total - 1);
  return r < 0.34 ? 0 : r < 0.67 ? 1 : 2;
};
const isAscend = (i: number, total: number) =>
  i > 0 && (i === total - 1 || actAt(i, total) !== actAt(i - 1, total));
const isSurprise = (i: number, total: number) =>
  i > 0 && i % SURPRISE_EVERY === 4 && !isAscend(i, total);
const typeAt = (i: number, total: number) => {
  if (isAscend(i, total)) return 11;
  if (isSurprise(i, total)) return 10;
  const act = actAt(i, total);
  let k = 0;
  for (let j = 1; j < i; j++) {
    if (actAt(j, total) === act && !isAscend(j, total) && !isSurprise(j, total))
      k++;
  }
  return ORDERS[act][k % ORDERS[act].length];
};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const n1 = (v: number) => v.toFixed(1);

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
    <path d={d} stroke={pal.main} strokeWidth={44 * w} opacity={0.22} />
    <path d={d} stroke={pal.main} strokeWidth={17 * w} opacity={0.8} />
    <path d={d} stroke={pal.core} strokeWidth={5 * w} />
  </g>
);

const circle = (x: number, y: number, r: number) =>
  `M${n1(x - r)} ${n1(y)} a${n1(r)} ${n1(r)} 0 1 0 ${n1(r * 2)} 0 a${n1(r)} ${n1(r)} 0 1 0 ${n1(-r * 2)} 0 Z`;

// ----- Loki's golden horns -----
const HORN_L =
  "M-18 40 C-62 26 -96 -10 -100 -72 C-102 -112 -86 -146 -54 -170 C-72 -128 -74 -96 -60 -64 C-48 -34 -30 -16 -6 -8 Z";
const Horns: React.FC<{
  x: number;
  y: number;
  s: number;
  op?: number;
  fill?: string;
}> = ({ x, y, s, op = 1, fill = GOLD }) => (
  <g
    transform={`translate(${n1(x)} ${n1(y)}) scale(${s.toFixed(3)})`}
    opacity={op}
  >
    {[1, -1].map((m) => (
      <path
        key={m}
        d={HORN_L}
        transform={`scale(${m} 1)`}
        fill={fill}
        stroke="#FFF4CC"
        strokeWidth={2.5}
      />
    ))}
    <path
      d="M-24 40 L0 -26 L24 40 L0 62 Z"
      fill={fill}
      stroke="#FFF4CC"
      strokeWidth={2.5}
    />
  </g>
);

// ----- Loki's dagger, pointing to +x -----
const Dagger: React.FC<{ x: number; y: number; rot: number; s: number }> = ({
  x,
  y,
  rot,
  s,
}) => (
  <g transform={`translate(${n1(x)} ${n1(y)}) rotate(${n1(rot)}) scale(${s})`}>
    <path d="M-260 0 L-40 -9 L-40 9 Z" fill={EMERALD} opacity={0.55} />
    <path
      d="M0 -14 C50 -22 105 -12 140 0 C100 6 55 16 0 14 Z"
      fill="#DDF3EC"
      stroke={EMERALD}
      strokeWidth={3}
    />
    <path d="M6 0 L120 0" stroke="#5E8A7C" strokeWidth={2.5} />
    <path d="M-4 -30 Q14 0 -4 30 L-14 26 Q-2 0 -14 -26 Z" fill={GOLD} />
    <rect
      x={-58}
      y={-8}
      width={46}
      height={16}
      rx={6}
      fill="#173B2C"
      stroke={GOLD}
      strokeWidth={2}
    />
    <circle cx={-64} cy={0} r={10} fill={GOLD} />
  </g>
);

// ----- true 3D cube (Tesseract) -----
const CUBE_V = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];
const CUBE_F = [
  [0, 1, 2, 3],
  [5, 4, 7, 6],
  [4, 0, 3, 7],
  [1, 5, 6, 2],
  [4, 5, 1, 0],
  [3, 2, 6, 7],
];
const Cube3D: React.FC<{
  x: number;
  y: number;
  r: number;
  ax: number;
  ay: number;
  op: number;
}> = ({ x, y, r, ax, ay, op }) => {
  const v = CUBE_V.map(([px, py, pz]) => {
    const y1 = py * Math.cos(ax) - pz * Math.sin(ax);
    const z1 = py * Math.sin(ax) + pz * Math.cos(ax);
    const x2 = px * Math.cos(ay) + z1 * Math.sin(ay);
    const z2 = -px * Math.sin(ay) + z1 * Math.cos(ay);
    const p = 4 / (4 - z2);
    return [x + x2 * r * p, y + y1 * r * p, z2];
  });
  return (
    <g opacity={op}>
      <circle cx={x} cy={y} r={r * 2.3} fill="#2AA8FF" opacity={0.25} />
      {CUBE_F.map((f) => ({ f, z: f.reduce((s, i) => s + v[i][2], 0) }))
        .sort((a, b) => a.z - b.z)
        .map(({ f, z }, k) => (
          <polygon
            key={k}
            points={f.map((i) => `${n1(v[i][0])},${n1(v[i][1])}`).join(" ")}
            fill="#35B8FF"
            fillOpacity={0.22 + Math.max(0, z) * 0.07}
            stroke="#DDF6FF"
            strokeWidth={4}
            strokeLinejoin="round"
          />
        ))}
    </g>
  );
};

// ----- clip shape of the INCOMING image -----
const slashGeo = () => {
  const a = { x: -160, y: 1520 };
  const b = { x: 1240, y: 400 };
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return {
    a,
    b,
    nx: -(b.y - a.y) / len,
    ny: (b.x - a.x) / len,
    ang: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
};
const seidrY = (t: number) => 2060 - easeIO(t) * 2240;
const seidrEdge = (t: number) =>
  Array.from({ length: 25 }, (_, i) => {
    const x = -20 + (i * 1120) / 24;
    return { x, y: seidrY(t) + Math.sin(i * 0.75 + t * 9) * 54 };
  });
const pruneDots = (index: number, t: number) =>
  Array.from({ length: 15 }, (_, k) => {
    const x = 180 + (k % 3) * 360 + (random(`px-${index}-${k}`) - 0.5) * 110;
    const y =
      192 + Math.floor(k / 3) * 384 + (random(`py-${index}-${k}`) - 0.5) * 110;
    const s = clamp01(t * 1.7 - random(`pd-${index}-${k}`) * 0.7);
    return { x, y, r: easeOut(s) * 430, s };
  });

const revealClip = (type: number, t: number, index: number) => {
  if (type === 0) {
    const top = seidrEdge(t)
      .map((p) => `L${n1(p.x)} ${n1(p.y)}`)
      .join(" ");
    return `path("M-20 2200 ${top} L1100 2200 Z")`;
  }
  if (type === 1) {
    const { a, b, nx, ny } = slashGeo();
    const h = 6 + easeIn(clamp01((t - 0.2) / 0.8)) * 1600;
    return `path("M${n1(a.x + nx * h)} ${n1(a.y + ny * h)} L${n1(b.x + nx * h)} ${n1(b.y + ny * h)} L${n1(b.x - nx * h)} ${n1(b.y - ny * h)} L${n1(a.x - nx * h)} ${n1(a.y - ny * h)} Z")`;
  }
  if (type === 3)
    return `path("${circle(540, 860, easeIn(clamp01((t - 0.25) / 0.75)) * 1320)}")`;
  if (type === 4) {
    const h = easeIn(clamp01((t - 0.2) / 0.8)) * 1180;
    const rot = (1 - t) * 2.4;
    const pts = [0, 1, 2, 3].map((i) => {
      const a = rot + Math.PI / 4 + (i * Math.PI) / 2;
      return `${n1(540 + Math.cos(a) * h * 1.415)} ${n1(960 + Math.sin(a) * h * 1.415)}`;
    });
    return `path("M${pts.join(" L")} Z")`;
  }
  if (type === 5) {
    const h = easeOut(clamp01(t / 0.4)) * 640;
    const w = 7 + easeIO(clamp01((t - 0.3) / 0.7)) * 560;
    const vh = h + easeIn(clamp01((t - 0.5) / 0.5)) * 380;
    return `path("M${n1(540 - w)} ${n1(960 - vh)} h${n1(w * 2)} v${n1(vh * 2)} h${n1(-w * 2)} Z")`;
  }
  if (type === 6)
    return `path("${pruneDots(index, t)
      .map((c) => circle(c.x, c.y, c.r))
      .join(" ")}")`;
  if (type === 7) {
    const d = Array.from({ length: 12 }, (_, i) => {
      const off =
        (1 - easeOut(clamp01(t * 1.5 - random(`ts-${index}-${i}`) * 0.5))) *
        1140 *
        (i % 2 ? 1 : -1);
      return `M${n1(off - 10)} ${i * 160} h1100 v161 h-1100 Z`;
    }).join(" ");
    return `path("${d}")`;
  }
  if (type === 8) return `path("${circle(540, 960, easeIO(t) * 1180)}")`;
  if (type === 9)
    return `path("${circle(540, 900, easeIn(clamp01((t - 0.15) / 0.85)) * 1300)}")`;
  if (type === 11)
    return `path("${circle(540, 960, easeOut(clamp01((t - 0.35) / 0.65)) * 1180)}")`;
  return undefined;
};

// ----- light drawn on top of each transition -----
const TransitionFx: React.FC<{
  type: number;
  t: number;
  index: number;
  pal: Palette;
}> = ({ type, t, index, pal }) => {
  const fade = 1 - easeIn(t);
  if (type === 0) {
    // shapeshift: green-gold scales flipping along the wave
    const d =
      "M" +
      seidrEdge(t)
        .map((p) => `${n1(p.x)} ${n1(p.y)}`)
        .join(" L");
    return (
      <g opacity={fade}>
        <Glow d={d} pal={pal} w={1.5} />
        {Array.from({ length: 90 }, (_, i) => {
          const x = random(`sx-${index}-${i}`) * 1080;
          const y =
            seidrY(t) +
            (random(`sy-${index}-${i}`) - 0.35) * 330 +
            Math.sin(x * 0.015 + t * 9) * 54;
          const s = 14 + random(`ss-${i}`) * 28;
          const flip = Math.abs(Math.cos(t * 12 + i));
          return (
            <path
              key={i}
              d={`M0 ${-s} L${n1(s * 0.75 * flip)} 0 L0 ${s} L${n1(-s * 0.75 * flip)} 0 Z`}
              transform={`translate(${n1(x)} ${n1(y)})`}
              fill={i % 3 === 0 ? GOLD : pal.main}
              stroke={pal.core}
              strokeWidth={1.5}
              opacity={0.85}
            />
          );
        })}
      </g>
    );
  }
  if (type === 1) {
    const { a, b, ang } = slashGeo();
    const fly = clamp01(t / 0.35);
    const x = a.x + (b.x - a.x) * fly;
    const y = a.y + (b.y - a.y) * fly;
    return (
      <g opacity={fade}>
        <Glow d={`M${a.x} ${a.y} L${n1(x)} ${n1(y)}`} pal={pal} w={1.3} />
        {fly < 1 && <Dagger x={x} y={y} rot={ang} s={2.6} />}
      </g>
    );
  }
  if (type === 3) {
    const charge = clamp01(t / 0.25);
    const R = easeIn(clamp01((t - 0.25) / 0.75)) * 1320;
    const blue = { ...pal, main: "#38B6FF", core: "#E8F8FF" };
    return (
      <g opacity={fade}>
        <circle
          cx={540}
          cy={860}
          r={60 + charge * 90}
          fill="#38B6FF"
          opacity={0.45 * (1 - t)}
        />
        <circle
          cx={540}
          cy={860}
          r={24 + charge * 34}
          fill={WHITE}
          opacity={1 - clamp01((t - 0.3) * 3)}
        />
        {Array.from({ length: 16 }, (_, i) => {
          const an = (i / 16) * Math.PI * 2 + t * 2;
          const r0 = R + 40;
          return (
            <Glow
              key={i}
              d={`M${n1(540 + Math.cos(an) * r0)} ${n1(860 + Math.sin(an) * r0)} L${n1(540 + Math.cos(an) * (r0 + 210))} ${n1(860 + Math.sin(an) * (r0 + 210))}`}
              pal={blue}
              w={0.3}
            />
          );
        })}
        <Glow d={circle(540, 860, R + 10)} pal={blue} w={1.2} />
      </g>
    );
  }
  if (type === 4) {
    return (
      <Cube3D
        x={540}
        y={960}
        r={110 + easeIn(t) * 620}
        ax={t * 4.2 + 0.5}
        ay={t * 5.4 + 0.6}
        op={fade}
      />
    );
  }
  if (type === 5) {
    const h = easeOut(clamp01(t / 0.4)) * 640;
    const w = 7 + easeIO(clamp01((t - 0.3) / 0.7)) * 560;
    const vh = h + easeIn(clamp01((t - 0.5) / 0.5)) * 380;
    const tva = ACTS[1];
    return (
      <g opacity={fade}>
        <Glow
          d={`M${n1(540 - w)} ${n1(960 - vh)} h${n1(w * 2)} v${n1(vh * 2)} h${n1(-w * 2)} Z`}
          pal={tva}
          w={1.5}
        />
        {Array.from({ length: 16 }, (_, i) => {
          const y = 960 - vh + ((i / 16 + t * 0.6) % 1) * vh * 2;
          return (
            <line
              key={i}
              x1={540 - w}
              x2={540 + w}
              y1={y}
              y2={y}
              stroke={tva.spark}
              strokeWidth={3}
              opacity={0.45}
            />
          );
        })}
      </g>
    );
  }
  if (type === 6) {
    // prune stick burn: orange-magenta edges and flying ash
    const burn = { ...ACTS[1], main: "#FF5A1F" };
    return (
      <g opacity={fade}>
        {pruneDots(index, t).map((c, i) =>
          c.s > 0 && c.s < 1 ? (
            <Glow
              key={i}
              d={circle(c.x, c.y, c.r)}
              pal={burn}
              w={0.55}
              op={1 - c.s}
            />
          ) : null,
        )}
        {Array.from({ length: 70 }, (_, i) => {
          const x = random(`ax-${index}-${i}`) * 1080;
          const y =
            random(`ay-${index}-${i}`) * 1920 - t * (200 + (i % 5) * 90);
          const s = 6 + (i % 4) * 5;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={s}
              height={s}
              transform={`rotate(${n1(t * 200 + i * 20)} ${n1(x)} ${n1(y)})`}
              fill={i % 3 ? "#FF7A2A" : "#FF2E88"}
            />
          );
        })}
      </g>
    );
  }
  if (type === 7) {
    return (
      <g opacity={fade}>
        {Array.from({ length: 34 }, (_, i) => {
          const y = random(`ly-${index}-${i}`) * 1920;
          const x =
            ((random(`lx-${index}-${i}`) + t * (i % 2 ? 1.4 : -1.4) + 2) % 1) *
              1400 -
            300;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={120 + (i % 5) * 90}
              height={3 + (i % 4) * 3}
              fill={[pal.main, "#FF2E88", "#35D8FF", WHITE][i % 4]}
              opacity={0.85}
            />
          );
        })}
      </g>
    );
  }
  if (type === 8) {
    // temporal loom: threads spiralling open
    const R = easeIO(t) * 1180;
    return (
      <g opacity={fade}>
        {Array.from({ length: 14 }, (_, i) => {
          const pts = Array.from({ length: 24 }, (_, j) => {
            const k = j / 23;
            const an = (i / 14) * Math.PI * 2 + k * 2.6 + t * 5;
            const r = R * 0.5 + k * (R * 0.7 + 120);
            return `${n1(540 + Math.cos(an) * r)} ${n1(960 + Math.sin(an) * r)}`;
          });
          return (
            <Glow
              key={i}
              d={"M" + pts.join(" L")}
              pal={i % 3 === 0 ? { ...pal, main: GOLD } : pal}
              w={0.38}
            />
          );
        })}
        <Glow d={circle(540, 960, R + 6)} pal={pal} w={1} />
      </g>
    );
  }
  if (type === 9) {
    return (
      <g opacity={fade}>
        <Horns
          x={540}
          y={1000}
          s={1.2 + easeIn(t) * 11}
          op={1 - clamp01((t - 0.45) * 2)}
        />
        <Glow
          d={circle(540, 900, easeIn(clamp01((t - 0.15) / 0.85)) * 1300 + 8)}
          pal={{ ...pal, main: GOLD }}
          w={1.3}
        />
      </g>
    );
  }
  if (type === 11) {
    // timelines gather into the hand of the God of Stories, then burst
    const charge = clamp01(t / 0.35);
    const boom = clamp01((t - 0.35) / 0.65);
    return (
      <g opacity={boom > 0 ? 1 - easeIn(boom) : 1}>
        {Array.from({ length: 16 }, (_, i) => {
          const an = (i / 16) * Math.PI * 2 + 0.2;
          const far = 1250;
          const near =
            boom > 0 ? easeOut(boom) * 1100 : far * (1 - easeIn(charge));
          const bend = (random(`yg-${index}-${i}`) - 0.5) * 500;
          const mx =
            540 + Math.cos(an) * ((far + near) / 2) - Math.sin(an) * bend;
          const my =
            960 + Math.sin(an) * ((far + near) / 2) + Math.cos(an) * bend;
          return (
            <Glow
              key={i}
              d={`M${n1(540 + Math.cos(an) * far)} ${n1(960 + Math.sin(an) * far)} Q${n1(mx)} ${n1(my)} ${n1(540 + Math.cos(an) * near)} ${n1(960 + Math.sin(an) * near)}`}
              pal={i % 3 === 0 ? { ...pal, main: GOLD } : pal}
              w={0.55}
            />
          );
        })}
        <circle
          cx={540}
          cy={960}
          r={40 + charge * 80}
          fill={pal.core}
          opacity={0.85 * (1 - boom)}
        />
        {boom > 0 && (
          <Glow
            d={circle(540, 960, easeOut(boom) * 1180 + 6)}
            pal={pal}
            w={1.8}
          />
        )}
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
  const accent = brand.color || EMERALD;

  // ----- beat -----
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7) : 0;
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  // ----- transition state (never longer than the overlap) -----
  const incType = isFirst ? 0 : typeAt(index, total);
  const nxtType = isLast ? -1 : typeAt(index + 1, total);
  const T = Math.max(
    5,
    Math.min(OVERLAP_FRAMES - 1, Math.floor(duration * 0.6)),
  );
  const t = clamp01(frame / T);
  const wipe = t < 0.999;
  const side = index % 2 === 0 ? 1 : -1;
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);

  const impactAge = frame - HIT_AT[incType];
  const impact =
    impactAge >= 0 && impactAge < 16
      ? Math.exp(-impactAge / 3.8) * HIT_POW[incType]
      : 0;

  // outgoing image only ever scales UP, so no black gap can show
  let sc = 1;
  let tx = 0;
  let ry = 0;
  let opacity = 1;
  let bright = 1;
  let clipPath: string | undefined;

  if (wipe) {
    clipPath = revealClip(incType, t, index);
    sc = 1 + (1 - easeOut(t)) * 0.18;
    if (incType === 2) opacity = clamp01(t * 1.8);
    if (incType === 10) {
      ry = (1 - easeOut(t)) * 86 * side;
      tx = (1 - easeOut(t)) * 520 * side;
      opacity = clamp01(t * 2.2);
      sc = 1;
    }
    if (incType === 11) {
      if (t <= 0.35) opacity = 0;
      bright = 1 + (1 - t) * 0.9;
    }
  }
  if (exit > 0) {
    sc *= 1 + easeIn(exit) * (nxtType === 11 ? 0.2 : 0.09);
    bright *= nxtType === 11 ? 1 + exit * 0.7 : 1 - exit * 0.3;
  }

  // ----- camera: full photo stays visible (resting scale <= 1) -----
  const look = index % 5;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.22, 0.78, 1], [0, 0.45, 0.55, 1], CLAMP);
  const land = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 200, mass: 0.65 },
  });
  const enterArc = isFirst ? 0 : 1 - land;

  let cs = 0.93 + drift * 0.07;
  let cx = 0;
  let cy = 0;
  let cr = 0;
  if (isLast) cs = 0.88 + drift * 0.1;
  else if (look === 1) cs = 1 - drift * 0.06;
  else if (look === 2) {
    cs = 0.95;
    cx = (-30 + drift * 60) * side;
  } else if (look === 3) {
    cs = 0.95;
    cy = 38 - drift * 76;
  } else if (look === 4) {
    cs = 0.94;
    cr = (2.4 - drift * 4.8) * side;
  }

  // ----- shake: damped wave, one direction per beat (strong, not jittery) -----
  const dirA = random(`lk-dir-${beatNo}`) * Math.PI * 2;
  const power = isDrop ? 48 : 14;
  const thump =
    Math.cos(hitAge * 1.5) * Math.exp(-hitAge / (isDrop ? 5.6 : 2.8));
  const buzz = isDrop ? Math.exp(-hitAge / 6.5) * 16 : 0;
  const hitWave = impactAge >= 0 ? Math.cos(impactAge * 2.1) * impact * 34 : 0;
  const shakeX =
    Math.cos(dirA) * thump * power +
    Math.sin(hitAge * 2.7) * buzz +
    hitWave * 0.5 * side;
  const shakeY =
    (Math.sin(dirA) * 0.6 + 0.6) * thump * power +
    Math.cos(hitAge * 3.3) * buzz +
    hitWave;
  const shakeR =
    thump * (isDrop ? 2.6 : 0.7) * (beatNo % 2 ? 1 : -1) +
    hitWave * 0.04 * side;
  const punch =
    kick * 0.04 +
    drop * 0.065 +
    (isDrop && hitAge < 4 ? 0.09 : 0) +
    impact * 0.07 -
    build * 0.04;

  const surprise = !isFirst && isSurprise(index, total);
  const camX = cx + shakeX + Math.sin(enterArc * Math.PI) * 80 * side;
  const camY = cy + shakeY - enterArc * 60 + Math.sin(g * 0.07 + index) * 5;
  const camR = cr + shakeR + enterArc * 4 * side;
  const orbitY = surprise ? (-18 + drift * 36) * side : 0;
  const orbitX = surprise ? 7 - drift * 14 : 0;
  const move = `translate(${n1(camX)}px, ${n1(camY)}px) rotate(${camR.toFixed(2)}deg) scale(${((surprise ? 0.86 + drift * 0.05 : cs) + punch).toFixed(3)})`;
  const camTransform = surprise
    ? `perspective(1500px) rotateX(${n1(orbitX)}deg) rotateY(${n1(orbitY)}deg) ${move}`
    : move;

  // ----- grade -----
  const grades = [
    "contrast(1.16) saturate(1.12)",
    "contrast(1.14) saturate(0.95) sepia(0.2)",
    "contrast(1.24) saturate(1.2)",
  ];
  const grade = `${grades[act]} brightness(${(1 + kick * 0.07 + drop * 0.1 + impact * 0.07 - build * 0.16).toFixed(2)})`;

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
  const tint = (deg: number) =>
    `grayscale(1) sepia(1) saturate(6) hue-rotate(${deg}deg) brightness(0.75)`;
  const split = drop * 36 + impact * 24;
  const clones = wipe && incType === 2 ? 1 - easeOut(t) : 0;
  // small "illusion flicker" on some drops: mirror clones step out, then vanish
  const mirage =
    isDrop && beatNo % 8 === 4 && hitAge < 10 ? 1 - hitAge / 10 : 0;
  // Season 2 time slip: a few slices tear sideways for 5 frames
  const slip = act > 0 && isDrop && hitAge < 5 ? 1 - hitAge / 5 : 0;

  // ----- seidr smoke on both flanks and floor -----
  const wisps = Array.from({ length: 8 }, (_, i) => {
    const left = i % 2 === 0;
    const base = left ? 10 + (i % 4) * 22 : 1070 - (i % 4) * 22;
    const pts = Array.from({ length: 22 }, (_, j) => {
      const k = j / 21;
      const y = 1980 - k * (1050 + (i % 3) * 260);
      const x =
        base +
        (left ? 1 : -1) *
          (Math.sin(k * 7 - g * 0.11 + i * 1.7) * 62 * (0.3 + k) +
            Math.sin(k * 3 + i) * 40);
      return `${n1(x)} ${n1(y)}`;
    });
    return "M" + pts.join(" L");
  });

  // ----- occasional dagger throw -----
  let dagAge = -1;
  let dagNo = 0;
  for (let a = 0; a < DAGGER_LIFE && g - a >= 0; a++) {
    const c = beatClock(g - a, beatFrames);
    if (c.hitAge === 0 && c.beatNo % DAGGER_EVERY === 2) {
      dagAge = a;
      dagNo = c.beatNo;
      break;
    }
  }

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        backgroundColor: isFirst ? VOID : "transparent",
      }}
    >
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: `perspective(1800px) translateX(${n1(tx)}px) rotateY(${n1(ry)}deg) scale(${sc.toFixed(3)})`,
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

            {photo(grade)}

            {/* illusion clones */}
            {Math.max(clones, mirage) > 0.03 &&
              [-1, 1].map((s) => {
                const p = clones > 0.03 ? clones : mirage;
                const off =
                  clones > 0.03 ? clones * 430 : 90 + (1 - mirage) * 240;
                return (
                  <AbsoluteFill
                    key={s}
                    style={{
                      mixBlendMode: "screen",
                      opacity: Math.min(0.6, p * 0.8),
                      transform: `perspective(1400px) translateX(${n1(s * off)}px) rotateY(${n1(-s * 24 * p)}deg) scale(${(1 - 0.08 * p).toFixed(3)})`,
                    }}
                  >
                    {photo(tint(75))}
                  </AbsoluteFill>
                );
              })}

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
                  {photo(tint(s < 0 ? 100 : -30))}
                </AbsoluteFill>
              ))}

            {slip > 0 &&
              Array.from({ length: 4 }, (_, i) => {
                const top = random(`sl-${beatNo}-${i}`) * 88;
                return (
                  <AbsoluteFill
                    key={i}
                    style={{
                      clipPath: `inset(${n1(top)}% 0 ${n1(93 - top)}% 0)`,
                      transform: `translateX(${n1((i % 2 ? 1 : -1) * slip * 120)}px)`,
                    }}
                  >
                    {photo(`${grade} hue-rotate(${i % 2 ? 40 : -40}deg)`)}
                  </AbsoluteFill>
                );
              })}
          </AbsoluteFill>

          {/* act colour on the edges only */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, transparent 52%, ${pal.deep}99 82%, ${VOID}EE 100%)`,
              opacity: 0.85 + drop * 0.15,
            }}
          />

          {/* TVA monitor lines */}
          {act === 1 && (
            <AbsoluteFill
              style={{
                background:
                  "repeating-linear-gradient(0deg, rgba(40,14,0,0.3) 0px, rgba(40,14,0,0.3) 2px, transparent 2px, transparent 7px)",
                opacity: 0.45,
              }}
            />
          )}

          <AbsoluteFill style={{ mixBlendMode: "screen" }}>
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {/* seidr wisps */}
              <g
                fill="none"
                strokeLinecap="round"
                opacity={0.55 + kick * 0.2 + drop * 0.25}
              >
                {wisps.map((d, i) => (
                  <g key={i}>
                    <path
                      d={d}
                      stroke={pal.main}
                      strokeWidth={46}
                      opacity={0.11}
                    />
                    <path
                      d={d}
                      stroke={pal.main}
                      strokeWidth={14}
                      opacity={0.3}
                    />
                    <path
                      d={d}
                      stroke={i % 4 === 1 ? GOLD : pal.core}
                      strokeWidth={3}
                      opacity={0.75}
                    />
                  </g>
                ))}
              </g>

              {/* TVA clock dials turning in the corners */}
              {act === 1 &&
                [
                  { x: 1040, y: 230, r: 250, d: 1 },
                  { x: 30, y: 1700, r: 310, d: -1 },
                ].map((c, k) => (
                  <g
                    key={k}
                    transform={`translate(${c.x} ${c.y})`}
                    fill="none"
                    stroke={pal.spark}
                    opacity={0.5 + kick * 0.3}
                  >
                    <circle r={c.r} strokeWidth={4} />
                    <circle
                      r={c.r * 0.82}
                      strokeWidth={14}
                      strokeDasharray="4 22"
                      transform={`rotate(${n1(g * 1.2 * c.d)})`}
                    />
                    <line
                      y2={-c.r * 0.7}
                      strokeWidth={8}
                      transform={`rotate(${beatNo * 30 * c.d})`}
                    />
                    <line
                      y2={-c.r * 0.5}
                      strokeWidth={12}
                      transform={`rotate(${n1(g * 6 * c.d)})`}
                    />
                  </g>
                ))}

              {/* Season 2: timeline branches growing from the floor and the sides */}
              {act === 2 &&
                !isLast &&
                [-1, 1].map((s) => {
                  const x0 = 540 + s * 540;
                  const grow = clamp01(frame / Math.max(8, duration * 0.8));
                  return (
                    <g key={s} strokeDasharray="1 1">
                      {[
                        `M${x0} 1900 C${x0 - s * 210} 1600 ${x0 + s * 30} 1300 ${x0 - s * 120} 980`,
                        `M${x0 - s * 70} 1500 C${x0 - s * 260} 1380 ${x0 - s * 130} 1180 ${x0 - s * 250} 1050`,
                        `M${x0 - s * 40} 1230 C${x0 + s * 40} 1000 ${x0 - s * 180} 780 ${x0 - s * 30} 520`,
                      ].map((d, i) => (
                        <path
                          key={i}
                          d={d}
                          pathLength={1}
                          fill="none"
                          stroke={i === 2 ? GOLD : pal.main}
                          strokeWidth={9}
                          strokeLinecap="round"
                          strokeDashoffset={1 - clamp01(grow * 1.4 - i * 0.15)}
                          opacity={0.85}
                        />
                      ))}
                    </g>
                  );
                })}

              {/* shockwave on the drop */}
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
                    stroke={GOLD}
                    strokeWidth={5}
                  />
                </g>
              )}

              {/* daggers flying across top and bottom, away from the face */}
              {!isLast &&
                dagAge >= 0 &&
                [0, 1].map((k) => {
                  const dir =
                    (Math.floor(dagNo / DAGGER_EVERY) + k) % 2 === 0 ? 1 : -1;
                  const p = dagAge / DAGGER_LIFE;
                  return (
                    <Dagger
                      key={k}
                      x={540 - dir * 800 + dir * p * 1600}
                      y={k === 0 ? 420 - p * 90 : 1520 + p * 90}
                      rot={(dir > 0 ? 0 : 180) + (k === 0 ? -5 : 5) * dir}
                      s={1.9}
                    />
                  );
                })}

              {/* floating seidr shards */}
              {Array.from({ length: 34 }, (_, i) => {
                const speed = 3 + (i % 5) * 1.7;
                const y =
                  2000 - ((g * speed + random(`em-${i}`) * 2100) % 2120);
                const x =
                  random(`emx-${i}`) * 1080 + Math.sin(g * 0.05 + i) * 40;
                const s = 5 + (i % 4) * 3 + drop * 4;
                const flip = Math.abs(Math.cos(g * 0.12 + i));
                return (
                  <path
                    key={i}
                    d={`M0 ${n1(-s * 1.6)} L${n1(s * flip)} 0 L0 ${n1(s * 1.6)} L${n1(-s * flip)} 0 Z`}
                    transform={`translate(${n1(x)} ${n1(y)})`}
                    fill={i % 3 === 0 ? GOLD : pal.main}
                    opacity={0.8}
                  />
                );
              })}

              {/* finale: Yggdrasil of timelines + time rings + the horns */}
              {isLast && (
                <g>
                  {Array.from({ length: 12 }, (_, i) => {
                    const s = i % 2 ? 1 : -1;
                    const k = Math.floor(i / 2);
                    const grow = clamp01(frame / 40 - k * 0.08);
                    const d = `M540 1980 C${540 + s * (60 + k * 40)} 1720 ${540 + s * (640 - k * 25)} ${1760 - k * 90} ${540 + s * (505 - k * 8)} ${1390 - k * 190} S${540 + s * (560 - k * 45)} ${1000 - k * 190} ${540 + s * (480 - k * 70)} ${860 - k * 165}`;
                    return (
                      <path
                        key={i}
                        d={d}
                        pathLength={1}
                        fill="none"
                        stroke={k % 3 === 2 ? GOLD : pal.main}
                        strokeWidth={11 - k}
                        strokeLinecap="round"
                        strokeDasharray="1 1"
                        strokeDashoffset={1 - grow}
                        opacity={0.75 + kick * 0.25}
                      />
                    );
                  })}
                  <g transform="translate(540 960)" fill="none">
                    {[0, 1, 2].map((k) => (
                      <ellipse
                        key={k}
                        rx={525}
                        ry={150 + k * 40}
                        stroke={k === 1 ? GOLD : pal.main}
                        strokeWidth={4}
                        strokeDasharray={k === 2 ? "3 24" : undefined}
                        transform={`rotate(${n1(g * (0.5 + k * 0.25) * (k % 2 ? -1 : 1) + k * 60)})`}
                        opacity={0.4 + kick * 0.35}
                      />
                    ))}
                  </g>
                  <Horns
                    x={540}
                    y={330}
                    s={1.15 + kick * 0.08}
                    op={clamp01((frame - 12) / 14) * 0.95}
                  />
                </g>
              )}
            </svg>
          </AbsoluteFill>

          {/* flash on drop and image impact */}
          <AbsoluteFill
            style={{
              background: pal.core,
              mixBlendMode: "screen",
              opacity: Math.min(
                0.42,
                (isDrop && hitAge < 3 ? 0.28 - hitAge * 0.09 : 0) +
                  (impactAge >= 0 && impactAge < 4
                    ? 0.2 * HIT_POW[incType] * (1 - impactAge / 4)
                    : 0),
              ),
            }}
          />
        </AbsoluteFill>
      </AbsoluteFill>

      {/* transition light, outside the clip */}
      {wipe && (
        <svg
          width="1080"
          height="1920"
          viewBox="0 0 1080 1920"
          style={{ position: "absolute" }}
        >
          <TransitionFx type={incType} t={t} index={index} pal={pal} />
        </svg>
      )}

      {/* watermark + progress (hidden once the next cut takes over) */}
      {frame < duration || isLast ? (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <div
            style={{
              position: "absolute",
              left: SAFE.left,
              top: SAFE.top,
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "10px 24px 10px 16px",
              backgroundColor: "rgba(2,8,6,0.8)",
              borderLeft: `5px solid ${accent}`,
            }}
          >
            <svg width="44" height="44" viewBox="-110 -180 220 250">
              <Horns x={0} y={0} s={1} />
            </svg>
            <span
              style={{
                fontFamily,
                fontWeight: 700,
                fontSize: 34,
                letterSpacing: 5,
                color: WHITE,
                lineHeight: 1,
                textShadow: `0 0 14px ${accent}`,
              }}
            >
              {brand.name}
            </span>
          </div>
          <ProgressBar
            progress={(g / Math.max(1, totalFrames)) * 100}
            accent={accent}
            height={5}
          />
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const LokiGloriousPurpose: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={VOID} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
