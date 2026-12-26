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
  getRemotionEnvironment,
  staticFile,
  useCurrentFrame,
} from "remotion";
import type {
  LngLatTuple,
  RouteStopConfig,
  TravelRouteConfig,
} from "../types/config";
import {
  computeCameraState,
  computeRouteProgress,
  latLngToLngLat,
  sampleCoastalSpline,
} from "../utils/timeline";

// Point MapLibre GL JS to the self-contained worker served from public/
setWorkerUrl(staticFile("maplibre-gl-worker.mjs"));

/**
 * Render the 3D AWS Terrain WebGL2 map at 540x960 (exact 9:16) and upscale 2x cleanly,
 * while keeping all SVG routes, pins, radar waves, typography, and Wikimedia photos
 * at full native 1080x1920 resolution. Reduces CPU SwiftShader 3D terrain FBO cost by ~8x!
 */
const MAP_SCALE = 2;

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
  routeProgress: number;
  stops: ProjectedStop[];
  pitch: number;
  bearing: number;
  zoom: number;
  ready: boolean;
}

interface MapScene3DProps {
  config: TravelRouteConfig;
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
  routeProgress: number,
  camera: { pitch: number; bearing: number; zoom: number }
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

  return {
    routePoints,
    routeProgress,
    stops,
    pitch: camera.pitch,
    bearing: camera.bearing,
    zoom: camera.zoom,
    ready: true,
  };
}

export const MapScene3D: React.FC<MapScene3DProps> = ({ config, children }) => {
  const frame = useCurrentFrame();
  const frameRef = useRef(frame);
  frameRef.current = frame;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const isLoadedRef = useRef(false);
  const initHandleRef = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const { points: splinePoints, waypointT } = useMemo(
    () => sampleCoastalSpline(config.routeWaypoints, 8),
    [config.routeWaypoints]
  );

  const [projection, setProjection] = useState<MapProjectionSnapshot>({
    routePoints: [],
    routeProgress: 0,
    stops: [],
    pitch: 54,
    bearing: -16,
    zoom: 10,
    ready: false,
  });

  const mapWidth = Math.round(config.video.width / MAP_SCALE);
  const mapHeight = Math.round(config.video.height / MAP_SCALE);

  // 1. Initialize MapLibre GL JS with Esri Satellite + AWS 3D Terrarium Terrain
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
      waypointT
    );

    const map = new MapLibreMap({
      container: containerRef.current,
      style: buildTerrainSatelliteStyle(config),
      center: mountCam.center,
      zoom: mountCam.zoom - Math.log2(MAP_SCALE),
      pitch: mountCam.pitch,
      bearing: mountCam.bearing,
      maxPitch: 75,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: 1,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        antialias: false,
        powerPreference: "high-performance",
      },
    });

    map.setPadding({
      top: 110 / MAP_SCALE,
      bottom: mountCam.paddingBottom / MAP_SCALE,
      left: 0,
      right: 0,
    });

    mapRef.current = map;

    const finishInit = () => {
      if (isLoadedRef.current) return;
      isLoadedRef.current = true;
      const curFrame = frameRef.current;
      const cam = computeCameraState(curFrame, config, splinePoints, waypointT);
      const rProg = computeRouteProgress(curFrame, config, waypointT);
      map.jumpTo({
        center: cam.center,
        zoom: cam.zoom - Math.log2(MAP_SCALE),
        pitch: cam.pitch,
        bearing: cam.bearing,
        padding: {
          top: 110 / MAP_SCALE,
          bottom: cam.paddingBottom / MAP_SCALE,
          left: 0,
          right: 0,
        },
      });
      setProjection(
        projectRouteAndStops(map, config, splinePoints, rProg, cam)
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
  }, [config, splinePoints, waypointT]);

  // 2. Frame-accurate deterministic camera + route/stop projections
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const cam = computeCameraState(frame, config, splinePoints, waypointT);
    const rProg = computeRouteProgress(frame, config, waypointT);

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
      zoom: cam.zoom - Math.log2(MAP_SCALE),
      pitch: cam.pitch,
      bearing: cam.bearing,
      padding: {
        top: 110 / MAP_SCALE,
        bottom: cam.paddingBottom / MAP_SCALE,
        left: 0,
        right: 0,
      },
    });

    setProjection(projectRouteAndStops(map, config, splinePoints, rProg, cam));

    if (isRendering) {
      return () => {
        done();
      };
    }
  }, [frame, config, mapReady, splinePoints, waypointT]);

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
      {/* MapLibre GL JS WebGL2 3D Terrain Canvas (540x960 scaled cleanly 2x to 1080x1920) */}
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: mapWidth,
          height: mapHeight,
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
            "linear-gradient(180deg, rgba(6, 15, 34, 0.68) 0%, rgba(10, 24, 48, 0.16) 20%, rgba(5, 12, 26, 0.0) 48%, rgba(5, 12, 26, 0.24) 76%, rgba(4, 9, 20, 0.78) 100%)",
        }}
      />

      {children ? children(projection) : null}
    </div>
  );
};
