import { staticFile } from "remotion";
import defaultConfigRaw from "../../configs/default.json";
import cuLaoMaiNhaConfigRaw from "../../configs/cu-lao-mai-nha.json";
import type {
  AudioConfig,
  RawTravelRouteConfig,
  RouteStopConfig,
  TravelRouteConfig,
} from "../types/config";

export const DEFAULT_CONFIG_FILE = "configs/default.json";

const BUNDLED_CONFIGS: Record<string, RawTravelRouteConfig> = {
  "configs/default.json": defaultConfigRaw as unknown as RawTravelRouteConfig,
  "default.json": defaultConfigRaw as unknown as RawTravelRouteConfig,
  "config.json": defaultConfigRaw as unknown as RawTravelRouteConfig,
  default: defaultConfigRaw as unknown as RawTravelRouteConfig,
  "configs/cu-lao-mai-nha.json":
    cuLaoMaiNhaConfigRaw as unknown as RawTravelRouteConfig,
  "cu-lao-mai-nha.json":
    cuLaoMaiNhaConfigRaw as unknown as RawTravelRouteConfig,
  "cu-lao-mai-nha": cuLaoMaiNhaConfigRaw as unknown as RawTravelRouteConfig,
};

export interface ConfigOverrides {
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
    fallback.ambientVolumeWithVoiceover;

  return {
    enabled: rawAudio?.enabled ?? fallback.enabled,
    masterVolume: rawAudio?.masterVolume ?? fallback.masterVolume,
    ambientVolume: rawAudio?.ambientVolume ?? fallback.ambientVolume,
    ambientVolumeWithVoiceover: bgmVolumeWhenVoice,
    voiceoverPath: voiceover,
    voiceover,
    bgm,
    voiceVolume: rawAudio?.voiceVolume ?? 1.0,
    bgmVolumeWhenVoice,
    sfx,
  };
}

export function normalizeConfig(
  raw: RawTravelRouteConfig,
  overrides?: ConfigOverrides
): TravelRouteConfig {
  const fallback = defaultConfigRaw as unknown as TravelRouteConfig;
  const stops: RouteStopConfig[] =
    raw.stops && raw.stops.length > 0
      ? raw.stops
      : raw.waypoints && raw.waypoints.length > 0
        ? raw.waypoints
        : fallback.stops;

  const fps = raw.video?.fps ?? fallback.video.fps;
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
    raw.routeWaypoints && raw.routeWaypoints.length >= 2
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
    narration: raw.narration,
    keywords: raw.keywords ?? [],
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

  // Fallback for future configs placed in public/configs/<name>.json
  try {
    const res = await fetch(staticFile(key));
    if (res.ok) {
      const parsed = (await res.json()) as RawTravelRouteConfig;
      return normalizeConfig(parsed, overrides);
    }
  } catch {
    // Fall through to default config
  }

  console.warn(
    `[loadConfig] Config "${key}" not found in bundled registry; falling back to "${DEFAULT_CONFIG_FILE}".`
  );
  return normalizeConfig(BUNDLED_CONFIGS[DEFAULT_CONFIG_FILE], overrides);
}
