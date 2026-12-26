import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { MapPin } from "lucide-react";
import type { RealEstateConfig } from "../types/config";
import type { MapProjectionSnapshot } from "./MapScene3D";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface Scene1FlyInProps {
  config: RealEstateConfig;
  projection: MapProjectionSnapshot;
}

export const Scene1FlyIn: React.FC<Scene1FlyInProps> = ({
  config,
  projection,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Keep radar gently pulsing into early Scene 2 before fading cleanly
  const radarVisibility = interpolate(
    frame,
    [TIMELINE.scene1.radarStart, TIMELINE.scene1.radarStart + 18, TIMELINE.scene2.end - 25, TIMELINE.scene2.end],
    [0, 1, 0.85, 0],
    clamp
  );

  // Scene 1 title & HUD fade out smoothly as Scene 2 starts
  const scene1UiOpacity = interpolate(
    frame,
    [TIMELINE.scene1.end - 22, TIMELINE.scene1.end + 8],
    [1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  // Subtle HUD telemetry visible during the high-altitude dive
  const hudOpacity = interpolate(
    frame,
    [6, 22, TIMELINE.scene1.end - 24, TIMELINE.scene1.end],
    [0, 1, 1, 0],
    clamp
  );

  // Title spring entrance upon touchdown
  const titleSpring = spring({
    frame: frame - TIMELINE.scene1.titleStart,
    fps,
    config: { damping: 16, stiffness: 115, mass: 0.9 },
  });

  const titleTranslateY = interpolate(titleSpring, [0, 1], [54, 0]);
  const titleOpacity = interpolate(
    frame,
    [TIMELINE.scene1.titleStart, TIMELINE.scene1.titleStart + 18],
    [0, 1],
    clamp
  );

  // Horizontal After Effects light-sweep across the giant title
  const sweepProgress = interpolate(
    frame,
    [TIMELINE.scene1.titleStart + 16, TIMELINE.scene1.titleStart + 68],
    [-40, 145],
    { ...clamp, easing: Easing.inOut(Easing.quad) }
  );

  // Secondary gentle glint sweep near end of Scene 1
  const sweep2Progress = interpolate(
    frame,
    [TIMELINE.scene1.titleStart + 58, TIMELINE.scene1.titleStart + 98],
    [-40, 145],
    { ...clamp, easing: Easing.inOut(Easing.quad) }
  );

  // Hairline rule expansion
  const dividerWidth = interpolate(
    frame,
    [TIMELINE.scene1.titleStart + 10, TIMELINE.scene1.titleStart + 42],
    [0, 260],
    { ...clamp, easing: Easing.out(Easing.exp) }
  );

  // Vertical glowing light pillar rising above the 3D parcel
  const beaconOpacity = interpolate(
    frame,
    [TIMELINE.scene1.extrusionStart + 16, TIMELINE.scene1.extrusionEnd, TIMELINE.scene2.end - 20, TIMELINE.scene2.end],
    [0, 0.85, 0.55, 0],
    clamp
  );

  // Live interpolated altitude readout for cinematic aerospace feel
  const altitudeMeters = Math.round(
    interpolate(
      frame,
      [0, TIMELINE.scene1.flyInEnd],
      [4850, 165],
      { ...clamp, easing: Easing.bezier(0.22, 1, 0.36, 1) }
    )
  );

  // 3 staggered repeating radar waves on the 3D ground plane
  const radarWaves = [0, 1, 2].map((idx) => {
    const cycleLen = 68;
    const localF = frame - TIMELINE.scene1.radarStart - idx * 22;
    if (localF < 0) return { scale: 0, opacity: 0 };
    const t = (localF % cycleLen) / cycleLen;
    const eased = Easing.out(Easing.cubic)(t);
    const scale = 0.25 + eased * 3.1;
    const opacity = (1 - eased) * 0.92;
    return { scale, opacity };
  });

  // Extrusion progress for glowing 3D holographic wireframe overlay
  const prismVisibility = interpolate(
    frame,
    [TIMELINE.scene1.extrusionStart, TIMELINE.scene1.extrusionEnd, TIMELINE.scene2.end - 25, TIMELINE.scene2.end],
    [0, 1, 0.9, 0],
    clamp
  );

  const hasParcelPoly =
    projection.ready &&
    projection.parcelBasePoints.length >= 4 &&
    projection.parcelTopPoints.length === projection.parcelBasePoints.length;

  const basePolyStr = hasParcelPoly
    ? projection.parcelBasePoints
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(" ")
    : "";
  const topPolyStr = hasParcelPoly
    ? projection.parcelTopPoints
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(" ")
    : "";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* 3D Ground-Projected Radar Pulse Waves centered on the parcel */}
      {radarVisibility > 0.01 && projection.ready ? (
        <div
          style={{
            position: "absolute",
            left: projection.parcelCenter.x,
            top: projection.parcelCenter.y,
            width: 0,
            height: 0,
            opacity: radarVisibility,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -210,
              top: -210,
              width: 420,
              height: 420,
              transform: `perspective(1100px) rotateX(${Math.min(72, projection.pitch)}deg)`,
              transformStyle: "preserve-3d",
            }}
          >
            {radarWaves.map((wave, idx) => (
              <div
                key={idx}
                style={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "50%",
                  border: `3px solid ${idx % 2 === 0 ? config.theme.primaryGold : config.theme.accentCyan}`,
                  boxShadow: `0 0 24px ${idx % 2 === 0 ? config.theme.primaryGold : config.theme.accentCyan}, inset 0 0 18px rgba(245, 196, 81, 0.35)`,
                  transform: `scale(${wave.scale})`,
                  opacity: wave.opacity,
                }}
              />
            ))}
            {/* Soft radiant golden core pool on the ground */}
            <div
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: 140,
                height: 140,
                marginLeft: -70,
                marginTop: -70,
                borderRadius: "50%",
                background:
                  "radial-gradient(circle, rgba(255, 230, 153, 0.55) 0%, rgba(245, 196, 81, 0.2) 45%, rgba(245, 196, 81, 0) 75%)",
              }}
            />
          </div>

          {/* Subtle vertical golden volumetric light shaft rising from 3D parcel crown */}
          {beaconOpacity > 0.01 ? (
            <div
              style={{
                position: "absolute",
                left: -2,
                bottom: Math.max(0, projection.parcelCenter.y - projection.parcelCrown.y),
                width: 4,
                height: 175,
                opacity: beaconOpacity,
                background: `linear-gradient(180deg, rgba(255, 230, 153, 0) 0%, ${config.theme.brightGold} 78%, #FFFFFF 100%)`,
                boxShadow: `0 0 18px ${config.theme.primaryGold}`,
                borderRadius: 99,
              }}
            />
          ) : null}
        </div>
      ) : null}

      {/* Holographic Glowing 3D Prism Rim Accent locked over MapLibre fill-extrusion */}
      {hasParcelPoly && prismVisibility > 0.01 ? (
        <svg
          width={config.video.width}
          height={config.video.height}
          viewBox={`0 0 ${config.video.width} ${config.video.height}`}
          style={{
            position: "absolute",
            inset: 0,
            opacity: prismVisibility,
            overflow: "visible",
          }}
        >
          <defs>
            <filter id="parcelGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="parcelWallGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF5CC" stopOpacity="0.62" />
              <stop offset="55%" stopColor={config.theme.primaryGold} stopOpacity="0.45" />
              <stop offset="100%" stopColor="#D97706" stopOpacity="0.72" />
            </linearGradient>
          </defs>

          {/* Glowing outer ground rim */}
          <polygon
            points={basePolyStr}
            fill="rgba(245, 196, 81, 0.22)"
            stroke={config.theme.primaryGold}
            strokeWidth={7}
            filter="url(#parcelGlow)"
          />

          {/* Translucent 3D side walls connecting ground polygon to extruded roof */}
          {projection.parcelBasePoints.slice(0, -1).map((b1, i) => {
            const b2 = projection.parcelBasePoints[i + 1];
            const t1 = projection.parcelTopPoints[i];
            const t2 = projection.parcelTopPoints[i + 1];
            const wallPts = `${b1.x.toFixed(1)},${b1.y.toFixed(1)} ${b2.x.toFixed(1)},${b2.y.toFixed(1)} ${t2.x.toFixed(1)},${t2.y.toFixed(1)} ${t1.x.toFixed(1)},${t1.y.toFixed(1)}`;
            return (
              <polygon
                key={`wall-${i}`}
                points={wallPts}
                fill="url(#parcelWallGrad)"
                stroke="rgba(255, 245, 204, 0.85)"
                strokeWidth={2}
              />
            );
          })}

          {/* Luminous rooftop cap */}
          <polygon
            points={topPolyStr}
            fill="rgba(255, 236, 168, 0.52)"
            stroke="#FFFDF0"
            strokeWidth={3}
            filter="url(#parcelGlow)"
          />
        </svg>
      ) : null}

      {/* Top Subtle Cinematic Brand + Aerospace Telemetry Bar (Scene 1) */}
      {hudOpacity > 0.01 ? (
        <div
          style={{
            position: "absolute",
            top: 76,
            left: 56,
            right: 56,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            opacity: hudOpacity,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 22px",
              borderRadius: 999,
              background: "rgba(8, 15, 29, 0.58)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              border: "1px solid rgba(245, 196, 81, 0.35)",
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: config.theme.primaryGold,
                boxShadow: `0 0 14px ${config.theme.primaryGold}`,
              }}
            />
            <span
              style={{
                fontFamily: FONTS.display,
                fontSize: 19,
                fontWeight: 700,
                letterSpacing: "0.22em",
                color: "#F8FAFC",
              }}
            >
              {config.project.brandName}
            </span>
          </div>

          <div
            style={{
              padding: "11px 20px",
              borderRadius: 999,
              background: "rgba(8, 15, 29, 0.56)",
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              border: "1px solid rgba(255, 255, 255, 0.16)",
              fontFamily: FONTS.body,
              fontSize: 18,
              fontWeight: 600,
              letterSpacing: "0.1em",
              color: "#CBD5E1",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            ALT <span style={{ color: config.theme.brightGold }}>{altitudeMeters}m</span> •{" "}
            {Math.round(projection.pitch)}°
          </div>
        </div>
      ) : null}

      {/* Hero Cinematic Title Block (Bottom Safe Zone) with Drop Shadow + Horizontal Light Sweep */}
      {scene1UiOpacity > 0.01 && titleOpacity > 0.01 ? (
        <div
          style={{
            position: "absolute",
            left: 56,
            right: 56,
            bottom: 185,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            opacity: scene1UiOpacity * titleOpacity,
            transform: `translateY(${titleTranslateY}px)`,
          }}
        >
          {/* Location Glass Pill */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "11px 26px",
              borderRadius: 999,
              background: "rgba(10, 18, 34, 0.68)",
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              border: "1px solid rgba(245, 196, 81, 0.48)",
              boxShadow: "0 14px 36px rgba(0, 0, 0, 0.45)",
              marginBottom: 22,
            }}
          >
            <MapPin size={20} color={config.theme.primaryGold} strokeWidth={2.4} />
            <span
              style={{
                fontFamily: FONTS.display,
                fontSize: 21,
                fontWeight: 700,
                letterSpacing: "0.26em",
                color: config.theme.brightGold,
              }}
            >
              {config.project.badge}
            </span>
          </div>

          {/* Giant Sculptural Title with Multi-Pass Drop Shadow + Sweeping Specular Light */}
          <div style={{ position: "relative", display: "inline-block" }}>
            {/* Deep shadow / glow backing layer */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                fontFamily: FONTS.display,
                fontSize: 122,
                fontWeight: 900,
                lineHeight: 1.02,
                letterSpacing: "0.08em",
                color: "transparent",
                textShadow:
                  "0 18px 42px rgba(0, 0, 0, 0.85), 0 6px 18px rgba(0, 0, 0, 0.72), 0 0 46px rgba(245, 196, 81, 0.35)",
              }}
            >
              {config.project.title}
            </div>

            {/* Metallic Champagne-White Base Title */}
            <h1
              style={{
                margin: 0,
                fontFamily: FONTS.display,
                fontSize: 122,
                fontWeight: 900,
                lineHeight: 1.02,
                letterSpacing: "0.08em",
                backgroundImage:
                  "linear-gradient(180deg, #FFFFFF 0%, #FFF8E1 56%, #E8B84B 100%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                filter: "drop-shadow(0 12px 26px rgba(0, 0, 0, 0.78))",
              }}
            >
              {config.project.title}
            </h1>

            {/* Horizontal Diagonal Light-Sweep Specular Overlay */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                fontFamily: FONTS.display,
                fontSize: 122,
                fontWeight: 900,
                lineHeight: 1.02,
                letterSpacing: "0.08em",
                backgroundImage: `linear-gradient(112deg, transparent ${sweepProgress - 18}%, rgba(255, 255, 255, 0.98) ${sweepProgress}%, rgba(255, 236, 168, 0.9) ${sweepProgress + 5}%, transparent ${sweepProgress + 20}%), linear-gradient(112deg, transparent ${sweep2Progress - 14}%, rgba(255, 255, 255, 0.72) ${sweep2Progress}%, transparent ${sweep2Progress + 16}%)`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                mixBlendMode: "screen",
              }}
            >
              {config.project.title}
            </div>
          </div>

          {/* Expanding Golden Hairline Accent */}
          <div
            style={{
              width: dividerWidth,
              height: 3,
              marginTop: 18,
              marginBottom: 20,
              borderRadius: 99,
              background: `linear-gradient(90deg, transparent 0%, ${config.theme.primaryGold} 30%, #FFFFFF 50%, ${config.theme.primaryGold} 70%, transparent 100%)`,
              boxShadow: `0 0 18px ${config.theme.primaryGold}`,
            }}
          />

          {/* Subtitle */}
          <p
            style={{
              margin: 0,
              fontFamily: FONTS.display,
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: "0.2em",
              color: "#F8FAFC",
              textShadow: "0 6px 24px rgba(0, 0, 0, 0.85)",
            }}
          >
            {config.project.subtitle}
          </p>

          {/* Coordinates Tagline */}
          <p
            style={{
              margin: "14px 0 0 0",
              fontFamily: FONTS.body,
              fontSize: 22,
              fontWeight: 500,
              letterSpacing: "0.08em",
              color: "rgba(226, 232, 240, 0.88)",
              textShadow: "0 4px 16px rgba(0, 0, 0, 0.9)",
            }}
          >
            {config.location.elevationLabel}
          </p>
        </div>
      ) : null}
    </div>
  );
};
