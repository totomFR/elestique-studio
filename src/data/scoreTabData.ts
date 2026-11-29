import { ArrangementMode, MeasureData, PieceData, StringFrets, TuningId } from '../types/tab';
import { MY_FUNNY_VALENTINE_PIECE } from './funnyValentineData';

export const SCORE_METADATA = {
  title: 'Arrangement Orchestral — Sections A, B & C',
  tempo: 120,
  timeSignature: '4/4',
  measureCount: 15,
};

export const TUNINGS: Record<
  TuningId,
  { label: string; shortLabel: string; stringNames: [string, string, string, string, string, string]; midiOpen: [number, number, number, number, number, number] }
> = {
  standard: {
    label: 'Standard (E A D G B e)',
    shortLabel: 'Standard',
    stringNames: ['e', 'B', 'G', 'D', 'A', 'E'],
    midiOpen: [64, 59, 55, 50, 45, 40],
  },
  dropD: {
    label: 'Drop D (D A D G B e)',
    shortLabel: 'Drop D',
    stringNames: ['e', 'B', 'G', 'D', 'A', 'D'],
    midiOpen: [64, 59, 55, 50, 45, 38],
  },
};

/** Helper for fret tuple readability: [e, B, G, D, A, E] */
const f = (e: number | null, B: number | null, G: number | null, D: number | null, A: number | null, E: number | null): StringFrets => [
  e,
  B,
  G,
  D,
  A,
  E,
];

export const MEASURES: MeasureData[] = [
  // ================= SECTION A (Bars 1 - 8) =================
  {
    number: 1,
    section: 'A',
    sectionLabel: 'Section A — Cordes (Arco)',
    orchestralNoteFr: 'Entrée des cordes en blanches : mouvement chromatique de basse de Fa vers Ré♭.',
    chords: [
      {
        name: 'Bb(add9)/F',
        bassNote: 'F',
        tones: ['F', 'D', 'Bb', 'C'],
        fretsStandard: f(1, 1, 3, 0, null, 1),
        fretsDropD: f(1, 1, 3, 0, null, 3),
        fingers: '1 · 1 · 4 · 0 · x · T/1',
        baseFret: 1,
        noteFr: 'Basse Fa sur la 6e corde, corde de Ré à vide, 9e ajoutée (Do) sur la corde de Si.',
      },
      {
        name: 'Bb-6/9/Db',
        bassNote: 'Db',
        tones: ['Db', 'G', 'C', 'F'],
        fretsStandard: f(null, 6, 5, 5, 4, null),
        fretsDropD: f(null, 6, 5, 5, 4, null),
        fingers: 'x · 4 · 3 · 2 · 1 · x',
        baseFret: 4,
        noteFr: 'Voicing quartal sans corde à vide : tierce mineure (Ré♭) à la basse et couleur 6/9 (Sol–Do).',
      },
    ],
    harmonyEvents: [
      {
        id: 'm1-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(1, 1, 3, 0, null, 1),
        dropDFrets: f(1, 1, 3, 0, null, 3),
        chordName: 'Bb(add9)/F',
        articulation: 'arco',
      },
      {
        id: 'm1-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(null, 6, 5, 5, 4, null),
        dropDFrets: f(null, 6, 5, 5, 4, null),
        chordName: 'Bb-6/9/Db',
        articulation: 'arco',
      },
    ],
    leadEvents: [
      { id: 'm1-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm1-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, 1, 3, 0, null, 1), dropDFrets: f(null, 1, 3, 0, null, 3), chordName: 'Bb(add9)/F' },
      { id: 'm1-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(1, 1, null, null, null, null) },
      { id: 'm1-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, null, 5, 5, 4, null), chordName: 'Bb-6/9/Db' },
      { id: 'm1-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(6, 6, null, null, null, null) },
    ],
  },
  {
    number: 2,
    orchestralNoteFr: 'Tension sus4 sur Fa9 suivie de la dominante altérée D7(♭9) préparant Ré majeur.',
    chords: [
      {
        name: 'F9(sus4)',
        bassNote: 'F',
        tones: ['F', 'Bb', 'Eb', 'G', 'C'],
        fretsStandard: f(null, 1, 0, 1, 1, 1),
        fretsDropD: f(null, 1, 0, 1, 1, 3),
        fingers: 'x · 1 · 0 · 2 · 1 · 1',
        baseFret: 1,
        noteFr: 'Petit barré en case 1 avec la corde de Sol à vide (9e) pour un son ouvert.',
      },
      {
        name: 'D7(b9)',
        bassNote: 'D',
        tones: ['D', 'F#', 'C', 'Eb', 'A'],
        fretsStandard: f(5, 4, 5, 4, 5, null),
        fretsDropD: f(5, 4, 5, 4, 5, 0),
        fingers: '4 · 1 · 3 · 2 · 3 · x',
        baseFret: 4,
        noteFr: 'Position jazz C7(♭9) décalée en case 5 ; en Drop D, la 6e corde à vide renforce le Ré grave.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm2-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(null, 1, 0, 1, 1, 1),
        dropDFrets: f(null, 1, 0, 1, 1, 3),
        chordName: 'F9(sus4)',
      },
      {
        id: 'm2-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(5, 4, 5, 4, 5, null),
        dropDFrets: f(5, 4, 5, 4, 5, 0),
        chordName: 'D7(b9)',
      },
    ],
    leadEvents: [
      { id: 'm2-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm2-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, null, 0, 1, 1, 1), dropDFrets: f(null, null, 0, 1, 1, 3), chordName: 'F9(sus4)' },
      { id: 'm2-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(1, 1, null, null, null, null) },
      { id: 'm2-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, 4, 5, 4, 5, null), dropDFrets: f(null, 4, 5, 4, 5, 0), chordName: 'D7(b9)' },
      { id: 'm2-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(5, 4, null, null, null, null) },
    ],
  },
  {
    number: 3,
    orchestralNoteFr: 'Résolution lumineuse sur D(add9)/F♯ puis passage en Si mineur 9.',
    chords: [
      {
        name: 'D(add9)/F#',
        bassNote: 'F#',
        tones: ['F#', 'A', 'D', 'E'],
        fretsStandard: f(0, 3, 2, 0, 0, 2),
        fretsDropD: f(0, 3, 2, 0, 0, 4),
        fingers: '0 · 3 · 2 · 0 · 0 · T/1',
        baseFret: 1,
        noteFr: 'Grand accord résonant : chanterelle Mi à vide pour la 9e et pouce sur Fa♯ grave.',
      },
      {
        name: 'B-9',
        bassNote: 'B',
        tones: ['B', 'D', 'A', 'C#', 'F#'],
        fretsStandard: f(2, 2, 2, 0, 2, null),
        fretsDropD: f(2, 2, 2, 0, 2, null),
        fingers: '3 · 2 · 1 · 0 · 1 · x',
        baseFret: 2,
        noteFr: 'Corde de Ré à vide (tierce mineure) entourée d’un demi-barré en case 2.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm3-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(0, 3, 2, 0, 0, 2),
        dropDFrets: f(0, 3, 2, 0, 0, 4),
        chordName: 'D(add9)/F#',
      },
      {
        id: 'm3-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(2, 2, 2, 0, 2, null),
        dropDFrets: f(2, 2, 2, 0, 2, null),
        chordName: 'B-9',
      },
    ],
    leadEvents: [
      { id: 'm3-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm3-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, 3, 2, 0, null, 2), dropDFrets: f(null, 3, 2, 0, null, 4), chordName: 'D(add9)/F#' },
      { id: 'm3-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(0, 3, null, null, null, null) },
      { id: 'm3-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, 2, 2, 0, 2, null), chordName: 'B-9' },
      { id: 'm3-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(2, 2, null, null, null, null) },
    ],
  },
  {
    number: 4,
    orchestralNoteFr: 'Dominante altérée F♯7(♭13) glissant par demi-ton ascendant vers F(add9)/A.',
    chords: [
      {
        name: 'F#7(b13)',
        bassNote: 'F#',
        tones: ['F#', 'E', 'A#', 'D'],
        fretsStandard: f(null, 3, 3, 2, null, 2),
        fretsDropD: f(null, 3, 3, 2, null, 4),
        fingers: 'x · 4 · 3 · 2 · x · 1',
        baseFret: 2,
        noteFr: 'Voicing jazz à 4 sons : fondamentale, septième mineure, tierce majeure et ♭13 (Ré).',
      },
      {
        name: 'F(add9)/A',
        bassNote: 'A',
        tones: ['A', 'F', 'G', 'C'],
        fretsStandard: f(1, 1, 0, 3, 0, null),
        fretsDropD: f(1, 1, 0, 3, 0, null),
        fingers: '1 · 1 · 0 · 3 · 0 · x',
        baseFret: 1,
        noteFr: 'Basse La et corde de Sol à vide (add9), très doux en arpège aux doigts.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm4-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(null, 3, 3, 2, null, 2),
        dropDFrets: f(null, 3, 3, 2, null, 4),
        chordName: 'F#7(b13)',
      },
      {
        id: 'm4-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(1, 1, 0, 3, 0, null),
        dropDFrets: f(1, 1, 0, 3, 0, null),
        chordName: 'F(add9)/A',
      },
    ],
    leadEvents: [
      { id: 'm4-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm4-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, 3, 3, 2, null, 2), dropDFrets: f(null, 3, 3, 2, null, 4), chordName: 'F#7(b13)' },
      { id: 'm4-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(null, 3, 3, null, null, null) },
      { id: 'm4-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, 1, 0, 3, 0, null), chordName: 'F(add9)/A' },
      { id: 'm4-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(1, 1, null, null, null, null) },
    ],
  },
  {
    number: 5,
    orchestralNoteFr: 'Pédale de Si♭ aux basses reliant Gø13/B♭ et Dmaj7/B♭ (polyharmonie).',
    chords: [
      {
        name: 'Gø13/Bb',
        bassNote: 'Bb',
        tones: ['Bb', 'F', 'G', 'Db', 'E'],
        fretsStandard: f(0, 2, 0, 3, 1, null),
        fretsDropD: f(0, 2, 0, 3, 1, null),
        fingers: '0 · 2 · 0 · 3 · 1 · x',
        baseFret: 1,
        noteFr: 'Toutes les notes de Gø13/B♭ sonnent naturellement grâce aux cordes de Sol et Mi à vide.',
      },
      {
        name: 'DΔ/Bb',
        bassNote: 'Bb',
        tones: ['Bb', 'D', 'A', 'C#', 'F#'],
        fretsStandard: f(2, 2, 2, 0, 1, null),
        fretsDropD: f(2, 2, 2, 0, 1, null),
        fingers: '2 · 2 · 2 · 0 · 1 · x',
        baseFret: 1,
        noteFr: 'On conserve le Si♭ à la basse (5e corde case 1) pendant que la main glisse sur Dmaj7.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm5-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(0, 2, 0, 3, 1, null),
        dropDFrets: f(0, 2, 0, 3, 1, null),
        chordName: 'Gø13/Bb',
      },
      {
        id: 'm5-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(2, 2, 2, 0, 1, null),
        dropDFrets: f(2, 2, 2, 0, 1, null),
        chordName: 'DΔ/Bb',
      },
    ],
    leadEvents: [
      { id: 'm5-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm5-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, 2, 0, 3, 1, null), chordName: 'Gø13/Bb' },
      { id: 'm5-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(0, 2, null, null, null, null) },
      { id: 'm5-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, 2, 2, 0, 1, null), chordName: 'DΔ/Bb' },
      { id: 'm5-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(2, 2, null, null, null, null) },
    ],
  },
  {
    number: 6,
    orchestralNoteFr: 'Modulation vers Si majeur add9 (basse Ré♯) puis C♯maj7 en barré.',
    chords: [
      {
        name: 'B(add9)/D#',
        bassNote: 'D#',
        tones: ['D#', 'B', 'C#', 'F#'],
        fretsStandard: f(null, 7, 6, 9, 6, null),
        fretsDropD: f(null, 7, 6, 9, 6, null),
        fingers: 'x · 2 · 1 · 4 · 1 · x',
        baseFret: 6,
        noteFr: 'Position en 6e case : l’index barre les cordes de La et Sol, l’auriculaire joue le Si en case 9.',
      },
      {
        name: 'C#Δ7',
        bassNote: 'C#',
        tones: ['C#', 'G#', 'B#', 'E#', 'G#'],
        fretsStandard: f(4, 6, 5, 6, 4, null),
        fretsDropD: f(4, 6, 5, 6, 4, null),
        fingers: '1 · 4 · 2 · 3 · 1 · x',
        baseFret: 4,
        noteFr: 'Grand barré forme La maj7 en 4e case.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm6-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(null, 7, 6, 9, 6, null),
        dropDFrets: f(null, 7, 6, 9, 6, null),
        chordName: 'B(add9)/D#',
      },
      {
        id: 'm6-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(4, 6, 5, 6, 4, null),
        dropDFrets: f(4, 6, 5, 6, 4, null),
        chordName: 'C#Δ7',
      },
    ],
    leadEvents: [
      { id: 'm6-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm6-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, null, 6, 9, 6, null), chordName: 'B(add9)/D#' },
      { id: 'm6-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(null, 7, 6, null, null, null) },
      { id: 'm6-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, 6, 5, 6, 4, null), chordName: 'C#Δ7' },
      { id: 'm6-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(4, 6, null, null, null, null) },
    ],
  },
  {
    number: 7,
    orchestralNoteFr: 'Entrée des bois (La → Si) sur deux accords suspendus planants : E9(sus4) → D13(sus4).',
    chords: [
      {
        name: 'E9(sus4)',
        bassNote: 'E',
        tones: ['E', 'B', 'D', 'A', 'F#'],
        fretsStandard: f(2, 3, 2, 0, 2, 0),
        fretsDropD: f(2, 3, 2, 0, 2, 2),
        fingers: '1 · 3 · 2 · 0 · 1 · 0',
        baseFret: 1,
        noteFr: 'En solo, montez l’aigu en case 5 sur la chanterelle (La) pour faire chanter le motif des bois.',
      },
      {
        name: 'D13(sus4)',
        bassNote: 'D',
        tones: ['D', 'G', 'C', 'E', 'B'],
        fretsStandard: f(7, 5, 5, 5, 5, null),
        fretsDropD: f(7, 5, 5, 5, 5, 0),
        fingers: '4 · 1 · 1 · 1 · 1 · x',
        baseFret: 5,
        noteFr: 'Barré simple en case 5 + auriculaire sur la chanterelle en case 7 (Si = 13e, note des bois).',
      },
    ],
    harmonyEvents: [
      {
        id: 'm7-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(2, 3, 2, 0, 2, 0),
        dropDFrets: f(2, 3, 2, 0, 2, 2),
        chordName: 'E9(sus4)',
      },
      {
        id: 'm7-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(7, 5, 5, 5, 5, null),
        dropDFrets: f(7, 5, 5, 5, 5, 0),
        chordName: 'D13(sus4)',
      },
    ],
    leadEvents: [
      { id: 'm7-l1', beat: 0, durationBeats: 2, durationSymbol: 'h', frets: f(5, null, null, null, null, null), chordName: 'E9(sus4)', articulation: '8vb' },
      { id: 'm7-l2', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(7, null, null, null, null, null), chordName: 'D13(sus4)' },
    ],
    soloEvents: [
      { id: 'm7-s1', beat: 0, durationBeats: 2, durationSymbol: 'h', frets: f(5, 3, 2, 0, 2, 0), dropDFrets: f(5, 3, 2, 0, 2, 2), chordName: 'E9(sus4)' },
      { id: 'm7-s2', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(7, 5, 5, 5, 5, null), dropDFrets: f(7, 5, 5, 5, 5, 0), chordName: 'D13(sus4)' },
    ],
  },
  {
    number: 8,
    orchestralNoteFr: 'Transition douce de D13(sus4) vers B(add9)/D♯ avec réponse des bois sur Fa♯.',
    chords: [
      {
        name: 'D13(sus4) II',
        bassNote: 'D',
        tones: ['D', 'G', 'C', 'D', 'G'],
        fretsStandard: f(3, 3, 5, 5, 5, null),
        fretsDropD: f(3, 3, 5, 5, 5, 0),
        fingers: '1 · 1 · 4 · 3 · 2 · x',
        baseFret: 3,
        noteFr: 'Résolution descendante du voicing précédent avant le retour à B(add9)/D♯.',
      },
      {
        name: 'B(add9)/D#',
        bassNote: 'D#',
        tones: ['D#', 'B', 'C#', 'F#'],
        fretsStandard: f(2, 2, 4, 1, null, null),
        fretsDropD: f(2, 2, 4, 1, null, null),
        fingers: '2 · 2 · 4 · 1 · x · x',
        baseFret: 1,
        noteFr: 'Voicing en 1re position : la chanterelle en case 2 donne exactement le Fa♯ des bois.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm8-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(3, 3, 5, 5, 5, null),
        dropDFrets: f(3, 3, 5, 5, 5, 0),
        chordName: 'D13(sus4)',
      },
      {
        id: 'm8-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(2, 2, 4, 1, null, null),
        dropDFrets: f(2, 2, 4, 1, null, null),
        chordName: 'B(add9)/D#',
      },
    ],
    leadEvents: [
      { id: 'm8-l1', beat: 0, durationBeats: 2, durationSymbol: 'h', frets: f(null, null, null, null, null, null), isRest: true },
      { id: 'm8-l2', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(2, null, null, null, null, null), chordName: 'B(add9)/D#' },
    ],
    soloEvents: [
      { id: 'm8-s1', beat: 0, durationBeats: 2, durationSymbol: 'h', frets: f(3, 3, 5, 5, 5, null), dropDFrets: f(3, 3, 5, 5, 5, 0) },
      { id: 'm8-s2', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(2, 2, 4, 1, null, null), chordName: 'B(add9)/D#' },
    ],
  },

  // ================= SECTION B (Bars 9 - 11) =================
  {
    number: 9,
    section: 'B',
    sectionLabel: 'Section B — Piccolo / Clarinette & Cordes',
    orchestralNoteFr: 'Accords tenus en Si mineur maj9 (/Ré) sous une volée rapide en Si mélodique mineur aux bois.',
    chords: [
      {
        name: 'B-(Δ9)/D',
        bassNote: 'D',
        tones: ['D', 'F#', 'A#', 'C#', 'F#'],
        fretsStandard: f(2, 2, 3, 4, 5, null),
        fretsDropD: f(null, 2, 3, 4, 2, 0),
        fingers: '1 · 1 · 2 · 3 · 4 · x',
        baseFret: 2,
        noteFr: 'En Drop D (0-2-4-3-2-x), le Ré grave à vide libère la main pour un son orchestral ample.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm9-h1',
        beat: 0,
        durationBeats: 4,
        durationSymbol: 'w',
        frets: f(2, 2, 3, 4, 5, null),
        dropDFrets: f(null, 2, 3, 4, 2, 0),
        chordName: 'B-(Δ9)/D',
        articulation: 'arco',
      },
    ],
    leadEvents: [
      // Beat 1 triplet
      { id: 'm9-l1', beat: 0, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(null, null, 3, null, null, null), chordName: 'B-(Δ9)/D', articulation: '8vb', tripletGroup: true },
      { id: 'm9-l2', beat: 1 / 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(null, null, 4, null, null, null), tripletGroup: true },
      { id: 'm9-l3', beat: 2 / 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(null, 2, null, null, null, null), tripletGroup: true },
      // Beat 2 sixteenths
      { id: 'm9-l4', beat: 1, durationBeats: 0.25, durationSymbol: '16', frets: f(null, 3, null, null, null, null) },
      { id: 'm9-l5', beat: 1.25, durationBeats: 0.25, durationSymbol: '16', frets: f(2, null, null, null, null, null) },
      { id: 'm9-l6', beat: 1.5, durationBeats: 0.25, durationSymbol: '16', frets: f(4, null, null, null, null, null) },
      { id: 'm9-l7', beat: 1.75, durationBeats: 0.25, durationSymbol: '16', frets: f(6, null, null, null, null, null) },
      // Beat 3 triplet drop & leap
      { id: 'm9-l8', beat: 2, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(7, null, null, null, null, null), tripletGroup: true },
      { id: 'm9-l9', beat: 2 + 1 / 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(null, null, null, 4, null, null), tripletGroup: true },
      { id: 'm9-l10', beat: 2 + 2 / 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(null, null, 3, null, null, null), tripletGroup: true },
      // Beat 4 triplet climb
      { id: 'm9-l11', beat: 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(null, 2, null, null, null, null), tripletGroup: true },
      { id: 'm9-l12', beat: 3 + 1 / 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(2, null, null, null, null, null), tripletGroup: true },
      { id: 'm9-l13', beat: 3 + 2 / 3, durationBeats: 1 / 3, durationSymbol: '8t', frets: f(7, null, null, null, null, null), tripletGroup: true },
    ],
    soloEvents: [
      { id: 'm9-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(2, 2, 3, 4, 5, null), dropDFrets: f(null, 2, 3, 4, 2, 0), chordName: 'B-(Δ9)/D' },
      { id: 'm9-s2', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 3, null, null, null, null) },
      { id: 'm9-s3', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(2, null, null, null, null, null) },
      { id: 'm9-s4', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(6, null, null, null, null, null) },
      { id: 'm9-s5', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(7, null, null, null, null, null) },
      { id: 'm9-s6', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 2, null, null, null, null) },
      { id: 'm9-s7', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(7, null, null, null, null, null) },
    ],
  },
  {
    number: 10,
    orchestralNoteFr: 'Enchaînement Bmaj9/D♯ vers F♯maj7/E avec basse descendante sur la 6e corde à vide.',
    chords: [
      {
        name: 'BΔ9/D#',
        bassNote: 'D#',
        tones: ['D#', 'A#', 'C#', 'F#'],
        fretsStandard: f(7, 7, 6, 8, 6, null),
        fretsDropD: f(7, 7, 6, 8, 6, null),
        fingers: '2 · 2 · 1 · 3 · 1 · x',
        baseFret: 6,
        noteFr: 'Barré en case 6 (La & Sol), annulaire en case 8 sur Ré, majeur en case 7 sur Si.',
      },
      {
        name: 'F#Δ/E',
        bassNote: 'E',
        tones: ['E', 'E#', 'A#', 'C#', 'F#'],
        fretsStandard: f(2, 2, 3, 3, null, 0),
        fretsDropD: f(2, 2, 3, 3, null, 2),
        fingers: '1 · 1 · 3 · 2 · x · 0',
        baseFret: 2,
        noteFr: 'Mi grave à vide sous un petit bloc F♯maj7 en 2e/3e case : contraste saisissant.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm10-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(7, 7, 6, 8, 6, null),
        dropDFrets: f(7, 7, 6, 8, 6, null),
        chordName: 'BΔ9/D#',
      },
      {
        id: 'm10-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(2, 2, 3, 3, null, 0),
        dropDFrets: f(2, 2, 3, 3, null, 2),
        chordName: 'F#Δ/E',
      },
    ],
    leadEvents: [
      { id: 'm10-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm10-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(null, 7, 6, 8, 6, null), chordName: 'BΔ9/D#' },
      { id: 'm10-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(7, 7, null, null, null, null) },
      { id: 'm10-s3', beat: 2, durationBeats: 1, durationSymbol: 'q', frets: f(null, 2, 3, 3, null, 0), dropDFrets: f(null, 2, 3, 3, null, 2), chordName: 'F#Δ/E' },
      { id: 'm10-s4', beat: 3, durationBeats: 1, durationSymbol: 'q', frets: f(2, 2, null, null, null, null) },
    ],
  },
  {
    number: 11,
    orchestralNoteFr: 'Cadence chromatique serrée : noire (Em/B) · noire (C♯7♭9) · blanche (Bm/D).',
    chords: [
      {
        name: 'E-/B',
        bassNote: 'B',
        tones: ['B', 'E', 'G', 'B', 'E'],
        fretsStandard: f(0, 0, 0, 2, 2, null),
        fretsDropD: f(0, 0, 0, 2, 2, null),
        fingers: '0 · 0 · 0 · 3 · 2 · x',
        baseFret: 1,
        noteFr: 'Mi mineur avec basse Si (2e renversement), attaque franche sur le 1er temps.',
      },
      {
        name: 'C#7(b9)',
        bassNote: 'C#',
        tones: ['C#', 'E#', 'B', 'D'],
        fretsStandard: f(null, 3, 4, 3, 4, null),
        fretsDropD: f(null, 3, 4, 3, 4, null),
        fingers: 'x · 1 · 4 · 2 · 3 · x',
        baseFret: 3,
        noteFr: 'Passage chromatique en case 4 qui prépare la montée d’un demi-ton vers Bm/D.',
      },
      {
        name: 'B-/D',
        bassNote: 'D',
        tones: ['D', 'F#', 'B', 'D'],
        fretsStandard: f(null, 3, 4, 4, 5, null),
        fretsDropD: f(2, 3, 4, 4, null, 0),
        fingers: 'x · 1 · 2 · 3 · 4 · x',
        baseFret: 3,
        noteFr: 'Enchaînement naturel depuis C♯7(♭9) en montant la basse de Do♯ à Ré.',
      },
    ],
    harmonyEvents: [
      { id: 'm11-h1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(0, 0, 0, 2, 2, null), chordName: 'E-/B' },
      { id: 'm11-h2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(null, 3, 4, 3, 4, null), chordName: 'C#7(b9)' },
      { id: 'm11-h3', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(null, 3, 4, 4, 5, null), dropDFrets: f(2, 3, 4, 4, null, 0), chordName: 'B-/D' },
    ],
    leadEvents: [
      { id: 'm11-l1', beat: 0, durationBeats: 4, durationSymbol: 'w', frets: f(null, null, null, null, null, null), isRest: true },
    ],
    soloEvents: [
      { id: 'm11-s1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(0, 0, 0, 2, 2, null), chordName: 'E-/B' },
      { id: 'm11-s2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(null, 3, 4, 3, 4, null), chordName: 'C#7(b9)' },
      { id: 'm11-s3', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(null, 3, 4, 4, 5, null), dropDFrets: f(2, 3, 4, 4, null, 0), chordName: 'B-/D' },
    ],
  },

  // ================= SECTION C (Bars 12 - 15) =================
  {
    number: 12,
    section: 'C',
    sectionLabel: 'Section C — Arpèges Bois & Pizzicato',
    orchestralNoteFr: 'Grand Fmaj13(♯11) lydien : volée de doubles-croches aux bois et entrée des cordes pizzicato.',
    chords: [
      {
        name: 'FΔ13(#11)',
        bassNote: 'F',
        tones: ['F', 'B', 'E', 'A', 'D'],
        fretsStandard: f(10, 10, 9, 9, 8, null),
        fretsDropD: f(0, 0, 2, 2, null, 3),
        fingers: '4 · 4 · 2 · 3 · 1 · x',
        baseFret: 8,
        noteFr: 'Voicing F Lydien complet en 8e case (F–B–E–A–D) ; ou 1-x-2-2-0-0 en 1re position.',
      },
    ],
    harmonyEvents: [
      {
        id: 'm12-h1',
        beat: 0,
        durationBeats: 4,
        durationSymbol: 'w',
        frets: f(10, 10, 9, 9, 8, null),
        dropDFrets: f(0, 0, 2, 2, null, 3),
        chordName: 'FΔ13(#11)',
        articulation: 'arco',
      },
    ],
    leadEvents: [
      // Pizzicato motif (clean 8th notes playable across standard neck)
      { id: 'm12-l1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 0, null, null, null, null), chordName: 'FΔ13(#11)', articulation: 'pizz.' },
      { id: 'm12-l2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm12-l3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 0, null, null, null, null) },
      { id: 'm12-l4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm12-l5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(10, null, null, null, null, null) },
      { id: 'm12-l6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(13, null, null, null, null, null) },
      { id: 'm12-l7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(12, null, null, null, null, null) },
      { id: 'm12-l8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(15, null, null, null, null, null) },
    ],
    soloEvents: [
      { id: 'm12-s1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 0, 2, 2, null, 1), dropDFrets: f(null, 0, 2, 2, null, 3), chordName: 'FΔ13(#11)', articulation: 'pizz.' },
      { id: 'm12-s2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm12-s3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 0, null, null, null, null) },
      { id: 'm12-s4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm12-s5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(10, null, null, null, null, null) },
      { id: 'm12-s6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(13, null, null, null, null, null) },
      { id: 'm12-s7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(12, null, null, null, null, null) },
      { id: 'm12-s8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(15, null, null, null, null, null) },
    ],
  },
  {
    number: 13,
    orchestralNoteFr: 'Même forme de main gauche glissée deux cases plus bas : C-6/9/E♭ sous le pizzicato.',
    chords: [
      {
        name: 'C-6/9/Eb',
        bassNote: 'Eb',
        tones: ['Eb', 'A', 'D', 'G', 'C'],
        fretsStandard: f(8, 8, 7, 7, 6, null),
        fretsDropD: f(8, 8, 7, 7, 6, null),
        fingers: '4 · 4 · 2 · 3 · 1 · x',
        baseFret: 6,
        noteFr: 'Empreinte identique à FΔ13(♯11) décalée d’un ton vers le grave (6e case).',
      },
    ],
    harmonyEvents: [
      {
        id: 'm13-h1',
        beat: 0,
        durationBeats: 4,
        durationSymbol: 'w',
        frets: f(8, 8, 7, 7, 6, null),
        dropDFrets: f(8, 8, 7, 7, 6, null),
        chordName: 'C-6/9/Eb',
        articulation: 'arco',
      },
    ],
    leadEvents: [
      { id: 'm13-l1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(null, null, 3, null, null, null), chordName: 'C-6/9/Eb', articulation: 'pizz.' },
      { id: 'm13-l2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 3, null, null, null, null) },
      { id: 'm13-l3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm13-l4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(5, null, null, null, null, null) },
      { id: 'm13-l5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 1, null, null, null, null) },
      { id: 'm13-l6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 4, null, null, null, null) },
      { id: 'm13-l7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm13-l8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(8, null, null, null, null, null) },
    ],
    soloEvents: [
      { id: 'm13-s1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(null, null, 3, 1, null, null), chordName: 'C-6/9/Eb', articulation: 'pizz.' },
      { id: 'm13-s2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 3, null, null, null, null) },
      { id: 'm13-s3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm13-s4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(5, null, null, null, null, null) },
      { id: 'm13-s5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 1, null, 1, null, null) },
      { id: 'm13-s6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 4, null, null, null, null) },
      { id: 'm13-s7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm13-s8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(8, null, null, null, null, null) },
    ],
  },
  {
    number: 14,
    orchestralNoteFr: 'Basse montante Mi → Fa sous Cmaj9/E puis G/F (accord de Sol majeur sur pédale de Fa).',
    chords: [
      {
        name: 'CΔ9/E',
        bassNote: 'E',
        tones: ['E', 'C', 'E', 'B', 'D'],
        fretsStandard: f(0, 3, 4, 2, 3, 0),
        fretsDropD: f(0, 3, 4, 2, 3, 2),
        fingers: '0 · 3 · 4 · 1 · 2 · 0',
        baseFret: 1,
        noteFr: 'Mi grave à vide doublé en haut, couleur Cmaj9 transparente.',
      },
      {
        name: 'GΔ/F',
        bassNote: 'F',
        tones: ['F', 'B', 'D', 'G'],
        fretsStandard: f(3, 3, 4, 3, null, null),
        fretsDropD: f(3, 0, 0, 0, null, 3),
        fingers: '1 · 1 · 2 · 1 · x · x',
        baseFret: 3,
        noteFr: 'Triade de Sol majeur posée sur la basse Fa (3e case de la corde de Ré).',
      },
    ],
    harmonyEvents: [
      {
        id: 'm14-h1',
        beat: 0,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(0, 3, 4, 2, 3, 0),
        dropDFrets: f(0, 3, 4, 2, 3, 2),
        chordName: 'CΔ9/E',
      },
      {
        id: 'm14-h2',
        beat: 2,
        durationBeats: 2,
        durationSymbol: 'h',
        frets: f(3, 3, 4, 3, null, null),
        dropDFrets: f(3, 0, 0, 0, null, 3),
        chordName: 'GΔ/F',
      },
    ],
    leadEvents: [
      { id: 'm14-l1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 0, null, null, null, null), chordName: 'CΔ9/E', articulation: 'pizz.' },
      { id: 'm14-l2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(0, null, null, null, null, null) },
      { id: 'm14-l3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm14-l4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(7, null, null, null, null, null) },
      { id: 'm14-l5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 1, null, null, null, null), chordName: 'GΔ/F' },
      { id: 'm14-l6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(0, null, null, null, null, null) },
      { id: 'm14-l7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm14-l8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(10, null, null, null, null, null) },
    ],
    soloEvents: [
      { id: 'm14-s1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 0, null, 2, null, 0), dropDFrets: f(null, 0, null, 2, null, 2), chordName: 'CΔ9/E', articulation: 'pizz.' },
      { id: 'm14-s2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(0, null, null, null, null, null) },
      { id: 'm14-s3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm14-s4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(7, null, null, null, null, null) },
      { id: 'm14-s5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 1, null, 3, null, null), dropDFrets: f(null, 1, null, null, null, 3), chordName: 'GΔ/F' },
      { id: 'm14-s6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(0, null, null, null, null, null) },
      { id: 'm14-s7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm14-s8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(10, null, null, null, null, null) },
    ],
  },
  {
    number: 15,
    orchestralNoteFr: 'Cadence finale Fm/C → D7 → Cm/E♭ portée par une broderie chromatique (Sol–Mi♭–La–Fa♯) en pizzicato.',
    chords: [
      {
        name: 'F-/C',
        bassNote: 'C',
        tones: ['C', 'F', 'Ab', 'C', 'F'],
        fretsStandard: f(1, 1, 1, 3, 3, null),
        fretsDropD: f(1, 1, 1, 3, 3, null),
        fingers: '1 · 1 · 1 · 4 · 3 · x',
        baseFret: 1,
        noteFr: 'Fa mineur sur basse Do en 1re case.',
      },
      {
        name: 'D7',
        bassNote: 'D',
        tones: ['D', 'A', 'C', 'F#'],
        fretsStandard: f(2, 1, 2, 0, null, null),
        fretsDropD: f(2, 1, 2, 0, null, 0),
        fingers: '3 · 1 · 2 · 0 · x · x',
        baseFret: 1,
        noteFr: 'Accord de D7 ouvert standard sur la corde de Ré à vide.',
      },
      {
        name: 'C-/Eb',
        bassNote: 'Eb',
        tones: ['Eb', 'G', 'C', 'G'],
        fretsStandard: f(3, 1, 0, 1, null, null),
        fretsDropD: f(3, 1, 0, 1, null, null),
        fingers: '4 · 1 · 0 · 2 · x · x',
        baseFret: 1,
        noteFr: 'Premier renversement de Do mineur, fluide après D7.',
      },
    ],
    harmonyEvents: [
      { id: 'm15-h1', beat: 0, durationBeats: 1, durationSymbol: 'q', frets: f(1, 1, 1, 3, 3, null), chordName: 'F-/C' },
      { id: 'm15-h2', beat: 1, durationBeats: 1, durationSymbol: 'q', frets: f(2, 1, 2, 0, null, null), dropDFrets: f(2, 1, 2, 0, null, 0), chordName: 'D7' },
      { id: 'm15-h3', beat: 2, durationBeats: 2, durationSymbol: 'h', frets: f(3, 1, 0, 1, null, null), chordName: 'C-/Eb' },
    ],
    leadEvents: [
      { id: 'm15-l1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(1, null, null, null, null, null), chordName: 'F-/C', articulation: 'pizz.' },
      { id: 'm15-l2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 4, null, null, null, null) },
      { id: 'm15-l3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null), chordName: 'D7' },
      { id: 'm15-l4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(2, null, null, null, null, null) },
      { id: 'm15-l5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 4, null, null, null, null), chordName: 'C-/Eb' },
      { id: 'm15-l6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm15-l7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(6, null, null, null, null, null) },
      { id: 'm15-l8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(8, null, null, null, null, null) },
    ],
    soloEvents: [
      { id: 'm15-s1', beat: 0, durationBeats: 0.5, durationSymbol: '8', frets: f(1, 1, 1, null, 3, null), chordName: 'F-/C', articulation: 'pizz.' },
      { id: 'm15-s2', beat: 0.5, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 4, null, null, null, null) },
      { id: 'm15-s3', beat: 1, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, 2, 0, null, null), dropDFrets: f(3, null, 2, 0, null, 0), chordName: 'D7' },
      { id: 'm15-s4', beat: 1.5, durationBeats: 0.5, durationSymbol: '8', frets: f(2, null, null, null, null, null) },
      { id: 'm15-s5', beat: 2, durationBeats: 0.5, durationSymbol: '8', frets: f(null, 4, 0, 1, null, null), chordName: 'C-/Eb' },
      { id: 'm15-s6', beat: 2.5, durationBeats: 0.5, durationSymbol: '8', frets: f(3, null, null, null, null, null) },
      { id: 'm15-s7', beat: 3, durationBeats: 0.5, durationSymbol: '8', frets: f(6, null, null, null, null, null) },
      { id: 'm15-s8', beat: 3.5, durationBeats: 0.5, durationSymbol: '8', frets: f(8, null, null, null, null, null) },
    ],
  },
];

export function getEventsForMode(measure: MeasureData, mode: ArrangementMode) {
  if (mode === 'harmony') return measure.harmonyEvents;
  if (mode === 'lead') return measure.leadEvents;
  return measure.soloEvents;
}

export function resolveFrets(event: { frets: StringFrets; dropDFrets?: StringFrets }, tuning: TuningId): StringFrets {
  if (tuning === 'dropD' && event.dropDFrets) {
    return event.dropDFrets;
  }
  return event.frets;
}

export const ORCHESTRAL_SCORE_PIECE: PieceData = {
  id: 'orchestral-abc',
  shortTitle: 'Arrangement Orchestral (A–C)',
  title: 'Arrangement Orchestral — Sections A, B & C',
  subtitle: 'Cordes Arco, Bois & Pizzicato · 15 mesures · Partition importée',
  keyLabel: 'Polytonal / Jazz Orchestral',
  tempo: 120,
  timeSignature: '4/4',
  defaultTone: 'nylon',
  measures: MEASURES,
  systems: [
    { id: 'A1', anchorId: 'section-a', title: 'Section A · Mesures 1 à 4', startMeasure: 1, endMeasure: 4 },
    { id: 'A2', title: 'Section A · Mesures 5 à 8', startMeasure: 5, endMeasure: 8 },
    { id: 'B', anchorId: 'section-b', title: 'Section B · Mesures 9 à 11 (Piccolo / Clarinette & Cordes)', startMeasure: 9, endMeasure: 11 },
    { id: 'C', anchorId: 'section-c', title: 'Section C · Mesures 12 à 15 (Bois & Cordes Pizzicato)', startMeasure: 12, endMeasure: 15 },
  ],
  loops: [
    { id: 'all', label: 'Tout (1–15)', start: 1, end: 15 },
    { id: 'A', label: 'Section A (1–8)', start: 1, end: 8 },
    { id: 'B', label: 'Section B (9–11)', start: 9, end: 11 },
    { id: 'C', label: 'Section C (12–15)', start: 12, end: 15 },
  ],
  navSections: [
    { id: 'section-a', label: 'Section A' },
    { id: 'section-b', label: 'Section B' },
    { id: 'section-c', label: 'Section C' },
  ],
  hasOriginalScoreModal: true,
  footerNoteFr: 'Parties Bois (mesures 7–9 & 12) transcrites à l’octave inférieure (8vb) pour tessiture guitare.',
};

export const PIECES: PieceData[] = [
  MY_FUNNY_VALENTINE_PIECE,
  ORCHESTRAL_SCORE_PIECE,
];

export function generateAsciiTab(piece: PieceData, mode: ArrangementMode, tuning: TuningId): string {
  const tuningInfo = TUNINGS[tuning];
  const modeLabels: Record<ArrangementMode, string> = {
    solo: 'Guitare Solo (Chord-Melody)',
    harmony: 'Guitare Harmonie (Accords)',
    lead: 'Guitare Lead (Mélodie / Ligne)',
    duo: 'Vue Duo (Harmonie + Lead)',
  };

  const lines: string[] = [
    `TITRE : ${piece.title}`,
    `MODE  : ${modeLabels[mode]}`,
    `ACCORDAGE : ${tuningInfo.label}`,
    `MESURE : ${piece.timeSignature} | TEMPO : ${piece.tempo} BPM`,
    '',
  ];

  const renderChunk = (chunk: MeasureData[], track: 'harmony' | 'lead' | 'solo', label?: string) => {
    if (label) lines.push(label);
    const chordHeader: string[] = ['  '];
    const rows: string[][] = tuningInfo.stringNames.map((s) => [`${s}|`]);

    chunk.forEach((m) => {
      const events = track === 'harmony' ? m.harmonyEvents : track === 'lead' ? m.leadEvents : m.soloEvents;
      const slots = 16; // 16 sixteenth slots per 4/4 bar
      const grid: string[][] = Array.from({ length: 6 }, () => Array(slots).fill('--'));
      const chordSlots: string[] = Array(slots).fill('  ');

      if (m.section) {
        chordSlots[0] = `[${m.section}]`;
      }

      events.forEach((ev) => {
        if (ev.isRest) return;
        const slotIdx = Math.min(slots - 1, Math.max(0, Math.round(ev.beat * 4)));
        const frets = resolveFrets(ev, tuning);
        frets.forEach((fret, strIdx) => {
          if (fret !== null) {
            const str = String(fret);
            grid[strIdx][slotIdx] = str.length === 1 ? `${str}-` : str;
          }
        });
        if (ev.chordName) {
          chordSlots[slotIdx] = ev.chordName.padEnd(2, ' ');
        }
      });

      // Build chord header segment of exact width 32 chars
      let cSeg = '';
      for (let s = 0; s < slots; s++) {
        const token = chordSlots[s];
        if (token.trim().length > 0 && s * 2 >= cSeg.length) {
          cSeg += token + ' ';
        } else if (cSeg.length < (s + 1) * 2) {
          cSeg += ' '.repeat((s + 1) * 2 - cSeg.length);
        }
      }
      cSeg = cSeg.slice(0, slots * 2).padEnd(slots * 2, ' ');
      chordHeader.push(`${cSeg} `);

      for (let strIdx = 0; strIdx < 6; strIdx++) {
        rows[strIdx].push(`${grid[strIdx].join('')}|`);
      }
    });

    lines.push(chordHeader.join(''));
    rows.forEach((r) => lines.push(r.join('')));
    lines.push('');
  };

  piece.systems.forEach((sysDef, idx) => {
    const sys = piece.measures.filter(
      (m) => m.number >= sysDef.startMeasure && m.number <= sysDef.endMeasure
    );
    if (sys.length === 0) return;
    lines.push(`--- ${sysDef.title} ---`);
    if (mode === 'duo') {
      renderChunk(sys, 'harmony', 'Guitare 1 (Harmonie)');
      renderChunk(sys, 'lead', 'Guitare 2 (Mélodie / Lead)');
    } else {
      renderChunk(sys, mode);
    }
    if (idx < piece.systems.length - 1) lines.push('');
  });

  return lines.join('\n');
}
