import React from "react";
import { Compass, Gauge, Globe2, MapPin } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { SAFE_ZONES } from "../utils/timeline";
import { FONTS } from "../utils/fonts";

interface TopCornerHudProps {
  config: TravelRouteConfig;
  distanceKm: number;
  isMoving: boolean;
}

function formatKm(km: number): string {
  const fixed = Math.max(0, km).toFixed(1);
  return km < 10 ? `0${fixed} km` : `${fixed} km`;
}

export const TopCornerHud: React.FC<TopCornerHudProps> = ({
  config,
  distanceKm,
  isMoving,
}) => {
  const showSubBadgeOnly =
    config.template === "single-spot" ||
    (config.template === "reels-shots" && Boolean(config.chrome.subBadge));
  const subBadgeText = config.chrome.subBadge;

  return (
    <div
      style={{
        position: "absolute",
        top: SAFE_ZONES.topHudY, // Strictly top: 160px (Safe Zone 1)
        left: 48,
        right: 48,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        pointerEvents: "none",
        zIndex: 50,
      }}
    >
      {/* Top-Left Column: Title Pill + Sub-badge (single-spot / reels-shots) or Live Km Counter (tour-map) */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 10,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "11px 22px",
            borderRadius: 999,
            background: "rgba(8, 16, 32, 0.72)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: "1.5px solid rgba(250, 204, 21, 0.55)",
            boxShadow:
              "0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
          }}
        >
          <Compass
            size={19}
            color="#FACC15"
            strokeWidth={2.4}
          />
          <span
            style={{
              fontFamily: FONTS.display,
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: "0.14em",
              color: "#F8FAFC",
            }}
          >
            {config.chrome.topLeftLabel}
          </span>
        </div>

        {/* Single-spot/Reels sub-badge OR Tour-map synchronized Km odometer */}
        {showSubBadgeOnly ? (
          subBadgeText ? (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 17px",
                borderRadius: 999,
                background: "rgba(8, 18, 36, 0.68)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                border: "1.5px solid rgba(56, 189, 248, 0.44)",
                boxShadow: "0 8px 22px rgba(0, 0, 0, 0.36)",
              }}
            >
              <MapPin
                size={16}
                color={config.theme.accentCyan}
                strokeWidth={2.4}
              />
              <span
                style={{
                  fontFamily: FONTS.body,
                  fontSize: 16,
                  fontWeight: 600,
                  letterSpacing: "0.03em",
                  color: "#E2E8F0",
                }}
              >
                {subBadgeText}
              </span>
            </div>
          ) : null
        ) : (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 20px",
              borderRadius: 999,
              background: "rgba(8, 18, 36, 0.72)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              border: isMoving
                ? `1.5px solid ${config.theme.accentCyan}`
                : "1.5px solid rgba(56, 189, 248, 0.38)",
              boxShadow: isMoving
                ? `0 8px 26px rgba(0, 0, 0, 0.46), 0 0 22px ${config.theme.accentCyan}55`
                : "0 8px 22px rgba(0, 0, 0, 0.4)",
            }}
          >
            <Gauge
              size={19}
              color={isMoving ? config.theme.accentCyan : "#FACC15"}
              strokeWidth={2.4}
            />
            <span
              style={{
                fontFamily: FONTS.numeric,
                fontSize: 23,
                fontWeight: 900,
                letterSpacing: "0.06em",
                color: "#FFFFFF",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {formatKm(distanceKm)}
            </span>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                backgroundColor: isMoving
                  ? config.theme.accentEmerald
                  : "#FACC15",
                boxShadow: `0 0 10px ${
                  isMoving ? config.theme.accentEmerald : "#FACC15"
                }`,
              }}
            />
          </div>
        )}
      </div>

      {/* Top-Right Fixed Badge: Bản đồ vệ tinh 3D */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 9,
          padding: "11px 20px",
          borderRadius: 999,
          background: "rgba(8, 16, 32, 0.70)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1.5px solid rgba(56, 189, 248, 0.42)",
          boxShadow:
            "0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.16)",
        }}
      >
        <Globe2 size={18} color={config.theme.accentCyan} strokeWidth={2.3} />
        <span
          style={{
            fontFamily: FONTS.body,
            fontSize: 17,
            fontWeight: 600,
            letterSpacing: "0.03em",
            color: "#E2E8F0",
          }}
        >
          {config.chrome.topRightLabel}
        </span>
      </div>
    </div>
  );
};
