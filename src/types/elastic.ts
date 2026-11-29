export type SourceMode = 'text' | 'svg';

export type InteractionMode = 'auto' | 'points' | 'hand' | 'frame';

export type TimelineMode = 'live' | 'keyframes';

export type WaveStyle = 'spring' | 'wave';

export type LetterPointAnchor = 'top' | 'center' | 'bottom';

export type ArtboardBg = 'light' | 'dark' | 'transparent';

export type FontOptionId =
  | 'barlow'
  | 'antonio'
  | 'oswald'
  | 'archivo'
  | 'bricolage'
  | 'fraunces';

export interface FontOption {
  id: FontOptionId;
  label: string;
  family: string;
  weight: number;
}

export const FONT_OPTIONS: FontOption[] = [
  { id: 'barlow', label: 'Barlow Condensed', family: '"Barlow Condensed", sans-serif', weight: 800 },
  { id: 'antonio', label: 'Antonio Bold', family: '"Antonio", sans-serif', weight: 700 },
  { id: 'oswald', label: 'Oswald Condensed', family: '"Oswald", sans-serif', weight: 700 },
  { id: 'archivo', label: 'Archivo Black', family: '"Archivo Black", sans-serif', weight: 400 },
  { id: 'bricolage', label: 'Bricolage Grotesque', family: '"Bricolage Grotesque", sans-serif', weight: 800 },
  { id: 'fraunces', label: 'Fraunces Display', family: '"Fraunces", serif', weight: 700 },
];

export interface PhysicsParams {
  stiffness: number;        // 60..420
  damping: number;          // 4..28
  letterLag: number;        // 0..1
  elasticBend: number;      // 0..2.2
  pushRadius: number;       // 30..180 px (Cercle de la main radius)
  pushStrength: number;     // 0..2.0
  neighborCoupling: number; // 0..1
  snapDistance: number;     // 60..240 px
  affectOthers: boolean;    // Whether pulling/deforming a letter affects neighbors
  waveStyle: WaveStyle;     // 'spring' (coupled chain) | 'wave' (traveling ripple)
  releaseSnap: boolean;     // true = releasing handle snaps back with elastic deformation; false = holds sculpted pose
}

export interface PhysicsPreset {
  id: string;
  name: string;
  description: string;
  params: PhysicsParams;
}

export const PHYSICS_PRESETS: PhysicsPreset[] = [
  {
    id: 'video-rubber',
    name: 'Caoutchouc (Vidéo)',
    description: 'Rebond vif et courbure organique fidèle à la référence',
    params: {
      stiffness: 210,
      damping: 11,
      letterLag: 0.45,
      elasticBend: 1.25,
      pushRadius: 95,
      pushStrength: 1.15,
      neighborCoupling: 0.68,
      snapDistance: 135,
      affectOthers: true,
      waveStyle: 'spring',
      releaseSnap: true,
    },
  },
  {
    id: 'soft-jelly',
    name: 'Gelée & Vague',
    description: 'Propagation en vague souple sur toutes les lettres',
    params: {
      stiffness: 115,
      damping: 6.5,
      letterLag: 0.72,
      elasticBend: 1.75,
      pushRadius: 120,
      pushStrength: 1.5,
      neighborCoupling: 0.88,
      snapDistance: 165,
      affectOthers: true,
      waveStyle: 'wave',
      releaseSnap: true,
    },
  },
  {
    id: 'snappy-spring',
    name: 'Ressort Sec',
    description: 'Réponse nerveuse avec micro-rebond rapide',
    params: {
      stiffness: 340,
      damping: 16,
      letterLag: 0.25,
      elasticBend: 0.85,
      pushRadius: 75,
      pushStrength: 0.9,
      neighborCoupling: 0.52,
      snapDistance: 105,
      affectOthers: true,
      waveStyle: 'spring',
      releaseSnap: true,
    },
  },
  {
    id: 'heavy-fluid',
    name: 'Fluide Lourd',
    description: 'Inertie prononcée et retour sans oscillation',
    params: {
      stiffness: 145,
      damping: 20,
      letterLag: 0.6,
      elasticBend: 1.35,
      pushRadius: 110,
      pushStrength: 1.25,
      neighborCoupling: 0.75,
      snapDistance: 150,
      affectOthers: true,
      waveStyle: 'wave',
      releaseSnap: false,
    },
  },
];

export interface ElasticConfig {
  sourceMode: SourceMode;
  text: string;
  svgMarkup: string;
  fontId: FontOptionId;
  letterSpacing: number; // -0.06 .. 0.16 em
  paddingX: number;      // 4..48 px
  paddingY: number;      // 4..48 px
  textColor: string;
  boxColor: string;
  borderColor: string;
  borderWidth: number;   // 0..10 px
  borderRadius: number;  // 0..48 px
  showBox: boolean;
  clipToBox: boolean;
  artboardBg: ArtboardBg;
}

export interface BoxRect {
  x: number;      // center x relative to stage center
  y: number;      // center y relative to stage center
  width: number;
  height: number;
}

export interface LetterHandleOffsets {
  topDx: number;
  topDy: number;
  centerDx: number;
  centerDy: number;
  bottomDx: number;
  bottomDy: number;
}

export function createZeroHandleOffsets(): LetterHandleOffsets {
  return {
    topDx: 0,
    topDy: 0,
    centerDx: 0,
    centerDy: 0,
    bottomDx: 0,
    bottomDy: 0,
  };
}

export interface LetterSpringState {
  offsetX: number;
  offsetY: number;
  velX: number;
  velY: number;
  bendTopX: number;
  bendTopVelX: number;
  bendMidX: number;
  bendMidVelX: number;
  scaleX: number;
  scaleVelX: number;
  scaleY: number;
  scaleVelY: number;
  rot: number;
  rotVel: number;
}

export interface PullState {
  active: boolean;
  snapped: boolean;
  letterIndex: number;
  anchor: LetterPointAnchor;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  anchorWorldX: number;
  anchorWorldY: number;
}

export interface PhysicsState {
  box: BoxRect;
  settledWidth: number;
  settledWidthVel: number;
  settledHeight: number;
  settledHeightVel: number;
  boxVelX: number;
  boxVelY: number;
  prevBox: BoxRect;
  letters: LetterSpringState[];
  /** Persistent sculpted offsets when releaseSnap === false */
  heldOffsets: LetterHandleOffsets[];
  /** Traveling wave memory for waveStyle === 'wave' */
  wavePhase: number;
  waveSourceIdx: number;
  waveEnergy: number;
}

export interface PointerState {
  active: boolean;
  pressing: boolean;
  x: number; // relative to stage center
  y: number; // relative to stage center
  vx: number;
  vy: number;
}

export interface HandCircleState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
}

export interface BoxKeyframe {
  id: string;
  time: number;
  box: BoxRect;
}

export interface HandKeyframe {
  id: string;
  time: number;
  x: number;
  y: number;
  radius: number;
  active: boolean;
}

export interface LetterKeyframe {
  id: string;
  time: number;
  handles: Record<number, LetterHandleOffsets>;
}

export interface KeyframeProject {
  duration: number;
  fps: number;
  boxKeyframes: BoxKeyframe[];
  handKeyframes: HandKeyframe[];
  letterKeyframes: LetterKeyframe[];
}

export interface RecordedGlyphSample {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  skewDeg: number;
  rotDeg: number;
  bendMidX: number;
}

export interface RecordedFrame {
  time: number;
  box: BoxRect;
  pointer: {
    active: boolean;
    x: number;
    y: number;
  };
  glyphs: RecordedGlyphSample[];
  activity: {
    sizeDelta: number;
    moveDelta: number;
    pushForce: number;
  };
}

export interface Take {
  id: string;
  name: string;
  createdAt: number;
  fps: number;
  duration: number;
  frames: RecordedFrame[];
  trimStart: number;
  trimEnd: number;
}

export interface AEExportOptions {
  compName: string;
  compWidth: number;
  compHeight: number;
  fps: number;
  includeArtboardBg: boolean;
  useTrackMatte: boolean;
  includeSkewEffect: boolean;
  includeControlNull: boolean;
}
