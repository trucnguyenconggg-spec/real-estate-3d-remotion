import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  continueRender,
  delayRender,
  getInputProps,
  getRemotionEnvironment,
  staticFile,
  useCurrentFrame,
} from "remotion";
import type {
  LngLatTuple,
  RouteStopConfig,
  TravelRouteConfig,
} from "../types/config";
import { resolveConfigSync } from "../utils/loadConfig";
import {
  buildTimeline,
  computeCameraState,
  computeRouteSyncState,
  latLngToLngLat,
  sampleCoastalSpline,
} from "../utils/timeline";

// Point MapLibre GL JS to the self-contained worker served from public/
setWorkerUrl(staticFile("maplibre-gl-worker.mjs"));

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ProjectedStop {
  stop: RouteStopConfig;
  point: ScreenPoint;
}

export interface MapProjectionSnapshot {
  routePoints: ScreenPoint[];
  dashedRanges: Array<[number, number]>;
  routeProgress: number;
  distanceKm: number;
  isMoving: boolean;
  stops: ProjectedStop[];
  mysteryPinPoint: ScreenPoint | null;
  mysteryAnchorPoint: ScreenPoint | null;
  pitch: number;
  bearing: number;
  zoom: number;
  ready: boolean;
}

interface MapScene3DProps {
  config?: TravelRouteConfig;
  configFile?: string;
  children?: (projection: MapProjectionSnapshot) => React.ReactNode;
}

function buildTerrainSatelliteStyle(
  config: TravelRouteConfig
): StyleSpecification {
  return {
    version: 8,
    sources: {
      "esri-world-imagery": {
        type: "raster",
        tiles: [config.map.tileUrl],
        tileSize: 256,
        maxzoom: 18,
        attribution: config.map.attribution,
      },
      "aws-terrain": {
        type: "raster-dem",
        tiles: [config.map.terrain.tileUrl],
        encoding: config.map.terrain.encoding,
        tileSize: 256,
        // Keep maxzoom at 12 for reliable, fast CPU software WebGL (swangle/swiftshader) rendering
        maxzoom: 12,
      },
    },
    terrain: {
      source: "aws-terrain",
      exaggeration: config.map.terrain.exaggeration,
    },
    layers: [
      {
        id: "background-ocean",
        type: "background",
        paint: {
          "background-color": "#05101F",
        },
      },
      {
        id: "esri-satellite-layer",
        type: "raster",
        source: "esri-world-imagery",
        paint: {
          "raster-fade-duration": 0,
          "raster-saturation": 0.18,
          "raster-contrast": 0.14,
          "raster-brightness-min": 0.02,
          "raster-brightness-max": 0.98,
        },
      },
    ],
  };
}

function projectRouteAndStops(
  map: MapLibreMap,
  config: TravelRouteConfig,
  splinePoints: LngLatTuple[],
  dashedRanges: Array<[number, number]>,
  sync: { routeProgress: number; distanceKm: number; isMoving: boolean },
  camera: { pitch: number; bearing: number; zoom: number }
): MapProjectionSnapshot {
  const routePoints: ScreenPoint[] = splinePoints.map((coord) => {
    const pt = map.project(coord);
    return { x: pt.x, y: pt.y };
  });

  const stops: ProjectedStop[] = config.stops.map((stop) => {
    const pt = map.project(latLngToLngLat(stop.coordinates));
    return {
      stop,
      point: { x: pt.x, y: pt.y },
    };
  });

  let mysteryPinPoint: ScreenPoint | null = null;
  let mysteryAnchorPoint: ScreenPoint | null = null;
  if (config.outro.mysteryPin) {
    const mysteryPt = map.project(
      latLngToLngLat(config.outro.mysteryPin.coordinates)
    );
    const anchorPt = map.project(
      latLngToLngLat(config.outro.mysteryPin.anchorFrom)
    );
    mysteryPinPoint = { x: mysteryPt.x, y: mysteryPt.y };
    mysteryAnchorPoint = { x: anchorPt.x, y: anchorPt.y };
  }

  return {
    routePoints,
    dashedRanges,
    routeProgress: sync.routeProgress,
    distanceKm: sync.distanceKm,
    isMoving: sync.isMoving,
    stops,
    mysteryPinPoint,
    mysteryAnchorPoint,
    pitch: camera.pitch,
    bearing: camera.bearing,
    zoom: camera.zoom,
    ready: true,
  };
}

/**
 * Software-WebGL-safe MapLibre initializer (--gl=swangle / --gl=swiftshader).
 * Explicitly disables antialias, sets powerPreference: "default" and
 * failIfMajorPerformanceCaveat: false to prevent GPUInitializationError /
 * requestedAttributes failures on GPU-less CI runners.
 */
function createSafeMapLibreInstance(
  container: HTMLDivElement,
  config: TravelRouteConfig,
  mountCam: {
    center: LngLatTuple;
    zoom: number;
    pitch: number;
    bearing: number;
  }
): MapLibreMap {
  const baseOptions = {
    container,
    style: buildTerrainSatelliteStyle(config),
    center: mountCam.center,
    zoom: mountCam.zoom,
    pitch: mountCam.pitch,
    bearing: mountCam.bearing,
    maxPitch: 75,
    interactive: false,
    attributionControl: false as const,
    fadeDuration: 0,
    pixelRatio: 1,
  };

  try {
    return new MapLibreMap({
      ...baseOptions,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        antialias: false,
        failIfMajorPerformanceCaveat: false,
        powerPreference: "default",
        desynchronized: false,
      },
    });
  } catch (err) {
    console.warn(
      "[MapLibre] Primary WebGL2 init failed, retrying with minimal software attributes:",
      err
    );
    return new MapLibreMap({
      ...baseOptions,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      },
    });
  }
}

export const MapScene3D: React.FC<MapScene3DProps> = ({
  config: propConfig,
  configFile,
  children,
}) => {
  const inputProps = getInputProps() as {
    configFile?: string;
    durationInSeconds?: number;
    durationInFrames?: number;
  };

  const config = useMemo(() => {
    if (propConfig) return propConfig;
    return resolveConfigSync(configFile ?? inputProps?.configFile, {
      durationInSeconds: inputProps?.durationInSeconds,
      durationInFrames: inputProps?.durationInFrames,
    });
  }, [
    propConfig,
    configFile,
    inputProps?.configFile,
    inputProps?.durationInSeconds,
    inputProps?.durationInFrames,
  ]);

  const timeline = useMemo(() => buildTimeline(config), [config]);

  const frame = useCurrentFrame();
  const frameRef = useRef(frame);
  frameRef.current = frame;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const isLoadedRef = useRef(false);
  const initHandleRef = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const stopWaypointIndices = useMemo(
    () => config.stops.map((s) => s.routeWaypointIndex),
    [config.stops]
  );

  const {
    points: splinePoints,
    waypointT,
    dashedRanges,
  } = useMemo(
    () => sampleCoastalSpline(config.routeWaypoints, stopWaypointIndices, 10),
    [config.routeWaypoints, stopWaypointIndices]
  );

  const [projection, setProjection] = useState<MapProjectionSnapshot>({
    routePoints: [],
    dashedRanges: [],
    routeProgress: 0,
    distanceKm: 0,
    isMoving: false,
    stops: [],
    mysteryPinPoint: null,
    mysteryAnchorPoint: null,
    pitch: 54,
    bearing: -16,
    zoom: 10,
    ready: false,
  });

  // 1. Initialize MapLibre GL JS + AWS 3D Terrain (CPU swangle/swiftshader & GPU compatible)
  useEffect(() => {
    if (!containerRef.current) return;

    const handle = delayRender(
      "Initializing MapLibre 3D satellite + AWS Terrain canvas",
      { timeoutInMilliseconds: 30000 }
    );
    initHandleRef.current = handle;

    const mountFrame = frameRef.current;
    const mountCam = computeCameraState(
      mountFrame,
      config,
      splinePoints,
      waypointT,
      timeline
    );

    let map: MapLibreMap;
    try {
      map = createSafeMapLibreInstance(containerRef.current, config, mountCam);
    } catch (err) {
      console.error("[MapLibre] Fatal WebGL initialization error:", err);
      if (initHandleRef.current !== null) {
        continueRender(initHandleRef.current);
        initHandleRef.current = null;
      }
      return;
    }

    map.setPadding({
      top: mountCam.paddingTop,
      bottom: mountCam.paddingBottom,
      left: 0,
      right: 0,
    });

    mapRef.current = map;

    const finishInit = () => {
      if (isLoadedRef.current) return;
      isLoadedRef.current = true;
      const curFrame = frameRef.current;
      const cam = computeCameraState(
        curFrame,
        config,
        splinePoints,
        waypointT,
        timeline
      );
      const sync = computeRouteSyncState(curFrame, config, waypointT, timeline);
      map.jumpTo({
        center: cam.center,
        zoom: cam.zoom,
        pitch: cam.pitch,
        bearing: cam.bearing,
        padding: {
          top: cam.paddingTop,
          bottom: cam.paddingBottom,
          left: 0,
          right: 0,
        },
      });
      setProjection(
        projectRouteAndStops(map, config, splinePoints, dashedRanges, sync, cam)
      );
      setMapReady(true);

      requestAnimationFrame(() => {
        if (initHandleRef.current !== null) {
          continueRender(initHandleRef.current);
          initHandleRef.current = null;
        }
      });
    };

    const fallbackTimer = window.setTimeout(finishInit, 14000);

    map.once("idle", () => {
      window.clearTimeout(fallbackTimer);
      finishInit();
    });

    map.on("error", (ev) => {
      if (ev?.error) {
        console.warn("[MapLibre]", ev.error.message || ev.error);
      }
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      if (initHandleRef.current !== null) {
        continueRender(initHandleRef.current);
        initHandleRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      isLoadedRef.current = false;
      setMapReady(false);
    };
  }, [config, splinePoints, waypointT, dashedRanges, timeline]);

  // 2. Frame-accurate deterministic camera + route/vehicle/stop/mysteryPin projections
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const cam = computeCameraState(
      frame,
      config,
      splinePoints,
      waypointT,
      timeline
    );
    const sync = computeRouteSyncState(frame, config, waypointT, timeline);

    const { isRendering } = getRemotionEnvironment();
    let frameHandle: number | null = null;
    let resolved = false;
    let timer: number | null = null;

    const done = () => {
      if (resolved) return;
      resolved = true;
      if (timer !== null) window.clearTimeout(timer);
      if (frameHandle !== null) {
        continueRender(frameHandle);
        frameHandle = null;
      }
    };

    if (isRendering) {
      frameHandle = delayRender(`Syncing MapLibre terrain frame ${frame}`, {
        timeoutInMilliseconds: 15000,
      });
      timer = window.setTimeout(done, 1800);
      if (map.areTilesLoaded()) {
        map.once("render", done);
      } else {
        map.once("idle", done);
      }
    }

    map.jumpTo({
      center: cam.center,
      zoom: cam.zoom,
      pitch: cam.pitch,
      bearing: cam.bearing,
      padding: {
        top: cam.paddingTop,
        bottom: cam.paddingBottom,
        left: 0,
        right: 0,
      },
    });

    setProjection(
      projectRouteAndStops(map, config, splinePoints, dashedRanges, sync, cam)
    );

    if (isRendering) {
      return () => {
        done();
      };
    }
  }, [frame, config, mapReady, splinePoints, waypointT, dashedRanges, timeline]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        width: config.video.width,
        height: config.video.height,
        overflow: "hidden",
        backgroundColor: config.theme.darkBg,
      }}
    >
      {/* Full Native 1080x1920 MapLibre GL JS WebGL2 3D Terrain Canvas */}
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
        }}
      />

      {/* Atmospheric Horizon & Subtle Top/Bottom Readability Vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "linear-gradient(180deg, rgba(6, 14, 30, 0.72) 0%, rgba(8, 18, 38, 0.22) 18%, rgba(5, 12, 26, 0.0) 44%, rgba(5, 12, 26, 0.14) 64%, rgba(4, 9, 20, 0.84) 100%)",
        }}
      />

      {children ? children(projection) : null}
    </div>
  );
};
