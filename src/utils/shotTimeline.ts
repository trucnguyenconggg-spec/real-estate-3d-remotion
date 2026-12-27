import type { Caption } from "@remotion/captions";
import { Easing, interpolate } from "remotion";
import type {
  LatLngTuple,
  LngLatTuple,
  ShotCameraConfig,
  ShotConfig,
  TravelRouteConfig,
} from "../types/config";
import { clamp, latLngToLngLat } from "./timeline";

/** 7-frame smooth transition overlap (within 6-8 frame Reels standard) */
export const SHOT_TRANSITION_FRAMES = 7;

export interface ScheduledShot {
  index: number;
  shot: ShotConfig;
  /** Frame in global composition where this TransitionSeries.Sequence begins */
  startFrame: number;
  /** Exact durationInFrames passed to TransitionSeries.Sequence */
  sequenceDurationInFrames: number;
  /** Exclusive global end frame (startFrame + sequenceDurationInFrames) */
  endFrame: number;
  /** Visible center window excluding transition overlaps */
  coreStartFrame: number;
  coreEndFrame: number;
  /** Transition frames leading INTO this shot (0 for shot 0) */
  transitionInFrames: number;
}

export interface ShotSchedule {
  fps: number;
  totalFrames: number;
  transitionFrames: number;
  shots: ScheduledShot[];
}

export interface ShotMapCameraState {
  center: LngLatTuple;
  zoom: number;
  pitch: number;
  bearing: number;
  paddingTop: number;
  paddingBottom: number;
  activePin: {
    coordinates: LatLngTuple;
    label: string;
    sublabel?: string;
    color: string;
    shotProgress: number;
  } | null;
}

/**
 * Computes exact TransitionSeries-aligned frame timings for an 8-10 shot Reels config.
 * Automatically scales shot lengths proportionally if ffprobe TTS sync overrides durationInSeconds,
 * guaranteeing that TransitionSeries total duration matches composition durationInFrames exactly.
 */
export function buildShotSchedule(config: TravelRouteConfig): ShotSchedule {
  const fps = config.video.fps || 30;
  const totalFrames = Math.max(
    180,
    Math.round(config.video.durationInSeconds * fps)
  );
  const rawShots = config.shots ?? [];
  if (rawShots.length === 0) {
    return {
      fps,
      totalFrames,
      transitionFrames: SHOT_TRANSITION_FRAMES,
      shots: [],
    };
  }

  const transitionFrames =
    rawShots.length > 1 ? SHOT_TRANSITION_FRAMES : 0;
  const totalOverlap = Math.max(0, rawShots.length - 1) * transitionFrames;
  // TransitionSeries total = sum(sequenceDurationInFrames) - totalOverlap
  const targetSumSeqFrames = totalFrames + totalOverlap;

  const rawWeightSum = rawShots.reduce(
    (acc, s) => acc + Math.max(1.2, s.durationSec || 2.5),
    0
  );

  const minSeqFrames = Math.max(transitionFrames * 2 + 6, Math.round(fps * 1.4));
  const seqDurations = rawShots.map((s) => {
    const weight = Math.max(1.2, s.durationSec || 2.5);
    return Math.max(
      minSeqFrames,
      Math.round((weight / rawWeightSum) * targetSumSeqFrames)
    );
  });

  // Absorb rounding remainder into the final shot so totalFrames matches to the exact frame
  const currentSum = seqDurations.reduce((a, b) => a + b, 0);
  const diff = targetSumSeqFrames - currentSum;
  seqDurations[seqDurations.length - 1] = Math.max(
    minSeqFrames,
    seqDurations[seqDurations.length - 1] + diff
  );

  const scheduled: ScheduledShot[] = [];
  let cursor = 0;

  for (let i = 0; i < rawShots.length; i++) {
    const dur = seqDurations[i];
    const transIn = i === 0 ? 0 : transitionFrames;
    const transOut = i === rawShots.length - 1 ? 0 : transitionFrames;
    const startFrame = cursor;
    const endFrame = startFrame + dur;

    scheduled.push({
      index: i,
      shot: rawShots[i],
      startFrame,
      sequenceDurationInFrames: dur,
      endFrame,
      coreStartFrame: startFrame + transIn,
      coreEndFrame: Math.max(startFrame + transIn + 1, endFrame - transOut),
      transitionInFrames: transIn,
    });

    cursor = endFrame - transOut;
  }

  return {
    fps,
    totalFrames,
    transitionFrames,
    shots: scheduled,
  };
}

/**
 * Returns true ONLY when the current frame is completely covered by a full-screen
 * opaque photo shot (outside any transition overlap with a map3d shot).
 */
export function isFrameCoveredByOpaquePhotoShot(
  frame: number,
  schedule: ShotSchedule
): boolean {
  if (schedule.shots.length === 0) return false;
  // Find all shots overlapping this frame (1 shot normally, 2 during a transition)
  const active = schedule.shots.filter(
    (s) => frame >= s.startFrame && frame < s.endFrame
  );
  if (active.length === 0) return false;
  return active.every((s) => s.shot.type === "photo" && Boolean(s.shot.image));
}

function interpolateShotCamera(
  cam: ShotCameraConfig,
  progress: number
): ShotMapCameraState {
  const eased = Easing.inOut(Easing.cubic)(Math.max(0, Math.min(1, progress)));
  const startLngLat = latLngToLngLat(cam.center);
  const endLngLat = cam.centerEnd ? latLngToLngLat(cam.centerEnd) : startLngLat;

  return {
    center: [
      startLngLat[0] + (endLngLat[0] - startLngLat[0]) * eased,
      startLngLat[1] + (endLngLat[1] - startLngLat[1]) * eased,
    ],
    zoom: cam.zoomStart + (cam.zoomEnd - cam.zoomStart) * eased,
    pitch: cam.pitchStart + (cam.pitchEnd - cam.pitchStart) * eased,
    bearing: cam.bearingStart + (cam.bearingEnd - cam.bearingStart) * eased,
    paddingTop: 120,
    paddingBottom: 240,
    activePin: cam.pinLabel
      ? {
          coordinates: cam.center,
          label: cam.pinLabel,
          sublabel: cam.pinSublabel,
          color: cam.pinColor || "#38BDF8",
          shotProgress: eased,
        }
      : null,
  };
}

/**
 * Computes deterministic MapLibre 3D camera state for any frame in Reels Shot mode.
 * If currently on a photo shot, pre-positions the map camera to the NEXT upcoming map3d
 * shot's start pose so the transition into the 3D map reveals crisp, pre-loaded tiles.
 */
export function computeShotMapCamera(
  frame: number,
  config: TravelRouteConfig,
  schedule: ShotSchedule
): ShotMapCameraState {
  const mapShots = schedule.shots.filter(
    (s) => s.shot.type === "map3d" && Boolean(s.shot.camera)
  );

  if (mapShots.length === 0) {
    return {
      center: latLngToLngLat(config.map.overviewCenter),
      zoom: config.map.overviewZoom ?? 14.5,
      pitch: 62,
      bearing: -20,
      paddingTop: 120,
      paddingBottom: 240,
      activePin: null,
    };
  }

  // 1. Check if frame is inside an active map3d shot (including its transition window)
  const activeMapShot = mapShots.find(
    (s) => frame >= s.startFrame && frame < s.endFrame
  );
  if (activeMapShot && activeMapShot.shot.camera) {
    const progress = interpolate(
      frame,
      [activeMapShot.startFrame, Math.max(activeMapShot.startFrame + 1, activeMapShot.endFrame - 1)],
      [0, 1],
      clamp
    );
    return interpolateShotCamera(activeMapShot.shot.camera, progress);
  }

  // 2. Otherwise pre-position camera at the next upcoming map3d shot's start pose
  const nextMapShot = mapShots.find((s) => s.startFrame >= frame);
  if (nextMapShot && nextMapShot.shot.camera) {
    return interpolateShotCamera(nextMapShot.shot.camera, 0);
  }

  // 3. Past the last map3d shot: hold final map3d shot's end pose
  const lastMapShot = mapShots[mapShots.length - 1];
  return interpolateShotCamera(lastMapShot.shot.camera!, 1);
}

/**
 * Converts scheduled shots into Remotion @remotion/captions `Caption[]` objects
 * so captions remain a single deterministic data source aligned with each shot beat.
 */
export function buildReelsCaptionsFromShots(
  schedule: ShotSchedule
): Array<Caption & { id: string; highlightWord?: string }> {
  const fps = schedule.fps || 30;
  return schedule.shots
    .filter((s) => Boolean(s.shot.caption?.trim()))
    .map((s) => {
      const startMs = Math.round((s.startFrame / fps) * 1000);
      const endMs = Math.round((s.endFrame / fps) * 1000);
      return {
        id: s.shot.id,
        text: s.shot.caption.trim(),
        startMs,
        endMs,
        timestampMs: Math.round((startMs + endMs) / 2),
        confidence: 1,
        highlightWord: s.shot.highlightWord,
      };
    });
}
