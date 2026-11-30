import React from 'react';
import { ArrowDownToLine, Loader2, Send } from 'lucide-react';
import type { AEStatus } from '../engine/aeLink';

interface HeaderBarProps {
  aeStatus: AEStatus;
  aeBusy: null | 'pull' | 'send';
  aeLinkName: string | null;
  onPullFromAE: () => void;
  onSendToAE: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onScrollSection: (target: 'content' | 'physics' | 'timeline') => void;
  hasTake: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  onOpenExport,
  onOpenShortcuts,
  onScrollSection,
  hasTake,
  aeStatus,
  aeBusy,
  aeLinkName,
  onPullFromAE,
  onSendToAE,
}) => {
  const aeReady = aeStatus.available && aeStatus.running;
  const aeHint = !aeStatus.available
    ? 'Pont AE indisponible : lance le Studio avec « npm run dev »'
    : !aeStatus.running
    ? 'Ouvre After Effects'
    : `Connecté à ${aeStatus.app}`;
  return (
    <header className="flex items-center justify-between gap-8 px-6 h-14 border-b border-[#232832] bg-[#0D0F12] shrink-0">
      {/* Zone 1: Single-line Brand Wordmark */}
      <span className="text-base font-bold tracking-tight text-[#F4F6F8] whitespace-nowrap shrink-0">
        ElasticMotion AE
      </span>

      {/* Zone 2: Clean single-line navigation links */}
      <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#9AA4B2]">
        <button
          type="button"
          onClick={() => onScrollSection('content')}
          className="hover:text-[#F4F6F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Texte & Cadre
        </button>
        <button
          type="button"
          onClick={() => onScrollSection('physics')}
          className="hover:text-[#F4F6F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Physique
        </button>
        <button
          type="button"
          onClick={() => onScrollSection('timeline')}
          className="hover:text-[#F4F6F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Enregistrement
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="hover:text-[#F4F6F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Guide AE & Raccourcis
        </button>
      </nav>

      {/* Zone 3: Primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <span
          title={aeHint}
          className={`hidden sm:inline-block w-2 h-2 rounded-full ${aeReady ? 'bg-[#10B981]' : 'bg-[#4B5563]'}`}
        />
        <button
          type="button"
          onClick={onPullFromAE}
          disabled={!aeReady || aeBusy !== null}
          title={aeReady ? 'Charge les calques sélectionnés dans AE (convertis en vecteurs), à leur position' : aeHint}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#1F242D] text-[#F4F6F8] border border-[#2E3543] hover:bg-[#272D38] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          {aeBusy === 'pull' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ArrowDownToLine className="w-3.5 h-3.5" />}
          Récupérer d’AE
        </button>
        <button
          type="button"
          onClick={onSendToAE}
          disabled={!aeReady || !hasTake || aeBusy !== null}
          title={
            !aeReady ? aeHint : !hasTake ? 'Enregistre d’abord une prise' : aeLinkName ? `Envoie l’animation dans « ${aeLinkName} », au même endroit` : 'Envoie l’animation dans une nouvelle compo AE'
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#10B981] text-white hover:bg-[#059669] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        >
          {aeBusy === 'send' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          Envoyer dans AE
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            hasTake
              ? 'bg-[#0EA5E9] text-white hover:bg-[#0284C7]'
              : 'bg-[#1F242D] text-[#F4F6F8] border border-[#2E3543] hover:bg-[#272D38]'
          }`}
        >
          Options d’export
        </button>
      </div>
    </header>
  );
};
