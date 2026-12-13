import React, { useState, useEffect, useMemo } from 'react';
import {
  AffiliateClauseAttachment,
  AffiliateClubEntry,
  AffiliateClubsSettings,
  AffiliateLegacyImpression,
  AffiliateOwnerApproval,
  AffiliatePeriodMode,
  AffiliateSource,
  AvailableClubItem,
  CareerSave,
} from '../types';
import {
  calculateLegacyRelationship,
  getEffectiveMinRelationship,
  getLevelConfig,
  resolveAffiliateStatus,
} from '../utils/affiliateClubs';
import { DatePicker } from './DatePicker';
import {
  APP_CARD_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
  AppAlert,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  History,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface AffiliateFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (entry: AffiliateClubEntry, isEdit: boolean) => Promise<void>;
  settings: AffiliateClubsSettings;
  editingClub: AffiliateClubEntry | null;
  prefilledOffer: Partial<AffiliateClubEntry> | null;
  availableGameClubs: AvailableClubItem[];
  otherSaves: CareerSave[];
  currentSaveClub: string;
  currentSeasonYear: string;
  currentGameDate: string;
}

export const AffiliateFormModal: React.FC<AffiliateFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  settings,
  editingClub,
  prefilledOffer,
  availableGameClubs,
  otherSaves,
  currentSaveClub,
  currentSeasonYear,
  currentGameDate,
}) => {
  const [sourceMode, setSourceMode] = useState<AffiliateSource>('MANUAL');
  const [selectedSaveId, setSelectedSaveId] = useState<string>('');
  const [legacySeasonsManaged, setLegacySeasonsManaged] = useState<string>('1');
  const [legacyTrophies, setLegacyTrophies] = useState<string>('0');
  const [legacyImpression, setLegacyImpression] =
    useState<AffiliateLegacyImpression>('GOOD');

  const [clubName, setClubName] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [league, setLeague] = useState('');
  const [country, setCountry] = useState('');
  const [partnershipTypeId, setPartnershipTypeId] = useState(
    settings.partnershipTypes[0]?.id || 'ptype_dev'
  );
  const [ownerApproval, setOwnerApproval] = useState<AffiliateOwnerApproval>('PENDING');
  const [periodMode, setPeriodMode] = useState<AffiliatePeriodMode>('DATES');
  const [startDate, setStartDate] = useState(currentGameDate);
  const [endDate, setEndDate] = useState('');
  const [durationSeasons, setDurationSeasons] = useState('2');
  const [startSeasonYear, setStartSeasonYear] = useState(currentSeasonYear);
  const [annualFee, setAnnualFee] = useState('0');
  const [level, setLevel] = useState(1);

  const [overrideDiscount, setOverrideDiscount] = useState('');
  const [overrideQuota, setOverrideQuota] = useState('');
  const [overrideScouting, setOverrideScouting] = useState('');
  const [relationship, setRelationship] = useState(String(settings.defaultRelationship));

  const [rights, setRights] = useState<AffiliateClauseAttachment[]>([]);
  const [obligations, setObligations] = useState<AffiliateClauseAttachment[]>([]);
  const [selectedRightCatalogId, setSelectedRightCatalogId] = useState(
    settings.rightsCatalog[0]?.id || ''
  );
  const [selectedOblCatalogId, setSelectedOblCatalogId] = useState(
    settings.obligationsCatalog[0]?.id || ''
  );

  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSaving(false);
    setShowSuggestions(false);

    if (editingClub) {
      setSourceMode(editingClub.source);
      setSelectedSaveId(editingClub.sourceSaveId || '');
      setLegacySeasonsManaged(
        editingClub.legacySeasonsManaged !== null
          ? String(editingClub.legacySeasonsManaged)
          : '1'
      );
      setLegacyTrophies(
        editingClub.legacyTrophies !== null ? String(editingClub.legacyTrophies) : '0'
      );
      setLegacyImpression(editingClub.legacyImpression || 'GOOD');
      setClubName(editingClub.clubName);
      setLeague(editingClub.league || '');
      setCountry(editingClub.country || '');
      setPartnershipTypeId(
        editingClub.partnershipTypeId || settings.partnershipTypes[0]?.id || 'ptype_dev'
      );
      setOwnerApproval(editingClub.ownerApproval);
      setPeriodMode(editingClub.periodMode || 'DATES');
      setStartDate(editingClub.startDate || '');
      setEndDate(editingClub.endDate || '');
      setDurationSeasons(
        editingClub.durationSeasons ? String(editingClub.durationSeasons) : '2'
      );
      setStartSeasonYear(editingClub.startSeasonYear || currentSeasonYear);
      setAnnualFee(String(editingClub.annualFee ?? 0));
      setLevel(editingClub.level || 1);
      setOverrideDiscount(
        editingClub.overrideDiscountPercent !== null
          ? String(editingClub.overrideDiscountPercent)
          : ''
      );
      setOverrideQuota(
        editingClub.overrideLoanQuota !== null ? String(editingClub.overrideLoanQuota) : ''
      );
      setOverrideScouting(
        editingClub.overrideScoutingAllowance !== null
          ? String(editingClub.overrideScoutingAllowance)
          : ''
      );
      setRelationship(String(editingClub.relationship ?? settings.defaultRelationship));
      setRights(JSON.parse(JSON.stringify(editingClub.rights || [])));
      setObligations(JSON.parse(JSON.stringify(editingClub.obligations || [])));
      setNotes(editingClub.notes || '');
    } else if (prefilledOffer) {
      setSourceMode(prefilledOffer.source || 'RANDOM_OFFER');
      setSelectedSaveId(prefilledOffer.sourceSaveId || '');
      setLegacySeasonsManaged('1');
      setLegacyTrophies('0');
      setLegacyImpression('GOOD');
      setClubName(prefilledOffer.clubName || '');
      setLeague(prefilledOffer.league || '');
      setCountry(prefilledOffer.country || '');
      setPartnershipTypeId(
        prefilledOffer.partnershipTypeId || settings.partnershipTypes[0]?.id || 'ptype_dev'
      );
      setOwnerApproval('PENDING');
      setPeriodMode(prefilledOffer.periodMode || 'SEASONS');
      setStartDate(prefilledOffer.startDate || currentGameDate);
      setEndDate(prefilledOffer.endDate || '');
      setDurationSeasons(
        prefilledOffer.durationSeasons ? String(prefilledOffer.durationSeasons) : '2'
      );
      setStartSeasonYear(prefilledOffer.startSeasonYear || currentSeasonYear);
      setAnnualFee(String(prefilledOffer.annualFee ?? 0));
      setLevel(prefilledOffer.level || 1);
      setOverrideDiscount('');
      setOverrideQuota('');
      setOverrideScouting('');
      setRelationship(String(settings.defaultRelationship));
      setRights(JSON.parse(JSON.stringify(prefilledOffer.rights || [])));
      setObligations(JSON.parse(JSON.stringify(prefilledOffer.obligations || [])));
      setNotes(prefilledOffer.notes || '');
    } else {
      setSourceMode('MANUAL');
      setSelectedSaveId(otherSaves[0]?.id || '');
      setLegacySeasonsManaged('1');
      setLegacyTrophies('0');
      setLegacyImpression('GOOD');
      setClubName('');
      setLeague('');
      setCountry('');
      setPartnershipTypeId(settings.partnershipTypes[0]?.id || 'ptype_dev');
      setOwnerApproval('PENDING');
      setPeriodMode('DATES');
      setStartDate(currentGameDate);
      setEndDate('');
      setDurationSeasons('2');
      setStartSeasonYear(currentSeasonYear);
      setAnnualFee('0');
      setLevel(1);
      setOverrideDiscount('');
      setOverrideQuota('');
      setOverrideScouting('');
      setRelationship(String(settings.defaultRelationship));
      setRights([]);
      setObligations([]);
      setNotes('');
    }
    setSelectedRightCatalogId(settings.rightsCatalog[0]?.id || '');
    setSelectedOblCatalogId(settings.obligationsCatalog[0]?.id || '');
  }, [isOpen, editingClub, prefilledOffer, settings, otherSaves, currentSeasonYear, currentGameDate]);

  const legacyCalculation = useMemo(() => {
    if (sourceMode !== 'OTHER_SAVE') return null;
    return calculateLegacyRelationship(
      {
        seasonsManaged: parseInt(legacySeasonsManaged, 10) || 0,
        trophies: parseInt(legacyTrophies, 10) || 0,
        impression: legacyImpression,
      },
      settings.legacyFormula,
      settings.relationshipMin,
      settings.relationshipMax
    );
  }, [
    sourceMode,
    legacySeasonsManaged,
    legacyTrophies,
    legacyImpression,
    settings.legacyFormula,
    settings.relationshipMin,
    settings.relationshipMax,
  ]);

  const isLegacyTooLow =
    !editingClub &&
    sourceMode === 'OTHER_SAVE' &&
    legacyCalculation !== null &&
    legacyCalculation.clampedScore < settings.minRelationshipForActive;

  const filteredSuggestions = useMemo(() => {
    const q = clubName.trim().toLowerCase();
    const list = (availableGameClubs || []).filter(
      (c) => c.club && c.club.trim().toLowerCase() !== currentSaveClub.trim().toLowerCase()
    );
    if (!q) return list.slice(0, 12);
    return list
      .filter(
        (c) =>
          c.club.toLowerCase().includes(q) ||
          (c.league && c.league.toLowerCase().includes(q)) ||
          (c.country && c.country.toLowerCase().includes(q))
      )
      .slice(0, 12);
  }, [availableGameClubs, clubName, currentSaveClub]);

  const activeLevelConfig = useMemo(
    () => getLevelConfig(level, settings.levelConfigs),
    [level, settings.levelConfigs]
  );

  const handlePickOtherSave = (saveIdVal: string) => {
    setSelectedSaveId(saveIdVal);
    const found = otherSaves.find((s) => s.id === saveIdVal);
    if (found) {
      setClubName(found.club);
      setLeague(found.league);
    }
  };

  const handleAddRight = () => {
    const cat = settings.rightsCatalog.find((c) => c.id === selectedRightCatalogId);
    if (!cat) return;
    setRights((prev) => [
      ...prev,
      {
        id: `r_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        catalogId: cat.id,
        name: cat.name,
        value: '',
        notes: '',
      },
    ]);
  };

  const handleAddObligation = () => {
    const cat = settings.obligationsCatalog.find((c) => c.id === selectedOblCatalogId);
    if (!cat) return;
    setObligations((prev) => [
      ...prev,
      {
        id: `o_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        catalogId: cat.id,
        name: cat.name,
        value: '',
        notes: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!clubName.trim()) {
      setErrorMsg('Nama klub wajib diisi.');
      return;
    }

    if (periodMode === 'DATES' && startDate && endDate && endDate < startDate) {
      setErrorMsg('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    const pType =
      settings.partnershipTypes.find((pt) => pt.id === partnershipTypeId) ||
      settings.partnershipTypes[0];

    const computedRel =
      !editingClub && sourceMode === 'OTHER_SAVE' && legacyCalculation
        ? legacyCalculation.clampedScore
        : Math.max(
            settings.relationshipMin,
            Math.min(
              settings.relationshipMax,
              Math.round(Number(relationship) || settings.defaultRelationship)
            )
          );

    const effectiveApproval: AffiliateOwnerApproval = isLegacyTooLow
      ? 'REJECTED'
      : settings.allowManualApproval
      ? ownerApproval
      : editingClub
      ? editingClub.ownerApproval
      : 'PENDING';

    const existingConditions = editingClub?.appliedConditions || [];
    const effectiveMinRel = getEffectiveMinRelationship(
      { appliedConditions: existingConditions },
      settings
    );

    const status = resolveAffiliateStatus({
      ownerApproval: effectiveApproval,
      relationship: computedRel,
      minRelationshipForActive: effectiveMinRel,
      isEnded: editingClub?.status === 'ENDED',
      source: sourceMode,
    });

    const chosenSave =
      sourceMode === 'OTHER_SAVE'
        ? otherSaves.find((s) => s.id === selectedSaveId) || null
        : null;

    const now = new Date().toISOString();
    const parseOptNum = (val: string): number | null => {
      const cleaned = val.trim();
      if (!cleaned) return null;
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : null;
    };

    const entry: AffiliateClubEntry = {
      id:
        editingClub?.id ||
        `aff_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      clubName: clubName.trim(),
      league: league.trim(),
      country: country.trim(),
      source: sourceMode,
      sourceSaveId:
        sourceMode === 'OTHER_SAVE'
          ? chosenSave?.id || editingClub?.sourceSaveId || null
          : prefilledOffer?.sourceSaveId || editingClub?.sourceSaveId || null,
      sourceSaveName:
        sourceMode === 'OTHER_SAVE'
          ? chosenSave?.name || editingClub?.sourceSaveName || ''
          : prefilledOffer?.sourceSaveName || editingClub?.sourceSaveName || '',
      legacySeasonsManaged:
        sourceMode === 'OTHER_SAVE'
          ? Math.max(0, Math.floor(Number(legacySeasonsManaged) || 0))
          : null,
      legacyTrophies:
        sourceMode === 'OTHER_SAVE'
          ? Math.max(0, Math.floor(Number(legacyTrophies) || 0))
          : null,
      legacyImpression: sourceMode === 'OTHER_SAVE' ? legacyImpression : null,
      partnershipTypeId: pType?.id || partnershipTypeId,
      partnershipTypeName: pType?.name || 'Klub pengembangan',
      ownerApproval: effectiveApproval,
      status,
      periodMode,
      startDate: periodMode === 'DATES' ? startDate.trim() : '',
      endDate: periodMode === 'DATES' ? endDate.trim() : '',
      durationSeasons:
        periodMode === 'SEASONS'
          ? Math.max(1, Math.floor(Number(durationSeasons) || 1))
          : null,
      startSeasonYear: periodMode === 'SEASONS' ? startSeasonYear.trim() : '',
      legacySeasons: editingClub?.legacySeasons || [],
      annualFee: Math.max(0, Math.round(Number(annualFee) || 0)),
      level: Math.max(1, Math.min(5, Math.round(level || 1))),
      overrideDiscountPercent: parseOptNum(overrideDiscount),
      overrideLoanQuota: parseOptNum(overrideQuota),
      overrideScoutingAllowance: parseOptNum(overrideScouting),
      relationship: computedRel,
      rights: rights.map((r) => ({
        ...r,
        value: r.value.trim(),
        notes: r.notes.trim(),
      })),
      obligations: obligations.map((o) => ({
        ...o,
        value: o.value.trim(),
        notes: o.notes.trim(),
      })),
      notes: notes.trim(),
      dismissedSuggestionForLevel: editingClub?.dismissedSuggestionForLevel ?? null,
      endedAt: editingClub?.endedAt || null,
      endedGameDate: editingClub?.endedGameDate || '',
      submissionNumber: editingClub?.submissionNumber ?? 1,
      currentSubmissionEvaluated:
        editingClub?.currentSubmissionEvaluated ?? effectiveApproval !== 'PENDING',
      isDeferred: editingClub?.isDeferred ?? false,
      deferredStartedDate: editingClub?.deferredStartedDate || '',
      deferredResolveDate: editingClub?.deferredResolveDate || '',
      appliedConditions: existingConditions,
      rejectedGameDate: editingClub?.rejectedGameDate || '',
      rejectedCooldownEndDate: editingClub?.rejectedCooldownEndDate || '',
      rejectedOwnerTrust: editingClub?.rejectedOwnerTrust ?? null,
      lastApprovalRecordId: editingClub?.lastApprovalRecordId ?? null,
      lastApprovalOutcome: editingClub?.lastApprovalOutcome ?? null,
      lastApprovalReason: editingClub?.lastApprovalReason || '',
      createdAt: editingClub?.createdAt || now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await onSave(entry, Boolean(editingClub));
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-2xl"
      mobileVariant="fullscreen"
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <Building2 className="w-4 h-4" />
        </div>
      }
      title={
        editingClub
          ? `Edit Afiliasi: ${editingClub.clubName}`
          : prefilledOffer
          ? 'Sesuaikan Tawaran Afiliasi'
          : 'Ajukan Afiliasi Baru'
      }
      subtitle="Data kemitraan klub lintas musim"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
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
            form="affiliate-club-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving ? (
              <span>Menyimpan...</span>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>{editingClub ? 'Simpan Perubahan' : 'Simpan Afiliasi'}</span>
              </>
            )}
          </AppButton>
        </div>
      }
    >
      <form id="affiliate-club-form" onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
        {errorMsg && (
          <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
            <span className="font-mono text-xs break-words">{errorMsg}</span>
          </AppAlert>
        )}

        {/* Mode Sumber (Manual vs Klub dari save lain) saat membuat baru bukan dari tawaran acak */}
        {!editingClub && !prefilledOffer && (
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Sumber Klub
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSourceMode('MANUAL')}
                className={`min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  sourceMode === 'MANUAL'
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Input Manual</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('OTHER_SAVE');
                  if (!selectedSaveId && otherSaves[0]) {
                    handlePickOtherSave(otherSaves[0].id);
                  }
                }}
                className={`min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  sourceMode === 'OTHER_SAVE'
                    ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--app-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Klub dari save lain</span>
              </button>
            </div>
          </div>
        )}

        {/* Panel Khusus Klub dari Save Lain */}
        {sourceMode === 'OTHER_SAVE' && (
          <div className="p-4 rounded-xl bg-[var(--club-secondary-soft)] border border-[var(--club-secondary-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--app-text)]">
                Pilih Klub dari Save Lain di Akun Anda
              </span>
              <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                {otherSaves.length} save lain tersedia
              </span>
            </div>

            {otherSaves.length === 0 ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Belum ada save lain di akun ini. Buat save lain terlebih dahulu atau gunakan Input Manual.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Save Asal
                  </label>
                  <select
                    value={selectedSaveId}
                    onChange={(e) => handlePickOtherSave(e.target.value)}
                    disabled={Boolean(editingClub)}
                    className={`${APP_SELECT_CLS} w-full disabled:opacity-60`}
                  >
                    <option value="">-- Pilih save --</option>
                    {otherSaves.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.club} ({s.league}) — Save &quot;{s.name}&quot; [{s.gameEdition}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Lama menangani (musim)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={legacySeasonsManaged}
                      onChange={(e) => setLegacySeasonsManaged(e.target.value)}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Jumlah gelar
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={legacyTrophies}
                      onChange={(e) => setLegacyTrophies(e.target.value)}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Kesan akhir
                    </label>
                    <select
                      value={legacyImpression}
                      onChange={(e) =>
                        setLegacyImpression(e.target.value as AffiliateLegacyImpression)
                      }
                      className={`${APP_SELECT_CLS} w-full`}
                    >
                      <option value="GOOD">Baik (+{settings.legacyFormula.impressionGoodBonus})</option>
                      <option value="NEUTRAL">Netral ({settings.legacyFormula.impressionNeutralBonus})</option>
                      <option value="BAD">Buruk ({settings.legacyFormula.impressionBadPenalty})</option>
                    </select>
                  </div>
                </div>

                {legacyCalculation && (
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      isLegacyTooLow
                        ? 'bg-rose-500/10 border-rose-500/40 text-rose-800 dark:text-rose-200'
                        : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">Hubungan Awal Terhitung:</span>
                      <span
                        className={`font-bold text-sm tabular-nums ${
                          isLegacyTooLow
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[var(--club-accent-text)]'
                        }`}
                      >
                        {legacyCalculation.clampedScore} / {settings.relationshipMax}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 font-mono break-words">
                      {legacyCalculation.breakdownText}
                    </p>
                    {isLegacyTooLow && (
                      <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-1.5 flex items-start gap-1.5 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          Di bawah batas hubungan minimal aktif ({settings.minRelationshipForActive}). Klub ini akan berstatus <strong>Tidak tersedia</strong> dan tidak dapat diaktifkan.
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Nama Klub + Saran */}
        <div className="relative">
          <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
            Nama Klub <span className="text-[var(--club-accent-text)]">*</span>
          </label>
          <input
            type="text"
            value={clubName}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
            onChange={(e) => {
              setClubName(e.target.value);
              setShowSuggestions(true);
            }}
            placeholder="Ketik bebas nama klub (misal: Girona FC, Lommel SK)..."
            className={APP_INPUT_CLS}
            required
          />
          {showSuggestions && filteredSuggestions.length > 0 && (
            <div className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-xl bg-[var(--app-surface)] border border-[var(--app-border-strong)] shadow-[var(--app-shadow-lg)] divide-y divide-[var(--app-border)]">
              <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] bg-[var(--app-surface-2)]">
                Saran dari daftar &quot;Klub yang tersedia di game&quot;
              </div>
              {filteredSuggestions.map((item, idx) => (
                <button
                  key={`${item.club}_${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setClubName(item.club);
                    if (item.league) setLeague(item.league);
                    if (item.country) setCountry(item.country);
                    setShowSuggestions(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-[var(--app-surface-2)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-semibold text-[var(--app-text)] truncate" title={item.club}>
                    {item.club}
                  </span>
                  <span className="text-[11px] text-[var(--app-text-muted)] truncate">
                    {[item.league, item.country].filter(Boolean).join(' · ') || 'Klub tersedia'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Liga & Negara (Opsional) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Liga <span className="text-[var(--app-text-muted)] font-normal">(Opsional)</span>
            </label>
            <input
              type="text"
              value={league}
              onChange={(e) => setLeague(e.target.value)}
              placeholder="Contoh: LALIGA HYPERMOTION"
              className={APP_INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Negara <span className="text-[var(--app-text-muted)] font-normal">(Opsional)</span>
            </label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Contoh: Spanyol, Belgia"
              className={APP_INPUT_CLS}
            />
          </div>
        </div>

        {/* Jenis Kemitraan & Persetujuan Owner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Jenis Kemitraan
            </label>
            <select
              value={partnershipTypeId}
              onChange={(e) => setPartnershipTypeId(e.target.value)}
              className={`${APP_SELECT_CLS} w-full`}
            >
              {settings.partnershipTypes.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Persetujuan Owner</span>
            </label>
            {settings.allowManualApproval ? (
              <>
                <select
                  value={isLegacyTooLow ? 'REJECTED' : ownerApproval}
                  disabled={isLegacyTooLow}
                  onChange={(e) =>
                    setOwnerApproval(e.target.value as AffiliateOwnerApproval)
                  }
                  className={`${APP_SELECT_CLS} w-full disabled:opacity-60`}
                >
                  <option value="PENDING">Menunggu</option>
                  <option value="APPROVED">Disetujui (Aktif)</option>
                  <option value="REJECTED">Ditolak</option>
                </select>
                <p className="text-[11px] text-[var(--app-text-muted)] mt-1">
                  Mode manual aktif. Pilihan selain Menunggu akan dicatat di riwayat persetujuan.
                </p>
              </>
            ) : (
              <div className="w-full min-h-[44px] sm:min-h-[40px] bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3 py-2 text-xs text-[var(--app-text)]">
                <span className="font-semibold text-amber-700 dark:text-amber-300 block">
                  {isLegacyTooLow
                    ? 'Tidak tersedia (Ditolak)'
                    : editingClub
                    ? editingClub.ownerApproval === 'APPROVED'
                      ? 'Disetujui'
                      : editingClub.ownerApproval === 'REJECTED'
                      ? 'Ditolak'
                      : 'Menunggu persetujuan'
                    : 'Menunggu persetujuan'}
                </span>
                <span className="text-[11px] text-[var(--app-text-muted)] block mt-0.5">
                  Keputusan diproses lewat tombol &quot;Minta Persetujuan Owner&quot; di kartu afiliasi.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Periode */}
        <div className={`${APP_CARD_CLS} p-4 bg-[var(--app-surface-2)]/70 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--app-text)] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Periode Kemitraan</span>
            </span>
            <div className="inline-flex rounded-xl bg-[var(--app-surface)] p-0.5 border border-[var(--app-border)]">
              <button
                type="button"
                onClick={() => setPeriodMode('DATES')}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  periodMode === 'DATES'
                    ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Tanggal Mulai &amp; Selesai
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('SEASONS')}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  periodMode === 'SEASONS'
                    ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Jumlah Musim
              </button>
            </div>
          </div>

          {periodMode === 'DATES' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Tanggal Mulai
                </label>
                <DatePicker
                  value={startDate}
                  onChange={setStartDate}
                  clearable={true}
                  size="sm"
                  label="Tanggal Mulai Kemitraan"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Tanggal Selesai
                </label>
                <DatePicker
                  value={endDate}
                  onChange={setEndDate}
                  clearable={true}
                  minDate={startDate || undefined}
                  size="sm"
                  label="Tanggal Selesai Kemitraan"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Jumlah Musim
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={20}
                  value={durationSeasons}
                  onChange={(e) => setDurationSeasons(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Mulai Musim
                </label>
                <input
                  type="text"
                  value={startSeasonYear}
                  onChange={(e) => setStartSeasonYear(e.target.value)}
                  placeholder="Contoh: 26/27"
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Biaya Tahunan, Level, Hubungan */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Biaya Tahunan (€)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={annualFee}
              onChange={(e) => setAnnualFee(e.target.value)}
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Level Kemitraan (1–5)
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
              className={`${APP_SELECT_CLS} w-full`}
            >
              {[1, 2, 3, 4, 5].map((l) => {
                const cfg = getLevelConfig(l, settings.levelConfigs);
                return (
                  <option key={l} value={l}>
                    Level {l} (Diskon {cfg.discountPercent}%, Kuota {cfg.loanQuotaPerSeason})
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              Meter Hubungan ({settings.relationshipMin}–{settings.relationshipMax})
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={settings.relationshipMin}
              max={settings.relationshipMax}
              disabled={!editingClub && sourceMode === 'OTHER_SAVE'}
              value={
                !editingClub && sourceMode === 'OTHER_SAVE' && legacyCalculation
                  ? String(legacyCalculation.clampedScore)
                  : relationship
              }
              onChange={(e) => setRelationship(e.target.value)}
              className={`${APP_INPUT_CLS} tabular-nums disabled:opacity-60`}
            />
          </div>
        </div>

        {/* Override Manfaat Level per Klub */}
        <div className={`${APP_CARD_CLS} p-4 bg-[var(--app-surface-2)]/60 space-y-2.5`}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[var(--app-text)]">
              Penyesuaian Manfaat Khusus Klub (Opsional)
            </span>
            <span className="text-[11px] text-[var(--app-text-muted)]">
              Kosongkan untuk pakai bawaan Level {level}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                Diskon Pembelian (%)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={overrideDiscount}
                onChange={(e) => setOverrideDiscount(e.target.value)}
                placeholder={`Bawaan: ${activeLevelConfig.discountPercent}%`}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                Kuota Pinjaman / Musim
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={overrideQuota}
                onChange={(e) => setOverrideQuota(e.target.value)}
                placeholder={`Bawaan: ${activeLevelConfig.loanQuotaPerSeason}`}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--app-text-secondary)] mb-1">
                Jatah Scouting
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={overrideScouting}
                onChange={(e) => setOverrideScouting(e.target.value)}
                placeholder={`Bawaan: ${activeLevelConfig.scoutingAllowance}`}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        </div>

        {/* Hak Kemitraan */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
              Hak ({rights.length})
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={selectedRightCatalogId}
                onChange={(e) => setSelectedRightCatalogId(e.target.value)}
                className={`${APP_SELECT_CLS} flex-1 sm:flex-initial text-xs`}
              >
                {settings.rightsCatalog.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddRight}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Hak</span>
              </AppButton>
            </div>
          </div>

          {rights.length > 0 && (
            <div className="space-y-2">
              {rights.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <div className="sm:col-span-4 text-xs font-semibold text-[var(--app-text)] truncate" title={r.name}>
                    {r.name}
                  </div>
                  <input
                    type="text"
                    value={r.value}
                    onChange={(e) =>
                      setRights((prev) =>
                        prev.map((x) =>
                          x.id === r.id ? { ...x, value: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Nilai (misal 15%, 3 slot)"
                    className={`${APP_INPUT_CLS} sm:col-span-4 text-xs`}
                  />
                  <input
                    type="text"
                    value={r.notes}
                    onChange={(e) =>
                      setRights((prev) =>
                        prev.map((x) =>
                          x.id === r.id ? { ...x, notes: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Catatan opsional"
                    className={`${APP_INPUT_CLS} sm:col-span-3 text-xs`}
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setRights((prev) => prev.filter((x) => x.id !== r.id))
                      }
                      aria-label="Hapus hak"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Kewajiban & Klausul */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
              Kewajiban &amp; Klausul ({obligations.length})
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={selectedOblCatalogId}
                onChange={(e) => setSelectedOblCatalogId(e.target.value)}
                className={`${APP_SELECT_CLS} flex-1 sm:flex-initial text-xs`}
              >
                {settings.obligationsCatalog.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddObligation}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Kewajiban</span>
              </AppButton>
            </div>
          </div>

          {obligations.length > 0 && (
            <div className="space-y-2">
              {obligations.map((o) => (
                <div
                  key={o.id}
                  className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <div className="sm:col-span-4 text-xs font-semibold text-[var(--app-text)] truncate" title={o.name}>
                    {o.name}
                  </div>
                  <input
                    type="text"
                    value={o.value}
                    onChange={(e) =>
                      setObligations((prev) =>
                        prev.map((x) =>
                          x.id === o.id ? { ...x, value: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Nilai (misal 2, 60%, U23)"
                    className={`${APP_INPUT_CLS} sm:col-span-4 text-xs`}
                  />
                  <input
                    type="text"
                    value={o.notes}
                    onChange={(e) =>
                      setObligations((prev) =>
                        prev.map((x) =>
                          x.id === o.id ? { ...x, notes: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Catatan opsional"
                    className={`${APP_INPUT_CLS} sm:col-span-3 text-xs`}
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setObligations((prev) => prev.filter((x) => x.id !== o.id))
                      }
                      aria-label="Hapus kewajiban"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Catatan */}
        <div>
          <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
            Catatan <span className="text-[var(--app-text-muted)] font-normal">(Opsional)</span>
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Catatan tambahan kemitraan..."
            className={`${APP_TEXTAREA_CLS} resize-none`}
          />
        </div>
      </form>
    </ResponsiveModal>
  );
};
