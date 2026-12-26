import React, { useMemo } from "react";
import {
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Navigation } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { buildTimeline, clamp, SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface HookOverlayProps {
  config: TravelRouteConfig;
}

/**
 * Hook Overlay:
 * - When hook.visualType === "photo" (e.g. Cù Lao Mái Nhà): opens the first 3 seconds
 *   with a full-screen real close-up photograph + smooth subtle Ken Burns zoom, then
 *   crossfades seamlessly into the 3D MapLibre flight from mainland to island.
 * - When hook.visualType === "map" (default V2.5): keeps the exact Zone 3 glass card
 *   over the panoramic 3D satellite coastline.
 */
export const HookOverlay: React.FC<HookOverlayProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeline = useMemo(() => buildTimeline(config), [config]);

  const { start, end } = timeline.hook;
  const isPhotoHook =
    config.hook.visualType === "photo" && Boolean(config.hook.image);

  // For photo hook, allow a clean 14-frame crossfade out into the 3D map after second 3
  const fadeOutEnd = isPhotoHook ? end + 12 : end;
  const fadeOutStart = isPhotoHook ? end - 8 : end - 14;

  const opacity = interpolate(
    frame,
    [start, start + 10, fadeOutStart, fadeOutEnd],
    [isPhotoHook ? 1 : 0, 1, 1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  if (opacity <= 0.005) return null;

  const titleSpring = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 15, stiffness: 130, mass: 0.85 },
  });
  const translateY = interpolate(titleSpring, [0, 1], [44, 0]);
  const sweepPos = interpolate(frame, [12, Math.max(40, end - 8)], [-35, 145], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });

  // Smooth subtle zoom on the close-up real photograph during the 3-second photo hook
  const photoScale = interpolate(frame, [start, fadeOutEnd], [1.0, 1.075], {
    ...clamp,
    easing: Easing.out(Easing.quad),
  });

  const cardOpacity = interpolate(
    frame,
    [start + 2, start + 14, fadeOutStart, fadeOutEnd],
    [0, 1, 1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  return (
    <>
      {/* Full-Screen Real Close-Up Photo Hook (0–3s) before revealing the 3D Map */}
      {isPhotoHook && config.hook.image ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            opacity,
            pointerEvents: "none",
            zIndex: 38,
            backgroundColor: config.theme.darkBg,
          }}
        >
          <Img
            src={staticFile(config.hook.image)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${photoScale.toFixed(4)})`,
              transformOrigin: "50% 52%",
            }}
          />

          {/* Cinematic Vignette Scrim keeping water vivid in the center & text crisp in Safe Zones */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(180deg, rgba(4, 10, 22, 0.58) 0%, rgba(4, 10, 22, 0.12) 26%, rgba(4, 10, 22, 0.08) 48%, rgba(4, 10, 22, 0.72) 76%, rgba(4, 10, 22, 0.92) 100%)",
            }}
          />

          {/* Subtle Photo Credit */}
          {config.hook.imageCredit ? (
            <div
              style={{
                position: "absolute",
                top: SAFE_ZONES.topHudY + 62,
                right: 48,
                padding: "5px 12px",
                borderRadius: 999,
                background: "rgba(6, 12, 24, 0.68)",
                border: "1px solid rgba(255, 255, 255, 0.18)",
                fontFamily: FONTS.body,
                fontSize: 13,
                fontWeight: 500,
                color: "rgba(226, 232, 240, 0.9)",
              }}
            >
              {config.hook.imageCredit}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Zone 3 Hook Title Card (strictly bottom: 520px, left 48px, width 760px) */}
      <div
        style={{
          position: "absolute",
          left: SAFE_ZONES.cardLeft,
          bottom: SAFE_ZONES.cardBottom,
          width: SAFE_ZONES.cardMaxWidth,
          pointerEvents: "none",
          opacity: cardOpacity,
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
              "linear-gradient(150deg, rgba(10, 20, 38, 0.86) 0%, rgba(6, 12, 24, 0.92) 100%)",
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

          {/* Subtitle */}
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

          {/* Route Teaser */}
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
    </>
  );
};
