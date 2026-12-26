import React, { useEffect, useRef, useState } from "react";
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
import type { AmenityConfig, RealEstateConfig } from "../types/config";
import {
  computeCameraState,
  computeExtrusionProgress,
  computeMapScrimState,
  latLngToLngLat,
} from "../utils/timeline";

// Point MapLibre GL JS to the self-contained worker served from public/
setWorkerUrl(staticFile("maplibre-gl-worker.mjs"));

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ProjectedAmenity {
  amenity: AmenityConfig;
  point: ScreenPoint;
  arcPoints: ScreenPoint[];
}

export interface MapProjectionSnapshot {
  parcelCenter: ScreenPoint;
  parcelCrown: ScreenPoint;
  parcelBasePoints: ScreenPoint[];
  parcelTopPoints: ScreenPoint[];
  amenities: ProjectedAmenity[];
  pitch: number;
  bearing: number;
  zoom: number;
  ready: boolean;
}

interface MapScene3DProps {
  config: RealEstateConfig;
  children?: (projection: MapProjectionSnapshot) => React.ReactNode;
}

function buildEsriSatelliteStyle(
  config: RealEstateConfig,
  initialExtrusion: number
): StyleSpecification {
  // GeoJSON RFC 7946 counter-clockwise exterior ring
  const polygonCoords = config.location.parcelPolygon.map(latLngToLngLat);
  const initialHeight = Math.max(
    0.1,
    config.location.extrusionHeight * initialExtrusion
  );

  return {
    version: 8,
    light: {
      anchor: "viewport",
      color: "#FFF5DB",
      intensity: 0.72,
      position: [1.5, 200, 42],
    },
    sources: {
      "esri-world-imagery": {
        type: "raster",
        tiles: [config.map.tileUrl],
        tileSize: 256,
        maxzoom: 19,
        attribution: config.map.attribution,
      },
      "property-parcel": {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { name: config.location.name },
              geometry: {
                type: "Polygon",
                coordinates: [polygonCoords],
              },
            },
          ],
        },
      },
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
          "raster-saturation": 0.14,
          "raster-contrast": 0.12,
          "raster-brightness-min": 0.02,
          "raster-brightness-max": 0.96,
        },
      },
      // Outer soft golden halo on the ground around the 3D parcel
      {
        id: "parcel-halo-outer",
        type: "line",
        source: "property-parcel",
        paint: {
          "line-color": config.theme.primaryGold,
          "line-width": 28,
          "line-blur": 16,
          "line-opacity": initialExtrusion * 0.75,
        },
      },
      // Mid glowing golden rim
      {
        id: "parcel-halo-mid",
        type: "line",
        source: "property-parcel",
        paint: {
          "line-color": config.theme.brightGold,
          "line-width": 10,
          "line-blur": 4,
          "line-opacity": initialExtrusion * 0.92,
        },
      },
      // Glowing 3D fill-extrusion land block
      {
        id: "parcel-extrusion",
        type: "fill-extrusion",
        source: "property-parcel",
        paint: {
          "fill-extrusion-color": config.theme.primaryGold,
          "fill-extrusion-height": initialHeight,
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": initialExtrusion * 0.85,
          "fill-extrusion-vertical-gradient": true,
        },
      },
      // Razor-sharp luminous core outline
      {
        id: "parcel-core-outline",
        type: "line",
        source: "property-parcel",
        paint: {
          "line-color": "#FFFBEB",
          "line-width": 3.5,
          "line-opacity": initialExtrusion,
        },
      },
    ],
  };
}

function computeProjections(
  map: MapLibreMap,
  config: RealEstateConfig,
  extrusionProgress: number,
  camera: { pitch: number; bearing: number; zoom: number }
): MapProjectionSnapshot {
  const [originLng, originLat] = latLngToLngLat(config.location.coordinates);
  const pOrigin = map.project([originLng, originLat]);

  // Estimate vertical screen lift for the extruded 3D parcel crown
  const metersPerPixel =
    (40075016.686 * Math.cos((originLat * Math.PI) / 180)) /
    (512 * Math.pow(2, camera.zoom));
  const pitchSin = Math.sin((camera.pitch * Math.PI) / 180);
  const crownLiftPx =
    ((config.location.extrusionHeight * extrusionProgress) /
      Math.max(0.25, metersPerPixel)) *
    pitchSin;

  const parcelCenter: ScreenPoint = { x: pOrigin.x, y: pOrigin.y };
  const parcelCrown: ScreenPoint = {
    x: pOrigin.x,
    y: pOrigin.y - crownLiftPx * 0.92,
  };

  // Project parcel polygon corners at ground base & extruded rooftop
  const parcelBasePoints: ScreenPoint[] = config.location.parcelPolygon.map(
    (coord) => {
      const pt = map.project(latLngToLngLat(coord));
      return { x: pt.x, y: pt.y };
    }
  );
  const parcelTopPoints: ScreenPoint[] = parcelBasePoints.map((pt) => ({
    x: pt.x,
    y: pt.y - crownLiftPx,
  }));

  const ARC_STEPS = 32;
  const amenities: ProjectedAmenity[] = config.connectivity.amenities.map(
    (amenity) => {
      const [destLng, destLat] = latLngToLngLat(amenity.coordinates);
      const pDest = map.project([destLng, destLat]);

      const dx = pDest.x - parcelCenter.x;
      const dy = pDest.y - parcelCenter.y;
      const screenDist = Math.hypot(dx, dy);
      const peakLift =
        Math.min(185, Math.max(68, screenDist * 0.34)) * Math.max(0.55, pitchSin);

      const arcPoints: ScreenPoint[] = [];
      for (let i = 0; i <= ARC_STEPS; i++) {
        const t = i / ARC_STEPS;
        const lng = originLng + (destLng - originLng) * t;
        const lat = originLat + (destLat - originLat) * t;
        const pt = map.project([lng, lat]);
        const elevation =
          Math.sin(t * Math.PI) * peakLift + (1 - t) * crownLiftPx * 0.55;
        arcPoints.push({
          x: pt.x,
          y: pt.y - elevation,
        });
      }

      return {
        amenity,
        point: { x: pDest.x, y: pDest.y },
        arcPoints,
      };
    }
  );

  return {
    parcelCenter,
    parcelCrown,
    parcelBasePoints,
    parcelTopPoints,
    amenities,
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
  const lastHeightRef = useRef<number>(-1);
  const [mapReady, setMapReady] = useState(false);

  const [projection, setProjection] = useState<MapProjectionSnapshot>({
    parcelCenter: { x: config.video.width / 2, y: config.video.height / 2 },
    parcelCrown: { x: config.video.width / 2, y: config.video.height / 2 - 20 },
    parcelBasePoints: [],
    parcelTopPoints: [],
    amenities: [],
    pitch: config.map.camera.startPitch,
    bearing: config.map.camera.startBearing,
    zoom: config.map.camera.startZoom,
    ready: false,
  });

  // 1. Initialize MapLibre GL JS once at the mounted frame's exact camera & extrusion pose
  useEffect(() => {
    if (!containerRef.current) return;

    const handle = delayRender("Initializing MapLibre 3D satellite canvas", {
      timeoutInMilliseconds: 30000,
    });
    initHandleRef.current = handle;

    const mountFrame = frameRef.current;
    const mountCamera = computeCameraState(mountFrame, config);
    const mountExtrusion = computeExtrusionProgress(mountFrame);
    const initialStyle = buildEsriSatelliteStyle(config, mountExtrusion);

    const map = new MapLibreMap({
      container: containerRef.current,
      style: initialStyle,
      center: mountCamera.center,
      zoom: mountCamera.zoom,
      pitch: mountCamera.pitch,
      bearing: mountCamera.bearing,
      maxPitch: 75,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        antialias: true,
      },
    });

    mapRef.current = map;

    const finishInit = () => {
      if (isLoadedRef.current) return;
      isLoadedRef.current = true;
      const curFrame = frameRef.current;
      const cam = computeCameraState(curFrame, config);
      const ext = computeExtrusionProgress(curFrame);
      if (map.getLayer("parcel-extrusion")) {
        map.setPaintProperty(
          "parcel-extrusion",
          "fill-extrusion-height",
          Math.max(0.1, config.location.extrusionHeight * ext)
        );
        map.setPaintProperty(
          "parcel-extrusion",
          "fill-extrusion-opacity",
          ext * 0.86
        );
      }
      if (map.getLayer("parcel-halo-outer")) {
        map.setPaintProperty("parcel-halo-outer", "line-opacity", ext * 0.75);
      }
      if (map.getLayer("parcel-halo-mid")) {
        map.setPaintProperty("parcel-halo-mid", "line-opacity", ext * 0.92);
      }
      if (map.getLayer("parcel-core-outline")) {
        map.setPaintProperty("parcel-core-outline", "line-opacity", ext * 1.0);
      }
      map.triggerRepaint();
      setProjection(computeProjections(map, config, ext, cam));
      setMapReady(true);

      // Give WebGL 2 animation ticks to commit the painted GeoJSON extrusion before screenshot
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (initHandleRef.current !== null) {
            continueRender(initHandleRef.current);
            initHandleRef.current = null;
          }
        });
      });
    };

    const fallbackTimer = window.setTimeout(finishInit, 12000);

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
  }, [config]);

  // 2. Synchronize deterministic camera, 3D extrusion & screen projections every frame
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const camera = computeCameraState(frame, config);
    const extrusionProgress = computeExtrusionProgress(frame);

    map.jumpTo({
      center: camera.center,
      zoom: camera.zoom,
      pitch: camera.pitch,
      bearing: camera.bearing,
    });

    if (map.getLayer("parcel-extrusion")) {
      const targetHeight = Math.max(
        0.1,
        config.location.extrusionHeight * extrusionProgress
      );
      if (Math.abs(targetHeight - lastHeightRef.current) > 0.05) {
        lastHeightRef.current = targetHeight;
        map.setPaintProperty(
          "parcel-extrusion",
          "fill-extrusion-height",
          targetHeight
        );
        map.setPaintProperty(
          "parcel-extrusion",
          "fill-extrusion-opacity",
          extrusionProgress * 0.85
        );
        if (map.getLayer("parcel-halo-outer")) {
          map.setPaintProperty(
            "parcel-halo-outer",
            "line-opacity",
            extrusionProgress * 0.7
          );
        }
        if (map.getLayer("parcel-halo-mid")) {
          map.setPaintProperty(
            "parcel-halo-mid",
            "line-opacity",
            extrusionProgress * 0.9
          );
        }
        if (map.getLayer("parcel-core-outline")) {
          map.setPaintProperty(
            "parcel-core-outline",
            "line-opacity",
            extrusionProgress * 0.98
          );
        }
      }
    }

    const nextProjection = computeProjections(
      map,
      config,
      extrusionProgress,
      camera
    );
    setProjection(nextProjection);

    // During Remotion CLI render, wait for newly requested Esri tiles to finish drawing
    const { isRendering } = getRemotionEnvironment();
    if (isRendering) {
      const frameHandle = delayRender(`Syncing MapLibre frame ${frame}`, {
        timeoutInMilliseconds: 15000,
      });
      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        window.clearTimeout(timer);
        continueRender(frameHandle);
      };
      const timer = window.setTimeout(done, 2500);

      if (map.areTilesLoaded()) {
        map.once("render", done);
        map.triggerRepaint();
      } else {
        map.once("idle", done);
      }

      return () => {
        done();
      };
    }
  }, [frame, config, mapReady]);

  const { blurPx, dimOpacity } = computeMapScrimState(frame);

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
      {/* MapLibre WebGL Satellite Canvas */}
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
        }}
      />

      {/* Atmospheric Horizon Mist & Cinematic Vignette (always subtle, makes Esri tiles look graded like AE) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "linear-gradient(180deg, rgba(6, 13, 28, 0.72) 0%, rgba(8, 19, 38, 0.24) 22%, rgba(6, 11, 20, 0.04) 48%, rgba(6, 11, 20, 0.16) 76%, rgba(5, 10, 20, 0.82) 100%)",
        }}
      />

      {/* Soft cinematic color-grade radial spotlight */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(circle at 50% 45%, rgba(245, 196, 81, 0.05) 0%, rgba(6, 11, 20, 0.0) 52%, rgba(4, 8, 16, 0.48) 100%)",
        }}
      />

      {/* Projected 3D Map Overlays (Scene 1 radar/parcel glow & Scene 2 beams/pins) rendered BEFORE Scene 3/4 blur scrim so blur gracefully softens them too */}
      {children ? children(projection) : null}

      {/* Scene 3 & 4 Frosted Backdrop Blur + Cinematic Dim Overlay */}
      {blurPx > 0.05 || dimOpacity > 0.01 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backdropFilter: `blur(${blurPx.toFixed(2)}px) saturate(1.15)`,
            WebkitBackdropFilter: `blur(${blurPx.toFixed(2)}px) saturate(1.15)`,
            backgroundColor: `rgba(5, 10, 20, ${dimOpacity.toFixed(3)})`,
          }}
        />
      ) : null}
    </div>
  );
};
