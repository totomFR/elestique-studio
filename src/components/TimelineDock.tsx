import React, { useMemo, useRef, useState } from 'react';
import {
  Circle,
  Square,
  Play,
  Pause,
  Repeat,
  Trash2,
  Zap,
  Plus,
  Pencil,
  Diamond,
  Minimize2,
  CircleDot,
  Crop,
  Minus,
  Crosshair,
  Sparkles,
} from 'lucide-react';
import { KeyframeProject, Take, TimelineMode } from '../types/elastic';
import { detectMotionBursts, MotionBurst } from '../engine/takeEditor';

export type KeyframeTrackKind = 'box' | 'hand' | 'letters' | 'all';

interface TimelineDockProps {
  timelineMode: TimelineMode;
  onChangeTimelineMode: (mode: TimelineMode) => void;
  // Live recording mode props
  isRecording: boolean;
  isPunchInArmed: boolean;
  punchInRange: { start: number; end: number } | null;
  onTogglePunchIn: () => void;
  armedOnPointer: boolean;
  onToggleArm: () => void;
  onToggleRecord: () => void;
  recordElapsed: number;
  recordFrameCount: number;
  takes: Take[];
  activeTakeId: string | null;
  onSelectTake: (id: string) => void;
  onDeleteTake: (id: string) => void;
  onUpdateTrim: (trimStart: number, trimEnd: number) => void;
  onResizeTakeDuration: (takeId: string, newDuration: number) => void;
  onCropTakeToTrim: (takeId: string) => void;
  onMoveBurst: (
    takeId: string,
    origStart: number,
    origEnd: number,
    newStart: number
  ) => void;
  onCompactBursts: (takeId: string) => void;
  // Keyframe mode props
  keyframeProject: KeyframeProject;
  autoKeyframe: boolean;
  onToggleAutoKeyframe: () => void;
  isKeyframeSketching: boolean;
  onToggleKeyframeSketching: () => void;
  onChangeKeyframeDuration: (duration: number) => void;
  onAddKeyframe: (track: KeyframeTrackKind) => void;
  onMoveKeyframe: (
    track: 'box' | 'hand' | 'letters',
    id: string,
    newTime: number
  ) => void;
  onDeleteKeyframe: (track: 'box' | 'hand' | 'letters', id: string) => void;
  onClearKeyframes: () => void;
  // Shared playback props
  activeTake: Take | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  loopPlayback: boolean;
  onToggleLoop: () => void;
  playheadTime: number;
  onScrub: (time: number, fromKeyframeClick?: boolean) => void;
  onScrubStateChange?: (scrubbing: boolean) => void;
  highlighted?: boolean;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(
    2,
    '0'
  )}.${String(hundredths).padStart(2, '0')}`;
}

const DURATION_OPTIONS = [2, 3, 5, 8];

export const TimelineDock: React.FC<TimelineDockProps> = ({
  timelineMode,
  onChangeTimelineMode,
  isRecording,
  isPunchInArmed,
  punchInRange,
  onTogglePunchIn,
  armedOnPointer,
  onToggleArm,
  onToggleRecord,
  recordElapsed,
  recordFrameCount,
  takes,
  activeTakeId,
  onSelectTake,
  onDeleteTake,
  onUpdateTrim,
  onResizeTakeDuration,
  onCropTakeToTrim,
  onMoveBurst,
  onCompactBursts,
  keyframeProject,
  autoKeyframe,
  onToggleAutoKeyframe,
  isKeyframeSketching,
  onToggleKeyframeSketching,
  onChangeKeyframeDuration,
  onAddKeyframe,
  onMoveKeyframe,
  onDeleteKeyframe,
  onClearKeyframes,
  activeTake,
  isPlaying,
  onTogglePlay,
  loopPlayback,
  onToggleLoop,
  playheadTime,
  onScrub,
  onScrubStateChange,
  highlighted,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const kfTracksRef = useRef<HTMLDivElement | null>(null);

  const [selectedKf, setSelectedKf] = useState<{
    track: 'box' | 'hand' | 'letters';
    id: string;
  } | null>(null);

  const [burstDrag, setBurstDrag] = useState<{
    burstId: string;
    origStart: number;
    origEnd: number;
    startClientX: number;
    previewStart: number;
    moved: boolean;
  } | null>(null);

  const [trimDrag, setTrimDrag] = useState<'start' | 'end' | null>(null);

  const [kfDrag, setKfDrag] = useState<{
    track: 'box' | 'hand' | 'letters';
    id: string;
    origTime: number;
    startClientX: number;
    previewTime: number;
    moved: boolean;
  } | null>(null);

  const selectedLiveTake = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  const motionBursts = useMemo<MotionBurst[]>(
    () => (selectedLiveTake ? detectMotionBursts(selectedLiveTake) : []),
    [selectedLiveTake]
  );

  // Build visual sparkline bars for the recorded motion
  const activityBars = useMemo(() => {
    if (!selectedLiveTake || selectedLiveTake.frames.length === 0) return [];
    const total = selectedLiveTake.frames.length;
    const buckets = 96;
    const result: { size: number; move: number; push: number }[] = [];
    for (let b = 0; b < buckets; b++) {
      const start = Math.floor((b / buckets) * total);
      const end = Math.max(start + 1, Math.floor(((b + 1) / buckets) * total));
      let maxS = 0;
      let maxM = 0;
      let maxP = 0;
      for (let i = start; i < end && i < total; i++) {
        const a = selectedLiveTake.frames[i].activity;
        if (a.sizeDelta > maxS) maxS = a.sizeDelta;
        if (a.moveDelta > maxM) maxM = a.moveDelta;
        if (a.pushForce > maxP) maxP = a.pushForce;
      }
      result.push({ size: maxS, move: maxM, push: maxP });
    }
    return result;
  }, [selectedLiveTake]);

  const handleTrackPointer = (clientX: number) => {
    if (!selectedLiveTake || !trackRef.current || selectedLiveTake.duration <= 0)
      return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onScrub(ratio * selectedLiveTake.duration);
  };

  const handleKfTrackPointer = (clientX: number) => {
    if (!kfTracksRef.current || keyframeProject.duration <= 0) return;
    const rect = kfTracksRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onScrub(Number((ratio * keyframeProject.duration).toFixed(3)));
  };

  const totalKeyframesCount =
    keyframeProject.boxKeyframes.length +
    keyframeProject.handKeyframes.length +
    keyframeProject.letterKeyframes.length;

  const liveDuration = selectedLiveTake?.duration ?? 0;
  const livePlayheadPct =
    liveDuration > 0
      ? Math.min(100, Math.max(0, (playheadTime / liveDuration) * 100))
      : 0;
  const trimStartPct =
    selectedLiveTake && liveDuration > 0
      ? (selectedLiveTake.trimStart / liveDuration) * 100
      : 0;
  const trimEndPct =
    selectedLiveTake && liveDuration > 0
      ? (selectedLiveTake.trimEnd / liveDuration) * 100
      : 100;

  const kfPlayheadPct =
    keyframeProject.duration > 0
      ? Math.min(
          100,
          Math.max(0, (playheadTime / keyframeProject.duration) * 100)
        )
      : 0;

  return (
    <section
      className={`border-t border-[#232832] bg-[#14171C] px-4 py-3 shrink-0 space-y-2.5 transition-colors ${
        highlighted ? 'ring-1 ring-inset ring-[#0EA5E9]/40' : ''
      }`}
    >
      {/* Top Row: Mode Switcher + Transport */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Timeline Mode Switcher */}
          <div className="flex items-center p-0.5 bg-[#0D0F12] rounded-md border border-[#232832]">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => onChangeTimelineMode('live')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                timelineMode === 'live'
                  ? 'bg-[#232832] text-[#F4F6F8]'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              Prises direct
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => onChangeTimelineMode('keyframes')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                timelineMode === 'keyframes'
                  ? 'bg-[#0EA5E9]/20 text-[#38BDF8]'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              <Diamond className="w-3 h-3" />
              Images clés
            </button>
          </div>

          <div className="w-px h-5 bg-[#232832] hidden sm:block" />

          {timelineMode === 'live' ? (
            <>
              <button
                type="button"
                onClick={onToggleRecord}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isRecording && !punchInRange
                    ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                    : 'bg-[#1F242D] text-[#F4F6F8] border border-[#2E3543] hover:bg-[#272D38]'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    Arrêter ({formatTime(recordElapsed)})
                  </>
                ) : (
                  <>
                    <Circle className="w-3 h-3 fill-[#EF4444] text-[#EF4444]" />
                    Enregistrer
                  </>
                )}
              </button>

              {selectedLiveTake && (
                <button
                  type="button"
                  onClick={onTogglePunchIn}
                  disabled={isRecording && !punchInRange}
                  title="Ré-enregistrer uniquement dans la zone In / Out sélectionnée sur cette piste"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                    isRecording && punchInRange
                      ? 'bg-[#DC2626] border-[#EF4444] text-white hover:bg-[#B91C1C]'
                      : isPunchInArmed
                      ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FCD34D]'
                      : 'bg-[#0D0F12] border-[#2E3543] text-[#38BDF8] hover:bg-[#0EA5E9]/15 hover:border-[#0EA5E9]/50'
                  }`}
                >
                  <CircleDot className="w-3.5 h-3.5" />
                  {isRecording && punchInRange
                    ? `Zone REC (${formatTime(recordElapsed)})`
                    : isPunchInArmed
                    ? 'Zone armée · Annuler'
                    : 'Enreg. zone'}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleArm}
                disabled={isRecording}
                title="Démarre l'enregistrement automatiquement dès que vous touchez le cadre"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  armedOnPointer
                    ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#38BDF8]'
                    : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Armer au clic
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onAddKeyframe('all')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0EA5E9] hover:bg-[#0284C7] text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                + Image clé
              </button>

              <button
                type="button"
                onClick={onToggleAutoKeyframe}
                title="Crée automatiquement une image clé dès que vous tirez un point H/C/B, bougez le cadre ou le cercle à la position du curseur"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoKeyframe && !isKeyframeSketching
                    ? 'bg-[#34D399]/18 border-[#34D399]/60 text-[#34D399]'
                    : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-clé
              </button>

              <button
                type="button"
                onClick={onToggleKeyframeSketching}
                title="Active le dessin en direct : enregistrer une courbe continue en bougeant les points, le cadre ou le cercle"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isKeyframeSketching
                    ? 'bg-[#0EA5E9]/20 border-[#0EA5E9]/60 text-[#38BDF8]'
                    : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                Dessiner en direct
              </button>
            </>
          )}

          {/* Play / Pause + Loop */}
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!activeTake || isRecording}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-[#F4F6F8] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Lire
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            disabled={!activeTake}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
              loopPlayback
                ? 'bg-[#232832] border-[#3A4252] text-[#F4F6F8]'
                : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            Boucle
          </button>
        </div>

        {/* Right Side: Takes OR Keyframe Duration & Actions + Timecode */}
        <div className="flex items-center gap-2.5">
          {timelineMode === 'live' ? (
            <>
              {takes.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-[300px]">
                  {takes.map((take) => (
                    <button
                      key={take.id}
                      type="button"
                      onClick={() => onSelectTake(take.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        take.id === activeTakeId
                          ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#F4F6F8]'
                          : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
                      }`}
                    >
                      {take.name}
                    </button>
                  ))}
                  {selectedLiveTake && (
                    <button
                      type="button"
                      onClick={() => onDeleteTake(selectedLiveTake.id)}
                      title="Supprimer cette prise"
                      className="p-1.5 text-[#9AA4B2] hover:text-[#EF4444] transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <div className="text-xs font-mono tabular-nums text-[#9AA4B2] whitespace-nowrap">
                {isRecording ? (
                  <span className="text-[#EF4444]">
                    REC · {formatTime(recordElapsed)} · {recordFrameCount} f
                  </span>
                ) : selectedLiveTake ? (
                  <span>
                    <strong className="text-[#F4F6F8]">
                      {formatTime(playheadTime)}
                    </strong>{' '}
                    / {formatTime(selectedLiveTake.duration)} ·{' '}
                    {selectedLiveTake.frames.length} f
                  </span>
                ) : (
                  <span>Mode Direct · 60 FPS</span>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1 bg-[#0D0F12] p-0.5 rounded border border-[#232832]">
                <button
                  type="button"
                  onClick={() =>
                    onChangeKeyframeDuration(
                      Math.max(0.5, Number((keyframeProject.duration - 1).toFixed(2)))
                    )
                  }
                  title="Raccourcir la timeline d'1 seconde"
                  className="px-1.5 py-0.5 text-[11px] font-mono text-[#9AA4B2] hover:text-[#F4F6F8] hover:bg-[#232832] rounded transition-colors cursor-pointer"
                >
                  -1s
                </button>
                {DURATION_OPTIONS.map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => onChangeKeyframeDuration(dur)}
                    className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded transition-colors cursor-pointer ${
                      keyframeProject.duration === dur
                        ? 'bg-[#232832] text-[#F4F6F8]'
                        : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
                    }`}
                  >
                    {dur}s
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onChangeKeyframeDuration(
                      Math.min(60, Number((keyframeProject.duration + 1).toFixed(2)))
                    )
                  }
                  title="Allonger la timeline d'1 seconde"
                  className="px-1.5 py-0.5 text-[11px] font-mono text-[#9AA4B2] hover:text-[#F4F6F8] hover:bg-[#232832] rounded transition-colors cursor-pointer"
                >
                  +1s
                </button>
                <input
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={Number(keyframeProject.duration.toFixed(1))}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (!Number.isNaN(val)) {
                      onChangeKeyframeDuration(Math.max(0.5, Math.min(60, val)));
                    }
                  }}
                  title="Durée totale en secondes (0.5 à 60s)"
                  className="w-12 bg-[#14171C] border border-[#232832] rounded px-1 py-0.5 text-[11px] font-mono tabular-nums text-center text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]"
                />
              </div>

              {selectedKf && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteKeyframe(selectedKf.track, selectedKf.id);
                    setSelectedKf(null);
                  }}
                  title="Supprimer l'image clé sélectionnée"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5] hover:bg-[#EF4444]/25 whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Suppr. clé
                </button>
              )}

              {totalKeyframesCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClearKeyframes();
                    setSelectedKf(null);
                  }}
                  title="Effacer toutes les images clés"
                  className="px-2 py-1 text-[11px] text-[#9AA4B2] hover:text-[#EF4444] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Vider
                </button>
              )}

              <div className="text-xs font-mono tabular-nums text-[#9AA4B2] whitespace-nowrap">
                <strong className="text-[#F4F6F8]">
                  {formatTime(playheadTime)}
                </strong>{' '}
                / {formatTime(keyframeProject.duration)}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Track Area */}
      {timelineMode === 'live' ? (
        <>
          <div
            ref={trackRef}
            onPointerDown={(e) => {
              if (!selectedLiveTake || isRecording) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              handleTrackPointer(e.clientX);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1 && selectedLiveTake && !isRecording) {
                handleTrackPointer(e.clientX);
              }
            }}
            className={`relative h-12 rounded-md border border-[#232832] bg-[#0D0F12] overflow-hidden select-none ${
              selectedLiveTake && !isRecording ? 'cursor-ew-resize' : 'cursor-default'
            }`}
          >
            {!selectedLiveTake ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6B7280] px-4 text-center">
                {isRecording
                  ? 'Enregistrement en cours — tirez les points des lettres, bougez le cadre ou le cercle de la main…'
                  : 'Aucune prise sélectionnée · Cliquez sur Enregistrer ou Armer au clic pour capturer votre geste en temps réel'}
              </div>
            ) : (
              <>
                <div
                  className="absolute inset-y-0 left-0 bg-black/55 pointer-events-none z-10"
                  style={{ width: `${trimStartPct}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-black/55 pointer-events-none z-10"
                  style={{ width: `${Math.max(0, 100 - trimEndPct)}%` }}
                />

                {/* Active Zone Highlight Overlay */}
                {(isPunchInArmed || (isRecording && punchInRange) || trimStartPct > 0.2 || trimEndPct < 99.8) && (
                  <div
                    style={{
                      left: `${trimStartPct}%`,
                      width: `${Math.max(0.5, trimEndPct - trimStartPct)}%`,
                    }}
                    className={`absolute inset-y-0 pointer-events-none z-10 border-y ${
                      isRecording && punchInRange
                        ? 'border-[#EF4444]/85 bg-[#EF4444]/10'
                        : isPunchInArmed
                        ? 'border-[#F59E0B]/85 bg-[#F59E0B]/10'
                        : 'border-[#38BDF8]/30'
                    }`}
                  />
                )}

                {/* Live Punch-in Progress Bar */}
                {isRecording && punchInRange && liveDuration > 0 && (
                  <div
                    style={{
                      left: `${(punchInRange.start / liveDuration) * 100}%`,
                      width: `${Math.max(
                        0,
                        Math.min(
                          ((punchInRange.end - punchInRange.start) / liveDuration) * 100,
                          (recordElapsed / liveDuration) * 100
                        )
                      )}%`,
                    }}
                    className="absolute inset-y-0 bg-[#EF4444]/25 border-r-2 border-[#EF4444] pointer-events-none z-20"
                  />
                )}

                {/* Draggable Zone Start (In) & End (Out) Handles */}
                {!isRecording && liveDuration > 0.2 && (
                  <>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setTrimDrag('start');
                      }}
                      onPointerMove={(e) => {
                        if (trimDrag !== 'start' || !trackRef.current) return;
                        e.stopPropagation();
                        const rect = trackRef.current.getBoundingClientRect();
                        const ratio = Math.max(
                          0,
                          Math.min(1, (e.clientX - rect.left) / rect.width)
                        );
                        const nextStart = Math.min(
                          selectedLiveTake.trimEnd - 0.15,
                          ratio * liveDuration
                        );
                        onUpdateTrim(
                          Math.max(0, Number(nextStart.toFixed(2))),
                          selectedLiveTake.trimEnd
                        );
                      }}
                      onPointerUp={(e) => {
                        if (trimDrag !== 'start') return;
                        e.stopPropagation();
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        setTrimDrag(null);
                      }}
                      title={`Entrée zone : ${formatTime(selectedLiveTake.trimStart)} (glisser)`}
                      style={{ left: `${trimStartPct}%` }}
                      className="absolute inset-y-0 -ml-1 w-2.5 cursor-ew-resize z-30 group flex items-center justify-center"
                    >
                      <div className="w-[3px] h-full bg-[#38BDF8]/80 group-hover:bg-[#FCD34D] rounded-l transition-colors" />
                    </div>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setTrimDrag('end');
                      }}
                      onPointerMove={(e) => {
                        if (trimDrag !== 'end' || !trackRef.current) return;
                        e.stopPropagation();
                        const rect = trackRef.current.getBoundingClientRect();
                        const ratio = Math.max(
                          0,
                          Math.min(1, (e.clientX - rect.left) / rect.width)
                        );
                        const nextEnd = Math.max(
                          selectedLiveTake.trimStart + 0.15,
                          ratio * liveDuration
                        );
                        onUpdateTrim(
                          selectedLiveTake.trimStart,
                          Math.min(liveDuration, Number(nextEnd.toFixed(2)))
                        );
                      }}
                      onPointerUp={(e) => {
                        if (trimDrag !== 'end') return;
                        e.stopPropagation();
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        }
                        setTrimDrag(null);
                      }}
                      title={`Sortie zone : ${formatTime(selectedLiveTake.trimEnd)} (glisser)`}
                      style={{ left: `${trimEndPct}%` }}
                      className="absolute inset-y-0 -ml-1.5 w-2.5 cursor-ew-resize z-30 group flex items-center justify-center"
                    >
                      <div className="w-[3px] h-full bg-[#38BDF8]/80 group-hover:bg-[#FCD34D] rounded-r transition-colors" />
                    </div>
                  </>
                )}

                {/* Activity Sparklines (Size / Move / Pointer Push) */}
                <div className="absolute inset-0 flex items-end gap-px px-1 py-1.5 pointer-events-none">
                  {activityBars.map((bar, idx) => {
                    const combined = Math.min(
                      1,
                      Math.max(bar.size, bar.move, bar.push)
                    );
                    const hPct = Math.max(8, Math.round(combined * 100));
                    const color =
                      bar.push >= bar.size &&
                      bar.push >= bar.move &&
                      bar.push > 0.15
                        ? 'bg-[#38BDF8]/75'
                        : bar.size >= bar.move
                        ? 'bg-[#0EA5E9]/60'
                        : 'bg-[#A78BFA]/60';
                    return (
                      <div
                        key={idx}
                        className={`flex-1 rounded-t-[1px] ${color}`}
                        style={{ height: `${hPct}%` }}
                      />
                    );
                  })}
                </div>

                {/* Draggable Blue Motion Burst Clips */}
                {liveDuration > 0 &&
                  motionBursts.map((burst) => {
                    const isDraggingThis = burstDrag?.burstId === burst.id;
                    const displayStart = isDraggingThis
                      ? burstDrag.previewStart
                      : burst.startTime;
                    const spanSec = Math.max(0.08, burst.endTime - burst.startTime);
                    const leftPct = Math.max(
                      0,
                      Math.min(100, (displayStart / liveDuration) * 100)
                    );
                    const widthPct = Math.max(
                      1.4,
                      Math.min(100 - leftPct, (spanSec / liveDuration) * 100)
                    );
                    const origLeftPct = Math.max(
                      0,
                      Math.min(100, (burst.startTime / liveDuration) * 100)
                    );

                    const tailSpanSec = Math.max(
                      0,
                      burst.tailEndTime - burst.endTime
                    );
                    const tailLeftPct = Math.min(100, leftPct + widthPct);
                    const tailWidthPct = Math.max(
                      0,
                      Math.min(100 - tailLeftPct, (tailSpanSec / liveDuration) * 100)
                    );

                    const fullTailEnd =
                      displayStart + (burst.tailEndTime - burst.startTime);
                    const isBridging =
                      Boolean(isDraggingThis && burstDrag?.moved) &&
                      motionBursts.some(
                        (other) =>
                          other.id !== burst.id &&
                          ((other.startTime >= displayStart + 0.02 &&
                            fullTailEnd >= other.startTime - 0.14) ||
                            (other.startTime < displayStart &&
                              other.tailEndTime >= displayStart - 0.14))
                      );

                    return (
                      <React.Fragment key={burst.id}>
                        {isDraggingThis && burstDrag.moved && (
                          <div
                            style={{
                              left: `${origLeftPct}%`,
                              width: `${Math.max(
                                1.4,
                                (spanSec / liveDuration) * 100
                              )}%`,
                            }}
                            className="absolute inset-y-1 rounded border border-dashed border-[#38BDF8]/40 bg-[#0D0F12]/40 pointer-events-none z-10"
                          />
                        )}
                        {tailWidthPct > 0.3 && (
                          <div
                            style={{
                              left: `${tailLeftPct}%`,
                              width: `${tailWidthPct}%`,
                            }}
                            title="Rebond élastique associé à ce mouvement"
                            className={`absolute inset-y-2 rounded-r bg-gradient-to-r border-t border-dashed pointer-events-none z-10 ${
                              isBridging
                                ? 'from-[#34D399]/28 to-transparent border-[#34D399]/60'
                                : 'from-[#38BDF8]/18 to-transparent border-[#38BDF8]/30'
                            }`}
                          />
                        )}
                        <div
                          onPointerDown={(e) => {
                            if (isRecording) return;
                            e.stopPropagation();
                            e.currentTarget.setPointerCapture(e.pointerId);
                            setBurstDrag({
                              burstId: burst.id,
                              origStart: burst.startTime,
                              origEnd: burst.endTime,
                              startClientX: e.clientX,
                              previewStart: burst.startTime,
                              moved: false,
                            });
                          }}
                          onPointerMove={(e) => {
                            if (
                              !burstDrag ||
                              burstDrag.burstId !== burst.id ||
                              !trackRef.current
                            )
                              return;
                            e.stopPropagation();
                            const dxPx = e.clientX - burstDrag.startClientX;
                            const moved = burstDrag.moved || Math.abs(dxPx) >= 3;
                            const rect = trackRef.current.getBoundingClientRect();
                            const deltaSec = (dxPx / Math.max(1, rect.width)) * liveDuration;
                            const maxStart = Math.max(
                              0,
                              liveDuration - (burstDrag.origEnd - burstDrag.origStart)
                            );
                            const nextStart = Math.max(
                              0,
                              Math.min(maxStart, burstDrag.origStart + deltaSec)
                            );
                            setBurstDrag({
                              ...burstDrag,
                              moved,
                              previewStart: nextStart,
                            });
                          }}
                          onPointerUp={(e) => {
                            if (!burstDrag || burstDrag.burstId !== burst.id)
                              return;
                            e.stopPropagation();
                            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                              e.currentTarget.releasePointerCapture(e.pointerId);
                            }
                            if (burstDrag.moved) {
                              onMoveBurst(
                                selectedLiveTake.id,
                                burstDrag.origStart,
                                burstDrag.origEnd,
                                burstDrag.previewStart
                              );
                            } else {
                              handleTrackPointer(e.clientX);
                            }
                            setBurstDrag(null);
                          }}
                          title="Glissez horizontalement pour déplacer ce mouvement et créer une transition fluide"
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute inset-y-1 rounded border transition-colors z-20 cursor-grab active:cursor-grabbing ${
                            isBridging
                              ? 'border-[#34D399] bg-[#34D399]/20 ring-1 ring-[#34D399]/60'
                              : isDraggingThis && burstDrag.moved
                              ? 'border-[#38BDF8] bg-[#0EA5E9]/30 ring-1 ring-[#38BDF8]/60'
                              : 'border-[#38BDF8]/50 bg-[#0EA5E9]/12 hover:bg-[#0EA5E9]/22 hover:border-[#38BDF8]/80'
                          }`}
                        >
                          <div
                            className={`h-[3px] w-full rounded-t ${
                              isBridging ? 'bg-[#34D399]' : 'bg-[#38BDF8]/80'
                            }`}
                          />
                          {isDraggingThis && burstDrag.moved && (
                            <span
                              className={`absolute -top-0.5 left-1/2 -translate-x-1/2 -translate-y-full px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums text-white whitespace-nowrap shadow ${
                                isBridging ? 'bg-[#059669]' : 'bg-[#0EA5E9]'
                              }`}
                            >
                              {formatTime(burstDrag.previewStart)}
                              {isBridging ? ' · Transition' : ''}
                            </span>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}

                <div
                  className="absolute inset-y-0 w-[2px] bg-[#F4F6F8] z-30 pointer-events-none"
                  style={{ left: `${livePlayheadPct}%` }}
                >
                  <div className="w-2.5 h-2.5 -ml-[4px] bg-[#0EA5E9] rounded-xs border border-white" />
                </div>
              </>
            )}
          </div>

          {selectedLiveTake && liveDuration > 0.2 && (
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#9AA4B2]">
              <span className="whitespace-nowrap shrink-0">Zone In / Out</span>
              <div className="flex items-center gap-2 flex-1 min-w-[110px]">
                <span className="font-mono tabular-nums w-12">
                  {formatTime(selectedLiveTake.trimStart)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, selectedLiveTake.trimEnd - 0.1)}
                  step={0.02}
                  value={selectedLiveTake.trimStart}
                  onChange={(e) =>
                    onUpdateTrim(
                      parseFloat(e.target.value),
                      selectedLiveTake.trimEnd
                    )
                  }
                  className="studio-slider"
                />
              </div>
              <div className="flex items-center gap-2 flex-1 min-w-[110px]">
                <input
                  type="range"
                  min={Math.min(liveDuration, selectedLiveTake.trimStart + 0.1)}
                  max={liveDuration}
                  step={0.02}
                  value={selectedLiveTake.trimEnd}
                  onChange={(e) =>
                    onUpdateTrim(
                      selectedLiveTake.trimStart,
                      parseFloat(e.target.value)
                    )
                  }
                  className="studio-slider"
                />
                <span className="font-mono tabular-nums w-12 text-right">
                  {formatTime(selectedLiveTake.trimEnd)}
                </span>
              </div>

              <button
                type="button"
                disabled={isRecording}
                onClick={() => {
                  const zoneLen = Math.min(2.0, liveDuration);
                  const start = Math.max(
                    0,
                    Math.min(liveDuration - zoneLen, playheadTime)
                  );
                  const end = Math.min(liveDuration, start + zoneLen);
                  onUpdateTrim(
                    Number(start.toFixed(2)),
                    Number(end.toFixed(2))
                  );
                }}
                title="Place une zone d'enregistrement de 2s à la position du curseur"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#0D0F12] border border-[#232832] hover:border-[#F59E0B]/60 text-[#D1D5DB] hover:text-[#FCD34D] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
              >
                <Crosshair className="w-3 h-3" />
                Zone ici (2s)
              </button>

              {/* Timeline Duration Resize (-1s / input / +1s) */}
              <div className="flex items-center gap-1 bg-[#0D0F12] p-0.5 rounded border border-[#232832] shrink-0">
                <span className="px-1.5 text-[10px] text-[#6B7280] whitespace-nowrap">
                  Durée
                </span>
                <button
                  type="button"
                  disabled={isRecording || liveDuration <= 0.5}
                  onClick={() =>
                    onResizeTakeDuration(
                      selectedLiveTake.id,
                      Math.max(0.5, Number((liveDuration - 1).toFixed(2)))
                    )
                  }
                  title="Raccourcir la timeline de 1s"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-mono text-[#9AA4B2] hover:text-[#F4F6F8] hover:bg-[#232832] rounded transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Minus className="w-2.5 h-2.5" />
                  1s
                </button>
                <input
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  disabled={isRecording}
                  value={Number(liveDuration.toFixed(2))}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) {
                      onResizeTakeDuration(
                        selectedLiveTake.id,
                        Math.max(0.5, Math.min(60, v))
                      );
                    }
                  }}
                  title="Durée totale de la piste en secondes (0.5 à 60s)"
                  className="w-12 bg-[#14171C] border border-[#232832] rounded px-1 py-0.5 text-[11px] font-mono tabular-nums text-center text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9] disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={isRecording || liveDuration >= 60}
                  onClick={() =>
                    onResizeTakeDuration(
                      selectedLiveTake.id,
                      Math.min(60, Number((liveDuration + 1).toFixed(2)))
                    )
                  }
                  title="Allonger la timeline de 1s"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-mono text-[#9AA4B2] hover:text-[#F4F6F8] hover:bg-[#232832] rounded transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-2.5 h-2.5" />
                  1s
                </button>
              </div>

              {(selectedLiveTake.trimStart > 0.05 ||
                selectedLiveTake.trimEnd < liveDuration - 0.05) && (
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => onCropTakeToTrim(selectedLiveTake.id)}
                  title="Raccourcit définitivement la piste à la zone In / Out"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#0D0F12] border border-[#232832] hover:border-[#38BDF8]/50 text-[#D1D5DB] hover:text-[#38BDF8] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                >
                  <Crop className="w-3 h-3" />
                  Couper hors zone
                </button>
              )}

              {motionBursts.length >= 2 && (
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => onCompactBursts(selectedLiveTake.id)}
                  title="Supprime les longues pauses entre les barres bleues"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#0D0F12] border border-[#232832] hover:border-[#38BDF8]/50 text-[#D1D5DB] hover:text-[#38BDF8] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                >
                  <Minimize2 className="w-3 h-3" />
                  Resserrer les pauses
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        /* Keyframes Multi-Track Timeline */
        <div className="flex rounded-md border border-[#232832] bg-[#0D0F12] overflow-hidden select-none">
          {/* Track Labels Column */}
          <div className="w-[144px] shrink-0 border-r border-[#232832] divide-y divide-[#232832] bg-[#111419]">
            {[
              {
                key: 'box' as const,
                label: 'Cadre (Pos/Taille)',
                color: 'bg-[#A78BFA]',
              },
              {
                key: 'hand' as const,
                label: 'Cercle de la main',
                color: 'bg-[#38BDF8]',
              },
              {
                key: 'letters' as const,
                label: 'Points H/C/B',
                color: 'bg-[#34D399]',
              },
            ].map((row) => (
              <div
                key={row.key}
                className="h-7 px-2.5 flex items-center justify-between gap-1.5 text-[11px] text-[#D1D5DB]"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className={`w-1.5 h-1.5 rounded-full ${row.color}`} />
                  <span className="truncate">{row.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onAddKeyframe(row.key)}
                  title={`Ajouter une image clé sur ${row.label}`}
                  className="p-0.5 text-[#9AA4B2] hover:text-[#F4F6F8] rounded hover:bg-[#232832] cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          {/* Scrubbable Keyframe Tracks Grid */}
          <div
            ref={kfTracksRef}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).dataset.kfDiamond) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              onScrubStateChange?.(true);
              handleKfTrackPointer(e.clientX);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) {
                handleKfTrackPointer(e.clientX);
              }
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              onScrubStateChange?.(false);
            }}
            className="relative flex-1 divide-y divide-[#232832] cursor-ew-resize"
          >
            {/* Box Keyframes Row */}
            <div className="relative h-7">
              {keyframeProject.boxKeyframes.map((kf) => {
                const isDraggingThis =
                  kfDrag?.track === 'box' && kfDrag.id === kf.id;
                const displayT = isDraggingThis ? kfDrag.previewTime : kf.time;
                const leftPct =
                  keyframeProject.duration > 0
                    ? Math.min(100, Math.max(0, (displayT / keyframeProject.duration) * 100))
                    : 0;
                const isSel = selectedKf?.track === 'box' && selectedKf.id === kf.id;
                return (
                  <button
                    key={kf.id}
                    type="button"
                    data-kf-diamond="true"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setKfDrag({
                        track: 'box',
                        id: kf.id,
                        origTime: kf.time,
                        startClientX: e.clientX,
                        previewTime: kf.time,
                        moved: false,
                      });
                    }}
                    onPointerMove={(e) => {
                      if (
                        !kfDrag ||
                        kfDrag.track !== 'box' ||
                        kfDrag.id !== kf.id ||
                        !kfTracksRef.current
                      )
                        return;
                      e.stopPropagation();
                      const dx = e.clientX - kfDrag.startClientX;
                      const moved = kfDrag.moved || Math.abs(dx) >= 3;
                      const rect = kfTracksRef.current.getBoundingClientRect();
                      const deltaSec =
                        (dx / Math.max(1, rect.width)) * keyframeProject.duration;
                      const nextT = Math.max(
                        0,
                        Math.min(keyframeProject.duration, kfDrag.origTime + deltaSec)
                      );
                      setKfDrag({
                        ...kfDrag,
                        moved,
                        previewTime: Number(nextT.toFixed(3)),
                      });
                    }}
                    onPointerUp={(e) => {
                      if (!kfDrag || kfDrag.track !== 'box' || kfDrag.id !== kf.id)
                        return;
                      e.stopPropagation();
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      setSelectedKf({ track: 'box', id: kf.id });
                      if (kfDrag.moved) {
                        onMoveKeyframe('box', kf.id, kfDrag.previewTime);
                        onScrub(kfDrag.previewTime, true);
                      } else {
                        onScrub(kf.time, true);
                      }
                      setKfDrag(null);
                    }}
                    title={`Cadre · ${formatTime(displayT)} (glisser pour déplacer)`}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border cursor-ew-resize transition-transform z-10 ${
                      isSel || isDraggingThis
                        ? 'bg-white border-[#A78BFA] scale-125'
                        : 'bg-[#A78BFA] border-[#0D0F12] hover:scale-125'
                    }`}
                  />
                );
              })}
            </div>

            {/* Hand Circle Keyframes Row */}
            <div className="relative h-7">
              {keyframeProject.handKeyframes.map((kf) => {
                const isDraggingThis =
                  kfDrag?.track === 'hand' && kfDrag.id === kf.id;
                const displayT = isDraggingThis ? kfDrag.previewTime : kf.time;
                const leftPct =
                  keyframeProject.duration > 0
                    ? Math.min(100, Math.max(0, (displayT / keyframeProject.duration) * 100))
                    : 0;
                const isSel = selectedKf?.track === 'hand' && selectedKf.id === kf.id;
                return (
                  <button
                    key={kf.id}
                    type="button"
                    data-kf-diamond="true"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setKfDrag({
                        track: 'hand',
                        id: kf.id,
                        origTime: kf.time,
                        startClientX: e.clientX,
                        previewTime: kf.time,
                        moved: false,
                      });
                    }}
                    onPointerMove={(e) => {
                      if (
                        !kfDrag ||
                        kfDrag.track !== 'hand' ||
                        kfDrag.id !== kf.id ||
                        !kfTracksRef.current
                      )
                        return;
                      e.stopPropagation();
                      const dx = e.clientX - kfDrag.startClientX;
                      const moved = kfDrag.moved || Math.abs(dx) >= 3;
                      const rect = kfTracksRef.current.getBoundingClientRect();
                      const deltaSec =
                        (dx / Math.max(1, rect.width)) * keyframeProject.duration;
                      const nextT = Math.max(
                        0,
                        Math.min(keyframeProject.duration, kfDrag.origTime + deltaSec)
                      );
                      setKfDrag({
                        ...kfDrag,
                        moved,
                        previewTime: Number(nextT.toFixed(3)),
                      });
                    }}
                    onPointerUp={(e) => {
                      if (!kfDrag || kfDrag.track !== 'hand' || kfDrag.id !== kf.id)
                        return;
                      e.stopPropagation();
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      setSelectedKf({ track: 'hand', id: kf.id });
                      if (kfDrag.moved) {
                        onMoveKeyframe('hand', kf.id, kfDrag.previewTime);
                        onScrub(kfDrag.previewTime, true);
                      } else {
                        onScrub(kf.time, true);
                      }
                      setKfDrag(null);
                    }}
                    title={`Cercle Main · ${formatTime(displayT)} (glisser pour déplacer)`}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border cursor-ew-resize transition-transform z-10 ${
                      isSel || isDraggingThis
                        ? 'bg-white border-[#38BDF8] scale-125'
                        : 'bg-[#38BDF8] border-[#0D0F12] hover:scale-125'
                    }`}
                  />
                );
              })}
            </div>

            {/* Letter Points Keyframes Row */}
            <div className="relative h-7">
              {keyframeProject.letterKeyframes.map((kf) => {
                const isDraggingThis =
                  kfDrag?.track === 'letters' && kfDrag.id === kf.id;
                const displayT = isDraggingThis ? kfDrag.previewTime : kf.time;
                const leftPct =
                  keyframeProject.duration > 0
                    ? Math.min(100, Math.max(0, (displayT / keyframeProject.duration) * 100))
                    : 0;
                const isSel =
                  selectedKf?.track === 'letters' && selectedKf.id === kf.id;
                return (
                  <button
                    key={kf.id}
                    type="button"
                    data-kf-diamond="true"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setKfDrag({
                        track: 'letters',
                        id: kf.id,
                        origTime: kf.time,
                        startClientX: e.clientX,
                        previewTime: kf.time,
                        moved: false,
                      });
                    }}
                    onPointerMove={(e) => {
                      if (
                        !kfDrag ||
                        kfDrag.track !== 'letters' ||
                        kfDrag.id !== kf.id ||
                        !kfTracksRef.current
                      )
                        return;
                      e.stopPropagation();
                      const dx = e.clientX - kfDrag.startClientX;
                      const moved = kfDrag.moved || Math.abs(dx) >= 3;
                      const rect = kfTracksRef.current.getBoundingClientRect();
                      const deltaSec =
                        (dx / Math.max(1, rect.width)) * keyframeProject.duration;
                      const nextT = Math.max(
                        0,
                        Math.min(keyframeProject.duration, kfDrag.origTime + deltaSec)
                      );
                      setKfDrag({
                        ...kfDrag,
                        moved,
                        previewTime: Number(nextT.toFixed(3)),
                      });
                    }}
                    onPointerUp={(e) => {
                      if (
                        !kfDrag ||
                        kfDrag.track !== 'letters' ||
                        kfDrag.id !== kf.id
                      )
                        return;
                      e.stopPropagation();
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                      setSelectedKf({ track: 'letters', id: kf.id });
                      if (kfDrag.moved) {
                        onMoveKeyframe('letters', kf.id, kfDrag.previewTime);
                        onScrub(kfDrag.previewTime, true);
                      } else {
                        onScrub(kf.time, true);
                      }
                      setKfDrag(null);
                    }}
                    title={`Points Lettres · ${formatTime(displayT)} (glisser pour déplacer)`}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border cursor-ew-resize transition-transform z-10 ${
                      isSel || isDraggingThis
                        ? 'bg-white border-[#34D399] scale-125'
                        : 'bg-[#34D399] border-[#0D0F12] hover:scale-125'
                    }`}
                  />
                );
              })}
            </div>

            {/* Playhead Needle across all 3 tracks */}
            <div
              className="absolute inset-y-0 w-[2px] bg-[#F4F6F8] z-20 pointer-events-none"
              style={{ left: `${kfPlayheadPct}%` }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-[#0EA5E9] rounded-xs border border-white" />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
