import React, { useMemo } from "react";
import type { Caption } from "@remotion/captions";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { TravelRouteConfig } from "../types/config";
import {
  buildReelsCaptionsFromShots,
  buildShotSchedule,
} from "../utils/shotTimeline";
import { clamp } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface ReelsCaptionProps {
  config: TravelRouteConfig;
}

type StyledCaption = Caption & {
  id: string;
  highlightWord?: string;
};

/**
 * Renders minimalist film subtitle text in crisp white with warm golden highlight (#FACC15)
 * on the key word/phrase.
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
            "0 3px 18px rgba(0, 0, 0, 0.92), 0 0 24px rgba(250, 204, 21, 0.35)",
        }}
      >
        {match}
      </span>
      {after}
    </>
  );
}

/**
 * Minimalist Short-Film Subtitles (@remotion/captions):
 * - Positioned cleanly in the lower 1/3 safe zone (above Reels/TikTok bottom bar, clear of right buttons).
 * - Smooth cinematic animation: gentle fade-in + subtle 8px upward slide (NO bouncy spring).
 * - 4-6 words per beat, Be Vietnam Pro weight 800, crisp white + soft film shadow + #FACC15 highlight.
 */
export const ReelsCaption: React.FC<ReelsCaptionProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const schedule = useMemo(() => buildShotSchedule(config), [config]);

  const captions = useMemo<StyledCaption[]>(() => {
    const customSubs = config.subtitles;
    if (Array.isArray(customSubs) && customSubs.length > 0) {
      const baseDur =
        config.video.baseDurationInSeconds ?? config.video.durationInSeconds;
      const actualDur = config.video.durationInSeconds;
      // Scale subtitle timestamps only if authored duration differs significantly and no tail-only padding was added
      const scale =
        baseDur > 0 && Math.abs(actualDur - baseDur) > 2.6
          ? actualDur / baseDur
          : 1;

      return customSubs.map((cue) => {
        const startMs = Math.round(cue.startSec * scale * 1000);
        const endMs = Math.round(cue.endSec * scale * 1000);
        return {
          id: cue.id,
          text: cue.text.trim(),
          startMs,
          endMs,
          timestampMs: Math.round((startMs + endMs) / 2),
          confidence: 1,
          highlightWord: cue.highlightWord,
        };
      });
    }

    return buildReelsCaptionsFromShots(schedule);
  }, [config.subtitles, config.video.baseDurationInSeconds, config.video.durationInSeconds, schedule]);

  const currentMs = (frame / fps) * 1000;
  let active: StyledCaption | null = null;
  for (const cap of captions) {
    if (currentMs >= cap.startMs && currentMs < cap.endMs) {
      active = cap;
    }
  }

  if (!active) return null;

  const startFrame = Math.round((active.startMs / 1000) * fps);
  const endFrame = Math.round((active.endMs / 1000) * fps);
  const localF = Math.max(0, frame - startFrame);

  // Smooth cinematic entrance: gentle fade-in + 8px upward glide (zero bounce)
  const enterProgress = interpolate(localF, [0, 9], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const translateY = interpolate(enterProgress, [0, 1], [8, 0], clamp);
  const fadeOut = interpolate(
    frame,
    [Math.max(startFrame + 8, endFrame - 7), endFrame],
    [1, 0],
    { ...clamp, easing: Easing.inOut(Easing.quad) }
  );

  const opacity = enterProgress * fadeOut;

  return (
    <div
      style={{
        position: "absolute",
        left: 96,
        right: 96, // Symmetric safe margins clear of Reels/TikTok edge buttons
        bottom: 360, // Clean lower 1/3 safe zone above description/audio bar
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
          fontSize: 48,
          fontWeight: 800,
          letterSpacing: "0.01em",
          lineHeight: 1.28,
          color: "#FFFFFF",
          textShadow:
            "0 4px 20px rgba(0, 0, 0, 0.94), 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 36px rgba(0, 0, 0, 0.65)",
        }}
      >
        {renderHighlightedCaption(active.text, active.highlightWord)}
      </p>
    </div>
  );
};
