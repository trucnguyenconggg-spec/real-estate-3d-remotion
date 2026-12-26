import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Navigation } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface HookOverlayProps {
  config: TravelRouteConfig;
}

export const HookOverlay: React.FC<HookOverlayProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { start, end } = TIMELINE.hook;
  const opacity = interpolate(
    frame,
    [start + 4, start + 22, end - 20, end],
    [0, 1, 1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  if (opacity <= 0.005) return null;

  const titleSpring = spring({
    frame: frame - 8,
    fps,
    config: { damping: 16, stiffness: 118, mass: 0.9 },
  });
  const translateY = interpolate(titleSpring, [0, 1], [48, 0]);

  const sweepPos = interpolate(frame, [24, 92], [-35, 145], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });

  const dividerWidth = interpolate(frame, [16, 52], [0, 320], {
    ...clamp,
    easing: Easing.out(Easing.exp),
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 48,
        right: 48,
        bottom: 190,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        pointerEvents: "none",
        opacity,
        transform: `translateY(${translateY}px)`,
        zIndex: 40,
      }}
    >
      {/* Eyebrow Badge */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "11px 26px",
          borderRadius: 999,
          background: "rgba(9, 17, 34, 0.74)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          border: "1px solid rgba(245, 196, 81, 0.5)",
          boxShadow: "0 14px 34px rgba(0, 0, 0, 0.48)",
          marginBottom: 22,
        }}
      >
        <Navigation size={19} color={config.theme.primaryGold} strokeWidth={2.5} />
        <span
          style={{
            fontFamily: FONTS.display,
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: "0.22em",
            color: config.theme.brightGold,
          }}
        >
          {config.hook.eyebrow}
        </span>
      </div>

      {/* Main Sculptural Title with Drop Shadow + Horizontal Light Sweep */}
      <div style={{ position: "relative", display: "inline-block" }}>
        <h1
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 104,
            fontWeight: 900,
            lineHeight: 1.04,
            letterSpacing: "0.04em",
            backgroundImage:
              "linear-gradient(180deg, #FFFFFF 0%, #FFF7DC 58%, #EBB949 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            filter: "drop-shadow(0 14px 30px rgba(0, 0, 0, 0.85))",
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
            fontSize: 104,
            fontWeight: 900,
            lineHeight: 1.04,
            letterSpacing: "0.04em",
            backgroundImage: `linear-gradient(112deg, transparent ${sweepPos - 18}%, rgba(255, 255, 255, 0.95) ${sweepPos}%, transparent ${sweepPos + 18}%)`,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
            mixBlendMode: "screen",
          }}
        >
          {config.hook.title}
        </div>
      </div>

      {/* Expanding Gold Hairline */}
      <div
        style={{
          width: dividerWidth,
          height: 3,
          marginTop: 18,
          marginBottom: 22,
          borderRadius: 99,
          background: `linear-gradient(90deg, transparent 0%, ${config.theme.primaryGold} 30%, #FFFFFF 50%, ${config.theme.primaryGold} 70%, transparent 100%)`,
          boxShadow: `0 0 18px ${config.theme.primaryGold}`,
        }}
      />

      {/* Subtitle Pill: ĐI 1 LÈO KHÔNG NGƯỢC ĐƯỜNG */}
      <div
        style={{
          padding: "16px 34px",
          borderRadius: 22,
          background:
            "linear-gradient(135deg, rgba(16, 28, 52, 0.82) 0%, rgba(8, 16, 30, 0.86) 100%)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: "1.5px solid rgba(255, 255, 255, 0.24)",
          boxShadow: "0 18px 46px rgba(0, 0, 0, 0.55)",
        }}
      >
        <span
          style={{
            fontFamily: FONTS.display,
            fontSize: 36,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: "#FFFFFF",
            textShadow: "0 4px 16px rgba(0, 0, 0, 0.7)",
          }}
        >
          {config.hook.subtitle}
        </span>
      </div>

      {/* Subtle Route Teaser Line */}
      <p
        style={{
          margin: "20px 0 0 0",
          fontFamily: FONTS.body,
          fontSize: 21,
          fontWeight: 500,
          color: "rgba(226, 232, 240, 0.9)",
          textShadow: "0 4px 16px rgba(0, 0, 0, 0.9)",
          letterSpacing: "0.02em",
        }}
      >
        {config.hook.note}
      </p>
    </div>
  );
};
