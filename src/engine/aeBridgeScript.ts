import { BoxRect, ElasticConfig } from '../types/elastic';
import { buildStandaloneExtractScript } from './aeExtractScript';
import { AELink, AESelectionPayload, isSelectionPayload } from './aeLink';

export interface AEBridgePayload {
  format: 'ELASTICMOTION_AE_V1';
  layerName: string;
  layerType: 'text' | 'shape' | 'illustrator';
  compWidth: number;
  compHeight: number;
  boxWidth: number;
  boxHeight: number;
  text?: string;
  textColor?: string;
  svgMarkup?: string;
}

/** Script autonome à lancer dans AE (Fichier › Scripts) : décrit la sélection en vecteurs. */
export function generateAEImportBridgeScript(): string {
  return buildStandaloneExtractScript();
}

/**
 * Parses either an `ELASTICMOTION_AE_V1` JSON string (even with surrounding text/BOM)
 * OR a raw `<svg>...</svg>` string (such as copied directly from Adobe Illustrator).
 */
export function parseExternalAssetInput(raw: string): {
  ok: true;
  configPatch: Partial<ElasticConfig>;
  boxPatch?: Partial<BoxRect>;
  link?: AELink;
  payload?: AESelectionPayload;
  summary: string;
} | {
  ok: false;
  error: string;
} {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Le champ est vide.' };
  }

  // Helpful error if user accidentally pastes raw AE Keyframes (Cmd+C on timeline)
  if (trimmed.indexOf('Adobe After Effects') === 0 && trimmed.includes('Keyframe Data')) {
    return {
      ok: false,
      error:
        'Vous avez collé des keyframes After Effects. Pour importer un calque (Texte, Forme ou Illustrator), exécutez le script ElasticMotion_Depuis_AE.jsx dans After Effects et collez le JSON généré.',
    };
  }

  // Case 1: Raw SVG pasted from Illustrator or file (even with <?xml?> header)
  if (trimmed.includes('<svg') && trimmed.includes('</svg>')) {
    const startIdx = trimmed.indexOf('<svg');
    const endIdx = trimmed.lastIndexOf('</svg>') + 6;
    const svgClean = trimmed.slice(startIdx, endIdx);
    return {
      ok: true,
      configPatch: {
        sourceMode: 'svg',
        svgMarkup: svgClean,
      },
      summary: 'Vecteur SVG importé (compatible Illustrator & formes).',
    };
  }

  // Case 2: JSON from ElasticMotion_Depuis_AE.jsx (extract JSON block even if wrapped)
  let jsonCandidate = trimmed;
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    jsonCandidate = trimmed.slice(firstBrace, lastBrace + 1);
  }

  try {
    const any = JSON.parse(jsonCandidate);
    if (isSelectionPayload(any)) {
      return { ok: true, configPatch: { sourceMode: 'svg', svgMarkup: any.svgMarkup }, payload: any, summary: '' };
    }
    const parsed = any as Partial<AEBridgePayload>;
    if (parsed.format !== 'ELASTICMOTION_AE_V1') {
      return {
        ok: false,
        error:
          'Format JSON non reconnu. Utilisez le script ElasticMotion_Depuis_AE.jsx dans After Effects ou collez un code <svg>.',
      };
    }

    const boxPatch: Partial<BoxRect> | undefined =
      parsed.boxWidth && parsed.boxHeight
        ? {
            width: Math.max(80, Math.min(540, Math.round(parsed.boxWidth))),
            height: Math.max(60, Math.min(380, Math.round(parsed.boxHeight))),
          }
        : undefined;

    if (parsed.layerType === 'text' && parsed.text) {
      return {
        ok: true,
        configPatch: {
          sourceMode: 'text',
          text: parsed.text.replace(/\s+/g, ' ').trim().slice(0, 24),
          ...(parsed.textColor ? { textColor: parsed.textColor } : {}),
        },
        boxPatch,
        summary: `Calque Texte « ${parsed.layerName || parsed.text} » importé depuis After Effects.`,
      };
    }

    if (parsed.svgMarkup) {
      return {
        ok: true,
        configPatch: {
          sourceMode: 'svg',
          svgMarkup: parsed.svgMarkup,
        },
        boxPatch,
        summary: `Calque vectoriel « ${parsed.layerName || 'Forme'} » importé depuis After Effects.`,
      };
    }

    return { ok: false, error: 'Le payload ne contient ni texte ni tracé vectoriel.' };
  } catch {
    return {
      ok: false,
      error:
        'Contenu invalide : collez un code <svg> (Illustrator) ou le JSON généré par ElasticMotion_Depuis_AE.jsx.',
    };
  }
}
