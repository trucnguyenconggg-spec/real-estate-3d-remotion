import React from "react";
import {
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Clock, Sparkles } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { buildTimeline, clamp, SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface StopPhotoCardProps {
  config: TravelRouteConfig;
}

/**
 * Zone 3 (Anti-Overlap Safe Area):
 * - bottom: 520px (sits strictly between y ≈ 1005px and y = 1400px)
 * - left: 48px, width: 760px (leaves 272px right margin >= 140px for Reels/TikTok buttons)
 * - Never intrudes into Zone 2 map window (top 320..980px) or Zone 4 subtitle (bottom 400px).
 */
export const StopPhotoCard: React.FC<StopPhotoCardProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeline = React.useMemo(() => buildTimeline(config), [config]);

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_ZONES.cardLeft,
        bottom: SAFE_ZONES.cardBottom, // Strictly bottom: 520px
        width: SAFE_ZONES.cardMaxWidth, // Strictly <= 760px (right margin = 272px >= 140px)
        perspective: 1400,
        pointerEvents: "none",
        zIndex: 35,
      }}
    >
      {config.stops.map((stop, idx) => {
        const sched = timeline.stops[idx];
        if (!sched) return null;
        const localIn = frame - sched.cardInFrame;
        const exitEnd = Math.min(sched.legEnd, sched.cardOutFrame + 10);
        if (localIn < -2 || frame > exitEnd) {
          return null;
        }

        const enterSpring = spring({
          frame: Math.max(0, localIn),
          fps,
          config: { damping: 14, stiffness: 140, mass: 0.8 },
        });

        const exitProgress = interpolate(
          frame,
          [sched.cardOutFrame, exitEnd],
          [0, 1],
          { ...clamp, easing: Easing.bezier(0.4, 0, 0.2, 1) }
        );

        const translateX =
          interpolate(enterSpring, [0, 1], [-86, 0]) - exitProgress * 64;
        const scale =
          interpolate(enterSpring, [0, 1], [0.92, 1]) * (1 - exitProgress * 0.06);
        const rotateY =
          interpolate(enterSpring, [0, 1], [-8, 1.8]) - exitProgress * 4;
        const opacity =
          interpolate(localIn, [0, 9], [0, 1], clamp) * (1 - exitProgress);

        // Diagonal specular light sweep across the glass bezel
        const sheenPos = interpolate(localIn, [6, 50], [-40, 165], {
          ...clamp,
          easing: Easing.inOut(Easing.quad),
        });

        // Anti-static micro-motion: smooth 5% Ken Burns zoom on the real photograph
        const visibleDur = Math.max(24, sched.cardOutFrame - sched.cardInFrame);
        const imgScale = interpolate(
          localIn,
          [0, visibleDur],
          [1.0, 1.05],
          clamp
        );

        const photoHeight = stop.tip ? 216 : 244;

        return (
          <div
            key={stop.id}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              opacity,
              transform: `translateX(${translateX}px) rotateY(${rotateY}deg) scale(${scale})`,
              transformOrigin: "0% 100%",
              transformStyle: "preserve-3d",
            }}
          >
            {/* Glowing Frosted Glass Bezel */}
            <div
              style={{
                width: "100%",
                padding: 2.5,
                borderRadius: 30,
                background: `linear-gradient(125deg, rgba(255, 255, 255, 0.36) 0%, ${stop.color}66 ${Math.max(0, sheenPos - 20)}%, rgba(255, 250, 232, 0.96) ${sheenPos}%, ${stop.color}66 ${sheenPos + 14}%, rgba(255, 255, 255, 0.14) 100%)`,
                boxShadow: `0 24px 58px rgba(0, 0, 0, 0.68), 0 0 34px ${stop.color}28`,
              }}
            >
              {/* Frosted Glass Card Surface */}
              <div
                style={{
                  position: "relative",
                  overflow: "hidden",
                  borderRadius: 27.5,
                  background:
                    "linear-gradient(155deg, rgba(13, 24, 44, 0.88) 0%, rgba(7, 13, 26, 0.94) 100%)",
                  padding: 14,
                  boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.22)",
                }}
              >
                {/* Real Photograph Viewport with 5% Ken Burns Zoom */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: photoHeight,
                    borderRadius: 20,
                    overflow: "hidden",
                    border: "1px solid rgba(255, 255, 255, 0.18)",
                  }}
                >
                  <Img
                    src={staticFile(stop.image)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      transform: `scale(${imgScale.toFixed(4)})`,
                    }}
                  />

                  {/* Subtle Photo Bottom Scrim */}
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(180deg, rgba(6, 12, 24, 0.14) 0%, rgba(6, 12, 24, 0) 52%, rgba(6, 12, 24, 0.66) 100%)",
                    }}
                  />

                  {/* Top-Left Leg Pill */}
                  <div
                    style={{
                      position: "absolute",
                      top: 12,
                      left: 12,
                      padding: "6px 14px",
                      borderRadius: 999,
                      background: "rgba(8, 16, 32, 0.82)",
                      border: `1px solid ${stop.color}AA`,
                      fontFamily: FONTS.display,
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: "0.14em",
                      color: stop.color,
                    }}
                  >
                    {stop.legBadge}
                  </div>

                  {/* Top-Right Time Pill */}
                  <div
                    style={{
                      position: "absolute",
                      top: 12,
                      right: 12,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 14px",
                      borderRadius: 999,
                      background: "rgba(8, 16, 32, 0.82)",
                      border: "1px solid rgba(255, 255, 255, 0.24)",
                      fontFamily: FONTS.display,
                      fontSize: 15,
                      fontWeight: 800,
                      color: "#FFFFFF",
                    }}
                  >
                    <Clock size={14} color={stop.color} strokeWidth={2.5} />
                    {stop.time}
                  </div>

                  {/* Bottom-Right Photo Attribution */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: 10,
                      right: 12,
                      padding: "4px 11px",
                      borderRadius: 999,
                      background: "rgba(6, 12, 24, 0.74)",
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                      fontFamily: FONTS.body,
                      fontSize: 13,
                      fontWeight: 500,
                      color: "rgba(226, 232, 240, 0.9)",
                    }}
                  >
                    {stop.imageCredit}
                  </div>
                </div>

                {/* Place Name + Caption + Highlighted Local Tip (for Cầu An Hải) */}
                <div style={{ padding: "14px 8px 4px 8px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <h2
                      style={{
                        margin: 0,
                        fontFamily: FONTS.display,
                        fontSize: 31,
                        fontWeight: 800,
                        color: "#FFFFFF",
                        lineHeight: 1.15,
                      }}
                    >
                      {stop.name}
                    </h2>

                    <span
                      style={{
                        fontFamily: FONTS.display,
                        fontSize: 16,
                        fontWeight: 800,
                        color: stop.color,
                        letterSpacing: "0.08em",
                        flexShrink: 0,
                      }}
                    >
                      {String(idx + 1).padStart(2, "0")} /{" "}
                      {String(config.stops.length).padStart(2, "0")}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: "7px 0 0 0",
                      fontFamily: FONTS.body,
                      fontSize: 22,
                      fontWeight: 600,
                      color: config.theme.brightGold,
                      lineHeight: 1.3,
                    }}
                  >
                    {stop.caption}
                  </p>

                  {stop.tip ? (
                    <div
                      style={{
                        marginTop: 10,
                        padding: "9px 14px",
                        borderRadius: 14,
                        background: "rgba(245, 158, 11, 0.16)",
                        border: "1px solid rgba(245, 158, 11, 0.58)",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Sparkles
                        size={16}
                        color={config.theme.primaryGold}
                        style={{ flexShrink: 0 }}
                      />
                      <span
                        style={{
                          fontFamily: FONTS.body,
                          fontSize: 18,
                          fontWeight: 700,
                          color: "#FEF3C7",
                          lineHeight: 1.3,
                        }}
                      >
                        {stop.tip}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Specular Glass Glare Sweep */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    background: `linear-gradient(118deg, transparent ${sheenPos - 15}%, rgba(255, 255, 255, 0.15) ${sheenPos}%, transparent ${sheenPos + 15}%)`,
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
