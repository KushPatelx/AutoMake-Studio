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
import { loadFont as loadSans } from "@remotion/google-fonts/Montserrat";

const { fontFamily: cleanSansFont } = loadSans("normal", {
  weights: ["700", "800"],
  subsets: ["latin"],
});

const TACTICAL_BLACK = "#070507";
const DEADPOOL_RED = "#E11D2E";
const COMIC_YELLOW = "#FFD426";
const KATANA_STEEL = "#F4F8FF";
const REGEN_PINK = "#FF4D79";
const MUZZLE_AMBER = "#FF9E1B";

const OVERLAP_FRAMES = 10;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const transitionAt = (i: number) => (Math.max(1, i) - 1) % 4;

const buildJaggedHole = (
  cx: number,
  cy: number,
  r: number,
  seed: number,
  spikes = 16
) => {
  const pts: string[] = [];
  for (let k = 0; k < spikes; k++) {
    const a = (k / spikes) * Math.PI * 2;
    const jag =
      k % 2 === 0
        ? 1 + random(`jh-${seed}-${k}`) * 0.24
        : 0.78 + random(`jh-${seed}-${k}`) * 0.16;
    const px = cx + Math.cos(a) * r * jag;
    const py = cy + Math.sin(a) * r * jag;
    pts.push(`${k === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return `${pts.join(" ")} Z`;
};

const buildRegenCell = (
  cx: number,
  cy: number,
  r: number,
  seed: number,
  phase: number
) => {
  const steps = 22;
  const pts: string[] = [];
  for (let k = 0; k < steps; k++) {
    const theta = (k / steps) * Math.PI * 2;
    const lobe =
      1 +
      0.22 * Math.sin(theta * 3 + seed + phase) +
      0.15 * Math.cos(theta * 5 - seed * 1.4 - phase * 0.7) +
      0.09 * Math.sin(theta * 7 + seed * 2.1);
    const px = cx + Math.cos(theta) * r * lobe;
    const py = cy + Math.sin(theta) * r * lobe;
    pts.push(`${k === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return `${pts.join(" ")} Z`;
};

const buildSlashRibbon = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reach: number,
  halfWidth: number
) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const ex = x0 + dx * reach;
  const ey = y0 + dy * reach;

  const p1x = x0 + nx * halfWidth;
  const p1y = y0 + ny * halfWidth;
  const p2x = ex + nx * halfWidth;
  const p2y = ey + ny * halfWidth;
  const p3x = ex - nx * halfWidth;
  const p3y = ey - ny * halfWidth;
  const p4x = x0 - nx * halfWidth;
  const p4y = y0 - ny * halfWidth;

  return `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${p2x.toFixed(
    1
  )} ${p2y.toFixed(1)} L ${p3x.toFixed(1)} ${p3y.toFixed(1)} L ${p4x.toFixed(
    1
  )} ${p4y.toFixed(1)} Z`;
};

const Scene: React.FC<EditSceneProps> = ({
  src,
  seg,
  index,
  totalFrames,
  beatFrames,
  brand,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const g = seg.start + frame;
  const duration = Math.max(2, seg.duration);
  const isFirst = index === 0;

  const accent = brand.color || DEADPOOL_RED;
  const brandName = brand.name || "DEADPOOL";

  const pulse = beatPulseAt(g, beatFrames, 1);
  const rawDrop = beatPulseAt(g, beatFrames, 2.3);
  const beatDrop = Math.pow(rawDrop, 1.38);
  const flashPeak = Math.pow(beatPulseAt(g, beatFrames, 3.8), 1.55);
  const funkEcho = beatPulseAt(Math.max(0, g - 3), beatFrames, 1.9);

  const incType = isFirst ? -1 : transitionAt(index);
  const nxtType = transitionAt(index + 1);
  const wipe = !isFirst && frame < OVERLAP_FRAMES;
  const t = clamp01(frame / (OVERLAP_FRAMES - 1));
  const bell = Math.sin(t * Math.PI);
  const exit = interpolate(
    frame,
    [duration, duration + OVERLAP_FRAMES],
    [0, 1],
    CLAMP
  );
  const side = index % 2 === 0 ? 1 : -1;

  const popSpring = spring({
    frame,
    fps,
    config: { damping: 11.5, stiffness: 265, mass: 0.45 },
  });

  // Mode 0: 4 Desert Eagle Gunshot Positions
  const gunshotPoints = [
    { x: 290, y: 520, start: 0.0 },
    { x: 790, y: 840, start: 0.14 },
    { x: 310, y: 1310, start: 0.28 },
    { x: 660, y: 1080, start: 0.4 },
  ].map((pt, k) => {
    const jitterX = (random(`gx-${index}-${k}`) - 0.5) * 140;
    const jitterY = (random(`gy-${index}-${k}`) - 0.5) * 160;
    const localT = clamp01((t - pt.start) / 0.18);
    const blowOpen = easeIn(clamp01((t - 0.52) / 0.48)) * 1380;
    const radius =
      t >= pt.start ? easeOut(localT) * (95 + (k % 2) * 26) + blowOpen : 0;
    const flash =
      t >= pt.start && t < pt.start + 0.22
        ? 1 - (t - pt.start) / 0.22
        : 0;
    return {
      x: pt.x + jitterX,
      y: pt.y + jitterY,
      radius,
      flash,
      seed: index * 31 + k * 7,
    };
  });

  // Mode 1: 7 Cellular Regeneration Nodes knitting across the canvas
  const regenNodes = [
    { x: 540, y: 940, delay: 0.0 },
    { x: 220, y: 420, delay: 0.06 },
    { x: 860, y: 480, delay: 0.1 },
    { x: 180, y: 1020, delay: 0.14 },
    { x: 900, y: 1120, delay: 0.08 },
    { x: 280, y: 1560, delay: 0.16 },
    { x: 820, y: 1580, delay: 0.12 },
  ].map((nd, k) => {
    const p = clamp01((t - nd.delay) / (1 - nd.delay));
    const r = p > 0 ? 45 + Math.pow(p, 1.32) * 820 : 0;
    return {
      x: nd.x + (random(`rx-${index}-${k}`) - 0.5) * 90,
      y: nd.y + (random(`ry-${index}-${k}`) - 0.5) * 110,
      r,
      seed: index * 19.3 + k * 4.7,
    };
  });

  // Mode 2: Twin Katana Cross-Slice coordinates
  const slash1Reach = easeOut(clamp01(t * 2.1));
  const slash1HalfW = 14 + easeIn(clamp01((t - 0.16) / 0.84)) * 1360;
  const slash2Reach = easeOut(clamp01((t - 0.14) * 2.2));
  const slash2HalfW =
    t > 0.14 ? 14 + easeIn(clamp01((t - 0.28) / 0.72)) * 1360 : 0;

  // Mode 3: 3 Funky Slanted 4th-Wall Comic Panels
  const comicPanels = [
    {
      p: easeOut(clamp01(t * 1.65)),
      dir: -1,
      yTopL: 0,
      yTopR: 0,
      yBotR: 580,
      yBotL: 720,
    },
    {
      p: easeOut(clamp01((t - 0.14) * 1.75)),
      dir: 1,
      yTopL: 714,
      yTopR: 574,
      yBotR: 1346,
      yBotL: 1206,
    },
    {
      p: easeOut(clamp01((t - 0.28) * 1.85)),
      dir: -1,
      yTopL: 1200,
      yTopR: 1340,
      yBotR: 1920,
      yBotL: 1920,
    },
  ].map((cp) => {
    const dx = (1 - cp.p) * 1160 * cp.dir;
    return {
      ...cp,
      dx,
      d: `M ${(0 + dx).toFixed(1)} ${cp.yTopL} L ${(1080 + dx).toFixed(1)} ${
        cp.yTopR
      } L ${(1080 + dx).toFixed(1)} ${cp.yBotR} L ${(0 + dx).toFixed(1)} ${
        cp.yBotL
      } Z`,
    };
  });

  let clipPath: string | undefined;
  let gunshotPath = "";
  let regenPath = "";
  let katanaPath = "";
  let tx = 0;
  let ty = 0;
  let sc = 1;
  let rot = 0;

  if (wipe && t < 0.99) {
    if (incType === 0) {
      gunshotPath = gunshotPoints
        .filter((p) => p.radius > 1)
        .map((p) => buildJaggedHole(p.x, p.y, p.radius, p.seed))
        .join(" ");
      clipPath = gunshotPath ? `path("${gunshotPath}")` : undefined;
      sc = 1 + (1 - easeOut(t)) * 0.12;
      rot = Math.sin(t * Math.PI * 3) * (1 - t) * 4 * side;
    } else if (incType === 1) {
      regenPath = regenNodes
        .filter((n) => n.r > 1)
        .map((n) => buildRegenCell(n.x, n.y, n.r, n.seed, t * 2.4))
        .join(" ");
      clipPath = regenPath ? `path("${regenPath}")` : undefined;
      sc = 1 + (1 - easeIO(t)) * 0.1;
    } else if (incType === 2) {
      const s1 =
        slash1Reach > 0.02
          ? buildSlashRibbon(-140, 220, 1220, 1700, slash1Reach, slash1HalfW)
          : "";
      const s2 =
        slash2Reach > 0.02
          ? buildSlashRibbon(1220, 220, -140, 1700, slash2Reach, slash2HalfW)
          : "";
      katanaPath = `${s1} ${s2}`.trim();
      clipPath = katanaPath ? `path("${katanaPath}")` : undefined;
      sc = 1 + (1 - easeOut(t)) * 0.14;
      rot = (1 - easeOut(t)) * -5 * side;
    } else if (incType === 3) {
      const panelPath = comicPanels
        .filter((cp) => cp.p > 0.01)
        .map((cp) => cp.d)
        .join(" ");
      clipPath = panelPath ? `path("${panelPath}")` : undefined;
      sc = 1 + (1 - popSpring) * 0.09;
      rot = (1 - easeOut(t)) * 7 * side;
    }
  }

  if (exit > 0) {
    if (nxtType === 0) {
      sc *= 1 + easeIn(exit) * 0.1;
      tx += Math.sin(g * 3.2) * exit * 14;
    } else if (nxtType === 2) {
      rot += easeIn(exit) * 7 * side;
      sc *= 1 + easeIn(exit) * 0.12;
    } else if (nxtType === 3) {
      sc *= 1 - easeIn(exit) * 0.08;
      rot -= easeIn(exit) * 6 * side;
    } else {
      sc *= 1 + easeIn(exit) * 0.08;
    }
  }

  // Funky beat-grooving camera rig
  const u = clamp01(frame / (duration + OVERLAP_FRAMES));
  const grooveFlow = u * 0.42 + easeOut(u) * 0.58;
  const baseZ =
    index % 2 === 0 ? 1.16 + grooveFlow * 0.12 : 1.28 - grooveFlow * 0.1;

  // Playful rhythmic head-nod groove on beats
  const grooveTilt =
    Math.sin(g * 0.14 + index) * 2.1 +
    Math.sin(g * 1.9 + index) * beatDrop * 3.1;
  const grooveBounceY = -Math.abs(Math.sin(g * 0.18)) * 12 - beatDrop * 16;

  // Snappy recoil kick on beats and gunshots
  const recoilAmp = beatDrop * 22 + flashPeak * 12 + (wipe ? bell * 12 : 0);
  const shakeX = Math.sin(g * 2.6 + index) * recoilAmp;
  const shakeY = Math.cos(g * 2.1 + index) * recoilAmp + grooveBounceY;
  const funkySkewX = Math.sin(g * 2.4) * beatDrop * 3.2;

  const beatZoom = beatDrop * 0.11 + funkEcho * 0.04;
  const safeFloor =
    1 +
    Math.max(Math.abs(shakeX) / 540, Math.abs(shakeY) / 960) * 1.85 +
    Math.abs(grooveTilt) * 0.032;
  const totalScale = Math.max(baseZ + beatZoom, safeFloor);

  // Punchy comic-cinema color grade
  const isComicPop = flashPeak > 0.76 && g % 2 === 0;
  const grade = `contrast(${(isComicPop ? 1.62 : 1.34 + beatDrop * 0.22).toFixed(
    2
  )}) saturate(${(isComicPop ? 1.48 : 1.18 + pulse * 0.24).toFixed(
    2
  )}) brightness(${(
    (isComicPop ? 1.06 : 0.96) +
    flashPeak * 0.18 +
    (wipe ? bell * 0.08 : 0)
  ).toFixed(2)})`;

  // Offset comic-book misprint split (Deadpool Red + Comic Yellow) on beats
  const misprintPower = Math.min(1, beatDrop * 0.82 + (wipe ? bell * 0.65 : 0));
  const misprintShift = misprintPower * 22;

  // 26 Border-Biased Funky Particles (10 Golden Brass Shell Casings + 16 Comic Sparks)
  const shellCasings = Array.from({ length: 10 }, (_, i) => {
    const seed = i * 113 + index * 37;
    const isLeft = i % 2 === 0;
    const speed = 9 + (i % 4) * 3.8 + beatDrop * 9;
    const travel = (g * speed + random(`sc-y-${seed}`) * 2040) % 2140;
    const arcX = Math.sin(g * 0.045 + i * 1.9) * 38;
    const x =
      (isLeft
        ? 18 + random(`sc-x-${seed}`) * 165
        : 895 + random(`sc-x-${seed}`) * 165) + arcX;
    const y = -80 + travel;
    const rotDeg = g * (6.5 + (i % 4) * 2.5) * (isLeft ? 1 : -1);
    return { x, y, rotDeg, op: 0.66 + beatDrop * 0.3 };
  });

  const comicSparks = Array.from({ length: 16 }, (_, i) => {
    const seed = i * 89 + index * 53;
    const isLeft = i % 2 === 0;
    const speed = 7 + (i % 5) * 3.2 + beatDrop * 8;
    const travel = (g * speed + random(`cs-y-${seed}`) * 2040) % 2120;
    const x =
      (isLeft
        ? 14 + random(`cs-x-${seed}`) * 185
        : 880 + random(`cs-x-${seed}`) * 185) +
      Math.sin(g * 0.05 + i * 1.7) * 28;
    const y = 2000 - travel;
    const size = 5.5 + (i % 4) * 3 + beatDrop * 3.5;
    const rotDeg = g * (3.5 + (i % 3) * 2) * (isLeft ? 1 : -1);
    const col =
      i % 3 === 0
        ? COMIC_YELLOW
        : i % 3 === 1
        ? DEADPOOL_RED
        : KATANA_STEEL;
    return {
      x,
      y,
      size,
      rotDeg,
      col,
      isStar: i % 3 === 0,
      op: 0.56 + beatDrop * 0.42,
    };
  });

  const streakOpacity = Math.min(
    0.82,
    flashPeak * 0.68 + (wipe && (incType === 0 || incType === 2) ? bell * 0.72 : 0)
  );

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          clipPath,
          transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(
            1
          )}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`,
        }}
      >
        <AbsoluteFill
          style={{ backgroundColor: TACTICAL_BLACK, overflow: "hidden" }}
        >
          {/* HERO PORTRAIT WITH FUNKY BEAT GROOVE */}
          <AbsoluteFill
            style={{
              transformOrigin: "50% 46%",
              transform: `translate3d(${shakeX.toFixed(1)}px, ${shakeY.toFixed(
                1
              )}px, 0) rotate(${grooveTilt.toFixed(
                2
              )}deg) skewX(${funkySkewX.toFixed(2)}deg) scale(${totalScale.toFixed(
                3
              )})`,
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: grade,
              }}
            />

            {/* Bold Comic-Ink Contrast Pass */}
            <AbsoluteFill
              style={{
                mixBlendMode: "overlay",
                opacity: isComicPop ? 0.54 : 0.36 + beatDrop * 0.2,
              }}
            >
              <Img
                src={src}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  filter: "grayscale(1) contrast(2.35) brightness(0.92)",
                }}
              />
            </AbsoluteFill>

            {/* Offset Comic-Print Red & Yellow Split on Beat Drops */}
            {misprintPower > 0.14 && (
              <>
                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: misprintPower * 0.34,
                    transform: `translate3d(${(-misprintShift * side).toFixed(
                      1
                    )}px, ${(misprintShift * 0.18).toFixed(1)}px, 0)`,
                  }}
                >
                  <Img
                    src={src}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      filter:
                        "sepia(1) hue-rotate(-52deg) saturate(6) contrast(1.5)",
                    }}
                  />
                </AbsoluteFill>

                <AbsoluteFill
                  style={{
                    mixBlendMode: "screen",
                    opacity: misprintPower * 0.26,
                    transform: `translate3d(${(misprintShift * side).toFixed(
                      1
                    )}px, ${(-misprintShift * 0.18).toFixed(1)}px, 0)`,
                  }}
                >
                  <Img
                    src={src}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      filter:
                        "sepia(1) hue-rotate(-4deg) saturate(5.2) contrast(1.45)",
                    }}
                  />
                </AbsoluteFill>
              </>
            )}
          </AbsoluteFill>

          {/* Funky Outer Corner Ben-Day Comic Halftone Texture */}
          <AbsoluteFill
            style={{
              backgroundImage: `radial-gradient(${COMIC_YELLOW}44 1.8px, transparent 1.8px)`,
              backgroundSize: "13px 13px",
              maskImage:
                "radial-gradient(ellipse at 50% 48%, transparent 48%, black 92%)",
              WebkitMaskImage:
                "radial-gradient(ellipse at 50% 48%, transparent 48%, black 92%)",
              mixBlendMode: "screen",
              opacity: 0.34 + beatDrop * 0.44,
              pointerEvents: "none",
            }}
          />

          {/* Crimson & Funky Comic-Gold Split Atmosphere */}
          <AbsoluteFill
            style={{
              background:
                index % 2 === 0
                  ? `linear-gradient(145deg, ${DEADPOOL_RED}42 0%, transparent 42%, transparent 64%, ${COMIC_YELLOW}32 100%)`
                  : `linear-gradient(145deg, ${COMIC_YELLOW}36 0%, transparent 42%, transparent 64%, ${DEADPOOL_RED}44 100%)`,
              mixBlendMode: "screen",
              opacity: 0.46 + pulse * 0.34,
              pointerEvents: "none",
            }}
          />

          {/* Gritty Noir-Comic Vignette */}
          <AbsoluteFill
            style={{
              background:
                "radial-gradient(ellipse at 50% 46%, transparent 42%, rgba(7,5,7,0.5) 78%, rgba(4,2,4,0.92) 100%)",
              pointerEvents: "none",
            }}
          />

          {/* Border-Biased Brass Shell Casings & Comic Sparks */}
          <AbsoluteFill style={{ pointerEvents: "none" }}>
            {shellCasings.map((scItem, i) => (
              <div
                key={`shell-${i}`}
                style={{
                  position: "absolute",
                  left: scItem.x,
                  top: scItem.y,
                  width: 8,
                  height: 22,
                  borderRadius: "2px 2px 1px 1px",
                  background: `linear-gradient(90deg, #9A6700 0%, ${COMIC_YELLOW} 45%, #FFF4B8 70%, #805200 100%)`,
                  borderBottom: "3px solid #4A2C00",
                  transform: `translate(-50%, -50%) rotate(${scItem.rotDeg.toFixed(
                    1
                  )}deg)`,
                  opacity: scItem.op,
                }}
              />
            ))}
          </AbsoluteFill>

          <AbsoluteFill
            style={{ pointerEvents: "none", mixBlendMode: "screen" }}
          >
            {comicSparks.map((sp, i) => (
              <div
                key={`dp-sp-${i}`}
                style={{
                  position: "absolute",
                  left: sp.x,
                  top: sp.y,
                  width: sp.size,
                  height: sp.isStar ? sp.size : sp.size * 2.1,
                  backgroundColor: sp.col,
                  clipPath: sp.isStar
                    ? "polygon(50% 0%, 64% 36%, 100% 50%, 64% 64%, 50% 100%, 36% 64%, 0% 50%, 36% 36%)"
                    : "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
                  transform: `translate(-50%, -50%) rotate(${sp.rotDeg.toFixed(
                    1
                  )}deg)`,
                  opacity: sp.op,
                }}
              />
            ))}
          </AbsoluteFill>

          {/* Funky Anamorphic Red-Yellow Impact Streak */}
          {streakOpacity > 0.05 && (
            <AbsoluteFill
              style={{
                justifyContent: "center",
                alignItems: "center",
                pointerEvents: "none",
                mixBlendMode: "screen",
                opacity: streakOpacity,
              }}
            >
              <div
                style={{
                  width: "110%",
                  height: 4 + beatDrop * 10,
                  background: `linear-gradient(90deg, transparent 0%, ${DEADPOOL_RED}88 22%, ${COMIC_YELLOW} 44%, ${KATANA_STEEL} 50%, ${COMIC_YELLOW} 56%, ${DEADPOOL_RED}88 78%, transparent 100%)`,
                  transform: `rotate(${(side * -6).toFixed(1)}deg) scaleX(${(
                    0.82 +
                    beatDrop * 0.25
                  ).toFixed(2)})`,
                }}
              />
            </AbsoluteFill>
          )}

          {/* Crisp Beat-Drop Comic Pop Flash */}
          <AbsoluteFill
            style={{
              background: `radial-gradient(circle at 50% 46%, ${KATANA_STEEL} 0%, ${
                index % 2 === 0 ? DEADPOOL_RED : COMIC_YELLOW
              }77 35%, transparent 72%)`,
              mixBlendMode: "overlay",
              opacity: flashPeak * 0.34,
              pointerEvents: "none",
            }}
          />

          {/* Clean Deadpool Crimson-Yellow Hairline Border */}
          <AbsoluteFill
            style={{
              border: `3px solid ${
                index % 2 === 0 ? DEADPOOL_RED : COMIC_YELLOW
              }`,
              opacity: 0.38 + beatDrop * 0.52,
              mixBlendMode: "screen",
              pointerEvents: "none",
            }}
          />

          {/* Safe-Zone Clean Watermark (Deadpool Mask Crest) & Progress Bar */}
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
                padding: "9px 22px",
                backgroundColor: "rgba(7, 5, 7, 0.9)",
                borderLeft: `5px solid ${DEADPOOL_RED}`,
                borderRight: `3px solid ${COMIC_YELLOW}`,
                transform: `scale(${(1 + beatDrop * 0.04).toFixed(3)})`,
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r="10.5"
                  fill={DEADPOOL_RED}
                  stroke={TACTICAL_BLACK}
                  strokeWidth="1.4"
                />
                <path
                  d="M 4.2 8.2 Q 7.8 6.5 10.6 10.5 L 9.5 16.4 Q 5.2 15.8 4.2 8.2 Z"
                  fill={TACTICAL_BLACK}
                />
                <path
                  d="M 19.8 8.2 Q 16.2 6.5 13.4 10.5 L 14.5 16.4 Q 18.8 15.8 19.8 8.2 Z"
                  fill={TACTICAL_BLACK}
                />
                <polygon points="5.8,10.5 9.6,12.2 6.6,13.5" fill={KATANA_STEEL} />
                <polygon
                  points="18.2,10.5 14.4,12.2 17.4,13.5"
                  fill={KATANA_STEEL}
                />
              </svg>
              <span
                style={{
                  fontFamily: cleanSansFont,
                  color: KATANA_STEEL,
                  fontSize: 22,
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
                bottom: 6,
                left: 16,
                right: 16,
              }}
            >
              <ProgressBar
                progress={(g / Math.max(1, totalFrames)) * 100}
                accent={accent}
                height={5}
              />
            </div>
          </AbsoluteFill>
        </AbsoluteFill>
      </AbsoluteFill>

      {/* ===== UNCLIPPED TRANSITION VFX OVERLAYS ===== */}
      {wipe && t < 0.99 && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            opacity: t > 0.84 ? (1 - t) / 0.16 : 1,
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            {/* MODE 0: DESERT EAGLE GUNSHOT IMPACT RIMS, CRACKS & MUZZLE FLASHES */}
            {incType === 0 && (
              <g>
                {gunshotPath && (
                  <g>
                    <path
                      d={gunshotPath}
                      fill="none"
                      stroke={TACTICAL_BLACK}
                      strokeWidth="16"
                      strokeLinejoin="miter"
                    />
                    <path
                      d={gunshotPath}
                      fill="none"
                      stroke={MUZZLE_AMBER}
                      strokeWidth="7"
                      strokeLinejoin="miter"
                      opacity="0.9"
                    />
                    <path
                      d={gunshotPath}
                      fill="none"
                      stroke={KATANA_STEEL}
                      strokeWidth="2.5"
                    />
                  </g>
                )}

                {gunshotPoints.map((pt, k) => {
                  if (pt.radius <= 1) return null;
                  return (
                    <g key={`gun-fx-${k}`}>
                      {/* Radial Glass/Metal Impact Cracks */}
                      {pt.radius < 280 &&
                        [0, 1, 2, 3, 4, 5].map((cIdx) => {
                          const ang =
                            (cIdx / 6) * Math.PI * 2 +
                            random(`gcr-${pt.seed}-${cIdx}`) * 0.45;
                          const r1 = pt.radius * 0.95;
                          const r2 = pt.radius + 75 + (cIdx % 3) * 35;
                          return (
                            <line
                              key={cIdx}
                              x1={(pt.x + Math.cos(ang) * r1).toFixed(1)}
                              y1={(pt.y + Math.sin(ang) * r1).toFixed(1)}
                              x2={(pt.x + Math.cos(ang) * r2).toFixed(1)}
                              y2={(pt.y + Math.sin(ang) * r2).toFixed(1)}
                              stroke={KATANA_STEEL}
                              strokeWidth="3"
                              opacity="0.82"
                            />
                          );
                        })}

                      {/* Explosive Muzzle-Flash Starburst on Exact Shot Frame */}
                      {pt.flash > 0.02 && (
                        <g
                          transform={`translate(${pt.x.toFixed(
                            1
                          )}, ${pt.y.toFixed(1)}) scale(${(
                            0.7 +
                            (1 - pt.flash) * 0.9
                          ).toFixed(2)})`}
                          opacity={pt.flash}
                        >
                          <circle
                            cx="0"
                            cy="0"
                            r="150"
                            fill={MUZZLE_AMBER}
                            opacity="0.48"
                          />
                          <polygon
                            points="0,-165 24,-34 150,-65 44,12 135,115 18,45 -18,165 -36,36 -155,75 -42,-8 -130,-110 -16,-42"
                            fill={COMIC_YELLOW}
                          />
                          <circle cx="0" cy="0" r="48" fill={KATANA_STEEL} />
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* MODE 1: CELLULAR REGENERATION LIVING TISSUE SEAM & STITCHING */}
            {incType === 1 && regenPath && (
              <g opacity={Math.min(1, bell * 1.45)}>
                {/* Soft Glowing Healing-Factor Bio Aura */}
                <path
                  d={regenPath}
                  fill="none"
                  stroke={REGEN_PINK}
                  strokeWidth="34"
                  strokeLinejoin="round"
                  opacity="0.42"
                />
                {/* Deep Crimson Cellular Regrowth Rim */}
                <path
                  d={regenPath}
                  fill="none"
                  stroke={DEADPOOL_RED}
                  strokeWidth="15"
                  strokeLinejoin="round"
                  opacity="0.95"
                />
                {/* Animated Bio-Tissue Suture / Stitch Thread */}
                <path
                  d={regenPath}
                  fill="none"
                  stroke={KATANA_STEEL}
                  strokeWidth="4.5"
                  strokeDasharray="16 14"
                  strokeDashoffset={-t * 140}
                  strokeLinecap="round"
                  opacity="0.92"
                />
              </g>
            )}

            {/* MODE 2: TWIN KATANA BLADE ARCS & CENTER CLASH SPARK */}
            {incType === 2 && (
              <g>
                {katanaPath && (
                  <path
                    d={katanaPath}
                    fill="none"
                    stroke={DEADPOOL_RED}
                    strokeWidth="10"
                    opacity={bell * 0.85}
                  />
                )}

                {/* Katana Blade #1 Sweep */}
                {slash1Reach > 0.02 && t < 0.78 && (
                  <g opacity={clamp01((0.78 - t) / 0.35)}>
                    <path
                      d={`M -140 220 Q 560 880 ${(-140 + 1360 * slash1Reach).toFixed(
                        1
                      )} ${(220 + 1480 * slash1Reach).toFixed(1)} Q 500 1000 -140 220 Z`}
                      fill={DEADPOOL_RED}
                      opacity="0.55"
                    />
                    <line
                      x1="-140"
                      y1="220"
                      x2={(-140 + 1360 * slash1Reach).toFixed(1)}
                      y2={(220 + 1480 * slash1Reach).toFixed(1)}
                      stroke={KATANA_STEEL}
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Katana Blade #2 Counter-Sweep */}
                {slash2Reach > 0.02 && t < 0.9 && (
                  <g opacity={clamp01((0.9 - t) / 0.35)}>
                    <path
                      d={`M 1220 220 Q 520 880 ${(1220 - 1360 * slash2Reach).toFixed(
                        1
                      )} ${(220 + 1480 * slash2Reach).toFixed(1)} Q 580 1000 1220 220 Z`}
                      fill={DEADPOOL_RED}
                      opacity="0.55"
                    />
                    <line
                      x1="1220"
                      y1="220"
                      x2={(1220 - 1360 * slash2Reach).toFixed(1)}
                      y2={(220 + 1480 * slash2Reach).toFixed(1)}
                      stroke={KATANA_STEEL}
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Steel Clash Star Spark at Center Cross Point */}
                {t > 0.25 && t < 0.72 && (
                  <g
                    transform={`translate(540, 960) rotate(${(t * 90).toFixed(
                      1
                    )}) scale(${(0.8 + bell * 0.6).toFixed(2)})`}
                    opacity={bell}
                  >
                    <polygon
                      points="-190,0 0,-18 190,0 0,18"
                      fill={KATANA_STEEL}
                    />
                    <polygon
                      points="0,-190 -18,0 0,190 18,0"
                      fill={COMIC_YELLOW}
                    />
                  </g>
                )}
              </g>
            )}

            {/* MODE 3: BOLD FUNKY COMIC-BOOK PANEL GUTTERS */}
            {incType === 3 && (
              <g opacity={bell * 0.95}>
                {comicPanels.map((cp, k) =>
                  cp.p > 0.02 ? (
                    <g key={`panel-rim-${k}`}>
                      <path
                        d={cp.d}
                        fill="none"
                        stroke={TACTICAL_BLACK}
                        strokeWidth="18"
                      />
                      <path
                        d={cp.d}
                        fill="none"
                        stroke={k === 1 ? COMIC_YELLOW : DEADPOOL_RED}
                        strokeWidth="6"
                      />
                    </g>
                  ) : null
                )}
              </g>
            )}
          </svg>
        </AbsoluteFill>
      )}

      {/* Brief Crisp Gunshot / Katana Impact Flash */}
      {!isFirst &&
        ((incType === 0 && frame < 5) || (incType === 2 && frame >= 2 && frame < 6)) && (
          <AbsoluteFill
            style={{
              background: incType === 0 ? COMIC_YELLOW : KATANA_STEEL,
              mixBlendMode: "overlay",
              opacity: 0.36 * (1 - (frame % 5) / 5),
              pointerEvents: "none",
            }}
          />
        )}
    </AbsoluteFill>
  );
};

export const DeadpoolMercChaos: React.FC<EditProps> = (props) => (
  <EditVideo
    {...props}
    bg={TACTICAL_BLACK}
    overlap={OVERLAP_FRAMES}
    Scene={Scene}
  />
);