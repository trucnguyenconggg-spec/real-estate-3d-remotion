import React, { useMemo } from "react";
import { AbsoluteFill, getInputProps, interpolate, useCurrentFrame } from "remotion";
import type { TravelRouteConfig } from "./types/config";
import { resolveConfigSync } from "./utils/loadConfig";
import { MapScene3D } from "./components/MapScene3D";
import { RouteAndPinsLayer } from "./components/RouteAndPinsLayer";
import { ShotMapPinOverlay } from "./components/ShotMapPinOverlay";
import { ReelsShotLayer } from "./components/ReelsShotLayer";
import { ReelsCaption } from "./components/ReelsCaption";
import { HookOverlay } from "./components/HookOverlay";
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
  const introFade = interpolate(frame, [0, isShotMode ? 8 : 12], [1, 0], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: config.theme.darkBg,
        overflow: "hidden",
      }}
    >
      {/* Unified Cinematic Color Grade across both 3D Satellite Map and Full-Screen Real Photos */}
      <AbsoluteFill
        style={{
          filter: "contrast(1.05) saturate(1.08) sepia(0.06)",
        }}
      >
        {/* Clean HUD-free Live 3D MapLibre GL JS (AWS Terrain) + Minimalist Pin */}
        <MapScene3D config={config} configFile={configFile}>
          {(projection) =>
            isShotMode ? (
              <ShotMapPinOverlay projection={projection} />
            ) : (
              <RouteAndPinsLayer config={config} projection={projection} />
            )
          }
        </MapScene3D>

        {isShotMode ? (
          /* Full-Screen 9:16 Photos (Ken Burns) <-> Live 3D Map shots with smooth transitions */
          <ReelsShotLayer config={config} />
        ) : (
          /* Legacy configs: keep full-screen photo hook & outro without corner HUD or cramped photo cards */
          <>
            <HookOverlay config={config} />
            <OutroOverlay config={config} />
          </>
        )}
      </AbsoluteFill>

      {/* Cinematic 4-Corner Soft Vignette + Gentle Lower-Third Scrim for Minimalist Subtitles */}
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          zIndex: 42,
          background: [
            "radial-gradient(ellipse 88% 82% at 50% 46%, rgba(0, 0, 0, 0) 44%, rgba(4, 9, 18, 0.36) 100%)",
            "linear-gradient(180deg, rgba(4, 9, 18, 0.16) 0%, rgba(4, 9, 18, 0) 16%, rgba(4, 9, 18, 0) 58%, rgba(4, 9, 18, 0.42) 76%, rgba(4, 9, 18, 0.78) 100%)",
          ].join(", "),
        }}
      />

      {/* Minimalist Short-Film Subtitles (Lower 1/3 Safe Zone, Smooth 8px Fade-In Glide) */}
      {isShotMode ? (
        <ReelsCaption config={config} />
      ) : (
        <KeywordSubtitle config={config} />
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

      {/* Voiceover + Natural Ocean Waves (0.10) + Calm BGM (0.14 with 2s End Fade-Out) */}
      <AudioLayer config={config} />
    </AbsoluteFill>
  );
};
