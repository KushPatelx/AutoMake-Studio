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
import { loadFont } from "@remotion/google-fonts/Oswald";

const { fontFamily } = loadFont("normal", {
  weights: ["700"],
  subsets: ["latin"],
});

// ============================================================================
// SANJI: BLACK LEG
// ACT 0 The Cook (Baratie)      -> warm gold, sea blue, smoke
// ACT 1 Diable Jambe            -> the leg catches fire
// ACT 2 Stealth Black (Germa)   -> cold violet, he vanishes and reappears
// ACT 3 Ifrit Jambe (Wano)      -> blue inferno
// Cuts are clean splits and slide-ins, each one trailed by sparks.
// ============================================================================
const VOID = "#040306";
const WHITE = "#FFFFFF";
const GOLD = "#FFC54A";

const ACTS = [
  {
    main: "#FFB43C",
    deep: "#3A1B02",
    core: "#FFF3D6",
    hot: "#FF7A18",
    alt: "#2FB6FF",
  },
  {
    main: "#FF5A14",
    deep: "#450802",
    core: "#FFF0C4",
    hot: "#FF1E0A",
    alt: "#FFD23C",
  },
  {
    main: "#8F6BFF",
    deep: "#12062E",
    core: "#EFE9FF",
    hot: "#4A1FD1",
    alt: "#3CF2FF",
  },
  {
    main: "#22A8FF",
    deep: "#021B48",
    core: "#EAFBFF",
    hot: "#1B4BFF",
    alt: "#8FFFF0",
  },
];
type Palette = (typeof ACTS)[number];

const GRADES = [
  "contrast(1.14) saturate(1.1) sepia(0.14)",
  "contrast(1.2) saturate(1.25)",
  "contrast(1.3) saturate(0.7)",
  "contrast(1.22) saturate(1.18)",
];

const OVERLAP_FRAMES = 15;
const DROP_EVERY = 4; // every Nth beat is a drop, match to your track
const SURPRISE_EVERY = 6; // 3D orbit shot, only occasionally

// ----- split transitions -----
// 0 diagonal split   | 1 twin vertical    | 2 twin horizontal | 3 triple columns
// 4 diagonal slats   | 5 X split          | 6 3D doors        | 7 zig-zag split
// 8 stealth ribbons  | 9 fire wall (new act)
// slide-ins: 10 from right | 11 from left | 12 from bottom | 13 from top
const ORDERS = [
  [10, 0, 11, 2, 12, 1],
  [3, 10, 5, 13, 0, 11, 4],
  [11, 8, 12, 7, 10],
  [12, 5, 10, 3, 11, 6, 13, 0],
];

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
// long soft ease for the splits: gentle start, fast middle, feather landing
const glide = (t: number) =>
  t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
const n1 = (v: number) => v.toFixed(1);
const rad = (d: number) => (d * Math.PI) / 180;

const actAt = (i: number, total: number) => {
  if (total <= 1) return 3;
  const r = i / (total - 1);
  return r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.75 ? 2 : 3;
};
const isIgnite = (i: number, total: number) =>
  i > 0 && (i === total - 1 || actAt(i, total) !== actAt(i - 1, total));
const isSurprise = (i: number, total: number) =>
  i > 0 && i % SURPRISE_EVERY === 4 && !isIgnite(i, total);
const typeAt = (i: number, total: number) => {
  if (isIgnite(i, total)) return 9;
  const act = actAt(i, total);
  let k = 0;
  for (let j = 1; j < i; j++)
    if (actAt(j, total) === act && !isIgnite(j, total)) k++;
  return ORDERS[act][k % ORDERS[act].length];
};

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

const polar = (x: number, y: number, r: number, deg: number) =>
  `${n1(x + Math.cos(rad(deg)) * r)} ${n1(y + Math.sin(rad(deg)) * r)}`;

const arc = (x: number, y: number, r: number, a0: number, a1: number) =>
  "M" +
  Array.from({ length: 25 }, (_, i) =>
    polar(x, y, r, a0 + ((a1 - a0) * i) / 24),
  ).join(" L");

const circle = (x: number, y: number, r: number) =>
  `M${n1(x - r)} ${n1(y)} a${n1(r)} ${n1(r)} 0 1 0 ${n1(r * 2)} 0 a${n1(r)} ${n1(r)} 0 1 0 ${n1(-r * 2)} 0 Z`;

// thin blade of light, sharp at both ends
const Blade: React.FC<{
  a: number[];
  b: number[];
  w: number;
  pal: Palette;
  op?: number;
  p?: number;
}> = ({ a, b, w, pal, op = 1, p = 1 }) => {
  const ex = a[0] + (b[0] - a[0]) * p;
  const ey = a[1] + (b[1] - a[1]) * p;
  const len = Math.hypot(ex - a[0], ey - a[1]) || 1;
  const nx = -(ey - a[1]) / len;
  const ny = (ex - a[0]) / len;
  const mx = (a[0] + ex) / 2;
  const my = (a[1] + ey) / 2;
  const lens = (k: number) =>
    `M${n1(a[0])} ${n1(a[1])} Q${n1(mx + nx * w * k)} ${n1(my + ny * w * k)} ${n1(ex)} ${n1(ey)} Q${n1(mx - nx * w * k)} ${n1(my - ny * w * k)} ${n1(a[0])} ${n1(a[1])} Z`;
  return (
    <g opacity={op}>
      <path d={lens(9)} fill={pal.hot} opacity={0.13} />
      <path d={lens(4)} fill={pal.main} opacity={0.3} />
      <path d={lens(1.6)} fill={pal.main} opacity={0.9} />
      <path d={lens(0.55)} fill={pal.core} />
    </g>
  );
};

// soft glowing arc made of stacked strokes
const Sweep: React.FC<{ d: string; pal: Palette; w?: number; op?: number }> = ({
  d,
  pal,
  w = 1,
  op = 1,
}) => (
  <g fill="none" strokeLinecap="round" opacity={op}>
    <path d={d} stroke={pal.hot} strokeWidth={46 * w} opacity={0.1} />
    <path d={d} stroke={pal.main} strokeWidth={18 * w} opacity={0.25} />
    <path d={d} stroke={pal.main} strokeWidth={6 * w} opacity={0.8} />
    <path d={d} stroke={pal.core} strokeWidth={2.2 * w} />
  </g>
);

// ----- split pieces: polygon, where it comes from, how it turns -----
type Piece = {
  pts: number[][];
  from: number[];
  ry?: number;
  rz?: number;
  delay?: number;
  origin?: string;
};
const box = (x0: number, y0: number, x1: number, y1: number) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const ZIG = [
  [600, -2],
  [470, 330],
  [640, 640],
  [450, 960],
  [630, 1280],
  [460, 1600],
  [560, 1922],
];

const piecesFor = (type: number): Piece[] | null => {
  if (type === 0)
    return [
      {
        pts: [
          [0, 0],
          [1081, 0],
          [1081, 731],
          [0, 1191],
        ],
        from: [-1150, 490],
      },
      {
        pts: [
          [0, 1189],
          [1081, 729],
          [1081, 1920],
          [0, 1920],
        ],
        from: [1150, -490],
      },
    ];
  if (type === 1)
    return [
      { pts: box(0, 0, 541, 1920), from: [0, -1920] },
      { pts: box(539, 0, 1080, 1920), from: [0, 1920] },
    ];
  if (type === 2)
    return [
      { pts: box(0, 0, 1080, 961), from: [-1080, 0] },
      { pts: box(0, 959, 1080, 1920), from: [1080, 0] },
    ];
  if (type === 3)
    return [0, 1, 2].map((i) => ({
      pts: box(i * 360 - 1, 0, (i + 1) * 360 + 1, 1920),
      from: [0, i % 2 ? 1920 : -1920],
      delay: i * 0.09,
    }));
  if (type === 4)
    // five slats cut on a slant
    return [0, 1, 2, 3, 4].map((i) => {
      const y = -240 + i * 480;
      const s = i % 2 ? 1 : -1;
      return {
        pts: [
          [0, y + 239],
          [1080, y - 1],
          [1080, y + 481],
          [0, y + 721],
        ],
        from: [s * 1150, -s * 255],
        delay: i * 0.055,
      };
    });
  if (type === 5)
    return [
      {
        pts: [
          [-2, -2],
          [1082, -2],
          [540, 961],
        ],
        from: [0, -1100],
      },
      {
        pts: [
          [1082, -2],
          [1082, 1922],
          [539, 960],
        ],
        from: [760, 0],
        delay: 0.07,
      },
      {
        pts: [
          [1082, 1922],
          [-2, 1922],
          [540, 959],
        ],
        from: [0, 1100],
      },
      {
        pts: [
          [-2, 1922],
          [-2, -2],
          [541, 960],
        ],
        from: [-760, 0],
        delay: 0.07,
      },
    ];
  if (type === 6)
    return [
      {
        pts: box(0, 0, 541, 1920),
        from: [-120, 0],
        ry: 92,
        origin: "0px 960px",
      },
      {
        pts: box(539, 0, 1080, 1920),
        from: [120, 0],
        ry: -92,
        origin: "1080px 960px",
      },
    ];
  if (type === 7)
    return [
      {
        pts: [[-2, -2], ...ZIG.map((p) => [p[0] + 1, p[1]]), [-2, 1922]],
        from: [-820, -260],
        rz: -7,
      },
      {
        pts: [[1082, -2], ...ZIG.map((p) => [p[0] - 1, p[1]]), [1082, 1922]],
        from: [820, 260],
        rz: -7,
      },
    ];
  // full-image slide-ins with a slight tilt that settles
  if (type >= 10) {
    const from = [
      [1080, 0],
      [-1080, 0],
      [0, 1920],
      [0, -1920],
    ][type - 10];
    return [
      { pts: box(0, 0, 1080, 1920), from, rz: [5, -5, 3, -3][type - 10] },
    ];
  }
  if (type === 8)
    return Array.from({ length: 8 }, (_, i) => ({
      pts: box(0, i * 240 - 1, 1080, (i + 1) * 240 + 1),
      from: [(i % 2 ? 1 : -1) * (520 + (i % 3) * 200), 0],
      delay: (i % 4) * 0.06,
    }));
  return null;
};

// progress of one piece, 0 = far away, 1 = locked
const pieceK = (pc: Piece, t: number) =>
  glide(clamp01((t - (pc.delay || 0)) / (1 - (pc.delay || 0))));

// blade lines that trace each split
const SEAMS: number[][][][] = [
  [
    [
      [-60, 1216],
      [1140, 704],
    ],
  ],
  [
    [
      [540, -60],
      [540, 1980],
    ],
  ],
  [
    [
      [-60, 960],
      [1140, 960],
    ],
  ],
  [
    [
      [360, -60],
      [360, 1980],
    ],
    [
      [720, 1980],
      [720, -60],
    ],
  ],
  [1, 2, 3, 4].map((i) => [
    [-60, i * 480 + 13],
    [1140, i * 480 - 253],
  ]),
  [
    [
      [-60, -107],
      [1140, 2027],
    ],
    [
      [1140, -107],
      [-60, 2027],
    ],
  ],
  [
    [
      [540, -60],
      [540, 1980],
    ],
  ],
  ZIG.slice(0, -1).map((p, i) => [p, ZIG[i + 1]]),
  [1, 3, 5, 7].map((i) => [
    [-60, i * 240],
    [1140, i * 240],
  ]),
];

// light drawn on top of each transition
const TransitionFx: React.FC<{
  type: number;
  t: number;
  index: number;
  pal: Palette;
}> = ({ type, t, index, pal }) => {
  const draw = easeOut(clamp01(t / 0.3));
  const fade = t < 0.6 ? 1 : 1 - easeIO(clamp01((t - 0.6) / 0.4));

  if (type === 9) return null; // the burning wall is drawn by <Fire />

  const seams = type < 10 ? SEAMS[type] || [] : [];
  return (
    <g opacity={fade}>
      {seams.map(([a, b], i) => (
        <Blade key={i} a={a} b={b} w={type === 7 ? 8 : 13} pal={pal} p={draw} />
      ))}
      {/* sparks thrown off the cut */}
      {seams.length > 0 &&
        Array.from({ length: 36 }, (_, i) => {
          const [a, b] = seams[i % seams.length];
          const q = random(`sq-${index}-${i}`);
          const x =
            a[0] +
            (b[0] - a[0]) * q +
            (random(`sx-${index}-${i}`) - 0.5) * 520 * easeOut(t);
          const y =
            a[1] +
            (b[1] - a[1]) * q +
            (random(`sy-${index}-${i}`) - 0.5) * 420 * easeOut(t) +
            t * t * 200;
          return (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={1.5 + (i % 4)}
              fill={i % 3 ? pal.main : pal.core}
            />
          );
        })}
    </g>
  );
};

// ----- procedural fire: turbulent noise painted pixel by pixel -----
const LATTICE = (() => {
  let a = 1337;
  return Float32Array.from({ length: 65536 }, () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  });
})();
const noise = (x: number, y: number) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number) => LATTICE[((j & 255) << 8) | (i & 255)];
  const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx;
  const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
  return a + (b - a) * sy;
};
const fbm = (x: number, y: number, octaves: number) => {
  let v = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    v += noise(x, y) * amp;
    norm += amp;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 9.7;
    amp *= 0.55;
  }
  return v / norm;
};

// heat -> colour: [position, r, g, b, alpha]
const HEAT: number[][][] = [
  [
    [0, 0, 0, 0, 0],
    [0.25, 90, 30, 0, 50],
    [0.55, 220, 100, 10, 150],
    [0.8, 255, 175, 50, 215],
    [1, 255, 240, 200, 245],
  ],
  [
    [0, 0, 0, 0, 0],
    [0.22, 110, 8, 0, 80],
    [0.5, 225, 45, 0, 190],
    [0.75, 255, 130, 10, 230],
    [0.9, 255, 205, 70, 245],
    [1, 255, 248, 220, 255],
  ],
  [
    [0, 0, 0, 0, 0],
    [0.22, 35, 8, 90, 80],
    [0.5, 85, 40, 210, 180],
    [0.75, 150, 110, 255, 220],
    [1, 240, 232, 255, 250],
  ],
  [
    [0, 0, 0, 0, 0],
    [0.22, 0, 18, 110, 80],
    [0.5, 0, 75, 230, 190],
    [0.75, 20, 165, 255, 230],
    [0.9, 130, 235, 255, 245],
    [1, 245, 255, 255, 255],
  ],
];
const RAMPS = HEAT.map((stops) => {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    let k = 0;
    while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
    const m = (v - stops[k][0]) / (stops[k + 1][0] - stops[k][0]);
    for (let c = 0; c < 4; c++)
      lut[i * 4 + c] =
        stops[k][c + 1] + (stops[k + 1][c + 1] - stops[k][c + 1]) * m;
  }
  return lut;
});

const FW = 216;
const FH = 384;
// the ragged line where the fire wall burns; y is a fraction of the frame
const wallY = (u: number, edge: number, time: number) =>
  edge + (fbm(u * 5, time * 2.2, 3) - 0.5) * 0.14;

const Fire: React.FC<{
  act: number;
  g: number;
  height: number;
  sides: number;
  edge?: number;
  op?: number;
}> = ({ act, g, height, sides, edge, op = 1 }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(FW, FH);
    const lut = RAMPS[act];
    const time = g / 30;
    for (let px = 0; px < FW; px++) {
      const u = px / FW;
      const side = Math.pow(Math.abs(u - 0.5) * 2, 4);
      const reach = height + side * sides;
      const line = edge === undefined ? 0 : wallY(u, edge, time);
      for (let py = 0; py < FH; py++) {
        // h = distance above the burning base, measured in frame heights
        const h = edge === undefined ? 1 - py / FH : line - py / FH;
        const fall =
          edge === undefined ? h / reach : h > 0 ? h / 0.3 : -h / 0.07;
        if (fall > 1.6) continue;
        const v = 1 - py / FH;
        const warp = fbm(u * 4, v * 4 - time * 1.7, 2) - 0.5;
        const n = fbm(
          (u + warp * 0.2) * 9,
          (v + warp * 0.12) * 4.2 - time * 3.4,
          4,
        );
        let heat = (1 - fall) * 0.8 + (n - 0.5) * 2.3 + 0.04;
        if (edge === undefined) heat *= 0.84;
        if (heat <= 0.02) continue;
        const c = Math.min(255, Math.floor(heat * 255)) * 4;
        const o = (py * FW + px) * 4;
        img.data[o] = lut[c];
        img.data[o + 1] = lut[c + 1];
        img.data[o + 2] = lut[c + 2];
        img.data[o + 3] = lut[c + 3];
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [act, g, height, sides, edge]);
  return (
    <canvas
      ref={ref}
      width={FW}
      height={FH}
      style={{
        position: "absolute",
        width: 1080,
        height: 1920,
        mixBlendMode: "screen",
        opacity: op,
      }}
    />
  );
};

// ----- particle swish: sparks stream the same way each piece travels -----
const Swish: React.FC<{
  pieces: Piece[] | null;
  p: number;
  index: number;
  pal: Palette;
}> = ({ pieces, p, index, pal }) => {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 540, 960);
    ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    const count = 200;
    for (let i = 0; i < count; i++) {
      const rnd = (k: string) => random(`sw-${index}-${i}-${k}`);
      const life = 0.45 + rnd("l") * 0.3;
      const q = (p - rnd("d") * (1 - life)) / life;
      if (q <= 0 || q >= 1.15) continue;
      // direction of travel and starting area come from one of the pieces
      const pc = pieces ? pieces[i % pieces.length] : null;
      const len = pc ? Math.hypot(pc.from[0], pc.from[1]) : 0;
      const dx = pc && len ? -pc.from[0] / len : 0;
      const dy = pc && len ? -pc.from[1] / len : -1;
      const xs = pc ? pc.pts.map((v) => v[0]) : [0, 1080];
      const ys = pc ? pc.pts.map((v) => v[1]) : [0, 1920];
      const dist = 700 + rnd("s") * 900;
      const bx =
        Math.min(...xs) +
        rnd("x") * (Math.max(...xs) - Math.min(...xs)) -
        dx * dist * 0.55;
      const by =
        Math.min(...ys) +
        rnd("y") * (Math.max(...ys) - Math.min(...ys)) -
        dy * dist * 0.55;
      const curl = (rnd("c") - 0.5) * 240;
      const pos = (k: number) => {
        const e = easeOut(clamp01(k));
        const w = Math.sin(e * Math.PI) * curl;
        return [bx + dx * dist * e - dy * w, by + dy * dist * e + dx * w];
      };
      const alpha = Math.sin(Math.PI * clamp01(q / 1.15));
      const size = i % 11 === 0 ? 14 : 3 + rnd("z") * 4.5;
      // tapering tail made of short segments
      for (let j = 0; j < 6; j++) {
        const a = pos(q - j * 0.035);
        const b = pos(q - (j + 1) * 0.035);
        ctx.globalAlpha = alpha * (1 - j / 6) * (i % 11 === 0 ? 0.28 : 0.85);
        ctx.strokeStyle = j === 0 ? pal.core : j < 3 ? pal.main : pal.hot;
        ctx.lineWidth = size * (1 - j / 8);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      const head = pos(q);
      ctx.globalAlpha = alpha * 0.3;
      ctx.fillStyle = pal.main;
      ctx.beginPath();
      ctx.arc(head[0], head[1], size * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [pieces, p, index, pal]);
  return (
    <canvas
      ref={ref}
      width={540}
      height={960}
      style={{
        position: "absolute",
        width: 1080,
        height: 1920,
        mixBlendMode: "screen",
      }}
    />
  );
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
  const fire = act === 1 || act === 3;
  const accent = brand.color || GOLD;

  // ----- beat -----
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7) : 0;
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  // ----- transition state (never longer than the overlap) -----
  const incType = isFirst ? -1 : typeAt(index, total);
  const nxtType = isLast ? -1 : typeAt(index + 1, total);
  const T = Math.max(
    6,
    Math.min(OVERLAP_FRAMES - 1, Math.floor(duration * 0.65)),
  );
  const t = isFirst ? 1 : clamp01(frame / T);
  const wipe = t < 1;
  const side = index % 2 === 0 ? 1 : -1;
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);

  // soft hit when the pieces lock together
  const impactAge =
    incType < 0 ? -1 : frame - Math.round(T * (incType === 9 ? 0.4 : 0.8));
  const impact =
    impactAge >= 0 && impactAge < 18 ? Math.exp(-impactAge / 4.5) : 0;

  // the outgoing image only scales up, so no black gap can show
  const pieces = wipe && !isFirst ? piecesFor(incType) : null;
  let bright = 1;
  let enter: string | undefined;
  let clipPath: string | undefined;
  const edge = 1.3 - easeIO(t) * 1.75; // fire wall climbs from below to above the frame
  if (wipe && incType === 9) {
    const line = Array.from(
      { length: 28 },
      (_, i) =>
        `L${n1((i / 27) * 1080)} ${n1(wallY((i / 27) * 0.995, edge, g / 30) * 1920)}`,
    ).join(" ");
    clipPath = `path("M0 2600 ${line} L1080 2600 Z")`;
    enter = `scale(${(1 + (1 - easeOut(t)) * 0.2).toFixed(3)})`;
    bright = 1 + (1 - t) * 0.2;
  }
  let exitScale = 1;
  if (exit > 0) {
    exitScale = 1 + easeIO(exit) * (nxtType === 9 ? 0.2 : 0.12);
    bright *= 1 - exit * 0.4;
  }

  // ----- camera: full photo stays visible (resting scale below 1) -----
  const look = index % 5;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = 0.5 * u + 0.5 * easeOut(u); // keeps gliding, never stops dead
  const land = spring({
    frame,
    fps,
    config: { damping: 200, stiffness: 90, mass: 0.8 },
  });
  const settle = isFirst ? 0 : 1 - land;

  let cs = 0.92 + drift * 0.06;
  let cx = 0;
  let cy = 0;
  let cr = 0;
  if (isLast) cs = 0.87 + drift * 0.09;
  else if (look === 1) cs = 0.98 - drift * 0.06;
  else if (look === 2) {
    cs = 0.94;
    cx = (-30 + drift * 60) * side;
  } else if (look === 3) {
    cs = 0.94;
    cy = 36 - drift * 72;
  } else if (look === 4) {
    cs = 0.93;
    cr = (2.4 - drift * 4.8) * side;
  }

  // ----- shake: damped wave, one direction per beat (strong, not jittery) -----
  const dirA = random(`sj-dir-${beatNo}`) * Math.PI * 2;
  const power = isDrop ? 34 : 7;
  const thump =
    Math.sin(hitAge * 1.15) * Math.exp(-hitAge / (isDrop ? 5.5 : 3.2)) * 1.35;
  const hitWave = impactAge >= 0 ? Math.sin(impactAge * 1.1) * impact * 18 : 0;
  const shakeX = Math.cos(dirA) * thump * power + hitWave * 0.55 * side;
  const shakeY = (Math.sin(dirA) * 0.6 + 0.6) * thump * power + hitWave;
  const shakeR =
    thump * (isDrop ? 1.5 : 0.35) * (beatNo % 2 ? 1 : -1) +
    hitWave * 0.03 * side;
  const punch = kick * 0.022 + drop * 0.055 + impact * 0.03 - build * 0.03;

  const surprise = !isFirst && !isLast && isSurprise(index, total);
  const camX = cx + shakeX;
  const camY = cy + shakeY - settle * 50 + Math.sin(g * 0.07 + index) * 5;
  const camR = cr + shakeR + settle * 4 * side;
  const orbitY = surprise ? (-19 + easeIO(u) * 38) * side : settle * 10 * side;
  const orbitX = surprise ? 8 - drift * 16 : 0;
  const camScale = (surprise ? 0.85 + drift * 0.05 : cs) + punch;
  const camTransform = `perspective(1500px) translate(${n1(camX)}px, ${n1(camY)}px) rotateX(${n1(orbitX)}deg) rotateY(${n1(orbitY)}deg) rotate(${camR.toFixed(2)}deg) scale(${camScale.toFixed(4)})`;

  const grade = `${GRADES[act]} brightness(${(1 + kick * 0.07 + drop * 0.09 + impact * 0.08 - build * 0.16).toFixed(2)})`;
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
  const split = drop * 34 + impact * 26;
  // split cut on every drop: the frame parts along a line and seals again
  const cut =
    isDrop && hitAge < 12 && !wipe && !isLast && frame < duration ? hitAge : -1;
  const slide =
    cut >= 0
      ? Math.pow(Math.sin(Math.PI * Math.sqrt(clamp01(cut / 12))), 2) * 90
      : 0;
  const cutStyle = Math.floor(beatNo / DROP_EVERY) % 3; // diagonal, centre, three columns
  const cutParts =
    cutStyle === 0
      ? [
          { clip: "polygon(0 0, 100% 0, 100% 38%, 0 62%)", x: 1, y: -0.43 },
          {
            clip: "polygon(0 62%, 100% 38%, 100% 100%, 0 100%)",
            x: -1,
            y: 0.43,
          },
        ]
      : cutStyle === 1
        ? [
            { clip: "inset(0 50% 0 0)", x: 0, y: -1.3 },
            { clip: "inset(0 0 0 50%)", x: 0, y: 1.3 },
          ]
        : [
            { clip: "inset(0 66.6% 0 0)", x: 0, y: 1 },
            { clip: "inset(0 33.3% 0 33.3%)", x: 0, y: -1 },
            { clip: "inset(0 0 0 66.6%)", x: 0, y: 1 },
          ];
  const cutLines =
    cutStyle === 0
      ? [
          [
            [-60, 1216],
            [1140, 704],
          ],
        ]
      : cutStyle === 1
        ? [
            [
              [540, -60],
              [540, 1980],
            ],
          ]
        : [
            [
              [360, -60],
              [360, 1980],
            ],
            [
              [720, 1980],
              [720, -60],
            ],
          ];

  const picture = (
    <AbsoluteFill style={{ backgroundColor: VOID, overflow: "hidden" }}>
      {/* quarter-res blurred backdrop fills the edges for any aspect ratio */}
      <AbsoluteFill
        style={{
          transform: `translate(${n1(-camX * 0.4)}px, ${n1(-camY * 0.4)}px) scale(1.3)`,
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
          {photo("blur(6px) brightness(0.36) saturate(1.3)", {
            objectFit: "cover",
          })}
        </div>
      </AbsoluteFill>

      {/* HERO */}
      <AbsoluteFill style={{ transform: camTransform }}>
        {surprise &&
          [3, 2, 1].map((k) => (
            <AbsoluteFill
              key={k}
              style={{
                opacity: 0.5 - k * 0.11,
                transform: `translate(${n1(-orbitY * k * 2.3)}px, ${n1(orbitX * k * 2.3)}px) scale(${1 + k * 0.014})`,
              }}
            >
              {photo(tint([0, 320, 170, 230][act]))}
            </AbsoluteFill>
          ))}

        {photo(grade)}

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
              {photo(tint(s < 0 ? -30 : 170))}
            </AbsoluteFill>
          ))}

        {cut >= 0 && (
          <AbsoluteFill style={{ backgroundColor: VOID }}>
            {cutParts.map((c, i) => (
              <AbsoluteFill
                key={i}
                style={{
                  clipPath: c.clip,
                  transform: `translate(${n1(slide * c.x * side)}px, ${n1(slide * c.y * side)}px)`,
                }}
              >
                {photo(grade)}
              </AbsoluteFill>
            ))}
          </AbsoluteFill>
        )}

        {/* Stealth Black: he flickers out of sight for a moment */}
        {act === 2 &&
          isDrop &&
          hitAge < 8 &&
          Array.from({ length: 5 }, (_, i) => {
            const top = random(`gh-${beatNo}-${i}`) * 90;
            return (
              <AbsoluteFill
                key={i}
                style={{
                  clipPath: `inset(${n1(top)}% 0 ${n1(94 - top)}% 0)`,
                  transform: `translateX(${n1((i % 2 ? 1 : -1) * (1 - hitAge / 8) * 130)}px)`,
                }}
              >
                {photo(tint(200))}
              </AbsoluteFill>
            );
          })}
      </AbsoluteFill>

      {/* act colour on the edges only */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at 50% 45%, transparent 52%, ${pal.deep}99 80%, ${VOID}EE 100%)`,
          opacity: 0.88 + drop * 0.12,
        }}
      />

      {/* coloured light breathing from below and the top corner */}
      <AbsoluteFill
        style={{
          mixBlendMode: "screen",
          opacity: 0.55 + kick * 0.2 + drop * 0.25,
          background: `radial-gradient(ellipse 75% 34% at ${n1(50 + Math.sin(g * 0.04) * 14)}% 104%, ${pal.main}B0, ${pal.hot}40 55%, transparent 100%), radial-gradient(ellipse 55% 26% at ${side > 0 ? 100 : 0}% ${n1(8 + Math.sin(g * 0.03 + index) * 5)}%, ${pal.hot}70, transparent 100%)`,
        }}
      />

      <AbsoluteFill style={{ mixBlendMode: "screen" }}>
        <svg width="1080" height="1920" viewBox="0 0 1080 1920">
          <defs>
            <radialGradient id={`dot-${index}`}>
              <stop offset="0%" stopColor={pal.core} stopOpacity="0.9" />
              <stop offset="35%" stopColor={pal.main} stopOpacity="0.45" />
              <stop offset="100%" stopColor={pal.main} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* silk smoke ribbons: the cook's smoke, which turns into heat */}
          {!fire &&
            [0, 1, 2, 3].map((i) => {
              const x0 = i < 2 ? 30 + i * 85 : 965 + (i - 2) * 85;
              const d =
                "M" +
                Array.from({ length: 30 }, (_, j) => {
                  const k = j / 29;
                  return `${n1(x0 + Math.sin(k * 7 - g * (fire ? 0.12 : 0.06) + i * 2.2) * (14 + k * 95))} ${n1(1970 - k * (1150 + i * 130))}`;
                }).join(" L");
              return (
                <g
                  key={i}
                  fill="none"
                  stroke={fire ? pal.main : act === 2 ? pal.alt : "#EDE6DA"}
                  strokeLinecap="round"
                >
                  <path d={d} strokeWidth={54} opacity={0.045} />
                  <path d={d} strokeWidth={18} opacity={0.08} />
                  <path d={d} strokeWidth={2.5} opacity={0.4 + kick * 0.25} />
                </g>
              );
            })}

          {/* embers in three depths */}
          {Array.from({ length: 52 }, (_, i) => {
            const depth = i % 3;
            const speed = 2 + depth * 3 + (i % 5) * 0.5;
            const y = 2000 - ((g * speed + random(`em-${i}`) * 2100) % 2120);
            const x =
              random(`emx-${i}`) * 1080 +
              Math.sin(g * 0.035 + i) * (26 + depth * 18);
            if (i % 9 === 0)
              return (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={22 + depth * 14 + drop * 8}
                  fill={`url(#dot-${index})`}
                  opacity={0.42}
                />
              );
            const len = (fire ? 7 + depth * 9 : 2) * (1 + drop);
            return (
              <line
                key={i}
                x1={x}
                y1={y}
                x2={x - Math.sin(g * 0.035 + i) * 5}
                y2={y + len}
                stroke={i % 4 ? pal.main : pal.core}
                strokeWidth={1.6 + depth * 1.3}
                strokeLinecap="round"
                opacity={0.45 + depth * 0.22}
              />
            );
          })}

          {/* 3D light rings circling him, on surprise shots and the finale */}
          {(surprise || isLast) && (
            <g fill="none">
              {[0, 1, 2].map((k) => {
                const spin = g * (2.2 + k * 0.7) * (k % 2 ? -1 : 1) + k * 120;
                const ry = 120 + k * 36;
                const cyR = 1330 - k * 90;
                const pts = Array.from({ length: 30 }, (_, i) => {
                  const a = rad(spin + i * 6);
                  return `${n1(540 + Math.cos(a) * (545 - k * 30))} ${n1(cyR + Math.sin(a) * ry)}`;
                });
                return (
                  <Sweep
                    key={k}
                    d={"M" + pts.join(" L")}
                    pal={pal}
                    w={0.8}
                    op={isLast ? clamp01((frame - T) / 14) : 1}
                  />
                );
              })}
            </g>
          )}

          {/* Germa hex traces on the edges */}
          {act === 2 &&
            Array.from({ length: 14 }, (_, i) => {
              const x = i % 2 ? 1010 - (i % 4) * 22 : 70 + (i % 4) * 22;
              const y = 140 + i * 128;
              const d =
                "M" +
                Array.from({ length: 6 }, (_, j) =>
                  polar(x, y, 70, j * 60 + 30),
                ).join(" L") +
                " Z";
              return (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke={i % 3 ? pal.main : pal.alt}
                  strokeWidth={2}
                  opacity={
                    (Math.sin(g * 0.14 + i * 1.3) + 1) * 0.26 + kick * 0.15
                  }
                />
              );
            })}

          {/* anamorphic flare on the beat */}
          <g opacity={kick * 0.35 + drop * 0.55}>
            <ellipse
              cx={540}
              cy={side > 0 ? 340 : 1580}
              rx={720}
              ry={4}
              fill={pal.core}
            />
            <ellipse
              cx={540}
              cy={side > 0 ? 340 : 1580}
              rx={560}
              ry={22}
              fill={pal.main}
              opacity={0.3}
            />
          </g>

          {/* blades of the split cut */}
          {cut >= 0 &&
            cutLines.map(([a, b], i) => (
              <Blade
                key={i}
                a={a}
                b={b}
                w={12}
                pal={pal}
                p={easeOut(clamp01((cut + 1) / 4))}
                op={1 - easeIn(cut / 12)}
              />
            ))}

          {/* finale: wings of blue light and two sealing arcs */}
          {isLast && (
            <g>
              {Array.from({ length: 14 }, (_, i) => {
                const s = i % 2 ? 1 : -1;
                const k = Math.floor(i / 2);
                const grow = easeOut(clamp01((frame - T - k * 2) / 18));
                const a = [540 + s * 330, 1420 - k * 70];
                const b = [
                  540 + s * (600 - k * 6),
                  1420 - k * 205 + Math.sin(g * 0.08 + k) * 22,
                ];
                return grow > 0 ? (
                  <Blade
                    key={i}
                    a={a}
                    b={b}
                    w={13 - k}
                    pal={pal}
                    p={grow}
                    op={0.75 + kick * 0.25}
                  />
                ) : null;
              })}
              <Sweep
                d={arc(
                  540,
                  760,
                  520,
                  200,
                  200 + 140 * easeIO(clamp01((frame - T - 6) / 20)),
                )}
                pal={pal}
                w={1.5}
              />
              <Sweep
                d={arc(
                  540,
                  1160,
                  520,
                  20,
                  20 + 140 * easeIO(clamp01((frame - T - 10) / 20)),
                )}
                pal={pal}
                w={1.5}
              />
            </g>
          )}
        </svg>
      </AbsoluteFill>

      {/* fine film grain */}
      <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.14 }}>
        <svg
          width="270"
          height="480"
          style={{ transform: "scale(4)", transformOrigin: "0 0" }}
        >
          <filter
            id={`grain-${index}`}
            filterUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="270"
            height="480"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="1"
              seed={g % 61}
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="270" height="480" filter={`url(#grain-${index})`} />
        </svg>
      </AbsoluteFill>

      {/* soft flash on the drop and when pieces lock */}
      <AbsoluteFill
        style={{
          background: pal.core,
          mixBlendMode: "screen",
          opacity: Math.min(
            0.34,
            (isDrop && hitAge < 6 ? 0.22 * (1 - hitAge / 6) : 0) +
              impact * (incType === 9 ? 0.1 : 0.12),
          ),
        }}
      />
    </AbsoluteFill>
  );

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        backgroundColor: isFirst ? VOID : "transparent",
      }}
    >
      <AbsoluteFill
        style={{
          transform:
            exitScale !== 1 ? `scale(${exitScale.toFixed(3)})` : undefined,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
        }}
      >
        {pieces ? (
          pieces.map((pc, i) => {
            const k = pieceK(pc, t);
            const before = pieceK(pc, Math.max(0, t - 0.09));
            const earlier = pieceK(pc, Math.max(0, t - 0.17));
            const clip = `polygon(${pc.pts.map((p) => `${p[0]}px ${p[1]}px`).join(", ")})`;
            const move = (v: number) =>
              `perspective(1800px) translate(${n1(pc.from[0] * (1 - v))}px, ${n1(pc.from[1] * (1 - v))}px) rotateY(${n1((pc.ry || 0) * (1 - v))}deg) rotate(${n1((pc.rz || 0) * (1 - v))}deg)`;
            return (
              <React.Fragment key={i}>
                {/* motion trail while the piece is moving fast */}
                {before - earlier > 0.04 && (
                  <AbsoluteFill
                    style={{
                      transform: move(earlier),
                      transformOrigin: pc.origin,
                      opacity: 0.18,
                    }}
                  >
                    <AbsoluteFill style={{ clipPath: clip }}>
                      {photo(grade)}
                    </AbsoluteFill>
                  </AbsoluteFill>
                )}
                {k - before > 0.04 && (
                  <AbsoluteFill
                    style={{
                      transform: move(before),
                      transformOrigin: pc.origin,
                      opacity: 0.32,
                    }}
                  >
                    <AbsoluteFill style={{ clipPath: clip }}>
                      {photo(grade)}
                    </AbsoluteFill>
                  </AbsoluteFill>
                )}
                <AbsoluteFill
                  style={{
                    transform: move(k),
                    transformOrigin: pc.origin,
                    opacity: clamp01(k * 6),
                  }}
                >
                  <AbsoluteFill style={{ clipPath: clip }}>
                    {picture}
                  </AbsoluteFill>
                </AbsoluteFill>
              </React.Fragment>
            );
          })
        ) : (
          <AbsoluteFill style={{ clipPath, transform: enter }}>
            {picture}
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      {/* real flames: once per scene, so splits stay fast */}
      {(fire || isLast) && (
        <Fire
          act={act}
          g={g}
          height={0.2 + kick * 0.025 + drop * 0.07}
          sides={isLast ? 0.42 : 0.22}
          op={(isFirst ? 1 : easeIO(t)) * (1 - exit)}
        />
      )}
      {wipe && incType === 9 && (
        <Fire act={act} g={g} height={0} sides={0} edge={edge} />
      )}

      {/* particles sweep in the direction of the image change */}
      {!isFirst && frame < T + 9 && (
        <Swish
          pieces={piecesFor(incType)}
          p={clamp01(frame / (T + 9))}
          index={index}
          pal={pal}
        />
      )}

      {/* blade light of the transition */}
      {!isFirst && wipe && (
        <svg
          width="1080"
          height="1920"
          viewBox="0 0 1080 1920"
          style={{ position: "absolute" }}
        >
          <defs>
            <radialGradient id={`burst-${index}`}>
              <stop offset="0%" stopColor={pal.core} stopOpacity="0.95" />
              <stop offset="40%" stopColor={pal.main} stopOpacity="0.5" />
              <stop offset="100%" stopColor={pal.hot} stopOpacity="0" />
            </radialGradient>
          </defs>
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
              padding: "12px 34px 12px 14px",
              background:
                "linear-gradient(100deg, rgba(6,5,9,0.94), rgba(6,5,9,0.72))",
              clipPath: "polygon(0 0, 100% 0, calc(100% - 24px) 100%, 0 100%)",
              borderBottom: `5px solid ${accent}`,
              transform: `translateX(${n1(-(1 - easeOut(clamp01((g - 4) / 16))) * 700)}px) scale(${(1 + drop * 0.04).toFixed(3)})`,
              transformOrigin: "left center",
            }}
          >
            <svg width="34" height="56" viewBox="0 0 34 56">
              <Blade a={[6, 52]} b={[28, 4]} w={5} pal={pal} />
            </svg>
            <span
              style={{
                fontFamily,
                fontWeight: 700,
                fontSize: Math.min(
                  40,
                  Math.round(620 / Math.max(1, brand.name.length)),
                ),
                letterSpacing: 5,
                color: WHITE,
                lineHeight: 1.2,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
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

export const SanjiBlackLeg: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={VOID} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
