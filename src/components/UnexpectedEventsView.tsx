import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ALL_UNEXPECTED_CATEGORIES,
  CareerSave,
  DEFAULT_MEDICAL_INJURY_TYPES,
  DEFAULT_UNEXPECTED_ACTION_CATALOG,
  DEFAULT_UNEXPECTED_ENABLED_CATEGORIES,
  DEFAULT_UNEXPECTED_EVENT_TEMPLATES,
  DEFAULT_UNEXPECTED_EVENTS_SETTINGS,
  DEFAULT_UNEXPECTED_INJURY_CATALOG,
  DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS,
  EventInboxData,
  EventInboxItem,
  MedicalCenterData,
  Season,
  UnexpectedActionCatalogItem,
  UnexpectedActionDirection,
  UnexpectedActionType,
  UnexpectedAiCreativity,
  UnexpectedConsequenceTarget,
  UnexpectedEventCategory,
  UnexpectedEventInstance,
  UnexpectedEventIntensity,
  UnexpectedEventSeverity,
  UnexpectedEventsData,
  UnexpectedEventsSettings,
  UnexpectedEventTask,
  UnexpectedEventTemplate,
  UnexpectedInjuryCatalogMode,
  UnexpectedInjuryCatalogItem,
  UnexpectedInjuryCause,
  UnexpectedRandomElementBanks,
  UnexpectedTaskStatus,
  UnexpectedTemplateTaskSpec,
} from '../types';
import {
  getAffiliateClubs,
  getEventInbox,
  getMedicalCenter,
  getOwnerObjectives,
  getTrainingCenter,
  getUnexpectedEvents,
  sanitizeAffiliateClubsData,
  sanitizeEventInboxData,
  sanitizeMedicalCenterData,
  sanitizeOwnerObjectivesData,
  sanitizeUnexpectedEventsData,
  saveAffiliateClubs,
  saveEventInbox,
  saveOwnerObjectives,
  saveUnexpectedEvents,
  syncMedicalRecordAppliedFromTask,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import { formatGameDateLabel } from '../utils/medicalCenter';
import { isValidIsoDate } from '../utils/age';
import { clampTrustValue, formatTrustDelta } from '../utils/ownerObjectives';
import {
  clampRelationship,
  getEffectiveMinRelationship,
  resolveAffiliateStatus,
} from '../utils/affiliateClubs';
import {
  diffDaysIso,
  formatUnexpectedInjuryDisplay,
  UNEXPECTED_ACTION_TYPE_LABELS,
  UNEXPECTED_CATEGORY_META,
  UNEXPECTED_CREATIVITY_META,
  UNEXPECTED_INJURY_CATALOG_MODE_META,
  UNEXPECTED_INJURY_CAUSE_LABELS,
  UNEXPECTED_INTENSITY_META,
  UNEXPECTED_SEVERITY_META,
} from '../utils/unexpectedEvents';
import {
  getCatalogItemSelectionWeight,
  normalizeInjuryCatalogName,
} from '../utils/injuryCatalog';
import {
  AlertTriangle,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Dices,
  Edit2,
  EyeOff,
  GitBranch,
  GitMerge,
  History,
  Info,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  APP_CARD_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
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

const TASK_COLUMNS: ColumnDef[] = [
  { id: 'task', label: 'Tugas & Kejadian', locked: true },
  { id: 'category', label: 'Kategori', defaultVisible: true },
  { id: 'severity', label: 'Keparahan', defaultVisible: true },
  { id: 'status', label: 'Status', defaultVisible: true },
  { id: 'deadline', label: 'Terjadi & Tenggat', defaultVisible: true },
  { id: 'actions', label: 'Aksi', locked: true },
];

const INJURY_COLUMNS: ColumnDef[] = [
  { id: 'name', label: 'Nama Cedera', locked: true },
  { id: 'nameId', label: 'Padanan Indonesia', defaultVisible: true },
  { id: 'range', label: 'Rentang', defaultVisible: true },
  { id: 'observed', label: 'Pengamatan', defaultVisible: true },
  { id: 'source', label: 'Sumber', defaultVisible: true },
  { id: 'actions', label: 'Aksi', locked: true },
];

interface UnexpectedEventsViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  externalData?: UnexpectedEventsData | null;
  externalGameDate?: string;
  dateSyncVersion?: number;
  onDataSynced?: (data: UnexpectedEventsData) => void;
  onInboxUpdated?: (inboxData: EventInboxData) => void;
}

type TaskFilterStatus = 'PENDING' | 'COMPLETED' | 'MISSED' | 'ALL';
type CategoryFilter = 'ALL' | UnexpectedEventCategory;
type EditorSubTab = 'GENERAL' | 'BANKS' | 'INJURIES' | 'ACTIONS' | 'TEMPLATES' | 'HISTORY';

const ALL_INJURY_CAUSES: UnexpectedInjuryCause[] = ['TRAINING', 'MATCH', 'OFF_PITCH'];
const ALL_INJURY_CATALOG_MODES: UnexpectedInjuryCatalogMode[] = [
  'DEFAULT_ONLY',
  'MIXED',
  'OBSERVED_ONLY',
];

interface ObservedManualInjuryStat {
  key: string;
  displayName: string;
  count: number;
  minDays: number;
  maxDays: number;
  durations: number[];
  injuryTypeId: string;
  injuryTypeName: string;
}

function normalizeInjuryKey(name: string): string {
  return normalizeInjuryCatalogName(name);
}

const ALL_CATEGORIES: UnexpectedEventCategory[] = ALL_UNEXPECTED_CATEGORIES;

const ALL_SEVERITIES: UnexpectedEventSeverity[] = [
  'LIGHT',
  'MEDIUM',
  'HEAVY',
  'BRUTAL',
];

const ALL_INTENSITIES: UnexpectedEventIntensity[] = [
  'LIGHT',
  'MEDIUM',
  'HEAVY',
  'BRUTAL',
];

const ALL_CREATIVITY_LEVELS: UnexpectedAiCreativity[] = [
  'LOW',
  'MEDIUM',
  'HIGH',
];

const RANDOM_BANK_META: {
  key: keyof UnexpectedRandomElementBanks;
  label: string;
  placeholder: string;
}[] = [
  {
    key: 'locations',
    label: 'Lokasi',
    placeholder: 'Contoh: ruang ganti tim tamu, bandara, studio TV...',
  },
  {
    key: 'incidents',
    label: 'Kejadian',
    placeholder: 'Contoh: salah paham ringan, kemacetan lalu lintas...',
  },
  {
    key: 'impactTypes',
    label: 'Dampak',
    placeholder: 'Contoh: jadwal latihan terganggu, sorotan media...',
  },
  {
    key: 'tones',
    label: 'Nada Cerita',
    placeholder: 'Contoh: canggung tapi lucu, tegang, santai...',
  },
];

const ALL_ACTION_TYPES: UnexpectedActionType[] = [
  'ADJUST_TRANSFER_BUDGET',
  'ADJUST_WAGE_BUDGET',
  'SELL_PLAYER',
  'LOAN_OUT_PLAYER',
  'ADJUST_PLAYER_CONTRACT',
  'MUST_PLAY_PLAYER',
  'BENCH_PLAYER',
  'BAN_FORMATION_OR_STYLE',
  'ADJUST_INJURY_DURATION',
  'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL',
  'ADJUST_FACILITY_LEVEL',
  'PLAYER_UNAVAILABLE_DAYS',
  'CLUB_FINE',
  'SPONSOR_AD_BONUS',
];

export const UnexpectedEventsView: React.FC<UnexpectedEventsViewProps> = ({
  currentSave,
  currentSeason,
  externalData,
  externalGameDate,
  dateSyncVersion,
  onDataSynced,
  onInboxUpdated,
}) => {
  const [data, setData] = useState<UnexpectedEventsData | null>(null);
  const [currentGameDate, setCurrentGameDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 220);
  const [statusFilter, setStatusFilter] = useState<TaskFilterStatus>('PENDING');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [visibleTaskCount, setVisibleTaskCount] = useState(20);
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(20);
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);
  const [expandedDrawIds, setExpandedDrawIds] = useState<Record<string, boolean>>({});
  const taskColVis = useColumnVisibility('unexpected_tasks_table', TASK_COLUMNS);
  const injColVis = useColumnVisibility('unexpected_injuries_table', INJURY_COLUMNS);
  const { density, setDensity, isCompact } = useTableDensity('unexpected_tasks_table');

  // Settings & Editor Panel
  const [showSettings, setShowSettings] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorSubTab>('GENERAL');
  const [settingsDraft, setSettingsDraft] = useState<UnexpectedEventsSettings>(
    DEFAULT_UNEXPECTED_EVENTS_SETTINGS
  );

  // Random Element Banks Editor State
  const [newBankItemInputs, setNewBankItemInputs] = useState<
    Record<keyof UnexpectedRandomElementBanks, string>
  >({
    locations: '',
    incidents: '',
    impactTypes: '',
    tones: '',
  });
  const [editingBankEntry, setEditingBankEntry] = useState<{
    bankKey: keyof UnexpectedRandomElementBanks;
    index: number;
    value: string;
  } | null>(null);

  // Action Editor Form
  const [actionFormOpen, setActionFormOpen] = useState(false);
  const [editingAction, setEditingAction] =
    useState<UnexpectedActionCatalogItem | null>(null);
  const [actName, setActName] = useState('');
  const [actType, setActType] = useState<UnexpectedActionType>('ADJUST_TRANSFER_BUDGET');
  const [actDesc, setActDesc] = useState('');
  const [actDir, setActDir] = useState<UnexpectedActionDirection>('BOTH');
  const [actMin, setActMin] = useState('1');
  const [actMax, setActMax] = useState('5');
  const [actSecMin, setActSecMin] = useState('');
  const [actSecMax, setActSecMax] = useState('');
  const [actDeadMin, setActDeadMin] = useState('14');
  const [actDeadMax, setActDeadMax] = useState('30');
  const [actOptionsText, setActOptionsText] = useState('');
  const [actHint, setActHint] = useState('');
  const [actEnabled, setActEnabled] = useState(true);

  // Template Editor Form
  const [tplFormOpen, setTplFormOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<UnexpectedEventTemplate | null>(null);
  const [tplTitle, setTplTitle] = useState('');
  const [tplStory, setTplStory] = useState('');
  const [tplCategory, setTplCategory] = useState<UnexpectedEventCategory>('SQUAD');
  const [tplSeverity, setTplSeverity] = useState<UnexpectedEventSeverity>('MEDIUM');
  const [tplIsPressure, setTplIsPressure] = useState(true);
  const [tplRequiresAffiliate, setTplRequiresAffiliate] = useState(false);
  const [tplIsInjuryRelated, setTplIsInjuryRelated] = useState(false);
  const [tplEnabled, setTplEnabled] = useState(true);
  const [tplDeadMin, setTplDeadMin] = useState('14');
  const [tplDeadMax, setTplDeadMax] = useState('30');
  const [tplTasks, setTplTasks] = useState<UnexpectedTemplateTaskSpec[]>([]);
  const [tplMissTarget, setTplMissTarget] =
    useState<UnexpectedConsequenceTarget>('OWNER_TRUST');
  const [tplMissMin, setTplMissMin] = useState('-6');
  const [tplMissMax, setTplMissMax] = useState('-2');
  const [tplMissDesc, setTplMissDesc] = useState('');
  const [tplCompTarget, setTplCompTarget] =
    useState<UnexpectedConsequenceTarget>('NONE');
  const [tplCompMin, setTplCompMin] = useState('0');
  const [tplCompMax, setTplCompMax] = useState('0');
  const [tplCompDesc, setTplCompDesc] = useState('');

  const [medicalData, setMedicalData] = useState<MedicalCenterData | null>(null);

  // Injury Catalog Editor Form State
  const [injuryFormOpen, setInjuryFormOpen] = useState(false);
  const [editingInjuryItem, setEditingInjuryItem] =
    useState<UnexpectedInjuryCatalogItem | null>(null);
  const [injNameEn, setInjNameEn] = useState('');
  const [injNameId, setInjNameId] = useState('');
  const [injMinDays, setInjMinDays] = useState('7');
  const [injMaxDays, setInjMaxDays] = useState('21');
  const [injBaseWeight, setInjBaseWeight] = useState('1');
  const [injTypeId, setInjTypeId] = useState('inj_muscle');
  const [injCauses, setInjCauses] = useState<UnexpectedInjuryCause[]>(['TRAINING', 'MATCH']);
  const [injEstimated, setInjEstimated] = useState(true);
  const [mergingSourceItem, setMergingSourceItem] =
    useState<UnexpectedInjuryCatalogItem | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState('');

  const showTempNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [fetchedUe, fetchedTc, fetchedMed] = await Promise.all([
          getUnexpectedEvents(currentSave.id),
          getTrainingCenter(currentSave.id),
          getMedicalCenter(currentSave.id),
        ]);
        if (!mounted) return;
        const clean = fetchedUe
          ? sanitizeUnexpectedEventsData(
              currentSave.id,
              fetchedUe.userId || currentSave.userId,
              fetchedUe
            )
          : sanitizeUnexpectedEventsData(currentSave.id, currentSave.userId, {});
        setData(clean);
        setSettingsDraft(clean.settings);
        onDataSynced?.(clean);
        const cleanMed = fetchedMed
          ? sanitizeMedicalCenterData(
              currentSave.id,
              fetchedMed.userId || currentSave.userId,
              fetchedMed
            )
          : sanitizeMedicalCenterData(currentSave.id, currentSave.userId, {});
        setMedicalData(cleanMed);
        if (
          fetchedTc?.settings?.currentGameDate &&
          isValidIsoDate(fetchedTc.settings.currentGameDate)
        ) {
          setCurrentGameDate(fetchedTc.settings.currentGameDate.trim());
        } else {
          setCurrentGameDate('');
        }
      } catch (err) {
        if (mounted) setError(formatFirestoreError(err));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSave.userId, onDataSynced]);

  useEffect(() => {
    if (!externalData || externalData.saveId !== currentSave.id) return;
    setData((prev) => {
      if (
        prev &&
        prev.updatedAt === externalData.updatedAt &&
        prev.tasks.length === externalData.tasks.length &&
        prev.events.length === externalData.events.length
      ) {
        return prev;
      }
      return externalData;
    });
  }, [externalData, currentSave.id]);

  useEffect(() => {
    if (externalGameDate && isValidIsoDate(externalGameDate)) {
      setCurrentGameDate(externalGameDate.trim());
    }
  }, [externalGameDate, dateSyncVersion]);

  const persistUnexpected = async (
    next: UnexpectedEventsData,
    successMsg?: string,
    syncToInboxConfig = false
  ): Promise<UnexpectedEventsData> => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveUnexpectedEvents(
        currentSave.id,
        currentSave.userId,
        next
      );
      setData(saved);
      setSettingsDraft(saved.settings);
      onDataSynced?.(saved);

      if (syncToInboxConfig) {
        const rawInbox = await getEventInbox(currentSave.id);
        const inbox = rawInbox
          ? sanitizeEventInboxData(
              currentSave.id,
              rawInbox.userId || currentSave.userId,
              rawInbox
            )
          : sanitizeEventInboxData(currentSave.id, currentSave.userId, {});
        const savedInbox = await saveEventInbox(currentSave.id, currentSave.userId, {
          ...inbox,
          settings: {
            ...inbox.settings,
            minTaskDeadlineDays: saved.settings.minTaskDeadlineDays,
            eventConfigs: {
              ...inbox.settings.eventConfigs,
              UNEXPECTED_EVENT: {
                enabled: saved.settings.enabled,
                baseChancePercent: saved.settings.baseChancePercent,
              },
            },
          },
        });
        onInboxUpdated?.(savedInbox);
      }

      if (successMsg) showTempNotice(successMsg);
      return saved;
    } catch (err) {
      setError(formatFirestoreError(err));
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const eventById = useMemo(() => {
    const map = new Map<string, UnexpectedEventInstance>();
    for (const ev of data?.events || []) {
      map.set(ev.id, ev);
    }
    return map;
  }, [data?.events]);

  const tasks = useMemo(() => {
    return [...(data?.tasks || [])].sort((a, b) => {
      const dc = (a.deadlineDate || '').localeCompare(b.deadlineDate || '');
      if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
      if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
      if (a.status === 'PENDING' && b.status === 'PENDING') {
        if (dc !== 0) return dc;
      }
      return (b.createdGameDate || '').localeCompare(a.createdGameDate || '');
    });
  }, [data?.tasks]);

  const pendingCount = useMemo(
    () => tasks.filter((t) => t.status === 'PENDING').length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((t) => t.status === 'COMPLETED').length,
    [tasks]
  );
  const missedCount = useMemo(
    () => tasks.filter((t) => t.status === 'MISSED').length,
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (q) {
        const parentEv = eventById.get(t.eventId);
        const hay = `${t.instructionText} ${t.eventTitle} ${t.targetPlayerName || ''} ${parentEv?.story || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, categoryFilter, debouncedSearch, eventById]);

  useEffect(() => {
    setVisibleTaskCount(20);
  }, [statusFilter, categoryFilter, debouncedSearch, currentSave.id]);

  const visibleTasks = useMemo(
    () => filteredTasks.slice(0, visibleTaskCount),
    [filteredTasks, visibleTaskCount]
  );

  const activeTaskFilterCount =
    (statusFilter !== 'PENDING' ? 1 : 0) + (categoryFilter !== 'ALL' ? 1 : 0);

  const sortedHistoryEvents = useMemo(() => {
    return [...(data?.events || [])].sort((a, b) => {
      const dc = (b.gameDate || '').localeCompare(a.gameDate || '');
      if (dc !== 0) return dc;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [data?.events]);

  const visibleHistoryEvents = useMemo(
    () => sortedHistoryEvents.slice(0, visibleHistoryCount),
    [sortedHistoryEvents, visibleHistoryCount]
  );

  const medicalInjuryTypes = useMemo(() => {
    const list = medicalData?.settings?.injuryTypes;
    return list && list.length > 0 ? list : DEFAULT_MEDICAL_INJURY_TYPES;
  }, [medicalData]);

  // Belajar dari game: hanya hitung entri manual dari Catat Cedera (kecualikan source === 'UNEXPECTED_EVENT')
  const observedManualStatsMap = useMemo(() => {
    const map = new Map<string, ObservedManualInjuryStat>();
    for (const rec of medicalData?.injuryRecords || []) {
      if (rec.source === 'UNEXPECTED_EVENT') continue;
      const rawName = (rec.injuryName || '').trim();
      const key = normalizeInjuryKey(rawName);
      if (!key) continue;
      const days = Math.max(1, Math.round(Number(rec.originalDurationDays) || 1));
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          key,
          displayName: rawName,
          count: 1,
          minDays: days,
          maxDays: days,
          durations: [days],
          injuryTypeId: rec.injuryTypeId || 'inj_other',
          injuryTypeName: rec.injuryTypeName || 'Lainnya',
        });
      } else {
        prev.count += 1;
        prev.minDays = Math.min(prev.minDays, days);
        prev.maxDays = Math.max(prev.maxDays, days);
        prev.durations.push(days);
      }
    }
    return map;
  }, [medicalData]);

  const totalObservedSamplesCount = useMemo(() => {
    let total = 0;
    for (const item of settingsDraft.injuryCatalog || []) {
      total += Math.max(0, Math.round(Number(item.observedCount) || 0));
    }
    return total;
  }, [settingsDraft.injuryCatalog]);

  const manualMedicalHistoryCount = useMemo(() => {
    return (medicalData?.injuryRecords || []).filter(
      (r) => r.source !== 'UNEXPECTED_EVENT' && Boolean((r.injuryName || '').trim())
    ).length;
  }, [medicalData]);

  const handleToggleTaskApplied = async (task: UnexpectedEventTask) => {
    if (!data || saving || task.status === 'MISSED') return;

    const nowIso = new Date().toISOString();
    const nextStatus: UnexpectedTaskStatus =
      task.status === 'PENDING' ? 'COMPLETED' : 'PENDING';

    const nextTasks: UnexpectedEventTask[] = data.tasks.map((t) =>
      t.id === task.id
        ? {
            ...t,
            status: nextStatus,
            completedAt: nextStatus === 'COMPLETED' ? nowIso : null,
            completedGameDate:
              nextStatus === 'COMPLETED' ? currentGameDate || t.createdGameDate : '',
            updatedAt: nowIso,
          }
        : t
    );

    let nextEvents = data.events;
    const parentEvent = eventById.get(task.eventId);
    let completionRewardMsg = '';

    // Jika semua tugas event ini selesai & ada completeEffect yang belum pernah diterapkan
    if (
      nextStatus === 'COMPLETED' &&
      parentEvent &&
      !parentEvent.completeEffectApplied &&
      parentEvent.completeEffectTarget !== 'NONE' &&
      parentEvent.completeEffectDelta !== 0
    ) {
      const eventTasksAfter = nextTasks.filter((t) => t.eventId === parentEvent.id);
      const allCompleted =
        eventTasksAfter.length > 0 &&
        eventTasksAfter.every((t) => t.status === 'COMPLETED');

      if (allCompleted) {
        setSaving(true);
        setError(null);
        try {
          const appliedGameDate = currentGameDate || task.createdGameDate;
          let effectNote = '';

          if (parentEvent.completeEffectTarget === 'OWNER_TRUST') {
            const rawOwner = await getOwnerObjectives(currentSave.id);
            const ownerData = rawOwner
              ? sanitizeOwnerObjectivesData(
                  currentSave.id,
                  rawOwner.userId || currentSave.userId,
                  rawOwner
                )
              : sanitizeOwnerObjectivesData(currentSave.id, currentSave.userId, {});
            const prevTrust = ownerData.trustValue;
            const nextTrust = clampTrustValue(
              prevTrust + parentEvent.completeEffectDelta,
              ownerData.settings.trustMin,
              ownerData.settings.trustMax
            );
            const actualDelta = nextTrust - prevTrust;
            if (actualDelta !== 0) {
              await saveOwnerObjectives(currentSave.id, currentSave.userId, {
                ...ownerData,
                trustValue: nextTrust,
                trustHistory: [
                  {
                    id: `th_${Date.now()}`,
                    gameDate: appliedGameDate,
                    seasonYear: currentSeason.seasonYear,
                    reason: `[Tugas Kejadian Selesai] ${parentEvent.title}`,
                    objectiveId: null,
                    objectiveTitle: parentEvent.title,
                    sourceType: 'AUTO_EVENT',
                    linkedStatusHistoryId: null,
                    delta: actualDelta,
                    previousValue: prevTrust,
                    newValue: nextTrust,
                    createdAt: nowIso,
                  },
                  ...ownerData.trustHistory,
                ],
              });
              effectNote = `Kepercayaan owner ${formatTrustDelta(
                actualDelta
              )} (${prevTrust} → ${nextTrust}).`;
            }
          } else if (parentEvent.completeEffectTarget === 'AFFILIATE_RELATIONSHIP') {
            const rawAff = await getAffiliateClubs(currentSave.id);
            const affData = rawAff
              ? sanitizeAffiliateClubsData(
                  currentSave.id,
                  rawAff.userId || currentSave.userId,
                  rawAff
                )
              : sanitizeAffiliateClubsData(currentSave.id, currentSave.userId, {});
            const targetAff =
              affData.affiliates.find((a) => a.id === parentEvent.targetAffiliateId) ||
              affData.affiliates.find((a) => a.status === 'ACTIVE');
            if (targetAff) {
              const prevRel = targetAff.relationship;
              const nextRel = clampRelationship(
                prevRel + parentEvent.completeEffectDelta,
                affData.settings.relationshipMin,
                affData.settings.relationshipMax
              );
              const actualDelta = nextRel - prevRel;
              const minRel = getEffectiveMinRelationship(targetAff, affData.settings);
              const nextAffStatus = resolveAffiliateStatus({
                ownerApproval: targetAff.ownerApproval,
                relationship: nextRel,
                minRelationshipForActive: minRel,
                isEnded: targetAff.status === 'ENDED',
                source: targetAff.source,
              });
              await saveAffiliateClubs(currentSave.id, currentSave.userId, {
                ...affData,
                affiliates: affData.affiliates.map((a) =>
                  a.id === targetAff.id
                    ? { ...a, relationship: nextRel, status: nextAffStatus, updatedAt: nowIso }
                    : a
                ),
                relationshipHistory: [
                  {
                    id: `relh_${Date.now()}`,
                    affiliateId: targetAff.id,
                    clubName: targetAff.clubName,
                    eventId: null,
                    eventName: `Tugas Selesai: ${parentEvent.title}`,
                    reason: `[Tugas Kejadian Selesai] ${parentEvent.title}`,
                    delta: actualDelta,
                    previousValue: prevRel,
                    newValue: nextRel,
                    previousStatus: targetAff.status,
                    newStatus: nextAffStatus,
                    gameDate: appliedGameDate,
                    seasonYear: currentSeason.seasonYear,
                    createdAt: nowIso,
                  },
                  ...affData.relationshipHistory,
                ],
              });
              effectNote = `Hubungan ${targetAff.clubName} ${
                actualDelta >= 0 ? `+${actualDelta}` : actualDelta
              } (${prevRel} → ${nextRel}).`;
            }
          }

          if (effectNote) {
            completionRewardMsg = ` Efek selesai diterapkan: ${effectNote}`;
            const rawInbox = await getEventInbox(currentSave.id);
            const inbox = rawInbox
              ? sanitizeEventInboxData(
                  currentSave.id,
                  rawInbox.userId || currentSave.userId,
                  rawInbox
                )
              : sanitizeEventInboxData(currentSave.id, currentSave.userId, {});
            const logItem: EventInboxItem = {
              id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              eventType: 'UNEXPECTED_EVENT',
              gameDate: appliedGameDate,
              seasonYear: currentSeason.seasonYear,
              title: `Tugas Kejadian Selesai: ${parentEvent.title}`,
              summary: `Seluruh tugas telah diterapkan di game. ${effectNote}`,
              status: 'UNREAD',
              relatedTab: 'UNEXPECTED_EVENTS',
              relatedEntityId: parentEvent.id,
              drawDetails: {
                monthKey: appliedGameDate.slice(0, 7),
                baseChancePercent: parentEvent.drawDetails.baseChancePercent,
                frequencyModifier: parentEvent.drawDetails.frequencyModifier,
                uncertaintyModifier: parentEvent.drawDetails.uncertaintyModifier,
                effectiveChancePercent: parentEvent.drawDetails.effectiveChancePercent,
                lotteryRoll: parentEvent.drawDetails.lotteryRoll,
                randomParams: {
                  Status: 'Selesai',
                  Efek: effectNote,
                },
              },
              createdAt: nowIso,
            };
            const savedInbox = await saveEventInbox(currentSave.id, currentSave.userId, {
              ...inbox,
              events: [logItem, ...inbox.events].slice(0, 1500),
            });
            onInboxUpdated?.(savedInbox);
          }

          nextEvents = data.events.map((ev) =>
            ev.id === parentEvent.id ? { ...ev, completeEffectApplied: true } : ev
          );
        } catch (err) {
          setError(formatFirestoreError(err));
          setSaving(false);
          return;
        } finally {
          setSaving(false);
        }
      }
    }

    const savedUe = await persistUnexpected(
      { ...data, events: nextEvents, tasks: nextTasks },
      nextStatus === 'COMPLETED'
        ? `Tugas ditandai sudah diterapkan di game.${completionRewardMsg}`
        : 'Status tugas dikembalikan ke Tertunda.'
    );

    if (task.injuryDetails) {
      try {
        const updatedTask =
          savedUe.tasks.find((t) => t.id === task.id) ||
          nextTasks.find((t) => t.id === task.id) ||
          task;
        const syncedMed = await syncMedicalRecordAppliedFromTask({
          saveId: currentSave.id,
          userId: currentSave.userId,
          task: updatedTask,
          nextApplied: nextStatus === 'COMPLETED',
        });
        if (syncedMed) {
          setMedicalData(syncedMed);
        }
      } catch (syncErr) {
        setError(formatFirestoreError(syncErr));
      }
    }
  };

  const handleCopyTask = async (task: UnexpectedEventTask) => {
    const inj = task.injuryDetails || eventById.get(task.eventId)?.injuryDetails || null;
    const textParts = [
      `[${UNEXPECTED_CATEGORY_META[task.category].label} · ${
        UNEXPECTED_SEVERITY_META[task.severity].label
      }] ${task.eventTitle}`,
      inj
        ? `Cedera: ${formatUnexpectedInjuryDisplay(inj)} | Durasi asli ${inj.originalDurationDays} hr -> Durasi akhir ${inj.newDurationDays} hr`
        : '',
      `Tugas: ${task.instructionText}`,
      task.liveEditorHint ? `Jalur: ${task.liveEditorHint}` : '',
      `Tenggat: ${formatGameDateLabel(task.deadlineDate)}`,
    ].filter(Boolean);
    const copyStr = textParts.join('\n');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyStr);
      } else {
        throw new Error('Clipboard API tidak tersedia');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = copyStr;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedTaskId(task.id);
    window.setTimeout(() => {
      setCopiedTaskId((prev) => (prev === task.id ? null : prev));
    }, 2000);
  };

  const handleSaveSettings = async (overrideSettings?: UnexpectedEventsSettings) => {
    if (!data) return;
    const toSave = overrideSettings || settingsDraft;
    await persistUnexpected(
      { ...data, settings: toSave },
      'Pengaturan Kejadian Tak Terduga disimpan.',
      true
    );
  };

  const handleResetSettings = async () => {
    if (!data) return;
    const resetSettings: UnexpectedEventsSettings = JSON.parse(
      JSON.stringify(DEFAULT_UNEXPECTED_EVENTS_SETTINGS)
    );
    setSettingsDraft(resetSettings);
    await persistUnexpected(
      { ...data, settings: resetSettings },
      'Pengaturan, katalog 14 aksi, bank unsur acak, dan 24 templat dikembalikan ke bawaan.',
      true
    );
  };

  const handleToggleCategory = (cat: UnexpectedEventCategory) => {
    setSettingsDraft((prev) => {
      const currentMap = prev.enabledCategories || DEFAULT_UNEXPECTED_ENABLED_CATEGORIES;
      return {
        ...prev,
        enabledCategories: {
          ...currentMap,
          [cat]: !(currentMap[cat] !== false),
        },
      };
    });
  };

  const handleAddBankItem = async (bankKey: keyof UnexpectedRandomElementBanks) => {
    const val = (newBankItemInputs[bankKey] || '').trim();
    if (!val) return;
    const currentBanks =
      settingsDraft.randomBanks || DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS;
    const existingList = currentBanks[bankKey] || [];
    if (existingList.some((x) => x.toLowerCase() === val.toLowerCase())) {
      setError('Unsur tersebut sudah ada di daftar.');
      return;
    }
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      randomBanks: {
        ...currentBanks,
        [bankKey]: [...existingList, val],
      },
    };
    setSettingsDraft(nextSettings);
    setNewBankItemInputs((prev) => ({ ...prev, [bankKey]: '' }));
    await handleSaveSettings(nextSettings);
  };

  const handleSaveEditedBankItem = async () => {
    if (!editingBankEntry) return;
    const val = editingBankEntry.value.trim();
    if (!val) {
      setError('Teks unsur tidak boleh kosong.');
      return;
    }
    const currentBanks =
      settingsDraft.randomBanks || DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS;
    const nextList = (currentBanks[editingBankEntry.bankKey] || []).map((item, idx) =>
      idx === editingBankEntry.index ? val : item
    );
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      randomBanks: {
        ...currentBanks,
        [editingBankEntry.bankKey]: nextList,
      },
    };
    setSettingsDraft(nextSettings);
    setEditingBankEntry(null);
    await handleSaveSettings(nextSettings);
  };

  const handleDeleteBankItem = async (
    bankKey: keyof UnexpectedRandomElementBanks,
    index: number
  ) => {
    const currentBanks =
      settingsDraft.randomBanks || DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS;
    const list = currentBanks[bankKey] || [];
    if (list.length <= 1) {
      setError('Minimal harus tersisa 1 unsur di tiap daftar.');
      return;
    }
    const nextList = list.filter((_, idx) => idx !== index);
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      randomBanks: {
        ...currentBanks,
        [bankKey]: nextList,
      },
    };
    setSettingsDraft(nextSettings);
    await handleSaveSettings(nextSettings);
  };

  const handleResetBankDefaults = async () => {
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      randomBanks: JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS)),
    };
    setSettingsDraft(nextSettings);
    setEditingBankEntry(null);
    await handleSaveSettings(nextSettings);
  };

  // Injury Catalog Editor Handlers & "Belajar otomatis"
  const openAddInjuryItem = () => {
    const defaultType = medicalInjuryTypes[0] || DEFAULT_MEDICAL_INJURY_TYPES[0];
    setEditingInjuryItem(null);
    setInjNameEn('');
    setInjNameId('');
    setInjMinDays('7');
    setInjMaxDays('21');
    setInjBaseWeight('1');
    setInjTypeId(defaultType.id);
    setInjCauses(['TRAINING', 'MATCH', 'OFF_PITCH']);
    setInjEstimated(false);
    setInjuryFormOpen(true);
  };

  const openEditInjuryItem = (item: UnexpectedInjuryCatalogItem) => {
    setEditingInjuryItem(item);
    setInjNameEn(item.nameEn);
    setInjNameId(item.nameId);
    setInjMinDays(String(item.minDays));
    setInjMaxDays(String(item.maxDays));
    setInjBaseWeight(String(item.baseWeight ?? 1));
    setInjTypeId(item.injuryTypeId || medicalInjuryTypes[0]?.id || 'inj_muscle');
    setInjCauses(
      item.causes && item.causes.length > 0 ? [...item.causes] : ['TRAINING', 'MATCH']
    );
    setInjEstimated(Boolean(item.isEstimated));
    setInjuryFormOpen(true);
  };

  const handleToggleInjuryCause = (cause: UnexpectedInjuryCause) => {
    setInjCauses((prev) => {
      if (prev.includes(cause)) {
        return prev.length > 1 ? prev.filter((c) => c !== cause) : prev;
      }
      return [...prev, cause];
    });
  };

  const handleSaveInjuryItem = async () => {
    if (!injNameEn.trim()) {
      setError('Nama cedera (bahasa Inggris) wajib diisi.');
      return;
    }
    const minD = Math.max(1, Math.round(Number(injMinDays) || 1));
    const maxD = Math.max(minD, Math.round(Number(injMaxDays) || minD));
    const rawWeight = Number(injBaseWeight);
    const safeWeight = Number.isFinite(rawWeight) ? Math.max(0, rawWeight) : 1;
    const matchedType =
      medicalInjuryTypes.find((t) => t.id === injTypeId) ||
      DEFAULT_MEDICAL_INJURY_TYPES[0];
    const safeCauses: UnexpectedInjuryCause[] =
      injCauses.length > 0 ? injCauses : ['TRAINING', 'MATCH'];

    const newItem: UnexpectedInjuryCatalogItem = {
      id: editingInjuryItem?.id || `uinj_${Date.now()}`,
      nameEn: injNameEn.trim(),
      nameId: injNameId.trim(),
      minDays: minD,
      maxDays: maxD,
      injuryTypeId: matchedType.id,
      injuryTypeName: matchedType.name,
      causes: safeCauses,
      isEstimated: injEstimated,
      source: editingInjuryItem?.source || 'INITIAL',
      baseWeight: safeWeight,
      observedCount: editingInjuryItem?.observedCount ?? 0,
      observedDurations: editingInjuryItem?.observedDurations ?? [],
      mergedAliases: editingInjuryItem?.mergedAliases ?? [],
    };

    const currentCatalog = settingsDraft.injuryCatalog || [];
    const nextCatalog = editingInjuryItem
      ? currentCatalog.map((c) => (c.id === editingInjuryItem.id ? newItem : c))
      : [newItem, ...currentCatalog];
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: nextCatalog,
    };
    setSettingsDraft(nextSettings);
    setInjuryFormOpen(false);
    await handleSaveSettings(nextSettings);
  };

  const handleDeleteInjuryItem = async (itemId: string) => {
    const currentCatalog = settingsDraft.injuryCatalog || [];
    if (currentCatalog.length <= 1) {
      setError('Minimal harus tersisa 1 jenis cedera di katalog.');
      return;
    }
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: currentCatalog.filter((c) => c.id !== itemId),
    };
    setSettingsDraft(nextSettings);
    await handleSaveSettings(nextSettings);
  };

  const handleResetInjuryCatalog = async () => {
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_INJURY_CATALOG)),
    };
    setSettingsDraft(nextSettings);
    setInjuryFormOpen(false);
    setMergingSourceItem(null);
    await handleSaveSettings(nextSettings);
  };

  const handleResetItemObserved = async (itemId: string) => {
    const nextCatalog = (settingsDraft.injuryCatalog || []).map((c) =>
      c.id === itemId
        ? {
            ...c,
            observedCount: 0,
            observedDurations: [],
          }
        : c
    );
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: nextCatalog,
    };
    setSettingsDraft(nextSettings);
    await persistUnexpected(
      { ...data!, settings: nextSettings },
      'Data teramati untuk cedera tersebut diatur ulang.',
      true
    );
  };

  const handleResetAllObserved = async () => {
    const nextCatalog = (settingsDraft.injuryCatalog || []).map((c) => ({
      ...c,
      observedCount: 0,
      observedDurations: [],
    }));
    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: nextCatalog,
    };
    setSettingsDraft(nextSettings);
    await persistUnexpected(
      { ...data!, settings: nextSettings },
      'Semua data teramati di katalog cedera diatur ulang menjadi 0.',
      true
    );
  };

  const handleSyncOldManualRecordsToCatalog = async () => {
    if (!data || observedManualStatsMap.size === 0) return;
    const currentCatalog = [...(settingsDraft.injuryCatalog || [])];
    const nextCatalog = currentCatalog.map((item) => ({
      ...item,
      observedDurations: [...(item.observedDurations || [])],
      mergedAliases: [...(item.mergedAliases || [])],
    }));

    let updatedItems = 0;
    let addedItems = 0;

    observedManualStatsMap.forEach((stat) => {
      const target = nextCatalog.find((item) => {
        const namesToCheck = [
          item.nameEn,
          item.nameId,
          ...(item.mergedAliases || []),
        ];
        return namesToCheck.some((n) => {
          const norm = normalizeInjuryKey(n);
          if (!norm) return false;
          if (norm === stat.key) return true;
          if (norm.includes(' / ')) {
            return norm
              .split(' / ')
              .map((s) => s.trim())
              .includes(stat.key);
          }
          return false;
        });
      });

      if (target) {
        target.observedDurations = stat.durations.slice(-500);
        target.observedCount = stat.count;
        if (target.source === 'LEARNED') {
          target.minDays = Math.min(target.minDays, stat.minDays);
          target.maxDays = Math.max(target.maxDays, stat.maxDays);
        }
        updatedItems += 1;
      } else {
        const matchedType =
          medicalInjuryTypes.find((t) => t.id === stat.injuryTypeId) ||
          medicalInjuryTypes[0] ||
          DEFAULT_MEDICAL_INJURY_TYPES[0];
        nextCatalog.unshift({
          id: `uinj_learned_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          nameEn: stat.displayName,
          nameId: '',
          minDays: stat.minDays,
          maxDays: stat.maxDays,
          injuryTypeId: matchedType.id,
          injuryTypeName: matchedType.name,
          causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
          isEstimated: false,
          source: 'LEARNED',
          baseWeight: 1,
          observedCount: stat.count,
          observedDurations: stat.durations.slice(-500),
          mergedAliases: [],
        });
        addedItems += 1;
      }
    });

    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: nextCatalog,
    };
    setSettingsDraft(nextSettings);
    await persistUnexpected(
      { ...data, settings: nextSettings },
      `Riwayat Catat Cedera disinkronkan (${updatedItems} diperbarui, ${addedItems} dipelajari baru).`,
      true
    );
  };

  const openMergeInjuryPicker = (sourceItem: UnexpectedInjuryCatalogItem) => {
    const firstTarget = (settingsDraft.injuryCatalog || []).find(
      (c) => c.id !== sourceItem.id
    );
    if (!firstTarget) {
      setError('Butuh minimal 2 entri cedera di katalog untuk digabungkan.');
      return;
    }
    setMergingSourceItem(sourceItem);
    setMergeTargetId(firstTarget.id);
  };

  const handleConfirmMergeInjury = async () => {
    if (!data || !mergingSourceItem || !mergeTargetId) return;
    const currentCatalog = settingsDraft.injuryCatalog || [];
    const src = currentCatalog.find((c) => c.id === mergingSourceItem.id);
    const tgt = currentCatalog.find((c) => c.id === mergeTargetId);
    if (!src || !tgt || src.id === tgt.id) return;

    const mergedDurations = [
      ...(tgt.observedDurations || []),
      ...(src.observedDurations || []),
    ].slice(-500);
    const mergedCount = Math.max(
      mergedDurations.length,
      (tgt.observedCount || 0) + (src.observedCount || 0)
    );

    const aliasCandidates = [
      ...(tgt.mergedAliases || []),
      src.nameEn,
      src.nameId,
      ...(src.mergedAliases || []),
    ];
    const tgtNorms = new Set(
      [tgt.nameEn, tgt.nameId].map((n) => normalizeInjuryKey(n)).filter(Boolean)
    );
    const seenAlias = new Set<string>();
    const nextAliases: string[] = [];
    for (const rawAlias of aliasCandidates) {
      const clean = String(rawAlias || '').trim();
      const norm = normalizeInjuryKey(clean);
      if (!clean || !norm || tgtNorms.has(norm) || seenAlias.has(norm)) continue;
      seenAlias.add(norm);
      nextAliases.push(clean);
    }

    const nextMinDays =
      tgt.source === 'LEARNED' && mergedDurations.length > 0
        ? Math.min(tgt.minDays, ...mergedDurations)
        : tgt.minDays;
    const nextMaxDays =
      tgt.source === 'LEARNED' && mergedDurations.length > 0
        ? Math.max(tgt.maxDays, ...mergedDurations)
        : tgt.maxDays;

    const nextCatalog = currentCatalog
      .filter((c) => c.id !== src.id)
      .map((c) =>
        c.id === tgt.id
          ? {
              ...c,
              minDays: nextMinDays,
              maxDays: nextMaxDays,
              observedCount: mergedCount,
              observedDurations: mergedDurations,
              mergedAliases: nextAliases,
            }
          : c
      );

    const nextSettings: UnexpectedEventsSettings = {
      ...settingsDraft,
      injuryCatalog: nextCatalog,
    };
    setSettingsDraft(nextSettings);
    setMergingSourceItem(null);
    setMergeTargetId('');
    await persistUnexpected(
      { ...data, settings: nextSettings },
      `"${src.nameEn}" digabungkan ke "${tgt.nameEn}".`,
      true
    );
  };

  // Action catalog editor handlers
  const openAddAction = () => {
    setEditingAction(null);
    setActName('');
    setActType('ADJUST_TRANSFER_BUDGET');
    setActDesc('');
    setActDir('BOTH');
    setActMin('1');
    setActMax('5');
    setActSecMin('');
    setActSecMax('');
    setActDeadMin('14');
    setActDeadMax('30');
    setActOptionsText('');
    setActHint('Live Editor → ');
    setActEnabled(true);
    setActionFormOpen(true);
  };

  const openEditAction = (act: UnexpectedActionCatalogItem) => {
    setEditingAction(act);
    setActName(act.name);
    setActType(act.actionType);
    setActDesc(act.description);
    setActDir(act.direction);
    setActMin(String(act.minValue));
    setActMax(String(act.maxValue));
    setActSecMin(act.secondaryMinValue !== null ? String(act.secondaryMinValue) : '');
    setActSecMax(act.secondaryMaxValue !== null ? String(act.secondaryMaxValue) : '');
    setActDeadMin(String(act.deadlineMinDays));
    setActDeadMax(String(act.deadlineMaxDays));
    setActOptionsText((act.options || []).join(', '));
    setActHint(act.liveEditorHint);
    setActEnabled(act.enabled);
    setActionFormOpen(true);
  };

  const handleSaveActionItem = async () => {
    if (!actName.trim()) {
      setError('Nama aksi wajib diisi.');
      return;
    }
    const minVal = Math.max(0, Math.round(Number(actMin) || 0));
    const maxVal = Math.max(minVal, Math.round(Number(actMax) || minVal));
    const secMin = actSecMin.trim() !== '' ? Math.max(0, Math.round(Number(actSecMin) || 0)) : null;
    const secMax =
      secMaxValid(actSecMax, secMin);
    const deadMin = Math.max(1, Math.round(Number(actDeadMin) || 14));
    const deadMax = Math.max(deadMin, Math.round(Number(actDeadMax) || deadMin));
    const options = actOptionsText
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const item: UnexpectedActionCatalogItem = {
      id: editingAction?.id || `uact_${Date.now()}`,
      actionType: actType,
      name: actName.trim(),
      description: actDesc.trim(),
      enabled: actEnabled,
      direction: actDir,
      minValue: minVal,
      maxValue: maxVal,
      secondaryMinValue: secMin,
      secondaryMaxValue: secMax,
      deadlineMinDays: deadMin,
      deadlineMaxDays: deadMax,
      options,
      liveEditorHint: actHint.trim(),
    };

    const nextCatalog = editingAction
      ? settingsDraft.actionCatalog.map((a) => (a.id === editingAction.id ? item : a))
      : [item, ...settingsDraft.actionCatalog];

    const nextSettings = { ...settingsDraft, actionCatalog: nextCatalog };
    setSettingsDraft(nextSettings);
    setActionFormOpen(false);
    await handleSaveSettings(nextSettings);
  };

  function secMaxValid(raw: string, minV: number | null): number | null {
    if (raw.trim() === '') return minV;
    const n = Math.max(0, Math.round(Number(raw) || 0));
    return minV !== null ? Math.max(minV, n) : n;
  }

  // Template editor handlers
  const openAddTemplate = () => {
    const firstAct = settingsDraft.actionCatalog[0]?.id || 'uact_transfer_budget';
    setEditingTpl(null);
    setTplTitle('');
    setTplStory('');
    setTplCategory('SQUAD');
    setTplSeverity('MEDIUM');
    setTplIsPressure(true);
    setTplRequiresAffiliate(false);
    setTplIsInjuryRelated(false);
    setTplEnabled(true);
    setTplDeadMin('14');
    setTplDeadMax('30');
    setTplTasks([
      {
        id: `uet_${Date.now()}`,
        actionId: firstAct,
        directionOverride: null,
        minValueOverride: null,
        maxValueOverride: null,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ]);
    setTplMissTarget('OWNER_TRUST');
    setTplMissMin('-6');
    setTplMissMax('-2');
    setTplMissDesc('');
    setTplCompTarget('NONE');
    setTplCompMin('0');
    setTplCompMax('0');
    setTplCompDesc('');
    setTplFormOpen(true);
  };

  const openEditTemplate = (tpl: UnexpectedEventTemplate) => {
    setEditingTpl(tpl);
    setTplTitle(tpl.title);
    setTplStory(tpl.storyTemplate);
    setTplCategory(tpl.category);
    setTplSeverity(tpl.severity);
    setTplIsPressure(tpl.isPressure);
    setTplRequiresAffiliate(tpl.requiresAffiliate);
    setTplIsInjuryRelated(tpl.isInjuryRelated);
    setTplEnabled(tpl.enabled);
    setTplDeadMin(String(tpl.minDeadlineDays));
    setTplDeadMax(String(tpl.maxDeadlineDays));
    setTplTasks(JSON.parse(JSON.stringify(tpl.tasks)));
    setTplMissTarget(tpl.missConsequence.target);
    setTplMissMin(String(tpl.missConsequence.minDelta));
    setTplMissMax(String(tpl.missConsequence.maxDelta));
    setTplMissDesc(tpl.missConsequence.description);
    setTplCompTarget(tpl.completeEffect.target);
    setTplCompMin(String(tpl.completeEffect.minDelta));
    setTplCompMax(String(tpl.completeEffect.maxDelta));
    setTplCompDesc(tpl.completeEffect.description);
    setTplFormOpen(true);
  };

  const handleSaveTemplate = async () => {
    if (!tplTitle.trim() || !tplStory.trim()) {
      setError('Judul dan cerita singkat templat wajib diisi.');
      return;
    }
    if (tplTasks.length === 0) {
      setError('Templat minimal memiliki 1 tugas dari katalog aksi.');
      return;
    }
    const deadMin = Math.max(1, Math.round(Number(tplDeadMin) || 14));
    const deadMax = Math.max(deadMin, Math.round(Number(tplDeadMax) || deadMin));
    const missMin = Math.round(Number(tplMissMin) || 0);
    const missMax = Math.max(missMin, Math.round(Number(tplMissMax) || missMin));
    const compMin = Math.round(Number(tplCompMin) || 0);
    const compMax = Math.max(compMin, Math.round(Number(tplCompMax) || compMin));

    const tplItem: UnexpectedEventTemplate = {
      id: editingTpl?.id || `ue_tpl_${Date.now()}`,
      title: tplTitle.trim(),
      storyTemplate: tplStory.trim(),
      category: tplCategory,
      severity: tplSeverity,
      isPressure: tplIsPressure,
      requiresAffiliate: tplRequiresAffiliate,
      isInjuryRelated: tplIsInjuryRelated,
      enabled: tplEnabled,
      tasks: tplTasks.slice(0, 3),
      minDeadlineDays: deadMin,
      maxDeadlineDays: deadMax,
      missConsequence: {
        target: tplMissTarget,
        minDelta: missMin,
        maxDelta: missMax,
        description: tplMissDesc.trim(),
      },
      completeEffect: {
        target: tplCompTarget,
        minDelta: compMin,
        maxDelta: compMax,
        description: tplCompDesc.trim(),
      },
    };

    const nextTemplates = editingTpl
      ? settingsDraft.templates.map((t) => (t.id === editingTpl.id ? tplItem : t))
      : [tplItem, ...settingsDraft.templates];

    const nextSettings = { ...settingsDraft, templates: nextTemplates };
    setSettingsDraft(nextSettings);
    setTplFormOpen(false);
    await handleSaveSettings(nextSettings);
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const nextSettings = {
      ...settingsDraft,
      templates: settingsDraft.templates.filter((t) => t.id !== tplId),
    };
    setSettingsDraft(nextSettings);
    await handleSaveSettings(nextSettings);
  };

  if (loading) {
    return <WorkspaceSkeleton label="Memuat Kejadian Tak Terduga & Pelacak Tugas" />;
  }

  const firstColPad = isCompact ? 'py-2 px-4' : 'py-3.5 px-4';
  const rowPad = isCompact ? 'py-2 px-3' : 'py-3.5 px-3';

  return (
    <div className="space-y-6">
      {/* Hero Band */}
      <PageHeroBand
        moduleGroup="events"
        icon={<ShieldAlert className="w-6 h-6" />}
        eyebrow="Pelacak Tugas & Kejadian Tak Terduga"
        title="Tugas Kejadian Tak Terduga"
        subtitle={
          <>
            Pelacak tugas konkret di game/Live Editor untuk save{' '}
            <strong className="text-[var(--app-text)]">{currentSave.club}</strong> · Terhubung ke Mesin Kejadian &amp; Kotak Masuk
          </>
        }
        actions={
          <AppButton
            type="button"
            variant={showSettings ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              if (data) setSettingsDraft(data.settings);
              setShowSettings((prev) => !prev);
            }}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Pengaturan &amp; Katalog</span>
          </AppButton>
        }
        stats={[
          {
            label: 'Tugas Tertunda',
            value: pendingCount,
            numericValue: pendingCount,
            tone: pendingCount > 0 ? 'warning' : 'success',
            hint: `Maks ${data?.settings.maxPendingTasks || 3} tertunda`,
          },
          {
            label: 'Selesai Diterapkan',
            value: completedCount,
            numericValue: completedCount,
            tone: 'success',
            hint: `Dari ${data?.events.length || 0} total kejadian`,
          },
          {
            label: 'Terlewat',
            value: missedCount,
            numericValue: missedCount,
            tone: missedCount > 0 ? 'danger' : 'default',
            hint: missedCount > 0 ? 'Memicu konsekuensi' : 'Semua terjaga tepat waktu',
          },
        ]}
        belowStats={
          data ? (
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--app-border)] text-[11px]">
              <StatusBadge tone={data.settings.enabled ? 'accent' : 'neutral'}>
                {data.settings.enabled ? 'Mesin Aktif' : 'Nonaktif'}
              </StatusBadge>
              <span
                className={`px-2 py-0.5 rounded-lg border font-bold ${
                  UNEXPECTED_INTENSITY_META[data.settings.intensity].badgeCls
                }`}
              >
                Intensitas: {UNEXPECTED_INTENSITY_META[data.settings.intensity].label}
              </span>
              <span
                className={`px-2 py-0.5 rounded-lg border font-bold ${
                  UNEXPECTED_SEVERITY_META[data.settings.maxSeverity].badgeCls
                }`}
              >
                Maks Keparahan: {UNEXPECTED_SEVERITY_META[data.settings.maxSeverity].label}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] tabular-nums">
                Total Kejadian: {data.events.length}
              </span>
              {(data.cooldownSlicesRemaining > 0 || data.cooldownMonthsRemaining > 0) && (
                <StatusBadge tone="warning">
                  Masa tenang:{' '}
                  {data.cooldownSlicesRemaining > 0
                    ? `${data.cooldownSlicesRemaining} irisan 7 hari`
                    : `${data.cooldownMonthsRemaining} bulan`}
                </StatusBadge>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Notices & Real Firestore Errors */}
      {error && (
        <AppAlert tone="danger" icon={<AlertTriangle className="w-4 h-4" />}>
          {error}
        </AppAlert>
      )}
      {notice && (
        <div className="app-toast-in">
          <AppAlert tone="success" icon={<CheckCircle2 className="w-4 h-4" />}>
            {notice}
          </AppAlert>
        </div>
      )}

      {/* Collapsible Settings, Catalogs & History */}
      {showSettings && data && (
        <div className={`${APP_CARD_CLS} app-page-enter p-4 sm:p-5 space-y-5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--app-border)] pb-4">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[var(--app-text)]">
                Pengaturan Kejadian Tak Terduga
              </h3>
              <p className="text-xs text-[var(--app-text-muted)] break-words">
                Atur AI pencerita, kategori aktif, bank unsur acak, intensitas, keparahan maksimum, katalog aksi Live Editor, dan templat cerita.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={handleResetSettings}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Bawaan</span>
              </AppButton>
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => handleSaveSettings()}
              >
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </AppButton>
            </div>
          </div>

          {/* Sub-tabs (horizontally scrollable on narrow screens) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'GENERAL', label: 'Umum & AI' },
                { id: 'BANKS', label: 'Bank Unsur Acak' },
                {
                  id: 'INJURIES',
                  label: `Katalog Cedera (${(settingsDraft.injuryCatalog || []).length})`,
                },
                {
                  id: 'ACTIONS',
                  label: `Katalog Aksi (${settingsDraft.actionCatalog.length})`,
                },
                {
                  id: 'TEMPLATES',
                  label: `Bank Templat (${settingsDraft.templates.length})`,
                },
                {
                  id: 'HISTORY',
                  label: `Riwayat Kejadian (${sortedHistoryEvents.length})`,
                },
              ] as { id: EditorSubTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEditorTab(tab.id)}
                className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  editorTab === tab.id
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Sub-tab 1: General */}
          {editorTab === 'GENERAL' && (
            <div key="GENERAL" className="app-page-enter space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--app-text)]">Status Fitur</div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                      Aktifkan atau matikan undian Kejadian Tak Terduga per 7 hari.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsDraft((p) => ({ ...p, enabled: !p.enabled }))
                    }
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                      settingsDraft.enabled
                        ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                        : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                    }`}
                  >
                    {settingsDraft.enabled ? 'Aktif' : 'Mati'}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Peluang dasar per bulan (%)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={settingsDraft.baseChancePercent}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        baseChancePercent: Math.max(
                          0,
                          Math.min(100, Math.round(Number(e.target.value) || 0))
                        ),
                      }))
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Diundi per irisan 7 hari ({(settingsDraft.baseChancePercent / 4.3).toFixed(2)}%/7hr) × faktor acak (0,3×–2,0×) × pengubah.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Batas tugas tertunda
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={settingsDraft.maxPendingTasks}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        maxPendingTasks: Math.max(
                          1,
                          Math.min(50, Math.round(Number(e.target.value) || 1))
                        ),
                      }))
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Nilai awal 3. Jika tugas tertunda mencapai batas, tidak ada kejadian baru.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Tenggat tugas minimal (hari)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={365}
                    value={settingsDraft.minTaskDeadlineDays}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        minTaskDeadlineDays: Math.max(
                          1,
                          Math.min(365, Math.round(Number(e.target.value) || 1))
                        ),
                      }))
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Nilai awal 14 hari. Tenggat selalu minimal sejauh ini dari Tanggal game sekarang.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5 sm:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Batas durasi cedera luar lapangan (hari)
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      value={settingsDraft.offPitchMaxInjuryDays ?? 28}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          offPitchMaxInjuryDays: Math.max(
                            1,
                            Math.min(365, Math.round(Number(e.target.value) || 28))
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} sm:!w-44 tabular-nums`}
                    />
                    <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                      Nilai awal 28 hari. Kejadian cedera di luar lapangan tidak akan melampaui batas durasi ini agar tetap masuk akal.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Intensitas
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {ALL_INTENSITIES.map((intKey) => (
                      <button
                        key={intKey}
                        type="button"
                        onClick={() =>
                          setSettingsDraft((p) => ({ ...p, intensity: intKey }))
                        }
                        className={`min-h-[40px] py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          settingsDraft.intensity === intKey
                            ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                            : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                        }`}
                      >
                        {UNEXPECTED_INTENSITY_META[intKey].label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    {UNEXPECTED_INTENSITY_META[settingsDraft.intensity].description}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Keparahan maksimum
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {ALL_SEVERITIES.map((sevKey) => (
                      <button
                        key={sevKey}
                        type="button"
                        onClick={() =>
                          setSettingsDraft((p) => ({ ...p, maxSeverity: sevKey }))
                        }
                        className={`min-h-[40px] py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          settingsDraft.maxSeverity === sevKey
                            ? 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                            : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                        }`}
                      >
                        {UNEXPECTED_SEVERITY_META[sevKey].label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Nilai awal Berat. Kejadian di atas keparahan ini tidak akan muncul. Setelah kejadian Berat/Brutal ada masa tenang 1–3 bulan.
                  </p>
                </div>
              </div>

              {/* AI & Story Generation Controls */}
              <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold text-violet-600 dark:text-violet-300">
                  <Bot className="w-4 h-4 shrink-0" />
                  <span>Pengaturan Cerita AI &amp; Kejadian Lanjutan</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--app-text)]">
                        Gunakan AI untuk kejadian
                      </div>
                      <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                        AI merangkai cerita dari bahan acak; templat lokal dipakai bila AI gagal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsDraft((p) => ({
                          ...p,
                          useAiForEvents: !(p.useAiForEvents !== false),
                        }))
                      }
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                        settingsDraft.useAiForEvents !== false
                          ? 'bg-violet-500/20 border-violet-500 text-violet-700 dark:text-violet-300'
                          : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                      }`}
                    >
                      {settingsDraft.useAiForEvents !== false ? 'Aktif' : 'Mati'}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-1.5">
                    <label className="block text-xs font-bold text-[var(--app-text)]">
                      Kreativitas
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {ALL_CREATIVITY_LEVELS.map((crKey) => (
                        <button
                          key={crKey}
                          type="button"
                          onClick={() =>
                            setSettingsDraft((p) => ({ ...p, aiCreativity: crKey }))
                          }
                          className={`min-h-[38px] py-1.5 px-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                            (settingsDraft.aiCreativity || 'HIGH') === crKey
                              ? 'bg-violet-500/20 border-violet-500 text-violet-700 dark:text-violet-300'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          {UNEXPECTED_CREATIVITY_META[crKey].label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                      {
                        UNEXPECTED_CREATIVITY_META[
                          settingsDraft.aiCreativity || 'HIGH'
                        ].description
                      }
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--app-text)]">
                        Gunakan nama pemain
                      </div>
                      <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                        Jika mati, identitas disamarkan ke AI namun tugas tetap menunjuk pemain skuad.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsDraft((p) => ({
                          ...p,
                          usePlayerNames: !(p.usePlayerNames !== false),
                        }))
                      }
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                        settingsDraft.usePlayerNames !== false
                          ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                          : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                      }`}
                    >
                      {settingsDraft.usePlayerNames !== false ? 'Aktif' : 'Mati'}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-1.5">
                    <label className="block text-xs font-bold text-[var(--app-text)]">
                      Peluang kejadian lanjutan (%)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={settingsDraft.followUpChancePercent ?? 25}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          followUpChancePercent: Math.max(
                            0,
                            Math.min(100, Math.round(Number(e.target.value) || 0))
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                    <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                      Bawaan 25%. Menyambung kejadian 1–3 bulan lalu menjadi lanjutan.
                    </p>
                  </div>
                </div>
              </div>

              {/* Per-Category Toggles (11 Categories) */}
              <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
                <div>
                  <div className="text-xs font-bold text-[var(--app-text)]">
                    Kategori Kejadian Aktif ({ALL_CATEGORIES.filter(
                      (c) =>
                        (settingsDraft.enabledCategories ||
                          DEFAULT_UNEXPECTED_ENABLED_CATEGORIES)[c] !== false
                    ).length}
                    /{ALL_CATEGORIES.length})
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Nyalakan atau matikan masing-masing kategori kehidupan di dalam dan sekitar klub.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ALL_CATEGORIES.map((cat) => {
                    const isEnabled =
                      (settingsDraft.enabledCategories ||
                        DEFAULT_UNEXPECTED_ENABLED_CATEGORIES)[cat] !== false;
                    const meta = UNEXPECTED_CATEGORY_META[cat];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className={`min-h-[44px] p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isEnabled
                            ? 'bg-[var(--app-surface)] border-[var(--club-primary-border)] text-[var(--app-text)]'
                            : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)] opacity-75'
                        }`}
                      >
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold border ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isEnabled
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                              : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                          }`}
                        >
                          {isEnabled ? 'Aktif' : 'Mati'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Sub-tab 1B: Editable Random Element Banks */}
          {editorTab === 'BANKS' && (
            <div key="BANKS" className="app-page-enter space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  Kode mengundi 1 unsur dari tiap daftar sebagai bahan wajib AI. Tambah, ubah, atau hapus unsur sesuai gaya cerita save ini.
                </p>
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={handleResetBankDefaults}
                  className="self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Bank Unsur</span>
                </AppButton>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {RANDOM_BANK_META.map((bank) => {
                  const banks =
                    settingsDraft.randomBanks || DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS;
                  const items = banks[bank.key] || [];
                  return (
                    <div
                      key={bank.key}
                      className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--app-text)]">
                          {bank.label} ({items.length})
                        </span>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newBankItemInputs[bank.key] || ''}
                          onChange={(e) =>
                            setNewBankItemInputs((prev) => ({
                              ...prev,
                              [bank.key]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddBankItem(bank.key);
                            }
                          }}
                          placeholder={bank.placeholder}
                          className={`${APP_INPUT_CLS} flex-1`}
                        />
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={saving || !(newBankItemInputs[bank.key] || '').trim()}
                          onClick={() => handleAddBankItem(bank.key)}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah</span>
                        </AppButton>
                      </div>

                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {items.map((itemText, idx) => {
                          const isEditingThis =
                            editingBankEntry?.bankKey === bank.key &&
                            editingBankEntry.index === idx;
                          return (
                            <div
                              key={`${bank.key}_${idx}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-xs"
                            >
                              {isEditingThis ? (
                                <>
                                  <input
                                    type="text"
                                    value={editingBankEntry.value}
                                    onChange={(e) =>
                                      setEditingBankEntry({
                                        ...editingBankEntry,
                                        value: e.target.value,
                                      })
                                    }
                                    className={`${APP_INPUT_CLS} flex-1 !min-h-[34px] !py-1`}
                                  />
                                  <button
                                    type="button"
                                    onClick={handleSaveEditedBankItem}
                                    className="p-1.5 text-emerald-500 hover:text-emerald-400 cursor-pointer"
                                    title="Simpan"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingBankEntry(null)}
                                    className="p-1.5 text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                                    title="Batal"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span className="text-[var(--app-text)] break-words flex-1 min-w-0">
                                    {itemText}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingBankEntry({
                                          bankKey: bank.key,
                                          index: idx,
                                          value: itemText,
                                        })
                                      }
                                      className="p-1.5 text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                                      title="Edit"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={items.length <= 1 || saving}
                                      onClick={() => handleDeleteBankItem(bank.key, idx)}
                                      className="p-1.5 text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer disabled:opacity-30"
                                      title="Hapus"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-tab 1C: Katalog Cedera & Mode Belajar Otomatis */}
          {editorTab === 'INJURIES' && (
            <div key="INJURIES" className="app-page-enter space-y-4">
              {/* Pengaturan Belajar Otomatis & Mode Pemakaian Katalog */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--app-text)]">
                      Belajar otomatis dari Catat Cedera
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                      Catatan manual Medical Center otomatis memperbarui atau menambah katalog. Catatan dari kejadian aplikasi diabaikan.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      const nextSettings: UnexpectedEventsSettings = {
                        ...settingsDraft,
                        autoLearnInjuriesFromMedical: !(
                          settingsDraft.autoLearnInjuriesFromMedical !== false
                        ),
                      };
                      setSettingsDraft(nextSettings);
                      void handleSaveSettings(nextSettings);
                    }}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                      settingsDraft.autoLearnInjuriesFromMedical !== false
                        ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                        : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                    }`}
                  >
                    {settingsDraft.autoLearnInjuriesFromMedical !== false ? 'Aktif' : 'Mati'}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Mode pemakaian katalog
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ALL_INJURY_CATALOG_MODES.map((modeKey) => {
                      const activeMode = settingsDraft.injuryCatalogMode || 'MIXED';
                      return (
                        <button
                          key={modeKey}
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            const nextSettings: UnexpectedEventsSettings = {
                              ...settingsDraft,
                              injuryCatalogMode: modeKey,
                            };
                            setSettingsDraft(nextSettings);
                            void handleSaveSettings(nextSettings);
                          }}
                          className={`min-h-[38px] py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            activeMode === modeKey
                              ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary)] text-[var(--app-text)]'
                              : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          {UNEXPECTED_INJURY_CATALOG_MODE_META[modeKey].label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    {
                      UNEXPECTED_INJURY_CATALOG_MODE_META[
                        settingsDraft.injuryCatalogMode || 'MIXED'
                      ].description
                    }
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5 md:col-span-2 lg:col-span-1">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Minimal pengamatan sebelum dipakai
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      value={settingsDraft.minObservationsBeforeUse ?? 1}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({
                          ...p,
                          minObservationsBeforeUse: Math.max(
                            1,
                            Math.min(100, Math.round(Number(e.target.value) || 1))
                          ),
                        }))
                      }
                      onBlur={() => void handleSaveSettings()}
                      className={`${APP_INPUT_CLS} !w-28 tabular-nums`}
                    />
                    <span className="text-[11px] text-[var(--app-text-muted)]">kali dicatat</span>
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Peluang terpilih = bobot dasar + jumlah teramati. Jika ≥ 3 pengamatan, durasi diundi dari riwayat ±10%.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[var(--app-text-secondary)] break-words">
                  Katalog cedera dipakai oleh kejadian templat maupun AI. Daftar awal ditandai{' '}
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                    perkiraan, sesuaikan dengan game
                  </span>
                  .
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {manualMedicalHistoryCount > 0 && (
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={handleSyncOldManualRecordsToCatalog}
                    >
                      Serap Catat Cedera ({manualMedicalHistoryCount})
                    </AppButton>
                  )}
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving || totalObservedSamplesCount === 0}
                    onClick={handleResetAllObserved}
                  >
                    Atur ulang teramati
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={handleResetInjuryCatalog}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Katalog</span>
                  </AppButton>
                  <TableDensityControl density={density} onChange={setDensity} />
                  <ColumnVisibilityControl
                    columns={INJURY_COLUMNS}
                    isVisible={injColVis.isVisible}
                    onToggle={injColVis.toggleColumn}
                    onReset={injColVis.resetColumns}
                    hiddenCount={injColVis.hiddenCount}
                  />
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={openAddInjuryItem}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Cedera</span>
                  </AppButton>
                </div>
              </div>

              {/* Merge Injury Modal */}
              <ResponsiveModal
                isOpen={mergingSourceItem !== null}
                onClose={() => setMergingSourceItem(null)}
                title={
                  mergingSourceItem
                    ? `Gabungkan "${mergingSourceItem.nameEn}"`
                    : 'Gabungkan Cedera'
                }
                icon={<GitMerge className="w-5 h-5 text-[var(--club-accent-text)]" />}
                maxWidthClass="md:max-w-lg"
                mobileVariant="bottom-sheet"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setMergingSourceItem(null)}
                      className="w-full sm:w-auto"
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      disabled={saving || !mergeTargetId}
                      onClick={handleConfirmMergeInjury}
                      className="w-full sm:w-auto"
                    >
                      Gabungkan Sekarang
                    </AppButton>
                  </div>
                }
              >
                {mergingSourceItem && (
                  <div className="space-y-3 text-xs">
                    <p className="text-[var(--app-text-secondary)] break-words leading-relaxed">
                      Data pengamatan ({mergingSourceItem.observedCount || 0}×) dan nama alias dari &ldquo;{mergingSourceItem.nameEn}&rdquo; akan dipindahkan ke entri tujuan, lalu entri sumber dihapus.
                    </p>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1.5">
                        Pilih entri tujuan
                      </label>
                      <select
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        {(settingsDraft.injuryCatalog || [])
                          .filter((c) => c.id !== mergingSourceItem.id)
                          .map((target) => (
                            <option key={target.id} value={target.id}>
                              {target.nameEn}
                              {target.nameId ? ` (${target.nameId})` : ''} · {target.observedCount || 0}× teramati
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                )}
              </ResponsiveModal>

              {/* Add/Edit Injury Modal */}
              <ResponsiveModal
                isOpen={injuryFormOpen}
                onClose={() => setInjuryFormOpen(false)}
                title={editingInjuryItem ? 'Ubah Cedera Katalog' : 'Tambah Cedera ke Katalog'}
                icon={<Stethoscope className="w-5 h-5 text-[var(--club-accent-text)]" />}
                maxWidthClass="md:max-w-2xl"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setInjuryFormOpen(false)}
                      className="w-full sm:w-auto"
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      disabled={saving}
                      onClick={handleSaveInjuryItem}
                      className="w-full sm:w-auto"
                    >
                      Simpan Cedera
                    </AppButton>
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Nama Cedera (Inggris)
                    </label>
                    <input
                      type="text"
                      value={injNameEn}
                      onChange={(e) => setInjNameEn(e.target.value)}
                      placeholder="Mis. Hamstring strain"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Padanan Indonesia
                    </label>
                    <input
                      type="text"
                      value={injNameId}
                      onChange={(e) => setInjNameId(e.target.value)}
                      placeholder="Mis. cedera hamstring"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Durasi Min (hari)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      value={injMinDays}
                      onChange={(e) => setInjMinDays(e.target.value)}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Durasi Maks (hari)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      value={injMaxDays}
                      onChange={(e) => setInjMaxDays(e.target.value)}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Bobot Dasar
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      step={0.5}
                      value={injBaseWeight}
                      onChange={(e) => setInjBaseWeight(e.target.value)}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Golongan Medical Center
                    </label>
                    <select
                      value={injTypeId}
                      onChange={(e) => setInjTypeId(e.target.value)}
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      {medicalInjuryTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.effectivenessPercent}% efektivitas)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Penyebab yang Cocok
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {ALL_INJURY_CAUSES.map((cause) => {
                        const checked = injCauses.includes(cause);
                        return (
                          <button
                            key={cause}
                            type="button"
                            onClick={() => handleToggleInjuryCause(cause)}
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                              checked
                                ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                                : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                            }`}
                          >
                            {UNEXPECTED_INJURY_CAUSE_LABELS[cause]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="sm:col-span-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[40px]">
                      <input
                        type="checkbox"
                        checked={injEstimated}
                        onChange={(e) => setInjEstimated(e.target.checked)}
                        className="w-4 h-4 accent-[var(--club-primary)]"
                      />
                      <span>Tandai &ldquo;perkiraan, sesuaikan dengan game&rdquo;</span>
                    </label>
                  </div>
                </div>
              </ResponsiveModal>

              <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] overflow-hidden">
                {/* Mobile Cards (<768px) */}
                <div className="md:hidden divide-y divide-[var(--app-border)]">
                  {(settingsDraft.injuryCatalog || []).map((item, idx) => {
                    const obsCount = item.observedCount || 0;
                    const obsDurs = item.observedDurations || [];
                    const obsMin = obsDurs.length > 0 ? Math.min(...obsDurs) : null;
                    const obsMax = obsDurs.length > 0 ? Math.max(...obsDurs) : null;
                    const isLearned = item.source === 'LEARNED';
                    const canModifyCatalog = (settingsDraft.injuryCatalog || []).length > 1;

                    return (
                      <StaggerItem key={item.id} index={idx} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="font-bold text-sm text-[var(--app-text)] truncate" title={item.nameEn}>
                              {item.nameEn}
                            </div>
                            <div className="text-xs text-[var(--app-text-secondary)]">
                              {item.nameId || 'Padanan belum diisi'} · {item.injuryTypeName}
                            </div>
                          </div>
                          <ResponsiveActionMenu
                            ariaLabel={`Aksi ${item.nameEn}`}
                            items={[
                              {
                                id: 'edit',
                                label: 'Ubah Cedera',
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => openEditInjuryItem(item),
                              },
                              {
                                id: 'merge',
                                label: 'Gabungkan dengan...',
                                icon: <GitMerge className="w-3.5 h-3.5" />,
                                disabled: saving || !canModifyCatalog,
                                onClick: () => openMergeInjuryPicker(item),
                              },
                              ...(obsCount > 0
                                ? [
                                    {
                                      id: 'reset-obs',
                                      label: 'Atur ulang teramati',
                                      icon: <RotateCcw className="w-3.5 h-3.5" />,
                                      disabled: saving,
                                      onClick: () => handleResetItemObserved(item.id),
                                    },
                                  ]
                                : []),
                              {
                                id: 'delete',
                                label: 'Hapus',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                tone: 'danger',
                                disabled: saving || !canModifyCatalog,
                                onClick: () => handleDeleteInjuryItem(item.id),
                              },
                            ]}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                          <span className="px-2 py-0.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] font-semibold text-[var(--app-text)]">
                            {item.minDays}–{item.maxDays} hari
                          </span>
                          <StatusBadge tone={isLearned ? 'info' : 'neutral'}>
                            {isLearned ? 'Dipelajari' : 'Awal'}
                          </StatusBadge>
                          <span className="text-[var(--club-accent-text)] font-semibold">
                            {obsCount > 0
                              ? `${obsCount}×${obsMin !== null && obsMax !== null ? ` (${obsMin}–${obsMax} hr)` : ''}`
                              : '0× teramati'}
                          </span>
                        </div>
                      </StaggerItem>
                    );
                  })}
                </div>

                {/* Desktop Table (>=768px) */}
                <ScrollableTableContainer className="hidden md:block">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--app-border)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)] bg-[var(--app-surface)]">
                        <th className="py-2.5 px-3">Nama</th>
                        {injColVis.isVisible('nameId') && <th className="py-2.5 px-3">Padanan Indonesia</th>}
                        {injColVis.isVisible('range') && <th className="py-2.5 px-3">Rentang</th>}
                        {injColVis.isVisible('observed') && <th className="py-2.5 px-3">Pengamatan</th>}
                        {injColVis.isVisible('source') && <th className="py-2.5 px-3">Sumber</th>}
                        <th className="py-2.5 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)]">
                      {(settingsDraft.injuryCatalog || []).map((item) => {
                        const obsCount = item.observedCount || 0;
                        const obsDurs = item.observedDurations || [];
                        const obsMin = obsDurs.length > 0 ? Math.min(...obsDurs) : null;
                        const obsMax = obsDurs.length > 0 ? Math.max(...obsDurs) : null;
                        const isLearned = item.source === 'LEARNED';
                        const totalWeight = getCatalogItemSelectionWeight(item);

                        return (
                          <tr key={item.id} className="hover:bg-[var(--app-surface)]/70">
                            <td className="py-2.5 px-3 align-top">
                              <div className="font-bold text-[var(--app-text)] break-words">{item.nameEn}</div>
                              <div className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                                {item.injuryTypeName}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {(item.causes || []).map((c) => (
                                  <span
                                    key={c}
                                    className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-secondary)] text-[10px]"
                                  >
                                    {UNEXPECTED_INJURY_CAUSE_LABELS[c] || c}
                                  </span>
                                ))}
                                {item.isEstimated && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px]">
                                    perkiraan, sesuaikan dengan game
                                  </span>
                                )}
                              </div>
                              {item.mergedAliases && item.mergedAliases.length > 0 && (
                                <div className="text-[10px] text-[var(--club-accent-text)] mt-1 break-words">
                                  Gabungan: {item.mergedAliases.join(', ')}
                                </div>
                              )}
                            </td>
                            {injColVis.isVisible('nameId') && (
                              <td className="py-2.5 px-3 align-top">
                                {item.nameId ? (
                                  <span className="text-[var(--app-text)] break-words">{item.nameId}</span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openEditInjuryItem(item)}
                                    className="text-[11px] text-[var(--app-text-muted)] hover:text-[var(--club-accent-text)] italic cursor-pointer"
                                  >
                                    Belum diisi (Ubah)
                                  </button>
                                )}
                              </td>
                            )}
                            {injColVis.isVisible('range') && (
                              <td className="py-2.5 px-3 align-top tabular-nums whitespace-nowrap">
                                <div className="font-semibold text-[var(--app-text)]">
                                  {item.minDays}–{item.maxDays} hari
                                </div>
                                <div className="text-[10px] text-[var(--app-text-muted)] mt-0.5">
                                  Bobot dasar: {item.baseWeight ?? 1} · Total: {totalWeight}
                                </div>
                              </td>
                            )}
                            {injColVis.isVisible('observed') && (
                              <td className="py-2.5 px-3 align-top tabular-nums whitespace-nowrap">
                                {obsCount > 0 ? (
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-[var(--club-accent-text)]">
                                      {obsCount}×
                                      {obsMin !== null && obsMax !== null
                                        ? ` · ${obsMin}–${obsMax} hr`
                                        : ''}
                                    </div>
                                    {obsCount >= 3 && obsDurs.length >= 3 && (
                                      <div className="text-[10px] text-[var(--app-text-secondary)]">
                                        Durasi dari riwayat (±10%)
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[var(--app-text-muted)] text-[11px]">0×</span>
                                )}
                              </td>
                            )}
                            {injColVis.isVisible('source') && (
                              <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${
                                    isLearned
                                      ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--app-text)]'
                                      : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                                  }`}
                                >
                                  {isLearned ? 'Dipelajari' : 'Awal'}
                                </span>
                              </td>
                            )}
                            <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditInjuryItem(item)}
                                  className="px-2 py-1 rounded-lg border border-[var(--app-border)] text-[var(--app-text)] hover:bg-[var(--app-surface)] text-[11px] font-semibold cursor-pointer"
                                >
                                  Ubah
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    saving || (settingsDraft.injuryCatalog || []).length <= 1
                                  }
                                  onClick={() => openMergeInjuryPicker(item)}
                                  className="px-2 py-1 rounded-lg border border-[var(--club-secondary-border)] text-[var(--app-text)] hover:bg-[var(--club-secondary-soft)] text-[11px] font-semibold cursor-pointer disabled:opacity-30"
                                >
                                  Gabungkan dengan...
                                </button>
                                {obsCount > 0 && (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleResetItemObserved(item.id)}
                                    title="Atur ulang data teramati"
                                    className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-500/15 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={
                                    saving || (settingsDraft.injuryCatalog || []).length <= 1
                                  }
                                  onClick={() => handleDeleteInjuryItem(item.id)}
                                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer disabled:opacity-30"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </ScrollableTableContainer>
              </div>
            </div>
          )}

          {/* Sub-tab 2: 11-Action Catalog */}
          {editorTab === 'ACTIONS' && (
            <div key="ACTIONS" className="app-page-enter space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  Semua aksi dapat dijalankan lewat Live Editor / menu game dan rentangnya dapat diedit.
                </p>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddAction}
                  className="self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Aksi</span>
                </AppButton>
              </div>

              <ResponsiveModal
                isOpen={actionFormOpen}
                onClose={() => setActionFormOpen(false)}
                title={editingAction ? 'Edit Aksi Katalog' : 'Tambah Aksi Katalog'}
                icon={<Wrench className="w-5 h-5 text-[var(--club-accent-text)]" />}
                maxWidthClass="md:max-w-xl"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setActionFormOpen(false)}
                      className="w-full sm:w-auto"
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      disabled={saving}
                      onClick={handleSaveActionItem}
                      className="w-full sm:w-auto"
                    >
                      Simpan Aksi
                    </AppButton>
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Nama Aksi
                    </label>
                    <input
                      type="text"
                      value={actName}
                      onChange={(e) => setActName(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Jenis Aksi Game
                    </label>
                    <select
                      value={actType}
                      onChange={(e) =>
                        setActType(e.target.value as UnexpectedActionType)
                      }
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      {ALL_ACTION_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {UNEXPECTED_ACTION_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Arah Perubahan
                    </label>
                    <select
                      value={actDir}
                      onChange={(e) =>
                        setActDir(e.target.value as UnexpectedActionDirection)
                      }
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      <option value="BOTH">Naik atau Turun (Acak)</option>
                      <option value="UP">Naik / Tambah</option>
                      <option value="DOWN">Turun / Kurangi</option>
                      <option value="NONE">Tidak berlaku</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Nilai Min
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={actMin}
                        onChange={(e) => setActMin(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Nilai Maks
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={actMax}
                        onChange={(e) => setActMax(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Sekunder Min (opsional)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={actSecMin}
                        onChange={(e) => setActSecMin(e.target.value)}
                        placeholder="Mis. jml laga"
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Sekunder Maks (opsional)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={actSecMax}
                        onChange={(e) => setActSecMax(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Tenggat Min (hari)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={actDeadMin}
                        onChange={(e) => setActDeadMin(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Tenggat Maks (hari)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={actDeadMax}
                        onChange={(e) => setActDeadMax(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Jalur Live Editor / Game
                    </label>
                    <input
                      type="text"
                      value={actHint}
                      onChange={(e) => setActHint(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Daftar Opsi (pisah dengan koma — untuk formasi, atribut, atau fasilitas)
                    </label>
                    <input
                      type="text"
                      value={actOptionsText}
                      onChange={(e) => setActOptionsText(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Deskripsi
                    </label>
                    <input
                      type="text"
                      value={actDesc}
                      onChange={(e) => setActDesc(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[40px]">
                      <input
                        type="checkbox"
                        checked={actEnabled}
                        onChange={(e) => setActEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[var(--club-primary)]"
                      />
                      <span>Aksi aktif</span>
                    </label>
                  </div>
                </div>
              </ResponsiveModal>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {settingsDraft.actionCatalog.map((act) => (
                  <div
                    key={act.id}
                    className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-start justify-between gap-2.5"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[var(--app-text)] break-words">{act.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            act.enabled
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                              : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                          }`}
                        >
                          {act.enabled ? 'Aktif' : 'Mati'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--app-text-muted)] break-words">{act.description}</p>
                      <p className="text-[10px] text-[var(--club-accent-text)] flex items-center gap-1 min-w-0">
                        <Wrench className="w-3 h-3 shrink-0" />
                        <span className="truncate" title={act.liveEditorHint}>{act.liveEditorHint}</span>
                      </p>
                      <div className="text-[10px] text-[var(--app-text-muted)] tabular-nums">
                        Rentang: {act.minValue.toLocaleString('id-ID')} –{' '}
                        {act.maxValue.toLocaleString('id-ID')}
                        {act.secondaryMinValue !== null && act.secondaryMaxValue !== null
                          ? ` | Sekunder: ${act.secondaryMinValue}–${act.secondaryMaxValue}`
                          : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditAction(act)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] cursor-pointer shrink-0"
                      title="Edit aksi"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sub-tab 3: 12-Template Bank */}
          {editorTab === 'TEMPLATES' && (
            <div key="TEMPLATES" className="app-page-enter space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  Bank templat cerita (mendukung variabel{' '}
                  <code className="text-[var(--club-accent-text)]">{'{pemain}'}</code>,{' '}
                  <code className="text-[var(--club-accent-text)]">{'{jumlah}'}</code>,{' '}
                  <code className="text-[var(--club-accent-text)]">{'{tenggat}'}</code>,{' '}
                  <code className="text-[var(--club-accent-text)]">{'{fasilitas}'}</code>,{' '}
                  <code className="text-[var(--club-accent-text)]">{'{klub_afiliasi}'}</code>).
                </p>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddTemplate}
                  className="self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Templat</span>
                </AppButton>
              </div>

              <ResponsiveModal
                isOpen={tplFormOpen}
                onClose={() => setTplFormOpen(false)}
                title={editingTpl ? 'Edit Templat Kejadian' : 'Tambah Templat Kejadian'}
                icon={<Sparkles className="w-5 h-5 text-[var(--club-accent-text)]" />}
                maxWidthClass="md:max-w-2xl"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setTplFormOpen(false)}
                      className="w-full sm:w-auto"
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      disabled={saving}
                      onClick={handleSaveTemplate}
                      className="w-full sm:w-auto"
                    >
                      Simpan Templat
                    </AppButton>
                  </div>
                }
              >
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Judul
                      </label>
                      <input
                        type="text"
                        value={tplTitle}
                        onChange={(e) => setTplTitle(e.target.value)}
                        className={APP_INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Kategori
                      </label>
                      <select
                        value={tplCategory}
                        onChange={(e) =>
                          setTplCategory(e.target.value as UnexpectedEventCategory)
                        }
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        {ALL_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {UNEXPECTED_CATEGORY_META[c].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Keparahan
                      </label>
                      <select
                        value={tplSeverity}
                        onChange={(e) =>
                          setTplSeverity(e.target.value as UnexpectedEventSeverity)
                        }
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        {ALL_SEVERITIES.map((s) => (
                          <option key={s} value={s}>
                            {UNEXPECTED_SEVERITY_META[s].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Tenggat Min (hari)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={tplDeadMin}
                        onChange={(e) => setTplDeadMin(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Tenggat Maks (hari)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={tplDeadMax}
                        onChange={(e) => setTplDeadMax(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Cerita Singkat (gunakan {'{pemain}'}, {'{jumlah}'}, {'{tenggat}'}, dll)
                      </label>
                      <textarea
                        rows={3}
                        value={tplStory}
                        onChange={(e) => setTplStory(e.target.value)}
                        className={APP_TEXTAREA_CLS}
                      />
                    </div>
                  </div>

                  {/* Tasks 1..3 */}
                  <div className="space-y-2 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--app-text)]">
                        Daftar Tugas dari Katalog (1–3 tugas)
                      </span>
                      {tplTasks.length < 3 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTplTasks((prev) => [
                              ...prev,
                              {
                                id: `uet_${Date.now()}_${prev.length}`,
                                actionId:
                                  settingsDraft.actionCatalog[0]?.id ||
                                  'uact_transfer_budget',
                                directionOverride: null,
                                minValueOverride: null,
                                maxValueOverride: null,
                                secondaryMinOverride: null,
                                secondaryMaxOverride: null,
                                labelOverride: '',
                              },
                            ])
                          }
                          className="text-[var(--club-accent-text)] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah Tugas
                        </button>
                      )}
                    </div>
                    {tplTasks.map((ts, idx) => (
                      <div
                        key={ts.id}
                        className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[var(--app-surface)] p-2 rounded-xl border border-[var(--app-border)]"
                      >
                        <select
                          value={ts.actionId}
                          onChange={(e) =>
                            setTplTasks((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, actionId: e.target.value } : p
                              )
                            )
                          }
                          className={`flex-1 min-w-[160px] ${APP_SELECT_CLS}`}
                        >
                          {settingsDraft.actionCatalog.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={ts.directionOverride || ''}
                          onChange={(e) =>
                            setTplTasks((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? {
                                      ...p,
                                      directionOverride: e.target.value
                                        ? (e.target.value as UnexpectedActionDirection)
                                        : null,
                                    }
                                  : p
                              )
                            )
                          }
                          className={APP_SELECT_CLS}
                        >
                          <option value="">Arah bawaan aksi</option>
                          <option value="UP">Naik / Tambah</option>
                          <option value="DOWN">Turun / Kurangi</option>
                        </select>
                        {tplTasks.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setTplTasks((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-2 text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer self-end sm:self-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Miss Consequence & Complete Effect */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                      <div className="font-bold text-rose-600 dark:text-rose-300">
                        Konsekuensi Jika Dilewatkan
                      </div>
                      <select
                        value={tplMissTarget}
                        onChange={(e) =>
                          setTplMissTarget(e.target.value as UnexpectedConsequenceTarget)
                        }
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        <option value="OWNER_TRUST">Meter Kepercayaan Owner</option>
                        <option value="AFFILIATE_RELATIONSHIP">
                          Meter Hubungan Klub Afiliasi
                        </option>
                        <option value="NONE">Tidak ada efek meter</option>
                      </select>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          inputMode="numeric"
                          value={tplMissMin}
                          onChange={(e) => setTplMissMin(e.target.value)}
                          className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                        />
                        <span className="text-[var(--app-text-muted)]">s.d.</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={tplMissMax}
                          onChange={(e) => setTplMissMax(e.target.value)}
                          className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                        />
                        <span className="text-[var(--app-text-muted)]">poin</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                      <div className="font-bold text-[var(--club-accent-text)]">
                        Efek Jika Diselesaikan (Opsional)
                      </div>
                      <select
                        value={tplCompTarget}
                        onChange={(e) =>
                          setTplCompTarget(e.target.value as UnexpectedConsequenceTarget)
                        }
                        className={`w-full ${APP_SELECT_CLS}`}
                      >
                        <option value="NONE">Tidak ada efek tambahan</option>
                        <option value="OWNER_TRUST">Meter Kepercayaan Owner</option>
                        <option value="AFFILIATE_RELATIONSHIP">
                          Meter Hubungan Klub Afiliasi
                        </option>
                      </select>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          inputMode="numeric"
                          value={tplCompMin}
                          onChange={(e) => setTplCompMin(e.target.value)}
                          className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                        />
                        <span className="text-[var(--app-text-muted)]">s.d.</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={tplCompMax}
                          onChange={(e) => setTplCompMax(e.target.value)}
                          className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                        />
                        <span className="text-[var(--app-text-muted)]">poin</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={tplEnabled}
                        onChange={(e) => setTplEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[var(--club-primary)]"
                      />
                      <span>Aktif</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={tplIsPressure}
                        onChange={(e) => setTplIsPressure(e.target.checked)}
                        className="w-4 h-4 accent-[var(--club-primary)]"
                      />
                      <span>Kejadian bertekanan</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={tplRequiresAffiliate}
                        onChange={(e) => setTplRequiresAffiliate(e.target.checked)}
                        className="w-4 h-4 accent-[var(--club-primary)]"
                      />
                      <span>Butuh klub afiliasi aktif</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={tplIsInjuryRelated}
                        onChange={(e) => setTplIsInjuryRelated(e.target.checked)}
                        className="w-4 h-4 accent-[var(--club-primary)]"
                      />
                      <span>Terkait cedera (dipengaruhi Medical Center)</span>
                    </label>
                  </div>
                </div>
              </ResponsiveModal>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {settingsDraft.templates.map((tpl) => {
                  const cMeta = UNEXPECTED_CATEGORY_META[tpl.category];
                  const sMeta = UNEXPECTED_SEVERITY_META[tpl.severity];
                  return (
                    <div
                      key={tpl.id}
                      className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${cMeta.badgeCls}`}
                          >
                            {cMeta.label}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sMeta.badgeCls}`}
                          >
                            {sMeta.label}
                          </span>
                          <span className="text-xs font-bold text-[var(--app-text)] break-words">{tpl.title}</span>
                          {!tpl.enabled && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[10px] text-[var(--app-text-muted)]">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--app-text-muted)] break-words">{tpl.storyTemplate}</p>
                        <div className="text-[10px] text-[var(--app-text-muted)] tabular-nums">
                          {tpl.tasks.length} tugas · Tenggat {tpl.minDeadlineDays}–
                          {tpl.maxDeadlineDays} hari
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="md:hidden">
                          <ResponsiveActionMenu
                            ariaLabel={`Aksi ${tpl.title}`}
                            items={[
                              {
                                id: 'edit',
                                label: 'Edit Templat',
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => openEditTemplate(tpl),
                              },
                              {
                                id: 'delete',
                                label: 'Hapus',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                tone: 'danger',
                                onClick: () => handleDeleteTemplate(tpl.id),
                              },
                            ]}
                          />
                        </div>
                        <div className="hidden md:flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditTemplate(tpl)}
                            className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTemplate(tpl.id)}
                            className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-tab 4: History & Draw Details */}
          {editorTab === 'HISTORY' && (
            <div key="HISTORY" className="app-page-enter rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] overflow-hidden">
              {sortedHistoryEvents.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
                  Belum ada riwayat Kejadian Tak Terduga.
                </div>
              ) : (
                <>
                  <div className="divide-y divide-[var(--app-border)] max-h-[30rem] overflow-y-auto">
                    {visibleHistoryEvents.map((ev, idx) => {
                      const cMeta = UNEXPECTED_CATEGORY_META[ev.category];
                      const sMeta = UNEXPECTED_SEVERITY_META[ev.severity];
                      const isExpanded = Boolean(expandedDrawIds[ev.id]);
                      return (
                        <StaggerItem key={ev.id} index={idx} className="p-3.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${cMeta.badgeCls}`}
                              >
                                {cMeta.label}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${sMeta.badgeCls}`}
                              >
                                {sMeta.label}
                              </span>
                              <StatusBadge
                                tone={ev.source === 'AI' ? 'violet' : 'neutral'}
                                icon={ev.source === 'AI' ? <Bot className="w-3 h-3" /> : undefined}
                              >
                                {ev.source === 'AI' ? 'Ditulis AI' : 'Templat'}
                              </StatusBadge>
                              {ev.isFollowUp && (
                                <StatusBadge tone="info" icon={<GitBranch className="w-3 h-3" />}>
                                  Lanjutan
                                </StatusBadge>
                              )}
                              <span className="text-xs font-bold text-[var(--app-text)] break-words">{ev.title}</span>
                            </div>
                            <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                              Terjadi pada{' '}
                              <strong className="text-[var(--app-text)]">
                                {formatGameDateLabel(ev.gameDate)}
                              </strong>{' '}
                              · Tenggat{' '}
                              <strong className="text-amber-600 dark:text-amber-300">
                                {formatGameDateLabel(ev.deadlineDate)}
                              </strong>
                            </span>
                          </div>
                          <p className="text-xs text-[var(--app-text-secondary)] break-words">{ev.story}</p>
                          {ev.injuryDetails && (
                            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-[var(--app-text)] flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                              <span className="font-bold text-rose-600 dark:text-rose-300 inline-flex items-center gap-1">
                                <Stethoscope className="w-3.5 h-3.5" />
                                {formatUnexpectedInjuryDisplay(ev.injuryDetails)}
                              </span>
                              <span>
                                Asli: <strong>{ev.injuryDetails.originalDurationDays} hr</strong> · Hemat:{' '}
                                <strong className="text-emerald-600 dark:text-emerald-400">{ev.injuryDetails.daysSaved} hr</strong> · Akhir:{' '}
                                <strong className="text-emerald-600 dark:text-emerald-300">{ev.injuryDetails.newDurationDays} hr</strong>
                              </span>
                              <span>
                                Kembali: <strong>{formatGameDateLabel(ev.injuryDetails.newReturnDate)}</strong>
                              </span>
                            </div>
                          )}
                          {ev.plausibilityReason && (
                            <p className="text-[11px] text-[var(--app-text-muted)] flex items-start gap-1.5 break-words">
                              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                <strong className="text-[var(--app-text-secondary)]">Mengapa masuk akal:</strong>{' '}
                                {ev.plausibilityReason}
                              </span>
                            </p>
                          )}

                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDrawIds((prev) => ({
                                  ...prev,
                                  [ev.id]: !prev[ev.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                            >
                              {isExpanded ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Sembunyikan detail undian</span>
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </>
                              ) : (
                                <>
                                  <Dices className="w-3.5 h-3.5" />
                                  <span>Lihat detail undian</span>
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </>
                              )}
                            </button>

                            {isExpanded && (
                              <div className="mt-2 p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] space-y-2">
                                <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                                  <span>
                                    Sumber:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {ev.source === 'AI'
                                        ? `Ditulis AI (${ev.drawDetails.aiModelUsed || 'Gemini'})`
                                        : 'Templat Lokal'}
                                    </strong>
                                  </span>
                                  {ev.drawDetails.sliceStartDate && (
                                    <span>
                                      Irisan 7 Hari:{' '}
                                      <strong className="text-[var(--app-text)]">
                                        #{ev.drawDetails.sliceIndex || 1} (
                                        {formatGameDateLabel(ev.drawDetails.sliceStartDate)} –{' '}
                                        {formatGameDateLabel(
                                          ev.drawDetails.sliceEndDate ||
                                            ev.drawDetails.sliceStartDate
                                        )}
                                        )
                                      </strong>
                                    </span>
                                  )}
                                  <span>
                                    Peluang dasar/bln:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {ev.drawDetails.baseChancePercent}%
                                    </strong>
                                  </span>
                                  <span>
                                    Peluang efektif:{' '}
                                    <strong className="text-[var(--club-accent-text)]">
                                      {ev.drawDetails.effectiveChancePercent}%
                                    </strong>
                                  </span>
                                  <span>
                                    Angka undian:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {ev.drawDetails.lotteryRoll}
                                    </strong>
                                  </span>
                                </div>
                                {ev.drawDetails.aiContextSummary && (
                                  <div className="text-[11px] text-violet-600 dark:text-violet-300 break-words">
                                    Konteks AI: {ev.drawDetails.aiContextSummary}
                                  </div>
                                )}
                                {ev.drawDetails.aiFallbackReason && (
                                  <div className="text-[11px] text-amber-600 dark:text-amber-300 break-words">
                                    Catatan fallback AI: {ev.drawDetails.aiFallbackReason}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </StaggerItem>
                      );
                    })}
                  </div>
                  <LoadMoreControls
                    totalCount={sortedHistoryEvents.length}
                    visibleCount={visibleHistoryCount}
                    step={20}
                    onLoadMore={setVisibleHistoryCount}
                    itemLabel="riwayat kejadian"
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Search, Filters & Column Toggle */}
      <div className={`${APP_CARD_CLS} p-3.5 space-y-3`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari tugas, pemain target, atau kejadian..."
              className={`${APP_INPUT_CLS} pl-9`}
            />
          </div>

          <ResponsiveFilterControls
            activeFilterCount={activeTaskFilterCount}
            onResetFilters={() => {
              setStatusFilter('PENDING');
              setCategoryFilter('ALL');
            }}
          >
            <div className="flex flex-col md:flex-row md:items-center gap-2 w-full md:w-auto">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'PENDING', label: `Tertunda (${pendingCount})` },
                    { id: 'COMPLETED', label: `Selesai (${completedCount})` },
                    { id: 'MISSED', label: `Terlewat (${missedCount})` },
                    { id: 'ALL', label: `Semua (${tasks.length})` },
                  ] as { id: TaskFilterStatus; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      statusFilter === s.id
                        ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                        : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                className={APP_SELECT_CLS}
                aria-label="Filter kategori kejadian"
              >
                <option value="ALL">Semua kategori</option>
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {UNEXPECTED_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
          </ResponsiveFilterControls>

          <div className="flex items-center gap-2 shrink-0">
            <TableDensityControl density={density} onChange={setDensity} />
            <ColumnVisibilityControl
              columns={TASK_COLUMNS}
              isVisible={taskColVis.isVisible}
              onToggle={taskColVis.toggleColumn}
              onReset={taskColVis.resetColumns}
              hiddenCount={taskColVis.hiddenCount}
            />
          </div>
        </div>
      </div>

      {/* Task Checklist: Empty / Mobile Cards (<768px) / Desktop Table (>=768px) */}
      {filteredTasks.length === 0 ? (
        <AppEmptyState
          icon={<ClipboardCheck className="w-6 h-6" />}
          title="Tidak ada tugas kejadian pada filter ini"
          description="Saat Tanggal game sekarang maju dan Kejadian Tak Terduga muncul, semua tugas konkretnya akan masuk ke daftar pelacak ini."
        />
      ) : (
        <div className={`${APP_CARD_CLS} overflow-hidden`}>
          {/* Mobile Cards (<768px) */}
          <div className="md:hidden divide-y divide-[var(--app-border)]">
            {visibleTasks.map((task, idx) => {
              const catMeta = UNEXPECTED_CATEGORY_META[task.category];
              const sevMeta = UNEXPECTED_SEVERITY_META[task.severity];
              const parentEv = eventById.get(task.eventId);
              const isDrawExpanded = Boolean(expandedDrawIds[`task_${task.id}`]);
              const daysLeft =
                currentGameDate && isValidIsoDate(task.deadlineDate)
                  ? diffDaysIso(currentGameDate, task.deadlineDate)
                  : null;
              const inj = task.injuryDetails || parentEv?.injuryDetails;

              return (
                <StaggerItem key={task.id} index={idx} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] font-semibold text-[var(--app-text-muted)] truncate" title={task.eventTitle}>
                        {task.eventTitle}
                      </div>
                      <p className="text-sm font-bold text-[var(--app-text)] leading-snug break-words">
                        {task.instructionText}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${catMeta.badgeCls}`}>
                          {catMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${sevMeta.badgeCls}`}>
                          {sevMeta.label}
                        </span>
                        <StatusBadge
                          tone={
                            task.status === 'PENDING'
                              ? 'warning'
                              : task.status === 'COMPLETED'
                              ? 'success'
                              : 'danger'
                          }
                        >
                          {task.status === 'PENDING'
                            ? 'Tertunda'
                            : task.status === 'COMPLETED'
                            ? 'Selesai'
                            : 'Terlewat'}
                        </StatusBadge>
                      </div>
                    </div>

                    <ResponsiveActionMenu
                      ariaLabel={`Aksi tugas ${task.eventTitle}`}
                      items={[
                        ...(task.status !== 'MISSED'
                          ? [
                              {
                                id: 'toggle',
                                label:
                                  task.status === 'COMPLETED'
                                    ? 'Kembalikan ke tertunda'
                                    : 'Tandai sudah diterapkan',
                                icon: <Check className="w-3.5 h-3.5" />,
                                tone: 'accent' as const,
                                disabled: saving,
                                onClick: () => handleToggleTaskApplied(task),
                              },
                            ]
                          : []),
                        {
                          id: 'copy',
                          label: copiedTaskId === task.id ? 'Tersalin!' : 'Salin tugas',
                          icon: <Copy className="w-3.5 h-3.5" />,
                          onClick: () => handleCopyTask(task),
                        },
                        ...(parentEv
                          ? [
                              {
                                id: 'draw',
                                label: isDrawExpanded
                                  ? 'Sembunyikan detail undian'
                                  : 'Lihat detail undian',
                                icon: <Dices className="w-3.5 h-3.5" />,
                                onClick: () =>
                                  setExpandedDrawIds((prev) => ({
                                    ...prev,
                                    [`task_${task.id}`]: !prev[`task_${task.id}`],
                                  })),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>

                  {parentEv?.story && (
                    <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed break-words">
                      {parentEv.story}
                    </p>
                  )}

                  {inj && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1 text-[11px] tabular-nums">
                      <div className="font-bold text-rose-700 dark:text-rose-200 inline-flex items-center gap-1.5">
                        <Stethoscope className="w-3.5 h-3.5 shrink-0" />
                        <span>{formatUnexpectedInjuryDisplay(inj)}</span>
                      </div>
                      <div className="text-[var(--app-text-secondary)]">
                        Asli {inj.originalDurationDays} hr · Hemat {inj.daysSaved} hr · Akhir{' '}
                        <strong className="text-[var(--club-accent-text)]">{inj.newDurationDays} hr</strong> (kembali{' '}
                        {formatGameDateLabel(inj.newReturnDate)})
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    <span>
                      Terjadi: <strong className="text-[var(--app-text)]">{formatGameDateLabel(task.createdGameDate)}</strong>
                    </span>
                    <span>
                      Tenggat: <strong className="text-[var(--app-text)]">{formatGameDateLabel(task.deadlineDate)}</strong>
                      {task.status === 'PENDING' && daysLeft !== null && (
                        <span className={daysLeft <= 5 ? ' text-amber-600 dark:text-amber-300 font-bold' : ''}>
                          {' '}({daysLeft >= 0 ? `sisa ${daysLeft} hr` : 'lewat'})
                        </span>
                      )}
                    </span>
                    {task.targetPlayerName && (
                      <span className="inline-flex items-center gap-1.5 text-[var(--club-accent-text)] font-semibold">
                        <PlayerAvatar name={task.targetPlayerName} size="xs" />
                        <span>{task.targetPlayerName}</span>
                      </span>
                    )}
                  </div>

                  {task.liveEditorHint && (
                    <div className="text-[11px] text-[var(--club-accent-text)] flex items-center gap-1.5 break-words">
                      <Wrench className="w-3.5 h-3.5 shrink-0" />
                      <span>{task.liveEditorHint}</span>
                    </div>
                  )}

                  {task.status === 'MISSED' && task.consequenceSummary && (
                    <div className="text-[11px] text-rose-600 dark:text-rose-300 break-words">
                      Konsekuensi: {task.consequenceSummary}
                    </div>
                  )}

                  {isDrawExpanded && parentEv && (
                    <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] space-y-1.5 tabular-nums">
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        <span>
                          Sumber:{' '}
                          <strong className="text-[var(--app-text)]">
                            {parentEv.source === 'AI'
                              ? `Ditulis AI (${parentEv.drawDetails.aiModelUsed || 'Gemini'})`
                              : 'Templat Lokal'}
                          </strong>
                        </span>
                        <span>
                          Efektif: <strong className="text-[var(--club-accent-text)]">{parentEv.drawDetails.effectiveChancePercent}%</strong>
                        </span>
                        <span>
                          Undian: <strong className="text-[var(--app-text)]">{parentEv.drawDetails.lotteryRoll}</strong>
                        </span>
                      </div>
                      {parentEv.plausibilityReason && (
                        <div className="break-words">
                          <strong className="text-[var(--app-text)]">Alasan:</strong> {parentEv.plausibilityReason}
                        </div>
                      )}
                    </div>
                  )}
                </StaggerItem>
              );
            })}
          </div>

          {/* Desktop Table (>=768px) */}
          <ScrollableTableContainer className="hidden md:block">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--app-border)] bg-[var(--app-surface-2)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                  <th className="py-3 px-4">Tugas &amp; Kejadian</th>
                  {taskColVis.isVisible('category') && <th className="py-3 px-3">Kategori</th>}
                  {taskColVis.isVisible('severity') && <th className="py-3 px-3">Keparahan</th>}
                  {taskColVis.isVisible('status') && <th className="py-3 px-3">Status</th>}
                  {taskColVis.isVisible('deadline') && <th className="py-3 px-3">Terjadi &amp; Tenggat</th>}
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-border)]">
                {visibleTasks.map((task) => {
                  const catMeta = UNEXPECTED_CATEGORY_META[task.category];
                  const sevMeta = UNEXPECTED_SEVERITY_META[task.severity];
                  const parentEv = eventById.get(task.eventId);
                  const isDrawExpanded = Boolean(expandedDrawIds[`task_${task.id}`]);
                  const daysLeft =
                    currentGameDate && isValidIsoDate(task.deadlineDate)
                      ? diffDaysIso(currentGameDate, task.deadlineDate)
                      : null;
                  const inj = task.injuryDetails || parentEv?.injuryDetails;

                  return (
                    <React.Fragment key={task.id}>
                      <tr className="hover:bg-[var(--app-surface-2)]/60 transition-colors">
                        <td className={`${firstColPad} align-top max-w-lg space-y-1.5`}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-[var(--app-text-muted)]">
                              {task.eventTitle}
                            </span>
                            {parentEv && (
                              <StatusBadge
                                tone={parentEv.source === 'AI' ? 'violet' : 'neutral'}
                                icon={parentEv.source === 'AI' ? <Bot className="w-3 h-3" /> : undefined}
                              >
                                {parentEv.source === 'AI' ? 'Ditulis AI' : 'Templat'}
                              </StatusBadge>
                            )}
                            {parentEv?.isFollowUp && (
                              <StatusBadge tone="info" icon={<GitBranch className="w-3 h-3" />}>
                                Lanjutan
                              </StatusBadge>
                            )}
                          </div>

                          <p className="text-sm font-bold text-[var(--app-text)] leading-snug break-words">
                            {task.instructionText}
                          </p>

                          {parentEv?.story && (
                            <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed break-words">
                              {parentEv.story}
                            </p>
                          )}

                          {inj && (
                            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-1 text-[11px] tabular-nums">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-rose-700 dark:text-rose-200 inline-flex items-center gap-1.5">
                                  <Stethoscope className="w-3.5 h-3.5" />
                                  {formatUnexpectedInjuryDisplay(inj)}
                                </span>
                                <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-200 font-semibold">
                                  {UNEXPECTED_INJURY_CAUSE_LABELS[inj.cause] || inj.cause} · {inj.injuryTypeName}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[var(--app-text-secondary)]">
                                <span>Asli: <strong className="text-[var(--app-text)]">{inj.originalDurationDays} hr</strong></span>
                                <span>Hemat: <strong className="text-emerald-600 dark:text-emerald-400">{inj.daysSaved} hr</strong></span>
                                <span>Akhir: <strong className="text-[var(--club-accent-text)]">{inj.newDurationDays} hr</strong></span>
                                <span>Kembali: <strong className="text-[var(--app-text)]">{formatGameDateLabel(inj.newReturnDate)}</strong></span>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            {task.targetPlayerName && (
                              <span className="inline-flex items-center gap-1.5 text-[var(--club-accent-text)] font-semibold">
                                <PlayerAvatar name={task.targetPlayerName} size="xs" />
                                <span>{task.targetPlayerName}</span>
                              </span>
                            )}
                            {task.liveEditorHint && (
                              <span className="inline-flex items-center gap-1 text-[var(--app-text-secondary)]">
                                <Wrench className="w-3.5 h-3.5 shrink-0" />
                                <span className="break-words">{task.liveEditorHint}</span>
                              </span>
                            )}
                          </div>

                          {task.status === 'MISSED' && task.consequenceSummary && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-300 flex items-center gap-1.5 break-words">
                              <History className="w-3.5 h-3.5 shrink-0" />
                              <span>Konsekuensi: {task.consequenceSummary}</span>
                            </div>
                          )}

                          {parentEv?.completeEffectText && task.status !== 'MISSED' && (
                            <div className="text-[11px] text-[var(--club-accent-text)] flex items-center gap-1.5 break-words">
                              <Sparkles className="w-3.5 h-3.5 shrink-0" />
                              <span>Jika selesai: {parentEv.completeEffectText}</span>
                            </div>
                          )}

                          {parentEv && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDrawIds((prev) => ({
                                  ...prev,
                                  [`task_${task.id}`]: !prev[`task_${task.id}`],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer pt-0.5"
                            >
                              {isDrawExpanded ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Sembunyikan detail undian</span>
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </>
                              ) : (
                                <>
                                  <Dices className="w-3.5 h-3.5" />
                                  <span>Lihat detail undian</span>
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </>
                              )}
                            </button>
                          )}
                        </td>

                        {taskColVis.isVisible('category') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${catMeta.badgeCls}`}>
                              {catMeta.label}
                            </span>
                          </td>
                        )}

                        {taskColVis.isVisible('severity') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${sevMeta.badgeCls}`}>
                              {sevMeta.label}
                            </span>
                          </td>
                        )}

                        {taskColVis.isVisible('status') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            <StatusBadge
                              tone={
                                task.status === 'PENDING'
                                  ? 'warning'
                                  : task.status === 'COMPLETED'
                                  ? 'success'
                                  : 'danger'
                              }
                            >
                              {task.status === 'PENDING'
                                ? 'Tertunda'
                                : task.status === 'COMPLETED'
                                ? 'Selesai'
                                : 'Terlewat'}
                            </StatusBadge>
                          </td>
                        )}

                        {taskColVis.isVisible('deadline') && (
                          <td className={`${rowPad} align-top whitespace-nowrap tabular-nums space-y-1`}>
                            <div className="flex items-center gap-1 text-[var(--app-text-muted)]">
                              <Calendar className="w-3.5 h-3.5 shrink-0" />
                              <span>{formatGameDateLabel(task.createdGameDate)}</span>
                            </div>
                            <div className="font-semibold text-[var(--app-text)]">
                              Tenggat: {formatGameDateLabel(task.deadlineDate)}
                            </div>
                            {task.status === 'PENDING' && daysLeft !== null && (
                              <div className={daysLeft <= 5 ? 'text-amber-600 dark:text-amber-300 font-bold' : 'text-[var(--app-text-muted)]'}>
                                {daysLeft >= 0 ? `Sisa ${daysLeft} hari` : 'Lewat tenggat'}
                              </div>
                            )}
                          </td>
                        )}

                        <td className={`${firstColPad} align-top text-right whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-1.5">
                            {task.status !== 'MISSED' && (
                              <AppButton
                                type="button"
                                variant={task.status === 'COMPLETED' ? 'primary' : 'outline'}
                                size="sm"
                                disabled={saving}
                                onClick={() => handleToggleTaskApplied(task)}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {task.status === 'COMPLETED' ? 'Selesai' : 'Terapkan'}
                                </span>
                              </AppButton>
                            )}
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleCopyTask(task)}
                            >
                              {copiedTaskId === task.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                                  <span>Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Salin</span>
                                </>
                              )}
                            </AppButton>
                          </div>
                        </td>
                      </tr>

                      {isDrawExpanded && parentEv && (
                        <tr className="bg-[var(--app-surface-2)]/50">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] space-y-2">
                              <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                                <span>
                                  Sumber:{' '}
                                  <strong className="text-[var(--app-text)]">
                                    {parentEv.source === 'AI'
                                      ? `Ditulis AI (${parentEv.drawDetails.aiModelUsed || 'Gemini'})`
                                      : 'Templat Lokal'}
                                  </strong>
                                </span>
                                {parentEv.drawDetails.sliceStartDate ? (
                                  <span>
                                    Irisan 7 Hari:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      #{parentEv.drawDetails.sliceIndex || 1} (
                                      {formatGameDateLabel(parentEv.drawDetails.sliceStartDate)} –{' '}
                                      {formatGameDateLabel(
                                        parentEv.drawDetails.sliceEndDate ||
                                          parentEv.drawDetails.sliceStartDate
                                      )}
                                      )
                                    </strong>
                                  </span>
                                ) : (
                                  <span>
                                    Bulan:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {parentEv.drawDetails.monthKey}
                                    </strong>
                                  </span>
                                )}
                                <span>
                                  Dasar/bln: <strong className="text-[var(--app-text)]">{parentEv.drawDetails.baseChancePercent}%</strong>
                                </span>
                                <span>
                                  Efektif: <strong className="text-[var(--club-accent-text)]">{parentEv.drawDetails.effectiveChancePercent}%</strong>
                                </span>
                                <span>
                                  Undian: <strong className="text-[var(--app-text)]">{parentEv.drawDetails.lotteryRoll}</strong>
                                </span>
                              </div>
                              {parentEv.plausibilityReason && (
                                <div className="break-words">
                                  <strong className="text-[var(--app-text)]">Mengapa masuk akal:</strong>{' '}
                                  {parentEv.plausibilityReason}
                                </div>
                              )}
                              {parentEv.drawDetails.aiContextSummary && (
                                <div className="text-violet-600 dark:text-violet-300 break-words">
                                  Konteks AI: {parentEv.drawDetails.aiContextSummary}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </ScrollableTableContainer>

          <LoadMoreControls
            totalCount={filteredTasks.length}
            visibleCount={visibleTaskCount}
            step={20}
            onLoadMore={setVisibleTaskCount}
            itemLabel="tugas kejadian"
          />
        </div>
      )}
    </div>
  );
};
