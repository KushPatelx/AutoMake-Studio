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

// MESSI GOAT AURA: Argentina celeste + white, World Cup gold, night-sky black
const NIGHT = "#020712";
const NAVY = "#0A2A5E";
const SKY = "#75C7FF";
const SKY_DEEP = "#2E8BE0";
const WHITE = "#FFFFFF";
const GOLD = "#FFC93C";
const GOLD_LIGHT = "#FFE9A6";

const OVERLAP_FRAMES = 12;
const DROP_EVERY = 4; // every Nth beat is a drop, match this to the track

// 8 transitions, one per cut, repeating after 8
// 0 sol de mayo | 1 dribble weave | 2 nutmeg | 3 celeste stripes
// 4 three stars | 5 left-foot curve | 6 world cup shimmer | 7 trophy rise
const ORDER = [1, 0, 3, 5, 2, 4, 6, 7];
const typeAt = (i: number) => ORDER[(Math.max(1, i) - 1) % ORDER.length];

const SURPRISE_EVERY = 5; // 3D orbit shot every Nth cut, rare on purpose so it never lags
const isSurprise = (i: number, total: number) =>
  i > 0 && i < total - 1 && i % SURPRISE_EVERY === 3;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

type Pt = { x: number; y: number };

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

// 5-point star outline
const starPts = (cx: number, cy: number, R: number, rot: number) =>
  Array.from({ length: 10 }, (_, k) => {
    const a = rot + (k * Math.PI) / 5 - Math.PI / 2;
    const r = k % 2 === 0 ? R : R * 0.42;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");

// circle as an svg path (usable inside clip-path: path())
const circlePath = (cx: number, cy: number, r: number) =>
  `M${(cx - r).toFixed(1)} ${cy} a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0 a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0 Z`;

// wavy vertical edge for the dribble weave (follows an S-curve down the frame)
const weaveEdge = (
  P: number,
  amp: number,
  phase: number,
  mirror: boolean,
): Pt[] =>
  Array.from({ length: 25 }, (_, i) => {
    const y = (i / 24) * 1920;
    const x = P + Math.sin((y / 1920) * Math.PI * 3 + phase) * amp;
    return { x: mirror ? 1080 - x : x, y };
  });

// dribble ribbon: an S-curve the player "weaves" along, bottom to top
const weavePoint = (q: number, dir: number): Pt => ({
  x: 540 + Math.sin(q * Math.PI * 2.6) * 360 * dir,
  y: 1880 - q * 1760,
});
const ribbon = (tail: number, head: number, width: number, dir: number) => {
  const up: string[] = [];
  const down: string[] = [];
  for (let i = 0; i <= 36; i++) {
    const k = i / 36;
    const q = tail + (head - tail) * k;
    const a = weavePoint(Math.max(0, q - 0.008), dir);
    const b = weavePoint(Math.min(1, q + 0.008), dir);
    const p = weavePoint(q, dir);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const w = (Math.sin(Math.PI * Math.pow(k, 1.2)) * width) / 2;
    const nx = (-(b.y - a.y) / len) * w;
    const ny = ((b.x - a.x) / len) * w;
    up.push(`${(p.x + nx).toFixed(1)},${(p.y + ny).toFixed(1)}`);
    down.unshift(`${(p.x - nx).toFixed(1)},${(p.y - ny).toFixed(1)}`);
  }
  return up.concat(down).join(" ");
};

const ARC_EVERY = 8;
const ARC_LIFE = 26;

const DribbleRibbon: React.FC<{ age: number; no: number; accent: string }> = ({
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
          points={ribbon(tail, head, 300, dir)}
          fill={SKY_DEEP}
          opacity={0.22}
        />
        <polygon
          points={ribbon(tail, head, 170, dir)}
          fill={SKY}
          opacity={0.55}
        />
        <polygon
          points={ribbon(tail, head, 92, dir)}
          fill={accent}
          opacity={0.92}
        />
        <polygon points={ribbon(tail, head, 32, dir)} fill={WHITE} />
      </g>
      {Array.from({ length: 70 }, (_, i) => {
        const born = random(`mp-b-${i}`) * ARC_LIFE * 0.7;
        const life = age - born;
        if (life < 0 || life > 14) return null;
        const o = weavePoint(headAt(born), dir);
        const ang = random(`mp-a-${i}`) * Math.PI * 2;
        const dist = 30 + life * (4 + random(`mp-s-${i}`) * 11);
        return (
          <polygon
            key={i}
            points={starPts(
              o.x + Math.cos(ang) * dist,
              o.y + Math.sin(ang) * dist + life * life * 0.3,
              (4 + random(`mp-r-${i}`) * 8) * (1 - life / 16),
              life * 0.3,
            )}
            fill={[accent, WHITE, SKY][i % 3]}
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

  // ===== BEAT =====
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const kick = Math.exp(-hitAge / 3.2);
  const isDrop = beatNo > 0 && beatNo % DROP_EVERY === 0;
  const drop = isDrop ? Math.exp(-hitAge / 7.5) : 0;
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
  const x = easeIO(exit);
  const side = index % 2 === 0 ? 1 : -1;
  const sideNext = (index + 1) % 2 === 0 ? 1 : -1;

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;

  // geometry shared by clip + overlay
  const sunR = e * 1550;
  const weaveP = -300 + e * 1700;
  const weavePhase = index * 1.3 - e * 2;
  const weavePts = weaveEdge(weaveP, 120, weavePhase, side < 0);
  const nutHalf = (1 - e) * 50;
  const stripeW = 216;
  const stripeH = (i: number) => easeIO(clamp01(t * 1.5 - i * 0.1)) * 1920;
  const STAR_C: Pt[] = [
    { x: 540, y: 520 },
    { x: 270, y: 1060 },
    { x: 810, y: 1060 },
  ];
  const starR = easeOut(t) * 1060;
  const shimD = -760 + e * 2500;

  if (wipe && t < 0.999) {
    if (incType === 0) {
      clipPath = `circle(${sunR.toFixed(1)}px at 540px 960px)`;
      sc = 1 + (1 - easeOut(t)) * 0.2;
      bright = 1 + (1 - t) * 0.4;
    } else if (incType === 1) {
      const pts = weavePts.map(
        (p) => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`,
      );
      const farX = side < 0 ? 1500 : -500;
      clipPath = `polygon(${[`${farX}px -10px`, ...pts, `${farX}px 1930px`].join(", ")})`;
      sc = 1 + (1 - e) * 0.08;
    } else if (incType === 2) {
      clipPath = `inset(0px ${(nutHalf * 10.8).toFixed(1)}px 0px ${(nutHalf * 10.8).toFixed(1)}px)`;
      sc = 1 + (1 - e) * 0.12;
    } else if (incType === 3) {
      const d = Array.from({ length: 5 }, (_, i) => {
        const h = stripeH(i);
        const y = i % 2 === 0 ? 0 : 1920 - h;
        return `M${i * stripeW} ${y.toFixed(1)} h${stripeW + 1} v${h.toFixed(1)} h${-(stripeW + 1)} Z`;
      }).join(" ");
      clipPath = `path("${d}")`;
    } else if (incType === 4) {
      const d = STAR_C.map((c) =>
        circlePath(c.x, c.y, Math.max(1, starR)),
      ).join(" ");
      clipPath = `path("${d}")`;
      sc = 1 + (1 - easeOut(t)) * 0.1;
    } else if (incType === 5) {
      tx = (1 - easeOut(t)) * 1080 * side;
      ty = -Math.sin((1 - t) * Math.PI) * 170;
      rot = (1 - easeOut(t)) * 10 * side;
    } else if (incType === 6) {
      const k = 672;
      const pts =
        side > 0
          ? `0px 0px, ${shimD}px 0px, ${shimD - k}px 1920px, 0px 1920px`
          : `1080px 0px, ${1080 - shimD}px 0px, ${1080 - shimD + k}px 1920px, 1080px 1920px`;
      clipPath = `polygon(${pts})`;
      sc = 1 + (1 - e) * 0.06;
    } else if (incType === 7) {
      ty = (1 - e) * 1920;
    }
  }

  // outgoing motion matched to the next transition (keeps the frame always covered)
  if (exit > 0) {
    if (nxtType === 5) {
      tx -= x * 1080 * sideNext;
      rot -= x * 8 * sideNext;
    } else if (nxtType === 7) {
      ty -= x * 1920;
    } else if (nxtType === 0) {
      sc *= 1 + easeIn(exit) * 0.1;
    } else if (nxtType === 4 || nxtType === 2) {
      sc *= 1 + easeIn(exit) * 0.05;
    }
  }

  // ===== CAMERA: 6 looks so neighbouring cuts never move the same way =====
  const look = isLast ? 0 : index % 6;
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const drift = interpolate(u, [0, 0.24, 0.76, 1], [0, 0.46, 0.54, 1], CLAMP);
  const land = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 210, mass: 0.66 },
  });
  const enterArc = isFirst ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 110 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 90 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -70 + Math.pow(exit, 2.4) * 70;
  const swerveR = enterArc * 3.8 * side - Math.pow(exit, 2.4) * 4.4 * side;
  const localBeat = beatNo - beatClock(seg.start, beatFrames).beatNo;

  // resting scale stays at or below 1, so the full photo is always visible and centred
  let cs = 0.95 + drift * 0.05; // 0 slow push
  let cx = 0;
  let cy = 0;
  let cr = 0;
  if (look === 1) {
    cs = 1 - drift * 0.05; // pull out
    cr = -1.6 + drift * 1.6;
  } else if (look === 2) {
    cs = Math.max(0, localBeat) % 2 === 0 ? 0.94 : 1; // beat step
  } else if (look === 3) {
    cs = 0.96;
    cx = -34 + drift * 68; // lateral glide
  } else if (look === 4) {
    cs = 0.96;
    cy = 40 - drift * 80; // rising tilt
  } else if (look === 5) {
    cs = 0.95 + drift * 0.04;
    cx = 24 - drift * 48;
    cr = 2.2 - drift * 4.4; // rolling diagonal
  }

  // ===== BEAT SHAKE: smooth damped waves, strong on drops, never random-jittery =====
  const beatDir = beatNo % 2 === 0 ? 1 : -1;
  const ang = random(`ms-dir-${beatNo}`) * Math.PI * 2;
  const phX = random(`ms-phx-${beatNo}`) * Math.PI * 2;
  const phY = random(`ms-phy-${beatNo}`) * Math.PI * 2;
  const phR = random(`ms-phr-${beatNo}`) * Math.PI * 2;
  const thumpDecay = Math.exp(-hitAge / (isDrop ? 5.6 : 3));
  const thumpWave = Math.cos(hitAge * (isDrop ? 1.2 : 1.5)) * thumpDecay;
  const thumpPow = isDrop ? 50 : 15;
  const thumpX = Math.cos(ang) * thumpWave * thumpPow;
  const thumpY = (Math.sin(ang) * 0.55 + 0.62) * thumpWave * thumpPow;
  const vibDecay = Math.exp(-hitAge / (isDrop ? 7.4 : 3.6));
  const vibAmp = (isDrop ? 30 : 10) * vibDecay;
  const vibX =
    (Math.cos(hitAge * 2.65) * 0.64 + Math.sin(hitAge * 4.35 + phX) * 0.36) *
    beatDir *
    vibAmp;
  const vibY =
    (Math.cos(hitAge * 3.05 + 0.7) * 0.64 +
      Math.sin(hitAge * 4.9 + phY) * 0.36) *
    (beatNo % 3 === 0 ? -1 : 1) *
    vibAmp;
  const vibR =
    (Math.cos(hitAge * 2.4) * 0.66 + Math.sin(hitAge * 4.05 + phR) * 0.34) *
    (isDrop ? 2.2 : 0.6) *
    vibDecay *
    beatDir;
  const floatX = Math.sin(g * 0.08 + index * 1.3) * 5;
  const floatY = Math.cos(g * 0.07 + index * 1.7) * 5;
  const punch = kick * 0.035 + drop * 0.1 - build * 0.03;
  const camX = cx + thumpX + vibX + floatX + swerveX;
  const camY = cy + thumpY + vibY + floatY + swerveY;
  const camRot =
    cr + thumpWave * (isDrop ? 2.6 : 0.7) * beatDir + vibR + swerveR;
  // 3D: a light perspective tilt that kicks on every beat, plus a full orbit on surprise cuts
  const surprise = isSurprise(index, total);
  const orbitRy = surprise ? (-16 + drift * 32) * side : 0;
  const orbitRx = surprise ? 8 - drift * 16 : 0;
  const tiltX = thumpWave * (isDrop ? 4 : 1.2) + orbitRx;
  const tiltY = thumpWave * beatDir * (isDrop ? 5 : 1.5) + orbitRy;
  const activeScale = (surprise ? 0.89 + drift * 0.06 : cs) + punch;
  const camTransform = `perspective(1500px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) translate(${camX.toFixed(1)}px, ${camY.toFixed(1)}px) rotate(${camRot.toFixed(2)}deg) scale(${activeScale.toFixed(3)})`;

  const grades = [
    "contrast(1.3) saturate(1.18)",
    "contrast(1.34) saturate(1.1) brightness(0.98)",
    "contrast(1.32) saturate(1.24)",
    "grayscale(0.35) contrast(1.38) saturate(1)",
    "contrast(1.3) saturate(1.2) sepia(0.12)",
    "grayscale(0.7) contrast(1.46)",
  ];
  const grade = `${grades[look]} brightness(${(1 + kick * 0.05 + drop * 0.22 - build * 0.12).toFixed(2)})`;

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

  const split = drop * 38 + (wipe ? bell * 18 : 0);

  // ===== SIGNATURE FX =====
  // aura plumes on both flanks (soft gradients only, no heavy filters)
  const plumes = Array.from({ length: 14 }, (_, i) => {
    const left = i % 2 === 0;
    const base = left
      ? random(`pl-${i}`) * 220 - 50
      : 1130 - random(`pl-${i}`) * 220;
    const speed = 7 + (i % 4) * 3 + drop * 6;
    const y = 2300 - ((g * speed + random(`py-${i}`) * 2700) % 2700);
    return {
      x: base + Math.sin(g * 0.05 + i) * 40,
      y,
      rx: 50 + (i % 3) * 26,
      ry: 200 + (i % 4) * 80,
      ci: i % 3,
    };
  });

  // gold sparkles drifting up (4-point diamonds)
  const sparks = Array.from({ length: 34 }, (_, i) => {
    const speed = 3 + (i % 5) * 1.4 + drop * 5;
    const y = 1980 - ((g * speed + random(`sy-${i}`) * 2100) % 2120);
    const sx = random(`sx-${i}`) * 1080 + Math.sin(g * 0.05 + i * 1.3) * 36;
    const w = 5 + (i % 4) * 2.6 + kick * 3;
    return {
      x: sx,
      y,
      w,
      rot: g * (2 + (i % 3)) * (i % 2 === 0 ? 1 : -1),
      col: i % 4 === 0 ? WHITE : i % 4 === 1 ? SKY : accent,
      op: 0.55 + random(`sf-${i}-${Math.floor(g / 3)}`) * 0.45,
    };
  });

  // Sol de Mayo rays burst out on the drop
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2 + random(`ray-a-${i}`) * 0.1;
    return {
      a,
      w: 0.014 + random(`ray-w-${i}`) * 0.012,
      len: 0.7 + random(`ray-l-${i}`) * 0.5,
    };
  });

  const finaleIn = isLast ? easeOut(clamp01((frame - OVERLAP_FRAMES) / 18)) : 0;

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

  // landing shockwave: on transition hits and on drops
  const waveAge =
    !isFirst && (incType === 0 || incType === 4) && frame >= 4 && frame < 20
      ? frame - 4
      : isDrop
        ? hitAge
        : -1;
  const waveOn = waveAge >= 0 && waveAge < 16;
  const waveT = waveOn ? waveAge / 16 : 0;
  const waveE = easeOut(clamp01(waveT));

  const flareOp = Math.min(0.85, drop * 0.8 + (wipe ? bell * 0.55 : 0));

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          opacity,
          clipPath,
          transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg) scale(${sc})`,
          filter: bright !== 1 ? `brightness(${bright.toFixed(2)})` : undefined,
        }}
      >
        <AbsoluteFill style={{ backgroundColor: NIGHT, overflow: "hidden" }}>
          {/* HERO */}
          <AbsoluteFill>
            {/* quarter-res blurred cover fills the edges, so no black is ever visible */}
            <AbsoluteFill
              style={{
                transform: `translate(${(-camX * 0.3).toFixed(1)}px, ${(-camY * 0.3).toFixed(1)}px) scale(1.36)`,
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
                {photo("blur(7px) brightness(0.5) saturate(1.3)", {
                  objectFit: "cover",
                })}
              </div>
            </AbsoluteFill>

            <AbsoluteFill
              style={{ transform: camTransform, transformOrigin: "50% 50%" }}
            >
              {/* 3D depth stack behind the hero on surprise orbit shots */}
              {surprise &&
                [2, 1].map((k) => (
                  <AbsoluteFill
                    key={`depth-${k}`}
                    style={{
                      transform: `translate(${(-orbitRy * k * 1.9).toFixed(1)}px, ${(orbitRx * k * 1.9).toFixed(1)}px) scale(${(1 + k * 0.008).toFixed(3)})`,
                      opacity: 0.5 - k * 0.12,
                    }}
                  >
                    {photo("brightness(0.45) saturate(1.5)")}
                  </AbsoluteFill>
                ))}

              {photo(grade)}

              {/* drop zoom echo */}
              {isDrop && hitAge < 7 && (
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: drop * 0.34,
                    transform: `scale(${(1.04 + hitAge * 0.018).toFixed(3)})`,
                    transformOrigin: "50% 44%",
                  }}
                >
                  {photo("contrast(1.3) brightness(0.9)")}
                </AbsoluteFill>
              )}

              {/* celeste / gold chromatic split on drops and transitions */}
              {split > 6 &&
                [-1, 1].map((d) => (
                  <AbsoluteFill
                    key={d}
                    style={{
                      mixBlendMode: "screen",
                      opacity: Math.min(0.36, split * 0.008),
                      transform: `translateX(${d * split}px)`,
                    }}
                  >
                    {photo(
                      `grayscale(1) sepia(1) saturate(6) hue-rotate(${d < 0 ? 150 : -20}deg) brightness(0.75)`,
                    )}
                  </AbsoluteFill>
                ))}
            </AbsoluteFill>
          </AbsoluteFill>

          {/* celeste grade + gold bottom light */}
          <AbsoluteFill
            style={{
              background: `linear-gradient(170deg, ${SKY}66 0%, transparent 42%, ${NAVY}88 78%, ${accent}44 100%)`,
              mixBlendMode: "soft-light",
              opacity: 0.6 + kick * 0.2,
              pointerEvents: "none",
            }}
          />
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 55%, ${SKY}55 0%, transparent 58%)`,
              mixBlendMode: "screen",
              opacity: 0.1 + kick * 0.16 + drop * 0.14,
              pointerEvents: "none",
            }}
          />
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(ellipse at 50% 44%, transparent 52%, rgba(2,7,18,0.42) 80%, rgba(2,7,18,0.85) 100%)",
              pointerEvents: "none",
            }}
          />

          {/* SVG FX */}
          <AbsoluteFill
            style={{ mixBlendMode: "screen", pointerEvents: "none" }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                {[SKY, SKY_DEEP, WHITE].map((c, i) => (
                  <radialGradient key={i} id={`pg${i}-${index}`}>
                    <stop offset="0%" stopColor={c} stopOpacity={0.85} />
                    <stop offset="100%" stopColor={c} stopOpacity={0} />
                  </radialGradient>
                ))}
                <linearGradient
                  id={`beam-${index}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={WHITE} stopOpacity="0.5" />
                  <stop offset="100%" stopColor={SKY} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* stadium floodlights */}
              {[-1, 1].map((s) => {
                const sw = Math.sin(g * 0.04 + s) * 100;
                const bx = 540 + s * 480;
                return (
                  <polygon
                    key={s}
                    points={`${bx - 30},-20 ${bx + 30},-20 ${bx - s * 250 + sw + 160},1500 ${bx - s * 250 + sw - 160},1500`}
                    fill={`url(#beam-${index})`}
                    opacity={0.14 + kick * 0.26}
                  />
                );
              })}

              {/* celeste aura plumes */}
              <g opacity={0.5 + kick * 0.25 + drop * 0.2}>
                {plumes.map((p, i) => (
                  <ellipse
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    rx={p.rx * (1 + kick * 0.3)}
                    ry={p.ry}
                    fill={`url(#pg${p.ci}-${index})`}
                  />
                ))}
              </g>

              {/* big dribble weave ribbon, every 8 beats */}
              {!isLast && arcAge >= 0 && (
                <DribbleRibbon age={arcAge} no={arcNo} accent={accent} />
              )}

              {/* Sol de Mayo rays on drops */}
              {drop > 0.18 && (
                <g transform="translate(540 960)" opacity={drop * 0.8}>
                  {rays.map((r, i) => {
                    const r0 = 380 + hitAge * 42;
                    const r1 = 1500 * r.len;
                    const p = (rad: number, da: number) =>
                      `${(Math.cos(r.a + da) * rad).toFixed(1)},${(Math.sin(r.a + da) * rad).toFixed(1)}`;
                    return (
                      <polygon
                        key={i}
                        points={`${p(r0, 0)} ${p(r1, -r.w)} ${p(r1, r.w)}`}
                        fill={i % 3 === 0 ? accent : i % 3 === 1 ? WHITE : SKY}
                      />
                    );
                  })}
                </g>
              )}

              {/* shockwave */}
              {waveOn && (
                <g
                  transform="translate(540 960)"
                  opacity={1 - waveT}
                  fill="none"
                >
                  <circle
                    r={150 + waveE * 780}
                    stroke={SKY_DEEP}
                    strokeWidth={38 * (1 - waveE * 0.6)}
                    opacity={0.45}
                  />
                  <circle
                    r={150 + waveE * 780}
                    stroke={accent}
                    strokeWidth={10 * (1 - waveE * 0.5)}
                    opacity={0.95}
                  />
                  <circle
                    r={134 + waveE * 745}
                    stroke={WHITE}
                    strokeWidth={3}
                  />
                </g>
              )}

              {/* 3D Z-space particles flying toward the lens (surprise shots only) */}
              {surprise &&
                Array.from({ length: 22 }, (_, i) => {
                  const z =
                    1 -
                    ((random(`mz-${i}`) +
                      g * (0.0065 + random(`mzs-${i}`) * 0.006)) %
                      1);
                  const persp = 1 / (0.22 + z);
                  const a = random(`mza-${i}`) * Math.PI * 2 + g * 0.004;
                  const rad = (180 + random(`mzr-${i}`) * 270) * persp;
                  const r = (2 + random(`mzw-${i}`) * 2.5) * persp;
                  const op = Math.min(1, Math.sin((1 - z) * Math.PI) * 0.95);
                  const px = 540 + Math.cos(a) * rad - orbitRy * persp * 5;
                  const py = 960 + Math.sin(a) * rad + orbitRx * persp * 5;
                  return (
                    <g key={`z3d-${i}`} opacity={op}>
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={(r * 2.6).toFixed(1)}
                        fill={SKY}
                        opacity={0.25}
                      />
                      <circle
                        cx={px.toFixed(1)}
                        cy={py.toFixed(1)}
                        r={r.toFixed(1)}
                        fill={i % 3 === 0 ? WHITE : i % 2 === 0 ? accent : SKY}
                      />
                    </g>
                  );
                })}

              {/* gold sparkles */}
              {sparks.map((s, i) => (
                <polygon
                  key={i}
                  points={`0,${-s.w * 1.5} ${s.w * 0.6},0 0,${s.w * 1.5} ${-s.w * 0.6},0`}
                  fill={s.col}
                  transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${s.rot.toFixed(0)})`}
                  opacity={s.op}
                />
              ))}

              {/* camera-flash starbursts on odd beats */}
              {beatNo % 2 === 1 &&
                hitAge < 6 &&
                [
                  { x: 190, y: 520 },
                  { x: 890, y: 1400 },
                ].map((f, i) => (
                  <g
                    key={i}
                    transform={`translate(${f.x} ${f.y}) rotate(${g * 4 + i * 22}) scale(${0.5 + kick})`}
                    fill={WHITE}
                    opacity={kick}
                  >
                    <polygon points="-140,0 0,-8 140,0 0,8" />
                    <polygon points="0,-140 8,0 0,140 -8,0" />
                    <circle r={20} />
                  </g>
                ))}
            </svg>
          </AbsoluteFill>

          {/* anamorphic flare on drops and transitions */}
          {flareOp > 0.05 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 1160 + Math.sin(g * 0.1) * 12,
                height: 56,
                background: `linear-gradient(180deg, transparent 0%, ${SKY}66 34%, ${WHITE} 50%, ${SKY}66 66%, transparent 100%)`,
                mixBlendMode: "screen",
                opacity: flareOp,
                transform: `scaleY(${(0.35 + drop * 0.75 + (wipe ? bell * 0.4 : 0)).toFixed(2)})`,
                pointerEvents: "none",
              }}
            />
          )}

          {/* 3D specular light sweep across surprise orbit shots */}
          {surprise && (
            <AbsoluteFill
              style={{
                background: `linear-gradient(115deg, transparent 38%, ${SKY}55 47%, ${WHITE}77 50%, ${accent}55 53%, transparent 62%)`,
                transform: `translateX(${(-1300 + u * 2600).toFixed(1)}px)`,
                mixBlendMode: "screen",
                opacity: 0.55,
                pointerEvents: "none",
              }}
            />
          )}

          {/* drop strobe */}
          <AbsoluteFill
            style={{
              background: WHITE,
              mixBlendMode: "overlay",
              opacity: isDrop && hitAge < 3 ? 0.6 - hitAge * 0.19 : kick * 0.07,
              pointerEvents: "none",
            }}
          />

          {/* finale: warm gold halo */}
          {isLast && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 40%, ${accent}55 0%, transparent 60%)`,
                mixBlendMode: "screen",
                opacity: finaleIn * (0.5 + kick * 0.3),
                pointerEvents: "none",
              }}
            />
          )}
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
            backgroundColor: "rgba(2,7,18,0.86)",
            borderLeft: `5px solid ${SKY}`,
            borderRight: `3px solid ${accent}`,
            boxShadow: `0 0 ${12 + kick * 14}px ${SKY}55`,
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
            {brand.name || "MESSI"}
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

      {/* ===== TRANSITION OVERLAYS (outside the clip so they are never cut) ===== */}
      {wipe && t < 0.999 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: t > 0.84 ? (1 - t) / 0.16 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* 0 SOL DE MAYO: expanding sun ring + rays */}
            {incType === 0 && (
              <g>
                <g transform="translate(540 960)" opacity={1 - t}>
                  {Array.from({ length: 16 }, (_, i) => {
                    const a = (i / 16) * Math.PI * 2 + t * 0.6;
                    const r0 = sunR * 0.6;
                    const r1 = sunR * 1.12 + 120;
                    const w = 0.05;
                    return (
                      <polygon
                        key={i}
                        points={`${Math.cos(a) * r0},${Math.sin(a) * r0} ${Math.cos(a - w) * r1},${Math.sin(a - w) * r1} ${Math.cos(a + w) * r1},${Math.sin(a + w) * r1}`}
                        fill={i % 2 === 0 ? accent : WHITE}
                        opacity={0.8}
                      />
                    );
                  })}
                </g>
                <g fill="none">
                  <circle
                    cx={540}
                    cy={960}
                    r={sunR}
                    stroke={SKY_DEEP}
                    strokeWidth={46}
                    opacity={0.4}
                  />
                  <circle
                    cx={540}
                    cy={960}
                    r={sunR}
                    stroke={accent}
                    strokeWidth={14}
                  />
                  <circle
                    cx={540}
                    cy={960}
                    r={sunR}
                    stroke={WHITE}
                    strokeWidth={4}
                  />
                </g>
              </g>
            )}

            {/* 1 DRIBBLE WEAVE: glowing S-curve edge */}
            {incType === 1 && (
              <g
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={bell * 1.2}
              >
                <polyline
                  points={weavePts
                    .map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`)
                    .join(" ")}
                  stroke={SKY_DEEP}
                  strokeWidth={44}
                  opacity={0.4}
                />
                <polyline
                  points={weavePts
                    .map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`)
                    .join(" ")}
                  stroke={SKY}
                  strokeWidth={14}
                />
                <polyline
                  points={weavePts
                    .map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`)
                    .join(" ")}
                  stroke={WHITE}
                  strokeWidth={4}
                />
              </g>
            )}

            {/* 2 NUTMEG: two gold edges and a ball slipping through the gap */}
            {incType === 2 && (
              <g>
                {[nutHalf * 10.8, 1080 - nutHalf * 10.8].map((lx, i) => (
                  <g key={i}>
                    <rect
                      x={lx - 9}
                      y={0}
                      width={18}
                      height={1920}
                      fill={accent}
                      opacity={0.4}
                    />
                    <rect
                      x={lx - 2}
                      y={0}
                      width={4}
                      height={1920}
                      fill={WHITE}
                    />
                  </g>
                ))}
                <circle
                  cx={540}
                  cy={1760 - e * 1500}
                  r={40 + (1 - e) * 30}
                  fill={accent}
                  opacity={0.35}
                />
                <circle cx={540} cy={1760 - e * 1500} r={18} fill={WHITE} />
              </g>
            )}

            {/* 3 CELESTE STRIPES: shirt-coloured leading edges */}
            {incType === 3 &&
              Array.from({ length: 5 }, (_, i) => {
                const h = stripeH(i);
                const edgeY = i % 2 === 0 ? h : 1920 - h;
                return h > 2 && h < 1915 ? (
                  <g key={i}>
                    <rect
                      x={i * stripeW}
                      y={edgeY - 12}
                      width={stripeW}
                      height={24}
                      fill={i % 2 === 0 ? SKY : WHITE}
                      opacity={0.9}
                    />
                    <rect
                      x={i * stripeW}
                      y={edgeY - 3}
                      width={stripeW}
                      height={6}
                      fill={accent}
                    />
                  </g>
                ) : null;
              })}

            {/* 4 THREE STARS: gold stars at each growing circle */}
            {incType === 4 && (
              <g>
                {STAR_C.map((c, i) => (
                  <g key={i}>
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={starR}
                      fill="none"
                      stroke={SKY_DEEP}
                      strokeWidth={36}
                      opacity={0.35}
                    />
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={starR}
                      fill="none"
                      stroke={WHITE}
                      strokeWidth={4}
                    />
                    <polygon
                      points={starPts(c.x, c.y, 120 * (1 - t) + 30, t * 2)}
                      fill={accent}
                      stroke={WHITE}
                      strokeWidth={3}
                      opacity={1 - t * 0.6}
                    />
                  </g>
                ))}
              </g>
            )}

            {/* 5 LEFT-FOOT CURVE: bending light trail */}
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
                        ? "M -120 1480 Q 540 560 1200 720"
                        : "M 1200 1480 Q 540 560 -120 720"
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

            {/* 6 WORLD CUP SHIMMER: gold band sweeping diagonally */}
            {incType === 6 &&
              (() => {
                const k = 672;
                const x0 = side > 0 ? shimD : 1080 - shimD;
                const x1 = side > 0 ? shimD - k : 1080 - shimD + k;
                return (
                  <g opacity={bell * 1.2}>
                    <line
                      x1={x0}
                      y1={0}
                      x2={x1}
                      y2={1920}
                      stroke={accent}
                      strokeWidth={90}
                      opacity={0.35}
                    />
                    <line
                      x1={x0}
                      y1={0}
                      x2={x1}
                      y2={1920}
                      stroke={GOLD_LIGHT}
                      strokeWidth={22}
                      opacity={0.9}
                    />
                    <line
                      x1={x0}
                      y1={0}
                      x2={x1}
                      y2={1920}
                      stroke={WHITE}
                      strokeWidth={5}
                    />
                    {Array.from({ length: 12 }, (_, i) => {
                      const yy = random(`sh-${index}-${i}`) * 1920;
                      const xx =
                        x0 +
                        ((x1 - x0) * yy) / 1920 +
                        (random(`shx-${index}-${i}`) - 0.5) * 120;
                      return (
                        <polygon
                          key={i}
                          points={starPts(
                            xx,
                            yy,
                            10 + random(`shr-${index}-${i}`) * 14,
                            t * 3 + i,
                          )}
                          fill={i % 2 === 0 ? WHITE : accent}
                        />
                      );
                    })}
                  </g>
                );
              })()}

            {/* 7 TROPHY RISE: golden light at the rising edge */}
            {incType === 7 && (
              <g opacity={1 - t * 0.5}>
                <rect
                  x={0}
                  y={(1 - e) * 1920 - 260}
                  width={1080}
                  height={260}
                  fill={accent}
                  opacity={0.3}
                />
                <rect
                  x={0}
                  y={(1 - e) * 1920 - 6}
                  width={1080}
                  height={12}
                  fill={GOLD_LIGHT}
                />
                <rect
                  x={0}
                  y={(1 - e) * 1920 - 2}
                  width={1080}
                  height={4}
                  fill={WHITE}
                />
                {Array.from({ length: 14 }, (_, i) => (
                  <line
                    key={i}
                    x1={random(`rl-${index}-${i}`) * 1080}
                    y1={(1 - e) * 1920}
                    x2={random(`rl-${index}-${i}`) * 1080}
                    y2={(1 - e) * 1920 + 240 + random(`rn-${index}-${i}`) * 420}
                    stroke={i % 2 === 0 ? WHITE : SKY}
                    strokeWidth={2 + random(`rw-${index}-${i}`) * 2.5}
                    strokeLinecap="round"
                    opacity={(1 - e) * 0.7}
                  />
                ))}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* impact strobe on the cut */}
      {!isFirst && frame < 5 && (
        <AbsoluteFill
          style={{
            background:
              incType === 6 || incType === 0 || incType === 7
                ? GOLD_LIGHT
                : WHITE,
            mixBlendMode: "screen",
            opacity: 0.38 * (1 - frame / 5),
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const MessiGoatAura: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={NIGHT} overlap={OVERLAP_FRAMES} Scene={Scene} />
);
