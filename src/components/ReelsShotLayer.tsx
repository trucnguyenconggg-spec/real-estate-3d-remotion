import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  linearTiming,
  TransitionSeries,
  type TransitionPresentation,
  type TransitionPresentationComponentProps,
} from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { Sparkles } from "lucide-react";
import type {
  ShotConfig,
  ShotDataCard,
  ShotTransitionType,
  TravelRouteConfig,
} from "../types/config";
import { buildShotSchedule } from "../utils/shotTimeline";
import { clamp, SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface ReelsShotLayerProps {
  config: TravelRouteConfig;
}

const ZoomTransitionComponent: React.FC<
  TransitionPresentationComponentProps<Record<string, never>>
> = ({ children, presentationDirection, presentationProgress }) => {
  const isEntering = presentationDirection === "entering";
  const scale = isEntering
    ? interpolate(presentationProgress, [0, 1], [1.08, 1.0], clamp)
    : interpolate(presentationProgress, [0, 1], [1.0, 0.94], clamp);
  const opacity = isEntering
    ? interpolate(presentationProgress, [0, 1], [0, 1], clamp)
    : interpolate(presentationProgress, [0, 1], [1, 0], clamp);

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `scale(${scale.toFixed(4)})`,
        transformOrigin: "50% 50%",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

function zoomPresentation(): TransitionPresentation<Record<string, never>> {
  return {
    component: ZoomTransitionComponent,
    props: {},
  };
}

function resolvePresentation(
  kind?: ShotTransitionType
): TransitionPresentation<any> {
  switch (kind) {
    case "slide-left":
      return slide({ direction: "from-right" });
    case "slide-up":
      return slide({ direction: "from-bottom" });
    case "zoom":
      return zoomPresentation();
    case "fade":
    default:
      return fade();
  }
}

/**
 * Compact frosted-glass info card (backdrop-filter: blur(12px)) shown ONLY
 * on specific data beats so the visual canvas breathes.
 * Strictly sits above the Reels caption safe-zone with >= 160px right margin.
 */
const FrostedInfoCard: React.FC<{
  card: ShotDataCard;
  durationInFrames: number;
}> = ({ card, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame: Math.max(0, frame - 3),
    fps,
    config: { damping: 14, stiffness: 180, mass: 0.72 },
  });
  const fadeOut = interpolate(
    frame,
    [Math.max(8, durationInFrames - 9), durationInFrames - 1],
    [1, 0],
    clamp
  );

  const translateY = interpolate(enter, [0, 1], [28, 0]);
  const scale = interpolate(enter, [0, 1], [0.94, 1]);
  const opacity = interpolate(frame, [0, 7], [0, 1], clamp) * fadeOut;
  const accent = card.accentColor || "#FACC15";

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONES.cardLeft,
        bottom: 560, // Cleanly above ReelsCaption (bottom: 390px)
        maxWidth: 740, // Leaves >= 292px right margin for TikTok/Reels icons
        pointerEvents: "none",
        opacity,
        transform: `translateY(${translateY.toFixed(1)}px) scale(${scale.toFixed(3)})`,
        transformOrigin: "0% 100%",
        zIndex: 36,
      }}
    >
      <div
        style={{
          borderRadius: 22,
          padding: "16px 22px",
          background:
            "linear-gradient(145deg, rgba(10, 18, 34, 0.72) 0%, rgba(6, 12, 24, 0.80) 100%)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: `1.5px solid ${accent}88`,
          boxShadow: `0 18px 42px rgba(0, 0, 0, 0.48), 0 0 24px ${accent}22, inset 0 1px 0 rgba(255, 255, 255, 0.18)`,
        }}
      >
        {card.eyebrow ? (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              marginBottom: 8,
            }}
          >
            <Sparkles size={15} color={accent} strokeWidth={2.5} />
            <span
              style={{
                fontFamily: FONTS.display,
                fontSize: 15,
                fontWeight: 800,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: accent,
              }}
            >
              {card.eyebrow}
            </span>
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 30,
              fontWeight: 800,
              color: "#FFFFFF",
              lineHeight: 1.2,
              textShadow: "0 2px 10px rgba(0, 0, 0, 0.65)",
            }}
          >
            {card.title}
          </span>
          {card.metric ? (
            <span
              style={{
                fontFamily: FONTS.numeric,
                fontSize: 24,
                fontWeight: 900,
                color: "#FACC15",
                letterSpacing: "0.04em",
                padding: "4px 12px",
                borderRadius: 999,
                background: "rgba(250, 204, 21, 0.16)",
                border: "1px solid rgba(250, 204, 21, 0.45)",
              }}
            >
              {card.metric}
            </span>
          ) : null}
        </div>

        {card.detail ? (
          <p
            style={{
              margin: "8px 0 0 0",
              fontFamily: FONTS.body,
              fontSize: 20,
              fontWeight: 500,
              color: "rgba(241, 245, 249, 0.92)",
              lineHeight: 1.35,
            }}
          >
            {card.detail}
          </p>
        ) : null}
      </div>
    </div>
  );
};

/**
 * Full-screen real photograph shot with smooth Ken Burns zoom/pan motion.
 * Never traps photographs inside small cards!
 */
const PhotoShotView: React.FC<{
  shot: ShotConfig;
  durationInFrames: number;
  darkBg: string;
}> = ({ shot, durationInFrames, darkBg }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = interpolate(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    [0, 1],
    { ...clamp, easing: Easing.out(Easing.quad) }
  );

  let scale = 1.0;
  let tx = 0;
  let ty = 0;

  switch (shot.kenBurns || (shot.isHook ? "zoom-in" : "zoom-in")) {
    case "zoom-out":
      scale = interpolate(progress, [0, 1], [1.11, 1.02]);
      break;
    case "pan-left":
      scale = 1.1;
      tx = interpolate(progress, [0, 1], [24, -24]);
      break;
    case "pan-right":
      scale = 1.1;
      tx = interpolate(progress, [0, 1], [-24, 24]);
      break;
    case "zoom-in":
    default:
      scale = interpolate(progress, [0, 1], [1.01, 1.11]);
      ty = interpolate(progress, [0, 1], [6, -6]);
      break;
  }

  const hookSpring = spring({
    frame: Math.max(0, frame - 2),
    fps,
    config: { damping: 14, stiffness: 175, mass: 0.72 },
  });
  const hookTranslateY = interpolate(hookSpring, [0, 1], [34, 0]);
  const hookScale = interpolate(hookSpring, [0, 1], [0.92, 1]);
  const hookOpacity = interpolate(frame, [0, 7], [0, 1], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: darkBg,
        overflow: "hidden",
      }}
    >
      {shot.image ? (
        <Img
          src={staticFile(shot.image)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`,
            transformOrigin: "50% 50%",
          }}
        />
      ) : null}

      {/* Cinematic Top/Bottom Scrim keeping center vivid & text razor sharp */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: shot.isHook
            ? "linear-gradient(180deg, rgba(4, 10, 22, 0.56) 0%, rgba(4, 10, 22, 0.14) 24%, rgba(4, 10, 22, 0.16) 46%, rgba(4, 10, 22, 0.76) 76%, rgba(4, 10, 22, 0.90) 100%)"
            : "linear-gradient(180deg, rgba(4, 10, 22, 0.48) 0%, rgba(4, 10, 22, 0.04) 22%, rgba(4, 10, 22, 0.04) 58%, rgba(4, 10, 22, 0.74) 84%, rgba(4, 10, 22, 0.88) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Subtle Photo Credit */}
      {shot.imageCredit ? (
        <div
          style={{
            position: "absolute",
            top: SAFE_ZONES.topHudY + 66,
            right: 48,
            padding: "5px 13px",
            borderRadius: 999,
            background: "rgba(6, 12, 24, 0.58)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: "1px solid rgba(255, 255, 255, 0.18)",
            fontFamily: FONTS.body,
            fontSize: 13,
            fontWeight: 500,
            color: "rgba(226, 232, 240, 0.92)",
            pointerEvents: "none",
          }}
        >
          {shot.imageCredit}
        </div>
      ) : null}

      {/* Punchy Opening Hook Headline directly over the Full-Screen Photo */}
      {shot.isHook && shot.hookTitle ? (
        <div
          style={{
            position: "absolute",
            left: 52,
            right: 140,
            bottom: 560,
            opacity: hookOpacity,
            transform: `translateY(${hookTranslateY.toFixed(1)}px) scale(${hookScale.toFixed(3)})`,
            transformOrigin: "0% 100%",
            pointerEvents: "none",
            zIndex: 35,
          }}
        >
          {shot.hookEyebrow ? (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 18px",
                borderRadius: 999,
                background: "rgba(8, 16, 32, 0.68)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                border: "1.5px solid rgba(250, 204, 21, 0.65)",
                marginBottom: 16,
              }}
            >
              <Sparkles size={16} color="#FACC15" strokeWidth={2.5} />
              <span
                style={{
                  fontFamily: FONTS.display,
                  fontSize: 16,
                  fontWeight: 800,
                  letterSpacing: "0.14em",
                  color: "#FEF08A",
                  textTransform: "uppercase",
                }}
              >
                {shot.hookEyebrow}
              </span>
            </div>
          ) : null}

          <h1
            style={{
              margin: 0,
              fontFamily: FONTS.display,
              fontSize: 66,
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: "-0.01em",
              color: "#FFFFFF",
              textShadow:
                "0 6px 26px rgba(0, 0, 0, 0.88), 0 2px 6px rgba(0, 0, 0, 0.95)",
            }}
          >
            {shot.hookTitle}
          </h1>

          {shot.hookSubtitle ? (
            <p
              style={{
                margin: "12px 0 0 0",
                fontFamily: FONTS.body,
                fontSize: 25,
                fontWeight: 600,
                color: "#FACC15",
                lineHeight: 1.3,
                textShadow: "0 4px 16px rgba(0, 0, 0, 0.92)",
              }}
            >
              {shot.hookSubtitle}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Optional frosted-glass card ONLY on data beats */}
      {shot.infoCard ? (
        <FrostedInfoCard
          card={shot.infoCard}
          durationInFrames={durationInFrames}
        />
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * Transparent map3d shot inside TransitionSeries so the persistent live 3D
 * MapLibre satellite + terrain canvas underneath shines straight through with
 * smooth 6-8 frame slide/fade/zoom transitions between photo and map shots!
 */
const MapShotOverlayView: React.FC<{
  shot: ShotConfig;
  durationInFrames: number;
}> = ({ shot, durationInFrames }) => {
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {shot.infoCard ? (
        <FrostedInfoCard
          card={shot.infoCard}
          durationInFrames={durationInFrames}
        />
      ) : null}
    </AbsoluteFill>
  );
};

export const ReelsShotLayer: React.FC<ReelsShotLayerProps> = ({ config }) => {
  const schedule = useMemo(() => buildShotSchedule(config), [config]);
  if (schedule.shots.length === 0) return null;

  return (
    <AbsoluteFill style={{ zIndex: 28, pointerEvents: "none" }}>
      <TransitionSeries>
        {schedule.shots.map((item, idx) => (
          <React.Fragment key={item.shot.id}>
            {idx > 0 ? (
              <TransitionSeries.Transition
                presentation={resolvePresentation(item.shot.transition)}
                timing={linearTiming({
                  durationInFrames: schedule.transitionFrames,
                })}
              />
            ) : null}
            <TransitionSeries.Sequence
              durationInFrames={item.sequenceDurationInFrames}
              name={`${idx + 1}-${item.shot.id}`}
            >
              {item.shot.type === "photo" ? (
                <PhotoShotView
                  shot={item.shot}
                  durationInFrames={item.sequenceDurationInFrames}
                  darkBg={config.theme.darkBg}
                />
              ) : (
                <MapShotOverlayView
                  shot={item.shot}
                  durationInFrames={item.sequenceDurationInFrames}
                />
              )}
            </TransitionSeries.Sequence>
          </React.Fragment>
        ))}
      </TransitionSeries>
    </AbsoluteFill>
  );
};
