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
import { buildShotSchedule } from "../utils/shotTimeline";

interface AudioLayerProps {
  config: TravelRouteConfig;
}

/**
 * Safely checks whether public/<voiceover> exists (supports both audio.voiceover and legacy audio.voiceoverPath).
 * - If present: plays voiceover at audio.voiceVolume (default 1.0) and ducks gentle BGM to 0.15-0.18 (default 0.16).
 * - If absent: runs BGM + refined transition SFX normally with zero errors.
 * - Supports both fast-paced Reels 8-10 shot transitions and legacy multi-stop timelines.
 */
export const AudioLayer: React.FC<AudioLayerProps> = ({ config }) => {
  const [hasVoiceover, setHasVoiceover] = useState(false);
  const isShotMode = Boolean(config.shots && config.shots.length > 0);
  const timeline = useMemo(() => buildTimeline(config), [config]);
  const shotSchedule = useMemo(() => buildShotSchedule(config), [config]);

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
  const totalFrames = isShotMode ? shotSchedule.totalFrames : timeline.totalFrames;

  const voiceVolume = config.audio.voiceVolume ?? 1.0;
  const duckedBgmVolume = Math.max(
    0.15,
    Math.min(
      0.18,
      config.audio.bgmVolumeWhenVoice ??
        config.audio.ambientVolumeWithVoiceover ??
        0.16
    )
  );

  // Keep calm ambient bed smoothly at 0.15-0.18 when voiceover is active
  const ambientVolume = hasVoiceover
    ? duckedBgmVolume
    : Math.min(0.22, config.audio.ambientVolume * master);

  const sfxScale = hasVoiceover ? 0.48 : 0.85;

  if (isShotMode) {
    const shotEvents = shotSchedule.shots
      .map((item, idx) => {
        const kind =
          item.shot.sfx ??
          (idx === 0
            ? "chime"
            : item.shot.type === "map3d"
              ? "whoosh"
              : "pop");
        if (kind === "none") return null;
        return {
          key: `shot-sfx-${idx}-${kind}`,
          from: Math.max(0, item.startFrame),
          kind,
        };
      })
      .filter(
        (ev): ev is { key: string; from: number; kind: "whoosh" | "pop" | "chime" } =>
          Boolean(ev) && ev!.from < totalFrames - 6
      );

    return (
      <>
        {hasVoiceover && voiceoverFile ? (
          <Sequence from={0} durationInFrames={totalFrames}>
            <Audio src={staticFile(voiceoverFile)} volume={voiceVolume} />
          </Sequence>
        ) : null}

        {bgmFile ? (
          <Sequence from={0} durationInFrames={totalFrames}>
            <Audio src={staticFile(bgmFile)} volume={ambientVolume} loop />
          </Sequence>
        ) : null}

        {shotEvents.map((ev) => {
          const src =
            ev.kind === "whoosh"
              ? sfx.whooshDeep
              : ev.kind === "chime"
                ? sfx.chimeWarm
                : sfx.popSoft;
          const dur =
            ev.kind === "pop" ? 14 : ev.kind === "whoosh" ? 36 : 48;
          const vol =
            ev.kind === "pop"
              ? 0.42 * master * sfxScale
              : ev.kind === "whoosh"
                ? 0.36 * master * sfxScale
                : 0.28 * master * sfxScale;

          return (
            <Sequence
              key={ev.key}
              from={ev.from}
              durationInFrames={Math.max(1, Math.min(dur, totalFrames - ev.from))}
            >
              <Audio src={staticFile(src)} volume={vol} />
            </Sequence>
          );
        })}
      </>
    );
  }

  const isSingleSpot = config.template === "single-spot";

  const whooshFrames = [
    ...(config.hook.visualType === "photo" ? [] : [4]),
    ...(isSingleSpot
      ? timeline.stops.slice(0, 1).map((s) => s.legStart + 2)
      : timeline.stops.map((s) => s.legStart + 2)),
    timeline.outro.start + 2,
  ].filter((f) => f >= 0 && f < timeline.totalFrames - 8);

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
      {hasVoiceover && voiceoverFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio src={staticFile(voiceoverFile)} volume={voiceVolume} />
        </Sequence>
      ) : null}

      {bgmFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio src={staticFile(bgmFile)} volume={ambientVolume} loop />
        </Sequence>
      ) : null}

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
