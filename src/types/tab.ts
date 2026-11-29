export type TuningId = 'standard' | 'dropD';

export type ArrangementMode = 'solo' | 'harmony' | 'lead' | 'duo';

export type GuitarTone = 'nylon' | 'jazz' | 'steel';

export type SectionId = string;

export type NoteDuration = 'w' | 'h' | 'q' | '8' | '16' | '8t';

/**
 * Fret array indexed by guitar string:
 * 0 = e (1st / thinnest string)
 * 1 = B (2nd)
 * 2 = G (3rd)
 * 3 = D (4th)
 * 4 = A (5th)
 * 5 = E/D (6th / thickest string)
 * null = string not played (x)
 */
export type StringFrets = [
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
];

export interface TabEvent {
  id: string;
  /** Position in beats from start of measure (0 to < 4 in 4/4) */
  beat: number;
  /** Duration in beats (e.g. 2 = half, 1 = quarter, 0.5 = eighth, 0.25 = 16th, 1/3 = triplet) */
  durationBeats: number;
  durationSymbol: NoteDuration;
  frets: StringFrets;
  dropDFrets?: StringFrets;
  /** Optional chord symbol displayed above this beat */
  chordName?: string;
  /** Optional technique/articulation label */
  articulation?: 'arco' | 'pizz.' | '8vb' | 'h' | 'sl' | 'let ring' | 'rubato';
  isRest?: boolean;
  tripletGroup?: boolean;
}

export interface ChordVoicingInfo {
  name: string;
  bassNote: string;
  tones: string[];
  fretsStandard: StringFrets;
  fretsDropD?: StringFrets;
  fingers?: string;
  baseFret: number;
  noteFr: string;
}

export interface MeasureData {
  number: number;
  section?: SectionId;
  sectionLabel?: string;
  harmonyEvents: TabEvent[];
  leadEvents: TabEvent[];
  soloEvents: TabEvent[];
  chords: ChordVoicingInfo[];
  orchestralNoteFr: string;
}

export interface PieceSystemDef {
  id: string;
  anchorId?: string;
  title: string;
  startMeasure: number;
  endMeasure: number;
}

export interface PieceLoopDef {
  id: string;
  label: string;
  start: number;
  end: number;
}

export interface PieceData {
  id: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  keyLabel: string;
  tempo: number;
  timeSignature: string;
  defaultTone: GuitarTone;
  measures: MeasureData[];
  systems: PieceSystemDef[];
  loops: PieceLoopDef[];
  navSections: { id: string; label: string }[];
  sourceUrl?: string;
  sourceLabel?: string;
  audioUrl?: string;
  audioLabel?: string;
  hasOriginalScoreModal?: boolean;
  footerNoteFr: string;
}
