import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BoxRect,
  ElasticConfig,
  HandCircleState,
  InteractionMode,
  KeyframeProject,
  LetterHandleOffsets,
  PHYSICS_PRESETS,
  PhysicsParams,
  RecordedFrame,
  Take,
  TimelineMode,
} from './types/elastic';
import { HeaderBar } from './components/HeaderBar';
import { LeftInspector } from './components/LeftInspector';
import { RightInspector } from './components/RightInspector';
import {
  AutoPoseKeyframePayload,
  LiveStagePose,
  SketchedKeyframeBatch,
  StageCanvas,
} from './components/StageCanvas';
import { KeyframeTrackKind, TimelineDock } from './components/TimelineDock';
import { AfterEffectsModal } from './components/AfterEffectsModal';
import { AEImportModal } from './components/AEImportModal';
import {
  AELink,
  AESelectionPayload,
  AEStatus,
  fetchAEStatus,
  payloadToStudio,
  pullSelectionFromAE,
  readAEInbox,
  runInAE,
  stageMetrics,
} from './engine/aeLink';
import { buildAEVectorScript } from './engine/aeVectorExporter';
import { ShortcutsModal } from './components/ShortcutsModal';
import { generateAEKeyframeData } from './engine/aeExporter';
import { ElasticRenderer, MotionPathOverlay } from './engine/renderer';
import {
  bakeKeyframesToTake,
  evaluateBoxAtTime,
  evaluateHandAtTime,
  evaluateLettersAtTime,
} from './engine/keyframeEngine';
import {
  compactMotionBursts,
  cropTakeToTrim,
  resizeTakeDuration,
  shiftMotionBurst,
  spliceZoneIntoTake,
} from './engine/takeEditor';

const INITIAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><polygon points="120,12 149,64 208,72 165,112 175,152 120,126 65,152 75,112 32,72 91,64" fill="#A6F4FF"/></svg>`;
const DEFAULT_BOX: BoxRect = { x: 0, y: 0, width: 280, height: 172 };

function upsertKeyframe<T extends { time: number }>(
  list: T[],
  item: T
): T[] {
  const filtered = list.filter((k) => Math.abs(k.time - item.time) > 0.03);
  return [...filtered, item].sort((a, b) => a.time - b.time);
}

function mergeSketchedRange<T extends { time: number }>(
  existing: T[],
  incoming: T[]
): T[] {
  if (incoming.length === 0) return existing;
  const minT = incoming[0].time - 0.02;
  const maxT = incoming[incoming.length - 1].time + 0.02;
  const kept = existing.filter((k) => k.time < minT || k.time > maxT);
  return [...kept, ...incoming].sort((a, b) => a.time - b.time);
}

export function App() {
  const [config, setConfig] = useState<ElasticConfig>({
    sourceMode: 'text',
    text: 'ELASTIC',
    svgMarkup: INITIAL_SVG,
    fontId: 'barlow',
    letterSpacing: 0.02,
    paddingX: 12,
    paddingY: 12,
    textColor: '#A6F4FF',
    boxColor: '#3D0B00',
    borderColor: '#181A1F',
    borderWidth: 3,
    borderRadius: 0,
    showBox: false,
    clipToBox: true,
    artboardBg: 'dark',
  });

  const [activePresetId, setActivePresetId] = useState<string | null>(
    'video-rubber'
  );
  const [params, setParams] = useState<PhysicsParams>(PHYSICS_PRESETS[0].params);
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('auto');
  const [timelineMode, setTimelineMode] = useState<TimelineMode>('live');

  // Live Recording & Takes state
  const [isRecording, setIsRecording] = useState(false);
  const [armedOnPointer, setArmedOnPointer] = useState(true);
  const [isPunchInArmed, setIsPunchInArmed] = useState(false);
  const [punchInTarget, setPunchInTarget] = useState<{
    takeId: string;
    start: number;
    end: number;
  } | null>(null);
  const punchInRef = useRef<{
    takeId: string;
    start: number;
    end: number;
  } | null>(null);
  const punchStoppingRef = useRef(false);
  const [recordElapsed, setRecordElapsed] = useState(0);
  const [recordFrameCount, setRecordFrameCount] = useState(0);
  const recordingBufferRef = useRef<RecordedFrame[]>([]);

  const [takes, setTakes] = useState<Take[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [playheadTime, setPlayheadTime] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [resetHeldPointsSignal, setResetHeldPointsSignal] = useState(0);

  // Keyframe Project & Live-Sketching state
  const [keyframeProject, setKeyframeProject] = useState<KeyframeProject>({
    duration: 3,
    fps: 60,
    boxKeyframes: [],
    handKeyframes: [],
    letterKeyframes: [],
  });
  const [autoKeyframe, setAutoKeyframe] = useState(true);
  const [isKeyframeSketching, setIsKeyframeSketching] = useState(false);
  const [isScrubbingTimeline, setIsScrubbingTimeline] = useState(false);
  const [keyframeSeekData, setKeyframeSeekData] = useState<{
    nonce: number;
    box: BoxRect;
    hand: HandCircleState;
    heldOffsets: LetterHandleOffsets[];
  } | null>(null);

  const livePoseRef = useRef<LiveStagePose>({
    box: { ...DEFAULT_BOX },
    hand: {
      active: false,
      x: 0,
      y: 0,
      radius: PHYSICS_PRESETS[0].params.pushRadius,
      vx: 0,
      vy: 0,
    },
    heldOffsets: [],
  });
  const bakeRendererRef = useRef<ElasticRenderer>(new ElasticRenderer());

  // Modals & UI feedback
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [importedBox, setImportedBox] = useState<{
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    nonce: number;
  } | null>(null);

  // ---- Pont After Effects
  const [aeLink, setAeLink] = useState<AELink | null>(null);
  const [aeStatus, setAeStatus] = useState<AEStatus>({ available: false, running: false, app: null });
  const [aeBusy, setAeBusy] = useState<null | 'pull' | 'send'>(null);
  const [aeToast, setAeToast] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [exportComp, setExportComp] = useState({ name: 'ElasticMotion_Comp', width: 1920, height: 1080, fps: 60 });
  const [aeSendOptions, setAeSendOptions] = useState({ target: 'linked' as 'linked' | 'new', hideOriginals: true, includeArtboardBg: false, useTrackMatte: true });
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [highlightSection, setHighlightSection] = useState<
    'content' | 'physics' | 'timeline' | null
  >(null);

  const activeLiveTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  const hasKeyframes =
    keyframeProject.boxKeyframes.length > 0 ||
    keyframeProject.handKeyframes.length > 0 ||
    keyframeProject.letterKeyframes.length > 0;

  const bakedKeyframeTake = useMemo<Take | null>(() => {
    if (timelineMode !== 'keyframes' || !hasKeyframes) return null;
    return bakeKeyframesToTake(
      keyframeProject,
      DEFAULT_BOX,
      params,
      (box) => bakeRendererRef.current.computeLayouts(config, box).layouts
    );
  }, [timelineMode, hasKeyframes, keyframeProject, params, config]);

  const effectiveActiveTake =
    timelineMode === 'keyframes' ? bakedKeyframeTake : activeLiveTake;

  const motionPaths = useMemo<MotionPathOverlay | undefined>(() => {
    if (timelineMode !== 'keyframes') return undefined;
    const handPoints: { x: number; y: number; isKey?: boolean }[] = [];
    const boxPoints: { x: number; y: number; isKey?: boolean }[] = [];

    if (keyframeProject.handKeyframes.length >= 2) {
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * keyframeProject.duration;
        const h = evaluateHandAtTime(keyframeProject.handKeyframes, t);
        handPoints.push({ x: h.x, y: h.y });
      }
    }
    for (const kf of keyframeProject.handKeyframes) {
      handPoints.push({ x: kf.x, y: kf.y, isKey: true });
    }

    if (keyframeProject.boxKeyframes.length >= 2) {
      const steps = 40;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * keyframeProject.duration;
        const b = evaluateBoxAtTime(keyframeProject.boxKeyframes, t, DEFAULT_BOX);
        boxPoints.push({ x: b.x, y: b.y });
      }
    }
    for (const kf of keyframeProject.boxKeyframes) {
      boxPoints.push({ x: kf.box.x, y: kf.box.y, isKey: true });
    }

    return { handPoints, boxPoints };
  }, [timelineMode, keyframeProject]);

  const handleUpdateConfig = useCallback((patch: Partial<ElasticConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const showAeToast = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    setAeToast({ text, tone });
    window.setTimeout(() => setAeToast((cur) => (cur && cur.text === text ? null : cur)), tone === 'error' ? 9000 : 5000);
  }, []);

  const configRef = useRef(config);
  configRef.current = config;

  /** Vecteurs reçus d'AE : chargés sur la scène à leur position exacte dans la compo. */
  const applyAEPayload = useCallback(
    (p: AESelectionPayload) => {
      const res = payloadToStudio(p, configRef.current);
      handleUpdateConfig(res.configPatch);
      setActiveTakeId(null);
      setIsPlaying(false);
      setImportedBox({ ...res.box, nonce: Date.now() });
      setAeLink(res.link);
      setAeSendOptions((o) => ({ ...o, target: 'linked' }));
      showAeToast(res.summary);
    },
    [handleUpdateConfig, showAeToast]
  );

  const refreshAeStatus = useCallback(async () => {
    const st = await fetchAEStatus();
    setAeStatus(st);
    return st;
  }, []);

  const handlePullFromAE = useCallback(async () => {
    setAeBusy('pull');
    try {
      const res = await pullSelectionFromAE();
      if (res.ok) applyAEPayload(res.payload);
      else showAeToast(res.error, 'error');
    } finally {
      setAeBusy(null);
      refreshAeStatus();
    }
  }, [applyAEPayload, showAeToast, refreshAeStatus]);

  // Statut d'AE + sélection déposée par le panneau AE « ElasticMotion Studio »
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      const p = await readAEInbox();
      if (alive && p) applyAEPayload(p);
    };
    refreshAeStatus();
    tick();
    const a = window.setInterval(tick, 1500);
    const b = window.setInterval(refreshAeStatus, 6000);
    const onFocus = () => {
      tick();
      refreshAeStatus();
    };
    window.addEventListener('focus', onFocus);
    if (new URLSearchParams(window.location.search).has('ae')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    return () => {
      alive = false;
      window.clearInterval(a);
      window.clearInterval(b);
      window.removeEventListener('focus', onFocus);
    };
  }, [applyAEPayload, refreshAeStatus]);

  const handleChangeParams = useCallback((patch: Partial<PhysicsParams>) => {
    setActivePresetId(null);
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const found = PHYSICS_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setParams({ ...found.params });
  }, []);

  const startRecording = useCallback(
    (overridePunch?: { takeId: string; start: number; end: number } | null) => {
      const target =
        overridePunch !== undefined ? overridePunch : punchInRef.current;
      recordingBufferRef.current = [];
      punchStoppingRef.current = false;
      setRecordElapsed(0);
      setRecordFrameCount(0);
      setIsPlaying(false);
      setIsPunchInArmed(false);
      if (target) {
        punchInRef.current = target;
        setPunchInTarget(target);
        setActiveTakeId(target.takeId);
      } else {
        punchInRef.current = null;
        setPunchInTarget(null);
        setActiveTakeId(null);
      }
      setIsRecording(true);
    },
    []
  );

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    setIsPunchInArmed(false);
    const frames = recordingBufferRef.current;
    const targetPunch = punchInRef.current;
    punchInRef.current = null;
    punchStoppingRef.current = false;
    setPunchInTarget(null);

    if (frames.length < 2) {
      recordingBufferRef.current = [];
      return;
    }

    if (targetPunch) {
      setTakes((prev) =>
        prev.map((t) =>
          t.id === targetPunch.takeId
            ? spliceZoneIntoTake(t, targetPunch.start, targetPunch.end, frames)
            : t
        )
      );
      setActiveTakeId(targetPunch.takeId);
      setPlayheadTime(targetPunch.start);
      setIsPlaying(true);
      recordingBufferRef.current = [];
      return;
    }

    const duration = Math.max(0.1, frames[frames.length - 1].time);
    const takeNum = takes.length + 1;
    const newTake: Take = {
      id: `take-${Date.now()}`,
      name: `Prise ${takeNum}`,
      createdAt: Date.now(),
      fps: 60,
      duration,
      frames: [...frames],
      trimStart: 0,
      trimEnd: duration,
    };

    setTakes((prev) => [...prev, newTake]);
    setActiveTakeId(newTake.id);
    setPlayheadTime(0);
    setIsPlaying(true);
    recordingBufferRef.current = [];
  }, [takes.length]);

  const stopRecordingRef = useRef(stopRecording);
  useEffect(() => {
    stopRecordingRef.current = stopRecording;
  }, [stopRecording]);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording(null);
    }
  }, [isRecording, startRecording, stopRecording]);

  const handleTogglePunchIn = useCallback(() => {
    if (isRecording && punchInRef.current) {
      stopRecording();
      return;
    }
    if (isPunchInArmed) {
      setIsPunchInArmed(false);
      punchInRef.current = null;
      setPunchInTarget(null);
      return;
    }
    if (!activeLiveTake) return;
    const start = Math.max(0, activeLiveTake.trimStart);
    const end = Math.max(
      start + 0.15,
      Math.min(activeLiveTake.duration, activeLiveTake.trimEnd)
    );
    const target = { takeId: activeLiveTake.id, start, end };
    punchInRef.current = target;
    setPunchInTarget(target);
    if (armedOnPointer) {
      setIsPlaying(false);
      setPlayheadTime(start);
      setIsPunchInArmed(true);
    } else {
      startRecording(target);
    }
  }, [isRecording, isPunchInArmed, activeLiveTake, armedOnPointer, startRecording, stopRecording]);

  const handleCancelPunchIn = useCallback(() => {
    setIsPunchInArmed(false);
    punchInRef.current = null;
    setPunchInTarget(null);
  }, []);

  const handleRecordFrame = useCallback((frame: RecordedFrame) => {
    recordingBufferRef.current.push(frame);
    if (recordingBufferRef.current.length % 3 === 0) {
      setRecordElapsed(frame.time);
      setRecordFrameCount(recordingBufferRef.current.length);
    }
    const activePunch = punchInRef.current;
    if (
      activePunch &&
      !punchStoppingRef.current &&
      frame.time >= activePunch.end - activePunch.start
    ) {
      punchStoppingRef.current = true;
      setRecordElapsed(activePunch.end - activePunch.start);
      setTimeout(() => stopRecordingRef.current(), 0);
    }
  }, []);

  const handleSelectTake = useCallback(
    (id: string) => {
      if (id === activeTakeId) {
        setActiveTakeId(null);
        setIsPlaying(false);
        return;
      }
      const found = takes.find((t) => t.id === id);
      setActiveTakeId(id);
      setPlayheadTime(found ? found.trimStart : 0);
      setIsPlaying(false);
    },
    [activeTakeId, takes]
  );

  const handleDeleteTake = useCallback(
    (id: string) => {
      setTakes((prev) => prev.filter((t) => t.id !== id));
      if (activeTakeId === id) {
        setActiveTakeId(null);
        setIsPlaying(false);
      }
    },
    [activeTakeId]
  );

  const handleUpdateTrim = useCallback(
    (trimStart: number, trimEnd: number) => {
      if (!activeTakeId) return;
      setTakes((prev) =>
        prev.map((t) =>
          t.id === activeTakeId ? { ...t, trimStart, trimEnd } : t
        )
      );
      setPlayheadTime((p) => Math.max(trimStart, Math.min(trimEnd, p)));
    },
    [activeTakeId]
  );

  const handleMoveBurst = useCallback(
    (
      takeId: string,
      origStart: number,
      origEnd: number,
      newStart: number
    ) => {
      setIsPlaying(false);
      setTakes((prev) =>
        prev.map((t) =>
          t.id === takeId ? shiftMotionBurst(t, origStart, origEnd, newStart) : t
        )
      );
    },
    []
  );

  const handleCompactBursts = useCallback((takeId: string) => {
    setIsPlaying(false);
    setTakes((prev) =>
      prev.map((t) => (t.id === takeId ? compactMotionBursts(t, 0.22) : t))
    );
    setPlayheadTime(0);
  }, []);

  const handleResizeTakeDuration = useCallback(
    (takeId: string, newDuration: number) => {
      setIsPlaying(false);
      let clampedDur = newDuration;
      setTakes((prev) =>
        prev.map((t) => {
          if (t.id !== takeId) return t;
          const updated = resizeTakeDuration(t, newDuration);
          clampedDur = updated.duration;
          return updated;
        })
      );
      setPlayheadTime((p) => Math.min(clampedDur, p));
    },
    []
  );

  const handleCropTakeToTrim = useCallback((takeId: string) => {
    setIsPlaying(false);
    setTakes((prev) =>
      prev.map((t) => (t.id === takeId ? cropTakeToTrim(t) : t))
    );
    setPlayheadTime(0);
  }, []);

  // Keyframe Actions
  const handleAddKeyframe = useCallback(
    (track: KeyframeTrackKind) => {
      const t = Number(
        Math.max(0, Math.min(keyframeProject.duration, playheadTime)).toFixed(3)
      );
      const pose = livePoseRef.current;

      setKeyframeProject((prev) => {
        let nextBox = prev.boxKeyframes;
        let nextHand = prev.handKeyframes;
        let nextLetters = prev.letterKeyframes;

        if (track === 'box' || track === 'all') {
          nextBox = upsertKeyframe(prev.boxKeyframes, {
            id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: t,
            box: { ...pose.box },
          });
        }

        if (
          track === 'hand' ||
          (track === 'all' && (pose.hand.active || prev.handKeyframes.length > 0))
        ) {
          nextHand = upsertKeyframe(prev.handKeyframes, {
            id: `hk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: t,
            x: pose.hand.x,
            y: pose.hand.y,
            radius: pose.hand.radius,
            active: pose.hand.active || track === 'hand',
          });
        }

        const handles: Record<number, LetterHandleOffsets> = {};
        let hasAnyLetterOffset = false;
        pose.heldOffsets.forEach((h, idx) => {
          const nz =
            Math.abs(h.topDx) > 0.5 ||
            Math.abs(h.topDy) > 0.5 ||
            Math.abs(h.centerDx) > 0.5 ||
            Math.abs(h.centerDy) > 0.5 ||
            Math.abs(h.bottomDx) > 0.5 ||
            Math.abs(h.bottomDy) > 0.5;
          if (nz) {
            handles[idx] = { ...h };
            hasAnyLetterOffset = true;
          }
        });

        if (
          track === 'letters' ||
          (track === 'all' &&
            (hasAnyLetterOffset || prev.letterKeyframes.length > 0))
        ) {
          nextLetters = upsertKeyframe(prev.letterKeyframes, {
            id: `lk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: t,
            handles,
          });
        }

        return {
          ...prev,
          boxKeyframes: nextBox,
          handKeyframes: nextHand,
          letterKeyframes: nextLetters,
        };
      });
    },
    [keyframeProject.duration, playheadTime]
  );

  const handleAutoCommitPoseKeyframe = useCallback(
    (payload: AutoPoseKeyframePayload) => {
      setKeyframeProject((prev) => {
        const t = Number(
          Math.max(0, Math.min(prev.duration, payload.time)).toFixed(3)
        );

        if (payload.kind === 'letters' && payload.handles) {
          let nextLetters = prev.letterKeyframes;
          if (nextLetters.length === 0 && t > 0.04) {
            nextLetters = upsertKeyframe(nextLetters, {
              id: `lk-${Date.now()}-init`,
              time: 0,
              handles: payload.initialHandles ?? {},
            });
          }
          nextLetters = upsertKeyframe(nextLetters, {
            id: `lk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: t,
            handles: payload.handles,
          });
          if (payload.snapReturnHandles && t < prev.duration - 0.05) {
            const tReturn = Number(
              Math.min(prev.duration, t + 0.22).toFixed(3)
            );
            const hasNearbyLater = nextLetters.some(
              (k) => k.time > t + 0.03 && k.time <= tReturn + 0.05
            );
            if (!hasNearbyLater && tReturn > t + 0.04) {
              nextLetters = upsertKeyframe(nextLetters, {
                id: `lk-${Date.now()}-ret`,
                time: tReturn,
                handles: payload.snapReturnHandles,
              });
            }
          }
          return { ...prev, letterKeyframes: nextLetters };
        }

        if (payload.kind === 'box' && payload.box) {
          let nextBox = prev.boxKeyframes;
          if (nextBox.length === 0 && t > 0.04 && payload.initialBox) {
            nextBox = upsertKeyframe(nextBox, {
              id: `bk-${Date.now()}-init`,
              time: 0,
              box: { ...payload.initialBox },
            });
          }
          nextBox = upsertKeyframe(nextBox, {
            id: `bk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: t,
            box: { ...payload.box },
          });
          return { ...prev, boxKeyframes: nextBox };
        }

        if (payload.kind === 'hand' && payload.hand) {
          let nextHand = prev.handKeyframes;
          if (nextHand.length === 0 && t > 0.04 && payload.initialHand) {
            nextHand = upsertKeyframe(nextHand, {
              id: `hk-${Date.now()}-init`,
              time: 0,
              x: payload.initialHand.x,
              y: payload.initialHand.y,
              radius: payload.initialHand.radius,
              active: payload.initialHand.active,
            });
          }
          nextHand = upsertKeyframe(nextHand, {
            id: `hk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            time: t,
            x: payload.hand.x,
            y: payload.hand.y,
            radius: payload.hand.radius,
            active: payload.hand.active,
          });
          return { ...prev, handKeyframes: nextHand };
        }

        return prev;
      });
    },
    []
  );

  const handleCommitSketchedKeyframes = useCallback(
    (batch: SketchedKeyframeBatch) => {
      setKeyframeProject((prev) => {
        if (batch.kind === 'hand') {
          const incoming = batch.samples.map((s, idx) => ({
            id: `hk-${Date.now()}-${idx}`,
            time: Math.max(0, Math.min(prev.duration, s.time)),
            x: s.x,
            y: s.y,
            radius: s.radius,
            active: s.active,
          }));
          return {
            ...prev,
            handKeyframes: mergeSketchedRange(prev.handKeyframes, incoming),
          };
        }
        if (batch.kind === 'box') {
          const incoming = batch.samples.map((s, idx) => ({
            id: `bk-${Date.now()}-${idx}`,
            time: Math.max(0, Math.min(prev.duration, s.time)),
            box: { ...s.box },
          }));
          return {
            ...prev,
            boxKeyframes: mergeSketchedRange(prev.boxKeyframes, incoming),
          };
        }
        const incoming = batch.samples.map((s, idx) => ({
          id: `lk-${Date.now()}-${idx}`,
          time: Math.max(0, Math.min(prev.duration, s.time)),
          handles: s.handles,
        }));
        return {
          ...prev,
          letterKeyframes: mergeSketchedRange(prev.letterKeyframes, incoming),
        };
      });
    },
    []
  );

  const handleDeleteKeyframe = useCallback(
    (track: 'box' | 'hand' | 'letters', id: string) => {
      setKeyframeProject((prev) => ({
        ...prev,
        boxKeyframes:
          track === 'box'
            ? prev.boxKeyframes.filter((k) => k.id !== id)
            : prev.boxKeyframes,
        handKeyframes:
          track === 'hand'
            ? prev.handKeyframes.filter((k) => k.id !== id)
            : prev.handKeyframes,
        letterKeyframes:
          track === 'letters'
            ? prev.letterKeyframes.filter((k) => k.id !== id)
            : prev.letterKeyframes,
      }));
    },
    []
  );

  const handleMoveKeyframe = useCallback(
    (track: 'box' | 'hand' | 'letters', id: string, newTime: number) => {
      setKeyframeProject((prev) => {
        const clamped = Math.max(0, Math.min(prev.duration, newTime));
        if (track === 'box') {
          return {
            ...prev,
            boxKeyframes: prev.boxKeyframes
              .map((k) => (k.id === id ? { ...k, time: clamped } : k))
              .sort((a, b) => a.time - b.time),
          };
        }
        if (track === 'hand') {
          return {
            ...prev,
            handKeyframes: prev.handKeyframes
              .map((k) => (k.id === id ? { ...k, time: clamped } : k))
              .sort((a, b) => a.time - b.time),
          };
        }
        return {
          ...prev,
          letterKeyframes: prev.letterKeyframes
            .map((k) => (k.id === id ? { ...k, time: clamped } : k))
            .sort((a, b) => a.time - b.time),
        };
      });
    },
    []
  );

  const handleScrub = useCallback(
    (time: number) => {
      setIsPlaying(false);
      setPlayheadTime(time);

      if (timelineMode === 'keyframes') {
        const curPose = livePoseRef.current;
        const layoutCount = Math.max(
          1,
          bakeRendererRef.current.computeLayouts(config, curPose.box).layouts
            .length
        );
        const evalBox =
          keyframeProject.boxKeyframes.length > 0
            ? evaluateBoxAtTime(
                keyframeProject.boxKeyframes,
                time,
                curPose.box
              )
            : curPose.box;
        const evalHand =
          keyframeProject.handKeyframes.length > 0
            ? evaluateHandAtTime(keyframeProject.handKeyframes, time)
            : curPose.hand;
        const evalLetters =
          keyframeProject.letterKeyframes.length > 0
            ? evaluateLettersAtTime(
                keyframeProject.letterKeyframes,
                time,
                layoutCount
              )
            : curPose.heldOffsets;

        setKeyframeSeekData({
          nonce: Date.now() + Math.random(),
          box: evalBox,
          hand: evalHand,
          heldOffsets: evalLetters,
        });
      }
    },
    [timelineMode, config, keyframeProject]
  );

  // Playback timer
  useEffect(() => {
    if (!isPlaying || !effectiveActiveTake || isRecording) return;

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;

      setPlayheadTime((prev) => {
        const next = prev + dt;
        if (next >= effectiveActiveTake.trimEnd) {
          if (loopPlayback) {
            return effectiveActiveTake.trimStart;
          }
          setIsPlaying(false);
          return effectiveActiveTake.trimEnd;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, effectiveActiveTake, isRecording, loopPlayback]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (effectiveActiveTake && !isRecording) {
          setIsPlaying((p) => !p);
        }
      } else if (e.key.toLowerCase() === 'r' && timelineMode === 'live') {
        e.preventDefault();
        handleToggleRecord();
      } else if (e.key.toLowerCase() === 'k' && timelineMode === 'keyframes') {
        e.preventDefault();
        handleAddKeyframe('all');
      } else if (e.key === '0') {
        e.preventDefault();
        setActiveTakeId(null);
        setIsPlaying(false);
        setResetSignal((s) => s + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    effectiveActiveTake,
    isRecording,
    timelineMode,
    handleToggleRecord,
    handleAddKeyframe,
  ]);

  const handleQuickCopyKeyframes = async () => {
    if (!effectiveActiveTake) return;
    const data = generateAEKeyframeData(
      effectiveActiveTake,
      { compWidth: 1920, compHeight: 1080, fps: 60 },
      'box'
    );
    await navigator.clipboard.writeText(data);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 2200);
  };

  // Offline / real-time WebM Video export from recorded or baked frames
  const handleExportVideo = useCallback(
    async (opts?: { width: number; height: number; transparent: boolean }) => {
      if (!effectiveActiveTake || isRenderingVideo) return;
      const width = opts?.width ?? 1280;
      const height = opts?.height ?? 720;
      const transparent =
        opts?.transparent ?? config.artboardBg === 'transparent';

      const frames = effectiveActiveTake.frames.filter(
        (f) =>
          f.time >= effectiveActiveTake.trimStart - 0.001 &&
          f.time <= effectiveActiveTake.trimEnd + 0.001
      );
      if (frames.length < 2) return;

      setIsRenderingVideo(true);

      try {
        const offCanvas = document.createElement('canvas');
        offCanvas.width = width;
        offCanvas.height = height;
        const ctx = offCanvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');

        const stream = offCanvas.captureStream(60);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';

        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 10_000_000,
        });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };

        const renderer = new ElasticRenderer();
        const t0 = frames[0].time;
        const totalDur = Math.max(0.2, frames[frames.length - 1].time - t0);

        await new Promise<void>((resolve) => {
          recorder.onstop = () => {
            const blob = new Blob(chunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${effectiveActiveTake.name.replace(/\s+/g, '_')}.webm`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            resolve();
          };

          recorder.start();
          const startMs = performance.now();

          const stepRender = (now: number) => {
            const elapsed = (now - startMs) / 1000;
            const targetTime = t0 + elapsed;

            let frame = frames[frames.length - 1];
            for (let i = 0; i < frames.length; i++) {
              if (frames[i].time >= targetTime) {
                frame = frames[i];
                break;
              }
            }

            renderer.renderFrame(
              ctx,
              width,
              height,
              config,
              null,
              frame,
              { active: false, pressing: false, x: 0, y: 0, vx: 0, vy: 0 },
              {
                showHandles: false,
                isHoveredOrActive: false,
                activeHandle: null,
                showPushRing: false,
                pushRadius: params.pushRadius,
                forceTransparent: transparent,
              }
            );

            if (elapsed < totalDur) {
              requestAnimationFrame(stepRender);
            } else {
              recorder.stop();
            }
          };

          requestAnimationFrame(stepRender);
        });
      } finally {
        setIsRenderingVideo(false);
      }
    },
    [effectiveActiveTake, config, isRenderingVideo, params.pushRadius]
  );

  /** Construit le script AE (vecteurs purs) avec la taille de scène actuelle. */
  const buildAEScript = useCallback(
    (fromStudio: boolean) => {
      if (!effectiveActiveTake) return '';
      return buildAEVectorScript(effectiveActiveTake, config, {
        compName: exportComp.name,
        compWidth: exportComp.width,
        compHeight: exportComp.height,
        fps: exportComp.fps,
        target: aeLink ? aeSendOptions.target : 'new',
        link: aeLink,
        hideOriginals: aeSendOptions.hideOriginals,
        includeArtboardBg: aeSendOptions.includeArtboardBg,
        useTrackMatte: aeSendOptions.useTrackMatte,
        stageW: stageMetrics.w,
        stageH: stageMetrics.h,
        fromStudio,
      });
    },
    [effectiveActiveTake, config, exportComp, aeLink, aeSendOptions]
  );

  const handleSendToAE = useCallback(async () => {
    if (!effectiveActiveTake) {
      showAeToast('Enregistre d’abord une prise (bouton Enregistrer), puis envoie-la dans AE.', 'error');
      return;
    }
    setAeBusy('send');
    try {
      const res = await runInAE(buildAEScript(true));
      if (res.ok) showAeToast(`Envoyé dans After Effects : ${res.result}`);
      else showAeToast(res.error, 'error');
    } finally {
      setAeBusy(null);
      refreshAeStatus();
    }
  }, [effectiveActiveTake, buildAEScript, showAeToast, refreshAeStatus]);

  /** Cadre de la compo AE dessiné sur la scène : ce qui est dedans arrive dans AE au même endroit. */
  const compFrame = useMemo(
    () =>
      aeLink && aeSendOptions.target === 'linked'
        ? { width: aeLink.width, height: aeLink.height, label: `${aeLink.compName} · ${aeLink.width}×${aeLink.height}` }
        : { width: exportComp.width, height: exportComp.height, label: `Compo AE · ${exportComp.width}×${exportComp.height}` },
    [aeLink, aeSendOptions.target, exportComp]
  );

  const handleScrollSection = (target: 'content' | 'physics' | 'timeline') => {
    setHighlightSection(target);
    setTimeout(() => setHighlightSection(null), 900);
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0D0F12] text-[#F4F6F8] overflow-x-hidden">
      <HeaderBar
        onOpenExport={() => setExportModalOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onScrollSection={handleScrollSection}
        hasTake={Boolean(effectiveActiveTake)}
        aeStatus={aeStatus}
        aeBusy={aeBusy}
        aeLinkName={aeLink ? aeLink.compName : null}
        onPullFromAE={handlePullFromAE}
        onSendToAE={handleSendToAE}
      />

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <LeftInspector
          config={config}
          onChange={handleUpdateConfig}
          onOpenImport={() => setImportModalOpen(true)}
          highlighted={highlightSection === 'content'}
        />

        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          <StageCanvas
            config={config}
            params={params}
            interactionMode={interactionMode}
            onChangeInteractionMode={setInteractionMode}
            timelineMode={timelineMode}
            autoKeyframe={autoKeyframe}
            isKeyframeSketching={isKeyframeSketching}
            isScrubbingTimeline={isScrubbingTimeline}
            keyframeDuration={keyframeProject.duration}
            keyframeSeekData={keyframeSeekData}
            motionPaths={motionPaths}
            livePoseRef={livePoseRef}
            onCommitSketchedKeyframes={handleCommitSketchedKeyframes}
            onAutoCommitPoseKeyframe={handleAutoCommitPoseKeyframe}
            isRecording={isRecording}
            isPunchInArmed={isPunchInArmed}
            punchInRange={
              punchInTarget
                ? { start: punchInTarget.start, end: punchInTarget.end }
                : null
            }
            onCancelPunchIn={handleCancelPunchIn}
            armedOnPointer={armedOnPointer}
            onAutoStartRecording={() => startRecording()}
            onStopRecording={stopRecording}
            onRecordFrame={handleRecordFrame}
            activeTake={effectiveActiveTake}
            isPlaying={isPlaying}
            playheadTime={playheadTime}
            resetSignal={resetSignal}
            resetHeldPointsSignal={resetHeldPointsSignal}
            importedBox={importedBox}
            compFrame={compFrame}
            onToggleShowBox={() =>
              handleUpdateConfig({ showBox: !config.showBox })
            }
            onResetBox={() => {
              setActiveTakeId(null);
              setIsPlaying(false);
              setResetSignal((s) => s + 1);
            }}
            onExitPlayback={() => {
              setActiveTakeId(null);
              setIsPlaying(false);
            }}
          />

          <TimelineDock
            timelineMode={timelineMode}
            onChangeTimelineMode={(mode) => {
              setIsPlaying(false);
              setIsPunchInArmed(false);
              punchInRef.current = null;
              setPunchInTarget(null);
              setPlayheadTime(0);
              setTimelineMode(mode);
            }}
            isRecording={isRecording}
            isPunchInArmed={isPunchInArmed}
            punchInRange={
              punchInTarget
                ? { start: punchInTarget.start, end: punchInTarget.end }
                : null
            }
            onTogglePunchIn={handleTogglePunchIn}
            armedOnPointer={armedOnPointer}
            onToggleArm={() => setArmedOnPointer((v) => !v)}
            onToggleRecord={handleToggleRecord}
            recordElapsed={recordElapsed}
            recordFrameCount={recordFrameCount}
            takes={takes}
            activeTakeId={activeTakeId}
            onSelectTake={handleSelectTake}
            onDeleteTake={handleDeleteTake}
            onUpdateTrim={handleUpdateTrim}
            onResizeTakeDuration={handleResizeTakeDuration}
            onCropTakeToTrim={handleCropTakeToTrim}
            onMoveBurst={handleMoveBurst}
            onCompactBursts={handleCompactBursts}
            keyframeProject={keyframeProject}
            autoKeyframe={autoKeyframe}
            onToggleAutoKeyframe={() => {
              setIsKeyframeSketching(false);
              setAutoKeyframe((v) => !v);
            }}
            isKeyframeSketching={isKeyframeSketching}
            onToggleKeyframeSketching={() => setIsKeyframeSketching((v) => !v)}
            onChangeKeyframeDuration={(dur) => {
              const clamped = Math.max(0.5, Math.min(60, dur));
              setKeyframeProject((prev) => ({
                ...prev,
                duration: clamped,
                boxKeyframes: prev.boxKeyframes.filter((k) => k.time <= clamped + 0.001),
                handKeyframes: prev.handKeyframes.filter((k) => k.time <= clamped + 0.001),
                letterKeyframes: prev.letterKeyframes.filter((k) => k.time <= clamped + 0.001),
              }));
              setPlayheadTime((t) => Math.min(t, clamped));
            }}
            onAddKeyframe={handleAddKeyframe}
            onMoveKeyframe={handleMoveKeyframe}
            onDeleteKeyframe={handleDeleteKeyframe}
            onClearKeyframes={() =>
              setKeyframeProject((prev) => ({
                ...prev,
                boxKeyframes: [],
                handKeyframes: [],
                letterKeyframes: [],
              }))
            }
            activeTake={effectiveActiveTake}
            isPlaying={isPlaying}
            onTogglePlay={() => {
              if (!effectiveActiveTake) return;
              if (!isPlaying && playheadTime >= effectiveActiveTake.trimEnd) {
                setPlayheadTime(effectiveActiveTake.trimStart);
              }
              setIsPlaying((p) => !p);
            }}
            loopPlayback={loopPlayback}
            onToggleLoop={() => setLoopPlayback((l) => !l)}
            playheadTime={playheadTime}
            onScrub={handleScrub}
            onScrubStateChange={setIsScrubbingTimeline}
            highlighted={highlightSection === 'timeline'}
          />
        </main>

        <RightInspector
          params={params}
          onChangeParams={handleChangeParams}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onResetLetterPoints={() =>
            setResetHeldPointsSignal((s) => s + 1)
          }
          activeTake={effectiveActiveTake}
          onOpenExportModal={() => setExportModalOpen(true)}
          onQuickCopyKeyframes={handleQuickCopyKeyframes}
          onQuickExportVideo={() => handleExportVideo()}
          copiedFeedback={copiedFeedback}
          isRenderingVideo={isRenderingVideo}
          highlighted={highlightSection === 'physics'}
        />
      </div>

      <AfterEffectsModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        take={effectiveActiveTake}
        config={config}
        onExportVideo={handleExportVideo}
        isRenderingVideo={isRenderingVideo}
        exportComp={exportComp}
        onChangeExportComp={setExportComp}
        aeLink={aeLink}
        onUnlink={() => setAeLink(null)}
        sendOptions={aeSendOptions}
        onChangeSendOptions={setAeSendOptions}
        buildScript={buildAEScript}
        aeStatus={aeStatus}
        aeBusy={aeBusy}
        onSendToAE={handleSendToAE}
      />

      <AEImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        aeStatus={aeStatus}
        aeBusy={aeBusy}
        onPullFromAE={async () => {
          await handlePullFromAE();
          setImportModalOpen(false);
        }}
        onImportPayload={(p) => {
          applyAEPayload(p);
          setImportModalOpen(false);
        }}
        onImportSuccess={(configPatch, boxPatch) => {
          setAeLink(null);
          handleUpdateConfig(configPatch);
          setActiveTakeId(null);
          setIsPlaying(false);
          if (boxPatch) {
            setImportedBox({
              width: boxPatch.width,
              height: boxPatch.height,
              nonce: Date.now(),
            });
          }
        }}
      />

      {aeToast && (
        <div
          role="status"
          onClick={() => setAeToast(null)}
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] max-w-[min(560px,calc(100vw-32px))] px-4 py-3 rounded-lg text-xs leading-relaxed shadow-2xl border cursor-pointer whitespace-pre-line ${
            aeToast.tone === 'ok'
              ? 'bg-[#0F2A1F] border-[#10B981]/50 text-[#D1FAE5]'
              : 'bg-[#2A1215] border-[#F43F5E]/50 text-[#FFE4E6]'
          }`}
        >
          {aeToast.text}
        </div>
      )}

      <ShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}

export default App;
