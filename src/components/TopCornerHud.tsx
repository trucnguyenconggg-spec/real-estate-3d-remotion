import React from "react";
import { Compass, Globe2 } from "lucide-react";
import type { TravelRouteConfig } from "../types/config";
import { FONTS } from "../utils/fonts";

interface TopCornerHudProps {
  config: TravelRouteConfig;
}

export const TopCornerHud: React.FC<TopCornerHudProps> = ({ config }) => {
  return (
    <div
      style={{
        position: "absolute",
        top: 66,
        left: 48,
        right: 48,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        pointerEvents: "none",
        zIndex: 50,
      }}
    >
      {/* Top-Left Fixed Badge: LỘ TRÌNH PHÚ YÊN */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 22px",
          borderRadius: 999,
          background: "rgba(8, 16, 32, 0.82)",
          border: "1px solid rgba(245, 196, 81, 0.45)",
          boxShadow:
            "0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
        }}
      >
        <Compass size={19} color={config.theme.primaryGold} strokeWidth={2.4} />
        <span
          style={{
            fontFamily: FONTS.display,
            fontSize: 18,
            fontWeight: 800,
            letterSpacing: "0.18em",
            color: "#F8FAFC",
          }}
        >
          {config.chrome.topLeftLabel}
        </span>
      </div>

      {/* Top-Right Fixed Badge: Bản đồ vệ tinh 3D */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 9,
          padding: "12px 20px",
          borderRadius: 999,
          background: "rgba(8, 16, 32, 0.80)",
          border: "1px solid rgba(56, 189, 248, 0.40)",
          boxShadow:
            "0 10px 28px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.16)",
        }}
      >
        <Globe2 size={18} color={config.theme.accentCyan} strokeWidth={2.3} />
        <span
          style={{
            fontFamily: FONTS.body,
            fontSize: 18,
            fontWeight: 600,
            letterSpacing: "0.04em",
            color: "#E2E8F0",
          }}
        >
          {config.chrome.topRightLabel}
        </span>
      </div>
    </div>
  );
};
