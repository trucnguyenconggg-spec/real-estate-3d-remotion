import React, { useMemo } from "react";
import { AbsoluteFill, getInputProps, interpolate, useCurrentFrame } from "remotion";
import type { TravelRouteConfig } from "./types/config";
import { resolveConfigSync } from "./utils/loadConfig";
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
  configFile?: string;
  fps?: number;
  durationInSeconds?: number;
  durationInFrames?: number;
  config?: TravelRouteConfig;
};

export const TravelRouteComposition: React.FC<TravelRouteCompositionProps> = ({
  config: propConfig,
  configFile,
  durationInSeconds,
  durationInFrames,
}) => {
  const inputProps = getInputProps() as {
    configFile?: string;
    durationInSeconds?: number;
    durationInFrames?: number;
  };

  const config = useMemo(() => {
    if (propConfig) return propConfig;
    return resolveConfigSync(configFile ?? inputProps?.configFile, {
      durationInSeconds: durationInSeconds ?? inputProps?.durationInSeconds,
      durationInFrames: durationInFrames ?? inputProps?.durationInFrames,
    });
  }, [
    propConfig,
    configFile,
    durationInSeconds,
    durationInFrames,
    inputProps?.configFile,
    inputProps?.durationInSeconds,
    inputProps?.durationInFrames,
  ]);

  const frame = useCurrentFrame();
  const introFade = interpolate(frame, [0, 12], [1, 0], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: config.theme.darkBg,
        overflow: "hidden",
      }}
    >
      {/* Zone 1 + Zone 2: Live 3D MapLibre GL JS (AWS Terrain) + Glowing 2-Layer Route + GPS Vehicle + Pins + Top HUD/Km Counter */}
      <MapScene3D config={config} configFile={configFile}>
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

      {/* Zone 3 (bottom: 520px, left-aligned max 760px): Hook (Photo or Map) / Stop Photo Cards / Outro */}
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

      {/* Voiceover (auto-detect) + Auto-Ducking Ambient + Refined SFX */}
      <AudioLayer config={config} />
    </AbsoluteFill>
  );
};
