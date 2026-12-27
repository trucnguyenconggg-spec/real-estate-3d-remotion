import rawConfig from "../../config.json";

export type LatLngTuple = [number, number]; // [lat, lng]
export type LngLatTuple = [number, number]; // [lng, lat] for MapLibre GL JS

export interface StopCameraConfig {
  zoom: number;
  pitch: number;
  bearingStart: number;
  bearingEnd: number;
}

export interface RouteStopConfig {
  id: string;
  order: number;
  legBadge: string;
  name: string;
  shortName: string;
  time: string;
  km: number;
  caption: string;
  tip?: string;
  coordinates: LatLngTuple;
  routeWaypointIndex: number;
  image: string;
  imageCredit: string;
  color: string;
  camera: StopCameraConfig;
}

export type KeywordVariant = "amber" | "cyan" | "white-outline" | "red-pulse";
export type KeywordAnimation = "pop" | "slide";

export interface KeywordSubtitleItem {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  variant: KeywordVariant;
  animation: KeywordAnimation;
}

export interface MysteryPinConfig {
  coordinates: LatLngTuple;
  anchorFrom: LatLngTuple;
  symbol: string;
  label: string;
}

export interface NarrationProsody {
  rate?: string;
  pitch?: string;
  pauseAfterSec?: number;
}

export interface NarrationSegment {
  id: string;
  phase?: "hook" | "waypoint" | "outro";
  waypointIndex?: number;
  text: string;
  prosody?: NarrationProsody;
  startSec?: number;
  endSec?: number;
}

export interface HookConfig {
  visualType?: "map" | "photo";
  durationSec?: number;
  image?: string;
  imageCredit?: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  note: string;
}

export interface AudioConfig {
  enabled: boolean;
  masterVolume: number;
  ambientVolume: number;
  ambientVolumeWithVoiceover: number;
  voiceoverPath: string;
  voiceover?: string;
  voice?: string;
  bgm?: string;
  voiceVolume?: number;
  bgmVolumeWhenVoice?: number;
  sfx: {
    whooshDeep: string;
    popSoft: string;
    chimeWarm: string;
    ambientOcean: string;
  };
}

export interface TravelRouteConfig {
  id?: string;
  title?: string;
  subtitle?: string;
  template?: string;
  video: {
    id: string;
    width: number;
    height: number;
    fps: number;
    durationInSeconds: number;
    /** Original authored duration before dynamic TTS/ffprobe override */
    baseDurationInSeconds?: number;
  };
  chrome: {
    topLeftLabel: string;
    topRightLabel: string;
    subBadge?: string;
  };
  hook: HookConfig;
  outro: {
    badge: string;
    question: string;
    mysteryPin?: MysteryPinConfig;
  };
  theme: {
    primaryGold: string;
    amberGold: string;
    brightGold: string;
    accentCyan: string;
    accentEmerald: string;
    accentCoral: string;
    mysteryRed: string;
    darkBg: string;
  };
  map: {
    tileUrl: string;
    attribution: string;
    terrain: {
      tileUrl: string;
      encoding: "terrarium" | "mapbox";
      exaggeration: number;
    };
    overviewCenter: LatLngTuple;
    overviewZoom?: number;
    outroCenter: LatLngTuple;
    outroZoom?: number;
  };
  routeWaypoints: LatLngTuple[];
  stops: RouteStopConfig[];
  waypoints?: RouteStopConfig[];
  narration?: NarrationSegment[];
  keywords: KeywordSubtitleItem[];
  audio: AudioConfig;
}

export type RawTravelRouteConfig = Omit<
  TravelRouteConfig,
  "stops" | "audio"
> & {
  stops?: RouteStopConfig[];
  waypoints?: RouteStopConfig[];
  audio?: Partial<AudioConfig> & {
    sfx?: Partial<AudioConfig["sfx"]>;
  };
};

export const projectConfig = rawConfig as TravelRouteConfig;
