import { Easing, interpolate } from "remotion";
import type {
  LatLngTuple,
  LngLatTuple,
  TravelRouteConfig,
} from "../types/config";

export const FPS = 30;

/**
 * V2.5 Master Timeline (44s = 1320 frames @ 30fps)
 * - Hook    (0-4s)  : frames 0    - 120
 * - Chặng 1 (4-10s) : frames 120  - 300  (Mũi Điện, 0.0 km)
 * - Chặng 2 (10-16s): frames 300  - 480  (Tháp Nghinh Phong, 35.0 km)
 * - Chặng 3 (16-21s): frames 480  - 630  (Bãi Xép, 48.0 km)
 * - Chặng 4 (21-26s): frames 630  - 780  (Hòn Yến, 55.0 km)
 * - Chặng 5 (26-32s): frames 780  - 960  (Cầu An Hải, 64.0 km + Tip Đầm Ô Loan)
 * - Chặng 6 (32-38s): frames 960  - 1140 (Gành Đá Đĩa, 72.5 km)
 * - Outro   (38-44s): frames 1140 - 1320 (Toàn tuyến + Ghim đỏ "?" [13.2856, 109.3358])
 */
export interface StopSchedule {
  id: string;
  legStart: number;
  arriveFrame: number;
  cardInFrame: number;
  cardOutFrame: number;
  legEnd: number;
}

export const TIMELINE = {
  fps: FPS,
  totalFrames: 44 * FPS, // 1320
  hook: {
    start: 0,
    end: 4 * FPS, // 120
  },
  stops: [
    {
      id: "mui-dien",
      legStart: 120, // 4.0s
      arriveFrame: 162, // 5.4s
      cardInFrame: 166, // 5.53s
      cardOutFrame: 288, // 9.6s
      legEnd: 300, // 10.0s
    },
    {
      id: "thap-nghinh-phong",
      legStart: 300, // 10.0s
      arriveFrame: 348, // 11.6s
      cardInFrame: 352, // 11.73s
      cardOutFrame: 468, // 15.6s
      legEnd: 480, // 16.0s
    },
    {
      id: "bai-xep",
      legStart: 480, // 16.0s
      arriveFrame: 520, // 17.33s
      cardInFrame: 524, // 17.47s
      cardOutFrame: 618, // 20.6s
      legEnd: 630, // 21.0s
    },
    {
      id: "hon-yen",
      legStart: 630, // 21.0s
      arriveFrame: 668, // 22.27s
      cardInFrame: 672, // 22.4s
      cardOutFrame: 768, // 25.6s
      legEnd: 780, // 26.0s
    },
    {
      id: "cau-an-hai",
      legStart: 780, // 26.0s
      arriveFrame: 822, // 27.4s
      cardInFrame: 826, // 27.53s
      cardOutFrame: 948, // 31.6s
      legEnd: 960, // 32.0s
    },
    {
      id: "ganh-da-dia",
      legStart: 960, // 32.0s
      arriveFrame: 1004, // 33.47s
      cardInFrame: 1008, // 33.6s
      cardOutFrame: 1126, // 37.53s
      legEnd: 1140, // 38.0s
    },
  ] as StopSchedule[],
  outro: {
    start: 1140, // 38.0s
    settledFrame: 1188, // 39.6s
    mysteryPinFrame: 1172, // 39.07s
    ctaInFrame: 1178, // 39.27s
    end: 1320, // 44.0s
  },
} as const;

/**
 * Strict 4-Zone Safe Area Constants (1080x1920):
 * - Zone 1 (Top HUD + Km)     : top 160px -> ~290px
 * - Zone 2 (3D Map Window)    : top 320px -> 980px (paddingTop=320, paddingBottom=940)
 * - Zone 3 (Photo Card)       : bottom 520px (y = 1005..1400px), left 48px, maxWidth 760px
 * - Zone 4 (Keyword Subtitle) : bottom 400px (y = 1438..1520px), never below bottom 400px
 */
export const SAFE_ZONES = {
  topHudY: 160,
  mapTopY: 320,
  mapBottomY: 980,
  mapPaddingTop: 320,
  mapPaddingBottom: 940, // 1920 - 940 = 980 -> centers map cleanly at y = 650px!
  cardBottom: 520,
  cardLeft: 48,
  cardMaxWidth: 760,
  subtitleBottom: 400,
} as const;

export const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

export function latLngToLngLat([lat, lng]: LatLngTuple): LngLatTuple {
  return [lng, lat];
}

export interface SampledRoute {
  points: LngLatTuple[];
  waypointT: number[];
  /** Normalized [startT, endT] sub-ranges rendered as animated glowing dashed turns/approaches */
  dashedRanges: Array<[number, number]>;
}

/**
 * Samples a smooth Catmull-Rom spline along all South->North coastal waypoints
 * and computes animated dashed approach ranges entering stops for visual variety.
 */
export function sampleCoastalSpline(
  waypoints: LatLngTuple[],
  stopWaypointIndices: number[],
  samplesPerSegment = 10
): SampledRoute {
  const lngLats = waypoints.map(latLngToLngLat);
  const n = lngLats.length;
  if (n < 2) {
    return { points: lngLats, waypointT: [0], dashedRanges: [] };
  }

  const points: LngLatTuple[] = [];
  const waypointIndices: number[] = [0];

  for (let i = 0; i < n - 1; i++) {
    const p0 = lngLats[Math.max(0, i - 1)];
    const p1 = lngLats[i];
    const p2 = lngLats[i + 1];
    const p3 = lngLats[Math.min(n - 1, i + 2)];

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const lng =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);

      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);

      points.push([lng, lat]);
    }
    waypointIndices.push(points.length);
  }
  points.push(lngLats[n - 1]);

  const totalLen = Math.max(1, points.length - 1);
  const waypointT = waypointIndices.map((idx) => idx / totalLen);

  // Mark the final ~22% turn-off approach into each scenic stop (stops 2..6) as animated dashed spur
  const dashedRanges: Array<[number, number]> = [];
  for (let i = 1; i < stopWaypointIndices.length; i++) {
    const prevT = waypointT[stopWaypointIndices[i - 1]] ?? 0;
    const stopT = waypointT[stopWaypointIndices[i]] ?? 1;
    const segSpan = stopT - prevT;
    dashedRanges.push([stopT - segSpan * 0.24, stopT]);
  }

  return { points, waypointT, dashedRanges };
}

export function evaluateSplineAt(points: LngLatTuple[], t: number): LngLatTuple {
  if (points.length === 0) return [109.34, 13.13];
  const ct = Math.max(0, Math.min(1, t));
  const fIdx = ct * (points.length - 1);
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(points.length - 1, i0 + 1);
  const frac = fIdx - i0;
  return [
    points[i0][0] + (points[i1][0] - points[i0][0]) * frac,
    points[i0][1] + (points[i1][1] - points[i0][1]) * frac,
  ];
}

export interface RouteSyncState {
  /** Normalized 0..1 progress along the spline (drives both glowing route tip & GPS motorcycle!) */
  routeProgress: number;
  /** Exact cumulative kilometers traveled (00.0 -> 72.5 km) synchronized 100% with motorcycle */
  distanceKm: number;
  /** Whether the motorcycle is actively moving between two stops on this frame */
  isMoving: boolean;
}

/**
 * Single source of truth for route line head, motorcycle position, and live Km counter.
 * Guarantees 100% frame-accurate synchronization with zero lag.
 */
export function computeRouteSyncState(
  frame: number,
  config: TravelRouteConfig,
  waypointT: number[]
): RouteSyncState {
  const stopT = config.stops.map((s) => waypointT[s.routeWaypointIndex] ?? 0);
  const sched = TIMELINE.stops;

  if (frame < sched[0].arriveFrame) {
    return { routeProgress: 0, distanceKm: 0, isMoving: false };
  }

  for (let i = 1; i < sched.length; i++) {
    const prevT = stopT[i - 1];
    const nextT = stopT[i];
    const prevKm = config.stops[i - 1].km;
    const nextKm = config.stops[i].km;
    const flyStart = sched[i].legStart;
    const flyEnd = sched[i].arriveFrame;

    if (frame < flyStart) {
      return {
        routeProgress: prevT,
        distanceKm: prevKm,
        isMoving: false,
      };
    }
    if (frame <= flyEnd) {
      const p = interpolate(frame, [flyStart, flyEnd], [0, 1], {
        ...clamp,
        easing: Easing.bezier(0.36, 0, 0.22, 1),
      });
      return {
        routeProgress: prevT + (nextT - prevT) * p,
        distanceKm: prevKm + (nextKm - prevKm) * p,
        isMoving: true,
      };
    }
  }

  const finalKm = config.stops[config.stops.length - 1]?.km ?? 72.5;
  return { routeProgress: 1, distanceKm: finalKm, isMoving: false };
}

export interface CameraState {
  center: LngLatTuple;
  zoom: number;
  pitch: number;
  bearing: number;
  paddingTop: number;
  paddingBottom: number;
}

/**
 * Deterministic 3D camera choreography locking all active map landmarks & motorcycle
 * squarely inside Safe Zone 2 (top: 320px -> 980px), with continuous 12-14° micro-motion orbit at every stop.
 */
export function computeCameraState(
  frame: number,
  config: TravelRouteConfig,
  splinePoints: LngLatTuple[],
  waypointT: number[]
): CameraState {
  const overview = latLngToLngLat(config.map.overviewCenter);
  const outroCenter = latLngToLngLat(config.map.outroCenter);
  const stops = config.stops;
  const sched = TIMELINE.stops;
  const stopT = stops.map((s) => waypointT[s.routeWaypointIndex] ?? 0);

  // 1. HOOK (0 -> 120): Panoramic 3D Phú Yên coastline sweep
  if (frame <= TIMELINE.hook.end) {
    const p = interpolate(frame, [0, TIMELINE.hook.end], [0, 1], {
      ...clamp,
      easing: Easing.inOut(Easing.sin),
    });
    return {
      center: [overview[0] + 0.024 * (1 - p), overview[1] - 0.015 + 0.012 * p],
      zoom: 9.7 + 0.55 * p,
      pitch: 52 + 6 * p,
      bearing: -18 + 11 * p,
      paddingTop: 220,
      paddingBottom: 560,
    };
  }

  // 2. LEG 1 FLY-IN (120 -> 162): Dive from Hook panorama down to Mũi Điện inside Zone 2
  if (frame <= sched[0].arriveFrame) {
    const p = interpolate(
      frame,
      [sched[0].legStart, sched[0].arriveFrame],
      [0, 1],
      { ...clamp, easing: Easing.bezier(0.36, 0, 0.2, 1) }
    );
    const startCenter: LngLatTuple = [overview[0], overview[1] - 0.003];
    const target = latLngToLngLat(stops[0].coordinates);
    return {
      center: [
        startCenter[0] + (target[0] - startCenter[0]) * p,
        startCenter[1] + (target[1] - startCenter[1]) * p,
      ],
      zoom: 10.25 + (stops[0].camera.zoom - 10.25) * p,
      pitch: 58 + (stops[0].camera.pitch - 58) * p,
      bearing: -7 + (stops[0].camera.bearingStart - -7) * p,
      paddingTop: 220 + (SAFE_ZONES.mapPaddingTop - 220) * p,
      paddingBottom: 560 + (SAFE_ZONES.mapPaddingBottom - 560) * p,
    };
  }

  // 3. STOPS 0..5 MICRO-MOTION ORBITS (13-14 deg) & ALONG-ROUTE FLIGHTS (162 -> 1140)
  for (let i = 0; i < stops.length; i++) {
    const curStop = stops[i];
    const curSched = sched[i];

    // Dwell with continuous 13-14° 3D orbital rotation (Anti-Static Micro-Motion)
    if (frame <= curSched.legEnd) {
      const dwellP = interpolate(
        frame,
        [curSched.arriveFrame, curSched.legEnd],
        [0, 1],
        { ...clamp, easing: Easing.inOut(Easing.sin) }
      );
      const target = latLngToLngLat(curStop.coordinates);
      return {
        center: target,
        zoom: curStop.camera.zoom + 0.16 * dwellP,
        pitch: curStop.camera.pitch,
        bearing:
          curStop.camera.bearingStart +
          (curStop.camera.bearingEnd - curStop.camera.bearingStart) * dwellP,
        paddingTop: SAFE_ZONES.mapPaddingTop,
        paddingBottom: SAFE_ZONES.mapPaddingBottom,
      };
    }

    // Flight smoothly tracking the motorcycle along the curved coastal spline to stop i + 1
    const nextStop = stops[i + 1];
    const nextSched = sched[i + 1];
    if (nextStop && nextSched && frame <= nextSched.arriveFrame) {
      const flyP = interpolate(
        frame,
        [nextSched.legStart, nextSched.arriveFrame],
        [0, 1],
        { ...clamp, easing: Easing.bezier(0.36, 0, 0.22, 1) }
      );
      const splineT = stopT[i] + (stopT[i + 1] - stopT[i]) * flyP;
      const center = evaluateSplineAt(splinePoints, splineT);

      const distLat = Math.abs(
        nextStop.coordinates[0] - curStop.coordinates[0]
      );
      const zoomDip = Math.min(2.0, Math.max(0.75, distLat * 9.0));
      const baseZoom =
        curStop.camera.zoom +
        0.16 +
        (nextStop.camera.zoom - (curStop.camera.zoom + 0.16)) * flyP;
      const zoom = baseZoom - Math.sin(flyP * Math.PI) * zoomDip;

      const pitch =
        curStop.camera.pitch +
        (nextStop.camera.pitch - curStop.camera.pitch) * flyP -
        Math.sin(flyP * Math.PI) * 5;

      const bearing =
        curStop.camera.bearingEnd +
        (nextStop.camera.bearingStart - curStop.camera.bearingEnd) * flyP;

      return {
        center,
        zoom,
        pitch,
        bearing,
        paddingTop: SAFE_ZONES.mapPaddingTop,
        paddingBottom: SAFE_ZONES.mapPaddingBottom - Math.sin(flyP * Math.PI) * 180,
      };
    }
  }

  // 4. OUTRO (1140 -> 1320): Wide panoramic overview showing all 6 stops + offshore red "?" mystery pin
  const lastStop = stops[stops.length - 1];
  const lastTarget = latLngToLngLat(lastStop.coordinates);

  const pullP = interpolate(
    frame,
    [TIMELINE.outro.start, TIMELINE.outro.settledFrame],
    [0, 1],
    { ...clamp, easing: Easing.bezier(0.28, 0, 0.2, 1) }
  );

  const driftP = interpolate(
    frame,
    [TIMELINE.outro.settledFrame, TIMELINE.outro.end],
    [0, 1],
    { ...clamp, easing: Easing.inOut(Easing.sin) }
  );

  return {
    center: [
      lastTarget[0] + (outroCenter[0] - lastTarget[0]) * pullP,
      lastTarget[1] + (outroCenter[1] - lastTarget[1]) * pullP,
    ],
    zoom:
      lastStop.camera.zoom +
      0.16 +
      (9.55 - (lastStop.camera.zoom + 0.16)) * pullP -
      0.1 * driftP,
    pitch:
      lastStop.camera.pitch + (40 - lastStop.camera.pitch) * pullP + 4 * driftP,
    bearing:
      lastStop.camera.bearingEnd +
      (-10 - lastStop.camera.bearingEnd) * pullP +
      12 * driftP,
    paddingTop: SAFE_ZONES.mapPaddingTop + (280 - SAFE_ZONES.mapPaddingTop) * pullP,
    paddingBottom:
      SAFE_ZONES.mapPaddingBottom + (760 - SAFE_ZONES.mapPaddingBottom) * pullP,
  };
}
