import {
  ASSISTANT_POSITION_GROUP_MAP,
  AssistantGroupCriteria,
  AssistantGroupMember,
  AssistantMatchPlayerRow,
  AssistantMatchRecord,
  AssistantMetricItem,
  AssistantObjective,
  AssistantObjectivesSettings,
  AssistantObjectiveTier,
  AssistantPenaltyApplicationItem,
  AssistantRandomTemplate,
  AssistantRewardClaimItem,
  AssistantRuleCondition,
  AssistantRuleConditionGroup,
  AssistantRuleOperator,
  AssistantSponsorWordBank,
  DEFAULT_ASSISTANT_SPONSOR_WORD_BANK,
  Player,
  Season,
} from '../types';
import {
  getEffectiveAgeReferenceDate,
  isValidIsoDate,
  parseSeasonStartYear,
  resolvePlayerAge,
} from './age';
import { formatShortIdDate } from './medicalCenter';

export const OPERATOR_LABELS: Record<AssistantRuleOperator, string> = {
  GTE: 'assistantCommon.operator.gte',
  GT: 'assistantCommon.operator.gt',
  EQ: 'assistantCommon.operator.eq',
  LT: 'assistantCommon.operator.lt',
  LTE: 'assistantCommon.operator.lte',
};

export function getSeasonEndIso(seasonLabel: string): string | null {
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

export function getObjectiveDeadlineEndIso(
  objective: Pick<
    AssistantObjective,
    | 'deadlineType'
    | 'deadlineSeasonYear'
    | 'deadlineSeasonStart'
    | 'deadlineSeasonEnd'
    | 'deadlineDate'
  >
): string | null {
  if (objective.deadlineType === 'NONE') return null;
  if (objective.deadlineType === 'SPECIFIC_DATE') {
    const clean = (objective.deadlineDate || '').trim();
    return isValidIsoDate(clean) ? clean : null;
  }
  if (objective.deadlineType === 'END_OF_SEASON') {
    return getSeasonEndIso(objective.deadlineSeasonYear || '');
  }
  if (objective.deadlineType === 'SEASON_RANGE') {
    const targetEnd = (
      objective.deadlineSeasonEnd ||
      objective.deadlineSeasonStart ||
      ''
    ).trim();
    return getSeasonEndIso(targetEnd);
  }
  return null;
}

export function isAssistantObjectiveOverdue(
  objective: Pick<
    AssistantObjective,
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
  if (objective.deadlineType === 'NONE') return false;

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

export function formatAssistantObjectiveDeadline(
  objective: Pick<
    AssistantObjective,
    | 'deadlineType'
    | 'deadlineSeasonYear'
    | 'deadlineSeasonStart'
    | 'deadlineSeasonEnd'
    | 'deadlineDate'
  >,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  const tr =
    t ??
    ((key: string, params?: Record<string, string | number>) => {
      if (!params) return key;
      return Object.entries(params).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        key
      );
    });
  switch (objective.deadlineType) {
    case 'NONE':
      return tr('seasonLabel.noLimit');
    case 'END_OF_SEASON':
      return objective.deadlineSeasonYear
        ? tr('seasonLabel.endOfSeason', { season: objective.deadlineSeasonYear })
        : tr('seasonLabel.endOfThisSeason');
    case 'SEASON_RANGE': {
      const start = (objective.deadlineSeasonStart || '').trim();
      const end = (objective.deadlineSeasonEnd || '').trim();
      if (start && end) {
        return tr('seasonLabel.seasonRange', { start, end });
      }
      if (start) {
        return tr('seasonLabel.fromSeason', { start });
      }
      if (end) {
        return tr('seasonLabel.untilSeason', { end });
      }
      return tr('seasonLabel.seasonRangeDefault');
    }
    case 'SPECIFIC_DATE':
      return objective.deadlineDate
        ? formatShortIdDate(objective.deadlineDate)
        : tr('seasonLabel.specificDate');
  }
}

export function formatMetricNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toLocaleString('id-ID', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 2,
      });
}

export function getMatchRowNumericMetric(
  row: AssistantMatchPlayerRow,
  metricId: string
): number {
  const raw = row.metricValues?.[metricId];
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

export function isMatchRowActive(row: AssistantMatchPlayerRow): boolean {
  const mins = getMatchRowNumericMetric(row, 'metric_minutes');
  return mins > 0;
}

export function evaluateRuleCondition(
  row: AssistantMatchPlayerRow,
  cond: AssistantRuleCondition,
  metricCatalog: AssistantMetricItem[]
): boolean {
  const metricDef = metricCatalog.find((m) => m.id === cond.metricId);
  const rawVal = row.metricValues?.[cond.metricId];

  if (metricDef?.valueType === 'BOOLEAN' || typeof cond.value === 'boolean') {
    const rowBool =
      typeof rawVal === 'boolean'
        ? rawVal
        : Number(rawVal) >= 1;
    const targetBool =
      typeof cond.value === 'boolean'
        ? cond.value
        : Number(cond.value) >= 1;
    return cond.operator === 'EQ' ? rowBool === targetBool : rowBool !== targetBool;
  }

  const numVal = getMatchRowNumericMetric(row, cond.metricId);
  const targetNum = Number(cond.value);
  if (!Number.isFinite(targetNum)) return false;

  switch (cond.operator) {
    case 'GTE':
      return numVal >= targetNum - 1e-9;
    case 'GT':
      return numVal > targetNum + 1e-9;
    case 'EQ':
      return Math.abs(numVal - targetNum) < 1e-9;
    case 'LT':
      return numVal < targetNum - 1e-9;
    case 'LTE':
      return numVal <= targetNum + 1e-9;
  }
}

export function evaluateConditionGroups(
  row: AssistantMatchPlayerRow,
  groups: AssistantRuleConditionGroup[],
  metricCatalog: AssistantMetricItem[]
): boolean {
  if (!groups || groups.length === 0) return false;
  for (const grp of groups) {
    if (!grp.conditions || grp.conditions.length === 0) continue;
    if (grp.logic === 'OR') {
      const anyMet = grp.conditions.some((c) =>
        evaluateRuleCondition(row, c, metricCatalog)
      );
      if (!anyMet) return false;
    } else {
      const allMet = grp.conditions.every((c) =>
        evaluateRuleCondition(row, c, metricCatalog)
      );
      if (!allMet) return false;
    }
  }
  return groups.some((g) => g.conditions.length > 0);
}

export function isMatchInObjectiveWindow(
  matchDate: string,
  objective: Pick<
    AssistantObjective,
    | 'startDate'
    | 'deadlineType'
    | 'deadlineSeasonYear'
    | 'deadlineSeasonStart'
    | 'deadlineSeasonEnd'
    | 'deadlineDate'
  >
): boolean {
  const mDate = (matchDate || '').trim();
  if (!isValidIsoDate(mDate)) return false;
  const start = (objective.startDate || '').trim();
  if (start && isValidIsoDate(start) && mDate < start) {
    return false;
  }
  const endIso = getObjectiveDeadlineEndIso(objective);
  if (endIso && mDate > endIso) {
    return false;
  }
  return true;
}

export function doesPlayerMatchGroupCriteria(
  player: Player,
  criteria: AssistantGroupCriteria,
  seasons: Season[],
  fallbackSeason: Season
): boolean {
  if (player.category === 'ACADEMY') return false;

  // Kategori
  if (criteria.categories && criteria.categories.length > 0) {
    if (!criteria.categories.includes(player.category)) return false;
  }

  // Kebangsaan (utama atau kedua)
  const natFilter = (criteria.nationality || '').trim().toLowerCase();
  if (natFilter) {
    const p1 = (player.nationality || '').trim().toLowerCase();
    const p2 = (player.secondaryNationality || '').trim().toLowerCase();
    if (p1 !== natFilter && p2 !== natFilter) return false;
  }

  // Klub asal
  const clubFilter = (criteria.previousClub || '').trim().toLowerCase();
  if (clubFilter) {
    const prev = (player.previousClub || '').trim().toLowerCase();
    if (prev !== clubFilter) return false;
  }

  // Kelompok posisi (GK, DF, MF, FW)
  if (criteria.positionGroups && criteria.positionGroups.length > 0) {
    const allowedByGroup = new Set(
      criteria.positionGroups.flatMap((g) => ASSISTANT_POSITION_GROUP_MAP[g] || [])
    );
    if (!allowedByGroup.has(player.position)) return false;
  }

  // Posisi utama tertentu (pilihan ganda)
  if (criteria.specificPositions && criteria.specificPositions.length > 0) {
    if (!criteria.specificPositions.includes(player.position)) return false;
  }

  // Status homegrown / EU
  if (criteria.statuses && criteria.statuses.length > 0) {
    if (!criteria.statuses.includes(player.status)) return false;
  }

  // Lulusan akademi
  if (criteria.academyGraduateFilter === 'ONLY_GRADUATE') {
    if (!player.isAcademyGraduate) return false;
  } else if (criteria.academyGraduateFilter === 'NON_GRADUATE') {
    if (player.isAcademyGraduate) return false;
  }

  // Rentang usia (termasuk usia maksimal saja), dihitung dari tanggal acuan usia musim yang dipilih
  if (criteria.minAge !== null || criteria.maxAge !== null) {
    const refSeason =
      seasons.find((s) => s.id === criteria.ageSeasonId) || fallbackSeason;
    const refDate = getEffectiveAgeReferenceDate(refSeason);
    const resolved = resolvePlayerAge(player, refDate);
    if (resolved.age === null) return false;
    if (criteria.minAge !== null && resolved.age < criteria.minAge) return false;
    if (criteria.maxAge !== null && resolved.age > criteria.maxAge) return false;
  }

  return true;
}

export function getEligiblePlayersForGroupCriteria(
  players: Player[],
  criteria: AssistantGroupCriteria,
  seasons: Season[],
  fallbackSeason: Season
): Player[] {
  return players.filter((p) =>
    doesPlayerMatchGroupCriteria(p, criteria, seasons, fallbackSeason)
  );
}

export interface MemberContributionSummary {
  playerId: string;
  playerName: string;
  playerPosition: string;
  total: number;
  percentOfGroup: number;
  meetsMinForReward: boolean;
}

export interface AssistantObjectiveProgressResult {
  totalProgress: number;
  highestTarget: number;
  lowestTarget: number;
  sortedTiers: AssistantObjectiveTier[];
  achievedTiers: AssistantObjectiveTier[];
  highestAchievedTier: AssistantObjectiveTier | null;
  allTiersCompleted: boolean;
  anyTierAchieved: boolean;
  countedMatchesCount: number;
  memberContributions: MemberContributionSummary[];
}

export function calculateAssistantObjectiveProgress(
  objective: AssistantObjective,
  matches: AssistantMatchRecord[],
  metricCatalog: AssistantMetricItem[]
): AssistantObjectiveProgressResult {
  const sortedTiers = [...objective.tiers].sort(
    (a, b) => a.targetValue - b.targetValue
  );
  const lowestTarget = sortedTiers[0]?.targetValue ?? 0;
  const highestTarget =
    sortedTiers[sortedTiers.length - 1]?.targetValue ?? 0;

  const targetMembers: AssistantGroupMember[] =
    objective.targetType === 'GROUP'
      ? objective.groupMembers
      : objective.playerId
      ? [
          {
            playerId: objective.playerId,
            playerName: objective.playerName,
            playerPosition: objective.playerPosition || 'CM',
            addedManually: true,
          },
        ]
      : [];

  const memberSet = new Set(targetMembers.map((m) => m.playerId));
  const memberTotals = new Map<string, number>();
  for (const m of targetMembers) {
    memberTotals.set(m.playerId, 0);
  }

  let totalProgress = 0;
  let countedMatchesCount = 0;

  for (const match of matches) {
    if (!isMatchInObjectiveWindow(match.matchDate, objective)) continue;
    const validRows = (match.playerRows || []).filter(
      (r) => memberSet.has(r.playerId) && isMatchRowActive(r)
    );
    if (validRows.length === 0) continue;

    if (objective.ruleMode === 'ACCUMULATION') {
      let matchSum = 0;
      let anyContribution = false;
      for (const row of validRows) {
        const val = getMatchRowNumericMetric(row, objective.accumulationMetricId);
        memberTotals.set(
          row.playerId,
          (memberTotals.get(row.playerId) || 0) + val
        );
        matchSum += val;
        anyContribution = true;
      }
      if (anyContribution) {
        countedMatchesCount += 1;
        totalProgress += matchSum;
      }
    } else {
      // QUALIFYING_MATCH
      let qualifyingInMatch = 0;
      for (const row of validRows) {
        const ok = evaluateConditionGroups(
          row,
          objective.conditionGroups,
          metricCatalog
        );
        if (ok) {
          qualifyingInMatch += 1;
          memberTotals.set(
            row.playerId,
            (memberTotals.get(row.playerId) || 0) + 1
          );
        }
      }

      if (
        objective.targetType === 'GROUP' &&
        objective.minQualifyingMembersPerMatch !== null &&
        objective.minQualifyingMembersPerMatch >= 1
      ) {
        if (qualifyingInMatch >= objective.minQualifyingMembersPerMatch) {
          totalProgress += 1;
          countedMatchesCount += 1;
        }
      } else if (qualifyingInMatch > 0) {
        totalProgress += qualifyingInMatch;
        countedMatchesCount += 1;
      }
    }
  }

  totalProgress = Math.round(totalProgress * 100) / 100;

  const sumMemberTotals = Array.from(memberTotals.values()).reduce(
    (acc, v) => acc + v,
    0
  );
  const minReq =
    objective.targetType === 'GROUP'
      ? objective.minMemberContributionForReward
      : null;

  const memberContributions: MemberContributionSummary[] = targetMembers.map((m) => {
    const rawTotal = Math.round((memberTotals.get(m.playerId) || 0) * 100) / 100;
    const pct =
      sumMemberTotals > 0
        ? Math.round((rawTotal / sumMemberTotals) * 1000) / 10
        : 0;
    const meetsMin = minReq === null || rawTotal >= minReq - 1e-9;
    return {
      playerId: m.playerId,
      playerName: m.playerName,
      playerPosition: m.playerPosition,
      total: rawTotal,
      percentOfGroup: pct,
      meetsMinForReward: meetsMin,
    };
  });

  const achievedTiers = sortedTiers.filter(
    (t) => totalProgress + 1e-9 >= t.targetValue
  );
  const highestAchievedTier =
    achievedTiers.length > 0 ? achievedTiers[achievedTiers.length - 1] : null;
  const anyTierAchieved = achievedTiers.length > 0;
  const allTiersCompleted =
    sortedTiers.length > 0 &&
    totalProgress + 1e-9 >= sortedTiers[sortedTiers.length - 1].targetValue;

  return {
    totalProgress,
    highestTarget,
    lowestTarget,
    sortedTiers,
    achievedTiers,
    highestAchievedTier,
    allTiersCompleted,
    anyTierAchieved,
    countedMatchesCount,
    memberContributions,
  };
}

export function getNeededMetricsForActiveObjectives(
  objectives: AssistantObjective[],
  metricCatalog: AssistantMetricItem[]
): AssistantMetricItem[] {
  const activeObjectives = objectives.filter((o) => o.status === 'ACTIVE');
  const neededIds = new Set<string>(['metric_minutes', 'metric_rating']);

  for (const obj of activeObjectives) {
    if (obj.ruleMode === 'ACCUMULATION') {
      if (obj.accumulationMetricId) neededIds.add(obj.accumulationMetricId);
    } else {
      for (const grp of obj.conditionGroups || []) {
        for (const cond of grp.conditions || []) {
          if (cond.metricId) neededIds.add(cond.metricId);
        }
      }
    }
  }

  return metricCatalog.filter((m) => neededIds.has(m.id));
}

export function formatObjectiveRuleSummary(
  objective: Pick<
    AssistantObjective,
    | 'ruleMode'
    | 'accumulationMetricName'
    | 'conditionGroups'
    | 'targetType'
    | 'minQualifyingMembersPerMatch'
  >,
  metricCatalog: AssistantMetricItem[],
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  const tr =
    t ??
    ((key: string, params?: Record<string, string | number>) => {
      if (!params) return key;
      return Object.entries(params).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        key
      );
    });
  if (objective.ruleMode === 'ACCUMULATION') {
    return tr('assistantCommon.rule.accumulation', {
      metric: objective.accumulationMetricName || '-',
    });
  }

  const andWord = tr('assistantCommon.rule.and');
  const orWord = tr('assistantCommon.rule.or');
  const groupStrings = (objective.conditionGroups || [])
    .filter((g) => g.conditions.length > 0)
    .map((g) => {
      const parts = g.conditions.map((c) => {
        const mName =
          metricCatalog.find((m) => m.id === c.metricId)?.name ||
          c.metricName ||
          tr('assistantCommon.rule.metricFallback');
        if (typeof c.value === 'boolean') {
          return tr('assistantCommon.rule.conditionBoolean', {
            metric: mName,
            value: c.value
              ? tr('assistantCommon.rule.yes')
              : tr('assistantCommon.rule.no'),
          });
        }
        const opSym =
          c.operator === 'GTE'
            ? '≥'
            : c.operator === 'GT'
            ? '>'
            : c.operator === 'EQ'
            ? '='
            : c.operator === 'LT'
            ? '<'
            : '≤';
        return tr('assistantCommon.rule.conditionNumeric', {
          metric: mName,
          operator: opSym,
          value: formatMetricNumber(Number(c.value)),
        });
      });
      const joined = parts.join(` ${g.logic === 'OR' ? orWord : andWord} `);
      if (parts.length > 1 && objective.conditionGroups.length > 1) {
        return tr('assistantCommon.rule.grouped', { condition: joined });
      }
      return joined;
    });

  const base =
    groupStrings.join(` ${andWord} `) || tr('assistantCommon.rule.defaultQualifying');
  if (
    objective.targetType === 'GROUP' &&
    objective.minQualifyingMembersPerMatch !== null &&
    objective.minQualifyingMembersPerMatch >= 1
  ) {
    return tr('assistantCommon.rule.withMinMembers', {
      base,
      count: objective.minQualifyingMembersPerMatch,
    });
  }
  return base;
}

export function buildRewardClaimsForClosing(
  objective: AssistantObjective,
  progress: AssistantObjectiveProgressResult
): {
  awardedTiers: AssistantObjectiveTier[];
  claims: AssistantRewardClaimItem[];
  excludedMembers: MemberContributionSummary[];
} {
  const awardedTiers =
    progress.achievedTiers.length === 0
      ? []
      : objective.tierRewardMode === 'STACKING'
      ? progress.achievedTiers
      : [progress.achievedTiers[progress.achievedTiers.length - 1]];

  const excludedMembers =
    objective.targetType === 'GROUP'
      ? progress.memberContributions.filter((m) => !m.meetsMinForReward)
      : [];

  const claims: AssistantRewardClaimItem[] = [];
  if (awardedTiers.length === 0) {
    return { awardedTiers, claims, excludedMembers };
  }

  if (objective.targetType === 'INDIVIDUAL') {
    for (const tier of awardedTiers) {
      if (!tier.rewardText.trim()) continue;
      claims.push({
        id: `claim_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tierId: tier.id,
        tierTargetValue: tier.targetValue,
        playerId: objective.playerId,
        playerName: objective.playerName || 'Pemain',
        text: tier.rewardText.trim(),
        isClaimed: false,
        claimedAt: null,
      });
    }
    return { awardedTiers, claims, excludedMembers };
  }

  // GROUP
  if (objective.applyScope === 'GROUP_WHOLE') {
    for (const tier of awardedTiers) {
      if (!tier.rewardText.trim()) continue;
      claims.push({
        id: `claim_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tierId: tier.id,
        tierTargetValue: tier.targetValue,
        playerId: null,
        playerName: '',
        text: tier.rewardText.trim(),
        isClaimed: false,
        claimedAt: null,
      });
    }
    return { awardedTiers, claims, excludedMembers };
  }

  // GROUP + PER_MEMBER
  const eligibleMembers = progress.memberContributions.filter(
    (m) => m.meetsMinForReward
  );
  for (const tier of awardedTiers) {
    if (!tier.rewardText.trim()) continue;
    for (const member of eligibleMembers) {
      claims.push({
        id: `claim_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tierId: tier.id,
        tierTargetValue: tier.targetValue,
        playerId: member.playerId,
        playerName: member.playerName,
        text: tier.rewardText.trim(),
        isClaimed: false,
        claimedAt: null,
      });
    }
  }
  return { awardedTiers, claims, excludedMembers };
}

export function buildPenaltyApplicationsForClosing(
  objective: AssistantObjective
): AssistantPenaltyApplicationItem[] {
  const cleanPenalty = (objective.penaltyText || '').trim();
  if (!cleanPenalty) return [];

  if (objective.targetType === 'INDIVIDUAL') {
    return [
      {
        id: `pen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        playerId: objective.playerId,
        playerName: objective.playerName || 'Pemain',
        text: cleanPenalty,
        isApplied: false,
        appliedAt: null,
      },
    ];
  }

  if (objective.applyScope === 'GROUP_WHOLE') {
    return [
      {
        id: `pen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        playerId: null,
        playerName: '',
        text: cleanPenalty,
        isApplied: false,
        appliedAt: null,
      },
    ];
  }

  // GROUP + PER_MEMBER: hukuman tetap berlaku untuk semua anggota
  return objective.groupMembers.map((member) => ({
    id: `pen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    playerId: member.playerId,
    playerName: member.playerName,
    text: cleanPenalty,
    isApplied: false,
    appliedAt: null,
  }));
}

export interface RandomObjectiveDraftResult {
  template: AssistantRandomTemplate;
  sponsorName: string;
  title: string;
  targetType: 'INDIVIDUAL' | 'GROUP';
  player: Player | null;
  groupLabel: string;
  groupCriteria: AssistantGroupCriteria | null;
  groupMembers: AssistantGroupMember[];
}

function pickRandomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function getActiveSponsorNames(
  objectives: AssistantObjective[],
  excludeObjectiveId?: string
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const obj of objectives) {
    if (obj.status !== 'ACTIVE') continue;
    if (excludeObjectiveId && obj.id === excludeObjectiveId) continue;
    const clean = (obj.sponsorName || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(clean);
    }
  }
  return result;
}

export function getAllUsedSponsorNames(
  objectives: AssistantObjective[]
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const sorted = [...objectives].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  for (const obj of sorted) {
    const clean = (obj.sponsorName || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(clean);
    }
  }
  return result;
}

export function formatSponsorPattern(
  pattern: string,
  prefix: string,
  coreWord: string
): string {
  const pat = (pattern || '[Awalan] [Kata inti]').trim();
  const formatted = pat
    .replace(/\[awalan\]|\{awalan\}/gi, prefix.trim())
    .replace(/\[kata\s*inti\]|\{kata\s*inti\}/gi, coreWord.trim())
    .replace(/\s+/g, ' ')
    .trim();
  return formatted || `${prefix.trim()} ${coreWord.trim()}`.trim();
}

export function generateLocalSponsorName(params: {
  wordBank?: AssistantSponsorWordBank | null;
  sectorId?: string;
  excludeNames?: string[];
  previousName?: string;
}): string {
  const { wordBank, sectorId = 'ALL', excludeNames = [], previousName = '' } = params;
  const effectiveBank = wordBank || DEFAULT_ASSISTANT_SPONSOR_WORD_BANK;

  const prefixes =
    effectiveBank.prefixes && effectiveBank.prefixes.length > 0
      ? effectiveBank.prefixes.map((p) => p.trim()).filter(Boolean)
      : DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.prefixes;

  const patterns =
    effectiveBank.patterns && effectiveBank.patterns.length > 0
      ? effectiveBank.patterns.map((p) => p.trim()).filter(Boolean)
      : DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.patterns;

  const sectors =
    effectiveBank.sectors && effectiveBank.sectors.length > 0
      ? effectiveBank.sectors
      : DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.sectors;

  const chosenSector =
    sectorId && sectorId !== 'ALL'
      ? sectors.find(
          (s) =>
            s.id === sectorId ||
            s.name.toLowerCase() === sectorId.toLowerCase()
        )
      : null;

  let coreWords: string[] = [];
  if (chosenSector) {
    coreWords = chosenSector.coreWords.map((w) => w.trim()).filter(Boolean);
  }
  if (coreWords.length === 0) {
    coreWords = Array.from(
      new Set(
        sectors
          .flatMap((s) => s.coreWords || [])
          .map((w) => w.trim())
          .filter(Boolean)
      )
    );
  }
  if (coreWords.length === 0) {
    coreWords = DEFAULT_ASSISTANT_SPONSOR_WORD_BANK.sectors.flatMap(
      (s) => s.coreWords
    );
  }

  const prevLower = (previousName || '').trim().toLowerCase();
  const excludeSet = new Set(
    excludeNames.map((n) => (n || '').trim().toLowerCase()).filter(Boolean)
  );
  if (prevLower) excludeSet.add(prevLower);

  const totalTheoretical = prefixes.length * coreWords.length * patterns.length;
  if (totalTheoretical <= 2500) {
    const allCombos: string[] = [];
    const seen = new Set<string>();
    for (const p of prefixes) {
      for (const c of coreWords) {
        for (const pat of patterns) {
          const candidate = formatSponsorPattern(pat, p, c);
          const lower = candidate.toLowerCase();
          if (candidate && !seen.has(lower)) {
            seen.add(lower);
            allCombos.push(candidate);
          }
        }
      }
    }

    const strictAllowed = allCombos.filter(
      (c) => !excludeSet.has(c.toLowerCase())
    );
    if (strictAllowed.length > 0) {
      return pickRandomItem(strictAllowed);
    }

    const notSameAsPrev = allCombos.filter(
      (c) => c.toLowerCase() !== prevLower
    );
    if (notSameAsPrev.length > 0) {
      return pickRandomItem(notSameAsPrev);
    }

    if (allCombos.length > 0) {
      return pickRandomItem(allCombos);
    }
  }

  // Sampling path for very large custom word banks
  for (let i = 0; i < 60; i++) {
    const candidate = formatSponsorPattern(
      pickRandomItem(patterns),
      pickRandomItem(prefixes),
      pickRandomItem(coreWords)
    );
    if (!excludeSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  for (let i = 0; i < 20; i++) {
    const candidate = formatSponsorPattern(
      pickRandomItem(patterns),
      pickRandomItem(prefixes),
      pickRandomItem(coreWords)
    );
    if (candidate.toLowerCase() !== prevLower) {
      return candidate;
    }
  }

  return formatSponsorPattern(
    pickRandomItem(patterns),
    pickRandomItem(prefixes),
    pickRandomItem(coreWords)
  );
}

export function generateLocalSponsorBatch(params: {
  count?: number;
  wordBank?: AssistantSponsorWordBank | null;
  sectorId?: string;
  excludeNames?: string[];
}): string[] {
  const { count = 5, wordBank, sectorId = 'ALL', excludeNames = [] } = params;
  const results: string[] = [];
  const used = [...excludeNames];

  for (let i = 0; i < count; i++) {
    const name = generateLocalSponsorName({
      wordBank,
      sectorId,
      excludeNames: used,
      previousName: results[results.length - 1] || '',
    });
    if (
      name &&
      !results.some((r) => r.toLowerCase() === name.toLowerCase())
    ) {
      results.push(name);
      used.push(name);
    }
  }
  return results;
}

export function pickRandomSponsorForObjective(params: {
  settings: AssistantObjectivesSettings;
  existingObjectives: AssistantObjective[];
  previousSponsorName?: string;
}): string {
  const { settings, existingObjectives, previousSponsorName = '' } = params;
  const sourceMode = settings.randomSponsorSource || 'GENERATOR';
  const mySponsors = (settings.sponsors || [])
    .map((s) => s.trim())
    .filter(Boolean);
  const activeSponsors = getActiveSponsorNames(existingObjectives);
  const prevLower = (previousSponsorName || '').trim().toLowerCase();
  const excludeSet = new Set([
    ...activeSponsors.map((s) => s.toLowerCase()),
    ...(prevLower ? [prevLower] : []),
  ]);

  const pickFromMyList = (): string => {
    if (mySponsors.length === 0) return '';
    const cleanChoices = mySponsors.filter(
      (s) => !excludeSet.has(s.toLowerCase())
    );
    if (cleanChoices.length > 0) return pickRandomItem(cleanChoices);
    const diffFromPrev = mySponsors.filter(
      (s) => s.toLowerCase() !== prevLower
    );
    if (diffFromPrev.length > 0) return pickRandomItem(diffFromPrev);
    return pickRandomItem(mySponsors);
  };

  if (sourceMode === 'MY_LIST') {
    return pickFromMyList();
  }

  if (sourceMode === 'MIXED' && mySponsors.length > 0) {
    if (Math.random() < 0.5) {
      return pickFromMyList();
    }
  }

  return generateLocalSponsorName({
    wordBank: settings.sponsorWordBank,
    sectorId: 'ALL',
    excludeNames: activeSponsors,
    previousName: previousSponsorName,
  });
}

export function generateRandomAssistantObjectiveDraft(params: {
  settings: AssistantObjectivesSettings;
  existingObjectives: AssistantObjective[];
  players: Player[];
  currentSeason: Season;
  seasons: Season[];
  previousSponsorName?: string;
  t?: (key: string, params?: Record<string, string | number>) => string;
}): { draft: RandomObjectiveDraftResult | null; error: string | null } {
  const {
    settings,
    existingObjectives,
    players,
    currentSeason,
    seasons,
    previousSponsorName = '',
    t,
  } = params;
  const tr =
    t ??
    ((key: string, params?: Record<string, string | number>) => {
      if (!params) return key;
      return Object.entries(params).reduce(
        (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        key
      );
    });

  const squadPool = players.filter(
    (p) => p.category === 'FIRST_TEAM' || p.category === 'U21'
  );
  if (squadPool.length === 0) {
    return {
      draft: null,
      error: tr('assistantCommon.random.errorNoPlayers'),
    };
  }

  const activeIndividualIds = new Set(
    existingObjectives
      .filter((o) => o.status === 'ACTIVE' && o.targetType === 'INDIVIDUAL' && o.playerId)
      .map((o) => o.playerId as string)
  );

  const eligibleIndividualPlayers = settings.onePlayerOneActiveObjective
    ? squadPool.filter((p) => !activeIndividualIds.has(p.id))
    : squadPool;

  // Hitung kebangsaan yang punya minimal N pemain
  const natBuckets = new Map<string, { display: string; players: Player[] }>();
  for (const p of squadPool) {
    const seenForPlayer = new Set<string>();
    for (const rawNat of [p.nationality, p.secondaryNationality]) {
      const clean = (rawNat || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seenForPlayer.has(lower)) continue;
      seenForPlayer.add(lower);
      if (!natBuckets.has(lower)) {
        natBuckets.set(lower, { display: clean, players: [] });
      }
      natBuckets.get(lower)!.players.push(p);
    }
  }

  // Hitung klub asal yang punya minimal N pemain
  const prevClubBuckets = new Map<string, { display: string; players: Player[] }>();
  for (const p of squadPool) {
    const clean = (p.previousClub || '').trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!prevClubBuckets.has(lower)) {
      prevClubBuckets.set(lower, { display: clean, players: [] });
    }
    prevClubBuckets.get(lower)!.players.push(p);
  }

  const templates = settings.randomTemplates || [];
  if (templates.length === 0) {
    return {
      draft: null,
      error: tr('assistantCommon.random.errorNoTemplates'),
    };
  }

  // Acak urutan templat dan cari yang valid
  const shuffledTemplates = [...templates].sort(() => Math.random() - 0.5);
  const sponsorName = pickRandomSponsorForObjective({
    settings,
    existingObjectives,
    previousSponsorName,
  });

  for (const tpl of shuffledTemplates) {
    if (tpl.targetType === 'INDIVIDUAL') {
      if (eligibleIndividualPlayers.length === 0) continue;
      const pickedPlayer = pickRandomItem(eligibleIndividualPlayers);
      return {
        draft: {
          template: tpl,
          sponsorName,
          title: tpl.name,
          targetType: 'INDIVIDUAL',
          player: pickedPlayer,
          groupLabel: '',
          groupCriteria: null,
          groupMembers: [],
        },
        error: null,
      };
    }

    // GROUP template
    const minCount = tpl.minGroupMembers && tpl.minGroupMembers >= 2 ? tpl.minGroupMembers : 3;

    if (tpl.groupTemplateKind === 'SAME_NATIONALITY') {
      const validNats = Array.from(natBuckets.values()).filter(
        (b) => b.players.length >= minCount
      );
      if (validNats.length === 0) continue;
      const chosen = pickRandomItem(validNats);
      const criteria: AssistantGroupCriteria = {
        nationality: chosen.display,
        previousClub: '',
        categories: ['FIRST_TEAM', 'U21'],
        positionGroups: [],
        specificPositions: [],
        statuses: [],
        academyGraduateFilter: 'ANY',
        minAge: null,
        maxAge: null,
        ageSeasonId: currentSeason.id,
      };
      const matched = getEligiblePlayersForGroupCriteria(
        players,
        criteria,
        seasons,
        currentSeason
      );
      if (matched.length < minCount) continue;
      return {
        draft: {
          template: tpl,
          sponsorName,
          title: `${tpl.name}: ${chosen.display}`,
          targetType: 'GROUP',
          player: null,
          groupLabel: `Satu Bangsa (${chosen.display})`,
          groupCriteria: criteria,
          groupMembers: matched.map((p) => ({
            playerId: p.id,
            playerName: p.name,
            playerPosition: p.position,
            addedManually: false,
          })),
        },
        error: null,
      };
    }

    if (tpl.groupTemplateKind === 'SAME_PREVIOUS_CLUB') {
      const validClubs = Array.from(prevClubBuckets.values()).filter(
        (b) => b.players.length >= minCount
      );
      if (validClubs.length === 0) continue;
      const chosen = pickRandomItem(validClubs);
      const criteria: AssistantGroupCriteria = {
        nationality: '',
        previousClub: chosen.display,
        categories: ['FIRST_TEAM', 'U21'],
        positionGroups: [],
        specificPositions: [],
        statuses: [],
        academyGraduateFilter: 'ANY',
        minAge: null,
        maxAge: null,
        ageSeasonId: currentSeason.id,
      };
      const matched = getEligiblePlayersForGroupCriteria(
        players,
        criteria,
        seasons,
        currentSeason
      );
      if (matched.length < minCount) continue;
      return {
        draft: {
          template: tpl,
          sponsorName,
          title: `${tpl.name}: ${chosen.display}`,
          targetType: 'GROUP',
          player: null,
          groupLabel: `Ex-${chosen.display}`,
          groupCriteria: criteria,
          groupMembers: matched.map((p) => ({
            playerId: p.id,
            playerName: p.name,
            playerPosition: p.position,
            addedManually: false,
          })),
        },
        error: null,
      };
    }

    // Custom GROUP template fallback: pick at least 2 players from squad
    if (squadPool.length >= 2) {
      const chosenMembers = [...squadPool]
        .sort(() => Math.random() - 0.5)
        .slice(0, Math.min(4, squadPool.length));
      return {
        draft: {
          template: tpl,
          sponsorName,
          title: tpl.name,
          targetType: 'GROUP',
          player: null,
          groupLabel: tpl.name,
          groupCriteria: null,
          groupMembers: chosenMembers.map((p) => ({
            playerId: p.id,
            playerName: p.name,
            playerPosition: p.position,
            addedManually: true,
          })),
        },
        error: null,
      };
    }
  }

  return {
    draft: null,
    error: tr('assistantCommon.random.errorNoEligible'),
  };
}
