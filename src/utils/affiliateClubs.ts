import {
  AffiliateApprovalConditionItem,
  AffiliateApprovalFactorBreakdown,
  AffiliateApprovalOutcome,
  AffiliateApprovalReasonBank,
  AffiliateApprovalRecord,
  AffiliateCatalogClauseItem,
  AffiliateClauseAttachment,
  AffiliateClubEntry,
  AffiliateClubsSettings,
  AffiliateLegacyFormulaSettings,
  AffiliateLegacyImpression,
  AffiliateLevelConfig,
  AffiliateOwnerApproval,
  AffiliateProbabilityBandRow,
  AffiliateSeasonRow,
  AffiliateStatus,
  AffiliateTransaction,
  AffiliateUncertaintyLevel,
  AvailableClubItem,
  CareerSave,
  DEFAULT_AFFILIATE_CLUBS_SETTINGS,
  DEFAULT_AFFILIATE_LEVEL_CONFIGS,
  DEFAULT_AFFILIATE_PROBABILITY_TABLES,
  DEFAULT_AFFILIATE_REASON_BANK,
  OwnerObjective,
  Season,
} from '../types';
import { isValidIsoDate, parseSeasonStartYear } from './age';

export function formatAffiliateEuro(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `€${safe.toLocaleString('id-ID')}`;
}

export function clampRelationship(
  value: number,
  min: number = 0,
  max: number = 100
): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
  const num = Number.isFinite(value) ? value : safeMin;
  return Math.max(safeMin, Math.min(safeMax, Math.round(num)));
}

export function isAffiliateSlotOccupied(
  club: Pick<AffiliateClubEntry, 'ownerApproval' | 'status'>
): boolean {
  if (club.ownerApproval === 'REJECTED') return false;
  return (
    club.status === 'ACTIVE' ||
    club.status === 'PENDING_APPROVAL' ||
    club.status === 'SUSPENDED'
  );
}

export function countOccupiedAffiliateSlots(
  affiliates: Pick<AffiliateClubEntry, 'ownerApproval' | 'status'>[]
): number {
  return affiliates.filter(isAffiliateSlotOccupied).length;
}

export function resolveAffiliateStatus(params: {
  ownerApproval: AffiliateOwnerApproval;
  relationship: number;
  minRelationshipForActive: number;
  isEnded?: boolean;
  source?: AffiliateClubEntry['source'];
}): AffiliateStatus {
  if (params.isEnded) return 'ENDED';
  if (params.ownerApproval === 'REJECTED') return 'UNAVAILABLE';
  if (
    params.source === 'OTHER_SAVE' &&
    params.relationship < params.minRelationshipForActive
  ) {
    return 'UNAVAILABLE';
  }
  if (params.ownerApproval === 'PENDING') {
    return 'PENDING_APPROVAL';
  }
  // APPROVED
  if (params.relationship < params.minRelationshipForActive) {
    return 'SUSPENDED';
  }
  return 'ACTIVE';
}

export const AFFILIATE_STATUS_META: Record<
  AffiliateStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ACTIVE: {
    label: 'Aktif',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    dotClass: 'bg-emerald-400',
  },
  PENDING_APPROVAL: {
    label: 'Menunggu persetujuan',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    dotClass: 'bg-amber-400',
  },
  UNAVAILABLE: {
    label: 'Tidak tersedia',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/40',
    dotClass: 'bg-red-400',
  },
  SUSPENDED: {
    label: 'Ditangguhkan',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    dotClass: 'bg-orange-400',
  },
  ENDED: {
    label: 'Berakhir',
    badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
    dotClass: 'bg-slate-500',
  },
};

export const AFFILIATE_APPROVAL_LABELS: Record<AffiliateOwnerApproval, string> = {
  PENDING: 'Menunggu',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
};

export const AFFILIATE_SOURCE_LABELS: Record<AffiliateClubEntry['source'], string> = {
  MANUAL: 'Manual',
  RANDOM_OFFER: 'Tawaran acak',
  OTHER_SAVE: 'Klub dari save lain',
};

export function getLevelConfig(
  level: number,
  levelConfigs: AffiliateLevelConfig[]
): AffiliateLevelConfig {
  const list =
    levelConfigs && levelConfigs.length > 0
      ? levelConfigs
      : DEFAULT_AFFILIATE_LEVEL_CONFIGS;
  const clamped = Math.max(1, Math.min(5, Math.round(level || 1)));
  return (
    list.find((l) => l.level === clamped) ||
    list[0] || {
      level: clamped,
      discountPercent: clamped * 5,
      loanQuotaPerSeason: clamped + 1,
      scoutingAllowance: Math.floor(clamped / 2),
    }
  );
}

export function getEffectiveMinRelationship(
  club: Pick<AffiliateClubEntry, 'appliedConditions'>,
  settings: Pick<AffiliateClubsSettings, 'minRelationshipForActive'>
): number {
  const bonus = (club.appliedConditions || []).filter(
    (c) => c.effectType === 'MIN_RELATIONSHIP_PLUS_10'
  ).length * 10;
  return settings.minRelationshipForActive + bonus;
}

export function getEffectiveAffiliateBenefits(
  club: Pick<
    AffiliateClubEntry,
    | 'level'
    | 'overrideDiscountPercent'
    | 'overrideLoanQuota'
    | 'overrideScoutingAllowance'
    | 'appliedConditions'
  >,
  settings: AffiliateClubsSettings
): {
  discountPercent: number;
  loanQuotaPerSeason: number;
  scoutingAllowance: number;
  hasCustomOverride: boolean;
  loanQuotaPenalty: number;
  hasProbationCondition: boolean;
  hasFeePlus20Condition: boolean;
  minRelationshipBonus: number;
  requiresSeasonReport: boolean;
  maxOneYouthLoan: boolean;
} {
  const base = getLevelConfig(club.level, settings.levelConfigs);
  const discountPercent =
    club.overrideDiscountPercent !== null &&
    club.overrideDiscountPercent !== undefined
      ? Math.max(0, Math.min(100, Number(club.overrideDiscountPercent)))
      : base.discountPercent;
  const rawQuota =
    club.overrideLoanQuota !== null && club.overrideLoanQuota !== undefined
      ? Math.max(0, Math.floor(Number(club.overrideLoanQuota)))
      : base.loanQuotaPerSeason;

  const conditions = club.appliedConditions || [];
  const loanQuotaPenalty = conditions.filter(
    (c) => c.effectType === 'LOAN_QUOTA_MINUS_1'
  ).length;
  const loanQuotaPerSeason = Math.max(0, rawQuota - loanQuotaPenalty);

  const scoutingAllowance =
    club.overrideScoutingAllowance !== null &&
    club.overrideScoutingAllowance !== undefined
      ? Math.max(0, Math.floor(Number(club.overrideScoutingAllowance)))
      : base.scoutingAllowance;

  const hasCustomOverride =
    club.overrideDiscountPercent !== null ||
    club.overrideLoanQuota !== null ||
    club.overrideScoutingAllowance !== null;

  return {
    discountPercent,
    loanQuotaPerSeason,
    scoutingAllowance,
    hasCustomOverride,
    loanQuotaPenalty,
    hasProbationCondition: conditions.some(
      (c) => c.effectType === 'PROBATION_ONE_SEASON'
    ),
    hasFeePlus20Condition: conditions.some(
      (c) => c.effectType === 'ANNUAL_FEE_PLUS_20_PCT'
    ),
    minRelationshipBonus:
      conditions.filter((c) => c.effectType === 'MIN_RELATIONSHIP_PLUS_10')
        .length * 10,
    requiresSeasonReport: conditions.some(
      (c) => c.effectType === 'SEASON_REPORT_REQUIRED'
    ),
    maxOneYouthLoan: conditions.some(
      (c) => c.effectType === 'MAX_ONE_YOUTH_LOAN'
    ),
  };
}

export function getAffiliateLevelSuggestion(
  club: Pick<
    AffiliateClubEntry,
    'status' | 'level' | 'relationship' | 'dismissedSuggestionForLevel'
  >,
  settings: AffiliateClubsSettings
): {
  direction: 'UP' | 'DOWN';
  targetLevel: number;
  message: string;
} | null {
  if (club.status !== 'ACTIVE') return null;
  if (club.dismissedSuggestionForLevel === club.level) return null;

  if (club.level < 5 && club.relationship >= settings.upgradeSuggestionThreshold) {
    return {
      direction: 'UP',
      targetLevel: club.level + 1,
      message: `Hubungan sangat baik (${club.relationship}). Sarankan naik ke Level ${club.level + 1}?`,
    };
  }
  if (club.level > 1 && club.relationship <= settings.downgradeSuggestionThreshold) {
    return {
      direction: 'DOWN',
      targetLevel: club.level - 1,
      message: `Hubungan menurun (${club.relationship}). Pertimbangkan turun ke Level ${club.level - 1}?`,
    };
  }
  return null;
}

export function calculateLegacyRelationship(
  params: {
    seasonsManaged: number;
    trophies: number;
    impression: AffiliateLegacyImpression;
  },
  formula: AffiliateLegacyFormulaSettings,
  minVal: number = 0,
  maxVal: number = 100
): {
  rawScore: number;
  clampedScore: number;
  impressionDelta: number;
  breakdownText: string;
} {
  const seasons = Math.max(0, Math.floor(Number(params.seasonsManaged) || 0));
  const trophies = Math.max(0, Math.floor(Number(params.trophies) || 0));
  const impressionDelta =
    params.impression === 'GOOD'
      ? formula.impressionGoodBonus
      : params.impression === 'BAD'
      ? formula.impressionBadPenalty
      : formula.impressionNeutralBonus;

  const rawScore =
    formula.baseRelationship +
    formula.pointsPerSeason * seasons +
    formula.pointsPerTrophy * trophies +
    impressionDelta;
  const clampedScore = clampRelationship(rawScore, minVal, maxVal);
  const impressionLabel =
    params.impression === 'GOOD'
      ? 'Baik'
      : params.impression === 'BAD'
      ? 'Buruk'
      : 'Netral';
  const signImp =
    impressionDelta >= 0 ? `+ ${impressionDelta}` : `- ${Math.abs(impressionDelta)}`;
  const breakdownText = `${formula.baseRelationship} + (${formula.pointsPerSeason} × ${seasons} musim) + (${formula.pointsPerTrophy} × ${trophies} gelar) ${signImp} (${impressionLabel}) = ${clampedScore}`;

  return {
    rawScore,
    clampedScore,
    impressionDelta,
    breakdownText,
  };
}

export function calculateBuyTransactionTotals(
  normalPrice: number,
  discountPercent: number
): {
  finalPrice: number;
  discountSaved: number;
} {
  const safeNormal = Math.max(0, Number(normalPrice) || 0);
  const safeDisc = Math.max(0, Math.min(100, Number(discountPercent) || 0));
  const finalPrice = Math.max(0, Math.round(safeNormal * (1 - safeDisc / 100)));
  const discountSaved = Math.max(0, Math.round(safeNormal - finalPrice));
  return { finalPrice, discountSaved };
}

export function calculateClubSummary(
  club: AffiliateClubEntry,
  transactions: AffiliateTransaction[]
): {
  estimatedSeasons: number;
  totalAnnualFees: number;
  totalDiscountSaved: number;
  totalSalesValue: number;
  activeLoansOutCount: number;
  activeLoansInCount: number;
  activeLoansCount: number;
} {
  const clubTx = transactions.filter((t) => t.affiliateId === club.id);

  let estimatedSeasons = 1;
  if (
    club.periodMode === 'SEASONS' &&
    club.durationSeasons &&
    club.durationSeasons > 0
  ) {
    estimatedSeasons = club.durationSeasons;
  } else if (isValidIsoDate(club.startDate) && isValidIsoDate(club.endDate)) {
    const startMs = Date.parse(club.startDate);
    const endMs = Date.parse(club.endDate);
    if (!isNaN(startMs) && !isNaN(endMs) && endMs > startMs) {
      const days = (endMs - startMs) / 86400000;
      estimatedSeasons = Math.max(1, Math.round(days / 365));
    }
  } else if (club.legacySeasons && club.legacySeasons.length > 0) {
    estimatedSeasons = club.legacySeasons.length;
  }

  const totalAnnualFees = Math.max(0, Math.round((club.annualFee || 0) * estimatedSeasons));
  const totalDiscountSaved = clubTx
    .filter((t) => t.type === 'BUY_FROM_AFFILIATE')
    .reduce((sum, t) => sum + (Number(t.discountSaved) || 0), 0);
  const totalSalesValue = clubTx
    .filter((t) => t.type === 'SELL_TO_AFFILIATE')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const activeLoansOutCount = clubTx.filter(
    (t) => t.type === 'LOAN_OUT' && t.isLoanActive
  ).length;
  const activeLoansInCount = clubTx.filter(
    (t) => t.type === 'LOAN_IN' && t.isLoanActive
  ).length;

  return {
    estimatedSeasons,
    totalAnnualFees,
    totalDiscountSaved,
    totalSalesValue,
    activeLoansOutCount,
    activeLoansInCount,
    activeLoansCount: activeLoansOutCount + activeLoansInCount,
  };
}

export function getClubSeasonQuotaStatus(params: {
  club: AffiliateClubEntry;
  transactions: AffiliateTransaction[];
  activeSeasonYear: string;
  currentGameDate: string;
  settings: AffiliateClubsSettings;
}): {
  usedLoansOut: number;
  quotaLimit: number;
  isOverQuota: boolean;
  minQuotaRequired: number | null;
  isNearSeasonEnd: boolean;
  isMinQuotaUnmetNearEnd: boolean;
} {
  const { club, transactions, activeSeasonYear, currentGameDate, settings } =
    params;
  const benefits = getEffectiveAffiliateBenefits(club, settings);
  const usedLoansOut = transactions.filter(
    (t) =>
      t.affiliateId === club.id &&
      t.type === 'LOAN_OUT' &&
      t.seasonYear.trim().toLowerCase() === activeSeasonYear.trim().toLowerCase()
  ).length;

  const isOverQuota = usedLoansOut > benefits.loanQuotaPerSeason;

  let minQuotaRequired: number | null = null;
  const minQuotaObl = club.obligations.find(
    (o) =>
      o.catalogId === 'obl_min_loan_quota' ||
      o.name.toLowerCase().includes('kuota pinjaman minimal')
  );
  if (minQuotaObl) {
    const numMatch = /\d+/.exec(String(minQuotaObl.value || ''));
    if (numMatch) {
      const parsed = parseInt(numMatch[0], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        minQuotaRequired = parsed;
      }
    }
  }

  let isNearSeasonEnd = false;
  const startYear = parseSeasonStartYear(activeSeasonYear);
  if (startYear !== null && isValidIsoDate(currentGameDate)) {
    const warnFrom = `${startYear + 1}-05-01`;
    const warnUntil = `${startYear + 1}-07-15`;
    isNearSeasonEnd =
      currentGameDate.trim() >= warnFrom && currentGameDate.trim() <= warnUntil;
  }

  const isMinQuotaUnmetNearEnd =
    club.status === 'ACTIVE' &&
    minQuotaRequired !== null &&
    usedLoansOut < minQuotaRequired &&
    isNearSeasonEnd;

  return {
    usedLoansOut,
    quotaLimit: benefits.loanQuotaPerSeason,
    isOverQuota,
    minQuotaRequired,
    isNearSeasonEnd,
    isMinQuotaUnmetNearEnd,
  };
}

/**
 * Migrasi otomatis data Klub Afiliasi lama (per-season affiliateClubs / affiliateClub)
 * menjadi daftar kemitraan milik save tanpa kehilangan data tabel season.
 */
export function migrateLegacyAffiliatesFromSeasons(
  seasons: Season[],
  settings: AffiliateClubsSettings = DEFAULT_AFFILIATE_CLUBS_SETTINGS
): AffiliateClubEntry[] {
  if (!seasons || seasons.length === 0) return [];

  const sortedSeasons = [...seasons].sort((a, b) => (a.order || 0) - (b.order || 0));
  const clubMap = new Map<
    string,
    {
      clubName: string;
      league: string;
      notes: string;
      rows: AffiliateSeasonRow[];
      firstSeasonYear: string;
    }
  >();

  for (const season of sortedSeasons) {
    const legacyList: {
      clubName: string;
      league?: string;
      notes?: string;
      seasons: AffiliateSeasonRow[];
    }[] = [];

    if (Array.isArray(season.affiliateClubs) && season.affiliateClubs.length > 0) {
      for (const c of season.affiliateClubs) {
        if (c && (c.clubName?.trim() || (c.seasons && c.seasons.length > 0))) {
          legacyList.push({
            clubName: (c.clubName ?? '').trim() || 'Klub Afiliasi',
            league: (c.league ?? '').trim(),
            notes: (c.notes ?? '').trim(),
            seasons: Array.isArray(c.seasons) ? c.seasons : [],
          });
        }
      }
    } else if (
      season.affiliateClub &&
      (season.affiliateClub.clubName?.trim() ||
        (Array.isArray(season.affiliateClub.seasons) &&
          season.affiliateClub.seasons.length > 0))
    ) {
      legacyList.push({
        clubName: season.affiliateClub.clubName?.trim() || 'Mumbai city',
        league: '',
        notes: '',
        seasons: Array.isArray(season.affiliateClub.seasons)
          ? season.affiliateClub.seasons
          : [],
      });
    }

    for (const item of legacyList) {
      const key = item.clubName.trim().toLowerCase();
      if (!key) continue;
      const existing = clubMap.get(key);
      if (!existing) {
        clubMap.set(key, {
          clubName: item.clubName.trim(),
          league: item.league || '',
          notes: item.notes || '',
          rows: [],
          firstSeasonYear: season.seasonYear || '',
        });
      } else {
        if (!existing.league && item.league) existing.league = item.league;
        if (!existing.notes && item.notes) existing.notes = item.notes;
      }

      const entry = clubMap.get(key)!;
      for (const row of item.seasons || []) {
        const cleanRow: AffiliateSeasonRow = {
          id:
            row.id ||
            `row_mig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          seasonName: String(row.seasonName ?? '').trim(),
          startDate: String(row.startDate ?? '').trim(),
          endDate: String(row.endDate ?? '').trim(),
        };
        const dup = entry.rows.some(
          (r) =>
            r.seasonName.toLowerCase() === cleanRow.seasonName.toLowerCase() &&
            r.startDate === cleanRow.startDate &&
            r.endDate === cleanRow.endDate
        );
        if (!dup && (cleanRow.seasonName || cleanRow.startDate || cleanRow.endDate)) {
          entry.rows.push(cleanRow);
        }
      }
    }
  }

  const now = new Date().toISOString();
  const defaultType = settings.partnershipTypes[0] || {
    id: 'ptype_dev',
    name: 'Klub pengembangan',
  };

  const results: AffiliateClubEntry[] = [];
  let idx = 0;

  for (const [, raw] of clubMap.entries()) {
    idx += 1;
    const validStarts = raw.rows
      .map((r) => r.startDate)
      .filter((d) => isValidIsoDate(d))
      .sort();
    const validEnds = raw.rows
      .map((r) => r.endDate)
      .filter((d) => isValidIsoDate(d))
      .sort();

    let startDate = validStarts[0] || '';
    let endDate = validEnds[validEnds.length - 1] || '';

    // Jika tabel season hanya punya nama musim (misal 26/27) tanpa tanggal
    if (!startDate && raw.rows.length > 0) {
      const sy = parseSeasonStartYear(raw.rows[0].seasonName || raw.firstSeasonYear);
      if (sy !== null) startDate = `${sy}-07-01`;
    }
    if (!endDate && raw.rows.length > 0) {
      const lastRow = raw.rows[raw.rows.length - 1];
      const ey = parseSeasonStartYear(lastRow.seasonName || raw.firstSeasonYear);
      if (ey !== null) endDate = `${ey + 1}-06-30`;
    }

    const periodMode = startDate || endDate ? 'DATES' : 'SEASONS';

    results.push({
      id: `aff_migrated_${idx}_${raw.clubName
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 12)}`,
      clubName: raw.clubName,
      league: raw.league,
      country: '',
      source: 'MANUAL',
      sourceSaveId: null,
      sourceSaveName: '',
      legacySeasonsManaged: null,
      legacyTrophies: null,
      legacyImpression: null,
      partnershipTypeId: defaultType.id,
      partnershipTypeName: defaultType.name,
      ownerApproval: 'APPROVED',
      status: 'ACTIVE',
      periodMode,
      startDate,
      endDate,
      durationSeasons: raw.rows.length > 0 ? raw.rows.length : 1,
      startSeasonYear: raw.rows[0]?.seasonName || raw.firstSeasonYear || '',
      legacySeasons: raw.rows,
      annualFee: 0,
      level: 1,
      overrideDiscountPercent: null,
      overrideLoanQuota: null,
      overrideScoutingAllowance: null,
      relationship: settings.defaultRelationship,
      rights: [],
      obligations: [],
      notes: raw.notes,
      dismissedSuggestionForLevel: null,
      endedAt: null,
      endedGameDate: '',
      submissionNumber: 1,
      currentSubmissionEvaluated: true,
      isDeferred: false,
      deferredStartedDate: '',
      deferredResolveDate: '',
      appliedConditions: [],
      rejectedGameDate: '',
      rejectedCooldownEndDate: '',
      rejectedOwnerTrust: null,
      lastApprovalRecordId: null,
      lastApprovalOutcome: 'APPROVED',
      lastApprovalReason: '',
      createdAt: now,
      updatedAt: now,
    });
  }

  return results;
}

export interface RandomOfferDraft {
  id: string;
  clubName: string;
  league: string;
  country: string;
  needsManualRealClub: boolean;
  sourceSaveId: string | null;
  sourceSaveName: string;
  partnershipTypeId: string;
  partnershipTypeName: string;
  durationSeasons: number;
  startSeasonYear: string;
  annualFee: number;
  level: number;
  rights: AffiliateClauseAttachment[];
  obligations: AffiliateClauseAttachment[];
}

function randomInt(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function pickRandomSubset<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(0, Math.min(copy.length, count)));
}

function buildDefaultRightValue(
  item: AffiliateCatalogClauseItem,
  levelConfig: AffiliateLevelConfig
): string {
  if (item.id === 'right_purchase_discount') {
    return `${levelConfig.discountPercent}%`;
  }
  if (item.id === 'right_free_loan') {
    return `Maks. ${levelConfig.loanQuotaPerSeason} pemain/musim`;
  }
  if (item.id === 'right_scouting_quota') {
    return `${Math.max(1, levelConfig.scoutingAllowance)} slot`;
  }
  if (item.id === 'right_first_refusal') {
    return 'Aktif';
  }
  return 'Sesuai kesepakatan';
}

function buildDefaultObligationValue(item: AffiliateCatalogClauseItem): string {
  if (item.id === 'obl_min_loan_quota') {
    return `${randomInt(1, 2)}`;
  }
  if (item.id === 'obl_minutes_guarantee') {
    return `${randomInt(4, 7) * 10}%`;
  }
  if (item.id === 'obl_loan_age_limit') {
    return `Maks. ${randomInt(20, 23)} tahun`;
  }
  if (item.id === 'obl_no_recall_months') {
    return `${randomInt(3, 6)} bulan`;
  }
  if (item.id === 'obl_sell_on') {
    return `${randomInt(1, 3) * 5}%`;
  }
  if (item.id === 'obl_buyback') {
    return 'Klausul aktif';
  }
  if (item.id === 'obl_salary_contrib') {
    return `${randomInt(3, 7) * 10}%`;
  }
  return 'Wajib dipenuhi';
}

export function generateRandomAffiliateOffers(params: {
  settings: AffiliateClubsSettings;
  availableGameClubs: AvailableClubItem[];
  otherSaves: CareerSave[];
  existingAffiliates: AffiliateClubEntry[];
  currentSaveClubName: string;
  activeSeasonYear: string;
  offerCount?: number;
}): RandomOfferDraft[] {
  const {
    settings,
    availableGameClubs,
    otherSaves,
    existingAffiliates,
    currentSaveClubName,
    activeSeasonYear,
  } = params;

  const excludedNames = new Set<string>();
  if (currentSaveClubName.trim()) {
    excludedNames.add(currentSaveClubName.trim().toLowerCase());
  }
  for (const aff of existingAffiliates) {
    if (isAffiliateSlotOccupied(aff) && aff.clubName.trim()) {
      excludedNames.add(aff.clubName.trim().toLowerCase());
    }
  }

  interface CandidateClub {
    clubName: string;
    league: string;
    country: string;
    sourceSaveId: string | null;
    sourceSaveName: string;
  }

  const candidatesMap = new Map<string, CandidateClub>();
  for (const item of availableGameClubs || []) {
    const clean = (item.club || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (excludedNames.has(key) || candidatesMap.has(key)) continue;
    candidatesMap.set(key, {
      clubName: clean,
      league: (item.league || '').trim(),
      country: (item.country || '').trim(),
      sourceSaveId: null,
      sourceSaveName: '',
    });
  }

  for (const s of otherSaves || []) {
    const clean = (s.club || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (excludedNames.has(key) || candidatesMap.has(key)) continue;
    candidatesMap.set(key, {
      clubName: clean,
      league: (s.league || '').trim(),
      country: '',
      sourceSaveId: s.id,
      sourceSaveName: s.name || '',
    });
  }

  const candidatePool = pickRandomSubset(
    Array.from(candidatesMap.values()),
    candidatesMap.size
  );

  const count = params.offerCount ?? randomInt(1, 3);
  const bounds = settings.randomOfferBounds;
  const pTypes =
    settings.partnershipTypes.length > 0
      ? settings.partnershipTypes
      : DEFAULT_AFFILIATE_CLUBS_SETTINGS.partnershipTypes;

  const offers: RandomOfferDraft[] = [];

  for (let i = 0; i < count; i++) {
    const cand = candidatePool[i] || null;
    const pType = pTypes[randomInt(0, pTypes.length - 1)];
    const durationSeasons = randomInt(
      Math.max(1, bounds.minDurationSeasons),
      Math.max(1, bounds.maxDurationSeasons)
    );

    const minFee = Math.max(0, bounds.minAnnualFee);
    const maxFee = Math.max(minFee, bounds.maxAnnualFee);
    const step = maxFee >= 50000 ? 10000 : 1000;
    const minSteps = Math.floor(minFee / step);
    const maxSteps = Math.max(minSteps, Math.floor(maxFee / step));
    const annualFee = randomInt(minSteps, maxSteps) * step;

    const level = Math.max(
      1,
      Math.min(5, randomInt(bounds.minLevel, bounds.maxLevel))
    );
    const levelCfg = getLevelConfig(level, settings.levelConfigs);

    const rightsCount = randomInt(
      Math.max(0, bounds.minRightsCount),
      Math.max(0, bounds.maxRightsCount)
    );
    const oblCount = randomInt(
      Math.max(0, bounds.minObligationsCount),
      Math.max(0, bounds.maxObligationsCount)
    );

    const selectedRights = pickRandomSubset(
      settings.rightsCatalog,
      rightsCount
    ).map((r, rIdx) => ({
      id: `off_r_${Date.now()}_${i}_${rIdx}`,
      catalogId: r.id,
      name: r.name,
      value: buildDefaultRightValue(r, levelCfg),
      notes: '',
    }));

    const selectedObligations = pickRandomSubset(
      settings.obligationsCatalog,
      oblCount
    ).map((o, oIdx) => ({
      id: `off_o_${Date.now()}_${i}_${oIdx}`,
      catalogId: o.id,
      name: o.name,
      value: buildDefaultObligationValue(o),
      notes: '',
    }));

    offers.push({
      id: `offer_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      clubName: cand ? cand.clubName : '',
      league: cand ? cand.league : '',
      country: cand ? cand.country : '',
      needsManualRealClub: !cand,
      sourceSaveId: cand ? cand.sourceSaveId : null,
      sourceSaveName: cand ? cand.sourceSaveName : '',
      partnershipTypeId: pType.id,
      partnershipTypeName: pType.name,
      durationSeasons,
      startSeasonYear: activeSeasonYear,
      annualFee,
      level,
      rights: selectedRights,
      obligations: selectedObligations,
    });
  }

  return offers;
}

export function addMonthsIsoDate(isoDate: string, months: number): string {
  if (!isValidIsoDate(isoDate)) return '';
  const [yStr, mStr, dStr] = isoDate.trim().split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);
  const safeMonths = Math.max(0, Math.floor(Number(months) || 0));

  const totalMonths = year * 12 + (month - 1) + safeMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthZero = totalMonths % 12; // 0..11
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonthZero + 1, 0)
  ).getUTCDate();
  const targetDay = Math.min(day, lastDayOfTargetMonth);

  const mm = String(targetMonthZero + 1).padStart(2, '0');
  const dd = String(targetDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export function addDaysIsoDate(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) return '';
  const [yStr, mStr, dStr] = isoDate.trim().split('-');
  const dt = new Date(
    Date.UTC(parseInt(yStr, 10), parseInt(mStr, 10) - 1, parseInt(dStr, 10))
  );
  dt.setUTCDate(dt.getUTCDate() + Math.round(days || 0));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const UNCERTAINTY_LEVEL_META: Record<
  AffiliateUncertaintyLevel,
  { label: string; moodRange: number; description: string }
> = {
  LOW: {
    label: 'Rendah',
    moodRange: 5,
    description: 'Suasana hati ±5, peluang mendekati kepastian pita skor.',
  },
  MEDIUM: {
    label: 'Sedang',
    moodRange: 10,
    description: 'Suasana hati ±10, sedikit kejutan di luar pita skor.',
  },
  HIGH: {
    label: 'Tinggi',
    moodRange: 20,
    description: 'Suasana hati ±20, peluang kejutan lebih besar.',
  },
};

export function getMoodRangeForUncertainty(level: AffiliateUncertaintyLevel): number {
  return UNCERTAINTY_LEVEL_META[level]?.moodRange ?? 20;
}

export function pickRandomApprovalReason(
  group: 'positive' | 'neutral' | 'negative',
  bank?: AffiliateApprovalReasonBank
): string {
  const effectiveBank = bank || DEFAULT_AFFILIATE_REASON_BANK;
  const pool =
    effectiveBank[group] && effectiveBank[group].length > 0
      ? effectiveBank[group]
      : DEFAULT_AFFILIATE_REASON_BANK[group];
  if (!pool || pool.length === 0) return '';
  return pool[randomInt(0, pool.length - 1)];
}

export function computeRejectionCooldownEndDate(
  gameDate: string,
  settings: Pick<
    AffiliateClubsSettings,
    'reapplyCooldownMinMonths' | 'reapplyCooldownMaxMonths' | 'reapplyCooldownMonths'
  >
): string {
  if (!isValidIsoDate(gameDate)) return '';
  const minM = Math.max(
    0,
    Math.floor(
      settings.reapplyCooldownMinMonths ?? settings.reapplyCooldownMonths ?? 2
    )
  );
  const maxM = Math.max(
    minM,
    Math.floor(
      settings.reapplyCooldownMaxMonths ??
        Math.max(minM, settings.reapplyCooldownMonths ?? 5)
    )
  );
  if (maxM === 0) return gameDate;
  if (minM === maxM) return addMonthsIsoDate(gameDate, minM);
  const minDays = minM * 30;
  const maxDays = maxM * 30;
  return addDaysIsoDate(gameDate, randomInt(minDays, maxDays));
}

function normalizeBandRowWithoutDeferred(
  row: AffiliateProbabilityBandRow,
  fallbackBand: 'high' | 'mid' | 'low'
): AffiliateProbabilityBandRow {
  const app = Math.max(0, Number(row.approved) || 0);
  const cond = Math.max(0, Number(row.approvedWithConditions) || 0);
  const rej = Math.max(0, Number(row.rejected) || 0);
  const sum = app + cond + rej;
  if (sum <= 0) {
    if (fallbackBand === 'high') {
      return { approved: 85, approvedWithConditions: 15, deferred: 0, rejected: 0 };
    }
    if (fallbackBand === 'mid') {
      return { approved: 25, approvedWithConditions: 45, deferred: 0, rejected: 30 };
    }
    return { approved: 5, approvedWithConditions: 10, deferred: 0, rejected: 85 };
  }
  const nApp = Math.round((app / sum) * 100);
  const nCond = Math.round((cond / sum) * 100);
  const nRej = Math.max(0, 100 - nApp - nCond);
  return {
    approved: nApp,
    approvedWithConditions: nCond,
    deferred: 0,
    rejected: nRej,
  };
}

export function evaluateAutomaticOwnerApproval(params: {
  club: AffiliateClubEntry;
  affiliates: AffiliateClubEntry[];
  settings: AffiliateClubsSettings;
  ownerTrustValue: number;
  ownerTrustMin: number;
  ownerTrustMax: number;
  ownerObjectives: OwnerObjective[];
  currentGameDate: string;
  activeSeasonYear: string;
  excludeDeferred?: boolean;
}): {
  updatedClub: AffiliateClubEntry;
  record: AffiliateApprovalRecord;
} {
  const {
    club,
    affiliates,
    settings,
    ownerTrustValue,
    ownerTrustMin,
    ownerTrustMax,
    ownerObjectives,
    currentGameDate,
    activeSeasonYear,
    excludeDeferred = false,
  } = params;

  const w = settings.approvalWeights;

  // a. Kepercayaan owner (% dari skalanya)
  const trustSpan = Math.max(1, ownerTrustMax - ownerTrustMin);
  const normTrust = Math.max(
    0,
    Math.min(100, ((ownerTrustValue - ownerTrustMin) / trustSpan) * 100)
  );
  const contribTrust = (normTrust * w.ownerTrust) / 100;

  // b. Rekam jejak objektif owner (Berhasil dari Berhasil+Gagal; Dibatalkan tidak dihitung; 50 jika belum ada)
  const succeededCount = ownerObjectives.filter(
    (o) => o.status === 'SUCCEEDED'
  ).length;
  const failedCount = ownerObjectives.filter(
    (o) => o.status === 'FAILED'
  ).length;
  const decidedCount = succeededCount + failedCount;
  const normTrack =
    decidedCount === 0 ? 50 : (succeededCount / decidedCount) * 100;
  const contribTrack = (normTrack * w.ownerTrackRecord) / 100;

  // c. Hubungan klub calon afiliasi (skala 0..100)
  const relSpan = Math.max(
    1,
    settings.relationshipMax - settings.relationshipMin
  );
  const normRel = Math.max(
    0,
    Math.min(
      100,
      ((club.relationship - settings.relationshipMin) / relSpan) * 100
    )
  );
  const contribRel = (normRel * w.clubRelationship) / 100;

  // d. Biaya tahunan (100 sampai batas ringan, turun linear ke 0 di batas berat)
  const lightFee = Math.max(0, settings.approvalFeeLightThreshold);
  const heavyFee = Math.max(lightFee, settings.approvalFeeHeavyThreshold);
  const fee = Math.max(0, club.annualFee || 0);
  let normFee = 100;
  if (fee <= lightFee) {
    normFee = 100;
  } else if (fee >= heavyFee || heavyFee === lightFee) {
    normFee = 0;
  } else {
    normFee = ((heavyFee - fee) / (heavyFee - lightFee)) * 100;
  }
  const contribFee = (normFee * w.annualFee) / 100;

  // e. Jumlah afiliasi aktif (100 - 40 per afiliasi aktif yang sudah ada, min 0)
  const activeAffCount = affiliates.filter(
    (a) => a.status === 'ACTIVE' && a.id !== club.id
  ).length;
  const normActive = Math.max(0, 100 - 40 * activeAffCount);
  const contribActive = (normActive * w.activeAffiliates) / 100;

  const round1 = (n: number) => Math.round(n * 10) / 10;

  const factors: AffiliateApprovalFactorBreakdown[] = [
    {
      key: 'ownerTrust',
      label: 'Kepercayaan owner',
      rawDetail: `${ownerTrustValue}/${ownerTrustMax}`,
      normalizedScore: round1(normTrust),
      weightPercent: w.ownerTrust,
      contribution: round1(contribTrust),
    },
    {
      key: 'ownerTrackRecord',
      label: 'Rekam jejak objektif owner',
      rawDetail:
        decidedCount === 0
          ? 'Belum ada (nilai bawaan 50)'
          : `${succeededCount} berhasil dari ${decidedCount}`,
      normalizedScore: round1(normTrack),
      weightPercent: w.ownerTrackRecord,
      contribution: round1(contribTrack),
    },
    {
      key: 'clubRelationship',
      label: 'Hubungan klub',
      rawDetail: `${club.relationship}/${settings.relationshipMax}`,
      normalizedScore: round1(normRel),
      weightPercent: w.clubRelationship,
      contribution: round1(contribRel),
    },
    {
      key: 'annualFee',
      label: 'Biaya tahunan',
      rawDetail: formatAffiliateEuro(fee),
      normalizedScore: round1(normFee),
      weightPercent: w.annualFee,
      contribution: round1(contribFee),
    },
    {
      key: 'activeAffiliates',
      label: 'Jumlah afiliasi aktif',
      rawDetail: `${activeAffCount} afiliasi aktif`,
      normalizedScore: round1(normActive),
      weightPercent: w.activeAffiliates,
      contribution: round1(contribActive),
    },
  ];

  // Skor dasar dari 5 faktor
  const baseScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        contribTrust + contribTrack + contribRel + contribFee + contribActive
      )
    )
  );

  // Suasana hati owner acak sesuai Tingkat ketidakpastian
  const uncertaintyLevel: AffiliateUncertaintyLevel =
    settings.uncertaintyLevel || 'HIGH';
  const moodRange = getMoodRangeForUncertainty(uncertaintyLevel);
  const ownerMoodDelta = randomInt(-moodRange, moodRange);
  const finalScore = Math.max(0, Math.min(100, baseScore + ownerMoodDelta));

  const directMin = Math.max(
    0,
    Math.min(100, settings.approvalDirectMinScore)
  );
  const lotteryMin = Math.max(
    0,
    Math.min(directMin, settings.approvalLotteryMinScore)
  );

  let bandKey: 'high' | 'mid' | 'low';
  let scoreBandLabel: string;
  if (finalScore >= directMin) {
    bandKey = 'high';
    scoreBandLabel = `Pita Tinggi (≥ ${directMin})`;
  } else if (finalScore >= lotteryMin) {
    bandKey = 'mid';
    scoreBandLabel = `Pita Menengah (${lotteryMin}–${Math.max(lotteryMin, directMin - 1)})`;
  } else {
    bandKey = 'low';
    scoreBandLabel = `Pita Rendah (< ${lotteryMin})`;
  }

  const tables =
    settings.approvalProbabilityTables || DEFAULT_AFFILIATE_PROBABILITY_TABLES;
  const levelTable = tables[uncertaintyLevel] || tables.HIGH;
  const rawBandRow = levelTable[bandKey];
  const usedProbabilities: AffiliateProbabilityBandRow = excludeDeferred
    ? normalizeBandRowWithoutDeferred(rawBandRow, bandKey)
    : {
        approved: Math.max(0, Number(rawBandRow.approved) || 0),
        approvedWithConditions: Math.max(
          0,
          Number(rawBandRow.approvedWithConditions) || 0
        ),
        deferred: Math.max(0, Number(rawBandRow.deferred) || 0),
        rejected: Math.max(0, Number(rawBandRow.rejected) || 0),
      };

  const totalWeight =
    usedProbabilities.approved +
    usedProbabilities.approvedWithConditions +
    usedProbabilities.deferred +
    usedProbabilities.rejected;

  const rollScale = totalWeight > 0 ? totalWeight : 100;
  const lotteryRoll = randomInt(1, rollScale);

  let outcome: AffiliateApprovalOutcome;
  let outcomeLabel: string;
  let reasonGroup: 'positive' | 'neutral' | 'negative';
  let selectedConditions: AffiliateApprovalConditionItem[] = [];

  const cApproved = usedProbabilities.approved;
  const cCond = cApproved + usedProbabilities.approvedWithConditions;
  const cDeferred = cCond + (excludeDeferred ? 0 : usedProbabilities.deferred);

  if (totalWeight <= 0) {
    outcome = 'APPROVED';
    outcomeLabel = 'Disetujui';
    reasonGroup = 'positive';
  } else if (lotteryRoll <= cApproved) {
    outcome = 'APPROVED';
    outcomeLabel = 'Disetujui';
    reasonGroup = 'positive';
  } else if (lotteryRoll <= cCond) {
    outcome = 'APPROVED_WITH_CONDITIONS';
    outcomeLabel = 'Disetujui dengan syarat';
    reasonGroup = 'positive';
    const catalog = settings.approvalConditionsCatalog || [];
    if (catalog.length > 0) {
      const condCount = Math.min(
        catalog.length,
        Math.random() < 0.5 ? 1 : 2
      );
      selectedConditions = pickRandomSubset(catalog, condCount).map((c) => ({
        id: c.id,
        name: c.name,
        effectType: c.effectType,
      }));
    }
  } else if (!excludeDeferred && lotteryRoll <= cDeferred) {
    outcome = 'DEFERRED';
    outcomeLabel = 'Ditunda';
    reasonGroup = 'neutral';
  } else {
    outcome = 'REJECTED';
    outcomeLabel = 'Ditolak';
    reasonGroup = 'negative';
  }

  const reasonText = pickRandomApprovalReason(
    reasonGroup,
    settings.approvalReasonBank
  );

  const now = new Date().toISOString();
  const recordId = `apv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const submissionNumber = Math.max(1, club.submissionNumber || 1);

  const newOwnerApproval: AffiliateOwnerApproval =
    outcome === 'REJECTED'
      ? 'REJECTED'
      : outcome === 'DEFERRED'
      ? 'PENDING'
      : 'APPROVED';

  // Terapkan syarat terpilih ke nilai klub
  let nextAnnualFee = club.annualFee;
  let nextDurationSeasons = club.durationSeasons;

  for (const cond of selectedConditions) {
    if (cond.effectType === 'ANNUAL_FEE_PLUS_20_PCT') {
      nextAnnualFee = Math.max(0, Math.round(nextAnnualFee * 1.2));
    } else if (cond.effectType === 'PROBATION_ONE_SEASON') {
      if (club.periodMode === 'SEASONS') {
        nextDurationSeasons = 1;
      }
    }
  }

  const nextMinRel = getEffectiveMinRelationship(
    { appliedConditions: selectedConditions },
    settings
  );

  const nextStatus = resolveAffiliateStatus({
    ownerApproval: newOwnerApproval,
    relationship: club.relationship,
    minRelationshipForActive: nextMinRel,
    isEnded: club.status === 'ENDED',
    source: club.source,
  });

  // Penundaan acak 1–3 bulan (30–90 hari)
  const deferredResolveDate =
    outcome === 'DEFERRED' && isValidIsoDate(currentGameDate)
      ? addDaysIsoDate(currentGameDate, randomInt(30, 90))
      : '';

  // Jeda penolakan acak sesuai rentang bulan
  const rejectedCooldownEndDate =
    outcome === 'REJECTED'
      ? computeRejectionCooldownEndDate(currentGameDate, settings)
      : '';

  const updatedClub: AffiliateClubEntry = {
    ...club,
    ownerApproval: newOwnerApproval,
    status: nextStatus,
    annualFee: nextAnnualFee,
    durationSeasons: nextDurationSeasons,
    submissionNumber,
    currentSubmissionEvaluated: true,
    isDeferred: outcome === 'DEFERRED',
    deferredStartedDate: outcome === 'DEFERRED' ? currentGameDate : '',
    deferredResolveDate,
    appliedConditions: selectedConditions,
    rejectedGameDate: outcome === 'REJECTED' ? currentGameDate : '',
    rejectedCooldownEndDate,
    rejectedOwnerTrust: outcome === 'REJECTED' ? ownerTrustValue : null,
    lastApprovalRecordId: recordId,
    lastApprovalOutcome: outcome,
    lastApprovalReason: reasonText,
    updatedAt: now,
  };

  const mode: AffiliateApprovalRecord['mode'] = excludeDeferred
    ? 'AUTO_DEFERRED_RESOLUTION'
    : 'AUTO_WEIGHTED_LOTTERY';

  const record: AffiliateApprovalRecord = {
    id: recordId,
    affiliateId: club.id,
    clubName: club.clubName,
    submissionNumber,
    mode,
    outcome,
    outcomeLabel,
    gameDate: currentGameDate,
    seasonYear: activeSeasonYear,
    ownerTrustAtDecision: ownerTrustValue,
    ownerTrustScaleMax: ownerTrustMax,
    factors,
    baseScore,
    ownerMoodDelta,
    finalScore,
    uncertaintyLevel,
    scoreBandLabel,
    usedProbabilities,
    lotteryChancePercent:
      outcome === 'APPROVED'
        ? usedProbabilities.approved
        : outcome === 'APPROVED_WITH_CONDITIONS'
        ? usedProbabilities.approvedWithConditions
        : outcome === 'DEFERRED'
        ? usedProbabilities.deferred
        : usedProbabilities.rejected,
    lotteryRoll,
    lotteryPassed:
      outcome === 'APPROVED' || outcome === 'APPROVED_WITH_CONDITIONS',
    reasonGroup,
    reasonText,
    conditions: selectedConditions,
    notes: excludeDeferred
      ? 'Keputusan otomatis setelah masa pertimbangan owner selesai.'
      : '',
    createdAt: now,
  };

  return { updatedClub, record };
}

export function buildManualApprovalRecord(params: {
  club: AffiliateClubEntry;
  newApproval: AffiliateOwnerApproval;
  ownerTrustValue: number;
  ownerTrustMax: number;
  currentGameDate: string;
  activeSeasonYear: string;
}): AffiliateApprovalRecord {
  const now = new Date().toISOString();
  const outcome: AffiliateApprovalOutcome =
    params.newApproval === 'REJECTED' ? 'REJECTED' : 'APPROVED';
  const outcomeLabel =
    params.newApproval === 'APPROVED'
      ? 'Manual: Disetujui'
      : params.newApproval === 'REJECTED'
      ? 'Manual: Ditolak'
      : 'Manual: Menunggu';

  return {
    id: `apv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    affiliateId: params.club.id,
    clubName: params.club.clubName,
    submissionNumber: Math.max(1, params.club.submissionNumber || 1),
    mode: 'MANUAL',
    outcome,
    outcomeLabel,
    gameDate: params.currentGameDate,
    seasonYear: params.activeSeasonYear,
    ownerTrustAtDecision: params.ownerTrustValue,
    ownerTrustScaleMax: params.ownerTrustMax,
    factors: [],
    baseScore: null,
    ownerMoodDelta: null,
    finalScore: null,
    uncertaintyLevel: null,
    scoreBandLabel: 'Manual',
    usedProbabilities: null,
    lotteryChancePercent: null,
    lotteryRoll: null,
    lotteryPassed: null,
    reasonGroup: null,
    reasonText: '',
    conditions: [],
    notes: 'Diubah melalui kontrol keputusan manual.',
    createdAt: now,
  };
}

export function getReapplyEligibility(params: {
  club: AffiliateClubEntry;
  settings: AffiliateClubsSettings;
  ownerTrustValue: number;
  currentGameDate: string;
  cannotProposeReason: string | null;
  approvalHistory: AffiliateApprovalRecord[];
}): {
  isRejected: boolean;
  isLegacyBlocked: boolean;
  canReapply: boolean;
  timeMet: boolean;
  trustMet: boolean;
  requiredTrust: number;
  rejectedDate: string;
  rejectedTrust: number | null;
  minMonths: number;
  maxMonths: number;
  trustGainRequired: number;
  reasonText: string;
} {
  const {
    club,
    settings,
    ownerTrustValue,
    currentGameDate,
    cannotProposeReason,
    approvalHistory,
  } = params;

  const isLegacyBlocked =
    club.source === 'OTHER_SAVE' &&
    club.relationship < getEffectiveMinRelationship(club, settings);
  const isRejected = club.ownerApproval === 'REJECTED' && !isLegacyBlocked;

  const minMonths = Math.max(
    0,
    Math.floor(
      settings.reapplyCooldownMinMonths ?? settings.reapplyCooldownMonths ?? 2
    )
  );
  const maxMonths = Math.max(
    minMonths,
    Math.floor(
      settings.reapplyCooldownMaxMonths ??
        Math.max(minMonths, settings.reapplyCooldownMonths ?? 5)
    )
  );
  const trustGainReq = Math.max(0, settings.reapplyTrustGainRequired);

  if (!isRejected) {
    return {
      isRejected: false,
      isLegacyBlocked,
      canReapply: false,
      timeMet: false,
      trustMet: false,
      requiredTrust: ownerTrustValue,
      rejectedDate: '',
      rejectedTrust: null,
      minMonths,
      maxMonths,
      trustGainRequired: trustGainReq,
      reasonText: '',
    };
  }

  const lastRejectRecord = approvalHistory.find(
    (h) => h.affiliateId === club.id && h.outcome === 'REJECTED'
  );
  const rejectedDate =
    club.rejectedGameDate || lastRejectRecord?.gameDate || '';
  const rejectedTrust =
    club.rejectedOwnerTrust !== null && club.rejectedOwnerTrust !== undefined
      ? club.rejectedOwnerTrust
      : lastRejectRecord?.ownerTrustAtDecision ?? null;

  // Target tanggal tersembunyi (pakai rejectedCooldownEndDate tersimpan atau fallback minMonths)
  const targetEndDate =
    club.rejectedCooldownEndDate && isValidIsoDate(club.rejectedCooldownEndDate)
      ? club.rejectedCooldownEndDate.trim()
      : rejectedDate
      ? addMonthsIsoDate(rejectedDate, minMonths)
      : '';

  const requiredTrust =
    rejectedTrust !== null ? rejectedTrust + trustGainReq : ownerTrustValue;

  const timeMet =
    (minMonths === 0 && maxMonths === 0) ||
    (isValidIsoDate(currentGameDate) &&
      isValidIsoDate(targetEndDate) &&
      currentGameDate.trim() >= targetEndDate);

  const trustMet =
    rejectedTrust !== null && ownerTrustValue >= requiredTrust;

  const cooldownUnlocked = timeMet || trustMet;

  if (cannotProposeReason) {
    return {
      isRejected: true,
      isLegacyBlocked: false,
      canReapply: false,
      timeMet,
      trustMet,
      requiredTrust,
      rejectedDate,
      rejectedTrust,
      minMonths,
      maxMonths,
      trustGainRequired: trustGainReq,
      reasonText: cannotProposeReason,
    };
  }

  if (!cooldownUnlocked) {
    const minMonthLabel =
      minMonths === maxMonths
        ? `minimal ${minMonths} bulan`
        : `antara ${minMonths}–${maxMonths} bulan (minimal ${minMonths} bulan)`;
    const trustHint =
      rejectedTrust !== null
        ? ` atau jika kepercayaan owner naik +${trustGainReq} poin (perlu ${requiredTrust}, saat ini ${ownerTrustValue})`
        : '';

    return {
      isRejected: true,
      isLegacyBlocked: false,
      canReapply: false,
      timeMet: false,
      trustMet: false,
      requiredTrust,
      rejectedDate,
      rejectedTrust,
      minMonths,
      maxMonths,
      trustGainRequired: trustGainReq,
      reasonText: `Owner belum mau membahas ini lagi. Pengajuan ulang terbuka setelah ${minMonthLabel}${trustHint}.`,
    };
  }

  return {
    isRejected: true,
    isLegacyBlocked: false,
    canReapply: true,
    timeMet,
    trustMet,
    requiredTrust,
    rejectedDate,
    rejectedTrust,
    minMonths,
    maxMonths,
    trustGainRequired: trustGainReq,
    reasonText: timeMet
      ? 'Masa tunggu telah berlalu — pengajuan ulang siap dikirim.'
      : `Kepercayaan owner sudah naik minimal +${trustGainReq} poin — pengajuan ulang dapat dilakukan lebih cepat.`,
  };
}


