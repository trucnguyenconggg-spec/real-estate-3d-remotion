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
  highlightWord?: string;
  variant: KeywordVariant;
  animation: KeywordAnimation;
}

export type ShotVisualType = "photo" | "map3d";
export type ShotTransitionType = "fade" | "slide-left" | "slide-up" | "zoom";
export type KenBurnsMotion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right";

export interface ShotDataCard {
  eyebrow?: string;
  title: string;
  metric?: string;
  detail?: string;
  accentColor?: string;
}

export interface ShotCameraConfig {
  center: LatLngTuple;
  centerEnd?: LatLngTuple;
  zoomStart: number;
  zoomEnd: number;
  pitchStart: number;
  pitchEnd: number;
  bearingStart: number;
  bearingEnd: number;
  pinLabel?: string;
  pinSublabel?: string;
  pinColor?: string;
}

export interface ShotConfig {
  id: string;
  durationSec: number;
  type: ShotVisualType;
  image?: string;
  imageCredit?: string;
  kenBurns?: KenBurnsMotion;
  isHook?: boolean;
  hookEyebrow?: string;
  hookTitle?: string;
  hookSubtitle?: string;
  camera?: ShotCameraConfig;
  infoCard?: ShotDataCard;
  caption: string;
  highlightWord?: string;
  transition?: ShotTransitionType;
  sfx?: "whoosh" | "pop" | "chime" | "none";
}

export interface CaptionPostConfig {
  hook: string;
  description: string;
  hashtags: string[];
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  highlightWord?: string;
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
  shotIndex?: number;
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
  rate?: string;
  bgm?: string;
  voiceVolume?: number;
  bgmVolumeWhenVoice?: number;
  /** Optional natural environment bed (e.g. "audio/ocean-waves.mp3") at ~0.10 volume */
  ambientTrack?: string;
  ambientTrackVolume?: number;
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
  shots?: ShotConfig[];
  subtitles?: SubtitleCue[];
  narration?: NarrationSegment[];
  keywords: KeywordSubtitleItem[];
  captionPost?: CaptionPostConfig;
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
