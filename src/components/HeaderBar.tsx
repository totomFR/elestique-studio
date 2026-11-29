import React from 'react';

interface HeaderBarProps {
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
}) => {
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
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            hasTake
              ? 'bg-[#0EA5E9] text-white hover:bg-[#0284C7]'
              : 'bg-[#1F242D] text-[#F4F6F8] border border-[#2E3543] hover:bg-[#272D38]'
          }`}
        >
          Exporter vers AE
        </button>
      </div>
    </header>
  );
};
