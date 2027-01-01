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

const RIO_MIDNIGHT = "#030705";
const SELECAO_GOLD = "#FFD600";
const SAMBA_EMERALD = "#00FF7B";
const BRAZIL_COBALT = "#0070FF";
const STREET_MAGENTA = "#FF1F71";
const PURE_FLASH = "#FFFFFF";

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
  const duration = Math.max(3, seg.duration);
  const accent = brand.color || SELECAO_GOLD;
  const brandName = brand.name || "JOGA BONITO";

  const pulse = beatPulseAt(g, beatFrames, 1);
  const rawDrop = beatPulseAt(g, beatFrames, 2.3);
  const kickDrop = Math.pow(rawDrop, 1.38);
  const flashPeak = Math.pow(beatPulseAt(g, beatFrames, 3.8), 1.55);
  const sambaEcho = beatPulseAt(Math.max(0, g - 3), beatFrames, 1.9);

  let framesSinceBeat = 999;
  for (let i = 0; i < beatFrames.length; i++) {
    const diff = g - beatFrames[i];
    if (diff >= 0 && diff < framesSinceBeat) {
      framesSinceBeat = diff;
    }
  }

  const u = Math.min(1, Math.max(0, frame / duration));
  const sambaFlow =
    u < 0.22
      ? interpolate(u, [0, 0.22], [0, 0.42], CLAMP)
      : u < 0.78
        ? interpolate(u, [0.22, 0.78], [0.42, 0.6], CLAMP)
        : interpolate(u, [0.78, 1], [0.6, 1], CLAMP);

  const enterLen = Math.min(9, Math.max(2, Math.floor(duration * 0.34)));
  const exitLen = Math.min(7, Math.max(2, Math.floor(duration * 0.24)));
  const exitStart = Math.min(duration - 1, Math.max(1, duration - exitLen));

  const whipSpring = spring({
    frame,
    fps,
    config: { damping: 12.2, stiffness: 235, mass: 0.48 },
  });

  const enterProg =
    index === 0 ? 1 : interpolate(frame, [0, enterLen], [0, 1], CLAMP);
  const exitProg = interpolate(frame, [exitStart, duration], [0, 1], CLAMP);

  const enterEase = 1 - Math.pow(1 - enterProg, 2.6);
  const exitEase = Math.pow(exitProg, 2.35);
  const enterRem = index === 0 ? 0 : 1 - enterEase;
  const springRem = index === 0 ? 0 : 1 - whipSpring;
  const swingEnergy = Math.min(1, enterRem + exitEase);

  const swingMode = index % 4;
  const isRainbowFlick = swingMode === 0;
  const isElasticoSnap = swingMode === 1;
  const isChilenaFlip = swingMode === 2;
  const isRabonaSweep = swingMode === 3;

  const dir = Math.floor(index / 2) % 2 === 0 ? 1 : -1;

  const baseScale = interpolate(sambaFlow, [0, 1], [1.22, 1.34], CLAMP);
  const swingZoom = isChilenaFlip
    ? enterRem * 0.28 + exitEase * 0.24
    : isRabonaSweep
      ? enterRem * 0.36 + exitEase * 0.32
      : Math.max(0, springRem) * 0.3 + exitEase * 0.3;

  const beatZoom =
    kickDrop * 0.14 +
    sambaEcho * 0.05 +
    Math.sin(pulse * Math.PI * 2.4) * kickDrop * 0.045;
  const totalScale = Math.max(1.2, baseScale + swingZoom + beatZoom);

  let swingX = 0;
  let swingY = 0;
  let swingRot = 0;
  let swingSkewX = 0;
  let flipY = 0;
  let flipX = 0;

  if (isRainbowFlick) {
    swingX = (enterRem * 960 - exitEase * 980) * dir;
    swingY =
      -Math.sin(enterRem * Math.PI) * 440 -
      enterRem * 210 +
      Math.sin(exitEase * Math.PI) * 390 +
      exitEase * 190;
    swingRot = (enterRem * 24 - exitEase * 26) * dir;
    swingSkewX = (enterRem - exitEase) * 10 * dir;
  } else if (isElasticoSnap) {
    const feintWave =
      index > 0 && enterProg < 0.34
        ? Math.sin((enterProg / 0.34) * Math.PI) * -210 * dir
        : 0;
    swingX = (springRem * 1020 - exitEase * 1040) * dir + feintWave;
    swingY = (springRem * -140 + exitEase * 160) * dir;
    swingRot = (springRem * 16 - exitEase * 18) * dir;
    swingSkewX = (springRem - exitEase) * 18 * dir;
  } else if (isChilenaFlip) {
    swingX = (enterRem * 360 - exitEase * 380) * dir;
    swingY =
      -Math.sin(enterRem * Math.PI) * 260 + Math.sin(exitEase * Math.PI) * 260;
    flipY = (enterRem * 88 - exitEase * 84) * dir;
    flipX = (enterRem * -22 + exitEase * 20) * dir;
    swingRot = (enterRem * -20 + exitEase * 22) * dir;
  } else if (isRabonaSweep) {
    const enterAng = enterRem * 1.15 * dir;
    const exitAng = -exitEase * 1.15 * dir;
    const rad = 980;
    swingX = Math.sin(enterAng) * rad + Math.sin(exitAng) * rad;
    swingY =
      (1 - Math.cos(enterAng)) * rad * 0.72 -
      (1 - Math.cos(exitAng)) * rad * 0.65;
    swingRot = (enterRem * 32 - exitEase * 34) * dir;
    swingSkewX = (enterRem - exitEase) * 12 * dir;
  }

  const thudAmp =
    kickDrop * 32 + flashPeak * 16 + sambaEcho * 12 + swingEnergy * 18;
  const shakeX =
    Math.sin(g * 2.4 + index) * thudAmp +
    (random(`njx-${Math.floor(g / 2)}`) - 0.5) * kickDrop * 22;
  const shakeY =
    Math.cos(g * 1.9 + index) * thudAmp +
    kickDrop * 10 +
    (random(`njy-${Math.floor(g / 2)}`) - 0.5) * kickDrop * 18;

  const camX = swingX + shakeX;
  const camY = swingY + shakeY;
  const camRot =
    swingRot + Math.sin(g * 0.14) * 1.4 + Math.sin(g * 2.1) * kickDrop * 3.2;
  const totalSkewX = swingSkewX + Math.sin(g * 3.1) * kickDrop * 3.8;

  const isStreetPop = flashPeak > 0.76 && g % 2 === 0;
  const ccContrast = isStreetPop ? 1.72 : 1.42 + kickDrop * 0.28;
  const ccSat = isStreetPop ? 1.55 : 1.24 + pulse * 0.34;
  const ccBright =
    (isStreetPop ? 1.08 : 0.96) + flashPeak * 0.24 + swingEnergy * 0.16;
  const jogaGrade = `contrast(${ccContrast}) saturate(${ccSat}) brightness(${ccBright})`;

  const phantomPower = Math.min(
    1,
    swingEnergy * 0.98 + kickDrop * 0.88 + sambaEcho * 0.42,
  );
  const trailDx =
    (isRainbowFlick || isElasticoSnap || isRabonaSweep
      ? (enterRem - exitEase) * 85 * dir
      : 0) +
    (kickDrop * 34 + sambaEcho * 16) * dir;
  const trailDy =
    (isRainbowFlick || isRabonaSweep ? (enterRem - exitEase) * -42 : 0) +
    kickDrop * 12;

  const transProg =
    frame < enterLen + 3 && index > 0
      ? interpolate(frame, [0, enterLen + 3], [0, 1], CLAMP)
      : frame >= exitStart
        ? exitProg
        : 0;

  const showKickArc = transProg > 0.01 || kickDrop > 0.34;
  const arcP = transProg > 0 ? transProg : kickDrop;
  const arcOpacity = interpolate(
    arcP,
    [0, 0.12, 0.8, 1],
    [0, 0.98, 0.88, 0],
    CLAMP,
  );

  const kickArcPaths = (() => {
    if (isRainbowFlick) {
      return {
        primary:
          dir > 0
            ? "M -140 1560 Q 480 280 1220 960"
            : "M 1220 1560 Q 600 280 -140 960",
        secondary:
          dir > 0
            ? "M -120 1640 Q 520 390 1220 1070"
            : "M 1200 1640 Q 560 390 -140 1070",
      };
    }
    if (isElasticoSnap) {
      return {
        primary:
          dir > 0
            ? "M -140 1120 C 260 660, 740 1320, 1220 760"
            : "M 1220 1120 C 820 660, 340 1320, -140 760",
        secondary:
          dir > 0
            ? "M -140 1240 C 310 780, 790 1440, 1220 880"
            : "M 1220 1240 C 770 780, 290 1440, -140 880",
      };
    }
    if (isChilenaFlip) {
      return {
        primary:
          dir > 0
            ? "M -120 1820 Q 760 980 1180 120"
            : "M 1200 1820 Q 320 980 -100 120",
        secondary:
          dir > 0
            ? "M -140 1660 Q 640 860 1160 280"
            : "M 1220 1660 Q 440 860 -80 280",
      };
    }
    return {
      primary:
        dir > 0
          ? "M -140 780 Q 540 1740 1220 680"
          : "M 1220 780 Q 540 1740 -140 680",
      secondary:
        dir > 0
          ? "M -140 660 Q 540 1600 1220 560"
          : "M 1220 660 Q 540 1600 -140 560",
    };
  })();

  const shockSpan = 15;
  const shockRaw =
    framesSinceBeat <= shockSpan ? framesSinceBeat / shockSpan : 1;
  const shockEase = 1 - Math.pow(1 - shockRaw, 2.5);
  const shockRadius = interpolate(shockEase, [0, 1], [190, 820], CLAMP);
  const shockOpacity =
    framesSinceBeat <= shockSpan
      ? interpolate(shockRaw, [0, 0.12, 0.65, 1], [0, 0.88, 0.36, 0], CLAMP)
      : 0;

  const speedLineIntensity = Math.min(1, swingEnergy * 0.95 + kickDrop * 0.85);
  const speedLines =
    speedLineIntensity > 0.16
      ? Array.from({ length: 18 }, (_, i) => {
          const angle = (i / 18) * Math.PI * 2 + index * 0.31;
          const innerR = 460 + (i % 3) * 65 - speedLineIntensity * 85;
          const outerR = 1120;
          const x1 = 540 + Math.cos(angle) * innerR;
          const y1 = 960 + Math.sin(angle) * innerR * 1.25;
          const x2 = 540 + Math.cos(angle) * outerR;
          const y2 = 960 + Math.sin(angle) * outerR * 1.25;
          const col =
            i % 3 === 0
              ? SELECAO_GOLD
              : i % 3 === 1
                ? SAMBA_EMERALD
                : BRAZIL_COBALT;
          return { x1, y1, x2, y2, col, w: 2.5 + (i % 3) * 2 };
        })
      : [];

  const swingGustX = (enterRem - exitEase) * 180 * dir;
  const particles = Array.from({ length: 22 }, (_, i) => {
    const seed = i * 97 + index * 43;
    const slot = i % 8;
    const speed = 10 + (i % 5) * 4.5 + kickDrop * 12 + swingEnergy * 24;
    const sway = Math.sin(g * 0.055 + i * 1.7);

    let x = 0;
    let y = 0;
    let isCenter = false;

    if (slot <= 2) {
      x = 12 + random(`np-lx-${seed}`) * 190 + sway * 30 + swingGustX * 0.55;
      y = 2020 - ((g * speed + random(`np-ly-${seed}`) * 2040) % 2120);
    } else if (slot <= 5) {
      x = 875 + random(`np-rx-${seed}`) * 190 + sway * 30 + swingGustX * 0.55;
      y = 2020 - ((g * speed + random(`np-ry-${seed}`) * 2040) % 2120);
    } else if (slot === 6) {
      x = 140 + random(`np-bx-${seed}`) * 800 + sway * 42 + swingGustX * 0.65;
      y = 1650 + random(`np-by-${seed}`) * 260 - ((g * 4) % 240);
    } else {
      isCenter = true;
      x = 300 + random(`np-cx-${seed}`) * 480 + sway * 36 + swingGustX * 0.7;
      y = 2000 - ((g * speed + random(`np-cy-${seed}`) * 2040) % 2120);
    }

    const size = isCenter
      ? 4.5 + (i % 2) * 2.5
      : 6 + (i % 4) * 3.5 + kickDrop * 4.5;
    const rot = g * (3.2 + (i % 4) * 2.2) * (i % 2 === 0 ? 1 : -1);
    const col =
      i % 4 === 0
        ? SELECAO_GOLD
        : i % 4 === 1
          ? SAMBA_EMERALD
          : i % 4 === 2
            ? BRAZIL_COBALT
            : PURE_FLASH;
    const op = isCenter ? 0.28 + kickDrop * 0.22 : 0.64 + kickDrop * 0.36;

    return { x, y, size, rot, col, op, isShard: i % 2 === 0 };
  });

  const flareOpacity = Math.min(0.88, flashPeak * 0.78 + swingEnergy * 0.62);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: RIO_MIDNIGHT,
        overflow: "hidden",
        perspective: 1200,
      }}
    >
      <AbsoluteFill
        style={{
          transform: `scale(${Math.max(1.38, totalScale * 1.22)}) rotate(${
            -camRot * 0.38
          }deg)`,
          opacity: 0.44,
        }}
      >
        <Img
          src={src}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: "contrast(1.65) saturate(1.1) brightness(0.38)",
          }}
        />
      </AbsoluteFill>

      {phantomPower > 0.14 && (
        <>
          <AbsoluteFill
            style={{
              transformOrigin: "center center",
              transform: `translate3d(${camX - trailDx * 1.45}px, ${
                camY - trailDy * 1.45
              }px, 0) rotateX(${flipX * 0.88}deg) rotateY(${
                flipY * 0.88
              }deg) rotateZ(${camRot * 0.85}deg) skewX(${
                totalSkewX * 0.9
              }deg) scale(${totalScale * 1.04})`,
              mixBlendMode: "screen",
              opacity: phantomPower * 0.42,
              pointerEvents: "none",
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter:
                  "sepia(1) hue-rotate(92deg) saturate(6.2) contrast(1.55)",
              }}
            />
          </AbsoluteFill>

          <AbsoluteFill
            style={{
              transformOrigin: "center center",
              transform: `translate3d(${camX + trailDx * 1.1}px, ${
                camY + trailDy * 1.1
              }px, 0) rotateX(${flipX * 0.92}deg) rotateY(${
                flipY * 0.92
              }deg) rotateZ(${camRot * 0.9}deg) skewX(${
                totalSkewX * 0.9
              }deg) scale(${totalScale * 1.07})`,
              mixBlendMode: "screen",
              opacity: phantomPower * 0.34,
              pointerEvents: "none",
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter:
                  "sepia(1) hue-rotate(182deg) saturate(6.0) contrast(1.55)",
              }}
            />
          </AbsoluteFill>
        </>
      )}

      <AbsoluteFill
        style={{
          transformOrigin: "center center",
          transform: `translate3d(${camX}px, ${camY}px, 0) rotateX(${flipX}deg) rotateY(${flipY}deg) rotateZ(${camRot}deg) skewX(${totalSkewX}deg) scale(${totalScale})`,
        }}
      >
        <Img
          src={src}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            filter: jogaGrade,
          }}
        />

        <AbsoluteFill
          style={{
            mixBlendMode: "overlay",
            opacity: isStreetPop ? 0.56 : 0.4 + kickDrop * 0.22,
          }}
        >
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "grayscale(1) contrast(2.35) brightness(0.94)",
            }}
          />
        </AbsoluteFill>

        {phantomPower > 0.1 && (
          <AbsoluteFill
            style={{
              mixBlendMode: "screen",
              opacity: phantomPower * 0.36,
              transform: `translate3d(${-trailDx * 0.42}px, ${
                trailDy * 0.3
              }px, 0) scale(${1 + phantomPower * 0.045})`,
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter:
                  "sepia(1) hue-rotate(-6deg) saturate(5.8) contrast(1.5)",
              }}
            />
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      <AbsoluteFill
        style={{
          backgroundImage:
            "radial-gradient(rgba(255, 214, 0, 0.22) 1.5px, transparent 1.5px)",
          backgroundSize: "14px 14px",
          maskImage:
            "radial-gradient(ellipse at 50% 48%, transparent 46%, black 92%)",
          WebkitMaskImage:
            "radial-gradient(ellipse at 50% 48%, transparent 46%, black 92%)",
          mixBlendMode: "screen",
          opacity: 0.32 + kickDrop * 0.48,
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          background:
            index % 2 === 0
              ? `linear-gradient(145deg, ${SELECAO_GOLD}44 0%, transparent 40%, transparent 62%, ${SAMBA_EMERALD}42 100%)`
              : `linear-gradient(145deg, ${BRAZIL_COBALT}48 0%, transparent 40%, transparent 62%, ${SELECAO_GOLD}44 100%)`,
          mixBlendMode: "screen",
          opacity: 0.48 + pulse * 0.38,
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at 50% 47%, transparent 38%, rgba(3,7,5,0.52) 76%, rgba(1,4,2,0.94) 100%)",
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          pointerEvents: "none",
          mixBlendMode: "screen",
        }}
      >
        <svg width="1080" height="1920" viewBox="0 0 1080 1920">
          {speedLines.length > 0 && (
            <g opacity={speedLineIntensity * 0.65}>
              {speedLines.map((ln, i) => (
                <line
                  key={`spd-ln-${i}`}
                  x1={ln.x1.toFixed(1)}
                  y1={ln.y1.toFixed(1)}
                  x2={ln.x2.toFixed(1)}
                  y2={ln.y2.toFixed(1)}
                  stroke={ln.col}
                  strokeWidth={ln.w}
                  strokeLinecap="round"
                />
              ))}
            </g>
          )}

          {shockOpacity > 0.01 && (
            <g transform="translate(540, 960)" opacity={shockOpacity}>
              <circle
                cx="0"
                cy="0"
                r={shockRadius * 1.04}
                fill="none"
                stroke={BRAZIL_COBALT}
                strokeWidth={22 * (1 - shockEase * 0.6)}
                opacity="0.34"
              />
              <circle
                cx="0"
                cy="0"
                r={shockRadius}
                fill="none"
                stroke={index % 2 === 0 ? SELECAO_GOLD : SAMBA_EMERALD}
                strokeWidth={8 * (1 - shockEase * 0.5)}
                opacity="0.88"
              />
              <circle
                cx="0"
                cy="0"
                r={shockRadius * 0.94}
                fill="none"
                stroke={PURE_FLASH}
                strokeWidth={3}
                strokeDasharray="175 95"
                strokeDashoffset={-g * 12 * dir}
              />
            </g>
          )}

          {showKickArc && arcOpacity > 0.01 && (
            <g opacity={arcOpacity}>
              <path
                d={kickArcPaths.primary}
                fill="none"
                stroke={BRAZIL_COBALT}
                strokeWidth={54 + kickDrop * 24}
                strokeDasharray="760 1800"
                strokeDashoffset={1800 - arcP * 2520}
                strokeLinecap="round"
                opacity="0.45"
              />
              <path
                d={kickArcPaths.primary}
                fill="none"
                stroke={SELECAO_GOLD}
                strokeWidth={20 + kickDrop * 12}
                strokeDasharray="680 1800"
                strokeDashoffset={1800 - arcP * 2520}
                strokeLinecap="round"
                opacity="0.95"
              />
              <path
                d={kickArcPaths.primary}
                fill="none"
                stroke={PURE_FLASH}
                strokeWidth={6 + kickDrop * 4}
                strokeDasharray="540 1800"
                strokeDashoffset={1800 - arcP * 2520}
                strokeLinecap="round"
              />
              <path
                d={kickArcPaths.secondary}
                fill="none"
                stroke={SAMBA_EMERALD}
                strokeWidth={14 + kickDrop * 10}
                strokeDasharray="560 1800"
                strokeDashoffset={1860 - arcP * 2440}
                strokeLinecap="round"
                opacity="0.82"
              />
              <path
                d={kickArcPaths.secondary}
                fill="none"
                stroke={STREET_MAGENTA}
                strokeWidth={4}
                strokeDasharray="320 1800"
                strokeDashoffset={1740 - arcP * 2520}
                strokeLinecap="round"
                opacity="0.65"
              />
            </g>
          )}
        </svg>
      </AbsoluteFill>

      <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
        {particles.map((pt, i) => (
          <div
            key={`nj-pt-${i}`}
            style={{
              position: "absolute",
              left: pt.x,
              top: pt.y,
              width: pt.size,
              height: pt.isShard ? pt.size * 2.4 : pt.size * 1.4,
              backgroundColor: pt.col,
              clipPath: pt.isShard
                ? "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)"
                : "polygon(20% 0%, 100% 30%, 80% 100%, 0% 70%)",
              transform: `translate(-50%, -50%) rotate(${pt.rot}deg)`,
              opacity: pt.op,
            }}
          />
        ))}
      </AbsoluteFill>

      {flareOpacity > 0.04 && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            pointerEvents: "none",
            mixBlendMode: "screen",
            opacity: flareOpacity,
          }}
        >
          <div
            style={{
              width: "120%",
              height: 5 + kickDrop * 14,
              background: `linear-gradient(90deg, transparent 0%, ${SAMBA_EMERALD}77 20%, ${SELECAO_GOLD} 44%, ${PURE_FLASH} 50%, ${SELECAO_GOLD} 56%, ${BRAZIL_COBALT}77 80%, transparent 100%)`,
              transform: `rotate(${
                isChilenaFlip ? -18 * dir : isRainbowFlick ? 8 * dir : 0
              }deg) scaleX(${0.82 + kickDrop * 0.28})`,
            }}
          />
        </AbsoluteFill>
      )}

      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 48%, ${PURE_FLASH} 0%, ${
            index % 2 === 0 ? SELECAO_GOLD : SAMBA_EMERALD
          }99 34%, transparent 72%)`,
          mixBlendMode: "overlay",
          opacity: swingEnergy * 0.52 + flashPeak * 0.36,
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          border: `3.5px solid ${
            index % 2 === 0 ? SELECAO_GOLD : SAMBA_EMERALD
          }`,
          opacity: 0.42 + kickDrop * 0.54,
          mixBlendMode: "screen",
          pointerEvents: "none",
        }}
      />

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
            backgroundColor: "rgba(3, 7, 5, 0.9)",
            borderLeft: `5px solid ${SELECAO_GOLD}`,
            borderRight: `2px solid ${SAMBA_EMERALD}`,
            transform: `translateX(${enterRem * -28}px) scale(${
              1 + kickDrop * 0.045
            })`,
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24">
            <polygon
              points="12,2 22,12 12,22 2,12"
              fill={SELECAO_GOLD}
              stroke={SAMBA_EMERALD}
              strokeWidth="1.6"
            />
            <circle cx="12" cy="12" r="4.2" fill={BRAZIL_COBALT} />
          </svg>
          <span
            style={{
              fontFamily: cleanSansFont,
              color: PURE_FLASH,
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
  );
};

export const NeymarJogaBonitoKick: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg="#030705" overlap={0} Scene={Scene} />
);
