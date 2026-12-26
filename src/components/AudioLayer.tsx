import React, { useEffect, useState } from "react";
import {
  Audio,
  continueRender,
  delayRender,
  Sequence,
  staticFile,
} from "remotion";
import type { TravelRouteConfig } from "../types/config";
import { TIMELINE } from "../utils/timeline";

interface AudioLayerProps {
  config: TravelRouteConfig;
}

/**
 * Checks once whether public/<voiceoverPath> exists (e.g. public/audio/voiceover.mp3).
 * - If present: plays ElevenLabs voiceover at volume 1.0 and ducks background music to 0.15.
 * - If absent: plays background music (0.24) + refined SFX normally with zero errors.
 */
export const AudioLayer: React.FC<AudioLayerProps> = ({ config }) => {
  const [hasVoiceover, setHasVoiceover] = useState(false);

  useEffect(() => {
    if (!config.audio.enabled || !config.audio.voiceoverPath) {
      return;
    }

    const handle = delayRender("Checking optional ElevenLabs voiceover file", {
      timeoutInMilliseconds: 6000,
    });
    let cancelled = false;

    const finish = (exists: boolean) => {
      if (!cancelled) {
        setHasVoiceover(exists);
      }
      continueRender(handle);
    };

    const url = staticFile(config.audio.voiceoverPath);
    fetch(url, { method: "HEAD" })
      .then((res) => {
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        const isAudio =
          res.ok &&
          !contentType.includes("text/html") &&
          Number(res.headers.get("content-length") || "1") > 0;
        finish(isAudio);
      })
      .catch(() => finish(false));

    return () => {
      cancelled = true;
    };
  }, [config.audio.enabled, config.audio.voiceoverPath]);

  if (!config.audio.enabled) return null;

  const master = config.audio.masterVolume;
  const { sfx } = config.audio;

  // Automatically duck background ambient music to 0.15 when ElevenLabs voiceover is active
  const ambientVolume = hasVoiceover
    ? config.audio.ambientVolumeWithVoiceover
    : config.audio.ambientVolume * master;

  const sfxScale = hasVoiceover ? 0.65 : 1.0;

  // Deep velvety aerial whoosh on Hook, Legs 1-6, and Outro pullback
  const whooshFrames = [
    4,
    ...TIMELINE.stops.map((s) => s.legStart + 2),
    TIMELINE.outro.start + 2,
  ];

  // Warm soft pop synced to each photo card entrance + mystery pin reveal
  const popFrames = [
    ...TIMELINE.stops.map((s) => s.cardInFrame),
    TIMELINE.outro.mysteryPinFrame,
  ];

  return (
    <>
      {/* Optional ElevenLabs Voiceover Track (volume 1.0 when public/audio/voiceover.mp3 is present) */}
      {hasVoiceover && config.audio.voiceoverPath ? (
        <Sequence from={0} durationInFrames={TIMELINE.totalFrames}>
          <Audio src={staticFile(config.audio.voiceoverPath)} volume={1.0} />
        </Sequence>
      ) : null}

      {/* Whisper-Soft 45s Warm Coastal Ambient Bed (auto-ducks to 0.15 with voiceover) */}
      <Sequence from={0} durationInFrames={TIMELINE.totalFrames}>
        <Audio src={staticFile(sfx.ambientOcean)} volume={ambientVolume} />
      </Sequence>

      {/* Subtle Warm Chime on Hook Reveal */}
      <Sequence from={12} durationInFrames={76}>
        <Audio
          src={staticFile(sfx.chimeWarm)}
          volume={0.28 * master * sfxScale}
        />
      </Sequence>

      {/* Deep, Clean Aerial Whooshes during Camera Flights */}
      {whooshFrames.map((fromFrame, idx) => (
        <Sequence key={`whoosh-${idx}`} from={fromFrame} durationInFrames={68}>
          <Audio
            src={staticFile(sfx.whooshDeep)}
            volume={0.56 * master * sfxScale}
          />
        </Sequence>
      ))}

      {/* Soft, Refined Pops when Photo Cards & Red Mystery Pin Appear */}
      {popFrames.map((fromFrame, idx) => (
        <Sequence key={`pop-${idx}`} from={fromFrame} durationInFrames={14}>
          <Audio
            src={staticFile(sfx.popSoft)}
            volume={0.62 * master * sfxScale}
          />
        </Sequence>
      ))}

      {/* Warm Closing Chime on Outro Question */}
      <Sequence from={TIMELINE.outro.ctaInFrame + 2} durationInFrames={84}>
        <Audio
          src={staticFile(sfx.chimeWarm)}
          volume={0.58 * master * sfxScale}
        />
      </Sequence>
    </>
  );
};
