import React, { useState, useEffect } from 'react';
import { useT } from '../context/LanguageContext';
import { Player, PlayerPosition, PlayerStatus, PlayerCategory } from '../types';
import { COMMON_NATIONALITIES } from '../data/leagues';
import { formatFirestoreError } from '../lib/firebase';
import {
  getTodayIsoDate,
  parseBirthDateInput,
  calculateAgeOnDate,
  formatBirthDateDisplay,
} from '../utils/age';
import { User, Calendar, AlertCircle, AlertTriangle } from 'lucide-react';
import { DatePicker } from './DatePicker';
import {
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AppAlert,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';

interface PlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerToEdit?: Player | null;
  initialCategory?: PlayerCategory;
  lockCategoryToAcademy?: boolean;
  currentSeasonYear?: string;
  ageReferenceDate: string;
  onSave: (playerData: {
    name: string;
    position: PlayerPosition;
    category: PlayerCategory;
    age: number | null;
    birthDate: string;
    joinedSeason: string;
    nationality: string;
    secondaryNationality: string;
    status: PlayerStatus;
    statusPromotionDate: string;
    targetStatusOnPromotion: 'HGN' | 'HGC';
    previousClub: string;
    notes: string;
  }) => Promise<void>;
}

const ALL_POSITIONS: PlayerPosition[] = [
  'GK',
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'CDM',
  'CM',
  'CAM',
  'LM',
  'RM',
  'LW',
  'RW',
  'CF',
  'ST',
];

export const PlayerModal: React.FC<PlayerModalProps> = ({
  isOpen,
  onClose,
  playerToEdit,
  initialCategory = 'FIRST_TEAM',
  lockCategoryToAcademy = false,
  currentSeasonYear = '',
  ageReferenceDate,
  onSave,
}) => {
  const isAcademyLocked = lockCategoryToAcademy || initialCategory === 'ACADEMY' || playerToEdit?.category === 'ACADEMY';

  const [name, setName] = useState('');
  const [position, setPosition] = useState<PlayerPosition>('CM');
  const [category, setCategory] = useState<PlayerCategory>('FIRST_TEAM');
  const [birthDate, setBirthDate] = useState<string>('');
  const [joinedSeason, setJoinedSeason] = useState<string>('');
  const [nationality, setNationality] = useState('Inggris');
  const [secondaryNationality, setSecondaryNationality] = useState('');
  const [status, setStatus] = useState<PlayerStatus>('HGN');
  const [statusPromotionDate, setStatusPromotionDate] = useState('');
  const [targetStatusOnPromotion, setTargetStatusOnPromotion] = useState<'HGN' | 'HGC'>('HGC');
  const [previousClub, setPreviousClub] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (playerToEdit) {
      setName(playerToEdit.name || '');
      setPosition(playerToEdit.position || 'CM');
      setCategory(
        isAcademyLocked
          ? 'ACADEMY'
          : playerToEdit.category === 'U21'
          ? 'U21'
          : 'FIRST_TEAM'
      );
      setBirthDate(playerToEdit.birthDate || '');
      setJoinedSeason(playerToEdit.joinedSeason || '');
      setNationality(playerToEdit.nationality || 'Inggris');
      setSecondaryNationality(playerToEdit.secondaryNationality || '');
      setStatus(playerToEdit.status || 'HGN');
      setStatusPromotionDate(playerToEdit.statusPromotionDate || '');
      setTargetStatusOnPromotion(playerToEdit.targetStatusOnPromotion || 'HGC');
      setPreviousClub(playerToEdit.previousClub || '');
      setNotes(playerToEdit.notes || '');
    } else {
      setName('');
      setPosition('CM');
      setCategory(
        isAcademyLocked
          ? 'ACADEMY'
          : initialCategory === 'U21'
          ? 'U21'
          : 'FIRST_TEAM'
      );
      setBirthDate('');
      setJoinedSeason(currentSeasonYear || '');
      setNationality('Inggris');
      setSecondaryNationality('');
      setStatus('HGN');
      setStatusPromotionDate('');
      setTargetStatusOnPromotion('HGC');
      setPreviousClub('');
      setNotes('');
    }
    setError(null);
  }, [playerToEdit, initialCategory, isAcademyLocked, currentSeasonYear, isOpen]);

  if (!isOpen) return null;

  const todayIso = getTodayIsoDate();
  const parsedBirthCheck = birthDate.trim() ? parseBirthDateInput(birthDate.trim()) : null;
  const calculatedPreviewAge =
    parsedBirthCheck?.isoDate ? calculateAgeOnDate(parsedBirthCheck.isoDate, ageReferenceDate) : null;
  const hasOutOfRangeAgeWarning =
    calculatedPreviewAge !== null && (calculatedPreviewAge < 14 || calculatedPreviewAge > 50);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama pemain wajib diisi.');
      return;
    }
    if (!nationality.trim()) {
      setError('Kebangsaan utama wajib diisi.');
      return;
    }

    let cleanBirthDate = '';
    if (birthDate.trim()) {
      const check = parseBirthDateInput(birthDate.trim());
      if (check.error || !check.isoDate) {
        setError(check.error || 'Tanggal lahir tidak valid.');
        return;
      }
      cleanBirthDate = check.isoDate;
    }

    setSaving(true);
    setError(null);
    try {
      const preservedLegacyAge =
        !cleanBirthDate &&
        playerToEdit &&
        playerToEdit.age !== null &&
        playerToEdit.age !== undefined
          ? playerToEdit.age
          : null;

      await onSave({
        name: name.trim(),
        position,
        category,
        age: preservedLegacyAge,
        birthDate: cleanBirthDate,
        joinedSeason: joinedSeason.trim(),
        nationality: nationality.trim(),
        secondaryNationality: secondaryNationality.trim(),
        status,
        statusPromotionDate: statusPromotionDate.trim(),
        targetStatusOnPromotion,
        previousClub: previousClub.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err: unknown) {
      const detailedError = formatFirestoreError(err);
      console.error('Error saat menyimpan pemain:', err);
      setError(detailedError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-lg"
      title={playerToEdit ? 'Edit Data Pemain' : 'Tambah Pemain Baru'}
      subtitle="Lengkapi profil posisi, kebangsaan, dan status kuota liga"
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center shrink-0">
          <User className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <AppButton
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            Batal
          </AppButton>
          <AppButton
            type="submit"
            form="player-modal-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving
              ? 'Menyimpan...'
              : playerToEdit
              ? 'Perbarui Pemain'
              : 'Simpan Pemain'}
          </AppButton>
        </div>
      }
    >
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
          title="Gagal Menyimpan Data Pemain:"
        >
          <span className="font-mono text-xs break-words block leading-relaxed">
            {error}
          </span>
        </AppAlert>
      )}

      <form id="player-modal-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Nama Pemain */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Nama Pemain
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Bukayo Saka, William Saliba"
              className={APP_INPUT_CLS}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Posisi */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Posisi Utama
              </label>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value as PlayerPosition)}
                className={`w-full ${APP_SELECT_CLS}`}
              >
                {ALL_POSITIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>

            {/* Kategori Skuad */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Kategori Skuad
              </label>
              {isAcademyLocked ? (
                <div className="w-full min-h-[44px] sm:min-h-[40px] flex items-center bg-amber-500/10 border border-amber-500/35 rounded-xl px-3.5 text-sm text-amber-700 dark:text-amber-300 font-semibold">
                  Akademi
                </div>
              ) : (
                <select
                  value={category === 'ACADEMY' ? 'FIRST_TEAM' : category}
                  onChange={(e) => setCategory(e.target.value as PlayerCategory)}
                  className={`w-full ${APP_SELECT_CLS}`}
                >
                  <option value="FIRST_TEAM">Skuad Utama</option>
                  <option value="U21">U21</option>
                </select>
              )}
            </div>

            {/* Tanggal Lahir (Opsional) */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Tanggal Lahir (Opsional)
              </label>
              <DatePicker
                value={birthDate}
                onChange={(iso) => setBirthDate(iso)}
                maxDate={todayIso}
                clearable={true}
                label="Tanggal Lahir"
                ariaLabel="Tanggal Lahir"
              />
            </div>
          </div>

          {/* Info / Peringatan Tanggal Lahir */}
          {parsedBirthCheck?.error && (
            <AppAlert
              tone="danger"
              icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
              className="p-3"
            >
              <span className="text-xs">{parsedBirthCheck.error}</span>
            </AppAlert>
          )}

          {calculatedPreviewAge !== null && !parsedBirthCheck?.error && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                hasOutOfRangeAgeWarning
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-900 dark:text-amber-200'
                  : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
              }`}
            >
              {hasOutOfRangeAgeWarning ? (
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <Calendar className="w-4 h-4 text-[var(--club-accent-text)] shrink-0 mt-0.5" />
              )}
              <div>
                <span className="tabular-nums">
                  Usia terhitung: <strong className="text-[var(--app-text)]">{calculatedPreviewAge} th</strong> (acuan{' '}
                  {formatBirthDateDisplay(ageReferenceDate)})
                </span>
                {hasOutOfRangeAgeWarning && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                    Peringatan: Usia pemain di bawah 14 atau di atas 50 tahun (data tetap boleh disimpan).
                  </p>
                )}
              </div>
            </div>
          )}

          {!birthDate.trim() &&
            playerToEdit &&
            playerToEdit.age !== null &&
            playerToEdit.age !== undefined && (
              <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text-muted)]">
                Data lama saat ini memakai <strong className="text-[var(--app-text)]">usia manual ({playerToEdit.age} th)</strong>. Isi tanggal lahir di atas untuk beralih ke perhitungan usia otomatis.
              </div>
            )}

          {/* Musim Bergabung & Klub Asal (Opsional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Musim Bergabung (Opsional)
              </label>
              <input
                type="text"
                value={joinedSeason}
                onChange={(e) => setJoinedSeason(e.target.value)}
                placeholder="Contoh: 26/27"
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Klub Asal (Opsional)
              </label>
              <input
                type="text"
                value={previousClub}
                onChange={(e) => setPreviousClub(e.target.value)}
                placeholder="Contoh: Ajax, Sporting CP"
                className={APP_INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Kebangsaan */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Kebangsaan Utama
              </label>
              <input
                type="text"
                list="nationalities-list"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                placeholder="Contoh: Inggris"
                className={APP_INPUT_CLS}
                required
              />
              <datalist id="nationalities-list">
                {COMMON_NATIONALITIES.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>

            {/* Kebangsaan Kedua */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Kebangsaan Ke-2 (Opsional)
              </label>
              <input
                type="text"
                list="nationalities-list"
                value={secondaryNationality}
                onChange={(e) => setSecondaryNationality(e.target.value)}
                placeholder="Misal: Prancis, Nigeria"
                className={APP_INPUT_CLS}
              />
            </div>
          </div>

          {/* Status Pemain */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Status Homegrown / EU
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { val: 'HGC', label: 'HGC', desc: 'Club-Trained' },
                { val: 'HGN', label: 'HGN', desc: 'Nation-Trained' },
                { val: 'EU', label: 'EU', desc: 'Paspor Eropa' },
                { val: 'NON_EU', label: 'Non-EU', desc: 'Luar Eropa' },
              ].map((item) => {
                const isSelected = status === item.val;
                return (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setStatus(item.val as PlayerStatus)}
                    className={`min-h-[48px] p-2 rounded-xl border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)] font-bold'
                        : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:border-[var(--app-border-strong)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    <div className="text-xs font-bold">{item.label}</div>
                    <div className="text-[11px] opacity-75 mt-0.5">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tanggal Naik Status HGN/HGC */}
          <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--club-accent-text)]" />
              <label className="text-xs font-semibold text-[var(--app-text)] uppercase tracking-wider">
                Jadwal Naik Status Homegrown (Opsional)
              </label>
            </div>
            <p className="text-xs text-[var(--app-text-muted)]">
              Digunakan untuk pemain muda yang sedang menyelesaikan 3 tahun binaan sebelum usia 21 tahun.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs text-[var(--app-text-secondary)] mb-1">
                  Tanggal Target Naik Status:
                </span>
                <DatePicker
                  value={statusPromotionDate}
                  onChange={(iso) => setStatusPromotionDate(iso)}
                  clearable={true}
                  size="sm"
                  label="Tanggal Target Naik Status"
                  ariaLabel="Tanggal Target Naik Status"
                />
              </div>

              <div>
                <span className="block text-xs text-[var(--app-text-secondary)] mb-1">
                  Status Baru Saat Tanggal Tercapai:
                </span>
                <select
                  value={targetStatusOnPromotion}
                  onChange={(e) => setTargetStatusOnPromotion(e.target.value as 'HGN' | 'HGC')}
                  className={`w-full ${APP_SELECT_CLS} bg-[var(--app-surface)]`}
                >
                  <option value="HGC">HGC (Homegrown Club)</option>
                  <option value="HGN">HGN (Homegrown Nation)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Catatan Pemain */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Catatan Pemain (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: Dalam masa pinjaman, klausul rilis, potensi tinggi"
              className={APP_INPUT_CLS}
            />
          </div>

      </form>
    </ResponsiveModal>
  );
};
