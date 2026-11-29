import React from 'react';
import { resolveFrets, TUNINGS } from '../data/scoreTabData';
import { ArrangementMode, MeasureData, PieceSystemDef, TabEvent, TuningId } from '../types/tab';

interface TabStaffProps {
  measures: MeasureData[];
  systems: PieceSystemDef[];
  tempo: number;
  mode: ArrangementMode;
  tuning: TuningId;
  activeMeasureNumber: number;
  selectedEventId: string | null;
  playingBeat: { measure: number; beat: number } | null;
  onSelectMeasure: (measureNumber: number) => void;
  onSelectEvent: (measure: MeasureData, event: TabEvent) => void;
}

const STRING_SPACING = 15;
const STAFF_HEIGHT = STRING_SPACING * 5; // 75px between string 0 and string 5
const TOP_PAD = 42; // room for section markers + chord names
const BOTTOM_PAD = 28; // room for rhythmic stems + articulations

interface SingleStaffRowProps {
  systemMeasures: MeasureData[];
  totalMeasures: number;
  track: 'solo' | 'harmony' | 'lead';
  trackLabel?: string;
  tuning: TuningId;
  showSectionHeaders: boolean;
  activeMeasureNumber: number;
  selectedEventId: string | null;
  playingBeat: { measure: number; beat: number } | null;
  onSelectMeasure: (measureNumber: number) => void;
  onSelectEvent: (measure: MeasureData, event: TabEvent) => void;
}

const SingleStaffRow: React.FC<SingleStaffRowProps> = ({
  systemMeasures,
  totalMeasures,
  track,
  trackLabel,
  tuning,
  showSectionHeaders,
  activeMeasureNumber,
  selectedEventId,
  playingBeat,
  onSelectMeasure,
  onSelectEvent,
}) => {
  const stringNames = TUNINGS[tuning].stringNames;
  const clefWidth = 42;
  const measureWidth = 264;
  const totalWidth = clefWidth + systemMeasures.length * measureWidth;
  const totalHeight = TOP_PAD + STAFF_HEIGHT + BOTTOM_PAD;

  const getEvents = (m: MeasureData): TabEvent[] => {
    if (track === 'harmony') return m.harmonyEvents;
    if (track === 'lead') return m.leadEvents;
    return m.soloEvents;
  };

  return (
    <div className="w-full overflow-x-auto">
      {trackLabel && (
        <div className="mb-1 text-xs font-medium text-[#57534E] tracking-wide">
          {trackLabel}
        </div>
      )}
      <svg
        viewBox={`0 0 ${totalWidth} ${totalHeight}`}
        className="w-full min-w-[780px] h-auto select-none"
        role="img"
        aria-label={`Portée tablature mesures ${systemMeasures[0].number} à ${systemMeasures[systemMeasures.length - 1].number}`}
      >
        {/* TAB Clef column */}
        <g>
          {/* Left closing vertical barline */}
          <line
            x1={1}
            y1={TOP_PAD}
            x2={1}
            y2={TOP_PAD + STAFF_HEIGHT}
            stroke="#1C1917"
            strokeWidth={2}
          />
          {stringNames.map((name, sIdx) => {
            const y = TOP_PAD + sIdx * STRING_SPACING;
            return (
              <g key={sIdx}>
                <line
                  x1={1}
                  y1={y}
                  x2={totalWidth - 1}
                  y2={y}
                  stroke="#D6D0C4"
                  strokeWidth={1}
                />
                <text
                  x={10}
                  y={y + 3.5}
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill="#78716C"
                >
                  {name}
                </text>
              </g>
            );
          })}
          {/* Vertical TAB letters */}
          {['T', 'A', 'B'].map((ch, idx) => (
            <text
              key={ch}
              x={27}
              y={TOP_PAD + 17 + idx * 22}
              fontSize="13"
              fontFamily="Fraunces, Georgia, serif"
              fontWeight="600"
              fill="#44403C"
              textAnchor="middle"
            >
              {ch}
            </text>
          ))}
          {/* Time signature 4/4 on measure 1 */}
          {systemMeasures[0].number === 1 && (
            <g>
              <text
                x={38}
                y={TOP_PAD + 30}
                fontSize="14"
                fontFamily="Fraunces, Georgia, serif"
                fontWeight="600"
                fill="#1C1917"
                textAnchor="middle"
              >
                4
              </text>
              <text
                x={38}
                y={TOP_PAD + 56}
                fontSize="14"
                fontFamily="Fraunces, Georgia, serif"
                fontWeight="600"
                fill="#1C1917"
                textAnchor="middle"
              >
                4
              </text>
            </g>
          )}
        </g>

        {/* Measures */}
        {systemMeasures.map((measure, mIdx) => {
          const x0 = clefWidth + mIdx * measureWidth;
          const isSelectedMeasure = measure.number === activeMeasureNumber;
          const isPlayingMeasure = playingBeat?.measure === measure.number;
          const events = getEvents(measure);
          const innerPadLeft = 18;
          const usableWidth = measureWidth - innerPadLeft - 12;
          const badgeWidth = measure.section ? Math.max(20, measure.section.length * 7 + 10) : 0;

          const beatToX = (beat: number) => x0 + innerPadLeft + (beat / 4) * usableWidth;

          return (
            <g key={measure.number}>
              {/* Active / playing measure subtle background tint */}
              {(isSelectedMeasure || isPlayingMeasure) && (
                <rect
                  x={x0 + 1}
                  y={TOP_PAD - 3}
                  width={measureWidth - 2}
                  height={STAFF_HEIGHT + 6}
                  fill={isPlayingMeasure ? 'rgba(154, 52, 18, 0.06)' : 'rgba(28, 25, 23, 0.028)'}
                  rx={2}
                />
              )}

              {/* Clickable measure hit area */}
              <rect
                x={x0}
                y={TOP_PAD - 18}
                width={measureWidth}
                height={STAFF_HEIGHT + 36}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => onSelectMeasure(measure.number)}
              />

              {/* Section marker [Intro] / [A1] / [B] / [Solo] / [A3] */}
              {showSectionHeaders && measure.section && (
                <g transform={`translate(${x0 + 6}, 3)`}>
                  <rect
                    x={0}
                    y={0}
                    width={badgeWidth}
                    height={18}
                    rx={2}
                    fill="#1C1917"
                  />
                  <text
                    x={badgeWidth / 2}
                    y={13}
                    fontSize="10.5"
                    fontFamily="Fraunces, Georgia, serif"
                    fontWeight="600"
                    fill="#FAF8F3"
                    textAnchor="middle"
                  >
                    {measure.section}
                  </text>
                </g>
              )}

              {/* Measure number */}
              <text
                x={x0 + (showSectionHeaders && measure.section ? badgeWidth + 12 : 7)}
                y={16}
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="500"
                fill={isSelectedMeasure ? '#9A3412' : '#78716C'}
              >
                {measure.number}
              </text>

              {/* Double barline before new section */}
              {measure.section && measure.number > 1 && (
                <line
                  x1={x0 - 3}
                  y1={TOP_PAD}
                  x2={x0 - 3}
                  y2={TOP_PAD + STAFF_HEIGHT}
                  stroke="#44403C"
                  strokeWidth={1}
                />
              )}

              {/* Measure start barline */}
              <line
                x1={x0}
                y1={TOP_PAD}
                x2={x0}
                y2={TOP_PAD + STAFF_HEIGHT}
                stroke="#44403C"
                strokeWidth={1.2}
              />

              {/* End barline on last measure of system */}
              {mIdx === systemMeasures.length - 1 && (
                <g>
                  <line
                    x1={x0 + measureWidth - 1}
                    y1={TOP_PAD}
                    x2={x0 + measureWidth - 1}
                    y2={TOP_PAD + STAFF_HEIGHT}
                    stroke="#1C1917"
                    strokeWidth={measure.number === totalMeasures ? 2.6 : 1.3}
                  />
                  {measure.number === totalMeasures && (
                    <line
                      x1={x0 + measureWidth - 5}
                      y1={TOP_PAD}
                      x2={x0 + measureWidth - 5}
                      y2={TOP_PAD + STAFF_HEIGHT}
                      stroke="#1C1917"
                      strokeWidth={1}
                    />
                  )}
                </g>
              )}

              {/* Playback cursor */}
              {isPlayingMeasure && playingBeat && (
                <line
                  x1={beatToX(playingBeat.beat)}
                  y1={TOP_PAD - 8}
                  x2={beatToX(playingBeat.beat)}
                  y2={TOP_PAD + STAFF_HEIGHT + 14}
                  stroke="#9A3412"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              )}

              {/* Events in measure */}
              {events.map((ev) => {
                const cx = beatToX(ev.beat);
                const frets = resolveFrets(ev, tuning);
                const isSelectedEv = selectedEventId === ev.id;
                const isPlayingEv =
                  isPlayingMeasure &&
                  playingBeat !== null &&
                  playingBeat.beat >= ev.beat - 0.05 &&
                  playingBeat.beat < ev.beat + ev.durationBeats - 0.02;

                const stemYTop = TOP_PAD + STAFF_HEIGHT + 5;
                const stemYBottom =
                  ev.durationSymbol === 'w'
                    ? stemYTop
                    : ev.durationSymbol === 'h'
                      ? stemYTop + 9
                      : stemYTop + 14;

                return (
                  <g
                    key={ev.id}
                    className="cursor-pointer group"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEvent(measure, ev);
                    }}
                  >
                    {/* Chord symbol above staff */}
                    {ev.chordName && (
                      <text
                        x={cx}
                        y={32}
                        fontSize="11.5"
                        fontFamily="Fraunces, Georgia, serif"
                        fontWeight="600"
                        fill={isPlayingEv || isSelectedEv ? '#9A3412' : '#1C1917'}
                        textAnchor="start"
                      >
                        {ev.chordName}
                      </text>
                    )}

                    {/* Articulation label (arco, pizz., 8vb) */}
                    {ev.articulation && (
                      <text
                        x={cx}
                        y={TOP_PAD + STAFF_HEIGHT + 24}
                        fontSize="9.5"
                        fontFamily="Fraunces, Georgia, serif"
                        fontStyle="italic"
                        fill="#57534E"
                      >
                        {ev.articulation}
                      </text>
                    )}

                    {/* Whole rest symbol if measure has no notes in this track */}
                    {ev.isRest ? (
                      <g>
                        <rect
                          x={x0 + measureWidth / 2 - 7}
                          y={TOP_PAD + STRING_SPACING * 2 - 4}
                          width={14}
                          height={5}
                          fill="#78716C"
                        />
                      </g>
                    ) : (
                      <>
                        {/* Vertical selection/hover hit zone */}
                        <rect
                          x={cx - 8}
                          y={TOP_PAD - 4}
                          width={16}
                          height={STAFF_HEIGHT + 8}
                          rx={3}
                          fill={
                            isPlayingEv
                              ? 'rgba(154, 52, 18, 0.14)'
                              : isSelectedEv
                                ? 'rgba(30, 58, 138, 0.10)'
                                : 'transparent'
                          }
                          className="group-hover:fill-[#1C1917]/5 transition-colors"
                        />

                        {/* Fret numbers on each string */}
                        {frets.map((fret, sIdx) => {
                          if (fret === null) return null;
                          const cy = TOP_PAD + sIdx * STRING_SPACING;
                          const fretStr = String(fret);
                          const boxW = fretStr.length > 1 ? 14 : 10;
                          return (
                            <g key={sIdx}>
                              <rect
                                x={cx - boxW / 2}
                                y={cy - 6}
                                width={boxW}
                                height={12}
                                fill={isPlayingEv ? '#F7EAE3' : '#FFFFFF'}
                                rx={1.5}
                              />
                              <text
                                x={cx}
                                y={cy + 3.8}
                                fontSize="11"
                                fontFamily="IBM Plex Mono, monospace"
                                fontWeight="600"
                                fill={isPlayingEv ? '#9A3412' : isSelectedEv ? '#1E3A8A' : '#1C1917'}
                                textAnchor="middle"
                              >
                                {fretStr}
                              </text>
                            </g>
                          );
                        })}

                        {/* Rhythmic stem below staff */}
                        {ev.durationSymbol === 'w' ? (
                          <ellipse
                            cx={cx}
                            cy={stemYTop + 5}
                            rx={4.5}
                            ry={3}
                            fill="none"
                            stroke="#57534E"
                            strokeWidth={1.3}
                          />
                        ) : (
                          <g>
                            <line
                              x1={cx}
                              y1={stemYTop}
                              x2={cx}
                              y2={stemYBottom}
                              stroke={ev.durationSymbol === 'h' ? '#78716C' : '#44403C'}
                              strokeWidth={1.2}
                            />
                            {ev.durationSymbol === 'h' && (
                              <circle
                                cx={cx}
                                cy={stemYBottom + 2}
                                r={2.2}
                                fill="none"
                                stroke="#78716C"
                                strokeWidth={1.2}
                              />
                            )}
                            {(ev.durationSymbol === '8' || ev.durationSymbol === '8t') && (
                              <line
                                x1={cx}
                                y1={stemYBottom}
                                x2={cx + 8}
                                y2={stemYBottom}
                                stroke="#44403C"
                                strokeWidth={1.8}
                              />
                            )}
                            {ev.durationSymbol === '16' && (
                              <>
                                <line
                                  x1={cx}
                                  y1={stemYBottom}
                                  x2={cx + 7}
                                  y2={stemYBottom}
                                  stroke="#44403C"
                                  strokeWidth={1.6}
                                />
                                <line
                                  x1={cx}
                                  y1={stemYBottom - 3.5}
                                  x2={cx + 7}
                                  y2={stemYBottom - 3.5}
                                  stroke="#44403C"
                                  strokeWidth={1.6}
                                />
                              </>
                            )}
                          </g>
                        )}
                      </>
                    )}
                  </g>
                );
              })}

              {/* Triplet "3" brackets when lead measure uses triplets */}
              {track === 'lead' && measure.leadEvents.some((ev) => ev.tripletGroup) && (
                <g>
                  {[0, 2, 3].map((startBeat) => {
                    const xStart = beatToX(startBeat) - 2;
                    const xEnd = beatToX(startBeat + 2 / 3) + 6;
                    const yBr = TOP_PAD + STAFF_HEIGHT + 24;
                    return (
                      <g key={startBeat}>
                        <line x1={xStart} y1={yBr} x2={xEnd} y2={yBr} stroke="#78716C" strokeWidth={0.9} />
                        <text
                          x={(xStart + xEnd) / 2}
                          y={yBr + 8}
                          fontSize="8.5"
                          fontFamily="IBM Plex Mono, monospace"
                          fill="#57534E"
                          textAnchor="middle"
                        >
                          3
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const TabStaff: React.FC<TabStaffProps> = ({
  measures,
  systems,
  tempo,
  mode,
  tuning,
  activeMeasureNumber,
  selectedEventId,
  playingBeat,
  onSelectMeasure,
  onSelectEvent,
}) => {
  const totalMeasures = measures.length;

  return (
    <div className="space-y-6">
      {systems.map((sys) => {
        const items = measures.filter(
          (m) => m.number >= sys.startMeasure && m.number <= sys.endMeasure
        );
        if (items.length === 0) return null;

        return (
          <section
            key={sys.id}
            id={sys.anchorId}
            className="bg-white border border-[#E2DDD2] rounded-lg p-5 sm:p-6 print-break-inside-avoid"
          >
            <div className="flex items-baseline justify-between gap-4 mb-3 pb-2 border-b border-[#EFECE4]">
              <h2 className="font-display text-base font-semibold text-[#1C1917] tracking-tight">
                {sys.title}
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#78716C] whitespace-nowrap shrink-0">
                4/4 · ♩ = {tempo}
              </span>
            </div>

            {mode === 'duo' ? (
              <div className="space-y-4">
                <SingleStaffRow
                  systemMeasures={items}
                  totalMeasures={totalMeasures}
                  track="harmony"
                  trackLabel="Guitare 1 — Harmonie (Accords)"
                  tuning={tuning}
                  showSectionHeaders={true}
                  activeMeasureNumber={activeMeasureNumber}
                  selectedEventId={selectedEventId}
                  playingBeat={playingBeat}
                  onSelectMeasure={onSelectMeasure}
                  onSelectEvent={onSelectEvent}
                />
                <div className="border-t border-dashed border-[#E8E3D9] pt-3">
                  <SingleStaffRow
                    systemMeasures={items}
                    totalMeasures={totalMeasures}
                    track="lead"
                    trackLabel="Guitare 2 — Mélodie & Ligne"
                    tuning={tuning}
                    showSectionHeaders={false}
                    activeMeasureNumber={activeMeasureNumber}
                    selectedEventId={selectedEventId}
                    playingBeat={playingBeat}
                    onSelectMeasure={onSelectMeasure}
                    onSelectEvent={onSelectEvent}
                  />
                </div>
              </div>
            ) : (
              <SingleStaffRow
                systemMeasures={items}
                totalMeasures={totalMeasures}
                track={mode}
                tuning={tuning}
                showSectionHeaders={true}
                activeMeasureNumber={activeMeasureNumber}
                selectedEventId={selectedEventId}
                playingBeat={playingBeat}
                onSelectMeasure={onSelectMeasure}
                onSelectEvent={onSelectEvent}
              />
            )}
          </section>
        );
      })}
    </div>
  );
};
