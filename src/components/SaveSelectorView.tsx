import React, { useState } from 'react';
import {
  Shield,
  Plus,
  Play,
  Pencil,
  Trash2,
  Calendar,
  Clock,
  Trophy,
  X,
  Check,
} from 'lucide-react';
import { CareerSave } from '../types';
import { useT } from '../context/LanguageContext';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  AppAlert,
  AppButton,
  StaggerItem,
  WorkspaceSkeleton,
} from './ui/DesignSystem';

interface SaveSelectorViewProps {
  saves: CareerSave[];
  activeSaveId?: string | null;
  loading?: boolean;
  error?: string | null;
  onSelectSave: (save: CareerSave) => void;
  onOpenNewSaveModal: () => void;
  onRenameSave: (saveId: string, newName: string) => Promise<void>;
  onDeleteSave: (saveId: string) => Promise<void>;
}

function formatUpdatedAt(iso?: string): string {
  if (!iso) return 'Baru saja';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const SaveSelectorView: React.FC<SaveSelectorViewProps> = ({
  saves,
  activeSaveId,
  loading = false,
  error = null,
  onSelectSave,
  onOpenNewSaveModal,
  onRenameSave,
  onDeleteSave,
}) => {
  const t = useT();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CareerSave | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const sortedSaves = [...saves].sort((a, b) =>
    (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
  );

  const handleStartRename = (save: CareerSave) => {
    setRenamingId(save.id);
    setRenameValue(save.name || save.club);
  };

  const handleConfirmRename = async (saveId: string) => {
    if (!renameValue.trim() || renameBusy) return;
    setRenameBusy(true);
    try {
      await onRenameSave(saveId, renameValue.trim());
      setRenamingId(null);
    } finally {
      setRenameBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    const expectedName = (deleteTarget.name || deleteTarget.club).trim();
    if (deleteConfirmText.trim() !== expectedName) return;

    setDeleteBusy(true);
    try {
      await onDeleteSave(deleteTarget.id);
      setDeleteTarget(null);
      setDeleteConfirmText('');
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading) {
    return <WorkspaceSkeleton label="Memuat daftar save karier" />;
  }

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--app-text)]">
            Pilih Save Karier
          </h1>
          <p className="text-sm text-[var(--app-text-secondary)] mt-1">
            Lanjutkan karier yang tersimpan atau buat save baru.
          </p>
        </div>

        <AppButton
          type="button"
          variant="primary"
          onClick={onOpenNewSaveModal}
          className="shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Save Baru</span>
        </AppButton>
      </div>

      {error && <AppAlert tone="danger">{error}</AppAlert>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sortedSaves.map((save, idx) => {
          const displayName = save.name || save.club;
          const isRenaming = renamingId === save.id;
          const isCurrent = activeSaveId === save.id;

          return (
            <StaggerItem key={save.id} index={idx}>
              <div
                className={`${APP_CARD_INTERACTIVE_CLS} h-full p-5 flex flex-col justify-between gap-4 ${
                  isCurrent ? 'border-[var(--club-primary)]' : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/15 overflow-hidden"
                        style={{
                          backgroundColor: save.clubPrimaryColor || '#10b981',
                        }}
                      >
                        {save.identity?.logoDataUrl ? (
                          <img
                            src={save.identity.logoDataUrl}
                            alt={save.club}
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <Shield className="w-5 h-5 text-white" />
                        )}
                      </div>
                      <div className="min-w-0">
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              className={`${APP_INPUT_CLS} !min-h-[34px] !py-1 !px-2 text-sm`}
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmRename(save.id)}
                              disabled={renameBusy}
                              aria-label="Simpan nama"
                              className="p-1.5 rounded-lg bg-[var(--club-primary)] text-[var(--club-primary-fg)] cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              aria-label="Batal ganti nama"
                              className="p-1.5 rounded-lg bg-[var(--app-surface-2)] text-[var(--app-text-muted)] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <h2 className="text-base font-bold text-[var(--app-text)] truncate">
                              {displayName}
                            </h2>
                            <p className="text-xs text-[var(--app-text-muted)] truncate">
                              {save.club} · {save.league}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {!isRenaming && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartRename(save)}
                          title="Ganti Nama"
                          aria-label={`Ganti nama ${displayName}`}
                          className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(save);
                            setDeleteConfirmText('');
                          }}
                          title="Hapus Save"
                          aria-label={`Hapus ${displayName}`}
                          className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-[var(--app-text-secondary)] pt-1">
                    <div className="flex items-center gap-1.5 truncate">
                      <Trophy className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                      <span className="truncate">{save.gameEdition || 'EA FC'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <Calendar className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                      <span className="truncate">
                        {save.currentSeasonId ? 'Musim aktif' : 'Belum ada musim'}
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5 text-[var(--app-text-muted)]">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Diubah: {formatUpdatedAt(save.updatedAt || save.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <AppButton
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => onSelectSave(save)}
                  className="w-full justify-center"
                >
                  <Play className="w-4 h-4" />
                  <span>Lanjutkan</span>
                </AppButton>
              </div>
            </StaggerItem>
          );
        })}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-save-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div className={`${APP_CARD_CLS} w-full max-w-md p-6 space-y-4 shadow-[var(--app-shadow-lg)]`}>
            <h3 id="delete-save-title" className="text-lg font-bold text-[var(--app-text)]">
              Hapus Save Karier?
            </h3>
            <p className="text-sm text-[var(--app-text-secondary)]">
              Tindakan ini akan menghapus save{' '}
              <strong className="text-[var(--app-text)]">
                {deleteTarget.name || deleteTarget.club}
              </strong>{' '}
              beserta seluruh musim di dalamnya. Ketik nama save untuk konfirmasi:
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={deleteTarget.name || deleteTarget.club}
              className={APP_INPUT_CLS}
              autoFocus
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <AppButton
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteBusy}
              >
                Batal
              </AppButton>
              <AppButton
                type="button"
                variant="danger"
                onClick={handleConfirmDelete}
                disabled={
                  deleteBusy ||
                  deleteConfirmText.trim() !== (deleteTarget.name || deleteTarget.club).trim()
                }
              >
                {deleteBusy ? 'Menghapus...' : 'Hapus Permanen'}
              </AppButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
