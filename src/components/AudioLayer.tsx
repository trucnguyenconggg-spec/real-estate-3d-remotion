import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import type { RealEstateConfig } from "../types/config";
import { TIMELINE } from "../utils/timeline";

interface AudioLayerProps {
  config: RealEstateConfig;
}

export const AudioLayer: React.FC<AudioLayerProps> = ({ config }) => {
  if (!config.audio.enabled) {
    return null;
  }

  const master = config.audio.masterVolume;
  const { sfx } = config.audio;
  const { photos } = config.showcase;
  const perCardDuration =
    (TIMELINE.scene3.end - TIMELINE.scene3.start) / Math.max(1, photos.length);

  return (
    <>
      {/* Subtle Ambient Cinematic Pad Bed */}
      <Sequence from={0} durationInFrames={TIMELINE.totalFrames}>
        <Audio
          src={staticFile(sfx.ambientBed)}
          volume={config.audio.ambientVolume * master}
        />
      </Sequence>

      {/* Scene 1: Deep Cinematic Fly-In Whoosh */}
      <Sequence from={4} durationInFrames={105}>
        <Audio src={staticFile(sfx.whooshFlyIn)} volume={0.78 * master} />
      </Sequence>

      {/* Scene 1: Subtle Luxury Chime on 3D Parcel & Title Lock-In */}
      <Sequence from={TIMELINE.scene1.titleStart + 4} durationInFrames={90}>
        <Audio src={staticFile(sfx.chimeLuxury)} volume={0.32 * master} />
      </Sequence>

      {/* Scene 2 Transition Whoosh */}
      <Sequence from={TIMELINE.scene2.start - 4} durationInFrames={36}>
        <Audio src={staticFile(sfx.whooshSoft)} volume={0.42 * master} />
      </Sequence>

      {/* Scene 2: 3 Sequential Beam Launch Sweeps + Frame-Exact Pin Pop SFX */}
      {TIMELINE.scene2.beams.map((beam, idx) => (
        <React.Fragment key={idx}>
          <Sequence from={beam.start} durationInFrames={30}>
            <Audio src={staticFile(sfx.beamLaunch)} volume={0.46 * master} />
          </Sequence>
          <Sequence from={beam.arrive} durationInFrames={18}>
            <Audio src={staticFile(sfx.pinPop)} volume={0.82 * master} />
          </Sequence>
        </React.Fragment>
      ))}

      {/* Scene 3: Blur Transition + 3D Glass Card Slide Whooshes */}
      {photos.map((_, idx) => (
        <Sequence
          key={`card-sfx-${idx}`}
          from={Math.round(TIMELINE.scene3.start + idx * perCardDuration)}
          durationInFrames={34}
        >
          <Audio src={staticFile(sfx.whooshSoft)} volume={0.5 * master} />
        </Sequence>
      ))}

      {/* Scene 4: Spec Reveal Transition Whoosh */}
      <Sequence from={TIMELINE.scene4.start - 4} durationInFrames={36}>
        <Audio src={staticFile(sfx.whooshSoft)} volume={0.48 * master} />
      </Sequence>

      {/* Scene 4: Rich Luxury Closing Chime synced with Glowing CTA Lock-in */}
      <Sequence from={TIMELINE.scene4.chimeFrame} durationInFrames={96}>
        <Audio src={staticFile(sfx.chimeLuxury)} volume={0.85 * master} />
      </Sequence>
    </>
  );
};
