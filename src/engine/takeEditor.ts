import { RecordedFrame, RecordedGlyphSample, Take } from '../types/elastic';

export interface MotionBurst {
  id: string;
  startTime: number;
  endTime: number;     // Visual core input span (for the blue bar clip)
  tailEndTime: number; // Full span including elastic spring/wave rebound tail
  peak: number;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function frameActivityScore(frame: RecordedFrame): number {
  return Math.max(
    frame.activity.sizeDelta,
    frame.activity.moveDelta,
    frame.activity.pushForce
  );
}

/**
 * Velocity-normalized oscillation energy (units/sec, framerate-independent for 60Hz/120Hz).
 */
function frameOscillationRate(
  f: RecordedFrame,
  prev: RecordedFrame
): number {
  const dt = Math.max(0.002, f.time - prev.time);

  let delta =
    Math.abs(f.box.x - prev.box.x) +
    Math.abs(f.box.y - prev.box.y) +
    Math.abs(f.box.width - prev.box.width) +
    Math.abs(f.box.height - prev.box.height);

  for (let i = 0; i < f.glyphs.length; i++) {
    const g = f.glyphs[i];
    const pg = prev.glyphs[i] ?? g;
    const relDx = (g.x - f.box.x) - (pg.x - prev.box.x);
    const relDy = (g.y - f.box.y) - (pg.y - prev.box.y);
    const dScale =
      (Math.abs(g.scaleX - pg.scaleX) + Math.abs(g.scaleY - pg.scaleY)) * 90;
    const dBend =
      (Math.abs(g.skewDeg - pg.skewDeg) + Math.abs(g.rotDeg - pg.rotDeg)) * 2.0 +
      Math.abs(g.bendMidX - pg.bendMidX) * 1.6;

    delta = Math.max(delta, Math.hypot(relDx, relDy) + dScale + dBend);
  }

  return delta / dt;
}

/**
 * Detects contiguous active blue-bar gestures ("blocs d'animation") AND tracks
 * the full time-based elastic spring/wave rebound tail (`tailEndTime`), framerate-independent.
 */
export function detectMotionBursts(take: Take): MotionBurst[] {
  const frames = take.frames;
  if (frames.length === 0) return [];

  const ACTIVE_THRESHOLD = 0.04;
  const MERGE_GAP_SEC = 0.22;

  const rawSegments: {
    startIdx: number;
    endIdx: number;
    start: number;
    end: number;
    peak: number;
  }[] = [];
  let inSeg = false;
  let segStartIdx = 0;
  let segEndIdx = 0;
  let segStart = 0;
  let segEnd = 0;
  let segPeak = 0;

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const score = frameActivityScore(f);
    if (score >= ACTIVE_THRESHOLD) {
      if (!inSeg) {
        inSeg = true;
        segStartIdx = i;
        segEndIdx = i;
        segStart = f.time;
        segEnd = f.time;
        segPeak = score;
      } else {
        segEndIdx = i;
        segEnd = f.time;
        if (score > segPeak) segPeak = score;
      }
    } else if (inSeg && f.time - segEnd > MERGE_GAP_SEC) {
      rawSegments.push({
        startIdx: segStartIdx,
        endIdx: segEndIdx,
        start: segStart,
        end: segEnd,
        peak: segPeak,
      });
      inSeg = false;
    }
  }

  if (inSeg) {
    rawSegments.push({
      startIdx: segStartIdx,
      endIdx: segEndIdx,
      start: segStart,
      end: segEnd,
      peak: segPeak,
    });
  }

  const valid = rawSegments.filter(
    (s) => s.peak >= 0.06 || s.end - s.start >= 0.05
  );

  return valid.map((s, idx) => {
    const startTime = Math.max(0, s.start - 0.03);
    const endTime = Math.min(
      take.duration,
      Math.max(s.end + 0.08, startTime + 0.14)
    );

    const nextStart =
      idx + 1 < valid.length
        ? Math.max(endTime, valid[idx + 1].start - 0.03)
        : take.duration;

    // Require 0.28s continuous calm (< 10 px/s equivalent) before ending the elastic tail
    let tailEndTime = endTime;
    let calmStartTime: number | null = null;
    const CALM_RATE_THRESHOLD = 10;
    const CALM_DURATION_SEC = 0.28;

    for (let i = Math.max(1, s.endIdx + 1); i < frames.length; i++) {
      const f = frames[i];
      if (f.time >= nextStart) {
        tailEndTime = nextStart;
        break;
      }
      const rate = frameOscillationRate(f, frames[i - 1]);
      if (rate < CALM_RATE_THRESHOLD && frameActivityScore(f) < ACTIVE_THRESHOLD) {
        if (calmStartTime === null) {
          calmStartTime = f.time;
        }
        if (f.time - calmStartTime >= CALM_DURATION_SEC) {
          tailEndTime = Math.max(endTime, f.time);
          break;
        }
      } else {
        calmStartTime = null;
        tailEndTime = f.time;
      }
      if (i === frames.length - 1) {
        tailEndTime = Math.max(endTime, f.time);
      }
    }

    tailEndTime = Math.min(nextStart, Math.max(endTime, tailEndTime));

    return {
      id: `burst-${idx}-${startTime.toFixed(3)}`,
      startTime,
      endTime,
      tailEndTime,
      peak: s.peak,
    };
  });
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpGlyph(
  a: RecordedGlyphSample,
  b: RecordedGlyphSample,
  t: number
): RecordedGlyphSample {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    scaleX: lerp(a.scaleX, b.scaleX, t),
    scaleY: lerp(a.scaleY, b.scaleY, t),
    skewDeg: lerp(a.skewDeg, b.skewDeg, t),
    rotDeg: lerp(a.rotDeg, b.rotDeg, t),
    bendMidX: lerp(a.bendMidX, b.bendMidX, t),
  };
}

function interpolateFramePair(
  f0: RecordedFrame,
  f1: RecordedFrame,
  time: number,
  t: number,
  zeroActivity = false
): RecordedFrame {
  return {
    time,
    box: {
      x: lerp(f0.box.x, f1.box.x, t),
      y: lerp(f0.box.y, f1.box.y, t),
      width: lerp(f0.box.width, f1.box.width, t),
      height: lerp(f0.box.height, f1.box.height, t),
    },
    pointer: {
      active: zeroActivity ? false : t < 0.5 ? f0.pointer.active : f1.pointer.active,
      x: lerp(f0.pointer.x, f1.pointer.x, t),
      y: lerp(f0.pointer.y, f1.pointer.y, t),
    },
    glyphs: f0.glyphs.map((g0, idx) =>
      lerpGlyph(g0, f1.glyphs[idx] ?? g0, t)
    ),
    activity: zeroActivity
      ? { sizeDelta: 0, moveDelta: 0, pushForce: 0 }
      : {
          sizeDelta: lerp(f0.activity.sizeDelta, f1.activity.sizeDelta, t),
          moveDelta: lerp(f0.activity.moveDelta, f1.activity.moveDelta, t),
          pushForce: lerp(f0.activity.pushForce, f1.activity.pushForce, t),
        },
  };
}

function sampleRawFrame(frames: RecordedFrame[], time: number): RecordedFrame {
  if (time <= frames[0].time) return frames[0];
  if (time >= frames[frames.length - 1].time) return frames[frames.length - 1];

  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].time <= time) lo = mid;
    else hi = mid;
  }
  const f0 = frames[lo];
  const f1 = frames[hi];
  const span = Math.max(0.00001, f1.time - f0.time);
  const t = (time - f0.time) / span;
  return interpolateFramePair(f0, f1, time, t, false);
}

function getEffectiveFps(take: Take): number {
  const measured = Math.round(
    take.frames.length / Math.max(0.1, take.duration)
  );
  return Math.min(120, Math.max(60, take.fps || 60, measured));
}

/**
 * Moves a detected blue motion burst AND its full elastic rebound tail to `targetStart`.
 * When touching or overlapping an adjacent animation burst (before or after), builds a
 * silky easeInOutCubic crossfade bridge directly into/out of the neighboring animation
 * so elastic momentum transitions smoothly with zero cuts or jumps.
 */
export function shiftMotionBurst(
  take: Take,
  burstStart: number,
  burstEnd: number,
  targetStart: number
): Take {
  if (take.frames.length < 2) return take;

  const bursts = detectMotionBursts(take);
  const matched = bursts.find(
    (b) => Math.abs(b.startTime - burstStart) < 0.04
  );
  const effectiveEnd = matched ? matched.tailEndTime : burstEnd;
  const coreSpan = Math.max(0.05, burstEnd - burstStart);
  const fullSpan = Math.max(coreSpan, effectiveEnd - burstStart);

  const clampedTargetStart = Math.max(
    0,
    Math.min(Math.max(0, take.duration - coreSpan), targetStart)
  );
  const delta = clampedTargetStart - burstStart;
  if (Math.abs(delta) < 0.008) return take;

  const otherBursts = bursts.filter(
    (b) => Math.abs(b.startTime - burstStart) >= 0.04
  );

  // Detect neighboring burst right after our destination (if touching/overlapping)
  const nextBurst =
    otherBursts.find((b) => b.startTime >= clampedTargetStart + 0.02) ?? null;

  // Detect neighboring burst right before our destination (if touching/overlapping its tail)
  const prevBurst =
    [...otherBursts]
      .reverse()
      .find((b) => b.startTime < clampedTargetStart && b.tailEndTime >= clampedTargetStart - 0.14) ??
    null;

  // Allow the moved burst to overlap up to +0.16s into the next animation so the
  // crossfade bridge seamlessly morphs from this block into the next animation!
  const rawDestEnd = Math.min(take.duration, clampedTargetStart + fullSpan);
  const CROSSFADE_HALF = 0.15;
  const touchesNext =
    nextBurst !== null && rawDestEnd >= nextBurst.startTime - 0.14;

  const bridgeOutStart = touchesNext && nextBurst
    ? Math.max(clampedTargetStart + 0.03, nextBurst.startTime - CROSSFADE_HALF)
    : Math.max(clampedTargetStart, rawDestEnd - 0.12);

  const destWindowEnd = touchesNext && nextBurst
    ? Math.min(take.duration, nextBurst.startTime + CROSSFADE_HALF, rawDestEnd + 0.08)
    : rawDestEnd;

  const touchesPrev = prevBurst !== null;
  const entryFadeDur = touchesPrev
    ? Math.min(0.22, (destWindowEnd - clampedTargetStart) * 0.45)
    : Math.min(0.05, coreSpan * 0.25);

  const origFrames = take.frames;
  const fps = getEffectiveFps(take);
  const dt = 1 / fps;
  const count = Math.max(2, Math.round(take.duration * fps) + 1);

  const beforeBurstFrame = sampleRawFrame(
    origFrames,
    Math.max(0, burstStart - 0.02)
  );
  const afterBurstFrame = sampleRawFrame(
    origFrames,
    Math.min(take.duration, effectiveEnd + 0.02)
  );

  const boxChangedPermanently =
    Math.hypot(
      afterBurstFrame.box.x - beforeBurstFrame.box.x,
      afterBurstFrame.box.y - beforeBurstFrame.box.y
    ) > 3 ||
    Math.abs(afterBurstFrame.box.width - beforeBurstFrame.box.width) > 3 ||
    Math.abs(afterBurstFrame.box.height - beforeBurstFrame.box.height) > 3;

  const baseSrcBox = beforeBurstFrame.box;

  const newFrames: RecordedFrame[] = [];
  for (let i = 0; i < count; i++) {
    const t = Math.min(take.duration, Number((i * dt).toFixed(4)));

    if (t >= clampedTargetStart && t <= destWindowEnd) {
      const srcT = Math.min(effectiveEnd, burstStart + (t - clampedTargetStart));
      const srcSample = sampleRawFrame(origFrames, srcT);
      const destBg =
        t >= burstStart && t <= effectiveEnd
          ? beforeBurstFrame
          : sampleRawFrame(origFrames, t);

      let composed: RecordedFrame;
      if (!boxChangedPermanently) {
        const dBoxX = srcSample.box.x - baseSrcBox.x;
        const dBoxY = srcSample.box.y - baseSrcBox.y;
        const dBoxW = srcSample.box.width - baseSrcBox.width;
        const dBoxH = srcSample.box.height - baseSrcBox.height;

        const outBox = {
          x: destBg.box.x + dBoxX,
          y: destBg.box.y + dBoxY,
          width: destBg.box.width + dBoxW,
          height: destBg.box.height + dBoxH,
        };

        const boxShiftX = outBox.x - srcSample.box.x;
        const boxShiftY = outBox.y - srcSample.box.y;

        composed = {
          time: t,
          box: outBox,
          pointer: {
            active: srcSample.pointer.active,
            x: srcSample.pointer.x + boxShiftX,
            y: srcSample.pointer.y + boxShiftY,
          },
          glyphs: srcSample.glyphs.map((g) => ({
            ...g,
            x: g.x + boxShiftX,
            y: g.y + boxShiftY,
          })),
          activity: { ...srcSample.activity },
        };
      } else {
        composed = { ...srcSample, time: t };
      }

      // Smooth easeInOutCubic transition entering from previous burst or rest
      const distStart = t - clampedTargetStart;
      if (entryFadeDur > 0.005 && distStart < entryFadeDur) {
        const alpha = easeInOutCubic(distStart / entryFadeDur);
        composed = interpolateFramePair(destBg, composed, t, alpha, false);
      }

      // Smooth easeInOutCubic crossfade bridge into the next animation (or soft settle)
      if (t >= bridgeOutStart && destWindowEnd > bridgeOutStart + 0.005) {
        const u = (t - bridgeOutStart) / (destWindowEnd - bridgeOutStart);
        const alphaOut = 1 - easeInOutCubic(u);
        composed = interpolateFramePair(destBg, composed, t, alphaOut, false);
      }

      newFrames.push(composed);
    } else if (t >= burstStart && t <= effectiveEnd) {
      const ratio = easeInOutCubic(
        (t - burstStart) / Math.max(0.001, effectiveEnd - burstStart)
      );
      newFrames.push(
        interpolateFramePair(beforeBurstFrame, afterBurstFrame, t, ratio, true)
      );
    } else {
      newFrames.push(sampleRawFrame(origFrames, t));
    }
  }

  return {
    ...take,
    fps,
    frames: newFrames,
  };
}

/**
 * Compacts all motion bursts together with soft cubic transitions between them.
 */
export function compactMotionBursts(take: Take, gapSec = 0.18): Take {
  const bursts = detectMotionBursts(take);
  if (bursts.length === 0 || take.frames.length < 2) return take;

  const fps = getEffectiveFps(take);
  const dt = 1 / fps;
  const resultFrames: RecordedFrame[] = [];
  let cursorTime = 0;

  for (let bIdx = 0; bIdx < bursts.length; bIdx++) {
    const b = bursts[bIdx];
    const burstDur = Math.max(0.12, b.tailEndTime - b.startTime);
    const steps = Math.max(2, Math.round(burstDur * fps));

    for (let s = 0; s < steps; s++) {
      const srcT = b.startTime + (s / steps) * burstDur;
      const sampled = sampleRawFrame(take.frames, srcT);
      resultFrames.push({
        ...sampled,
        time: Number(cursorTime.toFixed(4)),
      });
      cursorTime += dt;
    }

    if (bIdx < bursts.length - 1) {
      const endSample = resultFrames[resultFrames.length - 1];
      const nextStartSample = sampleRawFrame(
        take.frames,
        bursts[bIdx + 1].startTime
      );
      const gapSteps = Math.max(2, Math.round(gapSec * fps));
      for (let g = 0; g < gapSteps; g++) {
        const ratio = easeInOutCubic((g + 1) / (gapSteps + 1));
        resultFrames.push(
          interpolateFramePair(
            endSample,
            nextStartSample,
            Number(cursorTime.toFixed(4)),
            ratio,
            true
          )
        );
        cursorTime += dt;
      }
    }
  }

  const newDur = Math.max(0.2, Number(cursorTime.toFixed(3)));
  return {
    ...take,
    fps,
    duration: newDur,
    trimStart: 0,
    trimEnd: newDur,
    frames: resultFrames,
  };
}

/**
 * Extends or shortens a recorded Take's total timeline duration cleanly.
 */
export function resizeTakeDuration(take: Take, targetDuration: number): Take {
  if (take.frames.length < 2) return take;

  const newDur = Number(Math.max(0.5, Math.min(60, targetDuration)).toFixed(2));
  const fps = getEffectiveFps(take);
  const dt = 1 / fps;

  let newFrames: RecordedFrame[];
  if (newDur <= take.duration) {
    newFrames = take.frames
      .filter((f) => f.time < newDur - 0.0005)
      .map((f) => ({ ...f }));
    newFrames.push(sampleRawFrame(take.frames, newDur));
  } else {
    newFrames = take.frames.map((f) => ({ ...f }));
    const last = take.frames[take.frames.length - 1];
    const startT = last.time + dt;
    for (let t = startT; t <= newDur + 0.0001; t += dt) {
      const clampedT = Math.min(newDur, Number(t.toFixed(4)));
      newFrames.push({
        time: clampedT,
        box: { ...last.box },
        pointer: { active: false, x: last.pointer.x, y: last.pointer.y },
        glyphs: last.glyphs.map((g) => ({ ...g })),
        activity: { sizeDelta: 0, moveDelta: 0, pushForce: 0 },
      });
      if (clampedT >= newDur) break;
    }
  }

  const wasAtEnd = Math.abs(take.trimEnd - take.duration) < 0.06;
  const nextTrimEnd = wasAtEnd ? newDur : Math.min(take.trimEnd, newDur);
  const nextTrimStart = Math.min(
    take.trimStart,
    Math.max(0, nextTrimEnd - 0.1)
  );

  return {
    ...take,
    fps,
    duration: newDur,
    trimStart: nextTrimStart,
    trimEnd: nextTrimEnd,
    frames: newFrames,
  };
}

/**
 * Crops the Take strictly to its current [trimStart .. trimEnd] zone.
 */
export function cropTakeToTrim(take: Take): Take {
  if (take.frames.length < 2) return take;
  const start = Math.max(0, take.trimStart);
  const end = Math.max(start + 0.2, Math.min(take.duration, take.trimEnd));
  const newDur = Number((end - start).toFixed(3));
  const fps = getEffectiveFps(take);
  const dt = 1 / fps;
  const count = Math.max(2, Math.round(newDur * fps) + 1);

  const newFrames: RecordedFrame[] = [];
  for (let i = 0; i < count; i++) {
    const localT = Math.min(newDur, Number((i * dt).toFixed(4)));
    const sampled = sampleRawFrame(take.frames, start + localT);
    newFrames.push({ ...sampled, time: localT });
  }

  return {
    ...take,
    fps,
    duration: newDur,
    trimStart: 0,
    trimEnd: newDur,
    frames: newFrames,
  };
}

/**
 * Splices a newly recorded punch-in segment cleanly into [zoneStart .. zoneEnd]
 * of an existing Take, using smooth easeInOutCubic entry/exit transitions.
 */
export function spliceZoneIntoTake(
  take: Take,
  zoneStart: number,
  zoneEnd: number,
  zoneFrames: RecordedFrame[]
): Take {
  if (take.frames.length < 2 || zoneFrames.length < 2) return take;

  const start = Math.max(0, Math.min(take.duration - 0.1, zoneStart));
  const end = Math.max(start + 0.1, Math.min(take.duration, zoneEnd));
  const fps = getEffectiveFps(take);
  const dt = 1 / fps;
  const count = Math.max(2, Math.round(take.duration * fps) + 1);

  const recordedDur = Math.max(
    0.05,
    zoneFrames[zoneFrames.length - 1].time - zoneFrames[0].time
  );
  const actualZoneEnd = Math.min(end, start + recordedDur);
  const entryBlend = Math.min(0.08, (actualZoneEnd - start) * 0.25);
  const exitBlend = Math.min(0.1, (end - start) * 0.28);

  const resultFrames: RecordedFrame[] = [];
  for (let i = 0; i < count; i++) {
    const t = Math.min(take.duration, Number((i * dt).toFixed(4)));
    const baseFrame = sampleRawFrame(take.frames, t);

    if (t >= start && t <= end) {
      const localT = Math.min(recordedDur, t - start);
      let zoneSample = sampleRawFrame(zoneFrames, zoneFrames[0].time + localT);

      // If punch-in stopped before zoneEnd, ease back smoothly to exiting take frame
      if (t > actualZoneEnd && end > actualZoneEnd + 0.005) {
        const settleRatio = easeInOutCubic(
          (t - actualZoneEnd) / (end - actualZoneEnd)
        );
        const endTakeFrame = sampleRawFrame(take.frames, end);
        zoneSample = interpolateFramePair(
          zoneSample,
          endTakeFrame,
          t,
          settleRatio,
          true
        );
      } else {
        const distStart = t - start;
        const distEnd = end - t;
        if (entryBlend > 0.005 && distStart < entryBlend) {
          zoneSample = interpolateFramePair(
            baseFrame,
            zoneSample,
            t,
            easeInOutCubic(distStart / entryBlend),
            false
          );
        } else if (exitBlend > 0.005 && distEnd < exitBlend) {
          zoneSample = interpolateFramePair(
            baseFrame,
            zoneSample,
            t,
            easeInOutCubic(distEnd / exitBlend),
            false
          );
        }
      }

      resultFrames.push({ ...zoneSample, time: t });
    } else {
      resultFrames.push(baseFrame);
    }
  }

  return {
    ...take,
    fps,
    frames: resultFrames,
  };
}

