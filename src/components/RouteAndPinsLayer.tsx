import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { MapPin } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import type { MapProjectionSnapshot, ScreenPoint } from "./MapScene3D";
import { buildTimeline, clamp } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface RouteAndPinsLayerProps {
  config: TravelRouteConfig;
  projection: MapProjectionSnapshot;
}

/**
 * Evaluates a point along projected screen polyline at normalized t in [0..1].
 */
function evalScreenAt(points: ScreenPoint[], t: number): ScreenPoint {
  if (points.length === 0) return { x: 540, y: 650 };
  const ct = Math.max(0, Math.min(1, t));
  const exact = ct * (points.length - 1);
  const i0 = Math.floor(exact);
  const i1 = Math.min(points.length - 1, i0 + 1);
  const frac = exact - i0;
  return {
    x: points[i0].x + (points[i1].x - points[i0].x) * frac,
    y: points[i0].y + (points[i1].y - points[i0].y) * frac,
  };
}

/**
 * Builds a single continuous SVG polyline path covering normalized range [tStart, tEnd].
 */
function buildRangePath(
  points: ScreenPoint[],
  tStart: number,
  tEnd: number
): string {
  if (points.length < 2 || tEnd <= tStart + 0.0005) return "";
  const s = Math.max(0, Math.min(1, tStart));
  const e = Math.max(s, Math.min(1, tEnd));

  const startPt = evalScreenAt(points, s);
  const endPt = evalScreenAt(points, e);

  const n = points.length - 1;
  const firstIdx = Math.ceil(s * n);
  const lastIdx = Math.floor(e * n);

  const pts: ScreenPoint[] = [startPt];
  for (let i = firstIdx; i <= lastIdx; i++) {
    const p = points[i];
    if (Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y) > 0.5) {
      pts.push(p);
    }
  }
  if (Math.hypot(endPt.x - pts[pts.length - 1].x, endPt.y - pts[pts.length - 1].y) > 0.5) {
    pts.push(endPt);
  }

  return pts
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    )
    .join(" ");
}

/**
 * Computes heading angle in degrees (0 = pointing right, -90 = pointing up/north)
 * at normalized progress `t` along the screen-projected spline so the marker rotates smoothly into turns.
 */
function computeTangentAngleDeg(points: ScreenPoint[], t: number): number {
  const delta = 0.018;
  const pBack = evalScreenAt(points, Math.max(0, t - delta));
  const pAhead = evalScreenAt(points, Math.min(1, t + delta));
  const dx = pAhead.x - pBack.x;
  const dy = pAhead.y - pBack.y;
  if (Math.hypot(dx, dy) < 0.2) return -90;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/**
 * Minimalist high-contrast vector motorcycle facing right (+X),
 * sitting inside the glowing GPS orb and rotating cleanly along the route tangent.
 */
const VectorMotorcycleIcon: React.FC = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none">
    <circle cx="9.5" cy="24" r="5" stroke="#060C18" strokeWidth="2.8" fill="#FFFFFF" />
    <circle cx="26.5" cy="24" r="5" stroke="#060C18" strokeWidth="2.8" fill="#FFFFFF" />
    <path
      d="M9.5 24 L15.5 16.5 L22.5 16.5 L26.5 24 M15.5 16.5 L12 13.5 M21.5 16.5 L23.5 11.5 L27 12.2"
      stroke="#060C18"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="17.8" cy="10.2" r="2.8" fill="#060C18" />
    <path
      d="M15.6 15.8 L18.6 12.6 L21.8 14.2"
      stroke="#060C18"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M27.8 14.5 L33.5 12.5 L33.5 17.5 Z" fill="#F59E0B" opacity="0.92" />
  </svg>
);

/**
 * Precision bottom-tip-anchored SVG Teardrop Pin whose exact needle tip lands at (26, 62),
 * guaranteeing zero positional drift when MapLibre renders at steep 3D pitch angles.
 */
const AnchoredTeardropPin: React.FC<{ color: string; idSuffix: string }> = ({
  color,
  idSuffix,
}) => (
  <div
    style={{
      position: "relative",
      width: 52,
      height: 62,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      filter: `drop-shadow(0 8px 18px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 14px ${color})`,
    }}
  >
    <svg
      width="52"
      height="62"
      viewBox="0 0 52 62"
      fill="none"
      style={{ display: "block" }}
    >
      <defs>
        <linearGradient id={`pinGrad-${idSuffix}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor={color} />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      <path
        d="M26 2 C12.745 2 2 12.745 2 26 C2 42.5 26 60 26 60 C26 60 50 42.5 50 26 C50 12.745 39.255 2 26 2 Z"
        fill={`url(#pinGrad-${idSuffix})`}
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
    </svg>
    <div
      style={{
        position: "absolute",
        top: 14,
        left: "50%",
        transform: "translateX(-50%)",
        display: "flex",
      }}
    >
      <MapPin size={22} color="#09101D" strokeWidth={2.6} />
    </div>
  </div>
);

export const RouteAndPinsLayer: React.FC<RouteAndPinsLayerProps> = ({
  config,
  projection,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeline = React.useMemo(() => buildTimeline(config), [config]);

  if (!projection.ready || timeline.stops.length === 0) return null;

  const {
    routePoints,
    routeProgress,
    isMoving,
    stops,
    mysteryPinPoint,
    mysteryAnchorPoint,
    pitch,
  } = projection;

  const isSingleSpot =
    config.template === "single-spot" || routePoints.length < 2;

  // Single clean continuous glowing solid route path along [0..routeProgress] (disabled for single-spot videos)
  const activeRoutePathD =
    !isSingleSpot && routeProgress > 0.001
      ? buildRangePath(routePoints, 0, routeProgress)
      : "";

  // Exact GPS marker head position & smooth heading angle (disabled for single-spot videos)
  const firstArrive = timeline.stops[0].arriveFrame;
  const showMotorcycle =
    !isSingleSpot &&
    frame >= firstArrive - 4 &&
    frame < timeline.outro.start + 14;
  const motoPos = evalScreenAt(routePoints, routeProgress);
  const motoAngleDeg = computeTangentAngleDeg(routePoints, routeProgress);
  const motoOpacity = interpolate(
    frame,
    [
      firstArrive - 4,
      firstArrive + 6,
      timeline.outro.start,
      timeline.outro.start + 14,
    ],
    [0, 1, 1, 0],
    clamp
  );

  // Outro state & optional offshore glowing RED "?" mystery pin
  const isOutro = frame >= timeline.outro.start + 8;
  const outroLabelOpacity = interpolate(
    frame,
    [timeline.outro.start + 18, timeline.outro.start + 38],
    [0, 1],
    clamp
  );

  // For single-spot mode (multiple explanatory beats pinned to 1 exact GPS landmark),
  // render a single unified pin that stays anchored to the landmark without stacking duplicate pins.
  const visibleStops = React.useMemo(() => {
    if (!isSingleSpot || stops.length === 0) return stops.map((s, idx) => ({ ...s, idx }));
    const activeIdx = timeline.stops.findIndex(
      (sched) => frame >= sched.legStart && frame <= sched.legEnd
    );
    const chosenIdx = activeIdx >= 0 ? activeIdx : 0;
    const chosen = stops[chosenIdx] ?? stops[0];
    return [{ ...chosen, idx: chosenIdx }];
  }, [isSingleSpot, stops, timeline.stops, frame]);

  const mysteryPin = config.outro.mysteryPin;
  const mysteryAge = frame - timeline.outro.mysteryPinFrame;
  const showMysteryPin = Boolean(
    mysteryPin && mysteryPinPoint && mysteryAnchorPoint && mysteryAge >= 0
  );
  const mysterySpring = spring({
    frame: Math.max(0, mysteryAge),
    fps,
    config: { damping: 10.5, stiffness: 185, mass: 0.72 },
  });
  const mysteryScale = interpolate(mysterySpring, [0, 1], [0.2, 1]);
  const mysteryPulse = 0.78 + 0.22 * Math.sin(frame * 0.22);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* Clean 2-Layer Solid Glowing Vector Route SVG (20px Neon Glow + 6px Solid White Core) */}
      <svg
        width={config.video.width}
        height={config.video.height}
        viewBox={`0 0 ${config.video.width} ${config.video.height}`}
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        <defs>
          <linearGradient id="neonRouteGrad" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={config.theme.accentCoral} />
            <stop offset="35%" stopColor={config.theme.accentCyan} />
            <stop offset="70%" stopColor={config.theme.primaryGold} />
            <stop offset="100%" stopColor={config.theme.accentCyan} />
          </linearGradient>
          <filter id="neonRouteGlow" x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="10" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* CONTINUOUS SOLID GLOWING ROUTE: 20px Neon Glow underneath + 6px Solid White Core on top */}
        {activeRoutePathD ? (
          <g>
            <path
              d={activeRoutePathD}
              fill="none"
              stroke="url(#neonRouteGrad)"
              strokeWidth={20}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.62}
              filter="url(#neonRouteGlow)"
            />
            <path
              d={activeRoutePathD}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={6}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={0.98}
            />
          </g>
        ) : null}
      </svg>

      {/* Bottom-Tip-Anchored Coordinate Pins + 3D Ground-Projected Radar Pulse Waves */}
      {visibleStops.map(({ stop, point, idx }) => {
        const sched = timeline.stops[idx];
        if (!sched) return null;
        const revealFrame = isSingleSpot
          ? timeline.stops[0].arriveFrame - 6
          : sched.arriveFrame - 6;
        if (frame < revealFrame) return null;

        if (
          point.x < -120 ||
          point.x > config.video.width + 120 ||
          point.y < -120 ||
          point.y > config.video.height + 120
        ) {
          return null;
        }

        const isActiveStop = isSingleSpot
          ? frame >= revealFrame && !isOutro
          : frame >= revealFrame && frame <= sched.legEnd + 8 && !isOutro;

        const pinSpring = spring({
          frame: frame - revealFrame,
          fps,
          config: { damping: 12, stiffness: 175, mass: 0.72 },
        });
        const pinScale = interpolate(pinSpring, [0, 1], [0.25, 1]);
        const pinOpacity = interpolate(frame - revealFrame, [0, 8], [0, 1], clamp);

        // 3 staggered ground radar waves centered strictly at (0, 0)
        const radarWaves = [0, 1, 2].map((wIdx) => {
          const cycle = 60;
          const localF = frame - revealFrame - wIdx * 20;
          if (localF < 0) return { scale: 0, opacity: 0 };
          const t = (localF % cycle) / cycle;
          const eased = Easing.out(Easing.cubic)(t);
          const maxScale = isOutro ? 1.35 : 2.5;
          return {
            scale: 0.22 + eased * maxScale,
            opacity: (1 - eased) * (isOutro ? 0.48 : 0.9),
          };
        });

        const pinHover = isActiveStop ? Math.sin(frame * 0.14) * 4 : 0;
        const outroSide =
          idx === 0 || idx === stops.length - 1 ? "right" : "left";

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
              zIndex: isActiveStop ? 28 : 15 + idx,
            }}
          >
            {/* 3D Ground-Projected Radar Pulse Waves (center locked to exact anchor) */}
            {isActiveStop || isOutro ? (
              <div
                style={{
                  position: "absolute",
                  left: -125,
                  top: -125,
                  width: 250,
                  height: 250,
                  transformOrigin: "50% 50%",
                  transform: `perspective(1000px) rotateX(${Math.min(72, pitch)}deg)`,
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
                      boxShadow: `0 0 20px ${stop.color}, inset 0 0 12px ${stop.color}55`,
                      transform: `scale(${wave.scale})`,
                      opacity: wave.opacity,
                    }}
                  />
                ))}
              </div>
            ) : null}

            {/* Exact Ground Coordinate Anchor Dot (centered at 0, 0) */}
            <div
              style={{
                position: "absolute",
                left: -8,
                top: -8,
                width: 16,
                height: 16,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                border: `3.5px solid ${stop.color}`,
                boxShadow: `0 0 18px ${stop.color}, 0 0 8px #FFFFFF`,
                transform: `scale(${pinScale})`,
              }}
            />

            {/* Active Stop Pin (strict bottom-tip anchor at 0, 0) + Label Pill */}
            {isActiveStop ? (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  transform: `translate(-50%, calc(-100% + ${pinHover}px)) scale(${pinScale})`,
                  transformOrigin: "50% 100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "9px 18px",
                    borderRadius: 999,
                    background: "rgba(9, 17, 34, 0.88)",
                    border: `1.5px solid ${stop.color}CC`,
                    boxShadow: `0 12px 30px rgba(0, 0, 0, 0.55), 0 0 22px ${stop.color}44`,
                    marginBottom: 8,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 26,
                      height: 26,
                      borderRadius: "50%",
                      backgroundColor: stop.color,
                      color: "#09101D",
                      fontFamily: FONTS.display,
                      fontSize: 15,
                      fontWeight: 900,
                    }}
                  >
                    {stop.order}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.display,
                      fontSize: 20,
                      fontWeight: 800,
                      color: "#FFFFFF",
                    }}
                  >
                    {stop.name}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.display,
                      fontSize: 17,
                      fontWeight: 800,
                      color: stop.color,
                    }}
                  >
                    • {stop.time}
                  </span>
                </div>

                {/* Precision Bottom-Tip-Anchored SVG Pin Drop */}
                <AnchoredTeardropPin color={stop.color} idSuffix={stop.id} />
              </div>
            ) : null}

            {/* Outro Compact Labels for All Stops */}
            {isOutro && outroLabelOpacity > 0.01 ? (
              <div
                style={{
                  position: "absolute",
                  top: -20,
                  left: outroSide === "right" ? 18 : undefined,
                  right: outroSide === "left" ? 18 : undefined,
                  opacity: outroLabelOpacity,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 14px",
                  borderRadius: 999,
                  background: "rgba(9, 17, 34, 0.86)",
                  border: `1.5px solid ${stop.color}99`,
                  boxShadow: "0 8px 22px rgba(0, 0, 0, 0.52)",
                  whiteSpace: "nowrap",
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    backgroundColor: stop.color,
                    color: "#09101D",
                    fontFamily: FONTS.display,
                    fontSize: 13,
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
                    fontSize: 17,
                    fontWeight: 700,
                    color: "#FFFFFF",
                  }}
                >
                  {stop.shortName}
                </span>
              </div>
            ) : null}
          </div>
        );
      })}

      {/* GPS GLOWING MOTORCYCLE ORB: Locked to Route Vector Head & Auto-Rotating Along Turns */}
      {showMotorcycle && motoOpacity > 0.01 ? (
        <div
          style={{
            position: "absolute",
            left: motoPos.x,
            top: motoPos.y,
            width: 0,
            height: 0,
            opacity: motoOpacity,
            zIndex: 34,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -38,
              top: -38,
              width: 76,
              height: 76,
              borderRadius: "50%",
              border: `2.5px solid ${config.theme.accentCyan}`,
              backgroundColor: "rgba(56, 189, 248, 0.2)",
              boxShadow: `0 0 28px ${config.theme.accentCyan}, inset 0 0 14px rgba(56, 189, 248, 0.45)`,
              transform: `scale(${isMoving ? 1.0 + Math.sin(frame * 0.4) * 0.14 : 0.92})`,
            }}
          />

          <div
            style={{
              position: "absolute",
              left: -26,
              top: -26,
              width: 52,
              height: 52,
              borderRadius: "50%",
              background:
                "linear-gradient(135deg, #FFFFFF 0%, #E0F2FE 55%, #38BDF8 100%)",
              border: "3px solid #FFFFFF",
              boxShadow:
                "0 8px 24px rgba(0, 0, 0, 0.65), 0 0 26px rgba(56, 189, 248, 0.9)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transform: `rotate(${motoAngleDeg.toFixed(1)}deg)`,
            }}
          >
            <VectorMotorcycleIcon />
          </div>
        </div>
      ) : null}

      {/* OUTRO OFFSHORE GLOWING RED MYSTERY PIN "?" (strictly bottom-tip anchored when configured) */}
      {showMysteryPin && mysteryPin && mysteryPinPoint ? (
        <div
          style={{
            position: "absolute",
            left: mysteryPinPoint.x,
            top: mysteryPinPoint.y,
            width: 0,
            height: 0,
            zIndex: 38,
          }}
        >
          {[0, 1].map((wIdx) => {
            const localF = mysteryAge - wIdx * 22;
            if (localF < 0) return null;
            const t = (localF % 52) / 52;
            const eased = Easing.out(Easing.cubic)(t);
            return (
              <div
                key={`mwave-${wIdx}`}
                style={{
                  position: "absolute",
                  left: -76,
                  top: -76,
                  width: 152,
                  height: 152,
                  borderRadius: "50%",
                  border: `3.5px solid ${config.theme.mysteryRed}`,
                  boxShadow: `0 0 26px ${config.theme.mysteryRed}`,
                  transformOrigin: "50% 50%",
                  transform: `perspective(900px) rotateX(${Math.min(64, pitch)}deg) scale(${0.3 + eased * 1.9})`,
                  opacity: (1 - eased) * 0.95,
                }}
              />
            );
          })}

          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              transform: `translate(-50%, calc(-100% + ${Math.sin(frame * 0.18) * 5}px)) scale(${mysteryScale})`,
              transformOrigin: "50% 100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              style={{
                padding: "7px 16px",
                borderRadius: 999,
                background: "rgba(127, 29, 29, 0.92)",
                border: "1.5px solid #FCA5A5",
                boxShadow: `0 10px 26px rgba(0,0,0,0.6), 0 0 ${Math.round(24 * mysteryPulse)}px ${config.theme.mysteryRed}`,
                fontFamily: FONTS.display,
                fontSize: 17,
                fontWeight: 900,
                letterSpacing: "0.1em",
                color: "#FFFFFF",
                marginBottom: 8,
                whiteSpace: "nowrap",
              }}
            >
              {mysteryPin.label}
            </div>

            <div
              style={{
                position: "relative",
                width: 64,
                height: 76,
                filter: `drop-shadow(0 12px 26px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 ${Math.round(24 * mysteryPulse)}px ${config.theme.mysteryRed})`,
              }}
            >
              <svg width="64" height="76" viewBox="0 0 64 76" fill="none">
                <defs>
                  <linearGradient id="redMysteryPinGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FCA5A5" />
                    <stop offset="45%" stopColor="#EF4444" />
                    <stop offset="100%" stopColor="#991B1B" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 3 C15.984 3 3 15.984 3 32 C3 52.5 32 74 32 74 C32 74 61 52.5 61 32 C61 15.984 48.016 3 32 3 Z"
                  fill="url(#redMysteryPinGrad)"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </svg>
              <span
                style={{
                  position: "absolute",
                  top: 13,
                  left: "50%",
                  transform: "translateX(-50%)",
                  fontFamily: FONTS.display,
                  fontSize: 36,
                  fontWeight: 900,
                  color: "#FFFFFF",
                  lineHeight: 1,
                  textShadow: "0 2px 8px rgba(0, 0, 0, 0.55)",
                }}
              >
                {mysteryPin.symbol}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
