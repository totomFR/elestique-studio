import React, { useMemo, useState } from 'react';
import { X, Download, Copy, Film, FileJson, Check } from 'lucide-react';
import { AEExportOptions, ElasticConfig, Take } from '../types/elastic';
import {
  generateAEKeyframeData,
  generateExtendScript,
  generateMotionJSON,
} from '../engine/aeExporter';

interface AfterEffectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  take: Take | null;
  config: ElasticConfig;
  onExportVideo: (options: { width: number; height: number; transparent: boolean }) => void;
  isRenderingVideo: boolean;
}

const COMP_PRESETS = [
  { label: '1920 × 1080 (16:9 HD)', w: 1920, h: 1080 },
  { label: '1080 × 1920 (9:16 Reels)', w: 1080, h: 1920 },
  { label: '1080 × 1080 (1:1 Carré)', w: 1080, h: 1080 },
  { label: '1280 × 720 (720p)', w: 1280, h: 720 },
];

export const AfterEffectsModal: React.FC<AfterEffectsModalProps> = ({
  isOpen,
  onClose,
  take,
  config,
  onExportVideo,
  isRenderingVideo,
}) => {
  const [options, setOptions] = useState<AEExportOptions>({
    compName: 'ElasticMotion_Comp',
    compWidth: 1920,
    compHeight: 1080,
    fps: 60,
    includeArtboardBg: true,
    useTrackMatte: true,
    includeSkewEffect: true,
    includeControlNull: true,
  });

  const [keyframeTarget, setKeyframeTarget] = useState<'box' | number>('box');
  const [copiedState, setCopiedState] = useState<'jsx' | 'kf' | null>(null);

  const jsxCode = useMemo(() => {
    if (!take) return '';
    return generateExtendScript(take, config, options);
  }, [take, config, options]);

  if (!isOpen) return null;

  const chars =
    config.sourceMode === 'text'
      ? Array.from(config.text.length > 0 ? config.text : 'ELASTIC')
      : ['SVG'];

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyJsx = async () => {
    if (!jsxCode) return;
    await navigator.clipboard.writeText(jsxCode);
    setCopiedState('jsx');
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleCopyKeyframes = async () => {
    if (!take) return;
    const data = generateAEKeyframeData(
      take,
      {
        compWidth: options.compWidth,
        compHeight: options.compHeight,
        fps: options.fps,
      },
      keyframeTarget
    );
    await navigator.clipboard.writeText(data);
    setCopiedState('kf');
    setTimeout(() => setCopiedState(null), 2200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#14171C] border border-[#232832] rounded-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#232832]">
          <div>
            <h2 className="text-base font-bold text-[#F4F6F8]">
              Envoyer l’animation vers Adobe After Effects
            </h2>
            <p className="text-xs text-[#9AA4B2] mt-0.5">
              Exportez en script ExtendScript (.jsx), collez les keyframes directement ou rendez une vidéo Alpha.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#9AA4B2] hover:text-[#F4F6F8] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {!take ? (
            <div className="p-6 rounded-lg bg-[#0D0F12] border border-[#232832] text-center space-y-2">
              <div className="text-sm font-semibold text-[#F4F6F8]">
                Aucune prise enregistrée pour le moment
              </div>
              <p className="text-xs text-[#9AA4B2] max-w-md mx-auto">
                Fermez cette fenêtre, cliquez sur <strong>Enregistrer</strong>{' '}
                (ou activez <strong>Armer au clic</strong>) et manipulez le cadre ou les lettres pendant quelques secondes.
              </p>
            </div>
          ) : (
            <>
              {/* Composition Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9AA4B2] mb-1.5">
                    Nom de la composition
                  </label>
                  <input
                    type="text"
                    value={options.compName}
                    onChange={(e) =>
                      setOptions((o) => ({ ...o, compName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs bg-[#0D0F12] border border-[#232832] rounded-md text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9AA4B2] mb-1.5">
                    Format de composition
                  </label>
                  <select
                    value={`${options.compWidth}x${options.compHeight}`}
                    onChange={(e) => {
                      const [w, h] = e.target.value.split('x').map(Number);
                      setOptions((o) => ({ ...o, compWidth: w, compHeight: h }));
                    }}
                    className="w-full px-3 py-2 text-xs bg-[#0D0F12] border border-[#232832] rounded-md text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]"
                  >
                    {COMP_PRESETS.map((p) => (
                      <option key={p.label} value={`${p.w}x${p.h}`}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9AA4B2] mb-1.5">
                    Cadence (FPS)
                  </label>
                  <select
                    value={options.fps}
                    onChange={(e) =>
                      setOptions((o) => ({
                        ...o,
                        fps: parseInt(e.target.value, 10),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs bg-[#0D0F12] border border-[#232832] rounded-md text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]"
                  >
                    <option value={60}>60 fps (Fluide temps réel)</option>
                    <option value={30}>30 fps</option>
                    <option value={24}>24 fps</option>
                  </select>
                </div>
              </div>

              {/* Script Options */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    key: 'useTrackMatte' as const,
                    label: 'Track Matte Alpha',
                  },
                  {
                    key: 'includeSkewEffect' as const,
                    label: 'Effet Skew AE',
                  },
                  {
                    key: 'includeControlNull' as const,
                    label: 'Null de contrôle',
                  },
                  {
                    key: 'includeArtboardBg' as const,
                    label: 'Inclure fond',
                  },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setOptions((o) => ({ ...o, [opt.key]: !o[opt.key] }))
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors cursor-pointer ${
                      options[opt.key]
                        ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#F4F6F8]'
                        : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Primary Export Method 1: ExtendScript .jsx */}
              <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#232832] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F4F6F8]">
                      1. Script After Effects (.jsx) — Reconstruction complète
                    </div>
                    <p className="text-xs text-[#9AA4B2] mt-0.5">
                      Crée la comp, le cadre animé, chaque lettre en calque texte, les masques Alpha et toutes les images clés.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyJsx}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md cursor-pointer"
                    >
                      {copiedState === 'jsx' ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedState === 'jsx' ? 'Copié' : 'Copier code'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `${options.compName || 'ElasticMotion'}.jsx`,
                          jsxCode,
                          'text/javascript;charset=utf-8'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0EA5E9] hover:bg-[#0284C7] text-white rounded-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Télécharger .jsx
                    </button>
                  </div>
                </div>

                <pre className="max-h-36 overflow-auto p-3 rounded bg-[#14171C] border border-[#232832] text-[11px] font-mono text-[#9AA4B2] leading-relaxed">
                  {jsxCode.slice(0, 1400)}
                  {jsxCode.length > 1400 ? '\n// ...' : ''}
                </pre>

                <div className="text-[11px] text-[#9AA4B2]">
                  Dans After Effects :{' '}
                  <span className="text-[#F4F6F8]">
                    Fichier → Scripts → Exécuter le fichier de script…
                  </span>{' '}
                  puis sélectionnez le fichier <span className="font-mono">.jsx</span>.
                </div>
              </div>

              {/* Method 2: Direct Clipboard Keyframes */}
              <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#232832] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#F4F6F8]">
                    2. Collage direct de Keyframes (Ctrl+V / Cmd+V)
                  </div>
                  <p className="text-xs text-[#9AA4B2] mt-0.5">
                    Copie les données natives <span className="font-mono">Adobe After Effects 8.0 Keyframe Data</span> (Position + Échelle).
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={String(keyframeTarget)}
                    onChange={(e) =>
                      setKeyframeTarget(
                        e.target.value === 'box'
                          ? 'box'
                          : parseInt(e.target.value, 10)
                      )
                    }
                    className="px-2.5 py-2 text-xs bg-[#14171C] border border-[#232832] rounded-md text-[#F4F6F8]"
                  >
                    <option value="box">Cadre (Position + Taille)</option>
                    {chars.map((c, idx) => (
                      <option key={idx} value={String(idx)}>
                        Lettre {idx + 1} ({c})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleCopyKeyframes}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md cursor-pointer"
                  >
                    {copiedState === 'kf' ? (
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedState === 'kf' ? 'Copié !' : 'Copier Keyframes'}
                  </button>
                </div>
              </div>

              {/* Method 3: Video Alpha & JSON */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isRenderingVideo}
                  onClick={() =>
                    onExportVideo({
                      width: options.compWidth,
                      height: options.compHeight,
                      transparent:
                        !options.includeArtboardBg ||
                        config.artboardBg === 'transparent',
                    })
                  }
                  className="flex items-center justify-between p-4 rounded-lg bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#F4F6F8]">
                      {isRenderingVideo
                        ? 'Rendu vidéo en cours…'
                        : '3. Rendu Vidéo .webm (avec courbes exactes)'}
                    </div>
                    <div className="text-[11px] text-[#9AA4B2] mt-0.5">
                      Importez directement sur votre timeline AE (supporte fond Alpha).
                    </div>
                  </div>
                  <Film className="w-4 h-4 text-[#38BDF8] shrink-0 ml-3" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      `${options.compName || 'ElasticMotion'}_data.json`,
                      generateMotionJSON(take, config),
                      'application/json'
                    )
                  }
                  className="flex items-center justify-between p-4 rounded-lg bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-left transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#F4F6F8]">
                      4. Données Motion (.json)
                    </div>
                    <div className="text-[11px] text-[#9AA4B2] mt-0.5">
                      Images clés brutes pour pipelines personnalisés.
                    </div>
                  </div>
                  <FileJson className="w-4 h-4 text-[#9AA4B2] shrink-0 ml-3" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
