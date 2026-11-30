import React, { useMemo, useRef, useState } from 'react';
import { X, Download, Copy, Check, Upload, ArrowDownToLine, Loader2, PanelTop } from 'lucide-react';
import type { AESelectionPayload, AEStatus } from '../engine/aeLink';
import { buildAEPanelScript } from '../engine/aeExtractScript';
import { downloadTextFile } from './AfterEffectsModal';
import { BoxRect, ElasticConfig } from '../types/elastic';
import {
  generateAEImportBridgeScript,
  parseExternalAssetInput,
} from '../engine/aeBridgeScript';

interface AEImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess: (
    configPatch: Partial<ElasticConfig>,
    boxPatch?: Partial<BoxRect>,
    summary?: string
  ) => void;
  onImportPayload: (p: AESelectionPayload) => void;
  onPullFromAE: () => void;
  aeStatus: AEStatus;
  aeBusy: null | 'pull' | 'send';
}

export const AEImportModal: React.FC<AEImportModalProps> = ({
  isOpen,
  onClose,
  onImportSuccess,
  onImportPayload,
  onPullFromAE,
  aeStatus,
  aeBusy,
}) => {
  const aeReady = aeStatus.available && aeStatus.running;
  const [tab, setTab] = useState<'ae' | 'illustrator'>('ae');
  const [rawInput, setRawInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const bridgeScript = useMemo(() => generateAEImportBridgeScript(), []);

  if (!isOpen) return null;

  const handleDownloadBridge = () => {
    const blob = new Blob([bridgeScript], {
      type: 'text/javascript;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ElasticMotion_Depuis_AE.jsx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyBridge = async () => {
    await navigator.clipboard.writeText(bridgeScript);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  const tryApplyInput = (text: string) => {
    const res = parseExternalAssetInput(text);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setErrorMsg(null);
    setRawInput('');
    if (res.payload) {
      onImportPayload(res.payload);
      return;
    }
    onImportSuccess(res.configPatch, res.boxPatch, res.summary);
    onClose();
  };

  const handleFileObject = (file: File) => {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.aep') || lower.endsWith('.ai') || lower.endsWith('.jsx')) {
      setErrorMsg(
        lower.endsWith('.jsx')
          ? 'Ce fichier .jsx est le script à exécuter dans After Effects (Fichier → Scripts → Exécuter le fichier de script…), pas un fichier à importer ici.'
          : lower.endsWith('.ai')
          ? 'Exportez votre fichier Illustrator en .svg (ou copiez-collez le tracé depuis Illustrator / via ElasticMotion_Depuis_AE.jsx dans AE).'
          : 'Un projet .aep ne peut pas être lu directement : ouvrez-le dans After Effects, sélectionnez votre calque et exécutez ElasticMotion_Depuis_AE.jsx.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawInput(reader.result);
        tryApplyInput(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    handleFileObject(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#14171C] border border-[#232832] rounded-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#232832]">
          <div>
            <h2 className="text-base font-bold text-[#F4F6F8]">
              Importer depuis After Effects ou Illustrator
            </h2>
            <p className="text-xs text-[#9AA4B2] mt-0.5">
              Récupérez un calque Texte, un Calque de forme ou un calque Illustrator (.ai / .svg) pour l’animer ici.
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

        {/* Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0D0F12] rounded-lg border border-[#232832]">
            <button
              type="button"
              onClick={() => {
                setTab('ae');
                setErrorMsg(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'ae'
                  ? 'bg-[#232832] text-[#F4F6F8]'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              Depuis After Effects (Texte / Forme / AI)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('illustrator');
                setErrorMsg(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'illustrator'
                  ? 'bg-[#232832] text-[#F4F6F8]'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              Depuis Illustrator (Copier-Coller / .svg)
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {tab === 'ae' && (
            <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#10B981]/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#F4F6F8]">Récupérer la sélection d’After Effects</div>
                  <p className="text-xs text-[#9AA4B2] mt-0.5">
                    Sélectionne un ou plusieurs calques dans AE (texte, forme, Illustrator). Tout est converti en vecteurs purs, à leur position exacte dans la compo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onPullFromAE}
                  disabled={!aeReady || aeBusy !== null}
                  title={!aeStatus.available ? 'Lance le Studio avec « npm run dev »' : !aeStatus.running ? 'Ouvre After Effects' : ''}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-white rounded-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {aeBusy === 'pull' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowDownToLine className="w-3.5 h-3.5" />}
                  Récupérer d’AE
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9AA4B2]">
                <PanelTop className="w-3.5 h-3.5" />
                Ou depuis AE avec le panneau
                <button
                  type="button"
                  onClick={() => downloadTextFile('ElasticMotion_Studio.jsx', buildAEPanelScript(), 'text/javascript;charset=utf-8')}
                  className="underline hover:text-[#F4F6F8] cursor-pointer"
                >
                  ElasticMotion_Studio.jsx
                </button>
                (bouton « Envoyer la sélection au Studio »).
              </div>
            </div>
          )}

          {tab === 'ae' ? (
            <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#232832] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#F4F6F8]">
                  Sans pont direct : script manuel
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBridge}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md cursor-pointer"
                  >
                    {copiedScript ? (
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedScript ? 'Copié' : 'Copier'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBridge}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0EA5E9] hover:bg-[#0284C7] text-white rounded-md cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    ElasticMotion_Depuis_AE.jsx
                  </button>
                </div>
              </div>
              <ol className="text-xs text-[#9AA4B2] space-y-1 list-decimal list-inside">
                <li>
                  Dans After Effects, sélectionnez un <strong className="text-[#F4F6F8]">calque Texte</strong>, un{' '}
                  <strong className="text-[#F4F6F8]">Calque de forme</strong> ou un{' '}
                  <strong className="text-[#F4F6F8]">calque Illustrator (.ai)</strong>.
                </li>
                <li>
                  Exécutez <span className="text-[#F4F6F8]">Fichier → Scripts → Exécuter le fichier de script…</span> et choisissez{' '}
                  <span className="font-mono text-[#D1D5DB]">ElasticMotion_Depuis_AE.jsx</span>.
                </li>
                <li>
                  Copiez le bloc JSON affiché par After Effects et collez-le ci-dessous (ou importez le fichier <span className="font-mono">.json</span>).
                </li>
              </ol>
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-[#0D0F12] border border-[#232832] space-y-2 text-xs text-[#9AA4B2]">
              <div className="font-semibold text-[#F4F6F8]">
                Copier-coller direct depuis Adobe Illustrator
              </div>
              <p>
                Dans Illustrator, sélectionnez votre tracé ou logo et faites{' '}
                <strong className="text-[#F4F6F8]">Cmd+C / Ctrl+C</strong> (avec{' '}
                <em>Préférences → Gestion des fichiers → Inclure code SVG</em> activé), puis collez ci-dessous, ou importez un fichier{' '}
                <span className="font-mono">.svg</span>.
              </p>
              <p className="text-[11px] text-[#6B7280]">
                Chaque forme distincte du SVG deviendra un élément élastique indépendant relié par ressort aux formes voisines.
              </p>
            </div>
          )}

          {/* Paste or Upload Area */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#9AA4B2]">
                {tab === 'ae'
                  ? 'Étape 2 : Collez ici le JSON d’After Effects (ou SVG)'
                  : 'Collez le code <svg> d’Illustrator'}
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importer fichier (.json / .svg)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.svg,.txt,application/json,image/svg+xml,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <textarea
              value={rawInput}
              onChange={(e) => {
                setRawInput(e.target.value);
                setErrorMsg(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  handleFileObject(file);
                } else {
                  const droppedText = e.dataTransfer.getData('text');
                  if (droppedText) {
                    setRawInput(droppedText);
                    tryApplyInput(droppedText);
                  }
                }
              }}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (
                  pasted &&
                  (pasted.includes('ELASTICMOTION_AE_V1') ||
                    pasted.includes('ELASTICMOTION_AE_V2') ||
                    (pasted.includes('<svg') && pasted.includes('</svg>')))
                ) {
                  e.preventDefault();
                  setRawInput(pasted);
                  tryApplyInput(pasted);
                }
              }}
              rows={6}
              placeholder={
                tab === 'ae'
                  ? 'Collez ou déposez ici le .json généré par ElasticMotion_Depuis_AE.jsx (ou un code <svg>)'
                  : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="...">...</svg>'
              }
              className="w-full px-3 py-2.5 text-[11px] font-mono bg-[#0D0F12] border border-[#232832] rounded-md text-[#D1D5DB] focus:outline-none focus:border-[#0EA5E9] resize-y"
            />

            {errorMsg && (
              <div className="px-3 py-2 rounded-md bg-[#DC2626]/15 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-[#9AA4B2] hover:text-[#F4F6F8] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => tryApplyInput(rawInput)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0EA5E9] hover:bg-[#0284C7] text-white rounded-md cursor-pointer"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              Importer dans la scène
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
