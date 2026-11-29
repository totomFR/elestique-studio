import {
  BoxKeyframe,
  BoxRect,
  createZeroHandleOffsets,
  ElasticConfig,
  HandCircleState,
  HandKeyframe,
  KeyframeProject,
  LetterHandleOffsets,
  LetterKeyframe,
  PhysicsParams,
  PointerState,
  PullState,
  RecordedFrame,
  Take,
} from '../types/elastic';
import { createInitialPhysicsState, GlyphLayout, stepPhysics } from './physics';

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function evaluateBoxAtTime(
  keyframes: BoxKeyframe[],
  time: number,
  fallback: BoxRect
): BoxRect {
  if (keyframes.length === 0) return { ...fallback };
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) return { ...sorted[0].box };
  if (time >= sorted[sorted.length - 1].time) {
    return { ...sorted[sorted.length - 1].box };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (time >= k0.time && time <= k1.time) {
      const span = Math.max(0.0001, k1.time - k0.time);
      const t = easeInOutCubic((time - k0.time) / span);
      return {
        x: lerp(k0.box.x, k1.box.x, t),
        y: lerp(k0.box.y, k1.box.y, t),
        width: lerp(k0.box.width, k1.box.width, t),
        height: lerp(k0.box.height, k1.box.height, t),
      };
    }
  }
  return { ...sorted[0].box };
}

export function evaluateHandAtTime(
  keyframes: HandKeyframe[],
  time: number,
  prevHand?: HandCircleState
): HandCircleState {
  if (keyframes.length === 0) {
    return { active: false, x: 0, y: 0, radius: 95, vx: 0, vy: 0 };
  }
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) {
    const k = sorted[0];
    return { active: k.active, x: k.x, y: k.y, radius: k.radius, vx: 0, vy: 0 };
  }
  if (time >= sorted[sorted.length - 1].time) {
    const k = sorted[sorted.length - 1];
    return { active: k.active, x: k.x, y: k.y, radius: k.radius, vx: 0, vy: 0 };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (time >= k0.time && time <= k1.time) {
      const span = Math.max(0.0001, k1.time - k0.time);
      const u = (time - k0.time) / span;
      const t = easeInOutCubic(u);
      const x = lerp(k0.x, k1.x, t);
      const y = lerp(k0.y, k1.y, t);
      const vx = prevHand ? (x - prevHand.x) * 60 : (k1.x - k0.x) / span;
      const vy = prevHand ? (y - prevHand.y) * 60 : (k1.y - k0.y) / span;
      return {
        active: k0.active || k1.active,
        x,
        y,
        radius: lerp(k0.radius, k1.radius, t),
        vx,
        vy,
      };
    }
  }
  return { active: false, x: 0, y: 0, radius: 95, vx: 0, vy: 0 };
}

export function evaluateLettersAtTime(
  keyframes: LetterKeyframe[],
  time: number,
  glyphCount: number
): LetterHandleOffsets[] {
  const result = Array.from({ length: glyphCount }, () =>
    createZeroHandleOffsets()
  );
  if (keyframes.length === 0) return result;

  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) {
    const hMap = sorted[0].handles;
    for (let i = 0; i < glyphCount; i++) {
      if (hMap[i]) result[i] = { ...hMap[i] };
    }
    return result;
  }
  if (time >= sorted[sorted.length - 1].time) {
    const hMap = sorted[sorted.length - 1].handles;
    for (let i = 0; i < glyphCount; i++) {
      if (hMap[i]) result[i] = { ...hMap[i] };
    }
    return result;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (time >= k0.time && time <= k1.time) {
      const span = Math.max(0.0001, k1.time - k0.time);
      const t = easeInOutCubic((time - k0.time) / span);
      for (let g = 0; g < glyphCount; g++) {
        const a = k0.handles[g] ?? createZeroHandleOffsets();
        const b = k1.handles[g] ?? createZeroHandleOffsets();
        result[g] = {
          topDx: lerp(a.topDx, b.topDx, t),
          topDy: lerp(a.topDy, b.topDy, t),
          centerDx: lerp(a.centerDx, b.centerDx, t),
          centerDy: lerp(a.centerDy, b.centerDy, t),
          bottomDx: lerp(a.bottomDx, b.bottomDx, t),
          bottomDy: lerp(a.bottomDy, b.bottomDy, t),
        };
      }
      return result;
    }
  }
  return result;
}

/**
 * Deterministically simulates the entire KeyframeProject [0..duration] through the
 * elastic spring/wave physics engine, returning a Take compatible with playback
 * scrubbing, WebM rendering, and After Effects .jsx export!
 */
export function bakeKeyframesToTake(
  project: KeyframeProject,
  defaultBox: BoxRect,
  params: PhysicsParams,
  computeLayoutsFn: (box: BoxRect) => GlyphLayout[]
): Take {
  const fps = Math.max(24, project.fps || 60);
  const dt = 1 / fps;
  const totalFrames = Math.max(2, Math.round(project.duration * fps) + 1);

  const firstBox = evaluateBoxAtTime(project.boxKeyframes, 0, defaultBox);
  const initLayouts = computeLayoutsFn(firstBox);
  const physics = createInitialPhysicsState(firstBox, initLayouts.length);

  const idlePointer: PointerState = {
    active: false,
    pressing: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  };
  const idlePull: PullState = {
    active: false,
    snapped: false,
    letterIndex: -1,
    anchor: 'center',
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    anchorWorldX: 0,
    anchorWorldY: 0,
  };

  let prevHand: HandCircleState | undefined;
  const frames: RecordedFrame[] = [];

  for (let f = 0; f < totalFrames; f++) {
    const time = Number((f * dt).toFixed(4));
    const curBox = evaluateBoxAtTime(project.boxKeyframes, time, defaultBox);
    const layouts = computeLayoutsFn(curBox);
    const curHand = evaluateHandAtTime(project.handKeyframes, time, prevHand);
    prevHand = curHand;

    const letterOffsets = evaluateLettersAtTime(
      project.letterKeyframes,
      time,
      layouts.length
    );
    physics.heldOffsets = letterOffsets;

    const activity = stepPhysics(
      physics,
      curBox,
      idlePointer,
      curHand,
      idlePull,
      params,
      layouts,
      false,
      dt
    );

    const glyphs = layouts.map((layout, idx) => {
      const l = physics.letters[idx];
      const skewRad = Math.atan2(
        l ? l.bendTopX : 0,
        Math.max(20, layout.baseHeight * 0.35)
      );
      return {
        x: curBox.x + layout.baseCenterX + (l ? l.offsetX : 0),
        y: curBox.y + layout.baseCenterY + (l ? l.offsetY : 0),
        scaleX: l ? l.scaleX : 1,
        scaleY: l ? l.scaleY : 1,
        skewDeg: (skewRad * 180) / Math.PI,
        rotDeg: ((l ? l.rot : 0) * 180) / Math.PI,
        bendMidX: l ? l.bendMidX : 0,
      };
    });

    frames.push({
      time,
      box: { ...curBox },
      pointer: {
        active: curHand.active,
        x: curHand.x,
        y: curHand.y,
      },
      glyphs,
      activity,
    });
  }

  return {
    id: 'keyframes-take',
    name: 'Animation Images Clés',
    createdAt: Date.now(),
    fps,
    duration: project.duration,
    frames,
    trimStart: 0,
    trimEnd: project.duration,
  };
}

/**
 * Downsamples a live-drawn motion stream into clean keyframes spaced by ~minIntervalSec.
 */
export function simplifySamples<T extends { time: number }>(
  samples: T[],
  minIntervalSec = 0.09
): T[] {
  if (samples.length <= 2) return samples;
  const result: T[] = [samples[0]];
  let lastT = samples[0].time;
  for (let i = 1; i < samples.length - 1; i++) {
    if (samples[i].time - lastT >= minIntervalSec) {
      result.push(samples[i]);
      lastT = samples[i].time;
    }
  }
  const last = samples[samples.length - 1];
  if (last.time - result[result.length - 1].time > 0.015) {
    result.push(last);
  }
  return result;
}
