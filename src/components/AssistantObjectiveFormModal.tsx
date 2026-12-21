import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ALL_PLAYER_POSITIONS_ORDER,
  ASSISTANT_POSITION_GROUP_MAP,
  AssistantAcademyGraduateFilter,
  AssistantApplyScope,
  AssistantGroupCriteria,
  AssistantGroupMember,
  AssistantGroupMemberMode,
  AssistantMetricItem,
  AssistantObjective,
  AssistantObjectiveSource,
  AssistantObjectiveTier,
  AssistantObjectivesSettings,
  AssistantPositionGroupCode,
  AssistantRewardTierMode,
  AssistantRuleCondition,
  AssistantRuleConditionGroup,
  AssistantRuleMode,
  AssistantRuleOperator,
  AssistantTargetType,
  DEFAULT_ASSISTANT_SPONSOR_WORD_BANK,
  OwnerObjectiveDeadlineType,
  Player,
  PlayerCategory,
  PlayerPosition,
  PlayerStatus,
  Season,
} from '../types';
import {
  OPERATOR_LABELS,
  generateLocalSponsorBatch,
  generateLocalSponsorName,
  getActiveSponsorNames,
  getAllUsedSponsorNames,
  getEligiblePlayersForGroupCriteria,
} from '../utils/assistantObjectives';
import { formatBirthDateDisplay, getEffectiveAgeReferenceDate, isValidIsoDate } from '../utils/age';
import { DatePicker } from './DatePicker';
import { useT } from '../context/LanguageContext';
import {
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AppAlert,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';
import {
  X,
  Plus,
  Trash2,
  Search,
  Users,
  User,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  Check,
  SlidersHorizontal,
  Layers,
  Dices,
  Sparkles,
  BookmarkPlus,
  Loader2,
} from 'lucide-react';

export interface AssistantObjectiveDraftPayload {
  id?: string;
  title: string;
  sponsorName: string;
  source: AssistantObjectiveSource;
  templateId: string | null;
  startDate: string;
  deadlineType: OwnerObjectiveDeadlineType;
  deadlineSeasonYear: string;
  deadlineSeasonStart: string;
  deadlineSeasonEnd: string;
  deadlineDate: string;
  notes: string;
  targetType: AssistantTargetType;
  playerId: string | null;
  playerName: string;
  playerPosition: PlayerPosition | '';
  groupLabel: string;
  groupMemberMode: AssistantGroupMemberMode;
  groupCriteria: AssistantGroupCriteria | null;
  groupMembers: AssistantGroupMember[];
  ruleMode: AssistantRuleMode;
  accumulationMetricId: string;
  accumulationMetricName: string;
  conditionGroups: AssistantRuleConditionGroup[];
  minQualifyingMembersPerMatch: number | null;
  tiers: AssistantObjectiveTier[];
  tierRewardMode: AssistantRewardTierMode;
  penaltyText: string;
  applyScope: AssistantApplyScope;
  minMemberContributionForReward: number | null;
}

interface AssistantObjectiveFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingObjective: AssistantObjective | null;
  prefillDraft?: AssistantObjectiveDraftPayload | null;
  currentGameDate: string;
  currentSeason: Season;
  seasons: Season[];
  players: Player[];
  existingObjectives: AssistantObjective[];
  settings: AssistantObjectivesSettings;
  saving: boolean;
  onSave: (payload: AssistantObjectiveDraftPayload) => Promise<void>;
  onSaveSponsorToList?: (sponsorName: string) => Promise<void> | void;
}

const POSITION_GROUP_LABELS: Record<AssistantPositionGroupCode, string> = {
  GK: 'assistantObjectiveForm.positionGroup.gk',
  DF: 'assistantObjectiveForm.positionGroup.df',
  MF: 'assistantObjectiveForm.positionGroup.mf',
  FW: 'assistantObjectiveForm.positionGroup.fw',
};

const makeId = (prefix: string) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

const createEmptyCondition = (
  metricCatalog: AssistantMetricItem[]
): AssistantRuleCondition => {
  const defaultMetric =
    metricCatalog.find((m) => m.id === 'metric_rating') || metricCatalog[0];
  const isBool = defaultMetric?.valueType === 'BOOLEAN';
  return {
    id: makeId('cond'),
    metricId: defaultMetric?.id || 'metric_rating',
    metricName: defaultMetric?.name || 'Rating',
    operator: isBool ? 'EQ' : 'GTE',
    value: isBool ? true : 6.0,
  };
};

export const AssistantObjectiveFormModal: React.FC<AssistantObjectiveFormModalProps> = ({
  isOpen,
  onClose,
  editingObjective,
  prefillDraft,
  currentGameDate,
  currentSeason,
  seasons,
  players,
  existingObjectives,
  settings,
  saving,
  onSave,
  onSaveSponsorToList,
}) => {
  const t = useT();
  const metricCatalog = settings.metricCatalog;
  const squadPool = useMemo(
    () => players.filter((p) => p.category === 'FIRST_TEAM' || p.category === 'U21'),
    [players]
  );

  // Basic Info
  const [title, setTitle] = useState('');
  const [sponsorName, setSponsorName] = useState('');
  const [source, setSource] = useState<AssistantObjectiveSource>('MANUAL');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(currentGameDate);
  const [deadlineType, setDeadlineType] = useState<OwnerObjectiveDeadlineType>('NONE');
  const [deadlineSeasonYear, setDeadlineSeasonYear] = useState(currentSeason.seasonYear);
  const [deadlineSeasonStart, setDeadlineSeasonStart] = useState(currentSeason.seasonYear);
  const [deadlineSeasonEnd, setDeadlineSeasonEnd] = useState('');
  const [deadlineDate, setDeadlineDate] = useState(currentGameDate);
  const [notes, setNotes] = useState('');

  // Target
  const [targetType, setTargetType] = useState<AssistantTargetType>('INDIVIDUAL');
  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [groupLabel, setGroupLabel] = useState('');
  const [groupMemberMode, setGroupMemberMode] = useState<AssistantGroupMemberMode>('MANUAL');
  const [manualMemberSearch, setManualMemberSearch] = useState('');
  const [lockedMembers, setLockedMembers] = useState<AssistantGroupMember[]>([]);

  // Criteria state
  const [critNationality, setCritNationality] = useState('');
  const [critPreviousClub, setCritPreviousClub] = useState('');
  const [critCategories, setCritCategories] = useState<PlayerCategory[]>([]);
  const [critPosGroups, setCritPosGroups] = useState<AssistantPositionGroupCode[]>([]);
  const [critSpecificPositions, setCritSpecificPositions] = useState<PlayerPosition[]>([]);
  const [critStatuses, setCritStatuses] = useState<PlayerStatus[]>([]);
  const [critGraduate, setCritGraduate] = useState<AssistantAcademyGraduateFilter>('ANY');
  const [critMinAge, setCritMinAge] = useState('');
  const [critMaxAge, setCritMaxAge] = useState('');
  const [critAgeSeasonId, setCritAgeSeasonId] = useState(currentSeason.id);

  // Rules
  const [ruleMode, setRuleMode] = useState<AssistantRuleMode>('ACCUMULATION');
  const [accumulationMetricId, setAccumulationMetricId] = useState('metric_goals');
  const [conditionGroups, setConditionGroups] = useState<AssistantRuleConditionGroup[]>([]);
  const [minQualifyingMembersInput, setMinQualifyingMembersInput] = useState('');

  // Tiers & Rewards / Penalties
  const [tiers, setTiers] = useState<AssistantObjectiveTier[]>([]);
  const [tierRewardMode, setTierRewardMode] = useState<AssistantRewardTierMode>(
    settings.tierRewardMode
  );
  const [penaltyText, setPenaltyText] = useState('');
  const [applyScope, setApplyScope] = useState<AssistantApplyScope>('PER_MEMBER');
  const [minMemberContribInput, setMinMemberContribInput] = useState('');

  const [formError, setFormError] = useState<string | null>(null);

  // Sponsor free-text, suggestions, local generator, & optional AI
  const [showSponsorSuggestions, setShowSponsorSuggestions] = useState(false);
  const [selectedSponsorSectorId, setSelectedSponsorSectorId] = useState<string>('ALL');
  const [sponsorSavedFeedback, setSponsorSavedFeedback] = useState(false);
  const [savingSponsorToList, setSavingSponsorToList] = useState(false);
  const lastRandomSponsorRef = useRef<string>('');

  const [showAiSponsorPanel, setShowAiSponsorPanel] = useState(false);
  const [aiThemeInput, setAiThemeInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [aiNoticeMsg, setAiNoticeMsg] = useState<string | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiUserCancelledRef = useRef(false);

  const wordBank = settings.sponsorWordBank || DEFAULT_ASSISTANT_SPONSOR_WORD_BANK;

  const activeSponsorNames = useMemo(
    () => getActiveSponsorNames(existingObjectives, editingObjective?.id),
    [existingObjectives, editingObjective?.id]
  );

  const combinedSponsorSuggestions = useMemo(() => {
    const usedNames = getAllUsedSponsorNames(existingObjectives);
    const settingsNames = settings.sponsors || [];
    const merged: { name: string; origin: 'BOTH' | 'USED' | 'LIST' }[] = [];
    const seen = new Set<string>();

    const settingsLowerSet = new Set(settingsNames.map((s) => s.trim().toLowerCase()));
    const usedLowerSet = new Set(usedNames.map((s) => s.trim().toLowerCase()));

    for (const name of [...usedNames, ...settingsNames]) {
      const clean = (name || '').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      const inUsed = usedLowerSet.has(lower);
      const inList = settingsLowerSet.has(lower);
      merged.push({
        name: clean,
        origin: inUsed && inList ? 'BOTH' : inUsed ? 'USED' : 'LIST',
      });
    }
    return merged;
  }, [existingObjectives, settings.sponsors]);

  const filteredSponsorSuggestions = useMemo(() => {
    const q = sponsorName.trim().toLowerCase();
    if (!q) return combinedSponsorSuggestions.slice(0, 12);
    return combinedSponsorSuggestions
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) &&
          item.name.toLowerCase() !== q
      )
      .slice(0, 12);
  }, [combinedSponsorSuggestions, sponsorName]);

  const isCurrentSponsorInList = useMemo(() => {
    const clean = sponsorName.trim().toLowerCase();
    if (!clean) return false;
    return (settings.sponsors || []).some((s) => s.trim().toLowerCase() === clean);
  }, [sponsorName, settings.sponsors]);

  // Active individual player IDs (excluding current editing objective)
  const activeIndividualOwnerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const obj of existingObjectives) {
      if (obj.status !== 'ACTIVE') continue;
      if (editingObjective && obj.id === editingObjective.id) continue;
      if (obj.targetType === 'INDIVIDUAL' && obj.playerId) {
        map.set(obj.playerId, obj.title);
      }
    }
    return map;
  }, [existingObjectives, editingObjective]);

  const activeAnyObjectivePlayerIds = useMemo(() => {
    const set = new Set<string>();
    for (const obj of existingObjectives) {
      if (obj.status !== 'ACTIVE') continue;
      if (editingObjective && obj.id === editingObjective.id) continue;
      if (obj.targetType === 'INDIVIDUAL' && obj.playerId) {
        set.add(obj.playerId);
      } else if (obj.targetType === 'GROUP') {
        for (const m of obj.groupMembers) set.add(m.playerId);
      }
    }
    return set;
  }, [existingObjectives, editingObjective]);

  // Initialize form whenever opened
  useEffect(() => {
    if (!isOpen) {
      aiUserCancelledRef.current = true;
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
      return;
    }
    setFormError(null);
    setPlayerSearch('');
    setManualMemberSearch('');
    setShowSponsorSuggestions(false);
    setSelectedSponsorSectorId('ALL');
    setSponsorSavedFeedback(false);
    setSavingSponsorToList(false);
    lastRandomSponsorRef.current = '';
    setShowAiSponsorPanel(false);
    setAiThemeInput('');
    setAiLoading(false);
    setAiStatusMsg(null);
    setAiSuggestions([]);
    setAiNoticeMsg(null);
    aiUserCancelledRef.current = false;

    const sourceData: Partial<AssistantObjectiveDraftPayload> | null = editingObjective
      ? editingObjective
      : prefillDraft || null;

    if (sourceData) {
      setTitle(sourceData.title || '');
      setSponsorName(sourceData.sponsorName || '');
      setSource(sourceData.source || 'MANUAL');
      setTemplateId(sourceData.templateId ?? null);
      setStartDate(sourceData.startDate || currentGameDate);
      setDeadlineType(sourceData.deadlineType || 'NONE');
      setDeadlineSeasonYear(sourceData.deadlineSeasonYear || currentSeason.seasonYear);
      setDeadlineSeasonStart(sourceData.deadlineSeasonStart || currentSeason.seasonYear);
      setDeadlineSeasonEnd(sourceData.deadlineSeasonEnd || '');
      setDeadlineDate(sourceData.deadlineDate || currentGameDate);
      setNotes(sourceData.notes || '');

      const tType: AssistantTargetType =
        sourceData.targetType === 'GROUP' ? 'GROUP' : 'INDIVIDUAL';
      setTargetType(tType);
      setSelectedPlayerId(sourceData.playerId || '');
      setGroupLabel(sourceData.groupLabel || '');
      setGroupMemberMode(sourceData.groupMemberMode || 'MANUAL');
      setLockedMembers(
        sourceData.groupMembers
          ? JSON.parse(JSON.stringify(sourceData.groupMembers))
          : []
      );

      const gc = sourceData.groupCriteria;
      setCritNationality(gc?.nationality || '');
      setCritPreviousClub(gc?.previousClub || '');
      setCritCategories(gc?.categories ? [...gc.categories] : []);
      setCritPosGroups(gc?.positionGroups ? [...gc.positionGroups] : []);
      setCritSpecificPositions(
        gc?.specificPositions ? [...gc.specificPositions] : []
      );
      setCritStatuses(gc?.statuses ? [...gc.statuses] : []);
      setCritGraduate(gc?.academyGraduateFilter || 'ANY');
      setCritMinAge(gc?.minAge !== null && gc?.minAge !== undefined ? String(gc.minAge) : '');
      setCritMaxAge(gc?.maxAge !== null && gc?.maxAge !== undefined ? String(gc.maxAge) : '');
      setCritAgeSeasonId(gc?.ageSeasonId || currentSeason.id);

      setRuleMode(sourceData.ruleMode || 'ACCUMULATION');
      const fallbackAccMetric =
        metricCatalog.find((m) => m.id === 'metric_goals')?.id ||
        metricCatalog.find((m) => m.valueType !== 'BOOLEAN')?.id ||
        metricCatalog[0]?.id ||
        'metric_goals';
      setAccumulationMetricId(sourceData.accumulationMetricId || fallbackAccMetric);
      setConditionGroups(
        sourceData.conditionGroups && sourceData.conditionGroups.length > 0
          ? JSON.parse(JSON.stringify(sourceData.conditionGroups))
          : [
              {
                id: makeId('cg'),
                logic: 'AND',
                conditions: [createEmptyCondition(metricCatalog)],
              },
            ]
      );
      setMinQualifyingMembersInput(
        sourceData.minQualifyingMembersPerMatch !== null &&
          sourceData.minQualifyingMembersPerMatch !== undefined
          ? String(sourceData.minQualifyingMembersPerMatch)
          : ''
      );

      setTiers(
        sourceData.tiers && sourceData.tiers.length > 0
          ? JSON.parse(JSON.stringify(sourceData.tiers))
          : [{ id: makeId('tier'), targetValue: 10, rewardText: '' }]
      );
      setTierRewardMode(sourceData.tierRewardMode || settings.tierRewardMode);
      setPenaltyText(sourceData.penaltyText || '');
      setApplyScope(sourceData.applyScope || 'PER_MEMBER');
      setMinMemberContribInput(
        sourceData.minMemberContributionForReward !== null &&
          sourceData.minMemberContributionForReward !== undefined
          ? String(sourceData.minMemberContributionForReward)
          : ''
      );
    } else {
      setTitle('');
      setSponsorName('');
      setSource('MANUAL');
      setTemplateId(null);
      setStartDate(currentGameDate);
      setDeadlineType('END_OF_SEASON');
      setDeadlineSeasonYear(currentSeason.seasonYear);
      setDeadlineSeasonStart(currentSeason.seasonYear);
      setDeadlineSeasonEnd('');
      setDeadlineDate(currentGameDate);
      setNotes('');
      setTargetType('INDIVIDUAL');
      setSelectedPlayerId('');
      setGroupLabel('');
      setGroupMemberMode('MANUAL');
      setLockedMembers([]);
      setCritNationality('');
      setCritPreviousClub('');
      setCritCategories([]);
      setCritPosGroups([]);
      setCritSpecificPositions([]);
      setCritStatuses([]);
      setCritGraduate('ANY');
      setCritMinAge('');
      setCritMaxAge('');
      setCritAgeSeasonId(currentSeason.id);
      setRuleMode('ACCUMULATION');
      setAccumulationMetricId(
        metricCatalog.find((m) => m.id === 'metric_goals')?.id ||
          metricCatalog[0]?.id ||
          'metric_goals'
      );
      setConditionGroups([
        {
          id: makeId('cg'),
          logic: 'AND',
          conditions: [createEmptyCondition(metricCatalog)],
        },
      ]);
      setMinQualifyingMembersInput('');
      setTiers([{ id: makeId('tier'), targetValue: 10, rewardText: '+2 Potential' }]);
      setTierRewardMode(settings.tierRewardMode);
      setPenaltyText('');
      setApplyScope('PER_MEMBER');
      setMinMemberContribInput('');
    }
  }, [isOpen, editingObjective, prefillDraft, currentGameDate, currentSeason.id, currentSeason.seasonYear, metricCatalog, settings.tierRewardMode]);

  const currentCriteriaObj: AssistantGroupCriteria = useMemo(() => {
    const parsedMin = critMinAge.trim() ? parseInt(critMinAge.trim(), 10) : null;
    const parsedMax = critMaxAge.trim() ? parseInt(critMaxAge.trim(), 10) : null;
    return {
      nationality: critNationality.trim(),
      previousClub: critPreviousClub.trim(),
      categories: critCategories,
      positionGroups: critPosGroups,
      specificPositions: critSpecificPositions,
      statuses: critStatuses,
      academyGraduateFilter: critGraduate,
      minAge: parsedMin !== null && Number.isFinite(parsedMin) ? parsedMin : null,
      maxAge: parsedMax !== null && Number.isFinite(parsedMax) ? parsedMax : null,
      ageSeasonId: critAgeSeasonId || currentSeason.id,
    };
  }, [
    critNationality,
    critPreviousClub,
    critCategories,
    critPosGroups,
    critSpecificPositions,
    critStatuses,
    critGraduate,
    critMinAge,
    critMaxAge,
    critAgeSeasonId,
    currentSeason.id,
  ]);

  const criteriaMatchedPlayers = useMemo(() => {
    return getEligiblePlayersForGroupCriteria(
      players,
      currentCriteriaObj,
      seasons,
      currentSeason
    );
  }, [players, currentCriteriaObj, seasons, currentSeason]);

  const filteredIndividualPool = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return squadPool.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.nationality.toLowerCase().includes(q) ||
        (p.previousClub || '').toLowerCase().includes(q)
      );
    });
  }, [squadPool, playerSearch]);

  const filteredManualGroupPool = useMemo(() => {
    const q = manualMemberSearch.trim().toLowerCase();
    return squadPool.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        p.nationality.toLowerCase().includes(q) ||
        (p.previousClub || '').toLowerCase().includes(q)
      );
    });
  }, [squadPool, manualMemberSearch]);

  const selectedAgeSeason = useMemo(
    () => seasons.find((s) => s.id === critAgeSeasonId) || currentSeason,
    [seasons, critAgeSeasonId, currentSeason]
  );

  // Sync lockedMembers when creating new objective via CRITERIA (not when editing unless user clicks recalculate)
  useEffect(() => {
    if (!isOpen) return;
    if (targetType === 'GROUP' && groupMemberMode === 'CRITERIA' && !editingObjective) {
      setLockedMembers(
        criteriaMatchedPlayers.map((p) => ({
          playerId: p.id,
          playerName: p.name,
          playerPosition: p.position,
          addedManually: false,
        }))
      );
    }
  }, [isOpen, targetType, groupMemberMode, criteriaMatchedPlayers, editingObjective]);

  if (!isOpen) return null;

  const toggleManualMember = (player: Player) => {
    setLockedMembers((prev) => {
      const exists = prev.some((m) => m.playerId === player.id);
      if (exists) {
        return prev.filter((m) => m.playerId !== player.id);
      }
      return [
        ...prev,
        {
          playerId: player.id,
          playerName: player.name,
          playerPosition: player.position,
          addedManually: true,
        },
      ];
    });
  };

  const handleRecalculateFromCriteria = () => {
    setLockedMembers(
      criteriaMatchedPlayers.map((p) => ({
        playerId: p.id,
        playerName: p.name,
        playerPosition: p.position,
        addedManually: false,
      }))
    );
  };

  const toggleItemInList = <T,>(list: T[], item: T, setter: (val: T[]) => void) => {
    if (list.includes(item)) {
      setter(list.filter((i) => i !== item));
    } else {
      setter([...list, item]);
    }
  };

  // Sponsor handlers
  const handleLocalRandomSponsor = () => {
    const prev = lastRandomSponsorRef.current || sponsorName.trim();
    const generated = generateLocalSponsorName({
      wordBank,
      sectorId: selectedSponsorSectorId,
      excludeNames: activeSponsorNames,
      previousName: prev,
    });
    lastRandomSponsorRef.current = generated;
    setSponsorName(generated);
    setShowSponsorSuggestions(false);
    setSponsorSavedFeedback(false);
  };

  const handleSaveCurrentSponsorToList = async () => {
    const clean = sponsorName.trim();
    if (!clean || !onSaveSponsorToList || isCurrentSponsorInList || savingSponsorToList) {
      return;
    }
    setSavingSponsorToList(true);
    try {
      await onSaveSponsorToList(clean);
      setSponsorSavedFeedback(true);
      window.setTimeout(() => setSponsorSavedFeedback(false), 2000);
    } catch {
      // handled in parent if save fails
    } finally {
      setSavingSponsorToList(false);
    }
  };

  const handleCancelAiSponsors = () => {
    aiUserCancelledRef.current = true;
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setAiLoading(false);
    setAiStatusMsg(null);
  };

  const handleGenerateAiSponsors = async () => {
    if (aiLoading) return;
    aiUserCancelledRef.current = false;
    setAiLoading(true);
    setAiNoticeMsg(null);
    setAiStatusMsg(t('assistantObjectiveForm.ai.requesting', { count: 5 }));

    const selectedSectorObj =
      selectedSponsorSectorId !== 'ALL'
        ? wordBank.sectors.find((s) => s.id === selectedSponsorSectorId)
        : null;
    const effectiveTheme =
      aiThemeInput.trim() || (selectedSectorObj ? selectedSectorObj.name : '');

    const retryDelaysMs = [2000, 5000, 10000];
    const maxAttempts = retryDelaysMs.length + 1;

    const sleepWithAbort = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        if (aiUserCancelledRef.current) {
          reject(new DOMException('Cancelled', 'AbortError'));
          return;
        }
        const ctrl = new AbortController();
        aiAbortRef.current = ctrl;
        const timer = window.setTimeout(() => {
          ctrl.signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException('Cancelled', 'AbortError'));
        };
        ctrl.signal.addEventListener('abort', onAbort, { once: true });
      });

    const callOnce = async () => {
      const ctrl = new AbortController();
      aiAbortRef.current = ctrl;
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        ctrl.abort();
      }, 45000);

      let res: Response | null = null;
      let networkError: unknown = null;
      try {
        res = await fetch('/api/assistant-objectives/ai-sponsors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            theme: effectiveTheme,
            excludeNames: activeSponsorNames,
          }),
          signal: ctrl.signal,
        });
      } catch (err) {
        if (aiUserCancelledRef.current) {
          throw new DOMException('Cancelled', 'AbortError');
        }
        if (!timedOut) {
          networkError = err;
        }
      } finally {
        window.clearTimeout(timeoutId);
      }

      if (aiUserCancelledRef.current) {
        throw new DOMException('Cancelled', 'AbortError');
      }

      return { res, timedOut, networkError };
    };

    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (aiUserCancelledRef.current) break;

        if (attempt > 0) {
          setAiStatusMsg(
            t('assistantObjectiveForm.ai.retrying', {
              attempt: attempt + 1,
              max: maxAttempts,
            })
          );
        }

        const { res, timedOut } = await callOnce();

        if (res && res.ok) {
          const payload = await res.json();
          const list = Array.isArray(payload?.sponsors)
            ? payload.sponsors.map((x: any) => String(x || '').trim()).filter(Boolean)
            : [];
          if (list.length > 0) {
            setAiSuggestions(list.slice(0, 5));
            setAiNoticeMsg(null);
            setAiLoading(false);
            setAiStatusMsg(null);
            aiAbortRef.current = null;
            return;
          }
        }

        const isRetryable =
          timedOut || res?.status === 503 || res?.status === 429;
        if (isRetryable && attempt < retryDelaysMs.length) {
          const delayMs = retryDelaysMs[attempt];
          const codeLabel = timedOut ? 'timeout' : String(res?.status);
          setAiStatusMsg(
            t('assistantObjectiveForm.ai.busy', {
              reason: codeLabel,
              seconds: delayMs / 1000,
            })
          );
          await sleepWithAbort(delayMs);
          continue;
        }

        break;
      }

      if (!aiUserCancelledRef.current) {
        const localFallback = generateLocalSponsorBatch({
          count: 5,
          wordBank,
          sectorId: selectedSponsorSectorId,
          excludeNames: activeSponsorNames,
        });
        setAiSuggestions(localFallback);
        setAiNoticeMsg(
          t('assistantObjectiveForm.ai.fallbackNoResponse', { count: 5 })
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || aiUserCancelledRef.current) {
        // Cancelled cleanly by user
      } else {
        const localFallback = generateLocalSponsorBatch({
          count: 5,
          wordBank,
          sectorId: selectedSponsorSectorId,
          excludeNames: activeSponsorNames,
        });
        setAiSuggestions(localFallback);
        setAiNoticeMsg(
          t('assistantObjectiveForm.ai.fallbackFailed', { count: 5 })
        );
      }
    } finally {
      aiAbortRef.current = null;
      setAiLoading(false);
      setAiStatusMsg(null);
    }
  };

  // Condition Groups handlers
  const handleAddConditionGroup = () => {
    setConditionGroups((prev) => [
      ...prev,
      {
        id: makeId('cg'),
        logic: 'OR',
        conditions: [createEmptyCondition(metricCatalog)],
      },
    ]);
  };

  const handleRemoveConditionGroup = (groupId: string) => {
    setConditionGroups((prev) => prev.filter((g) => g.id !== groupId));
  };

  const handleGroupLogicChange = (groupId: string, logic: 'AND' | 'OR') => {
    setConditionGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, logic } : g))
    );
  };

  const handleAddCondition = (groupId: string) => {
    setConditionGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, conditions: [...g.conditions, createEmptyCondition(metricCatalog)] }
          : g
      )
    );
  };

  const handleRemoveCondition = (groupId: string, condId: string) => {
    setConditionGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, conditions: g.conditions.filter((c) => c.id !== condId) }
          : g
      )
    );
  };

  const handleUpdateCondition = (
    groupId: string,
    condId: string,
    patch: Partial<AssistantRuleCondition>
  ) => {
    setConditionGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          conditions: g.conditions.map((c) => {
            if (c.id !== condId) return c;
            const next = { ...c, ...patch };
            if (patch.metricId) {
              const mDef = metricCatalog.find((m) => m.id === patch.metricId);
              if (mDef) {
                next.metricName = mDef.name;
                if (mDef.valueType === 'BOOLEAN') {
                  next.operator = 'EQ';
                  next.value = true;
                } else if (typeof c.value === 'boolean') {
                  next.operator = 'GTE';
                  next.value = mDef.valueType === 'DECIMAL' ? 6.0 : 1;
                }
              }
            }
            return next;
          }),
        };
      })
    );
  };

  // Tier handlers
  const handleAddTier = () => {
    const lastTarget = tiers.length > 0 ? tiers[tiers.length - 1].targetValue : 0;
    setTiers((prev) => [
      ...prev,
      {
        id: makeId('tier'),
        targetValue: Math.max(1, lastTarget + 5),
        rewardText: '',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError(t('assistantObjectiveForm.validation.titleRequired'));
      return;
    }
    if (!isValidIsoDate(startDate)) {
      setFormError(t('assistantObjectiveForm.validation.startDateInvalid'));
      return;
    }
    if (deadlineType === 'END_OF_SEASON' && !deadlineSeasonYear.trim()) {
      setFormError(t('assistantObjectiveForm.validation.deadlineSeasonRequired'));
      return;
    }
    if (
      deadlineType === 'SEASON_RANGE' &&
      (!deadlineSeasonStart.trim() || !deadlineSeasonEnd.trim())
    ) {
      setFormError(t('assistantObjectiveForm.validation.deadlineRangeRequired'));
      return;
    }
    if (deadlineType === 'SPECIFIC_DATE' && !isValidIsoDate(deadlineDate)) {
      setFormError(t('assistantObjectiveForm.validation.deadlineDateInvalid'));
      return;
    }

    if (targetType === 'INDIVIDUAL') {
      const playerObj = squadPool.find((p) => p.id === selectedPlayerId);
      if (!playerObj) {
        setFormError(t('assistantObjectiveForm.validation.playerRequired'));
        return;
      }
      if (
        settings.onePlayerOneActiveObjective &&
        activeIndividualOwnerMap.has(playerObj.id)
      ) {
        setFormError(
          t('assistantObjectiveForm.validation.playerAlreadyHasObjective', {
            player: playerObj.name,
            title: activeIndividualOwnerMap.get(playerObj.id) || '',
          })
        );
        return;
      }
    } else {
      if (!groupLabel.trim()) {
        setFormError(t('assistantObjectiveForm.validation.groupLabelRequired'));
        return;
      }
      if (lockedMembers.length === 0) {
        setFormError(t('assistantObjectiveForm.validation.groupMembersRequired'));
        return;
      }
    }

    if (ruleMode === 'ACCUMULATION') {
      if (!accumulationMetricId) {
        setFormError(t('assistantObjectiveForm.validation.accumulationMetricRequired'));
        return;
      }
    } else {
      const nonEmptyGroups = conditionGroups.filter((g) => g.conditions.length > 0);
      if (nonEmptyGroups.length === 0) {
        setFormError(t('assistantObjectiveForm.validation.conditionRequired'));
        return;
      }
    }

    const validTiers = tiers
      .filter((t) => Number.isFinite(Number(t.targetValue)) && Number(t.targetValue) > 0)
      .map((t) => ({
        id: t.id || makeId('tier'),
        targetValue: Number(t.targetValue),
        rewardText: t.rewardText.trim(),
      }))
      .sort((a, b) => a.targetValue - b.targetValue);

    if (validTiers.length === 0) {
      setFormError(t('assistantObjectiveForm.validation.tierRequired'));
      return;
    }

    const selectedPlayer = squadPool.find((p) => p.id === selectedPlayerId) || null;
    const accMetricDef = metricCatalog.find((m) => m.id === accumulationMetricId);

    const parsedMinQualifying =
      targetType === 'GROUP' &&
      ruleMode === 'QUALIFYING_MATCH' &&
      minQualifyingMembersInput.trim() !== '' &&
      Number.isFinite(Number(minQualifyingMembersInput))
        ? Math.max(1, Math.floor(Number(minQualifyingMembersInput)))
        : null;

    const parsedMinMemberContrib =
      targetType === 'GROUP' &&
      minMemberContribInput.trim() !== '' &&
      Number.isFinite(Number(minMemberContribInput))
        ? Math.max(0, Number(minMemberContribInput))
        : null;

    try {
      await onSave({
        id: editingObjective?.id,
        title: title.trim(),
        sponsorName: sponsorName.trim(),
        source,
        templateId,
        startDate,
        deadlineType,
        deadlineSeasonYear:
          deadlineType === 'END_OF_SEASON' ? deadlineSeasonYear.trim() : '',
        deadlineSeasonStart:
          deadlineType === 'SEASON_RANGE' ? deadlineSeasonStart.trim() : '',
        deadlineSeasonEnd:
          deadlineType === 'SEASON_RANGE' ? deadlineSeasonEnd.trim() : '',
        deadlineDate: deadlineType === 'SPECIFIC_DATE' ? deadlineDate : '',
        notes: notes.trim(),
        targetType,
        playerId: targetType === 'INDIVIDUAL' && selectedPlayer ? selectedPlayer.id : null,
        playerName:
          targetType === 'INDIVIDUAL' && selectedPlayer ? selectedPlayer.name : '',
        playerPosition:
          targetType === 'INDIVIDUAL' && selectedPlayer ? selectedPlayer.position : '',
        groupLabel: targetType === 'GROUP' ? groupLabel.trim() : '',
        groupMemberMode: targetType === 'GROUP' ? groupMemberMode : 'MANUAL',
        groupCriteria:
          targetType === 'GROUP' && groupMemberMode === 'CRITERIA'
            ? currentCriteriaObj
            : null,
        groupMembers: targetType === 'GROUP' ? lockedMembers : [],
        ruleMode,
        accumulationMetricId: ruleMode === 'ACCUMULATION' ? accumulationMetricId : '',
        accumulationMetricName:
          ruleMode === 'ACCUMULATION' ? accMetricDef?.name || '' : '',
        conditionGroups:
          ruleMode === 'QUALIFYING_MATCH'
            ? conditionGroups.filter((g) => g.conditions.length > 0)
            : [],
        minQualifyingMembersPerMatch: parsedMinQualifying,
        tiers: validTiers,
        tierRewardMode,
        penaltyText: penaltyText.trim(),
        applyScope: targetType === 'GROUP' ? applyScope : 'PER_MEMBER',
        minMemberContributionForReward: parsedMinMemberContrib,
      });
      onClose();
    } catch (err: any) {
      setFormError(err?.message || t('assistantObjectiveForm.validation.saveFailed'));
    }
  };

  // Overlapping warning for group members
  const overlappingGroupMembers = lockedMembers.filter((m) =>
    activeAnyObjectivePlayerIds.has(m.playerId)
  );

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-3xl"
      title={
        editingObjective
          ? t('assistantObjectiveForm.modal.titleEdit')
          : t('assistantObjectiveForm.modal.titleNew')
      }
      subtitle={t('assistantObjectiveForm.modal.subtitle')}
      icon={
        <div className="w-8 h-8 rounded-lg bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <Layers className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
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
            form="assistant-objective-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving
              ? t('common.saving')
              : editingObjective
              ? t('assistantObjectiveForm.modal.saveChanges')
              : t('assistantObjectiveForm.modal.saveObjective')}
          </AppButton>
        </div>
      }
    >
      <form id="assistant-objective-form" onSubmit={handleSubmit} className="space-y-5">
        {formError && (
          <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
            {formError}
          </AppAlert>
        )}

        {/* 1. Informasi Dasar */}
        <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
          <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
            {t('assistantObjectiveForm.sections.basicInfo')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectiveForm.fields.titleLabel')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('assistantObjectiveForm.fields.titlePlaceholder')}
                className={APP_INPUT_CLS}
                required
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
                {t('assistantObjectiveForm.sponsor.label')}
              </label>

              <div className="flex flex-col sm:flex-row gap-2">
                {/* Free-text Sponsor Input with Suggestions Popover */}
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={sponsorName}
                    onFocus={() => setShowSponsorSuggestions(true)}
                    onBlur={() => {
                      window.setTimeout(() => setShowSponsorSuggestions(false), 150);
                    }}
                    onChange={(e) => {
                      setSponsorName(e.target.value);
                      setShowSponsorSuggestions(true);
                      setSponsorSavedFeedback(false);
                    }}
                    placeholder={t('assistantObjectiveForm.sponsor.placeholder')}
                    className={APP_INPUT_CLS}
                  />
                  {showSponsorSuggestions && filteredSponsorSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl shadow-[var(--app-shadow-lg)] max-h-44 overflow-y-auto divide-y divide-[var(--app-border)]">
                      {filteredSponsorSuggestions.map((item) => (
                        <button
                          key={item.name}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSponsorName(item.name);
                            setShowSponsorSuggestions(false);
                            setSponsorSavedFeedback(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs text-[var(--app-text)] hover:bg-[var(--app-surface-2)] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="truncate font-medium">{item.name}</span>
                          <span className="text-[10px] text-[var(--app-text-muted)] shrink-0">
                            {item.origin === 'BOTH'
                              ? t('assistantObjectiveForm.sponsor.originBoth')
                              : item.origin === 'USED'
                              ? t('assistantObjectiveForm.sponsor.originUsed')
                              : t('assistantObjectiveForm.sponsor.originList')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sektor opsional + Acak lokal + Buat dengan AI */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <select
                    value={selectedSponsorSectorId}
                    onChange={(e) => setSelectedSponsorSectorId(e.target.value)}
                    title={t('assistantObjectiveForm.sponsor.sectorTitle')}
                    className={`flex-1 sm:flex-none ${APP_SELECT_CLS}`}
                  >
                    <option value="ALL">{t('assistantObjectiveForm.sponsor.allSectors')}</option>
                    {wordBank.sectors.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleLocalRandomSponsor}
                    className="min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    title={t('assistantObjectiveForm.sponsor.randomTitle')}
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>{t('assistantObjectiveForm.sponsor.randomButton')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAiSponsorPanel((prev) => !prev)}
                    className={`min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      showAiSponsorPanel
                        ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--club-secondary)]'
                        : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border-[var(--app-border)] text-[var(--app-text)]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                    <span>{t('assistantObjectiveForm.sponsor.aiButton')}</span>
                  </button>
                </div>
              </div>

              {/* Tombol kecil Simpan ke daftar */}
              {sponsorName.trim() !== '' && onSaveSponsorToList && (
                <div className="flex items-center gap-2">
                  {isCurrentSponsorInList || sponsorSavedFeedback ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                      <Check className="w-3 h-3" />
                      <span>
                        {sponsorSavedFeedback
                          ? t('assistantObjectiveForm.sponsor.savedToSuggestions')
                          : t('assistantObjectiveForm.sponsor.alreadyInSuggestions')}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveCurrentSponsorToList}
                      disabled={savingSponsorToList}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[11px] text-[var(--club-accent-text)] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <BookmarkPlus className="w-3 h-3" />
                      <span>
                        {savingSponsorToList
                          ? t('common.saving')
                          : t('assistantObjectiveForm.sponsor.saveToList')}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Panel Opsional Buat dengan AI */}
              {showAiSponsorPanel && (
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--club-secondary-border)] space-y-2.5 text-xs">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={aiThemeInput}
                      onChange={(e) => setAiThemeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerateAiSponsors();
                        }
                      }}
                      placeholder={t('assistantObjectiveForm.ai.themePlaceholder')}
                      className={`flex-1 ${APP_INPUT_CLS}`}
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <AppButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleGenerateAiSponsors}
                        disabled={aiLoading}
                      >
                        {aiLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{aiLoading
                            ? t('common.processing')
                            : t('assistantObjectiveForm.ai.suggest', { count: 5 })}</span>
                      </AppButton>
                      {aiLoading && (
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleCancelAiSponsors}
                        >
                          {t('assistantObjectiveForm.ai.cancel')}
                        </AppButton>
                      )}
                    </div>
                  </div>

                  {aiStatusMsg && (
                    <div className="text-[11px] text-[var(--club-accent-text)] flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                      <span>{aiStatusMsg}</span>
                    </div>
                  )}

                  {aiNoticeMsg && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-300">
                      {aiNoticeMsg}
                    </div>
                  )}

                  {aiSuggestions.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-[var(--app-text-muted)]">
                        {t('assistantObjectiveForm.ai.suggestHint')}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {aiSuggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => {
                              setSponsorName(sug);
                              setSponsorSavedFeedback(false);
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              sponsorName.trim().toLowerCase() === sug.toLowerCase()
                                ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                                : 'bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border-[var(--app-border)] text-[var(--app-text)]'
                            }`}
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[var(--app-text-muted)]">
                {t('assistantObjectiveForm.sponsor.note')}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectiveForm.fields.sourceLabel')}
              </label>
              <select
                value={source}
                onChange={(e) =>
                  setSource(e.target.value === 'RANDOM' ? 'RANDOM' : 'MANUAL')
                }
                className={`w-full ${APP_SELECT_CLS}`}
              >
                <option value="MANUAL">{t('assistantObjectiveForm.source.manual')}</option>
                <option value="RANDOM">{t('assistantObjectiveForm.source.random')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectiveForm.fields.startDate')}
              </label>
              <DatePicker
                value={startDate}
                onChange={(iso) => setStartDate(iso)}
                clearable={false}
                size="sm"
                label={t('assistantObjectiveForm.fields.startDate')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('ownerObjectives.modal.deadlineLabel')}
              </label>
              <select
                value={deadlineType}
                onChange={(e) =>
                  setDeadlineType(e.target.value as OwnerObjectiveDeadlineType)
                }
                className={`w-full ${APP_SELECT_CLS}`}
              >
                <option value="NONE">{t('seasonLabel.noLimit')}</option>
                <option value="END_OF_SEASON">{t('assistantObjectiveForm.deadlineType.endOfSeasonOrSpecific')}</option>
                <option value="SEASON_RANGE">{t('seasonLabel.seasonRangeDefault')}</option>
                <option value="SPECIFIC_DATE">{t('seasonLabel.specificDate')}</option>
              </select>
            </div>

            {deadlineType === 'END_OF_SEASON' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('assistantObjectiveForm.fields.endSeason')}
                </label>
                <input
                  type="text"
                  list="assistant-seasons-datalist"
                  value={deadlineSeasonYear}
                  onChange={(e) => setDeadlineSeasonYear(e.target.value)}
                  placeholder={t('ownerObjectives.modal.seasonExamplePlaceholder')}
                  className={APP_INPUT_CLS}
                />
              </div>
            )}

            {deadlineType === 'SEASON_RANGE' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    {t('assistantObjectiveForm.fields.fromSeason')}
                  </label>
                  <input
                    type="text"
                    list="assistant-seasons-datalist"
                    value={deadlineSeasonStart}
                    onChange={(e) => setDeadlineSeasonStart(e.target.value)}
                    placeholder={t('ownerObjectives.modal.seasonExamplePlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    {t('assistantObjectiveForm.fields.untilSeason')}
                  </label>
                  <input
                    type="text"
                    list="assistant-seasons-datalist"
                    value={deadlineSeasonEnd}
                    onChange={(e) => setDeadlineSeasonEnd(e.target.value)}
                    placeholder={t('ownerObjectives.modal.seasonEndPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>
              </>
            )}

            {deadlineType === 'SPECIFIC_DATE' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('ownerObjectives.modal.deadlineDate')}
                </label>
                <DatePicker
                  value={deadlineDate}
                  onChange={(iso) => setDeadlineDate(iso)}
                  clearable={false}
                  size="sm"
                  label={t('ownerObjectives.modal.deadlineDate')}
                />
              </div>
            )}

            <datalist id="assistant-seasons-datalist">
              {seasons.map((s) => (
                <option key={s.id} value={s.seasonYear} />
              ))}
            </datalist>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectiveForm.fields.notesLabel')}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('assistantObjectiveForm.fields.notesPlaceholder')}
                className={APP_INPUT_CLS}
              />
            </div>
          </div>
        </div>

        {/* 2. Target Pemain atau Kelompok */}
        <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
          <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
            {t('assistantObjectiveForm.sections.target')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTargetType('INDIVIDUAL')}
              className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                targetType === 'INDIVIDUAL'
                  ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                  : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              <User className="w-4 h-4" />
              <span>{t('assistantObjectiveForm.target.individual', { count: 1 })}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetType('GROUP');
                setApplyScope('PER_MEMBER');
              }}
              className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                targetType === 'GROUP'
                  ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                  : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{t('assistantObjectiveForm.target.group')}</span>
            </button>
          </div>

          {targetType === 'INDIVIDUAL' ? (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder={t('assistantObjectiveForm.target.playerSearchPlaceholder')}
                  className={`${APP_INPUT_CLS} pl-9`}
                />
              </div>
              <div className="max-h-48 overflow-y-auto border border-[var(--app-border)] rounded-xl divide-y divide-[var(--app-border)] bg-[var(--app-surface)]">
                {filteredIndividualPool.length === 0 ? (
                  <div className="p-3 text-center text-xs text-[var(--app-text-muted)]">
                    {t('assistantObjectiveForm.target.playerEmpty')}
                  </div>
                ) : (
                  filteredIndividualPool.map((p) => {
                    const activeTitle = activeIndividualOwnerMap.get(p.id);
                    const blocked =
                      Boolean(activeTitle) && settings.onePlayerOneActiveObjective;
                    const isSelected = selectedPlayerId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlayerId(p.id)}
                        className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer min-h-[44px] ${
                          isSelected
                            ? 'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)]'
                            : 'hover:bg-[var(--app-surface-2)] text-[var(--app-text)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] font-bold text-[var(--app-text-secondary)] shrink-0">
                            {p.position}
                          </span>
                          <span className="font-semibold truncate" title={p.name}>
                            {p.name}
                          </span>
                          <span className="text-[10px] text-[var(--app-text-muted)] shrink-0">
                            {p.category === 'U21'
                              ? t('assistantObjectiveForm.category.u21')
                              : t('assistantObjectiveForm.category.firstTeam')}
                          </span>
                          {p.previousClub && (
                            <span className="hidden sm:inline text-[10px] text-[var(--app-text-muted)] truncate">
                              {t('assistantObjectiveForm.target.previousClubPrefix', {
                                club: p.previousClub,
                              })}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {activeTitle && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border max-w-[120px] truncate ${
                                blocked
                                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                              }`}
                              title={activeTitle}
                            >
                              {t('assistantObjectiveForm.target.activePrefix', {
                                title: activeTitle,
                              })}
                            </span>
                          )}
                          {isSelected && (
                            <Check className="w-4 h-4 text-[var(--club-accent-text)]" />
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('assistantObjectiveForm.target.groupLabelLabel')}
                </label>
                <input
                  type="text"
                  value={groupLabel}
                  onChange={(e) => setGroupLabel(e.target.value)}
                  placeholder={t('assistantObjectiveForm.target.groupLabelPlaceholder')}
                  className={APP_INPUT_CLS}
                />
              </div>

              {/* Mode pilih anggota */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGroupMemberMode('MANUAL')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    groupMemberMode === 'MANUAL'
                      ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                      : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                  }`}
                >
                  {t('assistantObjectiveForm.target.manualSelect')}
                </button>
                <button
                  type="button"
                  onClick={() => setGroupMemberMode('CRITERIA')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer flex items-center gap-1.5 ${
                    groupMemberMode === 'CRITERIA'
                      ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                      : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{t('assistantObjectiveForm.target.criteriaMode')}</span>
                </button>
              </div>

              {groupMemberMode === 'CRITERIA' && (
                <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.nationality')}
                      </label>
                      <input
                        type="text"
                        value={critNationality}
                        onChange={(e) => setCritNationality(e.target.value)}
                        placeholder={t('assistantObjectiveForm.criteria.emptyForAll')}
                        className={APP_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.previousClub')}
                      </label>
                      <input
                        type="text"
                        value={critPreviousClub}
                        onChange={(e) => setCritPreviousClub(e.target.value)}
                        placeholder={t('assistantObjectiveForm.criteria.emptyForAll')}
                        className={APP_INPUT_CLS}
                      />
                    </div>
                  </div>

                  {/* Kategori */}
                  <div>
                    <span className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                      {t('assistantObjectiveForm.criteria.categories')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { val: 'FIRST_TEAM', label: 'assistantObjectiveForm.category.firstTeam' },
                          { val: 'U21', label: 'assistantObjectiveForm.category.u21' },
                        ] as { val: PlayerCategory; label: string }[]
                      ).map((cat) => (
                        <button
                          key={cat.val}
                          type="button"
                          onClick={() =>
                            toggleItemInList(critCategories, cat.val, setCritCategories)
                          }
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            critCategories.includes(cat.val)
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                          }`}
                        >
                          {t(cat.label)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Kelompok Posisi */}
                  <div>
                    <span className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                      {t('assistantObjectiveForm.criteria.positionGroups')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(ASSISTANT_POSITION_GROUP_MAP) as AssistantPositionGroupCode[]).map(
                        (pg) => (
                          <button
                            key={pg}
                            type="button"
                            onClick={() =>
                              toggleItemInList(critPosGroups, pg, setCritPosGroups)
                            }
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              critPosGroups.includes(pg)
                                ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--club-secondary)]'
                                : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                            }`}
                          >
                            {t(POSITION_GROUP_LABELS[pg])}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Posisi utama tertentu */}
                  <div>
                    <span className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                      {t('assistantObjectiveForm.criteria.specificPositions')}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {ALL_PLAYER_POSITIONS_ORDER.map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() =>
                            toggleItemInList(
                              critSpecificPositions,
                              pos,
                              setCritSpecificPositions
                            )
                          }
                          className={`px-2 py-0.5 rounded border text-[11px] font-bold cursor-pointer ${
                            critSpecificPositions.includes(pos)
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Status & Lulusan Akademi */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.statuses')}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(['HGC', 'HGN', 'EU', 'NON_EU'] as PlayerStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              toggleItemInList(critStatuses, st, setCritStatuses)
                            }
                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              critStatuses.includes(st)
                                ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                                : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                            }`}
                          >
                            {st === 'NON_EU' ? t('assistantObjectiveForm.criteria.nonEu') : st}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.graduate')}
                      </span>
                      <select
                        value={critGraduate}
                        onChange={(e) =>
                          setCritGraduate(
                            e.target.value as AssistantAcademyGraduateFilter
                          )
                        }
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        <option value="ANY">{t('common.all')}</option>
                        <option value="ONLY_GRADUATE">{t('assistantObjectiveForm.criteria.onlyGraduate')}</option>
                        <option value="NON_GRADUATE">{t('assistantObjectiveForm.criteria.nonGraduate')}</option>
                      </select>
                    </div>
                  </div>

                  {/* Rentang Usia & Musim Acuan Usia */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.minAge')}
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="10"
                        max="50"
                        value={critMinAge}
                        onChange={(e) => setCritMinAge(e.target.value)}
                        placeholder="-"
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.maxAge')}
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="10"
                        max="50"
                        value={critMaxAge}
                        onChange={(e) => setCritMaxAge(e.target.value)}
                        placeholder={t('assistantObjectiveForm.criteria.maxAgePlaceholder')}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                        {t('assistantObjectiveForm.criteria.ageSeason')}
                      </label>
                      <select
                        value={critAgeSeasonId}
                        onChange={(e) => setCritAgeSeasonId(e.target.value)}
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        {seasons.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.seasonYear}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {(critMinAge.trim() || critMaxAge.trim()) && (
                    <div className="text-[10px] text-[var(--app-text-muted)] tabular-nums">
                      {t('assistantObjectiveForm.criteria.ageReferenceNote', {
                        season: selectedAgeSeason.seasonYear,
                      })}{' '}
                      <span className="text-[var(--app-text)] font-semibold">
                        {formatBirthDateDisplay(
                          getEffectiveAgeReferenceDate(selectedAgeSeason)
                        )}
                      </span>
                    </div>
                  )}

                  {/* Pratinjau Kriteria & Tombol Hitung Ulang */}
                  <div className="pt-2 border-t border-[var(--app-border)] flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-[var(--app-text-secondary)] tabular-nums">
                      {t('assistantObjectiveForm.criteria.previewLabel')}{' '}
                      <strong className="text-[var(--club-accent-text)]">
                        {t('assistantObjectiveForm.criteria.previewCount', {
                          count: criteriaMatchedPlayers.length,
                        })}
                      </strong>
                    </span>
                    {editingObjective && (
                      <button
                        type="button"
                        onClick={handleRecalculateFromCriteria}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] text-[11px] font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t('assistantObjectiveForm.criteria.recalculate')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Daftar Anggota Terkunci + Tambah/Hapus Manual */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-xs font-semibold text-[var(--app-text-secondary)]">
                    {t('assistantObjectiveForm.target.groupMembersTitle', {
                      count: lockedMembers.length,
                    })}
                  </span>
                  <span className="text-[10px] text-[var(--app-text-muted)]">
                    {t('assistantObjectiveForm.target.groupMembersLockedNote')}
                  </span>
                </div>

                {lockedMembers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
                    {lockedMembers.map((m) => (
                      <span
                        key={m.playerId}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)]"
                      >
                        <span className="text-[10px] font-bold text-[var(--club-accent-text)]">
                          {m.playerPosition}
                        </span>
                        <span className="truncate max-w-[140px]">{m.playerName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setLockedMembers((prev) =>
                              prev.filter((x) => x.playerId !== m.playerId)
                            )
                          }
                          className="text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                          title={t('assistantObjectiveForm.target.removeFromGroup')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {overlappingGroupMembers.length > 0 && (
                  <AppAlert
                    tone="warning"
                    icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
                  >
                    {t('assistantObjectiveForm.target.overlapInfo', {
                      names: overlappingGroupMembers
                        .map((m) => m.playerName)
                        .join(', '),
                    })}
                  </AppAlert>
                )}

                {/* Quick manual add/remove list */}
                <details
                  open={groupMemberMode === 'MANUAL'}
                  className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]"
                >
                  <summary className="px-3 py-2 text-[11px] font-semibold text-[var(--app-text-secondary)] cursor-pointer select-none">
                    {groupMemberMode === 'MANUAL'
                      ? t('assistantObjectiveForm.target.selectMembersManual')
                      : t('assistantObjectiveForm.target.addEditMembersManual')}
                  </summary>
                  <div className="p-2.5 pt-0 space-y-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={manualMemberSearch}
                        onChange={(e) => setManualMemberSearch(e.target.value)}
                        placeholder={t('assistantObjectiveForm.target.manualSearchPlaceholder')}
                        className={`${APP_INPUT_CLS} pl-9`}
                      />
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-[var(--app-border)] border border-[var(--app-border)] rounded-lg">
                      {filteredManualGroupPool.map((p) => {
                        const checked = lockedMembers.some((m) => m.playerId === p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs hover:bg-[var(--app-surface-2)] cursor-pointer min-h-[40px]"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleManualMember(p)}
                                className="w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                              />
                              <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] font-bold text-[var(--app-text-secondary)] shrink-0">
                                {p.position}
                              </span>
                              <span className="text-[var(--app-text)] truncate">
                                {p.name}
                              </span>
                            </span>
                            <span className="text-[10px] text-[var(--app-text-muted)] shrink-0 truncate max-w-[110px]">
                              {p.nationality}
                              {p.previousClub ? ` • ${p.previousClub}` : ''}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </details>
              </div>
            </div>
          )}
        </div>

        {/* 3. Aturan Penghitungan */}
        <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
          <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
            {t('assistantObjectiveForm.sections.rules')}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRuleMode('ACCUMULATION')}
              className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition-colors ${
                ruleMode === 'ACCUMULATION'
                  ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                  : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              <div className="font-bold">{t('assistantObjectiveForm.rules.accumulationTitle')}</div>
              <div className="text-[11px] opacity-80 mt-0.5">
                {t('assistantObjectiveForm.rules.accumulationDesc')}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setRuleMode('QUALIFYING_MATCH')}
              className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition-colors ${
                ruleMode === 'QUALIFYING_MATCH'
                  ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                  : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              <div className="font-bold">
                {t('assistantObjectiveForm.rules.qualifyingTitle', { points: 1 })}
              </div>
              <div className="text-[11px] opacity-80 mt-0.5">
                {t('assistantObjectiveForm.rules.qualifyingDesc', { points: 1 })}
              </div>
            </button>
          </div>

          {ruleMode === 'ACCUMULATION' ? (
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectiveForm.rules.accumulationMetric')}
              </label>
              <select
                value={accumulationMetricId}
                onChange={(e) => setAccumulationMetricId(e.target.value)}
                className={`w-full ${APP_SELECT_CLS}`}
              >
                {metricCatalog.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (
                    {m.valueType === 'DECIMAL'
                      ? t('assistantObjectiveForm.rules.typeDecimal')
                      : m.valueType === 'BOOLEAN'
                      ? t('assistantObjectiveForm.rules.typeBoolean')
                      : t('assistantObjectiveForm.rules.typeNumber')}
                    )
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] text-[var(--app-text-muted)]">
                {t('assistantObjectiveForm.rules.groupsHint')
                  .split('**')
                  .map((part, idx) =>
                    idx % 2 === 1 ? (
                      <strong key={idx} className="text-[var(--app-text)]">
                        {part}
                      </strong>
                    ) : (
                      <React.Fragment key={idx}>{part}</React.Fragment>
                    )
                  )}
              </div>

              {conditionGroups.map((grp, gIdx) => (
                <div
                  key={grp.id}
                  className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-[var(--app-text-secondary)]">
                        {t('assistantObjectiveForm.rules.groupBlock', {
                          index: gIdx + 1,
                        })}
                      </span>
                      <select
                        value={grp.logic}
                        onChange={(e) =>
                          handleGroupLogicChange(
                            grp.id,
                            e.target.value === 'OR' ? 'OR' : 'AND'
                          )
                        }
                        className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--club-accent-text)] focus:outline-none"
                      >
                        <option value="AND">{t('assistantObjectiveForm.rules.logicAndOption')}</option>
                        <option value="OR">{t('assistantObjectiveForm.rules.logicOrOption')}</option>
                      </select>
                    </div>
                    {conditionGroups.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveConditionGroup(grp.id)}
                        className="text-[var(--app-text-muted)] hover:text-rose-500 p-1.5 cursor-pointer"
                        title={t('assistantObjectiveForm.rules.deleteBlock')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {grp.conditions.map((cond) => {
                      const mDef = metricCatalog.find((m) => m.id === cond.metricId);
                      const isBool = mDef?.valueType === 'BOOLEAN';
                      return (
                        <div
                          key={cond.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 sm:p-0 rounded-xl bg-[var(--app-surface-2)] sm:bg-transparent border sm:border-0 border-[var(--app-border)]"
                        >
                          <select
                            value={cond.metricId}
                            onChange={(e) =>
                              handleUpdateCondition(grp.id, cond.id, {
                                metricId: e.target.value,
                              })
                            }
                            className={`sm:col-span-5 ${APP_SELECT_CLS}`}
                          >
                            {metricCatalog.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>

                          {isBool ? (
                            <>
                              <div className="sm:col-span-2 text-left sm:text-center text-xs text-[var(--app-text-muted)] font-semibold">
                                =
                              </div>
                              <select
                                value={cond.value ? 'true' : 'false'}
                                onChange={(e) =>
                                  handleUpdateCondition(grp.id, cond.id, {
                                    operator: 'EQ',
                                    value: e.target.value === 'true',
                                  })
                                }
                                className={`sm:col-span-4 ${APP_SELECT_CLS}`}
                              >
                                <option value="true">{t('common.yes')}</option>
                                <option value="false">{t('common.no')}</option>
                              </select>
                            </>
                          ) : (
                            <div className="sm:col-span-6 grid grid-cols-2 gap-2">
                              <select
                                value={cond.operator}
                                onChange={(e) =>
                                  handleUpdateCondition(grp.id, cond.id, {
                                    operator: e.target.value as AssistantRuleOperator,
                                  })
                                }
                                className={APP_SELECT_CLS}
                              >
                                {(Object.keys(OPERATOR_LABELS) as AssistantRuleOperator[]).map(
                                  (op) => (
                                    <option key={op} value={op}>
                                      {t(OPERATOR_LABELS[op])}
                                    </option>
                                  )
                                )}
                              </select>
                              <input
                                type="number"
                                inputMode={mDef?.valueType === 'DECIMAL' ? 'decimal' : 'numeric'}
                                step={mDef?.valueType === 'DECIMAL' ? '0.1' : '1'}
                                value={String(cond.value)}
                                onChange={(e) =>
                                  handleUpdateCondition(grp.id, cond.id, {
                                    value: Number(e.target.value),
                                  })
                                }
                                className={`${APP_INPUT_CLS} tabular-nums`}
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRemoveCondition(grp.id, cond.id)}
                            disabled={grp.conditions.length <= 1}
                            className="sm:col-span-1 flex items-center justify-end sm:justify-center text-[var(--app-text-muted)] hover:text-rose-500 disabled:opacity-30 cursor-pointer py-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddCondition(grp.id)}
                    className="text-[11px] font-semibold text-[var(--club-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{t('assistantObjectiveForm.rules.addCondition')}</span>
                  </button>
                </div>
              ))}

              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddConditionGroup}
              >
                <Plus className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>{t('assistantObjectiveForm.rules.addGroup')}</span>
              </AppButton>

              {targetType === 'GROUP' && (
                <div className="pt-2 border-t border-[var(--app-border)]">
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    {t('assistantObjectiveForm.rules.minQualifyingLabel', {
                      points: 1,
                    })}
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={minQualifyingMembersInput}
                    onChange={(e) => setMinQualifyingMembersInput(e.target.value)}
                    placeholder={t('assistantObjectiveForm.rules.minQualifyingPlaceholder', {
                      points: 1,
                    })}
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 4. Target Bertingkat, Hadiah & Hukuman */}
        <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
              {t('assistantObjectiveForm.sections.tiers')}
            </h3>
            <select
              value={tierRewardMode}
              onChange={(e) =>
                setTierRewardMode(e.target.value as AssistantRewardTierMode)
              }
              className={APP_SELECT_CLS}
            >
              <option value="HIGHEST_ONLY">{t('assistantObjectiveForm.tiers.highestOnly')}</option>
              <option value="STACKING">{t('assistantObjectiveForm.tiers.stacking')}</option>
            </select>
          </div>

          <div className="space-y-2">
            {tiers.map((tier, idx) => (
              <div
                key={tier.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[var(--app-surface)] p-2.5 rounded-xl border border-[var(--app-border)]"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-[var(--app-text-muted)] mb-0.5">
                    {t('assistantObjectiveForm.tiers.targetLabel', {
                      index: idx + 1,
                    })}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0.1"
                    value={tier.targetValue}
                    onChange={(e) =>
                      setTiers((prev) =>
                        prev.map((t) =>
                          t.id === tier.id
                            ? { ...t, targetValue: Number(e.target.value) || 0 }
                            : t
                        )
                      )
                    }
                    className={`${APP_INPUT_CLS} font-bold tabular-nums`}
                  />
                </div>
                <div className="sm:col-span-8">
                  <label className="block text-[10px] text-[var(--app-text-muted)] mb-0.5">
                    {t('assistantObjectiveForm.tiers.rewardLabel')}
                  </label>
                  <input
                    type="text"
                    value={tier.rewardText}
                    onChange={(e) =>
                      setTiers((prev) =>
                        prev.map((t) =>
                          t.id === tier.id ? { ...t, rewardText: e.target.value } : t
                        )
                      )
                    }
                    placeholder={t('assistantObjectiveForm.tiers.rewardPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end sm:justify-center sm:pt-4">
                  <button
                    type="button"
                    disabled={tiers.length <= 1}
                    onClick={() =>
                      setTiers((prev) => prev.filter((t) => t.id !== tier.id))
                    }
                    className="p-1.5 text-[var(--app-text-muted)] hover:text-rose-500 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddTier}
              className="text-xs font-semibold text-[var(--club-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('assistantObjectiveForm.tiers.addTier')}</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('assistantObjectiveForm.tiers.penaltyLabel')}
            </label>
            <input
              type="text"
              value={penaltyText}
              onChange={(e) => setPenaltyText(e.target.value)}
              placeholder={t('assistantObjectiveForm.tiers.penaltyPlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          {targetType === 'GROUP' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--app-border)]">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('assistantObjectiveForm.tiers.applyScopeLabel')}
                </label>
                <select
                  value={applyScope}
                  onChange={(e) =>
                    setApplyScope(e.target.value as AssistantApplyScope)
                  }
                  className={`w-full ${APP_SELECT_CLS}`}
                >
                  <option value="PER_MEMBER">{t('assistantObjectiveForm.tiers.perMember')}</option>
                  <option value="GROUP_WHOLE">{t('assistantObjectiveForm.tiers.groupWhole', {
                      count: 1,
                    })}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('assistantObjectiveForm.tiers.minContributionLabel')}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={minMemberContribInput}
                  onChange={(e) => setMinMemberContribInput(e.target.value)}
                  placeholder={t('assistantObjectiveForm.tiers.minContributionPlaceholder')}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
                <span className="text-[10px] text-[var(--app-text-muted)] block mt-0.5">
                  {t('assistantObjectiveForm.tiers.minContributionNote')}
                </span>
              </div>
            </div>
          )}
        </div>
      </form>
    </ResponsiveModal>
  );
};
