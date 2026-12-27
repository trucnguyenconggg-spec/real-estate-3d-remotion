import { Easing, interpolate } from "remotion";
import type {
  LatLngTuple,
  LngLatTuple,
  TravelRouteConfig,
} from "../types/config";
import { projectConfig } from "../types/config";

export const FPS = 30;

export interface StopSchedule {
  id: string;
  legStart: number;
  arriveFrame: number;
  cardInFrame: number;
  cardOutFrame: number;
  legEnd: number;
}

export interface ComputedTimeline {
  fps: number;
  totalFrames: number;
  hook: {
    start: number;
    end: number;
  };
  stops: StopSchedule[];
  outro: {
    start: number;
    settledFrame: number;
    mysteryPinFrame: number;
    ctaInFrame: number;
    end: number;
  };
}

/**
 * Legacy V2.5 exact 44s 6-stop schedule preserved verbatim for configs/default.json
 */
const LEGACY_V25_STOPS: StopSchedule[] = [
  {
    id: "mui-dien",
    legStart: 120,
    arriveFrame: 162,
    cardInFrame: 166,
    cardOutFrame: 288,
    legEnd: 300,
  },
  {
    id: "thap-nghinh-phong",
    legStart: 300,
    arriveFrame: 348,
    cardInFrame: 352,
    cardOutFrame: 468,
    legEnd: 480,
  },
  {
    id: "bai-xep",
    legStart: 480,
    arriveFrame: 520,
    cardInFrame: 524,
    cardOutFrame: 618,
    legEnd: 630,
  },
  {
    id: "hon-yen",
    legStart: 630,
    arriveFrame: 668,
    cardInFrame: 672,
    cardOutFrame: 768,
    legEnd: 780,
  },
  {
    id: "cau-an-hai",
    legStart: 780,
    arriveFrame: 822,
    cardInFrame: 826,
    cardOutFrame: 948,
    legEnd: 960,
  },
  {
    id: "ganh-da-dia",
    legStart: 960,
    arriveFrame: 1004,
    cardInFrame: 1008,
    cardOutFrame: 1126,
    legEnd: 1140,
  },
];

/**
 * Dynamically builds a frame-accurate timeline for ANY video config (any stop count,
 * 3s photo hook or 4s map hook, and any TTS-matched durationInSeconds), while
 * preserving the exact original V2.5 frame timings for configs/default.json.
 */
export function buildTimeline(config: TravelRouteConfig): ComputedTimeline {
  const fps = config.video.fps || FPS;
  const totalFrames = Math.max(
    180,
    Math.round(config.video.durationInSeconds * fps)
  );
  const stops = config.stops;

  const isLegacyDefaultV25 =
    stops.length === 6 &&
    stops[0]?.id === "mui-dien" &&
    stops[5]?.id === "ganh-da-dia" &&
    config.hook.visualType !== "photo" &&
    Math.abs(config.video.durationInSeconds - 44) < 0.05 &&
    fps === 30;

  if (isLegacyDefaultV25) {
    return {
      fps: 30,
      totalFrames: 44 * 30,
      hook: { start: 0, end: 120 },
      stops: LEGACY_V25_STOPS,
      outro: {
        start: 1140,
        settledFrame: 1188,
        mysteryPinFrame: 1172,
        ctaInFrame: 1178,
        end: 1320,
      },
    };
  }

  // If all stops have explicit voiceover segment timestamps (from ffprobe per-beat synthesis),
  // align hook, stop legs, and outro frame-accurately to the exact spoken beats!
  const hookSeg = config.narration?.find((n) => n.phase === "hook");
  const outroSeg = config.narration?.find((n) => n.phase === "outro");
  const stopSegs = stops.map((_, idx) =>
    config.narration?.find(
      (n) => n.phase === "waypoint" && n.waypointIndex === idx
    )
  );
  const hasExactBeatTimings =
    typeof hookSeg?.endSec === "number" &&
    typeof outroSeg?.startSec === "number" &&
    stopSegs.length === stops.length &&
    stopSegs.every(
      (s) => typeof s?.startSec === "number" && typeof s?.endSec === "number"
    );

  if (hasExactBeatTimings) {
    const firstStopStartF = Math.round((stopSegs[0]!.startSec as number) * fps);
    const exactHookEnd = Math.max(
      Math.round(2 * fps),
      Math.min(firstStopStartF, Math.round((hookSeg!.endSec as number) * fps) + 4)
    );
    const exactOutroStart = Math.min(
      totalFrames - Math.round(2 * fps),
      Math.round((outroSeg!.startSec as number) * fps)
    );
    const isSingleSpot = config.template === "single-spot";

    const exactStops: StopSchedule[] = stops.map((stop, idx) => {
      const seg = stopSegs[idx]!;
      const nextSeg = stopSegs[idx + 1];
      const legStart = idx === 0 ? exactHookEnd : Math.round((seg.startSec as number) * fps);
      const legEnd = nextSeg
        ? Math.round((nextSeg.startSec as number) * fps)
        : exactOutroStart;
      const legDur = Math.max(30, legEnd - legStart);
      const flyFrames =
        isSingleSpot && idx > 0
          ? Math.min(18, Math.round(legDur * 0.08))
          : Math.min(Math.round(1.1 * fps), Math.round(legDur * 0.16));
      const arriveFrame = Math.min(legEnd - 18, legStart + flyFrames);
      const cardInFrame = Math.min(legEnd - 14, arriveFrame + 2);
      const cardOutFrame = Math.max(cardInFrame + 16, legEnd - 10);

      return {
        id: stop.id,
        legStart,
        arriveFrame,
        cardInFrame,
        cardOutFrame,
        legEnd,
      };
    });

    return {
      fps,
      totalFrames,
      hook: { start: 0, end: exactHookEnd },
      stops: exactStops,
      outro: {
        start: exactOutroStart,
        settledFrame: Math.min(totalFrames - 8, exactOutroStart + Math.round(1.2 * fps)),
        mysteryPinFrame: Math.min(totalFrames - 10, exactOutroStart + Math.round(0.8 * fps)),
        ctaInFrame: Math.min(totalFrames - 10, exactOutroStart + Math.round(0.35 * fps)),
        end: totalFrames,
      },
    };
  }

  const hookSec =
    config.hook.durationSec ?? (config.hook.visualType === "photo" ? 3 : 4);
  const hookEnd = Math.min(
    Math.round(hookSec * fps),
    Math.max(Math.round(2 * fps), Math.round(totalFrames * 0.22))
  );

  // Compute Outro duration proportionally (or weighted by CTA narration length)
  const ctaNarration = config.narration?.find((n) => n.phase === "outro");
  const totalNarrationChars =
    config.narration?.reduce((sum, n) => sum + n.text.length, 0) ?? 0;

  let outroFrames = Math.round(Math.min(5.2, Math.max(3.6, config.video.durationInSeconds * 0.15)) * fps);
  if (ctaNarration && totalNarrationChars > 0) {
    const ctaRatio = ctaNarration.text.length / totalNarrationChars;
    const targetOutroSec = Math.max(
      3.5,
      Math.min(6.0, config.video.durationInSeconds * ctaRatio + 1.1)
    );
    outroFrames = Math.round(targetOutroSec * fps);
  }

  const minStopFrames = Math.round(2.5 * fps);
  const maxOutroFrames = Math.max(
    Math.round(2.5 * fps),
    totalFrames - hookEnd - Math.max(1, stops.length) * minStopFrames
  );
  outroFrames = Math.min(outroFrames, maxOutroFrames);

  const outroStart = Math.max(hookEnd + 30, totalFrames - outroFrames);
  const availableStopFrames = Math.max(30, outroStart - hookEnd);

  // Weight each stop duration by matching narration text length (clamped within +/-18% of average so all beats stay balanced)
  const rawWeights = stops.map((_, idx) => {
    const seg = config.narration?.find(
      (n) => n.phase === "waypoint" && n.waypointIndex === idx
    );
    return seg ? Math.max(45, seg.text.length) : 100;
  });
  const avgWeight =
    rawWeights.reduce((acc, w) => acc + w, 0) / Math.max(1, rawWeights.length);
  const weights = rawWeights.map((w) =>
    Math.min(avgWeight * 1.18, Math.max(avgWeight * 0.82, w))
  );
  const totalWeight = Math.max(
    1,
    weights.reduce((acc, w) => acc + w, 0)
  );

  const isSingleSpot = config.template === "single-spot";
  const stopSchedules: StopSchedule[] = [];
  let cursor = hookEnd;

  stops.forEach((stop, idx) => {
    const isLast = idx === stops.length - 1;
    const slice = isLast
      ? Math.max(30, outroStart - cursor)
      : Math.max(
          30,
          Math.round((weights[idx] / totalWeight) * availableStopFrames)
        );
    const legStart = cursor;
    const legEnd = isLast ? outroStart : Math.min(outroStart, cursor + slice);
    const legDur = Math.max(30, legEnd - legStart);

    // Smooth dive-in for Stop 1; gentler transition between same-spot beats in single-spot mode
    const flyFrames =
      isSingleSpot && idx > 0
        ? Math.min(Math.round(0.65 * fps), Math.max(14, Math.round(legDur * 0.1)))
        : Math.min(
            Math.round(1.4 * fps),
            Math.max(Math.round(0.7 * fps), Math.round(legDur * 0.22))
          );
    const arriveFrame = Math.min(legEnd - 18, legStart + flyFrames);
    const cardInFrame = Math.min(legEnd - 14, arriveFrame + 4);
    const cardOutFrame = Math.max(cardInFrame + 16, legEnd - 10);

    stopSchedules.push({
      id: stop.id,
      legStart,
      arriveFrame,
      cardInFrame,
      cardOutFrame,
      legEnd,
    });

    cursor = legEnd;
  });

  return {
    fps,
    totalFrames,
    hook: {
      start: 0,
      end: hookEnd,
    },
    stops: stopSchedules,
    outro: {
      start: outroStart,
      settledFrame: Math.min(totalFrames - 8, outroStart + Math.round(1.3 * fps)),
      mysteryPinFrame: Math.min(totalFrames - 10, outroStart + Math.round(0.9 * fps)),
      ctaInFrame: Math.min(totalFrames - 10, outroStart + Math.round(0.55 * fps)),
      end: totalFrames,
    },
  };
}

// Backward-compatible default export for existing imports
export const TIMELINE: ComputedTimeline = buildTimeline(projectConfig);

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
}

/**
 * Samples a smooth Catmull-Rom spline along all route waypoints.
 */
export function sampleCoastalSpline(
  waypoints: LatLngTuple[],
  samplesPerSegment = 10
): SampledRoute {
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
  /** Normalized 0..1 progress along the spline (drives both glowing route tip & GPS vehicle!) */
  routeProgress: number;
  /** Exact cumulative kilometers traveled synchronized 100% with vehicle */
  distanceKm: number;
  /** Whether the vehicle is actively moving between two stops on this frame */
  isMoving: boolean;
}

/**
 * Single source of truth for route line head, vehicle position, and live Km counter.
 * Guarantees 100% frame-accurate synchronization with zero lag across any config.
 */
export function computeRouteSyncState(
  frame: number,
  config: TravelRouteConfig,
  waypointT: number[],
  timeline?: ComputedTimeline
): RouteSyncState {
  const tl = timeline ?? buildTimeline(config);
  const stopT = config.stops.map((s) => waypointT[s.routeWaypointIndex] ?? 0);
  const sched = tl.stops;

  if (sched.length === 0 || frame < sched[0].arriveFrame) {
    return { routeProgress: 0, distanceKm: 0, isMoving: false };
  }

  for (let i = 1; i < sched.length; i++) {
    const prevT = stopT[i - 1] ?? 0;
    const nextT = stopT[i] ?? 1;
    const prevKm = config.stops[i - 1]?.km ?? 0;
    const nextKm = config.stops[i]?.km ?? prevKm;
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

  const finalKm = config.stops[config.stops.length - 1]?.km ?? 0;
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
 * Deterministic 3D camera choreography locking all active map landmarks & route marker
 * squarely inside Safe Zone 2 (top: 320px -> 980px), with continuous 12-14° micro-motion orbit at every stop.
 */
export function computeCameraState(
  frame: number,
  config: TravelRouteConfig,
  splinePoints: LngLatTuple[],
  waypointT: number[],
  timeline?: ComputedTimeline
): CameraState {
  const tl = timeline ?? buildTimeline(config);
  const overview = latLngToLngLat(config.map.overviewCenter);
  const outroCenter = latLngToLngLat(config.map.outroCenter);
  const overviewZoom = config.map.overviewZoom ?? 9.7;
  const outroZoom = config.map.outroZoom ?? 9.55;
  const stops = config.stops;
  const sched = tl.stops;
  const stopT = stops.map((s) => waypointT[s.routeWaypointIndex] ?? 0);

  if (stops.length === 0 || sched.length === 0) {
    return {
      center: overview,
      zoom: overviewZoom,
      pitch: 52,
      bearing: -12,
      paddingTop: SAFE_ZONES.mapPaddingTop,
      paddingBottom: SAFE_ZONES.mapPaddingBottom,
    };
  }

  const isPhotoHook = config.hook.visualType === "photo";
  const firstStop = stops[0];

  // 1. HOOK (0 -> hook.end)
  if (frame <= tl.hook.end) {
    const p = interpolate(frame, [0, tl.hook.end], [0, 1], {
      ...clamp,
      easing: Easing.inOut(Easing.sin),
    });

    if (isPhotoHook) {
      // Pre-stage camera near the mainland departure pier looking across the sea toward the island
      const startTarget = latLngToLngLat(firstStop.coordinates);
      return {
        center: [
          overview[0] + (startTarget[0] - overview[0]) * 0.45,
          overview[1] + (startTarget[1] - overview[1]) * 0.45,
        ],
        zoom: overviewZoom + 0.35 * p,
        pitch: 56 + 4 * p,
        bearing: firstStop.camera.bearingStart - 10 + 6 * p,
        paddingTop: SAFE_ZONES.mapPaddingTop,
        paddingBottom: SAFE_ZONES.mapPaddingBottom,
      };
    }

    return {
      center: [overview[0] + 0.024 * (1 - p), overview[1] - 0.015 + 0.012 * p],
      zoom: overviewZoom + 0.55 * p,
      pitch: 52 + 6 * p,
      bearing: -18 + 11 * p,
      paddingTop: 220,
      paddingBottom: 560,
    };
  }

  // 2. LEG 1 FLY-IN (hook.end -> sched[0].arriveFrame): Smooth transition into Stop 1 inside Zone 2
  if (frame <= sched[0].arriveFrame) {
    const p = interpolate(
      frame,
      [sched[0].legStart, sched[0].arriveFrame],
      [0, 1],
      { ...clamp, easing: Easing.bezier(0.36, 0, 0.2, 1) }
    );
    const target = latLngToLngLat(firstStop.coordinates);
    const startCenter: LngLatTuple = isPhotoHook
      ? [
          overview[0] + (target[0] - overview[0]) * 0.45,
          overview[1] + (target[1] - overview[1]) * 0.45,
        ]
      : [overview[0], overview[1] - 0.003];
    const startZoom = isPhotoHook ? overviewZoom + 0.35 : overviewZoom + 0.55;
    const startPitch = isPhotoHook ? 60 : 58;
    const startBearing = isPhotoHook ? firstStop.camera.bearingStart - 4 : -7;
    const startPadTop = isPhotoHook ? SAFE_ZONES.mapPaddingTop : 220;
    const startPadBottom = isPhotoHook ? SAFE_ZONES.mapPaddingBottom : 560;

    return {
      center: [
        startCenter[0] + (target[0] - startCenter[0]) * p,
        startCenter[1] + (target[1] - startCenter[1]) * p,
      ],
      zoom: startZoom + (firstStop.camera.zoom - startZoom) * p,
      pitch: startPitch + (firstStop.camera.pitch - startPitch) * p,
      bearing: startBearing + (firstStop.camera.bearingStart - startBearing) * p,
      paddingTop: startPadTop + (SAFE_ZONES.mapPaddingTop - startPadTop) * p,
      paddingBottom:
        startPadBottom + (SAFE_ZONES.mapPaddingBottom - startPadBottom) * p,
    };
  }

  // 3. STOPS 0..N-1 MICRO-MOTION ORBITS (13-14 deg) & ALONG-ROUTE FLIGHTS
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

    // Flight smoothly tracking the route along the curved spline to stop i + 1
    // (or continuous 3D drone orbit when staying on the same landmark in single-spot mode)
    const nextStop = stops[i + 1];
    const nextSched = sched[i + 1];
    if (nextStop && nextSched && frame <= nextSched.arriveFrame) {
      const flyP = interpolate(
        frame,
        [nextSched.legStart, nextSched.arriveFrame],
        [0, 1],
        { ...clamp, easing: Easing.bezier(0.36, 0, 0.22, 1) }
      );
      const distSpan = Math.hypot(
        nextStop.coordinates[0] - curStop.coordinates[0],
        nextStop.coordinates[1] - curStop.coordinates[1]
      );
      const isSameSpot =
        config.template === "single-spot" || distSpan < 0.0005;

      const curLngLat = latLngToLngLat(curStop.coordinates);
      const nextLngLat = latLngToLngLat(nextStop.coordinates);
      const center: LngLatTuple = isSameSpot
        ? [
            curLngLat[0] + (nextLngLat[0] - curLngLat[0]) * flyP,
            curLngLat[1] + (nextLngLat[1] - curLngLat[1]) * flyP,
          ]
        : evaluateSplineAt(
            splinePoints,
            (stopT[i] ?? 0) + ((stopT[i + 1] ?? 1) - (stopT[i] ?? 0)) * flyP
          );

      const zoomDip = isSameSpot
        ? 0
        : Math.min(2.0, Math.max(0.65, distSpan * 12.0));
      const baseZoom =
        curStop.camera.zoom +
        0.16 +
        (nextStop.camera.zoom - (curStop.camera.zoom + 0.16)) * flyP;
      const zoom = baseZoom - Math.sin(flyP * Math.PI) * zoomDip;

      const pitch =
        curStop.camera.pitch +
        (nextStop.camera.pitch - curStop.camera.pitch) * flyP -
        (isSameSpot ? 0 : Math.sin(flyP * Math.PI) * 5);

      const bearing =
        curStop.camera.bearingEnd +
        (nextStop.camera.bearingStart - curStop.camera.bearingEnd) * flyP;

      return {
        center,
        zoom,
        pitch,
        bearing,
        paddingTop: SAFE_ZONES.mapPaddingTop,
        paddingBottom: isSameSpot
          ? SAFE_ZONES.mapPaddingBottom
          : SAFE_ZONES.mapPaddingBottom - Math.sin(flyP * Math.PI) * 180,
      };
    }
  }

  // 4. OUTRO: Wide panoramic overview showing all stops
  const lastStop = stops[stops.length - 1];
  const lastTarget = latLngToLngLat(lastStop.coordinates);

  const pullP = interpolate(
    frame,
    [tl.outro.start, tl.outro.settledFrame],
    [0, 1],
    { ...clamp, easing: Easing.bezier(0.28, 0, 0.2, 1) }
  );

  const driftP = interpolate(
    frame,
    [tl.outro.settledFrame, tl.outro.end],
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
      (outroZoom - (lastStop.camera.zoom + 0.16)) * pullP -
      0.1 * driftP,
    pitch:
      lastStop.camera.pitch + (42 - lastStop.camera.pitch) * pullP + 4 * driftP,
    bearing:
      lastStop.camera.bearingEnd +
      (-10 - lastStop.camera.bearingEnd) * pullP +
      12 * driftP,
    paddingTop:
      SAFE_ZONES.mapPaddingTop + (280 - SAFE_ZONES.mapPaddingTop) * pullP,
    paddingBottom:
      SAFE_ZONES.mapPaddingBottom + (760 - SAFE_ZONES.mapPaddingBottom) * pullP,
  };
}
