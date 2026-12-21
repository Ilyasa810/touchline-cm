import {
  AffiliateClubEntry,
  AffiliateClubsData,
  AffiliatePendingOffer,
  AffiliateRelationshipHistoryEntry,
  AssistantObjective,
  AssistantObjectivesData,
  AssistantObjectiveStatusHistoryEntry,
  AssistantObjectiveTier,
  CareerSave,
  DEFAULT_EVENT_INBOX_SETTINGS,
  EventEngineEventType,
  EventEngineFrequency,
  EventEngineSentiment,
  EventEngineUncertaintyLevel,
  EventInboxData,
  EventInboxItem,
  EventInboxRelatedTab,
  EventInboxSettings,
  OwnerObjective,
  OwnerObjectivePenaltyItem,
  OwnerObjectiveRewardItem,
  OwnerObjectivesData,
  OwnerObjectiveStatusHistoryEntry,
  OwnerTrustHistoryEntry,
  Player,
  Season,
} from '../types';
import { isValidIsoDate } from './age';
import {
  clampTrustValue,
  formatTrustDelta,
  isObjectiveOverdue,
  OBJECTIVE_STATUS_LABELS,
  resolveEffectiveObjectiveTrust,
} from './ownerObjectives';
import {
  buildPenaltyApplicationsForClosing,
  buildRewardClaimsForClosing,
  calculateAssistantObjectiveProgress,
  formatMetricNumber,
  generateRandomAssistantObjectiveDraft,
  isAssistantObjectiveOverdue,
} from './assistantObjectives';
import {
  clampRelationship,
  countOccupiedAffiliateSlots,
  formatAffiliateEuro,
  generateRandomAffiliateOffers,
  getEffectiveMinRelationship,
  resolveAffiliateStatus,
  AffiliateTranslator,
} from './affiliateClubs';
import { formatGameDateLabel } from './medicalCenter';
import {
  clampDeadlineToMinimum,
  diffDaysIso,
  expireOverdueUnexpectedTasks,
  materializeUnexpectedEventCandidateAsync,
  rollUnexpectedEventCandidatesForSlice,
  UnexpectedEventCandidate,
} from './unexpectedEvents';
import {
  getAffiliateClubs,
  getAssistantObjectives,
  getEventInbox,
  getMedicalCenter,
  getNutritionist,
  getOwnerObjectives,
  getTrainingCenter,
  getUnexpectedEvents,
  getWorldTour,
  sanitizeAffiliateClubsData,
  sanitizeAssistantObjectivesData,
  sanitizeEventInboxData,
  sanitizeMedicalCenterData,
  sanitizeNutritionistData,
  sanitizeOwnerObjectivesData,
  sanitizeTrainingCenterData,
  sanitizeUnexpectedEventsData,
  saveAffiliateClubs,
  saveAssistantObjectives,
  saveEventInbox,
  saveOwnerObjectives,
  saveUnexpectedEvents,
} from '../services/db';
import {
  MedicalCenterData,
  NutritionistData,
  TrainingCenterData,
  UnexpectedEventInstance,
  UnexpectedEventsData,
} from '../types';

export const EVENT_ENGINE_UNCERTAINTY_META: Record<
  EventEngineUncertaintyLevel,
  { label: string; modifier: number; description: string }
> = {
  LOW: {
    label: 'eventEngine.uncertainty.low.label',
    modifier: 0.85,
    description: 'eventEngine.uncertainty.low.description',
  },
  MEDIUM: {
    label: 'eventEngine.uncertainty.medium.label',
    modifier: 1.0,
    description: 'eventEngine.uncertainty.medium.description',
  },
  HIGH: {
    label: 'eventEngine.uncertainty.high.label',
    modifier: 1.15,
    description: 'eventEngine.uncertainty.high.description',
  },
};

export const EVENT_ENGINE_FREQUENCY_META: Record<
  EventEngineFrequency,
  { label: string; modifier: number; description: string }
> = {
  RARE: {
    label: 'eventEngine.frequency.rare.label',
    modifier: 0.5,
    description: 'eventEngine.frequency.rare.description',
  },
  MEDIUM: {
    label: 'eventEngine.frequency.medium.label',
    modifier: 1.0,
    description: 'eventEngine.frequency.medium.description',
  },
  FREQUENT: {
    label: 'eventEngine.frequency.frequent.label',
    modifier: 1.6,
    description: 'eventEngine.frequency.frequent.description',
  },
};

export const LOTTERY_EVENT_TYPES: EventEngineEventType[] = [
  'NEW_OWNER_OBJECTIVE',
  'NEW_ASSISTANT_OBJECTIVE',
  'OWNER_TRUST_EVENT',
  'AFFILIATE_RELATIONSHIP_EVENT',
  'AFFILIATE_OFFER',
  'UNEXPECTED_EVENT',
];

export const ALL_INBOX_EVENT_TYPES: EventEngineEventType[] = [
  ...LOTTERY_EVENT_TYPES,
  'OBJECTIVE_AUTO_CLOSED',
];

export const EVENT_TYPE_META: Record<
  EventEngineEventType,
  {
    label: string;
    shortLabel: string;
    description: string;
    relatedTab: EventInboxRelatedTab;
    relatedTabLabel: string;
    badgeCls: string;
  }
> = {
  NEW_OWNER_OBJECTIVE: {
    label: 'eventEngine.eventTypes.newOwnerObjective.label',
    shortLabel: 'eventTypeShort.ownerObjective',
    description: 'eventEngine.eventTypes.newOwnerObjective.description',
    relatedTab: 'OWNER_OBJECTIVES',
    relatedTabLabel: 'eventEngine.eventTypes.newOwnerObjective.relatedTabLabel',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  NEW_ASSISTANT_OBJECTIVE: {
    label: 'eventEngine.eventTypes.newAssistantObjective.label',
    shortLabel: 'eventTypeShort.assistantObjective',
    description: 'eventEngine.eventTypes.newAssistantObjective.description',
    relatedTab: 'ASSISTANT_OBJECTIVES',
    relatedTabLabel: 'eventEngine.eventTypes.newAssistantObjective.relatedTabLabel',
    badgeCls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  OWNER_TRUST_EVENT: {
    label: 'eventEngine.eventTypes.ownerTrustEvent.label',
    shortLabel: 'eventTypeShort.ownerTrust',
    description: 'eventEngine.eventTypes.ownerTrustEvent.description',
    relatedTab: 'OWNER_OBJECTIVES',
    relatedTabLabel: 'eventEngine.eventTypes.ownerTrustEvent.relatedTabLabel',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  AFFILIATE_RELATIONSHIP_EVENT: {
    label: 'eventEngine.eventTypes.affiliateRelationshipEvent.label',
    shortLabel: 'eventTypeShort.affiliateRelationship',
    description: 'eventEngine.eventTypes.affiliateRelationshipEvent.description',
    relatedTab: 'AFFILIATE_CLUB',
    relatedTabLabel: 'eventEngine.eventTypes.affiliateRelationshipEvent.relatedTabLabel',
    badgeCls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
  },
  AFFILIATE_OFFER: {
    label: 'eventEngine.eventTypes.affiliateOffer.label',
    shortLabel: 'eventTypeShort.affiliateOffer',
    description: 'eventEngine.eventTypes.affiliateOffer.description',
    relatedTab: 'AFFILIATE_CLUB',
    relatedTabLabel: 'eventEngine.eventTypes.affiliateOffer.relatedTabLabel',
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  },
  OBJECTIVE_AUTO_CLOSED: {
    label: 'eventEngine.eventTypes.objectiveAutoClosed.label',
    shortLabel: 'eventTypeShort.objectiveAutoClosed',
    description: 'eventEngine.eventTypes.objectiveAutoClosed.description',
    relatedTab: 'OWNER_OBJECTIVES',
    relatedTabLabel: 'eventEngine.eventTypes.objectiveAutoClosed.relatedTabLabel',
    badgeCls: 'bg-violet-500/15 text-violet-300 border-violet-500/35',
  },
  UNEXPECTED_EVENT: {
    label: 'eventEngine.eventTypes.unexpectedEvent.label',
    shortLabel: 'eventTypeShort.unexpectedEvent',
    description: 'eventEngine.eventTypes.unexpectedEvent.description',
    relatedTab: 'UNEXPECTED_EVENTS',
    relatedTabLabel: 'eventEngine.eventTypes.unexpectedEvent.relatedTabLabel',
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
  },
};

export const SENTIMENT_META: Record<
  EventEngineSentiment,
  { label: string; badgeCls: string }
> = {
  positive: {
    label: 'eventEngine.sentiment.positive',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  neutral: {
    label: 'eventEngine.sentiment.neutral',
    badgeCls: 'bg-slate-800 text-slate-300 border-slate-700',
  },
  negative: {
    label: 'eventEngine.sentiment.negative',
    badgeCls: 'bg-red-500/15 text-red-300 border-red-500/35',
  },
};

// Label sentimen yang ditulis ke dokumen kejadian tersimpan (jangan diubah).
const STORED_SENTIMENT_LABELS: Record<EventEngineSentiment, string> = {
  positive: 'Positif',
  neutral: 'Netral',
  negative: 'Negatif',
};

function randomInt(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeEngineId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Mengambil nilai acak dalam rentang [min, max] dengan pembulatan rapi untuk angka anggaran besar.
 */
export function pickRandomizedNumericValueString(
  minVal: number | null,
  maxVal: number | null,
  prefix: string
): string {
  if (minVal === null && maxVal === null) return '';
  const lo = Math.max(0, Math.round(minVal ?? maxVal ?? 0));
  const hi = Math.max(lo, Math.round(maxVal ?? minVal ?? 0));
  if (hi <= 0 && lo <= 0) return '';

  let chosen = randomInt(lo, hi);
  const span = hi - lo;
  if (span >= 100000 && chosen >= 100000) {
    chosen = Math.round(chosen / 50000) * 50000;
  } else if (span >= 10000 && chosen >= 10000) {
    chosen = Math.round(chosen / 5000) * 5000;
  }
  chosen = Math.max(lo, Math.min(hi, chosen));

  const cleanPrefix = (prefix || '').trim();
  const formatted = chosen.toLocaleString('id-ID');
  return cleanPrefix ? `${cleanPrefix}${formatted}` : formatted;
}

/**
 * Mengacak angka hadiah/hukuman pada objektif Asisten Manager otomatis berdasarkan rentang variasi.
 * Menjaga hadiah bertingkat tetap positif (>=1) dan urut meningkat antar tier, serta hukuman negatif tetap <= -1.
 */
export function applyRandomNumericVarianceToAssistantTemplate(
  tiers: AssistantObjectiveTier[],
  penaltyText: string,
  minVar: number,
  maxVar: number
): {
  tiers: AssistantObjectiveTier[];
  penaltyText: string;
  variedSummary: string;
} {
  const lo = Math.round(Math.min(minVar, maxVar));
  const hi = Math.round(Math.max(minVar, maxVar));

  if (lo === 0 && hi === 0) {
    return {
      tiers: tiers.map((t, idx) => ({ ...t, id: makeEngineId(`tier_${idx}`) })),
      penaltyText,
      variedSummary: '',
    };
  }

  const sortedIndices = tiers
    .map((_, i) => i)
    .sort((a, b) => tiers[a].targetValue - tiers[b].targetValue);

  let previousFirstNum: number | null = null;
  const variedTiers = tiers.map((t, idx) => ({
    ...t,
    id: makeEngineId(`tier_${idx}`),
  }));

  for (const idx of sortedIndices) {
    const tier = variedTiers[idx];
    const delta = randomInt(lo, hi);
    let firstTokenInTier = true;

    tier.rewardText = (tier.rewardText || '').replace(
      /([+-]?)(\d+(?:[.,]\d+)?)/g,
      (_match, sign: string, rawNum: string) => {
        const base = Number(rawNum.replace(',', '.'));
        if (!Number.isFinite(base)) return `${sign}${rawNum}`;
        const isDecimal = rawNum.includes('.') || rawNum.includes(',');
        if (isDecimal) return `${sign}${rawNum}`;

        let nextNum = Math.round(base + delta);
        if (sign === '+') {
          nextNum = Math.max(1, nextNum);
          if (firstTokenInTier && previousFirstNum !== null && nextNum < previousFirstNum) {
            nextNum = previousFirstNum;
          }
          if (firstTokenInTier) {
            previousFirstNum = nextNum;
            firstTokenInTier = false;
          }
          return `+${nextNum}`;
        }
        if (sign === '-') {
          nextNum = Math.max(1, Math.round(base - delta));
          return `-${nextNum}`;
        }
        nextNum = Math.max(1, nextNum);
        return String(nextNum);
      }
    );
  }

  const penDelta = randomInt(lo, hi);
  const variedPenalty = (penaltyText || '').replace(
    /([+-]?)(\d+(?:[.,]\d+)?)/g,
    (_match, sign: string, rawNum: string) => {
      const base = Number(rawNum.replace(',', '.'));
      if (!Number.isFinite(base)) return `${sign}${rawNum}`;
      if (rawNum.includes('.') || rawNum.includes(',')) return `${sign}${rawNum}`;

      if (sign === '-') {
        const nextNum = Math.max(1, Math.round(base - penDelta));
        return `-${nextNum}`;
      }
      const nextNum = Math.max(1, Math.round(base + penDelta));
      return `${sign}${nextNum}`;
    }
  );

  const rewardLabels = variedTiers
    .map((t, i) => `T${i + 1}: ${t.rewardText}`)
    .filter(Boolean)
    .join(' | ');
  const variedSummary = [
    rewardLabels,
    variedPenalty ? `Hukuman: ${variedPenalty}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    tiers: variedTiers,
    penaltyText: variedPenalty,
    variedSummary,
  };
}

/**
 * Hitung peluang efektif bulanan (0..100) dari peluang dasar, frekuensi, dan tingkat ketidakpastian.
 */
export function calculateEffectiveEventChance(
  baseChancePercent: number,
  frequency: EventEngineFrequency,
  uncertaintyLevel: EventEngineUncertaintyLevel
): {
  frequencyModifier: number;
  uncertaintyModifier: number;
  effectiveChancePercent: number;
} {
  const freqMod = EVENT_ENGINE_FREQUENCY_META[frequency]?.modifier ?? 1;
  const uncMod = EVENT_ENGINE_UNCERTAINTY_META[uncertaintyLevel]?.modifier ?? 1;
  const clampedBase = Math.max(0, Math.min(100, Number(baseChancePercent) || 0));
  const effectiveChancePercent = Math.max(
    0,
    Math.min(100, Math.round(clampedBase * freqMod * uncMod * 10) / 10)
  );
  return {
    frequencyModifier: freqMod,
    uncertaintyModifier: uncMod,
    effectiveChancePercent,
  };
}

/**
 * Hitung peluang efektif per irisan 7 hari (mingguan = peluang bulanan dibagi 4,3).
 */
export function calculateWeeklyEventChance(
  baseChancePercent: number,
  frequency: EventEngineFrequency,
  uncertaintyLevel: EventEngineUncertaintyLevel
): {
  frequencyModifier: number;
  uncertaintyModifier: number;
  weeklyBaseChancePercent: number;
  effectiveChancePercent: number;
} {
  const freqMod = EVENT_ENGINE_FREQUENCY_META[frequency]?.modifier ?? 1;
  const uncMod = EVENT_ENGINE_UNCERTAINTY_META[uncertaintyLevel]?.modifier ?? 1;
  const clampedBase = Math.max(0, Math.min(100, Number(baseChancePercent) || 0));
  const weeklyBaseChancePercent = Math.round((clampedBase / 4.3) * 100) / 100;
  const effectiveChancePercent = Math.max(
    0,
    Math.min(
      100,
      Math.round((clampedBase / 4.3) * freqMod * uncMod * 100) / 100
    )
  );
  return {
    frequencyModifier: freqMod,
    uncertaintyModifier: uncMod,
    weeklyBaseChancePercent,
    effectiveChancePercent,
  };
}

export interface SevenDaySlice {
  sliceIndex: number;
  sliceStartDate: string;
  sliceEndDate: string;
  checkDate: string;
}

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function randomDateInSlice(startIso: string, endIso: string): string {
  const span = Math.max(0, diffDaysIso(startIso, endIso));
  return addDaysToIso(startIso, randomInt(0, span));
}

/**
 * Memecah lompatan hari (`elapsedDays + prevRemainderDays`) menjadi irisan 7 hari penuh
 * serta menghitung sisa hari baru (`nextRemainderDays` 0..6) untuk lompatan berikutnya.
 */
export function buildSevenDaySlices(params: {
  anchorDate: string;
  newGameDate: string;
  prevRemainderDays: number;
}): {
  elapsedDays: number;
  prevRemainderDays: number;
  sliceCount: number;
  nextRemainderDays: number;
  slices: SevenDaySlice[];
} {
  const prevRem = Math.max(0, Math.min(6, Math.round(params.prevRemainderDays || 0)));
  if (!isValidIsoDate(params.anchorDate) || !isValidIsoDate(params.newGameDate)) {
    return {
      elapsedDays: 0,
      prevRemainderDays: prevRem,
      sliceCount: 0,
      nextRemainderDays: prevRem,
      slices: [],
    };
  }
  const cleanAnchor = params.anchorDate.trim();
  const cleanNew = params.newGameDate.trim();
  const elapsedDays = diffDaysIso(cleanAnchor, cleanNew);
  if (elapsedDays <= 0) {
    return {
      elapsedDays,
      prevRemainderDays: prevRem,
      sliceCount: 0,
      nextRemainderDays: prevRem,
      slices: [],
    };
  }

  const totalDays = prevRem + elapsedDays;
  const sliceCount = Math.min(260, Math.floor(totalDays / 7));
  const nextRemainderDays = totalDays % 7;

  const slices: SevenDaySlice[] = [];
  const windowStart = addDaysToIso(cleanAnchor, 1 - prevRem);
  for (let i = 0; i < sliceCount; i++) {
    const sliceStartDate = addDaysToIso(windowStart, i * 7);
    const rawEnd = addDaysToIso(sliceStartDate, 6);
    const sliceEndDate = rawEnd > cleanNew ? cleanNew : rawEnd;
    slices.push({
      sliceIndex: i + 1,
      sliceStartDate,
      sliceEndDate,
      checkDate: sliceEndDate,
    });
  }

  return {
    elapsedDays,
    prevRemainderDays: prevRem,
    sliceCount,
    nextRemainderDays,
    slices,
  };
}

/**
 * Mengembalikan daftar YYYY-MM yang terlewati saat tanggal dimajukan ke `newDate`.
 * Dipertahankan untuk kompatibilitas referensi kalender bulanan bila dibutuhkan.
 */
export function getCrossedMonths(
  anchorDate: string,
  newDate: string
): string[] {
  if (!isValidIsoDate(anchorDate) || !isValidIsoDate(newDate)) return [];
  const cleanAnchor = anchorDate.trim();
  const cleanNew = newDate.trim();
  if (cleanNew <= cleanAnchor) return [];

  const [ay, am] = cleanAnchor.split('-').map(Number);
  const [ny, nm] = cleanNew.split('-').map(Number);

  const anchorMonthIdx = ay * 12 + (am - 1);
  const newMonthIdx = ny * 12 + (nm - 1);
  if (newMonthIdx <= anchorMonthIdx) return [];

  const totalMonths = Math.min(120, newMonthIdx - anchorMonthIdx);
  const months: string[] = [];
  for (let i = 0; i < totalMonths; i++) {
    const idx = anchorMonthIdx + i;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    months.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return months;
}

/**
 * Memilih tanggal kalender acak yang valid di dalam bulan YYYY-MM.
 */
export function randomDateInMonth(
  monthKey: string,
  anchorDate?: string
): string {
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

const MONTH_KEY_NAMES = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

export function formatMonthKeyLabel(
  monthKey: string,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const mIdx = Number(parts[1]) - 1;
  const monthName = t
    ? MONTH_KEY_NAMES[mIdx]
      ? t(`datePicker.shortMonths.${MONTH_KEY_NAMES[mIdx]}`)
      : undefined
    : monthNames[mIdx];
  return `${monthName || parts[1]} ${parts[0]}`;
}

/**
 * Menutup otomatis objektif Owner yang memiliki progres terukur
 * ketika target tercapai atau batas waktu terlewati menurut Tanggal game sekarang.
 */
export function autoCloseEligibleOwnerObjectives(params: {
  ownerData: OwnerObjectivesData;
  currentSeason: Season;
  seasons: Season[];
  currentGameDate: string;
}): {
  ownerData: OwnerObjectivesData;
  closedEvents: EventInboxItem[];
  changed: boolean;
} {
  const { ownerData, currentSeason, seasons, currentGameDate } = params;
  if (!isValidIsoDate(currentGameDate)) {
    return { ownerData, closedEvents: [], changed: false };
  }

  const now = new Date().toISOString();
  let curTrust = ownerData.trustValue;
  const nextTrustHistory = [...ownerData.trustHistory];
  const nextStatusHistory = [...ownerData.statusHistory];
  const closedEvents: EventInboxItem[] = [];
  let changed = false;

  const nextObjectives = ownerData.objectives.map((obj) => {
    if (obj.status !== 'ACTIVE') return obj;
    if (!obj.hasProgress || obj.progressTarget === null) return obj;

    const targetReached = obj.progressCurrent >= obj.progressTarget;
    const overdue = isObjectiveOverdue(obj, currentGameDate, currentSeason, seasons);
    if (!targetReached && !overdue) return obj;

    changed = true;
    const nextStatus: 'SUCCEEDED' | 'FAILED' = targetReached ? 'SUCCEEDED' : 'FAILED';
    const prevTrust = curTrust;
    const resolvedTrust = resolveEffectiveObjectiveTrust(obj, ownerData.settings);
    const rawEffect =
      nextStatus === 'SUCCEEDED' ? resolvedTrust.onSuccess : resolvedTrust.onFailure;
    const nextTrust = clampTrustValue(
      prevTrust + rawEffect,
      ownerData.settings.trustMin,
      ownerData.settings.trustMax
    );
    const actualDelta = nextTrust - prevTrust;
    curTrust = nextTrust;

    const statusHistId = makeEngineId('sh');
    let linkedTrustHistoryId: string | null = null;

    if (actualDelta !== 0) {
      linkedTrustHistoryId = makeEngineId('th');
      const trustEntry: OwnerTrustHistoryEntry = {
        id: linkedTrustHistoryId,
        gameDate: currentGameDate,
        seasonYear: currentSeason.seasonYear,
        reason: `Penutupan otomatis (${OBJECTIVE_STATUS_LABELS[nextStatus]}): ${obj.title}`,
        objectiveId: obj.id,
        objectiveTitle: obj.title,
        sourceType: 'OBJECTIVE_STATUS',
        linkedStatusHistoryId: statusHistId,
        delta: actualDelta,
        previousValue: prevTrust,
        newValue: nextTrust,
        createdAt: now,
      };
      nextTrustHistory.unshift(trustEntry);
    }

    const statusEntry: OwnerObjectiveStatusHistoryEntry = {
      id: statusHistId,
      objectiveId: obj.id,
      objectiveTitle: obj.title,
      previousStatus: obj.status,
      newStatus: nextStatus,
      gameDate: currentGameDate,
      seasonYear: currentSeason.seasonYear,
      linkedTrustHistoryId,
      previousTrustValue: prevTrust,
      newTrustValue: nextTrust,
      createdAt: now,
    };
    nextStatusHistory.unshift(statusEntry);

    const unitSuffix = obj.progressUnit ? ` ${obj.progressUnit}` : '';
    const outcomeReason = targetReached
      ? `Target tercapai (${obj.progressCurrent}/${obj.progressTarget}${unitSuffix})`
      : `Batas waktu terlewati (${obj.progressCurrent}/${obj.progressTarget}${unitSuffix})`;
    const trustNote =
      actualDelta !== 0
        ? `Kepercayaan owner: ${prevTrust} → ${nextTrust} (${formatTrustDelta(actualDelta)}).`
        : 'Kepercayaan owner tidak berubah.';
    const itemCountNote =
      nextStatus === 'SUCCEEDED' && obj.rewards.length > 0
        ? ` ${obj.rewards.length} hadiah masuk ke "Perlu diklaim".`
        : nextStatus === 'FAILED' && obj.penalties.length > 0
        ? ` ${obj.penalties.length} hukuman masuk ke "Perlu diterapkan".`
        : '';

    const itemsSummary =
      nextStatus === 'SUCCEEDED'
        ? obj.rewards.map((r) => `${r.description}${r.value ? ` (${r.value})` : ''}`).join(', ')
        : obj.penalties.map((p) => `${p.description}${p.value ? ` (${p.value})` : ''}`).join(', ');

    closedEvents.push({
      id: makeEngineId('evt'),
      eventType: 'OBJECTIVE_AUTO_CLOSED',
      gameDate: currentGameDate,
      seasonYear: currentSeason.seasonYear,
      title: `Objektif Owner ${OBJECTIVE_STATUS_LABELS[nextStatus]}: ${obj.title}`,
      summary: `${outcomeReason}. ${trustNote}${itemCountNote}`,
      status: 'UNREAD',
      relatedTab: 'OWNER_OBJECTIVES',
      relatedEntityId: obj.id,
      drawDetails: {
        monthKey: currentGameDate.slice(0, 7),
        baseChancePercent: 100,
        frequencyModifier: 1,
        uncertaintyModifier: 1,
        effectiveChancePercent: 100,
        lotteryRoll: 0,
        randomParams: {
          Jenis: 'Objektif Owner',
          Status: OBJECTIVE_STATUS_LABELS[nextStatus],
          Alasan: outcomeReason,
          'Efek Kepercayaan':
            actualDelta !== 0
              ? `${formatTrustDelta(actualDelta)} (${prevTrust} → ${nextTrust})`
              : '0',
          ...(itemsSummary
            ? {
                [nextStatus === 'SUCCEEDED' ? 'Hadiah' : 'Hukuman']: itemsSummary,
              }
            : {}),
        },
      },
      createdAt: now,
    });

    return {
      ...obj,
      status: nextStatus,
      completedAt: now,
      completedGameDate: currentGameDate,
      completedSeasonYear: currentSeason.seasonYear,
      updatedAt: now,
    };
  });

  if (!changed) {
    return { ownerData, closedEvents: [], changed: false };
  }

  return {
    ownerData: {
      ...ownerData,
      trustValue: curTrust,
      objectives: nextObjectives,
      trustHistory: nextTrustHistory,
      statusHistory: nextStatusHistory,
      updatedAt: now,
    },
    closedEvents,
    changed: true,
  };
}

/**
 * Menutup otomatis objektif Asisten Manager saat tingkat terakhir tercapai
 * atau batas waktu terlewati menurut Tanggal game sekarang.
 */
export function autoCloseEligibleAssistantObjectives(params: {
  assistantData: AssistantObjectivesData;
  currentSeason: Season;
  seasons: Season[];
  currentGameDate: string;
}): {
  assistantData: AssistantObjectivesData;
  closedEvents: EventInboxItem[];
  changed: boolean;
} {
  const { assistantData, currentSeason, seasons, currentGameDate } = params;
  if (!isValidIsoDate(currentGameDate)) {
    return { assistantData, closedEvents: [], changed: false };
  }

  const now = new Date().toISOString();
  const nextStatusHistory: AssistantObjectiveStatusHistoryEntry[] = [
    ...assistantData.statusHistory,
  ];
  const closedEvents: EventInboxItem[] = [];
  let changed = false;

  const nextObjectives = assistantData.objectives.map((obj) => {
    if (obj.status !== 'ACTIVE') return obj;

    const prog = calculateAssistantObjectiveProgress(
      obj,
      assistantData.matches,
      assistantData.settings.metricCatalog
    );
    const overdue = isAssistantObjectiveOverdue(
      obj,
      currentGameDate,
      currentSeason,
      seasons
    );

    if (!prog.allTiersCompleted && !overdue) return obj;

    changed = true;
    const nextStatus: 'SUCCEEDED' | 'FAILED' = prog.anyTierAchieved
      ? 'SUCCEEDED'
      : 'FAILED';
    const rewardClaims =
      nextStatus === 'SUCCEEDED'
        ? buildRewardClaimsForClosing(obj, prog).claims.map((c) => ({
            ...c,
            playerId: c.playerId ?? null,
            claimedAt: null,
          }))
        : [];
    const penaltyApplications =
      nextStatus === 'FAILED'
        ? buildPenaltyApplicationsForClosing(obj).map((p) => ({
            ...p,
            playerId: p.playerId ?? null,
            appliedAt: null,
          }))
        : [];

    const historyEntry: AssistantObjectiveStatusHistoryEntry = {
      id: makeEngineId('ash'),
      objectiveId: obj.id,
      objectiveTitle: obj.title,
      previousStatus: obj.status,
      newStatus: nextStatus,
      gameDate: currentGameDate,
      seasonYear: currentSeason.seasonYear,
      createdAt: now,
    };
    nextStatusHistory.unshift(historyEntry);

    const targetLabel =
      obj.targetType === 'GROUP'
        ? `${obj.groupLabel} (${obj.groupMembers.length} pemain)`
        : `${obj.playerName || 'Pemain'}`;
    const progressText = `${formatMetricNumber(prog.totalProgress)} / ${formatMetricNumber(
      prog.highestTarget
    )}`;
    const outcomeReason = prog.allTiersCompleted
      ? `Tingkat target tertinggi tercapai (${progressText})`
      : prog.anyTierAchieved
      ? `Batas waktu terlewati dengan target tertinggi tercapai: ${formatMetricNumber(
          prog.highestAchievedTier?.targetValue || 0
        )} (${progressText})`
      : `Batas waktu terlewati tanpa mencapai tingkatan target (${progressText})`;

    const itemCountNote =
      nextStatus === 'SUCCEEDED' && rewardClaims.length > 0
        ? ` ${rewardClaims.length} baris hadiah masuk ke "Perlu diklaim".`
        : nextStatus === 'FAILED' && penaltyApplications.length > 0
        ? ` ${penaltyApplications.length} baris hukuman masuk ke "Perlu diterapkan".`
        : '';

    const achievedRewardSummary =
      nextStatus === 'SUCCEEDED'
        ? obj.tierRewardMode === 'STACKING'
          ? prog.achievedTiers.map((t) => t.rewardText).filter(Boolean).join(' + ')
          : prog.highestAchievedTier?.rewardText || ''
        : obj.penaltyText || '';

    closedEvents.push({
      id: makeEngineId('evt'),
      eventType: 'OBJECTIVE_AUTO_CLOSED',
      gameDate: currentGameDate,
      seasonYear: currentSeason.seasonYear,
      title: `Objektif Asisten ${OBJECTIVE_STATUS_LABELS[nextStatus]}: ${obj.title}`,
      summary: `${targetLabel} — ${outcomeReason}.${itemCountNote}`,
      status: 'UNREAD',
      relatedTab: 'ASSISTANT_OBJECTIVES',
      relatedEntityId: obj.id,
      drawDetails: {
        monthKey: currentGameDate.slice(0, 7),
        baseChancePercent: 100,
        frequencyModifier: 1,
        uncertaintyModifier: 1,
        effectiveChancePercent: 100,
        lotteryRoll: 0,
        randomParams: {
          Jenis: 'Objektif Asisten Manager',
          Target: targetLabel,
          Status: OBJECTIVE_STATUS_LABELS[nextStatus],
          Progres: progressText,
          Alasan: outcomeReason,
          ...(achievedRewardSummary
            ? {
                [nextStatus === 'SUCCEEDED' ? 'Hadiah' : 'Hukuman']: achievedRewardSummary,
              }
            : {}),
        },
      },
      createdAt: now,
    });

    return {
      ...obj,
      status: nextStatus,
      completedAt: now,
      completedGameDate: currentGameDate,
      completedSeasonYear: currentSeason.seasonYear,
      rewardClaims,
      penaltyApplications,
      updatedAt: now,
    };
  });

  if (!changed) {
    return { assistantData, closedEvents: [], changed: false };
  }

  return {
    assistantData: {
      ...assistantData,
      objectives: nextObjectives,
      statusHistory: nextStatusHistory,
      updatedAt: now,
    },
    closedEvents,
    changed: true,
  };
}

/**
 * Menyimpan kejadian penutupan otomatis ke Kotak Masuk Kejadian di Firestore.
 */
export async function appendAutoCloseEventsToInbox(
  saveId: string,
  userId: string,
  closedEvents: EventInboxItem[]
): Promise<{ inboxData: EventInboxData; unreadCount: number }> {
  const existing = await getEventInbox(saveId);
  const inboxData = existing
    ? sanitizeEventInboxData(saveId, existing.userId || userId, existing)
    : sanitizeEventInboxData(saveId, userId, {});

  if (closedEvents.length === 0) {
    return {
      inboxData,
      unreadCount: inboxData.events.filter((e) => e.status === 'UNREAD').length,
    };
  }

  const seenIds = new Set(inboxData.events.map((e) => e.id));
  const uniqueNew = closedEvents.filter((e) => !seenIds.has(e.id));
  const combined = [...uniqueNew, ...inboxData.events]
    .sort((a, b) => {
      const dc = (b.gameDate || '').localeCompare(a.gameDate || '');
      if (dc !== 0) return dc;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    })
    .slice(0, 1500);

  const saved = await saveEventInbox(saveId, userId, {
    ...inboxData,
    events: combined,
  });

  return {
    inboxData: saved,
    unreadCount: saved.events.filter((e) => e.status === 'UNREAD').length,
  };
}

export interface RunEventEngineParams {
  saveId: string;
  userId: string;
  currentSave: CareerSave;
  saves: CareerSave[];
  currentSeason: Season;
  seasons: Season[];
  players: Player[];
  previousGameDate: string;
  newGameDate: string;
  t?: AffiliateTranslator;
}

export interface RunEventEngineResult {
  processedMonthsCount: number;
  processedSlicesCount: number;
  elapsedDays: number;
  remainderDays: number;
  droppedByFloodLimitCount: number;
  generatedEvents: EventInboxItem[];
  unreadCount: number;
  inboxData: EventInboxData;
  generatedUnexpectedEvents: UnexpectedEventInstance[];
  unexpectedData?: UnexpectedEventsData;
}

type PendingLotteryCandidate =
  | {
      kind: 'UNEXPECTED_EVENT';
      eventDate: string;
      candidate: UnexpectedEventCandidate;
    }
  | {
      kind: 'STANDARD_EVENT';
      eventDate: string;
      slice: SevenDaySlice;
      eventType: Exclude<
        EventEngineEventType,
        'UNEXPECTED_EVENT' | 'OBJECTIVE_AUTO_CLOSED'
      >;
      baseChancePercent: number;
      frequencyModifier: number;
      uncertaintyModifier: number;
      weeklyChancePercent: number;
      effectiveChancePercent: number;
      lotteryRoll: number;
    };

/**
 * Jalankan Mesin Kejadian berbasis hari yang terlewati (dipecah menjadi irisan 7 hari + sisa hari)
 * untuk seluruh jenis kejadian, termasuk Kejadian Tak Terduga.
 * - Peluang mingguan = peluang bulanan dibagi 4,3.
 * - Batas banjir membatasi jumlah kejadian undian per lompatan dan membuang kelebihan secara acak sebelum disimpan.
 * - Tenggat tugas = max(tanggal kejadian + durasi tenggat, Tanggal game sekarang + tenggat minimal).
 * - Memundurkan tanggal tidak membuat kejadian baru, tidak menghapus kejadian lama, dan tidak mengubah sisa hari.
 */
export async function runEventEngineForDateAdvance(
  params: RunEventEngineParams
): Promise<RunEventEngineResult> {
  const {
    saveId,
    userId,
    currentSave,
    saves,
    currentSeason,
    seasons,
    players,
    previousGameDate,
    newGameDate,
    t,
  } = params;

  const existingInbox = await getEventInbox(saveId);
  const inboxData: EventInboxData = existingInbox
    ? sanitizeEventInboxData(saveId, existingInbox.userId || userId, existingInbox)
    : sanitizeEventInboxData(saveId, userId, {});

  const cleanNewGameDate = isValidIsoDate(newGameDate) ? newGameDate.trim() : '';

  const effectiveAnchor = (() => {
    const prevValid = isValidIsoDate(previousGameDate)
      ? previousGameDate.trim()
      : '';
    const lastProcValid = isValidIsoDate(inboxData.lastProcessedGameDate)
      ? inboxData.lastProcessedGameDate.trim()
      : '';
    if (prevValid && lastProcValid) {
      return prevValid > lastProcValid ? prevValid : lastProcValid;
    }
    return prevValid || lastProcValid;
  })();

  const prevRemainderDays = Math.max(
    0,
    Math.min(6, Math.round(inboxData.remainderDays || 0))
  );

  // Inisialisasi tanggal patokan awal bila belum pernah ada
  if (!effectiveAnchor && cleanNewGameDate) {
    const saved = await saveEventInbox(saveId, userId, {
      ...inboxData,
      lastProcessedGameDate: cleanNewGameDate,
      remainderDays: prevRemainderDays,
    });
    return {
      processedMonthsCount: 0,
      processedSlicesCount: 0,
      elapsedDays: 0,
      remainderDays: saved.remainderDays,
      droppedByFloodLimitCount: 0,
      generatedEvents: [],
      unreadCount: saved.events.filter((e) => e.status === 'UNREAD').length,
      inboxData: saved,
      generatedUnexpectedEvents: [],
    };
  }

  const slicePlan = buildSevenDaySlices({
    anchorDate: effectiveAnchor,
    newGameDate: cleanNewGameDate,
    prevRemainderDays,
  });

  // Mundur atau tanggal sama -> tidak membuat/menghapus kejadian dan tidak mengubah sisa hari
  if (!cleanNewGameDate || slicePlan.elapsedDays <= 0) {
    return {
      processedMonthsCount: 0,
      processedSlicesCount: 0,
      elapsedDays: 0,
      remainderDays: prevRemainderDays,
      droppedByFloodLimitCount: 0,
      generatedEvents: [],
      unreadCount: inboxData.events.filter((e) => e.status === 'UNREAD').length,
      inboxData,
      generatedUnexpectedEvents: [],
    };
  }

  // Muat seluruh dokumen terkait dalam 1 batch paralel
  const [
    rawOwner,
    rawAssistant,
    rawAffiliate,
    rawWorldTour,
    rawUnexpected,
    rawMedical,
    rawNutritionist,
    rawTraining,
  ] = await Promise.all([
    getOwnerObjectives(saveId),
    getAssistantObjectives(saveId),
    getAffiliateClubs(saveId),
    getWorldTour(saveId),
    getUnexpectedEvents(saveId),
    getMedicalCenter(saveId),
    getNutritionist(saveId),
    getTrainingCenter(saveId),
  ]);

  let ownerData: OwnerObjectivesData = rawOwner
    ? sanitizeOwnerObjectivesData(saveId, rawOwner.userId || userId, rawOwner)
    : sanitizeOwnerObjectivesData(saveId, userId, {});
  let assistantData: AssistantObjectivesData = rawAssistant
    ? sanitizeAssistantObjectivesData(
        saveId,
        rawAssistant.userId || userId,
        rawAssistant
      )
    : sanitizeAssistantObjectivesData(saveId, userId, {});
  let affiliateData: AffiliateClubsData = rawAffiliate
    ? sanitizeAffiliateClubsData(
        saveId,
        rawAffiliate.userId || userId,
        rawAffiliate
      )
    : sanitizeAffiliateClubsData(saveId, userId, {});
  let unexpectedData: UnexpectedEventsData = rawUnexpected
    ? sanitizeUnexpectedEventsData(
        saveId,
        rawUnexpected.userId || userId,
        rawUnexpected
      )
    : sanitizeUnexpectedEventsData(saveId, userId, {});

  const medicalData: MedicalCenterData | null = rawMedical
    ? sanitizeMedicalCenterData(saveId, rawMedical.userId || userId, rawMedical)
    : null;
  const nutritionistData: NutritionistData | null = rawNutritionist
    ? sanitizeNutritionistData(
        saveId,
        rawNutritionist.userId || userId,
        rawNutritionist
      )
    : null;
  const trainingData: TrainingCenterData | null = rawTraining
    ? sanitizeTrainingCenterData(
        saveId,
        rawTraining.userId || userId,
        rawTraining,
        cleanNewGameDate
      )
    : null;

  const availableGameClubs = rawWorldTour?.availableGameConfig?.clubs || [];
  const otherSaves = saves.filter((s) => s.id !== currentSave.id);

  let ownerDirty = false;
  let assistantDirty = false;
  let affiliateDirty = false;
  let unexpectedDirty = false;

  const settings: EventInboxSettings =
    inboxData.settings || DEFAULT_EVENT_INBOX_SETTINGS;
  const minTaskDeadlineDays = Math.max(
    1,
    Math.round(
      settings.minTaskDeadlineDays ||
        unexpectedData.settings.minTaskDeadlineDays ||
        14
    )
  );
  const maxEventsPerJump = Math.max(
    1,
    Math.round(settings.maxEventsPerJump || DEFAULT_EVENT_INBOX_SETTINGS.maxEventsPerJump)
  );

  const deterministicEvents: EventInboxItem[] = [];
  const now = new Date().toISOString();

  const runDeterministicChecksAtDate = (checkDate: string) => {
    const ownerClose = autoCloseEligibleOwnerObjectives({
      ownerData,
      currentSeason,
      seasons,
      currentGameDate: checkDate,
    });
    if (ownerClose.changed) {
      ownerData = ownerClose.ownerData;
      ownerDirty = true;
      deterministicEvents.push(...ownerClose.closedEvents);
    }

    const assistantClose = autoCloseEligibleAssistantObjectives({
      assistantData,
      currentSeason,
      seasons,
      currentGameDate: checkDate,
    });
    if (assistantClose.changed) {
      assistantData = assistantClose.assistantData;
      assistantDirty = true;
      deterministicEvents.push(...assistantClose.closedEvents);
    }

    const expUnexpected = expireOverdueUnexpectedTasks({
      unexpectedData,
      ownerData,
      affiliateData,
      currentSeason,
      checkDate,
    });
    if (expUnexpected.unexpectedDirty) {
      unexpectedData = expUnexpected.unexpectedData;
      ownerData = expUnexpected.ownerData;
      affiliateData = expUnexpected.affiliateData;
      unexpectedDirty = true;
      if (expUnexpected.ownerDirty) ownerDirty = true;
      if (expUnexpected.affiliateDirty) affiliateDirty = true;
      deterministicEvents.push(...expUnexpected.inboxEvents);
    }
  };

  // Jika belum membentuk irisan 7 hari penuh, cukup periksa penutupan objektif & tenggat tugas pada tanggal baru
  if (slicePlan.slices.length === 0) {
    runDeterministicChecksAtDate(cleanNewGameDate);
  }

  // Pelacakan kapasitas sementara sebelum materialisasi (agar batas banjir bisa membuang kandidat tanpa merusak state)
  let tentativeOwnerActive = ownerData.objectives.filter(
    (o) => o.status === 'ACTIVE'
  ).length;
  let tentativeAssistantActive = assistantData.objectives.filter(
    (o) => o.status === 'ACTIVE'
  ).length;
  let tentativeAffiliateOccupied = countOccupiedAffiliateSlots(
    affiliateData.affiliates
  );
  let tentativePendingUnexpected = unexpectedData.tasks.filter(
    (t) => t.status === 'PENDING'
  ).length;
  let tentativeCooldownSlices = Math.max(
    0,
    Math.round(unexpectedData.cooldownSlicesRemaining || 0)
  );
  let cooldownWasDecremented = false;

  const lotteryCandidates: PendingLotteryCandidate[] = [];

  // Langkah 2: Proses berurutan tiap irisan 7 hari
  for (const slice of slicePlan.slices) {
    runDeterministicChecksAtDate(slice.checkDate);

    // Sinkronkan jumlah pending aktual bila ada tugas kedaluwarsa saat pemeriksaan irisan
    const actualPendingNow = unexpectedData.tasks.filter(
      (t) => t.status === 'PENDING'
    ).length;
    const tentativeAddedUnexpected = lotteryCandidates
      .filter((c): c is Extract<PendingLotteryCandidate, { kind: 'UNEXPECTED_EVENT' }> =>
        c.kind === 'UNEXPECTED_EVENT'
      )
      .reduce((sum, c) => sum + c.candidate.taskSlotsCount, 0);
    tentativePendingUnexpected = actualPendingNow + tentativeAddedUnexpected;

    const actualOwnerActive = ownerData.objectives.filter(
      (o) => o.status === 'ACTIVE'
    ).length;
    const tentativeAddedOwner = lotteryCandidates.filter(
      (c) => c.kind === 'STANDARD_EVENT' && c.eventType === 'NEW_OWNER_OBJECTIVE'
    ).length;
    tentativeOwnerActive = actualOwnerActive + tentativeAddedOwner;

    const actualAssistantActive = assistantData.objectives.filter(
      (o) => o.status === 'ACTIVE'
    ).length;
    const tentativeAddedAssistant = lotteryCandidates.filter(
      (c) => c.kind === 'STANDARD_EVENT' && c.eventType === 'NEW_ASSISTANT_OBJECTIVE'
    ).length;
    tentativeAssistantActive = actualAssistantActive + tentativeAddedAssistant;

    // 2A. Undi Kejadian Tak Terduga (peluang mingguan = bulanan / 4,3) jika diaktifkan di kedua tempat
    const inboxUnexpectedCfg = settings.eventConfigs.UNEXPECTED_EVENT;
    const unexpectedEnabledInInbox =
      !inboxUnexpectedCfg || inboxUnexpectedCfg.enabled;
    if (unexpectedEnabledInInbox) {
      const ueRoll = rollUnexpectedEventCandidatesForSlice({
        sliceIndex: slice.sliceIndex,
        sliceStartDate: slice.sliceStartDate,
        sliceEndDate: slice.sliceEndDate,
        frequency: settings.frequency,
        uncertaintyLevel: settings.uncertaintyLevel,
        unexpectedData,
        ownerData,
        affiliateData,
        medicalData,
        nutritionistData,
        trainingData,
        players,
        currentSeasonYear: currentSeason.seasonYear,
        tentativePendingTasksCount: tentativePendingUnexpected,
        tentativeCooldownSlices,
      });

      if (ueRoll.cooldownChanged && ueRoll.candidates.length === 0) {
        tentativeCooldownSlices = ueRoll.nextCooldownSlices;
        cooldownWasDecremented = true;
      } else if (ueRoll.candidates.length > 0) {
        for (const cand of ueRoll.candidates) {
          lotteryCandidates.push({
            kind: 'UNEXPECTED_EVENT',
            eventDate: cand.gameDate,
            candidate: cand,
          });
          tentativePendingUnexpected += cand.taskSlotsCount;
          if (cand.drawDetailsBase.cooldownTriggeredSlices > 0) {
            tentativeCooldownSlices = Math.max(
              tentativeCooldownSlices,
              cand.drawDetailsBase.cooldownTriggeredSlices
            );
          }
        }
      }
    }

    // 2B. Undi semua jenis kejadian lain (peluang mingguan = bulanan / 4,3)
    for (const eventType of LOTTERY_EVENT_TYPES) {
      if (eventType === 'UNEXPECTED_EVENT' || eventType === 'OBJECTIVE_AUTO_CLOSED') {
        continue;
      }
      const cfg = settings.eventConfigs[eventType];
      if (!cfg || !cfg.enabled || cfg.baseChancePercent <= 0) continue;

      const {
        frequencyModifier,
        uncertaintyModifier,
        effectiveChancePercent,
      } = calculateWeeklyEventChance(
        cfg.baseChancePercent,
        settings.frequency,
        settings.uncertaintyLevel
      );

      const lotteryRoll = Math.round(Math.random() * 10000) / 100;
      if (effectiveChancePercent <= 0 || lotteryRoll >= effectiveChancePercent) {
        continue;
      }

      // Validasi prasyarat ringan sebelum memasukkan kandidat undian agar batas banjir adil
      if (eventType === 'NEW_OWNER_OBJECTIVE') {
        if (tentativeOwnerActive >= ownerData.settings.maxActiveObjectives) continue;
        if ((settings.ownerObjectiveTemplates || []).length === 0) continue;
        tentativeOwnerActive += 1;
      } else if (eventType === 'NEW_ASSISTANT_OBJECTIVE') {
        if (tentativeAssistantActive >= assistantData.settings.maxActiveObjectives) continue;
        tentativeAssistantActive += 1;
      } else if (eventType === 'OWNER_TRUST_EVENT') {
        if ((settings.trustEventTemplates || []).length === 0) continue;
      } else if (eventType === 'AFFILIATE_RELATIONSHIP_EVENT') {
        const activeAff = affiliateData.affiliates.filter((a) => a.status === 'ACTIVE');
        if (activeAff.length === 0 || (settings.affiliateRelEventTemplates || []).length === 0) {
          continue;
        }
      } else if (eventType === 'AFFILIATE_OFFER') {
        if (tentativeAffiliateOccupied >= affiliateData.settings.maxSlots) continue;
        const minTrustReq = affiliateData.settings.minOwnerTrustToPropose || 0;
        if (minTrustReq > 0 && ownerData.trustValue < minTrustReq) continue;
      }

      const eventDate = randomDateInSlice(slice.sliceStartDate, slice.sliceEndDate);
      lotteryCandidates.push({
        kind: 'STANDARD_EVENT',
        eventDate,
        slice,
        eventType,
        baseChancePercent: cfg.baseChancePercent,
        frequencyModifier,
        uncertaintyModifier,
        weeklyChancePercent: effectiveChancePercent,
        effectiveChancePercent,
        lotteryRoll,
      });
    }
  }

  // Simpan pengurangan masa tenang irisan bila sempat berlangsung
  if (cooldownWasDecremented) {
    unexpectedData = {
      ...unexpectedData,
      cooldownSlicesRemaining: tentativeCooldownSlices,
      cooldownMonthsRemaining:
        tentativeCooldownSlices > 0 ? Math.ceil(tentativeCooldownSlices / 4.3) : 0,
      updatedAt: now,
    };
    unexpectedDirty = true;
  }

  // Langkah 3: Terapkan Batas Banjir sebelum mewujudkan efek ke data save (tidak meninggalkan orphan)
  let droppedByFloodLimitCount = 0;
  const survivingCandidates = [...lotteryCandidates];
  while (survivingCandidates.length > maxEventsPerJump) {
    const dropIndex = randomInt(0, survivingCandidates.length - 1);
    survivingCandidates.splice(dropIndex, 1);
    droppedByFloodLimitCount++;
  }

  // Urutkan kronologis dari tanggal terlama ke terbaru
  survivingCandidates.sort((a, b) => a.eventDate.localeCompare(b.eventDate));

  const generatedUnexpectedEvents: UnexpectedEventInstance[] = [];
  const materializedLotteryEvents: EventInboxItem[] = [];

  // Langkah 4: Wujudkan kandidat yang lolos batas banjir secara berurutan
  for (const item of survivingCandidates) {
    if (item.kind === 'UNEXPECTED_EVENT') {
      const mat = await materializeUnexpectedEventCandidateAsync({
        candidate: item.candidate,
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
        newGameDate: cleanNewGameDate,
        minTaskDeadlineDays,
      });
      if (mat) {
        unexpectedData = mat.unexpectedData;
        unexpectedDirty = true;
        generatedUnexpectedEvents.push(mat.instance);
        materializedLotteryEvents.push(mat.inboxItem);
      }
      continue;
    }

    const {
      eventDate,
      slice,
      eventType,
      baseChancePercent,
      frequencyModifier,
      uncertaintyModifier,
      weeklyChancePercent,
      effectiveChancePercent,
      lotteryRoll,
    } = item;
    const monthKey = eventDate.slice(0, 7);
    const eventId = makeEngineId('evt');
    const sliceLabel = `Irisan #${slice.sliceIndex} (${formatGameDateLabel(
      slice.sliceStartDate
    )} – ${formatGameDateLabel(slice.sliceEndDate)})`;

    if (eventType === 'NEW_OWNER_OBJECTIVE') {
      const activeCount = ownerData.objectives.filter(
        (o) => o.status === 'ACTIVE'
      ).length;
      if (activeCount >= ownerData.settings.maxActiveObjectives) continue;
      const tplPool = settings.ownerObjectiveTemplates || [];
      if (tplPool.length === 0) continue;

      const tpl = pickRandom(tplPool);
      const trustOnSuccess = randomInt(
        settings.ownerObjectiveTrustSuccessMin,
        settings.ownerObjectiveTrustSuccessMax
      );
      const trustOnFailure = randomInt(
        settings.ownerObjectiveTrustFailureMin,
        settings.ownerObjectiveTrustFailureMax
      );

      const randomRewardVal = pickRandomizedNumericValueString(
        tpl.rewardValueMin ?? null,
        tpl.rewardValueMax ?? null,
        tpl.rewardValuePrefix || ''
      );
      const randomPenaltyVal = pickRandomizedNumericValueString(
        tpl.penaltyValueMin ?? null,
        tpl.penaltyValueMax ?? null,
        tpl.penaltyValuePrefix || ''
      );

      let deadlineType: OwnerObjective['deadlineType'] = 'END_OF_SEASON';
      let deadlineSeasonYear = currentSeason.seasonYear;
      let deadlineDate = '';
      if (tpl.deadlinePreference === 'NONE') {
        deadlineType = 'NONE';
        deadlineSeasonYear = '';
      } else if (tpl.deadlinePreference === 'MID_SEASON') {
        deadlineType = 'SPECIFIC_DATE';
        deadlineSeasonYear = '';
        const rawDeadline = addDaysToIso(eventDate, randomInt(45, 110));
        deadlineDate = clampDeadlineToMinimum(
          rawDeadline,
          cleanNewGameDate,
          minTaskDeadlineDays
        );
      }

      const catDefault = ownerData.settings.itemCatalog[0];
      const rewards: OwnerObjectiveRewardItem[] = tpl.rewardDescription.trim()
        ? [
            {
              id: makeEngineId('obj_rew'),
              categoryId: catDefault?.id || '',
              categoryName: catDefault?.name || 'Hadiah Owner',
              description: tpl.rewardDescription.trim(),
              value: randomRewardVal,
              isClaimed: false,
              claimedAt: null,
            },
          ]
        : [];
      const penalties: OwnerObjectivePenaltyItem[] = tpl.penaltyDescription.trim()
        ? [
            {
              id: makeEngineId('obj_pen'),
              categoryId: catDefault?.id || '',
              categoryName: catDefault?.name || 'Sanksi Owner',
              description: tpl.penaltyDescription.trim(),
              value: randomPenaltyVal,
              isApplied: false,
              appliedAt: null,
            },
          ]
        : [];

      const newObjId = makeEngineId('obj');
      const newObj: OwnerObjective = {
        id: newObjId,
        title: tpl.title,
        description: tpl.description,
        triggerReason: 'Mesin Kejadian (Otomatis)',
        givenDate: eventDate,
        deadlineType,
        deadlineSeasonYear,
        deadlineSeasonStart: '',
        deadlineSeasonEnd: '',
        deadlineDate,
        hasProgress: Boolean(tpl.hasProgress && tpl.progressTarget !== null),
        progressTarget:
          tpl.hasProgress && tpl.progressTarget !== null
            ? tpl.progressTarget
            : null,
        progressCurrent: 0,
        progressUnit: tpl.hasProgress ? tpl.progressUnit : '',
        trustOnSuccess,
        trustOnFailure,
        rewards,
        penalties,
        status: 'ACTIVE',
        completedAt: null,
        completedGameDate: '',
        completedSeasonYear: '',
        isAutoGenerated: true,
        autoEventId: eventId,
        createdAt: now,
        updatedAt: now,
      };

      ownerData = {
        ...ownerData,
        objectives: [newObj, ...ownerData.objectives],
      };
      ownerDirty = true;

      materializedLotteryEvents.push({
        id: eventId,
        eventType,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        title: `Objektif Owner Baru: ${tpl.title}`,
        summary: `Owner langsung menugaskan "${tpl.title}" (Efek berhasil +${trustOnSuccess}, gagal ${trustOnFailure}${
          randomRewardVal ? `, hadiah ${randomRewardVal}` : ''
        }${randomPenaltyVal ? `, sanksi ${randomPenaltyVal}` : ''}).`,
        status: 'UNREAD',
        relatedTab: 'OWNER_OBJECTIVES',
        relatedEntityId: newObjId,
        drawDetails: {
          monthKey,
          baseChancePercent,
          frequencyModifier,
          uncertaintyModifier,
          effectiveChancePercent,
          weeklyChancePercent,
          lotteryRoll,
          sliceIndex: slice.sliceIndex,
          sliceStartDate: slice.sliceStartDate,
          sliceEndDate: slice.sliceEndDate,
          randomParams: {
            'Irisan 7 Hari': sliceLabel,
            Templat: tpl.title,
            'Efek Berhasil': `+${trustOnSuccess}`,
            'Efek Gagal': `${trustOnFailure}`,
            ...(randomRewardVal ? { 'Nilai Hadiah': randomRewardVal } : {}),
            ...(randomPenaltyVal ? { 'Nilai Hukuman': randomPenaltyVal } : {}),
            'Batas Waktu':
              deadlineType === 'SPECIFIC_DATE'
                ? formatGameDateLabel(deadlineDate)
                : deadlineType === 'END_OF_SEASON'
                ? `Akhir musim ${currentSeason.seasonYear}`
                : 'Tanpa batas',
          },
        },
        createdAt: now,
      });
    } else if (eventType === 'NEW_ASSISTANT_OBJECTIVE') {
      const activeCount = assistantData.objectives.filter(
        (o) => o.status === 'ACTIVE'
      ).length;
      if (activeCount >= assistantData.settings.maxActiveObjectives) continue;

      const { draft } = generateRandomAssistantObjectiveDraft({
        settings: assistantData.settings,
        existingObjectives: assistantData.objectives,
        players,
        currentSeason,
        seasons,
      });
      if (!draft) continue;

      const varied = applyRandomNumericVarianceToAssistantTemplate(
        draft.template.tiers,
        draft.template.penaltyText,
        settings.assistantNumericVarianceMin,
        settings.assistantNumericVarianceMax
      );

      const useSpecificDeadline = Math.random() < 0.45;
      const deadlineType: AssistantObjective['deadlineType'] =
        useSpecificDeadline ? 'SPECIFIC_DATE' : 'END_OF_SEASON';
      const deadlineDate = useSpecificDeadline
        ? clampDeadlineToMinimum(
            addDaysToIso(eventDate, randomInt(35, 95)),
            cleanNewGameDate,
            minTaskDeadlineDays
          )
        : '';
      const deadlineSeasonYear = useSpecificDeadline
        ? ''
        : currentSeason.seasonYear;

      const newAObjId = makeEngineId('aobj');
      const newObj: AssistantObjective = {
        id: newAObjId,
        title: draft.title,
        sponsorName: draft.sponsorName,
        source: 'RANDOM',
        templateId: draft.template.id,
        startDate: eventDate,
        deadlineType,
        deadlineSeasonYear,
        deadlineSeasonStart: '',
        deadlineSeasonEnd: '',
        deadlineDate,
        notes: draft.template.notes || 'Dibuat otomatis oleh Mesin Kejadian.',
        targetType: draft.targetType,
        playerId:
          draft.targetType === 'INDIVIDUAL' && draft.player
            ? draft.player.id
            : null,
        playerName:
          draft.targetType === 'INDIVIDUAL' && draft.player
            ? draft.player.name
            : '',
        playerPosition:
          draft.targetType === 'INDIVIDUAL' && draft.player
            ? draft.player.position
            : '',
        groupLabel: draft.targetType === 'GROUP' ? draft.groupLabel : '',
        groupMemberMode:
          draft.targetType === 'GROUP' ? 'CRITERIA' : 'MANUAL',
        groupCriteria:
          draft.targetType === 'GROUP' ? draft.groupCriteria : null,
        groupMembers:
          draft.targetType === 'GROUP' ? draft.groupMembers : [],
        ruleMode: draft.template.ruleMode,
        accumulationMetricId: draft.template.accumulationMetricId,
        accumulationMetricName: draft.template.accumulationMetricName,
        conditionGroups: draft.template.conditionGroups,
        minQualifyingMembersPerMatch:
          draft.template.minQualifyingMembersPerMatch,
        tiers: varied.tiers,
        tierRewardMode: assistantData.settings.tierRewardMode || 'HIGHEST_ONLY',
        penaltyText: varied.penaltyText,
        applyScope: 'PER_MEMBER',
        minMemberContributionForReward: null,
        status: 'ACTIVE',
        completedAt: null,
        completedGameDate: '',
        completedSeasonYear: '',
        rewardClaims: [],
        penaltyApplications: [],
        isAutoGenerated: true,
        autoEventId: eventId,
        createdAt: now,
        updatedAt: now,
      };

      assistantData = {
        ...assistantData,
        objectives: [newObj, ...assistantData.objectives],
      };
      assistantDirty = true;

      const targetDesc =
        draft.targetType === 'INDIVIDUAL' && draft.player
          ? `${draft.player.name} (${draft.player.position})`
          : `${draft.groupLabel} (${draft.groupMembers.length} pemain)`;

      materializedLotteryEvents.push({
        id: eventId,
        eventType,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        title: `Objektif Asisten Manager: ${draft.title}`,
        summary: `Target baru untuk ${targetDesc}${
          draft.sponsorName ? ` · Sponsor: ${draft.sponsorName}` : ''
        }.`,
        status: 'UNREAD',
        relatedTab: 'ASSISTANT_OBJECTIVES',
        relatedEntityId: newAObjId,
        drawDetails: {
          monthKey,
          baseChancePercent,
          frequencyModifier,
          uncertaintyModifier,
          effectiveChancePercent,
          weeklyChancePercent,
          lotteryRoll,
          sliceIndex: slice.sliceIndex,
          sliceStartDate: slice.sliceStartDate,
          sliceEndDate: slice.sliceEndDate,
          randomParams: {
            'Irisan 7 Hari': sliceLabel,
            Templat: draft.template.name,
            Target: targetDesc,
            Sponsor: draft.sponsorName || '-',
            ...(varied.variedSummary
              ? { 'Variasi Nilai': varied.variedSummary }
              : {}),
            'Batas Waktu':
              deadlineType === 'SPECIFIC_DATE'
                ? formatGameDateLabel(deadlineDate)
                : `Akhir musim ${currentSeason.seasonYear}`,
          },
        },
        createdAt: now,
      });
    } else if (eventType === 'OWNER_TRUST_EVENT') {
      const tplPool = settings.trustEventTemplates || [];
      if (tplPool.length === 0) continue;
      const tpl = pickRandom(tplPool);
      const rawDelta = randomInt(tpl.minDelta, tpl.maxDelta);
      const prevTrust = ownerData.trustValue;
      const nextTrust = clampTrustValue(
        prevTrust + rawDelta,
        ownerData.settings.trustMin,
        ownerData.settings.trustMax
      );
      const actualDelta = nextTrust - prevTrust;

      const thId = makeEngineId('th');
      const historyEntry: OwnerTrustHistoryEntry = {
        id: thId,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        reason: `[Mesin Kejadian] ${tpl.title}${
          tpl.description ? ` — ${tpl.description}` : ''
        }`,
        objectiveId: null,
        objectiveTitle: tpl.title,
        sourceType: 'AUTO_EVENT',
        linkedStatusHistoryId: null,
        delta: actualDelta,
        previousValue: prevTrust,
        newValue: nextTrust,
        createdAt: now,
      };

      ownerData = {
        ...ownerData,
        trustValue: nextTrust,
        trustHistory: [historyEntry, ...ownerData.trustHistory],
      };
      ownerDirty = true;

      const deltaLabel =
        actualDelta > 0
          ? `+${actualDelta}`
          : actualDelta < 0
          ? `${actualDelta}`
          : '0';

      materializedLotteryEvents.push({
        id: eventId,
        eventType,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        title: `${tpl.title} (${deltaLabel})`,
        summary: `${tpl.description} Meter kepercayaan owner berubah dari ${prevTrust} menjadi ${nextTrust}.`,
        status: 'UNREAD',
        relatedTab: 'OWNER_OBJECTIVES',
        relatedEntityId: thId,
        drawDetails: {
          monthKey,
          baseChancePercent,
          frequencyModifier,
          uncertaintyModifier,
          effectiveChancePercent,
          weeklyChancePercent,
          lotteryRoll,
          sliceIndex: slice.sliceIndex,
          sliceStartDate: slice.sliceStartDate,
          sliceEndDate: slice.sliceEndDate,
          randomParams: {
            'Irisan 7 Hari': sliceLabel,
            Kejadian: tpl.title,
            Sifat: STORED_SENTIMENT_LABELS[tpl.sentiment],
            'Rentang Poin': `${tpl.minDelta} s.d. ${tpl.maxDelta}`,
            'Perubahan Aktual': `${deltaLabel} (${prevTrust} → ${nextTrust})`,
          },
        },
        createdAt: now,
      });
    } else if (eventType === 'AFFILIATE_RELATIONSHIP_EVENT') {
      const activeAffiliates = affiliateData.affiliates.filter(
        (a) => a.status === 'ACTIVE'
      );
      if (activeAffiliates.length === 0) continue;
      const relPool = settings.affiliateRelEventTemplates || [];
      if (relPool.length === 0) continue;

      const club: AffiliateClubEntry = pickRandom(activeAffiliates);
      const tpl = pickRandom(relPool);
      const rawDelta = randomInt(tpl.minDelta, tpl.maxDelta);

      const prevRel = club.relationship;
      const nextRel = clampRelationship(
        prevRel + rawDelta,
        affiliateData.settings.relationshipMin,
        affiliateData.settings.relationshipMax
      );
      const actualDelta = nextRel - prevRel;
      const effectiveMinRel = getEffectiveMinRelationship(
        club,
        affiliateData.settings
      );
      const nextStatus = resolveAffiliateStatus({
        ownerApproval: club.ownerApproval,
        relationship: nextRel,
        minRelationshipForActive: effectiveMinRel,
        isEnded: false,
        source: club.source,
      });

      const relHistId = makeEngineId('relh');
      const histEntry: AffiliateRelationshipHistoryEntry = {
        id: relHistId,
        affiliateId: club.id,
        clubName: club.clubName,
        eventId: null,
        eventName: tpl.title,
        reason: `[Mesin Kejadian] ${tpl.description || tpl.title}`,
        delta: actualDelta,
        previousValue: prevRel,
        newValue: nextRel,
        previousStatus: club.status,
        newStatus: nextStatus,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        createdAt: now,
      };

      affiliateData = {
        ...affiliateData,
        affiliates: affiliateData.affiliates.map((a) =>
          a.id === club.id
            ? {
                ...a,
                relationship: nextRel,
                status: nextStatus,
                updatedAt: now,
              }
            : a
        ),
        relationshipHistory: [histEntry, ...affiliateData.relationshipHistory],
      };
      affiliateDirty = true;

      const deltaLabel =
        actualDelta > 0
          ? `+${actualDelta}`
          : actualDelta < 0
          ? `${actualDelta}`
          : '0';

      materializedLotteryEvents.push({
        id: eventId,
        eventType,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        title: `Hubungan ${club.clubName}: ${tpl.title} (${deltaLabel})`,
        summary: `${tpl.description} Hubungan berubah ${prevRel} → ${nextRel}${
          nextStatus !== club.status ? ' (Status menjadi Ditangguhkan)' : ''
        }.`,
        status: 'UNREAD',
        relatedTab: 'AFFILIATE_CLUB',
        relatedEntityId: club.id,
        drawDetails: {
          monthKey,
          baseChancePercent,
          frequencyModifier,
          uncertaintyModifier,
          effectiveChancePercent,
          weeklyChancePercent,
          lotteryRoll,
          sliceIndex: slice.sliceIndex,
          sliceStartDate: slice.sliceStartDate,
          sliceEndDate: slice.sliceEndDate,
          randomParams: {
            'Irisan 7 Hari': sliceLabel,
            'Klub Mitra': club.clubName,
            Kejadian: tpl.title,
            Sifat: STORED_SENTIMENT_LABELS[tpl.sentiment],
            'Perubahan Hubungan': `${deltaLabel} (${prevRel} → ${nextRel})`,
          },
        },
        createdAt: now,
      });
    } else if (eventType === 'AFFILIATE_OFFER') {
      const occupied = countOccupiedAffiliateSlots(affiliateData.affiliates);
      if (occupied >= affiliateData.settings.maxSlots) continue;
      const minTrustReq = affiliateData.settings.minOwnerTrustToPropose || 0;
      if (minTrustReq > 0 && ownerData.trustValue < minTrustReq) continue;

      const offers = generateRandomAffiliateOffers({
        settings: affiliateData.settings,
        availableGameClubs,
        otherSaves,
        existingAffiliates: affiliateData.affiliates,
        currentSaveClubName: currentSave.club,
        activeSeasonYear: currentSeason.seasonYear,
        offerCount: 1,
        t,
      });
      if (offers.length === 0) continue;

      const offerDraft = offers[0];
      const pendingOffer: AffiliatePendingOffer = {
        ...offerDraft,
        createdAt: now,
      };
      const existingPending = affiliateData.pendingOffers || [];
      affiliateData = {
        ...affiliateData,
        pendingOffers: [pendingOffer, ...existingPending].slice(0, 20),
      };
      affiliateDirty = true;

      const clubLabel = offerDraft.clubName || 'Klub Calon Mitra (pilih klub)';
      materializedLotteryEvents.push({
        id: eventId,
        eventType,
        gameDate: eventDate,
        seasonYear: currentSeason.seasonYear,
        title: `Tawaran Afiliasi dari ${clubLabel}`,
        summary: `Proposal kemitraan "${offerDraft.partnershipTypeName}" Level ${offerDraft.level} (${offerDraft.durationSeasons} musim, biaya ${formatAffiliateEuro(
          offerDraft.annualFee
        )}/thn) menunggu keputusan Anda di Klub Afiliasi.`,
        status: 'UNREAD',
        relatedTab: 'AFFILIATE_CLUB',
        relatedEntityId: pendingOffer.id,
        drawDetails: {
          monthKey,
          baseChancePercent,
          frequencyModifier,
          uncertaintyModifier,
          effectiveChancePercent,
          weeklyChancePercent,
          lotteryRoll,
          sliceIndex: slice.sliceIndex,
          sliceStartDate: slice.sliceStartDate,
          sliceEndDate: slice.sliceEndDate,
          randomParams: {
            'Irisan 7 Hari': sliceLabel,
            Klub: clubLabel,
            Jenis: offerDraft.partnershipTypeName,
            Level: `Level ${offerDraft.level}`,
            Durasi: `${offerDraft.durationSeasons} musim`,
            'Biaya Tahunan': formatAffiliateEuro(offerDraft.annualFee),
          },
        },
        createdAt: now,
      });
    }
  }

  // Langkah 5: Pemeriksaan deterministik akhir pada tanggal tujuan
  if (slicePlan.slices.length > 0) {
    runDeterministicChecksAtDate(cleanNewGameDate);
  }

  const allNewEvents = [...deterministicEvents, ...materializedLotteryEvents].sort((a, b) => {
    const dateCmp = (a.gameDate || '').localeCompare(b.gameDate || '');
    if (dateCmp !== 0) return dateCmp;
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });

  // Perbarui lastProcessedGameDate (maju saja) & sisa hari, lalu simpan dalam 1 batch paralel
  const maxProcessedDate =
    !inboxData.lastProcessedGameDate ||
    cleanNewGameDate > inboxData.lastProcessedGameDate
      ? cleanNewGameDate
      : inboxData.lastProcessedGameDate;

  const combinedEvents = [...allNewEvents, ...inboxData.events]
    .sort((a, b) => {
      const dateCmp = (b.gameDate || '').localeCompare(a.gameDate || '');
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    })
    .slice(0, 1500);

  let savedUnexpectedPromise: Promise<UnexpectedEventsData> | null = null;
  const savePromises: Promise<unknown>[] = [
    saveEventInbox(saveId, userId, {
      ...inboxData,
      lastProcessedGameDate: maxProcessedDate,
      remainderDays: slicePlan.nextRemainderDays,
      events: combinedEvents,
    }),
  ];
  if (ownerDirty) {
    savePromises.push(saveOwnerObjectives(saveId, userId, ownerData));
  }
  if (assistantDirty) {
    savePromises.push(saveAssistantObjectives(saveId, userId, assistantData));
  }
  if (affiliateDirty) {
    savePromises.push(saveAffiliateClubs(saveId, userId, affiliateData));
  }
  if (unexpectedDirty) {
    savedUnexpectedPromise = saveUnexpectedEvents(saveId, userId, unexpectedData);
    savePromises.push(savedUnexpectedPromise);
  }

  const [savedInbox] = (await Promise.all(savePromises)) as [EventInboxData];
  const finalUnexpectedData = savedUnexpectedPromise
    ? await savedUnexpectedPromise
    : unexpectedData;

  return {
    processedMonthsCount: slicePlan.sliceCount,
    processedSlicesCount: slicePlan.sliceCount,
    elapsedDays: slicePlan.elapsedDays,
    remainderDays: savedInbox.remainderDays,
    droppedByFloodLimitCount,
    generatedEvents: allNewEvents,
    unreadCount: savedInbox.events.filter((e) => e.status === 'UNREAD').length,
    inboxData: savedInbox,
    generatedUnexpectedEvents,
    unexpectedData: finalUnexpectedData,
  };
}
