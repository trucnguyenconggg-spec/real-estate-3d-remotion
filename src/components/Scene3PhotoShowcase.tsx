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
import { Camera } from "lucide-react";
import type { RealEstateConfig } from "../types/config";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface Scene3PhotoShowcaseProps {
  config: RealEstateConfig;
}

export const Scene3PhotoShowcase: React.FC<Scene3PhotoShowcaseProps> = ({
  config,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const { start, end } = TIMELINE.scene3;
  const photos = config.showcase.photos;
  const totalDuration = end - start;
  const perCardDuration = totalDuration / Math.max(1, photos.length);

  // Master scene visibility
  const sceneOpacity = interpolate(
    frame,
    [start - 8, start + 16, end - 18, end + 8],
    [0, 1, 1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  if (sceneOpacity <= 0.005 || photos.length === 0) {
    return null;
  }

  const headerSpring = spring({
    frame: frame - start,
    fps,
    config: { damping: 16, stiffness: 120 },
  });
  const headerTranslateY = interpolate(headerSpring, [0, 1], [-32, 0]);

  const localSceneFrame = Math.max(0, frame - start);
  const activeIndex = Math.min(
    photos.length - 1,
    Math.floor(localSceneFrame / perCardDuration)
  );

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: sceneOpacity,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      {/* Top Editorial Header */}
      <div
        style={{
          marginTop: 112,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          transform: `translateY(${headerTranslateY}px)`,
          opacity: headerSpring,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 24px",
            borderRadius: 999,
            background: "rgba(245, 196, 81, 0.14)",
            border: "1px solid rgba(245, 196, 81, 0.45)",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            marginBottom: 18,
          }}
        >
          <Camera size={18} color={config.theme.primaryGold} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 19,
              fontWeight: 700,
              letterSpacing: "0.26em",
              color: config.theme.brightGold,
            }}
          >
            {config.showcase.headerBadge}
          </span>
        </div>

        <h2
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 58,
            fontWeight: 800,
            letterSpacing: "0.03em",
            color: "#FFFFFF",
            textShadow: "0 12px 34px rgba(0, 0, 0, 0.72)",
          }}
        >
          {config.showcase.headerTitle}
        </h2>
      </div>

      {/* 3D Perspective Gallery Stage */}
      <div
        style={{
          position: "relative",
          width: 940,
          height: 1120,
          marginTop: 58,
          perspective: 1650,
          perspectiveOrigin: "50% 45%",
        }}
      >
        {photos.map((photo, idx) => {
          const cardStart = start + idx * perCardDuration;
          const cardEnd = cardStart + perCardDuration;
          const localF = frame - cardStart;

          // Keep card mounted slightly before enter and slightly after exit for silky layered overlap
          if (localF < -12 || frame > cardEnd + 28) {
            return null;
          }

          const enterSpring = spring({
            frame: Math.max(0, localF),
            fps,
            config: { damping: 15, stiffness: 95, mass: 0.95 },
          });

          const exitProgress = interpolate(
            frame,
            [cardEnd - 14, cardEnd + 16],
            [0, 1],
            { ...clamp, easing: Easing.bezier(0.4, 0, 0.2, 1) }
          );

          // Alternate entrance direction & subtle 3D tilt angle for dynamic depth
          const dir = idx % 2 === 0 ? 1 : -1;

          const translateX =
            interpolate(enterSpring, [0, 1], [dir * 340, 0]) -
            exitProgress * dir * 180;
          const translateY =
            interpolate(enterSpring, [0, 1], [110, 0]) - exitProgress * 120;
          const translateZ =
            interpolate(enterSpring, [0, 1], [-220, 0]) - exitProgress * 260;

          // Gentle floating 3D parallax tilt during showcase
          const idleTiltY = Math.sin((localF / 30) * 1.15) * 4.5 + dir * 5.5;
          const idleTiltX = Math.cos((localF / 30) * 0.95) * 2.2 + 2.5;

          const rotateY =
            interpolate(enterSpring, [0, 1], [dir * -24, idleTiltY]) +
            exitProgress * dir * 16;
          const rotateX =
            interpolate(enterSpring, [0, 1], [12, idleTiltX]) -
            exitProgress * 8;

          const cardOpacity =
            interpolate(localF, [0, 14], [0, 1], clamp) * (1 - exitProgress);
          const cardScale =
            interpolate(enterSpring, [0, 1], [0.88, 1]) *
            (1 - exitProgress * 0.12);

          // Dramatic diagonal light sweep across the glass border & photo surface
          const borderSweep = interpolate(
            localF,
            [12, 68],
            [-45, 165],
            { ...clamp, easing: Easing.inOut(Easing.quad) }
          );

          // Slow Ken Burns cinematic zoom inside the image
          const imgScale = interpolate(localF, [0, perCardDuration], [1.02, 1.1], clamp);

          return (
            <div
              key={photo.src}
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transformStyle: "preserve-3d",
                opacity: cardOpacity,
                transform: `translate3d(${translateX}px, ${translateY}px, ${translateZ}px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${cardScale})`,
                zIndex: 20 + idx,
              }}
            >
              {/* Outer Glowing Glass Bezel with Animated Light Sweep on Border */}
              <div
                style={{
                  position: "relative",
                  width: 900,
                  padding: 3,
                  borderRadius: 40,
                  background: `linear-gradient(125deg, rgba(255, 255, 255, 0.36) 0%, rgba(245, 196, 81, 0.25) ${Math.max(0, borderSweep - 22)}%, rgba(255, 248, 220, 0.98) ${borderSweep}%, rgba(245, 196, 81, 0.45) ${borderSweep + 14}%, rgba(255, 255, 255, 0.14) 100%)`,
                  boxShadow:
                    "0 42px 96px rgba(0, 0, 0, 0.72), 0 0 54px rgba(245, 196, 81, 0.18)",
                }}
              >
                {/* Inner Frosted Glass Card Surface */}
                <div
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    borderRadius: 37,
                    background:
                      "linear-gradient(160deg, rgba(16, 26, 46, 0.88) 0%, rgba(8, 14, 28, 0.92) 100%)",
                    backdropFilter: "blur(26px)",
                    WebkitBackdropFilter: "blur(26px)",
                    padding: 24,
                  }}
                >
                  {/* Photo Viewport (4:3 Cinema Frame) */}
                  <div
                    style={{
                      position: "relative",
                      width: "100%",
                      height: 640,
                      borderRadius: 26,
                      overflow: "hidden",
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                    }}
                  >
                    <Img
                      src={staticFile(photo.src)}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        transform: `scale(${imgScale})`,
                      }}
                    />

                    {/* Subtle editorial bottom vignette on photo */}
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        background:
                          "linear-gradient(180deg, rgba(6, 11, 20, 0.08) 0%, rgba(6, 11, 20, 0) 55%, rgba(6, 11, 20, 0.56) 100%)",
                      }}
                    />

                    {/* Floating Glass Tag Chip (Top-Left of Photo) */}
                    <div
                      style={{
                        position: "absolute",
                        top: 24,
                        left: 24,
                        padding: "10px 20px",
                        borderRadius: 999,
                        background: "rgba(9, 16, 30, 0.68)",
                        backdropFilter: "blur(16px)",
                        WebkitBackdropFilter: "blur(16px)",
                        border: "1px solid rgba(245, 196, 81, 0.58)",
                        fontFamily: FONTS.display,
                        fontSize: 17,
                        fontWeight: 700,
                        letterSpacing: "0.18em",
                        color: config.theme.brightGold,
                      }}
                    >
                      {photo.tag}
                    </div>

                    {/* Frame Index Counter Chip (Top-Right of Photo) */}
                    <div
                      style={{
                        position: "absolute",
                        top: 24,
                        right: 24,
                        padding: "9px 18px",
                        borderRadius: 999,
                        background: "rgba(9, 16, 30, 0.62)",
                        backdropFilter: "blur(14px)",
                        WebkitBackdropFilter: "blur(14px)",
                        border: "1px solid rgba(255, 255, 255, 0.22)",
                        fontFamily: FONTS.display,
                        fontSize: 17,
                        fontWeight: 700,
                        letterSpacing: "0.14em",
                        color: "#F8FAFC",
                      }}
                    >
                      0{idx + 1} / 0{photos.length}
                    </div>
                  </div>

                  {/* Concise Luxury Caption Footer inside Glass Card */}
                  <div style={{ padding: "28px 14px 12px 14px" }}>
                    <h3
                      style={{
                        margin: 0,
                        fontFamily: FONTS.display,
                        fontSize: 36,
                        fontWeight: 800,
                        color: "#FFFFFF",
                        letterSpacing: "0.01em",
                        lineHeight: 1.2,
                      }}
                    >
                      {photo.title}
                    </h3>
                    <p
                      style={{
                        margin: "12px 0 0 0",
                        fontFamily: FONTS.body,
                        fontSize: 24,
                        fontWeight: 400,
                        color: "rgba(226, 232, 240, 0.86)",
                        lineHeight: 1.48,
                      }}
                    >
                      {photo.caption}
                    </p>
                  </div>

                  {/* Diagonal Specular Glass Glare Sweep across entire card */}
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      pointerEvents: "none",
                      background: `linear-gradient(118deg, transparent ${borderSweep - 16}%, rgba(255, 255, 255, 0.22) ${borderSweep}%, transparent ${borderSweep + 16}%)`,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Sleek Progress Indicator Dots */}
      <div
        style={{
          position: "absolute",
          bottom: 120,
          display: "flex",
          alignItems: "center",
          gap: 14,
        }}
      >
        {photos.map((photo, idx) => {
          const isActive = idx === activeIndex;
          return (
            <div
              key={photo.src}
              style={{
                width: isActive ? 68 : 16,
                height: 10,
                borderRadius: 99,
                backgroundColor: isActive
                  ? config.theme.primaryGold
                  : "rgba(255, 255, 255, 0.28)",
                boxShadow: isActive
                  ? `0 0 18px ${config.theme.primaryGold}`
                  : "none",
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
