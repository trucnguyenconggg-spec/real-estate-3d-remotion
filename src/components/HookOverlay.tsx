import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Navigation } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { clamp, SAFE_ZONES, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface HookOverlayProps {
  config: TravelRouteConfig;
}

/**
 * Hook (0-4s): Positioned strictly in Zone 3 (bottom: 520px, left-aligned <= 760px)
 * so it never collides with Zone 4 keyword subtitle (bottom: 400px) or right UI buttons.
 */
export const HookOverlay: React.FC<HookOverlayProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { start, end } = TIMELINE.hook;
  const opacity = interpolate(
    frame,
    [start + 2, start + 16, end - 14, end],
    [0, 1, 1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  if (opacity <= 0.005) return null;

  const titleSpring = spring({
    frame: frame - 4,
    fps,
    config: { damping: 15, stiffness: 130, mass: 0.85 },
  });
  const translateY = interpolate(titleSpring, [0, 1], [44, 0]);
  const sweepPos = interpolate(frame, [16, 82], [-35, 145], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONES.cardLeft,
        bottom: SAFE_ZONES.cardBottom, // Strictly bottom: 520px
        width: SAFE_ZONES.cardMaxWidth, // Right margin = 272px >= 140px
        pointerEvents: "none",
        opacity,
        transform: `translateY(${translateY}px)`,
        zIndex: 40,
      }}
    >
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 30,
          padding: "26px 28px",
          background:
            "linear-gradient(150deg, rgba(10, 20, 38, 0.88) 0%, rgba(6, 12, 24, 0.92) 100%)",
          border: "1.5px solid rgba(245, 196, 81, 0.52)",
          boxShadow:
            "0 24px 60px rgba(0, 0, 0, 0.68), 0 0 36px rgba(245, 196, 81, 0.16)",
        }}
      >
        {/* Eyebrow Pill */}
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 9,
            padding: "8px 18px",
            borderRadius: 999,
            background: "rgba(245, 196, 81, 0.14)",
            border: "1px solid rgba(245, 196, 81, 0.48)",
            marginBottom: 16,
          }}
        >
          <Navigation
            size={17}
            color={config.theme.primaryGold}
            strokeWidth={2.5}
          />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 16,
              fontWeight: 800,
              letterSpacing: "0.18em",
              color: config.theme.brightGold,
            }}
          >
            {config.hook.eyebrow}
          </span>
        </div>

        {/* Main Title with Horizontal Light Sweep */}
        <div style={{ position: "relative" }}>
          <h1
            style={{
              margin: 0,
              fontFamily: FONTS.display,
              fontSize: 54,
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: "0.02em",
              backgroundImage:
                "linear-gradient(180deg, #FFFFFF 0%, #FFF7DC 58%, #EBB949 100%)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
              filter: "drop-shadow(0 8px 20px rgba(0, 0, 0, 0.78))",
            }}
          >
            {config.hook.title}
          </h1>
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              fontFamily: FONTS.display,
              fontSize: 54,
              fontWeight: 900,
              lineHeight: 1.12,
              letterSpacing: "0.02em",
              backgroundImage: `linear-gradient(112deg, transparent ${sweepPos - 18}%, rgba(255, 255, 255, 0.94) ${sweepPos}%, transparent ${sweepPos + 18}%)`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
              mixBlendMode: "screen",
            }}
          >
            {config.hook.title}
          </div>
        </div>

        {/* Subtitle: (LỊCH TRÌNH THỰC TẾ) */}
        <div
          style={{
            marginTop: 12,
            fontFamily: FONTS.display,
            fontSize: 28,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: config.theme.accentCyan,
          }}
        >
          {config.hook.subtitle}
        </div>

        {/* 6-stop Route Teaser */}
        <p
          style={{
            margin: "12px 0 0 0",
            fontFamily: FONTS.body,
            fontSize: 18,
            fontWeight: 500,
            color: "rgba(226, 232, 240, 0.88)",
            lineHeight: 1.4,
          }}
        >
          {config.hook.note}
        </p>
      </div>
    </div>
  );
};
