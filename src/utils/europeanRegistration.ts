import {
  DEFAULT_EUROPEAN_COMPETITION_RULES,
  EuropeanCompetitionId,
  EuropeanCompetitionRules,
  EuropeanRegistrationSeasonData,
  Player,
  Season,
  createDefaultEuropeanRegistrationData,
  createDefaultEuropeanRulesByCompetition,
} from '../types';
import { getClubTenureInfo, resolvePlayerAge } from './age';

export function sanitizeEuropeanCompetitionRules(
  raw?: Partial<EuropeanCompetitionRules> | null
): EuropeanCompetitionRules {
  const r = raw || {};
  const parseNullableNonNegInt = (
    val: unknown,
    fallback: number | null
  ): number | null => {
    if (val === undefined) return fallback;
    if (val === null || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.floor(n));
  };

  const parseNonNegInt = (val: unknown, fallback: number): number => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.floor(n));
  };

  return {
    maxListA: parseNullableNonNegInt(
      r.maxListA,
      DEFAULT_EUROPEAN_COMPETITION_RULES.maxListA
    ),
    minGkListA: parseNullableNonNegInt(
      r.minGkListA,
      DEFAULT_EUROPEAN_COMPETITION_RULES.minGkListA
    ),
    minGkTotal: parseNullableNonNegInt(
      r.minGkTotal,
      DEFAULT_EUROPEAN_COMPETITION_RULES.minGkTotal
    ),
    minLocal: parseNullableNonNegInt(
      r.minLocal,
      DEFAULT_EUROPEAN_COMPETITION_RULES.minLocal
    ),
    minClubTrained: parseNullableNonNegInt(
      r.minClubTrained,
      DEFAULT_EUROPEAN_COMPETITION_RULES.minClubTrained
    ),
    maxNonEu: parseNullableNonNegInt(
      r.maxNonEu,
      DEFAULT_EUROPEAN_COMPETITION_RULES.maxNonEu
    ),
    reduceMaxWhenLocalShort:
      typeof r.reduceMaxWhenLocalShort === 'boolean'
        ? r.reduceMaxWhenLocalShort
        : DEFAULT_EUROPEAN_COMPETITION_RULES.reduceMaxWhenLocalShort,
    listBMaxAge: parseNonNegInt(
      r.listBMaxAge,
      DEFAULT_EUROPEAN_COMPETITION_RULES.listBMaxAge
    ),
    listBMinClubSeasons: parseNonNegInt(
      r.listBMinClubSeasons,
      DEFAULT_EUROPEAN_COMPETITION_RULES.listBMinClubSeasons
    ),
    maxKnockoutAdditions: parseNonNegInt(
      r.maxKnockoutAdditions,
      DEFAULT_EUROPEAN_COMPETITION_RULES.maxKnockoutAdditions
    ),
  };
}

export function normalizeEuropeanRegistrationData(
  raw?: Partial<EuropeanRegistrationSeasonData> | null
): EuropeanRegistrationSeasonData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultEuropeanRegistrationData();
  }

  const validComp: EuropeanCompetitionId =
    raw.competition === 'UEL' || raw.competition === 'UECL'
      ? raw.competition
      : 'UCL';

  const defaultRulesMap = createDefaultEuropeanRulesByCompetition();
  const rawRulesMap = (raw.rulesByCompetition || {}) as Partial<
    Record<EuropeanCompetitionId, Partial<EuropeanCompetitionRules>>
  >;

  const rulesByCompetition: Record<
    EuropeanCompetitionId,
    EuropeanCompetitionRules
  > = {
    UCL: sanitizeEuropeanCompetitionRules(
      rawRulesMap.UCL || defaultRulesMap.UCL
    ),
    UEL: sanitizeEuropeanCompetitionRules(
      rawRulesMap.UEL || defaultRulesMap.UEL
    ),
    UECL: sanitizeEuropeanCompetitionRules(
      rawRulesMap.UECL || defaultRulesMap.UECL
    ),
  };

  const initialListAPlayerIds = Array.isArray(raw.initialListAPlayerIds)
    ? Array.from(
        new Set(
          raw.initialListAPlayerIds
            .map((id) => String(id ?? '').trim())
            .filter(Boolean)
        )
      )
    : [];

  return {
    enabled: Boolean(raw.enabled),
    competition: validComp,
    rulesByCompetition,
    isInitialListLocked: Boolean(raw.isInitialListLocked),
    initialListAPlayerIds,
  };
}

export interface EuropeanListBPlayerInfo {
  player: Player;
  age: number;
  fullSeasonsBefore: number;
  joinedClean: string;
}

export interface EuropeanNeedsDataPlayerInfo {
  player: Player;
  resolvedAge: number | null;
  joinedClean: string;
  missingFields: string[];
}

export interface EuropeanRegistrationEvaluation {
  competition: EuropeanCompetitionId;
  rules: EuropeanCompetitionRules;
  listAPlayers: Player[];
  totalListA: number;
  baseMaxListA: number | null;
  effectiveMaxListA: number | null;
  localShortfall: number;
  reductionNote: string | null;
  localCount: number; // HGN + HGC in Daftar A
  hgnOnlyCount: number;
  hgcCount: number; // HGC in Daftar A
  gkListA: number;
  nonEuCount: number;
  listBPlayers: EuropeanListBPlayerInfo[];
  gkListB: number;
  gkTotal: number;
  needsDataPlayers: EuropeanNeedsDataPlayerInfo[];
  isInitialListLocked: boolean;
  initialListAPlayerIdSet: Set<string>;
  addedPlayerIds: string[];
  addedPlayerIdSet: Set<string>;
  addedCount: number;
  violations: string[];
  hasViolations: boolean;
}

export function getFullSeasonsAtClubBeforeCurrent(
  joinedSeason: string | undefined | null,
  currentSeason: Pick<Season, 'seasonYear' | 'order'> | null | undefined,
  allSeasons?: Season[]
): {
  fullSeasonsBefore: number | null;
  joinedClean: string;
  reason: 'EMPTY' | 'UNPARSEABLE' | null;
} {
  const { seasonNumber, joinedClean } = getClubTenureInfo(
    joinedSeason,
    currentSeason,
    allSeasons
  );
  if (!joinedClean) {
    return { fullSeasonsBefore: null, joinedClean: '', reason: 'EMPTY' };
  }
  if (seasonNumber === null) {
    return {
      fullSeasonsBefore: null,
      joinedClean,
      reason: 'UNPARSEABLE',
    };
  }
  return {
    fullSeasonsBefore: Math.max(0, seasonNumber - 1),
    joinedClean,
    reason: null,
  };
}

export function evaluateEuropeanRegistration(params: {
  players: Player[];
  season: Season;
  allSeasons?: Season[];
  ageReferenceDate: string;
  euroData?: EuropeanRegistrationSeasonData | null;
}): EuropeanRegistrationEvaluation {
  const { season, allSeasons, ageReferenceDate } = params;
  const players = Array.isArray(params.players) ? params.players : [];
  const safeEuroData = normalizeEuropeanRegistrationData(params.euroData);
  const competition = safeEuroData.competition;
  const rules =
    safeEuroData.rulesByCompetition[competition] ||
    DEFAULT_EUROPEAN_COMPETITION_RULES;

  const listAPlayers = players.filter((p) => Boolean(p.isRegisteredEuropean));
  const totalListA = listAPlayers.length;
  const hgcCount = listAPlayers.filter((p) => p.status === 'HGC').length;
  const hgnOnlyCount = listAPlayers.filter((p) => p.status === 'HGN').length;
  const localCount = hgcCount + hgnOnlyCount;
  const gkListA = listAPlayers.filter((p) => p.position === 'GK').length;
  const nonEuCount = listAPlayers.filter((p) => p.status === 'NON_EU').length;

  const baseMaxListA = rules.maxListA;
  const localShortfall =
    rules.minLocal !== null ? Math.max(0, rules.minLocal - localCount) : 0;

  const effectiveMaxListA =
    baseMaxListA !== null
      ? rules.reduceMaxWhenLocalShort && rules.minLocal !== null
        ? Math.max(0, baseMaxListA - localShortfall)
        : baseMaxListA
      : null;

  const reductionNote =
    rules.reduceMaxWhenLocalShort &&
    baseMaxListA !== null &&
    rules.minLocal !== null &&
    localShortfall > 0
      ? `Batas maksimal Daftar A berkurang ${localShortfall} slot (dari ${baseMaxListA} menjadi ${effectiveMaxListA}) karena pemain lokal terdaftar (${localCount}) kurang dari kuota (${rules.minLocal}).`
      : null;

  // Evaluate Daftar B & Perlu data
  const listBPlayers: EuropeanListBPlayerInfo[] = [];
  const needsDataPlayers: EuropeanNeedsDataPlayerInfo[] = [];

  for (const player of players) {
    if (player.isRegisteredEuropean) continue; // Daftar A players are excluded from Daftar B

    const resolved = resolvePlayerAge(player, ageReferenceDate);
    const tenure = getFullSeasonsAtClubBeforeCurrent(
      player.joinedSeason,
      season,
      allSeasons
    );

    const ageOk = resolved.age !== null && resolved.age <= rules.listBMaxAge;
    const tenureOk =
      tenure.fullSeasonsBefore !== null &&
      tenure.fullSeasonsBefore >= rules.listBMinClubSeasons;

    if (ageOk && tenureOk && resolved.age !== null && tenure.fullSeasonsBefore !== null) {
      listBPlayers.push({
        player,
        age: resolved.age,
        fullSeasonsBefore: tenure.fullSeasonsBefore,
        joinedClean: tenure.joinedClean,
      });
      continue;
    }

    // Check if player needs missing data for Daftar B evaluation
    const missingFields: string[] = [];
    const potentiallyAgeEligible = resolved.age === null || resolved.age <= rules.listBMaxAge;
    const potentiallyTenureEligible =
      tenure.fullSeasonsBefore === null ||
      tenure.fullSeasonsBefore >= rules.listBMinClubSeasons;

    if (potentiallyAgeEligible && tenure.fullSeasonsBefore === null) {
      missingFields.push(
        tenure.reason === 'UNPARSEABLE'
          ? `Format Musim bergabung ("${tenure.joinedClean}") tidak terbaca`
          : 'Musim bergabung'
      );
    }
    if (potentiallyTenureEligible && resolved.age === null) {
      missingFields.push('Tanggal lahir / usia');
    }

    if (missingFields.length > 0) {
      needsDataPlayers.push({
        player,
        resolvedAge: resolved.age,
        joinedClean: tenure.joinedClean,
        missingFields,
      });
    }
  }

  const gkListB = listBPlayers.filter((item) => item.player.position === 'GK').length;
  const gkTotal = gkListA + gkListB;

  // Knockout window additions check
  const initialListAPlayerIdSet = new Set(safeEuroData.initialListAPlayerIds);
  const addedPlayerIds = safeEuroData.isInitialListLocked
    ? listAPlayers
        .filter((p) => !initialListAPlayerIdSet.has(p.id))
        .map((p) => p.id)
    : [];
  const addedPlayerIdSet = new Set(addedPlayerIds);
  const addedCount = addedPlayerIds.length;

  // Violations calculation
  const violations: string[] = [];

  if (effectiveMaxListA !== null && totalListA > effectiveMaxListA) {
    if (reductionNote && baseMaxListA !== null) {
      violations.push(
        `Total pemain Daftar A (${totalListA}) melebihi batas maksimal efektif (${effectiveMaxListA}, turun dari ${baseMaxListA} karena kekurangan ${localShortfall} pemain lokal). Kelebihan ${
          totalListA - effectiveMaxListA
        } pemain.`
      );
    } else {
      violations.push(
        `Total pemain Daftar A (${totalListA}) melebihi batas maksimal (${effectiveMaxListA}). Kelebihan ${
          totalListA - effectiveMaxListA
        } pemain.`
      );
    }
  }

  if (rules.minGkListA !== null && gkListA < rules.minGkListA) {
    violations.push(
      `Kekurangan kiper di Daftar A: butuh minimal ${rules.minGkListA}, saat ini terdaftar ${gkListA} kiper.`
    );
  }

  if (rules.minGkTotal !== null && gkTotal < rules.minGkTotal) {
    violations.push(
      `Kekurangan kiper total Daftar A & B: butuh minimal ${rules.minGkTotal}, saat ini tersedia ${gkTotal} kiper (${gkListA} di Daftar A + ${gkListB} di Daftar B).`
    );
  }

  if (
    (!rules.reduceMaxWhenLocalShort || baseMaxListA === null) &&
    rules.minLocal !== null &&
    localCount < rules.minLocal
  ) {
    violations.push(
      `Kekurangan kuota pemain lokal (HGN/HGC): butuh minimal ${rules.minLocal}, saat ini terdaftar ${localCount} pemain (termasuk ${hgcCount} HGC).`
    );
  }

  if (rules.minClubTrained !== null && hgcCount < rules.minClubTrained) {
    violations.push(
      `Kekurangan kuota Club-Trained (HGC): butuh minimal ${rules.minClubTrained}, saat ini terdaftar ${hgcCount} pemain binaan klub.`
    );
  }

  if (rules.maxNonEu !== null && nonEuCount > rules.maxNonEu) {
    violations.push(
      `Jumlah pemain Non-EU terdaftar di Daftar A (${nonEuCount}) melebihi batas (${rules.maxNonEu}). Kelebihan ${
        nonEuCount - rules.maxNonEu
      } pemain.`
    );
  }

  if (safeEuroData.isInitialListLocked && addedCount > rules.maxKnockoutAdditions) {
    violations.push(
      `Penambahan pemain jendela fase gugur (${addedCount}) melebihi batas maksimal (${rules.maxKnockoutAdditions} pemain tambahan).`
    );
  }

  return {
    competition,
    rules,
    listAPlayers,
    totalListA,
    baseMaxListA,
    effectiveMaxListA,
    localShortfall,
    reductionNote,
    localCount,
    hgnOnlyCount,
    hgcCount,
    gkListA,
    nonEuCount,
    listBPlayers,
    gkListB,
    gkTotal,
    needsDataPlayers,
    isInitialListLocked: safeEuroData.isInitialListLocked,
    initialListAPlayerIdSet,
    addedPlayerIds,
    addedPlayerIdSet,
    addedCount,
    violations,
    hasViolations: violations.length > 0,
  };
}
