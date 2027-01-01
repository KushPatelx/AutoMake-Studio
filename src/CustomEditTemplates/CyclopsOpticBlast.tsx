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

const NIGHT = "#04060F";
const RUBY = "#FF1230";
const CRIMSON = "#D90429";
const DEEP_RED = "#8B0018";
const HOT = "#FF6B6B";
const CORE = "#FFF3EE";
const NAVY_GLOW = "#1B3FA8";
const GOLD = "#FFC933";

const OVERLAP_FRAMES = 9;
const DROP_EVERY = 4;
const X_FLASH_EVERY = 8;
const SURPRISE_EVERY = 6;

const COMBO_COUNT = 12;
const comboAt = (i: number) => (Math.max(1, i) - 1) % COMBO_COUNT;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const whipOut = (t: number) => 1 - Math.pow(1 - t, 4.2);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

type Pt = { x: number; y: number };

const poly = (pts: Pt[]) =>
  `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" L")} Z`;
const rect = (x: number, y: number, w: number, h: number) =>
  `M${x.toFixed(1)} ${y.toFixed(1)} h${w.toFixed(1)} v${h.toFixed(1)} h${(-w).toFixed(1)} Z`;

const band = (angle: number, reach: number, half: number) => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const p = (u: number, v: number): Pt => ({
    x: 540 + u * c - v * s,
    y: 960 + u * s + v * c,
  });
  return poly([
    p(-reach, -half),
    p(reach, -half),
    p(reach, half),
    p(-reach, half),
  ]);
};

const diamond = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ang: number,
) => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const pts: [number, number][] = [
    [0, -ry],
    [rx, 0],
    [0, ry],
    [-rx, 0],
  ];
  return pts
    .map(
      ([u, v]) =>
        `${(cx + u * c - v * s).toFixed(1)},${(cy + u * s + v * c).toFixed(1)}`,
    )
    .join(" ");
};

const Laser: React.FC<{ a: Pt; b: Pt; w?: number; op?: number }> = ({
  a,
  b,
  w = 1,
  op = 1,
}) => {
  if (op <= 0.01 || w <= 0.01) return null;
  const line = {
    x1: a.x,
    y1: a.y,
    x2: b.x,
    y2: b.y,
    strokeLinecap: "round" as const,
  };
  return (
    <g opacity={op}>
      <line {...line} stroke={DEEP_RED} strokeWidth={70 * w} opacity={0.32} />
      <line {...line} stroke={RUBY} strokeWidth={34 * w} opacity={0.68} />
      <line {...line} stroke={HOT} strokeWidth={16 * w} />
      <line {...line} stroke={CORE} strokeWidth={6 * w} />
    </g>
  );
};

const Impact: React.FC<{ x: number; y: number; age: number; seed: string }> = ({
  x,
  y,
  age,
  seed,
}) => {
  if (age < 0 || age > 9) return null;
  const k = 1 - age / 10;
  return (
    <g>
      <circle cx={x} cy={y} r={30 + age * 12} fill={RUBY} opacity={0.38 * k} />
      <circle cx={x} cy={y} r={20 * k} fill={CORE} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = random(`${seed}-a-${i}`) * Math.PI * 2;
        const r = 30 + age * (14 + random(`${seed}-s-${i}`) * 22);
        return (
          <line
            key={i}
            x1={x + Math.cos(a) * r}
            y1={y + Math.sin(a) * r}
            x2={x + Math.cos(a) * (r + 52 * k)}
            y2={y + Math.sin(a) * (r + 52 * k)}
            stroke={i % 4 === 0 ? CORE : i % 3 === 0 ? HOT : RUBY}
            strokeWidth={5 * k}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
};

const beatClock = (g: number, beats: unknown) => {
  if (Array.isArray(beats)) {
    const list = beats as number[];
    let i = -1;
    while (i + 1 < list.length && list[i + 1] <= g) i++;
    return {
      beatNo: Math.max(0, i),
      hitAge: i < 0 ? 999 : Math.floor(g - list[i]),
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

const BORDER = 2 * (1040 + 1880);
const borderPoint = (d: number): Pt => {
  let q = ((d % BORDER) + BORDER) % BORDER;
  if (q < 1040) return { x: 20 + q, y: 20 };
  q -= 1040;
  if (q < 1880) return { x: 1060, y: 20 + q };
  q -= 1880;
  if (q < 1040) return { x: 1060 - q, y: 1900 };
  q -= 1040;
  return { x: 20, y: 1900 - q };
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
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7.2) : 0;
  const build = nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;

  const incCombo = isFirst ? -1 : comboAt(index);
  const nxtCombo = isLast ? -1 : comboAt(index + 1);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const e = easeIO(t);
  const whipIn = whipOut(t);
  const bell = Math.sin(t * Math.PI);

  const exit = isLast ? 0 : clamp01((frame - duration) / (OVERLAP_FRAMES - 1));
  const whipEx = whipOut(exit);
  const preExit = isLast ? 0 : clamp01((frame - (duration - 5)) / 5);
  const side = index % 2 === 0 ? 1 : -1;

  const slitReach = easeOut(clamp01(t / 0.35)) * 1080;
  const slitHalf = 3 + easeIn(clamp01((t - 0.25) / 0.75)) * 962;

  const X_ANG = Math.atan2(1920, 1080);
  const xReach = easeOut(clamp01(t / 0.4)) * 1300;
  const xHalf = 6 + easeIn(clamp01((t - 0.3) / 0.7)) * 560;

  const spinBase = Math.PI / 4 + (1 - easeOut(t)) * (Math.PI / 2) * side;
  const spinHalf = easeIn(t) * 830;

  const burstR = easeOut(t) * 1160;
  const sweepP = -300 + e * 1700;
  const mirror = (x: number) => (side > 0 ? x : 1080 - x);
  const stripP = (i: number) => easeIO(clamp01(t * 1.5 - i * 0.1));

  const isFadeaway = incCombo === 0 || incCombo === 6;
  const fadeRise = easeOut(clamp01(t / 0.28));
  const fadeFall = Math.pow(1 - clamp01((t - 0.28) / 0.72), 1.45);
  const fadeIntensity = fadeRise * fadeFall;

  let d = "";
  let clipPath: string | undefined;
  let wrapperTransform: string | undefined;
  let wrapperOpacity = 1;

  if (wipe && t < 0.999) {
    if (isFadeaway) {
      wrapperOpacity = easeIO(clamp01((t - 0.1) / 0.58));
    } else if (incCombo === 1) {
      wrapperTransform = `translateX(${((1 - whipIn) * 1080).toFixed(1)}px)`;
    } else if (incCombo === 5) {
      wrapperTransform = `translateX(${(-(1 - whipIn) * 1080).toFixed(1)}px)`;
    } else if (incCombo === 3) {
      wrapperTransform = `translateY(${(-(1 - whipIn) * 1920).toFixed(1)}px)`;
    } else if (incCombo === 7) {
      wrapperTransform = `translateY(${((1 - whipIn) * 1920).toFixed(1)}px)`;
    } else if (incCombo === 2) {
      d = rect(
        540 - slitReach / 2 - 2,
        960 - slitHalf,
        slitReach + 4,
        slitHalf * 2,
      );
      clipPath = `path("${d}")`;
    } else if (incCombo === 4) {
      d = `${band(X_ANG, xReach, xHalf)} ${band(-X_ANG, xReach, xHalf)}`;
      clipPath = `path("${d}")`;
    } else if (incCombo === 8) {
      d = poly([
        { x: mirror(0), y: 0 },
        { x: mirror(Math.max(0, sweepP + 260)), y: 0 },
        { x: mirror(Math.max(0, sweepP - 260)), y: 1920 },
        { x: mirror(0), y: 1920 },
      ]);
      clipPath = `path("${d}")`;
    } else if (incCombo === 9) {
      clipPath = `circle(${burstR.toFixed(1)}px at 540px 960px)`;
    } else if (incCombo === 10) {
      d = Array.from({ length: 6 }, (_, i) => {
        const w = stripP(i) * 1082;
        return w > 1 ? rect(i % 2 === 0 ? 0 : 1080 - w, i * 320, w, 321) : "";
      }).join(" ");
      clipPath = d.trim() ? `path("${d.trim()}")` : "inset(50%)";
    } else if (incCombo === 11) {
      d =
        spinHalf > 1
          ? `${band(spinBase, 1500, spinHalf)} ${band(spinBase + Math.PI / 2, 1500, spinHalf)}`
          : "";
      clipPath = d.trim() ? `path("${d.trim()}")` : "inset(50%)";
    }
  } else if (exit > 0) {
    if (nxtCombo === 1) {
      wrapperTransform = `translateX(${(-whipEx * 1068).toFixed(1)}px)`;
    } else if (nxtCombo === 5) {
      wrapperTransform = `translateX(${(whipEx * 1068).toFixed(1)}px)`;
    } else if (nxtCombo === 3) {
      wrapperTransform = `translateY(${(whipEx * 1905).toFixed(1)}px)`;
    } else if (nxtCombo === 7) {
      wrapperTransform = `translateY(${(-whipEx * 1905).toFixed(1)}px)`;
    }
  }

  const look = isLast ? 0 : index % 6;
  const surprise = index > 0 && !isLast && index % SURPRISE_EVERY === 3;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.22, 0.78, 1], [0, 0.45, 0.55, 1], CLAMP);

  // Under-damped spring gives real weighted overshoot and recoil on every cut
  const land = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 270, mass: 0.56 },
  });
  const enter = isFirst ? 0 : 1 - land;
  const enterMag = Math.abs(enter);
  const velIn = !isFirst && frame < 11 ? Math.pow(1 - frame / 11, 2.3) : 0;
  const velOut = exit > 0 ? Math.pow(1 - exit, 1.8) : preExit * preExit * 0.45;
  const localBeat = beatNo - beatClock(seg.start, beatFrames).beatNo;

  let cs = 1.11 + drift * 0.06;
  let cx = 0;
  let cy = 0;
  let cr = 0;
  if (look === 1) cs = 1.18 - drift * 0.06;
  if (look === 2) cs = Math.max(0, localBeat) % 2 === 0 ? 1.11 : 1.19;
  if (look === 3) cx = -26 + drift * 52;
  if (look === 4) cy = 32 - drift * 64;
  if (look === 5) cr = (-1.4 + drift * 2.8) * side;

  let enterX = 0;
  let enterY = 0;
  let enterR = 0;
  let enterZoom = 0;
  let skewX = 0;
  let skewY = 0;
  let blurDx = 0;
  let blurDy = 0;

  if (!isFirst && (enterMag > 0.001 || velIn > 0.001)) {
    switch (incCombo) {
      case 0:
        enterZoom = enter * 0.34;
        enterR = enter * 2.4 * side;
        break;
      case 1:
        enterX = enter * 90;
        enterR = enter * 3.8;
        enterZoom = velIn * 0.14;
        skewX = -velIn * 8.5;
        blurDx = velIn * 44;
        break;
      case 2:
        enterY = enter * 175;
        enterZoom = enter * 0.16;
        skewY = velIn * 4.5;
        blurDy = velIn * 36;
        break;
      case 3:
        enterY = -enter * 110;
        enterZoom = velIn * 0.14;
        skewY = -velIn * 6.5;
        blurDy = -velIn * 48;
        break;
      case 4:
        enterX = -enter * 145;
        enterY = -enter * 145;
        enterR = -enter * 7.5;
        enterZoom = enter * 0.22;
        blurDx = -velIn * 32;
        blurDy = -velIn * 32;
        break;
      case 5:
        enterX = -enter * 90;
        enterR = -enter * 3.8;
        enterZoom = velIn * 0.14;
        skewX = velIn * 8.5;
        blurDx = -velIn * 44;
        break;
      case 6:
        enterZoom = enter * 0.38;
        enterR = -enter * 4.2 * side;
        break;
      case 7:
        enterY = enter * 110;
        enterZoom = velIn * 0.14;
        skewY = velIn * 6.5;
        blurDy = velIn * 48;
        break;
      case 8:
        enterX = enter * 150 * side;
        enterY = -enter * 75;
        enterR = enter * 4.6 * side;
        enterZoom = enter * 0.16;
        skewX = -velIn * 6 * side;
        blurDx = velIn * 38 * side;
        break;
      case 9:
        enterZoom = enter * 0.36;
        break;
      case 10:
        enterX = enter * 155 * side;
        enterR = enter * 3.6 * side;
        enterZoom = enter * 0.14;
        skewX = -velIn * 6.5 * side;
        blurDx = velIn * 40 * side;
        break;
      case 11:
        enterX = enter * 130;
        enterY = enter * 130;
        enterR = enter * 9.5 * side;
        enterZoom = enter * 0.24;
        blurDx = velIn * 30;
        blurDy = velIn * 30;
        break;
    }
  }

  // Anticipation pull + outgoing whip stretch before next beat cut
  let exitZoom = 0;
  let exitR = 0;
  if (preExit > 0 || exit > 0) {
    const outForce = Math.max(
      preExit * preExit * 0.55,
      exit > 0 ? 1 - exit * 0.45 : 0,
    );
    if (nxtCombo === 1) {
      skewX += outForce * 7.5;
      blurDx -= velOut * 40;
      exitZoom = preExit * 0.05;
    } else if (nxtCombo === 5) {
      skewX -= outForce * 7.5;
      blurDx += velOut * 40;
      exitZoom = preExit * 0.05;
    } else if (nxtCombo === 3) {
      skewY += outForce * 6;
      blurDy += velOut * 42;
      exitZoom = preExit * 0.05;
    } else if (nxtCombo === 7) {
      skewY -= outForce * 6;
      blurDy -= velOut * 42;
      exitZoom = preExit * 0.05;
    } else if (nxtCombo === 0 || nxtCombo === 6) {
      exitZoom = easeIn(Math.max(preExit * 0.5, exit)) * 0.24;
      exitR = easeIn(exit) * 3.5 * side;
    } else {
      exitZoom = easeIn(exit) * 0.16;
      exitR = easeIn(exit) * 2.4 * side;
    }
  }

  // Smooth handheld float (organic movement, never robotic or frozen)
  const floatX =
    Math.sin(g * 0.14 + index * 1.3) * 6.5 + Math.cos(g * 0.23 + index) * 3.5;
  const floatY =
    Math.cos(g * 0.12 + index * 1.9) * 7.5 + Math.sin(g * 0.21) * 3.5;
  const floatR = Math.sin(g * 0.11 + index * 0.8) * 0.55;

  // Smooth damped harmonic beat shake (zero random frame teleporting)
  const beatAng = random(`cy-dir-${beatNo}`) * Math.PI * 2;
  const beatImpulse = Math.exp(-hitAge / (isDrop ? 4.4 : 2.1));
  const beatBounce =
    Math.sin(hitAge * 1.25) * Math.exp(-hitAge / (isDrop ? 5.6 : 2.8));
  const subBassHum = Math.sin(hitAge * 2.55) * drop * 11;
  const beatAmp = isDrop ? 54 : 16;
  const beatShakeX =
    Math.cos(beatAng) * (beatBounce * 0.72 + beatImpulse * 0.28) * beatAmp +
    subBassHum * 0.65;
  const beatShakeY =
    Math.sin(beatAng) *
      (beatBounce * 0.72 + beatImpulse * 0.28) *
      beatAmp *
      1.15 -
    subBassHum;
  const beatShakeR =
    (beatBounce * (isDrop ? 3.2 : 0.8) + Math.sin(hitAge * 2.1) * drop * 0.7) *
    (beatNo % 2 === 0 ? 1 : -1);

  // Smooth weighted cut-impact recoil
  const cutDecay = !isFirst && frame < 14 ? Math.exp(-frame / 3.8) : 0;
  const cutWave = Math.cos(frame * 1.35) * cutDecay;
  const cutShakeX = Math.sin(index * 2.1) * cutWave * 28;
  const cutShakeY = Math.cos(index * 1.7) * cutWave * 34;
  const cutShakeR = cutWave * 2.1 * side;

  // Smooth pre-drop charge tension (clean sine tremor, no erratic noise)
  const chargeTremorX = build > 0 ? Math.sin(g * 2.35) * build * build * 9 : 0;
  const chargeTremorY = build > 0 ? Math.cos(g * 2.75) * build * build * 9 : 0;

  const camX = cx + floatX + beatShakeX + cutShakeX + chargeTremorX + enterX;
  const camY = cy + floatY + beatShakeY + cutShakeY + chargeTremorY + enterY;
  const camR = cr + floatR + beatShakeR + cutShakeR + enterR + exitR;
  const punch =
    kick * 0.045 +
    drop * 0.125 -
    build * 0.035 +
    cutDecay * 0.07 +
    enterZoom +
    exitZoom;

  // Exact overscan safety floor accounting for pan, rotation, skew, and 3D tilt
  const rad = (Math.abs(camR) * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const skewXPad = Math.abs(Math.tan((skewX * Math.PI) / 180)) * 960;
  const skewYPad = Math.abs(Math.tan((skewY * Math.PI) / 180)) * 540;
  const effX = Math.abs(camX) + skewXPad;
  const effY = Math.abs(camY) + skewYPad;
  const needScaleX = ((540 + effX) * cosR + (960 + effY) * sinR) / 540;
  const needScaleY = ((960 + effY) * cosR + (540 + effX) * sinR) / 960;
  const minSafeScale =
    Math.max(needScaleX, needScaleY) + (surprise ? 0.15 : 0.025);
  const finalScale = Math.max(cs + punch + (surprise ? 0.12 : 0), minSafeScale);

  const tilt = surprise
    ? `perspective(1600px) rotateY(${((-13 + drift * 26) * side).toFixed(2)}deg) `
    : "";
  const skewStr =
    Math.abs(skewX) > 0.05 || Math.abs(skewY) > 0.05
      ? ` skew(${skewX.toFixed(2)}deg, ${skewY.toFixed(2)}deg)`
      : "";
  const camTransform = `${tilt}translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camR.toFixed(2)}deg)${skewStr} scale(${finalScale.toFixed(3)})`;

  let bright = 1 + kick * 0.09 + drop * 0.3 + cutDecay * 0.24 - build * 0.16;
  if (wipe && isFadeaway) bright += fadeIntensity * 0.65;
  if (exit > 0 && (nxtCombo === 0 || nxtCombo === 6))
    bright += easeIn(exit) * 0.45;

  const grades = [
    "contrast(1.3) saturate(1.22)",
    "grayscale(0.85) contrast(1.45)",
    "contrast(1.35) saturate(1.32)",
    "contrast(1.4) saturate(0.82)",
    "contrast(1.32) saturate(1.18)",
    "grayscale(0.6) contrast(1.45)",
  ];
  const grade = `${grades[look]} brightness(${bright.toFixed(2)})`;

  const photo = (filter: string, style: React.CSSProperties = {}) => (
    <Img
      src={src}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "cover",
        objectPosition: "50% 50%",
        filter,
        ...style,
      }}
    />
  );

  const split = drop * 38 + cutDecay * 26 + (wipe ? bell * 24 : 0) + kick * 7;
  const motionBlurMag = Math.hypot(blurDx, blurDy);

  const runners = [0, 1].map((k) => {
    const head =
      g * (52 + drop * 52 + cutDecay * 38) + k * (BORDER / 2) + index * 400;
    return Array.from({ length: 26 }, (_, i) => borderPoint(head - i * 22))
      .map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`)
      .join(" ");
  });

  const volleyOn = isDrop && hitAge < 9;
  const volley = volleyOn
    ? [0, 1].map((k) => {
        const s = `cy-v-${beatNo}-${k}`;
        const fromLeft = (k + beatNo / DROP_EVERY) % 2 === 0;
        const y0 =
          k === 0
            ? 180 + random(`${s}-a`) * 260
            : 1440 + random(`${s}-a`) * 260;
        const a = { x: fromLeft ? -60 : 1140, y: y0 };
        const hit = {
          x: fromLeft ? 1060 : 20,
          y: y0 + (random(`${s}-b`) - 0.5) * 320,
        };
        const reach = easeOut(clamp01((hitAge + 1) / 3));
        const b = {
          x: a.x + (hit.x - a.x) * reach,
          y: a.y + (hit.y - a.y) * reach,
        };
        return { a, b, hit, s };
      })
    : [];

  let xAge = -1;
  if (!isLast) {
    for (let a = 0; a < 16 && g - a >= 0; a++) {
      const c = beatClock(g - a, beatFrames);
      if (c.hitAge === 0 && c.beatNo % X_FLASH_EVERY === 6) {
        xAge = a;
        break;
      }
    }
  }
  const slash = (delay: number, flip: boolean) => {
    const p = easeOut(clamp01((xAge - delay) / 4));
    const a = { x: flip ? 1140 : -60, y: 260 };
    const b = { x: flip ? -60 : 1140, y: 1660 };
    return {
      a,
      b: { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p },
      on: xAge >= delay,
    };
  };

  const surge = 1 + drop * 2.1 + kick * 0.6 + cutDecay * 1.4;

  const quartzShards = Array.from({ length: 24 }, (_, i) => {
    const spd = 4.5 + (i % 5) * 2.6;
    const y =
      2040 -
      ((g * spd + drop * 22 + random(`cy-qy-${i}-${index}`) * 2180) % 2180);
    const edgeBand = i < 18;
    const xBase = edgeBand
      ? i % 2 === 0
        ? random(`cy-qx-${i}`) * 290
        : 1080 - random(`cy-qx-${i}`) * 290
      : random(`cy-qx-${i}`) * 1080;
    const x = xBase + Math.sin(g * 0.055 + i * 1.9) * 36;
    const rx = (3.5 + (i % 4) * 2.1) * (1 + kick * 0.25 + drop * 0.42);
    const ry = rx * (2.1 + (i % 3) * 0.65);
    const rot = g * (0.04 + (i % 4) * 0.02) * (i % 2 === 0 ? 1 : -1) + i;
    const glint = 0.55 + 0.45 * Math.sin(g * 0.26 + i * 2.3);
    const col =
      i % 5 === 0 ? CORE : i % 3 === 0 ? HOT : i % 2 === 0 ? RUBY : CRIMSON;
    const op = clamp01(
      (0.36 + glint * 0.34 + drop * 0.3) * (edgeBand ? 1 : 0.55),
    );
    return {
      pts: diamond(x, y, rx, ry, rot),
      corePts: diamond(x, y, rx * 0.45, ry * 0.45, rot),
      col,
      op,
    };
  });

  const visorStreaks = Array.from({ length: 16 }, (_, i) => {
    const dir = i % 2 === 0 ? 1 : -1;
    const spd = (26 + (i % 5) * 14) * (1 + drop * 0.85 + cutDecay * 0.65);
    const travel = (g * spd + random(`cy-hx-${i}`) * 1500) % 1500;
    const x = dir > 0 ? travel - 220 : 1300 - travel;
    const y = 140 + random(`cy-hy-${i}-${index % 4}`) * 1640;
    const len = (55 + (i % 4) * 38) * (1 + drop * 1.1 + kick * 0.4);
    const w = 1.6 + (i % 3) * 1.1;
    const col = i % 4 === 0 ? CORE : i % 2 === 0 ? RUBY : HOT;
    const op = clamp01(0.22 + drop * 0.46 + kick * 0.18 + cutDecay * 0.3);
    return { x1: x, x2: x + dir * len, y, w, col, op };
  });

  const plasmaSparks = Array.from({ length: 42 }, (_, i) => {
    const baseSpd = 10 + (i % 7) * 4;
    const y =
      2040 -
      ((g * baseSpd + drop * 28 + random(`cy-ey-${i}-${index}`) * 2180) % 2180);
    const edgeBias = i < 32;
    const rawX = edgeBias
      ? i % 2 === 0
        ? random(`cy-ex-${i}`) * 320
        : 1080 - random(`cy-ex-${i}`) * 320
      : random(`cy-ex-${i}`) * 1080;
    const driftAng = (random(`cy-ed-${i}`) - 0.5) * 0.5;
    const x = rawX + Math.sin(g * 0.085 + i * 1.4) * 34;
    const len = baseSpd * (2.0 + (i % 3) * 0.8) * Math.min(2.3, surge);
    const dx = Math.sin(driftAng) * len;
    const dy = Math.cos(driftAng) * len;
    const w = (1.8 + (i % 4) * 1.2) * (1 + drop * 0.32);
    const col =
      i % 6 === 0 ? CORE : i % 9 === 0 ? GOLD : i % 3 === 0 ? HOT : RUBY;
    const op = clamp01(0.42 + (i % 4) * 0.14 + drop * 0.28);
    return { x, y, dx, dy, w, col, op };
  });

  const dropShards =
    isDrop && hitAge < 15
      ? Array.from({ length: 24 }, (_, i) => {
          const a =
            (i / 24) * Math.PI * 2 +
            (random(`cy-ds-${beatNo}-${i}`) - 0.5) * 0.2;
          const speed = 44 + random(`cy-dsv-${beatNo}-${i}`) * 66;
          const dist = 70 + easeOut(hitAge / 15) * speed * 14;
          const tail = (1 - hitAge / 15) * (58 + speed * 0.9);
          return {
            x1: 540 + Math.cos(a) * dist,
            y1: 960 + Math.sin(a) * dist * 1.25,
            x2: 540 + Math.cos(a) * (dist + tail),
            y2: 960 + Math.sin(a) * (dist + tail) * 1.25,
            w: (3 + (i % 3) * 2) * (1 - hitAge / 15),
            col: i % 4 === 0 ? CORE : i % 3 === 0 ? HOT : RUBY,
            op: (1 - hitAge / 15) * 0.95,
          };
        })
      : [];

  const cutShards =
    !isFirst && frame < 11
      ? Array.from({ length: 18 }, (_, i) => {
          const a = random(`cy-cs-${index}-${i}`) * Math.PI * 2;
          const speed = 38 + random(`cy-csv-${index}-${i}`) * 64;
          const dist = 120 + easeOut(frame / 11) * speed * 12;
          const tail = (1 - frame / 11) * 86;
          return {
            x1: 540 + Math.cos(a) * dist,
            y1: 960 + Math.sin(a) * dist * 1.2,
            x2: 540 + Math.cos(a) * (dist + tail),
            y2: 960 + Math.sin(a) * (dist + tail) * 1.2,
            w: (2.5 + (i % 3) * 1.5) * (1 - frame / 11),
            col: i % 3 === 0 ? CORE : i % 2 === 0 ? HOT : RUBY,
            op: (1 - frame / 11) * 0.9,
          };
        })
      : [];

  const speedPower = Math.max(drop, cutDecay * 0.9, build * 0.55);
  const speedLines =
    speedPower > 0.14
      ? Array.from({ length: 26 }, (_, i) => {
          const a =
            (i / 26) * Math.PI * 2 +
            random(`cy-sl-${Math.floor(g / 2)}-${i}`) * 0.12;
          const rIn = 470 + random(`cy-slr-${Math.floor(g / 2)}-${i}`) * 250;
          const rOut = rIn + 220 + speedPower * 240;
          return {
            x1: 540 + Math.cos(a) * rIn,
            y1: 960 + Math.sin(a) * rIn * 1.45,
            x2: 540 + Math.cos(a) * rOut,
            y2: 960 + Math.sin(a) * rOut * 1.45,
            w: 2 + (i % 3) * 1.5,
            col: i % 4 === 0 ? CORE : RUBY,
            op: speedPower * (0.35 + (i % 3) * 0.18),
          };
        })
      : [];

  const rightEdgeX = (1 - whipIn) * 1080;
  const leftEdgeX = whipIn * 1080;
  const topEdgeY = whipIn * 1920;
  const bottomEdgeY = (1 - whipIn) * 1920;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          clipPath,
          transform: wrapperTransform,
          opacity: wrapperOpacity,
          backgroundColor: NIGHT,
        }}
      >
        <AbsoluteFill style={{ transform: camTransform }}>
          {photo(grade)}

          {/* Directional motion-blur echo ghosts during high-velocity whips */}
          {motionBlurMag > 6 &&
            [1, 2].map((step) => (
              <AbsoluteFill
                key={`mb-${step}`}
                style={{
                  opacity: step === 1 ? 0.3 : 0.15,
                  transform: `translate(${(blurDx * step * 0.65).toFixed(1)}px, ${(blurDy * step * 0.65).toFixed(1)}px)`,
                }}
              >
                {photo(grade)}
              </AbsoluteFill>
            ))}

          {/* Chromatic RGB impact split */}
          {split > 7 &&
            [-1, 1].map((s) => (
              <AbsoluteFill
                key={s}
                style={{
                  mixBlendMode: "screen",
                  opacity: Math.min(0.4, split * 0.009),
                  transform: `translate(${(s * split).toFixed(1)}px, 0px)`,
                }}
              >
                {photo(
                  `grayscale(1) sepia(1) saturate(6.5) hue-rotate(${s < 0 ? -50 : 175}deg) brightness(0.76)`,
                )}
              </AbsoluteFill>
            ))}

          {/* Beat-drop optic aura shock echo */}
          {isDrop && hitAge < 10 && (
            <AbsoluteFill
              style={{
                mixBlendMode: "screen",
                opacity: 0.44 * (1 - hitAge / 10),
                transform: `scale(${(1.04 + hitAge * 0.024).toFixed(3)})`,
              }}
            >
              {photo(
                "grayscale(1) sepia(1) saturate(7.5) hue-rotate(-50deg) contrast(1.45) brightness(0.85)",
              )}
            </AbsoluteFill>
          )}
        </AbsoluteFill>

        <AbsoluteFill
          style={{
            background: `linear-gradient(160deg, ${NAVY_GLOW}55 0%, transparent 38%, transparent 62%, ${RUBY}55 100%)`,
            mixBlendMode: "screen",
            opacity: 0.4 + kick * 0.28,
          }}
        />
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse at 50% 45%, transparent 48%, rgba(4,6,15,0.45) 78%, rgba(4,6,15,0.9) 100%)",
          }}
        />
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 50% 50%, transparent 45%, ${RUBY} 125%)`,
            mixBlendMode: "screen",
            opacity:
              0.14 + kick * 0.16 + drop * 0.36 + build * 0.22 + cutDecay * 0.22,
          }}
        />

        <AbsoluteFill style={{ mixBlendMode: "screen" }}>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {speedLines.map((l, i) => (
              <line
                key={`sl-${i}`}
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={l.col}
                strokeWidth={l.w}
                strokeLinecap="round"
                opacity={l.op}
              />
            ))}

            {visorStreaks.map((h, i) => (
              <g key={`vs-${i}`} opacity={h.op}>
                <line
                  x1={h.x1}
                  y1={h.y}
                  x2={h.x2}
                  y2={h.y}
                  stroke={RUBY}
                  strokeWidth={h.w * 3.2}
                  opacity={0.35}
                  strokeLinecap="round"
                />
                <line
                  x1={h.x1}
                  y1={h.y}
                  x2={h.x2}
                  y2={h.y}
                  stroke={h.col}
                  strokeWidth={h.w}
                  strokeLinecap="round"
                />
              </g>
            ))}

            {runners.map((pts, i) => (
              <g
                key={i}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline
                  points={pts}
                  stroke={RUBY}
                  strokeWidth={20 + drop * 16}
                  opacity={0.42}
                />
                <polyline points={pts} stroke={HOT} strokeWidth={7} />
                <polyline points={pts} stroke={CORE} strokeWidth={2.5} />
              </g>
            ))}

            {build > 0 &&
              Array.from({ length: 28 }, (_, i) => {
                const a = (i / 28) * Math.PI * 2 + random(`cy-c-${i}`) * 0.2;
                const r = 520 + (1 - build) * 520 + random(`cy-cr-${i}`) * 140;
                return (
                  <line
                    key={i}
                    x1={540 + Math.cos(a) * r}
                    y1={960 + Math.sin(a) * r * 1.3}
                    x2={540 + Math.cos(a) * (r + 140)}
                    y2={960 + Math.sin(a) * (r + 140) * 1.3}
                    stroke={i % 3 === 0 ? CORE : RUBY}
                    strokeWidth={3 + (i % 3)}
                    strokeLinecap="round"
                    opacity={build}
                  />
                );
              })}

            {volley.map((v, i) => (
              <g key={i}>
                <Laser a={v.a} b={v.b} w={0.9 * Math.exp(-hitAge / 7)} />
                <Impact x={v.hit.x} y={v.hit.y} age={hitAge - 2} seed={v.s} />
              </g>
            ))}

            {!isLast &&
              xAge >= 0 &&
              [slash(0, false), slash(3, true)].map((s, i) =>
                s.on ? (
                  <Laser
                    key={i}
                    a={s.a}
                    b={s.b}
                    w={1.1 * (1 - xAge / 16)}
                    op={1 - easeIn(xAge / 16)}
                  />
                ) : null,
              )}

            {isDrop && hitAge < 14 && (
              <g fill="none" opacity={1 - hitAge / 14}>
                <circle
                  cx={540}
                  cy={960}
                  r={180 + easeOut(hitAge / 14) * 920}
                  stroke={RUBY}
                  strokeWidth={42}
                  opacity={0.5}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={180 + easeOut(hitAge / 14) * 920}
                  stroke={CORE}
                  strokeWidth={6}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={80 + easeOut(hitAge / 14) * 620}
                  stroke={HOT}
                  strokeWidth={4}
                  opacity={0.75}
                />
              </g>
            )}

            {dropShards.map((s, i) => (
              <line
                key={`ds-${i}`}
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                stroke={s.col}
                strokeWidth={s.w}
                strokeLinecap="round"
                opacity={s.op}
              />
            ))}
            {cutShards.map((s, i) => (
              <line
                key={`cs-${i}`}
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                stroke={s.col}
                strokeWidth={s.w}
                strokeLinecap="round"
                opacity={s.op}
              />
            ))}

            {quartzShards.map((q, i) => (
              <g key={`qs-${i}`} opacity={q.op}>
                <polygon points={q.pts} fill={q.col} />
                <polygon points={q.corePts} fill={CORE} opacity={0.75} />
              </g>
            ))}

            {plasmaSparks.map((m, i) => (
              <g key={`em-${i}`} opacity={m.op}>
                <line
                  x1={m.x}
                  y1={m.y}
                  x2={m.x + m.dx}
                  y2={m.y + m.dy}
                  stroke={m.col}
                  strokeWidth={m.w}
                  strokeLinecap="round"
                />
                {i % 3 === 0 && (
                  <circle
                    cx={m.x}
                    cy={m.y}
                    r={m.w * 0.85}
                    fill={CORE}
                    opacity={0.85}
                  />
                )}
              </g>
            ))}
          </svg>
        </AbsoluteFill>

        {drop > 0.08 && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 1240,
              height: 68,
              background: `linear-gradient(180deg, transparent, ${RUBY}66 35%, ${CORE} 50%, ${RUBY}66 65%, transparent)`,
              mixBlendMode: "screen",
              opacity: drop * 0.85,
              transform: `scaleY(${0.35 + drop * 0.75})`,
            }}
          />
        )}

        <AbsoluteFill
          style={{
            background: RUBY,
            mixBlendMode: "overlay",
            opacity:
              isDrop && hitAge < 3
                ? 0.58 - hitAge * 0.17
                : kick * 0.08 + cutDecay * 0.16,
          }}
        />
      </AbsoluteFill>

      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: isFadeaway ? 1 : t > 0.75 ? (1 - t) * 4 : 1,
          }}
        >
          {incCombo === 0 && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 960 - (140 + fadeIntensity * 340),
                  height: (140 + fadeIntensity * 340) * 2,
                  background: `linear-gradient(180deg, transparent 0%, ${DEEP_RED}88 22%, ${RUBY}DD 42%, ${CORE} 50%, ${RUBY}DD 58%, ${DEEP_RED}88 78%, transparent 100%)`,
                  opacity: clamp01(fadeIntensity * 1.25),
                }}
              />
              <svg width="1080" height="1920" viewBox="0 0 1080 1920">
                <Laser
                  a={{ x: 540 - 680 * easeOut(clamp01(t / 0.28)), y: 960 }}
                  b={{ x: 540 + 680 * easeOut(clamp01(t / 0.28)), y: 960 }}
                  w={2.8 * fadeIntensity}
                  op={fadeIntensity}
                />
                {[-1, 1].map((s) => (
                  <Laser
                    key={s}
                    a={{ x: 0, y: 960 + s * (28 + t * 240) }}
                    b={{ x: 1080, y: 960 + s * (28 + t * 240) }}
                    w={0.65 * fadeIntensity}
                    op={fadeIntensity * 0.85}
                  />
                ))}
                <Impact
                  x={540}
                  y={960}
                  age={frame - 1}
                  seed={`cy-vf-${index}`}
                />
              </svg>
            </>
          )}

          {incCombo === 6 && (
            <>
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `radial-gradient(circle at 50% 50%, ${CORE} 0%, ${HOT}EE 16%, ${RUBY}BB 38%, ${DEEP_RED}55 62%, transparent 82%)`,
                  opacity: clamp01(fadeIntensity * 1.15),
                  transform: `scale(${(0.55 + easeOut(t) * 0.85).toFixed(3)})`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 860,
                  height: 200,
                  background: `linear-gradient(180deg, transparent, ${RUBY}99 34%, ${CORE} 50%, ${RUBY}99 66%, transparent)`,
                  opacity: clamp01(fadeIntensity * 1.2),
                  transform: `scaleY(${(0.25 + fadeIntensity * 1.1).toFixed(3)})`,
                }}
              />
              <svg width="1080" height="1920" viewBox="0 0 1080 1920">
                <circle
                  cx={540}
                  cy={960}
                  r={100 + easeOut(t) * 980}
                  fill="none"
                  stroke={RUBY}
                  strokeWidth={46 * fadeIntensity}
                  opacity={fadeIntensity * 0.75}
                />
                <circle
                  cx={540}
                  cy={960}
                  r={100 + easeOut(t) * 980}
                  fill="none"
                  stroke={CORE}
                  strokeWidth={7 * fadeIntensity}
                  opacity={fadeIntensity}
                />
                <Impact x={540} y={960} age={frame} seed={`cy-cf-${index}`} />
              </svg>
            </>
          )}

          {!isFadeaway && (
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              {incCombo === 1 && (
                <g>
                  <Laser
                    a={{ x: rightEdgeX, y: -40 }}
                    b={{ x: rightEdgeX, y: 1960 }}
                    w={1.9}
                  />
                  <Impact
                    x={rightEdgeX}
                    y={960}
                    age={frame % 5}
                    seed={`cy-wr-${index}`}
                  />
                </g>
              )}

              {incCombo === 5 && (
                <g>
                  <Laser
                    a={{ x: leftEdgeX, y: -40 }}
                    b={{ x: leftEdgeX, y: 1960 }}
                    w={1.9}
                  />
                  <Impact
                    x={leftEdgeX}
                    y={960}
                    age={frame % 5}
                    seed={`cy-wl-${index}`}
                  />
                </g>
              )}

              {incCombo === 3 && (
                <g>
                  <Laser
                    a={{ x: -40, y: topEdgeY }}
                    b={{ x: 1120, y: topEdgeY }}
                    w={1.9}
                  />
                  <Impact
                    x={540}
                    y={topEdgeY}
                    age={frame % 5}
                    seed={`cy-wt-${index}`}
                  />
                </g>
              )}

              {incCombo === 7 && (
                <g>
                  <Laser
                    a={{ x: -40, y: bottomEdgeY }}
                    b={{ x: 1120, y: bottomEdgeY }}
                    w={1.9}
                  />
                  <Impact
                    x={540}
                    y={bottomEdgeY}
                    age={frame % 5}
                    seed={`cy-wb-${index}`}
                  />
                </g>
              )}

              {incCombo === 2 &&
                [-1, 1].map((s) => (
                  <Laser
                    key={s}
                    a={{ x: 540 - slitReach / 2, y: 960 + s * slitHalf }}
                    b={{ x: 540 + slitReach / 2, y: 960 + s * slitHalf }}
                    w={1.3}
                  />
                ))}

              {incCombo === 4 && (
                <g>
                  {[X_ANG, -X_ANG].map((a) =>
                    [-1, 1].map((s) => {
                      const c = Math.cos(a);
                      const n = Math.sin(a);
                      const mid = {
                        x: 540 - n * xHalf * s,
                        y: 960 + c * xHalf * s,
                      };
                      return (
                        <Laser
                          key={`${a}-${s}`}
                          a={{ x: mid.x - c * xReach, y: mid.y - n * xReach }}
                          b={{ x: mid.x + c * xReach, y: mid.y + n * xReach }}
                          w={1.15}
                        />
                      );
                    }),
                  )}
                  <Impact
                    x={540}
                    y={960}
                    age={frame - 2}
                    seed={`cy-x-${index}`}
                  />
                </g>
              )}

              {incCombo === 8 && (
                <g>
                  <Laser
                    a={{ x: mirror(sweepP + 260), y: 0 }}
                    b={{ x: mirror(sweepP - 260), y: 1920 }}
                    w={2}
                  />
                  <Impact
                    x={mirror(sweepP)}
                    y={960}
                    age={frame % 5}
                    seed={`cy-sw-${index}-${Math.floor(frame / 5)}`}
                  />
                </g>
              )}

              {incCombo === 9 && (
                <g>
                  <circle
                    cx={540}
                    cy={960}
                    r={burstR}
                    fill="none"
                    stroke={RUBY}
                    strokeWidth={60}
                    opacity={0.5}
                  />
                  <circle
                    cx={540}
                    cy={960}
                    r={burstR}
                    fill="none"
                    stroke={CORE}
                    strokeWidth={9}
                  />
                  {Array.from({ length: 16 }, (_, i) => {
                    const a = (i / 16) * Math.PI * 2 + index;
                    return (
                      <Laser
                        key={i}
                        a={{
                          x: 540 + Math.cos(a) * burstR,
                          y: 960 + Math.sin(a) * burstR,
                        }}
                        b={{
                          x: 540 + Math.cos(a) * (burstR + 260),
                          y: 960 + Math.sin(a) * (burstR + 260),
                        }}
                        w={0.4}
                      />
                    );
                  })}
                </g>
              )}

              {incCombo === 10 &&
                Array.from({ length: 6 }, (_, i) => {
                  const p = stripP(i);
                  if (p <= 0.01 || p >= 0.99) return null;
                  const left = i % 2 === 0;
                  const head = left ? p * 1080 : 1080 - p * 1080;
                  const y = i * 320 + 160;
                  return (
                    <g key={i}>
                      <Laser
                        a={{ x: left ? 0 : 1080, y }}
                        b={{ x: head, y }}
                        w={0.55}
                      />
                      <Laser
                        a={{ x: head, y: y - 160 }}
                        b={{ x: head, y: y + 160 }}
                        w={0.8}
                      />
                    </g>
                  );
                })}

              {incCombo === 11 &&
                [spinBase, spinBase + Math.PI / 2].map((a) =>
                  [-1, 1].map((s) => {
                    const c = Math.cos(a);
                    const n = Math.sin(a);
                    const mid = {
                      x: 540 - n * spinHalf * s,
                      y: 960 + c * spinHalf * s,
                    };
                    return (
                      <Laser
                        key={`${a}-${s}`}
                        a={{ x: mid.x - c * 1500, y: mid.y - n * 1500 }}
                        b={{ x: mid.x + c * 1500, y: mid.y + n * 1500 }}
                        w={1}
                      />
                    );
                  }),
                )}
            </svg>
          )}
        </AbsoluteFill>
      )}

      {/* Crisp beat-impact exposure flash */}
      {!isFirst && frame < 4 && (
        <AbsoluteFill
          style={{
            background: isFadeaway ? CORE : HOT,
            mixBlendMode: "screen",
            opacity: (isFadeaway ? 0.45 : 0.42) * (1 - frame / 4),
            pointerEvents: "none",
          }}
        />
      )}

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
            backgroundColor: "rgba(4,6,15,0.86)",
            borderLeft: `5px solid ${RUBY}`,
            borderRight: `3px solid ${accent}`,
          }}
        >
          <div
            style={{
              width: 28,
              height: 8,
              background: RUBY,
              boxShadow: `0 0 ${10 + kick * 14}px ${RUBY}`,
            }}
          />
          <span
            style={{
              fontFamily,
              fontWeight: 800,
              fontSize: 28,
              letterSpacing: 4,
              color: CORE,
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

export const CyclopsOpticBlast: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={NIGHT} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
