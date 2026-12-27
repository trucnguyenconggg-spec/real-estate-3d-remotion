import React, { useEffect, useMemo, useState } from "react";
import {
  Audio,
  continueRender,
  delayRender,
  Sequence,
  staticFile,
} from "remotion";
import type { TravelRouteConfig } from "../types/config";
import { buildTimeline } from "../utils/timeline";

interface AudioLayerProps {
  config: TravelRouteConfig;
}

/**
 * Safely checks whether public/<voiceover> exists (supports both audio.voiceover and legacy audio.voiceoverPath).
 * - If present: plays voiceover at audio.voiceVolume (default 1.0) and ducks BGM to audio.bgmVolumeWhenVoice (default 0.15).
 * - If absent: runs BGM + refined SFX normally with zero errors.
 */
export const AudioLayer: React.FC<AudioLayerProps> = ({ config }) => {
  const [hasVoiceover, setHasVoiceover] = useState(false);
  const timeline = useMemo(() => buildTimeline(config), [config]);

  const voiceoverFile = config.audio.voiceover || config.audio.voiceoverPath;
  const bgmFile = config.audio.bgm || config.audio.sfx.ambientOcean;

  useEffect(() => {
    setHasVoiceover(false);
    if (!config.audio.enabled || !voiceoverFile) {
      return;
    }

    const handle = delayRender("Checking optional voiceover audio file", {
      timeoutInMilliseconds: 6000,
    });
    let cancelled = false;

    const finish = (exists: boolean) => {
      if (!cancelled) {
        setHasVoiceover(exists);
      }
      continueRender(handle);
    };

    const url = staticFile(voiceoverFile);
    fetch(url, { method: "HEAD" })
      .then((res) => {
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        const contentLen = res.headers.get("content-length");
        const isNonEmpty = contentLen === null || Number(contentLen) > 0;
        const isAudio =
          res.ok && !contentType.includes("text/html") && isNonEmpty;
        finish(isAudio);
      })
      .catch(() => finish(false));

    return () => {
      cancelled = true;
    };
  }, [config.audio.enabled, voiceoverFile]);

  if (!config.audio.enabled) return null;

  const master = config.audio.masterVolume;
  const { sfx } = config.audio;

  const voiceVolume = config.audio.voiceVolume ?? 1.0;
  const duckedBgmVolume =
    config.audio.bgmVolumeWhenVoice ??
    config.audio.ambientVolumeWithVoiceover ??
    0.15;

  // Automatically duck background music to 0.15 when voiceover is active
  const ambientVolume = hasVoiceover
    ? duckedBgmVolume
    : config.audio.ambientVolume * master;

  const sfxScale = hasVoiceover ? 0.62 : 1.0;

  const isSingleSpot = config.template === "single-spot";

  // Deep velvety aerial whoosh on Hook/Transition, Stop flights (only first dive for single-spot), and Outro pullback
  const whooshFrames = [
    ...(config.hook.visualType === "photo" ? [] : [4]),
    ...(isSingleSpot
      ? timeline.stops.slice(0, 1).map((s) => s.legStart + 2)
      : timeline.stops.map((s) => s.legStart + 2)),
    timeline.outro.start + 2,
  ].filter((f) => f >= 0 && f < timeline.totalFrames - 8);

  // Warm soft pop synced to each photo card entrance (+ mystery pin if configured)
  const popFrames = [
    ...timeline.stops.map((s) => s.cardInFrame),
    ...(config.outro.mysteryPin ? [timeline.outro.mysteryPinFrame] : []),
  ].filter((f) => f >= 0 && f < timeline.totalFrames - 4);

  const closingChimeFrom = timeline.outro.ctaInFrame + 2;
  const closingChimeDur = Math.max(
    1,
    Math.min(84, timeline.totalFrames - closingChimeFrom)
  );

  return (
    <>
      {/* Optional Voiceover Track (volume 1.0 when public/audio/<id>-vo.mp3 exists) */}
      {hasVoiceover && voiceoverFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio src={staticFile(voiceoverFile)} volume={voiceVolume} />
        </Sequence>
      ) : null}

      {/* Looping Coastal Ambient Bed (auto-ducks to 0.15 with voiceover) */}
      {bgmFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio src={staticFile(bgmFile)} volume={ambientVolume} loop />
        </Sequence>
      ) : null}

      {/* Subtle Warm Chime on Hook Reveal */}
      {timeline.totalFrames > 20 ? (
        <Sequence
          from={12}
          durationInFrames={Math.min(76, timeline.totalFrames - 12)}
        >
          <Audio
            src={staticFile(sfx.chimeWarm)}
            volume={0.28 * master * sfxScale}
          />
        </Sequence>
      ) : null}

      {/* Deep, Clean Aerial Whooshes during Camera Flights */}
      {whooshFrames.map((fromFrame, idx) => (
        <Sequence
          key={`whoosh-${idx}`}
          from={fromFrame}
          durationInFrames={Math.min(68, timeline.totalFrames - fromFrame)}
        >
          <Audio
            src={staticFile(sfx.whooshDeep)}
            volume={0.56 * master * sfxScale}
          />
        </Sequence>
      ))}

      {/* Soft, Refined Pops when Photo Cards & Pins Appear */}
      {popFrames.map((fromFrame, idx) => (
        <Sequence
          key={`pop-${idx}`}
          from={fromFrame}
          durationInFrames={Math.min(14, timeline.totalFrames - fromFrame)}
        >
          <Audio
            src={staticFile(sfx.popSoft)}
            volume={0.62 * master * sfxScale}
          />
        </Sequence>
      ))}

      {/* Warm Closing Chime on Outro Card */}
      {closingChimeFrom < timeline.totalFrames - 4 ? (
        <Sequence from={closingChimeFrom} durationInFrames={closingChimeDur}>
          <Audio
            src={staticFile(sfx.chimeWarm)}
            volume={0.58 * master * sfxScale}
          />
        </Sequence>
      ) : null}
    </>
  );
};
