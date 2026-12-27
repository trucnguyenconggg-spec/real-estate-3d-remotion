import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { KeywordVariant, TravelRouteConfig } from "../types/config";
import { clamp, SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface KeywordSubtitleProps {
  config: TravelRouteConfig;
}

function getVariantStyle(variant: KeywordVariant): React.CSSProperties {
  switch (variant) {
    case "amber":
      return {
        color: "#FCD34D",
        background:
          "linear-gradient(135deg, rgba(28, 18, 4, 0.92) 0%, rgba(16, 12, 6, 0.94) 100%)",
        border: "2px solid rgba(245, 158, 11, 0.85)",
        boxShadow:
          "0 14px 36px rgba(0, 0, 0, 0.65), 0 0 28px rgba(245, 158, 11, 0.42)",
        textShadow: "0 3px 12px rgba(0, 0, 0, 0.85)",
      };
    case "cyan":
      return {
        color: "#7DD3FC",
        background:
          "linear-gradient(135deg, rgba(7, 25, 44, 0.92) 0%, rgba(6, 15, 28, 0.95) 100%)",
        border: "2px solid rgba(56, 189, 248, 0.85)",
        boxShadow:
          "0 14px 36px rgba(0, 0, 0, 0.65), 0 0 28px rgba(56, 189, 248, 0.42)",
        textShadow: "0 3px 12px rgba(0, 0, 0, 0.85)",
      };
    case "red-pulse":
      return {
        color: "#FFFFFF",
        background:
          "linear-gradient(135deg, rgba(153, 27, 27, 0.94) 0%, rgba(88, 14, 18, 0.96) 100%)",
        border: "2.5px solid #FCA5A5",
        boxShadow:
          "0 14px 36px rgba(0, 0, 0, 0.68), 0 0 34px rgba(239, 68, 68, 0.6)",
        textShadow: "0 3px 10px rgba(0, 0, 0, 0.8)",
      };
    case "white-outline":
    default:
      return {
        color: "#FFFFFF",
        background: "rgba(7, 13, 26, 0.88)",
        border: "2.5px solid rgba(255, 255, 255, 0.88)",
        boxShadow:
          "0 14px 36px rgba(0, 0, 0, 0.7), 0 0 22px rgba(255, 255, 255, 0.2)",
        WebkitTextStroke: "1.2px rgba(6, 12, 24, 0.95)",
        textShadow: "0 4px 14px rgba(0, 0, 0, 0.95)",
      };
  }
}

/**
 * Zone 4 (Anti-Overlap Safe Area):
 * - Strictly positioned at bottom: 400px (never touches bottom < 400px, never overlaps Zone 3 card at bottom: 520px).
 * - Displays punchy 2-4 word high-impact keywords from config.json with alternating visual styles & pop/slide motion.
 */
export const KeywordSubtitle: React.FC<KeywordSubtitleProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const baseDuration =
    config.video.baseDurationInSeconds ?? config.video.durationInSeconds;
  const actualDuration = config.video.durationInSeconds;
  const hookSec =
    config.hook.durationSec ?? (config.hook.visualType === "photo" ? 3 : 4);

  const scaleSec = (sec: number): number => {
    if (Math.abs(actualDuration - baseDuration) < 0.05 || baseDuration <= 0) {
      return sec;
    }
    if (config.hook.visualType === "photo" && sec <= hookSec) {
      return sec;
    }
    if (config.hook.visualType === "photo" && baseDuration > hookSec) {
      const postRatio =
        Math.max(1, actualDuration - hookSec) / Math.max(1, baseDuration - hookSec);
      return hookSec + (sec - hookSec) * postRatio;
    }
    return sec * (actualDuration / baseDuration);
  };

  const active = config.keywords.find((kw) => {
    const startF = Math.round(scaleSec(kw.startSec) * fps);
    const endF = Math.round(scaleSec(kw.endSec) * fps);
    return frame >= startF && frame <= endF;
  });

  if (!active) return null;

  const startF = Math.round(scaleSec(active.startSec) * fps);
  const endF = Math.round(scaleSec(active.endSec) * fps);
  const localF = frame - startF;

  const enterSpring = spring({
    frame: localF,
    fps,
    config:
      active.animation === "pop"
        ? { damping: 11, stiffness: 210, mass: 0.7 }
        : { damping: 15, stiffness: 165, mass: 0.8 },
  });

  const fadeOut = interpolate(frame, [endF - 8, endF], [1, 0], {
    ...clamp,
    easing: Easing.out(Easing.quad),
  });

  const fadeIn = interpolate(localF, [0, 6], [0, 1], clamp);
  const opacity = fadeIn * fadeOut;

  const transform =
    active.animation === "pop"
      ? `scale(${interpolate(enterSpring, [0, 1], [0.68, 1]).toFixed(3)}) translateY(${interpolate(enterSpring, [0, 1], [18, 0]).toFixed(1)}px)`
      : `translateX(${interpolate(enterSpring, [0, 1], [-64, 0]).toFixed(1)}px)`;

  const variantStyle = getVariantStyle(active.variant);

  const renderText = () => {
    const hw = active.highlightWord?.trim();
    if (!hw) return active.text;
    const idx = active.text
      .toLocaleLowerCase("vi")
      .indexOf(hw.toLocaleLowerCase("vi"));
    if (idx === -1) return active.text;
    return (
      <>
        {active.text.slice(0, idx)}
        <span style={{ color: "#FACC15" }}>
          {active.text.slice(idx, idx + hw.length)}
        </span>
        {active.text.slice(idx + hw.length)}
      </>
    );
  };

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONES.cardLeft,
        bottom: SAFE_ZONES.subtitleBottom, // Strictly bottom: 400px (Zone 4)
        maxWidth: SAFE_ZONES.cardMaxWidth, // Respects >= 140px right safe margin
        pointerEvents: "none",
        zIndex: 42,
        opacity,
        transform,
        transformOrigin: "0% 50%",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          padding: "14px 28px",
          borderRadius: 18,
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          fontFamily: FONTS.display,
          fontSize: 38,
          fontWeight: 900,
          letterSpacing: "0.04em",
          lineHeight: 1.12,
          textTransform: "uppercase",
          whiteSpace: "nowrap",
          ...variantStyle,
        }}
      >
        {renderText()}
      </div>
    </div>
  );
};
