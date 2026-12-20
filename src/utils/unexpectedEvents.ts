import {
  AffiliateClubEntry,
  AffiliateClubsData,
  AffiliateRelationshipHistoryEntry,
  ALL_UNEXPECTED_CATEGORIES,
  AssistantObjectivesData,
  CareerSave,
  DEFAULT_MEDICAL_SETTINGS,
  DEFAULT_UNEXPECTED_ENABLED_CATEGORIES,
  DEFAULT_UNEXPECTED_INJURY_CATALOG,
  DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS,
  EventEngineFrequency,
  EventEngineUncertaintyLevel,
  EventInboxItem,
  MedicalCenterData,
  NutritionistData,
  OwnerObjectivesData,
  OwnerTrustHistoryEntry,
  Player,
  Season,
  TrainingCenterData,
  UnexpectedActionCatalogItem,
  UnexpectedActionDirection,
  UnexpectedActionType,
  UnexpectedAiCreativity,
  UnexpectedEventCategory,
  UnexpectedEventDrawDetails,
  UnexpectedEventInjuryDetails,
  UnexpectedEventInstance,
  UnexpectedEventIntensity,
  UnexpectedEventSeverity,
  UnexpectedEventsData,
  UnexpectedEventSource,
  UnexpectedEventTask,
  UnexpectedEventTemplate,
  UnexpectedInjuryCatalogMode,
  UnexpectedInjuryCatalogItem,
  UnexpectedInjuryCause,
  UnexpectedTemplateTaskSpec,
} from '../types';
import { calculateAgeOnDate, isValidIsoDate } from './age';
import {
  calculateInjuryReduction,
  formatGameDateLabel,
  formatShortIdDate,
  getActiveMedicalLevel,
  matchInjuryByKeyword,
} from './medicalCenter';
import { clampTrustValue, formatTrustDelta } from './ownerObjectives';
import {
  clampRelationship,
  getEffectiveMinRelationship,
  resolveAffiliateStatus,
} from './affiliateClubs';
import { pickWeightedCatalogInjury } from './injuryCatalog';

export const UNEXPECTED_INTENSITY_META: Record<
  UnexpectedEventIntensity,
  { labelKey: string; chanceMultiplier: number; descriptionKey: string; badgeCls: string }
> = {
  LIGHT: {
    labelKey: 'unexpectedEvents.intensity.light.label',
    chanceMultiplier: 0.75,
    descriptionKey: 'unexpectedEvents.intensity.light.description',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  MEDIUM: {
    labelKey: 'unexpectedEvents.intensity.medium.label',
    chanceMultiplier: 1.0,
    descriptionKey: 'unexpectedEvents.intensity.medium.description',
    badgeCls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  HEAVY: {
    labelKey: 'unexpectedEvents.intensity.heavy.label',
    chanceMultiplier: 1.25,
    descriptionKey: 'unexpectedEvents.intensity.heavy.description',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  BRUTAL: {
    labelKey: 'unexpectedEvents.intensity.brutal.label',
    chanceMultiplier: 1.5,
    descriptionKey: 'unexpectedEvents.intensity.brutal.description',
    badgeCls: 'bg-red-500/15 text-red-300 border-red-500/35',
  },
};

export const UNEXPECTED_SEVERITY_META: Record<
  UnexpectedEventSeverity,
  { labelKey: string; label: string; rank: number; badgeCls: string }
> = {
  LIGHT: {
    labelKey: 'unexpectedEvents.severity.light',
    label: 'Ringan',
    rank: 1,
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  MEDIUM: {
    labelKey: 'unexpectedEvents.severity.medium',
    label: 'Sedang',
    rank: 2,
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  HEAVY: {
    labelKey: 'unexpectedEvents.severity.heavy',
    label: 'Berat',
    rank: 3,
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  BRUTAL: {
    labelKey: 'unexpectedEvents.severity.brutal',
    label: 'Brutal',
    rank: 4,
    badgeCls: 'bg-red-500/15 text-red-300 border-red-500/35',
  },
};

export const UNEXPECTED_CREATIVITY_META: Record<
  UnexpectedAiCreativity,
  { labelKey: string; descriptionKey: string }
> = {
  LOW: {
    labelKey: 'unexpectedEvents.creativity.low.label',
    descriptionKey: 'unexpectedEvents.creativity.low.description',
  },
  MEDIUM: {
    labelKey: 'unexpectedEvents.creativity.medium.label',
    descriptionKey: 'unexpectedEvents.creativity.medium.description',
  },
  HIGH: {
    labelKey: 'unexpectedEvents.creativity.high.label',
    descriptionKey: 'unexpectedEvents.creativity.high.description',
  },
};

export const UNEXPECTED_CATEGORY_META: Record<
  UnexpectedEventCategory,
  { labelKey: string; label: string; badgeCls: string }
> = {
  FINANCE: {
    labelKey: 'unexpectedEvents.category.finance',
    label: 'Keuangan',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  SQUAD: {
    labelKey: 'unexpectedEvents.category.squad',
    label: 'Skuad',
    badgeCls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  },
  MATCH: {
    labelKey: 'unexpectedEvents.category.match',
    label: 'Pertandingan',
    badgeCls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  MEDIA: {
    labelKey: 'unexpectedEvents.category.media',
    label: 'Media',
    badgeCls: 'bg-pink-500/15 text-pink-300 border-pink-500/35',
  },
  FACILITY: {
    labelKey: 'unexpectedEvents.category.facility',
    label: 'Fasilitas',
    badgeCls: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  },
  OPPORTUNITY: {
    labelKey: 'unexpectedEvents.category.opportunity',
    label: 'Peluang',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  OFF_PITCH: {
    labelKey: 'unexpectedEvents.category.offPitch',
    label: 'Pemain di luar lapangan',
    badgeCls: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  },
  STAFF_CLUB: {
    labelKey: 'unexpectedEvents.category.staffClub',
    label: 'Staf dan klub',
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  FANS_SOCIAL: {
    labelKey: 'unexpectedEvents.category.fansSocial',
    label: 'Penggemar & medsos',
    badgeCls: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35',
  },
  TRAVEL_LOGISTICS: {
    labelKey: 'unexpectedEvents.category.travelLogistics',
    label: 'Perjalanan & logistik',
    badgeCls: 'bg-teal-500/15 text-teal-300 border-teal-500/35',
  },
  COMMUNITY_EVENTS: {
    labelKey: 'unexpectedEvents.category.communityEvents',
    label: 'Komunitas & acara',
    badgeCls: 'bg-lime-500/15 text-lime-300 border-lime-500/35',
  },
};

export const UNEXPECTED_ACTION_TYPE_KEYS: Record<UnexpectedActionType, string> = {
  ADJUST_TRANSFER_BUDGET: 'unexpectedEvents.actionTypes.adjustTransferBudget',
  ADJUST_WAGE_BUDGET: 'unexpectedEvents.actionTypes.adjustWageBudget',
  SELL_PLAYER: 'unexpectedEvents.actionTypes.sellPlayer',
  LOAN_OUT_PLAYER: 'unexpectedEvents.actionTypes.loanOutPlayer',
  ADJUST_PLAYER_CONTRACT: 'unexpectedEvents.actionTypes.adjustPlayerContract',
  MUST_PLAY_PLAYER: 'unexpectedEvents.actionTypes.mustPlayPlayer',
  BENCH_PLAYER: 'unexpectedEvents.actionTypes.benchPlayer',
  BAN_FORMATION_OR_STYLE: 'unexpectedEvents.actionTypes.banFormationOrStyle',
  ADJUST_INJURY_DURATION: 'unexpectedEvents.actionTypes.adjustInjuryDuration',
  ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL:
    'unexpectedEvents.actionTypes.adjustPlayerAttributeOrPotential',
  ADJUST_FACILITY_LEVEL: 'unexpectedEvents.actionTypes.adjustFacilityLevel',
  PLAYER_UNAVAILABLE_DAYS: 'unexpectedEvents.actionTypes.playerUnavailableDays',
  CLUB_FINE: 'unexpectedEvents.actionTypes.clubFine',
  SPONSOR_AD_BONUS: 'unexpectedEvents.actionTypes.sponsorAdBonus',
};

export const UNEXPECTED_INJURY_CAUSE_LABELS: Record<UnexpectedInjuryCause, string> = {
  TRAINING: 'Latihan',
  MATCH: 'Pertandingan',
  OFF_PITCH: 'Luar lapangan',
};

export const UNEXPECTED_INJURY_CAUSE_KEYS: Record<UnexpectedInjuryCause, string> = {
  TRAINING: 'unexpectedEvents.injuryCause.training',
  MATCH: 'unexpectedEvents.injuryCause.match',
  OFF_PITCH: 'unexpectedEvents.injuryCause.offPitch',
};

export const UNEXPECTED_INJURY_CATALOG_MODE_META: Record<
  UnexpectedInjuryCatalogMode,
  { labelKey: string; descriptionKey: string }
> = {
  DEFAULT_ONLY: {
    labelKey: 'unexpectedEvents.catalogMode.defaultOnly.label',
    descriptionKey: 'unexpectedEvents.catalogMode.defaultOnly.description',
  },
  MIXED: {
    labelKey: 'unexpectedEvents.catalogMode.mixed.label',
    descriptionKey: 'unexpectedEvents.catalogMode.mixed.description',
  },
  OBSERVED_ONLY: {
    labelKey: 'unexpectedEvents.catalogMode.observedOnly.label',
    descriptionKey: 'unexpectedEvents.catalogMode.observedOnly.description',
  },
};

export function getEligibleInjuryCatalogPool(
  settings: UnexpectedEventsData['settings']
): UnexpectedInjuryCatalogItem[] {
  const rawCatalog: UnexpectedInjuryCatalogItem[] =
    settings.injuryCatalog && settings.injuryCatalog.length > 0
      ? settings.injuryCatalog
      : DEFAULT_UNEXPECTED_INJURY_CATALOG;
  const mode: UnexpectedInjuryCatalogMode = settings.injuryCatalogMode || 'MIXED';
  const minObs = Math.max(1, Math.round(Number(settings.minObservationsBeforeUse) || 1));

  if (mode === 'DEFAULT_ONLY') {
    return rawCatalog.filter((item) => (item.source || 'INITIAL') !== 'LEARNED');
  }
  if (mode === 'OBSERVED_ONLY') {
    return rawCatalog.filter((item) => (item.observedCount || 0) >= minObs);
  }
  return rawCatalog.filter(
    (item) =>
      (item.source || 'INITIAL') === 'INITIAL' || (item.observedCount || 0) >= minObs
  );
}

export function formatUnexpectedInjuryDisplay(
  inj: Pick<UnexpectedEventInjuryDetails, 'nameEn' | 'nameId' | 'originalDurationDays'>
): string {
  const cleanEn = String(inj.nameEn || '').trim();
  const cleanId = String(inj.nameId || '').trim();
  const days = Math.max(1, Math.round(Number(inj.originalDurationDays) || 1));
  return cleanId ? `${cleanEn} (${cleanId}), ${days} hari` : `${cleanEn}, ${days} hari`;
}

export interface TentativeInjuryWindow {
  playerId: string;
  startDate: string;
  endDate: string;
}

export function isPlayerCurrentlyInjuredOnDate(
  playerId: string,
  eventDate: string,
  medicalData: MedicalCenterData | null,
  extraWindows: TentativeInjuryWindow[] = []
): boolean {
  if (!playerId || !isValidIsoDate(eventDate)) return false;
  const cleanDate = eventDate.trim();

  if (medicalData?.injuryRecords) {
    for (const rec of medicalData.injuryRecords) {
      if (rec.playerId !== playerId) continue;
      if (!isValidIsoDate(rec.injuryDate)) continue;
      const startIso = rec.injuryDate.trim();
      const endIso = isValidIsoDate(rec.newReturnDate)
        ? rec.newReturnDate.trim()
        : isValidIsoDate(rec.originalReturnDate)
        ? rec.originalReturnDate.trim()
        : '';
      if (!endIso) continue;
      if (startIso <= cleanDate && endIso > cleanDate) {
        return true;
      }
    }
  }

  for (const w of extraWindows) {
    if (w.playerId !== playerId) continue;
    if (w.startDate <= cleanDate && w.endDate > cleanDate) {
      return true;
    }
  }

  return false;
}

export function resolveInjuryCauseForEvent(
  category: UnexpectedEventCategory,
  templateId?: string
): UnexpectedInjuryCause {
  if (templateId === 'ue_tpl_25' || category === 'MATCH') return 'MATCH';
  if (
    templateId === 'ue_tpl_13' ||
    templateId === 'ue_tpl_20' ||
    category === 'OFF_PITCH' ||
    category === 'COMMUNITY_EVENTS' ||
    category === 'TRAVEL_LOGISTICS' ||
    category === 'FANS_SOCIAL'
  ) {
    return 'OFF_PITCH';
  }
  return 'TRAINING';
}

export function rollCatalogInjuryDetails(params: {
  settings: UnexpectedEventsData['settings'];
  medicalData: MedicalCenterData | null;
  cause: UnexpectedInjuryCause;
  maxSeverity: UnexpectedEventSeverity;
  eventDate: string;
}): UnexpectedEventInjuryDetails | null {
  const { settings, medicalData, cause, maxSeverity, eventDate } = params;
  const catalog = getEligibleInjuryCatalogPool(settings);
  if (catalog.length === 0) return null;

  const sevMaxDaysMap: Record<UnexpectedEventSeverity, number> = {
    LIGHT: 14,
    MEDIUM: 60,
    HEAVY: 180,
    BRUTAL: 365,
  };
  const sevMaxDays = sevMaxDaysMap[maxSeverity] ?? 180;
  const offPitchCap = Math.max(1, Math.round(settings.offPitchMaxInjuryDays || 28));
  const effectiveMaxAllowed =
    cause === 'OFF_PITCH' ? Math.min(sevMaxDays, offPitchCap) : sevMaxDays;

  let pool = catalog.filter(
    (item) =>
      item.causes.includes(cause) &&
      item.minDays <= effectiveMaxAllowed
  );
  if (pool.length === 0 && cause === 'OFF_PITCH') {
    pool = catalog.filter((item) => item.minDays <= effectiveMaxAllowed);
  }
  if (pool.length === 0) {
    pool = catalog.filter((item) => item.causes.includes(cause));
  }
  if (pool.length === 0) {
    pool = catalog;
  }

  const picked = pickWeightedCatalogInjury(pool);
  const lo = Math.max(1, Math.round(picked.minDays || 1));
  const rawHi = Math.max(lo, Math.round(picked.maxDays || lo));
  const cappedHi =
    cause === 'OFF_PITCH'
      ? Math.max(lo, Math.min(rawHi, offPitchCap))
      : Math.max(lo, Math.min(rawHi, Math.max(lo, effectiveMaxAllowed)));
  const finalHi = cause === 'OFF_PITCH' && lo > offPitchCap ? offPitchCap : cappedHi;
  const finalLo = cause === 'OFF_PITCH' ? Math.min(lo, offPitchCap) : lo;
  const safeHi = Math.max(finalLo, finalHi);

  const obsCount = Math.max(0, Math.round(Number(picked.observedCount) || 0));
  const obsDurations = Array.isArray(picked.observedDurations)
    ? picked.observedDurations.filter((d) => Number.isFinite(d) && d >= 1)
    : [];

  let originalDurationDays: number;
  if (obsCount >= 3 && obsDurations.length >= 3) {
    const sampled = pickRandom(obsDurations);
    const jitterFactor = 0.9 + Math.random() * 0.2;
    const varied = Math.round(sampled * jitterFactor);
    originalDurationDays = Math.max(finalLo, Math.min(safeHi, varied));
  } else {
    originalDurationDays = randomInt(finalLo, safeHi);
  }

  const medSettings = medicalData?.settings || DEFAULT_MEDICAL_SETTINGS;
  const activeLevel = medicalData
    ? getActiveMedicalLevel(medicalData.levels, medicalData.unlockHistory)
    : null;
  const levelPercent = activeLevel ? activeLevel.reductionPercent : 0;

  // Resolusi golongan cedera: utamakan kecocokan pada Katalog Cedera terhadap pengaturan Medical Center save
  let resolvedType =
    medSettings.injuryTypes.find((t) => t.id === picked.injuryTypeId) ||
    medSettings.injuryTypes.find(
      (t) => t.name.trim().toLowerCase() === picked.injuryTypeName.trim().toLowerCase()
    ) ||
    null;
  if (!resolvedType) {
    const matchedKw = matchInjuryByKeyword(
      picked.nameEn,
      medSettings.keywordDictionary,
      medSettings.injuryTypes
    );
    if (matchedKw) {
      resolvedType = matchedKw.category;
    }
  }
  if (!resolvedType) {
    resolvedType =
      medSettings.injuryTypes[0] || DEFAULT_MEDICAL_SETTINGS.injuryTypes[0];
  }

  const calc = calculateInjuryReduction({
    injuryDate: eventDate,
    originalDurationValue: originalDurationDays,
    originalDurationUnit: 'DAYS',
    levelPercent,
    effectivenessPercent: resolvedType.effectivenessPercent,
    settings: medSettings,
  });

  return {
    catalogItemId: picked.id,
    nameEn: picked.nameEn,
    nameId: picked.nameId,
    cause,
    injuryTypeId: resolvedType.id,
    injuryTypeName: resolvedType.name,
    effectivenessPercentSnapshot: resolvedType.effectivenessPercent,
    injuryDate: eventDate,
    originalDurationDays: calc.originalDurationDays,
    daysSaved: calc.daysSaved,
    newDurationDays: calc.newDurationDays,
    originalReturnDate: calc.originalReturnDate,
    newReturnDate: calc.newReturnDate,
    appliedLevelId: activeLevel?.id || null,
    appliedLevelName: activeLevel ? activeLevel.name : 'Belum ada level',
    appliedLevelPercent: levelPercent,
    effectivePercent: calc.effectivePercent,
    belowMinThreshold: calc.belowMinThreshold,
    cappedByMaxSaved: calc.cappedByMaxSaved,
    syncedMedicalRecordId: null,
  };
}

function randomInt(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeUnexpectedId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function addDaysIso(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Math.round(days)));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  if (!isValidIsoDate(fromIso) || !isValidIsoDate(toIso)) return 0;
  const [y1, m1, d1] = fromIso.trim().split('-').map(Number);
  const [y2, m2, d2] = toIso.trim().split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function clampDeadlineToMinimum(
  rawDeadline: string,
  newGameDate: string,
  minTaskDeadlineDays: number
): string {
  const minDays = Math.max(1, Math.round(minTaskDeadlineDays || 14));
  const minDeadline = isValidIsoDate(newGameDate)
    ? addDaysIso(newGameDate.trim(), minDays)
    : rawDeadline;
  if (!isValidIsoDate(rawDeadline)) return minDeadline;
  if (!isValidIsoDate(minDeadline)) return rawDeadline;
  return rawDeadline >= minDeadline ? rawDeadline : minDeadline;
}

export function formatUnexpectedEuro(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  if (abs >= 1000000 && abs % 1000000 === 0) {
    return `€${(abs / 1000000).toLocaleString('id-ID')} juta`;
  }
  return `€${abs.toLocaleString('id-ID')}`;
}

function randomDateInMonthSafe(monthKey: string, anchorDate?: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const daysInMonth = new Date(y, m, 0).getDate();

  let minDay = 1;
  if (anchorDate && anchorDate.startsWith(`${monthKey}-`)) {
    const anchorDay = Number(anchorDate.slice(8, 10));
    if (Number.isFinite(anchorDay)) {
      minDay = anchorDay < daysInMonth ? Math.max(1, anchorDay + 1) : daysInMonth;
    }
  }
  const day = randomInt(minDay, daysInMonth);
  return `${monthKey}-${String(day).padStart(2, '0')}`;
}

function getMonthEndIso(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const daysInMonth = new Date(y, m, 0).getDate();
  return `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
}

function pickWeightedTemplate(
  candidates: { tpl: UnexpectedEventTemplate; weight: number; note: string }[]
): { tpl: UnexpectedEventTemplate; weight: number; note: string } {
  const totalWeight = candidates.reduce((sum, c) => sum + Math.max(0.05, c.weight), 0);
  let r = Math.random() * totalWeight;
  for (const c of candidates) {
    r -= Math.max(0.05, c.weight);
    if (r <= 0) return c;
  }
  return candidates[candidates.length - 1];
}

function resolvePlayerNumericAge(player: Player, refDate?: string): number | null {
  if (player.birthDate && isValidIsoDate(player.birthDate) && refDate && isValidIsoDate(refDate)) {
    const calc = calculateAgeOnDate(player.birthDate, refDate);
    if (calc !== null) return calc;
  }
  return typeof player.age === 'number' && Number.isFinite(player.age) ? player.age : null;
}

function parseSeasonStartNum(seasonYear?: string): number | null {
  const m = String(seasonYear || '').match(/(\d{2,4})/);
  if (!m) return null;
  let num = Number(m[1]);
  if (num < 100) num += 2000;
  return Number.isFinite(num) ? num : null;
}

function computePlayerTenureLabel(player: Player, currentSeasonYear?: string): string {
  const originSeason = player.academyPromotedSeason || player.joinedSeason || '';
  const curYear = parseSeasonStartNum(currentSeasonYear);
  const origYear = parseSeasonStartNum(originSeason);
  if (curYear !== null && origYear !== null) {
    const yrs = Math.max(0, curYear - origYear);
    if (yrs === 0) return 'Baru bergabung musim ini';
    return `Sudah ${yrs} musim di klub`;
  }
  if (player.isAcademyGraduate) return 'Lulusan akademi klub';
  return player.category === 'FIRST_TEAM' ? 'Skuad utama' : player.category;
}

function pickWeightedPlayerFromList(
  pool: Player[],
  eventDate: string,
  currentSeasonYear?: string
): Player | null {
  if (!pool || pool.length === 0) return null;
  const curYear = parseSeasonStartNum(currentSeasonYear);

  // Beri bobot bervariasi agar tidak selalu condong ke pemain bintang: mempertimbangkan usia & lama di klub
  const weighted = pool.map((p) => {
    let w = 10;
    const age = resolvePlayerNumericAge(p, eventDate);
    if (age !== null) {
      if (age <= 20) w *= 1.15;
      else if (age <= 24) w *= 1.1;
      else if (age >= 30) w *= 1.1;
    }
    const origYear = parseSeasonStartNum(p.academyPromotedSeason || p.joinedSeason);
    if (curYear !== null && origYear !== null) {
      const tenure = Math.max(0, curYear - origYear);
      if (tenure >= 3) w *= 1.15;
      else if (tenure === 0) w *= 1.15;
    }
    if (p.category === 'U21' || p.category === 'ACADEMY') {
      w *= 0.9;
    }
    return { player: p, weight: Math.max(1, w) };
  });

  const total = weighted.reduce((s, item) => s + item.weight, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) return item.player;
  }
  return weighted[weighted.length - 1].player;
}

function pickTargetPlayersUnbiased(params: {
  tpl: UnexpectedEventTemplate;
  players: Player[];
  medicalData: MedicalCenterData | null;
  eventDate: string;
  currentSeasonYear?: string;
  excludeInjured?: boolean;
  extraInjuryWindows?: TentativeInjuryWindow[];
}): { primary: Player | null; secondary: Player | null } {
  const {
    tpl,
    players,
    medicalData,
    eventDate,
    currentSeasonYear,
    excludeInjured = tpl.isInjuryRelated,
    extraInjuryWindows = [],
  } = params;
  if (!players || players.length === 0) return { primary: null, secondary: null };

  const candidatePool = excludeInjured
    ? players.filter(
        (p) =>
          !isPlayerCurrentlyInjuredOnDate(
            p.id,
            eventDate,
            medicalData,
            extraInjuryWindows
          )
      )
    : players;

  if (candidatePool.length === 0) {
    return { primary: null, secondary: null };
  }

  const primary = pickWeightedPlayerFromList(
    candidatePool,
    eventDate,
    currentSeasonYear
  );

  // Sesekali memilih 2 pemain sekaligus (~22% bila bukan kejadian cedera tunggal)
  let secondary: Player | null = null;
  if (!excludeInjured && primary && candidatePool.length >= 2 && Math.random() < 0.22) {
    const remaining = candidatePool.filter((p) => p.id !== primary.id);
    secondary = pickWeightedPlayerFromList(remaining, eventDate, currentSeasonYear);
  }

  return { primary, secondary };
}

function rollRandomStoryIngredients(settings: UnexpectedEventsData['settings']): {
  location: string;
  incident: string;
  impactType: string;
  tone: string;
} {
  const banks = settings.randomBanks || DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS;
  const locPool =
    banks.locations && banks.locations.length > 0
      ? banks.locations
      : DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.locations;
  const incPool =
    banks.incidents && banks.incidents.length > 0
      ? banks.incidents
      : DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.incidents;
  const impPool =
    banks.impactTypes && banks.impactTypes.length > 0
      ? banks.impactTypes
      : DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.impactTypes;
  const tonePool =
    banks.tones && banks.tones.length > 0
      ? banks.tones
      : DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.tones;

  return {
    location: pickRandom(locPool),
    incident: pickRandom(incPool),
    impactType: pickRandom(impPool),
    tone: pickRandom(tonePool),
  };
}

function pickFollowUpParentEvent(params: {
  events: UnexpectedEventInstance[];
  eventDate: string;
  followUpChancePercent: number;
}): UnexpectedEventInstance | null {
  const { events, eventDate, followUpChancePercent } = params;
  if (!events || events.length === 0 || followUpChancePercent <= 0) return null;
  const chanceRoll = Math.random() * 100;
  if (chanceRoll >= followUpChancePercent) return null;

  // Kejadian dalam 1–3 bulan terakhir (28 s.d. 95 hari sebelum tanggal kejadian baru)
  const eligible = events.filter((ev) => {
    if (!isValidIsoDate(ev.gameDate) || !isValidIsoDate(eventDate)) return false;
    const daysAgo = diffDaysIso(ev.gameDate, eventDate);
    return daysAgo >= 25 && daysAgo <= 95;
  });

  if (eligible.length === 0) return null;
  return pickRandom(eligible);
}

interface FacilitySnapshot {
  name: string;
  currentLevel: number;
  maxLevel: number;
}

function getFacilitySnapshots(params: {
  medicalData: MedicalCenterData | null;
  nutritionistData: NutritionistData | null;
  trainingData: TrainingCenterData | null;
}): FacilitySnapshot[] {
  const { medicalData, nutritionistData, trainingData } = params;

  const medUnlocked = medicalData?.unlockHistory?.length || 0;
  const medMax = medicalData?.levels?.length || 4;

  const nutUnlocked = nutritionistData?.unlockHistory?.length || 0;
  const nutMax = nutritionistData?.slots?.length || 5;

  const campUnlocked = trainingData?.levelUnlockHistory?.length || 0;
  const campMax = trainingData?.levels?.length || 5;

  const gymUnlocked = trainingData?.gym?.levelUnlockHistory?.length || 0;
  const gymMax = trainingData?.gym?.levels?.length || 5;

  return [
    { name: 'Medical Center', currentLevel: medUnlocked, maxLevel: medMax },
    { name: 'Nutritionist', currentLevel: nutUnlocked, maxLevel: nutMax },
    { name: 'Training Camp', currentLevel: campUnlocked, maxLevel: campMax },
    { name: 'Gym', currentLevel: gymUnlocked, maxLevel: gymMax },
  ];
}

function buildConcreteTask(params: {
  spec: UnexpectedTemplateTaskSpec;
  action: UnexpectedActionCatalogItem;
  eventId: string;
  eventTitle: string;
  category: UnexpectedEventCategory;
  severity: UnexpectedEventSeverity;
  eventDate: string;
  deadlineDate: string;
  seasonYear: string;
  targetPlayer: Player | null;
  targetAffiliate: AffiliateClubEntry | null;
  targetFacility: string;
  medicalLevelNum: number;
  isInjuryRelated: boolean;
  rolledInjury?: UnexpectedEventInjuryDetails | null;
  nowIso: string;
}): {
  task: UnexpectedEventTask;
  summaryAmount: string;
  summaryForm: string;
  summaryDur: string;
  summaryMin: string;
  summaryMatches: string;
} {
  const {
    spec,
    action,
    eventId,
    eventTitle,
    category,
    severity,
    eventDate,
    deadlineDate,
    seasonYear,
    targetPlayer,
    targetAffiliate,
    targetFacility,
    medicalLevelNum,
    isInjuryRelated,
    rolledInjury = null,
    nowIso,
  } = params;

  const playerName = targetPlayer?.name || 'pemain inti skuad';
  const affiliateName = targetAffiliate?.clubName || 'klub mitra';

  let direction: UnexpectedActionDirection =
    spec.directionOverride || action.direction || 'NONE';
  if (direction === 'BOTH') {
    direction = Math.random() < 0.5 ? 'UP' : 'DOWN';
  }

  const rawMin = spec.minValueOverride ?? action.minValue;
  const rawMax = spec.maxValueOverride ?? action.maxValue;
  const lo = Math.min(rawMin, rawMax);
  const hi = Math.max(rawMin, rawMax);

  let rolledPrimary = randomInt(lo, hi);

  // Khusus budget transfer: bulatkan rapi per €500.000 atau €1.000.000 agar realistis
  if (action.actionType === 'ADJUST_TRANSFER_BUDGET') {
    if (rolledPrimary >= 1000000) {
      rolledPrimary = Math.round(rolledPrimary / 500000) * 500000;
      rolledPrimary = Math.max(lo, Math.min(hi, rolledPrimary));
    }
  }

  // Pengaruh level Medical Center terhadap kejadian cedera
  const isCatalogInjuryTask =
    Boolean(rolledInjury) &&
    (action.actionType === 'ADJUST_INJURY_DURATION' ||
      action.actionType === 'PLAYER_UNAVAILABLE_DAYS');

  if (isCatalogInjuryTask && rolledInjury) {
    rolledPrimary = rolledInjury.newDurationDays;
    direction = 'UP';
  } else if (action.actionType === 'ADJUST_INJURY_DURATION' && isInjuryRelated && medicalLevelNum > 0) {
    const mitigationFactor = Math.max(0.35, 1 - medicalLevelNum * 0.15);
    rolledPrimary = Math.max(3, Math.round(rolledPrimary * mitigationFactor));
    if (medicalLevelNum >= 3 && direction === 'UP' && Math.random() < 0.35) {
      direction = 'DOWN';
    }
  }

  const secMin = spec.secondaryMinOverride ?? action.secondaryMinValue;
  const secMax = spec.secondaryMaxOverride ?? action.secondaryMaxValue;
  const rolledSecondary =
    secMin !== null && secMax !== null ? randomInt(secMin, secMax) : null;

  const rolledOption =
    action.options && action.options.length > 0 ? pickRandom(action.options) : '';

  let instructionText = spec.labelOverride.trim();
  let summaryAmount = '';
  let summaryForm = rolledOption || '4-3-3 Holding';
  let summaryDur = `${rolledPrimary} hari`;
  let summaryMin = `${rolledPrimary}`;
  let summaryMatches = `${rolledSecondary ?? rolledPrimary}`;

  if (isCatalogInjuryTask && rolledInjury) {
    summaryDur = `${rolledInjury.originalDurationDays} hari`;
    instructionText = `Ubah durasi cedera ${playerName} menjadi ${rolledInjury.newDurationDays} hari di game`;
  } else if (!instructionText) {
    switch (action.actionType) {
      case 'ADJUST_TRANSFER_BUDGET': {
        const amt = formatUnexpectedEuro(rolledPrimary);
        summaryAmount = amt;
        instructionText =
          direction === 'DOWN'
            ? `Kurangi budget transfer sebesar ${amt} di game`
            : `Tambah budget transfer sebesar ${amt} di game`;
        break;
      }
      case 'ADJUST_WAGE_BUDGET': {
        summaryAmount = `${rolledPrimary}%`;
        instructionText =
          direction === 'DOWN'
            ? `Kurangi alokasi budget gaji sebesar ${rolledPrimary}% di game`
            : `Tambah alokasi budget gaji sebesar ${rolledPrimary}% di game`;
        break;
      }
      case 'SELL_PLAYER': {
        instructionText = `Masukkan ${playerName} ke daftar jual dan selesaikan transfer keluar sebelum ${formatGameDateLabel(
          deadlineDate
        )}`;
        break;
      }
      case 'LOAN_OUT_PLAYER': {
        instructionText = targetAffiliate
          ? `Pinjamkan ${playerName} ke ${affiliateName} (atau klub lain jika ditolak) sebelum ${formatGameDateLabel(
              deadlineDate
            )}`
          : `Pinjamkan ${playerName} ke klub lain sebelum ${formatGameDateLabel(deadlineDate)}`;
        break;
      }
      case 'ADJUST_PLAYER_CONTRACT': {
        summaryAmount = `${rolledPrimary}%`;
        instructionText =
          direction === 'DOWN'
            ? `Turunkan gaji kontrak ${playerName} sebesar ${rolledPrimary}% lewat Live Editor`
            : `Naikkan gaji kontrak ${playerName} sebesar ${rolledPrimary}% lewat Live Editor`;
        break;
      }
      case 'MUST_PLAY_PLAYER': {
        const matches = rolledSecondary ?? 3;
        summaryMin = `${rolledPrimary}`;
        summaryMatches = `${matches}`;
        instructionText = `Wajib mainkan ${playerName} minimal ${rolledPrimary} menit dalam ${matches} laga berikutnya`;
        break;
      }
      case 'BENCH_PLAYER': {
        summaryMatches = `${rolledPrimary}`;
        instructionText = `Cadangkan ${playerName} (jangan jadikan starter) selama ${rolledPrimary} laga berikutnya`;
        break;
      }
      case 'BAN_FORMATION_OR_STYLE': {
        const banned = rolledOption || '4-3-3 Holding';
        summaryForm = banned;
        summaryMatches = `${rolledPrimary}`;
        instructionText = `Dilarang memakai formasi/gaya "${banned}" selama ${rolledPrimary} laga berikutnya`;
        break;
      }
      case 'ADJUST_INJURY_DURATION': {
        summaryDur = `${rolledPrimary} hari`;
        instructionText =
          direction === 'DOWN'
            ? `Kurangi durasi cedera ${playerName} sebanyak ${rolledPrimary} hari lewat Live Editor`
            : `Tambah durasi cedera ${playerName} sebanyak ${rolledPrimary} hari lewat Live Editor`;
        break;
      }
      case 'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL': {
        const attrName = rolledOption || 'Potensi';
        summaryAmount = `${rolledPrimary} poin`;
        instructionText =
          direction === 'DOWN'
            ? `Turunkan ${attrName} milik ${playerName} sebesar ${rolledPrimary} poin lewat Live Editor`
            : `Naikkan ${attrName} milik ${playerName} sebesar ${rolledPrimary} poin lewat Live Editor`;
        break;
      }
      case 'ADJUST_FACILITY_LEVEL': {
        const fac = targetFacility || rolledOption || 'Training Camp';
        instructionText =
          direction === 'DOWN'
            ? `Turunkan level fasilitas ${fac} sebanyak ${rolledPrimary} tingkat di menu fasilitas / Live Editor`
            : `Naikkan level fasilitas ${fac} sebanyak ${rolledPrimary} tingkat di menu fasilitas / Live Editor`;
        break;
      }
      case 'PLAYER_UNAVAILABLE_DAYS': {
        summaryDur = `${rolledPrimary} hari`;
        instructionText = `Atur ${playerName} tidak tersedia selama ${rolledPrimary} hari lewat Live Editor`;
        break;
      }
      case 'CLUB_FINE': {
        const amt = formatUnexpectedEuro(rolledPrimary);
        summaryAmount = amt;
        instructionText = `Terapkan denda klub: kurangi budget transfer sebesar ${amt} di game / Live Editor`;
        break;
      }
      case 'SPONSOR_AD_BONUS': {
        const amt = formatUnexpectedEuro(rolledPrimary);
        summaryAmount = amt;
        instructionText = `Tambahan budget iklan/sponsor: tambah budget transfer sebesar ${amt} di game / Live Editor`;
        break;
      }
    }
  }

  const task: UnexpectedEventTask = {
    id: makeUnexpectedId('utask'),
    eventId,
    eventTitle,
    category,
    severity,
    actionId: action.id,
    actionType: action.actionType,
    actionName: action.name,
    instructionText,
    liveEditorHint: isCatalogInjuryTask
      ? 'Live Editor → Players → Injury / Recovery Days (Sesuai hitungan Medical Center)'
      : action.liveEditorHint || '',
    targetPlayerId: targetPlayer?.id || null,
    targetPlayerName: targetPlayer?.name || '',
    targetFacility: targetFacility || '',
    targetAffiliateId: targetAffiliate?.id || null,
    targetAffiliateName: targetAffiliate?.clubName || '',
    direction,
    rolledValue: rolledPrimary,
    rolledSecondaryValue: rolledSecondary,
    rolledOption,
    injuryDetails: isCatalogInjuryTask && rolledInjury ? rolledInjury : null,
    createdGameDate: eventDate,
    deadlineDate,
    seasonYear,
    status: 'PENDING',
    completedAt: null,
    completedGameDate: '',
    consequenceApplied: false,
    consequenceAppliedDate: '',
    consequenceSummary: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    task,
    summaryAmount,
    summaryForm,
    summaryDur,
    summaryMin,
    summaryMatches,
  };
}

function interpolateStory(
  rawStory: string,
  vars: {
    pemain: string;
    jumlah: string;
    tenggat: string;
    fasilitas: string;
    klub_afiliasi: string;
    formasi: string;
    durasi: string;
    menit: string;
    laga: string;
    cedera_lengkap?: string;
  }
): string {
  return (rawStory || '')
    .replace(/\{pemain\}/g, vars.pemain)
    .replace(/\{jumlah\}/g, vars.jumlah)
    .replace(/\{tenggat\}/g, vars.tenggat)
    .replace(/\{fasilitas\}/g, vars.fasilitas)
    .replace(/\{klub_afiliasi\}/g, vars.klub_afiliasi)
    .replace(/\{formasi\}/g, vars.formasi)
    .replace(/\{durasi\}/g, vars.durasi)
    .replace(/\{menit\}/g, vars.menit)
    .replace(/\{laga\}/g, vars.laga)
    .replace(/\{cedera_lengkap\}/g, vars.cedera_lengkap || vars.durasi);
}

/**
 * Memproses penutupan/kedaluwarsa tugas Kejadian Tak Terduga yang melewati tenggat
 * menurut tanggal pemeriksaan (`checkDate`). Setiap event hanya menjalankan konsekuensinya satu kali.
 */
export function expireOverdueUnexpectedTasks(params: {
  unexpectedData: UnexpectedEventsData;
  ownerData: OwnerObjectivesData;
  affiliateData: AffiliateClubsData;
  currentSeason: Season;
  checkDate: string;
}): {
  unexpectedData: UnexpectedEventsData;
  ownerData: OwnerObjectivesData;
  affiliateData: AffiliateClubsData;
  inboxEvents: EventInboxItem[];
  unexpectedDirty: boolean;
  ownerDirty: boolean;
  affiliateDirty: boolean;
} {
  let { unexpectedData, ownerData, affiliateData } = params;
  const { currentSeason, checkDate } = params;

  if (!isValidIsoDate(checkDate)) {
    return {
      unexpectedData,
      ownerData,
      affiliateData,
      inboxEvents: [],
      unexpectedDirty: false,
      ownerDirty: false,
      affiliateDirty: false,
    };
  }

  const cleanCheckDate = checkDate.trim();
  const overdueEventIds = new Set<string>();

  for (const task of unexpectedData.tasks) {
    if (
      task.status === 'PENDING' &&
      isValidIsoDate(task.deadlineDate) &&
      cleanCheckDate > task.deadlineDate.trim()
    ) {
      overdueEventIds.add(task.eventId);
    }
  }

  if (overdueEventIds.size === 0) {
    return {
      unexpectedData,
      ownerData,
      affiliateData,
      inboxEvents: [],
      unexpectedDirty: false,
      ownerDirty: false,
      affiliateDirty: false,
    };
  }

  const nowIso = new Date().toISOString();
  let ownerDirty = false;
  let affiliateDirty = false;
  const inboxEvents: EventInboxItem[] = [];
  const eventSummaryById = new Map<string, string>();

  const nextEvents = unexpectedData.events.map((ev) => {
    if (!overdueEventIds.has(ev.id)) return ev;
    if (ev.missConsequenceApplied) {
      eventSummaryById.set(ev.id, ev.missConsequenceText || 'Melewati tenggat.');
      return ev;
    }

    let summaryNote = 'Tugas melewati tenggat.';

    if (ev.missConsequenceTarget === 'OWNER_TRUST' && ev.missConsequenceDelta !== 0) {
      const prevTrust = ownerData.trustValue;
      const nextTrust = clampTrustValue(
        prevTrust + ev.missConsequenceDelta,
        ownerData.settings.trustMin,
        ownerData.settings.trustMax
      );
      const actualDelta = nextTrust - prevTrust;
      const thId = makeUnexpectedId('th');
      const entry: OwnerTrustHistoryEntry = {
        id: thId,
        gameDate: cleanCheckDate,
        seasonYear: currentSeason.seasonYear,
        reason: `[Kejadian Tak Terduga Terlewat] ${ev.title}`,
        objectiveId: null,
        objectiveTitle: ev.title,
        sourceType: 'AUTO_EVENT',
        linkedStatusHistoryId: null,
        delta: actualDelta,
        previousValue: prevTrust,
        newValue: nextTrust,
        createdAt: nowIso,
      };
      ownerData = {
        ...ownerData,
        trustValue: nextTrust,
        trustHistory: [entry, ...ownerData.trustHistory],
        updatedAt: nowIso,
      };
      ownerDirty = true;
      summaryNote = `Kepercayaan owner ${formatTrustDelta(actualDelta)} (${prevTrust} → ${nextTrust}).`;
    } else if (
      ev.missConsequenceTarget === 'AFFILIATE_RELATIONSHIP' &&
      ev.missConsequenceDelta !== 0
    ) {
      const targetAff =
        affiliateData.affiliates.find((a) => a.id === ev.targetAffiliateId) ||
        affiliateData.affiliates.find((a) => a.status === 'ACTIVE');
      if (targetAff) {
        const prevRel = targetAff.relationship;
        const nextRel = clampRelationship(
          prevRel + ev.missConsequenceDelta,
          affiliateData.settings.relationshipMin,
          affiliateData.settings.relationshipMax
        );
        const actualDelta = nextRel - prevRel;
        const minRel = getEffectiveMinRelationship(targetAff, affiliateData.settings);
        const nextStatus = resolveAffiliateStatus({
          ownerApproval: targetAff.ownerApproval,
          relationship: nextRel,
          minRelationshipForActive: minRel,
          isEnded: targetAff.status === 'ENDED',
          source: targetAff.source,
        });
        const relHistId = makeUnexpectedId('relh');
        const relEntry: AffiliateRelationshipHistoryEntry = {
          id: relHistId,
          affiliateId: targetAff.id,
          clubName: targetAff.clubName,
          eventId: null,
          eventName: `Tugas Terlewat: ${ev.title}`,
          reason: `[Kejadian Tak Terduga Terlewat] ${ev.title}`,
          delta: actualDelta,
          previousValue: prevRel,
          newValue: nextRel,
          previousStatus: targetAff.status,
          newStatus: nextStatus,
          gameDate: cleanCheckDate,
          seasonYear: currentSeason.seasonYear,
          createdAt: nowIso,
        };
        affiliateData = {
          ...affiliateData,
          affiliates: affiliateData.affiliates.map((a) =>
            a.id === targetAff.id
              ? { ...a, relationship: nextRel, status: nextStatus, updatedAt: nowIso }
              : a
          ),
          relationshipHistory: [relEntry, ...affiliateData.relationshipHistory],
          updatedAt: nowIso,
        };
        affiliateDirty = true;
        summaryNote = `Hubungan ${targetAff.clubName} ${
          actualDelta >= 0 ? `+${actualDelta}` : actualDelta
        } (${prevRel} → ${nextRel}).`;
      }
    }

    eventSummaryById.set(ev.id, summaryNote);

    inboxEvents.push({
      id: makeUnexpectedId('evt'),
      eventType: 'UNEXPECTED_EVENT',
      gameDate: cleanCheckDate,
      seasonYear: currentSeason.seasonYear,
      title: `Tugas Kejadian Terlewat: ${ev.title}`,
      summary: `Melewati tenggat (${formatGameDateLabel(ev.deadlineDate)}). ${summaryNote}`,
      status: 'UNREAD',
      relatedTab: 'UNEXPECTED_EVENTS',
      relatedEntityId: ev.id,
      drawDetails: {
        monthKey: cleanCheckDate.slice(0, 7),
        baseChancePercent: ev.drawDetails.baseChancePercent,
        frequencyModifier: ev.drawDetails.frequencyModifier,
        uncertaintyModifier: ev.drawDetails.uncertaintyModifier,
        effectiveChancePercent: ev.drawDetails.effectiveChancePercent,
        lotteryRoll: ev.drawDetails.lotteryRoll,
        ...(ev.drawDetails.sliceIndex !== undefined
          ? { sliceIndex: ev.drawDetails.sliceIndex }
          : {}),
        ...(ev.drawDetails.sliceStartDate
          ? { sliceStartDate: ev.drawDetails.sliceStartDate }
          : {}),
        ...(ev.drawDetails.sliceEndDate
          ? { sliceEndDate: ev.drawDetails.sliceEndDate }
          : {}),
        randomParams: {
          Status: 'Terlewat',
          Tenggat: formatGameDateLabel(ev.deadlineDate),
          Konsekuensi: summaryNote,
        },
      },
      createdAt: nowIso,
    });

    return {
      ...ev,
      missConsequenceApplied: true,
    };
  });

  const nextTasks = unexpectedData.tasks.map((t) => {
    if (
      t.status === 'PENDING' &&
      isValidIsoDate(t.deadlineDate) &&
      cleanCheckDate > t.deadlineDate.trim()
    ) {
      return {
        ...t,
        status: 'MISSED' as const,
        consequenceApplied: true,
        consequenceAppliedDate: cleanCheckDate,
        consequenceSummary: eventSummaryById.get(t.eventId) || 'Tugas terlewat.',
        updatedAt: nowIso,
      };
    }
    return t;
  });

  return {
    unexpectedData: {
      ...unexpectedData,
      events: nextEvents,
      tasks: nextTasks,
      updatedAt: nowIso,
    },
    ownerData,
    affiliateData,
    inboxEvents,
    unexpectedDirty: true,
    ownerDirty,
    affiliateDirty,
  };
}

/**
 * Mengundi dan menghasilkan 0..2 Kejadian Tak Terduga untuk satu bulan yang terlewati.
 */
export function processUnexpectedEventsForMonth(params: {
  monthKey: string;
  anchorDate: string;
  frequency: EventEngineFrequency;
  uncertaintyLevel: EventEngineUncertaintyLevel;
  unexpectedData: UnexpectedEventsData;
  ownerData: OwnerObjectivesData;
  affiliateData: AffiliateClubsData;
  medicalData: MedicalCenterData | null;
  nutritionistData: NutritionistData | null;
  trainingData: TrainingCenterData | null;
  players: Player[];
  currentSave: CareerSave;
  currentSeason: Season;
}): {
  unexpectedData: UnexpectedEventsData;
  generatedEvents: UnexpectedEventInstance[];
  inboxEvents: EventInboxItem[];
  changed: boolean;
} {
  let { unexpectedData } = params;
  const {
    monthKey,
    anchorDate,
    frequency,
    uncertaintyLevel,
    ownerData,
    affiliateData,
    medicalData,
    nutritionistData,
    trainingData,
    players,
    currentSeason,
  } = params;

  const settings = unexpectedData.settings;
  if (!settings.enabled || settings.baseChancePercent <= 0) {
    return {
      unexpectedData,
      generatedEvents: [],
      inboxEvents: [],
      changed: false,
    };
  }

  // Cek masa tenang setelah kejadian Berat / Brutal
  if (unexpectedData.cooldownMonthsRemaining > 0) {
    unexpectedData = {
      ...unexpectedData,
      cooldownMonthsRemaining: Math.max(0, unexpectedData.cooldownMonthsRemaining - 1),
    };
    return {
      unexpectedData,
      generatedEvents: [],
      inboxEvents: [],
      changed: true,
    };
  }

  const currentPendingCount = unexpectedData.tasks.filter(
    (t) => t.status === 'PENDING'
  ).length;
  if (currentPendingCount >= settings.maxPendingTasks) {
    return {
      unexpectedData,
      generatedEvents: [],
      inboxEvents: [],
      changed: false,
    };
  }

  const freqModMap: Record<EventEngineFrequency, number> = {
    RARE: 0.5,
    MEDIUM: 1.0,
    FREQUENT: 1.6,
  };
  const uncModMap: Record<EventEngineUncertaintyLevel, number> = {
    LOW: 0.85,
    MEDIUM: 1.0,
    HIGH: 1.15,
  };
  const freqMod = freqModMap[frequency] ?? 1.0;
  const uncMod = uncModMap[uncertaintyLevel] ?? 1.0;
  const intensityMeta = UNEXPECTED_INTENSITY_META[settings.intensity];
  const intMod = intensityMeta.chanceMultiplier;

  // Peluang tidak konstan: faktor acak 0.30 sampai 2.00 + variasi beruntun / sepi
  const randomMultiplier = Math.round((0.3 + Math.random() * 1.7) * 100) / 100;
  const effectiveChance = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        settings.baseChancePercent * freqMod * uncMod * intMod * randomMultiplier * 10
      ) / 10
    )
  );
  const firstRoll = Math.round(Math.random() * 1000) / 10;

  if (effectiveChance <= 0 || firstRoll >= effectiveChance) {
    return {
      unexpectedData,
      generatedEvents: [],
      inboxEvents: [],
      changed: false,
    };
  }

  // Tentukan apakah bulan ini menghasilkan 1 atau 2 kejadian beruntun (hanya bila randomMultiplier tinggi & ada slot)
  const canStreak =
    randomMultiplier >= 1.35 &&
    currentPendingCount + 1 < settings.maxPendingTasks &&
    Math.random() < Math.min(0.4, (effectiveChance / 100) * 0.45);
  const maxEventsThisMonth = canStreak ? 2 : 1;

  const maxSevRank = UNEXPECTED_SEVERITY_META[settings.maxSeverity].rank;
  const activeAffiliates = affiliateData.affiliates.filter(
    (a) => a.status === 'ACTIVE' || a.status === 'SUSPENDED'
  );
  const hasBadAffiliate = activeAffiliates.some(
    (a) => a.relationship < 55 || a.status === 'SUSPENDED'
  );

  const trustSpan = Math.max(
    1,
    ownerData.settings.trustMax - ownerData.settings.trustMin
  );
  const trustPct = ((ownerData.trustValue - ownerData.settings.trustMin) / trustSpan) * 100;

  const activeMedicalLevel = medicalData
    ? getActiveMedicalLevel(medicalData.levels, medicalData.unlockHistory)
    : null;
  const medicalLevelNum = activeMedicalLevel?.levelNumber || 0;

  const facilities = getFacilitySnapshots({
    medicalData,
    nutritionistData,
    trainingData,
  });

  const actionMap = new Map<string, UnexpectedActionCatalogItem>();
  for (const act of settings.actionCatalog) {
    actionMap.set(act.id, act);
  }

  const generatedEvents: UnexpectedEventInstance[] = [];
  const generatedTasks: UnexpectedEventTask[] = [];
  const inboxEvents: EventInboxItem[] = [];
  let updatedCooldown = unexpectedData.cooldownMonthsRemaining;
  const nowIso = new Date().toISOString();

  for (let slot = 0; slot < maxEventsThisMonth; slot++) {
    const runningPending =
      currentPendingCount + generatedTasks.filter((t) => t.status === 'PENDING').length;
    if (runningPending >= settings.maxPendingTasks) break;
    if (updatedCooldown > 0) break;

    const isStreakEvent = slot > 0;
    const conditionNotes: string[] = [];
    if (trustPct < 45) {
      conditionNotes.push(
        `Kepercayaan owner rendah (${Math.round(trustPct)}%) memperbesar bobot kejadian bertekanan.`
      );
    } else if (trustPct >= 70) {
      conditionNotes.push(
        `Kepercayaan owner tinggi (${Math.round(trustPct)}%) memperbesar bobot peluang positif.`
      );
    }
    if (hasBadAffiliate) {
      conditionNotes.push(
        'Hubungan klub afiliasi kurang baik, memengaruhi bobot kejadian mitra.'
      );
    }
    if (medicalLevelNum > 0) {
      conditionNotes.push(
        `Medical Center Level ${medicalLevelNum} memperingan risiko dan dampak cedera.`
      );
    }

    const candidates = (settings.templates || [])
      .filter((tpl) => {
        if (!tpl.enabled) return false;
        if (UNEXPECTED_SEVERITY_META[tpl.severity].rank > maxSevRank) return false;
        if (tpl.requiresAffiliate && activeAffiliates.length === 0) return false;
        if (!tpl.tasks || tpl.tasks.length === 0) return false;
        const hasUsableTask = tpl.tasks.some((ts) => {
          const act = actionMap.get(ts.actionId);
          if (!act || !act.enabled) return false;
          const needsPlayer =
            act.actionType === 'SELL_PLAYER' ||
            act.actionType === 'LOAN_OUT_PLAYER' ||
            act.actionType === 'ADJUST_PLAYER_CONTRACT' ||
            act.actionType === 'MUST_PLAY_PLAYER' ||
            act.actionType === 'BENCH_PLAYER' ||
            act.actionType === 'ADJUST_INJURY_DURATION' ||
            act.actionType === 'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL' ||
            act.actionType === 'PLAYER_UNAVAILABLE_DAYS';
          if (needsPlayer && players.length === 0) return false;
          return true;
        });
        return hasUsableTask;
      })
      .map((tpl) => {
        let w = 10;
        const sevRank = UNEXPECTED_SEVERITY_META[tpl.severity].rank;

        // Pengaruh intensitas terhadap bobot keparahan
        if (settings.intensity === 'LIGHT') {
          w *= sevRank === 1 ? 1.6 : sevRank === 2 ? 1.0 : 0.55;
        } else if (settings.intensity === 'HEAVY') {
          w *= sevRank >= 3 ? 1.45 : 0.9;
        } else if (settings.intensity === 'BRUTAL') {
          w *= sevRank >= 3 ? 2.0 : 0.7;
        }

        // Pengaruh Kepercayaan Owner
        if (trustPct < 45) {
          w *= tpl.isPressure ? 2.1 : 0.65;
        } else if (trustPct >= 70) {
          w *= tpl.isPressure ? 0.75 : 1.55;
        }

        // Pengaruh Hubungan Afiliasi
        if (tpl.requiresAffiliate && hasBadAffiliate) {
          w *= 1.65;
        }

        // Pengaruh Medical Center
        if (tpl.isInjuryRelated && medicalLevelNum > 0) {
          w *= Math.max(0.35, 1 - medicalLevelNum * 0.15);
        }

        return {
          tpl,
          weight: Math.round(w * 100) / 100,
          note: `${tpl.title} (bobot ${Math.round(w * 10) / 10})`,
        };
      });

    if (candidates.length === 0) break;

    const picked = pickWeightedTemplate(candidates);
    const tpl = picked.tpl;

    const eventDate = randomDateInMonthSafe(monthKey, anchorDate);
    const deadlineDays = randomInt(tpl.minDeadlineDays, tpl.maxDeadlineDays);
    const deadlineDate = addDaysIso(eventDate, deadlineDays);

    const { primary: targetPlayer } = pickTargetPlayersUnbiased({
      tpl,
      players,
      medicalData,
      eventDate,
      currentSeasonYear: currentSeason.seasonYear,
    });
    const targetAffiliate =
      activeAffiliates.length > 0 ? pickRandom(activeAffiliates) : null;

    // Pilih fasilitas nyata sesuai kebutuhan turun/naik
    const firstSpecDir = tpl.tasks[0]?.directionOverride || 'BOTH';
    const eligibleFacilities =
      firstSpecDir === 'DOWN'
        ? facilities.filter((f) => f.currentLevel > 0)
        : firstSpecDir === 'UP'
        ? facilities.filter((f) => f.currentLevel < f.maxLevel)
        : facilities;
    const pickedFacility =
      (eligibleFacilities.length > 0 ? pickRandom(eligibleFacilities) : pickRandom(facilities))
        ?.name || 'Training Camp';

    const eventId = makeUnexpectedId('uevt');
    const createdTasksForEvent: UnexpectedEventTask[] = [];
    let summaryVars = {
      pemain: targetPlayer?.name || 'pemain skuad',
      jumlah: '',
      tenggat: formatShortIdDate(deadlineDate),
      fasilitas: pickedFacility,
      klub_afiliasi: targetAffiliate?.clubName || 'klub mitra',
      formasi: '4-3-3 Holding',
      durasi: '14 hari',
      menit: '60',
      laga: '3',
    };

    for (const spec of tpl.tasks.slice(0, 3)) {
      const action = actionMap.get(spec.actionId);
      if (!action || !action.enabled) continue;
      const built = buildConcreteTask({
        spec,
        action,
        eventId,
        eventTitle: tpl.title,
        category: tpl.category,
        severity: tpl.severity,
        eventDate,
        deadlineDate,
        seasonYear: currentSeason.seasonYear,
        targetPlayer,
        targetAffiliate,
        targetFacility: pickedFacility,
        medicalLevelNum,
        isInjuryRelated: tpl.isInjuryRelated,
        nowIso,
      });
      createdTasksForEvent.push(built.task);
      if (built.summaryAmount && !summaryVars.jumlah) summaryVars.jumlah = built.summaryAmount;
      if (built.summaryForm) summaryVars.formasi = built.summaryForm;
      if (built.summaryDur) summaryVars.durasi = built.summaryDur;
      if (built.summaryMin) summaryVars.menit = built.summaryMin;
      if (built.summaryMatches) summaryVars.laga = built.summaryMatches;
    }

    if (createdTasksForEvent.length === 0) continue;

    // Jika event memiliki keparahan Berat atau Brutal -> aktifkan masa tenang 1-3 bulan
    let cooldownTriggeredMonths = 0;
    if (tpl.severity === 'HEAVY' || tpl.severity === 'BRUTAL') {
      cooldownTriggeredMonths = randomInt(1, 3);
      updatedCooldown = cooldownTriggeredMonths;
    }

    const missDelta =
      tpl.missConsequence.target !== 'NONE'
        ? randomInt(tpl.missConsequence.minDelta, tpl.missConsequence.maxDelta)
        : 0;
    const completeDelta =
      tpl.completeEffect.target !== 'NONE'
        ? randomInt(tpl.completeEffect.minDelta, tpl.completeEffect.maxDelta)
        : 0;

    const missText =
      tpl.missConsequence.target === 'OWNER_TRUST' && missDelta !== 0
        ? `Kepercayaan owner ${formatTrustDelta(missDelta)}`
        : tpl.missConsequence.target === 'AFFILIATE_RELATIONSHIP' && missDelta !== 0
        ? `Hubungan ${targetAffiliate?.clubName || 'afiliasi'} ${
            missDelta >= 0 ? `+${missDelta}` : missDelta
          }`
        : tpl.missConsequence.description || 'Tidak ada penalti meter';

    const completeText =
      tpl.completeEffect.target === 'OWNER_TRUST' && completeDelta !== 0
        ? `Kepercayaan owner ${formatTrustDelta(completeDelta)}`
        : tpl.completeEffect.target === 'AFFILIATE_RELATIONSHIP' && completeDelta !== 0
        ? `Hubungan ${targetAffiliate?.clubName || 'afiliasi'} ${
            completeDelta >= 0 ? `+${completeDelta}` : completeDelta
          }`
        : tpl.completeEffect.description || '';

    const story = interpolateStory(tpl.storyTemplate, summaryVars);

    const drawDetails: UnexpectedEventDrawDetails = {
      monthKey,
      baseChancePercent: settings.baseChancePercent,
      frequencyModifier: freqMod,
      uncertaintyModifier: uncMod,
      intensityModifier: intMod,
      randomMultiplier,
      effectiveChancePercent: effectiveChance,
      lotteryRoll: isStreakEvent ? Math.round(firstRoll * 0.7 * 10) / 10 : firstRoll,
      isStreakEvent,
      cooldownTriggeredMonths,
      templateWeight: picked.weight,
      conditionNotes,
      rolledParams: {
        Kategori: UNEXPECTED_CATEGORY_META[tpl.category].label,
        Keparahan: UNEXPECTED_SEVERITY_META[tpl.severity].label,
        'Faktor Acak': `${randomMultiplier}×`,
        'Intensitas Pengubah': `${intMod}×`,
        'Bobot Templat': `${picked.weight}`,
        ...(isStreakEvent ? { Pola: 'Beruntun (kejadian ke-2 di bulan sama)' } : {}),
        ...(cooldownTriggeredMonths > 0
          ? { 'Masa Tenang': `${cooldownTriggeredMonths} bulan berikutnya` }
          : {}),
        ...(targetPlayer ? { 'Target Pemain': targetPlayer.name } : {}),
        ...(targetAffiliate ? { 'Klub Mitra': targetAffiliate.clubName } : {}),
        Tenggat: `${formatShortIdDate(deadlineDate)} (${deadlineDays} hari)`,
      },
    };

    const instance: UnexpectedEventInstance = {
      id: eventId,
      templateId: tpl.id,
      source: 'TEMPLATE',
      isFictional: true,
      plausibilityReason: `Kejadian ini sesuai kondisi klub dan aturan kompetisi pada musim ${currentSeason.seasonYear}.`,
      title: tpl.title,
      story,
      category: tpl.category,
      severity: tpl.severity,
      gameDate: eventDate,
      deadlineDate,
      seasonYear: currentSeason.seasonYear,
      taskIds: createdTasksForEvent.map((t) => t.id),
      acknowledgedInPopup: false,
      targetPlayerId: targetPlayer?.id || null,
      targetPlayerName: targetPlayer?.name || '',
      secondaryPlayerId: null,
      secondaryPlayerName: '',
      isFollowUp: false,
      parentEventId: null,
      parentEventTitle: '',
      targetAffiliateId: targetAffiliate?.id || null,
      targetAffiliateName: targetAffiliate?.clubName || '',
      targetFacility: pickedFacility,
      missConsequenceTarget: tpl.missConsequence.target,
      missConsequenceDelta: missDelta,
      missConsequenceText: missText,
      missConsequenceApplied: false,
      completeEffectTarget: tpl.completeEffect.target,
      completeEffectDelta: completeDelta,
      completeEffectText: completeText,
      completeEffectApplied: false,
      drawDetails,
      createdAt: nowIso,
    };

    generatedEvents.push(instance);
    generatedTasks.push(...createdTasksForEvent);

    inboxEvents.push({
      id: makeUnexpectedId('evt'),
      eventType: 'UNEXPECTED_EVENT',
      gameDate: eventDate,
      seasonYear: currentSeason.seasonYear,
      title: `[${UNEXPECTED_SEVERITY_META[tpl.severity].label}] ${tpl.title}`,
      summary: `${story} (${createdTasksForEvent.length} tugas · tenggat ${formatShortIdDate(
        deadlineDate
      )})`,
      status: 'UNREAD',
      relatedTab: 'UNEXPECTED_EVENTS',
      relatedEntityId: eventId,
      drawDetails: {
        monthKey,
        baseChancePercent: settings.baseChancePercent,
        frequencyModifier: freqMod,
        uncertaintyModifier: uncMod,
        effectiveChancePercent: effectiveChance,
        lotteryRoll: drawDetails.lotteryRoll,
        randomParams: drawDetails.rolledParams,
      },
      createdAt: nowIso,
    });
  }

  if (generatedEvents.length === 0) {
    return {
      unexpectedData,
      generatedEvents: [],
      inboxEvents: [],
      changed: false,
    };
  }

  return {
    unexpectedData: {
      ...unexpectedData,
      cooldownMonthsRemaining: updatedCooldown,
      events: [...generatedEvents, ...unexpectedData.events].slice(0, 1500),
      tasks: [...generatedTasks, ...unexpectedData.tasks].slice(0, 1500),
      updatedAt: nowIso,
    },
    generatedEvents,
    inboxEvents,
    changed: true,
  };
}

export function getMonthEndDateForProcessing(monthKey: string, maxDate: string): string {
  const monthEnd = getMonthEndIso(monthKey);
  if (isValidIsoDate(maxDate) && monthEnd > maxDate.trim()) {
    return maxDate.trim();
  }
  return monthEnd;
}

export interface UnexpectedEventCandidate {
  eventId: string;
  gameDate: string;
  sliceIndex: number;
  sliceStartDate: string;
  sliceEndDate: string;
  tpl: UnexpectedEventTemplate;
  rolledCategory: UnexpectedEventCategory;
  rolledIngredients: {
    location: string;
    incident: string;
    impactType: string;
    tone: string;
  };
  followUpParent: UnexpectedEventInstance | null;
  targetPlayer: Player | null;
  secondaryPlayer: Player | null;
  targetAffiliate: AffiliateClubEntry | null;
  pickedFacility: string;
  rolledInjury: UnexpectedEventInjuryDetails | null;
  deadlineDays: number;
  medicalLevelNum: number;
  missDelta: number;
  completeDelta: number;
  missText: string;
  completeText: string;
  taskSlotsCount: number;
  drawDetailsBase: {
    monthKey: string;
    baseChancePercent: number;
    weeklyBaseChancePercent: number;
    frequencyModifier: number;
    uncertaintyModifier: number;
    intensityModifier: number;
    randomMultiplier: number;
    effectiveChancePercent: number;
    lotteryRoll: number;
    isStreakEvent: boolean;
    cooldownTriggeredMonths: number;
    cooldownTriggeredSlices: number;
    sliceIndex: number;
    sliceStartDate: string;
    sliceEndDate: string;
    templateWeight: number;
    conditionNotes: string[];
  };
}

/**
 * Mengundi kandidat Kejadian Tak Terduga untuk satu irisan 7 hari (`sliceStartDate`..`sliceEndDate`).
 * Peluang dasar per irisan = peluang bulanan dibagi 4,3.
 * Belum memutasi daftar events/tasks sehingga batas banjir bisa menyaring kandidat sebelum disimpan.
 */
export function rollUnexpectedEventCandidatesForSlice(params: {
  sliceIndex: number;
  sliceStartDate: string;
  sliceEndDate: string;
  frequency: EventEngineFrequency;
  uncertaintyLevel: EventEngineUncertaintyLevel;
  unexpectedData: UnexpectedEventsData;
  ownerData: OwnerObjectivesData;
  affiliateData: AffiliateClubsData;
  medicalData: MedicalCenterData | null;
  nutritionistData: NutritionistData | null;
  trainingData: TrainingCenterData | null;
  players: Player[];
  currentSeasonYear?: string;
  tentativePendingTasksCount: number;
  tentativeCooldownSlices: number;
}): {
  candidates: UnexpectedEventCandidate[];
  nextCooldownSlices: number;
  cooldownChanged: boolean;
} {
  const {
    sliceIndex,
    sliceStartDate,
    sliceEndDate,
    frequency,
    uncertaintyLevel,
    unexpectedData,
    ownerData,
    affiliateData,
    medicalData,
    nutritionistData,
    trainingData,
    players,
    currentSeasonYear,
    tentativePendingTasksCount,
    tentativeCooldownSlices,
  } = params;

  const settings = unexpectedData.settings;
  if (!settings.enabled || settings.baseChancePercent <= 0) {
    return {
      candidates: [],
      nextCooldownSlices: tentativeCooldownSlices,
      cooldownChanged: false,
    };
  }

  const enabledCatMap = settings.enabledCategories || DEFAULT_UNEXPECTED_ENABLED_CATEGORIES;
  const enabledCategoryList = ALL_UNEXPECTED_CATEGORIES.filter(
    (c) => enabledCatMap[c] !== false
  );
  if (enabledCategoryList.length === 0) {
    return {
      candidates: [],
      nextCooldownSlices: tentativeCooldownSlices,
      cooldownChanged: false,
    };
  }

  // Masa tenang berbasis irisan 7 hari (1–3 bulan ≈ 4–13 irisan)
  if (tentativeCooldownSlices > 0) {
    return {
      candidates: [],
      nextCooldownSlices: Math.max(0, tentativeCooldownSlices - 1),
      cooldownChanged: true,
    };
  }

  if (tentativePendingTasksCount >= settings.maxPendingTasks) {
    return {
      candidates: [],
      nextCooldownSlices: 0,
      cooldownChanged: false,
    };
  }

  const freqModMap: Record<EventEngineFrequency, number> = {
    RARE: 0.5,
    MEDIUM: 1.0,
    FREQUENT: 1.6,
  };
  const uncModMap: Record<EventEngineUncertaintyLevel, number> = {
    LOW: 0.85,
    MEDIUM: 1.0,
    HIGH: 1.15,
  };
  const freqMod = freqModMap[frequency] ?? 1.0;
  const uncMod = uncModMap[uncertaintyLevel] ?? 1.0;
  const intensityMeta = UNEXPECTED_INTENSITY_META[settings.intensity];
  const intMod = intensityMeta.chanceMultiplier;

  const weeklyBaseChancePercent =
    Math.round((settings.baseChancePercent / 4.3) * 100) / 100;
  const randomMultiplier = Math.round((0.3 + Math.random() * 1.7) * 100) / 100;
  const effectiveChance = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (settings.baseChancePercent / 4.3) *
          freqMod *
          uncMod *
          intMod *
          randomMultiplier *
          100
      ) / 100
    )
  );
  const firstRoll = Math.round(Math.random() * 10000) / 100;

  if (effectiveChance <= 0 || firstRoll >= effectiveChance) {
    return {
      candidates: [],
      nextCooldownSlices: 0,
      cooldownChanged: false,
    };
  }

  const canStreak =
    randomMultiplier >= 1.35 &&
    tentativePendingTasksCount + 1 < settings.maxPendingTasks &&
    Math.random() < Math.min(0.35, (effectiveChance / 100) * 0.6);
  const maxEventsThisSlice = canStreak ? 2 : 1;

  const maxSevRank = UNEXPECTED_SEVERITY_META[settings.maxSeverity].rank;
  const activeAffiliates = affiliateData.affiliates.filter(
    (a) => a.status === 'ACTIVE' || a.status === 'SUSPENDED'
  );
  const hasBadAffiliate = activeAffiliates.some(
    (a) => a.relationship < 55 || a.status === 'SUSPENDED'
  );

  const trustSpan = Math.max(
    1,
    ownerData.settings.trustMax - ownerData.settings.trustMin
  );
  const trustPct = ((ownerData.trustValue - ownerData.settings.trustMin) / trustSpan) * 100;

  const activeMedicalLevel = medicalData
    ? getActiveMedicalLevel(medicalData.levels, medicalData.unlockHistory)
    : null;
  const medicalLevelNum = activeMedicalLevel?.levelNumber || 0;

  const facilities = getFacilitySnapshots({
    medicalData,
    nutritionistData,
    trainingData,
  });

  const actionMap = new Map<string, UnexpectedActionCatalogItem>();
  for (const act of settings.actionCatalog) {
    actionMap.set(act.id, act);
  }

  const candidatesOut: UnexpectedEventCandidate[] = [];
  const tentativeInjuryWindows: TentativeInjuryWindow[] = [];
  let runningPending = tentativePendingTasksCount;
  let updatedCooldown = 0;

  for (let slot = 0; slot < maxEventsThisSlice; slot++) {
    if (runningPending >= settings.maxPendingTasks) break;
    if (updatedCooldown > 0) break;

    const isStreakEvent = slot > 0;
    const conditionNotes: string[] = [];
    if (trustPct < 45) {
      conditionNotes.push(
        `Kepercayaan owner rendah (${Math.round(trustPct)}%) memperbesar bobot kejadian bertekanan.`
      );
    } else if (trustPct >= 70) {
      conditionNotes.push(
        `Kepercayaan owner tinggi (${Math.round(trustPct)}%) memperbesar bobot peluang positif.`
      );
    }
    if (hasBadAffiliate) {
      conditionNotes.push(
        'Hubungan klub afiliasi kurang baik, memengaruhi bobot kejadian mitra.'
      );
    }
    if (medicalLevelNum > 0) {
      conditionNotes.push(
        `Medical Center Level ${medicalLevelNum} memperingan risiko dan dampak cedera.`
      );
    }

    const spanDays = Math.max(0, diffDaysIso(sliceStartDate, sliceEndDate));
    const eventDate = addDaysIso(sliceStartDate, randomInt(0, spanDays));

    const hasUninjuredPlayer = players.some(
      (p) =>
        !isPlayerCurrentlyInjuredOnDate(
          p.id,
          eventDate,
          medicalData,
          tentativeInjuryWindows
        )
    );
    const hasEligibleInjuryCatalog = getEligibleInjuryCatalogPool(settings).length > 0;
    const canRollInjuryEvent = hasUninjuredPlayer && hasEligibleInjuryCatalog;

    const baseUsableTemplates = (settings.templates || []).filter((tpl) => {
      if (!tpl.enabled) return false;
      if (UNEXPECTED_SEVERITY_META[tpl.severity].rank > maxSevRank) return false;
      if (tpl.requiresAffiliate && activeAffiliates.length === 0) return false;
      if (tpl.isInjuryRelated && !canRollInjuryEvent) return false;
      if (!tpl.tasks || tpl.tasks.length === 0) return false;
      const hasUsableTask = tpl.tasks.some((ts) => {
        const act = actionMap.get(ts.actionId);
        if (!act || !act.enabled) return false;
        const needsPlayer =
          act.actionType === 'SELL_PLAYER' ||
          act.actionType === 'LOAN_OUT_PLAYER' ||
          act.actionType === 'ADJUST_PLAYER_CONTRACT' ||
          act.actionType === 'MUST_PLAY_PLAYER' ||
          act.actionType === 'BENCH_PLAYER' ||
          act.actionType === 'ADJUST_INJURY_DURATION' ||
          act.actionType === 'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL' ||
          act.actionType === 'PLAYER_UNAVAILABLE_DAYS';
        if (needsPlayer && players.length === 0) return false;
        return true;
      });
      return hasUsableTask;
    });

    const catFiltered = baseUsableTemplates.filter(
      (tpl) => enabledCatMap[tpl.category] !== false
    );
    const effectiveTemplates =
      catFiltered.length > 0
        ? catFiltered
        : settings.useAiForEvents
        ? baseUsableTemplates
        : [];

    const pool = effectiveTemplates.map((tpl) => {
      let w = 10;
      const sevRank = UNEXPECTED_SEVERITY_META[tpl.severity].rank;

      if (settings.intensity === 'LIGHT') {
        w *= sevRank === 1 ? 1.6 : sevRank === 2 ? 1.0 : 0.55;
      } else if (settings.intensity === 'HEAVY') {
        w *= sevRank >= 3 ? 1.45 : 0.9;
      } else if (settings.intensity === 'BRUTAL') {
        w *= sevRank >= 3 ? 2.0 : 0.7;
      }

      if (trustPct < 45) {
        w *= tpl.isPressure ? 2.1 : 0.65;
      } else if (trustPct >= 70) {
        w *= tpl.isPressure ? 0.75 : 1.55;
      }

      if (tpl.requiresAffiliate && hasBadAffiliate) {
        w *= 1.65;
      }

      if (tpl.isInjuryRelated && medicalLevelNum > 0) {
        w *= Math.max(0.35, 1 - medicalLevelNum * 0.15);
      }

      return {
        tpl,
        weight: Math.round(w * 100) / 100,
        note: `${tpl.title} (bobot ${Math.round(w * 10) / 10})`,
      };
    });

    if (pool.length === 0) break;

    const picked = pickWeightedTemplate(pool);
    const tpl = picked.tpl;

    const usableTaskSpecs = tpl.tasks
      .slice(0, 3)
      .filter((spec) => {
        const act = actionMap.get(spec.actionId);
        return Boolean(act && act.enabled);
      });
    if (usableTaskSpecs.length === 0) continue;

    const deadlineDays = randomInt(tpl.minDeadlineDays, tpl.maxDeadlineDays);

    let rolledIngredients = rollRandomStoryIngredients(settings);
    const rolledCategory: UnexpectedEventCategory = settings.useAiForEvents
      ? pickRandom(enabledCategoryList)
      : tpl.category;

    const injuryTriggerByIngredients =
      settings.useAiForEvents &&
      canRollInjuryEvent &&
      ['SQUAD', 'MATCH', 'OFF_PITCH', 'COMMUNITY_EVENTS', 'TRAVEL_LOGISTICS'].includes(
        rolledCategory
      ) &&
      (rolledIngredients.impactType.toLowerCase().includes('cedera') ||
        (rolledIngredients.incident.toLowerCase().includes('terpeleset') &&
          Math.random() < 0.6));

    const isInjuryEvent =
      (tpl.isInjuryRelated || injuryTriggerByIngredients) && canRollInjuryEvent;

    if (!isInjuryEvent && rolledIngredients.impactType.toLowerCase().includes('cedera')) {
      rolledIngredients = {
        ...rolledIngredients,
        impactType: 'disiplin atau evaluasi rotasi',
      };
    }

    const followUpParent = pickFollowUpParentEvent({
      events: unexpectedData.events,
      eventDate,
      followUpChancePercent: settings.followUpChancePercent ?? 25,
    });

    const { primary: targetPlayer, secondary: secondaryPlayer } =
      pickTargetPlayersUnbiased({
        tpl,
        players,
        medicalData,
        eventDate,
        currentSeasonYear,
        excludeInjured: isInjuryEvent,
        extraInjuryWindows: tentativeInjuryWindows,
      });

    if (isInjuryEvent && !targetPlayer) {
      continue;
    }

    let rolledInjury: UnexpectedEventInjuryDetails | null = null;
    if (isInjuryEvent && targetPlayer) {
      const cause = resolveInjuryCauseForEvent(rolledCategory, tpl.id);
      rolledInjury = rollCatalogInjuryDetails({
        settings,
        medicalData,
        cause,
        maxSeverity: settings.maxSeverity,
        eventDate,
      });
      if (rolledInjury && isValidIsoDate(rolledInjury.newReturnDate)) {
        tentativeInjuryWindows.push({
          playerId: targetPlayer.id,
          startDate: rolledInjury.injuryDate || eventDate,
          endDate: rolledInjury.newReturnDate,
        });
      }
    }

    const targetAffiliate =
      activeAffiliates.length > 0 ? pickRandom(activeAffiliates) : null;

    const firstSpecDir = tpl.tasks[0]?.directionOverride || 'BOTH';
    const eligibleFacilities =
      firstSpecDir === 'DOWN'
        ? facilities.filter((f) => f.currentLevel > 0)
        : firstSpecDir === 'UP'
        ? facilities.filter((f) => f.currentLevel < f.maxLevel)
        : facilities;
    const pickedFacility =
      (eligibleFacilities.length > 0
        ? pickRandom(eligibleFacilities)
        : pickRandom(facilities))?.name || 'Training Camp';

    let cooldownTriggeredSlices = 0;
    let cooldownTriggeredMonths = 0;
    if (tpl.severity === 'HEAVY' || tpl.severity === 'BRUTAL') {
      cooldownTriggeredSlices = randomInt(4, 13);
      cooldownTriggeredMonths = Math.ceil(cooldownTriggeredSlices / 4.3);
      updatedCooldown = cooldownTriggeredSlices;
    }

    const missDelta =
      tpl.missConsequence.target !== 'NONE'
        ? randomInt(tpl.missConsequence.minDelta, tpl.missConsequence.maxDelta)
        : 0;
    const completeDelta =
      tpl.completeEffect.target !== 'NONE'
        ? randomInt(tpl.completeEffect.minDelta, tpl.completeEffect.maxDelta)
        : 0;

    const missText =
      tpl.missConsequence.target === 'OWNER_TRUST' && missDelta !== 0
        ? `Kepercayaan owner ${formatTrustDelta(missDelta)}`
        : tpl.missConsequence.target === 'AFFILIATE_RELATIONSHIP' && missDelta !== 0
        ? `Hubungan ${targetAffiliate?.clubName || 'afiliasi'} ${
            missDelta >= 0 ? `+${missDelta}` : missDelta
          }`
        : tpl.missConsequence.description || 'Tidak ada penalti meter';

    const completeText =
      tpl.completeEffect.target === 'OWNER_TRUST' && completeDelta !== 0
        ? `Kepercayaan owner ${formatTrustDelta(completeDelta)}`
        : tpl.completeEffect.target === 'AFFILIATE_RELATIONSHIP' && completeDelta !== 0
        ? `Hubungan ${targetAffiliate?.clubName || 'afiliasi'} ${
            completeDelta >= 0 ? `+${completeDelta}` : completeDelta
          }`
        : tpl.completeEffect.description || '';

    candidatesOut.push({
      eventId: makeUnexpectedId('uevt'),
      gameDate: eventDate,
      sliceIndex,
      sliceStartDate,
      sliceEndDate,
      tpl,
      rolledCategory,
      rolledIngredients,
      followUpParent,
      targetPlayer,
      secondaryPlayer,
      targetAffiliate,
      pickedFacility,
      rolledInjury,
      deadlineDays,
      medicalLevelNum,
      missDelta,
      completeDelta,
      missText,
      completeText,
      taskSlotsCount: rolledInjury ? 1 : usableTaskSpecs.length,
      drawDetailsBase: {
        monthKey: eventDate.slice(0, 7),
        baseChancePercent: settings.baseChancePercent,
        weeklyBaseChancePercent,
        frequencyModifier: freqMod,
        uncertaintyModifier: uncMod,
        intensityModifier: intMod,
        randomMultiplier,
        effectiveChancePercent: effectiveChance,
        lotteryRoll: isStreakEvent
          ? Math.round(firstRoll * 0.7 * 100) / 100
          : firstRoll,
        isStreakEvent,
        cooldownTriggeredMonths,
        cooldownTriggeredSlices,
        sliceIndex,
        sliceStartDate,
        sliceEndDate,
        templateWeight: picked.weight,
        conditionNotes,
      },
    });

    runningPending += rolledInjury ? 1 : usableTaskSpecs.length;
  }

  return {
    candidates: candidatesOut,
    nextCooldownSlices: updatedCooldown,
    cooldownChanged: updatedCooldown > 0,
  };
}

/**
 * Mewujudkan kandidat Kejadian Tak Terduga terpilih (setelah lolos batas banjir)
 * memakai templat lokal secara langsung.
 */
export function materializeUnexpectedEventCandidate(params: {
  candidate: UnexpectedEventCandidate;
  unexpectedData: UnexpectedEventsData;
  newGameDate: string;
  minTaskDeadlineDays: number;
  currentSeason: Season;
  aiFallbackReason?: string;
}): {
  unexpectedData: UnexpectedEventsData;
  instance: UnexpectedEventInstance;
  inboxItem: EventInboxItem;
} | null {
  const {
    candidate,
    unexpectedData,
    newGameDate,
    minTaskDeadlineDays,
    currentSeason,
    aiFallbackReason,
  } = params;
  const settings = unexpectedData.settings;
  const currentPending = unexpectedData.tasks.filter((t) => t.status === 'PENDING').length;
  if (currentPending >= settings.maxPendingTasks) {
    return null;
  }

  const effectiveMinDays = Math.max(
    1,
    Math.round(minTaskDeadlineDays || settings.minTaskDeadlineDays || 14)
  );
  const rawDeadlineDate = addDaysIso(candidate.gameDate, candidate.deadlineDays);
  const deadlineDate = clampDeadlineToMinimum(
    rawDeadlineDate,
    newGameDate,
    effectiveMinDays
  );

  const actionMap = new Map<string, UnexpectedActionCatalogItem>();
  for (const act of settings.actionCatalog) {
    actionMap.set(act.id, act);
  }

  const injuryLabelFull = candidate.rolledInjury
    ? formatUnexpectedInjuryDisplay(candidate.rolledInjury)
    : '';

  const nowIso = new Date().toISOString();
  const createdTasksForEvent: UnexpectedEventTask[] = [];
  const summaryVars = {
    pemain: candidate.targetPlayer?.name || 'pemain skuad',
    jumlah: '',
    tenggat: formatGameDateLabel(deadlineDate),
    fasilitas: candidate.pickedFacility,
    klub_afiliasi: candidate.targetAffiliate?.clubName || 'klub mitra',
    formasi: '4-3-3 Holding',
    durasi: candidate.rolledInjury
      ? `${candidate.rolledInjury.originalDurationDays} hari`
      : '14 hari',
    cedera_lengkap: injuryLabelFull || 'cedera ringan',
    menit: '60',
    laga: '3',
  };

  if (candidate.rolledInjury) {
    const injAction =
      actionMap.get('uact_injury_duration') ||
      actionMap.get('uact_player_unavailable') ||
      settings.actionCatalog.find(
        (a) =>
          a.actionType === 'ADJUST_INJURY_DURATION' ||
          a.actionType === 'PLAYER_UNAVAILABLE_DAYS'
      ) ||
      settings.actionCatalog[0];
    if (injAction) {
      const built = buildConcreteTask({
        spec: {
          id: `inj_spec_${Date.now()}`,
          actionId: injAction.id,
          directionOverride: 'UP',
          minValueOverride: candidate.rolledInjury.newDurationDays,
          maxValueOverride: candidate.rolledInjury.newDurationDays,
          secondaryMinOverride: null,
          secondaryMaxOverride: null,
          labelOverride: '',
        },
        action: injAction,
        eventId: candidate.eventId,
        eventTitle: candidate.tpl.title,
        category: candidate.tpl.category,
        severity: candidate.tpl.severity,
        eventDate: candidate.gameDate,
        deadlineDate,
        seasonYear: currentSeason.seasonYear,
        targetPlayer: candidate.targetPlayer,
        targetAffiliate: candidate.targetAffiliate,
        targetFacility: candidate.pickedFacility,
        medicalLevelNum: candidate.medicalLevelNum,
        isInjuryRelated: true,
        rolledInjury: candidate.rolledInjury,
        nowIso,
      });
      createdTasksForEvent.push(built.task);
    }
  } else {
    for (const spec of candidate.tpl.tasks.slice(0, 3)) {
      const action = actionMap.get(spec.actionId);
      if (!action || !action.enabled) continue;
      const built = buildConcreteTask({
        spec,
        action,
        eventId: candidate.eventId,
        eventTitle: candidate.tpl.title,
        category: candidate.tpl.category,
        severity: candidate.tpl.severity,
        eventDate: candidate.gameDate,
        deadlineDate,
        seasonYear: currentSeason.seasonYear,
        targetPlayer: candidate.targetPlayer,
        targetAffiliate: candidate.targetAffiliate,
        targetFacility: candidate.pickedFacility,
        medicalLevelNum: candidate.medicalLevelNum,
        isInjuryRelated: candidate.tpl.isInjuryRelated,
        nowIso,
      });
      createdTasksForEvent.push(built.task);
      if (built.summaryAmount && !summaryVars.jumlah) summaryVars.jumlah = built.summaryAmount;
      if (built.summaryForm) summaryVars.formasi = built.summaryForm;
      if (built.summaryDur) summaryVars.durasi = built.summaryDur;
      if (built.summaryMin) summaryVars.menit = built.summaryMin;
      if (built.summaryMatches) summaryVars.laga = built.summaryMatches;
    }
  }

  if (createdTasksForEvent.length === 0) return null;

  let story = interpolateStory(candidate.tpl.storyTemplate, summaryVars);
  if (
    candidate.rolledInjury &&
    !candidate.tpl.storyTemplate.includes('{cedera_lengkap}')
  ) {
    story = `${
      candidate.targetPlayer?.name || 'Pemain'
    } mengalami ${injuryLabelFull} (${
      UNEXPECTED_INJURY_CAUSE_LABELS[candidate.rolledInjury.cause]
    }). Terapkan durasi cedera menjadi ${
      candidate.rolledInjury.newDurationDays
    } hari di game sebelum ${formatGameDateLabel(deadlineDate)}.`;
  }
  const d = candidate.drawDetailsBase;
  const ing = candidate.rolledIngredients;

  const rolledParams: Record<string, string> = {
    Sumber: 'Templat Lokal (Fiksi)',
    Kategori: UNEXPECTED_CATEGORY_META[candidate.tpl.category].label,
    Keparahan: UNEXPECTED_SEVERITY_META[candidate.tpl.severity].label,
    'Irisan 7 Hari': `Irisan #${d.sliceIndex} (${formatGameDateLabel(
      d.sliceStartDate
    )} – ${formatGameDateLabel(d.sliceEndDate)})`,
    'Peluang Mingguan': `${d.weeklyBaseChancePercent}%/7hr (${d.baseChancePercent}% ÷ 4,3)`,
    'Faktor Acak': `${d.randomMultiplier}×`,
    'Intensitas Pengubah': `${d.intensityModifier}×`,
    'Bobot Templat': `${d.templateWeight}`,
    Lokasi: ing.location,
    Kejadian: ing.incident,
    Dampak: ing.impactType,
    Nada: ing.tone,
    ...(candidate.rolledInjury
      ? {
          Cedera: injuryLabelFull,
          Penyebab: UNEXPECTED_INJURY_CAUSE_LABELS[candidate.rolledInjury.cause],
          'Durasi Akhir': `${candidate.rolledInjury.newDurationDays} hari (hemat ${candidate.rolledInjury.daysSaved} hr)`,
          'Tanggal Kembali': formatShortIdDate(candidate.rolledInjury.newReturnDate),
        }
      : {}),
    ...(d.isStreakEvent ? { Pola: 'Beruntun (kejadian ke-2 di irisan sama)' } : {}),
    ...(d.cooldownTriggeredSlices > 0
      ? {
          'Masa Tenang': `${d.cooldownTriggeredSlices} irisan 7 hari (~${d.cooldownTriggeredMonths} bln)`,
        }
      : {}),
    ...(candidate.targetPlayer ? { 'Target Pemain': candidate.targetPlayer.name } : {}),
    ...(candidate.targetAffiliate
      ? { 'Klub Mitra': candidate.targetAffiliate.clubName }
      : {}),
    Tenggat: `${formatGameDateLabel(deadlineDate)} (${diffDaysIso(
      candidate.gameDate,
      deadlineDate
    )} hari dari kejadian)`,
    ...(aiFallbackReason ? { 'Catatan Fallback': aiFallbackReason } : {}),
  };

  const drawDetails: UnexpectedEventDrawDetails = {
    monthKey: d.monthKey,
    baseChancePercent: d.baseChancePercent,
    weeklyBaseChancePercent: d.weeklyBaseChancePercent,
    frequencyModifier: d.frequencyModifier,
    uncertaintyModifier: d.uncertaintyModifier,
    intensityModifier: d.intensityModifier,
    randomMultiplier: d.randomMultiplier,
    effectiveChancePercent: d.effectiveChancePercent,
    lotteryRoll: d.lotteryRoll,
    isStreakEvent: d.isStreakEvent,
    cooldownTriggeredMonths: d.cooldownTriggeredMonths,
    cooldownTriggeredSlices: d.cooldownTriggeredSlices,
    sliceIndex: d.sliceIndex,
    sliceStartDate: d.sliceStartDate,
    sliceEndDate: d.sliceEndDate,
    templateWeight: d.templateWeight,
    conditionNotes: d.conditionNotes,
    rolledParams,
    rolledLocation: ing.location,
    rolledIncident: ing.incident,
    rolledImpactType: ing.impactType,
    rolledTone: ing.tone,
    aiSource: 'TEMPLATE',
    ...(aiFallbackReason ? { aiFallbackReason } : {}),
  };

  const plausibilityReason = `Kejadian ${UNEXPECTED_CATEGORY_META[
    candidate.tpl.category
  ].label.toLowerCase()} ini wajar terjadi di dinamika klub musim ${currentSeason.seasonYear}.`;

  const instance: UnexpectedEventInstance = {
    id: candidate.eventId,
    templateId: candidate.tpl.id,
    source: 'TEMPLATE',
    isFictional: true,
    plausibilityReason,
    title: candidate.tpl.title,
    story,
    category: candidate.tpl.category,
    severity: candidate.tpl.severity,
    gameDate: candidate.gameDate,
    deadlineDate,
    seasonYear: currentSeason.seasonYear,
    taskIds: createdTasksForEvent.map((t) => t.id),
    acknowledgedInPopup: false,
    targetPlayerId: candidate.targetPlayer?.id || null,
    targetPlayerName: candidate.targetPlayer?.name || '',
    secondaryPlayerId: null,
    secondaryPlayerName: '',
    isFollowUp: false,
    parentEventId: null,
    parentEventTitle: '',
    targetAffiliateId: candidate.targetAffiliate?.id || null,
    targetAffiliateName: candidate.targetAffiliate?.clubName || '',
    targetFacility: candidate.pickedFacility,
    injuryDetails: candidate.rolledInjury || null,
    missConsequenceTarget: candidate.tpl.missConsequence.target,
    missConsequenceDelta: candidate.missDelta,
    missConsequenceText: candidate.missText,
    missConsequenceApplied: false,
    completeEffectTarget: candidate.tpl.completeEffect.target,
    completeEffectDelta: candidate.completeDelta,
    completeEffectText: candidate.completeText,
    completeEffectApplied: false,
    drawDetails,
    createdAt: nowIso,
  };

  const inboxItem: EventInboxItem = {
    id: makeUnexpectedId('evt'),
    eventType: 'UNEXPECTED_EVENT',
    gameDate: candidate.gameDate,
    seasonYear: currentSeason.seasonYear,
    title: `[${UNEXPECTED_SEVERITY_META[candidate.tpl.severity].label}] ${candidate.tpl.title}`,
    summary: `${story} (${createdTasksForEvent.length} tugas · tenggat ${formatGameDateLabel(
      deadlineDate
    )})`,
    status: 'UNREAD',
    relatedTab: 'UNEXPECTED_EVENTS',
    relatedEntityId: candidate.eventId,
    drawDetails: {
      monthKey: d.monthKey,
      baseChancePercent: d.baseChancePercent,
      frequencyModifier: d.frequencyModifier,
      uncertaintyModifier: d.uncertaintyModifier,
      effectiveChancePercent: d.effectiveChancePercent,
      weeklyChancePercent: d.weeklyBaseChancePercent,
      lotteryRoll: d.lotteryRoll,
      sliceIndex: d.sliceIndex,
      sliceStartDate: d.sliceStartDate,
      sliceEndDate: d.sliceEndDate,
      randomParams: rolledParams,
    },
    createdAt: nowIso,
  };

  const nextCooldownSlices =
    d.cooldownTriggeredSlices > 0
      ? Math.max(unexpectedData.cooldownSlicesRemaining || 0, d.cooldownTriggeredSlices)
      : unexpectedData.cooldownSlicesRemaining || 0;

  return {
    unexpectedData: {
      ...unexpectedData,
      cooldownSlicesRemaining: nextCooldownSlices,
      cooldownMonthsRemaining:
        nextCooldownSlices > 0 ? Math.ceil(nextCooldownSlices / 4.3) : 0,
      events: [instance, ...unexpectedData.events].slice(0, 1500),
      tasks: [...createdTasksForEvent, ...unexpectedData.tasks].slice(0, 1500),
      updatedAt: nowIso,
    },
    instance,
    inboxItem,
  };
}

/**
 * Mencoba membangkitkan cerita & tugas terstruktur via Gemini server-side berdasarkan bahan acak
 * yang sudah diundi kode. Jika AI dimatikan, gagal, atau tidak valid, otomatis fallback ke templat lokal.
 */
export async function materializeUnexpectedEventCandidateAsync(params: {
  candidate: UnexpectedEventCandidate;
  unexpectedData: UnexpectedEventsData;
  ownerData: OwnerObjectivesData;
  assistantData: AssistantObjectivesData;
  affiliateData: AffiliateClubsData;
  medicalData: MedicalCenterData | null;
  nutritionistData: NutritionistData | null;
  trainingData: TrainingCenterData | null;
  players: Player[];
  currentSave: CareerSave;
  currentSeason: Season;
  newGameDate: string;
  minTaskDeadlineDays: number;
}): Promise<{
  unexpectedData: UnexpectedEventsData;
  instance: UnexpectedEventInstance;
  inboxItem: EventInboxItem;
} | null> {
  const {
    candidate,
    unexpectedData,
    ownerData,
    assistantData,
    affiliateData,
    medicalData,
    nutritionistData,
    trainingData,
    players,
    currentSave,
    currentSeason,
    newGameDate,
    minTaskDeadlineDays,
  } = params;

  const settings = unexpectedData.settings;
  const currentPending = unexpectedData.tasks.filter((t) => t.status === 'PENDING').length;
  if (currentPending >= settings.maxPendingTasks) {
    return null;
  }

  if (!settings.useAiForEvents) {
    return materializeUnexpectedEventCandidate({
      candidate,
      unexpectedData,
      newGameDate,
      minTaskDeadlineDays,
      currentSeason,
    });
  }

  const effectiveMinDays = Math.max(
    1,
    Math.round(minTaskDeadlineDays || settings.minTaskDeadlineDays || 14)
  );
  const rawDeadlineDate = addDaysIso(candidate.gameDate, candidate.deadlineDays);
  const deadlineDate = clampDeadlineToMinimum(
    rawDeadlineDate,
    newGameDate,
    effectiveMinDays
  );

  const useNames = settings.usePlayerNames !== false;
  const aliasMap = new Map<string, string>();
  players.forEach((p, idx) => {
    aliasMap.set(p.id, `Pemain #${idx + 1} (${p.position})`);
  });

  const formatPlayerPromptRef = (p: Player | null, roleTag: string): string => {
    if (!p) return '';
    const age = resolvePlayerNumericAge(p, candidate.gameDate);
    const tenure = computePlayerTenureLabel(p, currentSeason.seasonYear);
    const label = useNames ? p.name : aliasMap.get(p.id) || roleTag;
    return `${label} [${p.position}, ${age ?? '?'} thn, ${p.status}, ${tenure}]`;
  };

  const primaryLabel = candidate.targetPlayer
    ? useNames
      ? candidate.targetPlayer.name
      : aliasMap.get(candidate.targetPlayer.id) || 'Pemain A'
    : '';
  const secondaryLabel = candidate.secondaryPlayer
    ? useNames
      ? candidate.secondaryPlayer.name
      : aliasMap.get(candidate.secondaryPlayer.id) || 'Pemain B'
    : '';

  const enabledCatList = ALL_UNEXPECTED_CATEGORIES.filter(
    (c) => (settings.enabledCategories || DEFAULT_UNEXPECTED_ENABLED_CATEGORIES)[c] !== false
  );

  const availableSlots = candidate.rolledInjury
    ? 1
    : Math.max(1, Math.min(3, settings.maxPendingTasks - currentPending));
  const enabledCatalog = (settings.actionCatalog || []).filter((a) => {
    if (!a.enabled) return false;
    if (candidate.rolledInjury) {
      return (
        a.actionType === 'ADJUST_INJURY_DURATION' ||
        a.actionType === 'PLAYER_UNAVAILABLE_DAYS'
      );
    }
    if (a.actionType === 'ADJUST_INJURY_DURATION') {
      return false;
    }
    const needsPlayer = [
      'SELL_PLAYER',
      'LOAN_OUT_PLAYER',
      'ADJUST_PLAYER_CONTRACT',
      'MUST_PLAY_PLAYER',
      'BENCH_PLAYER',
      'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL',
      'PLAYER_UNAVAILABLE_DAYS',
    ].includes(a.actionType);
    if (needsPlayer && !candidate.targetPlayer) return false;
    return true;
  });

  if (enabledCatalog.length === 0) {
    return materializeUnexpectedEventCandidate({
      candidate,
      unexpectedData,
      newGameDate,
      minTaskDeadlineDays,
      currentSeason,
      aiFallbackReason: 'Tidak ada aksi katalog yang memenuhi syarat pemain.',
    });
  }

  const facilities = getFacilitySnapshots({
    medicalData,
    nutritionistData,
    trainingData,
  });

  const affiliatesList = affiliateData.affiliates
    .filter((a) => a.status === 'ACTIVE' || a.status === 'SUSPENDED')
    .slice(0, 6)
    .map((a) => `${a.clubName} (Hubungan ${a.relationship}, ${a.status})`);

  const activeObjectivesList = [
    ...ownerData.objectives
      .filter((o) => o.status === 'ACTIVE')
      .slice(0, 4)
      .map((o) => `[Owner] ${o.title}`),
    ...assistantData.objectives
      .filter((o) => o.status === 'ACTIVE')
      .slice(0, 4)
      .map((o) => `[Asisten] ${o.title}`),
  ];

  const recentEventsList = unexpectedData.events.slice(0, 8).map((ev) => {
    const pRef = ev.targetPlayerName
      ? useNames
        ? ev.targetPlayerName
        : 'seorang pemain'
      : 'skuad';
    return `[${ev.gameDate}] ${ev.title} (${UNEXPECTED_CATEGORY_META[ev.category].label}, ${pRef})`;
  });

  const followUpPayload = candidate.followUpParent
    ? {
        id: candidate.followUpParent.id,
        title: candidate.followUpParent.title,
        category: candidate.followUpParent.category,
        gameDate: candidate.followUpParent.gameDate,
        story: useNames
          ? candidate.followUpParent.story
          : 'Kejadian sebelumnya yang melibatkan pemain/staf klub.',
      }
    : null;

  const squadSummary = players
    .slice(0, 28)
    .map((p, idx) => formatPlayerPromptRef(p, `Pemain #${idx + 1}`));

  const contextSummaryText = `${currentSave.club} (${currentSave.league}, Musim ${
    currentSeason.seasonYear
  }) · Trust ${ownerData.trustValue} · ${players.length} pemain (${
    useNames ? 'dengan nama' : 'anonim'
  }) · ${recentEventsList.length} memori kejadian${
    followUpPayload ? ` · lanjutan dari "${followUpPayload.title}"` : ''
  }${candidate.rolledInjury ? ` · cedera: ${candidate.rolledInjury.nameEn}` : ''}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 165000);

  try {
    const response = await fetch('/api/unexpected-events/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        club: currentSave.club,
        league: currentSave.league,
        seasonYear: currentSeason.seasonYear,
        eventDate: candidate.gameDate,
        deadlineDate,
        rolledCategory: candidate.rolledCategory,
        enabledCategories: enabledCatList,
        maxSeverity: settings.maxSeverity,
        intensity: settings.intensity,
        creativity: settings.aiCreativity || 'HIGH',
        usePlayerNames: useNames,
        maxTaskSlots: availableSlots,
        rolledIngredients: candidate.rolledIngredients,
        rolledInjury: candidate.rolledInjury
          ? {
              nameEn: candidate.rolledInjury.nameEn,
              nameId: candidate.rolledInjury.nameId,
              originalDurationDays: candidate.rolledInjury.originalDurationDays,
              newDurationDays: candidate.rolledInjury.newDurationDays,
              daysSaved: candidate.rolledInjury.daysSaved,
              cause: candidate.rolledInjury.cause,
              causeLabel: UNEXPECTED_INJURY_CAUSE_LABELS[candidate.rolledInjury.cause],
              injuryTypeName: candidate.rolledInjury.injuryTypeName,
              displayLabel: formatUnexpectedInjuryDisplay(candidate.rolledInjury),
            }
          : null,
        targetPlayer: candidate.targetPlayer
          ? {
              label: primaryLabel,
              position: candidate.targetPlayer.position,
              age: resolvePlayerNumericAge(candidate.targetPlayer, candidate.gameDate),
              status: candidate.targetPlayer.status,
              category: candidate.targetPlayer.category,
            }
          : null,
        secondaryPlayer: candidate.secondaryPlayer
          ? {
              label: secondaryLabel,
              position: candidate.secondaryPlayer.position,
              age: resolvePlayerNumericAge(candidate.secondaryPlayer, candidate.gameDate),
              status: candidate.secondaryPlayer.status,
              category: candidate.secondaryPlayer.category,
            }
          : null,
        pickedFacility: candidate.pickedFacility,
        targetAffiliateName: candidate.targetAffiliate?.clubName || '',
        ownerTrust: {
          value: ownerData.trustValue,
          min: ownerData.settings.trustMin,
          max: ownerData.settings.trustMax,
        },
        affiliates: affiliatesList,
        facilities: facilities.map(
          (f) => `${f.name} Lv ${f.currentLevel}/${f.maxLevel}`
        ),
        activeObjectives: activeObjectivesList,
        squadSummary,
        recentEvents: recentEventsList,
        followUpEvent: followUpPayload,
        actionCatalog: enabledCatalog,
      }),
    });
    window.clearTimeout(timeoutId);

    if (!response.ok) {
      return materializeUnexpectedEventCandidate({
        candidate,
        unexpectedData,
        newGameDate,
        minTaskDeadlineDays,
        currentSeason,
        aiFallbackReason: `Server merespons HTTP ${response.status}.`,
      });
    }

    const payload = await response.json();
    if (!payload?.success || !payload?.event) {
      return materializeUnexpectedEventCandidate({
        candidate,
        unexpectedData,
        newGameDate,
        minTaskDeadlineDays,
        currentSeason,
        aiFallbackReason: String(payload?.reason || 'AI beralih ke templat lokal.'),
      });
    }

    const aiEv = payload.event;
    const actionMap = new Map<string, UnexpectedActionCatalogItem>();
    for (const act of enabledCatalog) {
      actionMap.set(act.id, act);
    }

    // Jika mode anonim aktif, pastikan nama asli skuad tidak bocor ke teks AI
    const sanitizeAnonymousText = (txt: string): string => {
      if (useNames) return String(txt || '').trim();
      let out = String(txt || '').trim();
      for (const p of players) {
        const cleanName = String(p.name || '').trim();
        if (cleanName.length >= 3) {
          const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          out = out.replace(new RegExp(escaped, 'gi'), 'pemain tersebut');
        }
      }
      return out;
    };

    const finalTitle = sanitizeAnonymousText(aiEv.title);
    const finalStory = sanitizeAnonymousText(aiEv.story);
    const finalReason = sanitizeAnonymousText(aiEv.reason);
    const finalSeverity = (
      ['LIGHT', 'MEDIUM', 'HEAVY', 'BRUTAL'].includes(aiEv.severity)
        ? aiEv.severity
        : candidate.tpl.severity
    ) as UnexpectedEventSeverity;
    const finalCategory = (
      ALL_UNEXPECTED_CATEGORIES.includes(aiEv.category)
        ? aiEv.category
        : candidate.rolledCategory
    ) as UnexpectedEventCategory;

    const nowIso = new Date().toISOString();
    const createdTasksForEvent: UnexpectedEventTask[] = [];
    const aiTasksInput = Array.isArray(aiEv.tasks) ? aiEv.tasks.slice(0, availableSlots) : [];

    if (candidate.rolledInjury) {
      const injAct =
        actionMap.get('uact_injury_duration') ||
        actionMap.get('uact_player_unavailable') ||
        enabledCatalog[0];
      if (injAct) {
        const built = buildConcreteTask({
          spec: {
            id: 'ai_inj_spec_0',
            actionId: injAct.id,
            directionOverride: 'UP',
            minValueOverride: candidate.rolledInjury.newDurationDays,
            maxValueOverride: candidate.rolledInjury.newDurationDays,
            secondaryMinOverride: null,
            secondaryMaxOverride: null,
            labelOverride: '',
          },
          action: injAct,
          eventId: candidate.eventId,
          eventTitle: finalTitle,
          category: finalCategory,
          severity: finalSeverity,
          eventDate: candidate.gameDate,
          deadlineDate,
          seasonYear: currentSeason.seasonYear,
          targetPlayer: candidate.targetPlayer,
          targetAffiliate: candidate.targetAffiliate,
          targetFacility: candidate.pickedFacility,
          medicalLevelNum: candidate.medicalLevelNum,
          isInjuryRelated: true,
          rolledInjury: candidate.rolledInjury,
          nowIso,
        });
        createdTasksForEvent.push(built.task);
      }
    } else {
      for (let i = 0; i < aiTasksInput.length; i++) {
        const tSpec = aiTasksInput[i];
        const act = actionMap.get(String(tSpec.actionId || ''));
        if (!act) continue;

        const chosenPlayer =
          i === 1 && candidate.secondaryPlayer
            ? candidate.secondaryPlayer
            : candidate.targetPlayer;

        const primaryClamped = Math.max(
          act.minValue,
          Math.min(act.maxValue, Math.round(Number(tSpec.primaryValue) || act.minValue))
        );
        const secClamped =
          act.secondaryMinValue !== null && act.secondaryMaxValue !== null
            ? Math.max(
                act.secondaryMinValue,
                Math.min(
                  act.secondaryMaxValue,
                  Math.round(Number(tSpec.secondaryValue) || act.secondaryMinValue)
                )
              )
            : null;

        let chosenDir: UnexpectedActionDirection = act.direction;
        if (act.direction === 'BOTH') {
          chosenDir = tSpec.direction === 'UP' || tSpec.direction === 'DOWN' ? tSpec.direction : 'DOWN';
        }

        const taskSpec: UnexpectedTemplateTaskSpec = {
          id: `ai_spec_${i}`,
          actionId: act.id,
          directionOverride: chosenDir,
          minValueOverride: primaryClamped,
          maxValueOverride: primaryClamped,
          secondaryMinOverride: secClamped,
          secondaryMaxOverride: secClamped,
          labelOverride: sanitizeAnonymousText(String(tSpec.instructionText || '')),
        };

        const built = buildConcreteTask({
          spec: taskSpec,
          action: act,
          eventId: candidate.eventId,
          eventTitle: finalTitle,
          category: finalCategory,
          severity: finalSeverity,
          eventDate: candidate.gameDate,
          deadlineDate,
          seasonYear: currentSeason.seasonYear,
          targetPlayer: chosenPlayer,
          targetAffiliate: candidate.targetAffiliate,
          targetFacility: candidate.pickedFacility,
          medicalLevelNum: candidate.medicalLevelNum,
          isInjuryRelated: false,
          nowIso,
        });

        if (tSpec.option && act.options?.includes(tSpec.option)) {
          built.task.rolledOption = tSpec.option;
        }
        createdTasksForEvent.push(built.task);
      }
    }

    if (createdTasksForEvent.length === 0) {
      return materializeUnexpectedEventCandidate({
        candidate,
        unexpectedData,
        newGameDate,
        minTaskDeadlineDays,
        currentSeason,
        aiFallbackReason: 'Tugas AI kosong setelah validasi katalog.',
      });
    }

    // Hitung konsekuensi & masa tenang berdasarkan keparahan akhir AI
    let missTarget = candidate.tpl.missConsequence.target;
    let missDelta = candidate.missDelta;
    let completeTarget = candidate.tpl.completeEffect.target;
    let completeDelta = candidate.completeDelta;

    const sevRank = UNEXPECTED_SEVERITY_META[finalSeverity].rank;
    if (missTarget === 'NONE' && sevRank >= 2) {
      missTarget = 'OWNER_TRUST';
      missDelta = -randomInt(2, sevRank * 2);
    }
    if (completeTarget === 'NONE' && sevRank <= 2) {
      completeTarget = 'OWNER_TRUST';
      completeDelta = randomInt(1, 3);
    }

    const missText =
      missTarget === 'OWNER_TRUST' && missDelta !== 0
        ? `Kepercayaan owner ${formatTrustDelta(missDelta)}${
            aiEv.missReasonSummary ? ` — ${sanitizeAnonymousText(aiEv.missReasonSummary)}` : ''
          }`
        : missTarget === 'AFFILIATE_RELATIONSHIP' && missDelta !== 0
        ? `Hubungan ${candidate.targetAffiliate?.clubName || 'afiliasi'} ${
            missDelta >= 0 ? `+${missDelta}` : missDelta
          }`
        : sanitizeAnonymousText(aiEv.missReasonSummary || '') || candidate.missText;

    const completeText =
      completeTarget === 'OWNER_TRUST' && completeDelta !== 0
        ? `Kepercayaan owner ${formatTrustDelta(completeDelta)}${
            aiEv.completeRewardSummary
              ? ` — ${sanitizeAnonymousText(aiEv.completeRewardSummary)}`
              : ''
          }`
        : completeTarget === 'AFFILIATE_RELATIONSHIP' && completeDelta !== 0
        ? `Hubungan ${candidate.targetAffiliate?.clubName || 'afiliasi'} ${
            completeDelta >= 0 ? `+${completeDelta}` : completeDelta
          }`
        : sanitizeAnonymousText(aiEv.completeRewardSummary || '') || candidate.completeText;

    const d = candidate.drawDetailsBase;
    const ing = candidate.rolledIngredients;
    let cooldownTriggeredSlices = d.cooldownTriggeredSlices;
    let cooldownTriggeredMonths = d.cooldownTriggeredMonths;
    if ((finalSeverity === 'HEAVY' || finalSeverity === 'BRUTAL') && cooldownTriggeredSlices === 0) {
      cooldownTriggeredSlices = randomInt(4, 13);
      cooldownTriggeredMonths = Math.ceil(cooldownTriggeredSlices / 4.3);
    } else if (finalSeverity === 'LIGHT' || finalSeverity === 'MEDIUM') {
      cooldownTriggeredSlices = 0;
      cooldownTriggeredMonths = 0;
    }

    const aiModelUsed = String(payload.modelUsed || 'gemini-4-hydrogen');
    const injuryLabelFull = candidate.rolledInjury
      ? formatUnexpectedInjuryDisplay(candidate.rolledInjury)
      : '';
    const rolledParams: Record<string, string> = {
      Sumber: `Ditulis AI (${aiModelUsed}) · Fiksi`,
      Kategori: UNEXPECTED_CATEGORY_META[finalCategory].label,
      Keparahan: UNEXPECTED_SEVERITY_META[finalSeverity].label,
      Lokasi: ing.location,
      Kejadian: ing.incident,
      Dampak: ing.impactType,
      Nada: ing.tone,
      ...(candidate.rolledInjury
        ? {
            Cedera: injuryLabelFull,
            Penyebab: UNEXPECTED_INJURY_CAUSE_LABELS[candidate.rolledInjury.cause],
            'Durasi Akhir': `${candidate.rolledInjury.newDurationDays} hari (hemat ${candidate.rolledInjury.daysSaved} hr)`,
            'Tanggal Kembali': formatShortIdDate(candidate.rolledInjury.newReturnDate),
          }
        : {}),
      ...(candidate.followUpParent
        ? { 'Lanjutan dari': `${candidate.followUpParent.title} (${candidate.followUpParent.gameDate})` }
        : {}),
      'Irisan 7 Hari': `Irisan #${d.sliceIndex} (${formatGameDateLabel(
        d.sliceStartDate
      )} – ${formatGameDateLabel(d.sliceEndDate)})`,
      'Peluang Mingguan': `${d.weeklyBaseChancePercent}%/7hr (${d.baseChancePercent}% ÷ 4,3)`,
      'Faktor Acak': `${d.randomMultiplier}×`,
      'Intensitas Pengubah': `${d.intensityModifier}×`,
      ...(candidate.targetPlayer ? { 'Target Pemain': candidate.targetPlayer.name } : {}),
      ...(candidate.secondaryPlayer ? { 'Pemain Ke-2': candidate.secondaryPlayer.name } : {}),
      ...(candidate.targetAffiliate
        ? { 'Klub Mitra': candidate.targetAffiliate.clubName }
        : {}),
      Tenggat: `${formatGameDateLabel(deadlineDate)} (${diffDaysIso(
        candidate.gameDate,
        deadlineDate
      )} hari dari kejadian)`,
    };

    const drawDetails: UnexpectedEventDrawDetails = {
      monthKey: d.monthKey,
      baseChancePercent: d.baseChancePercent,
      weeklyBaseChancePercent: d.weeklyBaseChancePercent,
      frequencyModifier: d.frequencyModifier,
      uncertaintyModifier: d.uncertaintyModifier,
      intensityModifier: d.intensityModifier,
      randomMultiplier: d.randomMultiplier,
      effectiveChancePercent: d.effectiveChancePercent,
      lotteryRoll: d.lotteryRoll,
      isStreakEvent: d.isStreakEvent,
      cooldownTriggeredMonths,
      cooldownTriggeredSlices,
      sliceIndex: d.sliceIndex,
      sliceStartDate: d.sliceStartDate,
      sliceEndDate: d.sliceEndDate,
      templateWeight: d.templateWeight,
      conditionNotes: d.conditionNotes,
      rolledParams,
      rolledLocation: ing.location,
      rolledIncident: ing.incident,
      rolledImpactType: ing.impactType,
      rolledTone: ing.tone,
      aiModelUsed,
      aiSource: 'AI',
      aiContextSummary: contextSummaryText,
    };

    const instance: UnexpectedEventInstance = {
      id: candidate.eventId,
      templateId: 'ai_generated',
      source: 'AI',
      isFictional: true,
      plausibilityReason: finalReason,
      title: finalTitle,
      story: finalStory,
      category: finalCategory,
      severity: finalSeverity,
      gameDate: candidate.gameDate,
      deadlineDate,
      seasonYear: currentSeason.seasonYear,
      taskIds: createdTasksForEvent.map((t) => t.id),
      acknowledgedInPopup: false,
      targetPlayerId: candidate.targetPlayer?.id || null,
      targetPlayerName: candidate.targetPlayer?.name || '',
      secondaryPlayerId: candidate.secondaryPlayer?.id || null,
      secondaryPlayerName: candidate.secondaryPlayer?.name || '',
      isFollowUp: Boolean(candidate.followUpParent),
      parentEventId: candidate.followUpParent?.id || null,
      parentEventTitle: candidate.followUpParent?.title || '',
      targetAffiliateId: candidate.targetAffiliate?.id || null,
      targetAffiliateName: candidate.targetAffiliate?.clubName || '',
      targetFacility: candidate.pickedFacility,
      injuryDetails: candidate.rolledInjury || null,
      missConsequenceTarget: missTarget,
      missConsequenceDelta: missDelta,
      missConsequenceText: missText,
      missConsequenceApplied: false,
      completeEffectTarget: completeTarget,
      completeEffectDelta: completeDelta,
      completeEffectText: completeText,
      completeEffectApplied: false,
      drawDetails,
      createdAt: nowIso,
    };

    const inboxItem: EventInboxItem = {
      id: makeUnexpectedId('evt'),
      eventType: 'UNEXPECTED_EVENT',
      gameDate: candidate.gameDate,
      seasonYear: currentSeason.seasonYear,
      title: `[${UNEXPECTED_SEVERITY_META[finalSeverity].label}] ${finalTitle}`,
      summary: `${finalStory} (${createdTasksForEvent.length} tugas · tenggat ${formatGameDateLabel(
        deadlineDate
      )})`,
      status: 'UNREAD',
      relatedTab: 'UNEXPECTED_EVENTS',
      relatedEntityId: candidate.eventId,
      drawDetails: {
        monthKey: d.monthKey,
        baseChancePercent: d.baseChancePercent,
        frequencyModifier: d.frequencyModifier,
        uncertaintyModifier: d.uncertaintyModifier,
        effectiveChancePercent: d.effectiveChancePercent,
        weeklyChancePercent: d.weeklyBaseChancePercent,
        lotteryRoll: d.lotteryRoll,
        sliceIndex: d.sliceIndex,
        sliceStartDate: d.sliceStartDate,
        sliceEndDate: d.sliceEndDate,
        randomParams: rolledParams,
      },
      createdAt: nowIso,
    };

    const nextCooldownSlices =
      cooldownTriggeredSlices > 0
        ? Math.max(unexpectedData.cooldownSlicesRemaining || 0, cooldownTriggeredSlices)
        : unexpectedData.cooldownSlicesRemaining || 0;

    return {
      unexpectedData: {
        ...unexpectedData,
        cooldownSlicesRemaining: nextCooldownSlices,
        cooldownMonthsRemaining:
          nextCooldownSlices > 0 ? Math.ceil(nextCooldownSlices / 4.3) : 0,
        events: [instance, ...unexpectedData.events].slice(0, 1500),
        tasks: [...createdTasksForEvent, ...unexpectedData.tasks].slice(0, 1500),
        updatedAt: nowIso,
      },
      instance,
      inboxItem,
    };
  } catch (err: any) {
    window.clearTimeout(timeoutId);
    return materializeUnexpectedEventCandidate({
      candidate,
      unexpectedData,
      newGameDate,
      minTaskDeadlineDays,
      currentSeason,
      aiFallbackReason:
        err?.name === 'AbortError'
          ? 'Permintaan AI melampaui batas waktu klien, menggunakan templat lokal.'
          : String(err?.message || 'Koneksi AI terputus, menggunakan templat lokal.'),
    });
  }
}
