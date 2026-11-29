import React, { useRef } from 'react';
import { Upload, Scissors, ArrowDownToLine, Square } from 'lucide-react';
import {
  ArtboardBg,
  ElasticConfig,
  FONT_OPTIONS,
  FontOptionId,
} from '../types/elastic';

interface LeftInspectorProps {
  config: ElasticConfig;
  onChange: (patch: Partial<ElasticConfig>) => void;
  onOpenImport: () => void;
  highlighted?: boolean;
}

const SAMPLE_WORDS = ['ELASTIC', 'MOTION', 'BOUNCE', 'KINETIC'];

const SAMPLE_SVGS: { label: string; markup: string }[] = [
  {
    label: 'Étoile',
    markup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><polygon points="120,12 149,64 208,72 165,112 175,152 120,126 65,152 75,112 32,72 91,64" fill="#A6F4FF"/></svg>`,
  },
  {
    label: 'Éclair',
    markup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><polygon points="145,10 62,92 116,92 92,150 178,68 122,68" fill="#A6F4FF"/></svg>`,
  },
  {
    label: 'Ondes',
    markup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 140"><rect x="18" y="20" width="34" height="100" rx="8" fill="#A6F4FF"/><rect x="68" y="10" width="34" height="120" rx="8" fill="#A6F4FF"/><rect x="118" y="28" width="34" height="84" rx="8" fill="#A6F4FF"/><rect x="168" y="10" width="34" height="120" rx="8" fill="#A6F4FF"/><rect x="218" y="24" width="24" height="92" rx="8" fill="#A6F4FF"/></svg>`,
  },
];

export const LeftInspector: React.FC<LeftInspectorProps> = ({
  config,
  onChange,
  onOpenImport,
  highlighted,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSvgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ sourceMode: 'svg', svgMarkup: reader.result });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside
      className={`w-full lg:w-[276px] shrink-0 bg-[#14171C] border-b lg:border-b-0 lg:border-r border-[#232832] overflow-y-auto p-4 space-y-5 transition-colors ${
        highlighted ? 'ring-1 ring-inset ring-[#0EA5E9]/40' : ''
      }`}
    >
      {/* Source Mode Switch */}
      <div>
        <div className="text-xs font-semibold text-[#9AA4B2] mb-2">
          Contenu source
        </div>
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0D0F12] rounded-lg border border-[#232832]">
          <button
            type="button"
            onClick={() => onChange({ sourceMode: 'text' })}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              config.sourceMode === 'text'
                ? 'bg-[#232832] text-[#F4F6F8]'
                : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            Texte direct
          </button>
          <button
            type="button"
            onClick={() => onChange({ sourceMode: 'svg' })}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              config.sourceMode === 'svg'
                ? 'bg-[#232832] text-[#F4F6F8]'
                : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
            }`}
          >
            SVG / Vecteur
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenImport}
          className="mt-2.5 w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md transition-colors cursor-pointer"
        >
          <ArrowDownToLine className="w-3.5 h-3.5 text-[#38BDF8]" />
          Importer d’AE / Illustrator
        </button>
      </div>

      {config.sourceMode === 'text' ? (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="elastic-text-input"
              className="block text-xs font-medium text-[#9AA4B2] mb-1.5"
            >
              Votre texte
            </label>
            <input
              id="elastic-text-input"
              type="text"
              value={config.text}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="ELASTIC"
              maxLength={24}
              className="w-full px-3 py-2 text-sm font-semibold bg-[#0D0F12] border border-[#232832] rounded-md text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {SAMPLE_WORDS.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => onChange({ text: word })}
                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                    config.text === word
                      ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#38BDF8]'
                      : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
                  }`}
                >
                  {word}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="font-select"
              className="block text-xs font-medium text-[#9AA4B2] mb-1.5"
            >
              Typographie
            </label>
            <select
              id="font-select"
              value={config.fontId}
              onChange={(e) =>
                onChange({ fontId: e.target.value as FontOptionId })
              }
              className="w-full px-3 py-2 text-xs font-medium bg-[#0D0F12] border border-[#232832] rounded-md text-[#F4F6F8] focus:outline-none focus:border-[#0EA5E9]"
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-[#9AA4B2]">Interlettrage</span>
              <span className="font-mono tabular-nums text-[#F4F6F8]">
                {(config.letterSpacing * 100).toFixed(0)} %
              </span>
            </div>
            <input
              type="range"
              min={-0.06}
              max={0.18}
              step={0.01}
              value={config.letterSpacing}
              onChange={(e) =>
                onChange({ letterSpacing: parseFloat(e.target.value) })
              }
              className="studio-slider"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#9AA4B2]">
              Fichier ou code SVG
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Importer .svg
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".svg,image/svg+xml"
              onChange={handleSvgUpload}
              className="hidden"
            />
          </div>

          <textarea
            value={config.svgMarkup}
            onChange={(e) => onChange({ svgMarkup: e.target.value })}
            rows={4}
            placeholder="<svg viewBox='0 0 200 100'>...</svg>"
            className="w-full px-2.5 py-2 text-[11px] font-mono bg-[#0D0F12] border border-[#232832] rounded-md text-[#D1D5DB] focus:outline-none focus:border-[#0EA5E9] resize-y"
          />

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_SVGS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => onChange({ svgMarkup: sample.markup })}
                className="px-2.5 py-1 text-[11px] font-medium bg-[#0D0F12] border border-[#232832] hover:border-[#3A4252] text-[#9AA4B2] hover:text-[#F4F6F8] rounded transition-colors cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="h-px bg-[#232832]" />

      {/* Colors & Frame Style */}
      <div className="space-y-3.5">
        <div className="text-xs font-semibold text-[#9AA4B2]">
          Style & Cadre
        </div>

        {config.sourceMode === 'text' && (
          <label className="block">
            <span className="block text-[11px] text-[#9AA4B2] mb-1">
              Couleur du texte
            </span>
            <div className="flex items-center gap-2 bg-[#0D0F12] border border-[#232832] rounded px-2 py-1.5">
              <input
                type="color"
                value={config.textColor}
                onChange={(e) => onChange({ textColor: e.target.value })}
                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
              />
              <span className="text-xs font-mono uppercase text-[#D1D5DB]">
                {config.textColor}
              </span>
            </div>
          </label>
        )}

        {/* Show/Hide Box Toggle */}
        <button
          type="button"
          onClick={() => onChange({ showBox: !config.showBox })}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
            config.showBox
              ? 'bg-[#0EA5E9]/10 border-[#0EA5E9]/40 text-[#F4F6F8]'
              : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Square className="w-3.5 h-3.5 text-[#38BDF8]" />
            Afficher le cadre
          </span>
          <span className="font-mono text-[11px]">
            {config.showBox ? 'VISIBLE' : 'MASQUÉ'}
          </span>
        </button>

        {config.showBox && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-[11px] text-[#9AA4B2] mb-1">
                  Fond cadre
                </span>
                <div className="flex items-center gap-1.5 bg-[#0D0F12] border border-[#232832] rounded px-1.5 py-1">
                  <input
                    type="color"
                    value={config.boxColor}
                    onChange={(e) => onChange({ boxColor: e.target.value })}
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                  <span className="text-[10px] font-mono uppercase text-[#D1D5DB] truncate">
                    {config.boxColor}
                  </span>
                </div>
              </label>
              <label className="block">
                <span className="block text-[11px] text-[#9AA4B2] mb-1">
                  Contour
                </span>
                <div className="flex items-center gap-1.5 bg-[#0D0F12] border border-[#232832] rounded px-1.5 py-1">
                  <input
                    type="color"
                    value={config.borderColor}
                    onChange={(e) => onChange({ borderColor: e.target.value })}
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                  <span className="text-[10px] font-mono uppercase text-[#D1D5DB] truncate">
                    {config.borderColor}
                  </span>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#9AA4B2]">Bordure</span>
                  <span className="font-mono tabular-nums text-[#F4F6F8]">
                    {config.borderWidth} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={config.borderWidth}
                  onChange={(e) =>
                    onChange({ borderWidth: parseInt(e.target.value, 10) })
                  }
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#9AA4B2]">Arrondi</span>
                  <span className="font-mono tabular-nums text-[#F4F6F8]">
                    {config.borderRadius} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  step={1}
                  value={config.borderRadius}
                  onChange={(e) =>
                    onChange({ borderRadius: parseInt(e.target.value, 10) })
                  }
                  className="studio-slider"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#9AA4B2]">Marge X</span>
                  <span className="font-mono tabular-nums text-[#F4F6F8]">
                    {config.paddingX} px
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={40}
                  step={1}
                  value={config.paddingX}
                  onChange={(e) =>
                    onChange({ paddingX: parseInt(e.target.value, 10) })
                  }
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[#9AA4B2]">Marge Y</span>
                  <span className="font-mono tabular-nums text-[#F4F6F8]">
                    {config.paddingY} px
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={40}
                  step={1}
                  value={config.paddingY}
                  onChange={(e) =>
                    onChange({ paddingY: parseInt(e.target.value, 10) })
                  }
                  className="studio-slider"
                />
              </div>
            </div>

            {/* Clip toggle */}
            <button
              type="button"
              onClick={() => onChange({ clipToBox: !config.clipToBox })}
              className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                config.clipToBox
                  ? 'bg-[#0EA5E9]/10 border-[#0EA5E9]/40 text-[#F4F6F8]'
                  : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Scissors className="w-3.5 h-3.5 text-[#38BDF8]" />
                Masquer au cadre (Clip)
              </span>
              <span className="font-mono text-[11px]">
                {config.clipToBox ? 'ACTIF' : 'LIBRE'}
              </span>
            </button>
          </>
        )}
      </div>

      <div className="h-px bg-[#232832]" />

      {/* Artboard Backdrop */}
      <div>
        <div className="text-xs font-semibold text-[#9AA4B2] mb-2">
          Fond de scène
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#0D0F12] rounded-lg border border-[#232832]">
          {(
            [
              { id: 'light', label: 'Clair' },
              { id: 'dark', label: 'Sombre' },
              { id: 'transparent', label: 'Alpha' },
            ] as { id: ArtboardBg; label: string }[]
          ).map((bg) => (
            <button
              key={bg.id}
              type="button"
              onClick={() => onChange({ artboardBg: bg.id })}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                config.artboardBg === bg.id
                  ? 'bg-[#232832] text-[#F4F6F8]'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              {bg.label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
