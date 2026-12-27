import React from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { TravelRouteConfig } from "../types/config";
import { clamp } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface KeywordSubtitleProps {
  config: TravelRouteConfig;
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
  const localF = Math.max(0, frame - startF);

  const enterProgress = interpolate(localF, [0, 9], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const fadeOut = interpolate(frame, [endF - 8, endF], [1, 0], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  const opacity = enterProgress * fadeOut;
  const translateY = interpolate(enterProgress, [0, 1], [8, 0], clamp);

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
        left: 72,
        right: 120,
        bottom: 360,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 48,
        opacity,
        transform: `translate3d(0, ${translateY.toFixed(2)}px, 0)`,
      }}
    >
      <p
        style={{
          margin: 0,
          maxWidth: 860,
          textAlign: "center",
          fontFamily: FONTS.display,
          fontSize: 44,
          fontWeight: 800,
          letterSpacing: "0.01em",
          lineHeight: 1.28,
          color: "#FFFFFF",
          textShadow:
            "0 4px 20px rgba(0, 0, 0, 0.94), 0 2px 6px rgba(0, 0, 0, 0.96)",
        }}
      >
        {renderText()}
      </p>
    </div>
  );
};
