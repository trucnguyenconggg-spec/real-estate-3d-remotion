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
import { Clock } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface StopPhotoCardProps {
  config: TravelRouteConfig;
}

export const StopPhotoCard: React.FC<StopPhotoCardProps> = ({ config }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div
      style={{
        position: "absolute",
        left: 52,
        right: 52,
        bottom: 84,
        height: 675,
        perspective: 1500,
        pointerEvents: "none",
        zIndex: 35,
      }}
    >
      {config.stops.map((stop, idx) => {
        const sched = TIMELINE.stops[idx];
        const localIn = frame - sched.cardInFrame;
        if (localIn < -6 || frame > sched.cardOutFrame + 18) {
          return null;
        }

        const enterSpring = spring({
          frame: Math.max(0, localIn),
          fps,
          config: { damping: 14, stiffness: 135, mass: 0.82 },
        });

        const exitProgress = interpolate(
          frame,
          [sched.cardOutFrame, sched.cardOutFrame + 14],
          [0, 1],
          { ...clamp, easing: Easing.bezier(0.4, 0, 0.2, 1) }
        );

        const translateY =
          interpolate(enterSpring, [0, 1], [110, 0]) + exitProgress * 70;
        const scale =
          interpolate(enterSpring, [0, 1], [0.9, 1]) * (1 - exitProgress * 0.08);
        const rotateX =
          interpolate(enterSpring, [0, 1], [10, 2.2]) - exitProgress * 6;
        const rotateY = Math.sin((localIn / 30) * 1.05) * 2.2;

        const opacity =
          interpolate(localIn, [0, 10], [0, 1], clamp) * (1 - exitProgress);

        // Diagonal specular light sweep along the glass border & surface
        const sheenPos = interpolate(localIn, [8, 56], [-40, 165], {
          ...clamp,
          easing: Easing.inOut(Easing.quad),
        });

        // Gentle Ken Burns zoom on the authentic Wikimedia photo
        const visibleDur = Math.max(30, sched.cardOutFrame - sched.cardInFrame);
        const imgScale = interpolate(localIn, [0, visibleDur], [1.01, 1.09], clamp);

        return (
          <div
            key={stop.id}
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              opacity,
              transform: `translateY(${translateY}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(${scale})`,
              transformStyle: "preserve-3d",
            }}
          >
            {/* Glowing Frosted Glass Outer Bezel with Animated Border Light Sweep */}
            <div
              style={{
                width: "100%",
                padding: 2.5,
                borderRadius: 36,
                background: `linear-gradient(125deg, rgba(255, 255, 255, 0.34) 0%, ${stop.color}55 ${Math.max(0, sheenPos - 22)}%, rgba(255, 250, 232, 0.96) ${sheenPos}%, ${stop.color}66 ${sheenPos + 14}%, rgba(255, 255, 255, 0.14) 100%)`,
                boxShadow: `0 32px 76px rgba(0, 0, 0, 0.68), 0 0 42px ${stop.color}24`,
              }}
            >
              {/* Frosted Glass Card Container */}
              <div
                style={{
                  position: "relative",
                  overflow: "hidden",
                  borderRadius: 33.5,
                  background:
                    "linear-gradient(155deg, rgba(13, 24, 44, 0.86) 0%, rgba(7, 13, 26, 0.92) 100%)",
                  padding: 18,
                  boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.22)",
                }}
              >
                {/* Real Wikimedia Photograph Viewport */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: 446,
                    borderRadius: 24,
                    overflow: "hidden",
                    border: "1px solid rgba(255, 255, 255, 0.16)",
                  }}
                >
                  <Img
                    src={staticFile(stop.image)}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      transform: `scale(${imgScale})`,
                    }}
                  />

                  {/* Subtle Photo Bottom Scrim for Credit Legibility */}
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      background:
                        "linear-gradient(180deg, rgba(6, 12, 24, 0.12) 0%, rgba(6, 12, 24, 0) 52%, rgba(6, 12, 24, 0.62) 100%)",
                    }}
                  />

                  {/* Top-Left Leg Pill */}
                  <div
                    style={{
                      position: "absolute",
                      top: 18,
                      left: 18,
                      padding: "8px 18px",
                      borderRadius: 999,
                      background: "rgba(8, 16, 32, 0.78)",
                      border: `1px solid ${stop.color}AA`,
                      fontFamily: FONTS.display,
                      fontSize: 16,
                      fontWeight: 800,
                      letterSpacing: "0.16em",
                      color: stop.color,
                    }}
                  >
                    {stop.legBadge}
                  </div>

                  {/* Top-Right Time Pill */}
                  <div
                    style={{
                      position: "absolute",
                      top: 18,
                      right: 18,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      padding: "8px 16px",
                      borderRadius: 999,
                      background: "rgba(8, 16, 32, 0.78)",
                      border: "1px solid rgba(255, 255, 255, 0.24)",
                      fontFamily: FONTS.display,
                      fontSize: 17,
                      fontWeight: 800,
                      color: "#FFFFFF",
                    }}
                  >
                    <Clock size={16} color={stop.color} strokeWidth={2.5} />
                    {stop.time}
                  </div>

                  {/* Bottom-Right Small Source Attribution: Ảnh: Wikimedia */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: 14,
                      right: 16,
                      padding: "5px 13px",
                      borderRadius: 999,
                      background: "rgba(6, 12, 24, 0.72)",
                      border: "1px solid rgba(255, 255, 255, 0.18)",
                      fontFamily: FONTS.body,
                      fontSize: 15,
                      fontWeight: 500,
                      color: "rgba(226, 232, 240, 0.9)",
                      letterSpacing: "0.02em",
                    }}
                  >
                    {stop.imageCredit}
                  </div>
                </div>

                {/* Editorial Stop Title & Schedule Caption */}
                <div style={{ padding: "20px 14px 10px 14px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 14,
                    }}
                  >
                    <h2
                      style={{
                        margin: 0,
                        fontFamily: FONTS.display,
                        fontSize: 38,
                        fontWeight: 800,
                        color: "#FFFFFF",
                        lineHeight: 1.15,
                        letterSpacing: "0.01em",
                      }}
                    >
                      {stop.name}
                    </h2>

                    <span
                      style={{
                        fontFamily: FONTS.display,
                        fontSize: 18,
                        fontWeight: 800,
                        color: stop.color,
                        letterSpacing: "0.1em",
                        flexShrink: 0,
                      }}
                    >
                      0{stop.order} / 05
                    </span>
                  </div>

                  <p
                    style={{
                      margin: "10px 0 0 0",
                      fontFamily: FONTS.body,
                      fontSize: 26,
                      fontWeight: 600,
                      color: config.theme.brightGold,
                      lineHeight: 1.35,
                    }}
                  >
                    {stop.caption}
                  </p>
                </div>

                {/* Soft Diagonal Glass Glare Sweep */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    background: `linear-gradient(118deg, transparent ${sheenPos - 15}%, rgba(255, 255, 255, 0.16) ${sheenPos}%, transparent ${sheenPos + 15}%)`,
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
