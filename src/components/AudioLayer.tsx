import React, { useEffect, useMemo, useState } from "react";
import {
  Audio,
  continueRender,
  delayRender,
  interpolate,
  Sequence,
  staticFile,
} from "remotion";
import type { TravelRouteConfig } from "../types/config";
import { buildTimeline, clamp } from "../utils/timeline";
import { buildShotSchedule } from "../utils/shotTimeline";

interface AudioLayerProps {
  config: TravelRouteConfig;
}

/**
 * Safely checks whether a static audio file in `public/` exists and is non-empty.
 */
function useOptionalStaticAudio(
  enabled: boolean,
  relPath?: string,
  label = "Checking optional audio file"
): boolean {
  const [exists, setExists] = useState(false);

  useEffect(() => {
    setExists(false);
    if (!enabled || !relPath) {
      return;
    }

    const handle = delayRender(label, { timeoutInMilliseconds: 6000 });
    let cancelled = false;

    const finish = (ok: boolean) => {
      if (!cancelled) {
        setExists(ok);
      }
      continueRender(handle);
    };

    fetch(staticFile(relPath), { method: "HEAD" })
      .then((res) => {
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        const contentLen = res.headers.get("content-length");
        const isNonEmpty = contentLen === null || Number(contentLen) > 0;
        finish(res.ok && !contentType.includes("text/html") && isNonEmpty);
      })
      .catch(() => finish(false));

    return () => {
      cancelled = true;
    };
  }, [enabled, relPath, label]);

  return exists;
}

/**
 * Cinematic v1.0 Audio Mixer:
 * - Voiceover (`public/audio/<id>-vo.mp3`): volume 1.0 (safe HEAD check).
 * - Natural Environment Ambient (`public/audio/ocean-waves.mp3`): volume 0.10 throughout,
 *   skipped safely if absent, smooth 2s fade-out at end.
 * - Background Music (`bgm`): volume 0.14 with voiceover, smooth 2s fade-out at end.
 * - Subtle transition SFX scaled gently so atmosphere and breathing room shine.
 */
export const AudioLayer: React.FC<AudioLayerProps> = ({ config }) => {
  const isShotMode = Boolean(config.shots && config.shots.length > 0);
  const timeline = useMemo(() => buildTimeline(config), [config]);
  const shotSchedule = useMemo(() => buildShotSchedule(config), [config]);

  const voiceoverFile = config.audio.voiceover || config.audio.voiceoverPath;
  const ambientTrackFile = config.audio.ambientTrack || "audio/ocean-waves.mp3";
  const bgmFile = config.audio.bgm || config.audio.sfx.ambientOcean;

  const hasVoiceover = useOptionalStaticAudio(
    config.audio.enabled,
    voiceoverFile,
    "Checking optional voiceover audio file"
  );
  const hasAmbientTrack = useOptionalStaticAudio(
    config.audio.enabled,
    ambientTrackFile,
    "Checking optional ocean ambient track"
  );

  if (!config.audio.enabled) return null;

  const master = config.audio.masterVolume;
  const { sfx } = config.audio;
  const fps = config.video.fps || 30;
  const totalFrames = isShotMode ? shotSchedule.totalFrames : timeline.totalFrames;
  const fadeOutFrames = Math.max(12, Math.round(2.0 * fps));
  const fadeOutStart = Math.max(0, totalFrames - fadeOutFrames);

  const voiceVolume = config.audio.voiceVolume ?? 1.0;
  // Background music sits gently at 0.14 (auto-fades out smoothly over final 2 seconds)
  const bgmBaseVolume = hasVoiceover
    ? (config.audio.bgmVolumeWhenVoice ?? 0.14)
    : Math.min(0.18, config.audio.ambientVolume * master);
  const bgmVolumeCurve = (f: number) =>
    interpolate(
      f,
      [0, 12, fadeOutStart, totalFrames],
      [0, bgmBaseVolume, bgmBaseVolume, 0],
      clamp
    );

  // Natural ocean waves ambient bed at 0.10 throughout with smooth 2s ending fade-out
  const oceanBaseVolume = config.audio.ambientTrackVolume ?? 0.1;
  const oceanVolumeCurve = (f: number) =>
    interpolate(
      f,
      [0, 15, fadeOutStart, totalFrames],
      [0, oceanBaseVolume, oceanBaseVolume, 0],
      clamp
    );

  const sfxScale = hasVoiceover ? 0.34 : 0.65;

  if (isShotMode) {
    const shotEvents = shotSchedule.shots
      .map((item, idx) => {
        const kind =
          item.shot.sfx ??
          (idx === 0
            ? "none"
            : item.shot.type === "map3d"
              ? "whoosh"
              : "none");
        if (kind === "none") return null;
        return {
          key: `shot-sfx-${idx}-${kind}`,
          from: Math.max(0, item.startFrame),
          kind,
        };
      })
      .filter(
        (ev): ev is { key: string; from: number; kind: "whoosh" | "pop" | "chime" } =>
          Boolean(ev) && ev!.from < totalFrames - 10
      );

    return (
      <>
        {hasVoiceover && voiceoverFile ? (
          <Sequence from={0} durationInFrames={totalFrames}>
            <Audio src={staticFile(voiceoverFile)} volume={voiceVolume} />
          </Sequence>
        ) : null}

        {/* Natural Ocean Waves Environment Track (0.10, smooth 2s end fade-out) */}
        {hasAmbientTrack && ambientTrackFile ? (
          <Sequence from={0} durationInFrames={totalFrames}>
            <Audio
              src={staticFile(ambientTrackFile)}
              volume={oceanVolumeCurve}
              loop
            />
          </Sequence>
        ) : null}

        {/* Calm Background Music (0.14, smooth 2s end fade-out) */}
        {bgmFile ? (
          <Sequence from={0} durationInFrames={totalFrames}>
            <Audio src={staticFile(bgmFile)} volume={bgmVolumeCurve} loop />
          </Sequence>
        ) : null}

        {/* Restrained Cinema Transition SFX */}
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
              ? 0.3 * master * sfxScale
              : ev.kind === "whoosh"
                ? 0.32 * master * sfxScale
                : 0.24 * master * sfxScale;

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

  return (
    <>
      {hasVoiceover && voiceoverFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio src={staticFile(voiceoverFile)} volume={voiceVolume} />
        </Sequence>
      ) : null}

      {hasAmbientTrack && ambientTrackFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio
            src={staticFile(ambientTrackFile)}
            volume={oceanVolumeCurve}
            loop
          />
        </Sequence>
      ) : null}

      {bgmFile ? (
        <Sequence from={0} durationInFrames={timeline.totalFrames}>
          <Audio src={staticFile(bgmFile)} volume={bgmVolumeCurve} loop />
        </Sequence>
      ) : null}
    </>
  );
};
