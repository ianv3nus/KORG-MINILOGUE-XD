import React, { useMemo, useRef, useState } from 'react';
import { Download, Heart, Plus, RotateCcw, Search, Trash2, Upload, X } from 'lucide-react';
import type { MiniloguePreset, PresetCategory } from '../synth/types';

interface PresetDrawerProps {
  open: boolean;
  onClose: () => void;
  presets: MiniloguePreset[];
  activePresetId: string;
  favorites: Set<string>;
  abSlot: 'A' | 'B';
  onSelectPreset: (preset: MiniloguePreset) => void;
  onSaveCurrent: (name: string, category: PresetCategory) => void;
  onDeleteUserPreset: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onToggleAB: () => void;
  onInitProgram: () => void;
  onExportCurrent: () => void;
  onImportFile: (file: File) => void;
}

const CATEGORIES: ('Todos' | 'Favoritos' | PresetCategory)[] = [
  'Todos',
  'Favoritos',
  'Poly',
  'Bass',
  'Lead',
  'Pad',
  'Keys',
  'Arp',
  'Motion',
  'SFX',
];

export const PresetDrawer: React.FC<PresetDrawerProps> = ({
  open,
  onClose,
  presets,
  activePresetId,
  favorites,
  abSlot,
  onSelectPreset,
  onSaveCurrent,
  onDeleteUserPreset,
  onToggleFavorite,
  onToggleAB,
  onInitProgram,
  onExportCurrent,
  onImportFile,
}) => {
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<'Todos' | 'Favoritos' | PresetCategory>('Todos');
  const [saveName, setSaveName] = useState('');
  const [saveCat, setSaveCat] = useState<PresetCategory>('Poly');
  const [showSave, setShowSave] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presets.filter((p) => {
      if (cat === 'Favoritos' && !favorites.has(p.id)) return false;
      if (cat !== 'Todos' && cat !== 'Favoritos' && p.category !== cat) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [presets, search, cat, favorites]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]">
      <div className="w-full max-w-[460px] h-full bg-[#13151a] border-l border-[#2a2e38] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#242832]">
          <div>
            <h2 className="xd-section-label text-[15px] text-[#f1f3f8]">Programas</h2>
            <p className="text-[11px] xd-mono text-[#7c8494]">
              {presets.length} guardados · arquitectura 500 slots (200 Factory / 300 User)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-[3px] text-[#9aa2b2] hover:text-white hover:bg-[#22252e] cursor-pointer"
            aria-label="Cerrar panel de presets"
          >
            <X size={16} />
          </button>
        </div>

        {/* Actions strip */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-[#20242d] flex-wrap">
          <button
            type="button"
            onClick={() => setShowSave((s) => !s)}
            className="px-2.5 py-1.5 rounded-[3px] bg-[#d94d2c] hover:bg-[#e55c3c] text-white text-[11px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus size={13} /> Guardar
          </button>
          <button
            type="button"
            onClick={onToggleAB}
            className="px-2.5 py-1.5 rounded-[3px] bg-[#20232b] border border-[#343944] text-[#e0e4ec] text-[11px] xd-mono hover:bg-[#2b2f3a] cursor-pointer whitespace-nowrap"
          >
            Comparar {abSlot}
          </button>
          <button
            type="button"
            onClick={onInitProgram}
            className="px-2.5 py-1.5 rounded-[3px] bg-[#20232b] border border-[#343944] text-[#c7cdd8] text-[11px] flex items-center gap-1 hover:bg-[#2b2f3a] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw size={12} /> Init
          </button>
          <button
            type="button"
            onClick={onExportCurrent}
            className="px-2 py-1.5 rounded-[3px] bg-[#20232b] border border-[#343944] text-[#c7cdd8] text-[11px] flex items-center gap-1 hover:bg-[#2b2f3a] cursor-pointer"
            title="Exportar preset en formato JSON compartido"
          >
            <Download size={12} />
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-2 py-1.5 rounded-[3px] bg-[#20232b] border border-[#343944] text-[#c7cdd8] text-[11px] flex items-center gap-1 hover:bg-[#2b2f3a] cursor-pointer"
            title="Importar preset JSON"
          >
            <Upload size={12} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.xdpreset"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportFile(f);
              e.target.value = '';
            }}
          />
        </div>

        {/* Save User Preset inline form */}
        {showSave && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!saveName.trim()) return;
              onSaveCurrent(saveName.trim(), saveCat);
              setSaveName('');
              setShowSave(false);
            }}
            className="px-4 py-3 bg-[#191c23] border-b border-[#2a2e38] flex flex-col gap-2"
          >
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={18}
                placeholder="Nombre del programa..."
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                className="flex-1 bg-[#101216] border border-[#343945] rounded-[3px] px-2.5 py-1.5 text-[12px] text-white outline-none focus:border-[#e05232]"
                autoFocus
              />
              <select
                value={saveCat}
                onChange={(e) => setSaveCat(e.target.value as PresetCategory)}
                className="bg-[#101216] border border-[#343945] rounded-[3px] px-2 py-1.5 text-[12px] text-[#e0e4ec] outline-none"
              >
                {(['Poly', 'Bass', 'Lead', 'Pad', 'Keys', 'Arp', 'Motion', 'SFX'] as PresetCategory[]).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSave(false)}
                className="px-3 py-1 text-[11px] text-[#98a0b0] hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded-[3px] bg-[#d94d2c] text-white text-[11px] font-medium cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        )}

        {/* Search & Category tabs */}
        <div className="px-4 py-2.5 border-b border-[#20242d] flex flex-col gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6e7686]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar programa o categoría..."
              className="w-full bg-[#0e1014] border border-[#2c303b] rounded-[3px] pl-8 pr-3 py-1.5 text-[12px] text-[#e6eaf2] outline-none focus:border-[#5b6476]"
            />
          </div>
          <div className="flex items-center gap-1 overflow-x-auto xd-scroll pb-0.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`px-2 py-1 rounded-[2px] text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer transition ${
                  cat === c
                    ? 'bg-[#2a2f3a] text-white font-medium'
                    : 'text-[#8b93a3] hover:text-[#d6dbe6]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Preset list */}
        <div className="flex-1 overflow-y-auto xd-scroll divide-y divide-[#1e2129]">
          {filtered.map((p) => {
            const isActive = p.id === activePresetId;
            const isFav = favorites.has(p.id);
            return (
              <div
                key={p.id}
                onClick={() => onSelectPreset(p)}
                className={`flex items-center justify-between px-4 py-2.5 cursor-pointer transition ${
                  isActive ? 'bg-[#241b19] text-white' : 'hover:bg-[#191c22] text-[#d6dbe5]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`xd-mono text-[11px] w-[28px] shrink-0 ${isActive ? 'text-[#ff7856]' : 'text-[#6c7484]'}`}>
                    {String(p.slot).padStart(3, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium truncate">{p.name}</div>
                    <div className="text-[10.5px] text-[#7a8292]">
                      {p.category} · {p.isFactory ? 'Factory' : 'User'} · {Math.round(p.params.tempo)} BPM
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(p.id);
                    }}
                    className={`w-7 h-7 flex items-center justify-center rounded-[2px] cursor-pointer ${
                      isFav ? 'text-[#ff6a46]' : 'text-[#4e5563] hover:text-[#98a0b0]'
                    }`}
                    aria-label="Favorito"
                  >
                    <Heart size={13} fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                  {!p.isFactory && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteUserPreset(p.id);
                      }}
                      className="w-7 h-7 flex items-center justify-center rounded-[2px] text-[#6d7485] hover:text-[#ff5c5c] cursor-pointer"
                      aria-label="Eliminar preset de usuario"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="px-4 py-10 text-center text-[12px] text-[#6e7685]">
              No hay programas que coincidan con el filtro.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
