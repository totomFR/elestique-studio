/**
 * Lien Studio ↔ After Effects : format des calques reçus, cadrage compo ↔ scène,
 * et appels au pont local (/api/ae/*, voir ae-bridge-server.ts).
 */
import { BoxRect, ElasticConfig } from '../types/elastic';
import { buildPullSelectionScript } from './aeExtractScript';

export interface AESelectionPayload {
  format: 'ELASTICMOTION_AE_V2';
  comp: { id: number; name: string; width: number; height: number; fps: number; duration: number; time: number };
  layers: { id: number; index: number; name: string; kind: 'text' | 'shape' | 'other' }[];
  mode: 'svg';
  bounds: { left: number; top: number; width: number; height: number };
  svgMarkup: string;
}

/** Compo AE d'où viennent les vecteurs (pour y renvoyer l'animation au même endroit). */
export interface AELink {
  compId: number;
  compName: string;
  width: number;
  height: number;
  fps: number;
  layers: AESelectionPayload['layers'];
}

/** Marge autour du cadre de compo dessiné sur la scène (px écran). */
const STAGE_MARGIN = 28;

/** La compo est affichée « contenue » au centre de la scène : k = px scène par px compo. */
export function compFit(stageW: number, stageH: number, compW: number, compH: number) {
  const k = Math.max(
    0.02,
    Math.min((stageW - STAGE_MARGIN * 2) / Math.max(1, compW), (stageH - STAGE_MARGIN * 2) / Math.max(1, compH))
  );
  return { k, w: compW * k, h: compH * k };
}

/** Taille actuelle de la scène (mise à jour par StageCanvas à chaque image). */
export const stageMetrics = { w: 960, h: 540 };

export function isSelectionPayload(v: unknown): v is AESelectionPayload {
  const p = v as AESelectionPayload;
  return Boolean(p && p.format === 'ELASTICMOTION_AE_V2' && p.comp && p.bounds && typeof p.svgMarkup === 'string');
}

/** Place les vecteurs reçus sur la scène exactement là où ils sont dans la compo. */
export function payloadToStudio(
  p: AESelectionPayload,
  config: ElasticConfig
): { configPatch: Partial<ElasticConfig>; box: BoxRect; link: AELink; summary: string } {
  const { k } = compFit(stageMetrics.w, stageMetrics.h, p.comp.width, p.comp.height);
  const b = p.bounds;
  const box: BoxRect = {
    x: (b.left + b.width / 2 - p.comp.width / 2) * k,
    y: (b.top + b.height / 2 - p.comp.height / 2) * k,
    width: b.width * k + config.paddingX * 2,
    height: b.height * k + config.paddingY * 2,
  };
  const names = p.layers.map((l) => l.name);
  return {
    configPatch: { sourceMode: 'svg', svgMarkup: p.svgMarkup },
    box,
    link: { compId: p.comp.id, compName: p.comp.name, width: p.comp.width, height: p.comp.height, fps: p.comp.fps, layers: p.layers },
    summary: `${names.length > 1 ? `${names.length} calques` : `« ${names[0]} »`} importé${names.length > 1 ? 's' : ''} depuis « ${p.comp.name} » (vecteurs, position exacte).`,
  };
}

// ------------------------------------------------------------------ pont local

export interface AEStatus {
  available: boolean; // le pont local répond (npm run dev)
  running: boolean; // After Effects est ouvert
  app: string | null;
  platform?: string;
}

export async function fetchAEStatus(): Promise<AEStatus> {
  try {
    const r = await fetch('/api/ae/status', { cache: 'no-store' });
    if (!r.ok) return { available: false, running: false, app: null };
    const j = await r.json();
    return { available: true, running: Boolean(j.running), app: j.app ?? null, platform: j.platform };
  } catch {
    return { available: false, running: false, app: null };
  }
}

export async function runInAE(script: string): Promise<{ ok: true; result: string } | { ok: false; error: string }> {
  try {
    const r = await fetch('/api/ae/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ script }),
    });
    const j = await r.json();
    if (!j.ok) return { ok: false, error: j.error || `Erreur ${r.status}` };
    return { ok: true, result: String(j.result ?? '') };
  } catch {
    return { ok: false, error: 'Le pont local ne répond pas : lance le Studio avec « npm run dev ».' };
  }
}

/** Lit les calques sélectionnés dans AE (via AppleScript). */
export async function pullSelectionFromAE(): Promise<{ ok: true; payload: AESelectionPayload } | { ok: false; error: string }> {
  const res = await runInAE(buildPullSelectionScript());
  if (!res.ok) return res;
  try {
    const j = JSON.parse(res.result);
    if (j && j.error) return { ok: false, error: j.error };
    if (!isSelectionPayload(j)) return { ok: false, error: 'Réponse inattendue d’After Effects.' };
    return { ok: true, payload: j };
  } catch {
    return { ok: false, error: `Réponse illisible d’After Effects : ${res.result.slice(0, 160)}` };
  }
}

/** Sélection déposée par le panneau AE « ElasticMotion Studio ». */
export async function readAEInbox(): Promise<AESelectionPayload | null> {
  try {
    const r = await fetch('/api/ae/inbox', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j.payload) return null;
    const p = JSON.parse(j.payload);
    return isSelectionPayload(p) ? p : null;
  } catch {
    return null;
  }
}
