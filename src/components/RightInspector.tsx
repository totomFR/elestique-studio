import React from 'react';
import { Download, Copy, Film, Sliders, RotateCcw } from 'lucide-react';
import { PHYSICS_PRESETS, PhysicsParams, Take } from '../types/elastic';

interface RightInspectorProps {
  params: PhysicsParams;
  onChangeParams: (patch: Partial<PhysicsParams>) => void;
  activePresetId: string | null;
  onSelectPreset: (presetId: string) => void;
  onResetLetterPoints: () => void;
  activeTake: Take | null;
  onOpenExportModal: () => void;
  onQuickCopyKeyframes: () => void;
  onQuickExportVideo: () => void;
  copiedFeedback: boolean;
  isRenderingVideo: boolean;
  highlighted?: boolean;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  params,
  onChangeParams,
  activePresetId,
  onSelectPreset,
  onResetLetterPoints,
  activeTake,
  onOpenExportModal,
  onQuickCopyKeyframes,
  onQuickExportVideo,
  copiedFeedback,
  isRenderingVideo,
  highlighted,
}) => {
  return (
    <aside
      className={`w-full lg:w-[288px] shrink-0 bg-[#14171C] border-t lg:border-t-0 lg:border-l border-[#232832] overflow-y-auto p-4 space-y-5 transition-colors ${
        highlighted ? 'ring-1 ring-inset ring-[#0EA5E9]/40' : ''
      }`}
    >
      {/* Presets */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#9AA4B2] inline-flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5" />
            Préréglages élastiques
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PHYSICS_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                title={preset.description}
                className={`px-2.5 py-2 text-left rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0EA5E9]/15 border-[#0EA5E9]/50 text-[#F4F6F8]'
                    : 'bg-[#0D0F12] border-[#232832] text-[#9AA4B2] hover:text-[#F4F6F8] hover:border-[#2E3543]'
                }`}
              >
                <div className="text-xs font-medium truncate">
                  {preset.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Release Snap & Wave / Affect Others Controls */}
      <div className="space-y-3 p-3 rounded-md bg-[#0D0F12] border border-[#232832]">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9AA4B2]">Option au lâcher</span>
            <button
              type="button"
              onClick={onResetLetterPoints}
              title="Remettre les points H/C/B des lettres à zéro"
              className="inline-flex items-center gap-1 text-[11px] text-[#9AA4B2] hover:text-[#38BDF8] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset points
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#14171C] rounded-md border border-[#232832]">
            <button
              type="button"
              onClick={() => onChangeParams({ releaseSnap: true })}
              className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                params.releaseSnap
                  ? 'bg-[#0EA5E9] text-white'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              Lâcher (Snap)
            </button>
            <button
              type="button"
              onClick={() => onChangeParams({ releaseSnap: false })}
              className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                !params.releaseSnap
                  ? 'bg-[#232832] text-[#F4F6F8]'
                  : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
              }`}
            >
              Maintenir pose
            </button>
          </div>
        </div>

        <div className="space-y-2 pt-1 border-t border-[#232832]">
          <label className="flex items-center justify-between text-xs text-[#D1D5DB] cursor-pointer">
            <span>Affecter les autres lettres</span>
            <input
              type="checkbox"
              checked={params.affectOthers}
              onChange={(e) =>
                onChangeParams({ affectOthers: e.target.checked })
              }
              className="accent-[#0EA5E9] w-4 h-4 cursor-pointer"
            />
          </label>

          {params.affectOthers && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#14171C] rounded-md border border-[#232832]">
              <button
                type="button"
                onClick={() => onChangeParams({ waveStyle: 'spring' })}
                className={`py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  params.waveStyle === 'spring'
                    ? 'bg-[#232832] text-[#F4F6F8]'
                    : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
                }`}
              >
                Effet Ressort
              </button>
              <button
                type="button"
                onClick={() => onChangeParams({ waveStyle: 'wave' })}
                className={`py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  params.waveStyle === 'wave'
                    ? 'bg-[#0EA5E9]/20 text-[#38BDF8]'
                    : 'text-[#9AA4B2] hover:text-[#F4F6F8]'
                }`}
              >
                Effet Vague
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Physics Sliders */}
      <div className="space-y-3.5">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Tension du ressort</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {Math.round(params.stiffness)}
            </span>
          </div>
          <input
            type="range"
            min={60}
            max={420}
            step={5}
            value={params.stiffness}
            onChange={(e) =>
              onChangeParams({ stiffness: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Amortissement (Rebond)</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {params.damping.toFixed(1)}
            </span>
          </div>
          <input
            type="range"
            min={4}
            max={28}
            step={0.5}
            value={params.damping}
            onChange={(e) =>
              onChangeParams({ damping: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Décalage entre lettres</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {Math.round(params.letterLag * 100)} %
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={params.letterLag}
            onChange={(e) =>
              onChangeParams({ letterLag: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Courbure élastique</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {params.elasticBend.toFixed(2)}×
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2.2}
            step={0.05}
            value={params.elasticBend}
            onChange={(e) =>
              onChangeParams({ elasticBend: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>

        {params.affectOthers && (
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-[#9AA4B2]">Propagation aux voisins</span>
              <span className="font-mono tabular-nums text-[#F4F6F8]">
                {Math.round(params.neighborCoupling * 100)} %
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={params.neighborCoupling}
              onChange={(e) =>
                onChangeParams({ neighborCoupling: parseFloat(e.target.value) })
              }
              className="studio-slider"
            />
          </div>
        )}

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Point de rupture (Snap)</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {Math.round(params.snapDistance)} px
            </span>
          </div>
          <input
            type="range"
            min={60}
            max={240}
            step={5}
            value={params.snapDistance}
            onChange={(e) =>
              onChangeParams({ snapDistance: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>

        <div className="h-px bg-[#232832] my-1" />

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Rayon Cercle Main</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {Math.round(params.pushRadius)} px
            </span>
          </div>
          <input
            type="range"
            min={30}
            max={180}
            step={5}
            value={params.pushRadius}
            onChange={(e) =>
              onChangeParams({ pushRadius: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#9AA4B2]">Force de poussée</span>
            <span className="font-mono tabular-nums text-[#F4F6F8]">
              {params.pushStrength.toFixed(2)}×
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={params.pushStrength}
            onChange={(e) =>
              onChangeParams({ pushStrength: parseFloat(e.target.value) })
            }
            className="studio-slider"
          />
        </div>
      </div>

      <div className="h-px bg-[#232832]" />

      {/* Bridge to After Effects */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#9AA4B2]">
            Renvoi vers After Effects
          </span>
          {activeTake && (
            <span className="text-[11px] font-mono tabular-nums text-[#38BDF8]">
              {activeTake.frames.length} f
            </span>
          )}
        </div>

        {!activeTake ? (
          <div className="p-3 rounded-md bg-[#0D0F12] border border-[#232832] text-xs text-[#9AA4B2] leading-relaxed">
            Cliquez sur <strong className="text-[#F4F6F8]">Enregistrer</strong>{' '}
            en bas ou activez <strong className="text-[#F4F6F8]">Armer au clic</strong>, puis manipulez le bloc pour générer votre animation.
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onOpenExportModal}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[#0EA5E9] hover:bg-[#0284C7] text-white rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Script After Effects (.jsx)
            </button>

            <button
              type="button"
              onClick={onQuickCopyKeyframes}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#1F242D] hover:bg-[#272D38] text-[#F4F6F8] border border-[#2E3543] rounded-md transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedFeedback
                ? 'Keyframes copiées (Ctrl+V dans AE)'
                : 'Copier Keyframes AE'}
            </button>

            <button
              type="button"
              onClick={onQuickExportVideo}
              disabled={isRenderingVideo}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium bg-[#0D0F12] hover:bg-[#1A1E25] text-[#D1D5DB] border border-[#232832] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              <Film className="w-3.5 h-3.5" />
              {isRenderingVideo
                ? 'Rendu vidéo en cours...'
                : 'Exporter Vidéo (.webm)'}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
