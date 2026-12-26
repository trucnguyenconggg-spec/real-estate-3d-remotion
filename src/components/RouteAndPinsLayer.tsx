import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { MapPin } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import type { MapProjectionSnapshot, ScreenPoint } from "./MapScene3D";
import { clamp, TIMELINE } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface RouteAndPinsLayerProps {
  config: TravelRouteConfig;
  projection: MapProjectionSnapshot;
}

function buildPartialPath(
  points: ScreenPoint[],
  progress: number
): { pathD: string; tip: ScreenPoint | null } {
  if (points.length < 2 || progress <= 0.001) {
    return { pathD: "", tip: null };
  }
  const ct = Math.max(0, Math.min(1, progress));
  const exactIdx = ct * (points.length - 1);
  const lastIdx = Math.floor(exactIdx);
  const frac = exactIdx - lastIdx;

  const sliced = points.slice(0, lastIdx + 1);
  let tip = points[lastIdx];

  if (lastIdx < points.length - 1 && frac > 0) {
    const a = points[lastIdx];
    const b = points[lastIdx + 1];
    tip = {
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
    };
    sliced.push(tip);
  }

  const pathD = sliced
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    )
    .join(" ");

  return { pathD, tip };
}

export const RouteAndPinsLayer: React.FC<RouteAndPinsLayerProps> = ({
  config,
  projection,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!projection.ready) return null;

  const { routePoints, routeProgress, stops, pitch } = projection;

  // Faint ghostly preview of the full South->North route during Hook (frames 12..145)
  const hookGhostOpacity = interpolate(
    frame,
    [16, 48, 130, 154],
    [0, 0.42, 0.42, 0],
    clamp
  );
  const fullPathD =
    routePoints.length >= 2
      ? routePoints
          .map(
            (p, idx) =>
              `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
          )
          .join(" ")
      : "";

  // Active glowing South->North route drawn smoothly as camera flies north
  const { pathD: activeRouteD, tip } = buildPartialPath(
    routePoints,
    routeProgress
  );

  const isFlyingRoute = TIMELINE.stops.some(
    (s, idx) => idx > 0 && frame >= s.legStart && frame <= s.arriveFrame
  );
  const isOutro = frame >= TIMELINE.outro.start + 12;
  const outroLabelOpacity = interpolate(
    frame,
    [TIMELINE.outro.start + 22, TIMELINE.outro.start + 44],
    [0, 1],
    clamp
  );

  // Flowing energy shimmer along the completed route
  const dashOffset = -(frame * 5.5);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* Glowing South -> North Coastal Route SVG */}
      <svg
        width={config.video.width}
        height={config.video.height}
        viewBox={`0 0 ${config.video.width} ${config.video.height}`}
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        <defs>
          <linearGradient id="coastalRouteGrad" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={config.theme.accentCoral} />
            <stop offset="35%" stopColor={config.theme.primaryGold} />
            <stop offset="70%" stopColor={config.theme.accentCyan} />
            <stop offset="100%" stopColor={config.theme.brightGold} />
          </linearGradient>
          <filter id="routeBloom" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="10" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="headGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="7" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Hook subtle coastline preview guide */}
        {hookGhostOpacity > 0.01 && fullPathD ? (
          <path
            d={fullPathD}
            fill="none"
            stroke="url(#coastalRouteGrad)"
            strokeWidth={4}
            strokeDasharray="10 14"
            strokeLinecap="round"
            strokeOpacity={hookGhostOpacity}
            filter="url(#routeBloom)"
          />
        ) : null}

        {/* Active Glowing Route (Multi-pass AE Bloom) */}
        {activeRouteD ? (
          <g>
            {/* Outer warm aura */}
            <path
              d={activeRouteD}
              fill="none"
              stroke="url(#coastalRouteGrad)"
              strokeWidth={18}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.36}
              filter="url(#routeBloom)"
            />
            {/* Core glowing line */}
            <path
              d={activeRouteD}
              fill="none"
              stroke="url(#coastalRouteGrad)"
              strokeWidth={6.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.96}
            />
            {/* Crisp white-hot center filament */}
            <path
              d={activeRouteD}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.92}
            />
            {/* Subtle directional pulse traveling South -> North */}
            <path
              d={activeRouteD}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={4.5}
              strokeLinecap="round"
              strokeDasharray="18 110"
              strokeDashoffset={dashOffset}
              strokeOpacity={0.85}
              filter="url(#headGlow)"
            />
          </g>
        ) : null}

        {/* Glowing leading head orb while tracking northward between stops */}
        {isFlyingRoute && tip ? (
          <g filter="url(#headGlow)">
            <circle cx={tip.x} cy={tip.y} r={20} fill={config.theme.primaryGold} fillOpacity={0.48} />
            <circle cx={tip.x} cy={tip.y} r={9} fill="#FFFFFF" />
          </g>
        ) : null}
      </svg>

      {/* 5 Coordinate Pins + 3D Ground-Projected Radar Pulse Rings */}
      {stops.map(({ stop, point }, idx) => {
        const sched = TIMELINE.stops[idx];
        const revealFrame = sched.arriveFrame - 6;
        if (frame < revealFrame) return null;

        // Skip pins that are well outside the viewport
        if (
          point.x < -120 ||
          point.x > config.video.width + 120 ||
          point.y < -120 ||
          point.y > config.video.height + 120
        ) {
          return null;
        }

        const isActiveStop =
          frame >= revealFrame &&
          frame <= sched.legEnd + 10 &&
          !isOutro;

        const pinSpring = spring({
          frame: frame - revealFrame,
          fps,
          config: { damping: 12, stiffness: 175, mass: 0.72 },
        });
        const pinScale = interpolate(pinSpring, [0, 1], [0.25, 1]);
        const pinOpacity = interpolate(frame - revealFrame, [0, 10], [0, 1], clamp);

        // 3 staggered expanding ground radar waves on the active stop (and gentle pulse in Outro)
        const radarWaves = [0, 1, 2].map((wIdx) => {
          const cycle = 62;
          const localF = frame - revealFrame - wIdx * 20;
          if (localF < 0) return { scale: 0, opacity: 0 };
          const t = (localF % cycle) / cycle;
          const eased = Easing.out(Easing.cubic)(t);
          const maxScale = isOutro ? 1.55 : 2.85;
          return {
            scale: 0.22 + eased * maxScale,
            opacity: (1 - eased) * (isOutro ? 0.55 : 0.92),
          };
        });

        // Subtle bobbing on the active 3D coordinate pin
        const pinHover = isActiveStop ? Math.sin(frame * 0.12) * 5 : 0;

        // Alternate left/right mini labels in Outro so all 5 stops stay super clean & non-overlapping
        const outroSide = idx % 2 === 0 ? "right" : "left";

        return (
          <div
            key={stop.id}
            style={{
              position: "absolute",
              left: point.x,
              top: point.y,
              width: 0,
              height: 0,
              opacity: pinOpacity,
              zIndex: isActiveStop ? 30 : 15 + idx,
            }}
          >
            {/* 3D Ground-Projected Radar Pulse Waves lying flat on the terrain */}
            {isActiveStop || isOutro ? (
              <div
                style={{
                  position: "absolute",
                  left: -135,
                  top: -135,
                  width: 270,
                  height: 270,
                  transform: `perspective(1000px) rotateX(${Math.min(70, pitch)}deg)`,
                  transformStyle: "preserve-3d",
                }}
              >
                {radarWaves.map((wave, wIdx) => (
                  <div
                    key={wIdx}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: "50%",
                      border: `3px solid ${stop.color}`,
                      boxShadow: `0 0 22px ${stop.color}, inset 0 0 14px ${stop.color}55`,
                      transform: `scale(${wave.scale})`,
                      opacity: wave.opacity,
                    }}
                  />
                ))}
                {/* Radiant ground glow pool */}
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: 84,
                    height: 84,
                    marginLeft: -42,
                    marginTop: -42,
                    borderRadius: "50%",
                    background: `radial-gradient(circle, ${stop.color}88 0%, ${stop.color}22 50%, transparent 75%)`,
                  }}
                />
              </div>
            ) : null}

            {/* Exact Coordinate Ground Anchor Dot */}
            <div
              style={{
                position: "absolute",
                left: -9,
                top: -9,
                width: 18,
                height: 18,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                border: `4px solid ${stop.color}`,
                boxShadow: `0 0 20px ${stop.color}, 0 0 8px #FFFFFF`,
                transform: `scale(${pinScale})`,
              }}
            />

            {/* Active Stop Sculptural Coordinate Pin + Compact Name Pill */}
            {isActiveStop ? (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  transform: `translate(-50%, calc(-100% - 14px + ${pinHover}px)) scale(${pinScale})`,
                  transformOrigin: "50% 100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                }}
              >
                {/* Floating Name & Time Pill above Pin */}
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "10px 20px",
                    borderRadius: 999,
                    background: "rgba(9, 17, 34, 0.86)",
                    border: `1.5px solid ${stop.color}BB`,
                    boxShadow: `0 14px 34px rgba(0, 0, 0, 0.52), 0 0 24px ${stop.color}44`,
                    marginBottom: 12,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      backgroundColor: stop.color,
                      color: "#09101D",
                      fontFamily: FONTS.display,
                      fontSize: 16,
                      fontWeight: 900,
                    }}
                  >
                    {stop.order}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.display,
                      fontSize: 21,
                      fontWeight: 800,
                      color: "#FFFFFF",
                      letterSpacing: "0.02em",
                    }}
                  >
                    {stop.name}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.display,
                      fontSize: 18,
                      fontWeight: 800,
                      color: stop.color,
                    }}
                  >
                    • {stop.time}
                  </span>
                </div>

                {/* Glowing Coordinate Pin Vessel */}
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: "50% 50% 50% 4px",
                    transform: "rotate(-45deg)",
                    background: `linear-gradient(135deg, #FFFFFF 0%, ${stop.color} 55%, #0F172A 130%)`,
                    border: "2.5px solid #FFFFFF",
                    boxShadow: `0 12px 30px rgba(0, 0, 0, 0.6), 0 0 28px ${stop.color}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div style={{ transform: "rotate(45deg)", display: "flex" }}>
                    <MapPin size={26} color="#09101D" strokeWidth={2.6} />
                  </div>
                </div>
              </div>
            ) : null}

            {/* Outro Compact Numbered Labels for All 5 Stops along the Route */}
            {isOutro && outroLabelOpacity > 0.01 ? (
              <div
                style={{
                  position: "absolute",
                  top: -24,
                  left: outroSide === "right" ? 22 : undefined,
                  right: outroSide === "left" ? 22 : undefined,
                  opacity: outroLabelOpacity,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 9,
                  padding: "8px 16px",
                  borderRadius: 999,
                  background: "rgba(9, 17, 34, 0.82)",
                  backdropFilter: "blur(16px)",
                  WebkitBackdropFilter: "blur(16px)",
                  border: `1.5px solid ${stop.color}99`,
                  boxShadow: `0 10px 26px rgba(0, 0, 0, 0.5), 0 0 18px ${stop.color}33`,
                  whiteSpace: "nowrap",
                }}
              >
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    backgroundColor: stop.color,
                    color: "#09101D",
                    fontFamily: FONTS.display,
                    fontSize: 14,
                    fontWeight: 900,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {stop.order}
                </span>
                <span
                  style={{
                    fontFamily: FONTS.display,
                    fontSize: 19,
                    fontWeight: 700,
                    color: "#FFFFFF",
                  }}
                >
                  {stop.shortName}
                </span>
                <span
                  style={{
                    fontFamily: FONTS.body,
                    fontSize: 16,
                    fontWeight: 700,
                    color: stop.color,
                  }}
                >
                  {stop.time}
                </span>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
