import React, { useState, useEffect, useMemo } from 'react';
import {
  AffiliateApprovalConditionEffectType,
  AffiliateApprovalConditionItem,
  AffiliateApprovalProbabilityTables,
  AffiliateCatalogClauseItem,
  AffiliateClubsSettings,
  AffiliateLevelConfig,
  AffiliatePartnershipTypeItem,
  AffiliateProbabilityBandRow,
  AffiliateRelationshipEventItem,
  AffiliateUncertaintyLevel,
  DEFAULT_AFFILIATE_CLUBS_SETTINGS,
  DEFAULT_AFFILIATE_PROBABILITY_TABLES,
  DEFAULT_AFFILIATE_REASON_BANK,
} from '../types';
import { UNCERTAINTY_LEVEL_META } from '../utils/affiliateClubs';
import { useT } from '../context/LanguageContext';
import {
  APP_CARD_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AppAlert,
  AppButton,
  ColumnDef,
  ColumnVisibilityControl,
  useColumnVisibility,
} from './ui/DesignSystem';
import {
  AlertCircle,
  Check,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

interface AffiliateSettingsPanelProps {
  settings: AffiliateClubsSettings;
  onSaveSettings: (nextSettings: AffiliateClubsSettings) => Promise<void>;
  onClose: () => void;
}

const CONDITION_EFFECT_LABEL_KEYS: Record<
  AffiliateApprovalConditionEffectType,
  string
> = {
  PROBATION_ONE_SEASON: 'affiliate.conditionEffect.probation',
  LOAN_QUOTA_MINUS_1: 'affiliate.conditionEffect.loanMinus',
  ANNUAL_FEE_PLUS_20_PCT: 'affiliate.conditionEffect.feePlus',
  MIN_RELATIONSHIP_PLUS_10: 'affiliate.conditionEffect.minRelPlus',
  SEASON_REPORT_REQUIRED: 'affiliate.conditionEffect.seasonReport',
  MAX_ONE_YOUTH_LOAN: 'affiliate.conditionEffect.maxYouthLoan',
  CUSTOM: 'affiliate.conditionEffect.custom',
};

const REASON_GROUP_META: {
  key: 'positive' | 'neutral' | 'negative';
  labelKey: string;
  accentClass: string;
  placeholderKey: string;
}[] = [
  {
    key: 'positive',
    labelKey: 'affiliate.settings.reasonPositive',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    placeholderKey: 'affiliate.settings.reasonPositivePlaceholder',
  },
  {
    key: 'neutral',
    labelKey: 'affiliate.settings.reasonNeutral',
    accentClass: 'text-amber-700 dark:text-amber-300',
    placeholderKey: 'affiliate.settings.reasonNeutralPlaceholder',
  },
  {
    key: 'negative',
    labelKey: 'affiliate.settings.reasonNegative',
    accentClass: 'text-rose-700 dark:text-rose-300',
    placeholderKey: 'affiliate.settings.reasonNegativePlaceholder',
  },
];

export const AffiliateSettingsPanel: React.FC<AffiliateSettingsPanelProps> = ({
  settings,
  onSaveSettings,
  onClose,
}) => {
  const t = useT();
  const [draft, setDraft] = useState<AffiliateClubsSettings>(() =>
    JSON.parse(JSON.stringify(settings))
  );
  const [editingProbLevel, setEditingProbLevel] = useState<AffiliateUncertaintyLevel>(
    settings.uncertaintyLevel || 'HIGH'
  );
  const [newPTypeName, setNewPTypeName] = useState('');
  const [newRightName, setNewRightName] = useState('');
  const [newOblName, setNewOblName] = useState('');
  const [newEventName, setNewEventName] = useState('');
  const [newEventPoints, setNewEventPoints] = useState('2');
  const [newCondName, setNewCondName] = useState('');
  const [newCondEffect, setNewCondEffect] =
    useState<AffiliateApprovalConditionEffectType>('CUSTOM');
  const [newReasons, setNewReasons] = useState<
    Record<'positive' | 'neutral' | 'negative', string>
  >({
    positive: '',
    neutral: '',
    negative: '',
  });
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const probTableColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'band', label: t('affiliate.settings.bandColumn'), locked: true },
      { id: 'approved', label: t('affiliate.settings.approvedPct') },
      { id: 'approvedWithConditions', label: t('affiliate.settings.conditionsPct') },
      { id: 'deferred', label: t('affiliate.settings.deferredPct') },
      { id: 'rejected', label: t('affiliate.settings.rejectedPct') },
      { id: 'total', label: t('affiliate.settings.total'), locked: true },
    ],
    [t]
  );

  const levelTableColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'level', label: t('affiliate.settings.level'), locked: true },
      { id: 'discount', label: t('affiliate.settings.discount') },
      { id: 'quota', label: t('affiliate.settings.quota') },
      { id: 'scouting', label: t('affiliate.settings.scouting') },
    ],
    [t]
  );

  const probCols = useColumnVisibility('aff_settings_prob', probTableColumns);
  const levelCols = useColumnVisibility('aff_settings_level', levelTableColumns);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(settings)));
    setEditingProbLevel(settings.uncertaintyLevel || 'HIGH');
    setSettingsError(null);
  }, [settings]);

  const weightsTotal =
    (draft.approvalWeights?.ownerTrust || 0) +
    (draft.approvalWeights?.ownerTrackRecord || 0) +
    (draft.approvalWeights?.clubRelationship || 0) +
    (draft.approvalWeights?.annualFee || 0) +
    (draft.approvalWeights?.activeAffiliates || 0);

  const updateLevelField = (
    level: number,
    field: keyof Omit<AffiliateLevelConfig, 'level'>,
    val: number
  ) => {
    setDraft((prev) => ({
      ...prev,
      levelConfigs: prev.levelConfigs.map((lc) =>
        lc.level === level ? { ...lc, [field]: Math.max(0, val) } : lc
      ),
    }));
  };

  const probTables: AffiliateApprovalProbabilityTables =
    draft.approvalProbabilityTables || DEFAULT_AFFILIATE_PROBABILITY_TABLES;
  const reasonBank = draft.approvalReasonBank || DEFAULT_AFFILIATE_REASON_BANK;

  const updateProbCell = (
    level: AffiliateUncertaintyLevel,
    band: 'high' | 'mid' | 'low',
    field: keyof AffiliateProbabilityBandRow,
    val: number
  ) => {
    const safeVal = Math.max(0, Math.min(100, Math.round(val || 0)));
    setDraft((p) => {
      const currentTables =
        p.approvalProbabilityTables || DEFAULT_AFFILIATE_PROBABILITY_TABLES;
      return {
        ...p,
        approvalProbabilityTables: {
          ...currentTables,
          [level]: {
            ...currentTables[level],
            [band]: {
              ...currentTables[level][band],
              [field]: safeVal,
            },
          },
        },
      };
    });
  };

  const handleSave = async () => {
    setSettingsError(null);
    if (weightsTotal !== 100) {
      setSettingsError(
        t('affiliate.settings.errorWeights', { value: weightsTotal })
      );
      return;
    }
    if (draft.approvalLotteryMinScore > draft.approvalDirectMinScore) {
      setSettingsError(t('affiliate.settings.errorBands'));
      return;
    }
    if (draft.approvalFeeHeavyThreshold < draft.approvalFeeLightThreshold) {
      setSettingsError(t('affiliate.settings.errorFee'));
      return;
    }
    if (draft.reapplyCooldownMaxMonths < draft.reapplyCooldownMinMonths) {
      setSettingsError(t('affiliate.settings.errorCooldown'));
      return;
    }

    for (const lvl of ['LOW', 'MEDIUM', 'HIGH'] as AffiliateUncertaintyLevel[]) {
      const table = probTables[lvl];
      const checks: { bandKey: string; row: AffiliateProbabilityBandRow }[] = [
        { bandKey: 'affiliate.settings.bandScoreHigh', row: table.high },
        { bandKey: 'affiliate.settings.bandScoreMid', row: table.mid },
        { bandKey: 'affiliate.settings.bandScoreLow', row: table.low },
      ];
      for (const c of checks) {
        const sum =
          c.row.approved +
          c.row.approvedWithConditions +
          c.row.deferred +
          c.row.rejected;
        if (sum !== 100) {
          setSettingsError(
            t('affiliate.settings.errorRowSum', {
              level: t(UNCERTAINTY_LEVEL_META[lvl].labelKey),
              band: t(c.bandKey),
              sum,
            })
          );
          return;
        }
      }
    }

    setSaving(true);
    try {
      await onSaveSettings({
        ...draft,
        reapplyCooldownMonths: draft.reapplyCooldownMinMonths,
      });
      onClose();
    } catch (err: unknown) {
      setSettingsError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(JSON.parse(JSON.stringify(DEFAULT_AFFILIATE_CLUBS_SETTINGS)));
    setSettingsError(null);
  };

  return (
    <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-[var(--club-accent-text)]" />
          <h3 className="text-sm sm:text-base font-bold text-[var(--app-text)]">
            {t('affiliate.settings.title')}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetDefaults}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('affiliate.settings.reset')}</span>
          </AppButton>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('affiliate.settings.close')}
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 1. Kapasitas, Ambang Kepercayaan & Hubungan */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
          {t('affiliate.settings.capacityHeader')}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.maxSlots')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={draft.maxSlots}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxSlots: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.minTrust')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.minOwnerTrustToPropose}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minOwnerTrustToPropose: Math.max(0, Math.round(Number(e.target.value) || 0)),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.minRelActive')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={draft.minRelationshipForActive}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minRelationshipForActive: Math.round(Number(e.target.value) || 0),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.defaultRel')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={draft.defaultRelationship}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  defaultRelationship: Math.round(Number(e.target.value) || 0),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.relMin')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={draft.relationshipMin}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  relationshipMin: Math.round(Number(e.target.value) || 0),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.relMax')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={draft.relationshipMax}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  relationshipMax: Math.round(Number(e.target.value) || 100),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.upgradeThreshold')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={draft.upgradeSuggestionThreshold}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  upgradeSuggestionThreshold: Math.round(Number(e.target.value) || 75),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.downgradeThreshold')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={draft.downgradeSuggestionThreshold}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  downgradeSuggestionThreshold: Math.round(Number(e.target.value) || 35),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>
      </div>

      {/* 1B. Sistem Persetujuan Owner Otomatis */}
      <div className={`${APP_CARD_CLS} p-4 bg-[var(--app-surface-2)]/60 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[var(--club-accent-text)] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
                {t('affiliate.settings.autoApprovalHeader')}
              </h4>
              <p className="text-xs text-[var(--app-text-muted)] break-words">
                {t('affiliate.settings.autoApprovalDesc')}
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(draft.allowManualApproval)}
              onChange={(e) =>
                setDraft((p) => ({ ...p, allowManualApproval: e.target.checked }))
              }
              className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
            />
            <span className="text-xs font-semibold text-[var(--app-text)]">
              {t('affiliate.settings.allowManual')}
            </span>
          </label>
        </div>

        {/* Tingkat Ketidakpastian */}
        <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2">
          <span className="text-xs font-bold text-[var(--app-text)] block">
            {t('affiliate.settings.uncertaintyHeader')}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(['LOW', 'MEDIUM', 'HIGH'] as AffiliateUncertaintyLevel[]).map((lvl) => {
              const meta = UNCERTAINTY_LEVEL_META[lvl];
              const isSelected = (draft.uncertaintyLevel || 'HIGH') === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setDraft((p) => ({ ...p, uncertaintyLevel: lvl }));
                    setEditingProbLevel(lvl);
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--app-text)]'
                      : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[var(--app-text)]">
                      {t(meta.labelKey)}
                    </span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] tabular-nums">
                      {t('affiliate.settings.moodBadge', { value: meta.moodRange })}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] mt-1 leading-snug break-words">
                    {t(meta.descriptionKey)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bobot 5 Faktor */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--app-text)]">
              {t('affiliate.settings.weightsHeader')}
            </span>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${
                weightsTotal === 100
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              {t('affiliate.settings.weightsTotal', { value: weightsTotal })}{' '}
              {weightsTotal !== 100 ? t('affiliate.settings.weightsMust') : ''}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                {t('affiliate.settings.weightTrust')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={draft.approvalWeights.ownerTrust}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    approvalWeights: {
                      ...p.approvalWeights,
                      ownerTrust: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                {t('affiliate.settings.weightTrack')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={draft.approvalWeights.ownerTrackRecord}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    approvalWeights: {
                      ...p.approvalWeights,
                      ownerTrackRecord: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                {t('affiliate.settings.weightRel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={draft.approvalWeights.clubRelationship}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    approvalWeights: {
                      ...p.approvalWeights,
                      clubRelationship: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                {t('affiliate.settings.weightFee')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={draft.approvalWeights.annualFee}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    approvalWeights: {
                      ...p.approvalWeights,
                      annualFee: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                {t('affiliate.settings.weightActive')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={draft.approvalWeights.activeAffiliates}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    approvalWeights: {
                      ...p.approvalWeights,
                      activeAffiliates: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        </div>

        {/* Batas Biaya, Pita Skor, & Jeda Ajukan Ulang */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.feeLight')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.approvalFeeLightThreshold}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  approvalFeeLightThreshold: Math.max(0, Math.round(Number(e.target.value) || 0)),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.feeHeavy')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.approvalFeeHeavyThreshold}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  approvalFeeHeavyThreshold: Math.max(0, Math.round(Number(e.target.value) || 0)),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.highMin')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={draft.approvalDirectMinScore}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  approvalDirectMinScore: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.midMin')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={draft.approvalLotteryMinScore}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  approvalLotteryMinScore: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
            <span className="text-[11px] text-[var(--app-text-muted)] block mt-0.5 tabular-nums">
              {t('affiliate.settings.bandHint', {
                mid: draft.approvalLotteryMinScore,
                midMax: Math.max(
                  draft.approvalLotteryMinScore,
                  draft.approvalDirectMinScore - 1
                ),
              })}
            </span>
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.cooldown')}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.reapplyCooldownMinMonths}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    reapplyCooldownMinMonths: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  }))
                }
                placeholder={t('affiliate.settings.cooldownMinPlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.reapplyCooldownMaxMonths}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    reapplyCooldownMaxMonths: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  }))
                }
                placeholder={t('affiliate.settings.cooldownMaxPlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              {t('affiliate.settings.trustGain')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={draft.reapplyTrustGainRequired}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  reapplyTrustGainRequired: Math.max(0, Math.round(Number(e.target.value) || 0)),
                }))
              }
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>

        {/* Tabel Peluang Undian per Pita Skor Akhir */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="text-xs font-bold text-[var(--club-accent-text)]">
                {t('affiliate.settings.probTableHeader')}
              </h5>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                {t('affiliate.settings.probTableDesc', {
                  level: t(
                    UNCERTAINTY_LEVEL_META[draft.uncertaintyLevel || 'HIGH'].labelKey
                  ),
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ColumnVisibilityControl
                columns={probTableColumns}
                isVisible={probCols.isVisible}
                onToggle={probCols.toggleColumn}
                onReset={probCols.resetColumns}
                hiddenCount={probCols.hiddenCount}
              />
              <div className="inline-flex rounded-xl bg-[var(--app-surface)] p-0.5 border border-[var(--app-border)]">
                {(['LOW', 'MEDIUM', 'HIGH'] as AffiliateUncertaintyLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setEditingProbLevel(lvl)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      editingProbLevel === lvl
                        ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {t(UNCERTAINTY_LEVEL_META[lvl].labelKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(() => {
            const probBands = [
              {
                band: 'high' as const,
                label: t('affiliate.settings.bandHigh', {
                  value: draft.approvalDirectMinScore,
                }),
              },
              {
                band: 'mid' as const,
                label: t('affiliate.settings.bandMid', {
                  min: draft.approvalLotteryMinScore,
                  max: Math.max(
                    draft.approvalLotteryMinScore,
                    draft.approvalDirectMinScore - 1
                  ),
                }),
              },
              {
                band: 'low' as const,
                label: t('affiliate.settings.bandLow', {
                  value: draft.approvalLotteryMinScore,
                }),
              },
            ];
            return (
              <>
                {/* Mobile Cards (<768px) */}
                <div className="md:hidden space-y-2.5">
                  {probBands.map(({ band, label }) => {
                    const row = probTables[editingProbLevel][band];
                    const rowSum =
                      row.approved +
                      row.approvedWithConditions +
                      row.deferred +
                      row.rejected;
                    return (
                      <div
                        key={band}
                        className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--app-text)]">{label}</span>
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              rowSum === 100
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {t('affiliate.settings.totalValue', { value: rowSum })}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              { field: 'approved', title: t('affiliate.settings.approvedPct') },
                              {
                                field: 'approvedWithConditions',
                                title: t('affiliate.settings.conditionsPct'),
                              },
                              { field: 'deferred', title: t('affiliate.settings.deferredPct') },
                              { field: 'rejected', title: t('affiliate.settings.rejectedPct') },
                            ] as { field: keyof AffiliateProbabilityBandRow; title: string }[]
                          ).map(({ field, title }) => (
                            <div key={field}>
                              <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                                {title}
                              </label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={100}
                                value={row[field]}
                                onChange={(e) =>
                                  updateProbCell(
                                    editingProbLevel,
                                    band,
                                    field,
                                    Number(e.target.value) || 0
                                  )
                                }
                                className={`${APP_INPUT_CLS} text-center tabular-nums`}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>=768px) */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] text-[11px] border-b border-[var(--app-border)]">
                      <tr>
                        <th className="py-2.5 px-3">{t('affiliate.settings.bandColumn')}</th>
                        {probCols.isVisible('approved') && (
                          <th className="py-2.5 px-2">{t('affiliate.settings.approvedPct')}</th>
                        )}
                        {probCols.isVisible('approvedWithConditions') && (
                          <th className="py-2.5 px-2">{t('affiliate.settings.conditionsPct')}</th>
                        )}
                        {probCols.isVisible('deferred') && (
                          <th className="py-2.5 px-2">{t('affiliate.settings.deferredPct')}</th>
                        )}
                        {probCols.isVisible('rejected') && (
                          <th className="py-2.5 px-2">{t('affiliate.settings.rejectedPct')}</th>
                        )}
                        <th className="py-2.5 px-3 text-right">
                          {t('affiliate.settings.total')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)]">
                      {probBands.map(({ band, label }) => {
                        const row = probTables[editingProbLevel][band];
                        const rowSum =
                          row.approved +
                          row.approvedWithConditions +
                          row.deferred +
                          row.rejected;
                        return (
                          <tr key={band}>
                            <td className="py-2.5 px-3 font-semibold text-[var(--app-text)] whitespace-nowrap">
                              {label}
                            </td>
                            {(
                              [
                                'approved',
                                'approvedWithConditions',
                                'deferred',
                                'rejected',
                              ] as (keyof AffiliateProbabilityBandRow)[]
                            ).map((field) =>
                              probCols.isVisible(field) ? (
                                <td key={field} className="py-2 px-2">
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    max={100}
                                    value={row[field]}
                                    onChange={(e) =>
                                      updateProbCell(
                                        editingProbLevel,
                                        band,
                                        field,
                                        Number(e.target.value) || 0
                                      )
                                    }
                                    className="w-16 min-h-[36px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-xs text-[var(--app-text)] text-center tabular-nums"
                                  />
                                </td>
                              ) : null
                            )}
                            <td className="py-2.5 px-3 text-right">
                              <span
                                className={`text-xs font-bold tabular-nums ${
                                  rowSum === 100
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {rowSum}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </div>

        {/* Katalog Syarat Persetujuan */}
        <div className="space-y-2 pt-1 border-t border-[var(--app-border)]">
          <h5 className="text-xs font-bold text-amber-700 dark:text-amber-300">
            {t('affiliate.settings.conditionsCatalog')}
          </h5>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {draft.approvalConditionsCatalog.map((cond: AffiliateApprovalConditionItem) => (
              <div
                key={cond.id}
                className="flex flex-col sm:flex-row sm:items-center gap-1.5"
              >
                <input
                  type="text"
                  value={cond.name}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      approvalConditionsCatalog: p.approvalConditionsCatalog.map((x) =>
                        x.id === cond.id ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <div className="flex items-center gap-1.5">
                  <select
                    value={cond.effectType}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        approvalConditionsCatalog: p.approvalConditionsCatalog.map((x) =>
                          x.id === cond.id
                            ? {
                                ...x,
                                effectType: e.target.value as AffiliateApprovalConditionEffectType,
                              }
                            : x
                        ),
                      }))
                    }
                    className={`${APP_SELECT_CLS} flex-1 sm:flex-initial text-xs`}
                  >
                    {(
                      Object.keys(
                        CONDITION_EFFECT_LABEL_KEYS
                      ) as AffiliateApprovalConditionEffectType[]
                    ).map((eff) => (
                      <option key={eff} value={eff}>
                        {t(CONDITION_EFFECT_LABEL_KEYS[eff])}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        approvalConditionsCatalog: p.approvalConditionsCatalog.filter(
                          (x) => x.id !== cond.id
                        ),
                      }))
                    }
                    aria-label={t('affiliate.settings.removeCondition')}
                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newCondName}
              onChange={(e) => setNewCondName(e.target.value)}
              placeholder={t('affiliate.settings.conditionPlaceholder')}
              className={`${APP_INPUT_CLS} flex-1`}
            />
            <div className="flex items-center gap-1.5">
              <select
                value={newCondEffect}
                onChange={(e) =>
                  setNewCondEffect(e.target.value as AffiliateApprovalConditionEffectType)
                }
                className={`${APP_SELECT_CLS} flex-1 sm:flex-initial text-xs`}
              >
                {(
                  Object.keys(
                    CONDITION_EFFECT_LABEL_KEYS
                  ) as AffiliateApprovalConditionEffectType[]
                ).map((eff) => (
                  <option key={eff} value={eff}>
                    {t(CONDITION_EFFECT_LABEL_KEYS[eff])}
                  </option>
                ))}
              </select>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!newCondName.trim()) return;
                  setDraft((p) => ({
                    ...p,
                    approvalConditionsCatalog: [
                      ...p.approvalConditionsCatalog,
                      {
                        id: `cond_${Date.now()}`,
                        name: newCondName.trim(),
                        effectType: newCondEffect,
                      },
                    ],
                  }));
                  setNewCondName('');
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('affiliate.settings.add')}</span>
              </AppButton>
            </div>
          </div>
        </div>

        {/* Bank Kalimat Alasan Owner */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
          <h5 className="text-xs font-bold text-[var(--app-text)]">
            {t('affiliate.settings.reasonBank')}
          </h5>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {REASON_GROUP_META.map((grp) => {
              const list = reasonBank[grp.key] || [];
              return (
                <div
                  key={grp.key}
                  className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2"
                >
                  <span className={`text-xs font-bold block ${grp.accentClass}`}>
                    {t(grp.labelKey)}
                  </span>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {list.map((txt, idx) => (
                      <div key={`${grp.key}_${idx}`} className="flex items-center gap-1">
                        <input
                          type="text"
                          value={txt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraft((p) => {
                              const bank =
                                p.approvalReasonBank || DEFAULT_AFFILIATE_REASON_BANK;
                              return {
                                ...p,
                                approvalReasonBank: {
                                  ...bank,
                                  [grp.key]: bank[grp.key].map((item, i) =>
                                    i === idx ? val : item
                                  ),
                                },
                              };
                            });
                          }}
                          className="flex-1 min-w-0 min-h-[36px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => {
                              const bank =
                                p.approvalReasonBank || DEFAULT_AFFILIATE_REASON_BANK;
                              return {
                                ...p,
                                approvalReasonBank: {
                                  ...bank,
                                  [grp.key]: bank[grp.key].filter((_, i) => i !== idx),
                                },
                              };
                            })
                          }
                          aria-label={t('affiliate.settings.removeReason')}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 pt-1">
                    <input
                      type="text"
                      value={newReasons[grp.key]}
                      onChange={(e) =>
                        setNewReasons((prev) => ({
                          ...prev,
                          [grp.key]: e.target.value,
                        }))
                      }
                      placeholder={t(grp.placeholderKey)}
                      className="flex-1 min-w-0 min-h-[38px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
                    />
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const clean = newReasons[grp.key].trim();
                        if (!clean) return;
                        setDraft((p) => {
                          const bank =
                            p.approvalReasonBank || DEFAULT_AFFILIATE_REASON_BANK;
                          return {
                            ...p,
                            approvalReasonBank: {
                              ...bank,
                              [grp.key]: [...bank[grp.key], clean],
                            },
                          };
                        });
                        setNewReasons((prev) => ({ ...prev, [grp.key]: '' }));
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </AppButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Tabel Level Kemitraan (1-5) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
            {t('affiliate.settings.levelTable')}
          </h4>
          <ColumnVisibilityControl
            columns={levelTableColumns}
            isVisible={levelCols.isVisible}
            onToggle={levelCols.toggleColumn}
            onReset={levelCols.resetColumns}
            hiddenCount={levelCols.hiddenCount}
          />
        </div>

        {/* Mobile Cards (<768px) */}
        <div className="md:hidden space-y-2.5">
          {draft.levelConfigs.map((lc) => (
            <div
              key={lc.level}
              className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5"
            >
              <div className="text-xs font-bold text-[var(--app-text)]">
                {t('affiliate.settings.levelValue', { level: lc.level })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                    {t('affiliate.settings.discount')}
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={lc.discountPercent}
                    onChange={(e) =>
                      updateLevelField(lc.level, 'discountPercent', Number(e.target.value) || 0)
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                    {t('affiliate.settings.quota')}
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={lc.loanQuotaPerSeason}
                    onChange={(e) =>
                      updateLevelField(
                        lc.level,
                        'loanQuotaPerSeason',
                        Number(e.target.value) || 0
                      )
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                    {t('affiliate.settings.scouting')}
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={lc.scoutingAllowance}
                    onChange={(e) =>
                      updateLevelField(
                        lc.level,
                        'scoutingAllowance',
                        Number(e.target.value) || 0
                      )
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-[var(--app-border)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-b border-[var(--app-border)]">
              <tr>
                <th className="py-2.5 px-3">{t('affiliate.settings.level')}</th>
                {levelCols.isVisible('discount') && (
                  <th className="py-2.5 px-3">{t('affiliate.settings.discount')}</th>
                )}
                {levelCols.isVisible('quota') && (
                  <th className="py-2.5 px-3">{t('affiliate.settings.quotaOut')}</th>
                )}
                {levelCols.isVisible('scouting') && (
                  <th className="py-2.5 px-3">{t('affiliate.settings.scouting')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--app-border)]">
              {draft.levelConfigs.map((lc) => (
                <tr key={lc.level}>
                  <td className="py-2 px-3 font-bold text-[var(--app-text)]">
                    {t('affiliate.settings.levelValue', { level: lc.level })}
                  </td>
                  {levelCols.isVisible('discount') && (
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={lc.discountPercent}
                        onChange={(e) =>
                          updateLevelField(lc.level, 'discountPercent', Number(e.target.value) || 0)
                        }
                        className="w-24 min-h-[36px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)] tabular-nums"
                      />
                    </td>
                  )}
                  {levelCols.isVisible('quota') && (
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={lc.loanQuotaPerSeason}
                        onChange={(e) =>
                          updateLevelField(
                            lc.level,
                            'loanQuotaPerSeason',
                            Number(e.target.value) || 0
                          )
                        }
                        className="w-24 min-h-[36px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)] tabular-nums"
                      />
                    </td>
                  )}
                  {levelCols.isVisible('scouting') && (
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={lc.scoutingAllowance}
                        onChange={(e) =>
                          updateLevelField(
                            lc.level,
                            'scoutingAllowance',
                            Number(e.target.value) || 0
                          )
                        }
                        className="w-24 min-h-[36px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)] tabular-nums"
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Katalog Jenis Kemitraan, Hak, Kewajiban */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Jenis Kemitraan */}
        <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
          <h5 className="text-xs font-bold text-[var(--app-text)]">
            {t('affiliate.settings.partnershipTypes')}
          </h5>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {draft.partnershipTypes.map((pt: AffiliatePartnershipTypeItem) => (
              <div key={pt.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={pt.name}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      partnershipTypes: p.partnershipTypes.map((x) =>
                        x.id === pt.id ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  className="flex-1 min-w-0 min-h-[36px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
                />
                <button
                  type="button"
                  disabled={draft.partnershipTypes.length <= 1}
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      partnershipTypes: p.partnershipTypes.filter((x) => x.id !== pt.id),
                    }))
                  }
                  aria-label={t('affiliate.settings.removeType')}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-500 disabled:opacity-30 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newPTypeName}
              onChange={(e) => setNewPTypeName(e.target.value)}
              placeholder={t('affiliate.settings.addType')}
              className="flex-1 min-w-0 min-h-[38px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
            />
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!newPTypeName.trim()) return;
                setDraft((p) => ({
                  ...p,
                  partnershipTypes: [
                    ...p.partnershipTypes,
                    { id: `ptype_${Date.now()}`, name: newPTypeName.trim() },
                  ],
                }));
                setNewPTypeName('');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </AppButton>
          </div>
        </div>

        {/* Katalog Hak */}
        <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
          <h5 className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {t('affiliate.settings.rightsCatalog')}
          </h5>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {draft.rightsCatalog.map((r: AffiliateCatalogClauseItem) => (
              <div key={r.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={r.name}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      rightsCatalog: p.rightsCatalog.map((x) =>
                        x.id === r.id ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  className="flex-1 min-w-0 min-h-[36px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      rightsCatalog: p.rightsCatalog.filter((x) => x.id !== r.id),
                    }))
                  }
                  aria-label={t('affiliate.settings.removeRight')}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newRightName}
              onChange={(e) => setNewRightName(e.target.value)}
              placeholder={t('affiliate.settings.addRight')}
              className="flex-1 min-w-0 min-h-[38px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
            />
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!newRightName.trim()) return;
                setDraft((p) => ({
                  ...p,
                  rightsCatalog: [
                    ...p.rightsCatalog,
                    { id: `right_${Date.now()}`, name: newRightName.trim() },
                  ],
                }));
                setNewRightName('');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </AppButton>
          </div>
        </div>

        {/* Katalog Kewajiban */}
        <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
          <h5 className="text-xs font-bold text-amber-700 dark:text-amber-300">
            {t('affiliate.settings.obligationsCatalog')}
          </h5>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {draft.obligationsCatalog.map((o: AffiliateCatalogClauseItem) => (
              <div key={o.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={o.name}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      obligationsCatalog: p.obligationsCatalog.map((x) =>
                        x.id === o.id ? { ...x, name: e.target.value } : x
                      ),
                    }))
                  }
                  className="flex-1 min-w-0 min-h-[36px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      obligationsCatalog: p.obligationsCatalog.filter((x) => x.id !== o.id),
                    }))
                  }
                  aria-label={t('affiliate.settings.removeObligation')}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newOblName}
              onChange={(e) => setNewOblName(e.target.value)}
              placeholder={t('affiliate.settings.addObligation')}
              className="flex-1 min-w-0 min-h-[38px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)]"
            />
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!newOblName.trim()) return;
                setDraft((p) => ({
                  ...p,
                  obligationsCatalog: [
                    ...p.obligationsCatalog,
                    { id: `obl_${Date.now()}`, name: newOblName.trim() },
                  ],
                }));
                setNewOblName('');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </AppButton>
          </div>
        </div>
      </div>

      {/* 4. Relationship Event List */}
      <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
          {t('affiliate.settings.eventsCatalog')}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {draft.relationshipEvents.map((ev: AffiliateRelationshipEventItem) => (
            <div
              key={ev.id}
              className="flex items-center gap-1.5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl p-1.5"
            >
              <input
                type="text"
                value={ev.name}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    relationshipEvents: p.relationshipEvents.map((x) =>
                      x.id === ev.id ? { ...x, name: e.target.value } : x
                    ),
                  }))
                }
                className="flex-1 min-w-0 min-h-[34px] bg-transparent px-1.5 text-xs text-[var(--app-text)] focus:outline-none"
              />
              <input
                type="number"
                inputMode="numeric"
                value={ev.points}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    relationshipEvents: p.relationshipEvents.map((x) =>
                      x.id === ev.id
                        ? { ...x, points: Math.round(Number(e.target.value) || 0) }
                        : x
                    ),
                  }))
                }
                className="w-14 min-h-[34px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-1.5 py-0.5 text-xs text-center text-[var(--app-text)] tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    relationshipEvents: p.relationshipEvents.filter((x) => x.id !== ev.id),
                  }))
                }
                aria-label={t('affiliate.settings.removeEvent')}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
          <input
            type="text"
            value={newEventName}
            onChange={(e) => setNewEventName(e.target.value)}
            placeholder={t('affiliate.settings.newEventPlaceholder')}
            className={`${APP_INPUT_CLS} flex-1`}
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              value={newEventPoints}
              onChange={(e) => setNewEventPoints(e.target.value)}
              className="w-24 min-h-[44px] sm:min-h-[40px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--app-text)] text-center tabular-nums"
              placeholder={t('affiliate.settings.pointsPlaceholder')}
            />
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!newEventName.trim()) return;
                setDraft((p) => ({
                  ...p,
                  relationshipEvents: [
                    ...p.relationshipEvents,
                    {
                      id: `rel_ev_${Date.now()}`,
                      name: newEventName.trim(),
                      points: Math.round(Number(newEventPoints) || 0),
                    },
                  ],
                }));
                setNewEventName('');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('affiliate.settings.addEvent')}</span>
            </AppButton>
          </div>
        </div>
      </div>

      {/* 5. Batas Tawaran Acak & Rumus Save Lain */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
            {t('affiliate.settings.offerBounds')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.durationMin')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.randomOfferBounds.minDurationSeasons}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      minDurationSeasons: Math.max(1, Number(e.target.value) || 1),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.durationMax')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.randomOfferBounds.maxDurationSeasons}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      maxDurationSeasons: Math.max(1, Number(e.target.value) || 1),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.feeMin')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.randomOfferBounds.minAnnualFee}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      minAnnualFee: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.feeMax')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.randomOfferBounds.maxAnnualFee}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      maxAnnualFee: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.levelMin')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={5}
                value={draft.randomOfferBounds.minLevel}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      minLevel: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.levelMax')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={5}
                value={draft.randomOfferBounds.maxLevel}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      maxLevel: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.rightsMin')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.randomOfferBounds.minRightsCount}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      minRightsCount: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.rightsMax')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.randomOfferBounds.maxRightsCount}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      maxRightsCount: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.obligationsMin')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.randomOfferBounds.minObligationsCount}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      minObligationsCount: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.obligationsMax')}</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={draft.randomOfferBounds.maxObligationsCount}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    randomOfferBounds: {
                      ...p.randomOfferBounds,
                      maxObligationsCount: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
            {t('affiliate.settings.legacyFormula')}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.baseValue')}</label>
              <input
                type="number"
                inputMode="numeric"
                value={draft.legacyFormula.baseRelationship}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    legacyFormula: {
                      ...p.legacyFormula,
                      baseRelationship: Math.round(Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.perSeason')}</label>
              <input
                type="number"
                inputMode="numeric"
                value={draft.legacyFormula.pointsPerSeason}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    legacyFormula: {
                      ...p.legacyFormula,
                      pointsPerSeason: Math.round(Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.perTrophy')}</label>
              <input
                type="number"
                inputMode="numeric"
                value={draft.legacyFormula.pointsPerTrophy}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    legacyFormula: {
                      ...p.legacyFormula,
                      pointsPerTrophy: Math.round(Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.impressionGood')}</label>
              <input
                type="number"
                inputMode="numeric"
                value={draft.legacyFormula.impressionGoodBonus}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    legacyFormula: {
                      ...p.legacyFormula,
                      impressionGoodBonus: Math.round(Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.impressionNeutral')}</label>
              <input
                type="number"
                inputMode="numeric"
                value={draft.legacyFormula.impressionNeutralBonus}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    legacyFormula: {
                      ...p.legacyFormula,
                      impressionNeutralBonus: Math.round(Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">{t('affiliate.settings.impressionBad')}</label>
              <input
                type="number"
                inputMode="numeric"
                value={draft.legacyFormula.impressionBadPenalty}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    legacyFormula: {
                      ...p.legacyFormula,
                      impressionBadPenalty: Math.round(Number(e.target.value) || 0),
                    },
                  }))
                }
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Settings Validation Error */}
      {settingsError && (
        <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
          <span className="break-words">{settingsError}</span>
        </AppAlert>
      )}

      {/* Save Settings Bar */}
      <div className="pt-3 border-t border-[var(--app-border)] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
        <AppButton
          type="button"
          variant="outline"
          onClick={onClose}
          className="w-full sm:w-auto"
        >
          {t('common.close')}
        </AppButton>
        <AppButton
          type="button"
          variant="primary"
          disabled={saving}
          onClick={handleSave}
          className="w-full sm:w-auto"
        >
          <Check className="w-4 h-4" />
          <span>
            {saving ? t('common.saving') : t('affiliate.settings.save')}
          </span>
        </AppButton>
      </div>
    </div>
  );
};
