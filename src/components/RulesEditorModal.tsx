import React, { useState } from 'react';
import { LeagueRules, Season } from '../types';
import { updateSeasonRules } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import { useT } from '../context/LanguageContext';
import { BookOpen, AlertTriangle, Info } from 'lucide-react';
import {
  APP_INPUT_CLS,
  APP_TEXTAREA_CLS,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';

interface RulesEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  saveId: string;
  season: Season;
  leagueName: string;
  onSuccess: (updatedRules: LeagueRules) => void;
}

export const RulesEditorModal: React.FC<RulesEditorModalProps> = ({
  isOpen,
  onClose,
  saveId,
  season,
  leagueName,
  onSuccess,
}) => {
  const currentRules = season.rules || {
    minSquad: null,
    maxSquad: null,
    minHgn: null,
    minHgc: null,
    maxNonEu: null,
    notes: '',
  };

  const [minSquad, setMinSquad] = useState<string>(
    currentRules.minSquad !== null ? String(currentRules.minSquad) : ''
  );
  const [maxSquad, setMaxSquad] = useState<string>(
    currentRules.maxSquad !== null ? String(currentRules.maxSquad) : ''
  );
  const [minHgn, setMinHgn] = useState<string>(
    currentRules.minHgn !== null ? String(currentRules.minHgn) : ''
  );
  const [minHgc, setMinHgc] = useState<string>(
    currentRules.minHgc !== null ? String(currentRules.minHgc) : ''
  );
  const [maxNonEu, setMaxNonEu] = useState<string>(
    currentRules.maxNonEu !== null ? String(currentRules.maxNonEu) : ''
  );
  const [notes, setNotes] = useState<string>(currentRules.notes || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = useT();

  if (!isOpen) return null;

  const handleApplyPreset = (presetName: string) => {
    if (presetName === 'Premier League') {
      setMinSquad('18');
      setMaxSquad('25');
      setMinHgn('8');
      setMinHgc('4');
      setMaxNonEu('');
      setNotes('Pemain U21 tidak perlu didaftarkan dalam kuota 25 pemain.');
    } else if (presetName === 'La Liga') {
      setMinSquad('18');
      setMaxSquad('25');
      setMinHgn('8');
      setMinHgc('4');
      setMaxNonEu('3');
      setNotes('Maksimal 3 pemain Non-EU terdaftar.');
    } else if (presetName === 'Serie A') {
      setMinSquad('18');
      setMaxSquad('25');
      setMinHgn('8');
      setMinHgc('4');
      setMaxNonEu('2');
      setNotes('Maksimal 2 pemain non-EU baru per musim.');
    } else if (presetName === 'Bundesliga') {
      setMinSquad('18');
      setMaxSquad('25');
      setMinHgn('8');
      setMinHgc('4');
      setMaxNonEu('');
      setNotes('Wajib minimal 12 pemain berpaspor Jerman atau Homegrown.');
    } else if (presetName === 'Ligue 1') {
      setMinSquad('18');
      setMaxSquad('25');
      setMinHgn('8');
      setMinHgc('4');
      setMaxNonEu('4');
      setNotes('Maksimal 4 pemain Non-EU terdaftar.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const parseNum = (val: string): number | null => {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const n = parseInt(trimmed, 10);
      return isNaN(n) ? null : Math.max(0, n);
    };

    const newRules: LeagueRules = {
      minSquad: parseNum(minSquad),
      maxSquad: parseNum(maxSquad),
      minHgn: parseNum(minHgn),
      minHgc: parseNum(minHgc),
      maxNonEu: parseNum(maxNonEu),
      notes: notes.trim(),
    };

    if (
      newRules.minSquad !== null &&
      newRules.maxSquad !== null &&
      newRules.minSquad > newRules.maxSquad
    ) {
      setError(t('rulesEditor.errorMinMax'));
      setSaving(false);
      return;
    }

    if (
      newRules.minHgn !== null &&
      newRules.minHgc !== null &&
      newRules.minHgc > newRules.minHgn
    ) {
      setError(t('rulesEditor.errorHgcOverHgn'));
      setSaving(false);
      return;
    }

    try {
      await updateSeasonRules(saveId, season.id, newRules);
      onSuccess(newRules);
      onClose();
    } catch (err: unknown) {
      setError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-xl"
      title={t('rulesEditor.title')}
      subtitle={t('rulesEditor.subtitle', {
        season: season.seasonYear,
        league: leagueName,
      })}
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <BookOpen className="w-4 h-4" />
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
            form="rules-editor-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving ? t('common.saving') : t('rulesEditor.save')}
          </AppButton>
        </div>
      }
    >
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-900 dark:text-amber-200 text-xs sm:text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">{t('registration.checkRulesTitle')}</p>
            <p className="opacity-85 text-xs mt-0.5">
              {t('rulesEditor.warningBody')}
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-sm">
            {error}
          </div>
        )}

        <div className="mt-4 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--app-text-muted)] uppercase tracking-wider flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              {t('rulesEditor.quickFill', { league: leagueName })}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleApplyPreset(leagueName)}
            >
              {t('rulesEditor.usePreset', { league: leagueName })}
            </AppButton>
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setMinSquad('');
                setMaxSquad('');
                setMinHgn('');
                setMinHgc('');
                setMaxNonEu('');
                setNotes('');
              }}
            >
              {t('rulesEditor.clearAll')}
            </AppButton>
          </div>
        </div>

        <form id="rules-editor-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('rulesEditor.minSquad')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="50"
                value={minSquad}
                onChange={(e) => setMinSquad(e.target.value)}
                placeholder={t('rulesEditor.placeholder18')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
              <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                {t('rulesEditor.minSquadHint')}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('rulesEditor.maxSquad')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="50"
                value={maxSquad}
                onChange={(e) => setMaxSquad(e.target.value)}
                placeholder={t('rulesEditor.placeholder25')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
              <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                {t('rulesEditor.maxSquadHint')}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('rulesEditor.minHgn')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="30"
                value={minHgn}
                onChange={(e) => setMinHgn(e.target.value)}
                placeholder={t('rulesEditor.placeholder8')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
              <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                {t('rulesEditor.minHgnHint')}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('rulesEditor.minHgc')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="30"
                value={minHgc}
                onChange={(e) => setMinHgc(e.target.value)}
                placeholder={t('rulesEditor.placeholder4')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
              <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                {t('rulesEditor.minHgcHint')}
              </span>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('rulesEditor.maxNonEu')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="30"
                value={maxNonEu}
                onChange={(e) => setMaxNonEu(e.target.value)}
                placeholder={t('rulesEditor.placeholder3Optional')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
              <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                {t('rulesEditor.maxNonEuHint')}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('rulesEditor.notesLabel')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('rulesEditor.notesPlaceholder')}
              className={APP_TEXTAREA_CLS}
            />
          </div>

        </form>
    </ResponsiveModal>
  );
};
