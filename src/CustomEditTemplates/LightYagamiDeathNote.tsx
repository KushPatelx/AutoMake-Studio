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
import { loadFont as loadGothic } from "@remotion/google-fonts/UnifrakturMaguntia";
import { loadFont as loadSerif } from "@remotion/google-fonts/Cinzel";
import { loadFont as loadSans } from "@remotion/google-fonts/Montserrat";

const { fontFamily: gothicBase } = loadGothic("normal", {
  weights: ["400"],
  subsets: ["latin"],
});

const { fontFamily: serifFont } = loadSerif("normal", {
  weights: ["600", "700", "900"],
  subsets: ["latin"],
});

const { fontFamily: cleanSansFont } = loadSans("normal", {
  weights: ["700", "800"],
  subsets: ["latin"],
});

const gothicFont = `${gothicBase}, "Yu Mincho", "Hiragino Mincho ProN", "MS PMincho", Georgia, serif`;

const NOTEBOOK_BLACK = "#050304";
const WET_INK_BLACK = "#040203";
const SHINIGAMI_CRIMSON = "#D90429";
const BLOOD_DARK = "#5C0615";
const PARCHMENT_BONE = "#EAE0D0";
const SHINIGAMI_GOLD = "#E8A638";
const FEATHER_INK = "#0B080A";
const ASH_SILVER = "#B8B0A6";

const VICTIM_NAMES = [
  "Raye Penber",
  "南空ナオミ",
  "Lind L. Tailor",
  "火口卿介",
  "L Lawliet",
  "レイ・ペンバー",
  "Naomi Misora",
  "高田清美",
  "Kurou Otoharada",
  "エル・ローライト",
  "Kyosuke Higuchi",
  "リンド・L・テイラー",
  "Kiyomi Takada",
  "渋井丸拓男",
];

const Scene: React.FC<EditSceneProps> = ({
  src,
  seg,
  index,
  total,
  totalFrames,
  bpm,
  beatFrames,
  brand,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const g = seg.start + frame;
  const duration = Math.max(3, seg.duration);

  const accent = brand.color || SHINIGAMI_CRIMSON;
  const brandName = brand.name || "KIRA // DEATH NOTE";

  // ================================================
  // 01. HEAVY BEAT-LOCKED SYNC (OMINOUS & DELIBERATE)
  // ================================================
  const pulse = beatPulseAt(g, beatFrames, 1);
  const rawDrop = beatPulseAt(g, beatFrames, 2.3);
  const beatDrop = Math.pow(rawDrop, 1.45);
  const crimsonPeak = Math.pow(beatPulseAt(g, beatFrames, 3.8), 1.6);
  const inkAfterglow = beatPulseAt(Math.max(0, g - 3), beatFrames, 1.9);

  // ================================================
  // 02. LOWER-FREQUENCY 4-CUT CYCLE (NAMES <-> CLEAN <-> INK <-> CLEAN)
  // ================================================
  const u = Math.min(1, Math.max(0, frame / duration));
  const ominousDrift =
    u < 0.24
      ? interpolate(u, [0, 0.24], [0, 0.38], CLAMP)
      : u < 0.76
        ? interpolate(u, [0.24, 0.76], [0.38, 0.66], CLAMP)
        : interpolate(u, [0.76, 1], [0.66, 1], CLAMP);

  const enterLen = Math.min(8, Math.max(2, Math.floor(duration * 0.3)));
  const exitLen = Math.min(6, Math.max(2, Math.floor(duration * 0.2)));
  const exitStart = Math.min(duration - 1, Math.max(1, duration - exitLen));

  // Dedicated readable duration for the center-out Liquid Ink Spread
  const inkLen = Math.min(13, Math.max(4, Math.floor(duration * 0.45)));

  const pageSpring = spring({
    frame,
    fps,
    config: { damping: 14.5, stiffness: 205, mass: 0.58 },
  });

  const enterProg =
    index === 0 ? 1 : interpolate(frame, [0, enterLen], [0, 1], CLAMP);
  const exitProg = interpolate(frame, [exitStart, duration], [0, 1], CLAMP);
  const inkProg =
    index === 0 ? 1 : interpolate(frame, [0, inkLen], [0, 1], CLAMP);

  const enterEase = 1 - Math.pow(1 - enterProg, 2.5);
  const exitEase = Math.pow(exitProg, 2.25);
  const enterRem = index === 0 ? 0 : 1 - enterEase;
  const cutSurge = Math.min(1, enterRem + exitEase);

  // Reduced-Frequency 4-Cut Cadence:
  // index % 4 === 1 (Cuts 2, 6, 10...): Top/Diagonal Slide + Victim Names & Pre-Cut Strikethrough
  // index % 4 === 2 (Cuts 3, 7, 11...): Clean Book Page Flip (Left) — zero names, zero ink
  // index % 4 === 3 (Cuts 4, 8, 12...): Center-Out Liquid Ink Blob Spread — zero names
  // index % 4 === 0 (Cuts 5, 9, 13...): Clean Book Page Flip (Right) — zero names, zero ink
  const isVictimCut = index % 4 === 1;
  const isPageFlipLeft = index % 4 === 2;
  const isInkSpread = index % 4 === 3;
  const isPageFlipRight = index > 0 && index % 4 === 0;
  const isPageFlip = isPageFlipLeft || isPageFlipRight;

  const isTopSlide = isVictimCut && Math.floor(index / 4) % 2 === 0;
  const isDiagonalSlide = isVictimCut && Math.floor(index / 4) % 2 === 1;

  const dir = index % 4 < 2 ? 1 : -1;

  // ================================================
  // 03. BOOK PAGE FLIP RIG + TOP/DIAGONAL SLIDE + CAMERA
  // ================================================
  const pageOrigin = isPageFlipLeft
    ? "0% 50%"
    : isPageFlipRight
      ? "100% 50%"
      : "50% 50%";

  const pageAngleY = isPageFlipLeft
    ? -enterRem * 88
    : isPageFlipRight
      ? enterRem * 88
      : 0;

  const pageCurlZ = isPageFlip
    ? (isPageFlipLeft ? -1 : 1) * (enterRem * 3.5)
    : 0;

  const diagDir = Math.floor(index / 8) % 2 === 0 ? 1 : -1;
  const slideX = isDiagonalSlide ? enterRem * 1040 * diagDir : 0;
  const slideY = isTopSlide
    ? -enterRem * 1940
    : isDiagonalSlide
      ? -enterRem * 1120
      : 0;

  const pageShadowStrength = isPageFlip
    ? Math.min(0.82, Math.abs(pageAngleY) / 92)
    : 0;

  const baseScale = interpolate(ominousDrift, [0, 1], [1.18, 1.27], CLAMP);
  const transitionZoom =
    isPageFlip || isInkSpread
      ? exitEase * 0.08
      : (1 - pageSpring) * 0.14 + exitEase * 0.08;
  const beatZoom = beatDrop * 0.11 + inkAfterglow * 0.035;
  const totalScale = Math.max(1.16, baseScale + transitionZoom + beatZoom);

  const thudAmp = beatDrop * 24 + crimsonPeak * 12 + cutSurge * 9;
  const shakeX =
    Math.sin(g * 1.6 + index) * thudAmp +
    (random(`lyx-${Math.floor(g / 2)}`) - 0.5) * beatDrop * 14;
  const shakeY =
    Math.cos(g * 1.25 + index) * thudAmp +
    beatDrop * 9 +
    (random(`lyy-${Math.floor(g / 2)}`) - 0.5) * beatDrop * 12;

  const camRot =
    (isDiagonalSlide ? enterRem * 6 * diagDir : enterRem * 2.5 * dir) +
    Math.sin(g * 0.08) * 1.1 +
    Math.sin(g * 1.4) * beatDrop * 2.5;

  // ================================================
  // 04. CENTER-OUT LIQUID INK BLOB TRANSITION (EVERY 4TH CUT)
  // ================================================
  const inkActive = isInkSpread && index > 0 && inkProg < 0.995;

  const buildInkSpreadData = () => {
    if (!inkActive) {
      return {
        clipPath: undefined as string | undefined,
        rimPath: "",
        innerBleedPath: "",
        rimOpacity: 0,
        splatters: [] as Array<{ x: number; y: number; r: number; op: number }>,
      };
    }

    const spread = Math.pow(inkProg, 1.38);
    const seed = index * 17.7;
    const cx = 540;
    const cy = 960;
    const baseR = interpolate(spread, [0, 1], [35, 1520], CLAMP);

    const steps = 48;
    const polyPts: string[] = [];
    const rimPts: string[] = [];
    const bleedPts: string[] = [];

    for (let k = 0; k < steps; k++) {
      const theta = (k / steps) * Math.PI * 2;
      const creep = inkProg * 1.6;
      const lobe =
        1 +
        0.24 * Math.sin(theta * 3 + seed + creep) +
        0.18 * Math.cos(theta * 5 - seed * 1.4 - creep * 0.8) +
        0.13 * Math.sin(theta * 8 + seed * 2.1 + creep * 1.2) +
        0.07 * Math.cos(theta * 13 + seed * 0.9);

      const r = baseR * lobe;
      const px = cx + Math.cos(theta) * r;
      const py = cy + Math.sin(theta) * r;

      const rInner = Math.max(10, r * 0.94);
      const bx = cx + Math.cos(theta) * rInner;
      const by = cy + Math.sin(theta) * rInner;

      polyPts.push(`${(px / 10.8).toFixed(2)}% ${(py / 19.2).toFixed(2)}%`);
      rimPts.push(`${k === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
      bleedPts.push(`${k === 0 ? "M" : "L"} ${bx.toFixed(1)} ${by.toFixed(1)}`);
    }

    const splatters = Array.from({ length: 16 }, (_, sIdx) => {
      const ang =
        (sIdx / 16) * Math.PI * 2 + random(`isp-a-${index}-${sIdx}`) * 0.35;
      const reach = baseR * (1.14 + (sIdx % 3) * 0.16);
      return {
        x: cx + Math.cos(ang) * reach,
        y: cy + Math.sin(ang) * reach,
        r: (14 + (sIdx % 4) * 11) * (1 - inkProg * 0.3),
        op: interpolate(inkProg, [0, 0.1, 0.82, 1], [0, 0.98, 0.88, 0], CLAMP),
      };
    });

    return {
      clipPath: `polygon(${polyPts.join(", ")})`,
      rimPath: `${rimPts.join(" ")} Z`,
      innerBleedPath: `${bleedPts.join(" ")} Z`,
      rimOpacity: interpolate(
        inkProg,
        [0, 0.06, 0.84, 1],
        [0, 1, 0.95, 0],
        CLAMP,
      ),
      splatters,
    };
  };

  const inkSpread = buildInkSpreadData();

  // ================================================
  // 05. DEATH NOTE NOIR-CRIMSON CC & KIRA FLASH
  // ================================================
  const isKiraFlash = crimsonPeak > 0.72 && g % 2 === 0;
  const ccContrast = isKiraFlash ? 1.82 : 1.44 + beatDrop * 0.26;
  const ccSat = isKiraFlash ? 0.45 : 0.86 + pulse * 0.24;
  const ccBright =
    (isKiraFlash ? 1.04 : 0.92) + crimsonPeak * 0.22 + cutSurge * 0.12;
  const deathNoteGrade = `contrast(${ccContrast}) saturate(${ccSat}) brightness(${ccBright})`;

  const echoPower = Math.min(1, beatDrop * 0.88 + cutSurge * 0.65);
  const echoShift = beatDrop * 26 + cutSurge * 28;

  // ================================================
  // 06. VICTIM NAMES + PRE-CUT ALL-STRIKETHROUGH (EVERY 4TH CUT)
  // ================================================
  const floatingVictims = isVictimCut
    ? VICTIM_NAMES.map((name, i) => {
        const seed = i * 113 + index * 37;
        const isJapanese = i % 2 === 1;
        const lane = i % 6;

        let baseX = 95;
        if (lane === 0) baseX = 48 + random(`vn-x-${seed}`) * 155;
        else if (lane === 1) baseX = 700 + random(`vn-x-${seed}`) * 180;
        else if (lane === 2) baseX = 72 + random(`vn-x-${seed}`) * 210;
        else if (lane === 3) baseX = 625 + random(`vn-x-${seed}`) * 245;
        else if (lane === 4) baseX = 180 + random(`vn-x-${seed}`) * 260;
        else baseX = 520 + random(`vn-x-${seed}`) * 235;

        const baseY =
          175 + ((i * 124 + Math.floor(random(`vn-y-${seed}`) * 140)) % 1560);
        const driftY = Math.sin(g * 0.035 + i * 1.4) * 18 - (u - 0.5) * 42;
        const x = baseX + Math.sin(g * 0.025 + i * 1.9) * 22;
        const y = baseY + driftY;

        const inCenterZone = baseX > 250 && baseX < 680 && y > 540 && y < 1320;
        const tilt = (random(`vn-r-${seed}`) - 0.5) * 14;
        const fontSize = isJapanese ? 25 + (i % 3) * 6 : 33 + (i % 3) * 8;

        const appearStart = 0.36 + (i % 6) * 0.03;
        const appearEnd = appearStart + 0.14;
        const appearProg = interpolate(
          u,
          [appearStart, appearEnd],
          [0, 1],
          CLAMP,
        );

        const strikeStart = 0.7 + (i % 5) * 0.024;
        const strikeEnd = strikeStart + 0.11;
        const strikeProg = interpolate(
          u,
          [strikeStart, strikeEnd],
          [0, 1],
          CLAMP,
        );

        const maxOp = inCenterZone ? 0.34 : 0.88;
        const op = appearProg * maxOp;

        return {
          name,
          x,
          y,
          tilt,
          fontSize,
          appearProg,
          strikeProg,
          op,
        };
      })
    : [];

  // ================================================
  // 07. SHINIGAMI FACTORS: RYUK FEATHERS + LIFESPAN DIGITS + INK PARTICLES
  // ================================================
  const shinigamiFeathers = Array.from({ length: 14 }, (_, i) => {
    const seed = i * 127 + index * 61;
    const isLeft = i % 2 === 0;
    const fallSpeed = 5.0 + (i % 5) * 2.2 + beatDrop * 4.5 + cutSurge * 9;
    const travelY = (g * fallSpeed + random(`sf-y-${seed}`) * 2080) % 2180;
    const sway = Math.sin(g * (0.032 + (i % 3) * 0.01) + i * 2.1) * 65;
    const baseX = isLeft
      ? 15 + random(`sf-x-${seed}`) * 235
      : 825 + random(`sf-x-${seed}`) * 235;
    const x = baseX + sway;
    const y = -110 + travelY;
    const rot = Math.sin(g * 0.045 + i * 1.7) * 42 + (isLeft ? 22 : -22);
    const scale = 0.55 + (i % 4) * 0.2;
    const op = 0.68 + (i % 3) * 0.1;

    return { x, y, rot, scale, op };
  });

  const inkParticles = Array.from({ length: 26 }, (_, i) => {
    const seed = i * 89 + index * 43;
    const isLeft = i % 2 === 0;
    const speed = 5.8 + (i % 5) * 2.6 + beatDrop * 6 + cutSurge * 12;
    const travel = (g * speed + random(`ip-y-${seed}`) * 2040) % 2120;
    const sway = Math.sin(g * 0.03 + i * 1.5) * 34;
    const x =
      (isLeft
        ? 10 + random(`ip-x-${seed}`) * 210
        : 860 + random(`ip-x-${seed}`) * 210) + sway;
    const y = 2000 - travel;
    const size = 4.5 + (i % 4) * 2.6 + beatDrop * 2.5;
    const rot = g * (1.8 + (i % 4) * 0.9) * (isLeft ? 1 : -1);
    const isCrimson = i % 3 !== 0;
    const col = isCrimson
      ? i % 2 === 0
        ? SHINIGAMI_CRIMSON
        : SHINIGAMI_GOLD
      : PARCHMENT_BONE;

    return { x, y, size, rot, col, isCrimson };
  });

  const lifespanSeed = Math.floor(g / 4) + index * 17;
  const lifespanNumber = `${Math.floor(
    10 + random(`ls1-${lifespanSeed}`) * 89,
  )}${Math.floor(10 + random(`ls2-${lifespanSeed}`) * 89)} ${Math.floor(
    10 + random(`ls3-${lifespanSeed}`) * 89,
  )}`;
  const shinigamiPower = Math.min(1, beatDrop * 0.92 + crimsonPeak * 0.65);

  const penSlashOpacity =
    isDiagonalSlide && index > 0
      ? interpolate(enterEase, [0, 0.15, 0.8, 1], [0, 0.96, 0.85, 0], CLAMP)
      : 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: NOTEBOOK_BLACK,
        overflow: "hidden",
        perspective: 1450,
      }}
    >
      {/* ============================================
          LAYER 01: RULED DEATH NOTE NOTEBOOK PAGE (VISIBLE UNDER INK SPREAD & PAGE FLIPS)
      ============================================ */}
      <AbsoluteFill
        style={{
          backgroundColor: inkActive ? "#1D1617" : "#0A0708",
          backgroundImage: `
            repeating-linear-gradient(
              0deg,
              transparent 0px,
              transparent 54px,
              rgba(234, 224, 208, ${inkActive ? "0.2" : "0.09"}) 54px,
              rgba(234, 224, 208, ${inkActive ? "0.2" : "0.09"}) 56px
            ),
            linear-gradient(
              90deg,
              transparent 0%,
              transparent 11.5%,
              rgba(217, 4, 41, ${inkActive ? "0.48" : "0.24"}) 11.5%,
              rgba(217, 4, 41, ${inkActive ? "0.48" : "0.24"}) 12.1%,
              transparent 12.1%
            )
          `,
        }}
      >
        {!inkActive && (
          <AbsoluteFill
            style={{
              transform: `scale(${totalScale * 1.12})`,
              opacity: 0.24,
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "grayscale(1) contrast(1.85) brightness(0.32)",
              }}
            />
          </AbsoluteFill>
        )}
      </AbsoluteFill>

      {/* ============================================
          LAYER 02: HERO 9:16 PORTRAIT — INK SPREAD / PAGE FLIP / SLIDE WRAPPER
      ============================================ */}
      <AbsoluteFill
        style={{
          clipPath: inkSpread.clipPath,
          transformOrigin: pageOrigin,
          transform: `translate3d(${slideX}px, ${slideY}px, 0) rotateY(${pageAngleY}deg) rotateZ(${pageCurlZ}deg)`,
          backfaceVisibility: "hidden",
          overflow: "hidden",
        }}
      >
        <AbsoluteFill
          style={{
            transformOrigin: "center center",
            transform: `translate3d(${shakeX}px, ${shakeY}px, 0) rotate(${camRot}deg) scale(${totalScale})`,
          }}
        >
          <Img
            src={src}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: deathNoteGrade,
            }}
          />

          <AbsoluteFill
            style={{
              mixBlendMode: "overlay",
              opacity: isKiraFlash ? 0.62 : 0.44 + beatDrop * 0.22,
            }}
          >
            <Img
              src={src}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "grayscale(1) contrast(2.45) brightness(0.88)",
              }}
            />
          </AbsoluteFill>

          {echoPower > 0.08 && (
            <>
              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: echoPower * 0.42,
                  transform: `translate3d(${-echoShift * dir}px, ${
                    echoShift * 0.16
                  }px, 0) scale(${1 + echoPower * 0.045})`,
                }}
              >
                <Img
                  src={src}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter:
                      "sepia(1) hue-rotate(-50deg) saturate(5.8) contrast(1.5)",
                  }}
                />
              </AbsoluteFill>

              <AbsoluteFill
                style={{
                  mixBlendMode: "screen",
                  opacity: echoPower * 0.28,
                  transform: `translate3d(${echoShift * dir}px, ${
                    -echoShift * 0.16
                  }px, 0) scale(${1 + echoPower * 0.08})`,
                }}
              >
                <Img
                  src={src}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter:
                      "sepia(1) hue-rotate(-8deg) saturate(4.2) contrast(1.45)",
                  }}
                />
              </AbsoluteFill>
            </>
          )}
        </AbsoluteFill>

        <AbsoluteFill
          style={{
            backgroundImage: `
              repeating-linear-gradient(
                0deg,
                transparent 0px,
                transparent 58px,
                rgba(234, 224, 208, 0.05) 58px,
                rgba(234, 224, 208, 0.05) 60px
              )
            `,
            opacity: isPageFlip ? 0.95 : 0.45,
            pointerEvents: "none",
          }}
        />

        {pageShadowStrength > 0.01 && (
          <AbsoluteFill
            style={{
              background: isPageFlipLeft
                ? `linear-gradient(90deg, rgba(0,0,0,${(
                    pageShadowStrength * 0.92
                  ).toFixed(2)}) 0%, rgba(234,224,208,${(
                    pageShadowStrength * 0.24
                  ).toFixed(2)}) 16%, transparent 48%, rgba(0,0,0,${(
                    pageShadowStrength * 0.78
                  ).toFixed(2)}) 100%)`
                : `linear-gradient(270deg, rgba(0,0,0,${(
                    pageShadowStrength * 0.92
                  ).toFixed(2)}) 0%, rgba(234,224,208,${(
                    pageShadowStrength * 0.24
                  ).toFixed(2)}) 16%, transparent 48%, rgba(0,0,0,${(
                    pageShadowStrength * 0.78
                  ).toFixed(2)}) 100%)`,
              pointerEvents: "none",
            }}
          />
        )}
      </AbsoluteFill>

      {/* ============================================
          LAYER 03: EXIT-APPEARING VICTIM NAMES + PRE-CUT STRIKETHROUGH (EVERY 4TH CUT)
      ============================================ */}
      {isVictimCut && (
        <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
          {floatingVictims.map((v, i) => {
            if (v.op <= 0.01) return null;
            const isStruck = v.strikeProg > 0.02;

            return (
              <div
                key={`victim-${i}`}
                style={{
                  position: "absolute",
                  left: v.x,
                  top: v.y,
                  display: "inline-block",
                  fontFamily: gothicFont,
                  fontSize: v.fontSize,
                  color: isStruck ? SHINIGAMI_CRIMSON : PARCHMENT_BONE,
                  letterSpacing: 2,
                  whiteSpace: "nowrap",
                  transform: `rotate(${v.tilt.toFixed(1)}deg) translateY(${(
                    (1 - v.appearProg) *
                    16
                  ).toFixed(1)}px) scale(${isStruck ? 1.06 : 1})`,
                  opacity: v.op,
                  textShadow: isStruck
                    ? `0 0 18px ${SHINIGAMI_CRIMSON}, 0 2px 6px #000000`
                    : "0 2px 12px rgba(0, 0, 0, 0.96)",
                }}
              >
                {v.name}

                {isStruck && (
                  <div
                    style={{
                      position: "absolute",
                      left: "-5%",
                      top: "52%",
                      width: `${(v.strikeProg * 110).toFixed(1)}%`,
                      height: 3.5,
                      backgroundColor: SHINIGAMI_CRIMSON,
                      boxShadow: `0 0 10px ${SHINIGAMI_CRIMSON}`,
                      transform: "translateY(-50%) rotate(-1.5deg)",
                    }}
                  />
                )}
              </div>
            );
          })}
        </AbsoluteFill>
      )}

      {/* ============================================
          LAYER 04: SHINIGAMI ATMOSPHERE & VIGNETTE
      ============================================ */}
      <AbsoluteFill
        style={{
          background: `
            radial-gradient(ellipse at 50% 8%, ${SHINIGAMI_CRIMSON}3a 0%, transparent 56%),
            linear-gradient(155deg, ${BLOOD_DARK}66 0%, transparent 38%, transparent 64%, ${SHINIGAMI_GOLD}26 100%)
          `,
          mixBlendMode: "screen",
          opacity: 0.52 + beatDrop * 0.42,
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at 50% 47%, transparent 36%, rgba(5,3,4,0.62) 76%, rgba(0,0,0,0.96) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* ============================================
          LAYER 05: LIQUID INK SPREAD BOUNDARY + RYUK'S FALLING FEATHERS
      ============================================ */}
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <svg width="1080" height="1920" viewBox="0 0 1080 1920">
          {inkSpread.rimPath && inkSpread.rimOpacity > 0.01 && (
            <g opacity={inkSpread.rimOpacity}>
              <path
                d={inkSpread.rimPath}
                fill="none"
                stroke={SHINIGAMI_CRIMSON}
                strokeWidth="48"
                strokeLinejoin="round"
                opacity="0.78"
              />
              <path
                d={inkSpread.rimPath}
                fill="none"
                stroke={WET_INK_BLACK}
                strokeWidth="28"
                strokeLinejoin="round"
              />
              <path
                d={inkSpread.innerBleedPath}
                fill="none"
                stroke={SHINIGAMI_CRIMSON}
                strokeWidth="8"
                strokeLinejoin="round"
                opacity="0.6"
              />
              <path
                d={inkSpread.rimPath}
                fill="none"
                stroke={PARCHMENT_BONE}
                strokeWidth="4"
                strokeLinejoin="round"
                opacity="0.82"
              />
              {inkSpread.splatters.map((sp, sIdx) => (
                <g key={`ink-splat-${sIdx}`} opacity={sp.op}>
                  <circle
                    cx={sp.x.toFixed(1)}
                    cy={sp.y.toFixed(1)}
                    r={sp.r * 1.32}
                    fill={SHINIGAMI_CRIMSON}
                    opacity="0.75"
                  />
                  <circle
                    cx={sp.x.toFixed(1)}
                    cy={sp.y.toFixed(1)}
                    r={sp.r}
                    fill={WET_INK_BLACK}
                  />
                  <circle
                    cx={(sp.x - sp.r * 0.28).toFixed(1)}
                    cy={(sp.y - sp.r * 0.28).toFixed(1)}
                    r={Math.max(2, sp.r * 0.24)}
                    fill={PARCHMENT_BONE}
                    opacity="0.7"
                  />
                </g>
              ))}
            </g>
          )}

          {shinigamiFeathers.map((f, i) => (
            <g
              key={`ryuk-feather-${i}`}
              transform={`translate(${f.x.toFixed(1)}, ${f.y.toFixed(
                1,
              )}) rotate(${f.rot.toFixed(1)}) scale(${f.scale.toFixed(2)})`}
              opacity={f.op}
            >
              <path
                d="M 0,-75 C 24,-45 30,-10 18,32 L 8,16 L 13,52 C 4,66 -4,66 -13,52 L -8,18 L -22,36 C -30,-8 -22,-46 0,-75 Z"
                fill={FEATHER_INK}
                stroke={i % 3 === 0 ? SHINIGAMI_CRIMSON : ASH_SILVER}
                strokeWidth="2.4"
                strokeOpacity={i % 3 === 0 ? 0.72 : 0.42}
              />
              <line
                x1="0"
                y1="-64"
                x2="0"
                y2="78"
                stroke={i % 3 === 0 ? SHINIGAMI_CRIMSON : PARCHMENT_BONE}
                strokeWidth="1.8"
                opacity="0.6"
              />
            </g>
          ))}
        </svg>
      </AbsoluteFill>

      {/* ============================================
          LAYER 06: DIAGONAL FOUNTAIN PEN SLASH (SCREEN SVG)
      ============================================ */}
      {penSlashOpacity > 0.02 && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            pointerEvents: "none",
            mixBlendMode: "screen",
          }}
        >
          <svg width="1080" height="1920" viewBox="0 0 1080 1920">
            <g opacity={penSlashOpacity}>
              <line
                x1={diagDir > 0 ? -60 : 1140}
                y1="1840"
                x2={diagDir > 0 ? 1140 : -60}
                y2="80"
                stroke={SHINIGAMI_CRIMSON}
                strokeWidth={28 * (1 - enterEase * 0.5)}
                opacity="0.45"
              />
              <line
                x1={diagDir > 0 ? -60 : 1140}
                y1="1840"
                x2={diagDir > 0 ? 1140 : -60}
                y2="80"
                stroke={PARCHMENT_BONE}
                strokeWidth={4}
              />
            </g>
          </svg>
        </AbsoluteFill>
      )}

      {/* ============================================
          LAYER 07: 26 CRIMSON INK DROPLETS & PARCHMENT ASH PARTICLES
      ============================================ */}
      <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
        {inkParticles.map((pt, i) => (
          <div
            key={`dn-pt-${i}`}
            style={{
              position: "absolute",
              left: pt.x,
              top: pt.y,
              width: pt.size,
              height: pt.isCrimson ? pt.size * 2.1 : pt.size * 1.4,
              backgroundColor: pt.col,
              clipPath: pt.isCrimson
                ? "polygon(50% 0%, 88% 58%, 68% 100%, 32% 100%, 12% 58%)"
                : "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
              transform: `rotate(${pt.rot}deg)`,
              opacity: 0.55 + beatDrop * 0.45,
            }}
          />
        ))}
      </AbsoluteFill>

      {/* ============================================
          LAYER 08: CRIMSON JUDGMENT FLASH & HAIRLINE BORDER
      ============================================ */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 46%, ${PARCHMENT_BONE} 0%, ${SHINIGAMI_CRIMSON}99 34%, transparent 72%)`,
          mixBlendMode: "overlay",
          opacity: cutSurge * 0.4 + crimsonPeak * 0.4,
          pointerEvents: "none",
        }}
      />

      <AbsoluteFill
        style={{
          border: `3px solid ${SHINIGAMI_CRIMSON}`,
          opacity: 0.42 + beatDrop * 0.52,
          mixBlendMode: "screen",
          pointerEvents: "none",
        }}
      />

      {/* ============================================
          LAYER 09: SAFE ZONE CLEAN WATERMARK, LIFESPAN & TELEMETRY
      ============================================ */}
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
            backgroundColor: "rgba(5, 3, 4, 0.92)",
            borderLeft: `5px solid ${SHINIGAMI_CRIMSON}`,
            borderRight: `2px solid ${PARCHMENT_BONE}`,
            transform: `translateX(${enterRem * -28}px) scale(${
              1 + beatDrop * 0.045
            })`,
          }}
        >
          <svg width="20" height="22" viewBox="0 0 22 24">
            <rect
              x="9.5"
              y="2"
              width="3"
              height="20"
              fill={SHINIGAMI_CRIMSON}
            />
            <rect x="3" y="7" width="16" height="3" fill={PARCHMENT_BONE} />
            <circle cx="11" cy="8.5" r="2.2" fill={SHINIGAMI_GOLD} />
          </svg>
          <span
            style={{
              fontFamily: cleanSansFont,
              color: PARCHMENT_BONE,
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
            top: 22,
            right: 18,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            opacity: 0.42 + shinigamiPower * 0.56,
          }}
        >
          <span
            style={{
              fontFamily: serifFont,
              fontSize: 13,
              fontWeight: 700,
              color: SHINIGAMI_GOLD,
              letterSpacing: 3,
              textTransform: "uppercase",
            }}
          >
            LIFESPAN
          </span>
          <span
            style={{
              fontFamily: serifFont,
              fontSize: 22,
              fontWeight: 900,
              color: SHINIGAMI_CRIMSON,
              letterSpacing: 4,
              textShadow: `0 0 12px ${SHINIGAMI_CRIMSON}`,
            }}
          >
            {lifespanNumber}
          </span>
        </div>

        <div
          style={{
            position: "absolute",
            bottom: 26,
            left: 16,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            padding: "8px 18px",
            backgroundColor: "rgba(5, 3, 4, 0.88)",
            borderLeft: `4px solid ${SHINIGAMI_CRIMSON}`,
            borderTop: `1px solid ${PARCHMENT_BONE}`,
            transform: `translateX(${enterRem * -24}px)`,
          }}
        >
          <div
            style={{
              fontFamily: serifFont,
              fontSize: 21,
              fontWeight: 900,
              color: PARCHMENT_BONE,
              letterSpacing: 4,
              lineHeight: 1.05,
            }}
          >
            {`PAGE ${(index + 1).toString().padStart(2, "0")}/${total
              .toString()
              .padStart(2, "0")}`}
          </div>
          <div
            style={{
              fontFamily: serifFont,
              fontSize: 13,
              fontWeight: 600,
              color: SHINIGAMI_CRIMSON,
              letterSpacing: 3,
              opacity: 0.92,
            }}
          >
            {`TC ${(g / fps).toFixed(2)}S // ${bpm} BPM`}
          </div>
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

export const LightYagamiDeathNote: React.FC<EditProps> = (props) => (
  <EditVideo {...props} bg="#050304" overlap={0} Scene={Scene} />
);
