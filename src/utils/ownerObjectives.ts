import {
  DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS,
  DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS,
  DEFAULT_OWNER_ACHIEVEMENT_SCOPES,
  OwnerAchievementCatalogItem,
  OwnerAchievementScopeRule,
  OwnerObjective,
  OwnerObjectiveStatus,
  OwnerObjectivesSettings,
  OwnerTrustHistoryEntry,
  Season,
} from '../types';
import { isValidIsoDate, parseSeasonStartYear } from './age';
import { formatShortIdDate } from './medicalCenter';

export function clampTrustValue(
  value: number,
  min: number,
  max: number
): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
  const num = Number.isFinite(value) ? value : safeMin;
  return Math.max(safeMin, Math.min(safeMax, num));
}

export function getTrustPercent(
  value: number,
  min: number,
  max: number
): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 100;
  const clamped = clampTrustValue(value, safeMin, safeMax);
  return ((clamped - safeMin) / (safeMax - safeMin)) * 100;
}

export type TrustZone = 'LOW' | 'MEDIUM' | 'HIGH';

export function getTrustZone(percent: number): {
  zone: TrustZone;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (percent < 30) {
    return {
      zone: 'LOW',
      label: 'Rendah (<30%)',
      barClass: 'bg-red-500',
      textClass: 'text-red-400',
    };
  }
  if (percent <= 70) {
    return {
      zone: 'MEDIUM',
      label: 'Stabil (30%–70%)',
      barClass: 'bg-amber-400',
      textClass: 'text-amber-300',
    };
  }
  return {
    zone: 'HIGH',
    label: 'Tinggi (>70%)',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-400',
  };
}

function getSeasonEndIso(seasonLabel: string): string | null {
  const startYear = parseSeasonStartYear(seasonLabel);
  if (startYear === null) return null;
  return `${startYear + 1}-06-30`;
}

function isSeasonAfter(
  currentSeason: Pick<Season, 'seasonYear' | 'order'>,
  targetSeasonLabel: string,
  allSeasons?: Season[]
): boolean {
  const cleanTarget = (targetSeasonLabel || '').trim();
  if (!cleanTarget) return false;

  const curStart = parseSeasonStartYear(currentSeason.seasonYear);
  const tgtStart = parseSeasonStartYear(cleanTarget);
  if (curStart !== null && tgtStart !== null) {
    return curStart > tgtStart;
  }

  if (allSeasons && allSeasons.length > 0) {
    const tgtSeasonObj = allSeasons.find(
      (s) => s.seasonYear.trim().toLowerCase() === cleanTarget.toLowerCase()
    );
    if (tgtSeasonObj) {
      return currentSeason.order > tgtSeasonObj.order;
    }
  }

  return false;
}

/**
 * Mengecek apakah batas waktu objektif aktif sudah terlewati berdasarkan
 * Tanggal game sekarang (Training Center) atau musim yang sedang dipilih.
 */
export function isObjectiveOverdue(
  objective: Pick<
    OwnerObjective,
    | 'status'
    | 'deadlineType'
    | 'deadlineSeasonYear'
    | 'deadlineSeasonStart'
    | 'deadlineSeasonEnd'
    | 'deadlineDate'
  >,
  currentGameDate: string,
  currentSeason: Pick<Season, 'seasonYear' | 'order'> | null | undefined,
  allSeasons?: Season[]
): boolean {
  if (objective.status !== 'ACTIVE') return false;

  if (objective.deadlineType === 'NONE') {
    return false;
  }

  if (objective.deadlineType === 'SPECIFIC_DATE') {
    const target = (objective.deadlineDate || '').trim();
    if (!isValidIsoDate(target) || !isValidIsoDate(currentGameDate)) {
      return false;
    }
    return currentGameDate.trim() > target;
  }

  if (objective.deadlineType === 'END_OF_SEASON') {
    const targetSeason = (objective.deadlineSeasonYear || '').trim();
    if (!targetSeason) return false;

    if (currentSeason && isSeasonAfter(currentSeason, targetSeason, allSeasons)) {
      return true;
    }

    const seasonEndIso = getSeasonEndIso(targetSeason);
    if (seasonEndIso && isValidIsoDate(currentGameDate)) {
      return currentGameDate.trim() > seasonEndIso;
    }
    return false;
  }

  if (objective.deadlineType === 'SEASON_RANGE') {
    const targetEndSeason = (
      objective.deadlineSeasonEnd ||
      objective.deadlineSeasonStart ||
      ''
    ).trim();
    if (!targetEndSeason) return false;

    if (currentSeason && isSeasonAfter(currentSeason, targetEndSeason, allSeasons)) {
      return true;
    }

    const seasonEndIso = getSeasonEndIso(targetEndSeason);
    if (seasonEndIso && isValidIsoDate(currentGameDate)) {
      return currentGameDate.trim() > seasonEndIso;
    }
    return false;
  }

  return false;
}

export function formatObjectiveDeadline(
  obj: Pick<
    OwnerObjective,
    | 'deadlineType'
    | 'deadlineSeasonYear'
    | 'deadlineSeasonStart'
    | 'deadlineSeasonEnd'
    | 'deadlineDate'
  >,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  const tr = t ?? ((k: string) => k);
  if (obj.deadlineType === 'NONE') {
    return t ? tr('seasonLabel.noLimit') : 'No limit';
  }
  if (obj.deadlineType === 'END_OF_SEASON') {
    const yr = (obj.deadlineSeasonYear || '').trim();
    return yr
      ? t
        ? tr('seasonLabel.endOfSeason', { season: yr })
        : `End of season ${yr}`
      : t
        ? tr('seasonLabel.endOfThisSeason')
        : 'End of this season';
  }
  if (obj.deadlineType === 'SEASON_RANGE') {
    const start = (obj.deadlineSeasonStart || '').trim();
    const end = (obj.deadlineSeasonEnd || '').trim();
    if (start && end) {
      return t
        ? tr('seasonLabel.ownerSeasonRange', { start, end })
        : `Season range ${start} – ${end}`;
    }
    if (start) {
      return t ? tr('seasonLabel.fromSeason', { start }) : `From season ${start}`;
    }
    if (end) {
      return t ? tr('seasonLabel.untilSeason', { end }) : `Until season ${end}`;
    }
    return t ? tr('seasonLabel.seasonRangeDefault') : 'Season range';
  }
  if (obj.deadlineType === 'SPECIFIC_DATE') {
    const dt = (obj.deadlineDate || '').trim();
    return dt ? formatShortIdDate(dt) : t ? tr('seasonLabel.specificDate') : 'Specific date';
  }
  return t ? tr('seasonLabel.noLimit') : 'No limit';
}

export function getObjectiveDeadlineSortKey(
  obj: Pick<
    OwnerObjective,
    | 'deadlineType'
    | 'deadlineSeasonYear'
    | 'deadlineSeasonStart'
    | 'deadlineSeasonEnd'
    | 'deadlineDate'
  >
): string {
  if (obj.deadlineType === 'SPECIFIC_DATE') {
    return isValidIsoDate(obj.deadlineDate) ? obj.deadlineDate.trim() : '9999-12-30';
  }
  if (obj.deadlineType === 'END_OF_SEASON') {
    return getSeasonEndIso(obj.deadlineSeasonYear) || '9999-12-30';
  }
  if (obj.deadlineType === 'SEASON_RANGE') {
    return (
      getSeasonEndIso(obj.deadlineSeasonEnd || obj.deadlineSeasonStart) ||
      '9999-12-30'
    );
  }
  return '9999-12-31';
}

export const OBJECTIVE_STATUS_LABELS: Record<OwnerObjectiveStatus, string> = {
  ACTIVE: 'Aktif',
  SUCCEEDED: 'Berhasil',
  FAILED: 'Gagal',
  CANCELLED: 'Dibatalkan',
};

export function formatTrustDelta(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return '0';
}

export function resolveEffectiveObjectiveTrust(
  objective: Pick<OwnerObjective, 'trustOnSuccess' | 'trustOnFailure'>,
  settings: Pick<
    OwnerObjectivesSettings,
    'defaultTrustOnSuccess' | 'defaultTrustOnFailure'
  >
): {
  onSuccess: number;
  onSuccessIsDefault: boolean;
  onFailure: number;
  onFailureIsDefault: boolean;
} {
  const hasOwnSuccess =
    objective.trustOnSuccess !== null && objective.trustOnSuccess !== undefined;
  const hasOwnFailure =
    objective.trustOnFailure !== null && objective.trustOnFailure !== undefined;

  return {
    onSuccess: hasOwnSuccess
      ? objective.trustOnSuccess!
      : settings.defaultTrustOnSuccess,
    onSuccessIsDefault: !hasOwnSuccess,
    onFailure: hasOwnFailure
      ? objective.trustOnFailure!
      : settings.defaultTrustOnFailure,
    onFailureIsDefault: !hasOwnFailure,
  };
}

export interface AchievementKeywordMatch {
  item: OwnerAchievementCatalogItem;
  matchedVariant: string;
}

export type AchievementConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type AchievementEvalOrigin =
  | 'CATALOG'
  | 'LOCAL_ENGINE'
  | 'GENERAL_FALLBACK'
  | 'AI'
  | 'MANUAL';

export interface AchievementTieredEvaluation {
  basePoints: number;
  tierName: string;
  confidence: AchievementConfidence;
  origin: 'CATALOG' | 'LOCAL_ENGINE' | 'GENERAL_FALLBACK';
  originLabel: string;
  breakdown: string;
  matchedCatalogId: string | null;
  matchedVariant: string;
  direction: 'POSITIVE' | 'NEGATIVE' | 'NONE';
  directionKeyword: string;
  scopeName: string;
  scopeKeyword: string;
  hasHalfPositiveModifier: boolean;
  halfPositiveKeyword: string;
}

const COMMON_CONJUNCTIONS = new Set([
  'dan',
  'atau',
  'serta',
  'yang',
  'di',
  'ke',
  'dari',
  'untuk',
  'pada',
  'dengan',
  'dalam',
  'oleh',
  'sebagai',
  'karena',
  'lalu',
  'maupun',
  'agar',
  'supaya',
  'and',
  'or',
  'the',
  'a',
  'an',
  'in',
  'on',
  'at',
  'to',
  'for',
  'of',
  'by',
  'with',
  'from',
  'as',
  'into',
  'upon',
]);

/**
 * Normalisasi teks pencapaian: huruf kecil, hapus tanda baca, pertahankan frasa 'out of',
 * dan hapus kata sambung umum bahasa Indonesia & Inggris.
 */
export function normalizeAchievementText(raw: string): string {
  const lower = (raw || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!lower) return '';

  // Jaga frasa "out of" agar tidak menyusut menjadi "out" saja
  const protectedOutOf = lower.replace(/\bout of\b/g, 'out_of');
  const tokens = protectedOutOf
    .split(' ')
    .filter((tok) => tok !== '' && !COMMON_CONJUNCTIONS.has(tok));

  return tokens.join(' ').trim();
}

export function hasNormalizedPhrase(
  normalizedText: string,
  normalizedPhrase: string
): boolean {
  if (!normalizedText || !normalizedPhrase) return false;
  return ` ${normalizedText} `.includes(` ${normalizedPhrase} `);
}

export function findMatchingAchievement(
  achievementName: string,
  catalog: OwnerAchievementCatalogItem[]
): AchievementKeywordMatch | null {
  const normalizedName = normalizeAchievementText(achievementName);
  if (!normalizedName || !Array.isArray(catalog) || catalog.length === 0) {
    return null;
  }

  let bestMatch: {
    item: OwnerAchievementCatalogItem;
    matchedVariant: string;
    absPoints: number;
    variantLength: number;
    index: number;
  } | null = null;

  catalog.forEach((item, index) => {
    const variants = (item.keyword || '')
      .split('/')
      .map((v) => v.trim())
      .filter((v) => v !== '');

    for (const variant of variants) {
      const normVariant = normalizeAchievementText(variant);
      if (!normVariant) continue;
      if (!hasNormalizedPhrase(normalizedName, normVariant)) continue;

      const absPoints = Math.abs(Number(item.points) || 0);
      const variantLength = normVariant.length;

      if (
        !bestMatch ||
        absPoints > bestMatch.absPoints ||
        (absPoints === bestMatch.absPoints &&
          variantLength > bestMatch.variantLength)
      ) {
        bestMatch = {
          item,
          matchedVariant: variant,
          absPoints,
          variantLength,
          index,
        };
      }
    }
  });

  if (!bestMatch) return null;
  const resolved = bestMatch as {
    item: OwnerAchievementCatalogItem;
    matchedVariant: string;
  };
  return {
    item: resolved.item,
    matchedVariant: resolved.matchedVariant,
  };
}

export function inferTierNameFromPoints(
  points: number,
  catalog: OwnerAchievementCatalogItem[]
): string {
  if (points < 0) {
    const negRow = (catalog || []).find((c) => Number(c.points) < 0);
    return negRow?.tierName || 'Negatif';
  }
  if (points >= 18) return 'Luar biasa';
  if (points >= 10) return 'Besar';
  if (points >= 5) return 'Sedang';
  if (points > 0) return 'Kecil';
  return 'Netral';
}

const HALF_POSITIVE_TRIGGERS = ['final', 'lolos', 'qualify', 'reach'];

type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export function evaluateAchievementTiered(
  achievementName: string,
  settings: Pick<
    OwnerObjectivesSettings,
    | 'achievementCatalog'
    | 'achievementPositiveDirections'
    | 'achievementNegativeDirections'
    | 'achievementScopes'
  >,
  t?: TranslateFn
): AchievementTieredEvaluation | null {
  const cleanRaw = (achievementName || '').trim();
  if (!cleanRaw) return null;

  const normalizedName = normalizeAchievementText(cleanRaw);
  const catalog = settings.achievementCatalog || [];

  // Tingkat 2a: Kamus frasa yang sudah ada -> Keyakinan Tinggi
  const catalogMatch = findMatchingAchievement(cleanRaw, catalog);
  if (catalogMatch) {
    return {
      basePoints: Math.round(Number(catalogMatch.item.points) || 0),
      tierName: catalogMatch.item.tierName,
      confidence: 'HIGH',
      origin: 'CATALOG',
      originLabel: t ? t('ownerObjectives.origin.catalog') : 'Dictionary',
      breakdown: t
        ? t('ownerObjectives.breakdown.catalogMatch', {
            variant: catalogMatch.matchedVariant,
            tier: catalogMatch.item.tierName,
            points: formatTrustDelta(
              Math.round(Number(catalogMatch.item.points) || 0)
            ),
          })
        : `Matched dictionary keyword "${catalogMatch.matchedVariant}" (${catalogMatch.item.tierName}, ${formatTrustDelta(Math.round(Number(catalogMatch.item.points) || 0))})`,
      matchedCatalogId: catalogMatch.item.id,
      matchedVariant: catalogMatch.matchedVariant,
      direction:
        catalogMatch.item.points > 0
          ? 'POSITIVE'
          : catalogMatch.item.points < 0
          ? 'NEGATIVE'
          : 'NONE',
      directionKeyword: '',
      scopeName: '',
      scopeKeyword: '',
      hasHalfPositiveModifier: false,
      halfPositiveKeyword: '',
    };
  }

  // Tingkat 2b & 2c: Mesin lokal "arah x cakupan"
  const posList =
    settings.achievementPositiveDirections ??
    DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS;
  const negList =
    settings.achievementNegativeDirections ??
    DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS;
  const scopes =
    settings.achievementScopes && settings.achievementScopes.length > 0
      ? settings.achievementScopes
      : DEFAULT_OWNER_ACHIEVEMENT_SCOPES;

  let matchedPositiveKw = '';
  for (const kw of posList) {
    const normKw = normalizeAchievementText(kw);
    if (!normKw) continue;
    if (hasNormalizedPhrase(normalizedName, normKw)) {
      if (normKw.length > normalizeAchievementText(matchedPositiveKw).length) {
        matchedPositiveKw = kw.trim();
      }
    }
  }

  let matchedNegativeKw = '';
  for (const kw of negList) {
    const normKw = normalizeAchievementText(kw);
    if (!normKw) continue;
    if (hasNormalizedPhrase(normalizedName, normKw)) {
      if (normKw.length > normalizeAchievementText(matchedNegativeKw).length) {
        matchedNegativeKw = kw.trim();
      }
    }
  }

  // Jika kata negatif seperti "gagal" / "kalah" / "tersingkir" muncul bersama positif ("gagal lolos"), negatif lebih kuat
  let direction: 'POSITIVE' | 'NEGATIVE' | 'NONE' = 'NONE';
  let directionKeyword = '';
  if (matchedNegativeKw) {
    direction = 'NEGATIVE';
    directionKeyword = matchedNegativeKw;
  } else if (matchedPositiveKw) {
    direction = 'POSITIVE';
    directionKeyword = matchedPositiveKw;
  }

  // Cari cakupan spesifik (selain "Umum") dengan urutan prioritas spesifisitas
  const scopePriorityIds = [
    'scope_promo_relegation',
    'scope_derby',
    'scope_europe',
    'scope_cup',
    'scope_league',
  ];

  const isGeneralScope = (s: OwnerAchievementScopeRule) =>
    Boolean(s.isGeneral) ||
    s.name.trim().toLowerCase() === 'umum' ||
    s.keywords.trim() === '';

  const specificScopes = scopes.filter((s) => !isGeneralScope(s));
  const sortedSpecificScopes = [...specificScopes].sort((a, b) => {
    const idxA = scopePriorityIds.indexOf(a.id);
    const idxB = scopePriorityIds.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return 0;
  });

  let matchedScope: OwnerAchievementScopeRule | null = null;
  let matchedScopeKw = '';

  for (const scope of sortedSpecificScopes) {
    const kwList = (scope.keywords || '')
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k !== '');
    let bestScopeKw = '';
    for (const kw of kwList) {
      const normKw = normalizeAchievementText(kw);
      if (!normKw) continue;
      if (hasNormalizedPhrase(normalizedName, normKw)) {
        if (normKw.length > normalizeAchievementText(bestScopeKw).length) {
          bestScopeKw = kw;
        }
      }
    }
    if (bestScopeKw) {
      matchedScope = scope;
      matchedScopeKw = bestScopeKw;
      break;
    }
  }

  const generalScope =
    scopes.find((s) => isGeneralScope(s)) || {
      id: 'scope_general',
      name: 'Umum',
      keywords: '',
      positivePoints: 2,
      negativePoints: -2,
      isGeneral: true,
    };

  let halfPositiveKeyword = '';
  if (direction === 'POSITIVE') {
    for (const trig of HALF_POSITIVE_TRIGGERS) {
      if (hasNormalizedPhrase(normalizedName, trig)) {
        halfPositiveKeyword = trig;
        break;
      }
    }
  }
  const hasHalfPositiveModifier = Boolean(
    direction === 'POSITIVE' && halfPositiveKeyword
  );

  // 2b: Arah DAN cakupan spesifik ditemukan -> Keyakinan Sedang
  if (direction !== 'NONE' && matchedScope) {
    const rawTablePoints =
      direction === 'POSITIVE'
        ? Math.round(Number(matchedScope.positivePoints) || 0)
        : Math.round(Number(matchedScope.negativePoints) || 0);
    const finalLocalPoints = hasHalfPositiveModifier
      ? Math.round(rawTablePoints * 0.5)
      : rawTablePoints;
    const dirLabel = t
      ? t(
          direction === 'POSITIVE'
            ? 'ownerObjectives.localEngine.positive'
            : 'ownerObjectives.localEngine.negative'
        )
      : direction === 'POSITIVE'
      ? 'positive'
      : 'negative';
    const scopeLabel = matchedScope.name.toLowerCase();
    const pointsStr = formatTrustDelta(rawTablePoints);
    const basePart = t
      ? t('ownerObjectives.breakdown.base', {
          direction: dirLabel,
          keyword: directionKeyword,
          scope: scopeLabel,
          scopeKeyword: matchedScopeKw,
          points: pointsStr,
        })
      : `Direction: ${dirLabel} (${directionKeyword}), Scope: ${scopeLabel} (${matchedScopeKw}), base points ${pointsStr}`;
    const breakdown = hasHalfPositiveModifier
      ? t
        ? t('ownerObjectives.breakdown.withHalf', {
            direction: dirLabel,
            keyword: directionKeyword,
            scope: scopeLabel,
            scopeKeyword: matchedScopeKw,
            points: pointsStr,
            halfKeyword: halfPositiveKeyword,
            final: formatTrustDelta(finalLocalPoints),
          })
        : `${basePart} × 50% (word "${halfPositiveKeyword}") = ${formatTrustDelta(finalLocalPoints)}`
      : basePart;

    return {
      basePoints: finalLocalPoints,
      tierName: inferTierNameFromPoints(finalLocalPoints, catalog),
      confidence: 'MEDIUM',
      origin: 'LOCAL_ENGINE',
      originLabel: t ? t('ownerObjectives.origin.localEngine') : 'Local engine',
      breakdown,
      matchedCatalogId: null,
      matchedVariant: '',
      direction,
      directionKeyword,
      scopeName: matchedScope.name,
      scopeKeyword: matchedScopeKw,
      hasHalfPositiveModifier,
      halfPositiveKeyword,
    };
  }

  // 2c: Arah atau cakupan tidak ditemukan -> Keyakinan Rendah dengan saran poin umum
  let fallbackPoints = 0;
  let breakdown = '';

  if (direction === 'POSITIVE') {
    fallbackPoints = Math.round(Number(generalScope.positivePoints) || 2);
    breakdown = t
      ? t('ownerObjectives.breakdown.directionOnly', {
          direction: t('ownerObjectives.localEngine.positive'),
          keyword: directionKeyword,
          points: formatTrustDelta(fallbackPoints),
        })
      : `Direction: positive (${directionKeyword}), Scope: not found (general), suggested points ${formatTrustDelta(fallbackPoints)}`;
  } else if (direction === 'NEGATIVE') {
    fallbackPoints = Math.round(Number(generalScope.negativePoints) || -2);
    breakdown = t
      ? t('ownerObjectives.breakdown.directionOnly', {
          direction: t('ownerObjectives.localEngine.negative'),
          keyword: directionKeyword,
          points: formatTrustDelta(fallbackPoints),
        })
      : `Direction: negative (${directionKeyword}), Scope: not found (general), suggested points ${formatTrustDelta(fallbackPoints)}`;
  } else if (matchedScope) {
    fallbackPoints = 0;
    breakdown = t
      ? t('ownerObjectives.breakdown.scopeOnly', {
          scope: matchedScope.name.toLowerCase(),
          scopeKeyword: matchedScopeKw,
        })
      : `Direction: not found, Scope: ${matchedScope.name.toLowerCase()} (${matchedScopeKw}), suggested points 0`;
  } else {
    fallbackPoints = 0;
    breakdown = t
      ? t('ownerObjectives.breakdown.none')
      : 'Direction and scope not found, suggested points 0';
  }

  return {
    basePoints: fallbackPoints,
    tierName: inferTierNameFromPoints(fallbackPoints, catalog),
    confidence: 'LOW',
    origin: 'GENERAL_FALLBACK',
    originLabel: t ? t('ownerObjectives.origin.localEngine') : 'Local engine',
    breakdown,
    matchedCatalogId: null,
    matchedVariant: '',
    direction,
    directionKeyword,
    scopeName: matchedScope ? matchedScope.name : generalScope.name,
    scopeKeyword: matchedScopeKw,
    hasHalfPositiveModifier: false,
    halfPositiveKeyword: '',
  };
}

export interface AchievementTierOption {
  tierName: string;
  defaultPoints: number;
}

export function getUniqueAchievementTiers(
  catalog: OwnerAchievementCatalogItem[]
): AchievementTierOption[] {
  const seen = new Map<string, AchievementTierOption>();
  for (const row of catalog || []) {
    const name = (row.tierName || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, {
        tierName: name,
        defaultPoints: Math.round(Number(row.points) || 0),
      });
    }
  }
  return Array.from(seen.values());
}

export interface AchievementQuickAlternative {
  tierName: string;
  points: number;
}

export function getClosestAchievementAlternatives(
  targetPoints: number,
  currentTierName: string,
  catalog: OwnerAchievementCatalogItem[],
  limit: number = 3
): AchievementQuickAlternative[] {
  const dedup = new Map<string, AchievementQuickAlternative>();
  for (const row of catalog || []) {
    const tier = (row.tierName || '').trim();
    const pts = Math.round(Number(row.points) || 0);
    if (!tier) continue;
    // Jangan duplikasi pasangan tingkat + poin yang persis sama dengan hasil aktif saat ini
    if (
      pts === targetPoints &&
      tier.toLowerCase() === (currentTierName || '').trim().toLowerCase()
    ) {
      continue;
    }
    const key = `${tier.toLowerCase()}__${pts}`;
    if (!dedup.has(key)) {
      dedup.set(key, { tierName: tier, points: pts });
    }
  }

  const list = Array.from(dedup.values());
  list.sort((a, b) => {
    const distA = Math.abs(a.points - targetPoints);
    const distB = Math.abs(b.points - targetPoints);
    if (distA !== distB) return distA - distB;
    // Jika jarak sama, prioritaskan tanda arah yang sama
    const sameSignA =
      targetPoints !== 0 && Math.sign(a.points) === Math.sign(targetPoints)
        ? 0
        : 1;
    const sameSignB =
      targetPoints !== 0 && Math.sign(b.points) === Math.sign(targetPoints)
        ? 0
        : 1;
    if (sameSignA !== sameSignB) return sameSignA - sameSignB;
    return b.points - a.points;
  });

  return list.slice(0, Math.max(1, limit));
}

export interface AchievementPointsCalculation {
  basePoints: number;
  isRepeated: boolean;
  repeatPercent: number;
  afterRepeatPoints: number;
  finalPoints: number;
  wasSeasonCapped: boolean;
  nextTrust: number;
  actualMeterDelta: number;
  explanation: string;
}

export function calculateAchievementFinalPoints(params: {
  basePoints: number;
  matchedCatalogId: string | null;
  seasonYear: string;
  trustHistory: OwnerTrustHistoryEntry[];
  settings: Pick<
    OwnerObjectivesSettings,
    | 'trustMin'
    | 'trustMax'
    | 'achievementRepeatPercent'
    | 'achievementSeasonMaxPositive'
    | 'achievementSeasonMaxNegative'
  >;
  curTrustValue: number;
}): AchievementPointsCalculation {
  const {
    basePoints,
    matchedCatalogId,
    seasonYear,
    trustHistory,
    settings,
    curTrustValue,
  } = params;

  const cleanBase = Math.round(Number(basePoints) || 0);
  const repeatPercent = Math.max(
    0,
    Math.min(100, Math.round(Number(settings.achievementRepeatPercent ?? 50)))
  );

  const isRepeated = Boolean(
    matchedCatalogId &&
      repeatPercent < 100 &&
      (trustHistory || []).some(
        (th) =>
          th.sourceType === 'ACHIEVEMENT' &&
          th.seasonYear === seasonYear &&
          th.achievementCatalogId === matchedCatalogId
      )
  );

  const afterRepeatPoints = isRepeated
    ? cleanBase === 0
      ? 0
      : Math.sign(cleanBase) *
        Math.round(Math.abs(cleanBase) * (repeatPercent / 100))
    : cleanBase;

  let usedPos = 0;
  let usedNeg = 0;
  for (const th of trustHistory || []) {
    if (th.sourceType !== 'ACHIEVEMENT' || th.seasonYear !== seasonYear) continue;
    const pts =
      th.achievementPoints !== null && th.achievementPoints !== undefined
        ? Math.round(Number(th.achievementPoints))
        : Math.round(Number(th.delta) || 0);
    if (pts > 0) usedPos += pts;
    else if (pts < 0) usedNeg += pts;
  }

  let finalPoints = afterRepeatPoints;
  let wasSeasonCapped = false;

  if (
    afterRepeatPoints > 0 &&
    settings.achievementSeasonMaxPositive !== null &&
    settings.achievementSeasonMaxPositive !== undefined
  ) {
    const capPos = Math.max(0, Math.round(settings.achievementSeasonMaxPositive));
    const remainingPos = Math.max(0, capPos - usedPos);
    if (afterRepeatPoints > remainingPos) {
      finalPoints = remainingPos;
      wasSeasonCapped = true;
    }
  } else if (
    afterRepeatPoints < 0 &&
    settings.achievementSeasonMaxNegative !== null &&
    settings.achievementSeasonMaxNegative !== undefined
  ) {
    const capNeg = Math.min(0, Math.round(settings.achievementSeasonMaxNegative));
    const remainingNeg = Math.min(0, capNeg - usedNeg);
    if (afterRepeatPoints < remainingNeg) {
      finalPoints = remainingNeg;
      wasSeasonCapped = true;
    }
  }

  const nextTrust = clampTrustValue(
    curTrustValue + finalPoints,
    settings.trustMin,
    settings.trustMax
  );
  const actualMeterDelta = nextTrust - curTrustValue;

  let explanation = '';
  if (isRepeated) {
    explanation = `${formatTrustDelta(cleanBase)} × ${repeatPercent}% karena sudah dilaporkan di musim ini = ${formatTrustDelta(afterRepeatPoints)}`;
  } else {
    explanation = `${formatTrustDelta(afterRepeatPoints)} poin`;
  }

  if (wasSeasonCapped) {
    explanation += `, dibatasi sisa batas musim ${seasonYear} menjadi ${formatTrustDelta(finalPoints)}`;
  }

  return {
    basePoints: cleanBase,
    isRepeated,
    repeatPercent,
    afterRepeatPoints,
    finalPoints,
    wasSeasonCapped,
    nextTrust,
    actualMeterDelta,
    explanation,
  };
}
