import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { TravelRouteConfig } from "./types/config";
import { MapScene3D } from "./components/MapScene3D";
import { TopCornerHud } from "./components/TopCornerHud";
import { RouteAndPinsLayer } from "./components/RouteAndPinsLayer";
import { HookOverlay } from "./components/HookOverlay";
import { StopPhotoCard } from "./components/StopPhotoCard";
import { OutroOverlay } from "./components/OutroOverlay";
import { AudioLayer } from "./components/AudioLayer";
import { clamp } from "./utils/timeline";

export type TravelRouteCompositionProps = {
  config: TravelRouteConfig;
};

export const TravelRouteComposition: React.FC<TravelRouteCompositionProps> = ({
  config,
}) => {
  const frame = useCurrentFrame();
  const introFade = interpolate(frame, [0, 14], [1, 0], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: config.theme.darkBg,
        overflow: "hidden",
      }}
    >
      {/* Layer 1: Live 3D MapLibre GL JS (Esri World Imagery + AWS Terrarium 3D Terrain) + Glowing South->North Route + Pins/Radar */}
      <MapScene3D config={config}>
        {(projection) => (
          <RouteAndPinsLayer config={config} projection={projection} />
        )}
      </MapScene3D>

      {/* Layer 2: Fixed Top-Corner HUD Pills (Left: LỘ TRÌNH PHÚ YÊN, Right: Bản đồ vệ tinh 3D) */}
      <TopCornerHud config={config} />

      {/* Layer 3: Hook Title (0-5s) */}
      <HookOverlay config={config} />

      {/* Layer 4: 5 Frosted Glass Wikimedia Photo Cards (5-37s) */}
      <StopPhotoCard config={config} />

      {/* Layer 5: Outro Save CTA & Engagement Question (37-42s) */}
      <OutroOverlay config={config} />

      {/* Smooth Cinematic Opening Curtain (NO bottom progress bar!) */}
      {introFade > 0.005 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#030812",
            opacity: introFade,
            pointerEvents: "none",
            zIndex: 60,
          }}
        />
      ) : null}

      {/* Layer 6: Refined V2 SFX & Coastal Ambient Pad */}
      <AudioLayer config={config} />
    </AbsoluteFill>
  );
};
