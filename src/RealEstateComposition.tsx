import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { RealEstateConfig } from "./types/config";
import { MapScene3D } from "./components/MapScene3D";
import { Scene1FlyIn } from "./components/Scene1FlyIn";
import { Scene2Connectivity } from "./components/Scene2Connectivity";
import { Scene3PhotoShowcase } from "./components/Scene3PhotoShowcase";
import { Scene4SpecCTA } from "./components/Scene4SpecCTA";
import { AudioLayer } from "./components/AudioLayer";
import { clamp, TIMELINE } from "./utils/timeline";

export type RealEstateCompositionProps = {
  config: RealEstateConfig;
};

export const RealEstateComposition: React.FC<RealEstateCompositionProps> = ({
  config,
}) => {
  const frame = useCurrentFrame();

  // Subtle global cinematic intro fade-in (0 -> 0.5s) & ultra-sleek bottom timeline bar
  const introFade = interpolate(frame, [0, 14], [1, 0], clamp);
  const progressPct = interpolate(
    frame,
    [0, TIMELINE.totalFrames - 1],
    [0, 100],
    clamp
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: config.theme.darkBg,
        overflow: "hidden",
      }}
    >
      {/* Layer 1: Live 3D MapLibre GL JS Esri World Imagery + 3D Parcel + Scene 1/2 Projected Overlays + Scene 3/4 Blur Scrim */}
      <MapScene3D config={config}>
        {(projection) => (
          <>
            <Scene1FlyIn config={config} projection={projection} />
            <Scene2Connectivity config={config} projection={projection} />
          </>
        )}
      </MapScene3D>

      {/* Layer 2: Scene 3 — 3D Tilted Glass Photo Showcase (renders above blurred map) */}
      <Scene3PhotoShowcase config={config} />

      {/* Layer 3: Scene 4 — Luxury Minimalist Spec Counters & Glowing CTA */}
      <Scene4SpecCTA config={config} />

      {/* Layer 4: Subtle Bottom Golden Timeline Progress Bar */}
      <div
        style={{
          position: "absolute",
          left: 56,
          right: 56,
          bottom: 42,
          height: 3,
          borderRadius: 99,
          backgroundColor: "rgba(255, 255, 255, 0.14)",
          overflow: "hidden",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: "100%",
            borderRadius: 99,
            background: `linear-gradient(90deg, ${config.theme.accentCyan} 0%, ${config.theme.primaryGold} 65%, #FFFFFF 100%)`,
            boxShadow: `0 0 12px ${config.theme.primaryGold}`,
          }}
        />
      </div>

      {/* Smooth Cinematic Black Curtain Opening */}
      {introFade > 0.005 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#030710",
            opacity: introFade,
            pointerEvents: "none",
          }}
        />
      ) : null}

      {/* Layer 5: Frame-Accurate SFX & Ambient Audio Track */}
      <AudioLayer config={config} />
    </AbsoluteFill>
  );
};
