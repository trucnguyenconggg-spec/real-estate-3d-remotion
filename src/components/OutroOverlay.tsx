import React, { useMemo } from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Compass, HelpCircle } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { buildTimeline, clamp, SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface OutroOverlayProps {
  config: TravelRouteConfig;
}

/**
 * Outro Overlay: Positioned strictly in Safe Zone 3 (bottom: 520px, left 48px, width 760px)
 * so it sits cleanly above Zone 4 keyword subtitles (bottom: 400px) while leaving Zone 2 map unobstructed.
 */
export const OutroOverlay: React.FC<OutroOverlayProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeline = useMemo(() => buildTimeline(config), [config]);

  const { ctaInFrame } = timeline.outro;
  const localF = frame - ctaInFrame;
  if (localF < 0) return null;

  const enterSpring = spring({
    frame: localF,
    fps,
    config: { damping: 13, stiffness: 135, mass: 0.82 },
  });
  const translateY = interpolate(enterSpring, [0, 1], [54, 0]);
  const scale = interpolate(enterSpring, [0, 1], [0.92, 1]);
  const opacity = interpolate(localF, [0, 12], [0, 1], clamp);

  const sweepPos = interpolate(localF % 64, [6, 46], [-35, 150], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });

  const isMysteryMode = Boolean(config.outro.mysteryPin);
  const borderColor = isMysteryMode
    ? `${config.theme.mysteryRed}CC`
    : `${config.theme.accentCyan}CC`;
  const cardBg = isMysteryMode
    ? "linear-gradient(150deg, rgba(24, 14, 24, 0.90) 0%, rgba(9, 15, 28, 0.94) 100%)"
    : "linear-gradient(150deg, rgba(10, 22, 42, 0.92) 0%, rgba(6, 13, 26, 0.95) 100%)";
  const glowShadow = isMysteryMode
    ? "0 26px 64px rgba(0, 0, 0, 0.72), 0 0 42px rgba(239, 68, 68, 0.28)"
    : "0 26px 64px rgba(0, 0, 0, 0.72), 0 0 42px rgba(56, 189, 248, 0.26)";
  const badgeBg = isMysteryMode
    ? "rgba(239, 68, 68, 0.2)"
    : "rgba(56, 189, 248, 0.16)";
  const badgeBorder = isMysteryMode
    ? "rgba(252, 165, 165, 0.65)"
    : "rgba(125, 211, 252, 0.65)";
  const badgeText = isMysteryMode ? "#FECACA" : "#BAE6FD";

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONES.cardLeft,
        bottom: SAFE_ZONES.cardBottom, // Strictly bottom: 520px (Zone 3)
        width: SAFE_ZONES.cardMaxWidth, // Right margin = 272px >= 140px
        pointerEvents: "none",
        opacity,
        transform: `translateY(${translateY}px) scale(${scale})`,
        transformOrigin: "0% 100%",
        zIndex: 44,
      }}
    >
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 30,
          padding: "24px 28px 26px 28px",
          background: cardBg,
          border: `2px solid ${borderColor}`,
          boxShadow: glowShadow,
        }}
      >
        {/* Subtle Specular Sweep */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(115deg, transparent ${sweepPos - 18}%, rgba(255, 255, 255, 0.12) ${sweepPos}%, transparent ${sweepPos + 18}%)`,
            pointerEvents: "none",
          }}
        />

        {/* Eyebrow Badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "7px 16px",
            borderRadius: 999,
            background: badgeBg,
            border: `1px solid ${badgeBorder}`,
            marginBottom: 14,
          }}
        >
          {isMysteryMode ? (
            <HelpCircle size={17} color="#FCA5A5" strokeWidth={2.5} />
          ) : (
            <Compass size={17} color={config.theme.accentCyan} strokeWidth={2.5} />
          )}
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 15,
              fontWeight: 800,
              letterSpacing: "0.18em",
              color: badgeText,
            }}
          >
            {config.outro.badge}
          </span>
        </div>

        {/* Closing Question / CTA Reminder */}
        <p
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 33,
            fontWeight: 900,
            lineHeight: 1.3,
            color: "#FFFFFF",
            textShadow: "0 4px 16px rgba(0, 0, 0, 0.75)",
          }}
        >
          {config.outro.question}
        </p>
      </div>
    </div>
  );
};
