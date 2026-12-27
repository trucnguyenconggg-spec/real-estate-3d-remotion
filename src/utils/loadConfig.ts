import { staticFile } from "remotion";
import defaultConfigRaw from "../../configs/default.json";
import cuLaoMaiNhaConfigRaw from "../../configs/cu-lao-mai-nha.json";
import ganhDaDiaConfigRaw from "../../configs/ganh-da-dia.json";
import type {
  AudioConfig,
  RawTravelRouteConfig,
  RouteStopConfig,
  TravelRouteConfig,
} from "../types/config";

export const DEFAULT_CONFIG_FILE = "configs/cu-lao-mai-nha.json";

const BUNDLED_CONFIGS: Record<string, RawTravelRouteConfig> = {
  "configs/cu-lao-mai-nha.json":
    cuLaoMaiNhaConfigRaw as unknown as RawTravelRouteConfig,
  "cu-lao-mai-nha.json":
    cuLaoMaiNhaConfigRaw as unknown as RawTravelRouteConfig,
  "cu-lao-mai-nha": cuLaoMaiNhaConfigRaw as unknown as RawTravelRouteConfig,
  "configs/ganh-da-dia.json":
    ganhDaDiaConfigRaw as unknown as RawTravelRouteConfig,
  "ganh-da-dia.json": ganhDaDiaConfigRaw as unknown as RawTravelRouteConfig,
  "ganh-da-dia": ganhDaDiaConfigRaw as unknown as RawTravelRouteConfig,
  "configs/default.json": defaultConfigRaw as unknown as RawTravelRouteConfig,
  "default.json": defaultConfigRaw as unknown as RawTravelRouteConfig,
  "config.json": defaultConfigRaw as unknown as RawTravelRouteConfig,
  default: defaultConfigRaw as unknown as RawTravelRouteConfig,
};

export interface ConfigOverrides {
  fps?: number;
  durationInSeconds?: number;
  durationInFrames?: number;
}

function normalizePathKey(configFile?: string): string {
  if (!configFile || typeof configFile !== "string") {
    return DEFAULT_CONFIG_FILE;
  }
  return configFile.trim().replace(/^\.?\//, "");
}

function normalizeAudio(
  rawAudio: RawTravelRouteConfig["audio"],
  fallback: AudioConfig
): AudioConfig {
  const sfx = {
    whooshDeep: rawAudio?.sfx?.whooshDeep ?? fallback.sfx.whooshDeep,
    popSoft: rawAudio?.sfx?.popSoft ?? fallback.sfx.popSoft,
    chimeWarm: rawAudio?.sfx?.chimeWarm ?? fallback.sfx.chimeWarm,
    ambientOcean:
      rawAudio?.bgm ?? rawAudio?.sfx?.ambientOcean ?? fallback.sfx.ambientOcean,
  };

  const voiceover =
    rawAudio?.voiceover ?? rawAudio?.voiceoverPath ?? fallback.voiceoverPath;
  const bgm = rawAudio?.bgm ?? sfx.ambientOcean;
  const bgmVolumeWhenVoice =
    rawAudio?.bgmVolumeWhenVoice ??
    rawAudio?.ambientVolumeWithVoiceover ??
    0.14;

  return {
    enabled: rawAudio?.enabled ?? fallback.enabled,
    masterVolume: rawAudio?.masterVolume ?? fallback.masterVolume,
    ambientVolume: rawAudio?.ambientVolume ?? fallback.ambientVolume,
    ambientVolumeWithVoiceover: bgmVolumeWhenVoice,
    voiceoverPath: voiceover,
    voiceover,
    voice: rawAudio?.voice ?? fallback.voice,
    rate: rawAudio?.rate ?? fallback.rate,
    bgm,
    voiceVolume: rawAudio?.voiceVolume ?? 1.0,
    bgmVolumeWhenVoice,
    ambientTrack: rawAudio?.ambientTrack ?? "audio/ocean-waves.mp3",
    ambientTrackVolume: rawAudio?.ambientTrackVolume ?? 0.1,
    sfx,
  };
}

export function normalizeConfig(
  raw: RawTravelRouteConfig,
  overrides?: ConfigOverrides
): TravelRouteConfig {
  const fallback = cuLaoMaiNhaConfigRaw as unknown as TravelRouteConfig;
  const fallbackStops =
    (fallback.stops && fallback.stops.length > 0
      ? fallback.stops
      : fallback.waypoints) || [];

  const stops: RouteStopConfig[] =
    raw.stops && raw.stops.length > 0
      ? raw.stops
      : raw.waypoints && raw.waypoints.length > 0
        ? raw.waypoints
        : fallbackStops;

  const fps =
    typeof overrides?.fps === "number" &&
    Number.isFinite(overrides.fps) &&
    overrides.fps >= 12 &&
    overrides.fps <= 60
      ? Math.round(overrides.fps)
      : raw.video?.fps ?? fallback.video.fps;
  const authoredDuration =
    raw.video?.durationInSeconds ?? fallback.video.durationInSeconds;

  let resolvedDurationSec = authoredDuration;
  if (
    typeof overrides?.durationInSeconds === "number" &&
    Number.isFinite(overrides.durationInSeconds) &&
    overrides.durationInSeconds > 0
  ) {
    resolvedDurationSec = overrides.durationInSeconds;
  } else if (
    typeof overrides?.durationInFrames === "number" &&
    Number.isFinite(overrides.durationInFrames) &&
    overrides.durationInFrames > 0
  ) {
    resolvedDurationSec = overrides.durationInFrames / fps;
  }

  const routeWaypoints =
    raw.template === "single-spot" || raw.template === "reels-shots"
      ? raw.routeWaypoints && raw.routeWaypoints.length > 0
        ? raw.routeWaypoints
        : stops.length > 0
          ? [stops[0].coordinates]
          : []
      : raw.routeWaypoints && raw.routeWaypoints.length >= 2
        ? raw.routeWaypoints
        : stops.map((s) => s.coordinates);

  return {
    ...fallback,
    ...raw,
    video: {
      ...fallback.video,
      ...raw.video,
      fps,
      durationInSeconds: resolvedDurationSec,
      baseDurationInSeconds:
        raw.video?.baseDurationInSeconds ?? authoredDuration,
    },
    chrome: {
      ...fallback.chrome,
      ...raw.chrome,
    },
    hook: {
      ...fallback.hook,
      ...raw.hook,
    },
    outro: {
      badge: raw.outro?.badge ?? fallback.outro.badge,
      question: raw.outro?.question ?? fallback.outro.question,
      mysteryPin: raw.outro?.mysteryPin,
    },
    theme: {
      ...fallback.theme,
      ...raw.theme,
    },
    map: {
      ...fallback.map,
      ...raw.map,
      terrain: {
        ...fallback.map.terrain,
        ...raw.map?.terrain,
      },
    },
    routeWaypoints,
    stops,
    waypoints: raw.waypoints ?? stops,
    shots: raw.shots,
    subtitles: raw.subtitles,
    narration: raw.narration,
    keywords: raw.keywords ?? [],
    captionPost: raw.captionPost,
    audio: normalizeAudio(raw.audio, fallback.audio),
  };
}

export function resolveConfigSync(
  configFile?: string,
  overrides?: ConfigOverrides
): TravelRouteConfig {
  const key = normalizePathKey(configFile);
  const matched =
    BUNDLED_CONFIGS[key] ??
    BUNDLED_CONFIGS[key.replace(/^configs\//, "")] ??
    BUNDLED_CONFIGS[DEFAULT_CONFIG_FILE];
  return normalizeConfig(matched, overrides);
}

export async function resolveConfigAsync(
  configFile?: string,
  overrides?: ConfigOverrides
): Promise<TravelRouteConfig> {
  const key = normalizePathKey(configFile);
  const direct =
    BUNDLED_CONFIGS[key] ?? BUNDLED_CONFIGS[key.replace(/^configs\//, "")];
  if (direct) {
    return normalizeConfig(direct, overrides);
  }

  // Dynamic configs generated at runtime (e.g. configs/auto-latest.json mirrored to public/configs/)
  const candidates = [
    key,
    key.startsWith("configs/") ? key : `configs/${key}`,
  ];
  for (const candidate of candidates) {
    try {
      const res = await fetch(staticFile(candidate));
      if (res.ok) {
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        if (!contentType.includes("text/html")) {
          const parsed = (await res.json()) as RawTravelRouteConfig;
          return normalizeConfig(parsed, overrides);
        }
      }
    } catch {
      // Try next candidate
    }
  }

  console.warn(
    `[loadConfig] Config "${key}" not found in bundled registry or public/configs/; falling back to "${DEFAULT_CONFIG_FILE}".`
  );
  return normalizeConfig(BUNDLED_CONFIGS[DEFAULT_CONFIG_FILE], overrides);
}
