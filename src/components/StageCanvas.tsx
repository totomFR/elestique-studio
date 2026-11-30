import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  MousePointer2,
  RotateCcw,
  Square,
  Crosshair,
  Hand,
  EyeOff,
} from 'lucide-react';
import {
  BoxRect,
  createZeroHandleOffsets,
  ElasticConfig,
  HandCircleState,
  InteractionMode,
  LetterHandleOffsets,
  PhysicsParams,
  PhysicsState,
  PointerState,
  PullState,
  RecordedFrame,
  Take,
  TimelineMode,
} from '../types/elastic';
import {
  createInitialPhysicsState,
  stepPhysics,
} from '../engine/physics';
import {
  ElasticRenderer,
  HandleId,
  hitTestGlyph,
  hitTestHandle,
  hitTestLetterPoint,
  isPointInBox,
  isPointOnMoveGripOrBorder,
  LetterPointHit,
  MotionPathOverlay,
} from '../engine/renderer';
import { compFit, stageMetrics } from '../engine/aeLink';
import { simplifySamples } from '../engine/keyframeEngine';

export interface LiveStagePose {
  box: BoxRect;
  hand: HandCircleState;
  heldOffsets: LetterHandleOffsets[];
}

export type SketchedKeyframeBatch =
  | {
      kind: 'hand';
      samples: { time: number; x: number; y: number; radius: number; active: boolean }[];
    }
  | {
      kind: 'box';
      samples: { time: number; box: BoxRect }[];
    }
  | {
      kind: 'letters';
      samples: { time: number; handles: Record<number, LetterHandleOffsets> }[];
    };

export interface AutoPoseKeyframePayload {
  kind: 'letters' | 'box' | 'hand';
  time: number;
  box?: BoxRect;
  initialBox?: BoxRect;
  hand?: HandCircleState;
  initialHand?: HandCircleState;
  handles?: Record<number, LetterHandleOffsets>;
  initialHandles?: Record<number, LetterHandleOffsets>;
  snapReturnHandles?: Record<number, LetterHandleOffsets>;
}

interface StageCanvasProps {
  config: ElasticConfig;
  params: PhysicsParams;
  interactionMode: InteractionMode;
  onChangeInteractionMode: (mode: InteractionMode) => void;
  timelineMode: TimelineMode;
  autoKeyframe?: boolean;
  isKeyframeSketching: boolean;
  isScrubbingTimeline: boolean;
  keyframeDuration: number;
  keyframeSeekData?: {
    nonce: number;
    box: BoxRect;
    hand: HandCircleState;
    heldOffsets: LetterHandleOffsets[];
  } | null;
  motionPaths?: MotionPathOverlay;
  livePoseRef: React.MutableRefObject<LiveStagePose>;
  onCommitSketchedKeyframes?: (batch: SketchedKeyframeBatch) => void;
  onAutoCommitPoseKeyframe?: (payload: AutoPoseKeyframePayload) => void;
  isRecording: boolean;
  isPunchInArmed?: boolean;
  punchInRange?: { start: number; end: number } | null;
  onCancelPunchIn?: () => void;
  armedOnPointer: boolean;
  onAutoStartRecording: () => void;
  onStopRecording: () => void;
  onRecordFrame: (frame: RecordedFrame) => void;
  activeTake: Take | null;
  isPlaying: boolean;
  playheadTime: number;
  resetSignal: number;
  resetHeldPointsSignal: number;
  importedBox?: { x?: number; y?: number; width?: number; height?: number; nonce: number } | null;
  /** cadre de la compo AE (dessiné sur la scène, même cadrage que l'export) */
  compFrame?: { width: number; height: number; label: string } | null;
  onToggleShowBox: () => void;
  onResetBox: () => void;
  onExitPlayback: () => void;
}

const DEFAULT_BOX: BoxRect = { x: 0, y: 0, width: 280, height: 172 };

function getHandleCursor(handle: HandleId | null): string {
  switch (handle) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    default:
      return 'default';
  }
}

function sampleFrameAtTime(take: Take, time: number): RecordedFrame | null {
  const frames = take.frames;
  if (frames.length === 0) return null;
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
  const span = f1.time - f0.time;
  if (span <= 0.00001) return f0;
  const t = (time - f0.time) / span;

  return {
    time,
    box: {
      x: f0.box.x + (f1.box.x - f0.box.x) * t,
      y: f0.box.y + (f1.box.y - f0.box.y) * t,
      width: f0.box.width + (f1.box.width - f0.box.width) * t,
      height: f0.box.height + (f1.box.height - f0.box.height) * t,
    },
    pointer: t < 0.5 ? f0.pointer : f1.pointer,
    activity: f0.activity,
    glyphs: f0.glyphs.map((g0, idx) => {
      const g1 = f1.glyphs[idx] ?? g0;
      return {
        x: g0.x + (g1.x - g0.x) * t,
        y: g0.y + (g1.y - g0.y) * t,
        scaleX: g0.scaleX + (g1.scaleX - g0.scaleX) * t,
        scaleY: g0.scaleY + (g1.scaleY - g0.scaleY) * t,
        skewDeg: g0.skewDeg + (g1.skewDeg - g0.skewDeg) * t,
        rotDeg: g0.rotDeg + (g1.rotDeg - g0.rotDeg) * t,
        bendMidX: g0.bendMidX + (g1.bendMidX - g0.bendMidX) * t,
      };
    }),
  };
}

function buildHandlesSnapshot(
  heldOffsets: LetterHandleOffsets[],
  pull?: PullState
): Record<number, LetterHandleOffsets> {
  const map: Record<number, LetterHandleOffsets> = {};
  for (let i = 0; i < heldOffsets.length; i++) {
    const h = { ...heldOffsets[i] };
    if (pull?.active && pull.letterIndex === i) {
      const dx = pull.currentX - pull.startX;
      const dy = pull.currentY - pull.startY;
      if (pull.anchor === 'top') {
        h.topDx += dx;
        h.topDy += dy;
      } else if (pull.anchor === 'center') {
        h.centerDx += dx;
        h.centerDy += dy;
      } else {
        h.bottomDx += dx;
        h.bottomDy += dy;
      }
    }
    const nonZero =
      Math.abs(h.topDx) > 0.5 ||
      Math.abs(h.topDy) > 0.5 ||
      Math.abs(h.centerDx) > 0.5 ||
      Math.abs(h.centerDy) > 0.5 ||
      Math.abs(h.bottomDx) > 0.5 ||
      Math.abs(h.bottomDy) > 0.5;
    if (nonZero) {
      map[i] = h;
    }
  }
  return map;
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  config,
  params,
  interactionMode,
  onChangeInteractionMode,
  timelineMode,
  autoKeyframe = true,
  isKeyframeSketching,
  isScrubbingTimeline,
  keyframeDuration,
  keyframeSeekData,
  motionPaths,
  livePoseRef,
  onCommitSketchedKeyframes,
  onAutoCommitPoseKeyframe,
  isRecording,
  isPunchInArmed,
  punchInRange,
  onCancelPunchIn,
  armedOnPointer,
  onAutoStartRecording,
  onStopRecording,
  onRecordFrame,
  activeTake,
  isPlaying,
  playheadTime,
  resetSignal,
  resetHeldPointsSignal,
  importedBox,
  compFrame,
  onToggleShowBox,
  onResetBox,
  onExitPlayback,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ElasticRenderer>(new ElasticRenderer());
  const compFrameRef = useRef(compFrame ?? null);
  compFrameRef.current = compFrame ?? null;

  const targetBoxRef = useRef<BoxRect>({ ...DEFAULT_BOX });
  const physicsRef = useRef<PhysicsState>(
    createInitialPhysicsState(DEFAULT_BOX, Math.max(1, config.text.length))
  );
  const pointerRef = useRef<PointerState>({
    active: false,
    pressing: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  });

  const handCircleRef = useRef<HandCircleState>({
    active: false,
    x: 0,
    y: 0,
    radius: params.pushRadius,
    vx: 0,
    vy: 0,
  });

  const pullRef = useRef<PullState>({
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
  });

  const dragActionRef = useRef<
    | { type: 'none' }
    | { type: 'hand'; startPx: number; startPy: number }
    | { type: 'move'; startPx: number; startPy: number; origBox: BoxRect }
    | {
        type: 'resize';
        handle: HandleId;
        startPx: number;
        startPy: number;
        origBox: BoxRect;
      }
  >({ type: 'none' });

  const sketchSessionRef = useRef<{
    active: boolean;
    kind: 'hand' | 'box' | 'letters';
    baseTime: number;
    startPerf: number;
    handSamples: { time: number; x: number; y: number; radius: number; active: boolean }[];
    boxSamples: { time: number; box: BoxRect }[];
    letterSamples: { time: number; handles: Record<number, LetterHandleOffsets> }[];
  } | null>(null);

  const preDragSnapshotRef = useRef<{
    box: BoxRect;
    hand: HandCircleState;
    heldOffsets: LetterHandleOffsets[];
  } | null>(null);

  const [hoveredHandle, setHoveredHandle] = useState<HandleId | null>(null);
  const [hoveredLetterPoint, setHoveredLetterPoint] =
    useState<LetterPointHit | null>(null);
  const [hoveredLetterIdx, setHoveredLetterIdx] = useState<number | null>(null);
  const [handActiveUi, setHandActiveUi] = useState(false);
  const [cursorStyle, setCursorStyle] = useState<string>('default');
  const [liveDims, setLiveDims] = useState<{ w: number; h: number }>({
    w: DEFAULT_BOX.width,
    h: DEFAULT_BOX.height,
  });

  // Sync hand circle radius with slider
  useEffect(() => {
    handCircleRef.current.radius = params.pushRadius;
  }, [params.pushRadius]);

  // Activate hand circle immediately when switching to 'hand' mode
  useEffect(() => {
    if (interactionMode === 'hand') {
      handCircleRef.current.active = true;
      setHandActiveUi(true);
    }
  }, [interactionMode]);

  // Latest props in refs for 60fps loop
  const propsRef = useRef({
    config,
    params,
    interactionMode,
    timelineMode,
    autoKeyframe,
    isKeyframeSketching,
    isScrubbingTimeline,
    keyframeDuration,
    motionPaths,
    isRecording,
    isPunchInArmed,
    activeTake,
    isPlaying,
    playheadTime,
    onRecordFrame,
    onCommitSketchedKeyframes,
    onAutoCommitPoseKeyframe,
    hoveredLetterPoint,
    hoveredLetterIdx,
  });
  propsRef.current = {
    config,
    params,
    interactionMode,
    timelineMode,
    autoKeyframe,
    isKeyframeSketching,
    isScrubbingTimeline,
    keyframeDuration,
    motionPaths,
    isRecording,
    isPunchInArmed,
    activeTake,
    isPlaying,
    playheadTime,
    onRecordFrame,
    onCommitSketchedKeyframes,
    onAutoCommitPoseKeyframe,
    hoveredLetterPoint,
    hoveredLetterIdx,
  };

  const recordStartPerfRef = useRef<number | null>(null);
  useEffect(() => {
    if (isRecording) {
      recordStartPerfRef.current = performance.now();
    } else {
      recordStartPerfRef.current = null;
    }
  }, [isRecording]);

  // Clear glyph sprite cache when fonts finish loading or text/colors change
  useEffect(() => {
    rendererRef.current.clearCache();
  }, [config.fontId, config.textColor, config.text]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(() => {
        rendererRef.current.clearCache();
      });
    }
  }, []);

  // Reset box to center default
  useEffect(() => {
    if (resetSignal === 0) return;
    targetBoxRef.current = { ...DEFAULT_BOX };
    handCircleRef.current = {
      active: interactionMode === 'hand',
      x: 0,
      y: 0,
      radius: params.pushRadius,
      vx: 0,
      vy: 0,
    };
    setHandActiveUi(interactionMode === 'hand');
    physicsRef.current = createInitialPhysicsState(
      DEFAULT_BOX,
      Math.max(1, config.text.length)
    );
    setLiveDims({ w: DEFAULT_BOX.width, h: DEFAULT_BOX.height });
  }, [resetSignal, config.text.length, interactionMode, params.pushRadius]);

  // Reset sculpted Top/Center/Bottom held letter points
  useEffect(() => {
    if (resetHeldPointsSignal === 0) return;
    physicsRef.current.heldOffsets = physicsRef.current.heldOffsets.map(() =>
      createZeroHandleOffsets()
    );
  }, [resetHeldPointsSignal]);

  // Apply seek snapshot when user scrubs or jumps to a keyframe in Keyframe Mode
  useEffect(() => {
    if (!keyframeSeekData) return;
    targetBoxRef.current = { ...keyframeSeekData.box };
    handCircleRef.current = { ...keyframeSeekData.hand };
    setHandActiveUi(keyframeSeekData.hand.active);
    physicsRef.current.heldOffsets = keyframeSeekData.heldOffsets.map((h) => ({
      ...h,
    }));
  }, [keyframeSeekData]);

  // Apply box dimensions from AE/Illustrator import
  useEffect(() => {
    if (!importedBox) return;
    const nextBox: BoxRect = {
      x: importedBox.x ?? 0,
      y: importedBox.y ?? 0,
      width: importedBox.width ?? targetBoxRef.current.width,
      height: importedBox.height ?? targetBoxRef.current.height,
    };
    targetBoxRef.current = nextBox;
    physicsRef.current = createInitialPhysicsState(
      nextBox,
      Math.max(1, config.text.length)
    );
    setLiveDims({ w: Math.round(nextBox.width), h: Math.round(nextBox.height) });
  }, [importedBox, config.text.length]);

  // Keep canvas sized crisply via ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  const finalizeSketchSession = (snappedReset = false) => {
    const sess = sketchSessionRef.current;
    if (!sess || !sess.active) return;
    sketchSessionRef.current = null;
    const emit = propsRef.current.onCommitSketchedKeyframes;
    if (!emit) return;

    if (sess.kind === 'hand' && sess.handSamples.length >= 2) {
      emit({
        kind: 'hand',
        samples: simplifySamples(sess.handSamples, 0.08),
      });
    } else if (sess.kind === 'box' && sess.boxSamples.length >= 2) {
      emit({
        kind: 'box',
        samples: simplifySamples(sess.boxSamples, 0.08),
      });
    } else if (sess.kind === 'letters' && sess.letterSamples.length >= 1) {
      const list = [...sess.letterSamples];
      if (snappedReset) {
        const lastT = list[list.length - 1].time;
        list.push({
          time: Math.min(propsRef.current.keyframeDuration, lastT + 0.06),
          handles: buildHandlesSnapshot(physicsRef.current.heldOffsets),
        });
      }
      if (list.length >= 2) {
        emit({
          kind: 'letters',
          samples: simplifySamples(list, 0.08),
        });
      }
    }
  };

  // Main 60fps Animation + Recording Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let frameCounter = 0;

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      frameCounter++;

      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const stageW = canvas.width / dpr;
          const stageH = canvas.height / dpr;

          const {
            config: curConfig,
            params: curParams,
            interactionMode: curMode,
            timelineMode: curTimelineMode,
            autoKeyframe: curAutoKf,
            isScrubbingTimeline: curScrubbing,
            keyframeDuration: curKfDur,
            motionPaths: curMotionPaths,
            isRecording: curRec,
            isPunchInArmed: curPunchArmed,
            activeTake: curTake,
            isPlaying: curPlay,
            playheadTime: curPlayhead,
            onRecordFrame: emitRecordFrame,
            onAutoCommitPoseKeyframe: emitAutoPose,
            hoveredLetterPoint: curHoveredPt,
            hoveredLetterIdx: curHoveredLetter,
          } = propsRef.current;

          const viewingRecorded =
            curTimelineMode === 'live'
              ? !curRec && !curPunchArmed && curTake !== null
              : (curPlay || curScrubbing) && curTake !== null;

          let playbackSample: RecordedFrame | null = null;

          if (viewingRecorded && curTake) {
            playbackSample = sampleFrameAtTime(curTake, curPlayhead);
            if (playbackSample && frameCounter % 3 === 0) {
              setLiveDims({
                w: Math.round(playbackSample.box.width),
                h: Math.round(playbackSample.box.height),
              });
            }
          } else {
            // Live interactive physics
            const box = targetBoxRef.current;
            const { layouts } = rendererRef.current.computeLayouts(
              curConfig,
              box
            );

            const draggingBoxOrHandle =
              dragActionRef.current.type === 'move' ||
              dragActionRef.current.type === 'resize';
            const allowPointerPush =
              !draggingBoxOrHandle &&
              !pullRef.current.active &&
              !handCircleRef.current.active &&
              curMode === 'auto' &&
              isPointInBox(pointerRef.current.x, pointerRef.current.y, box) &&
              curHoveredPt === null;

            const preStepPull = pullRef.current.active
              ? { ...pullRef.current }
              : null;
            const preStepHeld = physicsRef.current.heldOffsets.map((h) => ({
              ...h,
            }));

            const activity = stepPhysics(
              physicsRef.current,
              box,
              pointerRef.current,
              handCircleRef.current,
              pullRef.current,
              curParams,
              layouts,
              allowPointerPush,
              dt
            );

            if (activity.justSnapped) {
              if (sketchSessionRef.current?.active) {
                const sess = sketchSessionRef.current;
                const snapT = Math.min(
                  curKfDur,
                  Number(
                    (sess.baseTime + (now - sess.startPerf) / 1000).toFixed(3)
                  )
                );
                if (preStepPull) {
                  sess.letterSamples.push({
                    time: snapT,
                    handles: buildHandlesSnapshot(preStepHeld, preStepPull),
                  });
                }
                finalizeSketchSession(true);
              } else if (
                curTimelineMode === 'keyframes' &&
                curAutoKf &&
                preStepPull &&
                emitAutoPose
              ) {
                const peakHandles = buildHandlesSnapshot(
                  preStepHeld,
                  preStepPull
                );
                const restHandles = buildHandlesSnapshot(preStepHeld);
                emitAutoPose({
                  kind: 'letters',
                  time: curPlayhead,
                  handles: peakHandles,
                  initialHandles: restHandles,
                  snapReturnHandles: restHandles,
                });
              }
            }

            // Record live motion-sketching keyframes if sketching session is active
            if (sketchSessionRef.current?.active) {
              const sess = sketchSessionRef.current;
              const tRaw = sess.baseTime + (now - sess.startPerf) / 1000;
              const t = Math.min(curKfDur, Number(tRaw.toFixed(3)));
              if (sess.kind === 'hand') {
                sess.handSamples.push({
                  time: t,
                  x: handCircleRef.current.x,
                  y: handCircleRef.current.y,
                  radius: handCircleRef.current.radius,
                  active: handCircleRef.current.active,
                });
              } else if (sess.kind === 'box') {
                sess.boxSamples.push({
                  time: t,
                  box: { ...targetBoxRef.current },
                });
              } else if (sess.kind === 'letters' && pullRef.current.active) {
                sess.letterSamples.push({
                  time: t,
                  handles: buildHandlesSnapshot(
                    physicsRef.current.heldOffsets,
                    pullRef.current
                  ),
                });
              }
            }

            // Keep livePoseRef fresh for "+ Image clé" captures
            livePoseRef.current = {
              box: { ...targetBoxRef.current },
              hand: { ...handCircleRef.current },
              heldOffsets: physicsRef.current.heldOffsets.map((h) => ({ ...h })),
            };

            // Decay pointer and hand velocities smoothly
            pointerRef.current.vx *= Math.exp(-16 * dt);
            pointerRef.current.vy *= Math.exp(-16 * dt);
            handCircleRef.current.vx *= Math.exp(-16 * dt);
            handCircleRef.current.vy *= Math.exp(-16 * dt);

            if (frameCounter % 3 === 0) {
              setLiveDims({
                w: Math.round(box.width),
                h: Math.round(box.height),
              });
            }

            if (curRec && recordStartPerfRef.current !== null) {
              const tSec = (now - recordStartPerfRef.current) / 1000;
              const glyphs = layouts.map((layout, idx) => {
                const l = physicsRef.current.letters[idx];
                const skewRad = Math.atan2(
                  l ? l.bendTopX : 0,
                  Math.max(20, layout.baseHeight * 0.35)
                );
                return {
                  x: box.x + layout.baseCenterX + (l ? l.offsetX : 0),
                  y: box.y + layout.baseCenterY + (l ? l.offsetY : 0),
                  scaleX: l ? l.scaleX : 1,
                  scaleY: l ? l.scaleY : 1,
                  skewDeg: (skewRad * 180) / Math.PI,
                  rotDeg: ((l ? l.rot : 0) * 180) / Math.PI,
                  bendMidX: l ? l.bendMidX : 0,
                };
              });

              emitRecordFrame({
                time: tSec,
                box: { ...box },
                pointer: {
                  active: handCircleRef.current.active || pointerRef.current.active,
                  x: handCircleRef.current.active
                    ? handCircleRef.current.x
                    : pointerRef.current.x,
                  y: handCircleRef.current.active
                    ? handCircleRef.current.y
                    : pointerRef.current.y,
                },
                glyphs,
                activity,
              });
            }
          }

          ctx.save();
          ctx.scale(dpr, dpr);
          stageMetrics.w = stageW;
          stageMetrics.h = stageH;

          const isSelectedOrHover =
            !curPlay &&
            !viewingRecorded &&
            (curConfig.showBox ||
              curMode === 'frame' ||
              dragActionRef.current.type === 'move' ||
              dragActionRef.current.type === 'resize' ||
              pointerRef.current.active);

          const activeHandleId =
            dragActionRef.current.type === 'resize'
              ? dragActionRef.current.handle
              : hoveredHandle;

          const activeLetterPoint: LetterPointHit | null = pullRef.current.active
            ? {
                letterIndex: pullRef.current.letterIndex,
                anchor: pullRef.current.anchor,
              }
            : null;

          rendererRef.current.renderFrame(
            ctx,
            stageW,
            stageH,
            curConfig,
            physicsRef.current,
            playbackSample,
            pointerRef.current,
            {
              showHandles: !curPlay && !viewingRecorded,
              isHoveredOrActive: isSelectedOrHover,
              activeHandle: activeHandleId,
              showPushRing:
                !viewingRecorded &&
                !pullRef.current.active &&
                !handCircleRef.current.active &&
                curMode === 'auto' &&
                pointerRef.current.active &&
                !activeHandleId &&
                dragActionRef.current.type === 'none' &&
                isPointInBox(
                  pointerRef.current.x,
                  pointerRef.current.y,
                  targetBoxRef.current
                ),
              pushRadius: curParams.pushRadius,
              pull: pullRef.current,
              snapDistance: curParams.snapDistance,
              showLetterPoints: curMode === 'points',
              focusedLetterIndex:
                curMode === 'auto' ? curHoveredLetter : null,
              hoveredLetterPoint: curHoveredPt,
              activeLetterPoint,
              handCircle: handCircleRef.current,
              showHandCircle: curMode === 'hand' || handCircleRef.current.active,
              motionPaths:
                curTimelineMode === 'keyframes' ? curMotionPaths : undefined,
            }
          );

          // Cadre de la compo AE : ce qui est dedans arrive au même endroit dans AE
          const cf = compFrameRef.current;
          if (cf) {
            const fit = compFit(stageW, stageH, cf.width, cf.height);
            const fx = (stageW - fit.w) / 2;
            const fy = (stageH - fit.h) / 2;
            ctx.save();
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
            ctx.lineWidth = 1;
            ctx.setLineDash([6, 5]);
            ctx.strokeRect(Math.round(fx) + 0.5, Math.round(fy) + 0.5, Math.round(fit.w), Math.round(fit.h));
            ctx.setLineDash([]);
            ctx.font = '500 10px "IBM Plex Mono", monospace';
            ctx.fillStyle = 'rgba(16, 185, 129, 0.8)';
            ctx.textBaseline = 'bottom';
            ctx.fillText(cf.label, Math.round(fx) + 2, Math.round(fy) - 4);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [hoveredHandle, livePoseRef]);

  const toStageCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left - rect.width / 2,
      y: clientY - rect.top - rect.height / 2,
    };
  };

  const beginSketchIfArmed = (kind: 'hand' | 'box' | 'letters') => {
    if (timelineMode !== 'keyframes' || !isKeyframeSketching) return;
    const t0 = Math.min(keyframeDuration, Number(playheadTime.toFixed(3)));
    sketchSessionRef.current = {
      active: true,
      kind,
      baseTime: t0,
      startPerf: performance.now(),
      handSamples:
        kind === 'hand'
          ? [
              {
                time: t0,
                x: handCircleRef.current.x,
                y: handCircleRef.current.y,
                radius: handCircleRef.current.radius,
                active: handCircleRef.current.active,
              },
            ]
          : [],
      boxSamples:
        kind === 'box'
          ? [{ time: t0, box: { ...targetBoxRef.current } }]
          : [],
      letterSamples:
        kind === 'letters'
          ? [
              {
                time: t0,
                handles: buildHandlesSnapshot(
                  physicsRef.current.heldOffsets,
                  pullRef.current
                ),
              },
            ]
          : [],
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (timelineMode === 'live' && !isRecording && !isPunchInArmed && activeTake) {
      return;
    }
    if (timelineMode === 'keyframes' && isPlaying) {
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = toStageCoords(e.clientX, e.clientY);
    pointerRef.current.active = true;
    pointerRef.current.pressing = true;
    pointerRef.current.x = x;
    pointerRef.current.y = y;

    preDragSnapshotRef.current = {
      box: { ...targetBoxRef.current },
      hand: { ...handCircleRef.current },
      heldOffsets: physicsRef.current.heldOffsets.map((h) => ({ ...h })),
    };

    if (timelineMode === 'live' && (armedOnPointer || isPunchInArmed) && !isRecording) {
      onAutoStartRecording();
    }

    const box = targetBoxRef.current;
    const { layouts } = rendererRef.current.computeLayouts(config, box);

    // 1. Hand Circle Mode or dragging Hand Circle center grip
    const distToHandCenter = Math.hypot(
      x - handCircleRef.current.x,
      y - handCircleRef.current.y
    );
    if (
      interactionMode === 'hand' ||
      (handCircleRef.current.active && distToHandCenter <= 18)
    ) {
      handCircleRef.current.active = true;
      handCircleRef.current.x = x;
      handCircleRef.current.y = y;
      handCircleRef.current.radius = params.pushRadius;
      setHandActiveUi(true);
      dragActionRef.current = { type: 'hand', startPx: x, startPy: y };
      beginSketchIfArmed('hand');
      setCursorStyle('grabbing');
      return;
    }

    // 2. Box Resize Handles (always available in auto / frame / points)
    const handle = hitTestHandle(x, y, box, 12);
    if (handle && interactionMode !== 'points') {
      dragActionRef.current = {
        type: 'resize',
        handle,
        startPx: x,
        startPy: y,
        origBox: { ...box },
      };
      beginSketchIfArmed('box');
      setCursorStyle(getHandleCursor(handle));
      return;
    }

    // 3. Frame Mode -> move box
    if (interactionMode === 'frame') {
      if (isPointInBox(x, y, box) || isPointOnMoveGripOrBorder(x, y, box)) {
        dragActionRef.current = {
          type: 'move',
          startPx: x,
          startPy: y,
          origBox: { ...box },
        };
        beginSketchIfArmed('box');
        setCursorStyle('grabbing');
        return;
      }
    }

    // 4. Top / Center / Bottom Letter Control Points (prioritized before box border in Auto/Points)
    const pointHit = hitTestLetterPoint(x, y, box, layouts, physicsRef.current, 15);
    if (pointHit) {
      const layout = layouts[pointHit.letterIndex];
      pullRef.current = {
        active: true,
        snapped: false,
        letterIndex: pointHit.letterIndex,
        anchor: pointHit.anchor,
        startX: x,
        startY: y,
        currentX: x,
        currentY: y,
        anchorWorldX: box.x + layout.baseCenterX,
        anchorWorldY: box.y + layout.baseCenterY,
      };
      beginSketchIfArmed('letters');
      setCursorStyle('grabbing');
      return;
    }

    // 5. Move Grip / Box Border in Auto Mode
    if (interactionMode === 'auto' && isPointOnMoveGripOrBorder(x, y, box)) {
      dragActionRef.current = {
        type: 'move',
        startPx: x,
        startPy: y,
        origBox: { ...box },
      };
      beginSketchIfArmed('box');
      setCursorStyle('grabbing');
      return;
    }

    // 6. Fallback: clicking directly on a glyph body pulls its center point
    if (interactionMode === 'auto' || interactionMode === 'points') {
      const glyphIdx = hitTestGlyph(x, y, box, layouts, physicsRef.current);
      if (glyphIdx !== null) {
        const layout = layouts[glyphIdx];
        pullRef.current = {
          active: true,
          snapped: false,
          letterIndex: glyphIdx,
          anchor: 'center',
          startX: x,
          startY: y,
          currentX: x,
          currentY: y,
          anchorWorldX: box.x + layout.baseCenterX,
          anchorWorldY: box.y + layout.baseCenterY,
        };
        beginSketchIfArmed('letters');
        setCursorStyle('grabbing');
        return;
      }
    }

    // 7. Clicking open background inside box moves the box
    if (isPointInBox(x, y, box)) {
      dragActionRef.current = {
        type: 'move',
        startPx: x,
        startPy: y,
        origBox: { ...box },
      };
      beginSketchIfArmed('box');
      setCursorStyle('grabbing');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = toStageCoords(e.clientX, e.clientY);
    const prevX = pointerRef.current.x;
    const prevY = pointerRef.current.y;

    pointerRef.current.active = true;
    pointerRef.current.vx = (x - prevX) * 60;
    pointerRef.current.vy = (y - prevY) * 60;
    pointerRef.current.x = x;
    pointerRef.current.y = y;

    if (dragActionRef.current.type === 'hand') {
      handCircleRef.current.vx = (x - handCircleRef.current.x) * 60;
      handCircleRef.current.vy = (y - handCircleRef.current.y) * 60;
      handCircleRef.current.x = x;
      handCircleRef.current.y = y;
      setCursorStyle('grabbing');
      return;
    }

    if (pullRef.current.active) {
      pullRef.current.currentX = x;
      pullRef.current.currentY = y;
      setCursorStyle('grabbing');
      return;
    }

    const drag = dragActionRef.current;

    if (drag.type === 'move') {
      const dx = x - drag.startPx;
      const dy = y - drag.startPy;
      targetBoxRef.current = {
        ...drag.origBox,
        x: drag.origBox.x + dx,
        y: drag.origBox.y + dy,
      };
      return;
    }

    if (drag.type === 'resize') {
      const dx = x - drag.startPx;
      const dy = y - drag.startPy;
      const orig = drag.origBox;
      const minW = 64;
      const minH = 44;

      let left = orig.x - orig.width / 2;
      let right = orig.x + orig.width / 2;
      let top = orig.y - orig.height / 2;
      let bottom = orig.y + orig.height / 2;

      const h = drag.handle;
      if (h.includes('w')) left = Math.min(right - minW, left + dx);
      if (h.includes('e')) right = Math.max(left + minW, right + dx);
      if (h.includes('n')) top = Math.min(bottom - minH, top + dy);
      if (h.includes('s')) bottom = Math.max(top + minH, bottom + dy);

      targetBoxRef.current = {
        x: (left + right) / 2,
        y: (top + bottom) / 2,
        width: right - left,
        height: bottom - top,
      };
      return;
    }

    // Hover feedback
    if (interactionMode === 'hand') {
      setHoveredHandle(null);
      setHoveredLetterPoint(null);
      setHoveredLetterIdx(null);
      setCursorStyle('crosshair');
      return;
    }

    const box = targetBoxRef.current;
    const { layouts } = rendererRef.current.computeLayouts(config, box);
    const ptHit = hitTestLetterPoint(x, y, box, layouts, physicsRef.current, 13);
    setHoveredLetterPoint(ptHit);

    const gHit = hitTestGlyph(x, y, box, layouts, physicsRef.current);
    setHoveredLetterIdx(gHit);

    const handle =
      interactionMode !== 'points' ? hitTestHandle(x, y, box, 12) : null;
    setHoveredHandle(handle);

    if (handCircleRef.current.active && Math.hypot(x - handCircleRef.current.x, y - handCircleRef.current.y) <= 18) {
      setCursorStyle('grab');
    } else if (handle) {
      setCursorStyle(getHandleCursor(handle));
    } else if (ptHit) {
      setCursorStyle(ptHit.anchor === 'center' ? 'grab' : 'ns-resize');
    } else if (interactionMode !== 'points' && isPointOnMoveGripOrBorder(x, y, box)) {
      setCursorStyle('move');
    } else if (gHit !== null) {
      setCursorStyle('grab');
    } else if (isPointInBox(x, y, box)) {
      setCursorStyle(interactionMode === 'frame' ? 'move' : 'default');
    } else {
      setCursorStyle('default');
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const preReleaseHeld = physicsRef.current.heldOffsets.map((h) => ({ ...h }));
    const preSnap = preDragSnapshotRef.current;
    preDragSnapshotRef.current = null;

    // Commit sculpted Top / Center / Bottom offset when releaseSnap === false,
    // or trigger elastic wave snap-back when releaseSnap === true!
    if (pullRef.current.active && !pullRef.current.snapped) {
      const idx = pullRef.current.letterIndex;
      const anchor = pullRef.current.anchor;
      const dx = pullRef.current.currentX - pullRef.current.startX;
      const dy = pullRef.current.currentY - pullRef.current.startY;
      const dist = Math.hypot(dx, dy);

      if (!params.releaseSnap) {
        const currentHeld =
          physicsRef.current.heldOffsets[idx] ?? createZeroHandleOffsets();
        const updated = { ...currentHeld };
        if (anchor === 'top') {
          updated.topDx += dx;
          updated.topDy += dy;
        } else if (anchor === 'center') {
          updated.centerDx += dx;
          updated.centerDy += dy;
        } else {
          updated.bottomDx += dx;
          updated.bottomDy += dy;
        }
        physicsRef.current.heldOffsets[idx] = updated;
      } else {
        // Release snap-back wave impulse!
        if (params.affectOthers && params.waveStyle === 'wave' && dist > 6) {
          physicsRef.current.waveSourceIdx = idx;
          physicsRef.current.waveEnergy = Math.max(
            physicsRef.current.waveEnergy,
            Math.min(1.4, dist / 65)
          );
        }
      }

      if (timelineMode === 'keyframes' && dist > 2) {
        const stretchedHandles = params.releaseSnap
          ? buildHandlesSnapshot(preReleaseHeld, pullRef.current)
          : buildHandlesSnapshot(physicsRef.current.heldOffsets);
        const initialHandles = preSnap
          ? buildHandlesSnapshot(preSnap.heldOffsets)
          : buildHandlesSnapshot(preReleaseHeld);

        if (isKeyframeSketching && sketchSessionRef.current?.active) {
          const sess = sketchSessionRef.current;
          const endT = Math.min(
            keyframeDuration,
            Number(
              (sess.baseTime + (performance.now() - sess.startPerf) / 1000).toFixed(
                3
              )
            )
          );
          sess.letterSamples.push({ time: endT, handles: stretchedHandles });
        } else if (autoKeyframe && onAutoCommitPoseKeyframe) {
          onAutoCommitPoseKeyframe({
            kind: 'letters',
            time: playheadTime,
            handles: stretchedHandles,
            initialHandles,
            snapReturnHandles: params.releaseSnap ? initialHandles : undefined,
          });
        }
      }
    }

    // Auto-keyframe Box or Hand Circle release in Keyframe mode
    const dragType = dragActionRef.current.type;
    if (timelineMode === 'keyframes') {
      if (isKeyframeSketching && sketchSessionRef.current?.active) {
        const sess = sketchSessionRef.current;
        const endT = Math.min(
          keyframeDuration,
          Number(
            (sess.baseTime + (performance.now() - sess.startPerf) / 1000).toFixed(
              3
            )
          )
        );
        if (sess.kind === 'hand') {
          sess.handSamples.push({
            time: endT,
            x: handCircleRef.current.x,
            y: handCircleRef.current.y,
            radius: handCircleRef.current.radius,
            active: handCircleRef.current.active,
          });
        } else if (sess.kind === 'box') {
          sess.boxSamples.push({
            time: endT,
            box: { ...targetBoxRef.current },
          });
        }
      } else if (autoKeyframe && onAutoCommitPoseKeyframe) {
        if ((dragType === 'move' || dragType === 'resize') && preSnap) {
          const curB = targetBoxRef.current;
          const changed =
            Math.hypot(curB.x - preSnap.box.x, curB.y - preSnap.box.y) > 1.5 ||
            Math.abs(curB.width - preSnap.box.width) > 1.5 ||
            Math.abs(curB.height - preSnap.box.height) > 1.5;
          if (changed) {
            onAutoCommitPoseKeyframe({
              kind: 'box',
              time: playheadTime,
              box: { ...curB },
              initialBox: { ...preSnap.box },
            });
          }
        } else if (dragType === 'hand' && preSnap) {
          const curH = handCircleRef.current;
          const changed =
            Math.hypot(curH.x - preSnap.hand.x, curH.y - preSnap.hand.y) > 1.5 ||
            curH.active !== preSnap.hand.active;
          if (changed) {
            onAutoCommitPoseKeyframe({
              kind: 'hand',
              time: playheadTime,
              hand: { ...curH },
              initialHand: { ...preSnap.hand },
            });
          }
        }
      }
    }

    finalizeSketchSession(params.releaseSnap);

    pointerRef.current.pressing = false;
    pullRef.current.active = false;
    pullRef.current.snapped = false;
    dragActionRef.current = { type: 'none' };
    setCursorStyle(interactionMode === 'hand' ? 'crosshair' : 'default');
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    pointerRef.current.pressing = false;
    setHoveredHandle(null);
    setHoveredLetterPoint(null);
    setHoveredLetterIdx(null);
  };

  const isViewingPlayback =
    timelineMode === 'live'
      ? !isRecording && !isPunchInArmed && activeTake !== null
      : isPlaying && activeTake !== null;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-[380px] relative bg-[#0D0F12]">
      {/* Stage Top Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2 border-b border-[#232832] bg-[#111419] shrink-0">
        <div className="flex items-center gap-1 p-1 bg-[#0D0F12] rounded-lg border border-[#232832]">
          <button
            type="button"
            onClick={() => onChangeInteractionMode('auto')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              interactionMode === 'auto'
                ? 'bg-[#232832] text-[#F4F6F8]'
                : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            Auto
          </button>
          <button
            type="button"
            onClick={() => onChangeInteractionMode('points')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              interactionMode === 'points'
                ? 'bg-[#232832] text-[#F4F6F8]'
                : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Points H/C/B
          </button>
          <button
            type="button"
            onClick={() => onChangeInteractionMode('hand')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              interactionMode === 'hand'
                ? 'bg-[#0EA5E9]/20 text-[#38BDF8]'
                : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            Cercle Main
          </button>
          <button
            type="button"
            onClick={() => onChangeInteractionMode('frame')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              interactionMode === 'frame'
                ? 'bg-[#232832] text-[#F4F6F8]'
                : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Cadre
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {handActiveUi && (
            <button
              type="button"
              onClick={() => {
                handCircleRef.current.active = false;
                setHandActiveUi(false);
                if (interactionMode === 'hand') {
                  onChangeInteractionMode('auto');
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-[#0EA5E9]/15 border border-[#0EA5E9]/50 text-[#38BDF8] hover:bg-[#0EA5E9]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Masquer cercle
            </button>
          )}
          <span className="font-mono tabular-nums text-[#9AA4B2] whitespace-nowrap">
            {liveDims.w} × {liveDims.h} px
          </span>
          <button
            type="button"
            onClick={onToggleShowBox}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              config.showBox
                ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#38BDF8]'
                : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            {config.showBox ? 'Cadre actif' : 'Sans cadre'}
          </button>
          <button
            type="button"
            onClick={onResetBox}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-[#9AA4B2] hover:text-[#F4F6F8] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Recentrer
          </button>
        </div>
      </div>

      {/* Main Canvas Stage */}
      <div
        ref={containerRef}
        className={`relative flex-1 overflow-hidden ${
          config.artboardBg === 'transparent' ? 'checkerboard-bg' : ''
        }`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          style={{ cursor: isViewingPlayback ? 'default' : cursorStyle }}
          className="w-full h-full block touch-none select-none"
        />

        {/* Recording Active Overlay Indicator */}
        {isRecording && (
          <div className="absolute top-3 left-3 flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#0D0F12]/90 border border-[#EF4444]/50 text-xs font-medium text-white shadow-sm">
            <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
            <span>
              {punchInRange
                ? `Enregistrement zone (${punchInRange.start.toFixed(1)}s → ${punchInRange.end.toFixed(1)}s)`
                : 'Enregistrement en direct'}
            </span>
            <button
              type="button"
              onClick={onStopRecording}
              className="ml-1 px-2 py-0.5 text-[11px] font-semibold bg-[#EF4444] hover:bg-[#DC2626] rounded text-white cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {/* Punch-in Zone Armed Prompt */}
        {!isRecording && isPunchInArmed && punchInRange && (
          <div className="absolute top-3 left-3 flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#0D0F12]/90 border border-[#F59E0B]/60 text-xs font-medium text-[#FCD34D] shadow-sm">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse" />
            <span>
              Zone armée ({punchInRange.start.toFixed(1)}s → {punchInRange.end.toFixed(1)}s) · Touchez le canevas pour enregistrer
            </span>
            {onCancelPunchIn && (
              <button
                type="button"
                onClick={onCancelPunchIn}
                className="ml-1 px-2 py-0.5 text-[11px] font-medium bg-[#1F242D] hover:bg-[#272D38] border border-[#2E3543] rounded text-[#D1D5DB] cursor-pointer"
              >
                Annuler
              </button>
            )}
          </div>
        )}

        {/* Keyframe Live-Sketching Active Indicator */}
        {timelineMode === 'keyframes' && isKeyframeSketching && !isPlaying && (
          <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#0D0F12]/90 border border-[#0EA5E9]/50 text-xs font-medium text-[#38BDF8]">
            <span className="w-2 h-2 rounded-full bg-[#38BDF8] animate-pulse" />
            <span>Dessin direct → crée des images clés automatiquement</span>
          </div>
        )}

        {/* Playback Mode Notice */}
        {isViewingPlayback && activeTake && (
          <div className="absolute top-3 left-3 flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#0D0F12]/90 border border-[#232832] text-xs text-[#D1D5DB]">
            <span>
              Lecture : <strong className="text-white">{activeTake.name}</strong>
            </span>
            <button
              type="button"
              onClick={onExitPlayback}
              className="px-2 py-0.5 text-[11px] font-semibold bg-[#1F242D] hover:bg-[#272D38] border border-[#2E3543] rounded text-[#F4F6F8] cursor-pointer"
            >
              Éditer
            </button>
          </div>
        )}

        {/* Subtle Bottom Hint in Live Mode */}
        {!isRecording && !isViewingPlayback && !(timelineMode === 'keyframes' && isKeyframeSketching) && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-[#0D0F12]/80 border border-[#232832] text-[11px] text-[#D1D5DB] whitespace-nowrap pointer-events-none">
            {interactionMode === 'points'
              ? 'Tirez les points Haut / Centre / Bas de chaque lettre pour étirer ou sculpter'
              : interactionMode === 'hand'
              ? 'Glissez le Cercle de la main sur les lettres pour les repousser et les courber'
              : 'Points H/C/B sur les lettres · Cercle Main · Poignées bleues du cadre'}
          </div>
        )}
      </div>
    </div>
  );
};
