import React from 'react';
import { Volume2 } from 'lucide-react';
import { TUNINGS } from '../data/scoreTabData';
import { ChordVoicingInfo, GuitarTone, MeasureData, StringFrets, TuningId } from '../types/tab';
import { guitarSynth } from '../audio/guitarSynth';

interface ChordDiagramSvgProps {
  frets: StringFrets;
  tuning: TuningId;
}

const ChordDiagramSvg: React.FC<ChordDiagramSvgProps> = ({ frets, tuning }) => {
  // frets is [e(0), B(1), G(2), D(3), A(4), E(5)]
  // Diagram columns left-to-right are string 5 (low E/D) to string 0 (high e)
  const numericFrets = frets.filter((x): x is number => x !== null && x > 0);
  const minFret = numericFrets.length > 0 ? Math.min(...numericFrets) : 1;
  const maxFret = numericFrets.length > 0 ? Math.max(...numericFrets) : 4;
  const startFret = maxFret <= 4 ? 1 : minFret;
  const fretSpan = 4;

  const leftPad = 24;
  const topPad = 22;
  const strGap = 15;
  const fretGap = 18;
  const width = leftPad + strGap * 5 + 16;
  const height = topPad + fretGap * fretSpan + 22;
  const stringNames = [...TUNINGS[tuning].stringNames].reverse(); // low to high

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0">
      {/* Nut or base fret label */}
      {startFret === 1 ? (
        <line
          x1={leftPad}
          y1={topPad}
          x2={leftPad + strGap * 5}
          y2={topPad}
          stroke="#1C1917"
          strokeWidth={3.5}
        />
      ) : (
        <text
          x={leftPad - 7}
          y={topPad + fretGap * 0.72}
          fontSize="10"
          fontFamily="IBM Plex Mono, monospace"
          fontWeight="600"
          fill="#57534E"
          textAnchor="end"
        >
          {startFret}fr
        </text>
      )}

      {/* Horizontal fret wires */}
      {Array.from({ length: fretSpan + 1 }).map((_, fIdx) => (
        <line
          key={fIdx}
          x1={leftPad}
          y1={topPad + fIdx * fretGap}
          x2={leftPad + strGap * 5}
          y2={topPad + fIdx * fretGap}
          stroke="#CFC8B8"
          strokeWidth={1}
        />
      ))}

      {/* Vertical strings (col 0 = string 5 low E, col 5 = string 0 high e) */}
      {Array.from({ length: 6 }).map((_, col) => {
        const sIdx = 5 - col;
        const x = leftPad + col * strGap;
        const fret = frets[sIdx];
        const isOpen = fret === 0;
        const isMuted = fret === null;

        return (
          <g key={col}>
            <line
              x1={x}
              y1={topPad}
              x2={x}
              y2={topPad + fretSpan * fretGap}
              stroke="#A8A092"
              strokeWidth={1 + (5 - col) * 0.14}
            />

            {/* Top X / O indicator */}
            {isMuted && (
              <text
                x={x}
                y={topPad - 7}
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fill="#78716C"
                textAnchor="middle"
              >
                ×
              </text>
            )}
            {isOpen && (
              <circle
                cx={x}
                cy={topPad - 10}
                r={3.4}
                fill="none"
                stroke="#1C1917"
                strokeWidth={1.3}
              />
            )}

            {/* Finger dot */}
            {fret !== null && fret > 0 && (
              <g>
                <circle
                  cx={x}
                  cy={topPad + (fret - startFret + 0.5) * fretGap}
                  r={5.5}
                  fill="#9A3412"
                />
                <text
                  x={x}
                  y={topPad + (fret - startFret + 0.5) * fretGap + 3}
                  fontSize="8"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill="#FFFFFF"
                  textAnchor="middle"
                >
                  {fret}
                </text>
              </g>
            )}

            {/* String name at bottom */}
            <text
              x={x}
              y={topPad + fretSpan * fretGap + 14}
              fontSize="9"
              fontFamily="IBM Plex Mono, monospace"
              fill="#78716C"
              textAnchor="middle"
            >
              {stringNames[col]}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

interface ChordInspectorProps {
  measure: MeasureData;
  totalMeasures: number;
  tuning: TuningId;
  tone: GuitarTone;
  selectedChordName: string | null;
  onSelectChord: (chordName: string) => void;
  onPrevMeasure: () => void;
  onNextMeasure: () => void;
}

export const ChordInspector: React.FC<ChordInspectorProps> = ({
  measure,
  totalMeasures,
  tuning,
  tone,
  selectedChordName,
  onSelectChord,
  onPrevMeasure,
  onNextMeasure,
}) => {
  const getChordFrets = (c: ChordVoicingInfo): StringFrets => {
    if (tuning === 'dropD' && c.fretsDropD) return c.fretsDropD;
    return c.fretsStandard;
  };

  const handlePlayChord = (chord: ChordVoicingInfo) => {
    onSelectChord(chord.name);
    guitarSynth.playTabEvent(getChordFrets(chord), tuning, tone, 1.4, false);
  };

  const formatTabLine = (frets: StringFrets) => {
    // Low to high (string 5 to string 0)
    return [...frets]
      .reverse()
      .map((val) => (val === null ? 'x' : String(val)))
      .join('-');
  };

  return (
    <aside className="bg-white border border-[#E2DDD2] rounded-lg p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EFECE4]">
        <div>
          <div className="text-xs font-mono text-[#78716C] tabular-nums">
            Mesure {measure.number} sur {totalMeasures}
            {measure.section ? ` · Section ${measure.section}` : ''}
          </div>
          <h3 className="font-display text-lg font-semibold text-[#1C1917] mt-0.5">
            Grilles d’accords & Doigtés
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevMeasure}
            disabled={measure.number <= 1}
            className="px-3 py-1.5 text-xs font-medium border border-[#DDD6C7] rounded-md text-[#1C1917] hover:bg-[#FAF8F3] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#9A3412]"
          >
            Précédente
          </button>
          <button
            type="button"
            onClick={onNextMeasure}
            disabled={measure.number >= totalMeasures}
            className="px-3 py-1.5 text-xs font-medium border border-[#DDD6C7] rounded-md text-[#1C1917] hover:bg-[#FAF8F3] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#9A3412]"
          >
            Suivante
          </button>
        </div>
      </div>

      <p className="text-sm text-[#44403C] leading-relaxed mt-3 mb-5 max-w-3xl">
        {measure.orchestralNoteFr}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {measure.chords.map((chord) => {
          const frets = getChordFrets(chord);
          const isSelected = selectedChordName === chord.name;
          return (
            <div
              key={chord.name}
              onClick={() => handlePlayChord(chord)}
              className={`flex items-start gap-4 p-4 rounded-md border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#FAF5F0] border-[#9A3412]'
                  : 'bg-[#FAF8F3] border-[#E5E0D5] hover:border-[#C9C1B2]'
              }`}
            >
              <ChordDiagramSvg frets={frets} tuning={tuning} />

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-semibold text-[#1C1917] truncate">
                    {chord.name}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayChord(chord);
                    }}
                    aria-label={`Écouter l'accord ${chord.name}`}
                    className="p-1.5 rounded-md text-[#9A3412] hover:bg-[#9A3412]/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#9A3412]"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs font-mono tabular-nums text-[#57534E] mt-1">
                  {formatTabLine(frets)}
                </div>

                <div className="text-xs text-[#78716C] mt-1.5">
                  Basse : {chord.bassNote} · Notes : {chord.tones.join(' – ')}
                </div>

                <p className="text-xs text-[#44403C] leading-relaxed mt-2">
                  {chord.noteFr}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
