import { Easing, interpolate } from "remotion";
import type { LatLngTuple, LngLatTuple, RealEstateConfig } from "../types/config";

export const FPS = 30;

/**
 * Master timeline frame boundaries (30fps, 35s = 1050 frames):
 * - Scene 1: Cinematic Fly-in (0s - 7s)       => frames 0   - 210
 * - Scene 2: Glowing Connectivity (7s - 18s)  => frames 210 - 540
 * - Scene 3: 3D Photo Showcase (18s - 27s)    => frames 540 - 810
 * - Scene 4: Pro Spec & CTA (27s - 35s)       => frames 810 - 1050
 */
export const TIMELINE = {
  fps: FPS,
  totalFrames: 35 * FPS, // 1050
  scene1: {
    start: 0,
    end: 7 * FPS, // 210
    flyInEnd: 108, // 3.6s touch-down
    extrusionStart: 88,
    extrusionEnd: 144,
    radarStart: 96,
    titleStart: 104,
  },
  scene2: {
    start: 7 * FPS, // 210
    end: 18 * FPS, // 540
    beams: [
      { start: 228, arrive: 268 }, // Beam 1: 7.6s -> 8.93s
      { start: 304, arrive: 344 }, // Beam 2: 10.13s -> 11.46s
      { start: 380, arrive: 420 }, // Beam 3: 12.66s -> 14.0s
    ],
  },
  scene3: {
    start: 18 * FPS, // 540
    end: 27 * FPS, // 810
    cardDuration: 90, // 3s per card across 3 photos
  },
  scene4: {
    start: 27 * FPS, // 810
    end: 35 * FPS, // 1050
    counterStart: 830,
    counterDuration: 54,
    ctaStart: 888,
    chimeFrame: 892,
  },
} as const;

export const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

/**
 * Convert [lat, lng] (standard geographic / config.json format)
 * to [lng, lat] required by MapLibre GL JS.
 */
export function latLngToLngLat([lat, lng]: LatLngTuple): LngLatTuple {
  return [lng, lat];
}

export interface CameraState {
  center: LngLatTuple;
  zoom: number;
  pitch: number;
  bearing: number;
}

/**
 * Deterministic, frame-accurate 3D camera path across all 35 seconds.
 * Guarantees seamless continuity across Scene 1 -> 2 -> 3 -> 4 with zero jumps.
 */
export function computeCameraState(
  frame: number,
  config: RealEstateConfig
): CameraState {
  const { camera } = config.map;
  const [targetLng, targetLat] = latLngToLngLat(config.location.coordinates);

  // Subtle initial geographic offset so the fly-in curves dramatically toward the coast
  const startLng = targetLng + 0.042;
  const startLat = targetLat - 0.028;

  // Scene 1: Dramatic Cinematic Fly-In (0 -> 108) + Gentle Arrival Drift (108 -> 210)
  const flyProgress = interpolate(
    frame,
    [0, TIMELINE.scene1.flyInEnd],
    [0, 1],
    {
      ...clamp,
      easing: Easing.bezier(0.22, 1, 0.36, 1), // Ultra-smooth AE expo-out glide
    }
  );

  const pitchFlyProgress = interpolate(
    frame,
    [16, TIMELINE.scene1.flyInEnd + 10],
    [0, 1],
    {
      ...clamp,
      easing: Easing.bezier(0.35, 0, 0.2, 1),
    }
  );

  // Micro-drift after touchdown (frames 108 -> 210) so scene feels alive
  const settleDriftBearing = interpolate(
    frame,
    [TIMELINE.scene1.flyInEnd, TIMELINE.scene2.start],
    [0, 10],
    {
      ...clamp,
      easing: Easing.inOut(Easing.sin),
    }
  );

  // Scene 2: Pull back gently to frame parcel + 3 amenities while orbiting continuously
  const orbitPullback = interpolate(
    frame,
    [TIMELINE.scene2.start - 10, TIMELINE.scene2.start + 62],
    [0, 1],
    {
      ...clamp,
      easing: Easing.bezier(0.42, 0, 0.2, 1),
    }
  );

  // Continuous 3D orbital bearing through Scene 2 -> Scene 4
  const orbitBearingDelta = interpolate(
    frame,
    [TIMELINE.scene2.start, TIMELINE.scene2.end],
    [0, camera.orbitEndBearing - (camera.arrivalBearing + 10)],
    {
      ...clamp,
      easing: Easing.inOut(Easing.quad),
    }
  );

  // Slow ambient cinematic drift behind blurred map in Scene 3 & 4
  const ambientBearingDrift = interpolate(
    frame,
    [TIMELINE.scene3.start, TIMELINE.totalFrames],
    [0, 38],
    {
      ...clamp,
      easing: Easing.linear,
    }
  );

  const ambientZoomDrift = interpolate(
    frame,
    [TIMELINE.scene3.start, TIMELINE.totalFrames],
    [0, -0.45],
    {
      ...clamp,
      easing: Easing.inOut(Easing.sin),
    }
  );

  const lng = startLng + (targetLng - startLng) * flyProgress;
  const lat = startLat + (targetLat - startLat) * flyProgress;

  const baseZoom =
    camera.startZoom + (camera.arrivalZoom - camera.startZoom) * flyProgress;
  const zoom =
    baseZoom +
    (camera.orbitZoom - camera.arrivalZoom) * orbitPullback +
    ambientZoomDrift;

  const basePitch =
    camera.startPitch +
    (camera.arrivalPitch - camera.startPitch) * pitchFlyProgress;
  const pitch = basePitch + (camera.orbitPitch - camera.arrivalPitch) * orbitPullback;

  const baseBearing =
    camera.startBearing +
    (camera.arrivalBearing - camera.startBearing) * flyProgress;
  const bearing =
    baseBearing + settleDriftBearing + orbitBearingDelta + ambientBearingDrift;

  return {
    center: [lng, lat],
    zoom,
    pitch,
    bearing,
  };
}

/**
 * Returns 0..1 progress for the 3D glowing parcel extrusion height in Scene 1.
 */
export function computeExtrusionProgress(frame: number): number {
  return interpolate(
    frame,
    [TIMELINE.scene1.extrusionStart, TIMELINE.scene1.extrusionEnd],
    [0, 1],
    {
      ...clamp,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    }
  );
}

/**
 * Returns blur radius (px) and dark scrim opacity for Scene 3 & Scene 4 backdrop.
 */
export function computeMapScrimState(frame: number): {
  blurPx: number;
  dimOpacity: number;
} {
  const blurScene3 = interpolate(
    frame,
    [TIMELINE.scene3.start - 14, TIMELINE.scene3.start + 18],
    [0, 14],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  const extraBlurScene4 = interpolate(
    frame,
    [TIMELINE.scene4.start - 12, TIMELINE.scene4.start + 20],
    [0, 6],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  const dimScene3 = interpolate(
    frame,
    [TIMELINE.scene3.start - 14, TIMELINE.scene3.start + 18],
    [0, 0.56],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  const extraDimScene4 = interpolate(
    frame,
    [TIMELINE.scene4.start - 12, TIMELINE.scene4.start + 20],
    [0, 0.16],
    { ...clamp, easing: Easing.inOut(Easing.cubic) }
  );

  return {
    blurPx: blurScene3 + extraBlurScene4,
    dimOpacity: dimScene3 + extraDimScene4,
  };
}

/**
 * Formats numbers using Vietnamese locale separators (e.g., 1.250 or 18,5).
 */
export function formatVietnameseNumber(value: number, decimals: number): string {
  return value.toLocaleString("vi-VN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
