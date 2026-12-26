import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Bookmark, MessageCircle, Sparkles } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface OutroOverlayProps {
  config: TravelRouteConfig;
}

export const OutroOverlay: React.FC<OutroOverlayProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { ctaInFrame } = TIMELINE.outro;
  const localF = frame - ctaInFrame;
  if (localF < 0) return null;

  const enterSpring = spring({
    frame: localF,
    fps,
    config: { damping: 14, stiffness: 125, mass: 0.85 },
  });
  const translateY = interpolate(enterSpring, [0, 1], [72, 0]);
  const scale = interpolate(enterSpring, [0, 1], [0.92, 1]);
  const opacity = interpolate(localF, [0, 14], [0, 1], clamp);

  const sweepPos = interpolate(localF % 66, [6, 48], [-35, 150], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  const glowPulse = 0.76 + 0.24 * Math.sin(localF * 0.15);

  return (
    <div
      style={{
        position: "absolute",
        left: 52,
        right: 52,
        bottom: 92,
        pointerEvents: "none",
        opacity,
        transform: `translateY(${translateY}px) scale(${scale})`,
        zIndex: 45,
      }}
    >
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 34,
          padding: "32px 32px 34px 32px",
          background:
            "linear-gradient(155deg, rgba(11, 21, 40, 0.88) 0%, rgba(6, 12, 25, 0.92) 100%)",
          backdropFilter: "blur(24px) saturate(1.3)",
          WebkitBackdropFilter: "blur(24px) saturate(1.3)",
          border: "1.5px solid rgba(245, 196, 81, 0.45)",
          boxShadow:
            "0 30px 72px rgba(0, 0, 0, 0.72), 0 0 46px rgba(245, 196, 81, 0.16)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        {/* Eyebrow Badge */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            padding: "8px 20px",
            borderRadius: 999,
            background: "rgba(245, 196, 81, 0.14)",
            border: "1px solid rgba(245, 196, 81, 0.48)",
            marginBottom: 22,
          }}
        >
          <Sparkles size={17} color={config.theme.primaryGold} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 17,
              fontWeight: 800,
              letterSpacing: "0.2em",
              color: config.theme.brightGold,
            }}
          >
            {config.outro.badge}
          </span>
        </div>

        {/* Glowing Save CTA Banner */}
        <div
          style={{
            position: "relative",
            width: "100%",
            overflow: "hidden",
            borderRadius: 999,
            padding: "24px 32px",
            background:
              "linear-gradient(135deg, #FFE69C 0%, #F5C451 50%, #DF9D24 100%)",
            boxShadow: `0 16px 40px rgba(0, 0, 0, 0.5), 0 0 ${Math.round(38 * glowPulse)}px rgba(245, 196, 81, ${(0.6 * glowPulse).toFixed(2)}), inset 0 2px 1px rgba(255, 255, 255, 0.72)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(112deg, transparent ${sweepPos - 18}%, rgba(255, 255, 255, 0.75) ${sweepPos}%, transparent ${sweepPos + 18}%)`,
              pointerEvents: "none",
            }}
          />
          <Bookmark size={28} color="#09101D" fill="#09101D" strokeWidth={2.2} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 31,
              fontWeight: 900,
              letterSpacing: "0.03em",
              color: "#09101D",
            }}
          >
            {config.outro.ctaTitle}
          </span>
        </div>

        {/* Engagement Question */}
        <div
          style={{
            marginTop: 24,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "12px 24px",
            borderRadius: 18,
            background: "rgba(255, 255, 255, 0.06)",
            border: "1px solid rgba(255, 255, 255, 0.14)",
          }}
        >
          <MessageCircle size={24} color={config.theme.accentCyan} strokeWidth={2.2} />
          <span
            style={{
              fontFamily: FONTS.body,
              fontSize: 26,
              fontWeight: 600,
              color: "#F8FAFC",
              lineHeight: 1.3,
            }}
          >
            {config.outro.question}
          </span>
        </div>
      </div>
    </div>
  );
};
