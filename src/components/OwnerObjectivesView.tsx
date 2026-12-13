import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CareerSave,
  Season,
  OwnerObjectiveDeadlineType,
  OwnerObjectiveStatus,
  OwnerObjectiveCatalogItem,
  OwnerObjectiveRewardItem,
  OwnerObjectivePenaltyItem,
  OwnerObjective,
  OwnerTrustHistoryEntry,
  OwnerObjectiveStatusHistoryEntry,
  OwnerAchievementCatalogItem,
  OwnerAchievementScopeRule,
  OwnerObjectivesSettings,
  OwnerObjectivesData,
  DEFAULT_OWNER_OBJECTIVE_CATALOG,
  DEFAULT_OWNER_ACHIEVEMENT_CATALOG,
  DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS,
  DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS,
  DEFAULT_OWNER_ACHIEVEMENT_SCOPES,
  DEFAULT_OWNER_OBJECTIVES_SETTINGS,
} from '../types';
import {
  getOwnerObjectives,
  saveOwnerObjectives,
  getTrainingCenter,
  getEventInbox,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  appendAutoCloseEventsToInbox,
  autoCloseEligibleOwnerObjectives,
} from '../utils/eventEngine';
import { getEffectiveAgeReferenceDate, isValidIsoDate } from '../utils/age';
import { formatShortIdDate } from '../utils/medicalCenter';
import {
  clampTrustValue,
  getTrustPercent,
  getTrustZone,
  isObjectiveOverdue,
  formatObjectiveDeadline,
  getObjectiveDeadlineSortKey,
  OBJECTIVE_STATUS_LABELS,
  formatTrustDelta,
  resolveEffectiveObjectiveTrust,
  evaluateAchievementTiered,
  getUniqueAchievementTiers,
  getClosestAchievementAlternatives,
  inferTierNameFromPoints,
  calculateAchievementFinalPoints,
  AchievementConfidence,
} from '../utils/ownerObjectives';
import { DatePicker } from './DatePicker';
import { ConfirmModal } from './ConfirmModal';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
  AnimatedNumber,
  AnimatedProgressBar,
  AppAlert,
  AppButton,
  AppEmptyState,
  ColumnDef,
  ColumnVisibilityControl,
  LoadMoreControls,
  PageHeroBand,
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
import {
  Target,
  Plus,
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
  Settings,
  Gift,
  ShieldAlert,
  RotateCcw,
  X,
  Save,
  Loader2,
  Info,
  Calendar,
  SlidersHorizontal,
  ArrowUpDown,
  Gauge,
  Zap,
  Trophy,
  Sparkles,
  Search,
} from 'lucide-react';

const OWNER_STATUS_HISTORY_COLUMNS: ColumnDef[] = [
  { id: 'objective', label: 'Objektif', locked: true },
  { id: 'status', label: 'Status', defaultVisible: true },
  { id: 'gameDate', label: 'Tanggal Game', defaultVisible: true },
  { id: 'season', label: 'Musim', defaultVisible: true },
  { id: 'meter', label: 'Meter', defaultVisible: true },
];

const OWNER_TRUST_HISTORY_COLUMNS: ColumnDef[] = [
  { id: 'gameDate', label: 'Tanggal Game', locked: true },
  { id: 'reason', label: 'Objektif / Alasan', defaultVisible: true },
  { id: 'delta', label: 'Perubahan', defaultVisible: true },
  { id: 'newValue', label: 'Nilai Baru', defaultVisible: true },
];

interface OwnerObjectivesViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  externalGameDate?: string;
  dateSyncVersion?: number;
  onEventInboxUpdated?: (unreadCount: number) => void;
}

type StatusFilter = 'ACTIVE' | 'FINISHED' | 'ALL';
type SortOption = 'DATE_DESC' | 'DATE_ASC' | 'DEADLINE_ASC' | 'DEADLINE_DESC';

interface DraftRewardOrPenalty {
  id: string;
  categoryId: string;
  description: string;
  value: string;
  isClaimed?: boolean;
  claimedAt?: string | null;
  isApplied?: boolean;
  appliedAt?: string | null;
}

export const OwnerObjectivesView: React.FC<OwnerObjectivesViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  externalGameDate,
  dateSyncVersion,
  onEventInboxUpdated,
}) => {
  const fallbackGameDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  const [data, setData] = useState<OwnerObjectivesData | null>(null);
  const [currentGameDate, setCurrentGameDate] = useState<string>(fallbackGameDate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [allowCancelAutoObjectives, setAllowCancelAutoObjectives] = useState(false);
  const [allowManualObjectiveDetermination, setAllowManualObjectiveDetermination] =
    useState(false);
  const [limitRejectedMsg, setLimitRejectedMsg] = useState<string | null>(null);

  // Filters & Sorting
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [sortOption, setSortOption] = useState<SortOption>('DATE_DESC');
  const [objectiveSearch, setObjectiveSearch] = useState('');
  const debouncedObjectiveSearch = useDebouncedValue(objectiveSearch, 220);
  const [visibleObjectivesCount, setVisibleObjectivesCount] = useState(20);
  const [visibleStatusHistoryCount, setVisibleStatusHistoryCount] = useState(20);
  const [visibleTrustHistoryCount, setVisibleTrustHistoryCount] = useState(20);

  const {
    isVisible: isStatusColVisible,
    toggleColumn: toggleStatusCol,
    resetColumns: resetStatusCols,
    hiddenCount: hiddenStatusColsCount,
  } = useColumnVisibility('owner_status_history', OWNER_STATUS_HISTORY_COLUMNS);

  const {
    isVisible: isTrustColVisible,
    toggleColumn: toggleTrustCol,
    resetColumns: resetTrustCols,
    hiddenCount: hiddenTrustColsCount,
  } = useColumnVisibility('owner_trust_history', OWNER_TRUST_HISTORY_COLUMNS);

  const {
    density: ownerDensity,
    setDensity: setOwnerDensity,
    isCompact: isOwnerCompact,
  } = useTableDensity('owner_tables');

  // Inline progress draft edits per objective id
  const [progressDrafts, setProgressDrafts] = useState<Record<string, string>>({});

  // Manual claims / penalties display toggle + copy state
  const [showCompletedClaims, setShowCompletedClaims] = useState(false);
  const [copiedPendingList, setCopiedPendingList] = useState(false);

  // History sub-tab
  const [activeHistoryTab, setActiveHistoryTab] = useState<'STATUS' | 'TRUST'>('STATUS');

  // Settings panel visibility & drafts
  const [showSettings, setShowSettings] = useState(false);
  const [settingsMaxActiveInput, setSettingsMaxActiveInput] = useState('4');
  const [settingsTrustMinInput, setSettingsTrustMinInput] = useState('0');
  const [settingsTrustMaxInput, setSettingsTrustMaxInput] = useState('100');
  const [settingsDefaultTrustInput, setSettingsDefaultTrustInput] = useState('50');
  const [settingsDefaultTrustOnSuccessInput, setSettingsDefaultTrustOnSuccessInput] =
    useState('5');
  const [settingsDefaultTrustOnFailureInput, setSettingsDefaultTrustOnFailureInput] =
    useState('-5');
  const [settingsCatalogDraft, setSettingsCatalogDraft] = useState<
    OwnerObjectiveCatalogItem[]
  >(() => JSON.parse(JSON.stringify(DEFAULT_OWNER_OBJECTIVE_CATALOG)));
  const [newCatalogName, setNewCatalogName] = useState('');
  const [settingsAchCatalogDraft, setSettingsAchCatalogDraft] = useState<
    OwnerAchievementCatalogItem[]
  >(() => JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_CATALOG)));
  const [newAchKeyword, setNewAchKeyword] = useState('');
  const [newAchTierName, setNewAchTierName] = useState('Sedang');
  const [newAchPoints, setNewAchPoints] = useState('5');
  const [settingsPosDirsDraft, setSettingsPosDirsDraft] = useState<string[]>(() => [
    ...DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS,
  ]);
  const [newPosDirInput, setNewPosDirInput] = useState('');
  const [settingsNegDirsDraft, setSettingsNegDirsDraft] = useState<string[]>(() => [
    ...DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS,
  ]);
  const [newNegDirInput, setNewNegDirInput] = useState('');
  const [settingsScopesDraft, setSettingsScopesDraft] = useState<
    OwnerAchievementScopeRule[]
  >(() => JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_SCOPES)));
  const [newScopeName, setNewScopeName] = useState('');
  const [newScopeKeywords, setNewScopeKeywords] = useState('');
  const [newScopePosPoints, setNewScopePosPoints] = useState('6');
  const [newScopeNegPoints, setNewScopeNegPoints] = useState('-6');
  const [settingsAutoAiLowConfInput, setSettingsAutoAiLowConfInput] =
    useState(false);
  const [settingsAchAiMinInput, setSettingsAchAiMinInput] = useState('-30');
  const [settingsAchAiMaxInput, setSettingsAchAiMaxInput] = useState('30');
  const [settingsAchRepeatPercentInput, setSettingsAchRepeatPercentInput] =
    useState('50');
  const [settingsAchSeasonMaxPosInput, setSettingsAchSeasonMaxPosInput] =
    useState('');
  const [settingsAchSeasonMaxNegInput, setSettingsAchSeasonMaxNegInput] =
    useState('');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Manual Trust Adjustment Modal
  const [isTrustModalOpen, setIsTrustModalOpen] = useState(false);
  const [manualTrustInput, setManualTrustInput] = useState('50');
  const [manualTrustReason, setManualTrustReason] = useState('');
  const [manualTrustError, setManualTrustError] = useState<string | null>(null);
  const [trustSaving, setTrustSaving] = useState(false);

  // Report Achievement Modal
  const [isAchievementModalOpen, setIsAchievementModalOpen] = useState(false);
  const [achNameInput, setAchNameInput] = useState('');
  const [achDateInput, setAchDateInput] = useState(fallbackGameDate);
  const [achNotesInput, setAchNotesInput] = useState('');
  const [achEvaluationSource, setAchEvaluationSource] = useState<
    'TIER_MANUAL' | 'AI' | 'POINT_CORRECTION' | null
  >(null);
  const [achOverrideTierName, setAchOverrideTierName] = useState<string | null>(null);
  const [achOverridePoints, setAchOverridePoints] = useState<number | null>(null);
  const [achPointCorrectionOpen, setAchPointCorrectionOpen] = useState(false);
  const [achPointCorrectionInput, setAchPointCorrectionInput] = useState('');
  const [achAiLoading, setAchAiLoading] = useState(false);
  const [achAiStatus, setAchAiStatus] = useState<string | null>(null);
  const [achAiError, setAchAiError] = useState<string | null>(null);
  const [achAiSuggestion, setAchAiSuggestion] = useState<{
    tierName: string;
    points: number;
    reason: string;
    modelUsed?: string;
  } | null>(null);
  const [achAiConfirmed, setAchAiConfirmed] = useState(false);
  const [achAiReasonConfirmed, setAchAiReasonConfirmed] = useState('');
  const [achRememberInCatalog, setAchRememberInCatalog] = useState(false);
  const [achRememberKeyword, setAchRememberKeyword] = useState('');
  const [achSaving, setAchSaving] = useState(false);
  const [achModalError, setAchModalError] = useState<string | null>(null);
  const achAbortRef = useRef<AbortController | null>(null);
  const achUserCancelledRef = useRef(false);
  const achAutoAiTriggeredNameRef = useRef<string>('');

  // Add / Edit Objective Modal
  const [isObjectiveModalOpen, setIsObjectiveModalOpen] = useState(false);
  const [editingObjective, setEditingObjective] = useState<OwnerObjective | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [triggerReasonInput, setTriggerReasonInput] = useState('');
  const [givenDateInput, setGivenDateInput] = useState(fallbackGameDate);
  const [deadlineTypeInput, setDeadlineTypeInput] =
    useState<OwnerObjectiveDeadlineType>('NONE');
  const [deadlineSeasonYearInput, setDeadlineSeasonYearInput] = useState(
    currentSeason.seasonYear
  );
  const [deadlineSeasonStartInput, setDeadlineSeasonStartInput] = useState(
    currentSeason.seasonYear
  );
  const [deadlineSeasonEndInput, setDeadlineSeasonEndInput] = useState('');
  const [deadlineDateInput, setDeadlineDateInput] = useState(fallbackGameDate);
  const [hasProgressInput, setHasProgressInput] = useState(false);
  const [progressTargetInput, setProgressTargetInput] = useState('');
  const [progressCurrentInput, setProgressCurrentInput] = useState('0');
  const [progressUnitInput, setProgressUnitInput] = useState('');
  const [trustOnSuccessInput, setTrustOnSuccessInput] = useState('');
  const [trustOnFailureInput, setTrustOnFailureInput] = useState('');
  const [rewardsDraft, setRewardsDraft] = useState<DraftRewardOrPenalty[]>([]);
  const [penaltiesDraft, setPenaltiesDraft] = useState<DraftRewardOrPenalty[]>([]);
  const [objectiveSaving, setObjectiveSaving] = useState(false);
  const [objectiveModalError, setObjectiveModalError] = useState<string | null>(null);
  const [objectiveFieldErrors, setObjectiveFieldErrors] = useState<{
    title?: string;
    givenDate?: string;
    deadline?: string;
    progress?: string;
    trustSuccess?: string;
    trustFailure?: string;
  }>({});

  const modalScrollRef = useRef<HTMLDivElement | null>(null);

  // Confirm Dialog
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type:
      | 'STATUS_SUCCEEDED'
      | 'STATUS_FAILED'
      | 'STATUS_CANCELLED'
      | 'APPLY_OBJECTIVE_TRUST'
      | 'DELETE_OBJECTIVE'
      | 'UNDO_STATUS'
      | 'UNDO_TRUST';
    targetObjectiveId?: string;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    type: 'DELETE_OBJECTIVE',
    title: '',
    message: '',
    confirmLabel: 'Konfirmasi',
  });

  const syncSettingsDrafts = (s: OwnerObjectivesSettings) => {
    setSettingsMaxActiveInput(String(s.maxActiveObjectives));
    setSettingsTrustMinInput(String(s.trustMin));
    setSettingsTrustMaxInput(String(s.trustMax));
    setSettingsDefaultTrustInput(String(s.defaultTrustValue));
    setSettingsDefaultTrustOnSuccessInput(String(s.defaultTrustOnSuccess ?? 5));
    setSettingsDefaultTrustOnFailureInput(String(s.defaultTrustOnFailure ?? -5));
    setSettingsCatalogDraft(JSON.parse(JSON.stringify(s.itemCatalog)));
    setSettingsAchCatalogDraft(
      JSON.parse(
        JSON.stringify(
          s.achievementCatalog ?? DEFAULT_OWNER_ACHIEVEMENT_CATALOG
        )
      )
    );
    setSettingsPosDirsDraft([
      ...(s.achievementPositiveDirections ??
        DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS),
    ]);
    setSettingsNegDirsDraft([
      ...(s.achievementNegativeDirections ??
        DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS),
    ]);
    setSettingsScopesDraft(
      JSON.parse(
        JSON.stringify(
          s.achievementScopes ?? DEFAULT_OWNER_ACHIEVEMENT_SCOPES
        )
      )
    );
    setSettingsAutoAiLowConfInput(Boolean(s.achievementAutoAiOnLowConfidence));
    setSettingsAchAiMinInput(String(s.achievementAiMinPoints ?? -30));
    setSettingsAchAiMaxInput(String(s.achievementAiMaxPoints ?? 30));
    setSettingsAchRepeatPercentInput(String(s.achievementRepeatPercent ?? 50));
    setSettingsAchSeasonMaxPosInput(
      s.achievementSeasonMaxPositive !== null &&
        s.achievementSeasonMaxPositive !== undefined
        ? String(s.achievementSeasonMaxPositive)
        : ''
    );
    setSettingsAchSeasonMaxNegInput(
      s.achievementSeasonMaxNegative !== null &&
        s.achievementSeasonMaxNegative !== undefined
        ? String(s.achievementSeasonMaxNegative)
        : ''
    );
    setSettingsError(null);
  };

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      setLimitRejectedMsg(null);
      try {
        const [fetchedObj, fetchedTc, fetchedInbox] = await Promise.all([
          getOwnerObjectives(currentSave.id),
          getTrainingCenter(currentSave.id),
          getEventInbox(currentSave.id),
        ]);
        if (!mounted) return;

        setAllowCancelAutoObjectives(
          Boolean(fetchedInbox?.settings?.allowCancelAutoObjectives)
        );
        setAllowManualObjectiveDetermination(
          Boolean(fetchedInbox?.settings?.allowManualObjectiveDetermination)
        );

        const effectiveGameDate =
          fetchedTc?.settings?.currentGameDate &&
          isValidIsoDate(fetchedTc.settings.currentGameDate)
            ? fetchedTc.settings.currentGameDate.trim()
            : fallbackGameDate;
        setCurrentGameDate(effectiveGameDate);

        if (fetchedObj) {
          const autoRes = autoCloseEligibleOwnerObjectives({
            ownerData: fetchedObj,
            currentSeason,
            seasons,
            currentGameDate: effectiveGameDate,
          });
          if (autoRes.changed) {
            const savedClosed = await saveOwnerObjectives(
              currentSave.id,
              currentSave.userId,
              autoRes.ownerData
            );
            const inboxRes = await appendAutoCloseEventsToInbox(
              currentSave.id,
              currentSave.userId,
              autoRes.closedEvents
            );
            if (!mounted) return;
            setData(savedClosed);
            syncSettingsDrafts(savedClosed.settings);
            onEventInboxUpdated?.(inboxRes.unreadCount);
            showTempSuccess(
              `${autoRes.closedEvents.length} objektif owner terukur ditutup otomatis oleh sistem.`
            );
          } else {
            setData(fetchedObj);
            syncSettingsDrafts(fetchedObj.settings);
          }
        } else {
          const initial: OwnerObjectivesData = {
            id: 'data',
            saveId: currentSave.id,
            userId: currentSave.userId,
            trustValue: DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustValue,
            settings: JSON.parse(JSON.stringify(DEFAULT_OWNER_OBJECTIVES_SETTINGS)),
            objectives: [],
            trustHistory: [],
            statusHistory: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const saved = await saveOwnerObjectives(
            currentSave.id,
            currentSave.userId,
            initial
          );
          if (!mounted) return;
          setData(saved);
          syncSettingsDrafts(saved.settings);
        }
      } catch (err) {
        if (mounted) {
          setError(formatFirestoreError(err));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSave.userId, fallbackGameDate, currentSeason, seasons, onEventInboxUpdated]);

  useEffect(() => {
    if (externalGameDate && isValidIsoDate(externalGameDate)) {
      setCurrentGameDate(externalGameDate.trim());
    }
    if (!dateSyncVersion) return;
    let mounted = true;
    getOwnerObjectives(currentSave.id)
      .then((fresh) => {
        if (!mounted || !fresh) return;
        setData(fresh);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [externalGameDate, dateSyncVersion, currentSave.id]);

  const showTempSuccess = (msg: string) => {
    setSuccessMsg(msg);
    window.setTimeout(() => {
      setSuccessMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const persistData = async (nextData: OwnerObjectivesData): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveOwnerObjectives(
        currentSave.id,
        currentSave.userId,
        nextData
      );
      setData(saved);
      return true;
    } catch (err) {
      setError(formatFirestoreError(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Derived metrics
  const activeObjectives = useMemo(() => {
    if (!data) return [];
    return data.objectives.filter((o) => o.status === 'ACTIVE');
  }, [data]);

  const activeCount = activeObjectives.length;
  const maxActiveLimit = data?.settings.maxActiveObjectives ?? 4;

  useEffect(() => {
    if (activeCount < maxActiveLimit && limitRejectedMsg) {
      setLimitRejectedMsg(null);
    }
  }, [activeCount, maxActiveLimit, limitRejectedMsg]);

  const overdueObjectiveIds = useMemo(() => {
    const ids = new Set<string>();
    if (!data) return ids;
    for (const obj of data.objectives) {
      if (isObjectiveOverdue(obj, currentGameDate, currentSeason, seasons)) {
        ids.add(obj.id);
      }
    }
    return ids;
  }, [data, currentGameDate, currentSeason, seasons]);

  const succeededPendingRewards = useMemo(() => {
    if (!data) return [];
    const list: { objective: OwnerObjective; item: OwnerObjectiveRewardItem }[] = [];
    for (const obj of data.objectives) {
      if (obj.status !== 'SUCCEEDED') continue;
      for (const item of obj.rewards) {
        if (showCompletedClaims || !item.isClaimed) {
          list.push({ objective: obj, item });
        }
      }
    }
    return list;
  }, [data, showCompletedClaims]);

  const failedPendingPenalties = useMemo(() => {
    if (!data) return [];
    const list: { objective: OwnerObjective; item: OwnerObjectivePenaltyItem }[] = [];
    for (const obj of data.objectives) {
      if (obj.status !== 'FAILED') continue;
      for (const item of obj.penalties) {
        if (showCompletedClaims || !item.isApplied) {
          list.push({ objective: obj, item });
        }
      }
    }
    return list;
  }, [data, showCompletedClaims]);

  const unclaimedRewardsCount = useMemo(() => {
    if (!data) return 0;
    let count = 0;
    for (const obj of data.objectives) {
      if (obj.status !== 'SUCCEEDED') continue;
      for (const r of obj.rewards) {
        if (!r.isClaimed) count++;
      }
    }
    return count;
  }, [data]);

  const unappliedPenaltiesCount = useMemo(() => {
    if (!data) return 0;
    let count = 0;
    for (const obj of data.objectives) {
      if (obj.status !== 'FAILED') continue;
      for (const p of obj.penalties) {
        if (!p.isApplied) count++;
      }
    }
    return count;
  }, [data]);

  const filteredAndSortedObjectives = useMemo(() => {
    if (!data) return [];
    const query = debouncedObjectiveSearch.trim().toLowerCase();
    const filtered = data.objectives.filter((obj) => {
      if (statusFilter === 'ACTIVE' && obj.status !== 'ACTIVE') return false;
      if (statusFilter === 'FINISHED' && obj.status === 'ACTIVE') return false;
      if (query) {
        const hay = `${obj.title} ${obj.description || ''} ${obj.triggerReason || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortOption === 'DATE_DESC') {
        const dateCmp = (b.givenDate || '').localeCompare(a.givenDate || '');
        if (dateCmp !== 0) return dateCmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      if (sortOption === 'DATE_ASC') {
        const dateCmp = (a.givenDate || '').localeCompare(b.givenDate || '');
        if (dateCmp !== 0) return dateCmp;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      }
      if (sortOption === 'DEADLINE_ASC') {
        const keyA = getObjectiveDeadlineSortKey(a);
        const keyB = getObjectiveDeadlineSortKey(b);
        const cmp = keyA.localeCompare(keyB);
        if (cmp !== 0) return cmp;
        return (b.givenDate || '').localeCompare(a.givenDate || '');
      }
      // DEADLINE_DESC
      const keyA = getObjectiveDeadlineSortKey(a);
      const keyB = getObjectiveDeadlineSortKey(b);
      const cmp = keyB.localeCompare(keyA);
      if (cmp !== 0) return cmp;
      return (b.givenDate || '').localeCompare(a.givenDate || '');
    });
  }, [data, statusFilter, sortOption, debouncedObjectiveSearch]);

  const appliedTrustObjectiveIds = useMemo(() => {
    const ids = new Set<string>();
    if (!data) return ids;
    for (const th of data.trustHistory) {
      if (
        th.objectiveId &&
        th.sourceType === 'OBJECTIVE_STATUS' &&
        th.delta !== 0
      ) {
        ids.add(th.objectiveId);
      }
    }
    return ids;
  }, [data]);

  // Trust meter display calculations
  const trustMin = data?.settings.trustMin ?? 0;
  const trustMax = data?.settings.trustMax ?? 100;
  const trustValue = data?.trustValue ?? 50;
  const trustPercent = getTrustPercent(trustValue, trustMin, trustMax);
  const trustZone = getTrustZone(trustPercent);

  // ==========================================
  // MODAL: TAMBAH / EDIT OBJEKTIF
  // ==========================================
  const openAddObjectiveModal = () => {
    if (!data) return;
    if (activeCount >= maxActiveLimit) {
      setLimitRejectedMsg(
        `Batas ${maxActiveLimit} objektif aktif tercapai. Selesaikan atau batalkan salah satu dulu`
      );
      return;
    }

    setLimitRejectedMsg(null);
    setEditingObjective(null);
    setTitleInput('');
    setDescriptionInput('');
    setTriggerReasonInput('');
    setGivenDateInput(currentGameDate);
    setDeadlineTypeInput('NONE');
    setDeadlineSeasonYearInput(currentSeason.seasonYear);
    setDeadlineSeasonStartInput(currentSeason.seasonYear);
    setDeadlineSeasonEndInput('');
    setDeadlineDateInput(currentGameDate);
    setHasProgressInput(false);
    setProgressTargetInput('');
    setProgressCurrentInput('0');
    setProgressUnitInput('');
    setTrustOnSuccessInput('');
    setTrustOnFailureInput('');
    setRewardsDraft([]);
    setPenaltiesDraft([]);
    setObjectiveSaving(false);
    setObjectiveModalError(null);
    setObjectiveFieldErrors({});
    setIsObjectiveModalOpen(true);
    window.setTimeout(() => modalScrollRef.current?.scrollTo({ top: 0 }), 0);
  };

  const openEditObjectiveModal = (obj: OwnerObjective) => {
    if (!data) return;
    setLimitRejectedMsg(null);
    setEditingObjective(obj);
    setTitleInput(obj.title);
    setDescriptionInput(obj.description || '');
    setTriggerReasonInput(obj.triggerReason || '');
    setGivenDateInput(obj.givenDate || currentGameDate);
    setDeadlineTypeInput(obj.deadlineType || 'NONE');
    setDeadlineSeasonYearInput(obj.deadlineSeasonYear || currentSeason.seasonYear);
    setDeadlineSeasonStartInput(obj.deadlineSeasonStart || currentSeason.seasonYear);
    setDeadlineSeasonEndInput(obj.deadlineSeasonEnd || '');
    setDeadlineDateInput(obj.deadlineDate || currentGameDate);
    setHasProgressInput(Boolean(obj.hasProgress && obj.progressTarget !== null));
    setProgressTargetInput(
      obj.progressTarget !== null && obj.progressTarget !== undefined
        ? String(obj.progressTarget)
        : ''
    );
    setProgressCurrentInput(String(obj.progressCurrent ?? 0));
    setProgressUnitInput(obj.progressUnit || '');
    setTrustOnSuccessInput(
      obj.trustOnSuccess !== null && obj.trustOnSuccess !== undefined
        ? String(obj.trustOnSuccess)
        : ''
    );
    setTrustOnFailureInput(
      obj.trustOnFailure !== null && obj.trustOnFailure !== undefined
        ? String(obj.trustOnFailure)
        : ''
    );
    setRewardsDraft(
      obj.rewards.map((r) => ({
        id: r.id,
        categoryId: r.categoryId || (data.settings.itemCatalog[0]?.id ?? ''),
        description: r.description,
        value: r.value || '',
        isClaimed: r.isClaimed,
        claimedAt: r.claimedAt,
      }))
    );
    setPenaltiesDraft(
      obj.penalties.map((p) => ({
        id: p.id,
        categoryId: p.categoryId || (data.settings.itemCatalog[0]?.id ?? ''),
        description: p.description,
        value: p.value || '',
        isApplied: p.isApplied,
        appliedAt: p.appliedAt,
      }))
    );
    setObjectiveSaving(false);
    setObjectiveModalError(null);
    setObjectiveFieldErrors({});
    setIsObjectiveModalOpen(true);
    window.setTimeout(() => modalScrollRef.current?.scrollTo({ top: 0 }), 0);
  };

  const handleCloseObjectiveModal = () => {
    setObjectiveSaving(false);
    setObjectiveModalError(null);
    setObjectiveFieldErrors({});
    setIsObjectiveModalOpen(false);
  };

  const addDraftRewardRow = () => {
    const defaultCat = data?.settings.itemCatalog[0]?.id || '';
    setRewardsDraft((prev) => [
      ...prev,
      {
        id: `rew_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        categoryId: defaultCat,
        description: '',
        value: '',
        isClaimed: false,
        claimedAt: null,
      },
    ]);
  };

  const addDraftPenaltyRow = () => {
    const defaultCat = data?.settings.itemCatalog[0]?.id || '';
    setPenaltiesDraft((prev) => [
      ...prev,
      {
        id: `pen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        categoryId: defaultCat,
        description: '',
        value: '',
        isApplied: false,
        appliedAt: null,
      },
    ]);
  };

  const handleSaveObjective = async () => {
    if (!data || objectiveSaving) return;

    const fieldErrs: {
      title?: string;
      givenDate?: string;
      deadline?: string;
      progress?: string;
      trustSuccess?: string;
      trustFailure?: string;
    } = {};

    const cleanTitle = titleInput.trim();
    if (!cleanTitle) {
      fieldErrs.title = 'Judul objektif wajib diisi.';
    }

    if (!isValidIsoDate(givenDateInput)) {
      fieldErrs.givenDate = 'Tanggal diberikan tidak valid.';
    }

    if (deadlineTypeInput === 'END_OF_SEASON' && !deadlineSeasonYearInput.trim()) {
      fieldErrs.deadline = 'Isi musim batas waktu (misal: 26/27).';
    } else if (
      deadlineTypeInput === 'SEASON_RANGE' &&
      (!deadlineSeasonStartInput.trim() || !deadlineSeasonEndInput.trim())
    ) {
      fieldErrs.deadline = 'Isi musim awal dan musim akhir (misal: 26/27 dan 28/29).';
    } else if (
      deadlineTypeInput === 'SPECIFIC_DATE' &&
      !isValidIsoDate(deadlineDateInput)
    ) {
      fieldErrs.deadline = 'Pilih tanggal batas waktu yang valid.';
    }

    let parsedTarget: number | null = null;
    let parsedCurrent = 0;
    if (hasProgressInput) {
      const tNum = Number(progressTargetInput);
      const cNum =
        progressCurrentInput.trim() === '' ? 0 : Number(progressCurrentInput);
      if (
        !progressTargetInput.trim() ||
        !Number.isFinite(tNum) ||
        tNum < 1
      ) {
        fieldErrs.progress = 'Target progres wajib berupa angka minimal 1.';
      } else if (!Number.isFinite(cNum) || cNum < 0) {
        fieldErrs.progress = 'Nilai progres sekarang harus angka minimal 0.';
      } else {
        parsedTarget = tNum;
        parsedCurrent = cNum;
      }
    }

    let parsedTrustSuccess: number | null = null;
    if (trustOnSuccessInput.trim() !== '') {
      const sNum = Number(trustOnSuccessInput);
      if (!Number.isFinite(sNum) || sNum < 0) {
        fieldErrs.trustSuccess =
          'Efek kepercayaan jika berhasil harus angka 0 atau positif (misal: 10 atau 0).';
      } else {
        parsedTrustSuccess = Math.round(sNum);
      }
    }

    let parsedTrustFailure: number | null = null;
    if (trustOnFailureInput.trim() !== '') {
      const fNum = Number(trustOnFailureInput);
      if (!Number.isFinite(fNum) || fNum > 0) {
        fieldErrs.trustFailure =
          'Efek kepercayaan jika gagal harus angka negatif atau 0 (misal: -10 atau 0).';
      } else {
        parsedTrustFailure = Math.round(fNum);
      }
    }

    if (Object.keys(fieldErrs).length > 0) {
      setObjectiveFieldErrors(fieldErrs);
      setObjectiveModalError(null);
      return;
    }

    if (!editingObjective && activeCount >= maxActiveLimit) {
      setObjectiveModalError(
        `Batas ${maxActiveLimit} objektif aktif tercapai. Selesaikan atau batalkan salah satu dulu`
      );
      return;
    }

    const catMap = new Map<string, string>();
    for (const c of data.settings.itemCatalog) {
      catMap.set(c.id, c.name);
    }

    const sanitizedRewards: OwnerObjectiveRewardItem[] = rewardsDraft
      .map((r) => {
        const cleanDesc = r.description.trim();
        const catName = catMap.get(r.categoryId) || data.settings.itemCatalog[0]?.name || 'Lainnya';
        return {
          id: r.id,
          categoryId: r.categoryId || data.settings.itemCatalog[0]?.id || '',
          categoryName: catName,
          description: cleanDesc,
          value: r.value.trim(),
          isClaimed: Boolean(r.isClaimed),
          claimedAt: r.isClaimed && r.claimedAt ? r.claimedAt : null,
        };
      })
      .filter((r) => r.description !== '' || r.value !== '');

    const sanitizedPenalties: OwnerObjectivePenaltyItem[] = penaltiesDraft
      .map((p) => {
        const cleanDesc = p.description.trim();
        const catName = catMap.get(p.categoryId) || data.settings.itemCatalog[0]?.name || 'Lainnya';
        return {
          id: p.id,
          categoryId: p.categoryId || data.settings.itemCatalog[0]?.id || '',
          categoryName: catName,
          description: cleanDesc,
          value: p.value.trim(),
          isApplied: Boolean(p.isApplied),
          appliedAt: p.isApplied && p.appliedAt ? p.appliedAt : null,
        };
      })
      .filter((p) => p.description !== '' || p.value !== '');

    const now = new Date().toISOString();
    setObjectiveFieldErrors({});
    setObjectiveModalError(null);
    setObjectiveSaving(true);

    try {
      let nextObjectives: OwnerObjective[];
      if (editingObjective) {
        const updated: OwnerObjective = {
          ...editingObjective,
          title: cleanTitle,
          description: descriptionInput.trim(),
          triggerReason: triggerReasonInput.trim(),
          givenDate: givenDateInput,
          deadlineType: deadlineTypeInput,
          deadlineSeasonYear:
            deadlineTypeInput === 'END_OF_SEASON'
              ? deadlineSeasonYearInput.trim()
              : '',
          deadlineSeasonStart:
            deadlineTypeInput === 'SEASON_RANGE'
              ? deadlineSeasonStartInput.trim()
              : '',
          deadlineSeasonEnd:
            deadlineTypeInput === 'SEASON_RANGE'
              ? deadlineSeasonEndInput.trim()
              : '',
          deadlineDate:
            deadlineTypeInput === 'SPECIFIC_DATE' ? deadlineDateInput : '',
          hasProgress: hasProgressInput && parsedTarget !== null,
          progressTarget: parsedTarget,
          progressCurrent: parsedCurrent,
          progressUnit:
            hasProgressInput && parsedTarget !== null
              ? progressUnitInput.trim()
              : '',
          trustOnSuccess: parsedTrustSuccess,
          trustOnFailure: parsedTrustFailure,
          rewards: sanitizedRewards,
          penalties: sanitizedPenalties,
          updatedAt: now,
        };
        nextObjectives = data.objectives.map((o) =>
          o.id === editingObjective.id ? updated : o
        );
      } else {
        const created: OwnerObjective = {
          id: `obj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          title: cleanTitle,
          description: descriptionInput.trim(),
          triggerReason: triggerReasonInput.trim(),
          givenDate: givenDateInput,
          deadlineType: deadlineTypeInput,
          deadlineSeasonYear:
            deadlineTypeInput === 'END_OF_SEASON'
              ? deadlineSeasonYearInput.trim()
              : '',
          deadlineSeasonStart:
            deadlineTypeInput === 'SEASON_RANGE'
              ? deadlineSeasonStartInput.trim()
              : '',
          deadlineSeasonEnd:
            deadlineTypeInput === 'SEASON_RANGE'
              ? deadlineSeasonEndInput.trim()
              : '',
          deadlineDate:
            deadlineTypeInput === 'SPECIFIC_DATE' ? deadlineDateInput : '',
          hasProgress: hasProgressInput && parsedTarget !== null,
          progressTarget: parsedTarget,
          progressCurrent: parsedCurrent,
          progressUnit:
            hasProgressInput && parsedTarget !== null
              ? progressUnitInput.trim()
              : '',
          trustOnSuccess: parsedTrustSuccess,
          trustOnFailure: parsedTrustFailure,
          rewards: sanitizedRewards,
          penalties: sanitizedPenalties,
          status: 'ACTIVE',
          completedAt: null,
          completedGameDate: '',
          completedSeasonYear: '',
          createdAt: now,
          updatedAt: now,
        };
        nextObjectives = [created, ...data.objectives];
      }

      const candidateData: OwnerObjectivesData = {
        ...data,
        objectives: nextObjectives,
      };
      const autoRes = autoCloseEligibleOwnerObjectives({
        ownerData: candidateData,
        currentSeason,
        seasons,
        currentGameDate,
      });

      const saved = await saveOwnerObjectives(
        currentSave.id,
        currentSave.userId,
        autoRes.ownerData
      );
      if (autoRes.changed) {
        const inboxRes = await appendAutoCloseEventsToInbox(
          currentSave.id,
          currentSave.userId,
          autoRes.closedEvents
        );
        onEventInboxUpdated?.(inboxRes.unreadCount);
      }
      setData(saved);
      setError(null);
      handleCloseObjectiveModal();
      showTempSuccess(
        autoRes.changed
          ? `${editingObjective ? 'Objektif owner diperbarui' : 'Objektif owner ditambahkan'} dan ${autoRes.closedEvents.length} objektif ditutup otomatis oleh sistem.`
          : editingObjective
          ? 'Objektif owner diperbarui.'
          : 'Objektif owner ditambahkan.'
      );
    } catch (err) {
      const firestoreErr = formatFirestoreError(err);
      setObjectiveModalError(firestoreErr);
      setError(firestoreErr);
    } finally {
      setObjectiveSaving(false);
    }
  };

  // ==========================================
  // PROGRESS UPDATE (+1 / DIRECT NUMBER EDIT)
  // ==========================================
  const handleUpdateProgressValue = async (
    objectiveId: string,
    nextValRaw: number
  ) => {
    if (!data || saving) return;
    const cleanVal = Number.isFinite(nextValRaw) ? Math.max(0, nextValRaw) : 0;
    const now = new Date().toISOString();
    const nextObjectives = data.objectives.map((o) =>
      o.id === objectiveId
        ? { ...o, progressCurrent: cleanVal, updatedAt: now }
        : o
    );

    const candidateData: OwnerObjectivesData = {
      ...data,
      objectives: nextObjectives,
    };
    const autoRes = autoCloseEligibleOwnerObjectives({
      ownerData: candidateData,
      currentSeason,
      seasons,
      currentGameDate,
    });

    const ok = await persistData(autoRes.ownerData);
    if (ok) {
      setProgressDrafts((prev) => {
        const copy = { ...prev };
        delete copy[objectiveId];
        return copy;
      });
      if (autoRes.changed) {
        try {
          const inboxRes = await appendAutoCloseEventsToInbox(
            currentSave.id,
            currentSave.userId,
            autoRes.closedEvents
          );
          onEventInboxUpdated?.(inboxRes.unreadCount);
          showTempSuccess(
            `${autoRes.closedEvents.length} objektif owner ditutup otomatis oleh sistem dan dicatat ke Kotak Masuk.`
          );
        } catch (err) {
          setError(formatFirestoreError(err));
        }
      }
    }
  };

  // ==========================================
  // STATUS TRANSITIONS (BERHASIL / GAGAL / BATALKAN)
  // ==========================================
  const isAutoObjectiveLocked = (obj: OwnerObjective): boolean =>
    Boolean(obj.isAutoGenerated) && !allowCancelAutoObjectives;

  const canManualDetermine = (obj: OwnerObjective): boolean =>
    allowManualObjectiveDetermination ||
    !obj.hasProgress ||
    obj.progressTarget === null;

  const requestStatusChange = (
    obj: OwnerObjective,
    targetStatus: 'SUCCEEDED' | 'FAILED' | 'CANCELLED'
  ) => {
    if (!data) return;
    if (targetStatus === 'CANCELLED' && isAutoObjectiveLocked(obj)) {
      return;
    }
    if (
      (targetStatus === 'SUCCEEDED' || targetStatus === 'FAILED') &&
      !canManualDetermine(obj)
    ) {
      return;
    }
    const min = data.settings.trustMin;
    const max = data.settings.trustMax;
    const curTrust = data.trustValue;
    const resolved = resolveEffectiveObjectiveTrust(obj, data.settings);

    if (targetStatus === 'SUCCEEDED') {
      const effect = resolved.onSuccess;
      const nextTrust = clampTrustValue(curTrust + effect, min, max);
      const actualDelta = nextTrust - curTrust;
      const trustNote =
        actualDelta !== 0
          ? ` Meter kepercayaan: ${curTrust} → ${nextTrust} (${formatTrustDelta(actualDelta)}).`
          : ' Objektif ini tidak mengubah meter.';
      const rewardsNote =
        obj.rewards.length > 0
          ? ` ${obj.rewards.length} hadiah akan masuk ke daftar "Perlu diklaim".`
          : '';
      setConfirmState({
        isOpen: true,
        type: 'STATUS_SUCCEEDED',
        targetObjectiveId: obj.id,
        title: 'Tandai Objektif Berhasil',
        message: `Tandai "${obj.title}" sebagai Berhasil?${trustNote}${rewardsNote}`,
        confirmLabel: 'Tandai Berhasil',
        isDestructive: false,
      });
    } else if (targetStatus === 'FAILED') {
      const effect = resolved.onFailure;
      const nextTrust = clampTrustValue(curTrust + effect, min, max);
      const actualDelta = nextTrust - curTrust;
      const trustNote =
        actualDelta !== 0
          ? ` Meter kepercayaan: ${curTrust} → ${nextTrust} (${formatTrustDelta(actualDelta)}).`
          : ' Objektif ini tidak mengubah meter.';
      const penaltiesNote =
        obj.penalties.length > 0
          ? ` ${obj.penalties.length} hukuman akan masuk ke daftar "Perlu diterapkan".`
          : '';
      setConfirmState({
        isOpen: true,
        type: 'STATUS_FAILED',
        targetObjectiveId: obj.id,
        title: 'Tandai Objektif Gagal',
        message: `Tandai "${obj.title}" sebagai Gagal?${trustNote}${penaltiesNote}`,
        confirmLabel: 'Tandai Gagal',
        isDestructive: true,
      });
    } else {
      setConfirmState({
        isOpen: true,
        type: 'STATUS_CANCELLED',
        targetObjectiveId: obj.id,
        title: 'Batalkan Objektif',
        message: `Ubah status "${obj.title}" menjadi Dibatalkan? Pembatalan tidak mengubah meter kepercayaan.`,
        confirmLabel: 'Batalkan Objektif',
        isDestructive: true,
      });
    }
  };

  const executeStatusChange = async (
    objectiveId: string,
    nextStatus: 'SUCCEEDED' | 'FAILED' | 'CANCELLED'
  ) => {
    if (!data) return;
    const obj = data.objectives.find((o) => o.id === objectiveId);
    if (!obj) return;
    if (nextStatus === 'CANCELLED' && isAutoObjectiveLocked(obj)) return;
    if (
      (nextStatus === 'SUCCEEDED' || nextStatus === 'FAILED') &&
      !canManualDetermine(obj)
    ) {
      return;
    }

    const now = new Date().toISOString();
    const min = data.settings.trustMin;
    const max = data.settings.trustMax;
    const prevTrust = data.trustValue;
    const resolved = resolveEffectiveObjectiveTrust(obj, data.settings);

    let rawEffect = 0;
    if (nextStatus === 'SUCCEEDED') {
      rawEffect = resolved.onSuccess;
    } else if (nextStatus === 'FAILED') {
      rawEffect = resolved.onFailure;
    }

    const nextTrust =
      nextStatus === 'CANCELLED'
        ? prevTrust
        : clampTrustValue(prevTrust + rawEffect, min, max);
    const actualDelta = nextTrust - prevTrust;

    const statusHistId = `sh_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    let linkedTrustHistoryId: string | null = null;
    let nextTrustHistory = [...data.trustHistory];

    if (nextStatus !== 'CANCELLED' && actualDelta !== 0) {
      linkedTrustHistoryId = `th_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const trustEntry: OwnerTrustHistoryEntry = {
        id: linkedTrustHistoryId,
        gameDate: currentGameDate,
        seasonYear: currentSeason.seasonYear,
        reason: `Objektif ${OBJECTIVE_STATUS_LABELS[nextStatus]}: ${obj.title}`,
        objectiveId: obj.id,
        objectiveTitle: obj.title,
        sourceType: 'OBJECTIVE_STATUS',
        linkedStatusHistoryId: statusHistId,
        delta: actualDelta,
        previousValue: prevTrust,
        newValue: nextTrust,
        createdAt: now,
      };
      nextTrustHistory = [trustEntry, ...nextTrustHistory];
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

    const nextObjectives = data.objectives.map((o) =>
      o.id === obj.id
        ? {
            ...o,
            status: nextStatus,
            completedAt: now,
            completedGameDate: currentGameDate,
            completedSeasonYear: currentSeason.seasonYear,
            updatedAt: now,
          }
        : o
    );

    const ok = await persistData({
      ...data,
      trustValue: nextTrust,
      objectives: nextObjectives,
      trustHistory: nextTrustHistory,
      statusHistory: [statusEntry, ...data.statusHistory],
    });
    if (ok) {
      showTempSuccess(
        `Objektif "${obj.title}" ditandai ${OBJECTIVE_STATUS_LABELS[nextStatus]}.`
      );
    }
  };

  const requestApplyObjectiveTrust = (obj: OwnerObjective) => {
    if (!data) return;
    if (obj.status !== 'SUCCEEDED' && obj.status !== 'FAILED') return;
    const min = data.settings.trustMin;
    const max = data.settings.trustMax;
    const curTrust = data.trustValue;
    const resolved = resolveEffectiveObjectiveTrust(obj, data.settings);
    const effect =
      obj.status === 'SUCCEEDED' ? resolved.onSuccess : resolved.onFailure;
    const nextTrust = clampTrustValue(curTrust + effect, min, max);
    const actualDelta = nextTrust - curTrust;

    setConfirmState({
      isOpen: true,
      type: 'APPLY_OBJECTIVE_TRUST',
      targetObjectiveId: obj.id,
      title: 'Terapkan Efek Kepercayaan',
      message:
        actualDelta !== 0
          ? `Terapkan efek kepercayaan untuk "${obj.title}" (${OBJECTIVE_STATUS_LABELS[obj.status]})? Meter kepercayaan: ${curTrust} → ${nextTrust} (${formatTrustDelta(actualDelta)}).`
          : `Objektif ini tidak mengubah meter (efek saat ini ${formatTrustDelta(effect)}, nilai meter ${curTrust}). Edit efek objektif atau nilai bawaan di Pengaturan jika ingin memberi efek.`,
      confirmLabel: actualDelta !== 0 ? 'Terapkan Efek' : 'Tutup',
      isDestructive: obj.status === 'FAILED' && actualDelta < 0,
    });
  };

  const executeApplyObjectiveTrust = async (objectiveId: string) => {
    if (!data) return;
    const obj = data.objectives.find((o) => o.id === objectiveId);
    if (!obj || (obj.status !== 'SUCCEEDED' && obj.status !== 'FAILED')) return;
    if (appliedTrustObjectiveIds.has(obj.id)) return;

    const min = data.settings.trustMin;
    const max = data.settings.trustMax;
    const prevTrust = data.trustValue;
    const resolved = resolveEffectiveObjectiveTrust(obj, data.settings);
    const rawEffect =
      obj.status === 'SUCCEEDED' ? resolved.onSuccess : resolved.onFailure;
    const nextTrust = clampTrustValue(prevTrust + rawEffect, min, max);
    const actualDelta = nextTrust - prevTrust;

    if (actualDelta === 0) {
      showTempSuccess('Objektif ini tidak mengubah meter.');
      return;
    }

    const now = new Date().toISOString();
    const trustEntry: OwnerTrustHistoryEntry = {
      id: `th_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      gameDate: currentGameDate,
      seasonYear: currentSeason.seasonYear,
      reason: `Efek Objektif ${OBJECTIVE_STATUS_LABELS[obj.status]}: ${obj.title}`,
      objectiveId: obj.id,
      objectiveTitle: obj.title,
      sourceType: 'OBJECTIVE_STATUS',
      linkedStatusHistoryId: null,
      delta: actualDelta,
      previousValue: prevTrust,
      newValue: nextTrust,
      createdAt: now,
    };

    const ok = await persistData({
      ...data,
      trustValue: nextTrust,
      trustHistory: [trustEntry, ...data.trustHistory],
    });
    if (ok) {
      showTempSuccess(
        `Efek kepercayaan "${obj.title}" diterapkan: ${prevTrust} → ${nextTrust} (${formatTrustDelta(actualDelta)}).`
      );
    }
  };

  // ==========================================
  // DELETE OBJECTIVE
  // ==========================================
  const handleConfirmDeleteObjective = async () => {
    if (!data || !confirmState.targetObjectiveId) return;
    const targetId = confirmState.targetObjectiveId;
    const targetObj = data.objectives.find((o) => o.id === targetId);
    if (targetObj && isAutoObjectiveLocked(targetObj)) return;
    const nextObjectives = data.objectives.filter((o) => o.id !== targetId);
    const ok = await persistData({ ...data, objectives: nextObjectives });
    if (ok) {
      showTempSuccess('Objektif dihapus.');
    }
  };

  // ==========================================
  // TOGGLE REWARD CLAIMED / PENALTY APPLIED
  // ==========================================
  const handleToggleRewardClaimed = async (
    objectiveId: string,
    rewardId: string
  ) => {
    if (!data || saving) return;
    const now = new Date().toISOString();
    const nextObjectives = data.objectives.map((o) => {
      if (o.id !== objectiveId) return o;
      return {
        ...o,
        rewards: o.rewards.map((r) =>
          r.id === rewardId
            ? {
                ...r,
                isClaimed: !r.isClaimed,
                claimedAt: !r.isClaimed ? now : null,
              }
            : r
        ),
        updatedAt: now,
      };
    });
    await persistData({ ...data, objectives: nextObjectives });
  };

  const handleTogglePenaltyApplied = async (
    objectiveId: string,
    penaltyId: string
  ) => {
    if (!data || saving) return;
    const now = new Date().toISOString();
    const nextObjectives = data.objectives.map((o) => {
      if (o.id !== objectiveId) return o;
      return {
        ...o,
        penalties: o.penalties.map((p) =>
          p.id === penaltyId
            ? {
                ...p,
                isApplied: !p.isApplied,
                appliedAt: !p.isApplied ? now : null,
              }
            : p
        ),
        updatedAt: now,
      };
    });
    await persistData({ ...data, objectives: nextObjectives });
  };

  // ==========================================
  // COPY PENDING REWARDS & PENALTIES LIST
  // ==========================================
  const handleCopyPendingList = async () => {
    if (!data) return;
    const lines: string[] = [];

    const unclaimedRewards: string[] = [];
    const unappliedPenalties: string[] = [];

    for (const obj of data.objectives) {
      if (obj.status === 'SUCCEEDED') {
        for (const r of obj.rewards) {
          if (!r.isClaimed) {
            const valPart = r.value ? ` (${r.value})` : '';
            const descPart = r.description || r.categoryName;
            unclaimedRewards.push(
              `- ${obj.title}: [${r.categoryName}] ${descPart}${valPart}`
            );
          }
        }
      } else if (obj.status === 'FAILED') {
        for (const p of obj.penalties) {
          if (!p.isApplied) {
            const valPart = p.value ? ` (${p.value})` : '';
            const descPart = p.description || p.categoryName;
            unappliedPenalties.push(
              `- ${obj.title}: [${p.categoryName}] ${descPart}${valPart}`
            );
          }
        }
      }
    }

    if (unclaimedRewards.length > 0) {
      lines.push('PERLU DIKLAIM (HADIAH):');
      lines.push(...unclaimedRewards);
    }
    if (unappliedPenalties.length > 0) {
      if (lines.length > 0) lines.push('');
      lines.push('PERLU DITERAPKAN (HUKUMAN):');
      lines.push(...unappliedPenalties);
    }

    if (lines.length === 0) return;

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedPendingList(true);
      window.setTimeout(() => setCopiedPendingList(false), 2500);
    } catch {
      setError('Gagal menyalin ke clipboard.');
    }
  };

  // ==========================================
  // MANUAL TRUST METER MODAL
  // ==========================================
  const openManualTrustModal = () => {
    if (!data) return;
    setManualTrustInput(String(data.trustValue));
    setManualTrustReason('');
    setManualTrustError(null);
    setTrustSaving(false);
    setIsTrustModalOpen(true);
  };

  const handleSaveManualTrust = async () => {
    if (!data || trustSaving) return;
    const rawNum = Number(manualTrustInput);
    const min = data.settings.trustMin;
    const max = data.settings.trustMax;
    if (!manualTrustInput.trim() || !Number.isFinite(rawNum)) {
      setManualTrustError('Masukkan nilai angka yang valid.');
      return;
    }
    const cleanReason = manualTrustReason.trim();
    if (!cleanReason) {
      setManualTrustError('Catatan alasan perubahan wajib diisi.');
      return;
    }

    const nextVal = clampTrustValue(Math.round(rawNum), min, max);
    const prevVal = data.trustValue;
    const now = new Date().toISOString();

    const entry: OwnerTrustHistoryEntry = {
      id: `th_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      gameDate: currentGameDate,
      seasonYear: currentSeason.seasonYear,
      reason: cleanReason,
      objectiveId: null,
      objectiveTitle: '',
      sourceType: 'MANUAL',
      linkedStatusHistoryId: null,
      delta: nextVal - prevVal,
      previousValue: prevVal,
      newValue: nextVal,
      createdAt: now,
    };

    setTrustSaving(true);
    setManualTrustError(null);
    try {
      const saved = await saveOwnerObjectives(currentSave.id, currentSave.userId, {
        ...data,
        trustValue: nextVal,
        trustHistory: [entry, ...data.trustHistory],
      });
      setData(saved);
      setError(null);
      setIsTrustModalOpen(false);
      showTempSuccess(`Nilai kepercayaan diperbarui menjadi ${saved.trustValue}.`);
    } catch (err) {
      const firestoreErr = formatFirestoreError(err);
      setManualTrustError(firestoreErr);
      setError(firestoreErr);
    } finally {
      setTrustSaving(false);
    }
  };

  // ==========================================
  // LAPORKAN PENCAPAIAN MODAL
  // ==========================================
  const cancelAchAi = () => {
    achUserCancelledRef.current = true;
    if (achAbortRef.current) {
      achAbortRef.current.abort();
      achAbortRef.current = null;
    }
    setAchAiLoading(false);
    setAchAiStatus(null);
  };

  const openAchievementModal = () => {
    if (!data) return;
    cancelAchAi();
    achAutoAiTriggeredNameRef.current = '';
    setAchNameInput('');
    setAchDateInput(currentGameDate);
    setAchNotesInput('');
    setAchEvaluationSource(null);
    setAchOverrideTierName(null);
    setAchOverridePoints(null);
    setAchPointCorrectionOpen(false);
    setAchPointCorrectionInput('');
    setAchAiError(null);
    setAchAiSuggestion(null);
    setAchAiConfirmed(false);
    setAchAiReasonConfirmed('');
    setAchRememberInCatalog(false);
    setAchRememberKeyword('');
    setAchSaving(false);
    setAchModalError(null);
    setIsAchievementModalOpen(true);
  };

  const closeAchievementModal = () => {
    cancelAchAi();
    achAutoAiTriggeredNameRef.current = '';
    setAchModalError(null);
    setAchSaving(false);
    setIsAchievementModalOpen(false);
  };

  const achTieredLocal = useMemo(() => {
    if (!data) return null;
    return evaluateAchievementTiered(achNameInput, data.settings);
  }, [achNameInput, data]);

  const achTierOptions = useMemo(() => {
    if (!data) return [];
    return getUniqueAchievementTiers(data.settings.achievementCatalog);
  }, [data]);

  const resolvedAchEval = useMemo((): {
    tierName: string;
    basePoints: number;
    matchedCatalogId: string | null;
    confidence: AchievementConfidence;
    originLabel: string;
    breakdown: string;
    isEstimate: boolean;
    source:
      | 'CATALOG'
      | 'LOCAL_ENGINE'
      | 'GENERAL_FALLBACK'
      | 'TIER_MANUAL'
      | 'AI'
      | 'POINT_CORRECTION';
  } | null => {
    if (!data || !achNameInput.trim()) return null;

    if (
      achEvaluationSource === 'POINT_CORRECTION' &&
      achOverridePoints !== null
    ) {
      const tierName =
        achOverrideTierName ||
        achTieredLocal?.tierName ||
        inferTierNameFromPoints(achOverridePoints, data.settings.achievementCatalog);
      return {
        tierName,
        basePoints: achOverridePoints,
        matchedCatalogId: achTieredLocal?.matchedCatalogId ?? null,
        confidence: 'HIGH',
        originLabel: 'Manual',
        breakdown: `Koreksi poin manual: ${tierName} (${formatTrustDelta(achOverridePoints)} poin)`,
        isEstimate: false,
        source: 'POINT_CORRECTION',
      };
    }

    if (
      achEvaluationSource === 'TIER_MANUAL' &&
      achOverrideTierName &&
      achOverridePoints !== null
    ) {
      const sameTierCatalogId =
        achTieredLocal?.origin === 'CATALOG' &&
        achTieredLocal.tierName.toLowerCase() ===
          achOverrideTierName.toLowerCase()
          ? achTieredLocal.matchedCatalogId
          : null;
      return {
        tierName: achOverrideTierName,
        basePoints: achOverridePoints,
        matchedCatalogId: sameTierCatalogId,
        confidence: 'HIGH',
        originLabel: 'Manual',
        breakdown: `Dipilih manual: ${achOverrideTierName} (${formatTrustDelta(achOverridePoints)} poin)`,
        isEstimate: false,
        source: 'TIER_MANUAL',
      };
    }

    if (
      achAiConfirmed &&
      achEvaluationSource === 'AI' &&
      achOverridePoints !== null
    ) {
      const tierName = achOverrideTierName || 'Sedang';
      return {
        tierName,
        basePoints: achOverridePoints,
        matchedCatalogId: null,
        confidence: 'MEDIUM',
        originLabel: 'AI',
        breakdown:
          achAiReasonConfirmed ||
          `Saran AI dikonfirmasi: ${tierName} (${formatTrustDelta(achOverridePoints)} poin)`,
        isEstimate: false,
        source: 'AI',
      };
    }

    if (achTieredLocal) {
      return {
        tierName: achTieredLocal.tierName,
        basePoints: achTieredLocal.basePoints,
        matchedCatalogId: achTieredLocal.matchedCatalogId,
        confidence: achTieredLocal.confidence,
        originLabel: achTieredLocal.originLabel,
        breakdown: achTieredLocal.breakdown,
        isEstimate:
          achTieredLocal.confidence === 'MEDIUM' ||
          achTieredLocal.confidence === 'LOW',
        source: achTieredLocal.origin,
      };
    }

    return null;
  }, [
    data,
    achNameInput,
    achEvaluationSource,
    achOverrideTierName,
    achOverridePoints,
    achAiConfirmed,
    achAiReasonConfirmed,
    achTieredLocal,
  ]);

  const achQuickAlternatives = useMemo(() => {
    if (!data || !resolvedAchEval) return [];
    return getClosestAchievementAlternatives(
      resolvedAchEval.basePoints,
      resolvedAchEval.tierName,
      data.settings.achievementCatalog,
      3
    );
  }, [data, resolvedAchEval]);

  const achCalculation = useMemo(() => {
    if (!data || !resolvedAchEval) return null;
    return calculateAchievementFinalPoints({
      basePoints: resolvedAchEval.basePoints,
      matchedCatalogId: resolvedAchEval.matchedCatalogId,
      seasonYear: currentSeason.seasonYear,
      trustHistory: data.trustHistory,
      settings: data.settings,
      curTrustValue: data.trustValue,
    });
  }, [data, resolvedAchEval, currentSeason.seasonYear]);

  const handleAchievementNameChange = (val: string) => {
    setAchNameInput(val);
    setAchModalError(null);
    cancelAchAi();
    achAutoAiTriggeredNameRef.current = '';
    setAchAiError(null);
    setAchAiSuggestion(null);
    setAchAiConfirmed(false);
    setAchAiReasonConfirmed('');
    setAchRememberInCatalog(false);
    setAchRememberKeyword(val.trim());
    setAchEvaluationSource(null);
    setAchOverrideTierName(null);
    setAchOverridePoints(null);
    setAchPointCorrectionOpen(false);
    setAchPointCorrectionInput('');
  };

  const handleSelectQuickAlternative = (tierName: string, points: number) => {
    setAchModalError(null);
    cancelAchAi();
    setAchEvaluationSource('TIER_MANUAL');
    setAchOverrideTierName(tierName);
    setAchOverridePoints(points);
    setAchPointCorrectionOpen(false);
    setAchAiConfirmed(false);
    setAchAiSuggestion(null);
    setAchAiError(null);
    setAchRememberKeyword((prev) => prev || achNameInput.trim());
  };

  const handleSelectAchievementTier = (selectedTier: string) => {
    if (!data) return;
    setAchModalError(null);
    if (!selectedTier) {
      setAchEvaluationSource(null);
      setAchOverrideTierName(null);
      setAchOverridePoints(null);
      setAchPointCorrectionOpen(false);
      return;
    }
    const found = achTierOptions.find(
      (t) => t.tierName.toLowerCase() === selectedTier.toLowerCase()
    );
    if (!found) return;
    setAchEvaluationSource('TIER_MANUAL');
    setAchOverrideTierName(found.tierName);
    setAchOverridePoints(found.defaultPoints);
    setAchPointCorrectionOpen(false);
    setAchAiConfirmed(false);
    setAchAiSuggestion(null);
    setAchAiError(null);
    setAchRememberKeyword((prev) => prev || achNameInput.trim());
  };

  const handleTogglePointCorrection = () => {
    if (!data) return;
    setAchModalError(null);
    if (achPointCorrectionOpen) {
      setAchPointCorrectionOpen(false);
      if (achEvaluationSource === 'POINT_CORRECTION') {
        if (achAiConfirmed && achAiReasonConfirmed) {
          setAchEvaluationSource('AI');
        } else {
          setAchEvaluationSource(null);
          setAchOverrideTierName(null);
          setAchOverridePoints(null);
        }
      }
      return;
    }

    const currentPts = resolvedAchEval ? resolvedAchEval.basePoints : 0;
    setAchPointCorrectionInput(String(currentPts));
    setAchPointCorrectionOpen(true);
  };

  const handleApplyPointCorrection = (rawVal: string) => {
    setAchPointCorrectionInput(rawVal);
    if (!data) return;
    if (rawVal.trim() === '' || rawVal.trim() === '-') return;
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed)) return;
    const minPt = data.settings.achievementAiMinPoints;
    const maxPt = data.settings.achievementAiMaxPoints;
    const clamped = Math.max(minPt, Math.min(maxPt, Math.round(parsed)));
    setAchEvaluationSource('POINT_CORRECTION');
    const inferredTier = inferTierNameFromPoints(
      clamped,
      data.settings.achievementCatalog
    );
    setAchOverrideTierName(inferredTier);
    setAchOverridePoints(clamped);
    setAchRememberKeyword((prev) => prev || achNameInput.trim());
  };

  const handleEvaluateAchievementWithAi = async () => {
    if (!data) return;
    const cleanName = achNameInput.trim();
    if (!cleanName) {
      setAchModalError('Masukkan nama pencapaian terlebih dahulu.');
      return;
    }

    cancelAchAi();
    achUserCancelledRef.current = false;
    setAchAiLoading(true);
    setAchAiError(null);
    setAchAiSuggestion(null);
    setAchAiConfirmed(false);
    setAchModalError(null);
    setAchAiStatus('Memoles penilaian dengan AI...');

    const retryDelaysMs = [2000, 5000, 10000];
    const maxAttempts = retryDelaysMs.length + 1;

    const sleepWithAbort = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        if (achUserCancelledRef.current) {
          reject(new DOMException('Cancelled', 'AbortError'));
          return;
        }
        const checkCtrl = new AbortController();
        achAbortRef.current = checkCtrl;
        const timer = window.setTimeout(() => {
          checkCtrl.signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException('Cancelled', 'AbortError'));
        };
        checkCtrl.signal.addEventListener('abort', onAbort, { once: true });
      });

    const callAiOnce = async (useFallbackModel: boolean) => {
      const attemptCtrl = new AbortController();
      achAbortRef.current = attemptCtrl;
      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        attemptCtrl.abort();
      }, 45000);

      let res: Response | null = null;
      let networkError: unknown = null;
      try {
        res = await fetch('/api/owner-objectives/evaluate-achievement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            achievementName: cleanName,
            catalog: data.settings.achievementCatalog.map((c) => ({
              keyword: c.keyword,
              tierName: c.tierName,
              points: c.points,
            })),
            minPoints: data.settings.achievementAiMinPoints,
            maxPoints: data.settings.achievementAiMaxPoints,
            useFallbackModel,
          }),
          signal: attemptCtrl.signal,
        });
      } catch (err) {
        if (achUserCancelledRef.current) {
          throw new DOMException('Cancelled', 'AbortError');
        }
        if (!timedOut) {
          networkError = err;
        }
      } finally {
        window.clearTimeout(timeoutId);
      }

      if (achUserCancelledRef.current) {
        throw new DOMException('Cancelled', 'AbortError');
      }

      return { res, timedOut, networkError };
    };

    try {
      let shouldTryFallbackModel = false;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (achUserCancelledRef.current) break;

        if (attempt > 0) {
          setAchAiStatus(
            `Mengulang panggilan AI (percobaan ${attempt + 1}/${maxAttempts})...`
          );
        }

        const { res, timedOut, networkError } = await callAiOnce(false);

        if (res && res.ok) {
          const payload = await res.json();
          if (payload?.suggestion && typeof payload.suggestion.points === 'number') {
            setAchAiSuggestion({
              tierName: String(payload.suggestion.tierName || 'Sedang'),
              points: Math.round(payload.suggestion.points),
              reason: String(payload.suggestion.reason || ''),
              modelUsed: payload.modelUsed ? String(payload.modelUsed) : undefined,
            });
            setAchAiLoading(false);
            setAchAiStatus(null);
            achAbortRef.current = null;
            return;
          }
          shouldTryFallbackModel = true;
          break;
        }

        const isRetryable =
          timedOut || res?.status === 503 || res?.status === 429;
        if (isRetryable && attempt < retryDelaysMs.length) {
          const delayMs = retryDelaysMs[attempt];
          const reasonCode = timedOut ? 'timeout' : String(res?.status);
          setAchAiStatus(
            `Layanan AI sibuk (${reasonCode}), mencoba ulang dalam ${delayMs / 1000} detik...`
          );
          await sleepWithAbort(delayMs);
          continue;
        }

        if (isRetryable || (res && res.status >= 500) || networkError) {
          shouldTryFallbackModel = true;
        }
        break;
      }

      // Cadangan satu kali menggunakan model Gemini yang lebih ringan
      if (shouldTryFallbackModel && !achUserCancelledRef.current) {
        setAchAiStatus(
          'Mencoba model Gemini lebih ringan sebagai cadangan (1x)...'
        );
        const fallbackResult = await callAiOnce(true);
        if (fallbackResult.res && fallbackResult.res.ok) {
          const payload = await fallbackResult.res.json();
          if (payload?.suggestion && typeof payload.suggestion.points === 'number') {
            setAchAiSuggestion({
              tierName: String(payload.suggestion.tierName || 'Sedang'),
              points: Math.round(payload.suggestion.points),
              reason: String(payload.suggestion.reason || ''),
              modelUsed: payload.modelUsed ? String(payload.modelUsed) : undefined,
            });
            setAchAiLoading(false);
            setAchAiStatus(null);
            achAbortRef.current = null;
            return;
          }
        }
      }

      throw new Error(
        'AI tidak tersedia saat ini. Anda tetap bisa memakai atau menyesuaikan saran mesin lokal di atas.'
      );
    } catch (err: any) {
      if (err?.name === 'AbortError' || achUserCancelledRef.current) {
        setAchAiLoading(false);
        setAchAiStatus(null);
        achAbortRef.current = null;
        return;
      }
      setAchAiError(
        'AI belum merespons. Tetap bisa langsung simpan dengan saran mesin lokal atau pilih alternatif cepat di atas.'
      );
    } finally {
      achAbortRef.current = null;
      setAchAiLoading(false);
      setAchAiStatus(null);
    }
  };

  // Auto-AI opsional saat keyakinan rendah
  useEffect(() => {
    if (
      !isAchievementModalOpen ||
      !data?.settings.achievementAutoAiOnLowConfidence
    ) {
      return;
    }
    const trimmed = achNameInput.trim();
    if (trimmed.length < 3) return;
    if (!achTieredLocal || achTieredLocal.confidence !== 'LOW') return;
    if (achEvaluationSource || achAiConfirmed || achAiSuggestion || achAiLoading) {
      return;
    }
    if (achAutoAiTriggeredNameRef.current === trimmed) return;

    const timer = window.setTimeout(() => {
      achAutoAiTriggeredNameRef.current = trimmed;
      handleEvaluateAchievementWithAi();
    }, 650);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isAchievementModalOpen,
    achNameInput,
    achTieredLocal,
    achEvaluationSource,
    achAiConfirmed,
    achAiSuggestion,
    achAiLoading,
    data?.settings.achievementAutoAiOnLowConfidence,
  ]);

  const handleConfirmAchAiSuggestion = () => {
    if (!achAiSuggestion) return;
    setAchEvaluationSource('AI');
    setAchOverrideTierName(achAiSuggestion.tierName);
    setAchOverridePoints(achAiSuggestion.points);
    setAchAiConfirmed(true);
    setAchAiReasonConfirmed(achAiSuggestion.reason);
    setAchRememberKeyword(achNameInput.trim());
    setAchRememberInCatalog(false);
    setAchAiSuggestion(null);
    setAchAiError(null);
    setAchPointCorrectionOpen(false);
    setAchModalError(null);
  };

  const handleSaveAchievementReport = async () => {
    if (!data || achSaving) return;

    const cleanName = achNameInput.trim();
    if (!cleanName) {
      setAchModalError('Nama pencapaian wajib diisi.');
      return;
    }
    if (!isValidIsoDate(achDateInput)) {
      setAchModalError('Tanggal pencapaian tidak valid.');
      return;
    }
    if (!resolvedAchEval || !achCalculation) {
      setAchModalError(
        'Belum ada tingkat atau poin yang dipilih. Periksa nama pencapaian atau gunakan "Koreksi poin".'
      );
      return;
    }

    if (achPointCorrectionOpen && achPointCorrectionInput.trim() !== '') {
      const parsedCorr = Number(achPointCorrectionInput);
      const minPt = data.settings.achievementAiMinPoints;
      const maxPt = data.settings.achievementAiMaxPoints;
      if (!Number.isInteger(parsedCorr) || parsedCorr < minPt || parsedCorr > maxPt) {
        setAchModalError(
          `Poin koreksi harus bilangan bulat antara ${minPt} sampai ${maxPt}.`
        );
        return;
      }
    }

    const cleanNotes = achNotesInput.trim();
    const prevVal = data.trustValue;
    const nextVal = achCalculation.nextTrust;
    const actualDelta = achCalculation.actualMeterDelta;
    const now = new Date().toISOString();

    let nextAchievementCatalog = [...data.settings.achievementCatalog];
    let catalogIdForEntry = resolvedAchEval.matchedCatalogId;

    if (resolvedAchEval.source !== 'CATALOG' && achRememberInCatalog) {
      const kwClean = (achRememberKeyword || cleanName).trim();
      if (kwClean) {
        const existingIdx = nextAchievementCatalog.findIndex(
          (c) => c.keyword.toLowerCase() === kwClean.toLowerCase()
        );
        if (existingIdx >= 0) {
          catalogIdForEntry = nextAchievementCatalog[existingIdx].id;
          nextAchievementCatalog[existingIdx] = {
            ...nextAchievementCatalog[existingIdx],
            tierName: resolvedAchEval.tierName,
            points: resolvedAchEval.basePoints,
          };
        } else {
          const newId = `ach_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          catalogIdForEntry = newId;
          nextAchievementCatalog = [
            ...nextAchievementCatalog,
            {
              id: newId,
              keyword: kwClean,
              tierName: resolvedAchEval.tierName,
              points: resolvedAchEval.basePoints,
            },
          ];
        }
      }
    }

    const reasonText = cleanNotes
      ? `${cleanName} (${resolvedAchEval.tierName}) — ${cleanNotes}`
      : `${cleanName} (${resolvedAchEval.tierName})`;

    const entry: OwnerTrustHistoryEntry = {
      id: `th_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      gameDate: achDateInput,
      seasonYear: currentSeason.seasonYear,
      reason: reasonText,
      objectiveId: null,
      objectiveTitle: '',
      sourceType: 'ACHIEVEMENT',
      linkedStatusHistoryId: null,
      delta: actualDelta,
      previousValue: prevVal,
      newValue: nextVal,
      achievementName: cleanName,
      achievementTier: resolvedAchEval.tierName,
      achievementCatalogId: catalogIdForEntry,
      achievementPoints: achCalculation.finalPoints,
      achievementNotes: cleanNotes,
      achievementBreakdown: achCalculation.explanation,
      createdAt: now,
    };

    const nextSettings: OwnerObjectivesSettings = {
      ...data.settings,
      achievementCatalog: nextAchievementCatalog,
    };

    setAchSaving(true);
    setAchModalError(null);
    try {
      const saved = await saveOwnerObjectives(currentSave.id, currentSave.userId, {
        ...data,
        trustValue: nextVal,
        settings: nextSettings,
        trustHistory: [entry, ...data.trustHistory],
      });
      setData(saved);
      syncSettingsDrafts(saved.settings);
      setError(null);
      closeAchievementModal();
      showTempSuccess(
        `Pencapaian "${cleanName}" dilaporkan (${formatTrustDelta(actualDelta)} → Meter: ${saved.trustValue}).`
      );
    } catch (err) {
      const firestoreErr = formatFirestoreError(err);
      setAchModalError(firestoreErr);
      setError(firestoreErr);
    } finally {
      setAchSaving(false);
    }
  };

  // ==========================================
  // UNDO 1 STEP: STATUS HISTORY & TRUST HISTORY
  // ==========================================
  const handleConfirmUndoStatus = async () => {
    if (!data || data.statusHistory.length === 0) return;
    const latest = data.statusHistory[0];
    const targetObj = data.objectives.find((o) => o.id === latest.objectiveId);
    if (!targetObj) {
      setError('Objektif terkait sudah dihapus, tidak dapat membatalkan status.');
      return;
    }

    if (
      latest.previousStatus === 'ACTIVE' &&
      targetObj.status !== 'ACTIVE' &&
      activeCount >= data.settings.maxActiveObjectives
    ) {
      setError(
        `Tidak dapat mengembalikan "${targetObj.title}" ke Aktif karena batas ${data.settings.maxActiveObjectives} objektif aktif sudah tercapai.`
      );
      return;
    }

    const now = new Date().toISOString();
    const nextObjectives = data.objectives.map((o) =>
      o.id === targetObj.id
        ? {
            ...o,
            status: latest.previousStatus,
            completedAt: latest.previousStatus === 'ACTIVE' ? null : o.completedAt,
            completedGameDate:
              latest.previousStatus === 'ACTIVE' ? '' : o.completedGameDate,
            completedSeasonYear:
              latest.previousStatus === 'ACTIVE' ? '' : o.completedSeasonYear,
            updatedAt: now,
          }
        : o
    );

    // Kembalikan meter kepercayaan jika entri riwayat meter terkait masih ada
    let nextTrust = data.trustValue;
    let nextTrustHistory = [...data.trustHistory];
    if (latest.linkedTrustHistoryId) {
      const linkedIdx = nextTrustHistory.findIndex(
        (t) => t.id === latest.linkedTrustHistoryId
      );
      if (linkedIdx >= 0) {
        const linkedEntry = nextTrustHistory[linkedIdx];
        if (linkedIdx === 0) {
          nextTrust = clampTrustValue(
            linkedEntry.previousValue,
            data.settings.trustMin,
            data.settings.trustMax
          );
        } else {
          nextTrust = clampTrustValue(
            data.trustValue - linkedEntry.delta,
            data.settings.trustMin,
            data.settings.trustMax
          );
        }
        nextTrustHistory = nextTrustHistory.filter(
          (t) => t.id !== latest.linkedTrustHistoryId
        );
      }
    }

    const nextStatusHistory = data.statusHistory.slice(1);

    const ok = await persistData({
      ...data,
      trustValue: nextTrust,
      objectives: nextObjectives,
      trustHistory: nextTrustHistory,
      statusHistory: nextStatusHistory,
    });
    if (ok) {
      showTempSuccess(
        `Perubahan status terakhir "${latest.objectiveTitle}" dibatalkan.`
      );
    }
  };

  const handleConfirmUndoTrust = async () => {
    if (!data || data.trustHistory.length === 0) return;
    const latest = data.trustHistory[0];
    const restoredTrust = clampTrustValue(
      latest.previousValue,
      data.settings.trustMin,
      data.settings.trustMax
    );
    const nextTrustHistory = data.trustHistory.slice(1);
    const nextStatusHistory = latest.linkedStatusHistoryId
      ? data.statusHistory.map((sh) =>
          sh.id === latest.linkedStatusHistoryId
            ? { ...sh, linkedTrustHistoryId: null }
            : sh
        )
      : data.statusHistory;

    const ok = await persistData({
      ...data,
      trustValue: restoredTrust,
      trustHistory: nextTrustHistory,
      statusHistory: nextStatusHistory,
    });
    if (ok) {
      showTempSuccess(
        `Perubahan meter terakhir dibatalkan (kembali ke ${restoredTrust}).`
      );
    }
  };

  // ==========================================
  // SETTINGS CRUD
  // ==========================================
  const handleAddCatalogItem = () => {
    const clean = newCatalogName.trim();
    if (!clean) {
      setSettingsError('Isi nama jenis hadiah/hukuman terlebih dahulu.');
      return;
    }
    if (
      settingsCatalogDraft.some(
        (c) => c.name.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setSettingsError(`Jenis "${clean}" sudah ada di katalog.`);
      return;
    }
    setSettingsCatalogDraft((prev) => [
      ...prev,
      {
        id: `obj_cat_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        name: clean,
      },
    ]);
    setNewCatalogName('');
    setSettingsError(null);
  };

  const handleUpdateCatalogName = (id: string, name: string) => {
    setSettingsCatalogDraft((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name } : c))
    );
  };

  const handleDeleteCatalogItem = (id: string) => {
    if (settingsCatalogDraft.length <= 1) {
      setSettingsError('Minimal harus ada 1 jenis di katalog.');
      return;
    }
    setSettingsCatalogDraft((prev) => prev.filter((c) => c.id !== id));
    setSettingsError(null);
  };

  const handleAddAchCatalogRow = () => {
    const cleanKw = newAchKeyword.trim();
    const cleanTier = newAchTierName.trim();
    const parsedPts = Number(newAchPoints);
    if (!cleanKw) {
      setSettingsError('Isi kata kunci pencapaian terlebih dahulu.');
      return;
    }
    if (!cleanTier) {
      setSettingsError('Isi nama tingkat pencapaian terlebih dahulu.');
      return;
    }
    if (!Number.isInteger(parsedPts)) {
      setSettingsError('Poin kamus pencapaian harus bilangan bulat.');
      return;
    }
    if (
      settingsAchCatalogDraft.some(
        (c) => c.keyword.toLowerCase() === cleanKw.toLowerCase()
      )
    ) {
      setSettingsError(`Kata kunci "${cleanKw}" sudah ada di kamus pencapaian.`);
      return;
    }

    setSettingsAchCatalogDraft((prev) => [
      ...prev,
      {
        id: `ach_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        keyword: cleanKw,
        tierName: cleanTier,
        points: parsedPts,
      },
    ]);
    setNewAchKeyword('');
    setSettingsError(null);
  };

  const handleUpdateAchCatalogRow = (
    id: string,
    patch: Partial<OwnerAchievementCatalogItem>
  ) => {
    setSettingsAchCatalogDraft((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleDeleteAchCatalogRow = (id: string) => {
    setSettingsAchCatalogDraft((prev) => prev.filter((row) => row.id !== id));
    setSettingsError(null);
  };

  const handleResetAchCatalogDefaults = () => {
    setSettingsAchCatalogDraft(
      JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_CATALOG))
    );
    setSettingsError(null);
  };

  const handleAddDirectionKeyword = (kind: 'POS' | 'NEG') => {
    const raw = (kind === 'POS' ? newPosDirInput : newNegDirInput).trim();
    if (!raw) {
      setSettingsError('Isi kata arah terlebih dahulu.');
      return;
    }
    const list = kind === 'POS' ? settingsPosDirsDraft : settingsNegDirsDraft;
    if (list.some((k) => k.toLowerCase() === raw.toLowerCase())) {
      setSettingsError(`Kata "${raw}" sudah ada di daftar.`);
      return;
    }
    if (kind === 'POS') {
      setSettingsPosDirsDraft((prev) => [...prev, raw]);
      setNewPosDirInput('');
    } else {
      setSettingsNegDirsDraft((prev) => [...prev, raw]);
      setNewNegDirInput('');
    }
    setSettingsError(null);
  };

  const handleUpdateDirectionKeyword = (
    kind: 'POS' | 'NEG',
    index: number,
    value: string
  ) => {
    const setter =
      kind === 'POS' ? setSettingsPosDirsDraft : setSettingsNegDirsDraft;
    setter((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleDeleteDirectionKeyword = (kind: 'POS' | 'NEG', index: number) => {
    const setter =
      kind === 'POS' ? setSettingsPosDirsDraft : setSettingsNegDirsDraft;
    setter((prev) => prev.filter((_, idx) => idx !== index));
    setSettingsError(null);
  };

  const handleResetDirectionsDefaults = () => {
    setSettingsPosDirsDraft([...DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS]);
    setSettingsNegDirsDraft([...DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS]);
    setSettingsError(null);
  };

  const handleAddScopeRow = () => {
    const cleanName = newScopeName.trim();
    const posPts = Number(newScopePosPoints);
    const negPts = Number(newScopeNegPoints);
    if (!cleanName) {
      setSettingsError('Isi nama cakupan terlebih dahulu.');
      return;
    }
    if (!Number.isInteger(posPts) || !Number.isInteger(negPts)) {
      setSettingsError('Poin positif dan negatif cakupan harus bilangan bulat.');
      return;
    }
    if (
      settingsScopesDraft.some(
        (s) => s.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      setSettingsError(`Cakupan "${cleanName}" sudah ada.`);
      return;
    }
    setSettingsScopesDraft((prev) => [
      ...prev,
      {
        id: `scope_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        name: cleanName,
        keywords: newScopeKeywords.trim(),
        positivePoints: posPts,
        negativePoints: negPts,
        isGeneral: cleanName.toLowerCase() === 'umum' && !newScopeKeywords.trim(),
      },
    ]);
    setNewScopeName('');
    setNewScopeKeywords('');
    setNewScopePosPoints('6');
    setNewScopeNegPoints('-6');
    setSettingsError(null);
  };

  const handleUpdateScopeRow = (
    id: string,
    patch: Partial<OwnerAchievementScopeRule>
  ) => {
    setSettingsScopesDraft((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleDeleteScopeRow = (id: string) => {
    if (settingsScopesDraft.length <= 1) {
      setSettingsError('Minimal harus ada 1 baris cakupan.');
      return;
    }
    setSettingsScopesDraft((prev) => prev.filter((row) => row.id !== id));
    setSettingsError(null);
  };

  const handleResetScopesDefaults = () => {
    setSettingsScopesDraft(
      JSON.parse(JSON.stringify(DEFAULT_OWNER_ACHIEVEMENT_SCOPES))
    );
    setSettingsError(null);
  };

  const handleSaveSettings = async () => {
    if (!data) return;
    const maxAct = Number(settingsMaxActiveInput);
    const minVal = Number(settingsTrustMinInput);
    const maxVal = Number(settingsTrustMaxInput);
    const defVal = Number(settingsDefaultTrustInput);
    const defSuccess = Number(settingsDefaultTrustOnSuccessInput);
    const defFailure = Number(settingsDefaultTrustOnFailureInput);
    const achAiMin = Number(settingsAchAiMinInput);
    const achAiMax = Number(settingsAchAiMaxInput);
    const achRepeatPct = Number(settingsAchRepeatPercentInput);

    if (!Number.isInteger(maxAct) || maxAct < 1) {
      setSettingsError('Batas objektif aktif maksimal harus bilangan bulat minimal 1.');
      return;
    }
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
      setSettingsError('Skala minimum dan maksimum kepercayaan harus berupa angka.');
      return;
    }
    if (maxVal <= minVal) {
      setSettingsError('Skala maksimum harus lebih besar dari skala minimum.');
      return;
    }
    if (!Number.isFinite(defVal) || defVal < minVal || defVal > maxVal) {
      setSettingsError(
        `Nilai awal kepercayaan harus berada di antara ${minVal} dan ${maxVal}.`
      );
      return;
    }
    if (
      settingsDefaultTrustOnSuccessInput.trim() === '' ||
      !Number.isInteger(defSuccess) ||
      defSuccess < 0
    ) {
      setSettingsError(
        'Efek kepercayaan bawaan jika berhasil harus bilangan bulat 0 atau positif (misal: 5 atau 0).'
      );
      return;
    }
    if (
      settingsDefaultTrustOnFailureInput.trim() === '' ||
      !Number.isInteger(defFailure) ||
      defFailure > 0
    ) {
      setSettingsError(
        'Efek kepercayaan bawaan jika gagal harus bilangan bulat 0 atau negatif (misal: -5 atau 0).'
      );
      return;
    }
    if (
      settingsAchAiMinInput.trim() === '' ||
      settingsAchAiMaxInput.trim() === '' ||
      !Number.isInteger(achAiMin) ||
      !Number.isInteger(achAiMax)
    ) {
      setSettingsError('Batas poin per laporan AI harus bilangan bulat.');
      return;
    }
    if (achAiMax < achAiMin) {
      setSettingsError(
        'Batas poin maksimal laporan AI tidak boleh lebih kecil dari batas minimal.'
      );
      return;
    }
    if (
      settingsAchRepeatPercentInput.trim() === '' ||
      !Number.isInteger(achRepeatPct) ||
      achRepeatPct < 0 ||
      achRepeatPct > 100
    ) {
      setSettingsError(
        'Pengali pengulangan di musim yang sama harus bilangan bulat antara 0% sampai 100%.'
      );
      return;
    }

    let parsedSeasonMaxPos: number | null = null;
    if (settingsAchSeasonMaxPosInput.trim() !== '') {
      const n = Number(settingsAchSeasonMaxPosInput);
      if (!Number.isInteger(n) || n < 0) {
        setSettingsError(
          'Batas poin positif per musim harus bilangan bulat 0 atau lebih (atau kosongkan).'
        );
        return;
      }
      parsedSeasonMaxPos = n;
    }

    let parsedSeasonMaxNeg: number | null = null;
    if (settingsAchSeasonMaxNegInput.trim() !== '') {
      const n = Number(settingsAchSeasonMaxNegInput);
      if (!Number.isInteger(n) || n > 0) {
        setSettingsError(
          'Batas poin negatif per musim harus bilangan bulat 0 atau negatif, misal -30 (atau kosongkan).'
        );
        return;
      }
      parsedSeasonMaxNeg = n;
    }

    const cleanedCatalog = settingsCatalogDraft
      .map((c) => ({ ...c, name: c.name.trim() }))
      .filter((c) => c.name !== '');
    if (cleanedCatalog.length === 0) {
      setSettingsError('Katalog jenis hadiah & hukuman tidak boleh kosong.');
      return;
    }

    const cleanedAchCatalog: OwnerAchievementCatalogItem[] = [];
    for (const row of settingsAchCatalogDraft) {
      const kw = row.keyword.trim();
      const tier = row.tierName.trim();
      const pts = Number(row.points);
      if (!kw || !tier || !Number.isFinite(pts)) {
        setSettingsError(
          'Setiap baris kamus pencapaian harus memiliki kata kunci, nama tingkat, dan angka poin yang valid.'
        );
        return;
      }
      cleanedAchCatalog.push({
        id: row.id,
        keyword: kw,
        tierName: tier,
        points: Math.round(pts),
      });
    }

    const cleanedPosDirs = Array.from(
      new Set(settingsPosDirsDraft.map((k) => k.trim()).filter(Boolean))
    );
    const cleanedNegDirs = Array.from(
      new Set(settingsNegDirsDraft.map((k) => k.trim()).filter(Boolean))
    );

    const cleanedScopes: OwnerAchievementScopeRule[] = [];
    for (const sc of settingsScopesDraft) {
      const name = sc.name.trim();
      const pos = Number(sc.positivePoints);
      const neg = Number(sc.negativePoints);
      if (!name || !Number.isFinite(pos) || !Number.isFinite(neg)) {
        setSettingsError(
          'Setiap baris cakupan harus memiliki nama dan angka poin positif/negatif yang valid.'
        );
        return;
      }
      cleanedScopes.push({
        id: sc.id,
        name,
        keywords: sc.keywords.trim(),
        positivePoints: Math.round(pos),
        negativePoints: Math.round(neg),
        isGeneral: Boolean(sc.isGeneral),
      });
    }
    if (cleanedScopes.length === 0) {
      setSettingsError('Daftar cakupan pencapaian tidak boleh kosong.');
      return;
    }

    const nextSettings: OwnerObjectivesSettings = {
      maxActiveObjectives: maxAct,
      trustMin: Math.round(minVal),
      trustMax: Math.round(maxVal),
      defaultTrustValue: Math.round(defVal),
      defaultTrustOnSuccess: defSuccess,
      defaultTrustOnFailure: defFailure,
      itemCatalog: cleanedCatalog,
      achievementCatalog: cleanedAchCatalog,
      achievementPositiveDirections: cleanedPosDirs,
      achievementNegativeDirections: cleanedNegDirs,
      achievementScopes: cleanedScopes,
      achievementAutoAiOnLowConfidence: settingsAutoAiLowConfInput,
      achievementAiMinPoints: achAiMin,
      achievementAiMaxPoints: achAiMax,
      achievementRepeatPercent: achRepeatPct,
      achievementSeasonMaxPositive: parsedSeasonMaxPos,
      achievementSeasonMaxNegative: parsedSeasonMaxNeg,
    };

    const clampedCurrentTrust = clampTrustValue(
      data.trustValue,
      nextSettings.trustMin,
      nextSettings.trustMax
    );

    const ok = await persistData({
      ...data,
      trustValue: clampedCurrentTrust,
      settings: nextSettings,
    });
    if (ok) {
      syncSettingsDrafts(nextSettings);
      showTempSuccess('Pengaturan Objektif Owner disimpan.');
    }
  };

  if (loading) {
    return <WorkspaceSkeleton label="Memuat data Objektif Owner" />;
  }

  const ownerCell = isOwnerCompact ? 'py-2 px-3' : 'py-2.5 px-3.5';

  return (
    <div className="space-y-6">
      <PageHeroBand
        moduleGroup="objectives"
        eyebrow={`Data Save · Musim aktif ${currentSeason.seasonYear}`}
        title="Objektif Owner"
        subtitle="Catat target dari pemilik klub lintas musim, pantau kepercayaan owner, serta kelola hadiah dan hukuman secara manual."
        icon={<Target className="w-5 h-5" />}
        stats={[
          {
            label: 'Objektif Aktif',
            value: `${activeCount} / ${maxActiveLimit}`,
            numericValue: activeCount,
            formatValue: (n) => `${Math.round(n)} / ${maxActiveLimit}`,
            hint:
              activeCount >= maxActiveLimit
                ? 'Slot aktif penuh'
                : `Tersisa ${maxActiveLimit - activeCount} slot aktif`,
            tone: activeCount >= maxActiveLimit ? 'warning' : 'accent',
          },
          {
            label: 'Hadiah Belum Diklaim',
            value: `${unclaimedRewardsCount}`,
            numericValue: unclaimedRewardsCount,
            hint: 'Dari objektif berstatus Berhasil',
            tone: 'success',
          },
          {
            label: 'Hukuman & Lewat Batas',
            value: `${unappliedPenaltiesCount} / ${overdueObjectiveIds.size}`,
            numericValue: unappliedPenaltiesCount,
            formatValue: (n) => `${Math.round(n)} / ${overdueObjectiveIds.size}`,
            hint: `${unappliedPenaltiesCount} hukuman pending · ${overdueObjectiveIds.size} melewati batas`,
            tone:
              unappliedPenaltiesCount > 0 || overdueObjectiveIds.size > 0
                ? 'danger'
                : 'default',
          },
        ]}
        actions={
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
            <AppButton
              type="button"
              variant={showSettings ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setShowSettings((prev) => !prev)}
              className="flex-1 sm:flex-none"
            >
              <Settings className="w-4 h-4" />
              <span>Pengaturan</span>
            </AppButton>

            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={openAddObjectiveModal}
              className="flex-1 sm:flex-none"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Objektif</span>
            </AppButton>
          </div>
        }
        belowStats={
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--app-text-secondary)]">
            <div className="flex items-start sm:items-center gap-2">
              <Info className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
              <span className="break-words">
                Hadiah, hukuman, dan status objektif dicatat manual tanpa mengubah data game otomatis.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-amber-500" />
              <span>Tanggal game:</span>
              <strong className="text-[var(--app-text)]">{formatShortIdDate(currentGameDate)}</strong>
            </div>
          </div>
        }
      />

      {/* Limit Rejected Warning */}
      {limitRejectedMsg && (
        <div className="app-toast-in">
          <AppAlert
            tone="warning"
            icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
            action={
              <button
                type="button"
                onClick={() => setLimitRejectedMsg(null)}
                aria-label="Tutup peringatan"
                className="p-1.5 rounded-lg hover:bg-amber-500/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            }
          >
            <span className="font-semibold">{limitRejectedMsg}</span>
          </AppAlert>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4 shrink-0" />}
          title="Gagal Menyimpan / Memuat Data Objektif Owner"
        >
          <span className="font-mono text-xs break-words block">{error}</span>
        </AppAlert>
      )}

      {successMsg && (
        <div className="app-toast-in">
          <AppAlert tone="success" icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}>
            {successMsg}
          </AppAlert>
        </div>
      )}

      {/* ============================================================== */}
      {/* METER KEPERCAYAAN OWNER (DI BAGIAN ATAS HALAMAN)               */}
      {/* ============================================================== */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--app-text-muted)] uppercase tracking-wider flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-500" />
              <span>Meter Kepercayaan Owner</span>
            </div>
            <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
              <span className="text-2xl sm:text-3xl font-extrabold text-[var(--app-text)] tabular-nums">
                <AnimatedNumber value={trustValue} />
              </span>
              <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                / {trustMax} (Skala {trustMin} – {trustMax})
              </span>
              <span className={`text-xs font-bold ${trustZone.textClass}`}>
                · {trustZone.label}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={openAchievementModal}
              className="flex-1 sm:flex-none"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Laporkan Pencapaian</span>
            </AppButton>

            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={openManualTrustModal}
              className="flex-1 sm:flex-none"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
              <span>Koreksi manual</span>
            </AppButton>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <AnimatedProgressBar
            value={Math.max(0, Math.min(100, trustPercent))}
            max={100}
            tone={trustPercent < 30 ? 'danger' : trustPercent <= 70 ? 'warning' : 'success'}
            heightClass="h-3.5"
          />
          <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)] tabular-nums gap-2">
            <span>{trustMin} (Kritis &lt;30%)</span>
            <span>30% – 70% Stabil</span>
            <span>&gt;70% Tinggi ({trustMax})</span>
          </div>
        </div>
      </section>

      {/* ============================================================== */}
      {/* PANEL PENGATURAN (COLLAPSIBLE)                                 */}
      {/* ============================================================== */}
      {showSettings && (
        <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-5`}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <Settings className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
              <h2 className="text-sm font-bold text-[var(--app-text)] truncate">
                Pengaturan Objektif Owner (Tersimpan per Save)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              aria-label="Tutup pengaturan"
              className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {settingsError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
              {settingsError}
            </AppAlert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Batas Objektif Aktif Maksimal
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={settingsMaxActiveInput}
                onChange={(e) => setSettingsMaxActiveInput(e.target.value)}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Skala Minimum Kepercayaan
              </label>
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={settingsTrustMinInput}
                onChange={(e) => setSettingsTrustMinInput(e.target.value)}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Skala Maksimum Kepercayaan
              </label>
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={settingsTrustMaxInput}
                onChange={(e) => setSettingsTrustMaxInput(e.target.value)}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Nilai Awal Kepercayaan
              </label>
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={settingsDefaultTrustInput}
                onChange={(e) => setSettingsDefaultTrustInput(e.target.value)}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>

          {/* Efek Kepercayaan Bawaan */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
            <div>
              <h3 className="text-xs font-bold text-[var(--app-text)]">
                Efek Kepercayaan Bawaan
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                Dipakai otomatis oleh objektif yang efek kepercayaannya dikosongkan. Atur ke 0 untuk menonaktifkan nilai bawaan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                  Nilai Bawaan jika Berhasil (≥ 0)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={settingsDefaultTrustOnSuccessInput}
                  onChange={(e) =>
                    setSettingsDefaultTrustOnSuccessInput(e.target.value)
                  }
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-rose-700 dark:text-rose-300 mb-1">
                  Nilai Bawaan jika Gagal (≤ 0)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  max={0}
                  step={1}
                  value={settingsDefaultTrustOnFailureInput}
                  onChange={(e) =>
                    setSettingsDefaultTrustOnFailureInput(e.target.value)
                  }
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Katalog Jenis Hadiah & Hukuman */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
            <div>
              <h3 className="text-xs font-bold text-[var(--app-text)]">
                Katalog Jenis Hadiah &amp; Hukuman
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                Daftar jenis ini muncul pada pilihan hadiah dan hukuman saat menambah atau mengedit objektif.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newCatalogName}
                onChange={(e) => setNewCatalogName(e.target.value)}
                placeholder="Tambah jenis baru (misal: Hak transfer khusus)..."
                className={`flex-1 ${APP_INPUT_CLS}`}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddCatalogItem}
              >
                <Plus className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>Tambah Jenis</span>
              </AppButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {settingsCatalogDraft.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center gap-2 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2.5 py-1.5"
                >
                  <input
                    type="text"
                    value={cat.name}
                    onChange={(e) => handleUpdateCatalogName(cat.id, e.target.value)}
                    className="flex-1 min-w-0 bg-transparent text-xs text-[var(--app-text)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteCatalogItem(cat.id)}
                    title="Hapus jenis"
                    className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Aturan Keseimbangan Pencapaian */}
          <div className="space-y-3 pt-2 border-t border-[var(--app-border)]">
            <div>
              <h3 className="text-xs font-bold text-[var(--app-text)]">
                Aturan Keseimbangan Laporan Pencapaian
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                Atur pengali pengulangan pada musim yang sama, batas poin per musim, serta batas skala saran AI.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Pengali Pengulangan (%)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  value={settingsAchRepeatPercentInput}
                  onChange={(e) =>
                    setSettingsAchRepeatPercentInput(e.target.value)
                  }
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
                <p className="mt-1 text-[10px] text-[var(--app-text-muted)]">
                  100 = dimatikan
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                  Batas Positif / Musim
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={settingsAchSeasonMaxPosInput}
                  onChange={(e) =>
                    setSettingsAchSeasonMaxPosInput(e.target.value)
                  }
                  placeholder="Tanpa batas"
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
                <p className="mt-1 text-[10px] text-[var(--app-text-muted)]">
                  Kosong = tanpa batas
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-rose-700 dark:text-rose-300 mb-1">
                  Batas Negatif / Musim
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  max={0}
                  step={1}
                  value={settingsAchSeasonMaxNegInput}
                  onChange={(e) =>
                    setSettingsAchSeasonMaxNegInput(e.target.value)
                  }
                  placeholder="Tanpa batas (misal -30)"
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
                <p className="mt-1 text-[10px] text-[var(--app-text-muted)]">
                  Kosong = tanpa batas (≤ 0)
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Batas Poin Min (AI/Koreksi)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  step={1}
                  value={settingsAchAiMinInput}
                  onChange={(e) => setSettingsAchAiMinInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Batas Poin Maks (AI/Koreksi)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  step={1}
                  value={settingsAchAiMaxInput}
                  onChange={(e) => setSettingsAchAiMaxInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settingsAutoAiLowConfInput}
                onChange={(e) =>
                  setSettingsAutoAiLowConfInput(e.target.checked)
                }
                className="w-4 h-4 accent-[var(--club-primary)] cursor-pointer shrink-0"
              />
              <span>
                Gunakan AI otomatis saat keyakinan rendah (hanya mengusulkan, tetap perlu konfirmasi)
              </span>
            </label>
          </div>

          {/* Kamus Pencapaian */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[var(--app-text)]">
                  Kamus Frasa Pencapaian ({settingsAchCatalogDraft.length})
                </h3>
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  Prioritas tertinggi (keyakinan tinggi). Pisahkan sinonim dengan &quot;/&quot;. Jika lebih dari satu cocok, dipilih nilai mutlak terbesar.
                </p>
              </div>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetAchCatalogDefaults}
                className="self-start sm:self-auto"
              >
                Reset ke Bawaan
              </AppButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newAchKeyword}
                onChange={(e) => setNewAchKeyword(e.target.value)}
                placeholder="Kata kunci (misal: europa league / liga eropa)"
                className={`sm:col-span-5 ${APP_INPUT_CLS}`}
              />
              <input
                type="text"
                value={newAchTierName}
                onChange={(e) => setNewAchTierName(e.target.value)}
                placeholder="Nama tingkat (misal: Besar)"
                className={`sm:col-span-3 ${APP_INPUT_CLS}`}
              />
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={newAchPoints}
                onChange={(e) => setNewAchPoints(e.target.value)}
                placeholder="Poin"
                className={`sm:col-span-2 ${APP_INPUT_CLS} tabular-nums`}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddAchCatalogRow}
                className="sm:col-span-2"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>Tambah</span>
              </AppButton>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
              {settingsAchCatalogDraft.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2.5 py-2"
                >
                  <input
                    type="text"
                    value={row.keyword}
                    onChange={(e) =>
                      handleUpdateAchCatalogRow(row.id, { keyword: e.target.value })
                    }
                    placeholder="Kata kunci"
                    className="sm:col-span-6 bg-transparent text-xs text-[var(--app-text)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={row.tierName}
                    onChange={(e) =>
                      handleUpdateAchCatalogRow(row.id, { tierName: e.target.value })
                    }
                    placeholder="Tingkat"
                    className="sm:col-span-3 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)]"
                  />
                  <div className="sm:col-span-3 flex items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      value={row.points}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        handleUpdateAchCatalogRow(row.id, {
                          points: Number.isFinite(val) ? Math.round(val) : 0,
                        });
                      }}
                      className={`flex-1 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-xs text-right font-mono tabular-nums focus:outline-none focus:border-[var(--club-primary)] ${
                        row.points > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : row.points < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[var(--app-text-secondary)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteAchCatalogRow(row.id)}
                      title="Hapus baris kamus"
                      className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Daftar Arah (Positif & Negatif) untuk Mesin Lokal */}
          <div className="space-y-3 pt-2 border-t border-[var(--app-border)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[var(--app-text)]">
                  Daftar Kata Arah Mesin Lokal (Positif &amp; Negatif)
                </h3>
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  Menentukan apakah kejadian berdampak positif atau negatif jika tidak cocok kamus frasa.
                </p>
              </div>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetDirectionsDefaults}
                className="self-start sm:self-auto"
              >
                Reset Arah ke Bawaan
              </AppButton>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Arah Positif */}
              <div className="space-y-2 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  Arah Positif ({settingsPosDirsDraft.length})
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPosDirInput}
                    onChange={(e) => setNewPosDirInput(e.target.value)}
                    placeholder="Tambah kata positif..."
                    className={`flex-1 ${APP_INPUT_CLS}`}
                  />
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleAddDirectionKeyword('POS')}
                  >
                    Tambah
                  </AppButton>
                </div>
                <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                  {settingsPosDirsDraft.map((kw, idx) => (
                    <div
                      key={`pos_${idx}`}
                      className="flex items-center gap-1.5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1"
                    >
                      <input
                        type="text"
                        value={kw}
                        onChange={(e) =>
                          handleUpdateDirectionKeyword('POS', idx, e.target.value)
                        }
                        className="flex-1 min-w-0 bg-transparent text-xs text-[var(--app-text)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteDirectionKeyword('POS', idx)}
                        className="text-[var(--app-text-muted)] hover:text-rose-500 p-0.5 cursor-pointer"
                        title="Hapus kata"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Arah Negatif */}
              <div className="space-y-2 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <div className="text-xs font-bold text-rose-700 dark:text-rose-400">
                  Arah Negatif ({settingsNegDirsDraft.length})
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newNegDirInput}
                    onChange={(e) => setNewNegDirInput(e.target.value)}
                    placeholder="Tambah kata negatif..."
                    className={`flex-1 ${APP_INPUT_CLS}`}
                  />
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleAddDirectionKeyword('NEG')}
                  >
                    Tambah
                  </AppButton>
                </div>
                <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                  {settingsNegDirsDraft.map((kw, idx) => (
                    <div
                      key={`neg_${idx}`}
                      className="flex items-center gap-1.5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1"
                    >
                      <input
                        type="text"
                        value={kw}
                        onChange={(e) =>
                          handleUpdateDirectionKeyword('NEG', idx, e.target.value)
                        }
                        className="flex-1 min-w-0 bg-transparent text-xs text-[var(--app-text)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteDirectionKeyword('NEG', idx)}
                        className="text-[var(--app-text-muted)] hover:text-rose-500 p-0.5 cursor-pointer"
                        title="Hapus kata"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Daftar Cakupan & Tabel Poin Dasar (Arah x Cakupan) */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--app-border)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[var(--app-text)]">
                  Tabel Cakupan &amp; Poin Dasar ({settingsScopesDraft.length})
                </h3>
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  Pisahkan kata kunci cakupan dengan koma. Kata &quot;final&quot;, &quot;lolos&quot;, &quot;qualify&quot;, atau &quot;reach&quot; mengalikan poin positif dengan 50%.
                </p>
              </div>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetScopesDefaults}
                className="self-start sm:self-auto"
              >
                Reset Cakupan ke Bawaan
              </AppButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newScopeName}
                onChange={(e) => setNewScopeName(e.target.value)}
                placeholder="Nama cakupan"
                className={`sm:col-span-3 ${APP_INPUT_CLS}`}
              />
              <input
                type="text"
                value={newScopeKeywords}
                onChange={(e) => setNewScopeKeywords(e.target.value)}
                placeholder="Kata kunci (pisah koma, kosong = umum)"
                className={`sm:col-span-4 ${APP_INPUT_CLS}`}
              />
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={newScopePosPoints}
                onChange={(e) => setNewScopePosPoints(e.target.value)}
                placeholder="Positif"
                className={`sm:col-span-2 ${APP_INPUT_CLS} text-emerald-600 dark:text-emerald-400 tabular-nums`}
              />
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={newScopeNegPoints}
                onChange={(e) => setNewScopeNegPoints(e.target.value)}
                placeholder="Negatif"
                className={`sm:col-span-2 ${APP_INPUT_CLS} text-rose-600 dark:text-rose-400 tabular-nums`}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddScopeRow}
                className="sm:col-span-1"
                title="Tambah cakupan"
              >
                <Plus className="w-4 h-4 text-[var(--club-accent-text)]" />
              </AppButton>
            </div>

            <div className="space-y-1.5">
              {settingsScopesDraft.map((sc) => (
                <div
                  key={sc.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2.5 py-2"
                >
                  <input
                    type="text"
                    value={sc.name}
                    onChange={(e) =>
                      handleUpdateScopeRow(sc.id, { name: e.target.value })
                    }
                    placeholder="Nama cakupan"
                    className="sm:col-span-3 bg-transparent text-xs font-semibold text-[var(--app-text)] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={sc.keywords}
                    onChange={(e) =>
                      handleUpdateScopeRow(sc.id, { keywords: e.target.value })
                    }
                    placeholder="(kosong = umum)"
                    className="sm:col-span-4 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)]"
                  />
                  <div className="sm:col-span-2 flex items-center gap-1">
                    <span className="text-[10px] text-[var(--app-text-muted)] sm:hidden">+</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      value={sc.positivePoints}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        handleUpdateScopeRow(sc.id, {
                          positivePoints: Number.isFinite(val)
                            ? Math.round(val)
                            : 0,
                        });
                      }}
                      className="w-full bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-xs text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 focus:outline-none focus:border-[var(--club-primary)]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-1">
                    <span className="text-[10px] text-[var(--app-text-muted)] sm:hidden">-</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      value={sc.negativePoints}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        handleUpdateScopeRow(sc.id, {
                          negativePoints: Number.isFinite(val)
                            ? Math.round(val)
                            : 0,
                        });
                      }}
                      className="w-full bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2 py-1 text-xs text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 focus:outline-none focus:border-[var(--club-primary)]"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleDeleteScopeRow(sc.id)}
                      title="Hapus cakupan"
                      className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-[var(--app-border)]">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (data) syncSettingsDrafts(data.settings);
                setShowSettings(false);
              }}
              className="w-full sm:w-auto"
            >
              Tutup
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              disabled={saving}
              onClick={handleSaveSettings}
              className="w-full sm:w-auto"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Pengaturan</span>
            </AppButton>
          </div>
        </section>
      )}

      {/* ============================================================== */}
      {/* DAFTAR OBJEKTIF                                                */}
      {/* ============================================================== */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
              Daftar Objektif
            </h2>
            <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
              Menampilkan {Math.min(visibleObjectivesCount, filteredAndSortedObjectives.length)} dari{' '}
              {filteredAndSortedObjectives.length} objektif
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
                placeholder="Cari judul, deskripsi, atau pemicu objektif..."
                aria-label="Cari objektif owner"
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
                    { id: 'ACTIVE', label: 'Aktif' },
                    { id: 'FINISHED', label: 'Selesai' },
                    { id: 'ALL', label: 'Semua' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setVisibleObjectivesCount(20);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-[var(--app-surface)] text-[var(--club-accent-text)] shadow-sm'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                <select
                  aria-label="Urutkan objektif"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as SortOption)}
                  className={`${APP_SELECT_CLS} min-w-0`}
                >
                  <option value="DATE_DESC">Tanggal diberikan (Terbaru)</option>
                  <option value="DATE_ASC">Tanggal diberikan (Terlama)</option>
                  <option value="DEADLINE_ASC">Batas waktu (Terdekat)</option>
                  <option value="DEADLINE_DESC">Batas waktu (Terjauh)</option>
                </select>
              </div>
            </ResponsiveFilterControls>
          </div>
        </div>

        {filteredAndSortedObjectives.length === 0 ? (
          <AppEmptyState
            icon={<Target className="w-6 h-6" />}
            title={
              data && data.objectives.length === 0
                ? 'Belum ada objektif owner'
                : 'Tidak ada objektif yang sesuai'
            }
            description={
              data && data.objectives.length === 0
                ? 'Belum ada objektif owner yang dicatat pada save ini.'
                : 'Coba ubah filter status atau kata kunci pencarian.'
            }
            action={
              statusFilter === 'ACTIVE' && !debouncedObjectiveSearch.trim() ? (
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddObjectiveModal}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Objektif Pertama</span>
                </AppButton>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredAndSortedObjectives.slice(0, visibleObjectivesCount).map((obj, idx) => {
              const isOverdue = overdueObjectiveIds.has(obj.id);
              const progressPct =
                obj.hasProgress && obj.progressTarget && obj.progressTarget > 0
                  ? Math.min(100, (obj.progressCurrent / obj.progressTarget) * 100)
                  : 0;
              const draftVal =
                progressDrafts[obj.id] !== undefined
                  ? progressDrafts[obj.id]
                  : String(obj.progressCurrent);

              const mobileMenuItems = [
                ...(obj.status === 'ACTIVE' && canManualDetermine(obj)
                  ? [
                      {
                        id: 'succeed',
                        label: 'Tandai Berhasil',
                        icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
                        onClick: () => requestStatusChange(obj, 'SUCCEEDED'),
                        disabled: saving,
                      },
                      {
                        id: 'fail',
                        label: 'Tandai Gagal',
                        icon: <XCircle className="w-3.5 h-3.5 text-rose-500" />,
                        onClick: () => requestStatusChange(obj, 'FAILED'),
                        disabled: saving,
                        tone: 'danger' as const,
                      },
                    ]
                  : []),
                ...(obj.status === 'ACTIVE'
                  ? [
                      {
                        id: 'cancel',
                        label: isAutoObjectiveLocked(obj)
                          ? 'Batalkan (Terkunci)'
                          : 'Batalkan Objektif',
                        icon: <Ban className="w-3.5 h-3.5" />,
                        onClick: () => requestStatusChange(obj, 'CANCELLED'),
                        disabled: saving || isAutoObjectiveLocked(obj),
                      },
                    ]
                  : []),
                ...((obj.status === 'SUCCEEDED' || obj.status === 'FAILED') &&
                !appliedTrustObjectiveIds.has(obj.id)
                  ? [
                      {
                        id: 'apply-trust',
                        label: 'Terapkan Efek Meter',
                        icon: <Zap className="w-3.5 h-3.5 text-amber-500" />,
                        onClick: () => requestApplyObjectiveTrust(obj),
                        disabled: saving,
                      },
                    ]
                  : []),
                {
                  id: 'edit',
                  label: 'Edit Objektif',
                  icon: <Edit2 className="w-3.5 h-3.5" />,
                  onClick: () => openEditObjectiveModal(obj),
                },
                {
                  id: 'delete',
                  label: isAutoObjectiveLocked(obj) ? 'Hapus (Terkunci)' : 'Hapus Objektif',
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  onClick: () =>
                    setConfirmState({
                      isOpen: true,
                      type: 'DELETE_OBJECTIVE',
                      targetObjectiveId: obj.id,
                      title: 'Hapus Objektif Owner',
                      message: `Hapus objektif "${obj.title}" secara permanen?`,
                      confirmLabel: 'Hapus Objektif',
                      isDestructive: true,
                    }),
                  disabled: isAutoObjectiveLocked(obj),
                  tone: 'danger' as const,
                },
              ];

              return (
                <StaggerItem key={obj.id} index={idx}>
                  <article
                    className={`${APP_CARD_CLS} ${APP_CARD_INTERACTIVE_CLS} p-4 sm:p-5 space-y-3.5`}
                  >
                    {/* Top Row: Status + Title + Actions */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap min-w-0">
                            {obj.status === 'SUCCEEDED' ? (
                              <StatusBadge tone="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                                Berhasil
                              </StatusBadge>
                            ) : obj.status === 'FAILED' ? (
                              <StatusBadge tone="danger" icon={<XCircle className="w-3.5 h-3.5" />}>
                                Gagal
                              </StatusBadge>
                            ) : obj.status === 'CANCELLED' ? (
                              <StatusBadge tone="neutral" icon={<Ban className="w-3.5 h-3.5" />}>
                                Dibatalkan
                              </StatusBadge>
                            ) : (
                              <StatusBadge tone="info" icon={<Target className="w-3.5 h-3.5" />}>
                                Aktif
                              </StatusBadge>
                            )}

                            <h3 className="text-sm sm:text-base font-bold text-[var(--app-text)] break-words">
                              {obj.title}
                            </h3>
                            {obj.isAutoGenerated && (
                              <StatusBadge tone="accent">Otomatis</StatusBadge>
                            )}
                          </div>

                        <div className="md:hidden shrink-0">
                          <ResponsiveActionMenu
                            items={mobileMenuItems}
                            ariaLabel={`Aksi objektif ${obj.title}`}
                          />
                        </div>
                      </div>

                      {obj.description && (
                        <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed break-words">
                          {obj.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--app-text-muted)] tabular-nums">
                        <span>
                          Diberikan:{' '}
                          <strong className="text-[var(--app-text)]">
                            {formatShortIdDate(obj.givenDate)}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Batas waktu:{' '}
                          <strong className="text-[var(--app-text)]">
                            {formatObjectiveDeadline(obj)}
                          </strong>
                        </span>
                        {obj.triggerReason && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="break-words">
                              Pemicu:{' '}
                              <span className="text-[var(--app-text-secondary)]">
                                {obj.triggerReason}
                              </span>
                            </span>
                          </>
                        )}
                        {obj.status !== 'ACTIVE' && obj.completedGameDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Ditentukan:{' '}
                              <span className="text-[var(--app-text-secondary)]">
                                {formatShortIdDate(obj.completedGameDate)}
                                {obj.completedSeasonYear
                                  ? ` (Musim ${obj.completedSeasonYear})`
                                  : ''}
                              </span>
                            </span>
                          </>
                        )}
                      </div>

                      {obj.status === 'ACTIVE' && !canManualDetermine(obj) && (
                        <div className="md:hidden pt-0.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px] font-semibold text-sky-600 dark:text-sky-300">
                            Penutupan otomatis
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Desktop Action Buttons */}
                    <div className="hidden md:flex flex-wrap items-center gap-2 shrink-0">
                      {obj.status === 'ACTIVE' && (
                        <>
                          {canManualDetermine(obj) ? (
                            <>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => requestStatusChange(obj, 'SUCCEEDED')}
                                className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Berhasil</span>
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => requestStatusChange(obj, 'FAILED')}
                                className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Gagal</span>
                              </button>
                            </>
                          ) : (
                            <span
                              title="Objektif terukur ditutup otomatis oleh sistem saat target tercapai atau batas waktu terlewati (nyalakan 'Izinkan penentuan manual' di Kotak Masuk jika ingin menentukan secara manual)."
                              className="px-2.5 py-1.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px] font-semibold text-sky-600 dark:text-sky-300"
                            >
                              Penutupan otomatis
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={saving || isAutoObjectiveLocked(obj)}
                            onClick={() => requestStatusChange(obj, 'CANCELLED')}
                            title={
                              isAutoObjectiveLocked(obj)
                                ? "Objektif otomatis tidak bisa dibatalkan (aktifkan 'Izinkan membatalkan objektif otomatis' di Kotak Masuk jika diperlukan)."
                                : 'Batalkan objektif'
                            }
                            className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-secondary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Batalkan</span>
                          </button>
                        </>
                      )}

                      {(obj.status === 'SUCCEEDED' || obj.status === 'FAILED') &&
                        !appliedTrustObjectiveIds.has(obj.id) && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => requestApplyObjectiveTrust(obj)}
                            className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
                          >
                            <Zap className="w-3.5 h-3.5 text-amber-500" />
                            <span>Terapkan efek</span>
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => openEditObjectiveModal(obj)}
                        title="Edit objektif"
                        className="p-2 rounded-xl border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isAutoObjectiveLocked(obj)}
                        onClick={() =>
                          setConfirmState({
                            isOpen: true,
                            type: 'DELETE_OBJECTIVE',
                            targetObjectiveId: obj.id,
                            title: 'Hapus Objektif Owner',
                            message: `Hapus objektif "${obj.title}" secara permanen?`,
                            confirmLabel: 'Hapus Objektif',
                            isDestructive: true,
                          })
                        }
                        title={
                          isAutoObjectiveLocked(obj)
                            ? "Objektif otomatis tidak bisa dihapus (aktifkan 'Izinkan membatalkan objektif otomatis' di Kotak Masuk jika diperlukan)."
                            : 'Hapus objektif'
                        }
                        className="p-2 rounded-xl border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface-2)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Overdue Warning */}
                  {isOverdue && canManualDetermine(obj) && (
                    <AppAlert
                      tone="warning"
                      icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
                    >
                      <span className="font-semibold">
                        Batas waktu terlewati, tentukan hasilnya
                      </span>
                    </AppAlert>
                  )}

                  {/* Progress Section (if enabled) */}
                  {obj.hasProgress && obj.progressTarget !== null && (
                    <div className="pt-2.5 border-t border-[var(--app-border)] space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="text-xs text-[var(--app-text-secondary)] tabular-nums">
                          Progres:{' '}
                          <strong className="text-[var(--app-text)]">
                            {obj.progressCurrent} / {obj.progressTarget}
                            {obj.progressUnit ? ` ${obj.progressUnit}` : ''}
                          </strong>
                        </div>

                        {obj.status === 'ACTIVE' && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              step={1}
                              aria-label={`Nilai progres ${obj.title}`}
                              value={draftVal}
                              onChange={(e) =>
                                setProgressDrafts((prev) => ({
                                  ...prev,
                                  [obj.id]: e.target.value,
                                }))
                              }
                              onBlur={() => {
                                const parsed = Number(draftVal);
                                if (
                                  draftVal.trim() !== '' &&
                                  Number.isFinite(parsed) &&
                                  parsed !== obj.progressCurrent
                                ) {
                                  handleUpdateProgressValue(obj.id, parsed);
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  const parsed = Number(draftVal);
                                  if (draftVal.trim() !== '' && Number.isFinite(parsed)) {
                                    handleUpdateProgressValue(obj.id, parsed);
                                  }
                                }
                              }}
                              className="w-20 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--app-text)] text-center tabular-nums focus:outline-none focus:border-[var(--club-primary)]"
                            />
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                handleUpdateProgressValue(
                                  obj.id,
                                  obj.progressCurrent + 1
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-[var(--club-primary-soft)] hover:opacity-90 border border-[var(--club-primary-border)] text-[var(--club-accent-text)] text-xs font-bold tabular-nums cursor-pointer disabled:opacity-50"
                            >
                              +1
                            </button>
                          </div>
                        )}
                      </div>

                      <AnimatedProgressBar
                        value={progressPct}
                        max={100}
                        tone={obj.progressCurrent >= obj.progressTarget ? 'success' : 'info'}
                        heightClass="h-2"
                      />
                    </div>
                  )}

                  {/* Summary footer: Trust Effects + Rewards + Penalties */}
                  <div className="pt-2.5 border-t border-[var(--app-border)] grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                    {/* Efek Kepercayaan */}
                    {(() => {
                      const eff = data
                        ? resolveEffectiveObjectiveTrust(obj, data.settings)
                        : {
                            onSuccess: obj.trustOnSuccess ?? 5,
                            onSuccessIsDefault: obj.trustOnSuccess === null,
                            onFailure: obj.trustOnFailure ?? -5,
                            onFailureIsDefault: obj.trustOnFailure === null,
                          };
                      const alreadyApplied = appliedTrustObjectiveIds.has(obj.id);
                      return (
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider flex items-center gap-1">
                            <Gauge className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                            <span>Efek Kepercayaan</span>
                          </div>
                          <div className="text-[var(--app-text-secondary)] tabular-nums space-y-0.5">
                            <div>
                              Berhasil:{' '}
                              {eff.onSuccess === 0 ? (
                                <span className="text-[var(--app-text-muted)] font-semibold">
                                  0 (nonaktif)
                                </span>
                              ) : (
                                <strong className="text-emerald-600 dark:text-emerald-400">
                                  {formatTrustDelta(eff.onSuccess)}
                                </strong>
                              )}
                              {eff.onSuccessIsDefault && (
                                <span className="text-[var(--app-text-muted)] ml-1">(bawaan)</span>
                              )}
                            </div>
                            <div>
                              Gagal:{' '}
                              {eff.onFailure === 0 ? (
                                <span className="text-[var(--app-text-muted)] font-semibold">
                                  0 (nonaktif)
                                </span>
                              ) : (
                                <strong className="text-rose-600 dark:text-rose-400">
                                  {formatTrustDelta(eff.onFailure)}
                                </strong>
                              )}
                              {eff.onFailureIsDefault && (
                                <span className="text-[var(--app-text-muted)] ml-1">(bawaan)</span>
                              )}
                            </div>
                            {(obj.status === 'SUCCEEDED' ||
                              obj.status === 'FAILED') && (
                              <div className="text-[11px] pt-0.5">
                                {alreadyApplied ? (
                                  <span className="text-emerald-600 dark:text-emerald-400">
                                    Sudah diterapkan ke meter
                                  </span>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-300">
                                    Belum mengubah meter
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Hadiah */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider flex items-center gap-1">
                        <Gift className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Hadiah ({obj.rewards.length})</span>
                      </div>
                      {obj.rewards.length === 0 ? (
                        <div className="text-[var(--app-text-muted)]">Tidak ada hadiah</div>
                      ) : (
                        <ul className="space-y-1">
                          {obj.rewards.map((r) => (
                            <li
                              key={r.id}
                              className="flex items-start justify-between gap-2 text-[var(--app-text-secondary)]"
                            >
                              <span className="min-w-0 break-words">
                                <span className="text-[var(--app-text-muted)]">
                                  [{r.categoryName}]
                                </span>{' '}
                                {r.description || '-'}
                                {r.value ? ` (${r.value})` : ''}
                              </span>
                              {obj.status === 'SUCCEEDED' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleRewardClaimed(obj.id, r.id)
                                  }
                                  className={`shrink-0 text-[11px] font-semibold underline cursor-pointer ${
                                    r.isClaimed
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-amber-600 dark:text-amber-300'
                                  }`}
                                >
                                  {r.isClaimed ? 'Sudah diklaim' : 'Belum diklaim'}
                                </button>
                              ) : (
                                <span className="shrink-0 text-[11px] text-[var(--app-text-muted)]">
                                  {r.isClaimed ? 'Sudah diklaim' : 'Belum diklaim'}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Hukuman */}
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                        <span>Hukuman ({obj.penalties.length})</span>
                      </div>
                      {obj.penalties.length === 0 ? (
                        <div className="text-[var(--app-text-muted)]">Tidak ada hukuman</div>
                      ) : (
                        <ul className="space-y-1">
                          {obj.penalties.map((p) => (
                            <li
                              key={p.id}
                              className="flex items-start justify-between gap-2 text-[var(--app-text-secondary)]"
                            >
                              <span className="min-w-0 break-words">
                                <span className="text-[var(--app-text-muted)]">
                                  [{p.categoryName}]
                                </span>{' '}
                                {p.description || '-'}
                                {p.value ? ` (${p.value})` : ''}
                              </span>
                              {obj.status === 'FAILED' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTogglePenaltyApplied(obj.id, p.id)
                                  }
                                  className={`shrink-0 text-[11px] font-semibold underline cursor-pointer ${
                                    p.isApplied
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-300'
                                  }`}
                                >
                                  {p.isApplied
                                    ? 'Sudah diterapkan'
                                    : 'Belum diterapkan'}
                                </button>
                              ) : (
                                <span className="shrink-0 text-[11px] text-[var(--app-text-muted)]">
                                  {p.isApplied
                                    ? 'Sudah diterapkan'
                                    : 'Belum diterapkan'}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </article>
                </StaggerItem>
              );
            })}

            <LoadMoreControls
              totalCount={filteredAndSortedObjectives.length}
              visibleCount={visibleObjectivesCount}
              step={20}
              onLoadMore={() => setVisibleObjectivesCount((c) => c + 20)}
              itemLabel="objektif"
            />
          </div>
        )}
      </section>

      {/* ============================================================== */}
      {/* KLAIM MANUAL: PERLU DIKLAIM & PERLU DITERAPKAN                 */}
      {/* ============================================================== */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
              Klaim &amp; Penerapan Manual
            </h2>
            <p className="text-xs text-[var(--app-text-muted)] mt-0.5">
              Terapkan sendiri di game atau modul terkait, lalu tandai selesai di sini.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--app-text-secondary)] cursor-pointer select-none px-2 py-1">
              <input
                type="checkbox"
                checked={showCompletedClaims}
                onChange={(e) => setShowCompletedClaims(e.target.checked)}
                className="w-3.5 h-3.5 accent-[var(--club-primary)] cursor-pointer"
              />
              <span>Tampilkan yang sudah selesai</span>
            </label>

            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyPendingList}
              disabled={unclaimedRewardsCount + unappliedPenaltiesCount === 0}
            >
              {copiedPendingList ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-300">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="tabular-nums">
                    Salin daftar ({unclaimedRewardsCount + unappliedPenaltiesCount})
                  </span>
                </>
              )}
            </AppButton>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Perlu diklaim */}
          <div className="space-y-2.5 min-w-0">
            <h3 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 tabular-nums">
              <Gift className="w-3.5 h-3.5" />
              <span>Perlu diklaim ({unclaimedRewardsCount})</span>
            </h3>

            {succeededPendingRewards.length === 0 ? (
              <p className="text-xs text-[var(--app-text-muted)] py-4 text-center border border-dashed border-[var(--app-border)] rounded-xl">
                Tidak ada hadiah yang belum diklaim.
              </p>
            ) : (
              <div className="divide-y divide-[var(--app-border)] border border-[var(--app-border)] rounded-xl bg-[var(--app-surface-2)]">
                {succeededPendingRewards.map(({ objective, item }) => (
                  <div
                    key={`${objective.id}_${item.id}`}
                    className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5 flex-1">
                      <div
                        className="font-bold text-[var(--app-text)] truncate"
                        title={objective.title}
                      >
                        {objective.title}
                      </div>
                      <div className="text-[var(--app-text-secondary)] break-words">
                        <span className="text-[var(--app-text-muted)]">
                          [{item.categoryName}]
                        </span>{' '}
                        {item.description || '-'}
                        {item.value ? ` · Nilai: ${item.value}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleToggleRewardClaimed(objective.id, item.id)
                      }
                      className={`shrink-0 self-start px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        item.isClaimed
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border-[var(--app-border)] text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {item.isClaimed ? 'Sudah diklaim' : 'Tandai Diklaim'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Perlu diterapkan */}
          <div className="space-y-2.5 min-w-0">
            <h3 className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-1.5 tabular-nums">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Perlu diterapkan ({unappliedPenaltiesCount})</span>
            </h3>

            {failedPendingPenalties.length === 0 ? (
              <p className="text-xs text-[var(--app-text-muted)] py-4 text-center border border-dashed border-[var(--app-border)] rounded-xl">
                Tidak ada hukuman yang belum diterapkan.
              </p>
            ) : (
              <div className="divide-y divide-[var(--app-border)] border border-[var(--app-border)] rounded-xl bg-[var(--app-surface-2)]">
                {failedPendingPenalties.map(({ objective, item }) => (
                  <div
                    key={`${objective.id}_${item.id}`}
                    className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5 flex-1">
                      <div
                        className="font-bold text-[var(--app-text)] truncate"
                        title={objective.title}
                      >
                        {objective.title}
                      </div>
                      <div className="text-[var(--app-text-secondary)] break-words">
                        <span className="text-[var(--app-text-muted)]">
                          [{item.categoryName}]
                        </span>{' '}
                        {item.description || '-'}
                        {item.value ? ` · Nilai: ${item.value}` : ''}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        handleTogglePenaltyApplied(objective.id, item.id)
                      }
                      className={`shrink-0 self-start px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        item.isApplied
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border-[var(--app-border)] text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {item.isApplied ? 'Sudah diterapkan' : 'Tandai Diterapkan'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ============================================================== */}
      {/* RIWAYAT PERUBAHAN STATUS & RIWAYAT METER KEPERCAYAAN           */}
      {/* ============================================================== */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
              <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                Riwayat &amp; Pembatalan 1 Langkah
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setActiveHistoryTab('STATUS')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeHistoryTab === 'STATUS'
                    ? 'bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Perubahan Status ({data?.statusHistory.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveHistoryTab('TRUST')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeHistoryTab === 'TRUST'
                    ? 'bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Meter Kepercayaan ({data?.trustHistory.length ?? 0})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {((activeHistoryTab === 'STATUS' && data && data.statusHistory.length > 0) ||
              (activeHistoryTab === 'TRUST' && data && data.trustHistory.length > 0)) && (
              <div className="hidden md:block">
                <TableDensityControl density={ownerDensity} onChange={setOwnerDensity} />
              </div>
            )}
            {activeHistoryTab === 'STATUS' && data && data.statusHistory.length > 0 && (
              <>
                <div className="hidden md:block">
                  <ColumnVisibilityControl
                    columns={OWNER_STATUS_HISTORY_COLUMNS}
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
                  disabled={saving}
                  onClick={() => {
                    const latest = data.statusHistory[0];
                    setConfirmState({
                      isOpen: true,
                      type: 'UNDO_STATUS',
                      title: 'Batalkan Perubahan Status Terakhir',
                      message: `Kembalikan status "${latest.objectiveTitle}" dari ${OBJECTIVE_STATUS_LABELS[latest.newStatus]} ke ${OBJECTIVE_STATUS_LABELS[latest.previousStatus]} dan kembalikan meter kepercayaan jika terkait?`,
                      confirmLabel: 'Batalkan 1 Langkah',
                      isDestructive: true,
                    });
                  }}
                  className="text-rose-600 dark:text-rose-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Batalkan Perubahan Status Terakhir</span>
                </AppButton>
              </>
            )}

            {activeHistoryTab === 'TRUST' && data && data.trustHistory.length > 0 && (
              <>
                <div className="hidden md:block">
                  <ColumnVisibilityControl
                    columns={OWNER_TRUST_HISTORY_COLUMNS}
                    isVisible={isTrustColVisible}
                    onToggle={toggleTrustCol}
                    onReset={resetTrustCols}
                    hiddenCount={hiddenTrustColsCount}
                  />
                </div>
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    const latest = data.trustHistory[0];
                    setConfirmState({
                      isOpen: true,
                      type: 'UNDO_TRUST',
                      title: 'Batalkan Perubahan Meter Terakhir',
                      message: `Batalkan perubahan meter (${formatTrustDelta(latest.delta)}) untuk "${latest.reason}" dan kembalikan nilai meter ke ${latest.previousValue}?`,
                      confirmLabel: 'Batalkan 1 Langkah',
                      isDestructive: true,
                    });
                  }}
                  className="text-rose-600 dark:text-rose-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Batalkan Perubahan Meter Terakhir</span>
                </AppButton>
              </>
            )}
          </div>
        </div>

        <div key={activeHistoryTab} className="app-page-enter">
        {activeHistoryTab === 'STATUS' ? (
          !data || data.statusHistory.length === 0 ? (
            <p className="text-xs text-[var(--app-text-muted)] py-4 text-center">
              Belum ada perubahan status objektif yang tercatat.
            </p>
          ) : (
            <div className="space-y-3">
              {/* Mobile Cards (< 768px) */}
              <div className="md:hidden space-y-2.5">
                {data.statusHistory.slice(0, visibleStatusHistoryCount).map((sh, idx) => {
                  const trustDiff = sh.newTrustValue - sh.previousTrustValue;
                  return (
                    <StaggerItem key={sh.id} index={idx}>
                      <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className="text-xs font-bold text-[var(--app-text)] truncate min-w-0"
                            title={sh.objectiveTitle}
                          >
                            {sh.objectiveTitle}
                          </div>
                          <StatusBadge
                            tone={
                              sh.newStatus === 'SUCCEEDED'
                                ? 'success'
                                : sh.newStatus === 'FAILED'
                                ? 'danger'
                                : 'neutral'
                            }
                          >
                            {OBJECTIVE_STATUS_LABELS[sh.newStatus]}
                          </StatusBadge>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                          <div>
                            <div className="text-[var(--app-text-muted)]">Transisi</div>
                            <div className="text-[var(--app-text-secondary)] font-medium">
                              {OBJECTIVE_STATUS_LABELS[sh.previousStatus]} →{' '}
                              {OBJECTIVE_STATUS_LABELS[sh.newStatus]}
                            </div>
                          </div>
                          <div>
                            <div className="text-[var(--app-text-muted)]">Tanggal</div>
                            <div className="text-[var(--app-text)] font-semibold">
                              {formatShortIdDate(sh.gameDate)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[var(--app-text-muted)]">Meter</div>
                            <div className="font-mono font-bold">
                              {trustDiff !== 0 ? (
                                <span
                                  className={
                                    trustDiff > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }
                                >
                                  {formatTrustDelta(trustDiff)} ({sh.newTrustValue})
                                </span>
                              ) : (
                                <span className="text-[var(--app-text-muted)]">Tetap</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </StaggerItem>
                  );
                })}
              </div>

              {/* Desktop Table (>= 768px) */}
              <ScrollableTableContainer className="hidden md:block">
                <table className="w-full text-left border-collapse min-w-[620px]">
                  <thead>
                    <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                      {isStatusColVisible('objective') && (
                        <th className="py-2.5 px-3.5">Objektif</th>
                      )}
                      {isStatusColVisible('status') && (
                        <th className="py-2.5 px-3.5">Status</th>
                      )}
                      {isStatusColVisible('gameDate') && (
                        <th className="py-2.5 px-3.5">Tanggal Game</th>
                      )}
                      {isStatusColVisible('season') && (
                        <th className="py-2.5 px-3.5">Musim</th>
                      )}
                      {isStatusColVisible('meter') && (
                        <th className="py-2.5 px-3.5 text-right">Meter</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--app-border)] text-xs">
                    {data.statusHistory.slice(0, visibleStatusHistoryCount).map((sh) => {
                      const trustDiff = sh.newTrustValue - sh.previousTrustValue;
                      return (
                        <tr
                          key={sh.id}
                          className="text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]/40 transition-colors"
                        >
                          {isStatusColVisible('objective') && (
                            <td className={`${ownerCell} font-semibold text-[var(--app-text)] break-words`}>
                              {sh.objectiveTitle}
                            </td>
                          )}
                          {isStatusColVisible('status') && (
                            <td className={ownerCell}>
                              {OBJECTIVE_STATUS_LABELS[sh.previousStatus]} →{' '}
                              <strong
                                className={
                                  sh.newStatus === 'SUCCEEDED'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : sh.newStatus === 'FAILED'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-[var(--app-text)]'
                                }
                              >
                                {OBJECTIVE_STATUS_LABELS[sh.newStatus]}
                              </strong>
                            </td>
                          )}
                          {isStatusColVisible('gameDate') && (
                            <td className={`${ownerCell} tabular-nums`}>
                              {formatShortIdDate(sh.gameDate)}
                            </td>
                          )}
                          {isStatusColVisible('season') && (
                            <td className={`${ownerCell} tabular-nums`}>
                              {sh.seasonYear || '-'}
                            </td>
                          )}
                          {isStatusColVisible('meter') && (
                            <td className={`${ownerCell} text-right font-mono tabular-nums`}>
                              {trustDiff !== 0 ? (
                                <span
                                  className={
                                    trustDiff > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }
                                >
                                  {formatTrustDelta(trustDiff)} ({sh.newTrustValue})
                                </span>
                              ) : (
                                <span className="text-[var(--app-text-muted)]">Tetap</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollableTableContainer>

              <LoadMoreControls
                totalCount={data.statusHistory.length}
                visibleCount={visibleStatusHistoryCount}
                step={20}
                onLoadMore={() => setVisibleStatusHistoryCount((c) => c + 20)}
                itemLabel="riwayat status"
              />
            </div>
          )
        ) : !data || data.trustHistory.length === 0 ? (
          <p className="text-xs text-[var(--app-text-muted)] py-4 text-center">
            Belum ada perubahan meter kepercayaan yang tercatat.
          </p>
        ) : (
          <div className="space-y-3">
            {/* Mobile Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {data.trustHistory.slice(0, visibleTrustHistoryCount).map((th, idx) => (
                <StaggerItem key={th.id} index={idx}>
                  <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-bold text-[var(--app-text)] truncate"
                          title={th.reason}
                        >
                          {th.reason}
                        </div>
                        <div className="text-[11px] text-[var(--app-text-muted)]">
                          {th.sourceType === 'MANUAL'
                            ? 'Koreksi Manual'
                            : th.sourceType === 'ACHIEVEMENT'
                            ? 'Laporan Pencapaian'
                            : 'Status Objektif'}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
                          th.delta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : th.delta < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[var(--app-text-muted)]'
                        }`}
                      >
                        {formatTrustDelta(th.delta)}
                      </span>
                    </div>

                    {th.sourceType === 'ACHIEVEMENT' && th.achievementBreakdown && (
                      <div className="text-[11px] text-[var(--app-text-secondary)] tabular-nums break-words">
                        {th.achievementBreakdown}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)] tabular-nums pt-1 border-t border-[var(--app-border)]">
                      <span>{formatShortIdDate(th.gameDate)}</span>
                      <span className="font-mono font-semibold text-[var(--app-text)]">
                        {th.previousValue} → {th.newValue}
                      </span>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </div>

            {/* Desktop Table (>= 768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                    {isTrustColVisible('gameDate') && (
                      <th className="py-2.5 px-3.5">Tanggal Game</th>
                    )}
                    {isTrustColVisible('reason') && (
                      <th className="py-2.5 px-3.5">Objektif / Alasan</th>
                    )}
                    {isTrustColVisible('delta') && (
                      <th className="py-2.5 px-3.5 text-right">Perubahan</th>
                    )}
                    {isTrustColVisible('newValue') && (
                      <th className="py-2.5 px-3.5 text-right">Nilai Baru</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)] text-xs">
                  {data.trustHistory.slice(0, visibleTrustHistoryCount).map((th) => (
                    <tr
                      key={th.id}
                      className="text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]/40 transition-colors"
                    >
                      {isTrustColVisible('gameDate') && (
                        <td className={`${ownerCell} tabular-nums`}>
                          {formatShortIdDate(th.gameDate)}
                        </td>
                      )}
                      {isTrustColVisible('reason') && (
                        <td className={ownerCell}>
                          <span className="font-medium text-[var(--app-text)]">
                            {th.reason}
                          </span>
                          <span className="text-[11px] text-[var(--app-text-muted)] ml-2">
                            (
                            {th.sourceType === 'MANUAL'
                              ? 'Koreksi Manual'
                              : th.sourceType === 'ACHIEVEMENT'
                              ? 'Laporan Pencapaian'
                              : 'Status Objektif'}
                            )
                          </span>
                          {th.sourceType === 'ACHIEVEMENT' && th.achievementBreakdown && (
                            <div className="text-[11px] text-[var(--app-text-muted)] mt-0.5 tabular-nums break-words">
                              {th.achievementBreakdown}
                            </div>
                          )}
                        </td>
                      )}
                      {isTrustColVisible('delta') && (
                        <td
                          className={`${ownerCell} text-right font-mono font-bold tabular-nums ${
                            th.delta > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : th.delta < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-[var(--app-text-muted)]'
                          }`}
                        >
                          {formatTrustDelta(th.delta)}
                        </td>
                      )}
                      {isTrustColVisible('newValue') && (
                        <td className={`${ownerCell} text-right font-mono font-bold text-[var(--app-text)] tabular-nums`}>
                          <span className="text-[var(--app-text-muted)] font-normal mr-1">
                            {th.previousValue} →
                          </span>
                          {th.newValue}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollableTableContainer>

            <LoadMoreControls
              totalCount={data.trustHistory.length}
              visibleCount={visibleTrustHistoryCount}
              step={20}
              onLoadMore={() => setVisibleTrustHistoryCount((c) => c + 20)}
              itemLabel="riwayat meter"
            />
          </div>
        )}
        </div>
      </section>

      {/* ============================================================== */}
      {/* MODAL: UBAH NILAI METER KEPERCAYAAN (KOREKSI MANUAL)           */}
      {/* ============================================================== */}
      {isTrustModalOpen && data && (
        <ResponsiveModal
          isOpen={isTrustModalOpen}
          onClose={() => setIsTrustModalOpen(false)}
          title="Ubah Nilai Kepercayaan Owner (Koreksi Manual)"
          icon={<Gauge className="w-4 h-4 text-[var(--club-accent-text)]" />}
          maxWidthClass="md:max-w-md"
          mobileVariant="bottom-sheet"
          footer={
            <>
              <AppButton
                type="button"
                variant="outline"
                size="md"
                onClick={() => setIsTrustModalOpen(false)}
                className="w-full sm:w-auto"
              >
                Batal
              </AppButton>
              <AppButton
                type="submit"
                form="owner-trust-form"
                variant="primary"
                size="md"
                disabled={trustSaving}
                className="w-full sm:w-auto"
              >
                {trustSaving ? 'Menyimpan...' : 'Simpan Nilai'}
              </AppButton>
            </>
          }
        >
          <form
            id="owner-trust-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveManualTrust();
            }}
            className="space-y-4"
          >
            {manualTrustError && (
              <AppAlert
                tone="danger"
                icon={<AlertCircle className="w-4 h-4 shrink-0" />}
              >
                <span className="break-words">{manualTrustError}</span>
              </AppAlert>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Nilai Baru (Skala {trustMin} – {trustMax}) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={trustMin}
                  max={trustMax}
                  step={1}
                  value={manualTrustInput}
                  onChange={(e) => setManualTrustInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Catatan Alasan *
                </label>
                <input
                  type="text"
                  value={manualTrustReason}
                  onChange={(e) => setManualTrustReason(e.target.value)}
                  placeholder="Contoh: Menang derby, kritik media, dll."
                  className={APP_INPUT_CLS}
                />
              </div>

              <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                Tanggal game tercatat:{' '}
                <strong className="text-[var(--app-text)]">
                  {formatShortIdDate(currentGameDate)}
                </strong>
              </div>
            </div>
          </form>
        </ResponsiveModal>
      )}

      {/* ============================================================== */}
      {/* MODAL: LAPORKAN PENCAPAIAN                                     */}
      {/* ============================================================== */}
      {isAchievementModalOpen && data && (
        <ResponsiveModal
          isOpen={isAchievementModalOpen}
          onClose={closeAchievementModal}
          title="Laporkan Pencapaian ke Owner"
          icon={<Trophy className="w-4 h-4 text-[var(--club-accent-text)]" />}
          maxWidthClass="md:max-w-xl"
          footer={
            <>
              <AppButton
                type="button"
                variant="outline"
                size="md"
                onClick={closeAchievementModal}
                className="w-full sm:w-auto"
              >
                Batal
              </AppButton>
              <AppButton
                type="submit"
                form="owner-achievement-form"
                variant="primary"
                size="md"
                disabled={achSaving || !resolvedAchEval || !achCalculation}
                className="w-full sm:w-auto"
              >
                {achSaving ? 'Menyimpan...' : 'Simpan Laporan'}
              </AppButton>
            </>
          }
        >
          <form
            id="owner-achievement-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveAchievementReport();
            }}
            className="space-y-4"
          >
            {achModalError && (
              <AppAlert
                tone="danger"
                icon={<AlertCircle className="w-4 h-4 shrink-0" />}
              >
                <span className="break-words">{achModalError}</span>
              </AppAlert>
            )}

            <div className="space-y-3.5">
              {/* Nama Pencapaian */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Nama Pencapaian / Kejadian *
                </label>
                <input
                  type="text"
                  value={achNameInput}
                  onChange={(e) => handleAchievementNameChange(e.target.value)}
                  placeholder="Contoh: Treble, Juara Liga, Promotion, Menang Derby, Kalah Derby..."
                  className={APP_INPUT_CLS}
                />
              </div>

              {/* Tanggal & Musim */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Tanggal *
                  </label>
                  <DatePicker
                    value={achDateInput}
                    onChange={(iso) => setAchDateInput(iso)}
                    clearable={false}
                    size="sm"
                    label="Tanggal Pencapaian"
                    ariaLabel="Tanggal Pencapaian"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3 py-2 text-xs text-[var(--app-text-secondary)] tabular-nums">
                    Musim aktif:{' '}
                    <strong className="text-[var(--app-text)]">
                      {currentSeason.seasonYear}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Catatan Opsional */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={achNotesInput}
                  onChange={(e) => setAchNotesInput(e.target.value)}
                  placeholder="Detail tambahan, misal: Menang 3-1 di final..."
                  className={APP_INPUT_CLS}
                />
              </div>

              {/* Kartu Hasil Penilaian Bertingkat */}
              {achNameInput.trim() !== '' && resolvedAchEval && (
                <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
                  {/* Kartu Hasil Utama */}
                  <div className="p-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2.5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xl font-extrabold font-mono tabular-nums ${
                              resolvedAchEval.basePoints > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : resolvedAchEval.basePoints < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[var(--app-text)]'
                            }`}
                          >
                            {formatTrustDelta(resolvedAchEval.basePoints)} poin
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-bold text-[var(--app-text)]">
                            {resolvedAchEval.tierName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                              resolvedAchEval.confidence === 'HIGH'
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                : resolvedAchEval.confidence === 'MEDIUM'
                                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            Keyakinan:{' '}
                            {resolvedAchEval.confidence === 'HIGH'
                              ? 'Tinggi'
                              : resolvedAchEval.confidence === 'MEDIUM'
                              ? 'Sedang'
                              : 'Rendah'}
                          </span>
                        </div>

                        {resolvedAchEval.isEstimate && (
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span>Perkiraan, periksa dulu</span>
                          </div>
                        )}
                      </div>

                      {!achAiLoading ? (
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleEvaluateAchievementWithAi}
                          className="text-[var(--club-accent-text)]"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Hitung dengan AI</span>
                        </AppButton>
                      ) : (
                        <AppButton
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={cancelAchAi}
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Batalkan</span>
                        </AppButton>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--app-border)] text-xs text-[var(--app-text-secondary)] space-y-0.5">
                      <div>
                        <span className="text-[var(--app-text-muted)]">Asal: </span>
                        <strong className="text-[var(--app-text)]">
                          {resolvedAchEval.originLabel}
                        </strong>
                      </div>
                      <div className="text-[11px] text-[var(--app-text-secondary)] leading-relaxed break-words">
                        {resolvedAchEval.breakdown}
                      </div>
                    </div>
                  </div>

                  {/* Status & Saran AI sebagai pemoles */}
                  {achAiLoading && achAiStatus && (
                    <div className="flex items-center gap-2 text-xs text-[var(--app-text-secondary)] px-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--club-accent-text)] shrink-0" />
                      <span>{achAiStatus}</span>
                    </div>
                  )}

                  {achAiError && (
                    <AppAlert
                      tone="warning"
                      icon={<AlertCircle className="w-4 h-4 shrink-0" />}
                    >
                      <span className="break-words">{achAiError}</span>
                    </AppAlert>
                  )}

                  {achAiSuggestion && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Saran AI (Menunggu Konfirmasi)</span>
                        </div>
                        <span className="text-xs font-bold text-[var(--app-text)] tabular-nums">
                          {achAiSuggestion.tierName} ·{' '}
                          <span
                            className={
                              achAiSuggestion.points >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            {formatTrustDelta(achAiSuggestion.points)} poin
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[var(--app-text-secondary)] break-words">
                        {achAiSuggestion.reason}
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setAchAiSuggestion(null)}
                        >
                          Abaikan
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={handleConfirmAchAiSuggestion}
                        >
                          Konfirmasi Saran AI
                        </AppButton>
                      </div>
                    </div>
                  )}

                  {/* Sampai 3 Alternatif Terdekat sebagai Tombol Cepat + Koreksi Poin */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-[var(--app-text-muted)]">
                      Alternatif cepat terdekat &amp; penyesuaian:
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {achQuickAlternatives.map((alt) => (
                        <button
                          key={`${alt.tierName}_${alt.points}`}
                          type="button"
                          onClick={() =>
                            handleSelectQuickAlternative(alt.tierName, alt.points)
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer tabular-nums transition-colors"
                        >
                          {alt.tierName}{' '}
                          <span
                            className={
                              alt.points >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            ({formatTrustDelta(alt.points)})
                          </span>
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={handleTogglePointCorrection}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          achPointCorrectionOpen
                            ? 'bg-amber-500/20 border-amber-500/40 text-amber-700 dark:text-amber-200'
                            : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border-[var(--app-border)] text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        {achPointCorrectionOpen ? 'Tutup koreksi' : 'Koreksi poin'}
                      </button>
                    </div>

                    {/* Pilih tingkat manual dari dropdown */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                      <label className="text-[11px] text-[var(--app-text-muted)] shrink-0">
                        Ganti tingkat:
                      </label>
                      <select
                        value={
                          achEvaluationSource === 'TIER_MANUAL' && achOverrideTierName
                            ? achOverrideTierName
                            : ''
                        }
                        onChange={(e) => handleSelectAchievementTier(e.target.value)}
                        className={`${APP_SELECT_CLS} flex-1 min-w-0`}
                      >
                        <option value="">
                          {achTieredLocal
                            ? `Otomatis (${achTieredLocal.tierName}, ${formatTrustDelta(achTieredLocal.basePoints)})`
                            : 'Pilih tingkat manual...'}
                        </option>
                        {achTierOptions.map((t) => (
                          <option key={t.tierName} value={t.tierName}>
                            {t.tierName} ({formatTrustDelta(t.defaultPoints)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Input Koreksi Poin */}
                  {achPointCorrectionOpen && (
                    <div className="p-2.5 rounded-xl bg-[var(--app-surface)] border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="text-[11px] text-[var(--app-text-secondary)]">
                        Sesuaikan poin ({data.settings.achievementAiMinPoints} s.d.{' '}
                        {formatTrustDelta(data.settings.achievementAiMaxPoints)}):
                      </div>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={data.settings.achievementAiMinPoints}
                        max={data.settings.achievementAiMaxPoints}
                        step={1}
                        value={achPointCorrectionInput}
                        onChange={(e) => handleApplyPointCorrection(e.target.value)}
                        className="w-28 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] text-center font-mono tabular-nums focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  )}

                  {/* Checkbox "Ingat untuk pencapaian ini" */}
                  {resolvedAchEval.source !== 'CATALOG' && (
                    <div className="p-2.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-[var(--app-text)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={achRememberInCatalog}
                          onChange={(e) => setAchRememberInCatalog(e.target.checked)}
                          className="w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                        />
                        <span>Ingat untuk pencapaian ini (simpan ke kamus)</span>
                      </label>
                      {achRememberInCatalog && (
                        <div className="pl-6 space-y-1">
                          <input
                            type="text"
                            value={achRememberKeyword}
                            onChange={(e) => setAchRememberKeyword(e.target.value)}
                            placeholder="Frasa / kata kunci untuk kamus..."
                            className={APP_INPUT_CLS}
                          />
                          <p className="text-[11px] text-[var(--app-text-muted)]">
                            Akan disimpan ke kamus: tingkat{' '}
                            <strong className="text-[var(--app-text)]">
                              {resolvedAchEval.tierName}
                            </strong>{' '}
                            ({formatTrustDelta(resolvedAchEval.basePoints)} poin).
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Ringkasan Hasil Akhir & Perubahan Meter */}
                  {achCalculation && (
                    <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-1 text-xs tabular-nums">
                      <div className="text-[var(--app-text-secondary)]">
                        Hasil akhir:{' '}
                        <strong className="text-[var(--app-text)]">
                          {achCalculation.explanation}
                        </strong>
                      </div>
                      <div className="text-[var(--app-text-secondary)]">
                        Meter kepercayaan:{' '}
                        <strong className="text-[var(--app-text)]">
                          {data.trustValue} → {achCalculation.nextTrust}
                        </strong>{' '}
                        <span
                          className={`font-bold ${
                            achCalculation.actualMeterDelta > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : achCalculation.actualMeterDelta < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-[var(--app-text-muted)]'
                          }`}
                        >
                          ({formatTrustDelta(achCalculation.actualMeterDelta)})
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>
        </ResponsiveModal>
      )}

      {/* ============================================================== */}
      {/* MODAL: TAMBAH / EDIT OBJEKTIF                                  */}
      {/* ============================================================== */}
      {isObjectiveModalOpen && data && (
        <ResponsiveModal
          isOpen={isObjectiveModalOpen}
          onClose={handleCloseObjectiveModal}
          title={editingObjective ? 'Edit Objektif Owner' : 'Tambah Objektif Owner'}
          icon={<Target className="w-4 h-4 text-[var(--club-accent-text)]" />}
          maxWidthClass="md:max-w-2xl"
          footer={
            <>
              <AppButton
                type="button"
                variant="outline"
                size="md"
                onClick={handleCloseObjectiveModal}
                className="w-full sm:w-auto"
              >
                Batal
              </AppButton>
              <AppButton
                type="submit"
                form="owner-objective-form"
                variant="primary"
                size="md"
                disabled={objectiveSaving}
                className="w-full sm:w-auto"
              >
                {objectiveSaving
                  ? 'Menyimpan...'
                  : editingObjective
                  ? 'Simpan Perubahan'
                  : 'Simpan Objektif'}
              </AppButton>
            </>
          }
        >
          <div ref={modalScrollRef}>
            <form
              id="owner-objective-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveObjective();
              }}
              className="space-y-4"
            >
              {objectiveModalError && (
                <AppAlert
                  tone="danger"
                  icon={<AlertCircle className="w-4 h-4 shrink-0" />}
                >
                  <div className="font-mono text-[11px] break-words">
                    {objectiveModalError}
                  </div>
                </AppAlert>
              )}

              {/* Judul */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Judul Objektif *
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => {
                    setTitleInput(e.target.value);
                    setObjectiveFieldErrors((p) => ({ ...p, title: undefined }));
                  }}
                  placeholder="Contoh: Lolos ke Liga Champions dalam 2 musim"
                  className={`${APP_INPUT_CLS} ${
                    objectiveFieldErrors.title ? 'border-rose-500/70' : ''
                  }`}
                />
                {objectiveFieldErrors.title && (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                    {objectiveFieldErrors.title}
                  </p>
                )}
              </div>

              {/* Deskripsi & Pemicu */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Deskripsi (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={descriptionInput}
                    onChange={(e) => setDescriptionInput(e.target.value)}
                    placeholder="Detail target atau syarat tambahan..."
                    className={APP_TEXTAREA_CLS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Pemicu / Alasan (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={triggerReasonInput}
                    onChange={(e) => setTriggerReasonInput(e.target.value)}
                    placeholder="Contoh: Promosi ke kasta tertinggi, rapat awal musim..."
                    className={APP_TEXTAREA_CLS}
                  />
                </div>
              </div>

              {/* Tanggal Diberikan & Batas Waktu */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Tanggal Diberikan *
                  </label>
                  <DatePicker
                    value={givenDateInput}
                    onChange={(iso) => {
                      setGivenDateInput(iso);
                      setObjectiveFieldErrors((p) => ({ ...p, givenDate: undefined }));
                    }}
                    clearable={false}
                    size="sm"
                    label="Tanggal Diberikan"
                    ariaLabel="Tanggal Diberikan"
                  />
                  {objectiveFieldErrors.givenDate && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      {objectiveFieldErrors.givenDate}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Batas Waktu
                  </label>
                  <select
                    value={deadlineTypeInput}
                    onChange={(e) => {
                      setDeadlineTypeInput(
                        e.target.value as OwnerObjectiveDeadlineType
                      );
                      setObjectiveFieldErrors((p) => ({ ...p, deadline: undefined }));
                    }}
                    className={APP_SELECT_CLS}
                  >
                    <option value="NONE">Tanpa batas</option>
                    <option value="END_OF_SEASON">Akhir musim ini</option>
                    <option value="SEASON_RANGE">Rentang musim</option>
                    <option value="SPECIFIC_DATE">Tanggal tertentu</option>
                  </select>
                </div>
              </div>

              {/* Detail Batas Waktu */}
              {deadlineTypeInput === 'END_OF_SEASON' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Musim Batas Waktu *
                  </label>
                  <input
                    type="text"
                    value={deadlineSeasonYearInput}
                    onChange={(e) => {
                      setDeadlineSeasonYearInput(e.target.value);
                      setObjectiveFieldErrors((p) => ({ ...p, deadline: undefined }));
                    }}
                    placeholder="Contoh: 26/27"
                    className={APP_INPUT_CLS}
                  />
                  {objectiveFieldErrors.deadline && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      {objectiveFieldErrors.deadline}
                    </p>
                  )}
                </div>
              )}

              {deadlineTypeInput === 'SEASON_RANGE' && (
                <div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                        Musim Awal *
                      </label>
                      <input
                        type="text"
                        value={deadlineSeasonStartInput}
                        onChange={(e) => {
                          setDeadlineSeasonStartInput(e.target.value);
                          setObjectiveFieldErrors((p) => ({
                            ...p,
                            deadline: undefined,
                          }));
                        }}
                        placeholder="Contoh: 26/27"
                        className={APP_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                        Musim Akhir *
                      </label>
                      <input
                        type="text"
                        value={deadlineSeasonEndInput}
                        onChange={(e) => {
                          setDeadlineSeasonEndInput(e.target.value);
                          setObjectiveFieldErrors((p) => ({
                            ...p,
                            deadline: undefined,
                          }));
                        }}
                        placeholder="Contoh: 28/29"
                        className={APP_INPUT_CLS}
                      />
                    </div>
                  </div>
                  {objectiveFieldErrors.deadline && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      {objectiveFieldErrors.deadline}
                    </p>
                  )}
                </div>
              )}

              {deadlineTypeInput === 'SPECIFIC_DATE' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Pilih Tanggal Batas Waktu *
                  </label>
                  <DatePicker
                    value={deadlineDateInput}
                    onChange={(iso) => {
                      setDeadlineDateInput(iso);
                      setObjectiveFieldErrors((p) => ({ ...p, deadline: undefined }));
                    }}
                    clearable={false}
                    size="sm"
                    label="Tanggal Batas Waktu"
                    ariaLabel="Tanggal Batas Waktu"
                  />
                  {objectiveFieldErrors.deadline && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      {objectiveFieldErrors.deadline}
                    </p>
                  )}
                </div>
              )}

              {/* Progres Opsional */}
              <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--app-text)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hasProgressInput}
                    onChange={(e) => {
                      setHasProgressInput(e.target.checked);
                      setObjectiveFieldErrors((p) => ({ ...p, progress: undefined }));
                    }}
                    className="w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                  />
                  <span>Lacak progres angka (opsional)</span>
                </label>

                {hasProgressInput && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                          Target Angka *
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step={1}
                          value={progressTargetInput}
                          onChange={(e) => {
                            setProgressTargetInput(e.target.value);
                            setObjectiveFieldErrors((p) => ({
                              ...p,
                              progress: undefined,
                            }));
                          }}
                          placeholder="Contoh: 10"
                          className={`${APP_INPUT_CLS} tabular-nums`}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                          Nilai Sekarang
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={progressCurrentInput}
                          onChange={(e) => {
                            setProgressCurrentInput(e.target.value);
                            setObjectiveFieldErrors((p) => ({
                              ...p,
                              progress: undefined,
                            }));
                          }}
                          className={`${APP_INPUT_CLS} tabular-nums`}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                          Satuan (Teks)
                        </label>
                        <input
                          type="text"
                          value={progressUnitInput}
                          onChange={(e) => setProgressUnitInput(e.target.value)}
                          placeholder="Contoh: laga, poin, gol"
                          className={APP_INPUT_CLS}
                        />
                      </div>
                    </div>

                    {objectiveFieldErrors.progress && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        {objectiveFieldErrors.progress}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Efek Kepercayaan Owner */}
              <div className="p-4 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <Gauge className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
                    <span className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                      Efek Kepercayaan Owner
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--club-accent-text)] font-semibold tabular-nums">
                    Bawaan: Berhasil {formatTrustDelta(data.settings.defaultTrustOnSuccess)} · Gagal{' '}
                    {formatTrustDelta(data.settings.defaultTrustOnFailure)}
                  </span>
                </div>

                <p className="text-xs text-[var(--app-text-secondary)]">
                  Kosongkan untuk memakai nilai bawaan. Isi{' '}
                  <strong className="text-[var(--app-text)]">0</strong> jika tidak ingin mengubah meter untuk objektif ini.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                      Efek jika Berhasil (≥ 0)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={trustOnSuccessInput}
                      onChange={(e) => {
                        setTrustOnSuccessInput(e.target.value);
                        setObjectiveFieldErrors((p) => ({
                          ...p,
                          trustSuccess: undefined,
                        }));
                      }}
                      placeholder={`Kosong = bawaan (${formatTrustDelta(data.settings.defaultTrustOnSuccess)})`}
                      className={`${APP_INPUT_CLS} tabular-nums ${
                        objectiveFieldErrors.trustSuccess ? 'border-rose-500/70' : ''
                      }`}
                    />
                    {objectiveFieldErrors.trustSuccess && (
                      <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                        {objectiveFieldErrors.trustSuccess}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-rose-700 dark:text-rose-300 mb-1">
                      Efek jika Gagal (≤ 0)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      max={0}
                      step={1}
                      value={trustOnFailureInput}
                      onChange={(e) => {
                        setTrustOnFailureInput(e.target.value);
                        setObjectiveFieldErrors((p) => ({
                          ...p,
                          trustFailure: undefined,
                        }));
                      }}
                      placeholder={`Kosong = bawaan (${formatTrustDelta(data.settings.defaultTrustOnFailure)})`}
                      className={`${APP_INPUT_CLS} tabular-nums ${
                        objectiveFieldErrors.trustFailure ? 'border-rose-500/70' : ''
                      }`}
                    />
                    {objectiveFieldErrors.trustFailure && (
                      <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                        {objectiveFieldErrors.trustFailure}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Daftar Hadiah */}
              <div className="space-y-2 pt-2 border-t border-[var(--app-border)]">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5" />
                    <span>Daftar Hadiah (Opsional)</span>
                  </label>
                  <AppButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={addDraftRewardRow}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Hadiah</span>
                  </AppButton>
                </div>

                {rewardsDraft.length === 0 ? (
                  <p className="text-[11px] text-[var(--app-text-muted)]">
                    Belum ada hadiah ditambahkan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {rewardsDraft.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-2"
                      >
                        <select
                          value={row.categoryId}
                          onChange={(e) =>
                            setRewardsDraft((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, categoryId: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="sm:col-span-4 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)]"
                        >
                          {data.settings.itemCatalog.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            setRewardsDraft((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, description: e.target.value }
                                  : r
                              )
                            )
                          }
                          placeholder="Keterangan (misal: +€10 juta)"
                          className="sm:col-span-5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--club-primary)]"
                        />

                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) =>
                            setRewardsDraft((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, value: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Nilai (opsional)"
                          className="sm:col-span-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--club-primary)]"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setRewardsDraft((prev) =>
                              prev.filter((r) => r.id !== row.id)
                            )
                          }
                          title="Hapus hadiah"
                          className="sm:col-span-1 p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Daftar Hukuman */}
              <div className="space-y-2 pt-2 border-t border-[var(--app-border)]">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Daftar Hukuman (Opsional)</span>
                  </label>
                  <AppButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={addDraftPenaltyRow}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Hukuman</span>
                  </AppButton>
                </div>

                {penaltiesDraft.length === 0 ? (
                  <p className="text-[11px] text-[var(--app-text-muted)]">
                    Belum ada hukuman ditambahkan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {penaltiesDraft.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-2"
                      >
                        <select
                          value={row.categoryId}
                          onChange={(e) =>
                            setPenaltiesDraft((prev) =>
                              prev.map((p) =>
                                p.id === row.id
                                  ? { ...p, categoryId: e.target.value }
                                  : p
                              )
                            )
                          }
                          className="sm:col-span-4 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)]"
                        >
                          {data.settings.itemCatalog.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            setPenaltiesDraft((prev) =>
                              prev.map((p) =>
                                p.id === row.id
                                  ? { ...p, description: e.target.value }
                                  : p
                              )
                            )
                          }
                          placeholder="Keterangan (misal: Potong budget €5 juta)"
                          className="sm:col-span-5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--club-primary)]"
                        />

                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) =>
                            setPenaltiesDraft((prev) =>
                              prev.map((p) =>
                                p.id === row.id ? { ...p, value: e.target.value } : p
                              )
                            )
                          }
                          placeholder="Nilai (opsional)"
                          className="sm:col-span-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--club-primary)]"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            setPenaltiesDraft((prev) =>
                              prev.filter((p) => p.id !== row.id)
                            )
                          }
                          title="Hapus hukuman"
                          className="sm:col-span-1 p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </div>
        </ResponsiveModal>
      )}

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={() => {
          if (
            confirmState.type === 'STATUS_SUCCEEDED' &&
            confirmState.targetObjectiveId
          ) {
            executeStatusChange(confirmState.targetObjectiveId, 'SUCCEEDED');
          } else if (
            confirmState.type === 'STATUS_FAILED' &&
            confirmState.targetObjectiveId
          ) {
            executeStatusChange(confirmState.targetObjectiveId, 'FAILED');
          } else if (
            confirmState.type === 'STATUS_CANCELLED' &&
            confirmState.targetObjectiveId
          ) {
            executeStatusChange(confirmState.targetObjectiveId, 'CANCELLED');
          } else if (
            confirmState.type === 'APPLY_OBJECTIVE_TRUST' &&
            confirmState.targetObjectiveId
          ) {
            executeApplyObjectiveTrust(confirmState.targetObjectiveId);
          } else if (confirmState.type === 'DELETE_OBJECTIVE') {
            handleConfirmDeleteObjective();
          } else if (confirmState.type === 'UNDO_STATUS') {
            handleConfirmUndoStatus();
          } else if (confirmState.type === 'UNDO_TRUST') {
            handleConfirmUndoTrust();
          }
        }}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
      />
    </div>
  );
};
