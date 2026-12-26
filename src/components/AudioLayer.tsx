import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import type { TravelRouteConfig } from "../types/config";
import { TIMELINE } from "../utils/timeline";

interface AudioLayerProps {
  config: TravelRouteConfig;
}

export const AudioLayer: React.FC<AudioLayerProps> = ({ config }) => {
  if (!config.audio.enabled) return null;

  const master = config.audio.masterVolume;
  const { sfx } = config.audio;

  // Deep velvety aerial whoosh on every camera flight (Hook, Legs 1-4, Outro pullback)
  const whooshFrames = [
    4,
    ...TIMELINE.stops.map((s) => s.legStart + 2),
    TIMELINE.outro.start + 2,
  ];

  // Warm soft organic pop synced right as each frosted glass Wikimedia photo card appears
  const popFrames = TIMELINE.stops.map((s) => s.cardInFrame);

  return (
    <>
      {/* Whisper-soft 42s Warm Coastal Ambient Bed */}
      <Sequence from={0} durationInFrames={TIMELINE.totalFrames}>
        <Audio
          src={staticFile(sfx.ambientOcean)}
          volume={config.audio.ambientVolume * master}
        />
      </Sequence>

      {/* Subtle Warm Chime on Hook Title Reveal */}
      <Sequence from={18} durationInFrames={80}>
        <Audio src={staticFile(sfx.chimeWarm)} volume={0.32 * master} />
      </Sequence>

      {/* Deep, Clean Aerial Whooshes during Camera Flights */}
      {whooshFrames.map((fromFrame, idx) => (
        <Sequence key={`whoosh-${idx}`} from={fromFrame} durationInFrames={68}>
          <Audio src={staticFile(sfx.whooshDeep)} volume={0.62 * master} />
        </Sequence>
      ))}

      {/* Soft, Refined Pops when Frosted Glass Photo Cards Appear */}
      {popFrames.map((fromFrame, idx) => (
        <Sequence key={`pop-${idx}`} from={fromFrame} durationInFrames={14}>
          <Audio src={staticFile(sfx.popSoft)} volume={0.68 * master} />
        </Sequence>
      ))}

      {/* Warm Closing Chime synced with Outro CTA Card */}
      <Sequence from={TIMELINE.outro.ctaInFrame + 2} durationInFrames={84}>
        <Audio src={staticFile(sfx.chimeWarm)} volume={0.65 * master} />
      </Sequence>
    </>
  );
};
