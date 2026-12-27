import React, { useMemo } from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { TravelRouteConfig } from "../types/config";
import {
  buildReelsCaptionsFromShots,
  buildShotSchedule,
} from "../utils/shotTimeline";
import { clamp, SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface ReelsCaptionProps {
  config: TravelRouteConfig;
}

/**
 * Splits a short caption (3-5 words) so any matching `highlightWord` phrase
 * glows in warm yellow (#FACC15) while the rest remains crisp white with soft outline.
 */
function renderHighlightedCaption(
  text: string,
  highlightWord?: string
): React.ReactNode {
  if (!highlightWord || !highlightWord.trim()) {
    return text;
  }

  const normalizedTarget = highlightWord.trim().toLocaleLowerCase("vi");
  const normalizedText = text.toLocaleLowerCase("vi");
  const matchIdx = normalizedText.indexOf(normalizedTarget);

  if (matchIdx === -1) {
    return text;
  }

  const before = text.slice(0, matchIdx);
  const match = text.slice(matchIdx, matchIdx + highlightWord.trim().length);
  const after = text.slice(matchIdx + highlightWord.trim().length);

  return (
    <>
      {before}
      <span
        style={{
          color: "#FACC15",
          textShadow:
            "0 4px 20px rgba(0, 0, 0, 0.95), 0 0 26px rgba(250, 204, 21, 0.45)",
        }}
      >
        {match}
      </span>
      {after}
    </>
  );
}

/**
 * Dynamic Reels/TikTok Captions powered by @remotion/captions `Caption` timing:
 * - Short 3-5 words per beat, Be Vietnam Pro weight 900.
 * - Smooth spring pop-in animation + crisp white outline/shadow + #FACC15 warm yellow highlight.
 * - Strictly positioned in TikTok/Reels safe zone (bottom: 390px, right >= 156px).
 */
export const ReelsCaption: React.FC<ReelsCaptionProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const schedule = useMemo(() => buildShotSchedule(config), [config]);
  const captions = useMemo(
    () => buildReelsCaptionsFromShots(schedule),
    [schedule]
  );

  const currentMs = (frame / fps) * 1000;
  // Pick the latest caption whose window includes currentMs (handles transition overlap cleanly)
  let active = null as (typeof captions)[number] | null;
  for (const cap of captions) {
    if (currentMs >= cap.startMs && currentMs < cap.endMs) {
      active = cap;
    }
  }

  if (!active) return null;

  const startFrame = Math.round((active.startMs / 1000) * fps);
  const endFrame = Math.round((active.endMs / 1000) * fps);
  const localF = Math.max(0, frame - startFrame);

  const popSpring = spring({
    frame: localF,
    fps,
    config: { damping: 12, stiffness: 230, mass: 0.62 },
  });

  const scale = interpolate(popSpring, [0, 1], [0.76, 1]);
  const translateY = interpolate(popSpring, [0, 1], [20, 0]);
  const fadeIn = interpolate(localF, [0, 4], [0, 1], clamp);
  const fadeOut = interpolate(
    frame,
    [Math.max(startFrame + 6, endFrame - 5), endFrame],
    [1, 0],
    { ...clamp, easing: Easing.out(Easing.quad) }
  );

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONES.cardLeft,
        right: 164, // Safe margin for TikTok/Reels right action rail
        bottom: 390, // Safe margin above bottom description/music bar
        pointerEvents: "none",
        zIndex: 48,
        opacity: fadeIn * fadeOut,
        transform: `translateY(${translateY.toFixed(1)}px) scale(${scale.toFixed(3)})`,
        transformOrigin: "0% 50%",
      }}
    >
      <div
        style={{
          display: "inline-block",
          padding: "12px 24px",
          borderRadius: 18,
          background: "rgba(6, 12, 24, 0.56)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1.5px solid rgba(255, 255, 255, 0.16)",
          boxShadow: "0 14px 36px rgba(0, 0, 0, 0.55)",
        }}
      >
        <span
          style={{
            fontFamily: FONTS.display,
            fontSize: 46,
            fontWeight: 900,
            letterSpacing: "0.02em",
            lineHeight: 1.18,
            color: "#FFFFFF",
            textTransform: "uppercase",
            WebkitTextStroke: "1.4px rgba(4, 9, 20, 0.85)",
            paintOrder: "stroke fill",
            textShadow:
              "0 4px 18px rgba(0, 0, 0, 0.92), 0 1px 4px rgba(0, 0, 0, 0.95)",
          }}
        >
          {renderHighlightedCaption(active.text, active.highlightWord)}
        </span>
      </div>
    </div>
  );
};
