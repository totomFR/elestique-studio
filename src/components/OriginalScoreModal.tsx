import React from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

interface OriginalScoreModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OriginalScoreModal: React.FC<OriginalScoreModalProps> = ({ isOpen, onClose }) => {
  const [zoomed, setZoomed] = React.useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Partition orchestrale originale"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF8F3] border border-[#DDD6C7] rounded-lg max-w-6xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#E5E0D5] bg-white">
          <div>
            <h2 className="font-display text-base font-semibold text-[#1C1917]">
              Partition orchestrale originale (référence)
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Woodwind · Strings (Arco &amp; Pizzicato) · Sections A, B et C · Mesures 1 à 15
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#DDD6C7] rounded-md text-[#1C1917] hover:bg-[#FAF8F3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              <span>{zoomed ? 'Ajuster' : 'Agrandir'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer l'aperçu de la partition"
              className="p-1.5 rounded-md text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3EFE6] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-auto p-4 sm:p-6 bg-[#F3EFE6]">
          <div className={zoomed ? 'min-w-[1200px]' : 'w-full'}>
            <img
              src="/assets/aistudio/Capture_d_e_cran_2026-11-29_a__09.31.24_b2a2ddf0.png"
              alt="Partition orchestrale originale montrant les sections A, B et C"
              referrerPolicy="no-referrer"
              className="w-full h-auto rounded border border-[#DDD6C7] bg-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
