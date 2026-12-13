import React, { useState, useEffect } from 'react';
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

const CONDITION_EFFECT_LABELS: Record<
  AffiliateApprovalConditionEffectType,
  string
> = {
  PROBATION_ONE_SEASON: 'Masa percobaan 1 musim',
  LOAN_QUOTA_MINUS_1: 'Kuota pinjaman -1',
  ANNUAL_FEE_PLUS_20_PCT: 'Biaya tahunan +20%',
  MIN_RELATIONSHIP_PLUS_10: 'Hubungan min. +10',
  SEASON_REPORT_REQUIRED: 'Wajib laporan prestasi tiap musim',
  MAX_ONE_YOUTH_LOAN: 'Maks. 1 pinjaman pemain muda/musim',
  CUSTOM: 'Catatan syarat saja',
};

const PROB_TABLE_COLUMNS: ColumnDef[] = [
  { id: 'band', label: 'Pita Skor Akhir', locked: true },
  { id: 'approved', label: 'Disetujui (%)' },
  { id: 'approvedWithConditions', label: 'Dengan Syarat (%)' },
  { id: 'deferred', label: 'Ditunda (%)' },
  { id: 'rejected', label: 'Ditolak (%)' },
  { id: 'total', label: 'Total', locked: true },
];

const LEVEL_TABLE_COLUMNS: ColumnDef[] = [
  { id: 'level', label: 'Level', locked: true },
  { id: 'discount', label: 'Diskon Pembelian (%)' },
  { id: 'quota', label: 'Kuota Pinjaman / Musim' },
  { id: 'scouting', label: 'Jatah Scouting' },
];

const REASON_GROUP_META: {
  key: 'positive' | 'neutral' | 'negative';
  label: string;
  accentClass: string;
  placeholder: string;
}[] = [
  {
    key: 'positive',
    label: 'Alasan Positif (Disetujui)',
    accentClass: 'text-emerald-700 dark:text-emerald-300',
    placeholder: 'Tambah alasan positif...',
  },
  {
    key: 'neutral',
    label: 'Alasan Netral (Ditunda)',
    accentClass: 'text-amber-700 dark:text-amber-300',
    placeholder: 'Tambah alasan netral...',
  },
  {
    key: 'negative',
    label: 'Alasan Negatif (Ditolak)',
    accentClass: 'text-rose-700 dark:text-rose-300',
    placeholder: 'Tambah alasan negatif...',
  },
];

export const AffiliateSettingsPanel: React.FC<AffiliateSettingsPanelProps> = ({
  settings,
  onSaveSettings,
  onClose,
}) => {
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

  const probCols = useColumnVisibility('aff_settings_prob', PROB_TABLE_COLUMNS);
  const levelCols = useColumnVisibility('aff_settings_level', LEVEL_TABLE_COLUMNS);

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
        `Total bobot 5 faktor persetujuan owner harus tepat 100% (saat ini ${weightsTotal}%).`
      );
      return;
    }
    if (draft.approvalLotteryMinScore > draft.approvalDirectMinScore) {
      setSettingsError(
        'Batas skor minimal pita Menengah tidak boleh lebih besar dari batas pita Tinggi.'
      );
      return;
    }
    if (draft.approvalFeeHeavyThreshold < draft.approvalFeeLightThreshold) {
      setSettingsError(
        'Batas biaya tahunan berat tidak boleh lebih kecil dari batas ringan.'
      );
      return;
    }
    if (draft.reapplyCooldownMaxMonths < draft.reapplyCooldownMinMonths) {
      setSettingsError(
        'Jeda maksimal ajukan ulang tidak boleh lebih kecil dari jeda minimal.'
      );
      return;
    }

    for (const lvl of ['LOW', 'MEDIUM', 'HIGH'] as AffiliateUncertaintyLevel[]) {
      const t = probTables[lvl];
      const checks: { bandName: string; row: AffiliateProbabilityBandRow }[] = [
        { bandName: 'Skor Tinggi', row: t.high },
        { bandName: 'Skor Menengah', row: t.mid },
        { bandName: 'Skor Rendah', row: t.low },
      ];
      for (const c of checks) {
        const sum =
          c.row.approved +
          c.row.approvedWithConditions +
          c.row.deferred +
          c.row.rejected;
        if (sum !== 100) {
          setSettingsError(
            `Total peluang pada tingkat ${UNCERTAINTY_LEVEL_META[lvl].label} (${c.bandName}) harus tepat 100% (saat ini ${sum}%).`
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
            Pengaturan Klub Afiliasi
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
            <span>Reset Bawaan</span>
          </AppButton>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 1. Kapasitas, Ambang Kepercayaan & Hubungan */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
          Kapasitas, Kepercayaan Owner &amp; Ambang Hubungan
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              Jumlah slot afiliasi maksimal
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
              Kepercayaan owner minimal (0 = mati)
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
              Hubungan minimal agar aktif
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
              Hubungan awal bawaan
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
              Skala hubungan minimal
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
              Skala hubungan maksimal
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
              Ambang saran naik level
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
              Ambang saran turun level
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
                Sistem Persetujuan Owner Otomatis
              </h4>
              <p className="text-xs text-[var(--app-text-muted)] break-words">
                Atur bobot 5 faktor (total 100%), pita skor, syarat undian, jeda pengajuan ulang, dan sakelar keputusan manual.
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
              Izinkan keputusan manual
            </span>
          </label>
        </div>

        {/* Tingkat Ketidakpastian */}
        <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2">
          <span className="text-xs font-bold text-[var(--app-text)] block">
            Tingkat ketidakpastian (mengatur suasana hati owner &amp; tabel peluang)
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
                    <span className="text-xs font-bold text-[var(--app-text)]">{meta.label}</span>
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] tabular-nums">
                      Hati ±{meta.moodRange}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] mt-1 leading-snug break-words">
                    {meta.description}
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
              Bobot 5 Faktor Skor Dasar (%)
            </span>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${
                weightsTotal === 100
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              Total Bobot: {weightsTotal}% {weightsTotal !== 100 ? '(harus 100%)' : ''}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                Kepercayaan owner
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
                Rekam jejak objektif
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
                Hubungan klub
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
                Biaya tahunan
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
                Jumlah afiliasi aktif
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
              Biaya tahunan ringan (nilai 100) (€)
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
              Biaya tahunan berat (nilai 0) (€)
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
              Batas minimal pita Tinggi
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
              Batas minimal pita Menengah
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
              Menengah: {draft.approvalLotteryMinScore}–{Math.max(draft.approvalLotteryMinScore, draft.approvalDirectMinScore - 1)} · Rendah: &lt; {draft.approvalLotteryMinScore}
            </span>
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              Jeda acak jika ditolak (bulan min – maks)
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
                placeholder="Min"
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
                placeholder="Maks"
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
              Atau kenaikan kepercayaan owner (+poin)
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
                Tabel Peluang Keputusan per Pita Skor Akhir (%)
              </h5>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                Setiap baris harus berjumlah 100%. Tingkat aktif saat ini:{' '}
                <strong className="text-[var(--app-text)]">
                  {UNCERTAINTY_LEVEL_META[draft.uncertaintyLevel || 'HIGH'].label}
                </strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ColumnVisibilityControl
                columns={PROB_TABLE_COLUMNS}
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
                    {UNCERTAINTY_LEVEL_META[lvl].label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {(() => {
            const probBands = [
              {
                band: 'high' as const,
                label: `Tinggi (≥ ${draft.approvalDirectMinScore})`,
              },
              {
                band: 'mid' as const,
                label: `Menengah (${draft.approvalLotteryMinScore}–${Math.max(
                  draft.approvalLotteryMinScore,
                  draft.approvalDirectMinScore - 1
                )})`,
              },
              {
                band: 'low' as const,
                label: `Rendah (< ${draft.approvalLotteryMinScore})`,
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
                            Total: {rowSum}%
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              { field: 'approved', title: 'Disetujui (%)' },
                              { field: 'approvedWithConditions', title: 'Dengan Syarat (%)' },
                              { field: 'deferred', title: 'Ditunda (%)' },
                              { field: 'rejected', title: 'Ditolak (%)' },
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
                        <th className="py-2.5 px-3">Pita Skor Akhir</th>
                        {probCols.isVisible('approved') && (
                          <th className="py-2.5 px-2">Disetujui (%)</th>
                        )}
                        {probCols.isVisible('approvedWithConditions') && (
                          <th className="py-2.5 px-2">Dengan Syarat (%)</th>
                        )}
                        {probCols.isVisible('deferred') && (
                          <th className="py-2.5 px-2">Ditunda (%)</th>
                        )}
                        {probCols.isVisible('rejected') && (
                          <th className="py-2.5 px-2">Ditolak (%)</th>
                        )}
                        <th className="py-2.5 px-3 text-right">Total</th>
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
            Katalog Syarat (Dipilih 1–2 acak saat lolos undian)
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
                        CONDITION_EFFECT_LABELS
                      ) as AffiliateApprovalConditionEffectType[]
                    ).map((eff) => (
                      <option key={eff} value={eff}>
                        {CONDITION_EFFECT_LABELS[eff]}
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
                    aria-label="Hapus syarat"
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
              placeholder="Tambah syarat baru..."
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
                    CONDITION_EFFECT_LABELS
                  ) as AffiliateApprovalConditionEffectType[]
                ).map((eff) => (
                  <option key={eff} value={eff}>
                    {CONDITION_EFFECT_LABELS[eff]}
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
                <span>Tambah</span>
              </AppButton>
            </div>
          </div>
        </div>

        {/* Bank Kalimat Alasan Owner */}
        <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
          <h5 className="text-xs font-bold text-[var(--app-text)]">
            Bank Alasan Owner (Dipilih acak sesuai kelompok hasil)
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
                    {grp.label}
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
                          aria-label="Hapus alasan"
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
                      placeholder={grp.placeholder}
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
            Tabel Level Kemitraan (1–5)
          </h4>
          <ColumnVisibilityControl
            columns={LEVEL_TABLE_COLUMNS}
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
                Level {lc.level}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                    Diskon Pembelian (%)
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
                    Kuota Pinjaman / Musim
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
                    Jatah Scouting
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
                <th className="py-2.5 px-3">Level</th>
                {levelCols.isVisible('discount') && (
                  <th className="py-2.5 px-3">Diskon Pembelian (%)</th>
                )}
                {levelCols.isVisible('quota') && (
                  <th className="py-2.5 px-3">Kuota Pinjaman Keluar / Musim</th>
                )}
                {levelCols.isVisible('scouting') && (
                  <th className="py-2.5 px-3">Jatah Scouting</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--app-border)]">
              {draft.levelConfigs.map((lc) => (
                <tr key={lc.level}>
                  <td className="py-2 px-3 font-bold text-[var(--app-text)]">
                    Level {lc.level}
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
          <h5 className="text-xs font-bold text-[var(--app-text)]">Jenis Kemitraan</h5>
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
                  aria-label="Hapus jenis kemitraan"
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
              placeholder="Tambah jenis..."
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
          <h5 className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Katalog Hak</h5>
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
                  aria-label="Hapus hak"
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
              placeholder="Tambah hak (mis. Laga uji coba)"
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
          <h5 className="text-xs font-bold text-amber-700 dark:text-amber-300">Katalog Kewajiban &amp; Klausul</h5>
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
                  aria-label="Hapus kewajiban"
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
              placeholder="Tambah kewajiban..."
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

      {/* 4. Daftar Peristiwa Hubungan */}
      <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--club-accent-text)]">
          Katalog Peristiwa Hubungan Klub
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
                aria-label="Hapus peristiwa"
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
            placeholder="Nama peristiwa baru..."
            className={`${APP_INPUT_CLS} flex-1`}
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              value={newEventPoints}
              onChange={(e) => setNewEventPoints(e.target.value)}
              className="w-24 min-h-[44px] sm:min-h-[40px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--app-text)] text-center tabular-nums"
              placeholder="Poin"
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
              <span>Tambah Peristiwa</span>
            </AppButton>
          </div>
        </div>
      </div>

      {/* 5. Batas Tawaran Acak & Rumus Save Lain */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
            Batas Wajar Tawaran Acak
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Durasi Min (musim)</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Durasi Maks (musim)</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Biaya Tahunan Min (€)</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Biaya Tahunan Maks (€)</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Level Awal Min (1–5)</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Level Awal Maks (1–5)</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Jumlah Hak Min</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Jumlah Hak Maks</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Jumlah Kewajiban Min</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Jumlah Kewajiban Maks</label>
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
            Rumus Hubungan Awal (Klub dari Save Lain)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Nilai Dasar</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Per Musim</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Per Gelar</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Kesan Baik</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Kesan Netral</label>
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
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">Kesan Buruk</label>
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
          Tutup
        </AppButton>
        <AppButton
          type="button"
          variant="primary"
          disabled={saving}
          onClick={handleSave}
          className="w-full sm:w-auto"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
        </AppButton>
      </div>
    </div>
  );
};
