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
  LatLngTuple,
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
import {
  buildShotSchedule,
  computeShotMapCamera,
  isFrameCoveredByOpaquePhotoShot,
} from "../utils/shotTimeline";

// Point MapLibre GL JS to the self-contained worker served from public/
setWorkerUrl(staticFile("maplibre-gl-worker.mjs"));

const MAPLIBRE_LOAD_TIMEOUT_MS = 10000;
// Render MapLibre WebGL2 terrain canvas at 540x960 and upscale 2x via CSS transform:
// cuts CPU software WebGL (swangle/swiftshader) triangle & fragment cost by ~4x
// while keeping all DOM cards, pins, radar waves, and typography at native 1080x1920!
const MAP_SCALE = 2;

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ProjectedStop {
  stop: RouteStopConfig;
  point: ScreenPoint;
}

export interface ProjectedShotPin {
  point: ScreenPoint;
  label: string;
  sublabel?: string;
  color: string;
  shotProgress: number;
}

export interface MapProjectionSnapshot {
  routePoints: ScreenPoint[];
  routeProgress: number;
  distanceKm: number;
  isMoving: boolean;
  stops: ProjectedStop[];
  activeShotPin: ProjectedShotPin | null;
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

interface UnifiedCameraPose {
  center: LngLatTuple;
  zoom: number;
  pitch: number;
  bearing: number;
  paddingTop: number;
  paddingBottom: number;
  activePin?: {
    coordinates: LatLngTuple;
    label: string;
    sublabel?: string;
    color: string;
    shotProgress: number;
  } | null;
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
  sync: { routeProgress: number; distanceKm: number; isMoving: boolean },
  camera: UnifiedCameraPose
): MapProjectionSnapshot {
  const routePoints: ScreenPoint[] = splinePoints.map((coord) => {
    const pt = map.project(coord);
    return { x: pt.x * MAP_SCALE, y: pt.y * MAP_SCALE };
  });

  const stops: ProjectedStop[] = config.stops.map((stop) => {
    const pt = map.project(latLngToLngLat(stop.coordinates));
    return {
      stop,
      point: { x: pt.x * MAP_SCALE, y: pt.y * MAP_SCALE },
    };
  });

  let activeShotPin: ProjectedShotPin | null = null;
  if (camera.activePin) {
    const pt = map.project(latLngToLngLat(camera.activePin.coordinates));
    activeShotPin = {
      point: { x: pt.x * MAP_SCALE, y: pt.y * MAP_SCALE },
      label: camera.activePin.label,
      sublabel: camera.activePin.sublabel,
      color: camera.activePin.color,
      shotProgress: camera.activePin.shotProgress,
    };
  }

  let mysteryPinPoint: ScreenPoint | null = null;
  let mysteryAnchorPoint: ScreenPoint | null = null;
  if (config.outro.mysteryPin) {
    const mysteryPt = map.project(
      latLngToLngLat(config.outro.mysteryPin.coordinates)
    );
    const anchorPt = map.project(
      latLngToLngLat(config.outro.mysteryPin.anchorFrom)
    );
    mysteryPinPoint = { x: mysteryPt.x * MAP_SCALE, y: mysteryPt.y * MAP_SCALE };
    mysteryAnchorPoint = {
      x: anchorPt.x * MAP_SCALE,
      y: anchorPt.y * MAP_SCALE,
    };
  }

  return {
    routePoints,
    routeProgress: sync.routeProgress,
    distanceKm: sync.distanceKm,
    isMoving: sync.isMoving,
    stops,
    activeShotPin,
    mysteryPinPoint,
    mysteryAnchorPoint,
    pitch: camera.pitch,
    bearing: camera.bearing,
    zoom: camera.zoom,
    ready: true,
  };
}

function applyScaledCamera(map: MapLibreMap, cam: UnifiedCameraPose) {
  map.jumpTo({
    center: cam.center,
    zoom: cam.zoom - Math.log2(MAP_SCALE),
    pitch: cam.pitch,
    bearing: cam.bearing,
    padding: {
      top: cam.paddingTop / MAP_SCALE,
      bottom: cam.paddingBottom / MAP_SCALE,
      left: 0,
      right: 0,
    },
  });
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
  mountCam: UnifiedCameraPose
): MapLibreMap {
  const baseOptions = {
    container,
    style: buildTerrainSatelliteStyle(config),
    center: mountCam.center,
    zoom: mountCam.zoom - Math.log2(MAP_SCALE),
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

  const isShotMode = Boolean(config.shots && config.shots.length > 0);
  const timeline = useMemo(() => buildTimeline(config), [config]);
  const shotSchedule = useMemo(() => buildShotSchedule(config), [config]);

  const frame = useCurrentFrame();
  const frameRef = useRef(frame);
  frameRef.current = frame;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const isLoadedRef = useRef(false);
  const initHandleRef = useRef<number | null>(null);
  const lastRenderedFrameRef = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const { points: splinePoints, waypointT } = useMemo(
    () => sampleCoastalSpline(config.routeWaypoints, 10),
    [config.routeWaypoints]
  );

  const resolveCamForFrame = React.useCallback(
    (targetFrame: number): UnifiedCameraPose => {
      if (isShotMode) {
        return computeShotMapCamera(targetFrame, config, shotSchedule);
      }
      return computeCameraState(
        targetFrame,
        config,
        splinePoints,
        waypointT,
        timeline
      );
    },
    [isShotMode, config, shotSchedule, splinePoints, waypointT, timeline]
  );

  // Always compute exact distanceKm / routeProgress / isMoving synchronously for the current frame
  // so TopCornerHud NEVER gets stuck at 00.0 km during remotion still or initial mount.
  const liveSync = useMemo(
    () => computeRouteSyncState(frame, config, waypointT, timeline),
    [frame, config, waypointT, timeline]
  );
  const liveCam = useMemo(
    () => resolveCamForFrame(frame),
    [frame, resolveCamForFrame]
  );

  const [projection, setProjection] = useState<MapProjectionSnapshot>({
    routePoints: [],
    routeProgress: liveSync.routeProgress,
    distanceKm: liveSync.distanceKm,
    isMoving: liveSync.isMoving,
    stops: [],
    activeShotPin: null,
    mysteryPinPoint: null,
    mysteryAnchorPoint: null,
    pitch: liveCam.pitch,
    bearing: liveCam.bearing,
    zoom: liveCam.zoom,
    ready: false,
  });

  // 1. Initialize MapLibre GL JS + AWS 3D Terrain and strictly wait for BOTH `load` AND `idle`
  //    (with 10s fallback timeout) so remotion still & preview never capture a black canvas.
  useEffect(() => {
    if (!containerRef.current) return;

    const handle = delayRender(
      "Waiting for MapLibre 3D satellite + AWS Terrain load & idle",
      { timeoutInMilliseconds: 25000 }
    );
    initHandleRef.current = handle;

    const mountFrame = frameRef.current;
    const mountCam = resolveCamForFrame(mountFrame);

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
      top: mountCam.paddingTop / MAP_SCALE,
      bottom: mountCam.paddingBottom / MAP_SCALE,
      left: 0,
      right: 0,
    });

    mapRef.current = map;

    let disposed = false;
    let settled = false;
    let fallbackTimer: number | null = null;

    const releaseInitHandle = () => {
      if (initHandleRef.current !== null) {
        const h = initHandleRef.current;
        initHandleRef.current = null;
        continueRender(h);
      }
    };

    const finishInit = () => {
      if (disposed || settled) return;
      settled = true;
      isLoadedRef.current = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      const curFrame = frameRef.current;
      const cam = resolveCamForFrame(curFrame);
      const sync = computeRouteSyncState(curFrame, config, waypointT, timeline);

      applyScaledCamera(map, cam);
      map.triggerRepaint();

      lastRenderedFrameRef.current = curFrame;
      setProjection(projectRouteAndStops(map, config, splinePoints, sync, cam));
      setMapReady(true);

      // Flush two animation frames so WebGL buffer & React overlays commit before capture
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!disposed) {
            releaseInitHandle();
          }
        });
      });
    };

    // 10-second safety timeout so render/still can never hang indefinitely on slow tile CDNs
    fallbackTimer = window.setTimeout(finishInit, MAPLIBRE_LOAD_TIMEOUT_MS);

    const waitForIdleAfterLoad = () => {
      if (disposed || settled) return;
      const curFrame = frameRef.current;
      const cam = resolveCamForFrame(curFrame);
      applyScaledCamera(map, cam);
      map.triggerRepaint();

      const onIdleCheck = () => {
        if (disposed || settled) return;
        if (map.loaded() && map.areTilesLoaded()) {
          finishInit();
        } else {
          map.once("idle", onIdleCheck);
        }
      };

      if (map.loaded() && map.areTilesLoaded()) {
        finishInit();
      } else {
        map.once("idle", onIdleCheck);
      }
    };

    if (map.loaded()) {
      waitForIdleAfterLoad();
    } else {
      map.once("load", waitForIdleAfterLoad);
    }

    map.on("error", (ev) => {
      if (ev?.error) {
        console.warn("[MapLibre]", ev.error.message || ev.error);
      }
    });

    return () => {
      disposed = true;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      releaseInitHandle();
      map.remove();
      mapRef.current = null;
      isLoadedRef.current = false;
      lastRenderedFrameRef.current = null;
      setMapReady(false);
    };
  }, [config, splinePoints, waypointT, timeline, resolveCamForFrame]);

  // 2. Frame-accurate deterministic camera + post-render pin/route projection sync
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    // If init just finished on this exact frame (e.g. remotion still), projection & tiles are already painted
    if (lastRenderedFrameRef.current === frame) {
      return;
    }
    lastRenderedFrameRef.current = frame;

    const cam = resolveCamForFrame(frame);
    const sync = computeRouteSyncState(frame, config, waypointT, timeline);

    // Skip expensive software WebGL repaints while an opaque full-screen photo completely covers the map
    const isOpaquePhotoCover = isShotMode
      ? isFrameCoveredByOpaquePhotoShot(frame, shotSchedule)
      : config.hook.visualType === "photo" &&
        Boolean(config.hook.image) &&
        frame < timeline.hook.end - 12;

    if (isOpaquePhotoCover) {
      return;
    }

    const { isRendering } = getRemotionEnvironment();
    let frameHandle: number | null = null;
    let resolved = false;
    let timer: number | null = null;

    const syncProjection = () => {
      setProjection(projectRouteAndStops(map, config, splinePoints, sync, cam));
    };

    const done = () => {
      if (resolved) return;
      resolved = true;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      map.off("render", done);
      map.off("idle", done);
      syncProjection();
      if (frameHandle !== null) {
        const h = frameHandle;
        frameHandle = null;
        continueRender(h);
      }
    };

    if (isRendering) {
      frameHandle = delayRender(`Syncing MapLibre terrain frame ${frame}`, {
        timeoutInMilliseconds: 15000,
      });
      map.once("render", done);
      timer = window.setTimeout(done, 650);
    }

    applyScaledCamera(map, cam);
    map.triggerRepaint();
    syncProjection();

    if (isRendering) {
      return () => {
        done();
      };
    }
  }, [
    frame,
    config,
    mapReady,
    splinePoints,
    waypointT,
    timeline,
    isShotMode,
    shotSchedule,
    resolveCamForFrame,
  ]);

  // Merge live deterministic distanceKm / routeProgress / isMoving into projection snapshot
  const mergedProjection = useMemo<MapProjectionSnapshot>(
    () => ({
      ...projection,
      routeProgress: liveSync.routeProgress,
      distanceKm: liveSync.distanceKm,
      isMoving: liveSync.isMoving,
      pitch: liveCam.pitch,
      bearing: liveCam.bearing,
      zoom: liveCam.zoom,
    }),
    [projection, liveSync, liveCam]
  );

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
      {/* 540x960 MapLibre GL JS WebGL2 3D Terrain Canvas upscaled 2x cleanly to 1080x1920 */}
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: config.video.width / MAP_SCALE,
          height: config.video.height / MAP_SCALE,
          transform: `scale(${MAP_SCALE})`,
          transformOrigin: "0 0",
        }}
      />

      {/* Atmospheric Horizon & Subtle Top/Bottom Readability Vignette */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "linear-gradient(180deg, rgba(6, 14, 30, 0.68) 0%, rgba(8, 18, 38, 0.18) 18%, rgba(5, 12, 26, 0.0) 44%, rgba(5, 12, 26, 0.14) 64%, rgba(4, 9, 20, 0.82) 100%)",
        }}
      />

      {children ? children(mergedProjection) : null}
    </div>
  );
};
