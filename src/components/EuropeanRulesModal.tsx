import React, { useState, useEffect } from 'react';
import { useT } from '../context/LanguageContext';
import {
  DEFAULT_EUROPEAN_COMPETITION_RULES,
  EuropeanCompetitionId,
  EuropeanCompetitionRules,
} from '../types';
import { formatFirestoreError } from '../lib/firebase';
import {
  Trophy,
  AlertTriangle,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  APP_INPUT_CLS,
  AppAlert,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';

interface EuropeanRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  seasonYear: string;
  activeCompetition: EuropeanCompetitionId;
  rulesByCompetition: Record<EuropeanCompetitionId, EuropeanCompetitionRules>;
  onSave: (
    updatedRulesByCompetition: Record<
      EuropeanCompetitionId,
      EuropeanCompetitionRules
    >
  ) => Promise<void>;
}

const COMPETITIONS: EuropeanCompetitionId[] = ['UCL', 'UEL', 'UECL'];

export const EuropeanRulesModal: React.FC<EuropeanRulesModalProps> = ({
  isOpen,
  onClose,
  seasonYear,
  activeCompetition,
  rulesByCompetition,
  onSave,
}) => {
  const [editingCompetition, setEditingCompetition] =
    useState<EuropeanCompetitionId>(activeCompetition);
  const [draftMap, setDraftMap] = useState<
    Record<EuropeanCompetitionId, EuropeanCompetitionRules>
  >(rulesByCompetition);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = useT();

  const competitionLabel = (comp: EuropeanCompetitionId) =>
    t(`european.competitions.${comp.toLowerCase()}`);

  useEffect(() => {
    if (isOpen) {
      setEditingCompetition(activeCompetition);
      setDraftMap(JSON.parse(JSON.stringify(rulesByCompetition)));
      setError(null);
    }
  }, [isOpen, activeCompetition, rulesByCompetition]);

  if (!isOpen) return null;

  const currentDraft = draftMap[editingCompetition];

  const updateField = <K extends keyof EuropeanCompetitionRules>(
    key: K,
    value: EuropeanCompetitionRules[K]
  ) => {
    setDraftMap((prev) => ({
      ...prev,
      [editingCompetition]: {
        ...prev[editingCompetition],
        [key]: value,
      },
    }));
  };

  const parseNullableInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = parseInt(trimmed, 10);
    return isNaN(n) ? null : Math.max(0, n);
  };

  const parseIntOrZero = (raw: string, fallback: number): number => {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    const n = parseInt(trimmed, 10);
    return isNaN(n) ? fallback : Math.max(0, n);
  };

  const handleResetDefault = () => {
    setDraftMap((prev) => ({
      ...prev,
      [editingCompetition]: { ...DEFAULT_EUROPEAN_COMPETITION_RULES },
    }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    for (const comp of COMPETITIONS) {
      const r = draftMap[comp];
      const label = competitionLabel(comp);

      if (
        r.minLocal !== null &&
        r.minClubTrained !== null &&
        r.minClubTrained > r.minLocal
      ) {
        setEditingCompetition(comp);
        setError(
          t('europeanRules.errorClubTrainedOverLocal', { competition: label })
        );
        return;
      }

      if (
        r.minGkListA !== null &&
        r.minGkTotal !== null &&
        r.minGkListA > r.minGkTotal
      ) {
        setEditingCompetition(comp);
        setError(
          t('europeanRules.errorGkListAOverTotal', { competition: label })
        );
        return;
      }

      if (
        r.maxListA !== null &&
        r.minGkListA !== null &&
        r.minGkListA > r.maxListA
      ) {
        setEditingCompetition(comp);
        setError(
          t('europeanRules.errorGkListAOverMax', { competition: label })
        );
        return;
      }
    }

    setSaving(true);
    try {
      await onSave(draftMap);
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
      maxWidthClass="md:max-w-2xl"
      title={t('europeanRules.title')}
      subtitle={t('europeanRules.subtitle', { season: seasonYear })}
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-secondary-soft)] border border-[var(--club-secondary-border)] text-[var(--club-secondary-text)] flex items-center justify-center shrink-0">
          <Trophy className="w-4 h-4" />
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
            form="european-rules-form"
            variant="secondary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving ? t('common.saving') : t('europeanRules.save')}
          </AppButton>
        </div>
      }
    >
      {/* Warning Banner */}
      <AppAlert
        tone="warning"
        icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
        title={t('europeanRules.warningTitle')}
      >
        {t('europeanRules.warningBody')}
      </AppAlert>

        {/* Competition Tabs inside Modal */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap bg-[var(--app-surface-2)] p-1 rounded-xl border border-[var(--app-border)] gap-1">
            {COMPETITIONS.map((comp) => (
              <button
                key={comp}
                type="button"
                onClick={() => setEditingCompetition(comp)}
                className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  editingCompetition === comp
                    ? 'bg-[var(--club-secondary)] text-[var(--club-secondary-fg)] font-bold shadow-sm'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                {competitionLabel(comp)}
              </button>
            ))}
          </div>

          <AppButton
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetDefault}
          >
            <RotateCcw className="w-3.5 h-3.5 text-[var(--club-secondary-text)]" />
            <span>{t('europeanRules.uefaDefault')}</span>
          </AppButton>
        </div>

        {error && (
          <AppAlert
            tone="danger"
            icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
            className="mt-3"
          >
            <span className="font-mono text-xs break-words">{error}</span>
          </AppAlert>
        )}

        <form id="european-rules-form" onSubmit={handleSubmit} className="space-y-4">
          {/* List A Rules */}
          <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3.5">
            <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
              {t('europeanRules.listAQuotaTitle', {
                competition: competitionLabel(editingCompetition),
              })}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.maxListA')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="60"
                  value={currentDraft.maxListA ?? ''}
                  onChange={(e) =>
                    updateField('maxListA', parseNullableInt(e.target.value))
                  }
                  placeholder={t('europeanRules.placeholderMaxListA')}
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.maxNonEu')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="60"
                  value={currentDraft.maxNonEu ?? ''}
                  onChange={(e) =>
                    updateField('maxNonEu', parseNullableInt(e.target.value))
                  }
                  placeholder={t('europeanRules.placeholderOptional')}
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.minGkListA')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="20"
                  value={currentDraft.minGkListA ?? ''}
                  onChange={(e) =>
                    updateField('minGkListA', parseNullableInt(e.target.value))
                  }
                  placeholder={t('europeanRules.placeholderDefault', { value: 2 })}
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.minGkTotal')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="20"
                  value={currentDraft.minGkTotal ?? ''}
                  onChange={(e) =>
                    updateField('minGkTotal', parseNullableInt(e.target.value))
                  }
                  placeholder={t('europeanRules.placeholderDefault', { value: 3 })}
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.minLocal')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="40"
                  value={currentDraft.minLocal ?? ''}
                  onChange={(e) =>
                    updateField('minLocal', parseNullableInt(e.target.value))
                  }
                  placeholder={t('europeanRules.placeholderDefault', { value: 8 })}
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.minClubTrained')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="40"
                  value={currentDraft.minClubTrained ?? ''}
                  onChange={(e) =>
                    updateField(
                      'minClubTrained',
                      parseNullableInt(e.target.value)
                    )
                  }
                  placeholder={t('europeanRules.placeholderDefault', { value: 4 })}
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={currentDraft.reduceMaxWhenLocalShort}
                onChange={(e) =>
                  updateField('reduceMaxWhenLocalShort', e.target.checked)
                }
                className="mt-1 w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-secondary)] cursor-pointer shrink-0"
              />
              <div>
                <span className="text-xs sm:text-sm font-semibold text-[var(--app-text)] block">
                  {t('europeanRules.reduceMaxLabel')}
                </span>
                <span className="text-xs text-[var(--app-text-muted)]">
                  {t('europeanRules.reduceMaxDescription')}
                </span>
              </div>
            </label>
          </div>

          {/* List B & Knockout Window Rules */}
          <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3.5">
            <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
              {t('europeanRules.listBSectionTitle')}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.listBMaxAge')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="14"
                  max="30"
                  value={currentDraft.listBMaxAge}
                  onChange={(e) =>
                    updateField(
                      'listBMaxAge',
                      parseIntOrZero(e.target.value, 21)
                    )
                  }
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
                <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                  {t('europeanRules.hintListBMaxAge')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.listBMinSeasons')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="10"
                  value={currentDraft.listBMinClubSeasons}
                  onChange={(e) =>
                    updateField(
                      'listBMinClubSeasons',
                      parseIntOrZero(e.target.value, 2)
                    )
                  }
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
                <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                  {t('europeanRules.hintListBMinSeasons')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('europeanRules.maxKnockout')}
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="25"
                  value={currentDraft.maxKnockoutAdditions}
                  onChange={(e) =>
                    updateField(
                      'maxKnockoutAdditions',
                      parseIntOrZero(e.target.value, 3)
                    )
                  }
                  className={`${APP_INPUT_CLS} bg-[var(--app-surface)] tabular-nums`}
                />
                <span className="text-xs text-[var(--app-text-muted)] mt-1 block">
                  {t('europeanRules.hintMaxKnockout')}
                </span>
              </div>
            </div>
          </div>
        </form>
    </ResponsiveModal>
  );
};
