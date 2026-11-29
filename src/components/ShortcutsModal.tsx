import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl bg-[#14171C] border border-[#232832] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#232832]">
          <h2 className="text-base font-bold text-[#F4F6F8]">
            Comment créer & envoyer dans After Effects
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#9AA4B2] hover:text-[#F4F6F8] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs text-[#D1D5DB] leading-relaxed">
          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#F4F6F8]">
              Contrôles & gestes élastiques
            </div>
            <ul className="space-y-1.5 text-[#9AA4B2]">
              <li>
                <strong className="text-[#F4F6F8]">1. Points Haut / Centre / Bas (H/C/B) :</strong>{' '}
                passez en mode <span className="text-[#F4F6F8]">Points H/C/B</span> (ou survolez une lettre en mode Auto) pour étirer le haut vers le haut, le bas vers le bas ou déplacer le centre.
              </li>
              <li>
                <strong className="text-[#F4F6F8]">2. Cercle de la main :</strong>{' '}
                déplacez le cercle de force pour repousser et courber les lettres à son passage, et animez sa trajectoire par images clés.
              </li>
              <li>
                <strong className="text-[#F4F6F8]">3. Lâcher (Snap) ou Maintenir pose :</strong>{' '}
                à droite, choisissez si la lettre claque et rebondit au lâcher ou conserve sa déformation sculptée ; activez <span className="text-[#F4F6F8]">Affecter les autres lettres</span> (Ressort ou Vague).
              </li>
              <li>
                <strong className="text-[#F4F6F8]">4. Images clés & Dessin en direct :</strong>{' '}
                basculez la timeline sur <span className="text-[#F4F6F8]">Images clés</span> pour poser des clés manuelles (<span className="font-mono">+ Image clé</span>) ou activer <span className="text-[#F4F6F8]">Dessiner en direct</span>.
              </li>
            </ul>
          </div>

          <div className="h-px bg-[#232832]" />

          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#F4F6F8]">
              Workflow rapide vers After Effects
            </div>
            <ol className="space-y-1.5 text-[#9AA4B2] list-decimal list-inside">
              <li>
                Écrivez votre texte à gauche (ou importez un <span className="font-mono">.svg</span> / calque Illustrator / After Effects).
              </li>
              <li>
                Enregistrez votre geste en <strong className="text-[#F4F6F8]">Prises direct</strong> ou créez une animation en <strong className="text-[#F4F6F8]">Images clés</strong>.
              </li>
              <li>
                Cliquez sur <strong className="text-[#F4F6F8]">Exporter vers AE</strong> en haut à droite, téléchargez le{' '}
                <span className="font-mono">.jsx</span> puis dans After Effects ouvrez{' '}
                <span className="text-[#F4F6F8]">Fichier → Scripts → Exécuter le fichier de script…</span>
              </li>
            </ol>
          </div>

          <div className="h-px bg-[#232832]" />

          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#F4F6F8]">
              Installer ElasticMotion AE sur votre machine (Mac / Windows)
            </div>
            <ul className="space-y-1.5 text-[#9AA4B2]">
              <li>
                <strong className="text-[#F4F6F8]">1. Application Bureau (Mac / PC) :</strong>{' '}
                ouvrez le lien de l’app dans Safari (<span className="text-[#F4F6F8]">Fichier → Ajouter au Dock</span>) ou Chrome/Edge (<span className="text-[#F4F6F8]">Installer l’application</span>) pour l’avoir en fenêtre dédiée sur votre machine, ou téléchargez le code du projet (<span className="font-mono">npm install && npm run dev</span>) pour l’exécuter 100 % en local.
              </li>
              <li>
                <strong className="text-[#F4F6F8]">2. Scripts dans After Effects :</strong>{' '}
                placez <span className="font-mono">ElasticMotion_Depuis_AE.jsx</span> dans le dossier <span className="font-mono">Applications/Adobe After Effects/Scripts/</span> (Mac) ou <span className="font-mono">Support Files/Scripts/</span> (Windows) pour y accéder directement depuis <span className="text-[#F4F6F8]">Fichier → Scripts</span>.
              </li>
            </ul>
          </div>

          <div className="h-px bg-[#232832]" />

          <div className="grid grid-cols-4 gap-2 font-mono text-[11px]">
            <div className="p-2.5 rounded bg-[#0D0F12] border border-[#232832]">
              <div className="text-[#38BDF8] font-semibold">R</div>
              <div className="text-[#9AA4B2] mt-0.5">Enregistrer</div>
            </div>
            <div className="p-2.5 rounded bg-[#0D0F12] border border-[#232832]">
              <div className="text-[#38BDF8] font-semibold">K</div>
              <div className="text-[#9AA4B2] mt-0.5">+ Image clé</div>
            </div>
            <div className="p-2.5 rounded bg-[#0D0F12] border border-[#232832]">
              <div className="text-[#38BDF8] font-semibold">Espace</div>
              <div className="text-[#9AA4B2] mt-0.5">Lire / Pause</div>
            </div>
            <div className="p-2.5 rounded bg-[#0D0F12] border border-[#232832]">
              <div className="text-[#38BDF8] font-semibold">0</div>
              <div className="text-[#9AA4B2] mt-0.5">Recentrer</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
