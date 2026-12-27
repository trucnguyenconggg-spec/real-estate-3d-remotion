import React from "react";
import { MapPin } from "lucide-react";
import { interpolate, useCurrentFrame } from "remotion";
import type { MapProjectionSnapshot } from "./MapScene3D";
import { FONTS } from "../utils/fonts";

interface ShotMapPinOverlayProps {
  projection: MapProjectionSnapshot;
}

/**
 * Clean 3D map pin + pulsing ground radar wave for fast-paced Reels map3d shots.
 * Strictly anchored at the tip of the pin (bottom-center) so 3D pitch/bearing never drifts.
 */
export const ShotMapPinOverlay: React.FC<ShotMapPinOverlayProps> = ({
  projection,
}) => {
  const frame = useCurrentFrame();
  const pin = projection.activeShotPin;
  if (!projection.ready || !pin) return null;

  const { x, y } = pin.point;
  if (x < -120 || x > 1200 || y < -120 || y > 2040) return null;

  const pulse1 = (frame % 36) / 36;
  const pulse2 = ((frame + 18) % 36) / 36;
  const tiltScaleY = Math.max(
    0.34,
    Math.cos((projection.pitch * Math.PI) / 180)
  );

  const ring1Radius = interpolate(pulse1, [0, 1], [16, 125]);
  const ring1Opacity = interpolate(pulse1, [0, 0.2, 1], [0, 0.8, 0]);
  const ring2Radius = interpolate(pulse2, [0, 1], [16, 125]);
  const ring2Opacity = interpolate(pulse2, [0, 0.2, 1], [0, 0.6, 0]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 22,
      }}
    >
      {/* Perspective Ground Radar Rings */}
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: "absolute", inset: 0 }}
      >
        <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}>
          <ellipse
            cx={0}
            cy={0}
            rx={ring1Radius}
            ry={ring1Radius * tiltScaleY}
            fill="none"
            stroke={pin.color}
            strokeWidth={2.6}
            opacity={ring1Opacity}
          />
          <ellipse
            cx={0}
            cy={0}
            rx={ring2Radius}
            ry={ring2Radius * tiltScaleY}
            fill="none"
            stroke="#FACC15"
            strokeWidth={2}
            opacity={ring2Opacity}
          />
          <ellipse
            cx={0}
            cy={0}
            rx={11}
            ry={11 * tiltScaleY}
            fill={pin.color}
            opacity={0.9}
          />
        </g>
      </svg>

      {/* Pin Marker anchored strictly at bottom-center (x, y) */}
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          transform: "translate(-50%, -100%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {/* Frosted-Glass Floating Landmark Label */}
        <div
          style={{
            marginBottom: 8,
            padding: "8px 18px",
            borderRadius: 999,
            background: "rgba(6, 14, 28, 0.78)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: `1.5px solid ${pin.color}CC`,
            boxShadow: `0 10px 28px rgba(0, 0, 0, 0.55), 0 0 22px ${pin.color}44`,
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
          }}
        >
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 21,
              fontWeight: 800,
              color: "#FFFFFF",
              letterSpacing: "0.02em",
            }}
          >
            {pin.label}
          </span>
          {pin.sublabel ? (
            <span
              style={{
                fontFamily: FONTS.body,
                fontSize: 17,
                fontWeight: 600,
                color: "#FACC15",
              }}
            >
              · {pin.sublabel}
            </span>
          ) : null}
        </div>

        {/* Glowing Pin Head */}
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50% 50% 50% 0",
            transform: "rotate(-45deg)",
            background: `linear-gradient(135deg, ${pin.color} 0%, #0EA5E9 100%)`,
            border: "2.5px solid #FFFFFF",
            boxShadow: `0 8px 24px rgba(0, 0, 0, 0.6), 0 0 24px ${pin.color}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 6,
          }}
        >
          <div style={{ transform: "rotate(45deg)" }}>
            <MapPin size={20} color="#FFFFFF" strokeWidth={2.6} />
          </div>
        </div>
      </div>
    </div>
  );
};
