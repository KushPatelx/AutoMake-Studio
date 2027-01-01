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
import { loadFont } from "@remotion/google-fonts/Cinzel";

const { fontFamily } = loadFont("normal", {
  weights: ["700"],
  subsets: ["latin"],
});

// ============================================================================
// MALDINI: IL CAPITANO
// The Prodigy -> The Wall -> The Tackle -> Il Capitano -> Immortal
// ============================================================================
const BLACK = "#030203";
const RED = "#C8102E";
const PEARL = "#F6F1E7";
const GOLD = "#D9B25F";
const GOLD_LIGHT = "#FFE7AD";
const STEEL = "#AFC3D4";

const OVERLAP = 8;

// aura colour of each act
const AURA = ["#E8A45C", STEEL, "#E9F2FF", RED, GOLD];
const GRADES = [
  "sepia(0.42) saturate(1.12) contrast(1.1)", // 80s film
  "saturate(0.55) contrast(1.24)", // cold steel
  "saturate(1.05) contrast(1.3)", // sharp
  "saturate(0.92) contrast(1.28)", // captain
  "sepia(0.22) saturate(1.22) contrast(1.16)", // gold
];

// transitions, two per act
// 0 film reel slide | 1 rossoneri blinds
// 2 five slabs      | 3 hex shield
// 4 slide tackle    | 5 offside line
// 6 armband wrap    | 7 whip pan
// 8 floodlight bloom| 9 3D gold card
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const n1 = (v: number) => v.toFixed(1);

const actAt = (p: number) =>
  p < 0.2 ? 0 : p < 0.45 ? 1 : p < 0.65 ? 2 : p < 0.85 ? 3 : 4;

// works whether beatFrames is a list of beat frames or a period
const beatClock = (g: number, beats: unknown) => {
  if (Array.isArray(beats)) {
    const list = beats as number[];
    let count = 0;
    while (count < list.length && list[count] <= g) count++;
    return {
      count,
      age: count ? g - list[count - 1] : 999,
      toNext: count < list.length ? list[count] - g : 999,
    };
  }
  const bf = Math.max(1, Number(beats) || 15);
  return { count: Math.floor(g / bf) + 1, age: g % bf, toNext: bf - (g % bf) };
};

const rect = (x: number, y: number, w: number, h: number) =>
  `M${n1(x)} ${n1(y)} h${n1(w)} v${n1(h)} h${n1(-w)} Z`;
const circle = (x: number, y: number, r: number) =>
  `M${n1(x - r)} ${n1(y)} a${n1(r)} ${n1(r)} 0 1 0 ${n1(r * 2)} 0 a${n1(r)} ${n1(r)} 0 1 0 ${n1(-r * 2)} 0 Z`;
const hex = (x: number, y: number, r: number) =>
  "M" +
  Array.from({ length: 6 }, (_, i) => {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    return `${n1(x + Math.cos(a) * r)} ${n1(y + Math.sin(a) * r)}`;
  }).join(" L") +
  " Z";

// diagonal of the slide tackle
const SLASH = { ax: -100, ay: 1500, bx: 1180, by: 420, nx: 0.645, ny: 0.764 };

const revealClip = (
  type: number,
  t: number,
  side: number,
): string | undefined => {
  if (type === 1) {
    const w = 1080 / 7;
    const d = Array.from({ length: 7 }, (_, i) => {
      const k = easeIO(clamp01((t - i * 0.055) / 0.67));
      return k > 0.005
        ? rect(i * w + (w * (1 - k)) / 2, 0, w * k + 1, 1920)
        : "";
    })
      .join(" ")
      .trim();
    return d ? `path("${d}")` : "inset(100%)";
  }
  if (type === 3) {
    const r = easeIO(clamp01((t - 0.3) / 0.7)) * 1340;
    return r > 1 ? `path("${hex(540, 960, r)}")` : "inset(100%)";
  }
  if (type === 4) {
    const h = 4 + easeIn(clamp01((t - 0.15) / 0.85)) * 1500;
    const { ax, ay, bx, by, nx, ny } = SLASH;
    return `path("M${n1(ax + nx * h)} ${n1(ay + ny * h)} L${n1(bx + nx * h)} ${n1(by + ny * h)} L${n1(bx - nx * h)} ${n1(by - ny * h)} L${n1(ax - nx * h)} ${n1(ay - ny * h)} Z")`;
  }
  if (type === 5) {
    const rest = n1((1 - easeIO(t)) * 100);
    return side > 0 ? `inset(0 ${rest}% 0 0)` : `inset(0 0 0 ${rest}%)`;
  }
  if (type === 6) {
    const reach = easeOut(clamp01(t / 0.45)) * 1100;
    const h = 170 + easeIn(clamp01((t - 0.35) / 0.65)) * 2100;
    return `path("${rect(side > 0 ? -10 : 1090 - reach, 1000 - h / 2, reach, h)}")`;
  }
  if (type === 8) {
    const r = 30 + easeIn(t) * 2250;
    return `path("${circle(60, 0, r)} ${circle(1020, 0, r)}")`;
  }
  return undefined;
};

// ----- light and particles drawn above each transition -----
const TransitionFx: React.FC<{
  type: number;
  t: number;
  side: number;
  index: number;
}> = ({ type, t, side, index }) => {
  const bell = Math.sin(t * Math.PI);
  if (type === 0) {
    const tx = (1 - easeOut(t)) * 1080 * side;
    return (
      <g opacity={1 - easeIn(t)}>
        <g transform={`translate(${n1(tx)} 0)`}>
          {[34, 1046].map((x) => (
            <g key={x}>
              <line
                x1={x}
                y1={0}
                x2={x}
                y2={1920}
                stroke="#0B0704"
                strokeWidth={68}
              />
              <line
                x1={x}
                y1={0}
                x2={x}
                y2={1920}
                stroke="#F3D9A4"
                strokeWidth={30}
                strokeDasharray="44 40"
                opacity={0.85}
              />
            </g>
          ))}
        </g>
        <circle
          cx={540 + side * (420 - t * 840)}
          cy={520}
          r={620}
          fill={`url(#leak-${index})`}
          opacity={bell}
        />
      </g>
    );
  }
  if (type === 1) {
    return (
      <g opacity={bell}>
        {Array.from({ length: 7 }, (_, i) => (
          <rect
            key={i}
            x={i * (1080 / 7)}
            y={0}
            width={1080 / 14}
            height={1920}
            fill={i % 2 ? "#000" : RED}
            opacity={0.42 * (1 - t)}
          />
        ))}
      </g>
    );
  }
  if (type === 2) {
    const land = clamp01((t - 0.62) / 0.38);
    return (
      <g>
        {land > 0 &&
          Array.from({ length: 14 }, (_, i) => {
            const x =
              216 * (1 + (i % 4)) +
              (random(`du-${index}-${i}`) - 0.5) * 190 * (0.3 + land);
            const y =
              1760 -
              random(`dv-${index}-${i}`) * 1200 * (i % 3 === 0 ? 1 : 0.35) -
              land * 130;
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={14 + random(`dr-${i}`) * 46 * (0.5 + land)}
                fill="#C9CED4"
                opacity={0.28 * (1 - land)}
              />
            );
          })}
        {[216, 432, 648, 864].map((x) => (
          <line
            key={x}
            x1={x}
            y1={0}
            x2={x}
            y2={1920}
            stroke={PEARL}
            strokeWidth={5}
            opacity={land > 0 ? 1 - land : 0}
          />
        ))}
      </g>
    );
  }
  if (type === 3) {
    const lock = easeOut(clamp01(t / 0.42));
    const open = easeIO(clamp01((t - 0.3) / 0.7)) * 1340;
    return (
      <g fill="none" opacity={1 - easeIn(t)}>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3;
          const d = 310 + (1 - lock) * 700 + open * 0.8;
          return (
            <path
              key={i}
              d={hex(540 + Math.cos(a) * d, 960 + Math.sin(a) * d, 176)}
              stroke={STEEL}
              strokeWidth={7}
              opacity={lock}
            />
          );
        })}
        <path
          d={hex(540, 960, 176 + open)}
          stroke={STEEL}
          strokeWidth={30}
          opacity={0.3}
        />
        <path d={hex(540, 960, 176 + open)} stroke={PEARL} strokeWidth={6} />
      </g>
    );
  }
  if (type === 4) {
    const { ax, ay, bx, by } = SLASH;
    const k = easeOut(clamp01(t / 0.35));
    const hx = ax + (bx - ax) * k;
    const hy = ay + (by - ay) * k;
    return (
      <g opacity={1 - easeIn(t)}>
        <line
          x1={ax}
          y1={ay}
          x2={hx}
          y2={hy}
          stroke={RED}
          strokeWidth={58}
          opacity={0.45}
          strokeLinecap="round"
        />
        <line
          x1={ax}
          y1={ay}
          x2={hx}
          y2={hy}
          stroke={PEARL}
          strokeWidth={13}
          strokeLinecap="round"
        />
        {Array.from({ length: 16 }, (_, i) => {
          const p = random(`tf-${index}-${i}`);
          const x =
            ax + (bx - ax) * p * k + (random(`tx-${i}`) - 0.5) * 240 * t;
          const y =
            ay + (by - ay) * p * k - random(`ty-${i}`) * 380 * t + 340 * t * t;
          const len = 14 + random(`tl-${i}`) * 26;
          return (
            <path
              key={i}
              d={`M0 ${n1(-len)} L5 ${n1(len)} L-5 ${n1(len)} Z`}
              transform={`translate(${n1(x)} ${n1(y)}) rotate(${n1(i * 47 + t * 260)})`}
              fill={i % 4 === 0 ? "#6B4A2A" : i % 2 ? "#4C8C3A" : "#8FCB62"}
            />
          );
        })}
      </g>
    );
  }
  if (type === 5) {
    const x = side > 0 ? easeIO(t) * 1080 : 1080 - easeIO(t) * 1080;
    return (
      <g opacity={t > 0.82 ? (1 - t) / 0.18 : 1}>
        <line
          x1={x}
          y1={0}
          x2={x}
          y2={1920}
          stroke={GOLD_LIGHT}
          strokeWidth={34}
          opacity={0.25}
        />
        <line x1={x} y1={0} x2={x} y2={1920} stroke={PEARL} strokeWidth={7} />
        {[420, 960, 1500].map((y, i) => (
          <g key={y} fill="none" stroke={PEARL} strokeWidth={6}>
            <circle cx={x - side * 90} cy={y} r={30} />
            <path
              d={`M${n1(x - side * 130)} ${y + 120} h${side * -230}`}
              strokeDasharray="28 18"
              opacity={0.7 - i * 0.12}
            />
          </g>
        ))}
      </g>
    );
  }
  if (type === 6) {
    const reach = easeOut(clamp01(t / 0.45)) * 1100;
    const h = 170 + easeIn(clamp01((t - 0.35) / 0.65)) * 2100;
    const x = side > 0 ? -10 : 1090 - reach;
    return (
      <g opacity={1 - easeIn(t)}>
        {[-1, 1].map((s) => (
          <g key={s}>
            <rect
              x={x}
              y={1000 + (s * h) / 2 - 44}
              width={reach}
              height={88}
              fill={RED}
            />
            <rect
              x={x}
              y={1000 + (s * h) / 2 - 26}
              width={reach}
              height={10}
              fill={PEARL}
            />
            <rect
              x={x}
              y={1000 + (s * h) / 2 + 16}
              width={reach}
              height={10}
              fill="#0A0A0A"
            />
          </g>
        ))}
      </g>
    );
  }
  if (type === 7) {
    return (
      <g opacity={bell}>
        {Array.from({ length: 14 }, (_, i) => {
          const y = random(`wy-${index}-${i}`) * 1920;
          const x = random(`wx-${index}-${i}`) * 1080;
          return (
            <line
              key={i}
              x1={x}
              y1={y}
              x2={x + side * (240 + (i % 4) * 130)}
              y2={y}
              stroke={i % 4 === 0 ? RED : PEARL}
              strokeWidth={3 + (i % 3) * 2}
              strokeLinecap="round"
              opacity={0.75}
            />
          );
        })}
      </g>
    );
  }
  if (type === 8) {
    return (
      <g opacity={bell}>
        {[60, 1020].map((x) => (
          <g key={x}>
            <circle
              cx={x}
              cy={0}
              r={260 + t * 760}
              fill={`url(#leak-${index})`}
            />
            <line
              x1={x}
              y1={0}
              x2={1080 - x}
              y2={1920}
              stroke={GOLD_LIGHT}
              strokeWidth={90}
              opacity={0.22}
            />
            <circle cx={x} cy={0} r={70} fill="#FFF" />
          </g>
        ))}
      </g>
    );
  }
  return (
    <g opacity={1 - easeIn(t)}>
      {Array.from({ length: 14 }, (_, i) => {
        const a = random(`ca-${index}-${i}`) * Math.PI * 2;
        const d = easeOut(t) * (320 + random(`cd-${index}-${i}`) * 640);
        const x = 540 + Math.cos(a) * d;
        const y = 960 + Math.sin(a) * d * 1.3 + t * t * 260;
        const flip = Math.abs(Math.cos(t * 9 + i));
        return (
          <rect
            key={i}
            x={-9}
            y={n1(-18 * flip)}
            width={18}
            height={n1(36 * flip + 2)}
            transform={`translate(${n1(x)} ${n1(y)}) rotate(${n1(i * 33 + t * 300)})`}
            fill={i % 3 === 0 ? GOLD_LIGHT : i % 3 === 1 ? GOLD : PEARL}
          />
        );
      })}
    </g>
  );
};

const THREE =
  "M250 390 C390 190 850 210 850 540 C850 790 660 920 440 940 C690 945 900 1080 885 1350 C865 1700 390 1730 215 1500";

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
  const span = duration + OVERLAP;
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const accent = brand.color || GOLD;

  const act = actAt(seg.start / Math.max(1, totalFrames));
  const aura = AURA[act];
  const side = index % 2 === 0 ? 1 : -1;

  // ----- beat -----
  const pulse = beatPulseAt(g, beatFrames);
  const { count, age, toNext } = beatClock(g, beatFrames);
  const heavy = count > 0 && count % 4 === 0;
  const mega = heavy && count % 8 === 0;
  const drop = heavy ? Math.exp(-age / 6) : 0;
  // damped wave: hits hard, never jitters
  const shake = heavy
    ? Math.sin(age * 1.45) * Math.exp(-age / 6) * (mega ? 46 : 36)
    : 0;
  const shakeDir = count % 8 === 0 ? 1 : -1;
  const sway = pulse * (count % 2 ? 1 : -1);
  // short pull-back just before a drop
  const build = (count + 1) % 4 === 0 ? clamp01(1 - toNext / 6) : 0;

  // ----- transition -----
  const type = isFirst ? -1 : act * 2 + (index % 2);
  const T = Math.max(1, Math.min(OVERLAP, Math.floor(duration * 0.45)));
  const wipe = !isFirst && frame < T;
  const t = clamp01(frame / T);
  const rest = wipe ? 1 - easeOut(t) : 0;

  // ----- camera: resting scale stays below 1 so the photo is never cut -----
  const u = clamp01(frame / span);
  const look = index % 4;
  const land = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 180, mass: 0.7 },
  });
  const settle = isFirst ? 0 : 1 - land;
  let scale = 0.91 + u * 0.04;
  let dx = 0;
  let dy = 0;
  let roll = 0;
  if (look === 1) scale = 0.955 - u * 0.04;
  if (look === 2) dx = (-18 + u * 36) * side;
  if (look === 3) {
    dy = 26 - u * 52;
    roll = (1.1 - u * 2.2) * side;
  }
  if (isLast) scale = 0.86 + easeOut(u) * 0.1;
  // every image slides in with a bounce, direction changes each cut
  const pop = spring({
    frame,
    fps,
    config: { damping: 11, stiffness: 190, mass: 0.6 },
  });
  const slide = isFirst ? 0 : 1 - pop;
  const from = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ][index % 4];
  const slideX = from[0] * slide * 260;
  const slideY = from[1] * slide * 320;
  scale += pulse * 0.035 + drop * 0.075 - build * 0.03;
  dx += shake * shakeDir * 0.65 + sway * 16 + slideX;
  dy += shake - settle * 40 + slideY;
  roll += sway * 0.7 + (shake / 36) * 1.8 * shakeDir + slide * from[0] * 4;

  // 3D orbit, only on a few surprise cuts
  const surprise =
    !isFirst && !isLast && index % 5 === 3 && type !== 7 && type !== 9;
  const orbitY =
    (surprise ? (-15 + easeIO(u) * 30) * side : settle * 9 * side) +
    (mega ? drop * 13 * side : 0);
  const orbitX = (surprise ? 7 - u * 14 : 0) + (mega ? drop * 8 : 0);
  if (surprise) scale -= 0.04;

  const camera = `perspective(1500px) translate(${n1(dx)}px, ${n1(dy)}px) rotateX(${n1(orbitX)}deg) rotateY(${n1(orbitY)}deg) rotate(${roll.toFixed(2)}deg) scale(${scale.toFixed(4)})`;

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
  const grade = `${GRADES[act]} brightness(${(1 + pulse * 0.06 + drop * 0.08 - build * 0.18).toFixed(3)})`;

  // the complete picture: backdrop + full photo + depth
  const world = (
    <AbsoluteFill style={{ backgroundColor: BLACK, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `translate(${n1(-dx * 0.5)}px, ${n1(-dy * 0.5)}px) scale(${(1.14 + u * 0.08).toFixed(3)})`,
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
          {photo("blur(4px) brightness(0.34) saturate(0.9)", {
            objectFit: "cover",
          })}
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ transform: camera }}>
        {surprise &&
          [2, 1].map((k) => (
            <AbsoluteFill
              key={k}
              style={{
                opacity: 0.5 - k * 0.13,
                transform: `translate(${n1(-orbitY * k * 2.4)}px, ${n1(orbitX * k * 2.4)}px) scale(${1 + k * 0.014})`,
              }}
            >
              {photo(`${GRADES[act]} brightness(0.5)`)}
            </AbsoluteFill>
          ))}
        {/* slide-in motion trails */}
        {Math.abs(slide) > 0.12 &&
          [2, 1].map((k) => (
            <AbsoluteFill
              key={`t${k}`}
              style={{
                opacity: 0.3 / k,
                transform: `translate(${n1(from[0] * slide * 110 * k)}px, ${n1(from[1] * slide * 140 * k)}px)`,
              }}
            >
              {photo(`${GRADES[act]} brightness(0.8)`)}
            </AbsoluteFill>
          ))}
        {photo(grade)}
        {/* red / cold split on the drop */}
        {heavy &&
          age < 7 &&
          [-1, 1].map((k) => (
            <AbsoluteFill
              key={`c${k}`}
              style={{
                mixBlendMode: "screen",
                opacity: drop * 0.26,
                transform: `translateX(${n1(k * drop * 46)}px)`,
              }}
            >
              {photo(
                `grayscale(1) sepia(1) saturate(7) hue-rotate(${k < 0 ? -45 : 165}deg) brightness(0.7)`,
              )}
            </AbsoluteFill>
          ))}
        {/* aura echo on every 4th beat */}
        {heavy && age < 9 && (
          <AbsoluteFill
            style={{
              mixBlendMode: "screen",
              opacity: drop * 0.22,
              transform: `scale(${(1.02 + age * 0.018).toFixed(3)})`,
            }}
          >
            {photo("grayscale(1) contrast(1.4) brightness(0.75)")}
          </AbsoluteFill>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );

  // ----- aura: rising light on both flanks and gold / pearl motes -----
  const streaks = Array.from({ length: 6 }, (_, i) => {
    const left = i % 2 === 0;
    const x = left
      ? 18 + random(`sx-${i}`) * 130
      : 1062 - random(`sx-${i}`) * 130;
    const len = 260 + random(`sl-${i}`) * 420;
    const y =
      2200 - ((g * (9 + (i % 4) * 4) + random(`sy-${i}`) * 2600) % 2600);
    return { x: x + Math.sin(g * 0.05 + i) * 16, y, len, w: 3 + (i % 3) * 3 };
  });
  const motes = Array.from({ length: 7 }, (_, i) => ({
    x: random(`mx-${i}`) * 1080 + Math.sin(g * 0.035 + i) * 34,
    y: 1980 - ((g * (2.5 + (i % 4)) + random(`my-${i}`) * 2000) % 2040),
    r: 2 + (i % 4) * 1.3,
  }));

  const drawEnd = Math.max(T + 10, Math.min(T + 36, duration - 6));
  const armIn = isLast
    ? easeOut(interpolate(frame, [T, T + 18], [0, 1], CLAMP))
    : 0;
  const threeIn = isLast
    ? easeIO(interpolate(frame, [T + 2, drawEnd], [0, 1], CLAMP))
    : 0;

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        backgroundColor: isFirst ? BLACK : "transparent",
      }}
    >
      {/* ===== PICTURE ===== */}
      {wipe && type === 2 ? (
        // five solid slabs swing in through 3D space and slam shut
        Array.from({ length: 5 }, (_, i) => {
          const k = easeIn(clamp01((t - i * 0.055) / 0.5));
          const from = i % 2 === 0 ? -1 : 1;
          return (
            <AbsoluteFill
              key={i}
              style={{
                clipPath: `inset(0px ${1080 - (i + 1) * 216 - 1}px 0px ${i * 216}px)`,
                transform: `perspective(1600px) translateY(${n1(from * (1 - k) * 1940)}px) rotateY(${n1((1 - k) * 38 * from)}deg)`,
                filter: `brightness(${(0.6 + k * 0.4).toFixed(2)})`,
              }}
            >
              {world}
            </AbsoluteFill>
          );
        })
      ) : (
        <>
          {/* motion echoes of the whip pan */}
          {wipe &&
            (type === 7 || type === 0) &&
            [2, 1].map((k) => (
              <AbsoluteFill
                key={k}
                style={{
                  opacity: 0.34 / k,
                  transform: `translateX(${n1(side * (rest * 1080 + k * 150 * (1 - t)))}px)`,
                }}
              >
                {world}
              </AbsoluteFill>
            ))}
          <AbsoluteFill
            style={{
              clipPath: wipe ? revealClip(type, t, side) : undefined,
              transform:
                wipe && (type === 0 || type === 7)
                  ? `translateX(${n1(side * rest * 1080)}px)`
                  : wipe && type === 9
                    ? `perspective(1500px) rotateY(${n1(side * rest * 82)}deg) scale(${(1 - rest * 0.14).toFixed(3)})`
                    : wipe
                      ? `scale(${(1 + rest * 0.14).toFixed(3)})`
                      : undefined,
              filter:
                wipe && type === 8
                  ? `brightness(${(1 + (1 - t) * 1.1).toFixed(2)})`
                  : undefined,
              border:
                wipe && type === 9
                  ? `${n1(14 * (1 - t))}px solid ${GOLD}`
                  : undefined,
            }}
          >
            {world}
          </AbsoluteFill>
        </>
      )}

      {/* ===== GRADE, FLOODLIGHTS, AURA ===== */}
      <AbsoluteFill style={{ opacity: wipe ? easeOut(t) : 1 }}>
        <AbsoluteFill
          style={{
            background: `linear-gradient(180deg, ${aura}66 0%, transparent 30%, transparent 70%, ${act === 3 ? RED : aura}66 100%)`,
            mixBlendMode: "soft-light",
          }}
        />
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse at 50% 46%, transparent 52%, rgba(0,0,0,0.42) 78%, rgba(0,0,0,0.86) 100%)",
          }}
        />
        {/* soft edge glow on every beat */}
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 50%, transparent 66%, ${aura} 130%)`,
            mixBlendMode: "screen",
            opacity: 0.06 + pulse * 0.42 + drop * 0.2,
          }}
        />
      </AbsoluteFill>

      <svg
        width="1080"
        height="1920"
        viewBox="0 0 1080 1920"
        style={{
          position: "absolute",
          mixBlendMode: "screen",
          opacity: wipe ? easeOut(t) : 1,
        }}
      >
        <defs>
          <linearGradient id={`beam-${index}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PEARL} stopOpacity="0.55" />
            <stop offset="100%" stopColor={aura} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`rise-${index}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={aura} stopOpacity="0" />
            <stop offset="45%" stopColor={aura} stopOpacity="0.9" />
            <stop offset="100%" stopColor={aura} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[-1, 1].map((s) => {
          const top = 540 + s * 500;
          const foot = 540 + s * 250 + Math.sin(g * 0.035 + s) * 150;
          return (
            <polygon
              key={s}
              points={`${top - 34},-20 ${top + 34},-20 ${n1(foot + 190)},1500 ${n1(foot - 190)},1500`}
              fill={`url(#beam-${index})`}
              opacity={0.09 + pulse * 0.14}
            />
          );
        })}
        {streaks.map((s, i) => (
          <rect
            key={i}
            x={s.x}
            y={s.y - s.len}
            width={s.w}
            height={s.len}
            rx={s.w / 2}
            fill={`url(#rise-${index})`}
            opacity={0.6 + pulse * 0.35}
          />
        ))}
        {motes.map((m, i) => (
          <circle
            key={i}
            cx={m.x}
            cy={m.y}
            r={m.r}
            fill={i % 3 === 0 ? PEARL : GOLD_LIGHT}
            opacity={0.6}
          />
        ))}
        {heavy && age < 14 && (
          <g fill="none" opacity={1 - age / 14}>
            <circle
              cx={540}
              cy={960}
              r={260 + easeOut(age / 14) * 950}
              stroke={GOLD_LIGHT}
              strokeWidth={34 * (1 - age / 16)}
            />
            <circle
              cx={540}
              cy={960}
              r={150 + easeOut(age / 14) * 800}
              stroke={RED}
              strokeWidth={18 * (1 - age / 16)}
            />
          </g>
        )}
        {heavy &&
          age < 9 &&
          Array.from({ length: 10 }, (_, i) => {
            const a =
              (i / 10) * Math.PI * 2 + random(`ray-${count}-${i}`) * 0.5;
            const r0 = 620 + age * 70;
            const r1 = r0 + 260 + random(`len-${count}-${i}`) * 420;
            return (
              <line
                key={`r${i}`}
                x1={540 + Math.cos(a) * r0}
                y1={960 + Math.sin(a) * r0 * 1.4}
                x2={540 + Math.cos(a) * r1}
                y2={960 + Math.sin(a) * r1 * 1.4}
                stroke={i % 3 === 0 ? RED : PEARL}
                strokeWidth={i % 2 ? 7 : 13}
                strokeLinecap="round"
                opacity={1 - age / 9}
              />
            );
          })}
      </svg>

      {/* ===== FINALE: gold halo, the number 3, captain's armband ===== */}
      {isLast && (
        <svg
          width="1080"
          height="1920"
          viewBox="0 0 1080 1920"
          style={{ position: "absolute" }}
        >
          <defs>
            {/* hollow, elegant outline of the 3 */}
            <mask
              id={`three-${index}`}
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="1080"
              height="1920"
            >
              <g
                transform="translate(830 1265) scale(0.36) translate(-555 -970)"
                fill="none"
                strokeLinecap="round"
              >
                <path
                  d={THREE}
                  stroke="#fff"
                  strokeWidth={110}
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={1 - threeIn}
                />
                <path d={THREE} stroke="#000" strokeWidth={66} />
              </g>
            </mask>
          </defs>
          <g fill="none" opacity={armIn}>
            <circle
              cx={540}
              cy={820}
              r={505 + pulse * 14}
              stroke={GOLD}
              strokeWidth={46}
              opacity={0.16}
            />
            <circle
              cx={540}
              cy={820}
              r={505 + pulse * 14}
              stroke={GOLD_LIGHT}
              strokeWidth={4}
              strokeDasharray="640 120 260 90"
              transform={`rotate(${n1(g * 0.5)} 540 820)`}
            />
          </g>
          {threeIn > 0 && (
            <rect
              width="1080"
              height="1920"
              fill={GOLD_LIGHT}
              mask={`url(#three-${index})`}
            />
          )}
          <g opacity={0.94}>
            <rect x={0} y={1540} width={1080 * armIn} height={64} fill={RED} />
            <rect x={0} y={1550} width={1080 * armIn} height={7} fill={PEARL} />
            <rect x={0} y={1588} width={1080 * armIn} height={7} fill={GOLD} />
          </g>
        </svg>
      )}

      {/* ===== FILM GRAIN ===== */}
      <AbsoluteFill
        style={{ mixBlendMode: "overlay", opacity: act === 0 ? 0.3 : 0.16 }}
      >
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
              seed={g % 89}
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="270" height="480" filter={`url(#grain-${index})`} />
        </svg>
      </AbsoluteFill>

      {/* ===== TRANSITION LIGHT ===== */}
      {wipe && (
        <svg
          width="1080"
          height="1920"
          viewBox="0 0 1080 1920"
          style={{ position: "absolute" }}
        >
          <defs>
            <radialGradient id={`leak-${index}`}>
              <stop offset="0%" stopColor="#FFF4D6" stopOpacity="0.95" />
              <stop
                offset="40%"
                stopColor={act === 0 ? "#FF7A2A" : GOLD}
                stopOpacity="0.55"
              />
              <stop offset="100%" stopColor={GOLD} stopOpacity="0" />
            </radialGradient>
          </defs>
          <TransitionFx type={type} t={t} side={side} index={index} />
        </svg>
      )}

      {/* short white flash on every 4th beat */}
      {heavy && age < 5 && (
        <AbsoluteFill
          style={{
            backgroundColor: PEARL,
            opacity: (mega ? 0.36 : 0.26) * (1 - age / 5),
          }}
        />
      )}

      {/* rossoneri bars slam in from top and bottom on the big drop */}
      {mega && age < 12 && (
        <AbsoluteFill style={{ opacity: 1 - easeIn(age / 12) }}>
          {[-1, 1].map((k) => (
            <div
              key={k}
              style={{
                position: "absolute",
                left: 0,
                width: 1080,
                height: 74,
                [k < 0 ? "top" : "bottom"]: 0,
                transform: `translateX(${n1(k * (1 - easeOut(clamp01(age / 4))) * 1080)}px)`,
                background: `linear-gradient(180deg, ${RED} 0 38%, #050505 38% 62%, ${RED} 62% 100%)`,
              }}
            />
          ))}
        </AbsoluteFill>
      )}

      {/* ===== CHANNEL BANNER ===== */}
      {frame < duration && (
        <div
          style={{
            position: "absolute",
            top: SAFE.top - 130,
            left: SAFE.left,
            display: "flex",
            alignItems: "center",
            transformOrigin: "left center",
            transform: `translateX(${n1(-(1 - easeOut(clamp01((g - 4) / 16))) * 700)}px) scale(${(1 + pulse * 0.03 + drop * 0.05).toFixed(3)})`,
          }}
        >
          {/* captain's badge */}
          <svg
            width="132"
            height="146"
            viewBox="0 0 112 124"
            style={{ position: "relative", zIndex: 1 }}
          >
            <path
              d="M56 3 L107 20 V68 C107 96 84 112 56 121 C28 112 5 96 5 68 V20 Z"
              fill="#08080A"
              stroke={GOLD}
              strokeWidth={5}
            />
            <path
              d="M14 27 L56 13 L98 27 V66 C98 89 80 102 56 111 C32 102 14 89 14 66 Z"
              fill={RED}
            />
            <path
              d="M36 15 V104 M76 15 V104"
              stroke="#08080A"
              strokeWidth={13}
            />
            <path
              d="M76 44 A26 26 0 1 0 76 80"
              fill="none"
              stroke={PEARL}
              strokeWidth={11}
              strokeLinecap="round"
            />
          </svg>
          {/* name plate */}
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              marginLeft: -30,
              padding: "22px 66px 22px 52px",
              background:
                "linear-gradient(100deg, rgba(8,8,10,0.96) 0%, rgba(34,6,12,0.94) 100%)",
              clipPath: "polygon(0 0, 100% 0, calc(100% - 30px) 100%, 0 100%)",
            }}
          >
            <div
              style={{
                fontFamily,
                fontWeight: 700,
                fontSize: Math.min(
                  48,
                  Math.round(640 / Math.max(1, brand.name.length)),
                ),
                letterSpacing: 4,
                color: PEARL,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
                lineHeight: 1.1,
                textShadow: `0 3px 0 #000, 0 0 16px ${accent}`,
              }}
            >
              {brand.name}
            </div>
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 7,
                background: `linear-gradient(90deg, ${RED} 0 45%, ${PEARL} 45% 60%, ${GOLD} 60% 100%)`,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 0,
                height: 2,
                background: GOLD,
                opacity: 0.8,
              }}
            />
            {/* light sweep */}
            <div
              style={{
                position: "absolute",
                top: -20,
                bottom: -20,
                width: 44,
                left: ((g * 9) % 900) - 120,
                background:
                  "linear-gradient(90deg, transparent, rgba(255,231,173,0.55), transparent)",
                transform: "skewX(-18deg)",
              }}
            />
          </div>
        </div>
      )}
      {frame < duration && (
        <ProgressBar
          progress={(g / Math.max(1, totalFrames)) * 100}
          accent={accent}
          height={5}
        />
      )}
    </AbsoluteFill>
  );
};

export const MaldiniIlCapitano: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg="#000" overlap={8} Scene={Scene} />
);
