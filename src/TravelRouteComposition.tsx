import React, { useMemo } from "react";
import { AbsoluteFill, getInputProps, interpolate, useCurrentFrame } from "remotion";
import type { TravelRouteConfig } from "./types/config";
import { resolveConfigSync } from "./utils/loadConfig";
import { MapScene3D } from "./components/MapScene3D";
import { TopCornerHud } from "./components/TopCornerHud";
import { RouteAndPinsLayer } from "./components/RouteAndPinsLayer";
import { ShotMapPinOverlay } from "./components/ShotMapPinOverlay";
import { ReelsShotLayer } from "./components/ReelsShotLayer";
import { ReelsCaption } from "./components/ReelsCaption";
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
  const isShotMode = Boolean(config.shots && config.shots.length > 0);
  const introFade = interpolate(frame, [0, isShotMode ? 6 : 12], [1, 0], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: config.theme.darkBg,
        overflow: "hidden",
      }}
    >
      {/* Persistent Live 3D MapLibre GL JS (AWS Terrain) + Pins + Top Frosted HUD */}
      <MapScene3D config={config} configFile={configFile}>
        {(projection) => (
          <>
            {isShotMode ? (
              <ShotMapPinOverlay projection={projection} />
            ) : (
              <RouteAndPinsLayer config={config} projection={projection} />
            )}
            <TopCornerHud
              config={config}
              distanceKm={projection.distanceKm}
              isMoving={projection.isMoving}
            />
          </>
        )}
      </MapScene3D>

      {isShotMode ? (
        <>
          {/* Fast-paced 2-3s/shot Reels Sequencer (@remotion/transitions: Full-Screen Photos <-> 3D Map) */}
          <ReelsShotLayer config={config} />

          {/* Dynamic 3-5 word Reels Captions (@remotion/captions, spring pop-in, #FACC15 highlight) */}
          <ReelsCaption config={config} />
        </>
      ) : (
        <>
          {/* Legacy V2.5 / Tour-Map Overlays (100% backward compatible) */}
          <HookOverlay config={config} />
          <StopPhotoCard config={config} />
          <OutroOverlay config={config} />
          <KeywordSubtitle config={config} />
        </>
      )}

      {/* Smooth Cinematic Opening Curtain */}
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

      {/* Voiceover (auto-detect) + Calm Ducking BGM (0.15-0.18) + Shot Transition SFX */}
      <AudioLayer config={config} />
    </AbsoluteFill>
  );
};
