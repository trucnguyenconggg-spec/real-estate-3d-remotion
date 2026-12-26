import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  Building2,
  Coffee,
  Compass,
  MapPin,
  Navigation,
  Plane,
  Sparkles,
  Waves,
} from "lucide-react";
import type { AmenityIconName, RealEstateConfig } from "../types/config";
import type { MapProjectionSnapshot, ScreenPoint } from "./MapScene3D";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface Scene2ConnectivityProps {
  config: RealEstateConfig;
  projection: MapProjectionSnapshot;
}

function renderAmenityIcon(icon: AmenityIconName, color: string) {
  const props = { size: 24, color, strokeWidth: 2.3 };
  switch (icon) {
    case "waves":
      return <Waves {...props} />;
    case "compass":
      return <Compass {...props} />;
    case "navigation":
      return <Navigation {...props} />;
    case "plane":
      return <Plane {...props} />;
    case "building":
      return <Building2 {...props} />;
    case "coffee":
      return <Coffee {...props} />;
    case "sparkles":
      return <Sparkles {...props} />;
    default:
      return <MapPin {...props} />;
  }
}

/**
 * Slices a polyline of points by normalized progress t in [0..1],
 * returning an SVG path string and exact interpolated tip position.
 */
function buildPartialArcPath(
  points: ScreenPoint[],
  progress: number
): { pathD: string; tip: ScreenPoint } {
  if (points.length === 0) {
    return { pathD: "", tip: { x: 0, y: 0 } };
  }
  const clamped = Math.max(0, Math.min(1, progress));
  const exactIdx = clamped * (points.length - 1);
  const lastFullIdx = Math.floor(exactIdx);
  const frac = exactIdx - lastFullIdx;

  const sliced: ScreenPoint[] = points.slice(0, lastFullIdx + 1);
  let tip = points[lastFullIdx];

  if (lastFullIdx < points.length - 1 && frac > 0) {
    const a = points[lastFullIdx];
    const b = points[lastFullIdx + 1];
    tip = {
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
    };
    sliced.push(tip);
  }

  const pathD = sliced
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  return { pathD, tip };
}

export const Scene2Connectivity: React.FC<Scene2ConnectivityProps> = ({
  config,
  projection,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Active during Scene 2 (210 -> 540), fading gently out as Scene 3 blur rises
  const sceneOpacity = interpolate(
    frame,
    [TIMELINE.scene2.start - 6, TIMELINE.scene2.start + 16, TIMELINE.scene2.end - 18, TIMELINE.scene2.end + 10],
    [0, 1, 1, 0],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  if (sceneOpacity <= 0.005 || !projection.ready) {
    return null;
  }

  const headerSpring = spring({
    frame: frame - (TIMELINE.scene2.start + 6),
    fps,
    config: { damping: 16, stiffness: 130 },
  });
  const headerY = interpolate(headerSpring, [0, 1], [-36, 0]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: sceneOpacity,
      }}
    >
      {/* Top Frosted Glass Section Header */}
      <div
        style={{
          position: "absolute",
          top: 90,
          left: 56,
          right: 56,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          transform: `translateY(${headerY}px)`,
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
            background: "rgba(9, 17, 32, 0.66)",
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
            border: "1px solid rgba(56, 189, 248, 0.45)",
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.4)",
            marginBottom: 14,
          }}
        >
          <Sparkles size={18} color={config.theme.accentCyan} />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 19,
              fontWeight: 700,
              letterSpacing: "0.24em",
              color: config.theme.accentCyan,
            }}
          >
            {config.connectivity.headerBadge}
          </span>
        </div>

        <h2
          style={{
            margin: 0,
            fontFamily: FONTS.display,
            fontSize: 48,
            fontWeight: 800,
            letterSpacing: "0.04em",
            color: "#FFFFFF",
            textShadow: "0 10px 30px rgba(0, 0, 0, 0.82)",
            textAlign: "center",
          }}
        >
          {config.connectivity.headerTitle}
        </h2>
      </div>

      {/* SVG Layer: Animated 3D-Projected Glowing Light Beams & Energy Flares */}
      <svg
        width={config.video.width}
        height={config.video.height}
        viewBox={`0 0 ${config.video.width} ${config.video.height}`}
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        <defs>
          <filter id="beamGlowWide" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="11" result="blur1" />
            <feMerge>
              <feMergeNode in="blur1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="sparkBloom" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="7" result="blurSpark" />
            <feMerge>
              <feMergeNode in="blurSpark" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Central Parcel Launch Node */}
        <g>
          <circle
            cx={projection.parcelCrown.x}
            cy={projection.parcelCrown.y}
            r={16 + Math.sin(frame * 0.16) * 3}
            fill={config.theme.primaryGold}
            fillOpacity={0.28}
            filter="url(#sparkBloom)"
          />
          <circle
            cx={projection.parcelCrown.x}
            cy={projection.parcelCrown.y}
            r={7}
            fill="#FFFDF5"
            stroke={config.theme.primaryGold}
            strokeWidth={3}
          />
        </g>

        {/* 3 Sequential Animated Glowing Beams */}
        {projection.amenities.map((proj, index) => {
          const timing = TIMELINE.scene2.beams[index] ?? {
            start: TIMELINE.scene2.start + 18 + index * 74,
            arrive: TIMELINE.scene2.start + 58 + index * 74,
          };

          const beamProgress = interpolate(
            frame,
            [timing.start, timing.arrive],
            [0, 1],
            {
              ...clamp,
              easing: Easing.bezier(0.25, 0.9, 0.32, 1),
            }
          );

          if (beamProgress <= 0.002) return null;

          const { pathD, tip } = buildPartialArcPath(proj.arcPoints, beamProgress);
          const color = proj.amenity.color;
          const isTraveling = beamProgress < 0.995;

          // Impact ring bursts when beam arrives at the amenity
          const impactAge = frame - timing.arrive;
          const impactProgress = interpolate(impactAge, [0, 32], [0, 1], {
            ...clamp,
            easing: Easing.out(Easing.cubic),
          });

          // Continuous energy pulse flowing along completed beams
          const flowOffset = -((frame - timing.start) * 9);

          return (
            <g key={proj.amenity.id}>
              {/* Layer 1: Wide outer ambient glow */}
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth={14}
                strokeLinecap="round"
                strokeOpacity={0.42}
                filter="url(#beamGlowWide)"
              />

              {/* Layer 2: Luminous colored plasma beam */}
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeOpacity={0.95}
              />

              {/* Layer 3: Razor-sharp white-hot core */}
              <path
                d={pathD}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeOpacity={0.95}
              />

              {/* Layer 4: Traveling energy dashes once connected */}
              {!isTraveling ? (
                <path
                  d={pathD}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeDasharray="18 96"
                  strokeDashoffset={flowOffset}
                  strokeOpacity={0.85}
                  filter="url(#sparkBloom)"
                />
              ) : null}

              {/* Leading Glowing Flare Head while beam is flying */}
              {isTraveling ? (
                <g filter="url(#sparkBloom)">
                  <circle cx={tip.x} cy={tip.y} r={18} fill={color} fillOpacity={0.55} />
                  <circle cx={tip.x} cy={tip.y} r={8.5} fill="#FFFFFF" />
                </g>
              ) : null}

              {/* Destination Ground Impact Ring & Anchor Dot */}
              {impactAge >= 0 ? (
                <g>
                  {impactProgress < 1 ? (
                    <circle
                      cx={proj.point.x}
                      cy={proj.point.y}
                      r={10 + impactProgress * 56}
                      fill="none"
                      stroke={color}
                      strokeWidth={3.5 * (1 - impactProgress)}
                      strokeOpacity={1 - impactProgress}
                    />
                  ) : null}
                  <circle
                    cx={proj.point.x}
                    cy={proj.point.y}
                    r={13 + Math.sin(frame * 0.14 + index) * 2.5}
                    fill={color}
                    fillOpacity={0.32}
                    filter="url(#sparkBloom)"
                  />
                  <circle
                    cx={proj.point.x}
                    cy={proj.point.y}
                    r={6.5}
                    fill="#FFFFFF"
                    stroke={color}
                    strokeWidth={3}
                  />
                </g>
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* Frosted Glass Pin Cards springing open the instant each beam lands */}
      {projection.amenities.map((proj, index) => {
        const timing = TIMELINE.scene2.beams[index] ?? {
          start: TIMELINE.scene2.start + 18 + index * 74,
          arrive: TIMELINE.scene2.start + 58 + index * 74,
        };

        const sinceArrive = frame - timing.arrive;
        if (sinceArrive < 0) return null;

        // Bouncy After Effects overshoot spring
        const popSpring = spring({
          frame: sinceArrive,
          fps,
          config: {
            damping: 11.5,
            stiffness: 190,
            mass: 0.72,
          },
        });

        const cardScale = interpolate(popSpring, [0, 1], [0.42, 1]);
        const cardOpacity = interpolate(sinceArrive, [0, 8], [0, 1], clamp);
        const floatY = Math.sin((frame + index * 24) * 0.08) * 4;

        // Clamp horizontal card center safely inside 1080px vertical viewport
        const cardWidth = 404;
        const halfW = cardWidth / 2;
        const clampedX = Math.max(
          halfW + 30,
          Math.min(config.video.width - halfW - 30, proj.point.x)
        );
        // Position card cleanly above its anchor point with vertical stem
        const stemHeight = 52;
        const cardAnchorY = Math.max(300, Math.min(config.video.height - 220, proj.point.y));
        const color = proj.amenity.color;

        // Subtle sheen glint right after popping in
        const pinSheen = interpolate(sinceArrive, [4, 28], [-60, 160], clamp);

        return (
          <div
            key={proj.amenity.id}
            style={{
              position: "absolute",
              left: clampedX,
              top: cardAnchorY + floatY,
              width: cardWidth,
              marginLeft: -halfW,
              transformOrigin: "50% 0%",
              transform: `translateY(${-124 - stemHeight}px) scale(${cardScale})`,
              opacity: cardOpacity,
              zIndex: 10 + index,
            }}
          >
            {/* Frosted Glass Pin Body */}
            <div
              style={{
                position: "relative",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: "16px 20px",
                borderRadius: 24,
                background:
                  "linear-gradient(135deg, rgba(14, 24, 44, 0.80) 0%, rgba(8, 15, 29, 0.72) 100%)",
                backdropFilter: "blur(20px) saturate(1.4)",
                WebkitBackdropFilter: "blur(20px) saturate(1.4)",
                border: `1.5px solid rgba(255, 255, 255, 0.25)`,
                boxShadow: `0 18px 44px rgba(0, 0, 0, 0.52), 0 0 28px ${color}33, inset 0 1px 0 rgba(255, 255, 255, 0.28)`,
              }}
            >
              {/* Glint Light Sweep on Pop */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: `linear-gradient(115deg, transparent ${pinSheen - 25}%, rgba(255, 255, 255, 0.26) ${pinSheen}%, transparent ${pinSheen + 25}%)`,
                  pointerEvents: "none",
                }}
              />

              {/* Glowing Icon Orb */}
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 16,
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: `${color}22`,
                  border: `1.5px solid ${color}88`,
                  boxShadow: `0 0 18px ${color}44`,
                }}
              >
                {renderAmenityIcon(proj.amenity.icon, color)}
              </div>

              {/* Amenity Name & Time Badge */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: FONTS.display,
                    fontSize: 21,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    lineHeight: 1.2,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {proj.amenity.name}
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    marginTop: 7,
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "4px 12px",
                      borderRadius: 999,
                      background: `${color}28`,
                      border: `1px solid ${color}99`,
                      fontFamily: FONTS.display,
                      fontSize: 18,
                      fontWeight: 800,
                      color: color,
                      letterSpacing: "0.04em",
                    }}
                  >
                    {proj.amenity.minutes}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.body,
                      fontSize: 17,
                      fontWeight: 500,
                      color: "rgba(226, 232, 240, 0.8)",
                    }}
                  >
                    • {proj.amenity.distance}
                  </span>
                </div>
              </div>
            </div>

            {/* Luminous Pointer Stem connecting card down to ground pin */}
            <div
              style={{
                width: 2.5,
                height: stemHeight,
                margin: "0 auto",
                background: `linear-gradient(180deg, ${color} 0%, rgba(255, 255, 255, 0.9) 100%)`,
                boxShadow: `0 0 14px ${color}`,
              }}
            />
          </div>
        );
      })}

      {/* Bottom Summary Strip showing 3 connected chips lighting up as beams arrive */}
      <div
        style={{
          position: "absolute",
          bottom: 112,
          left: 56,
          right: 56,
          display: "flex",
          justifyContent: "center",
          gap: 14,
        }}
      >
        {config.connectivity.amenities.map((amenity, index) => {
          const timing = TIMELINE.scene2.beams[index];
          const active = frame >= (timing?.arrive ?? 9999);
          return (
            <div
              key={amenity.id}
              style={{
                padding: "10px 18px",
                borderRadius: 999,
                background: active
                  ? "rgba(12, 22, 42, 0.78)"
                  : "rgba(8, 15, 29, 0.42)",
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                border: `1px solid ${active ? amenity.color : "rgba(255,255,255,0.14)"}`,
                boxShadow: active ? `0 0 22px ${amenity.color}44` : "none",
                display: "flex",
                alignItems: "center",
                gap: 8,
                opacity: active ? 1 : 0.48,
              }}
            >
              <div
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                  backgroundColor: active ? amenity.color : "#64748B",
                  boxShadow: active ? `0 0 10px ${amenity.color}` : "none",
                }}
              />
              <span
                style={{
                  fontFamily: FONTS.body,
                  fontSize: 18,
                  fontWeight: 700,
                  color: active ? "#FFFFFF" : "#94A3B8",
                }}
              >
                {amenity.minutes}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
