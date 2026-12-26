import { Easing, interpolate } from "remotion";
import type {
  LatLngTuple,
  LngLatTuple,
  TravelRouteConfig,
} from "../types/config";

export const FPS = 30;

/**
 * V2 Master Timeline (42s = 1260 frames @ 30fps)
 * - Hook    (0-5s)  : frames 0    - 150
 * - Chặng 1 (5-13s) : frames 150  - 390  (Mũi Điện)
 * - Chặng 2 (13-20s): frames 390  - 600  (Tháp Nghinh Phong)
 * - Chặng 3 (20-29s): frames 600  - 870  (Bãi Xép 600-735 + Đầm Ô Loan 735-870)
 * - Chặng 4 (29-37s): frames 870  - 1110 (Gành Đá Đĩa)
 * - Outro   (37-42s): frames 1110 - 1260 (Overview 5 stops + Save CTA)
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
  totalFrames: 42 * FPS, // 1260
  hook: {
    start: 0,
    end: 5 * FPS, // 150
  },
  stops: [
    {
      id: "mui-dien",
      legStart: 150, // 5.0s
      arriveFrame: 212, // 7.07s
      cardInFrame: 222, // 7.4s
      cardOutFrame: 374, // 12.47s
      legEnd: 390, // 13.0s
    },
    {
      id: "thap-nghinh-phong",
      legStart: 390, // 13.0s
      arriveFrame: 448, // 14.93s
      cardInFrame: 456, // 15.2s
      cardOutFrame: 584, // 19.47s
      legEnd: 600, // 20.0s
    },
    {
      id: "bai-xep",
      legStart: 600, // 20.0s
      arriveFrame: 644, // 21.47s
      cardInFrame: 650, // 21.67s
      cardOutFrame: 722, // 24.07s
      legEnd: 735, // 24.5s
    },
    {
      id: "dam-o-loan",
      legStart: 735, // 24.5s
      arriveFrame: 778, // 25.93s
      cardInFrame: 784, // 26.13s
      cardOutFrame: 856, // 28.53s
      legEnd: 870, // 29.0s
    },
    {
      id: "ganh-da-dia",
      legStart: 870, // 29.0s
      arriveFrame: 926, // 30.87s
      cardInFrame: 934, // 31.13s
      cardOutFrame: 1092, // 36.4s
      legEnd: 1110, // 37.0s
    },
  ] as StopSchedule[],
  outro: {
    start: 1110, // 37.0s
    settledFrame: 1166, // 38.87s
    ctaInFrame: 1148, // 38.27s
    end: 1260, // 42.0s
  },
} as const;

export const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

export function latLngToLngLat([lat, lng]: LatLngTuple): LngLatTuple {
  return [lng, lat];
}

/**
 * Evaluates a smooth Catmull-Rom spline along all South->North coastal waypoints,
 * returning dense [lng, lat] points plus normalized milestone t in [0..1] for each waypoint.
 */
export function sampleCoastalSpline(
  waypoints: LatLngTuple[],
  samplesPerSegment = 14
): {
  points: LngLatTuple[];
  waypointT: number[];
} {
  const lngLats = waypoints.map(latLngToLngLat);
  const n = lngLats.length;
  if (n < 2) {
    return { points: lngLats, waypointT: [0] };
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
  return { points, waypointT };
}

/**
 * Evaluates a point along the sampled spline for any normalized t in [0..1].
 */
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

/**
 * Returns 0..1 progress of how far the glowing South->North route line has drawn at `frame`.
 */
export function computeRouteProgress(
  frame: number,
  config: TravelRouteConfig,
  waypointT: number[]
): number {
  const stopT = config.stops.map((s) => waypointT[s.routeWaypointIndex] ?? 0);
  const sched = TIMELINE.stops;

  // Before Leg 1 arrival: no route trail yet (just panoramic overview)
  if (frame < sched[0].arriveFrame) return 0;

  // Between each consecutive pair of stops, draw the glowing route during the flight phase!
  for (let i = 1; i < sched.length; i++) {
    const prevT = stopT[i - 1];
    const nextT = stopT[i];
    const flyStart = sched[i].legStart;
    const flyEnd = sched[i].arriveFrame;

    if (frame < flyStart) {
      return prevT;
    }
    if (frame <= flyEnd) {
      const p = interpolate(frame, [flyStart, flyEnd], [0, 1], {
        ...clamp,
        easing: Easing.bezier(0.32, 0, 0.22, 1),
      });
      return prevT + (nextT - prevT) * p;
    }
  }

  return 1;
}

export interface CameraState {
  center: LngLatTuple;
  zoom: number;
  pitch: number;
  bearing: number;
  paddingBottom: number;
}

/**
 * Deterministic, ultra-smooth 3D camera choreography following the glowing route
 * from South (Mũi Điện) to North (Gành Đá Đĩa), then pulling back for the 5-stop Outro.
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

  // 1. HOOK (0 -> 150): Panoramic 3D Phú Yên coastline sweep
  if (frame <= TIMELINE.hook.end) {
    const p = interpolate(frame, [0, TIMELINE.hook.end], [0, 1], {
      ...clamp,
      easing: Easing.inOut(Easing.sin),
    });
    return {
      center: [overview[0] + 0.025 * (1 - p), overview[1] - 0.02 + 0.015 * p],
      zoom: 9.75 + 0.55 * p,
      pitch: 52 + 6 * p,
      bearing: -18 + 10 * p,
      paddingBottom: 140,
    };
  }

  // 2. LEG 1 FLY-IN (150 -> 212): Dive from Hook panorama down to Mũi Điện
  if (frame <= sched[0].arriveFrame) {
    const p = interpolate(
      frame,
      [sched[0].legStart, sched[0].arriveFrame],
      [0, 1],
      { ...clamp, easing: Easing.bezier(0.36, 0, 0.2, 1) }
    );
    const startCenter: LngLatTuple = [overview[0], overview[1] - 0.005];
    const target = latLngToLngLat(stops[0].coordinates);
    return {
      center: [
        startCenter[0] + (target[0] - startCenter[0]) * p,
        startCenter[1] + (target[1] - startCenter[1]) * p,
      ],
      zoom: 10.3 + (stops[0].camera.zoom - 10.3) * p,
      pitch: 58 + (stops[0].camera.pitch - 58) * p,
      bearing: -8 + (stops[0].camera.bearingStart - -8) * p,
      paddingBottom: 140 + (520 - 140) * p,
    };
  }

  // 3. STOPS 0..4 ORBITS & ALONG-ROUTE FLIGHTS (212 -> 1110)
  for (let i = 0; i < stops.length; i++) {
    const curStop = stops[i];
    const curSched = sched[i];

    // Dwell / smooth 3D orbital showcase around stop `i`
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
        zoom: curStop.camera.zoom + 0.18 * dwellP,
        pitch: curStop.camera.pitch,
        bearing:
          curStop.camera.bearingStart +
          (curStop.camera.bearingEnd - curStop.camera.bearingStart) * dwellP,
        paddingBottom: 520,
      };
    }

    // Flight along the glowing coastal spline to stop `i + 1`
    const nextStop = stops[i + 1];
    const nextSched = sched[i + 1];
    if (nextStop && nextSched && frame <= nextSched.arriveFrame) {
      const flyP = interpolate(
        frame,
        [nextSched.legStart, nextSched.arriveFrame],
        [0, 1],
        { ...clamp, easing: Easing.bezier(0.38, 0, 0.22, 1) }
      );
      // Camera tracks the exact coastal spline point from stop `i` to `i + 1`
      const splineT = stopT[i] + (stopT[i + 1] - stopT[i]) * flyP;
      const center = evaluateSplineAt(splinePoints, splineT);

      // Gentle mid-flight altitude lift so viewer sees the 3D terrain & glowing coastline
      const distLat = Math.abs(
        nextStop.coordinates[0] - curStop.coordinates[0]
      );
      const zoomDip = Math.min(2.1, Math.max(0.85, distLat * 9.5));
      const baseZoom =
        curStop.camera.zoom +
        0.18 +
        (nextStop.camera.zoom - (curStop.camera.zoom + 0.18)) * flyP;
      const zoom = baseZoom - Math.sin(flyP * Math.PI) * zoomDip;

      const pitch =
        curStop.camera.pitch +
        (nextStop.camera.pitch - curStop.camera.pitch) * flyP -
        Math.sin(flyP * Math.PI) * 5;

      const bearing =
        curStop.camera.bearingEnd +
        (nextStop.camera.bearingStart - curStop.camera.bearingEnd) * flyP;

      // Reduce bottom padding slightly mid-flight so the glowing trail is hero-centered
      const paddingBottom = 520 - Math.sin(flyP * Math.PI) * 260;

      return {
        center,
        zoom,
        pitch,
        bearing,
        paddingBottom,
      };
    }
  }

  // 4. OUTRO (1110 -> 1260): Pull back smoothly to show all 5 connected stops from South to North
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
      0.18 +
      (9.55 - (lastStop.camera.zoom + 0.18)) * pullP -
      0.12 * driftP,
    pitch:
      lastStop.camera.pitch + (42 - lastStop.camera.pitch) * pullP + 3 * driftP,
    bearing:
      lastStop.camera.bearingEnd +
      (-10 - lastStop.camera.bearingEnd) * pullP +
      10 * driftP,
    paddingBottom: 520 + (450 - 520) * pullP,
  };
}
