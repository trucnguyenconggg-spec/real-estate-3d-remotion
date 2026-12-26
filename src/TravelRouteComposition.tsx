import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { TravelRouteConfig } from "./types/config";
import { MapScene3D } from "./components/MapScene3D";
import { TopCornerHud } from "./components/TopCornerHud";
import { RouteAndPinsLayer } from "./components/RouteAndPinsLayer";
import { HookOverlay } from "./components/HookOverlay";
import { StopPhotoCard } from "./components/StopPhotoCard";
import { KeywordSubtitle } from "./components/KeywordSubtitle";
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
  const introFade = interpolate(frame, [0, 12], [1, 0], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: config.theme.darkBg,
        overflow: "hidden",
      }}
    >
      {/* Zone 1 + Zone 2: Live 3D MapLibre GL JS (AWS Terrain) + Glowing 2-Layer Route + GPS Motorcycle + 6 Pins + Top HUD/Km Counter */}
      <MapScene3D config={config}>
        {(projection) => (
          <>
            <RouteAndPinsLayer config={config} projection={projection} />
            <TopCornerHud
              config={config}
              distanceKm={projection.distanceKm}
              isMoving={projection.isMoving}
            />
          </>
        )}
      </MapScene3D>

      {/* Zone 3 (bottom: 520px, left-aligned max 760px): Hook / 6 Stop Photo Cards / Outro Mystery Question */}
      <HookOverlay config={config} />
      <StopPhotoCard config={config} />
      <OutroOverlay config={config} />

      {/* Zone 4 (bottom: 400px, cleanly below Zone 3): Dynamic Keyword Subtitles */}
      <KeywordSubtitle config={config} />

      {/* Smooth Cinematic Opening Curtain (No bottom progress bar) */}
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

      {/* ElevenLabs Voiceover (auto-detect) + Auto-Ducking Ambient + Refined SFX */}
      <AudioLayer config={config} />
    </AbsoluteFill>
  );
};
