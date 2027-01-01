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
   RONALDINHO "O BRUXO": joyful, warm, golden, hypnotic. No horror, no
   lightning, no negative flashes, no HUD spam.
   Photo order = career order. The edit auto-evolves across 4 acts:
   Act 1 street spark / Paris   (amber nostalgia, Gremio blue, PSG navy)
   Act 2 carnival / world cup   (canary gold, samba emerald, daylight)
   Act 3 immortal peak / Barca  (HDR crisp, blaugrana rim, god rays)
   Act 4 eternal wizard         (Milan crimson > ember gold > white gold)
   Perf: no full-res blur, no grain generator, backdrop is a tiny
   blurred copy scaled up. All FX live on the outer edges.
   NOTE: OVERLAP_FRAMES = 10 is 1/3 sec at 30fps. If the composition runs
   at 60fps set it to 20.
   ===================================================================== */

const OVERLAP_FRAMES = 10;
// every Nth beat is a drop; match this to the track
const DROP_EVERY = 4;

const CREAM = "#FFE9B8";
const WHITE = "#FFF8EA";

type Pal = {
  base: string;
  c1: string;
  c2: string;
  glow: string;
  gold: string;
  leak: string;
  h1: number; // hue-rotate (from a sepia base) to tint ghosts like c1
  h2: number; // same for c2
};

const PALS: Pal[] = [
  // Act 1: Gremio royal blue + PSG midnight navy + vintage amber
  { base: "#07091A", c1: "#1D5FD6", c2: "#0B1B52", glow: "#FFC46B", gold: "#FFC857", leak: "#FFAE45", h1: 185, h2: 150 },
  // Act 2: Selecao canary + samba emerald
  { base: "#04120C", c1: "#13C46B", c2: "#FFDC1A", glow: "#FFE066", gold: "#FFD81F", leak: "#FFEE99", h1: 105, h2: 15 },
  // Act 3: Blaugrana crimson + cobalt + Ballon d'Or gold
  { base: "#080714", c1: "#C8103F", c2: "#1D6BD8", glow: "#FFC93D", gold: "#FFC83D", leak: "#FFB347", h1: -50, h2: 185 },
  // Act 4: Rossoneri crimson (shifts to ember, then white-gold below)
  { base: "#0A0608", c1: "#C21A32", c2: "#FF9A2E", glow: "#FFD98A", gold: "#FFD36B", leak: "#FFB45A", h1: -48, h2: 12 },
];

const GRADES = [
  "contrast(1.08) saturate(0.92) sepia(0.2)", // warm broadcast nostalgia
  "contrast(1.16) saturate(1.32) brightness(1.04)", // sunlit carnival
  "contrast(1.42) saturate(1.38)", // HDR "after effects" clarity
  "contrast(1.12) saturate(1.06) sepia(0.12)", // timeless dusk gold
];

const actOf = (i: number, total: number) =>
  Math.min(3, Math.floor((i / Math.max(1, total)) * 4));
const subOf = (i: number, total: number) =>
  clamp01((i / Math.max(1, total)) * 4 - actOf(i, total));

const palFor = (act: number, sub: number, last: boolean): Pal => {
  const p = PALS[act];
  if (act !== 3) return p;
  if (last || sub > 0.7)
    return { ...p, c1: "#FFF2D6", c2: "#FFD36B", leak: "#FFE2A8", h1: 12, h2: 12 };
  if (sub > 0.34) return { ...p, c1: "#FF9E2C", c2: "#FFD36B", h1: -4, h2: 12 };
  return p;
};

/* 8 transitions
   0 elastico double-snap whip      1 no-look misdirection
   2 seaman 40-yard lob             3 crossbar ping-pong
   4 bernabeu ovation curtain       5 shaka ribbon sweep + echo
   6 stamford toe-poke punch        7 time-machine era bridge
   7 is forced on act changes and on the 2026 finale; the rest rotate. */
const ORDER = [0, 2, 1, 3, 6, 4, 5];
const typeAt = (i: number, total: number) => {
  if (i < 1) return -1;
  if (total >= 4 && (i === total - 1 || actOf(i, total) !== actOf(i - 1, total)))
    return 7;
  return ORDER[(i - 1) % ORDER.length];
};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// center stays clean: all edge FX are masked away from the face/ball zone
const CENTER_CLEAR =
  "radial-gradient(ellipse 62% 52% at 50% 46%, transparent 52%, #000 86%)";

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

// elastico x-offset: bait in, pull back out, then whip in the other way
const elX = (tt: number) => {
  if (tt < 0.3) return -1080 + easeOut(tt / 0.3) * 280;
  if (tt < 0.42) return -800 - easeIO((tt - 0.3) / 0.12) * 160;
  return -960 + easeOut((tt - 0.42) / 0.58) * 960;
};

// seaman lob flight: rises from a lower corner, drops steeply onto the pitch
const lobAt = (q: number, side: number) => {
  const xs = side > 0 ? 1220 : -140;
  return {
    x: xs + (540 - xs) * q,
    y: 2060 + (1250 - 2060) * q - 1550 * 4 * q * (1 - q),
    r: 44 + 90 * q,
  };
};

// shaka ribbon boundary: a bowed diagonal. s>0 sweeps in from the left.
const ribbonX = (k: number, D: number, s: number) => {
  const x = D - 780 * k + Math.sin(Math.PI * k) * 140;
  return s > 0 ? x : 1080 - x;
};

// 3D football (white + gold), shaded sphere with rotating patches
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
  gold: string;
  halo: string;
}> = ({ id, x, y, r, rot, gold, halo }) => {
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
          <stop offset="60%" stopColor="#F1EAD6" />
          <stop offset="100%" stopColor="#8F8465" />
        </radialGradient>
        <radialGradient id={`shade-${id}`} cx="32%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#1A1305" stopOpacity="0.6" />
        </radialGradient>
        <clipPath id={`clip-${id}`}>
          <circle r={100} />
        </clipPath>
      </defs>
      <circle r={124} fill={halo} opacity={0.28} />
      <circle r={100} fill={`url(#ball-${id})`} />
      <g clipPath={`url(#clip-${id})`}>
        {VERTS.map((v, i) => {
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
              fill="#14301F"
              stroke={gold}
              strokeWidth={4}
            />
          );
        })}
      </g>
      <circle r={100} fill={`url(#shade-${id})`} />
      <circle r={99} fill="none" stroke={gold} strokeWidth={4} />
    </g>
  );
};

const starburst = (
  key: number,
  x: number,
  y: number,
  rotDeg: number,
  s: number,
  op: number,
  fill: string,
) => (
  <g
    key={key}
    transform={`translate(${x} ${y}) rotate(${rotDeg}) scale(${s})`}
    fill={fill}
    opacity={op}
  >
    <polygon points="-150,0 0,-8 150,0 0,8" />
    <polygon points="0,-150 8,0 0,150 -8,0" />
    <circle r={20} />
  </g>
);

const edgeX = (i: number, seed: string, g: number) =>
  (i % 2 === 0 ? 14 + random(`${seed}-${i}`) * 170 : 896 + random(`${seed}-${i}`) * 170) +
  Math.sin(g * 0.05 + i) * 22;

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
  const pal = palFor(act, subOf(index, total), isLast);
  const gold = brand.color || pal.gold;
  // calm = slow-motion drift hold on a portrait; contrast makes drops hit harder
  const calm = isLast || (index > 0 && index % 5 === 4);
  // every ~5th cut gets a 3D card tilt with depth particles
  const tilted = !isFirst && !isLast && index % 5 === 2;

  // ===== BEAT ENGINE (zero latency: peak lands on the exact beat frame) =====
  const { beatNo, hitAge, toNext, nextNo } = beatClock(g, beatFrames);
  const period = hitAge < 900 && toNext < 900 ? hitAge + toNext : 15;
  const ph = clamp01(hitAge / Math.max(1, period));
  const isDrop = !isLast && beatNo > 0 && beatNo % DROP_EVERY === 0;
  const kick = Math.exp(-hitAge / 3) * (calm ? 0.45 : 1);
  const drop = isDrop ? Math.exp(-hitAge / 7) * (calm ? 0.3 : 1) : 0;
  // pre-drop inhale in the 8 frames before a drop
  const build =
    !isLast && nextNo % DROP_EVERY === 0 ? clamp01(1 - toNext / 8) : 0;
  // smooth-reverse pull only before every second drop
  const pull = (nextNo / DROP_EVERY) % 2 === 0 ? build : 0;

  // ===== TRANSITION STATE =====
  const incType = isFirst ? -1 : typeAt(index, total);
  const nxtType = isLast ? -1 : typeAt(index + 1, total);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const e = easeIO(t);
  const bell = Math.sin(t * Math.PI);
  const exit = isLast
    ? 0
    : interpolate(frame, [duration, duration + OVERLAP_FRAMES], [0, 1], CLAMP);
  const side = index % 2 === 0 ? 1 : -1; // >0 = right flank

  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;
  let bright = 1;
  let opacity = 1;
  let clipPath: string | undefined;
  let mask: string | undefined;
  let eraTone = 0;
  let toeAmt = 0;
  let barH = 0;
  let eraX = 0;
  const ghosts: { dx: number; dy: number; op: number; hue: number }[] = [];

  if (wipe) {
    if (incType === 0) {
      // ELASTICO: feint, pull back, whip with trailing echo clones
      tx = side * elX(t);
      if (t > 0.3) {
        [1, 2].forEach((k) =>
          ghosts.push({
            dx: side * (elX(Math.max(0, t - k * 0.07)) - elX(t)),
            dy: 0,
            op: (0.34 - k * 0.1) * (1 - t * 0.5),
            hue: k === 1 ? pal.h2 : pal.h1,
          }),
        );
      }
    } else if (incType === 1) {
      // NO-LOOK: slice in from the flank opposite to where the outgoing leaned
      const R = easeOut(t) * 1300 - 100;
      const pts =
        side > 0
          ? [[1080 - R, 0], [1300, 0], [1300, 1920], [1080 - R - 200, 1920]]
          : [[R, 0], [-220, 0], [-220, 1920], [R + 200, 1920]];
      clipPath = `polygon(${pts.map((p) => `${p[0].toFixed(1)}px ${p[1]}px`).join(", ")})`;
      tx = (1 - easeOut(t)) * 110 * side;
    } else if (incType === 2) {
      // SEAMAN LOB: the ball lands, a ripple reveals the next photo
      const r = t < 0.55 ? 0 : easeOut((t - 0.55) / 0.45) * 1700;
      mask = `radial-gradient(circle at 540px 1250px, #000 ${r}px, transparent ${r + 70}px)`;
      if (t < 0.55) opacity = 0;
    } else if (incType === 3) {
      // CROSSBAR: strip vibrates like a ringing bar, then slams open
      barH =
        t < 0.5
          ? 16 + Math.abs(Math.sin(t * 70)) * 10 * (1 - t)
          : 16 + easeIn((t - 0.5) / 0.5) * 1904;
      clipPath = `inset(0px 0px ${Math.max(0, 1920 - barH)}px 0px)`;
    } else if (incType === 4) {
      // BERNABEU: incoming parts outward from the centre
      const half = (1 - easeOut(t)) * 540;
      clipPath = t >= 1 ? undefined : `inset(0px ${half}px 0px ${half}px)`;
    } else if (incType === 5) {
      // SHAKA: tapered ribbon carries the reveal
      const D = -50 + e * 2000;
      const curve = Array.from({ length: 25 }, (_, i) => {
        const k = i / 24;
        return `${ribbonX(k, D, side).toFixed(1)}px ${(-40 + k * 2000).toFixed(1)}px`;
      });
      const edge = side > 0 ? ["-40px -40px"] : ["1120px -40px"];
      const edgeB = side > 0 ? ["-40px 1960px"] : ["1120px 1960px"];
      clipPath =
        t >= 1 ? undefined : `polygon(${edge.concat(curve, edgeB).join(", ")})`;
    } else if (incType === 6) {
      // STAMFORD: stillness, then a zero-anticipation punch from the centre
      const u2 = clamp01((t - 0.3) / 0.7);
      if (t < 0.3) opacity = 0;
      else {
        sc = 1 + (1 - easeOut(u2)) * 0.45;
        const r = easeOut(u2) * 1500;
        mask = `radial-gradient(circle at 540px 960px, #000 ${r}px, transparent ${r + 120}px)`;
        toeAmt = 1 - u2;
      }
    } else if (incType === 7) {
      // ERA BRIDGE: amber light leak sweeps vintage warmth into crisp clarity
      eraX = e * 1700 - 300;
      mask =
        t >= 1
          ? undefined
          : `linear-gradient(100deg, #000 ${eraX - 380}px, transparent ${eraX}px)`;
      eraTone = (1 - e) * 0.75;
    }
  }

  // outgoing motion, matched to the next transition
  if (exit > 0) {
    if (nxtType === 0) {
      sc *= 1 + easeIn(exit) * 0.04;
      tx -= easeIn(exit) * 50 * side;
    } else if (nxtType === 1) {
      // leans and flashes toward one flank like signalling a pass
      tx += easeIn(exit) * 150 * side;
      rot += easeIn(exit) * 3 * side;
    } else if (nxtType === 2) {
      sc *= 1 + easeIn(exit) * 0.03;
      bright *= 1 - exit * 0.2;
    } else if (nxtType === 3) {
      ty += easeIn(exit) * 40;
      bright *= 1 - exit * 0.2;
    } else if (nxtType === 4) {
      sc *= 1 + easeIn(exit) * 0.03;
      bright *= 1 + exit * 0.08;
    } else if (nxtType === 5) {
      tx += easeIn(exit) * 90 * -side;
      [1, 2].forEach((k) =>
        ghosts.push({
          dx: -side * easeIn(exit) * 190 * k,
          dy: -easeIn(exit) * 44 * k,
          op: 0.34 - k * 0.1,
          hue: k === 1 ? pal.h1 : pal.h2,
        }),
      );
    } else if (nxtType === 6) {
      // deceptive stillness: scale holds, edges dim
      sc *= 1 - exit * 0.025;
      bright *= 1 - exit * 0.32;
    } else {
      sc *= 1 + easeIn(exit) * 0.04;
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
  const enterArc = isFirst || incType === 0 || incType === 7 ? 0 : Math.max(0, 1 - land);
  const swerveX =
    Math.sin(enterArc * Math.PI * 0.85) * 110 * side -
    Math.sin(exit * exit * Math.PI * 0.85) * 80 * side;
  const swerveY = Math.pow(enterArc, 1.7) * -70 + Math.pow(exit, 2.4) * 70;
  const swerveR = enterArc * 3 * side - Math.pow(exit, 2.4) * 3 * side;
  const localBeat = beatNo - beatClock(seg.start, beatFrames).beatNo;

  // resting scale never exceeds 1, the full photo always stays visible
  let cs = 0.95 + drift * 0.05;
  let cx = 0;
  let cy = 0;
  if (look === 1 || look === 6) cs = 1 - drift * 0.05;
  else if (look === 4) {
    cs = 0.95;
    cx = -22 + drift * 44;
  } else if (look === 5) {
    cs = 0.95;
    cy = 30 - drift * 60;
  } else if (look === 2) cs = Math.max(0, localBeat) % 2 === 0 ? 0.95 : 1;
  if (calm && !isLast) {
    cs = 0.955 + drift * 0.035;
    cx = 0;
    cy = 0;
  }
  // finale: unhurried majestic push-in
  if (isLast) cs = 0.925 + easeIO(clamp01(frame / duration)) * 0.075;

  // velocity ramp: lingers in slow-mo, then snaps right into each beat
  const w = beatNo + Math.pow(ph, 4);
  const ramp = calm ? 0 : Math.sin(w * Math.PI * 0.5) * 12;

  // drop recoil: directional kick plus decoupled x/y vibration that decays
  const ang = random(`dir-${beatNo}`) * Math.PI * 2;
  const recoil = Math.exp(-hitAge / 6);
  const vx = Math.sin(hitAge * 1.7) * Math.exp(-hitAge / 6);
  const vy = Math.sin(hitAge * 2.3 + 1) * Math.exp(-hitAge / 5);
  const power = isDrop && !calm ? 46 : 0;
  const jx = Math.cos(ang) * power * (0.6 * recoil + 0.4 * vx);
  const jy = Math.sin(ang) * power * (0.6 * recoil + 0.4 * vy);
  const dirSign = beatNo % 2 === 0 ? 1 : -1;
  const jr = calm
    ? 0
    : isDrop
      ? vx * 1.6 * dirSign
      : kick * 0.55 * dirSign; // danceable micro-tilt groove
  const punch = kick * 0.028 + drop * 0.07 - build * 0.03;
  const camX = cx + jx + swerveX + ramp;
  const camY = cy + jy + swerveY + pull * 24;
  const ry = tilted ? interpolate(u, [0, 1], [-10, 10]) * side + kick * 1.2 * side : 0;
  const rx = tilted ? 3 + kick * 1.2 : 0;
  const camTransform = `translate(${camX}px, ${camY}px) rotate(${jr + swerveR}deg) scale(${cs + punch}) rotateY(${ry}deg) rotateX(${rx}deg)`;

  // ===== GRADE =====
  const bloom = isDrop && !calm ? (hitAge === 0 ? 1 : hitAge === 1 ? 0.5 : 0) : 0;
  let grade = `${eraTone > 0 ? `sepia(${eraTone.toFixed(2)}) ` : ""}${GRADES[act]} brightness(${(1 + kick * 0.03 + bloom * 0.16 - build * 0.1).toFixed(3)})`;
  // landmark drops: a two-frame black-and-white-to-gold snap
  if (isDrop && !calm && beatNo % (DROP_EVERY * 2) === 0 && hitAge < 2) {
    grade =
      hitAge === 0
        ? "grayscale(1) contrast(1.5) brightness(1.12)"
        : "grayscale(1) sepia(0.85) saturate(3.4) contrast(1.3) brightness(1.1)";
  }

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

  const split = calm ? 0 : drop * 14 + (wipe ? bell * 5 : 0);
  const zoomAmt = Math.max(isDrop && !calm && hitAge < 5 ? drop * 0.05 : 0, toeAmt * 0.1);

  // low-res counter-drifting backdrop: cheap blur by scaling a tiny copy up
  const bgDx = -camX * 0.35 + (0.5 - drift) * 50;
  const bgDy = -camY * 0.35;
  const bgScale = 8 * 1.18 - drop * 0.6; // slight counter-swell = lens breathing

  // ===== EDGE FX DATA =====
  const dustN = act === 0 ? 12 : act === 1 ? 14 : act === 2 ? 16 : 18;
  const popFrame = incType === 6 ? 3 : incType === 3 ? 5 : incType === 2 ? 6 : -1;
  const popOn = !isFirst && popFrame >= 0 && frame >= popFrame && frame < popFrame + 3;
  const softT = isLast ? clamp01((g - (totalFrames - 16)) / 16) : 0;
  const openT = isFirst ? clamp01(1 - g / 14) : 0;
  const paps =
    act === 2 && !calm && beatNo % 2 === 1 && hitAge < 5
      ? [0, 1].map((k) => {
          const corners = [
            { x: 110, y: 420 },
            { x: 970, y: 520 },
            { x: 130, y: 1480 },
            { x: 950, y: 1380 },
          ];
          const pickA = Math.floor(random(`pp-${beatNo}`) * 4);
          return corners[(pickA + k * 2) % 4];
        })
      : [];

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
          filter: bright !== 1 ? `brightness(${bright})` : undefined,
        }}
      >
        <AbsoluteFill style={{ backgroundColor: pal.base, overflow: "hidden" }}>
          {/* BACKDROP: tiny blurred copy, counter-drifting for parallax */}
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
                  filter: "blur(3px) brightness(0.42) saturate(1.25)",
                }}
              />
            </div>
          </AbsoluteFill>

          {/* SUBJECT-BACK HALO (acts 3 and 4) */}
          {act >= 2 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(circle at 50% 46%, ${pal.glow} 0%, ${pal.c1}00 68%)`,
                mixBlendMode: "screen",
                opacity:
                  (isLast ? 0.38 : 0.26) +
                  drop * 0.4 +
                  kick * 0.06 +
                  Math.sin(g * 0.09) * 0.05,
              }}
            />
          )}

          {/* HERO */}
          <AbsoluteFill style={{ perspective: 1600 }}>
            <AbsoluteFill
              style={{ transform: camTransform, transformOrigin: "50% 50%" }}
            >
              {/* echo ghosts (elastico / shaka) sit behind the main photo */}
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

              {/* restrained chromatic edge split on impact peaks only */}
              {split > 3 &&
                [-1, 1].map((d) => (
                  <AbsoluteFill
                    key={d}
                    style={{
                      mixBlendMode: "screen",
                      opacity: Math.min(0.26, split * 0.02),
                      transform: `translateX(${d * split}px)`,
                    }}
                  >
                    {photo(tint(d < 0 ? pal.h1 : pal.h2, 0.7))}
                  </AbsoluteFill>
                ))}

              {/* feathered radial zoom smear (drops and the toe-poke punch) */}
              {zoomAmt > 0.004 &&
                [1, 2].map((k) => (
                  <AbsoluteFill
                    key={k}
                    style={{
                      opacity: 0.24 / k,
                      transform: `scale(${1 + k * zoomAmt})`,
                      transformOrigin: "50% 45%",
                    }}
                  >
                    {photo(grade)}
                  </AbsoluteFill>
                ))}
            </AbsoluteFill>
          </AbsoluteFill>

          {/* edge dim: breathes in before drops */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 44%, transparent 56%, rgba(0,0,0,${(0.22 + build * 0.3).toFixed(2)}) 82%, rgba(0,0,0,${(0.55 + build * 0.25).toFixed(2)}) 100%)`,
            }}
          />

          {/* rim light tint in the act colours (corners only) */}
          <AbsoluteFill
            style={{
              background: `linear-gradient(125deg, ${pal.c1} 0%, transparent 32%, transparent 68%, ${pal.c2} 100%)`,
              mixBlendMode: "screen",
              opacity: 0.14 + kick * 0.14,
            }}
          />

          {/* EDGE FX: masked so the face / grin / ball zone stays clean */}
          <AbsoluteFill
            style={{
              mixBlendMode: "screen",
              maskImage: CENTER_CLEAR,
              WebkitMaskImage: CENTER_CLEAR,
            }}
          >
            <svg width="1080" height="1920" viewBox="0 0 1080 1920">
              <defs>
                <radialGradient id={`leak-${index}`}>
                  <stop offset="0%" stopColor={pal.leak} stopOpacity="0.6" />
                  <stop offset="100%" stopColor={pal.leak} stopOpacity="0" />
                </radialGradient>
                <radialGradient id={`fa-${index}`}>
                  <stop offset="0%" stopColor={pal.c2} stopOpacity="0.7" />
                  <stop offset="100%" stopColor={pal.c2} stopOpacity="0" />
                </radialGradient>
                <radialGradient id={`fb-${index}`}>
                  <stop offset="0%" stopColor={pal.c1} stopOpacity="0.6" />
                  <stop offset="100%" stopColor={pal.c1} stopOpacity="0" />
                </radialGradient>
                <linearGradient id={`ray-${index}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={pal.glow} stopOpacity="0.55" />
                  <stop offset="100%" stopColor={pal.glow} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* ACT 1: vintage amber light leaks drifting along the edges */}
              {act === 0 &&
                [-1, 1].map((s) => (
                  <ellipse
                    key={s}
                    cx={s < 0 ? -40 : 1120}
                    cy={900 + Math.sin(g * 0.018 + s) * 520}
                    rx={380}
                    ry={540}
                    fill={`url(#leak-${index})`}
                    opacity={0.65 + kick * 0.2}
                  />
                ))}

              {/* ACT 2: sunlit corner flares, tropical heat */}
              {act === 1 && (
                <g opacity={0.6 + kick * 0.3}>
                  <circle cx={1010 + Math.sin(g * 0.03) * 20} cy={130} r={300} fill={`url(#fa-${index})`} />
                  <circle cx={70} cy={1790 - Math.sin(g * 0.03) * 20} r={320} fill={`url(#fb-${index})`} />
                  <circle cx={80} cy={160} r={200} fill={`url(#fb-${index})`} />
                </g>
              )}

              {/* ACT 3 + finale: cathedral god rays along the flanks */}
              {(act === 2 || isLast) &&
                [0, 1, 2, 3, 4, 5].map((i) => {
                  const left = i < 3;
                  const ax = left ? 40 + (i % 3) * 120 : 1040 - (i % 3) * 120;
                  const sway = Math.sin(g * 0.03 + i) * 70;
                  const len = isLast
                    ? 500 + easeOut(clamp01((frame - 8) / 50)) * 1100
                    : 1500;
                  const bx = ax + (left ? -1 : 1) * (120 + (i % 3) * 40) + sway;
                  return (
                    <polygon
                      key={i}
                      points={`${ax - 26},-30 ${ax + 26},-30 ${bx + 120},${len} ${bx - 120},${len}`}
                      fill={`url(#ray-${index})`}
                      opacity={
                        isLast
                          ? 0.42 + Math.sin(g * 0.04 + i) * 0.1
                          : 0.22 + drop * 0.5
                      }
                    />
                  );
                })}

              {/* paparazzi starbursts at the outer corners */}
              {paps.map((f, i) =>
                starburst(i, f.x, f.y, g * 3 + i * 25, 0.5 + kick, kick, CREAM),
              )}

              {/* golden magic dust rising along the borders */}
              {Array.from({ length: dustN }, (_, i) => {
                const sp = 8 + (i % 5) * 4;
                const y = 1990 - ((g * sp * (isLast ? 0.7 : 1) + random(`dy-${i}`) * 2100) % 2100);
                return (
                  <circle
                    key={`d${i}`}
                    cx={edgeX(i, "dx", g)}
                    cy={y}
                    r={2.5 + (i % 4) * 1.6 + kick * 1.5}
                    fill={i % 3 === 0 ? CREAM : gold}
                    opacity={0.7}
                  />
                );
              })}

              {/* tiny diamond sparkles in the act accent */}
              {Array.from({ length: 10 }, (_, i) => {
                const y = 200 + random(`sy-${i}`) * 1500;
                const wv = 7 + (i % 3) * 4;
                return (
                  <polygon
                    key={`s${i}`}
                    points={`0,${-wv * 1.4} ${wv * 0.6},0 0,${wv * 1.4} ${-wv * 0.6},0`}
                    fill={i % 2 === 0 ? pal.c1 : WHITE}
                    transform={`translate(${edgeX(i, "sx", g * 0.4)} ${y}) rotate(${g * (2 + (i % 3))})`}
                    opacity={0.35 + 0.45 * Math.abs(Math.sin(g * 0.09 + i * 2))}
                  />
                );
              })}

              {/* depth particles flying toward camera on 3D tilt shots */}
              {tilted &&
                Array.from({ length: 26 }, (_, i) => {
                  const p = (g * 0.022 + random(`dp-${i}`)) % 1;
                  const a = random(`da-${i}`) * Math.PI * 2;
                  const dist = 330 + p * p * 900;
                  return (
                    <circle
                      key={`p${i}`}
                      cx={540 + Math.cos(a) * dist * 0.9}
                      cy={960 + Math.sin(a) * dist * 1.4}
                      r={2 + p * 12}
                      fill={i % 2 === 0 ? gold : CREAM}
                      opacity={Math.sin(p * Math.PI) * 0.8}
                    />
                  );
                })}
            </svg>
          </AbsoluteFill>

          {/* anamorphic slanted stadium streaks on major drops (top/bottom bands) */}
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
                  background: `linear-gradient(90deg, transparent, ${pal.c1}66 25%, ${gold} 48%, ${WHITE} 50%, ${gold} 52%, ${pal.c2}66 75%, transparent)`,
                  boxShadow: `0 0 26px 4px ${pal.glow}55`,
                  mixBlendMode: "screen",
                  opacity: drop,
                }}
              />
            ))}

          {/* warm cream exposure bloom (not a white strobe) */}
          <AbsoluteFill
            style={{
              background: CREAM,
              mixBlendMode: "screen",
              opacity: bloom > 0 ? bloom * 0.2 : kick * 0.04,
            }}
          />

          {/* no-look: outgoing flashes light toward the flank it signals */}
          {exit > 0 && nxtType === 1 && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at ${side > 0 ? "100%" : "0%"} 45%, ${pal.glow}ee, transparent 55%)`,
                mixBlendMode: "screen",
                opacity: easeIn(exit),
              }}
            />
          )}

          {/* FINALE: golden magic ring + soft loop-out */}
          {isLast && (
            <AbsoluteFill>
              <svg width="1080" height="1920" viewBox="0 0 1080 1920">
                <g fill="none" opacity={0.55 * easeOut(clamp01(frame / 24))}>
                  <circle
                    cx={540}
                    cy={900}
                    r={520 + Math.sin(g * 0.07) * 14}
                    stroke={gold}
                    strokeWidth={26}
                    opacity={0.22}
                  />
                  <circle
                    cx={540}
                    cy={900}
                    r={520 + Math.sin(g * 0.07) * 14}
                    stroke={CREAM}
                    strokeWidth={4}
                  />
                </g>
              </svg>
            </AbsoluteFill>
          )}
          {(softT > 0 || openT > 0) && (
            <AbsoluteFill
              style={{
                background: `radial-gradient(ellipse at 50% 50%, ${pal.leak}00 30%, ${PALS[0].leak} 100%)`,
                mixBlendMode: "screen",
                opacity: Math.max(softT * 0.45, openT * 0.5),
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
            padding: "10px 22px 10px 16px",
            backgroundColor: "rgba(6,4,2,0.62)",
            borderLeft: `3px solid ${gold}`,
            borderRadius: 4,
          }}
        >
          <svg
            width={26}
            height={20}
            viewBox="0 0 26 20"
            style={{ transform: `scale(${1 + kick * 0.12})` }}
          >
            <path d="M2 18 L3.5 6 L9.5 12 L13 3 L16.5 12 L22.5 6 L24 18 Z" fill={gold} />
            <polygon points="13,8 14.6,11 13,14 11.4,11" fill={WHITE} opacity={0.9} />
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
            {brand.name || "RONALDINHO"}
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
          style={{ pointerEvents: "none", opacity: t > 0.8 ? (1 - t) * 5 : 1 }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* 0 elastico: short gold/emerald whip streaks on the outer edges */}
            {incType === 0 &&
              t > 0.4 &&
              [0, 1, 2, 3, 4].map((i) => {
                const y = 260 + i * 330 + random(`el-${index}-${i}`) * 80;
                return [0, 1].map((s) => (
                  <line
                    key={`${i}-${s}`}
                    x1={s === 0 ? 0 : 1080}
                    x2={s === 0 ? 210 : 870}
                    y1={y}
                    y2={y}
                    stroke={i % 2 === 0 ? pal.gold : pal.c1}
                    strokeWidth={5}
                    strokeLinecap="round"
                    opacity={bell * 0.7}
                  />
                ));
              })}

            {/* 1 no-look: bright slice edge */}
            {incType === 1 &&
              (() => {
                const R = easeOut(t) * 1300 - 100;
                const x0 = side > 0 ? 1080 - R : R;
                const x1 = side > 0 ? x0 - 200 : x0 + 200;
                return (
                  <g opacity={bell + 0.2}>
                    <line x1={x0} y1={0} x2={x1} y2={1920} stroke={pal.glow} strokeWidth={26} opacity={0.5} />
                    <line x1={x0} y1={0} x2={x1} y2={1920} stroke={WHITE} strokeWidth={4} />
                  </g>
                );
              })()}

            {/* 2 seaman lob: air ribbon, 3D ball, landing ripple */}
            {incType === 2 && (
              <g>
                {t < 0.62 &&
                  (() => {
                    const q = clamp01(t / 0.55);
                    const trail = Array.from({ length: 9 }, (_, k) => {
                      const p = lobAt(Math.max(0, q - k * 0.07), side);
                      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    }).join(" ");
                    const b = lobAt(q, side);
                    return (
                      <g opacity={t < 0.5 ? 1 : (0.62 - t) / 0.12}>
                        <polyline points={trail} fill="none" stroke={pal.c1} strokeWidth={34} strokeLinecap="round" strokeLinejoin="round" opacity={0.3} />
                        <polyline points={trail} fill="none" stroke={pal.gold} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
                        <polyline points={trail} fill="none" stroke={WHITE} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                        <Ball
                          id={`${index}`}
                          x={b.x}
                          y={b.y}
                          r={b.r}
                          rot={frame * 28 * side}
                          gold={gold}
                          halo={pal.c1}
                        />
                      </g>
                    );
                  })()}
                {t >= 0.55 &&
                  [0, 0.14].map((d, i) => {
                    const p = easeOut(clamp01((t - 0.55) / 0.45 - d));
                    return (
                      <g key={i} fill="none" opacity={1 - p}>
                        <circle cx={540} cy={1250} r={30 + p * 1500} stroke={pal.c1} strokeWidth={34 * (1 - p)} opacity={0.6} />
                        <circle cx={540} cy={1250} r={30 + p * 1500} stroke={WHITE} strokeWidth={5} />
                      </g>
                    );
                  })}
              </g>
            )}

            {/* 3 crossbar ping-pong: impact flare bounces twice, bar rings, slams open */}
            {incType === 3 &&
              (() => {
                const fx = 120 + clamp01(t / 0.5) * 840;
                const fy = 16 + 110 * Math.abs(Math.sin(t * Math.PI * 4)) * (1 - t);
                const ring = Math.sin(t * 120) * 5 * (1 - t);
                const slam = t >= 0.5;
                return (
                  <g>
                    <line
                      x1={0}
                      x2={1080}
                      y1={barH + ring}
                      y2={barH - ring}
                      stroke={slam ? gold : WHITE}
                      strokeWidth={slam ? 16 : 6}
                      opacity={0.9}
                    />
                    <line
                      x1={0}
                      x2={1080}
                      y1={barH}
                      y2={barH}
                      stroke={pal.glow}
                      strokeWidth={30}
                      opacity={0.3}
                    />
                    {!slam && (
                      <g>
                        <circle cx={fx} cy={fy} r={70} fill={pal.glow} opacity={0.25} />
                        <circle cx={fx} cy={fy} r={30} fill={CREAM} opacity={0.9} />
                        {[0.12, 0.34].map((tp, i) =>
                          t >= tp && t < tp + 0.14
                            ? starburst(i, 120 + (tp / 0.5) * 840, 20, 45, 0.7 * (1 - (t - tp) / 0.14), 1, CREAM)
                            : null,
                        )}
                      </g>
                    )}
                  </g>
                );
              })()}

            {/* 4 bernabeu: spotlight rays, symmetric flashes, parting edges */}
            {incType === 4 &&
              (() => {
                const half = easeOut(t) * 540;
                return (
                  <g>
                    {[-1, 1].map((s) => (
                      <g key={s}>
                        <polygon
                          points={
                            s < 0
                              ? "-40,-20 200,-20 380,1400 90,1400"
                              : "1120,-20 880,-20 700,1400 990,1400"
                          }
                          fill={pal.glow}
                          opacity={bell * 0.32}
                        />
                        <line x1={540 + s * half} y1={0} x2={540 + s * half} y2={1920} stroke={gold} strokeWidth={14} opacity={0.5} />
                        <line x1={540 + s * half} y1={0} x2={540 + s * half} y2={1920} stroke={WHITE} strokeWidth={3} />
                        {starburst(0, 540 + s * 430, 640, g * 4, 0.5 + bell * 0.6, bell, CREAM)}
                      </g>
                    ))}
                  </g>
                );
              })()}

            {/* 5 shaka: tapered golden-emerald-white ribbon */}
            {incType === 5 &&
              (() => {
                const D = -50 + e * 2000;
                const layers = [
                  { c: pal.c1, w: 230, o: 0.45 },
                  { c: gold, w: 130, o: 0.65 },
                  { c: WHITE, w: 36, o: 0.95 },
                ];
                return (
                  <g opacity={bell + 0.1}>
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
                      return (
                        <polygon
                          key={li}
                          points={left.concat(right).join(" ")}
                          fill={l.c}
                          opacity={l.o}
                        />
                      );
                    })}
                  </g>
                );
              })()}

            {/* 6 toe-poke: radial feathered speed lines from the punch */}
            {incType === 6 && t >= 0.3 && (
              <g opacity={toeAmt}>
                {Array.from({ length: 26 }, (_, i) => {
                  const a = (i / 26) * Math.PI * 2 + random(`tp-${i}`) * 0.1;
                  const r0 = 430 + random(`tpr-${i}`) * 160;
                  return (
                    <line
                      key={i}
                      x1={540 + Math.cos(a) * r0}
                      y1={960 + Math.sin(a) * r0}
                      x2={540 + Math.cos(a) * 1500}
                      y2={960 + Math.sin(a) * 1500}
                      stroke={i % 3 === 0 ? gold : CREAM}
                      strokeWidth={3 + (i % 3)}
                      opacity={0.55}
                    />
                  );
                })}
                <circle cx={540} cy={960} r={(1 - toeAmt) * 1400 + 60} fill="none" stroke={pal.glow} strokeWidth={18} opacity={0.5} />
              </g>
            )}

            {/* 7 era bridge: film-frame burn + sprocket holes */}
            {incType === 7 && (
              <g opacity={bell * 0.85}>
                {Array.from({ length: 12 }, (_, i) => [22, 1034].map((x) => (
                  <rect
                    key={`${i}-${x}`}
                    x={x}
                    y={((i * 170 + frame * 40) % 2040) - 60}
                    width={24}
                    height={36}
                    rx={5}
                    fill={gold}
                  />
                )))}
              </g>
            )}
          </svg>

          {/* 7 era bridge: sweeping amber leak + burnt frame edge */}
          {incType === 7 && (
            <>
              <AbsoluteFill
                style={{
                  background: `linear-gradient(100deg, transparent ${eraX - 520}px, ${pal.leak}cc ${eraX - 260}px, ${CREAM} ${eraX - 120}px, transparent ${eraX + 130}px)`,
                  mixBlendMode: "screen",
                  opacity: bell,
                }}
              />
              <AbsoluteFill
                style={{
                  boxShadow: `inset 0 0 160px 36px ${pal.leak}`,
                  mixBlendMode: "screen",
                  opacity: bell * 0.55,
                }}
              />
            </>
          )}
        </AbsoluteFill>
      )}

      {/* one-frame warm impact pop (cream-gold, never white strobe) */}
      {popOn && (
        <AbsoluteFill
          style={{
            background: CREAM,
            mixBlendMode: "screen",
            opacity: 0.3 * (1 - (frame - popFrame) / 3),
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const RonaldinhoOBruxo: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg={PALS[0].base} overlap={OVERLAP_FRAMES} Scene={Scene} />
);