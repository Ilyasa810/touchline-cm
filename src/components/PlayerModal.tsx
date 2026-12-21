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
  const t = useT();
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
  const parsedBirthCheck = birthDate.trim() ? parseBirthDateInput(birthDate.trim(), t) : null;
  const calculatedPreviewAge =
    parsedBirthCheck?.isoDate ? calculateAgeOnDate(parsedBirthCheck.isoDate, ageReferenceDate) : null;
  const hasOutOfRangeAgeWarning =
    calculatedPreviewAge !== null && (calculatedPreviewAge < 14 || calculatedPreviewAge > 50);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('playerModal.errorNameRequired'));
      return;
    }
    if (!nationality.trim()) {
      setError(t('playerModal.errorNationalityRequired'));
      return;
    }

    let cleanBirthDate = '';
    if (birthDate.trim()) {
      const check = parseBirthDateInput(birthDate.trim(), t);
      if (check.error || !check.isoDate) {
        setError(check.error || t('playerModal.errorBirthDateInvalid'));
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
      title={playerToEdit ? t('playerModal.titleEdit') : t('playerModal.titleAdd')}
      subtitle={t('playerModal.subtitle')}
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
            {t('common.cancel')}
          </AppButton>
          <AppButton
            type="submit"
            form="player-modal-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving
              ? t('common.saving')
              : playerToEdit
              ? t('playerModal.submitEdit')
              : t('playerModal.submitAdd')}
          </AppButton>
        </div>
      }
    >
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
          title={t('playerModal.errorTitle')}
        >
          <span className="font-mono text-xs break-words block leading-relaxed">
            {error}
          </span>
        </AppAlert>
      )}

      <form id="player-modal-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Player Name */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('playerModal.nameLabel')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('playerModal.namePlaceholder')}
              className={APP_INPUT_CLS}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Position */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.positionLabel')}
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

            {/* Squad Category */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.categoryLabel')}
              </label>
              {isAcademyLocked ? (
                <div className="w-full min-h-[44px] sm:min-h-[40px] flex items-center bg-amber-500/10 border border-amber-500/35 rounded-xl px-3.5 text-sm text-amber-700 dark:text-amber-300 font-semibold">
                  {t('squad.categoryAcademy')}
                </div>
              ) : (
                <select
                  value={category === 'ACADEMY' ? 'FIRST_TEAM' : category}
                  onChange={(e) => setCategory(e.target.value as PlayerCategory)}
                  className={`w-full ${APP_SELECT_CLS}`}
                >
                  <option value="FIRST_TEAM">{t('squad.categoryFirstTeam')}</option>
                  <option value="U21">U21</option>
                </select>
              )}
            </div>

            {/* Birth Date (Optional) */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.birthDateOptional')}
              </label>
              <DatePicker
                value={birthDate}
                onChange={(iso) => setBirthDate(iso)}
                maxDate={todayIso}
                clearable={true}
                label={t('playerModal.birthDateLabel')}
                ariaLabel={t('playerModal.birthDateLabel')}
              />
            </div>
          </div>

          {/* Birth Date Info / Warning */}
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
                  {t('playerModal.ageComputedPrefix')}{' '}
                  <strong className="text-[var(--app-text)]">
                    {t('playerModal.ageValue', { age: calculatedPreviewAge })}
                  </strong>{' '}
                  {t('playerModal.ageReference', {
                    date: formatBirthDateDisplay(ageReferenceDate),
                  })}
                </span>
                {hasOutOfRangeAgeWarning && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                    {t('playerModal.ageWarning')}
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
                {t('playerModal.legacyAgePrefix')}{' '}
                <strong className="text-[var(--app-text)]">
                  {t('playerModal.legacyAgeManual', { age: playerToEdit.age })}
                </strong>
                {t('playerModal.legacyAgeSuffix')}
              </div>
            )}

          {/* Joined Season & Previous Club (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.joinedSeasonOptional')}
              </label>
              <input
                type="text"
                value={joinedSeason}
                onChange={(e) => setJoinedSeason(e.target.value)}
                placeholder={t('playerModal.joinedSeasonPlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.previousClubOptional')}
              </label>
              <input
                type="text"
                value={previousClub}
                onChange={(e) => setPreviousClub(e.target.value)}
                placeholder={t('playerModal.previousClubPlaceholder')}
                className={APP_INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Nationality */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.nationalityLabel')}
              </label>
              <input
                type="text"
                list="nationalities-list"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                placeholder={t('playerModal.nationalityPlaceholder')}
                className={APP_INPUT_CLS}
                required
              />
              <datalist id="nationalities-list">
                {COMMON_NATIONALITIES.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>

            {/* Second Nationality */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('playerModal.secondaryNationalityLabel')}
              </label>
              <input
                type="text"
                list="nationalities-list"
                value={secondaryNationality}
                onChange={(e) => setSecondaryNationality(e.target.value)}
                placeholder={t('playerModal.secondaryNationalityPlaceholder')}
                className={APP_INPUT_CLS}
              />
            </div>
          </div>

          {/* Player Status */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('playerModal.statusLabel')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { val: 'HGC', label: 'HGC', desc: t('playerModal.statusDescHgc') },
                { val: 'HGN', label: 'HGN', desc: t('playerModal.statusDescHgn') },
                { val: 'EU', label: 'EU', desc: t('playerModal.statusDescEu') },
                { val: 'NON_EU', label: 'Non-EU', desc: t('playerModal.statusDescNonEu') },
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

          {/* HGN/HGC Status Promotion Date */}
          <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--club-accent-text)]" />
              <label className="text-xs font-semibold text-[var(--app-text)] uppercase tracking-wider">
                {t('playerModal.promotionSection')}
              </label>
            </div>
            <p className="text-xs text-[var(--app-text-muted)]">
              {t('playerModal.promotionHint')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs text-[var(--app-text-secondary)] mb-1">
                  {t('playerModal.promotionDateLabel')}:
                </span>
                <DatePicker
                  value={statusPromotionDate}
                  onChange={(iso) => setStatusPromotionDate(iso)}
                  clearable={true}
                  size="sm"
                  label={t('playerModal.promotionDateLabel')}
                  ariaLabel={t('playerModal.promotionDateLabel')}
                />
              </div>

              <div>
                <span className="block text-xs text-[var(--app-text-secondary)] mb-1">
                  {t('playerModal.promotionStatusLabel')}:
                </span>
                <select
                  value={targetStatusOnPromotion}
                  onChange={(e) => setTargetStatusOnPromotion(e.target.value as 'HGN' | 'HGC')}
                  className={`w-full ${APP_SELECT_CLS} bg-[var(--app-surface)]`}
                >
                  <option value="HGC">{t('playerModal.promotionOptionHgc')}</option>
                  <option value="HGN">{t('playerModal.promotionOptionHgn')}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Player Notes */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('playerModal.notesOptional')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('playerModal.notesPlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

      </form>
    </ResponsiveModal>
  );
};
