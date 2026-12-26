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
  caption: string;
  coordinates: LatLngTuple;
  routeWaypointIndex: number;
  image: string;
  imageCredit: string;
  color: string;
  camera: StopCameraConfig;
}

export interface TravelRouteConfig {
  video: {
    id: string;
    width: number;
    height: number;
    fps: number;
    durationInSeconds: number;
  };
  chrome: {
    topLeftLabel: string;
    topRightLabel: string;
  };
  hook: {
    eyebrow: string;
    title: string;
    subtitle: string;
    note: string;
  };
  outro: {
    badge: string;
    ctaTitle: string;
    question: string;
  };
  theme: {
    primaryGold: string;
    brightGold: string;
    accentCyan: string;
    accentEmerald: string;
    accentCoral: string;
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
    outroCenter: LatLngTuple;
  };
  routeWaypoints: LatLngTuple[];
  stops: RouteStopConfig[];
  audio: {
    enabled: boolean;
    masterVolume: number;
    ambientVolume: number;
    sfx: {
      whooshDeep: string;
      popSoft: string;
      chimeWarm: string;
      ambientOcean: string;
    };
  };
}

export const projectConfig = rawConfig as TravelRouteConfig;
