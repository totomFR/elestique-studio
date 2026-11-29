import {
  BoxRect,
  createZeroHandleOffsets,
  HandCircleState,
  LetterHandleOffsets,
  LetterSpringState,
  PhysicsParams,
  PhysicsState,
  PointerState,
  PullState,
} from '../types/elastic';

export function createLetterState(): LetterSpringState {
  return {
    offsetX: 0,
    offsetY: 0,
    velX: 0,
    velY: 0,
    bendTopX: 0,
    bendTopVelX: 0,
    bendMidX: 0,
    bendMidVelX: 0,
    scaleX: 1,
    scaleVelX: 0,
    scaleY: 1,
    scaleVelY: 0,
    rot: 0,
    rotVel: 0,
  };
}

export function createInitialPhysicsState(
  initialBox: BoxRect,
  glyphCount: number
): PhysicsState {
  const count = Math.max(1, glyphCount);
  return {
    box: { ...initialBox },
    settledWidth: initialBox.width,
    settledWidthVel: 0,
    settledHeight: initialBox.height,
    settledHeightVel: 0,
    boxVelX: 0,
    boxVelY: 0,
    prevBox: { ...initialBox },
    letters: Array.from({ length: count }, () => createLetterState()),
    heldOffsets: Array.from({ length: count }, () => createZeroHandleOffsets()),
    wavePhase: 0,
    waveSourceIdx: 0,
    waveEnergy: 0,
  };
}

export function resizeLetterStates(
  state: PhysicsState,
  glyphCount: number
): void {
  const target = Math.max(1, glyphCount);
  if (state.letters.length !== target) {
    if (state.letters.length < target) {
      while (state.letters.length < target) {
        state.letters.push(createLetterState());
      }
    } else {
      state.letters.length = target;
    }
  }
  if (state.heldOffsets.length !== target) {
    if (state.heldOffsets.length < target) {
      while (state.heldOffsets.length < target) {
        state.heldOffsets.push(createZeroHandleOffsets());
      }
    } else {
      state.heldOffsets.length = target;
    }
  }
}

export interface GlyphLayout {
  index: number;
  char: string;
  baseCenterX: number; // relative to box center
  baseCenterY: number; // relative to box center
  baseWidth: number;
  baseHeight: number;
}

function handleOffsetsToTargets(
  h: LetterHandleOffsets,
  baseHeight: number
): {
  ox: number;
  oy: number;
  sx: number;
  sy: number;
  bendTop: number;
  bendMid: number;
  rot: number;
} {
  const refH = Math.max(36, baseHeight);
  // Top anchor pulls upward (-topDy) keeping bottom anchored (+topDy * 0.5 shift)
  const topStretchY = -h.topDy / refH;
  // Bottom anchor pulls downward (+bottomDy) keeping top anchored (+bottomDy * 0.5 shift)
  const bottomStretchY = h.bottomDy / refH;
  const vertStretch = topStretchY + bottomStretchY;

  const centerDist = Math.hypot(h.centerDx, h.centerDy);
  const centerHorizStretch =
    centerDist > 1
      ? (Math.abs(h.centerDx) / Math.max(1, centerDist)) * (Math.abs(h.centerDx) / refH) * 0.65
      : 0;
  const centerVertStretch =
    centerDist > 1
      ? (Math.abs(h.centerDy) / Math.max(1, centerDist)) * (Math.abs(h.centerDy) / refH) * 0.65
      : 0;

  const ox = h.centerDx * 0.65 + (h.topDx + h.bottomDx) * 0.18;
  const oy = h.centerDy * 0.65 + h.topDy * 0.48 + h.bottomDy * 0.48;

  const sy = Math.max(-0.55, Math.min(2.0, vertStretch + centerVertStretch));
  const sx = Math.max(-0.45, Math.min(2.0, centerHorizStretch - vertStretch * 0.2));

  const bendTop = h.topDx * 0.9 - h.bottomDx * 0.72 + h.centerDx * 0.25;
  const bendMid = h.centerDx * 0.5 + (h.topDx + h.bottomDx) * 0.35;
  const rot = Math.max(
    -0.4,
    Math.min(0.4, (h.topDx - h.bottomDx) * 0.0022 + h.centerDx * 0.0012)
  );

  return { ox, oy, sx, sy, bendTop, bendMid, rot };
}

/**
 * Step the spring-damper physics simulation forward by dt seconds.
 * Supports:
 * - Box resize/drag inertia
 * - Top/Center/Bottom letter handles (pull & snap or hold pose)
 * - Hand Force Circle (Cercle de la main) repulsion & wake
 * - Optional neighbor spring coupling OR traveling wave effect ("Affecter les autres")
 */
export function stepPhysics(
  state: PhysicsState,
  targetBox: BoxRect,
  pointer: PointerState,
  hand: HandCircleState,
  pull: PullState,
  params: PhysicsParams,
  glyphLayouts: GlyphLayout[],
  allowPointerPush: boolean,
  dtRaw: number
): { sizeDelta: number; moveDelta: number; pushForce: number; justSnapped: boolean } {
  const dt = Math.min(Math.max(dtRaw, 0.001), 0.033);

  const dxBox = targetBox.x - state.prevBox.x;
  const dyBox = targetBox.y - state.prevBox.y;
  const dwBox = targetBox.width - state.prevBox.width;
  const dhBox = targetBox.height - state.prevBox.height;

  const instVx = dxBox / dt;
  const instVy = dyBox / dt;
  const instVw = dwBox / dt;
  const instVh = dhBox / dt;

  const velBlend = 1 - Math.exp(-26 * dt);
  state.boxVelX += (instVx - state.boxVelX) * velBlend;
  state.boxVelY += (instVy - state.boxVelY) * velBlend;

  state.box = { ...targetBox };
  state.prevBox = { ...targetBox };

  const boxK = params.stiffness * 0.85;
  const boxD = params.damping * 0.92;

  const fw = (targetBox.width - state.settledWidth) * boxK - state.settledWidthVel * boxD;
  state.settledWidthVel += fw * dt;
  state.settledWidth += state.settledWidthVel * dt;

  const fh = (targetBox.height - state.settledHeight) * boxK - state.settledHeightVel * boxD;
  state.settledHeightVel += fh * dt;
  state.settledHeight += state.settledHeightVel * dt;

  const widthLagRatio =
    (state.settledWidth - targetBox.width) / Math.max(40, targetBox.width);
  const heightLagRatio =
    (state.settledHeight - targetBox.height) / Math.max(40, targetBox.height);

  const count = Math.max(1, glyphLayouts.length);
  resizeLetterStates(state, count);

  let maxPush = 0;
  let justSnapped = false;

  let activePullDx = 0;
  let activePullDy = 0;
  let activePullDist = 0;
  const snapLimit = Math.max(50, params.snapDistance);

  // Trigger wave energy when moving/pulling
  if (pull.active && pull.letterIndex >= 0 && pull.letterIndex < count) {
    activePullDx = pull.currentX - pull.startX;
    activePullDy = pull.currentY - pull.startY;
    activePullDist = Math.hypot(activePullDx, activePullDy);

    if (params.affectOthers && params.waveStyle === 'wave') {
      state.waveSourceIdx = pull.letterIndex;
      state.waveEnergy = Math.max(
        state.waveEnergy,
        Math.min(1.2, activePullDist / snapLimit)
      );
    }

    if (params.releaseSnap && activePullDist >= snapLimit) {
      // Snap back!
      const snappedIdx = pull.letterIndex;
      const snappedLetter = state.letters[snappedIdx];
      const nx = activePullDist > 0.001 ? activePullDx / activePullDist : 0;
      const ny = activePullDist > 0.001 ? activePullDy / activePullDist : 0;

      snappedLetter.velX -= nx * 740;
      snappedLetter.velY -= ny * 740;
      snappedLetter.scaleVelX -= Math.abs(nx) * 7.8;
      snappedLetter.scaleVelY -= Math.abs(ny) * 7.8;
      snappedLetter.bendTopVelX -= nx * 380;
      snappedLetter.bendMidVelX -= nx * 460;

      if (params.affectOthers) {
        const shock = params.neighborCoupling;
        if (snappedIdx > 0) {
          const left = state.letters[snappedIdx - 1];
          left.velX -= nx * 360 * shock;
          left.velY -= ny * 260 * shock;
          left.bendTopVelX -= nx * 210 * shock;
        }
        if (snappedIdx < count - 1) {
          const right = state.letters[snappedIdx + 1];
          right.velX -= nx * 360 * shock;
          right.velY -= ny * 260 * shock;
          right.bendTopVelX -= nx * 210 * shock;
        }
        if (params.waveStyle === 'wave') {
          state.waveSourceIdx = snappedIdx;
          state.waveEnergy = 1.35;
        }
      }

      pull.active = false;
      pull.snapped = true;
      justSnapped = true;
      activePullDx = 0;
      activePullDy = 0;
      activePullDist = 0;
    }
  }

  // Advance traveling wave if active
  if (params.affectOthers && params.waveStyle === 'wave') {
    state.wavePhase += dt * (9.5 + params.stiffness * 0.02);
    state.waveEnergy *= Math.exp(-params.damping * 0.28 * dt);
    if (state.waveEnergy < 0.005) state.waveEnergy = 0;
  } else {
    state.waveEnergy = 0;
  }

  const prevOffsetsX = state.letters.map((l) => l.offsetX);
  const prevOffsetsY = state.letters.map((l) => l.offsetY);
  const prevScalesX = state.letters.map((l) => l.scaleX);
  const prevScalesY = state.letters.map((l) => l.scaleY);
  const prevBendsTop = state.letters.map((l) => l.bendTopX);

  const coupling = params.affectOthers
    ? Math.max(0, Math.min(1, params.neighborCoupling))
    : 0;

  for (let i = 0; i < count; i++) {
    const layout = glyphLayouts[i];
    const letter = state.letters[i];
    const held = state.heldOffsets[i];
    const isBeingPulled = pull.active && pull.letterIndex === i;

    const normX = count > 1 ? i / (count - 1) - 0.5 : 0;
    const cascade = 1 - Math.abs(normX) * params.letterLag * 0.42;
    const k = params.stiffness * cascade;
    const d = params.damping * (1 - params.letterLag * 0.15);

    // 1. Box movement & resize inertia
    const moveDirX = Math.max(-1800, Math.min(1800, state.boxVelX));
    const moveDirY = Math.max(-1800, Math.min(1800, state.boxVelY));

    const resizeLagX =
      widthLagRatio * targetBox.width * normX * (0.42 + params.letterLag * 0.55);
    const resizeLagY = heightLagRatio * targetBox.height * 0.14;

    const inertiaOffsetX =
      -moveDirX *
      (0.018 + params.letterLag * 0.022) *
      (1 + i * 0.04 * params.letterLag);
    const inertiaOffsetY = -moveDirY * (0.015 + params.letterLag * 0.018);

    // 2. Coupled neighbor springs OR traveling wave
    let neighborOffsetX = 0;
    let neighborOffsetY = 0;
    let neighborScaleX = 0;
    let neighborScaleY = 0;
    let neighborBendX = 0;
    let neighborCount = 0;

    if (coupling > 0 && !isBeingPulled) {
      if (i > 0) {
        neighborOffsetX += prevOffsetsX[i - 1];
        neighborOffsetY += prevOffsetsY[i - 1];
        neighborScaleX += prevScalesX[i - 1] - 1;
        neighborScaleY += prevScalesY[i - 1] - 1;
        neighborBendX += prevBendsTop[i - 1];
        neighborCount++;
      }
      if (i < count - 1) {
        neighborOffsetX += prevOffsetsX[i + 1];
        neighborOffsetY += prevOffsetsY[i + 1];
        neighborScaleX += prevScalesX[i + 1] - 1;
        neighborScaleY += prevScalesY[i + 1] - 1;
        neighborBendX += prevBendsTop[i + 1];
        neighborCount++;
      }

      if (neighborCount > 0) {
        neighborOffsetX = (neighborOffsetX / neighborCount) * coupling * 0.62;
        neighborOffsetY = (neighborOffsetY / neighborCount) * coupling * 0.58;
        neighborScaleX = (neighborScaleX / neighborCount) * coupling * 0.45;
        neighborScaleY = (neighborScaleY / neighborCount) * coupling * 0.45;
        neighborBendX = (neighborBendX / neighborCount) * coupling * 0.52;
      }

      // Add sinusoidal traveling wave ripple when waveStyle === 'wave'
      if (params.waveStyle === 'wave' && state.waveEnergy > 0.01 && i !== state.waveSourceIdx) {
        const distIdx = Math.abs(i - state.waveSourceIdx);
        const waveArg = state.wavePhase - distIdx * (0.65 + params.letterLag * 0.9);
        const envelope = Math.exp(-distIdx * 0.24) * state.waveEnergy * coupling;
        const wSin = Math.sin(waveArg);
        neighborOffsetY += wSin * envelope * 26;
        neighborScaleY += wSin * envelope * 0.24;
        neighborBendX += Math.cos(waveArg) * envelope * 18;
      }
    }

    // 3. Held / Keyframed Top-Center-Bottom handle offsets
    let effectiveHandle: LetterHandleOffsets = held;
    if (isBeingPulled) {
      effectiveHandle = {
        ...held,
        topDx: held.topDx + (pull.anchor === 'top' ? activePullDx : 0),
        topDy: held.topDy + (pull.anchor === 'top' ? activePullDy : 0),
        centerDx: held.centerDx + (pull.anchor === 'center' ? activePullDx : 0),
        centerDy: held.centerDy + (pull.anchor === 'center' ? activePullDy : 0),
        bottomDx: held.bottomDx + (pull.anchor === 'bottom' ? activePullDx : 0),
        bottomDy: held.bottomDy + (pull.anchor === 'bottom' ? activePullDy : 0),
      };
      const tension = Math.min(1, activePullDist / snapLimit);
      maxPush = Math.max(maxPush, tension);
    }

    const hTargets = handleOffsetsToTargets(effectiveHandle, layout.baseHeight);

    // 4. Hand Circle (Cercle de la main) + Pointer repulsion
    let pushOffsetX = 0;
    let pushOffsetY = 0;
    let pushBend = 0;
    let pushSquashX = 0;
    let pushSquashY = 0;

    // Choose active force circle: explicit HandCircle if active, else pointer hover if allowed
    const useHand = hand.active;
    const forceActive =
      !isBeingPulled && (useHand || (allowPointerPush && !pull.active && pointer.active));
    const fxPos = useHand ? hand.x : pointer.x;
    const fyPos = useHand ? hand.y : pointer.y;
    const fRadius = Math.max(24, useHand ? hand.radius : params.pushRadius);
    const fVx = useHand ? hand.vx : pointer.vx;
    const fVy = useHand ? hand.vy : pointer.vy;

    if (forceActive) {
      const worldGlyphX = targetBox.x + layout.baseCenterX;
      const worldGlyphY = targetBox.y + layout.baseCenterY;
      const rx = worldGlyphX - fxPos;
      const ry = worldGlyphY - fyPos;
      const dist = Math.hypot(rx, ry);

      if (dist < fRadius) {
        const t = 1 - dist / fRadius;
        const falloff = t * t * (3 - 2 * t);
        const pressBoost = useHand ? 1.45 : pointer.pressing ? 1.65 : 1.0;
        const strength = params.pushStrength * pressBoost * 28;
        const nx = dist > 0.001 ? rx / dist : normX >= 0 ? 1 : -1;
        const ny = dist > 0.001 ? ry / dist : 0;

        pushOffsetX = nx * falloff * strength + fVx * 0.006 * falloff;
        pushOffsetY = ny * falloff * strength * 0.55 + fVy * 0.004 * falloff;

        const localYNorm =
          (fyPos - worldGlyphY) / Math.max(20, layout.baseHeight * 0.5);
        pushBend =
          nx * falloff * strength * 0.9 * Math.max(-1.2, Math.min(1.2, localYNorm));

        pushSquashX = -falloff * 0.16 * params.pushStrength;
        pushSquashY = falloff * 0.12 * params.pushStrength;

        maxPush = Math.max(maxPush, falloff);

        if (params.affectOthers && params.waveStyle === 'wave' && falloff > 0.25) {
          state.waveSourceIdx = i;
          state.waveEnergy = Math.max(state.waveEnergy, falloff * 0.75);
        }
      }
    }

    const targetOffsetX =
      resizeLagX + inertiaOffsetX + neighborOffsetX + hTargets.ox + pushOffsetX;
    const targetOffsetY =
      resizeLagY + inertiaOffsetY + neighborOffsetY + hTargets.oy + pushOffsetY;

    const pullK = isBeingPulled ? Math.max(k, 380) : k;
    const pullD = isBeingPulled ? Math.max(d, 22) : d;

    const fx = (targetOffsetX - letter.offsetX) * pullK - letter.velX * pullD;
    letter.velX += fx * dt;
    letter.offsetX += letter.velX * dt;

    const fy = (targetOffsetY - letter.offsetY) * pullK - letter.velY * pullD;
    letter.velY += fy * dt;
    letter.offsetY += letter.velY * dt;

    // Curved Bending
    const bendScale = params.elasticBend;
    const resizeShearX =
      -normX * (instVw / Math.max(120, targetBox.width)) * 14 * bendScale;
    const moveShearX = -moveDirX * 0.032 * bendScale;

    const targetBendTop = Math.max(
      -95,
      Math.min(
        95,
        moveShearX + resizeShearX - pushBend * 0.65 + hTargets.bendTop + neighborBendX
      )
    );
    const targetBendMid = Math.max(
      -85,
      Math.min(
        85,
        moveShearX * 0.72 +
          resizeShearX * 1.15 +
          pushBend * 1.25 +
          hTargets.bendMid -
          widthLagRatio * normX * 95 * bendScale +
          neighborBendX * 0.75
      )
    );

    const kBend = pullK * 0.88;
    const dBend = pullD * 0.84;

    const fbt = (targetBendTop - letter.bendTopX) * kBend - letter.bendTopVelX * dBend;
    letter.bendTopVelX += fbt * dt;
    letter.bendTopX += letter.bendTopVelX * dt;

    const fbm = (targetBendMid - letter.bendMidX) * kBend - letter.bendMidVelX * dBend;
    letter.bendMidVelX += fbm * dt;
    letter.bendMidX += letter.bendMidVelX * dt;

    // Elastic Squash & Stretch
    const targetScaleX = Math.max(
      0.4,
      Math.min(
        2.8,
        1 +
          widthLagRatio * 0.55 * bendScale +
          pushSquashX +
          hTargets.sx +
          neighborScaleX
      )
    );
    const targetScaleY = Math.max(
      0.4,
      Math.min(
        2.8,
        1 +
          heightLagRatio * 0.55 * bendScale -
          widthLagRatio * 0.18 +
          pushSquashY +
          hTargets.sy +
          neighborScaleY
      )
    );

    const fsx = (targetScaleX - letter.scaleX) * pullK * 1.05 - letter.scaleVelX * pullD;
    letter.scaleVelX += fsx * dt;
    letter.scaleX += letter.scaleVelX * dt;

    const fsy = (targetScaleY - letter.scaleY) * pullK * 1.05 - letter.scaleVelY * pullD;
    letter.scaleVelY += fsy * dt;
    letter.scaleY += letter.scaleVelY * dt;

    const neighborTilt =
      (i > 0 ? prevOffsetsY[i - 1] * 0.0018 : 0) -
      (i < count - 1 ? prevOffsetsY[i + 1] * 0.0018 : 0);

    const targetRot = Math.max(
      -0.4,
      Math.min(
        0.4,
        (-moveDirX * 0.00018 + (letter.bendTopX - letter.offsetX * 0.25) * 0.0022) *
          bendScale +
          hTargets.rot +
          neighborTilt * coupling
      )
    );
    const fr = (targetRot - letter.rot) * pullK * 0.9 - letter.rotVel * pullD * 0.9;
    letter.rotVel += fr * dt;
    letter.rot += letter.rotVel * dt;
  }

  const sizeDelta = Math.min(1, (Math.abs(instVw) + Math.abs(instVh)) / 1200);
  const moveDelta = Math.min(1, Math.hypot(instVx, instVy) / 1400);

  return {
    sizeDelta,
    moveDelta,
    pushForce: Math.min(1, maxPush),
    justSnapped,
  };
}
