import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import {
  linearTiming,
  TransitionSeries,
  type TransitionPresentation,
  type TransitionPresentationComponentProps,
} from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import type {
  ShotConfig,
  ShotTransitionType,
  TravelRouteConfig,
} from "../types/config";
import { buildShotSchedule } from "../utils/shotTimeline";
import { clamp } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface ReelsShotLayerProps {
  config: TravelRouteConfig;
}

const ZoomTransitionComponent: React.FC<
  TransitionPresentationComponentProps<Record<string, never>>
> = ({ children, presentationDirection, presentationProgress }) => {
  const isEntering = presentationDirection === "entering";
  const scale = isEntering
    ? interpolate(presentationProgress, [0, 1], [1.06, 1.0], clamp)
    : interpolate(presentationProgress, [0, 1], [1.0, 0.96], clamp);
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
 * Full-screen 9:16 real photograph shot with smooth Ken Burns zoom/pan motion.
 * Clean cinema frame: zero corner badges, zero small card frames.
 */
const PhotoShotView: React.FC<{
  shot: ShotConfig;
  durationInFrames: number;
  darkBg: string;
}> = ({ shot, durationInFrames, darkBg }) => {
  const frame = useCurrentFrame();
  const progress = interpolate(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    [0, 1],
    { ...clamp, easing: Easing.out(Easing.quad) }
  );

  let scale = 1.0;
  let tx = 0;
  let ty = 0;

  switch (shot.kenBurns || "zoom-in") {
    case "zoom-out":
      scale = interpolate(progress, [0, 1], [1.1, 1.02]);
      break;
    case "pan-left":
      scale = 1.09;
      tx = interpolate(progress, [0, 1], [22, -22]);
      break;
    case "pan-right":
      scale = 1.09;
      tx = interpolate(progress, [0, 1], [-22, 22]);
      break;
    case "zoom-in":
    default:
      scale = interpolate(progress, [0, 1], [1.01, 1.1]);
      ty = interpolate(progress, [0, 1], [5, -5]);
      break;
  }

  // Optional understated cinematic opening title if explicitly authored on hook shot
  const hookFade = interpolate(frame, [0, 12], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const hookSlideY = interpolate(hookFade, [0, 1], [10, 0], clamp);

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

      {shot.isHook && shot.hookTitle ? (
        <div
          style={{
            position: "absolute",
            left: 72,
            right: 72,
            top: "38%",
            textAlign: "center",
            opacity: hookFade,
            transform: `translate3d(0, ${hookSlideY.toFixed(1)}px, 0)`,
            pointerEvents: "none",
            zIndex: 35,
          }}
        >
          <h1
            style={{
              margin: 0,
              fontFamily: FONTS.display,
              fontSize: 64,
              fontWeight: 900,
              lineHeight: 1.1,
              letterSpacing: "0.02em",
              color: "#FFFFFF",
              textShadow:
                "0 6px 28px rgba(0, 0, 0, 0.85), 0 2px 8px rgba(0, 0, 0, 0.92)",
            }}
          >
            {shot.hookTitle}
          </h1>
          {shot.hookSubtitle ? (
            <p
              style={{
                margin: "12px 0 0 0",
                fontFamily: FONTS.body,
                fontSize: 24,
                fontWeight: 500,
                letterSpacing: "0.06em",
                color: "#FACC15",
                textShadow: "0 3px 16px rgba(0, 0, 0, 0.9)",
              }}
            >
              {shot.hookSubtitle}
            </p>
          ) : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/**
 * Transparent map3d shot inside TransitionSeries so the persistent live 3D
 * MapLibre satellite + terrain canvas underneath shines straight through.
 */
const MapShotOverlayView: React.FC = () => {
  return <AbsoluteFill style={{ pointerEvents: "none" }} />;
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
                <MapShotOverlayView />
              )}
            </TransitionSeries.Sequence>
          </React.Fragment>
        ))}
      </TransitionSeries>
    </AbsoluteFill>
  );
};
