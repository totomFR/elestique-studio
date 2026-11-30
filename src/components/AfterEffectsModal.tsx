import React, { useMemo, useState } from 'react';
import { X, Download, Copy, Film, FileJson, Check, Send, Loader2, Link2Off } from 'lucide-react';
import { ElasticConfig, Take } from '../types/elastic';
import { generateAEKeyframeData, generateMotionJSON } from '../engine/aeExporter';
import type { AELink, AEStatus } from '../engine/aeLink';
import { buildAEPanelScript } from '../engine/aeExtractScript';

interface ExportComp {
  name: string;
  width: number;
  height: number;
  fps: number;
}

interface SendOptions {
  target: 'linked' | 'new';
  hideOriginals: boolean;
  includeArtboardBg: boolean;
  useTrackMatte: boolean;
}

interface AfterEffectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  take: Take | null;
  config: ElasticConfig;
  onExportVideo: (options: { width: number; height: number; transparent: boolean }) => void;
  isRenderingVideo: boolean;
  exportComp: ExportComp;
  onChangeExportComp: (c: ExportComp) => void;
  aeLink: AELink | null;
  onUnlink: () => void;
  sendOptions: SendOptions;
  onChangeSendOptions: (o: SendOptions) => void;
  buildScript: (fromStudio: boolean) => string;
  aeStatus: AEStatus;
  aeBusy: null | 'pull' | 'send';
  onSendToAE: () => void;
}

const COMP_PRESETS = [
  { label: '1920 × 1080 (16:9 HD)', w: 1920, h: 1080 },
  { label: '3840 × 2160 (4K)', w: 3840, h: 2160 },
  { label: '1080 × 1920 (9:16 Reels)', w: 1080, h: 1920 },
  { label: '1080 × 1080 (1:1 Carré)', w: 1080, h: 1080 },
  { label: '1280 × 720 (720p)', w: 1280, h: 720 },
];

export function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const inputCls =
  'w-full px-3 py-2 text-xs bg-[#0D0F12] border border-[#232832] rounded-md text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]';

export const AfterEffectsModal: React.FC<AfterEffectsModalProps> = ({
  isOpen,
  onClose,
  take,
  config,
  onExportVideo,
  isRenderingVideo,
  exportComp,
  onChangeExportComp,
  aeLink,
  onUnlink,
  sendOptions,
  onChangeSendOptions,
  buildScript,
  aeStatus,
  aeBusy,
  onSendToAE,
}) => {
  const [keyframeTarget, setKeyframeTarget] = useState<'box' | number>('box');
  const [copiedState, setCopiedState] = useState<'jsx' | 'kf' | null>(null);

  const linked = Boolean(aeLink) && sendOptions.target === 'linked';
  const compW = linked && aeLink ? aeLink.width : exportComp.width;
  const compH = linked && aeLink ? aeLink.height : exportComp.height;
  const aeReady = aeStatus.available && aeStatus.running;

  const preview = useMemo(() => (isOpen && take ? buildScript(false) : ''), [isOpen, take, buildScript]);

  if (!isOpen) return null;

  const chars = config.sourceMode === 'text' ? Array.from(config.text.length > 0 ? config.text : 'ELASTIC') : ['SVG'];
  const set = (patch: Partial<SendOptions>) => onChangeSendOptions({ ...sendOptions, ...patch });

  const handleCopyJsx = async () => {
    const code = buildScript(false);
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setCopiedState('jsx');
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleCopyKeyframes = async () => {
    if (!take) return;
    await navigator.clipboard.writeText(
      generateAEKeyframeData(take, { compWidth: compW, compHeight: compH, fps: exportComp.fps }, keyframeTarget)
    );
    setCopiedState('kf');
    setTimeout(() => setCopiedState(null), 2200);
  };

  const toggles: { key: keyof SendOptions; label: string; show: boolean }[] = [
    { key: 'hideOriginals', label: 'Masquer les calques d’origine', show: linked },
    { key: 'useTrackMatte', label: 'Découper au cadre (Track Matte)', show: config.showBox && config.clipToBox },
    { key: 'includeArtboardBg', label: 'Ajouter le fond', show: !linked },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#14171C] border border-[#232832] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#232832]">
          <div>
            <h2 className="text-base font-bold text-[#F4F6F8]">Envoyer l’animation vers After Effects</h2>
            <p className="text-xs text-[#9AA4B2] mt-0.5">
              Vecteurs purs : chaque lettre ou forme devient un calque de forme dont le tracé suit toutes les déformations, image par image.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-[#9AA4B2] hover:text-[#F4F6F8] rounded-md cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Destination */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#F4F6F8]">Destination</div>
            {aeLink ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => set({ target: 'linked' })}
                  className={`px-3 py-2.5 text-xs rounded-md border text-left cursor-pointer ${
                    sendOptions.target === 'linked' ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#F4F6F8]' : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2]'
                  }`}
                >
                  <div className="font-semibold">Compo d’origine « {aeLink.compName} »</div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    {aeLink.width}×{aeLink.height}, au même endroit, juste au-dessus de {aeLink.layers.length > 1 ? `ses ${aeLink.layers.length} calques` : `« ${aeLink.layers[0]?.name} »`}, à partir de l’indicateur de temps
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => set({ target: 'new' })}
                  className={`px-3 py-2.5 text-xs rounded-md border text-left cursor-pointer ${
                    sendOptions.target === 'new' ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#F4F6F8]' : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2]'
                  }`}
                >
                  <div className="font-semibold">Nouvelle composition</div>
                  <div className="mt-0.5 text-[11px] opacity-80">Réglages ci-dessous</div>
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-[#9AA4B2]">
                Une nouvelle compo est créée. Astuce : « Récupérer d’AE » lie le Studio à ta compo, et l’animation y revient alors exactement à la place des calques d’origine.
              </p>
            )}

            {!linked && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#9AA4B2] mb-1.5">Nom de la composition</label>
                  <input type="text" value={exportComp.name} onChange={(e) => onChangeExportComp({ ...exportComp, name: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9AA4B2] mb-1.5">Format</label>
                  <select
                    value={`${exportComp.width}x${exportComp.height}`}
                    onChange={(e) => {
                      const [w, h] = e.target.value.split('x').map(Number);
                      onChangeExportComp({ ...exportComp, width: w, height: h });
                    }}
                    className={inputCls}
                  >
                    {COMP_PRESETS.map((p) => (
                      <option key={p.label} value={`${p.w}x${p.h}`}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9AA4B2] mb-1.5">Cadence</label>
                  <select value={exportComp.fps} onChange={(e) => onChangeExportComp({ ...exportComp, fps: parseInt(e.target.value, 10) })} className={inputCls}>
                    <option value={60}>60 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={25}>25 fps</option>
                    <option value={24}>24 fps</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {toggles
                .filter((t) => t.show)
                .map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => set({ [t.key]: !sendOptions[t.key] } as Partial<SendOptions>)}
                    className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      sendOptions[t.key] ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#F4F6F8]' : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              {aeLink && (
                <button type="button" onClick={onUnlink} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-md border border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8] cursor-pointer">
                  <Link2Off className="w-3.5 h-3.5" /> Délier la compo
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#6B7585]">
              Le cadre pointillé vert sur la scène représente la compo ({compW}×{compH}) : ce qui est dedans arrive au même endroit dans AE.
            </p>
          </div>

          {!take ? (
            <div className="p-6 rounded-lg bg-[#0D0F12] border border-[#232832] text-center space-y-2">
              <div className="text-sm font-semibold text-[#F4F6F8]">Aucune prise enregistrée pour le moment</div>
              <p className="text-xs text-[#9AA4B2] max-w-md mx-auto">
                Fermez cette fenêtre, cliquez sur <strong>Enregistrer</strong> (ou activez <strong>Armer au clic</strong>) et manipulez le cadre ou les lettres.
              </p>
            </div>
          ) : (
            <>
              {/* Envoi direct */}
              <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#10B981]/40 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#F4F6F8]">Envoyer directement dans After Effects</div>
                  <p className="text-xs text-[#9AA4B2] mt-0.5">
                    {aeReady
                      ? `${aeStatus.app} est ouvert : les calques sont créés tout de suite (annulable avec Cmd+Z).`
                      : !aeStatus.available
                      ? 'Pont local indisponible : lance le Studio avec « npm run dev » (Mac).'
                      : 'Ouvre After Effects pour activer l’envoi direct.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSendToAE}
                  disabled={!aeReady || aeBusy !== null}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-white rounded-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {aeBusy === 'send' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Envoyer dans AE
                </button>
              </div>

              {/* Script .jsx */}
              <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#232832] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#F4F6F8]">Script After Effects (.jsx)</div>
                    <p className="text-xs text-[#9AA4B2] mt-0.5">Même résultat, à lancer à la main : Fichier › Scripts › Exécuter le fichier de script…</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyJsx}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md cursor-pointer"
                    >
                      {copiedState === 'jsx' ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedState === 'jsx' ? 'Copié' : 'Copier code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTextFile(`${exportComp.name || 'ElasticMotion'}.jsx`, buildScript(false), 'text/javascript;charset=utf-8')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0EA5E9] hover:bg-[#0284C7] text-white rounded-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Télécharger .jsx
                    </button>
                  </div>
                </div>
                <pre className="max-h-28 overflow-auto p-3 rounded bg-[#14171C] border border-[#232832] text-[11px] font-mono text-[#9AA4B2] leading-relaxed">
                  {preview.slice(0, 900)}
                  {preview.length > 900 ? '\n// ...' : ''}
                </pre>
              </div>

              {/* Keyframes */}
              <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#232832] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#F4F6F8]">Collage de keyframes (Cmd+V)</div>
                  <p className="text-xs text-[#9AA4B2] mt-0.5">Position + échelle d’un élément, au format Keyframe Data d’AE.</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={String(keyframeTarget)}
                    onChange={(e) => setKeyframeTarget(e.target.value === 'box' ? 'box' : parseInt(e.target.value, 10))}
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
                    {copiedState === 'kf' ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedState === 'kf' ? 'Copié !' : 'Copier Keyframes'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isRenderingVideo}
                  onClick={() =>
                    onExportVideo({
                      width: compW,
                      height: compH,
                      transparent: !sendOptions.includeArtboardBg || config.artboardBg === 'transparent',
                    })
                  }
                  className="flex items-center justify-between p-4 rounded-lg bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-left transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#F4F6F8]">{isRenderingVideo ? 'Rendu vidéo en cours…' : 'Rendu vidéo .webm'}</div>
                    <div className="text-[11px] text-[#9AA4B2] mt-0.5">Image exacte du Studio (fond alpha possible).</div>
                  </div>
                  <Film className="w-4 h-4 text-[#38BDF8] shrink-0 ml-3" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${exportComp.name || 'ElasticMotion'}_data.json`, generateMotionJSON(take, config), 'application/json')}
                  className="flex items-center justify-between p-4 rounded-lg bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-left transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#F4F6F8]">Données Motion (.json)</div>
                    <div className="text-[11px] text-[#9AA4B2] mt-0.5">Images clés brutes.</div>
                  </div>
                  <FileJson className="w-4 h-4 text-[#9AA4B2] shrink-0 ml-3" />
                </button>
              </div>
            </>
          )}

          <div className="text-[11px] text-[#6B7585]">
            Panneau AE (comme Physique Studio) :{' '}
            <button
              type="button"
              onClick={() => downloadTextFile('ElasticMotion_Studio.jsx', buildAEPanelScript(), 'text/javascript;charset=utf-8')}
              className="underline hover:text-[#F4F6F8] cursor-pointer"
            >
              télécharger ElasticMotion_Studio.jsx
            </button>{' '}
            à mettre dans « Scripts/ScriptUI Panels ».
          </div>
        </div>
      </div>
    </div>
  );
};
