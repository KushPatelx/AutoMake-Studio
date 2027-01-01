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

// CR7 SIUU STORM x AL NASSR PHONK: night blue, deep royal, hard yellow
const BLACK = "#03050C";
const ELECTRIC = "#2E7BFF";
const ROYAL = "#0B3FC4";
const GOLD = "#FFD21F";
const WHITE = "#F8FAFF";

const OVERLAP_FRAMES = 10;
// every Nth beat is treated as a drop; match this to the track
const DROP_EVERY = 4;

// 8 transitions, one per cut, repeating after 8
// 0 thunder split | 1 siuu slam | 2 triple slash | 3 knuckleball
// 4 shard assemble | 5 chilena whip-arc | 6 free-kick curve | 7 stadium shutter
// knuckleball comes early so even short edits get it
const ORDER = [1, 3, 0, 2, 5, 6, 4, 7];
const typeAt = (i: number) => ORDER[(Math.max(1, i) - 1) % ORDER.length];

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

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

const Lightning: React.FC<{
  pts: Pt[];
  w?: number;
  glow?: string;
  op?: number;
}> = ({ pts, w = 1, glow = ELECTRIC, op = 1 }) => (
  <g fill="none" strokeLinejoin="round" strokeLinecap="round" opacity={op}>
    <polyline
      points={str(pts)}
      stroke={glow}
      strokeWidth={30 * w}
      opacity={0.22}
    />
    <polyline
      points={str(pts)}
      stroke={GOLD}
      strokeWidth={11 * w}
      opacity={0.6}
    />
    <polyline points={str(pts)} stroke={WHITE} strokeWidth={3.5 * w} />
  </g>
);

// 3D football: 12 pentagon patches rotating on a shaded sphere
const PHI = 1.618;
const VERTS = [-1, 1]
  .flatMap((a) =>
    [-PHI, PHI].flatMap((b) => [
      [0, a, b],
      [a, b, 0],
      [b, 0, a],
    ]),
  )
  .map((v) => v.map((c) => c / Math.hypot(1, PHI)));

const Ball: React.FC<{
  id: string;
  x: number;
  y: number;
  r: number;
  rot: number;
}> = ({ id, x, y, r, rot }) => {
  const ax = (rot * Math.PI) / 180;
  const ay = ax * 0.6;
  const spin = ([px, py, pz]: number[]) => {
    const y1 = py * Math.cos(ax) - pz * Math.sin(ax);
    const z1 = py * Math.sin(ax) + pz * Math.cos(ax);
    return [
      px * Math.cos(ay) + z1 * Math.sin(ay),
      y1,
      -px * Math.sin(ay) + z1 * Math.cos(ay),
    ];
  };
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 100})`}>
      <defs>
        <radialGradient id={`ball-${id}`} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="60%" stopColor="#DDE6F0" />
          <stop offset="100%" stopColor="#4B5A70" />
        </radialGradient>
        <radialGradient id={`shade-${id}`} cx="32%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
          <stop offset="55%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0.75" />
        </radialGradient>
        <clipPath id={`clip-${id}`}>
          <circle r={100} />
        </clipPath>
      </defs>
      <circle r={122} fill={ELECTRIC} opacity={0.22} />
      <circle r={100} fill={`url(#ball-${id})`} />
      <g clipPath={`url(#clip-${id})`}>
        {VERTS.map((v, i) => {
          // two directions tangent to the sphere at this vertex
          const u0 = Math.abs(v[0]) < 0.8 ? [0, v[2], -v[1]] : [-v[2], 0, v[0]];
          const len = Math.hypot(...u0);
          const a = u0.map((c) => c / len);
          const b = [
            v[1] * a[2] - v[2] * a[1],
            v[2] * a[0] - v[0] * a[2],
            v[0] * a[1] - v[1] * a[0],
          ];
          const pts = Array.from({ length: 5 }, (_, k) => {
            const t = (k * Math.PI * 2) / 5;
            return spin(
              v.map(
                (c, j) => c + (a[j] * Math.cos(t) + b[j] * Math.sin(t)) * 0.36,
              ),
            );
          });
          if (spin(v)[2] < 0.05) return null;
          return (
            <polygon
              key={i}
              points={pts.map((q) => `${q[0] * 96},${q[1] * 96}`).join(" ")}
              fill="#0B1020"
              stroke={GOLD}
              strokeWidth={3}
            />
          );
        })}
      </g>
      <circle r={100} fill={`url(#shade-${id})`} />
      <circle r={99} fill="none" stroke={GOLD} strokeWidth={3.5} />
    </g>
  );
};

// shard grid for transition 4: jittered triangles that tile the frame
const shardPath = (index: number, t: number) => {
  const nx = 4;
  const ny = 6;
  const pt = (i: number, j: number): Pt => ({
    x:
      (i * 1080) / nx +
      (i > 0 && i < nx ? (random(`sx-${index}-${i}-${j}`) - 0.5) * 150 : 0),
    y:
      (j * 1920) / ny +
      (j > 0 && j < ny ? (random(`sy-${index}-${i}-${j}`) - 0.5) * 170 : 0),
  });
  const tris: Pt[][] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      tris.push([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1)]);
      tris.push([pt(i, j), pt(i + 1, j + 1), pt(i, j + 1)]);
    }
  }
  return tris
    .map((tri, k) => {
      const cx = (tri[0].x + tri[1].x + tri[2].x) / 3;
      const cy = (tri[0].y + tri[1].y + tri[2].y) / 3;
      const s =
        easeOut(clamp01(t * 1.7 - random(`sd-${index}-${k}`) * 0.7)) * 1.04;
      const q = tri.map(
        (p) =>
          `${(cx + (p.x - cx) * s).toFixed(1)} ${(cy + (p.y - cy) * s).toFixed(1)}`,
      );
      return `M${q[0]} L${q[1]} L${q[2]} Z`;
    })
    .join(" ");
};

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

// the glowing "7", traced over the 7 in the finale poster (1080x1920 space)
const SEVEN =
  "M218 311 L932 311 L928 482 L512 1468 L249 1450 L700 483 L218 483 Z";
// rough outline of the player in that poster, so the neon passes behind him.
// set to "" if the finale photo is a different one
const PLAYER =
  "M663 640 L720 650 L737 700 L730 750 L808 790 L830 880 L862 1040 L868 1100 L838 1105 L808 1000 L805 1180 L835 1190 L825 1240 L880 1390 L945 1495 L870 1500 L800 1360 L715 1185 L690 1170 L640 1185 L520 1400 L505 1495 L425 1500 L440 1440 L500 1320 L565 1180 L550 1170 L580 1050 L575 990 L545 1100 L515 1095 L520 1040 L535 900 L575 800 L655 750 L660 700 Z";

// big occasional crescent: how often (in beats) and how long it stays (frames)
const ARC_EVERY = 8;
const ARC_LIFE = 24;

const arcPoint = (q: number, dir: number) => {
  const m = 1 - q;
  const x =
    m * m * m * -200 +
    3 * m * m * q * 1150 +
    3 * m * q * q * 1220 +
    q * q * q * 60;
  const y =
    m * m * m * 1780 +
    3 * m * m * q * 1600 +
    3 * m * q * q * 520 +
    q * q * q * 260;
  return { x: dir > 0 ? x : 1080 - x, y };
};

// tapered blade between two positions on the curve
const crescent = (tail: number, head: number, width: number, dir: number) => {
  const up: string[] = [];
  const down: string[] = [];
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    const q = tail + (head - tail) * k;
    const a = arcPoint(Math.max(0, q - 0.01), dir);
    const b = arcPoint(Math.min(1, q + 0.01), dir);
    const p = arcPoint(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const w = (Math.sin(Math.PI * Math.pow(k, 1.3)) * width) / 2;
    const nx = (-(b.y - a.y) / len) * w;
    const ny = ((b.x - a.x) / len) * w;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

const BigArc: React.FC<{ age: number; no: number; accent: string }> = ({
  age,
  no,
  accent,
}) => {
  const dir = Math.floor(no / ARC_EVERY) % 2 === 0 ? 1 : -1;
  const headAt = (a: number) => easeOut(clamp01(a / (ARC_LIFE * 0.7)));
  const head = headAt(age);
  const tail = easeIO(clamp01((age - 6) / (ARC_LIFE - 6)));
  const fade = 1 - clamp01((age - ARC_LIFE * 0.7) / (ARC_LIFE * 0.3));
  return (
    <g>
      <g opacity={fade}>
        <polygon
          points={crescent(tail, head, 330, dir)}
          fill={ELECTRIC}
          opacity={0.22}
        />
        <polygon
          points={crescent(tail, head, 190, dir)}
          fill={ELECTRIC}
          opacity={0.55}
        />
        <polygon
          points={crescent(tail, head, 105, dir)}
          fill={accent}
          opacity={0.9}
        />
        <polygon points={crescent(tail, head, 38, dir)} fill={WHITE} />
      </g>
      {/* particles shed by the blade, each born where the head was */}
      {Array.from({ length: 80 }, (_, i) => {
        const born = random(`ap-b-${i}`) * ARC_LIFE * 0.7;
        const life = age - born;
        if (life < 0 || life > 14) return null;
        const o = arcPoint(headAt(born), dir);
        const ang = random(`ap-a-${i}`) * Math.PI * 2;
        const dist = 40 + life * (4 + random(`ap-s-${i}`) * 12);
        return (
          <circle
            key={i}
            cx={o.x + Math.cos(ang) * dist}
            cy={o.y + Math.sin(ang) * dist + life * life * 0.35}
            r={(3 + random(`ap-r-${i}`) * 8) * (1 - life / 16)}
            fill={[accent, WHITE, ELECTRIC][i % 3]}
            opacity={1 - life / 14}
          />
        );
      })}
    </g>
  );
};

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
  const accent = brand.color || GOLD;
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7) : 0;
  // tension in the last few frames before a drop
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  // ===== TRANSITION STATE =====
  const incType = isFirst ? -1 : typeAt(index);
  const nxtType = isLast ? -1 : typeAt(index + 1);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const e = easeIO(t);
  const bell = Math.sin(t * Math.PI);
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);
  const side = index % 2 === 0 ? 1 : -1;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let blur = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;
  let mask: string | undefined;

  // T0: the bolt the screen splits along
  const splitSpine = bolt(
    `split-${index}`,
    { x: 640, y: -40 },
    { x: 440, y: 1960 },
    170,
    5,
  );
  const splitHalf = easeIn(t) * 900 + t * 40;

  // T3: knuckleball flight (wobbles, then rushes the lens)
  const ballX = 540 + (1 - t) * 430 * side + Math.sin(t * 17) * 75 * (1 - t);
  const ballY = 1750 - easeOut(t) * 890;
  const ballR = 55 + easeIn(t) * 520;

  const curveCx = side > 0 ? -700 : 1780;
  const curveR = 600 + e * 1900;

  if (wipe) {
    if (incType === 0) {
      const left = splitSpine.map(
        (p) => `${(p.x - splitHalf).toFixed(1)}px ${p.y.toFixed(1)}px`,
      );
      const right = [...splitSpine]
        .reverse()
        .map((p) => `${(p.x + splitHalf).toFixed(1)}px ${p.y.toFixed(1)}px`);
      clipPath = `polygon(${left.concat(right).join(", ")})`;
      sc = 1 + (1 - t) * 0.15;
    } else if (incType === 1) {
      const fall = easeIn(clamp01(t / 0.55));
      ty = (fall - 1) * 1920;
      blur = (1 - fall) * 22;
      sc = t > 0.55 ? 1 + Math.sin(((t - 0.55) / 0.45) * Math.PI) * 0.07 : 1;
    } else if (incType === 2) {
      const d = [0, 1, 2]
        .map((k) => {
          const p = easeIO(clamp01(t * 1.5 - k * 0.2));
          const cy = 320 + k * 640;
          const h = p * 345;
          const reach = easeOut(clamp01(t * 2.4 - k * 0.3)) * 1700;
          const x0 = k % 2 === 0 ? -200 : 1280;
          const x1 = k % 2 === 0 ? x0 + reach : x0 - reach;
          return `M${x0} ${cy - h + 150} L${x1} ${cy - h - 150} L${x1} ${cy + h - 150} L${x0} ${cy + h + 150} Z`;
        })
        .join(" ");
      clipPath = t >= 1 ? undefined : `path("${d}")`;
    } else if (incType === 3) {
      const r = t < 0.5 ? 0 : easeIn((t - 0.5) / 0.5) * 1500;
      mask = `radial-gradient(circle at ${ballX}px ${ballY}px, #000 ${r}px, transparent ${r + 60}px)`;
      if (t < 0.5) opacity = 0;
    } else if (incType === 4) {
      clipPath = t >= 1 ? undefined : `path("${shardPath(index, t)}")`;
      sc = 1 + (1 - t) * 0.08;
    } else if (incType === 5) {
      tx = (1 - easeOut(t)) * 1080 * side;
      ty = -Math.sin((1 - t) * Math.PI) * 170;
      rot = (1 - easeOut(t)) * 11 * side;
      blur = bell * 10;
    } else if (incType === 6) {
      mask = `radial-gradient(circle at ${curveCx}px 1100px, #000 ${curveR}px, transparent ${curveR + 44}px)`;
    } else if (incType === 7) {
      const d = Array.from({ length: 4 }, (_, i) => {
        const delay = i * 0.11;
        const h = easeIO(clamp01((t - delay) / (1 - delay))) * 1920;
        const y = i % 2 === 0 ? 0 : 1920 - h;
        return `M${i * 270} ${y} h272 v${h} h-272 Z`;
      }).join(" ");
      clipPath = t >= 1 ? undefined : `path("${d}")`;
    }
  }

  // outgoing motion, matched to the next transition
  if (exit > 0) {
    if (nxtType === 1) {
      ty += easeIn(exit) * 260;
      bright *= 1 - exit * 0.4;
    } else if (nxtType === 5) {
      tx -= easeIn(exit) * 620 * side;
      rot -= easeIn(exit) * 8 * side;
      blur += exit * 8;
    } else {
      sc *= 1 + easeIn(exit) * 0.06;
      bright *= 1 - exit * 0.3;
    }
  }

  // ===== CUT STYLE: 8 looks so every image is cut differently =====
  const look = isLast ? 0 : index % 8;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.24, 0.76, 1], [0, 0.46, 0.54, 1], CLAMP); // fast, slow-mo, fast
  const land = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 190, mass: 0.7 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 150 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 120 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -90 + Math.pow(exit, 2.4) * 90;
  const swerveR = enterArc * 4 * side - Math.pow(exit, 2.4) * 5 * side;
  const localBeat = beatNo - beatClock(seg.start, beatFrames).beatNo;

  // resting scale never goes above 1, so the whole photo stays visible
  let cs = 0.95 + drift * 0.05; // 0: slow push
  let cx = 0;
  let cy = 0;
  if (look === 1 || look === 6) {
    cs = 1 - drift * 0.05; // pull out
  } else if (look === 4) {
    cs = 0.95;
    cx = -22 + drift * 44; // lateral glide
  } else if (look === 5) {
    cs = 0.95;
    cy = 30 - drift * 60; // rise
  } else if (look === 2) {
    cs = Math.max(0, localBeat) % 2 === 0 ? 0.94 : 1; // beat step
  }

  // damped spring shake: one clean direction per hit, no frame-to-frame randomness
  const ring = Math.sin(hitAge * 1.85) * Math.exp(-hitAge / (isDrop ? 5.5 : 3));
  const ang = random(`dir-${beatNo}`) * Math.PI * 2;
  const power = isDrop ? 56 : 10;
  const jx = Math.cos(ang) * ring * power;
  const jy = Math.sin(ang) * ring * power;
  const jr = ring * (isDrop ? 2.6 : 0.4) * (beatNo % 2 === 0 ? 1 : -1);
  const punch = kick * 0.03 + drop * 0.085 - build * 0.025; // phonk bass bounce
  const camX = cx + jx + swerveX;
  const camY = cy + jy + swerveY;
  const camTransform = `translate(${camX}px, ${camY}px) rotate(${jr + swerveR}deg) scale(${cs + punch})`;
  const smear = drop * 55;

  const grades = [
    "contrast(1.28) saturate(1.18)",
    "grayscale(1) contrast(1.5)",
    "contrast(1.3) saturate(1.25)",
    "contrast(1.35) saturate(0.75)",
    "sepia(0.2) contrast(1.28) saturate(1.2)",
    "contrast(1.4) saturate(1.05) brightness(0.95)",
    "grayscale(0.85) contrast(1.45)",
    "contrast(1.28) saturate(1.2)",
  ];
  const grade = `${grades[look]} brightness(${1 + kick * 0.05 + drop * 0.22 - build * 0.12})`;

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
  const split = drop * 34 + (wipe ? bell * 12 : 0);

  // ===== SIGNATURE FX =====
  // lightning strikes down the flanks, centre kept clear for any photo
  const strikeOn = isDrop && hitAge < 7;
  const strikes = strikeOn
    ? [0, 1].map((k) => {
        const s = `st-${beatNo}-${k}`;
        const left = k === 0;
        const x0 = left
          ? 60 + random(`${s}-a`) * 260
          : 760 + random(`${s}-a`) * 260;
        const x1 = left ? random(`${s}-b`) * 220 : 860 + random(`${s}-b`) * 220;
        const main = bolt(
          s,
          { x: x0, y: -40 },
          { x: x1, y: 1100 + random(`${s}-c`) * 700 },
          150,
          6,
        );
        const forks = [0.3, 0.55, 0.75].map((f, i) => {
          const p = main[Math.floor(main.length * f)];
          const dx = (left ? -1 : 1) * (random(`${s}-f${i}`) * 260 - 60);
          return bolt(
            `${s}-fk${i}`,
            p,
            { x: p.x + dx, y: p.y + 140 + random(`${s}-g${i}`) * 220 },
            55,
            4,
          );
        });
        return { main, forks };
      })
    : [];

  // SIUU landing shockwave + floor cracks
  const slamAge = !isFirst && incType === 1 && frame < 20 ? frame - 4 : -1;
  const waveAge = slamAge >= 0 ? slamAge : isDrop ? hitAge : -1;
  const waveOn = waveAge >= 0 && waveAge < 16;
  const waveT = waveOn ? waveAge / 16 : 0;
  const embers = Array.from({ length: 22 }, (_, i) => {
    const speed = 6 + (i % 6) * 3;
    const y = 2000 - ((g * speed + random(`ey-${i}`) * 2100) % 2100);
    const x = random(`ex-${i}`) * 1080 + Math.sin(g * 0.07 + i) * 40;
    return {
      x,
      y,
      r: 1.5 + (i % 5),
      col: i % 2 === 0 ? WHITE : accent,
      tail: speed * 2.4,
    };
  });

  let arcAge = -1;
  let arcNo = 0;
  for (let a = 0; a < ARC_LIFE && g - a >= 0; a++) {
    const c = beatClock(g - a, beatFrames);
    if (c.hitAge === 0 && c.beatNo % ARC_EVERY === 2) {
      arcAge = a;
      arcNo = c.beatNo;
      break;
    }
  }

  // the 7 arrives only on the final shot
  const sevenIn = isLast ? easeOut(clamp01((frame - OVERLAP_FRAMES) / 18)) : 0;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          maskImage: mask,
          WebkitMaskImage: mask,
          transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${sc})`,
          filter:
            blur > 0.4 || bright !== 1
              ? `blur(${blur}px) brightness(${bright})`
              : undefined,
        }}
      >
        <AbsoluteFill style={{ backgroundColor: BLACK, overflow: "hidden" }}>
          {/* HERO */}
          <AbsoluteFill>
            {/* blurred copy fills the edges so the hero never needs cropping */}
            <AbsoluteFill style={{ transform: "scale(1.15)" }}>
              {photo("blur(28px) brightness(0.45) saturate(1.2)", {
                objectFit: "cover",
              })}
            </AbsoluteFill>
            <AbsoluteFill
              style={{ transform: camTransform, transformOrigin: "50% 50%" }}
            >
              {photo(grade)}

              <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.26 }}>
                {photo("grayscale(1) contrast(1.9)")}
              </AbsoluteFill>

              {split > 4 &&
                [-1, 1].map((d) => (
                  <AbsoluteFill
                    key={d}
                    style={{
                      mixBlendMode: "screen",
                      opacity: Math.min(0.34, split * 0.007),
                      transform: `translateX(${d * split}px)`,
                    }}
                  >
                    {photo(
                      `grayscale(1) sepia(1) saturate(5) hue-rotate(${d < 0 ? -50 : 170}deg) brightness(0.7)`,
                    )}
                  </AbsoluteFill>
                ))}

              {/* radial zoom smear on the hit */}
              {smear > 5 &&
                [1, 2, 3].map((k) => (
                  <AbsoluteFill
                    key={k}
                    style={{
                      opacity: 0.26 - k * 0.05,
                      transform: `scale(${1 + (k * smear) / 700})`,
                      transformOrigin: "50% 40%",
                    }}
                  >
                    {photo(grade)}
                  </AbsoluteFill>
                ))}

              {/* FINALE: neon outline draws itself over the poster's 7 */}
              {sevenIn > 0 && (
                <AbsoluteFill style={{ mixBlendMode: "screen" }}>
                  <svg
                    width="100%"
                    height="100%"
                    viewBox="0 0 1080 1920"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    <defs>
                      <mask
                        id="seven-behind"
                        maskUnits="userSpaceOnUse"
                        x="0"
                        y="0"
                        width="1080"
                        height="1920"
                      >
                        <rect width="1080" height="1920" fill="#fff" />
                        {PLAYER && <path d={PLAYER} fill="#000" />}
                      </mask>
                    </defs>
                    <g
                      mask="url(#seven-behind)"
                      fill="none"
                      strokeLinejoin="round"
                    >
                      {[
                        { c: ROYAL, w: 46, o: 0.5 },
                        { c: accent, w: 22, o: 0.35 },
                        { c: accent, w: 9, o: 0.95 },
                        { c: WHITE, w: 3, o: 1 },
                      ].map((l, i) => (
                        <path
                          key={i}
                          d={SEVEN}
                          pathLength={1000}
                          stroke={l.c}
                          strokeWidth={l.w + kick * 4 + drop * 10}
                          strokeDasharray="1000 1000"
                          strokeDashoffset={1000 * (1 - sevenIn)}
                          opacity={l.o}
                        />
                      ))}
                      <path
                        d={SEVEN}
                        pathLength={1000}
                        stroke={WHITE}
                        strokeWidth={14}
                        strokeLinecap="round"
                        strokeDasharray="90 910"
                        strokeDashoffset={-g * 14}
                        opacity={sevenIn}
                      />
                    </g>
                  </svg>
                </AbsoluteFill>
              )}
            </AbsoluteFill>
          </AbsoluteFill>

          {/* neutral vignette */}
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(ellipse at 50% 42%, transparent 56%, rgba(0,0,0,0.3) 82%, rgba(0,0,0,0.7) 100%)",
            }}
          />

          <AbsoluteFill
            style={{
              background: `linear-gradient(125deg, ${ELECTRIC} 0%, transparent 34%, transparent 66%, ${ROYAL} 100%)`,
              mixBlendMode: "screen",
              opacity: 0.18 + kick * 0.2,
            }}
          />

          {/* SVG FX */}
          <AbsoluteFill style={{ mixBlendMode: "screen" }}>
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <linearGradient
                  id={`beam-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={WHITE} stopOpacity="0.55" />
                  <stop offset="100%" stopColor={accent} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* top-corner goal net ripple */}
              <g
                stroke={ELECTRIC}
                strokeWidth={2}
                opacity={0.14 + kick * 0.4}
                style={{
                  transformOrigin: side > 0 ? "180px 260px" : "900px 260px",
                  transform: `scale(${1 + kick * 0.14}) skewX(${kick * 7 * side}deg)`,
                }}
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <g key={i}>
                    <line
                      x1={60}
                      y1={140 + i * 65}
                      x2={1020}
                      y2={140 + i * 65 + 120 * side}
                    />
                    <line
                      x1={140 + i * 200}
                      y1={100}
                      x2={80 + i * 200}
                      y2={520}
                    />
                  </g>
                ))}
              </g>

              {!isLast && arcAge >= 0 && (
                <BigArc age={arcAge} no={arcNo} accent={accent} />
              )}

              {/* paparazzi starbursts on every other beat */}
              {beatNo % 2 === 1 &&
                hitAge < 6 &&
                [
                  { x: 190, y: 480 },
                  { x: 890, y: 1380 },
                ].map((f, i) => (
                  <g
                    key={i}
                    transform={`translate(${f.x} ${f.y}) rotate(${g * 4 + i * 22}) scale(${0.5 + kick})`}
                    fill={WHITE}
                    opacity={kick}
                  >
                    <polygon points="-150,0 0,-9 150,0 0,9" />
                    <polygon points="0,-150 9,0 0,150 -9,0" />
                    <circle r={22} />
                  </g>
                ))}

              {/* drifting gold diamonds */}
              {Array.from({ length: 14 }, (_, i) => {
                const x =
                  random(`gx-${i}`) * 1080 +
                  Math.sin(g * 0.065 + i * 1.4) * 90 * side;
                const y =
                  1980 -
                  ((g * (14 + (i % 5) * 6) + random(`gy-${i}`) * 1920) % 2100);
                const w = 8 + (i % 4) * 5 + kick * 5;
                return (
                  <polygon
                    key={i}
                    points={`0,${-w * 1.4} ${w * 0.6},0 0,${w * 1.4} ${-w * 0.6},0`}
                    fill={[accent, WHITE, ELECTRIC][i % 3]}
                    transform={`translate(${x} ${y}) rotate(${g * (3 + (i % 3) * 2)})`}
                    opacity={0.8}
                  />
                );
              })}

              {/* stadium floodlights */}
              {[-1, 1].map((s) => {
                const sw = Math.sin(g * 0.04 + s) * 110;
                const x = 540 + s * 480;
                return (
                  <polygon
                    key={s}
                    points={`${x - 30},-20 ${x + 30},-20 ${x - s * 260 + sw + 170},1500 ${x - s * 260 + sw - 170},1500`}
                    fill={`url(#beam-${index})`}
                    opacity={0.18 + kick * 0.3}
                  />
                );
              })}

              {/* SIUU shockwave */}
              {waveOn && (
                <g fill="none" opacity={1 - waveT}>
                  {[0, 0.18].map((d) => {
                    const p = easeOut(clamp01(waveT - d));
                    return (
                      <g key={d}>
                        <ellipse
                          cx={540}
                          cy={1740}
                          rx={80 + p * 900}
                          ry={20 + p * 240}
                          stroke={ELECTRIC}
                          strokeWidth={40 * (1 - p)}
                          opacity={0.6}
                        />
                        <ellipse
                          cx={540}
                          cy={1740}
                          rx={80 + p * 900}
                          ry={20 + p * 240}
                          stroke={WHITE}
                          strokeWidth={6}
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {strikes.map((s, i) => (
                <g key={i} opacity={Math.exp(-hitAge / 5)}>
                  <Lightning pts={s.main} w={0.9} />
                  <Lightning pts={s.forks[1]} w={0.4} />
                </g>
              ))}
              {embers.map((m, i) => (
                <line
                  key={i}
                  x1={m.x}
                  y1={m.y}
                  x2={m.x}
                  y2={m.y + m.tail}
                  stroke={m.col}
                  strokeWidth={m.r}
                  strokeLinecap="round"
                  opacity={0.75}
                />
              ))}
            </svg>
          </AbsoluteFill>

          {/* anamorphic floodlight streak */}
          {(drop > 0.05 || (wipe && (incType === 1 || incType === 3))) && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 1180,
                height: 4 + drop * 8,
                background: `linear-gradient(90deg, transparent, ${ELECTRIC}88 22%, ${accent} 44%, ${WHITE} 50%, ${accent} 56%, ${ELECTRIC}88 78%, transparent)`,
                boxShadow: `0 0 34px 6px ${ELECTRIC}66`,
                mixBlendMode: "screen",
                opacity: Math.max(drop, wipe ? Math.sin(t * Math.PI) * 0.7 : 0),
              }}
            />
          )}

          {/* strobe on the drop, short pop on other beats */}
          <AbsoluteFill
            style={{
              background: WHITE,
              mixBlendMode: "overlay",
              opacity: isDrop && hitAge < 3 ? 0.65 - hitAge * 0.2 : kick * 0.08,
            }}
          />
          {drop > 0.2 && (
            <svg
              width="1080"
              height="1920"
              style={{ position: "absolute", opacity: drop }}
            >
              {Array.from({ length: 28 }, (_, i) => {
                const a = random(`sp-${beatNo}-${i}`) * Math.PI * 2;
                const r0 =
                  520 + random(`spr-${beatNo}-${i}`) * 250 + hitAge * 45;
                return (
                  <polygon
                    key={i}
                    points={`${540 + Math.cos(a) * r0},${960 + Math.sin(a) * r0} ${540 + Math.cos(a - 0.012) * 1400},${960 + Math.sin(a - 0.012) * 1400} ${540 + Math.cos(a + 0.012) * 1400},${960 + Math.sin(a + 0.012) * 1400}`}
                    fill={i % 4 === 0 ? accent : WHITE}
                  />
                );
              })}
            </svg>
          )}

          {/* film grain */}
          <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.16 }}>
            <svg width="1080" height="1920">
              <filter
                id={`grain-${index}`}
                filterUnits="userSpaceOnUse"
                x="0"
                y="0"
                width="1080"
                height="1920"
              >
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.8"
                  numOctaves="1"
                  seed={g % 97}
                />
                <feColorMatrix type="saturate" values="0" />
              </filter>
              <rect
                width="1080"
                height="1920"
                filter={`url(#grain-${index})`}
              />
            </svg>
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>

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
            padding: "10px 24px",
            backgroundColor: "rgba(4,2,3,0.84)",
            borderLeft: `5px solid ${accent}`,
            borderRight: `3px solid ${ELECTRIC}`,
            boxShadow: `0 0 ${14 + kick * 16}px ${ELECTRIC}55`,
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              background: accent,
              transform: `rotate(45deg) scale(${1 + kick * 0.3})`,
            }}
          />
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
            {brand.name || "CR7"}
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

      {/* ===== TRANSITION OVERLAYS (outside the mask so never clipped) ===== */}
      {wipe && (
        <AbsoluteFill
          style={{ pointerEvents: "none", opacity: t > 0.8 ? (1 - t) * 5 : 1 }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {incType === 0 &&
              [-1, 1].map((s) => (
                <Lightning
                  key={s}
                  pts={splitSpine.map((p) => ({
                    x: p.x + s * splitHalf,
                    y: p.y,
                  }))}
                  w={1.8}
                />
              ))}

            {incType === 1 && frame >= 4 && (
              <g fill="none">
                {[0, 1, 2].map((k) => (
                  <circle
                    key={k}
                    cx={540}
                    cy={1740}
                    r={(frame - 3) * 210 + k * 90}
                    stroke={[WHITE, ELECTRIC, ROYAL][k]}
                    strokeWidth={22 - k * 5}
                    opacity={1 - (frame - 4) / 5}
                  />
                ))}
              </g>
            )}

            {incType === 2 &&
              [0, 1, 2].map((k) => {
                const reach = easeOut(clamp01(t * 2.4 - k * 0.3));
                const cy = 320 + k * 640;
                const a =
                  k % 2 === 0
                    ? { x: -200, y: cy + 150 }
                    : { x: 1280, y: cy + 150 };
                const b = {
                  x: a.x + (k % 2 === 0 ? 1 : -1) * reach * 1700,
                  y: cy + 150 - reach * 300,
                };
                return reach > 0.02 ? (
                  <g key={k} opacity={1 - clamp01(t * 1.5 - 0.5 - k * 0.1)}>
                    <path
                      d={`M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - 46} ${b.x} ${b.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + 12} ${a.x} ${a.y}Z`}
                      fill={WHITE}
                      stroke={ELECTRIC}
                      strokeWidth={14}
                    />
                  </g>
                ) : null;
              })}

            {incType === 3 && t < 0.82 && (
              <g>
                {[5, 4, 3, 2, 1].map((k) => {
                  const q = clamp01(t - k * 0.045);
                  return (
                    <circle
                      key={k}
                      cx={
                        540 +
                        (1 - q) * 430 * side +
                        Math.sin(q * 17) * 75 * (1 - q)
                      }
                      cy={1750 - easeOut(q) * 890}
                      r={(55 + easeIn(q) * 520) * (1 - k * 0.08)}
                      fill={k < 3 ? accent : ELECTRIC}
                      opacity={0.34 - k * 0.05}
                    />
                  );
                })}
                <g opacity={t < 0.6 ? 1 : (0.82 - t) / 0.22}>
                  <Ball
                    id={`${index}`}
                    x={ballX}
                    y={ballY}
                    r={ballR}
                    rot={frame * 31 * side}
                  />
                </g>
              </g>
            )}

            {incType === 4 && (
              <path
                d={shardPath(index, t)}
                fill="none"
                stroke={accent}
                strokeWidth={3}
                opacity={bell}
              />
            )}

            {incType === 5 && (
              <g fill="none" strokeLinecap="round" opacity={bell}>
                {[
                  { c: accent, w: 28, o: 0.55, l: 620 },
                  { c: WHITE, w: 6, o: 1, l: 480 },
                ].map((a, i) => (
                  <path
                    key={i}
                    d={
                      side > 0
                        ? "M -120 1480 Q 540 580 1200 720"
                        : "M 1200 1480 Q 540 580 -120 720"
                    }
                    stroke={a.c}
                    strokeWidth={a.w}
                    opacity={a.o}
                    strokeDasharray={`${a.l} 1800`}
                    strokeDashoffset={1800 - e * 2400}
                  />
                ))}
              </g>
            )}

            {incType === 6 && (
              <g fill="none">
                <circle
                  cx={curveCx}
                  cy={1100}
                  r={curveR + 22}
                  stroke={ROYAL}
                  strokeWidth={46}
                  opacity={0.4}
                />
                <circle
                  cx={curveCx}
                  cy={1100}
                  r={curveR + 22}
                  stroke={ELECTRIC}
                  strokeWidth={14}
                />
                <circle
                  cx={curveCx}
                  cy={1100}
                  r={curveR + 22}
                  stroke={WHITE}
                  strokeWidth={4}
                />
              </g>
            )}

            {incType === 7 &&
              [1, 2, 3].map((i) => (
                <g key={i} opacity={bell}>
                  <line
                    x1={i * 270}
                    y1={0}
                    x2={i * 270}
                    y2={1920}
                    stroke={accent}
                    strokeWidth={14}
                    opacity={0.5}
                  />
                  <line
                    x1={i * 270}
                    y1={0}
                    x2={i * 270}
                    y2={1920}
                    stroke={WHITE}
                    strokeWidth={3}
                  />
                </g>
              ))}
          </svg>
        </AbsoluteFill>
      )}

      {/* impact strobe */}
      {!isFirst &&
        (incType === 1
          ? frame >= 4 && frame < 8
          : incType === 0 && frame < 4) && (
          <AbsoluteFill
            style={{
              background: WHITE,
              mixBlendMode: "screen",
              opacity: 0.4 * (1 - (frame - (incType === 1 ? 4 : 0)) / 4),
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const CR7SiuuStorm: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={BLACK} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
