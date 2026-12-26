import rawConfig from "../../config.json";

export type LatLngTuple = [number, number]; // [lat, lng]
export type LngLatTuple = [number, number]; // [lng, lat] for MapLibre GL JS

export type AmenityIconName =
  | "waves"
  | "compass"
  | "navigation"
  | "map-pin"
  | "plane"
  | "building"
  | "coffee"
  | "sparkles";

export type SpecIconName = "maximize" | "shield" | "gem" | "trending-up" | "award";

export interface AmenityConfig {
  id: string;
  name: string;
  minutes: string;
  distance: string;
  coordinates: LatLngTuple;
  icon: AmenityIconName;
  color: string;
}

export interface ShowcasePhotoConfig {
  src: string;
  tag: string;
  title: string;
  caption: string;
}

export interface SpecItemConfig {
  id: string;
  label: string;
  value: number;
  prefix: string;
  suffix: string;
  decimals: number;
  note: string;
  icon: SpecIconName;
}

export interface RealEstateConfig {
  video: {
    id: string;
    width: number;
    height: number;
    fps: number;
    durationInSeconds: number;
  };
  project: {
    badge: string;
    title: string;
    subtitle: string;
    tagline: string;
    brandName: string;
    brandTag: string;
  };
  theme: {
    primaryGold: string;
    brightGold: string;
    accentCyan: string;
    accentEmerald: string;
    darkBg: string;
    glassBg: string;
    glassBorder: string;
  };
  location: {
    name: string;
    coordinates: LatLngTuple;
    elevationLabel: string;
    extrusionHeight: number;
    parcelPolygon: LatLngTuple[];
  };
  map: {
    tileUrl: string;
    attribution: string;
    camera: {
      startZoom: number;
      arrivalZoom: number;
      orbitZoom: number;
      startPitch: number;
      arrivalPitch: number;
      orbitPitch: number;
      startBearing: number;
      arrivalBearing: number;
      orbitEndBearing: number;
    };
  };
  connectivity: {
    headerBadge: string;
    headerTitle: string;
    amenities: AmenityConfig[];
  };
  showcase: {
    headerBadge: string;
    headerTitle: string;
    photos: ShowcasePhotoConfig[];
  };
  specs: {
    sectionBadge: string;
    headline: string;
    subheadline: string;
    items: SpecItemConfig[];
    cta: {
      buttonText: string;
      hotline: string;
      subtext: string;
    };
  };
  audio: {
    enabled: boolean;
    masterVolume: number;
    ambientVolume: number;
    sfx: {
      whooshFlyIn: string;
      whooshSoft: string;
      beamLaunch: string;
      pinPop: string;
      chimeLuxury: string;
      ambientBed: string;
    };
  };
}

export const projectConfig = rawConfig as RealEstateConfig;
