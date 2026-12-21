import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  AssistantMetricItem,
  AssistantMetricValueType,
  AssistantMatchPlayerRow,
  AssistantMatchRecord,
  AssistantObjective,
  AssistantObjectivesData,
  AssistantObjectivesSettings,
  AssistantObjectiveStatusHistoryEntry,
  AssistantRandomSponsorSource,
  AssistantRandomTemplate,
  AssistantRewardTierMode,
  AssistantRuleConditionGroup,
  AssistantRuleMode,
  AssistantRuleOperator,
  AssistantSponsorWordBank,
  CareerSave,
  DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS,
  DEFAULT_ASSISTANT_SPONSOR_WORD_BANK,
  OwnerObjectiveStatus,
  Player,
  Season,
} from '../types';
import {
  getAssistantObjectives,
  saveAssistantObjectives,
  getTrainingCenter,
  getEventInbox,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  appendAutoCloseEventsToInbox,
  autoCloseEligibleAssistantObjectives,
} from '../utils/eventEngine';
import { getEffectiveAgeReferenceDate } from '../utils/age';
import { formatShortIdDate } from '../utils/medicalCenter';
import {
  AssistantObjectiveProgressResult,
  OPERATOR_LABELS,
  RandomObjectiveDraftResult,
  buildPenaltyApplicationsForClosing,
  buildRewardClaimsForClosing,
  calculateAssistantObjectiveProgress,
  formatAssistantObjectiveDeadline,
  formatMetricNumber,
  formatObjectiveRuleSummary,
  generateRandomAssistantObjectiveDraft,
  getAllUsedSponsorNames,
  getObjectiveDeadlineEndIso,
  isAssistantObjectiveOverdue,
  pickRandomSponsorForObjective,
} from '../utils/assistantObjectives';
import {
  AssistantObjectiveDraftPayload,
  AssistantObjectiveFormModal,
} from './AssistantObjectiveFormModal';
import { AssistantMatchModal } from './AssistantMatchModal';
import { DatePicker } from './DatePicker';
import { useT } from '../context/LanguageContext';
import { ConfirmModal } from './ConfirmModal';
import {
  ClipboardList,
  Plus,
  Dices,
  Calendar,
  Settings,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Ban,
  AlertTriangle,
  AlertCircle,
  Copy,
  Check,
  History,
  Gift,
  ShieldAlert,
  RotateCcw,
  X,
  Users,
  User,
  Sparkles,
  Trophy,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AnimatedProgressBar,
  AppAlert,
  AppButton,
  AppEmptyState,
  ColumnDef,
  ColumnVisibilityControl,
  LoadMoreControls,
  PageHeroBand,
  PlayerAvatar,
  ResponsiveActionMenu,
  ResponsiveFilterControls,
  ResponsiveModal,
  ScrollableTableContainer,
  StaggerItem,
  StatusBadge,
  TableDensityControl,
  WorkspaceSkeleton,
  useColumnVisibility,
  useDebouncedValue,
  useTableDensity,
} from './ui/DesignSystem';

const getAssistantMatchColumns = (
  t: (key: string, params?: Record<string, string | number>) => string
): ColumnDef[] => [
  { id: 'matchDate', label: t('assistantObjectivesView.columns.matchDateOpponent'), locked: true },
  { id: 'seasonYear', label: t('ownerObjectives.columns.season'), defaultVisible: true },
  { id: 'playersCount', label: t('assistantObjectivesView.columns.playersPlaying'), defaultVisible: true },
  { id: 'actions', label: t('assistantObjectivesView.columns.actions'), locked: true },
];

const getAssistantStatusColumns = (
  t: (key: string, params?: Record<string, string | number>) => string
): ColumnDef[] => [
  { id: 'objective', label: t('ownerObjectives.columns.objective'), locked: true },
  { id: 'transition', label: t('assistantObjectivesView.columns.statusChange'), defaultVisible: true },
  { id: 'gameDate', label: t('ownerObjectives.columns.gameDate'), defaultVisible: true },
  { id: 'seasonYear', label: t('ownerObjectives.columns.season'), defaultVisible: true },
];

interface AssistantObjectivesViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  players: Player[];
  externalGameDate?: string;
  dateSyncVersion?: number;
  onEventInboxUpdated?: (unreadCount: number) => void;
}

type StatusFilter = 'ACTIVE' | 'FINISHED' | 'ALL';
type SortOption = 'DATE_DESC' | 'DATE_ASC' | 'DEADLINE_ASC' | 'DEADLINE_DESC';

const makeId = (prefix: string) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

export const AssistantObjectivesView: React.FC<AssistantObjectivesViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  players,
  externalGameDate,
  dateSyncVersion,
  onEventInboxUpdated,
}) => {
  const t = useT();
  const assistantMatchColumns = useMemo(
    () => getAssistantMatchColumns(t),
    [t]
  );
  const assistantStatusColumns = useMemo(
    () => getAssistantStatusColumns(t),
    [t]
  );
  const objectiveStatusLabelMap: Record<OwnerObjectiveStatus, string> = useMemo(
    () => ({
      ACTIVE: t('ownerObjectives.status.active'),
      SUCCEEDED: t('ownerObjectives.status.succeeded'),
      FAILED: t('ownerObjectives.status.failed'),
      CANCELLED: t('ownerObjectives.status.cancelled'),
    }),
    [t]
  );
  const objectiveStatusLabel = (status: OwnerObjectiveStatus) =>
    objectiveStatusLabelMap[status];

  const fallbackGameDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  const [data, setData] = useState<AssistantObjectivesData | null>(null);
  const [currentGameDate, setCurrentGameDate] = useState<string>(fallbackGameDate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [limitRejectedMsg, setLimitRejectedMsg] = useState<string | null>(null);

  // Filter & Sort
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [sortOption, setSortOption] = useState<SortOption>('DATE_DESC');
  const [objectiveSearch, setObjectiveSearch] = useState('');
  const debouncedObjectiveSearch = useDebouncedValue(objectiveSearch, 220);
  const [visibleObjectivesCount, setVisibleObjectivesCount] = useState(20);
  const [visibleMatchesCount, setVisibleMatchesCount] = useState(20);
  const [visibleStatusHistoryCount, setVisibleStatusHistoryCount] = useState(20);

  const {
    isVisible: isMatchColVisible,
    toggleColumn: toggleMatchCol,
    resetColumns: resetMatchCols,
    hiddenCount: hiddenMatchColsCount,
  } = useColumnVisibility('assistant_match_history', assistantMatchColumns);

  const {
    isVisible: isStatusColVisible,
    toggleColumn: toggleStatusCol,
    resetColumns: resetStatusCols,
    hiddenCount: hiddenStatusColsCount,
  } = useColumnVisibility('assistant_status_history', assistantStatusColumns);

  const {
    density: assistantDensity,
    setDensity: setAssistantDensity,
    isCompact: isAssistantCompact,
  } = useTableDensity('assistant_tables');

  // Expanded group breakdowns
  const [expandedBreakdownIds, setExpandedBreakdownIds] = useState<Record<string, boolean>>({});

  // Objective Add/Edit modal
  const [isObjectiveModalOpen, setIsObjectiveModalOpen] = useState(false);
  const [editingObjective, setEditingObjective] = useState<AssistantObjective | null>(null);
  const [prefillDraft, setPrefillDraft] =
    useState<AssistantObjectiveDraftPayload | null>(null);

  // Match Record/Edit modal
  const [isMatchModalOpen, setIsMatchModalOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<AssistantMatchRecord | null>(null);

  // Close Objective Modal
  const [closeModalObj, setCloseModalObj] = useState<AssistantObjective | null>(null);
  const [closeStatusChoice, setCloseStatusChoice] =
    useState<OwnerObjectiveStatus>('SUCCEEDED');
  const [closeGameDate, setCloseGameDate] = useState(fallbackGameDate);
  const [closeSaving, setCloseSaving] = useState(false);

  // Random Objective Modal
  const [randomDraft, setRandomDraft] = useState<RandomObjectiveDraftResult | null>(
    null
  );
  const [isRandomModalOpen, setIsRandomModalOpen] = useState(false);
  const [randomError, setRandomError] = useState<string | null>(null);
  const [showRandomSponsorSuggestions, setShowRandomSponsorSuggestions] = useState(false);

  // Claims & Penalties UI
  const [showCompletedClaims, setShowCompletedClaims] = useState(false);
  const [copiedRewards, setCopiedRewards] = useState(false);
  const [copiedPenalties, setCopiedPenalties] = useState(false);

  // Settings Panel
  const [showSettings, setShowSettings] = useState(false);
  const [settingsMaxActiveInput, setSettingsMaxActiveInput] = useState('4');
  const [settingsOnePlayerRule, setSettingsOnePlayerRule] = useState(true);
  const [settingsTierMode, setSettingsTierMode] =
    useState<AssistantRewardTierMode>('HIGHEST_ONLY');
  const [settingsMetricsDraft, setSettingsMetricsDraft] = useState<
    AssistantMetricItem[]
  >([]);
  const [newMetricName, setNewMetricName] = useState('');
  const [newMetricType, setNewMetricType] =
    useState<AssistantMetricValueType>('INTEGER');
  const [settingsSponsorsDraft, setSettingsSponsorsDraft] = useState<string[]>([]);
  const [newSponsorInput, setNewSponsorInput] = useState('');
  const [settingsRandomSponsorSource, setSettingsRandomSponsorSource] =
    useState<AssistantRandomSponsorSource>('GENERATOR');
  const [settingsWordBankDraft, setSettingsWordBankDraft] =
    useState<AssistantSponsorWordBank>(() =>
      JSON.parse(JSON.stringify(DEFAULT_ASSISTANT_SPONSOR_WORD_BANK))
    );
  const [newPrefixInput, setNewPrefixInput] = useState('');
  const [editingPrefix, setEditingPrefix] = useState<{ idx: number; val: string } | null>(null);
  const [newSectorNameInput, setNewSectorNameInput] = useState('');
  const [newSectorWordsInput, setNewSectorWordsInput] = useState('');
  const [newCoreWordBySector, setNewCoreWordBySector] = useState<Record<string, string>>({});
  const [editingCoreWord, setEditingCoreWord] = useState<{
    sectorId: string;
    idx: number;
    val: string;
  } | null>(null);
  const [newPatternInput, setNewPatternInput] = useState('');
  const [editingPattern, setEditingPattern] = useState<{ idx: number; val: string } | null>(null);
  const [settingsTemplatesDraft, setSettingsTemplatesDraft] = useState<
    AssistantRandomTemplate[]
  >([]);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplTargetType, setTplTargetType] = useState<'INDIVIDUAL' | 'GROUP'>(
    'INDIVIDUAL'
  );
  const [tplGroupKind, setTplGroupKind] = useState<
    'NONE' | 'SAME_NATIONALITY' | 'SAME_PREVIOUS_CLUB'
  >('NONE');
  const [tplMinMembers, setTplMinMembers] = useState('3');
  const [tplRuleMode, setTplRuleMode] =
    useState<AssistantRuleMode>('ACCUMULATION');
  const [tplAccMetricId, setTplAccMetricId] = useState('metric_goals');
  const [tplCondGroups, setTplCondGroups] = useState<AssistantRuleConditionGroup[]>([]);
  const [tplMinQualPerMatch, setTplMinQualPerMatch] = useState('');
  const [tplTiers, setTplTiers] = useState<
    { id: string; targetValue: number; rewardText: string }[]
  >([]);
  const [tplPenaltyText, setTplPenaltyText] = useState('');
  const [tplNotes, setTplNotes] = useState('');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Confirm Dialog
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type:
      | 'DELETE_OBJECTIVE'
      | 'CANCEL_OBJECTIVE'
      | 'REMOVE_GROUP_MEMBER'
      | 'DELETE_MATCH'
      | 'UNDO_STATUS';
    targetId?: string;
    memberId?: string;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    type: 'DELETE_OBJECTIVE',
    title: '',
    message: '',
    confirmLabel: t('common.confirm'),
  });

  const syncSettingsDrafts = useCallback((s: AssistantObjectivesSettings) => {
    setSettingsMaxActiveInput(String(s.maxActiveObjectives));
    setSettingsOnePlayerRule(Boolean(s.onePlayerOneActiveObjective));
    setSettingsTierMode(s.tierRewardMode);
    setSettingsMetricsDraft(JSON.parse(JSON.stringify(s.metricCatalog)));
    setSettingsSponsorsDraft([...s.sponsors]);
    setSettingsRandomSponsorSource(s.randomSponsorSource || 'GENERATOR');
    setSettingsWordBankDraft(
      JSON.parse(
        JSON.stringify(s.sponsorWordBank || DEFAULT_ASSISTANT_SPONSOR_WORD_BANK)
      )
    );
    setEditingPrefix(null);
    setEditingCoreWord(null);
    setEditingPattern(null);
    setSettingsTemplatesDraft(JSON.parse(JSON.stringify(s.randomTemplates)));
    setSettingsError(null);
  }, []);

  const [allowCancelAutoObjectives, setAllowCancelAutoObjectives] = useState(false);
  const [allowManualObjectiveDetermination, setAllowManualObjectiveDetermination] =
    useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assistantDoc, trainingDoc, inboxDoc] = await Promise.all([
        getAssistantObjectives(currentSave.id),
        getTrainingCenter(currentSave.id),
        getEventInbox(currentSave.id),
      ]);

      setAllowCancelAutoObjectives(
        Boolean(inboxDoc?.settings?.allowCancelAutoObjectives)
      );
      setAllowManualObjectiveDetermination(
        Boolean(inboxDoc?.settings?.allowManualObjectiveDetermination)
      );

      const tcDate = (trainingDoc?.settings?.currentGameDate || '').trim();
      const effectiveDate = tcDate || fallbackGameDate;
      setCurrentGameDate(effectiveDate);

      if (assistantDoc) {
        const autoRes = autoCloseEligibleAssistantObjectives({
          assistantData: assistantDoc,
          currentSeason,
          seasons,
          currentGameDate: effectiveDate,
        });
        if (autoRes.changed) {
          const savedClosed = await saveAssistantObjectives(
            currentSave.id,
            currentSave.userId,
            autoRes.assistantData
          );
          const inboxRes = await appendAutoCloseEventsToInbox(
            currentSave.id,
            currentSave.userId,
            autoRes.closedEvents
          );
          setData(savedClosed);
          syncSettingsDrafts(savedClosed.settings);
          onEventInboxUpdated?.(inboxRes.unreadCount);
          setSuccessMsg(
            t('assistantObjectivesView.toast.autoClosedSystem', {
              count: autoRes.closedEvents.length,
            })
          );
        } else {
          setData(assistantDoc);
          syncSettingsDrafts(assistantDoc.settings);
        }
      } else {
        const created = await saveAssistantObjectives(
          currentSave.id,
          currentSave.userId,
          {
            settings: DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS,
            objectives: [],
            matches: [],
            statusHistory: [],
          }
        );
        setData(created);
        syncSettingsDrafts(created.settings);
      }
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setLoading(false);
    }
  }, [
    currentSave.id,
    currentSave.userId,
    fallbackGameDate,
    syncSettingsDrafts,
    t,
    currentSeason,
    seasons,
    onEventInboxUpdated,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (externalGameDate && /^\d{4}-\d{2}-\d{2}$/.test(externalGameDate.trim())) {
      setCurrentGameDate(externalGameDate.trim());
    }
    if (!dateSyncVersion) return;
    let mounted = true;
    getAssistantObjectives(currentSave.id)
      .then((fresh) => {
        if (!mounted || !fresh) return;
        setData(fresh);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [externalGameDate, dateSyncVersion, currentSave.id]);

  const persistUpdate = async (
    nextPartial: Partial<AssistantObjectivesData>,
    feedback?: string,
    options?: { runAutoClose?: boolean; effectiveDate?: string }
  ) => {
    if (!data) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const merged: AssistantObjectivesData = {
        ...data,
        ...nextPartial,
      };
      let payloadToSave = merged;
      let closedCount = 0;

      if (options?.runAutoClose) {
        const autoRes = autoCloseEligibleAssistantObjectives({
          assistantData: merged,
          currentSeason,
          seasons,
          currentGameDate: options.effectiveDate || currentGameDate,
        });
        if (autoRes.changed) {
          payloadToSave = autoRes.assistantData;
          closedCount = autoRes.closedEvents.length;
          const updated = await saveAssistantObjectives(
            currentSave.id,
            currentSave.userId,
            payloadToSave
          );
          const inboxRes = await appendAutoCloseEventsToInbox(
            currentSave.id,
            currentSave.userId,
            autoRes.closedEvents
          );
          setData(updated);
          onEventInboxUpdated?.(inboxRes.unreadCount);
          const autoNote = t('assistantObjectivesView.toast.autoClosedShort', {
            count: closedCount,
          });
          setSuccessMsg(feedback ? `${feedback} ${autoNote}` : autoNote);
          return;
        }
      }

      const updated = await saveAssistantObjectives(
        currentSave.id,
        currentSave.userId,
        payloadToSave
      );
      setData(updated);
      if (feedback) {
        setSuccessMsg(feedback);
      }
    } catch (err) {
      const msg = formatFirestoreError(err);
      setError(msg);
      throw new Error(msg);
    } finally {
      setSaving(false);
    }
  };

  const settings = data?.settings || DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS;
  const objectives = data?.objectives || [];
  const matches = data?.matches || [];
  const statusHistory = data?.statusHistory || [];

  const activeObjectivesCount = useMemo(
    () => objectives.filter((o) => o.status === 'ACTIVE').length,
    [objectives]
  );

  // Precalculate progress map per objective
  const progressMap = useMemo(() => {
    const map = new Map<string, AssistantObjectiveProgressResult>();
    for (const obj of objectives) {
      map.set(
        obj.id,
        calculateAssistantObjectiveProgress(obj, matches, settings.metricCatalog)
      );
    }
    return map;
  }, [objectives, matches, settings.metricCatalog]);

  const filteredAndSortedObjectives = useMemo(() => {
    const q = debouncedObjectiveSearch.trim().toLowerCase();
    const list = objectives.filter((o) => {
      if (statusFilter === 'ACTIVE' && o.status !== 'ACTIVE') return false;
      if (statusFilter === 'FINISHED' && o.status === 'ACTIVE') return false;
      if (q) {
        const hay = `${o.title} ${o.sponsorName || ''} ${o.playerName || ''} ${o.groupLabel || ''} ${o.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOption === 'DATE_ASC') {
        return (a.startDate || '').localeCompare(b.startDate || '');
      }
      if (sortOption === 'DEADLINE_ASC' || sortOption === 'DEADLINE_DESC') {
        const da = getObjectiveDeadlineEndIso(a) || '9999-12-31';
        const dbDate = getObjectiveDeadlineEndIso(b) || '9999-12-31';
        return sortOption === 'DEADLINE_ASC'
          ? da.localeCompare(dbDate)
          : dbDate.localeCompare(da);
      }
      return (
        (b.startDate || '').localeCompare(a.startDate || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    });
  }, [objectives, statusFilter, sortOption, debouncedObjectiveSearch]);

  // Claims & Penalties aggregated from closed objectives
  const rewardClaimEntries = useMemo(() => {
    const rows: {
      objectiveId: string;
      objectiveTitle: string;
      sponsorName: string;
      applyScope: AssistantObjective['applyScope'];
      targetType: AssistantObjective['targetType'];
      claim: AssistantObjective['rewardClaims'][number];
    }[] = [];
    for (const obj of objectives) {
      if (obj.status !== 'SUCCEEDED') continue;
      for (const rc of obj.rewardClaims || []) {
        rows.push({
          objectiveId: obj.id,
          objectiveTitle: obj.title,
          sponsorName: obj.sponsorName,
          applyScope: obj.applyScope,
          targetType: obj.targetType,
          claim: rc,
        });
      }
    }
    return rows;
  }, [objectives]);

  const penaltyApplicationEntries = useMemo(() => {
    const rows: {
      objectiveId: string;
      objectiveTitle: string;
      sponsorName: string;
      applyScope: AssistantObjective['applyScope'];
      targetType: AssistantObjective['targetType'];
      penalty: AssistantObjective['penaltyApplications'][number];
    }[] = [];
    for (const obj of objectives) {
      if (obj.status !== 'FAILED') continue;
      for (const pa of obj.penaltyApplications || []) {
        rows.push({
          objectiveId: obj.id,
          objectiveTitle: obj.title,
          sponsorName: obj.sponsorName,
          applyScope: obj.applyScope,
          targetType: obj.targetType,
          penalty: pa,
        });
      }
    }
    return rows;
  }, [objectives]);

  const pendingRewards = rewardClaimEntries.filter((r) => !r.claim.isClaimed);
  const completedRewards = rewardClaimEntries.filter((r) => r.claim.isClaimed);
  const pendingPenalties = penaltyApplicationEntries.filter(
    (p) => !p.penalty.isApplied
  );
  const completedPenalties = penaltyApplicationEntries.filter(
    (p) => p.penalty.isApplied
  );

  // Handlers
  const checkActiveLimitBeforeAdding = (): boolean => {
    setLimitRejectedMsg(null);
    if (activeObjectivesCount >= settings.maxActiveObjectives) {
      setLimitRejectedMsg(
        t('assistantObjectivesView.limitRejected', {
          max: settings.maxActiveObjectives,
        })
      );
      return false;
    }
    return true;
  };

  const handleOpenNewObjective = () => {
    if (!checkActiveLimitBeforeAdding()) return;
    setEditingObjective(null);
    setPrefillDraft(null);
    setIsObjectiveModalOpen(true);
  };

  const handleOpenRandomObjective = () => {
    if (!checkActiveLimitBeforeAdding()) return;
    setRandomError(null);
    setShowRandomSponsorSuggestions(false);
    const res = generateRandomAssistantObjectiveDraft({
      settings,
      existingObjectives: objectives,
      players,
      currentSeason,
      seasons,
      t,
    });
    if (res.error || !res.draft) {
      setError(res.error || t('assistantObjectivesView.errors.randomFailed'));
      return;
    }
    setRandomDraft(res.draft);
    setIsRandomModalOpen(true);
  };

  const handleRerollRandom = () => {
    setRandomError(null);
    setShowRandomSponsorSuggestions(false);
    const res = generateRandomAssistantObjectiveDraft({
      settings,
      existingObjectives: objectives,
      players,
      currentSeason,
      seasons,
      previousSponsorName: randomDraft?.sponsorName || '',
      t,
    });
    if (res.error || !res.draft) {
      setRandomError(res.error || t('assistantObjectivesView.errors.rerollFailed'));
      return;
    }
    setRandomDraft(res.draft);
  };

  const handleRerollSponsorOnly = () => {
    if (!randomDraft) return;
    setRandomError(null);
    setShowRandomSponsorSuggestions(false);
    const nextSponsor = pickRandomSponsorForObjective({
      settings,
      existingObjectives: objectives,
      previousSponsorName: randomDraft.sponsorName,
    });
    setRandomDraft({
      ...randomDraft,
      sponsorName: nextSponsor,
    });
  };

  const buildPayloadFromRandomDraft = (
    draft: RandomObjectiveDraftResult
  ): AssistantObjectiveDraftPayload => ({
    title: draft.title,
    sponsorName: draft.sponsorName,
    source: 'RANDOM',
    templateId: draft.template.id,
    startDate: currentGameDate,
    deadlineType: 'END_OF_SEASON',
    deadlineSeasonYear: currentSeason.seasonYear,
    deadlineSeasonStart: currentSeason.seasonYear,
    deadlineSeasonEnd: '',
    deadlineDate: currentGameDate,
    notes: draft.template.notes,
    targetType: draft.targetType,
    playerId: draft.player ? draft.player.id : null,
    playerName: draft.player ? draft.player.name : '',
    playerPosition: draft.player ? draft.player.position : '',
    groupLabel: draft.groupLabel,
    groupMemberMode: draft.groupCriteria ? 'CRITERIA' : 'MANUAL',
    groupCriteria: draft.groupCriteria,
    groupMembers: draft.groupMembers,
    ruleMode: draft.template.ruleMode,
    accumulationMetricId: draft.template.accumulationMetricId,
    accumulationMetricName: draft.template.accumulationMetricName,
    conditionGroups: draft.template.conditionGroups,
    minQualifyingMembersPerMatch: draft.template.minQualifyingMembersPerMatch,
    tiers: JSON.parse(JSON.stringify(draft.template.tiers)),
    tierRewardMode: settings.tierRewardMode,
    penaltyText: draft.template.penaltyText,
    applyScope: 'PER_MEMBER',
    minMemberContributionForReward: null,
  });

  const handleAcceptRandomDraft = async () => {
    if (!randomDraft) return;
    if (!checkActiveLimitBeforeAdding()) {
      setIsRandomModalOpen(false);
      return;
    }
    const payload = buildPayloadFromRandomDraft(randomDraft);
    await handleSaveObjective(payload);
    setIsRandomModalOpen(false);
    setRandomDraft(null);
  };

  const handleEditRandomDraft = () => {
    if (!randomDraft) return;
    const payload = buildPayloadFromRandomDraft(randomDraft);
    setIsRandomModalOpen(false);
    setEditingObjective(null);
    setPrefillDraft(payload);
    setIsObjectiveModalOpen(true);
  };

  const handleSaveObjective = async (payload: AssistantObjectiveDraftPayload) => {
    const now = new Date().toISOString();
    if (payload.id) {
      const nextObjectives = objectives.map((o) =>
        o.id === payload.id
          ? {
              ...o,
              ...payload,
              id: o.id,
              updatedAt: now,
            }
          : o
      );
      await persistUpdate(
        { objectives: nextObjectives },
        t('assistantObjectivesView.toast.objectiveUpdated', { title: payload.title }),
        { runAutoClose: true }
      );
    } else {
      if (activeObjectivesCount >= settings.maxActiveObjectives) {
        throw new Error(
          t('assistantObjectivesView.limitReachedShort', {
            max: settings.maxActiveObjectives,
          })
        );
      }
      const newObj: AssistantObjective = {
        id: makeId('aobj'),
        ...payload,
        status: 'ACTIVE',
        completedAt: null,
        completedGameDate: '',
        completedSeasonYear: '',
        rewardClaims: [],
        penaltyApplications: [],
        createdAt: now,
        updatedAt: now,
      };
      await persistUpdate(
        { objectives: [newObj, ...objectives] },
        t('assistantObjectivesView.toast.objectiveAdded', { title: payload.title }),
        { runAutoClose: true }
      );
    }
  };

  const handleSaveSponsorToList = async (sponsorNameToSave: string) => {
    const clean = sponsorNameToSave.trim();
    if (!clean) return;
    const currentList = settings.sponsors || [];
    if (currentList.some((s) => s.trim().toLowerCase() === clean.toLowerCase())) {
      return;
    }
    const nextSponsors = [...currentList, clean];
    setSettingsSponsorsDraft(nextSponsors);
    await persistUpdate({
      settings: {
        ...settings,
        sponsors: nextSponsors,
      },
    });
  };

  const handleSaveMatch = async (payload: {
    id?: string;
    matchDate: string;
    opponent: string;
    seasonYear: string;
    playerRows: AssistantMatchPlayerRow[];
  }) => {
    const now = new Date().toISOString();
    if (payload.id) {
      const nextMatches = matches.map((m) =>
        m.id === payload.id
          ? {
              ...m,
              matchDate: payload.matchDate,
              opponent: payload.opponent,
              seasonYear: payload.seasonYear,
              playerRows: payload.playerRows,
              updatedAt: now,
            }
          : m
      );
      await persistUpdate(
        { matches: nextMatches },
        t('assistantObjectivesView.toast.matchUpdated'),
        { runAutoClose: true }
      );
    } else {
      const newMatch: AssistantMatchRecord = {
        id: makeId('amatch'),
        matchDate: payload.matchDate,
        opponent: payload.opponent,
        seasonYear: payload.seasonYear,
        playerRows: payload.playerRows,
        createdAt: now,
        updatedAt: now,
      };
      await persistUpdate(
        { matches: [newMatch, ...matches] },
        t('assistantObjectivesView.toast.matchSaved'),
        { runAutoClose: true }
      );
    }
  };

  const openCloseObjectiveModal = (obj: AssistantObjective) => {
    if (!allowManualObjectiveDetermination) return;
    const prog = progressMap.get(obj.id);
    const overdue = isAssistantObjectiveOverdue(
      obj,
      currentGameDate,
      currentSeason,
      seasons
    );
    const suggested: OwnerObjectiveStatus = prog?.anyTierAchieved
      ? 'SUCCEEDED'
      : overdue
      ? 'FAILED'
      : 'SUCCEEDED';
    setCloseModalObj(obj);
    setCloseStatusChoice(suggested);
    setCloseGameDate(currentGameDate);
  };

  const closeModalPreview = useMemo(() => {
    if (!closeModalObj) return null;
    const prog = progressMap.get(closeModalObj.id);
    if (!prog) return null;
    if (closeStatusChoice === 'SUCCEEDED') {
      return {
        mode: 'SUCCEEDED' as const,
        ...buildRewardClaimsForClosing(closeModalObj, prog),
        progress: prog,
      };
    }
    if (closeStatusChoice === 'FAILED') {
      return {
        mode: 'FAILED' as const,
        penalties: buildPenaltyApplicationsForClosing(closeModalObj),
        progress: prog,
      };
    }
    return {
      mode: 'CANCELLED' as const,
      progress: prog,
    };
  }, [closeModalObj, closeStatusChoice, progressMap]);

  const handleConfirmCloseObjective = async () => {
    if (!closeModalObj) return;
    if (
      (closeStatusChoice === 'SUCCEEDED' || closeStatusChoice === 'FAILED') &&
      !allowManualObjectiveDetermination
    ) {
      return;
    }
    if (
      closeStatusChoice === 'CANCELLED' &&
      closeModalObj.isAutoGenerated &&
      !allowCancelAutoObjectives
    ) {
      return;
    }
    setCloseSaving(true);
    try {
      const now = new Date().toISOString();
      const prog =
        progressMap.get(closeModalObj.id) ||
        calculateAssistantObjectiveProgress(
          closeModalObj,
          matches,
          settings.metricCatalog
        );

      const rewardClaims =
        closeStatusChoice === 'SUCCEEDED'
          ? buildRewardClaimsForClosing(closeModalObj, prog).claims
          : [];
      const penaltyApplications =
        closeStatusChoice === 'FAILED'
          ? buildPenaltyApplicationsForClosing(closeModalObj)
          : [];

      const historyEntry: AssistantObjectiveStatusHistoryEntry = {
        id: makeId('ash'),
        objectiveId: closeModalObj.id,
        objectiveTitle: closeModalObj.title,
        previousStatus: closeModalObj.status,
        newStatus: closeStatusChoice,
        gameDate: closeGameDate,
        seasonYear: currentSeason.seasonYear,
        createdAt: now,
      };

      const nextObjectives = objectives.map((o) =>
        o.id === closeModalObj.id
          ? {
              ...o,
              status: closeStatusChoice,
              completedAt: now,
              completedGameDate: closeGameDate,
              completedSeasonYear: currentSeason.seasonYear,
              rewardClaims,
              penaltyApplications,
              updatedAt: now,
            }
          : o
      );

      await persistUpdate(
        {
          objectives: nextObjectives,
          statusHistory: [historyEntry, ...statusHistory],
        },
        t('assistantObjectivesView.toast.objectiveClosedWithStatus', {
          title: closeModalObj.title,
          status: objectiveStatusLabel(closeStatusChoice),
        })
      );
      setCloseModalObj(null);
    } catch {
      // Error sudah ditampilkan oleh persistUpdate melalui state error
    } finally {
      setCloseSaving(false);
    }
  };

  const handleToggleRewardClaim = async (objectiveId: string, claimId: string) => {
    const now = new Date().toISOString();
    const nextObjectives = objectives.map((o) => {
      if (o.id !== objectiveId) return o;
      return {
        ...o,
        rewardClaims: o.rewardClaims.map((rc) =>
          rc.id === claimId
            ? {
                ...rc,
                isClaimed: !rc.isClaimed,
                claimedAt: !rc.isClaimed ? now : null,
              }
            : rc
        ),
        updatedAt: now,
      };
    });
    await persistUpdate({ objectives: nextObjectives });
  };

  const handleTogglePenaltyApplication = async (
    objectiveId: string,
    penaltyId: string
  ) => {
    const now = new Date().toISOString();
    const nextObjectives = objectives.map((o) => {
      if (o.id !== objectiveId) return o;
      return {
        ...o,
        penaltyApplications: o.penaltyApplications.map((pa) =>
          pa.id === penaltyId
            ? {
                ...pa,
                isApplied: !pa.isApplied,
                appliedAt: !pa.isApplied ? now : null,
              }
            : pa
        ),
        updatedAt: now,
      };
    });
    await persistUpdate({ objectives: nextObjectives });
  };

  const formatClaimLine = (entry: (typeof rewardClaimEntries)[number]): string => {
    if (entry.targetType === 'GROUP' && entry.applyScope === 'PER_MEMBER') {
      return `${entry.claim.playerName}: ${entry.claim.text}`;
    }
    if (entry.targetType === 'INDIVIDUAL' && entry.claim.playerName) {
      return `${entry.claim.playerName}: ${entry.claim.text}`;
    }
    return entry.claim.text;
  };

  const formatPenaltyLine = (
    entry: (typeof penaltyApplicationEntries)[number]
  ): string => {
    if (entry.targetType === 'GROUP' && entry.applyScope === 'PER_MEMBER') {
      return `${entry.penalty.playerName}: ${entry.penalty.text}`;
    }
    if (entry.targetType === 'INDIVIDUAL' && entry.penalty.playerName) {
      return `${entry.penalty.playerName}: ${entry.penalty.text}`;
    }
    return entry.penalty.text;
  };

  const handleCopyList = async (lines: string[], kind: 'REWARD' | 'PENALTY') => {
    if (lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      if (kind === 'REWARD') {
        setCopiedRewards(true);
        setTimeout(() => setCopiedRewards(false), 2000);
      } else {
        setCopiedPenalties(true);
        setTimeout(() => setCopiedPenalties(false), 2000);
      }
    } catch {
      setError(t('assistantObjectivesView.errors.copyFailed'));
    }
  };

  // Confirm Dialog Executor
  const handleExecuteConfirm = async () => {
    const { type, targetId, memberId } = confirmState;
    try {
      if (type === 'DELETE_OBJECTIVE' && targetId) {
        const targetObj = objectives.find((o) => o.id === targetId);
        if (targetObj?.isAutoGenerated && !allowCancelAutoObjectives) {
          return;
        }
        const next = objectives.filter((o) => o.id !== targetId);
        await persistUpdate(
          { objectives: next },
          t('assistantObjectivesView.toast.objectiveDeleted')
        );
      } else if (type === 'CANCEL_OBJECTIVE' && targetId) {
        const targetObj = objectives.find((o) => o.id === targetId);
        if (!targetObj) return;
        if (targetObj.isAutoGenerated && !allowCancelAutoObjectives) return;
        const now = new Date().toISOString();
        const historyEntry: AssistantObjectiveStatusHistoryEntry = {
          id: makeId('ash'),
          objectiveId: targetObj.id,
          objectiveTitle: targetObj.title,
          previousStatus: targetObj.status,
          newStatus: 'CANCELLED',
          gameDate: currentGameDate,
          seasonYear: currentSeason.seasonYear,
          createdAt: now,
        };
        const nextObjectives = objectives.map((o) =>
          o.id === targetObj.id
            ? {
                ...o,
                status: 'CANCELLED' as OwnerObjectiveStatus,
                completedAt: now,
                completedGameDate: currentGameDate,
                completedSeasonYear: currentSeason.seasonYear,
                rewardClaims: [],
                penaltyApplications: [],
                updatedAt: now,
              }
            : o
        );
        await persistUpdate(
          {
            objectives: nextObjectives,
            statusHistory: [historyEntry, ...statusHistory],
          },
          t('assistantObjectivesView.toast.objectiveCancelled', {
            title: targetObj.title,
          })
        );
      } else if (type === 'REMOVE_GROUP_MEMBER' && targetId && memberId) {
        const now = new Date().toISOString();
        const next = objectives.map((o) =>
          o.id === targetId
            ? {
                ...o,
                groupMembers: o.groupMembers.filter((m) => m.playerId !== memberId),
                updatedAt: now,
              }
            : o
        );
        await persistUpdate(
          { objectives: next },
          t('assistantObjectivesView.toast.memberRemoved'),
          { runAutoClose: true }
        );
      } else if (type === 'DELETE_MATCH' && targetId) {
        const nextMatches = matches.filter((m) => m.id !== targetId);
        await persistUpdate(
          { matches: nextMatches },
          t('assistantObjectivesView.toast.matchDeleted'),
          { runAutoClose: true }
        );
      } else if (type === 'UNDO_STATUS' && statusHistory.length > 0) {
      const latest = statusHistory[0];
      const remainingHistory = statusHistory.slice(1);
      const now = new Date().toISOString();
      const nextObjectives = objectives.map((o) => {
        if (o.id !== latest.objectiveId) return o;
        if (latest.previousStatus === 'ACTIVE') {
          return {
            ...o,
            status: 'ACTIVE' as OwnerObjectiveStatus,
            completedAt: null,
            completedGameDate: '',
            completedSeasonYear: '',
            rewardClaims: [],
            penaltyApplications: [],
            updatedAt: now,
          };
        }
        return {
          ...o,
          status: latest.previousStatus,
          updatedAt: now,
        };
      });
      await persistUpdate(
        {
          objectives: nextObjectives,
          statusHistory: remainingHistory,
        },
        t('assistantObjectivesView.toast.statusReverted', {
          title: latest.objectiveTitle,
          status: objectiveStatusLabel(latest.previousStatus),
        })
      );
      }
    } catch {
      // Error sudah ditampilkan oleh persistUpdate melalui state error
    }
  };

  // Settings Handlers
  const handleAddMetric = () => {
    const clean = newMetricName.trim();
    if (!clean) return;
    if (
      settingsMetricsDraft.some(
        (m) => m.name.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setSettingsError(
        t('assistantObjectivesView.settingsError.duplicateMetric', { name: clean })
      );
      return;
    }
    setSettingsMetricsDraft((prev) => [
      ...prev,
      {
        id: makeId('metric'),
        name: clean,
        valueType: newMetricType,
        isCore: false,
      },
    ]);
    setNewMetricName('');
    setSettingsError(null);
  };

  const handleAddSponsor = () => {
    const clean = newSponsorInput.trim();
    if (!clean) return;
    if (
      settingsSponsorsDraft.some((s) => s.toLowerCase() === clean.toLowerCase())
    ) {
      return;
    }
    setSettingsSponsorsDraft((prev) => [...prev, clean]);
    setNewSponsorInput('');
  };

  // Word Bank Handlers
  const handleAddPrefix = () => {
    const clean = newPrefixInput.trim();
    if (!clean) return;
    if (
      settingsWordBankDraft.prefixes.some(
        (p) => p.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setNewPrefixInput('');
      return;
    }
    setSettingsWordBankDraft((prev) => ({
      ...prev,
      prefixes: [...prev.prefixes, clean],
    }));
    setNewPrefixInput('');
  };

  const handleCommitEditPrefix = () => {
    if (!editingPrefix) return;
    const clean = editingPrefix.val.trim();
    if (clean) {
      setSettingsWordBankDraft((prev) => ({
        ...prev,
        prefixes: prev.prefixes.map((p, idx) =>
          idx === editingPrefix.idx ? clean : p
        ),
      }));
    }
    setEditingPrefix(null);
  };

  const handleAddSector = () => {
    const cleanName = newSectorNameInput.trim();
    if (!cleanName) return;
    const words = newSectorWordsInput
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean);
    setSettingsWordBankDraft((prev) => ({
      ...prev,
      sectors: [
        ...prev.sectors,
        {
          id: makeId('sec'),
          name: cleanName,
          coreWords: Array.from(new Set(words)),
        },
      ],
    }));
    setNewSectorNameInput('');
    setNewSectorWordsInput('');
  };

  const handleAddCoreWordToSector = (sectorId: string) => {
    const clean = (newCoreWordBySector[sectorId] || '').trim();
    if (!clean) return;
    setSettingsWordBankDraft((prev) => ({
      ...prev,
      sectors: prev.sectors.map((sec) => {
        if (sec.id !== sectorId) return sec;
        if (sec.coreWords.some((w) => w.toLowerCase() === clean.toLowerCase())) {
          return sec;
        }
        return { ...sec, coreWords: [...sec.coreWords, clean] };
      }),
    }));
    setNewCoreWordBySector((prev) => ({ ...prev, [sectorId]: '' }));
  };

  const handleCommitEditCoreWord = () => {
    if (!editingCoreWord) return;
    const clean = editingCoreWord.val.trim();
    if (clean) {
      setSettingsWordBankDraft((prev) => ({
        ...prev,
        sectors: prev.sectors.map((sec) => {
          if (sec.id !== editingCoreWord.sectorId) return sec;
          return {
            ...sec,
            coreWords: sec.coreWords.map((w, i) =>
              i === editingCoreWord.idx ? clean : w
            ),
          };
        }),
      }));
    }
    setEditingCoreWord(null);
  };

  const handleAddPattern = () => {
    const clean = newPatternInput.trim();
    if (!clean) return;
    if (
      settingsWordBankDraft.patterns.some(
        (p) => p.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setNewPatternInput('');
      return;
    }
    setSettingsWordBankDraft((prev) => ({
      ...prev,
      patterns: [...prev.patterns, clean],
    }));
    setNewPatternInput('');
  };

  const handleCommitEditPattern = () => {
    if (!editingPattern) return;
    const clean = editingPattern.val.trim();
    if (clean) {
      setSettingsWordBankDraft((prev) => ({
        ...prev,
        patterns: prev.patterns.map((p, i) =>
          i === editingPattern.idx ? clean : p
        ),
      }));
    }
    setEditingPattern(null);
  };

  const startNewTemplateDraft = () => {
    setEditingTplId('NEW');
    setTplName('');
    setTplTargetType('INDIVIDUAL');
    setTplGroupKind('NONE');
    setTplMinMembers('3');
    setTplRuleMode('ACCUMULATION');
    setTplAccMetricId('metric_goals');
    setTplCondGroups([
      {
        id: makeId('cg'),
        logic: 'AND',
        conditions: [
          {
            id: makeId('cond'),
            metricId: 'metric_rating',
            metricName: 'Rating',
            operator: 'GTE',
            value: 6.5,
          },
        ],
      },
    ]);
    setTplMinQualPerMatch('');
    setTplTiers([{ id: makeId('tier'), targetValue: 10, rewardText: '+2 Potential' }]);
    setTplPenaltyText('-2 Potential');
    setTplNotes('');
  };

  const startEditTemplateDraft = (tpl: AssistantRandomTemplate) => {
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplTargetType(tpl.targetType);
    setTplGroupKind(tpl.groupTemplateKind);
    setTplMinMembers(tpl.minGroupMembers ? String(tpl.minGroupMembers) : '3');
    setTplRuleMode(tpl.ruleMode);
    setTplAccMetricId(tpl.accumulationMetricId || 'metric_goals');
    setTplCondGroups(
      tpl.conditionGroups && tpl.conditionGroups.length > 0
        ? JSON.parse(JSON.stringify(tpl.conditionGroups))
        : [
            {
              id: makeId('cg'),
              logic: 'AND',
              conditions: [
                {
                  id: makeId('cond'),
                  metricId: 'metric_rating',
                  metricName: 'Rating',
                  operator: 'GTE',
                  value: 6.5,
                },
              ],
            },
          ]
    );
    setTplMinQualPerMatch(
      tpl.minQualifyingMembersPerMatch ? String(tpl.minQualifyingMembersPerMatch) : ''
    );
    setTplTiers(JSON.parse(JSON.stringify(tpl.tiers)));
    setTplPenaltyText(tpl.penaltyText);
    setTplNotes(tpl.notes);
  };

  const handleSaveTemplateDraft = () => {
    if (!tplName.trim()) {
      setSettingsError(
        t('assistantObjectivesView.settingsError.templateNameRequired')
      );
      return;
    }
    const validTiers = tplTiers
      .filter((t) => Number(t.targetValue) > 0)
      .sort((a, b) => a.targetValue - b.targetValue);
    if (validTiers.length === 0) {
      setSettingsError(
        t('assistantObjectivesView.settingsError.templateTierRequired')
      );
      return;
    }

    const accDef = settingsMetricsDraft.find((m) => m.id === tplAccMetricId);
    const tplObj: AssistantRandomTemplate = {
      id: editingTplId && editingTplId !== 'NEW' ? editingTplId : makeId('tpl'),
      name: tplName.trim(),
      targetType: tplTargetType,
      groupTemplateKind: tplTargetType === 'GROUP' ? tplGroupKind : 'NONE',
      minGroupMembers:
        tplTargetType === 'GROUP'
          ? Math.max(2, parseInt(tplMinMembers, 10) || 3)
          : null,
      ruleMode: tplRuleMode,
      accumulationMetricId:
        tplRuleMode === 'ACCUMULATION' ? tplAccMetricId : '',
      accumulationMetricName:
        tplRuleMode === 'ACCUMULATION' ? accDef?.name || 'Metrik' : '',
      conditionGroups:
        tplRuleMode === 'QUALIFYING_MATCH' ? tplCondGroups : [],
      minQualifyingMembersPerMatch:
        tplTargetType === 'GROUP' &&
        tplRuleMode === 'QUALIFYING_MATCH' &&
        tplMinQualPerMatch.trim()
          ? Math.max(1, parseInt(tplMinQualPerMatch, 10) || 1)
          : null,
      tiers: validTiers,
      penaltyText: tplPenaltyText.trim(),
      notes: tplNotes.trim(),
    };

    if (editingTplId === 'NEW') {
      setSettingsTemplatesDraft((prev) => [...prev, tplObj]);
    } else {
      setSettingsTemplatesDraft((prev) =>
        prev.map((t) => (t.id === tplObj.id ? tplObj : t))
      );
    }
    setEditingTplId(null);
    setSettingsError(null);
  };

  const handleSaveSettings = async () => {
    const parsedMax = parseInt(settingsMaxActiveInput, 10);
    if (isNaN(parsedMax) || parsedMax < 1) {
      setSettingsError(
        t('assistantObjectivesView.settingsError.maxActiveMin')
      );
      return;
    }
    setSettingsError(null);
    await persistUpdate(
      {
        settings: {
          maxActiveObjectives: parsedMax,
          onePlayerOneActiveObjective: settingsOnePlayerRule,
          tierRewardMode: settingsTierMode,
          metricCatalog: settingsMetricsDraft,
          sponsors: settingsSponsorsDraft,
          randomSponsorSource: settingsRandomSponsorSource,
          sponsorWordBank: settingsWordBankDraft,
          randomTemplates: settingsTemplatesDraft,
        },
      },
      t('assistantObjectivesView.toast.settingsSaved')
    );
    setShowSettings(false);
  };

  if (loading) {
    return <WorkspaceSkeleton label={t('assistantObjectivesView.loading')} />;
  }

  const getStatusBadge = (status: OwnerObjectiveStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            {objectiveStatusLabelMap.ACTIVE}
          </span>
        );
      case 'SUCCEEDED':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
            {objectiveStatusLabelMap.SUCCEEDED}
          </span>
        );
      case 'FAILED':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            {objectiveStatusLabelMap.FAILED}
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border border-[var(--app-border)]">
            {objectiveStatusLabelMap.CANCELLED}
          </span>
        );
    }
  };

  const assCell = isAssistantCompact ? 'py-1.5 px-2.5' : 'py-2 px-3';

  return (
    <div className="space-y-6">
      <PageHeroBand
        moduleGroup="objectives"
        eyebrow={t('ownerObjectives.eyebrow', { season: currentSeason.seasonYear })}
        title={t('assistantObjectivesView.title')}
        subtitle={t('assistantObjectivesView.subtitle', {
          date: formatShortIdDate(currentGameDate),
        })}
        icon={<ClipboardList className="w-5 h-5" />}
        stats={[
          {
            label: t('ownerObjectives.stats.activeLabel'),
            value: `${activeObjectivesCount} / ${settings.maxActiveObjectives}`,
            numericValue: activeObjectivesCount,
            formatValue: (n) => `${Math.round(n)} / ${settings.maxActiveObjectives}`,
            hint:
              activeObjectivesCount >= settings.maxActiveObjectives
                ? t('assistantObjectivesView.stats.slotsFull')
                : t('assistantObjectivesView.stats.slotsLeft', {
                    count: settings.maxActiveObjectives - activeObjectivesCount,
                  }),
            tone: activeObjectivesCount >= settings.maxActiveObjectives ? 'warning' : 'accent',
          },
          {
            label: t('assistantObjectivesView.stats.pendingRewardsPenalties'),
            value: `${pendingRewards.length} / ${pendingPenalties.length}`,
            numericValue: pendingRewards.length,
            formatValue: (n) => `${Math.round(n)} / ${pendingPenalties.length}`,
            hint: t('assistantObjectivesView.stats.pendingHint', {
              claimed: pendingRewards.length,
              applied: pendingPenalties.length,
            }),
            tone: pendingPenalties.length > 0 ? 'danger' : 'success',
          },
          {
            label: t('assistantObjectivesView.stats.matchRecords'),
            value: `${matches.length}`,
            numericValue: matches.length,
            hint: t('assistantObjectivesView.stats.totalObjectivesHint', {
              count: objectives.length,
            }),
          },
        ]}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleOpenNewObjective}
            >
              <Plus className="w-4 h-4" />
              <span>{t('ownerObjectives.actions.addObjective')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOpenRandomObjective}
              className="text-amber-700 dark:text-amber-300"
            >
              <Dices className="w-4 h-4" />
              <span>{t('assistantObjectivesView.actions.randomObjective')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditingMatch(null);
                setIsMatchModalOpen(true);
              }}
              className="text-sky-700 dark:text-sky-300"
            >
              <Calendar className="w-4 h-4" />
              <span>{t('assistantMatchModal.titleNew')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant={showSettings ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => {
                if (!showSettings && data) {
                  syncSettingsDrafts(data.settings);
                }
                setShowSettings((prev) => !prev);
              }}
              className={showSettings ? 'border-amber-500/40 text-amber-600 dark:text-amber-300' : ''}
            >
              <Settings className="w-4 h-4" />
              <span>{t('ownerObjectives.actions.settings')}</span>
            </AppButton>
          </div>
        }
      />

      {/* Alerts */}
      {limitRejectedMsg && (
        <div className="app-toast-in">
          <AppAlert
            tone="warning"
            icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
            action={
              <button
                type="button"
                onClick={() => setLimitRejectedMsg(null)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
                aria-label={t('ownerObjectives.aria.closeWarning')}
              >
                <X className="w-4 h-4" />
              </button>
            }
          >
            {limitRejectedMsg}
          </AppAlert>
        </div>
      )}

      {error && (
        <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
          <span className="font-mono text-[11px] break-words">{error}</span>
        </AppAlert>
      )}

      {successMsg && (
        <div className="app-toast-in">
          <AppAlert
            tone="success"
            icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}
            action={
              <button
                type="button"
                onClick={() => setSuccessMsg(null)}
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
                aria-label={t('assistantObjectivesView.aria.closeNotification')}
              >
                <X className="w-4 h-4" />
              </button>
            }
          >
            {successMsg}
          </AppAlert>
        </div>
      )}

      {/* Settings Panel */}
      {showSettings && (
        <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-5`}>
          <div className="flex items-center justify-between border-b border-[var(--app-border)] pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[var(--club-accent-text)]" />
              <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                {t('assistantObjectivesView.settings.title')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {settingsError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
              <span className="break-words">{settingsError}</span>
            </AppAlert>
          )}

          {/* Aturan Umum */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('ownerObjectives.settings.maxActiveLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={settingsMaxActiveInput}
                onChange={(e) => setSettingsMaxActiveInput(e.target.value)}
                className={`${APP_INPUT_CLS} font-bold tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectivesView.settings.defaultTierMode')}
              </label>
              <select
                value={settingsTierMode}
                onChange={(e) =>
                  setSettingsTierMode(e.target.value as AssistantRewardTierMode)
                }
                className={APP_SELECT_CLS}
              >
                <option value="HIGHEST_ONLY">{t('assistantObjectivesView.settings.tierHighestOnly')}</option>
                <option value="STACKING">{t('assistantObjectivesView.settings.tierStacking')}</option>
              </select>
            </div>

            <div className="flex items-center">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[var(--app-text-secondary)]">
                <input
                  type="checkbox"
                  checked={settingsOnePlayerRule}
                  onChange={(e) => setSettingsOnePlayerRule(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                />
                <span>
                  <strong className="block text-[var(--app-text)]">
                    {t('assistantObjectivesView.settings.onePlayerRuleTitle')}
                  </strong>
                  <span className="text-[11px] text-[var(--app-text-muted)]">
                    {t('assistantObjectivesView.settings.onePlayerRuleDesc')}
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Katalog Metrik */}
          <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
            <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
              {t('assistantObjectivesView.settings.metricCatalogTitle')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {settingsMetricsDraft.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    {m.isCore ? (
                      <div className="font-semibold text-[var(--app-text)] truncate" title={m.name}>
                        {m.name}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={m.name}
                        onChange={(e) =>
                          setSettingsMetricsDraft((prev) =>
                            prev.map((x) =>
                              x.id === m.id ? { ...x, name: e.target.value } : x
                            )
                          )
                        }
                        className="w-full bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded px-2 py-0.5 text-xs text-[var(--app-text)]"
                      />
                    )}
                    <div className="text-[10px] text-[var(--app-text-muted)] mt-0.5">
                      {m.valueType === 'DECIMAL'
                        ? t('assistantObjectiveForm.rules.typeDecimal')
                        : m.valueType === 'BOOLEAN'
                        ? t('assistantObjectivesView.settings.metricTypeBoolean')
                        : t('assistantObjectivesView.settings.metricTypeInteger')}
                      {m.isCore ? t('assistantObjectivesView.settings.coreMetricSuffix') : ''}
                    </div>
                  </div>
                  {!m.isCore && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsMetricsDraft((prev) =>
                          prev.filter((x) => x.id !== m.id)
                        )
                      }
                      className="text-[var(--app-text-muted)] hover:text-rose-500 p-1 cursor-pointer shrink-0"
                      title={t('assistantObjectivesView.settings.deleteMetricTitle')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
              <input
                type="text"
                value={newMetricName}
                onChange={(e) => setNewMetricName(e.target.value)}
                placeholder={t('assistantObjectivesView.settings.newMetricPlaceholder')}
                className={`${APP_INPUT_CLS} flex-1 min-w-0`}
              />
              <select
                value={newMetricType}
                onChange={(e) =>
                  setNewMetricType(e.target.value as AssistantMetricValueType)
                }
                className={`${APP_SELECT_CLS} sm:w-40`}
              >
                <option value="INTEGER">{t('assistantObjectivesView.settings.metricTypeInteger')}</option>
                <option value="DECIMAL">{t('assistantObjectiveForm.rules.typeDecimal')}</option>
                <option value="BOOLEAN">{t('assistantObjectivesView.settings.metricTypeBoolean')}</option>
              </select>
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                onClick={handleAddMetric}
                className="shrink-0"
              >
                {t('assistantObjectivesView.settings.addMetric')}
              </AppButton>
            </div>
          </div>

          {/* Sumber Sponsor Acak & Daftar Sponsor (Opsional) */}
          <div className="space-y-4 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-3 border-b border-[var(--app-border)]">
              <div>
                <label className="block text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider mb-1">
                  {t('assistantObjectivesView.settings.randomSponsorSourceLabel')}
                </label>
                <select
                  value={settingsRandomSponsorSource}
                  onChange={(e) =>
                    setSettingsRandomSponsorSource(
                      e.target.value as AssistantRandomSponsorSource
                    )
                  }
                  className={APP_SELECT_CLS}
                >
                  <option value="GENERATOR">{t('assistantObjectivesView.settings.sourceGenerator')}</option>
                  <option value="MY_LIST">{t('assistantObjectivesView.settings.sourceMyList')}</option>
                  <option value="MIXED">{t('assistantObjectivesView.settings.sourceMixed')}</option>
                </select>
                <p className="text-[11px] text-[var(--app-text-muted)] mt-1">
                  {t('assistantObjectivesView.settings.randomSponsorSourceHint')}
                </p>
              </div>
              <div className="flex items-center text-[11px] text-[var(--app-text-muted)] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl px-3 py-2">
                {t('assistantObjectivesView.settings.sponsorNote')}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                  {t('assistantObjectivesView.settings.sponsorListTitle')}
                </h3>
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  {t('assistantObjectivesView.settings.sponsorListDesc')}
                </p>
              </div>
              {settingsSponsorsDraft.length > 0 && (
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSettingsSponsorsDraft([])}
                  className="text-rose-600 dark:text-rose-300"
                >
                  {t('assistantObjectivesView.settings.clearAll')}
                </AppButton>
              )}
            </div>

            {settingsSponsorsDraft.length === 0 ? (
              <div className="text-xs text-[var(--app-text-muted)] italic">
                {t('assistantObjectivesView.settings.sponsorListEmpty')}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {settingsSponsorsDraft.map((sp) => (
                  <span
                    key={sp}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-xs text-[var(--app-text)]"
                  >
                    <span>{sp}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsSponsorsDraft((prev) => prev.filter((x) => x !== sp))
                      }
                      className="text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                      title={t('assistantObjectivesView.settings.removeSponsor')}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={newSponsorInput}
                onChange={(e) => setNewSponsorInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSponsor();
                  }
                }}
                placeholder={t('assistantObjectivesView.settings.addSponsorPlaceholder')}
                className={`${APP_INPUT_CLS} flex-1`}
              />
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleAddSponsor}
                className="shrink-0"
              >
                {t('assistantObjectivesView.settings.addSponsor')}
              </AppButton>
            </div>
          </div>

          {/* Bank Kata Sponsor (Generator Lokal) */}
          <div className="space-y-4 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                  {t('assistantObjectivesView.settings.wordBankTitle')}
                </h3>
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  {t('assistantObjectivesView.settings.wordBankDesc')}
                </p>
              </div>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setSettingsWordBankDraft(
                    JSON.parse(JSON.stringify(DEFAULT_ASSISTANT_SPONSOR_WORD_BANK))
                  )
                }
              >
                {t('assistantObjectivesView.settings.restoreWordBank')}
              </AppButton>
            </div>

            {/* Awalan */}
            <div className="space-y-2 p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
              <div className="text-xs font-bold text-[var(--app-text)]">
                {t('assistantObjectivesView.settings.prefixesTitle', {
                  count: settingsWordBankDraft.prefixes.length,
                })}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {settingsWordBankDraft.prefixes.map((p, idx) =>
                  editingPrefix?.idx === idx ? (
                    <span
                      key={`${p}_${idx}`}
                      className="inline-flex items-center gap-1 bg-[var(--app-surface-2)] border border-[var(--club-primary)] rounded-lg px-2 py-0.5 text-xs"
                    >
                      <input
                        type="text"
                        value={editingPrefix.val}
                        onChange={(e) =>
                          setEditingPrefix({ idx, val: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCommitEditPrefix();
                          }
                        }}
                        autoFocus
                        className="w-24 bg-transparent text-[var(--app-text)] text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCommitEditPrefix}
                        className="text-emerald-500 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPrefix(null)}
                        className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ) : (
                    <span
                      key={`${p}_${idx}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)]"
                    >
                      <span>{p}</span>
                      <button
                        type="button"
                        onClick={() => setEditingPrefix({ idx, val: p })}
                        className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                        title={t('assistantObjectivesView.settings.editPrefix')}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsWordBankDraft((prev) => ({
                            ...prev,
                            prefixes: prev.prefixes.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                        title={t('assistantObjectivesView.settings.deletePrefix')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newPrefixInput}
                  onChange={(e) => setNewPrefixInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPrefix();
                    }
                  }}
                  placeholder={t('assistantObjectivesView.settings.addPrefixPlaceholder')}
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddPrefix}
                  className="shrink-0"
                >
                  {t('assistantObjectivesView.settings.addPrefix')}
                </AppButton>
              </div>
            </div>

            {/* Kata inti per sektor */}
            <div className="space-y-2.5 p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
              <div className="text-xs font-bold text-[var(--app-text)]">
                {t('assistantObjectivesView.settings.coreWordsTitle', {
                  count: settingsWordBankDraft.sectors.length,
                })}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {settingsWordBankDraft.sectors.map((sec) => (
                  <div
                    key={sec.id}
                    className="p-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={sec.name}
                        onChange={(e) =>
                          setSettingsWordBankDraft((prev) => ({
                            ...prev,
                            sectors: prev.sectors.map((s) =>
                              s.id === sec.id ? { ...s, name: e.target.value } : s
                            ),
                          }))
                        }
                        className="flex-1 bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-2 py-1 text-xs font-bold text-[var(--club-accent-text)] focus:outline-none focus:border-[var(--club-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsWordBankDraft((prev) => ({
                            ...prev,
                            sectors: prev.sectors.filter((s) => s.id !== sec.id),
                          }))
                        }
                        className="p-1 text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                        title={t('assistantObjectivesView.settings.deleteSector')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {sec.coreWords.map((word, wIdx) =>
                        editingCoreWord?.sectorId === sec.id &&
                        editingCoreWord.idx === wIdx ? (
                          <span
                            key={`${word}_${wIdx}`}
                            className="inline-flex items-center gap-1 bg-[var(--app-surface)] border border-[var(--club-primary)] rounded px-1.5 py-0.5 text-[11px]"
                          >
                            <input
                              type="text"
                              value={editingCoreWord.val}
                              onChange={(e) =>
                                setEditingCoreWord({
                                  sectorId: sec.id,
                                  idx: wIdx,
                                  val: e.target.value,
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitEditCoreWord();
                                }
                              }}
                              autoFocus
                              className="w-20 bg-transparent text-[var(--app-text)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleCommitEditCoreWord}
                              className="text-emerald-500 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </span>
                        ) : (
                          <span
                            key={`${word}_${wIdx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] text-[var(--app-text)]"
                          >
                            <span>{word}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCoreWord({
                                  sectorId: sec.id,
                                  idx: wIdx,
                                  val: word,
                                })
                              }
                              className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                              title={t('assistantObjectivesView.settings.editCoreWord')}
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSettingsWordBankDraft((prev) => ({
                                  ...prev,
                                  sectors: prev.sectors.map((s) =>
                                    s.id === sec.id
                                      ? {
                                          ...s,
                                          coreWords: s.coreWords.filter(
                                            (_, i) => i !== wIdx
                                          ),
                                        }
                                      : s
                                  ),
                                }))
                              }
                              className="text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                              title={t('assistantObjectivesView.settings.deleteCoreWord')}
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newCoreWordBySector[sec.id] || ''}
                        onChange={(e) =>
                          setNewCoreWordBySector((prev) => ({
                            ...prev,
                            [sec.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCoreWordToSector(sec.id);
                          }
                        }}
                        placeholder={t('assistantObjectivesView.settings.addCoreWordPlaceholder')}
                        className="flex-1 bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-2 py-1 text-[11px] text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCoreWordToSector(sec.id)}
                        className="px-2 py-1 rounded bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[11px] text-[var(--app-text)] cursor-pointer shrink-0"
                      >
                        {t('assistantObjectivesView.settings.addCoreWord')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={newSectorNameInput}
                  onChange={(e) => setNewSectorNameInput(e.target.value)}
                  placeholder={t('assistantObjectivesView.settings.newSectorNamePlaceholder')}
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <input
                  type="text"
                  value={newSectorWordsInput}
                  onChange={(e) => setNewSectorWordsInput(e.target.value)}
                  placeholder={t('assistantObjectivesView.settings.newSectorWordsPlaceholder')}
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddSector}
                  className="shrink-0"
                >
                  {t('assistantObjectivesView.settings.addSector')}
                </AppButton>
              </div>
            </div>

            {/* Bentuk Penggabungan */}
            <div className="space-y-2 p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
              <div>
                <div className="text-xs font-bold text-[var(--app-text)]">
                  {t('assistantObjectivesView.settings.patternsTitle', {
                    count: settingsWordBankDraft.patterns.length,
                  })}
                </div>
                <div className="text-[10px] text-[var(--app-text-muted)]">
                  {t('assistantObjectivesView.settings.patternsHint', {
                    prefix: '[Awalan]',
                    core: '[Kata inti]',
                  })
                    .split('**')
                    .map((part, idx) =>
                      idx % 2 === 1 ? (
                        <code
                          key={idx}
                          className="text-[var(--club-accent-text)]"
                        >
                          {part}
                        </code>
                      ) : (
                        <React.Fragment key={idx}>{part}</React.Fragment>
                      )
                    )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {settingsWordBankDraft.patterns.map((pat, idx) =>
                  editingPattern?.idx === idx ? (
                    <span
                      key={`${pat}_${idx}`}
                      className="inline-flex items-center gap-1 bg-[var(--app-surface-2)] border border-[var(--club-primary)] rounded-lg px-2 py-0.5 text-xs"
                    >
                      <input
                        type="text"
                        value={editingPattern.val}
                        onChange={(e) =>
                          setEditingPattern({ idx, val: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCommitEditPattern();
                          }
                        }}
                        autoFocus
                        className="w-40 bg-transparent text-[var(--app-text)] text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCommitEditPattern}
                        className="text-emerald-500 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPattern(null)}
                        className="text-[var(--app-text-muted)] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ) : (
                    <span
                      key={`${pat}_${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)]"
                    >
                      <span className="font-mono text-[11px]">{pat}</span>
                      <button
                        type="button"
                        onClick={() => setEditingPattern({ idx, val: pat })}
                        className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                        title={t('assistantObjectivesView.settings.editPattern')}
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsWordBankDraft((prev) => ({
                            ...prev,
                            patterns: prev.patterns.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                        title={t('assistantObjectivesView.settings.deletePattern')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )
                )}
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newPatternInput}
                  onChange={(e) => setNewPatternInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPattern();
                    }
                  }}
                  placeholder={t('assistantObjectivesView.settings.addPatternPlaceholder')}
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddPattern}
                  className="shrink-0"
                >
                  {t('assistantObjectivesView.settings.addPattern')}
                </AppButton>
              </div>
            </div>
          </div>

          {/* Pustaka Templat Acak */}
          <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                {t('assistantObjectivesView.settings.templatesTitle')}
              </h3>
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={startNewTemplateDraft}
              >
                {t('assistantObjectivesView.settings.addTemplate')}
              </AppButton>
            </div>

            {editingTplId && (
              <div className="p-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--club-primary-border)] space-y-3 text-xs">
                <div className="font-bold text-[var(--club-accent-text)]">
                  {editingTplId === 'NEW'
                    ? t('assistantObjectivesView.settings.newTemplate')
                    : t('assistantObjectivesView.settings.editTemplate')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder={t('assistantObjectivesView.settings.templateNamePlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                  <select
                    value={tplTargetType}
                    onChange={(e) =>
                      setTplTargetType(
                        e.target.value === 'GROUP' ? 'GROUP' : 'INDIVIDUAL'
                      )
                    }
                    className={APP_SELECT_CLS}
                  >
                    <option value="INDIVIDUAL">{t('assistantObjectivesView.labels.individual')}</option>
                    <option value="GROUP">{t('assistantObjectivesView.labels.group')}</option>
                  </select>
                  <select
                    value={tplRuleMode}
                    onChange={(e) =>
                      setTplRuleMode(
                        e.target.value === 'QUALIFYING_MATCH'
                          ? 'QUALIFYING_MATCH'
                          : 'ACCUMULATION'
                      )
                    }
                    className={APP_SELECT_CLS}
                  >
                    <option value="ACCUMULATION">{t('assistantObjectiveForm.rules.accumulationTitle')}</option>
                    <option value="QUALIFYING_MATCH">{t('assistantObjectivesView.settings.ruleQualifyingMatch')}</option>
                  </select>
                </div>

                {tplTargetType === 'GROUP' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={tplGroupKind}
                      onChange={(e) =>
                        setTplGroupKind(e.target.value as typeof tplGroupKind)
                      }
                      className={APP_SELECT_CLS}
                    >
                      <option value="NONE">{t('assistantObjectivesView.settings.groupKindRandom')}</option>
                      <option value="SAME_NATIONALITY">{t('assistantObjectivesView.settings.groupKindSameNationality')}</option>
                      <option value="SAME_PREVIOUS_CLUB">{t('assistantObjectivesView.settings.groupKindSamePreviousClub')}</option>
                    </select>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="2"
                      value={tplMinMembers}
                      onChange={(e) => setTplMinMembers(e.target.value)}
                      placeholder={t('assistantObjectivesView.settings.minMembersPlaceholder')}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                  </div>
                )}

                {tplRuleMode === 'ACCUMULATION' ? (
                  <select
                    value={tplAccMetricId}
                    onChange={(e) => setTplAccMetricId(e.target.value)}
                    className={APP_SELECT_CLS}
                  >
                    {settingsMetricsDraft.map((m) => (
                      <option key={m.id} value={m.id}>
                        {t('assistantObjectivesView.settings.accumulationMetricOption', {
                          metric: m.name,
                        })}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="space-y-2 p-2.5 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      {t('assistantObjectivesView.settings.templateConditionBlocks')}
                    </div>
                    {tplCondGroups.map((cg, idx) => (
                      <div key={cg.id} className="space-y-1.5 border-b border-[var(--app-border)] pb-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-[var(--app-text)]">
                            {t('assistantObjectivesView.settings.templateBlockLabel', {
                              index: idx + 1,
                              logic: cg.logic,
                            })}
                          </span>
                          <select
                            value={cg.logic}
                            onChange={(e) =>
                              setTplCondGroups((prev) =>
                                prev.map((x) =>
                                  x.id === cg.id
                                    ? {
                                        ...x,
                                        logic: e.target.value === 'OR' ? 'OR' : 'AND',
                                      }
                                    : x
                                )
                              )
                            }
                            className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-2 py-0.5 text-[10px] text-[var(--app-text)]"
                          >
                            <option value="AND">{t('assistantCommon.rule.and')}</option>
                            <option value="OR">{t('assistantCommon.rule.or')}</option>
                          </select>
                        </div>
                        {cg.conditions.map((c) => {
                          const mDef = settingsMetricsDraft.find(
                            (m) => m.id === c.metricId
                          );
                          const isBool = mDef?.valueType === 'BOOLEAN';
                          return (
                            <div key={c.id} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                              <select
                                value={c.metricId}
                                onChange={(e) => {
                                  const nextM = settingsMetricsDraft.find(
                                    (m) => m.id === e.target.value
                                  );
                                  setTplCondGroups((prev) =>
                                    prev.map((g) =>
                                      g.id === cg.id
                                        ? {
                                            ...g,
                                            conditions: g.conditions.map((cc) =>
                                              cc.id === c.id
                                                ? {
                                                    ...cc,
                                                    metricId: e.target.value,
                                                    metricName: nextM?.name || '',
                                                    operator:
                                                      nextM?.valueType === 'BOOLEAN'
                                                        ? 'EQ'
                                                        : 'GTE',
                                                    value:
                                                      nextM?.valueType === 'BOOLEAN'
                                                        ? true
                                                        : 1,
                                                  }
                                                : cc
                                            ),
                                          }
                                        : g
                                    )
                                  );
                                }}
                                className="sm:col-span-6 bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-2 py-1 text-[var(--app-text)]"
                              >
                                {settingsMetricsDraft.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                              {!isBool && (
                                <select
                                  value={c.operator}
                                  onChange={(e) =>
                                    setTplCondGroups((prev) =>
                                      prev.map((g) =>
                                        g.id === cg.id
                                          ? {
                                              ...g,
                                              conditions: g.conditions.map((cc) =>
                                                cc.id === c.id
                                                  ? {
                                                      ...cc,
                                                      operator: e.target
                                                        .value as AssistantRuleOperator,
                                                    }
                                                  : cc
                                              ),
                                            }
                                          : g
                                      )
                                    )
                                  }
                                  className="sm:col-span-3 bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-1.5 py-1 text-[var(--app-text)]"
                                >
                                  {(
                                    Object.keys(OPERATOR_LABELS) as AssistantRuleOperator[]
                                  ).map((op) => (
                                    <option key={op} value={op}>
                                      {t(OPERATOR_LABELS[op])}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {isBool ? (
                                <select
                                  value={c.value ? 'true' : 'false'}
                                  onChange={(e) =>
                                    setTplCondGroups((prev) =>
                                      prev.map((g) =>
                                        g.id === cg.id
                                          ? {
                                              ...g,
                                              conditions: g.conditions.map((cc) =>
                                                cc.id === c.id
                                                  ? {
                                                      ...cc,
                                                      value: e.target.value === 'true',
                                                    }
                                                  : cc
                                              ),
                                            }
                                          : g
                                      )
                                    )
                                  }
                                  className="sm:col-span-6 bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-2 py-1 text-[var(--app-text)]"
                                >
                                  <option value="true">{t('common.yes')}</option>
                                  <option value="false">{t('common.no')}</option>
                                </select>
                              ) : (
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="any"
                                  value={String(c.value)}
                                  onChange={(e) =>
                                    setTplCondGroups((prev) =>
                                      prev.map((g) =>
                                        g.id === cg.id
                                          ? {
                                              ...g,
                                              conditions: g.conditions.map((cc) =>
                                                cc.id === c.id
                                                  ? {
                                                      ...cc,
                                                      value: Number(e.target.value),
                                                    }
                                                  : cc
                                              ),
                                            }
                                          : g
                                      )
                                    )
                                  }
                                  className="sm:col-span-3 bg-[var(--app-surface)] border border-[var(--app-border)] rounded px-2 py-1 text-[var(--app-text)] tabular-nums"
                                />
                              )}
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setTplCondGroups((prev) =>
                              prev.map((g) =>
                                g.id === cg.id
                                  ? {
                                      ...g,
                                      conditions: [
                                        ...g.conditions,
                                        {
                                          id: makeId('cond'),
                                          metricId: 'metric_rating',
                                          metricName: 'Rating',
                                          operator: 'GTE',
                                          value: 6.0,
                                        },
                                      ],
                                    }
                                  : g
                              )
                            )
                          }
                          className="text-[10px] text-[var(--club-accent-text)] cursor-pointer"
                        >
                          {t('assistantObjectivesView.settings.addConditionShort')}
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setTplCondGroups((prev) => [
                          ...prev,
                          {
                            id: makeId('cg'),
                            logic: 'OR',
                            conditions: [
                              {
                                id: makeId('cond'),
                                metricId: 'metric_goals',
                                metricName: 'Gol',
                                operator: 'GTE',
                                value: 1,
                              },
                            ],
                          },
                        ])
                      }
                      className="text-[11px] text-sky-600 dark:text-sky-400 cursor-pointer"
                    >
                      {t('assistantObjectivesView.settings.addConditionBlock')}
                    </button>
                    {tplTargetType === 'GROUP' && (
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        value={tplMinQualPerMatch}
                        onChange={(e) => setTplMinQualPerMatch(e.target.value)}
                        placeholder={t('assistantObjectivesView.settings.minQualMembersPlaceholder')}
                        className={APP_INPUT_CLS}
                      />
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] text-[var(--app-text-muted)]">
                    {t('assistantObjectivesView.settings.tiersLabel')}
                  </div>
                  {tplTiers.map((tier) => (
                    <div key={tier.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={tier.targetValue}
                        onChange={(e) =>
                          setTplTiers((prev) =>
                            prev.map((x) =>
                              x.id === tier.id
                                ? { ...x, targetValue: Number(e.target.value) }
                                : x
                            )
                          )
                        }
                        className="sm:col-span-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded px-2 py-1 text-[var(--app-text)] tabular-nums"
                      />
                      <input
                        type="text"
                        value={tier.rewardText}
                        onChange={(e) =>
                          setTplTiers((prev) =>
                            prev.map((x) =>
                              x.id === tier.id ? { ...x, rewardText: e.target.value } : x
                            )
                          )
                        }
                        placeholder={t('assistantObjectivesView.settings.rewardPlaceholder')}
                        className="sm:col-span-8 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded px-2 py-1 text-[var(--app-text)]"
                      />
                      {tplTiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTplTiers((prev) => prev.filter((x) => x.id !== tier.id))
                          }
                          className="sm:col-span-1 text-[var(--app-text-muted)] hover:text-rose-500 flex justify-end cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setTplTiers((prev) => [
                        ...prev,
                        { id: makeId('tier'), targetValue: 15, rewardText: '' },
                      ])
                    }
                    className="text-[11px] text-[var(--club-accent-text)] cursor-pointer"
                  >
                    {t('assistantObjectivesView.settings.addTierShort')}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tplPenaltyText}
                    onChange={(e) => setTplPenaltyText(e.target.value)}
                    placeholder={t('assistantObjectivesView.settings.penaltyPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                  <input
                    type="text"
                    value={tplNotes}
                    onChange={(e) => setTplNotes(e.target.value)}
                    placeholder={t('assistantObjectivesView.settings.templateNotesPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingTplId(null)}
                  >
                    {t('common.cancel')}
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleSaveTemplateDraft}
                  >
                    {t('assistantObjectivesView.settings.saveTemplate')}
                  </AppButton>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {settingsTemplatesDraft.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-[var(--app-text)] break-words">{tpl.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--app-surface-2)] text-[var(--app-text-secondary)]">
                        {tpl.targetType === 'GROUP'
                          ? t('assistantObjectivesView.labels.group')
                          : t('assistantObjectivesView.labels.individual')}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--app-text-muted)] mt-1 break-words">
                      {formatObjectiveRuleSummary(
                        {
                          ruleMode: tpl.ruleMode,
                          accumulationMetricName: tpl.accumulationMetricName,
                          conditionGroups: tpl.conditionGroups,
                          targetType: tpl.targetType,
                          minQualifyingMembersPerMatch:
                            tpl.minQualifyingMembersPerMatch,
                        },
                        settingsMetricsDraft,
                        t
                      )}
                    </div>
                    <div className="text-[10px] text-[var(--club-accent-text)] mt-1 tabular-nums">
                      {t('assistantObjectivesView.settings.templateTargetSummary', {
                        targets: tpl.tiers.map((tier) => tier.targetValue).join(' / '),
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditTemplateDraft(tpl)}
                      className="p-1 text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsTemplatesDraft((prev) =>
                          prev.filter((x) => x.id !== tpl.id)
                        )
                      }
                      className="p-1 text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--app-border)]">
            <AppButton
              type="button"
              variant="outline"
              size="md"
              onClick={() => setShowSettings(false)}
              className="w-full sm:w-auto"
            >
              {t('common.close')}
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="md"
              onClick={handleSaveSettings}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              {saving ? t('common.saving') : t('ownerObjectives.settings.save')}
            </AppButton>
          </div>
        </div>
      )}

      {/* Filter & Sort Bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
            {t('assistantObjectivesView.list.title')}
          </h2>
          <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
            {t('ownerObjectives.list.showing', {
              shown: Math.min(visibleObjectivesCount, filteredAndSortedObjectives.length),
              total: filteredAndSortedObjectives.length,
            })}
          </span>
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={objectiveSearch}
              onChange={(e) => {
                setObjectiveSearch(e.target.value);
                setVisibleObjectivesCount(20);
              }}
              placeholder={t('assistantObjectivesView.list.searchPlaceholder')}
              aria-label={t('assistantObjectivesView.list.searchAria')}
              className={`${APP_INPUT_CLS} pl-9`}
            />
          </div>

          <ResponsiveFilterControls
            activeFilterCount={
              (statusFilter !== 'ACTIVE' ? 1 : 0) + (sortOption !== 'DATE_DESC' ? 1 : 0)
            }
            onResetFilters={() => {
              setStatusFilter('ACTIVE');
              setSortOption('DATE_DESC');
              setVisibleObjectivesCount(20);
            }}
          >
            <div className="flex items-center gap-1 p-1 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl overflow-x-auto">
              {(
                [
                  {
                    id: 'ACTIVE',
                    label: t('assistantObjectivesView.filters.activeCount', {
                      count: activeObjectivesCount,
                    }),
                  },
                  {
                    id: 'FINISHED',
                    label: t('assistantObjectivesView.filters.finishedCount', {
                      count: objectives.length - activeObjectivesCount,
                    }),
                  },
                  {
                    id: 'ALL',
                    label: t('assistantObjectivesView.filters.allCount', {
                      count: objectives.length,
                    }),
                  },
                ] as { id: StatusFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(f.id);
                    setVisibleObjectivesCount(20);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    statusFilter === f.id
                      ? 'bg-[var(--app-surface)] text-[var(--club-accent-text)] shadow-sm'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="text-[var(--app-text-muted)] shrink-0">
                {t('assistantObjectivesView.list.sortLabel')}
              </span>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className={`${APP_SELECT_CLS} min-w-0`}
              >
                <option value="DATE_DESC">{t('assistantObjectivesView.list.sortDateDesc')}</option>
                <option value="DATE_ASC">{t('assistantObjectivesView.list.sortDateAsc')}</option>
                <option value="DEADLINE_ASC">{t('assistantObjectivesView.list.sortDeadlineAsc')}</option>
                <option value="DEADLINE_DESC">{t('assistantObjectivesView.list.sortDeadlineDesc')}</option>
              </select>
            </div>
          </ResponsiveFilterControls>
        </div>
      </div>

      {/* Objectives List */}
      {filteredAndSortedObjectives.length === 0 ? (
        <AppEmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title={
            objectives.length === 0
              ? t('assistantObjectivesView.empty.noObjectivesTitle')
              : t('ownerObjectives.empty.noMatchTitle')
          }
          description={
            objectives.length === 0
              ? t('assistantObjectivesView.empty.noObjectivesDesc')
              : t('ownerObjectives.empty.noMatchDesc')
          }
          action={
            objectives.length === 0 || (statusFilter === 'ACTIVE' && !debouncedObjectiveSearch.trim()) ? (
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleOpenNewObjective}
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('ownerObjectives.actions.addObjective')}</span>
                </AppButton>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleOpenRandomObjective}
                  className="text-amber-700 dark:text-amber-300"
                >
                  <Dices className="w-4 h-4" />
                  <span>{t('assistantObjectivesView.actions.randomObjective')}</span>
                </AppButton>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredAndSortedObjectives.slice(0, visibleObjectivesCount).map((obj, idx) => {
            const prog =
              progressMap.get(obj.id) ||
              calculateAssistantObjectiveProgress(
                obj,
                matches,
                settings.metricCatalog
              );
            const overdue = isAssistantObjectiveOverdue(
              obj,
              currentGameDate,
              currentSeason,
              seasons
            );
            const needsDecision =
              obj.status === 'ACTIVE' && (prog.allTiersCompleted || overdue);
            const pct =
              prog.highestTarget > 0
                ? Math.min(100, Math.round((prog.totalProgress / prog.highestTarget) * 100))
                : 0;
            const ruleSummary = formatObjectiveRuleSummary(
              obj,
              settings.metricCatalog,
              t
            );
            const isBreakdownOpen = Boolean(expandedBreakdownIds[obj.id]);

            const isAutoLocked =
              Boolean(obj.isAutoGenerated) && !allowCancelAutoObjectives;

            return (
              <StaggerItem key={obj.id} index={idx}>
                <div
                  className={`${APP_CARD_CLS} ${APP_CARD_INTERACTIVE_CLS} h-full p-4 sm:p-5 space-y-3.5 ${
                    needsDecision
                      ? 'border-amber-500/50'
                      : obj.status !== 'ACTIVE'
                      ? 'opacity-90'
                      : ''
                  }`}
                >
                {/* Top Meta Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {getStatusBadge(obj.status)}
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border border-[var(--app-border)]">
                        {obj.source === 'RANDOM'
                          ? t('assistantObjectivesView.source.random')
                          : t('assistantObjectiveForm.source.manual')}
                      </span>
                      {obj.isAutoGenerated && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] border border-[var(--club-primary-border)]">
                          {t('ownerObjectives.badge.automatic')}
                        </span>
                      )}
                      {obj.sponsorName && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          {t('assistantObjectivesView.card.sponsor', {
                            name: obj.sponsorName,
                          })}
                        </span>
                      )}
                      {obj.targetType === 'GROUP' ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>
                            {t('assistantObjectivesView.labels.groupWithCount', {
                              count: obj.groupMembers.length,
                            })}
                          </span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 inline-flex items-center gap-1">
                          <User className="w-3 h-3" />
                          <span>{t('assistantObjectivesView.labels.individual')}</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-[var(--app-text)] break-words">
                      {obj.title}
                    </h3>
                  </div>

                  <div className="md:hidden shrink-0">
                    <ResponsiveActionMenu
                      ariaLabel={t('ownerObjectives.card.actionsAria', {
                        title: obj.title,
                      })}
                      items={[
                        {
                          id: 'edit-objective',
                          label: t('ownerObjectives.actions.editObjective'),
                          icon: <Edit2 className="w-3.5 h-3.5" />,
                          onClick: () => {
                            setEditingObjective(obj);
                            setPrefillDraft(null);
                            setIsObjectiveModalOpen(true);
                          },
                        },
                        {
                          id: 'delete-objective',
                          label: isAutoLocked
                            ? t('ownerObjectives.actions.deleteLocked')
                            : t('ownerObjectives.actions.deleteObjective'),
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          onClick: () =>
                            setConfirmState({
                              isOpen: true,
                              type: 'DELETE_OBJECTIVE',
                              targetId: obj.id,
                              title: t('assistantObjectivesView.confirm.deleteTitle'),
                              message: t('ownerObjectives.confirm.deleteMessage', {
                                title: obj.title,
                              }),
                              confirmLabel: t('common.delete'),
                              isDestructive: true,
                            }),
                          disabled: isAutoLocked,
                          tone: 'danger',
                        },
                      ]}
                    />
                  </div>

                  <div className="hidden md:flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingObjective(obj);
                        setPrefillDraft(null);
                        setIsObjectiveModalOpen(true);
                      }}
                      title={t('assistantObjectivesView.card.editTitle')}
                      className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isAutoLocked}
                      onClick={() =>
                        setConfirmState({
                          isOpen: true,
                          type: 'DELETE_OBJECTIVE',
                          targetId: obj.id,
                          title: t('assistantObjectivesView.confirm.deleteTitle'),
                          message: t('ownerObjectives.confirm.deleteMessage', {
                            title: obj.title,
                          }),
                          confirmLabel: t('common.delete'),
                          isDestructive: true,
                        })
                      }
                      title={
                        isAutoLocked
                          ? t('ownerObjectives.card.autoDeleteLockedTitle')
                          : t('assistantObjectivesView.card.deleteTitle')
                      }
                      className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Target Info & Chips */}
                <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2 text-xs">
                  {obj.targetType === 'INDIVIDUAL' ? (
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar name={obj.playerName} size="xs" />
                        <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[10px] font-bold text-[var(--club-accent-text)] shrink-0">
                          {obj.playerPosition || '-'}
                        </span>
                        <span className="font-bold text-[var(--app-text)] truncate" title={obj.playerName}>
                          {obj.playerName}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums shrink-0">
                        {t('assistantObjectivesView.card.countedMatches', {
                          count: prog.countedMatchesCount,
                        })}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-bold text-indigo-600 dark:text-indigo-300">
                          {t('assistantObjectivesView.card.groupInfo', {
                            label: obj.groupLabel,
                            count: obj.groupMembers.length,
                          })}
                        </span>
                        <span className="text-[11px] text-[var(--app-text-muted)]">
                          {obj.minMemberContributionForReward !== null
                            ? t('assistantObjectivesView.card.rewardScopeWithMin', {
                                scope:
                                  obj.applyScope === 'GROUP_WHOLE'
                                    ? t('assistantObjectivesView.card.rewardScopeGroup')
                                    : t('assistantObjectivesView.card.rewardScopeMember'),
                                min: formatMetricNumber(
                                  obj.minMemberContributionForReward
                                ),
                              })
                            : obj.applyScope === 'GROUP_WHOLE'
                            ? t('assistantObjectivesView.card.rewardScopeGroup')
                            : t('assistantObjectivesView.card.rewardScopeMember')}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {obj.groupMembers.map((m) => (
                          <span
                            key={m.playerId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] text-[var(--app-text)]"
                          >
                            <span className="font-bold text-[var(--club-accent-text)]">
                              {m.playerPosition}
                            </span>
                            <span className="truncate max-w-[140px]" title={m.playerName}>
                              {m.playerName}
                            </span>
                            {obj.status === 'ACTIVE' && obj.groupMembers.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    isOpen: true,
                                    type: 'REMOVE_GROUP_MEMBER',
                                    targetId: obj.id,
                                    memberId: m.playerId,
                                    title: t('assistantObjectivesView.card.removeMemberTitle'),
                                    message: t('assistantObjectivesView.card.removeMemberMessage', {
                                      player: m.playerName,
                                      group: obj.groupLabel,
                                    }),
                                    confirmLabel: t('assistantObjectivesView.card.removeMemberConfirm'),
                                    isDestructive: true,
                                  })
                                }
                                title={t('assistantObjectivesView.card.removeMemberTooltip')}
                                className="text-[var(--app-text-muted)] hover:text-rose-500 ml-0.5 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="text-[11px] text-[var(--app-text-secondary)] pt-1 border-t border-[var(--app-border)] break-words">
                    <span className="text-[var(--app-text-muted)]">{t('assistantObjectivesView.card.ruleLabel')}</span> {ruleSummary}
                  </div>
                </div>

                {/* Progress Bar & Tiers */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between text-xs tabular-nums">
                    <span className="text-[var(--app-text-muted)] font-medium">
                      {t('assistantObjectivesView.card.recordedProgress')}
                    </span>
                    <span className="text-sm font-black text-[var(--app-text)]">
                      {formatMetricNumber(prog.totalProgress)} /{' '}
                      {formatMetricNumber(prog.highestTarget)}
                    </span>
                  </div>

                  <div className="relative">
                    <AnimatedProgressBar
                      value={pct}
                      max={100}
                      tone={
                        prog.allTiersCompleted
                          ? 'success'
                          : prog.anyTierAchieved
                          ? 'info'
                          : 'club'
                      }
                      heightClass="h-3"
                    />
                    {prog.sortedTiers.map((tier) => {
                      if (prog.highestTarget <= 0) return null;
                      const markerPct = Math.min(
                        100,
                        (tier.targetValue / prog.highestTarget) * 100
                      );
                      return (
                        <div
                          key={tier.id}
                          style={{ left: `${markerPct}%` }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[var(--app-text)]/40 pointer-events-none"
                          title={t('assistantObjectivesView.card.targetTitle', {
                            target: formatMetricNumber(tier.targetValue),
                            reward: tier.rewardText,
                          })}
                        />
                      );
                    })}
                  </div>

                  {/* Tier List Badges */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {prog.sortedTiers.map((tier, idx) => {
                      const reached = prog.totalProgress + 1e-9 >= tier.targetValue;
                      const isHighest =
                        prog.highestAchievedTier?.id === tier.id;
                      return (
                        <div
                          key={tier.id}
                          className={`px-2 py-1 rounded-lg border text-[11px] flex items-center gap-1.5 tabular-nums ${
                            isHighest
                              ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200 font-bold'
                              : reached
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                          }`}
                        >
                          <span className="font-bold">
                            T{idx + 1}: {formatMetricNumber(tier.targetValue)}
                          </span>
                          {tier.rewardText && (
                            <span className="truncate max-w-[160px]" title={tier.rewardText}>
                              • {tier.rewardText}
                            </span>
                          )}
                          {reached && <Check className="w-3 h-3 text-emerald-500 shrink-0" />}
                        </div>
                      );
                    })}
                  </div>

                  {obj.penaltyText && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-300 break-words">
                      <span className="font-semibold">{t('assistantObjectivesView.card.penaltyLabel')}</span>{' '}
                      {obj.penaltyText}
                    </div>
                  )}
                </div>

                {/* Dates & Notes */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)] pt-1 border-t border-[var(--app-border)] tabular-nums">
                  <span>
                    {t('assistantObjectivesView.card.startLabel')}{' '}
                    <strong className="text-[var(--app-text)]">
                      {formatShortIdDate(obj.startDate)}
                    </strong>
                  </span>
                  <span>
                    {t('assistantObjectivesView.card.deadlineLabel')}{' '}
                    <strong className={overdue ? 'text-amber-600 dark:text-amber-300' : 'text-[var(--app-text)]'}>
                      {formatAssistantObjectiveDeadline(obj, t)}
                    </strong>
                  </span>
                </div>
                {obj.notes && (
                  <div className="text-[11px] text-[var(--app-text-muted)] italic break-words">
                    {t('assistantObjectivesView.card.notes', { notes: obj.notes })}
                  </div>
                )}

                {/* Group Contribution Breakdown */}
                {obj.targetType === 'GROUP' && (
                  <div className="border border-[var(--app-border)] rounded-xl bg-[var(--app-surface-2)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBreakdownIds((prev) => ({
                          ...prev,
                          [obj.id]: !prev[obj.id],
                        }))
                      }
                      className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)] cursor-pointer"
                    >
                      <span>
                        {t('assistantObjectivesView.card.contributionBreakdown', {
                          count: prog.memberContributions.length,
                        })}
                      </span>
                      {isBreakdownOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--app-text-muted)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--app-text-muted)]" />
                      )}
                    </button>
                    {isBreakdownOpen && (
                      <div className="border-t border-[var(--app-border)]">
                        {/* Mobile cards (< 768px) */}
                        <div className="md:hidden divide-y divide-[var(--app-border)]">
                          {prog.memberContributions.map((mc) => (
                            <div
                              key={mc.playerId}
                              className="p-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <PlayerAvatar name={mc.playerName} size="xs" />
                                  <span className="font-bold text-[var(--club-accent-text)] shrink-0">
                                    {mc.playerPosition}
                                  </span>
                                  <span className="font-semibold text-[var(--app-text)] truncate" title={mc.playerName}>
                                    {mc.playerName}
                                  </span>
                                </div>
                                {obj.minMemberContributionForReward !== null && (
                                  <div className="mt-1">
                                    {mc.meetsMinForReward ? (
                                      <StatusBadge tone="success">
                                        {t('assistantObjectivesView.card.meetsRequirement')}
                                      </StatusBadge>
                                    ) : (
                                      <StatusBadge tone="warning">
                                        {t('assistantObjectivesView.card.insufficientContribution')}
                                      </StatusBadge>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="text-right tabular-nums shrink-0">
                                <div className="font-bold text-[var(--app-text)]">
                                  {formatMetricNumber(mc.total)}
                                </div>
                                <div className="text-[10px] text-[var(--app-text-muted)]">
                                  {t('assistantObjectivesView.card.percentOfGroup', {
                                    percent: mc.percentOfGroup,
                                  })}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Desktop table (>= 768px) */}
                        <ScrollableTableContainer className="hidden md:block">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-[var(--app-surface)] text-[var(--app-text-muted)]">
                              <tr>
                                <th className="py-1.5 px-3">{t('common.player')}</th>
                                <th className="py-1.5 px-2 text-right">
                                  {t('assistantObjectivesView.card.contributionHeader')}
                                </th>
                                <th className="py-1.5 px-2 text-right">
                                  {t('assistantObjectivesView.card.percentGroupHeader')}
                                </th>
                                {obj.minMemberContributionForReward !== null && (
                                  <th className="py-1.5 px-3 text-right">
                                    {t('assistantObjectivesView.card.rewardRequirementHeader')}
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--app-border)]">
                              {prog.memberContributions.map((mc) => (
                                <tr key={mc.playerId} className="text-[var(--app-text-secondary)]">
                                  <td className="py-1.5 px-3">
                                    <div className="flex items-center gap-1.5">
                                      <PlayerAvatar name={mc.playerName} size="xs" />
                                      <span className="font-bold text-[var(--club-accent-text)]">
                                        {mc.playerPosition}
                                      </span>
                                      <span className="text-[var(--app-text)]">{mc.playerName}</span>
                                    </div>
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-bold text-[var(--app-text)] tabular-nums">
                                    {formatMetricNumber(mc.total)}
                                  </td>
                                  <td className="py-1.5 px-2 text-right text-[var(--app-text-muted)] tabular-nums">
                                    {mc.percentOfGroup}%
                                  </td>
                                  {obj.minMemberContributionForReward !== null && (
                                    <td className="py-1.5 px-3 text-right">
                                      {mc.meetsMinForReward ? (
                                        <StatusBadge tone="success">
                                          {t('assistantObjectivesView.card.meetsShort')}
                                        </StatusBadge>
                                      ) : (
                                        <StatusBadge tone="warning">
                                          {t('assistantObjectivesView.card.insufficientContribution')}
                                        </StatusBadge>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </ScrollableTableContainer>
                      </div>
                    )}
                  </div>
                )}

                {/* Decision Warning + Close / Auto-Close Footer */}
                {allowManualObjectiveDetermination ? (
                  <>
                    {needsDecision && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-bold">
                              {t('assistantObjectivesView.decision.title')}
                            </div>
                            <div className="text-[11px]">
                              {prog.allTiersCompleted
                                ? t('assistantObjectivesView.decision.allTiersHint')
                                : overdue
                                ? prog.anyTierAchieved
                                  ? t('assistantObjectivesView.decision.overdueAchieved')
                                  : t('assistantObjectivesView.decision.overdueFailed')
                                : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openCloseObjectiveModal(obj)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                        >
                          {t('assistantObjectivesView.decision.closeButton')}
                        </button>
                      </div>
                    )}

                    {obj.status === 'ACTIVE' && !needsDecision && (
                      <div className="flex justify-end pt-1">
                        <AppButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openCloseObjectiveModal(obj)}
                        >
                          {t('assistantObjectivesView.decision.closeButton')}
                        </AppButton>
                      </div>
                    )}
                  </>
                ) : (
                  obj.status === 'ACTIVE' && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        title={t('assistantObjectivesView.card.autoMeasureTitle')}
                        className="px-2.5 py-1 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px] font-semibold text-sky-600 dark:text-sky-300"
                      >
                        {t('ownerObjectives.card.autoClosure')}
                      </span>
                      <AppButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving || isAutoLocked}
                        onClick={() =>
                          setConfirmState({
                            isOpen: true,
                            type: 'CANCEL_OBJECTIVE',
                            targetId: obj.id,
                            title: t('ownerObjectives.confirm.cancelTitle'),
                            message: t('assistantObjectivesView.confirm.cancelMessage', {
                              title: obj.title,
                            }),
                            confirmLabel: t('ownerObjectives.confirm.cancelButton'),
                            isDestructive: true,
                          })
                        }
                        title={
                          isAutoLocked
                            ? t('ownerObjectives.card.autoCancelLockedTitle')
                            : t('assistantObjectivesView.card.cancelObjectiveTitle')
                        }
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{t('ownerObjectives.actions.cancelButton')}</span>
                      </AppButton>
                    </div>
                  )
                )}

                {obj.status !== 'ACTIVE' && obj.completedGameDate && (
                  <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    {t('assistantObjectivesView.card.closedOnPrefix')}{' '}
                    <strong className="text-[var(--app-text)]">
                      {formatShortIdDate(obj.completedGameDate)}
                    </strong>{' '}
                    ({obj.completedSeasonYear})
                  </div>
                )}
                </div>
              </StaggerItem>
            );
          })}
          </div>

          <LoadMoreControls
            totalCount={filteredAndSortedObjectives.length}
            visibleCount={visibleObjectivesCount}
            step={20}
            onLoadMore={() => setVisibleObjectivesCount((c) => c + 20)}
            itemLabel={t('ownerObjectives.list.itemLabel')}
          />
        </div>
      )}

      {/* Claims & Penalties Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Perlu diklaim */}
        <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-[var(--app-text)] tabular-nums">
                {t('ownerObjectives.claims.toClaim', { count: pendingRewards.length })}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCompletedClaims((p) => !p)}
                className="text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text)] underline cursor-pointer tabular-nums"
              >
                {showCompletedClaims
                  ? t('assistantObjectivesView.claims.hideCompleted')
                  : t('assistantObjectivesView.claims.showCompletedCount', {
                      count: completedRewards.length,
                    })}
              </button>
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={pendingRewards.length === 0}
                onClick={() =>
                  handleCopyList(
                    pendingRewards.map(formatClaimLine),
                    'REWARD'
                  )
                }
              >
                {copiedRewards ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copiedRewards
                    ? t('assistantObjectivesView.claims.copied')
                    : t('assistantObjectivesView.claims.copyList')}
                </span>
              </AppButton>
            </div>
          </div>

          {pendingRewards.length === 0 &&
          (!showCompletedClaims || completedRewards.length === 0) ? (
            <p className="text-xs text-[var(--app-text-muted)] italic">
              {t('assistantObjectivesView.claims.noRewards')}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {[
                ...pendingRewards,
                ...(showCompletedClaims ? completedRewards : []),
              ].map((entry) => (
                <label
                  key={entry.claim.id}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    entry.claim.isClaimed
                      ? 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)] line-through opacity-70'
                      : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text)] hover:border-emerald-500/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={entry.claim.isClaimed}
                    onChange={() =>
                      handleToggleRewardClaim(entry.objectiveId, entry.claim.id)
                    }
                    className="mt-0.5 w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold break-words">{formatClaimLine(entry)}</div>
                    <div className="text-[10px] text-[var(--app-text-muted)] no-underline break-words">
                      {entry.objectiveTitle}
                      {entry.sponsorName ? ` • ${entry.sponsorName}` : ''}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Perlu diterapkan */}
        <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              <h2 className="text-sm font-bold text-[var(--app-text)] tabular-nums">
                {t('ownerObjectives.claims.toApply', { count: pendingPenalties.length })}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCompletedClaims((p) => !p)}
                className="text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text)] underline cursor-pointer tabular-nums"
              >
                {showCompletedClaims
                  ? t('assistantObjectivesView.claims.hideCompleted')
                  : t('assistantObjectivesView.claims.showCompletedCount', {
                      count: completedPenalties.length,
                    })}
              </button>
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={pendingPenalties.length === 0}
                onClick={() =>
                  handleCopyList(
                    pendingPenalties.map(formatPenaltyLine),
                    'PENALTY'
                  )
                }
              >
                {copiedPenalties ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copiedPenalties
                    ? t('assistantObjectivesView.claims.copied')
                    : t('assistantObjectivesView.claims.copyList')}
                </span>
              </AppButton>
            </div>
          </div>

          {pendingPenalties.length === 0 &&
          (!showCompletedClaims || completedPenalties.length === 0) ? (
            <p className="text-xs text-[var(--app-text-muted)] italic">
              {t('assistantObjectivesView.claims.noPenalties')}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {[
                ...pendingPenalties,
                ...(showCompletedClaims ? completedPenalties : []),
              ].map((entry) => (
                <label
                  key={entry.penalty.id}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                    entry.penalty.isApplied
                      ? 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)] line-through opacity-70'
                      : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text)] hover:border-rose-500/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={entry.penalty.isApplied}
                    onChange={() =>
                      handleTogglePenaltyApplication(
                        entry.objectiveId,
                        entry.penalty.id
                      )
                    }
                    className="mt-0.5 w-4 h-4 accent-rose-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold break-words">{formatPenaltyLine(entry)}</div>
                    <div className="text-[10px] text-[var(--app-text-muted)] no-underline break-words">
                      {entry.objectiveTitle}
                      {entry.sponsorName ? ` • ${entry.sponsorName}` : ''}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Match History & Status History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Riwayat Pertandingan */}
        <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-bold text-[var(--app-text)] tabular-nums">
                {t('assistantObjectivesView.history.matchTitle', {
                  count: matches.length,
                })}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {matches.length > 0 && (
                <>
                  <div className="hidden md:block">
                    <TableDensityControl density={assistantDensity} onChange={setAssistantDensity} />
                  </div>
                  <div className="hidden md:block">
                    <ColumnVisibilityControl
                      columns={assistantMatchColumns}
                      isVisible={isMatchColVisible}
                      onToggle={toggleMatchCol}
                      onReset={resetMatchCols}
                      hiddenCount={hiddenMatchColsCount}
                    />
                  </div>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingMatch(null);
                  setIsMatchModalOpen(true);
                }}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {t('assistantObjectivesView.history.recordMatch')}
              </button>
            </div>
          </div>

          {matches.length === 0 ? (
            <p className="text-xs text-[var(--app-text-muted)] italic">
              {t('assistantObjectivesView.history.noMatches')}
            </p>
          ) : (() => {
            const sortedMatches = [...matches].sort((a, b) =>
              b.matchDate.localeCompare(a.matchDate)
            );
            const pagedMatches = sortedMatches.slice(0, visibleMatchesCount);
            return (
              <div className="space-y-3">
                {/* Mobile cards (< 768px) */}
                <div className="md:hidden space-y-2">
                  {pagedMatches.map((m, idx) => (
                    <StaggerItem key={m.id} index={idx}>
                      <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-start justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div
                            className="font-bold text-[var(--app-text)] truncate tabular-nums"
                            title={`${formatShortIdDate(m.matchDate)}${m.opponent ? ` vs ${m.opponent}` : ''}`}
                          >
                            {formatShortIdDate(m.matchDate)}
                            {m.opponent ? ` vs ${m.opponent}` : ''}
                          </div>
                          <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                            {t('assistantObjectivesView.history.matchMeta', {
                              season: m.seasonYear || '-',
                              count: m.playerRows.length,
                            })}
                          </div>
                        </div>
                        <ResponsiveActionMenu
                          ariaLabel={t('assistantObjectivesView.history.matchActionsAria', {
                            date: formatShortIdDate(m.matchDate),
                          })}
                          items={[
                            {
                              id: 'edit-match',
                              label: t('assistantObjectivesView.history.editMatch'),
                              icon: <Edit2 className="w-3.5 h-3.5" />,
                              onClick: () => {
                                setEditingMatch(m);
                                setIsMatchModalOpen(true);
                              },
                            },
                            {
                              id: 'delete-match',
                              label: t('assistantObjectivesView.history.deleteMatch'),
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              onClick: () =>
                                setConfirmState({
                                  isOpen: true,
                                  type: 'DELETE_MATCH',
                                  targetId: m.id,
                                  title: t('assistantObjectivesView.history.deleteMatchTitle'),
                                  message: t('assistantObjectivesView.history.deleteMatchMessage', {
                                    date: formatShortIdDate(m.matchDate),
                                  }),
                                  confirmLabel: t('common.delete'),
                                  isDestructive: true,
                                }),
                              tone: 'danger',
                            },
                          ]}
                        />
                      </div>
                    </StaggerItem>
                  ))}
                </div>

                {/* Desktop table (>= 768px) */}
                <ScrollableTableContainer className="hidden md:block">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                        {isMatchColVisible('matchDate') && (
                          <th className="py-2 px-3">
                            {t('assistantObjectivesView.columns.matchDateOpponent')}
                          </th>
                        )}
                        {isMatchColVisible('seasonYear') && (
                          <th className="py-2 px-3">{t('ownerObjectives.columns.season')}</th>
                        )}
                        {isMatchColVisible('playersCount') && (
                          <th className="py-2 px-3 text-right">{t('common.player')}</th>
                        )}
                        {isMatchColVisible('actions') && (
                          <th className="py-2 px-3 text-right">
                            {t('assistantObjectivesView.columns.actions')}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)]">
                      {pagedMatches.map((m) => (
                        <tr
                          key={m.id}
                          className="text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]/40 transition-colors"
                        >
                          {isMatchColVisible('matchDate') && (
                            <td className={`${assCell} font-semibold text-[var(--app-text)] tabular-nums`}>
                              {formatShortIdDate(m.matchDate)}
                              {m.opponent ? ` vs ${m.opponent}` : ''}
                            </td>
                          )}
                          {isMatchColVisible('seasonYear') && (
                            <td className={`${assCell} tabular-nums`}>
                              {m.seasonYear || '-'}
                            </td>
                          )}
                          {isMatchColVisible('playersCount') && (
                            <td className={`${assCell} text-right tabular-nums`}>
                              {t('assistantObjectivesView.history.playersCount', {
                                count: m.playerRows.length,
                              })}
                            </td>
                          )}
                          {isMatchColVisible('actions') && (
                            <td className={`${assCell} text-right`}>
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMatch(m);
                                    setIsMatchModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
                                  title={t('assistantObjectivesView.history.editMatchTitle')}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmState({
                                      isOpen: true,
                                      type: 'DELETE_MATCH',
                                      targetId: m.id,
                                      title: t('assistantObjectivesView.history.deleteMatchTitle'),
                                      message: t('assistantObjectivesView.history.deleteMatchMessage', {
                                        date: formatShortIdDate(m.matchDate),
                                      }),
                                      confirmLabel: t('common.delete'),
                                      isDestructive: true,
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                  title={t('assistantObjectivesView.history.deleteMatchTooltip')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableTableContainer>

                <LoadMoreControls
                  totalCount={sortedMatches.length}
                  visibleCount={visibleMatchesCount}
                  step={20}
                  onLoadMore={() => setVisibleMatchesCount((c) => c + 20)}
                  itemLabel={t('assistantObjectivesView.history.matchItemLabel')}
                />
              </div>
            );
          })()}
        </div>

        {/* Riwayat Perubahan Status */}
        <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--club-accent-text)]" />
              <h2 className="text-sm font-bold text-[var(--app-text)] tabular-nums">
                {t('assistantObjectivesView.history.statusTitle', {
                  count: statusHistory.length,
                })}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {statusHistory.length > 0 && (
                <>
                  <div className="hidden md:block">
                    <ColumnVisibilityControl
                      columns={assistantStatusColumns}
                      isVisible={isStatusColVisible}
                      onToggle={toggleStatusCol}
                      onReset={resetStatusCols}
                      hiddenCount={hiddenStatusColsCount}
                    />
                  </div>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setConfirmState({
                        isOpen: true,
                        type: 'UNDO_STATUS',
                        title: t('ownerObjectives.history.undoStatusTitle'),
                        message: t('assistantObjectivesView.history.undoStatusMessage', {
                          title: statusHistory[0].objectiveTitle,
                          from: objectiveStatusLabel(statusHistory[0].newStatus),
                          to: objectiveStatusLabel(statusHistory[0].previousStatus),
                        }),
                        confirmLabel: t('assistantObjectivesView.history.undoConfirm'),
                      })
                    }
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('assistantObjectivesView.history.undoConfirm')}</span>
                  </AppButton>
                </>
              )}
            </div>
          </div>

          {statusHistory.length === 0 ? (
            <p className="text-xs text-[var(--app-text-muted)] italic">
              {t('assistantObjectivesView.history.noStatusHistory')}
            </p>
          ) : (() => {
            const pagedStatus = statusHistory.slice(0, visibleStatusHistoryCount);
            return (
              <div className="space-y-3">
                {/* Mobile cards (< 768px) */}
                <div className="md:hidden space-y-2">
                  {pagedStatus.map((sh, idx) => (
                    <StaggerItem key={sh.id} index={idx}>
                      <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div
                            className="font-bold text-[var(--app-text)] truncate"
                            title={sh.objectiveTitle}
                          >
                            {sh.objectiveTitle}
                          </div>
                          <div className="text-[11px] text-[var(--app-text-muted)]">
                            {objectiveStatusLabel(sh.previousStatus)} →{' '}
                            <strong className="text-[var(--app-text)]">
                              {objectiveStatusLabel(sh.newStatus)}
                            </strong>
                          </div>
                        </div>
                        <div className="text-[11px] text-[var(--app-text-muted)] text-right shrink-0 tabular-nums">
                          <div>{formatShortIdDate(sh.gameDate)}</div>
                          <div>{sh.seasonYear}</div>
                        </div>
                      </div>
                    </StaggerItem>
                  ))}
                </div>

                {/* Desktop table (>= 768px) */}
                <ScrollableTableContainer className="hidden md:block">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                        {isStatusColVisible('objective') && (
                          <th className="py-2 px-3">{t('ownerObjectives.columns.objective')}</th>
                        )}
                        {isStatusColVisible('transition') && (
                          <th className="py-2 px-3">
                            {t('assistantObjectivesView.columns.statusChange')}
                          </th>
                        )}
                        {isStatusColVisible('gameDate') && (
                          <th className="py-2 px-3">{t('ownerObjectives.columns.gameDate')}</th>
                        )}
                        {isStatusColVisible('seasonYear') && (
                          <th className="py-2 px-3 text-right">
                            {t('ownerObjectives.columns.season')}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)]">
                      {pagedStatus.map((sh) => (
                        <tr
                          key={sh.id}
                          className="text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]/40 transition-colors"
                        >
                          {isStatusColVisible('objective') && (
                            <td className={`${assCell} font-semibold text-[var(--app-text)] break-words`}>
                              {sh.objectiveTitle}
                            </td>
                          )}
                          {isStatusColVisible('transition') && (
                            <td className={assCell}>
                              {objectiveStatusLabel(sh.previousStatus)} →{' '}
                              <strong className="text-[var(--app-text)]">
                                {objectiveStatusLabel(sh.newStatus)}
                              </strong>
                            </td>
                          )}
                          {isStatusColVisible('gameDate') && (
                            <td className={`${assCell} tabular-nums`}>
                              {formatShortIdDate(sh.gameDate)}
                            </td>
                          )}
                          {isStatusColVisible('seasonYear') && (
                            <td className={`${assCell} text-right tabular-nums`}>
                              {sh.seasonYear}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableTableContainer>

                <LoadMoreControls
                  totalCount={statusHistory.length}
                  visibleCount={visibleStatusHistoryCount}
                  step={20}
                  onLoadMore={() => setVisibleStatusHistoryCount((c) => c + 20)}
                  itemLabel={t('ownerObjectives.history.statusItemLabel')}
                />
              </div>
            );
          })()}
        </div>
      </div>

      {/* Modals */}
      <AssistantObjectiveFormModal
        isOpen={isObjectiveModalOpen}
        onClose={() => {
          setIsObjectiveModalOpen(false);
          setEditingObjective(null);
          setPrefillDraft(null);
        }}
        editingObjective={editingObjective}
        prefillDraft={prefillDraft}
        currentGameDate={currentGameDate}
        currentSeason={currentSeason}
        seasons={seasons}
        players={players}
        existingObjectives={objectives}
        settings={settings}
        saving={saving}
        onSave={handleSaveObjective}
        onSaveSponsorToList={handleSaveSponsorToList}
      />

      <AssistantMatchModal
        isOpen={isMatchModalOpen}
        onClose={() => {
          setIsMatchModalOpen(false);
          setEditingMatch(null);
        }}
        editingMatch={editingMatch}
        currentGameDate={currentGameDate}
        currentSeason={currentSeason}
        objectives={objectives}
        metricCatalog={settings.metricCatalog}
        players={players}
        saving={saving}
        onSave={handleSaveMatch}
      />

      {/* Close Objective Confirmation Modal with Recipient Preview */}
      {closeModalObj && (
        <ResponsiveModal
          isOpen={Boolean(closeModalObj)}
          onClose={() => setCloseModalObj(null)}
          closeDisabled={closeSaving}
          title={t('assistantObjectivesView.closeModal.title', {
            title: closeModalObj.title,
          })}
          subtitle={t('assistantObjectivesView.closeModal.subtitle')}
          icon={<CheckCircle2 className="w-4 h-4 text-[var(--club-accent-text)]" />}
          maxWidthClass="md:max-w-lg"
          footer={
            <>
              <AppButton
                type="button"
                variant="outline"
                size="md"
                onClick={() => setCloseModalObj(null)}
                disabled={closeSaving}
                className="w-full sm:w-auto"
              >
                {t('common.cancel')}
              </AppButton>
              <AppButton
                type="button"
                variant="primary"
                size="md"
                onClick={handleConfirmCloseObjective}
                disabled={closeSaving}
                className="w-full sm:w-auto"
              >
                {closeSaving
                  ? t('common.saving')
                  : t('assistantObjectivesView.closeModal.confirmButton')}
              </AppButton>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'SUCCEEDED',
                    label: t('ownerObjectives.status.succeeded'),
                    Icon: CheckCircle2,
                    activeClass:
                      'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300',
                  },
                  {
                    id: 'FAILED',
                    label: t('ownerObjectives.status.failed'),
                    Icon: XCircle,
                    activeClass:
                      'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300',
                  },
                  {
                    id: 'CANCELLED',
                    label: t('ownerObjectives.status.cancelled'),
                    Icon: Ban,
                    activeClass:
                      'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text)]',
                  },
                ] as const
              ).map(({ id, label, Icon, activeClass }) => {
                const isLockedCancel =
                  id === 'CANCELLED' &&
                  Boolean(closeModalObj.isAutoGenerated) &&
                  !allowCancelAutoObjectives;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={isLockedCancel}
                    onClick={() => {
                      if (!isLockedCancel) setCloseStatusChoice(id);
                    }}
                    title={
                      isLockedCancel
                        ? t('ownerObjectives.card.autoCancelLockedTitle')
                        : undefined
                    }
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      closeStatusChoice === id
                        ? activeClass
                        : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('assistantObjectivesView.closeModal.closingDate')}
              </label>
              <DatePicker
                value={closeGameDate}
                onChange={(iso) => setCloseGameDate(iso)}
                clearable={false}
                size="sm"
                label={t('assistantObjectivesView.closeModal.closingDate')}
              />
            </div>

            {/* Preview */}
            {closeModalPreview && (
              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2 text-xs">
                <div className="font-bold text-[var(--app-text)] tabular-nums">
                  {t('assistantObjectivesView.closeModal.previewTitle', {
                    progress: formatMetricNumber(
                      closeModalPreview.progress.totalProgress
                    ),
                  })}
                </div>

                {closeModalPreview.mode === 'SUCCEEDED' && (
                  <>
                    {closeModalPreview.claims.length === 0 ? (
                      <div className="text-amber-600 dark:text-amber-300 text-[11px]">
                        {t('assistantObjectivesView.closeModal.noAchievedTiers')}
                      </div>
                    ) : (
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          {t('assistantObjectivesView.closeModal.willEnterClaims')}
                        </div>
                        {closeModalPreview.claims.map((c) => (
                          <div key={c.id} className="text-[var(--app-text-secondary)] text-[11px] break-words">
                            • {c.playerName ? `${c.playerName}: ` : ''}
                            {c.text}
                          </div>
                        ))}
                      </div>
                    )}
                    {closeModalPreview.excludedMembers.length > 0 && (
                      <div className="pt-1.5 border-t border-[var(--app-border)] text-[11px] text-amber-600 dark:text-amber-300 break-words">
                        {t('assistantObjectivesView.closeModal.excludedMembers', {
                          members: closeModalPreview.excludedMembers
                            .map(
                              (m) =>
                                `${m.playerName} (${formatMetricNumber(m.total)})`
                            )
                            .join(', '),
                        })}
                      </div>
                    )}
                  </>
                )}

                {closeModalPreview.mode === 'FAILED' && (
                  <>
                    {closeModalPreview.penalties.length === 0 ? (
                      <div className="text-[var(--app-text-muted)] text-[11px]">
                        {t('assistantObjectivesView.closeModal.noPenalties')}
                      </div>
                    ) : (
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                          {t('assistantObjectivesView.closeModal.willEnterPenalties')}
                        </div>
                        {closeModalPreview.penalties.map((p) => (
                          <div key={p.id} className="text-[var(--app-text-secondary)] text-[11px] break-words">
                            • {p.playerName ? `${p.playerName}: ` : ''}
                            {p.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {closeModalPreview.mode === 'CANCELLED' && (
                  <div className="text-[var(--app-text-muted)] text-[11px]">
                    {t('assistantObjectivesView.closeModal.cancelledNote')}
                  </div>
                )}
              </div>
            )}
          </div>
        </ResponsiveModal>
      )}

      {/* Random Objective Preview Modal */}
      {isRandomModalOpen && randomDraft && (
        <ResponsiveModal
          isOpen={isRandomModalOpen}
          onClose={() => setIsRandomModalOpen(false)}
          title={randomDraft.title}
          subtitle={t('assistantObjectivesView.randomModal.subtitle')}
          icon={<Sparkles className="w-4 h-4 text-amber-500" />}
          maxWidthClass="md:max-w-lg"
          footer={
            <>
              <AppButton
                type="button"
                variant="outline"
                size="md"
                onClick={handleRerollRandom}
                className="w-full sm:w-auto"
              >
                <Dices className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('assistantObjectivesView.randomModal.reroll')}</span>
              </AppButton>
              <AppButton
                type="button"
                variant="secondary"
                size="md"
                onClick={handleEditRandomDraft}
                className="w-full sm:w-auto text-sky-700 dark:text-sky-300"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>{t('assistantObjectivesView.randomModal.editFirst')}</span>
              </AppButton>
              <AppButton
                type="button"
                variant="primary"
                size="md"
                onClick={handleAcceptRandomDraft}
                disabled={saving}
                className="w-full sm:w-auto"
              >
                {saving
                  ? t('common.saving')
                  : t('assistantObjectivesView.randomModal.accept')}
              </AppButton>
            </>
          }
        >
          <div className="space-y-4">
            {randomError && (
              <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
                <span className="break-words">{randomError}</span>
              </AppAlert>
            )}

            {/* Editable Sponsor Field + Acak ulang sponsor saja */}
            <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
              <label className="block text-[11px] font-semibold text-[var(--app-text-secondary)]">
                {t('assistantObjectivesView.randomModal.sponsorLabel')}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    value={randomDraft.sponsorName}
                    onFocus={() => setShowRandomSponsorSuggestions(true)}
                    onBlur={() => {
                      window.setTimeout(
                        () => setShowRandomSponsorSuggestions(false),
                        150
                      );
                    }}
                    onChange={(e) => {
                      setRandomDraft({
                        ...randomDraft,
                        sponsorName: e.target.value,
                      });
                      setShowRandomSponsorSuggestions(true);
                    }}
                    placeholder={t('assistantObjectivesView.randomModal.sponsorPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                  {showRandomSponsorSuggestions && (() => {
                    const combined = Array.from(
                      new Set([
                        ...getAllUsedSponsorNames(objectives),
                        ...(settings.sponsors || []),
                      ])
                    ).filter(
                      (s) =>
                        s.toLowerCase().includes(randomDraft.sponsorName.trim().toLowerCase()) &&
                        s.toLowerCase() !== randomDraft.sponsorName.trim().toLowerCase()
                    );
                    if (combined.length === 0) return null;
                    return (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl shadow-xl max-h-36 overflow-y-auto divide-y divide-[var(--app-border)]">
                        {combined.slice(0, 10).map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setRandomDraft({ ...randomDraft, sponsorName: sp });
                              setShowRandomSponsorSuggestions(false);
                            }}
                            className="w-full text-left px-3 py-1.5 text-xs text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer"
                          >
                            {sp}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleRerollSponsorOnly}
                  className="text-amber-700 dark:text-amber-300 shrink-0"
                  title={t('assistantObjectivesView.randomModal.rerollSponsorTitle')}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t('assistantObjectivesView.randomModal.rerollSponsor')}</span>
                </AppButton>
              </div>
              <p className="text-[10px] text-[var(--app-text-muted)]">
                {t('assistantObjectiveForm.sponsor.note')}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5 text-xs">
              <div>
                <span className="text-[var(--app-text-muted)]">
                  {t('assistantObjectivesView.randomModal.targetLabel')}
                </span>{' '}
                {randomDraft.targetType === 'INDIVIDUAL' && randomDraft.player ? (
                  <strong className="text-[var(--app-text)]">
                    {randomDraft.player.position} • {randomDraft.player.name}
                  </strong>
                ) : (
                  <div className="mt-1 space-y-1">
                    <strong className="text-indigo-600 dark:text-indigo-300">
                      {t('assistantObjectivesView.randomModal.groupTarget', {
                        label: randomDraft.groupLabel,
                        count: randomDraft.groupMembers.length,
                      })}
                    </strong>
                    <div className="flex flex-wrap gap-1">
                      {randomDraft.groupMembers.map((m) => (
                        <span
                          key={m.playerId}
                          className="px-2 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] text-[var(--app-text)]"
                        >
                          {m.playerPosition} • {m.playerName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="break-words">
                <span className="text-[var(--app-text-muted)]">
                  {t('assistantObjectivesView.card.ruleLabel')}
                </span>{' '}
                <span className="text-[var(--app-text)] font-medium">
                  {formatObjectiveRuleSummary(
                    {
                      ruleMode: randomDraft.template.ruleMode,
                      accumulationMetricName:
                        randomDraft.template.accumulationMetricName,
                      conditionGroups: randomDraft.template.conditionGroups,
                      targetType: randomDraft.targetType,
                      minQualifyingMembersPerMatch:
                        randomDraft.template.minQualifyingMembersPerMatch,
                    },
                    settings.metricCatalog,
                    t
                  )}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-[var(--app-text-muted)] block">
                  {t('assistantObjectivesView.randomModal.targetsRewards')}
                </span>
                {randomDraft.template.tiers.map((tier, idx) => (
                  <div
                    key={tier.id}
                    className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 tabular-nums"
                  >
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span className="break-words">
                      {t('assistantObjectivesView.randomModal.tierLine', {
                        index: idx + 1,
                        target: formatMetricNumber(tier.targetValue),
                        reward: tier.rewardText,
                      })}
                    </span>
                  </div>
                ))}
              </div>

              {randomDraft.template.penaltyText && (
                <div className="text-[11px] text-rose-600 dark:text-rose-300 break-words">
                  {t('assistantObjectivesView.randomModal.penaltyLine', {
                    penalty: randomDraft.template.penaltyText,
                  })}
                </div>
              )}
              <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                {t('assistantObjectivesView.randomModal.defaultPeriod', {
                  start: formatShortIdDate(currentGameDate),
                  season: currentSeason.seasonYear,
                })}
              </div>
            </div>
          </div>
        </ResponsiveModal>
      )}

      {/* Generic Confirm Modal */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleExecuteConfirm}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
      />
    </div>
  );
};
