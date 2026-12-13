import React, { useState, useEffect, useMemo } from 'react';
import {
  CareerSave,
  Season,
  Player,
  TrainingCenterBranch,
  TrainingFacilityData,
  TrainingCenterData,
  TrainingCampAttributeItem,
  TrainingCampLevel,
  TrainingCampAssignment,
  TrainingCampUnlockRecord,
  TrainingCampSlotHistoryRecord,
  TrainingCampRecurringPeriod,
  TrainingCampTrainingType,
  DEFAULT_TRAINING_CAMP_ATTRIBUTES,
  DEFAULT_TRAINING_CAMP_LEVELS,
  DEFAULT_GYM_ATTRIBUTES,
  DEFAULT_GYM_LEVELS,
  TRAINING_CAMP_BIG_TEAM_LEVELS,
  EventInboxData,
  UnexpectedEventsData,
} from '../types';
import { getTrainingCenter, saveTrainingCenter } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  getEffectiveAgeReferenceDate,
  getTodayIsoDate,
  isValidIsoDate,
} from '../utils/age';
import {
  computeSlotProgress,
  ComputedSlotProgress,
  formatTrainingCurrency,
} from '../utils/trainingCenter';
import {
  addDaysToIsoDate,
  addMonthsClampedToIsoDate,
} from '../utils/medicalCenter';
import { runEventEngineForDateAdvance } from '../utils/eventEngine';
import { ConfirmModal } from './ConfirmModal';
import { DatePicker } from './DatePicker';
import {
  Dumbbell,
  Calendar,
  Settings,
  Plus,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Copy,
  Check,
  History,
  Coins,
  Users,
  X,
  Save,
  Loader2,
  Search,
  UserPlus,
  UserMinus,
  ListChecks,
  RotateCcw,
  Sparkles,
  BookOpen,
  ArrowUp,
  ArrowDown,
  Target,
  Zap,
  ArrowRightLeft,
  Info,
} from 'lucide-react';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
  AnimatedProgressBar,
  AppButton,
  AppAlert,
  AppEmptyState,
  WorkspaceSkeleton,
  ResponsiveModal,
  ColumnDef,
  useColumnVisibility,
  ColumnVisibilityControl,
  PlayerAvatar,
  ScrollableTableContainer,
  StaggerItem,
  StatusBadge,
  useTableDensity,
  TableDensityControl,
  PageHeroBand,
} from './ui/DesignSystem';

const LEVEL_HISTORY_COLUMNS: ColumnDef[] = [
  { id: 'level', label: 'Level', locked: true },
  { id: 'slots', label: 'Jumlah Slot' },
  { id: 'cost', label: 'Biaya Dibayar' },
  { id: 'date', label: 'Tanggal Game' },
  { id: 'season', label: 'Musim' },
];

const SLOT_HISTORY_COLUMNS: ColumnDef[] = [
  { id: 'slot', label: 'Slot' },
  { id: 'player', label: 'Pemain', locked: true },
  { id: 'type', label: 'Jenis' },
  { id: 'training', label: 'Latihan' },
  { id: 'speed', label: 'Kecepatan / Lama' },
  { id: 'period', label: 'Periode' },
  { id: 'result', label: 'Hasil' },
  { id: 'applied', label: 'Diterapkan' },
];

interface TrainingCenterViewProps {
  currentSave: CareerSave;
  saves?: CareerSave[];
  currentSeason: Season;
  seasons?: Season[];
  players: Player[];
  externalGameDate?: string;
  dateSyncVersion?: number;
  onGameDateSynced?: (newDate: string) => void;
  onEventInboxUpdated?: (
    unreadCount: number,
    generatedCount?: number,
    inboxData?: EventInboxData,
    unexpectedData?: UnexpectedEventsData
  ) => void;
}

const QUICK_POSITIONS = [
  'ST',
  'CF',
  'LW',
  'RW',
  'CAM',
  'CM',
  'CDM',
  'LM',
  'RM',
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'GK',
];

interface BranchMeta {
  branch: TrainingCenterBranch;
  label: string;
  shortLabel: string;
  catalogCategoryLabel: string;
  otherCatalogCategoryLabel: string;
  otherBranchLabel: string;
  allowPositionAndOther: boolean;
  allowGoalkeeperToggle: boolean;
  allowTeamPresets: boolean;
  defaultAttributes: TrainingCampAttributeItem[];
  defaultLevels: TrainingCampLevel[];
  idPrefix: string;
  // Subtle theme tokens keeping visual consistency
  tabActiveCls: string;
  badgeCls: string;
  levelUnlockedCardCls: string;
  levelBadgeUnlockedCls: string;
  levelStatusUnlockedCls: string;
  primaryBtnCls: string;
  emptySlotBtnCls: string;
  accentTextCls: string;
  accentIconCls: string;
  toggleActiveCls: string;
  toggleDotCls: string;
  focusBorderCls: string;
  selectActiveCls: string;
  progressBarCls: string;
}

const BRANCH_META: Record<TrainingCenterBranch, BranchMeta> = {
  CAMP: {
    branch: 'CAMP',
    label: 'Training Camp',
    shortLabel: 'Camp',
    catalogCategoryLabel: 'Teknis, Mental & Kiper',
    otherCatalogCategoryLabel: 'Atribut Fisik',
    otherBranchLabel: 'Gym',
    allowPositionAndOther: true,
    allowGoalkeeperToggle: true,
    allowTeamPresets: true,
    defaultAttributes: DEFAULT_TRAINING_CAMP_ATTRIBUTES,
    defaultLevels: DEFAULT_TRAINING_CAMP_LEVELS,
    idPrefix: 'tc',
    tabActiveCls: 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] shadow-sm',
    badgeCls:
      'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] border-[var(--club-primary-border)]',
    levelUnlockedCardCls:
      'bg-[var(--app-surface)] border-[var(--club-primary-border)] shadow-[var(--app-shadow)]',
    levelBadgeUnlockedCls:
      'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]',
    levelStatusUnlockedCls:
      'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    primaryBtnCls:
      'bg-[var(--club-primary)] hover:bg-[var(--club-primary-hover)] text-[var(--club-primary-fg)]',
    emptySlotBtnCls:
      'bg-[var(--club-primary-soft)] hover:bg-[var(--club-primary)]/20 border border-[var(--club-primary-border)] text-[var(--club-accent-text)]',
    accentTextCls: 'text-[var(--club-accent-text)]',
    accentIconCls: 'text-[var(--club-accent-text)]',
    toggleActiveCls:
      'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]',
    toggleDotCls: 'bg-[var(--club-primary)]',
    focusBorderCls: 'focus:border-[var(--club-primary)]',
    selectActiveCls:
      'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] font-semibold',
    progressBarCls: 'bg-[var(--club-primary)]',
  },
  GYM: {
    branch: 'GYM',
    label: 'Gym',
    shortLabel: 'Gym',
    catalogCategoryLabel: 'Atribut Fisik',
    otherCatalogCategoryLabel: 'Teknis, Mental & Kiper',
    otherBranchLabel: 'Training Camp',
    allowPositionAndOther: false,
    allowGoalkeeperToggle: false,
    allowTeamPresets: false,
    defaultAttributes: DEFAULT_GYM_ATTRIBUTES,
    defaultLevels: DEFAULT_GYM_LEVELS,
    idPrefix: 'gym',
    tabActiveCls: 'bg-[var(--club-secondary)] text-[var(--club-secondary-fg)] shadow-sm',
    badgeCls:
      'bg-[var(--club-secondary-soft)] text-[var(--app-text)] border-[var(--club-secondary-border)]',
    levelUnlockedCardCls:
      'bg-[var(--app-surface)] border-[var(--club-secondary-border)] shadow-[var(--app-shadow)]',
    levelBadgeUnlockedCls:
      'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--app-text)]',
    levelStatusUnlockedCls:
      'bg-sky-500/10 border-sky-500/35 text-sky-700 dark:text-sky-300',
    primaryBtnCls:
      'bg-[var(--club-secondary)] hover:bg-[var(--club-secondary-hover)] text-[var(--club-secondary-fg)]',
    emptySlotBtnCls:
      'bg-[var(--club-secondary-soft)] hover:bg-[var(--club-secondary)]/20 border border-[var(--club-secondary-border)] text-[var(--app-text)]',
    accentTextCls: 'text-sky-700 dark:text-sky-300',
    accentIconCls: 'text-sky-600 dark:text-sky-400',
    toggleActiveCls:
      'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--app-text)]',
    toggleDotCls: 'bg-[var(--club-secondary)]',
    focusBorderCls: 'focus:border-[var(--club-secondary)]',
    selectActiveCls:
      'bg-[var(--club-secondary-soft)] text-[var(--app-text)] font-semibold',
    progressBarCls: 'bg-[var(--club-secondary)]',
  },
};

function getFacilitySlice(
  data: TrainingCenterData,
  branch: TrainingCenterBranch
): TrainingFacilityData {
  if (branch === 'CAMP') {
    return {
      attributeCatalog: data.attributeCatalog,
      levels: data.levels,
      levelUnlockHistory: data.levelUnlockHistory,
      assignments: data.assignments,
      slotHistory: data.slotHistory,
    };
  }
  return (
    data.gym || {
      attributeCatalog: JSON.parse(JSON.stringify(DEFAULT_GYM_ATTRIBUTES)),
      levels: JSON.parse(JSON.stringify(DEFAULT_GYM_LEVELS)),
      levelUnlockHistory: [],
      assignments: [],
      slotHistory: [],
    }
  );
}

function withFacilitySlice(
  data: TrainingCenterData,
  branch: TrainingCenterBranch,
  nextSlice: Partial<TrainingFacilityData>
): TrainingCenterData {
  const current = getFacilitySlice(data, branch);
  const merged: TrainingFacilityData = {
    ...current,
    ...nextSlice,
  };
  if (branch === 'CAMP') {
    return {
      ...data,
      attributeCatalog: merged.attributeCatalog,
      levels: merged.levels,
      levelUnlockHistory: merged.levelUnlockHistory,
      assignments: merged.assignments,
      slotHistory: merged.slotHistory,
    };
  }
  return {
    ...data,
    gym: merged,
  };
}

function getTrainingTypeLabel(type?: TrainingCampTrainingType): string {
  if (type === 'POSITION') return 'Posisi';
  if (type === 'OTHER') return 'Lainnya';
  return 'Atribut';
}

function getCategoryLabel(category: string): string {
  if (category === 'FIRST_TEAM') return 'Skuad Utama';
  if (category === 'U21') return 'U21';
  if (category === 'ACADEMY') return 'Akademi';
  return category;
}

function formatPendingCopyLine(
  assignment: TrainingCampAssignment,
  progress: ComputedSlotProgress,
  levels: TrainingCampLevel[]
): string {
  const lvl = levels.find((l) => l.id === assignment.levelId);
  const lvlLabel = lvl ? lvl.name : `Level ${assignment.levelNumber}`;
  if (progress.trainingType === 'POSITION') {
    return `- ${assignment.playerName} (${assignment.playerPosition}): Selesai posisi ${assignment.attributeName} (${progress.monthsElapsed}/${progress.targetDurationMonths} bln) [${lvlLabel} Slot #${assignment.slotIndex}]`;
  }
  if (progress.trainingType === 'OTHER') {
    const noteSuffix = assignment.notes ? ` — ${assignment.notes}` : '';
    return `- ${assignment.playerName} (${assignment.playerPosition}): Selesai ${assignment.attributeName}${noteSuffix} (${progress.monthsElapsed}/${progress.targetDurationMonths} bln) [${lvlLabel} Slot #${assignment.slotIndex}]`;
  }
  return `- ${assignment.playerName} (${assignment.playerPosition}): ${assignment.attributeName} +${progress.pendingToApply} [${lvlLabel} Slot #${assignment.slotIndex}]`;
}

function buildSlotHistoryRecord(
  assignment: TrainingCampAssignment,
  levels: TrainingCampLevel[],
  currentGameDate: string,
  attributeCap: number | null,
  seasonYear: string,
  idPrefix: string
): TrainingCampSlotHistoryRecord {
  const progress = computeSlotProgress(assignment, currentGameDate, attributeCap);
  const lvl = levels.find((l) => l.id === assignment.levelId);

  let resultLabel = '';
  if (progress.trainingType === 'POSITION') {
    resultLabel = progress.isCompleted
      ? `Bisa bermain sebagai ${assignment.attributeName} (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`
      : `Belum selesai (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`;
  } else if (progress.trainingType === 'OTHER') {
    resultLabel = progress.isCompleted
      ? `Selesai (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`
      : `Belum selesai (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`;
  } else {
    resultLabel = `${assignment.initialValue} → ${progress.estimatedCurrentValue} (+${progress.effectiveTotalDue})`;
  }

  return {
    id: `${idPrefix}_hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    levelId: assignment.levelId,
    levelNumber: assignment.levelNumber,
    levelName: lvl?.name || `Level ${assignment.levelNumber}`,
    slotIndex: assignment.slotIndex,
    playerId: assignment.playerId,
    playerName: assignment.playerName,
    playerPosition: assignment.playerPosition,
    trainingType: progress.trainingType,
    attributeName: assignment.attributeName,
    monthsPerPoint: assignment.monthsPerPoint,
    durationMonths:
      progress.trainingType === 'ATTRIBUTE' ? null : progress.targetDurationMonths,
    initialValue: assignment.initialValue,
    finalValue: progress.estimatedCurrentValue,
    totalGainDue: progress.effectiveTotalDue,
    appliedPoints: assignment.appliedPoints,
    isApplied: Boolean(assignment.isApplied),
    resultLabel,
    notes: assignment.notes || '',
    monthsElapsed: progress.monthsElapsed,
    startDate: assignment.startDate,
    endDate: currentGameDate,
    seasonYear,
    removedAt: new Date().toISOString(),
  };
}

interface PendingAssignmentItem {
  branch: TrainingCenterBranch;
  assignment: TrainingCampAssignment;
  progress: ComputedSlotProgress;
  levelName: string;
}

interface PlayerConflictInfo {
  branch: TrainingCenterBranch;
  branchLabel: string;
  shortBranchLabel: string;
  assignment: TrainingCampAssignment;
  levelName: string;
}

interface ValidatedSlotFormPayload {
  trainingType: TrainingCampTrainingType;
  trainingName: string;
  monthsPerPoint: number;
  initialValue: number;
  durationMonths: number | null;
  notes: string;
  startDate: string;
  nextCatalog: TrainingCampAttributeItem[];
  catalogAddedName: string | null;
}

export const TrainingCenterView: React.FC<TrainingCenterViewProps> = ({
  currentSave,
  saves,
  currentSeason,
  seasons,
  players,
  externalGameDate,
  dateSyncVersion,
  onGameDateSynced,
  onEventInboxUpdated,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'TRAINING_CAMP' | 'GYM'>('TRAINING_CAMP');
  const activeBranch: TrainingCenterBranch =
    activeSubTab === 'GYM' ? 'GYM' : 'CAMP';
  const meta = BRANCH_META[activeBranch];

  const [data, setData] = useState<TrainingCenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedPending, setCopiedPending] = useState(false);
  const [copiedCombined, setCopiedCombined] = useState(false);

  // Settings drafts for text/number inputs (currency & attributeCap)
  const [currencyDraft, setCurrencyDraft] = useState('€');
  const [capDraft, setCapDraft] = useState('');

  // Modal: Level Edit / Add
  const [isLevelModalOpen, setIsLevelModalOpen] = useState(false);
  const [editingLevel, setEditingLevel] = useState<TrainingCampLevel | null>(null);
  const [levelNameInput, setLevelNameInput] = useState('');
  const [levelSlotCountInput, setLevelSlotCountInput] = useState('2');
  const [levelUnlockCostInput, setLevelUnlockCostInput] = useState('100000');
  const [levelRecurringCostInput, setLevelRecurringCostInput] = useState('');
  const [levelRecurringPeriodInput, setLevelRecurringPeriodInput] =
    useState<TrainingCampRecurringPeriod>('MONTHLY');
  const [levelModalError, setLevelModalError] = useState<string | null>(null);

  // Modal: Katalog Atribut
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [editingAttr, setEditingAttr] = useState<TrainingCampAttributeItem | null>(null);
  const [attrNameInput, setAttrNameInput] = useState('');
  const [attrMonthsInput, setAttrMonthsInput] = useState('2');
  const [attrIsGkInput, setAttrIsGkInput] = useState(false);
  const [attrFormError, setAttrFormError] = useState<string | null>(null);

  // Modal: Pasang / Edit Pemain di Slot
  const [assignTarget, setAssignTarget] = useState<{
    level: TrainingCampLevel;
    slotIndex: number;
  } | null>(null);
  const [editingAssignment, setEditingAssignment] =
    useState<TrainingCampAssignment | null>(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [slotTrainingType, setSlotTrainingType] =
    useState<TrainingCampTrainingType>('ATTRIBUTE');
  const [attrInputMode, setAttrInputMode] = useState<'CATALOG' | 'CUSTOM'>('CATALOG');
  const [slotAttrSearch, setSlotAttrSearch] = useState('');
  const [selectedCatalogAttrId, setSelectedCatalogAttrId] = useState('');
  const [customAttrName, setCustomAttrName] = useState('');
  const [slotMonthsPerPointInput, setSlotMonthsPerPointInput] = useState('2');
  const [saveCustomAttrToCatalog, setSaveCustomAttrToCatalog] = useState(false);
  const [initialAttrValueInput, setInitialAttrValueInput] = useState('65');
  const [positionInput, setPositionInput] = useState('CM');
  const [otherTrainingNameInput, setOtherTrainingNameInput] = useState('');
  const [durationMonthsInput, setDurationMonthsInput] = useState('6');
  const [otherNotesInput, setOtherNotesInput] = useState('');
  const [startDateInput, setStartDateInput] = useState('');
  const [assignModalError, setAssignModalError] = useState<string | null>(null);

  // Modal: Konfirmasi Umum
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type:
      | 'UNLOCK_LEVEL'
      | 'CANCEL_LAST_UNLOCK'
      | 'REMOVE_PLAYER'
      | 'MOVE_PLAYER'
      | 'DELETE_LEVEL'
      | 'PRESET_BIG'
      | 'PRESET_SMALL'
      | 'RESET_CATALOG';
    targetLevel?: TrainingCampLevel | null;
    targetAssignment?: TrainingCampAssignment | null;
    movePayload?: {
      sourceConflict: PlayerConflictInfo;
      player: Player;
      targetLevel: TrainingCampLevel;
      targetSlotIndex: number;
      validatedForm: ValidatedSlotFormPayload;
    } | null;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    type: 'UNLOCK_LEVEL',
    title: '',
    message: '',
    confirmLabel: 'Konfirmasi',
  });

  // Filter riwayat per slot
  const [historyLevelFilter, setHistoryLevelFilter] = useState<string>('ALL');

  const fallbackGameDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  // Muat data Training Center milik save
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const fetched = await getTrainingCenter(currentSave.id);
        if (!mounted) return;
        if (fetched) {
          setData(fetched);
          setCurrencyDraft(fetched.settings?.currency || '€');
          setCapDraft(
            fetched.settings?.attributeCap !== null &&
              fetched.settings?.attributeCap !== undefined
              ? String(fetched.settings.attributeCap)
              : ''
          );
        } else {
          const initialDate =
            externalGameDate && isValidIsoDate(externalGameDate)
              ? externalGameDate.trim()
              : fallbackGameDate;
          const initial: TrainingCenterData = {
            id: 'data',
            saveId: currentSave.id,
            userId: currentSave.userId,
            settings: {
              currentGameDate: initialDate,
              currency: '€',
              onePlayerPerSlot: true,
              attributeCap: null,
            },
            attributeCatalog: JSON.parse(
              JSON.stringify(DEFAULT_TRAINING_CAMP_ATTRIBUTES)
            ),
            levels: JSON.parse(JSON.stringify(DEFAULT_TRAINING_CAMP_LEVELS)),
            levelUnlockHistory: [],
            assignments: [],
            slotHistory: [],
            gym: {
              attributeCatalog: JSON.parse(JSON.stringify(DEFAULT_GYM_ATTRIBUTES)),
              levels: JSON.parse(JSON.stringify(DEFAULT_GYM_LEVELS)),
              levelUnlockHistory: [],
              assignments: [],
              slotHistory: [],
            },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const saved = await saveTrainingCenter(
            currentSave.id,
            currentSave.userId,
            initial,
            initialDate
          );
          if (!mounted) return;
          setData(saved);
          setCurrencyDraft(saved.settings.currency);
          setCapDraft(
            saved.settings.attributeCap !== null
              ? String(saved.settings.attributeCap)
              : ''
          );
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
  }, [currentSave.id, currentSave.userId, fallbackGameDate]);

  // Sinkronkan perubahan Tanggal game dari header atau view lain
  useEffect(() => {
    if (!externalGameDate || !isValidIsoDate(externalGameDate)) return;
    const clean = externalGameDate.trim();
    setData((prev) => {
      if (!prev) return prev;
      if ((prev.settings?.currentGameDate || '').trim() === clean) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          currentGameDate: clean,
        },
      };
    });
  }, [externalGameDate, dateSyncVersion]);

  const showTempSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => {
      setSuccessMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const persistData = async (
    next: TrainingCenterData,
    successText?: string
  ): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveTrainingCenter(
        currentSave.id,
        currentSave.userId,
        next,
        fallbackGameDate
      );
      setData(saved);
      if (successText) showTempSuccess(successText);
      return true;
    } catch (err) {
      setError(formatFirestoreError(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchSubTab = (tab: 'TRAINING_CAMP' | 'GYM') => {
    if (tab === activeSubTab) return;
    setActiveSubTab(tab);
    setHistoryLevelFilter('ALL');
    setCopiedPending(false);
    setIsLevelModalOpen(false);
    setIsCatalogModalOpen(false);
    setAssignTarget(null);
    setEditingAssignment(null);
  };

  // Slice aktif & slice cabang lain
  const campSlice = useMemo(
    () => (data ? getFacilitySlice(data, 'CAMP') : null),
    [data]
  );
  const gymSlice = useMemo(
    () => (data ? getFacilitySlice(data, 'GYM') : null),
    [data]
  );
  const facility = activeBranch === 'GYM' ? gymSlice : campSlice;
  const otherFacility = activeBranch === 'GYM' ? campSlice : gymSlice;

  // Map konflik pemain di seluruh Training Center (Camp + Gym)
  const playerSlotLocationMap = useMemo(() => {
    const map = new Map<string, PlayerConflictInfo>();
    if (!data || !campSlice || !gymSlice) return map;

    const registerBranch = (
      branch: TrainingCenterBranch,
      slice: TrainingFacilityData
    ) => {
      const bMeta = BRANCH_META[branch];
      for (const a of slice.assignments) {
        if (!map.has(a.playerId)) {
          const lvl = slice.levels.find((l) => l.id === a.levelId);
          map.set(a.playerId, {
            branch,
            branchLabel: bMeta.label,
            shortBranchLabel: bMeta.shortLabel,
            assignment: a,
            levelName: lvl?.name || `Level ${a.levelNumber}`,
          });
        }
      }
    };

    registerBranch('CAMP', campSlice);
    registerBranch('GYM', gymSlice);
    return map;
  }, [data, campSlice, gymSlice]);

  // Ringkasan gabungan lintas Camp + Gym ("Perlu diterapkan hari ini")
  const combinedPending = useMemo(() => {
    if (!data || !campSlice || !gymSlice) {
      return {
        camp: [] as PendingAssignmentItem[],
        gym: [] as PendingAssignmentItem[],
        all: [] as PendingAssignmentItem[],
        totalPoints: 0,
        totalCompletedNonAttr: 0,
      };
    }

    const collect = (
      branch: TrainingCenterBranch,
      slice: TrainingFacilityData
    ): PendingAssignmentItem[] =>
      slice.assignments
        .map((a) => {
          const progress = computeSlotProgress(
            a,
            data.settings.currentGameDate,
            data.settings.attributeCap
          );
          const lvl = slice.levels.find((l) => l.id === a.levelId);
          return {
            branch,
            assignment: a,
            progress,
            levelName: lvl?.name || `Level ${a.levelNumber}`,
          };
        })
        .filter((item) => item.progress.needsAction);

    const camp = collect('CAMP', campSlice);
    const gym = collect('GYM', gymSlice);
    const all = [...camp, ...gym];
    const totalPoints = all.reduce(
      (sum, item) => sum + item.progress.pendingToApply,
      0
    );
    const totalCompletedNonAttr = all.filter(
      (item) => item.progress.trainingType !== 'ATTRIBUTE'
    ).length;

    return { camp, gym, all, totalPoints, totalCompletedNonAttr };
  }, [data, campSlice, gymSlice]);

  // Derived values untuk cabang aktif
  const unlockedLevelIds = useMemo(() => {
    if (!facility) return new Set<string>();
    return new Set(facility.levelUnlockHistory.map((h) => h.levelId));
  }, [facility]);

  const lastUnlockedRecord = useMemo(() => {
    if (!facility || facility.levelUnlockHistory.length === 0) return null;
    return facility.levelUnlockHistory[facility.levelUnlockHistory.length - 1];
  }, [facility]);

  const totalSpent = useMemo(() => {
    if (!facility) return 0;
    return facility.levelUnlockHistory.reduce(
      (sum, rec) => sum + (Number(rec.costPaid) || 0),
      0
    );
  }, [facility]);

  const totalOpenSlots = useMemo(() => {
    if (!facility) return 0;
    return facility.levels
      .filter((lvl) => unlockedLevelIds.has(lvl.id))
      .reduce((sum, lvl) => sum + Math.max(1, lvl.slotCount), 0);
  }, [facility, unlockedLevelIds]);

  const pendingItems = useMemo(() => {
    return activeBranch === 'GYM' ? combinedPending.gym : combinedPending.camp;
  }, [activeBranch, combinedPending]);

  const totalPendingPoints = useMemo(() => {
    return pendingItems.reduce(
      (sum, item) => sum + item.progress.pendingToApply,
      0
    );
  }, [pendingItems]);

  const pendingNonAttributeCount = useMemo(() => {
    return pendingItems.filter(
      (item) => item.progress.trainingType !== 'ATTRIBUTE'
    ).length;
  }, [pendingItems]);

  // Cek apakah pembukaan level terakhir bisa dibatalkan (semua slot di level tersebut kosong)
  const canCancelLastUnlock = useMemo(() => {
    if (!facility || !lastUnlockedRecord) return false;
    const hasOccupied = facility.assignments.some(
      (a) => a.levelId === lastUnlockedRecord.levelId
    );
    return !hasOccupied;
  }, [facility, lastUnlockedRecord]);

  // Handlers Pengaturan Bersama
  const handleGameDateChange = async (newDate: string) => {
    if (!data || !newDate || saving) return;
    const prevDate = (data.settings.currentGameDate || '').trim();
    const cleanNewDate = newDate.trim();
    const ok = await persistData(
      {
        ...data,
        settings: {
          ...data.settings,
          currentGameDate: cleanNewDate,
        },
      },
      'Tanggal game diperbarui.'
    );
    if (!ok) return;
    onGameDateSynced?.(cleanNewDate);

    if (prevDate && cleanNewDate > prevDate) {
      try {
        const res = await runEventEngineForDateAdvance({
          saveId: currentSave.id,
          userId: currentSave.userId,
          currentSave,
          saves: saves || [currentSave],
          currentSeason,
          seasons: seasons || [currentSeason],
          players,
          previousGameDate: prevDate,
          newGameDate: cleanNewDate,
        });
        onEventInboxUpdated?.(
          res.unreadCount,
          res.generatedEvents.length,
          res.inboxData,
          res.unexpectedData
        );
        if (res.generatedEvents.length > 0) {
          showTempSuccess(
            `Tanggal game diperbarui. ${res.generatedEvents.length} kejadian baru masuk ke Kotak Masuk!`
          );
        }
      } catch (engineErr) {
        setError(formatFirestoreError(engineErr));
      }
    }
  };

  const handleAdvanceGameDateDays = (days: number) => {
    if (!data || saving) return;
    const baseIso = isValidIsoDate(data.settings.currentGameDate)
      ? data.settings.currentGameDate.trim()
      : getTodayIsoDate();
    handleGameDateChange(addDaysToIsoDate(baseIso, days));
  };

  const handleAdvanceGameDateOneMonth = () => {
    if (!data || saving) return;
    const baseIso = isValidIsoDate(data.settings.currentGameDate)
      ? data.settings.currentGameDate.trim()
      : getTodayIsoDate();
    handleGameDateChange(addMonthsClampedToIsoDate(baseIso, 1));
  };

  const handleSetGameDateToday = () => {
    handleGameDateChange(getTodayIsoDate());
  };

  const handleToggleOnePlayerPerSlot = () => {
    if (!data) return;
    const nextVal = !data.settings.onePlayerPerSlot;
    persistData(
      {
        ...data,
        settings: {
          ...data.settings,
          onePlayerPerSlot: nextVal,
        },
      },
      nextVal
        ? 'Aturan satu pemain per slot (Camp & Gym) diaktifkan.'
        : 'Aturan satu pemain per slot dimatikan.'
    );
  };

  const handleSaveCurrencyAndCap = () => {
    if (!data) return;
    const cleanCurrency = currencyDraft.trim() || '€';
    let parsedCap: number | null = null;
    if (capDraft.trim() !== '') {
      const n = Number(capDraft.trim());
      if (isNaN(n) || n < 1 || !Number.isInteger(n)) {
        setError(
          'Batas nilai atribut harus berupa bilangan bulat minimal 1 atau dikosongkan.'
        );
        return;
      }
      parsedCap = n;
    }

    setCurrencyDraft(cleanCurrency);
    persistData(
      {
        ...data,
        settings: {
          ...data.settings,
          currency: cleanCurrency,
          attributeCap: parsedCap,
        },
      },
      'Pengaturan Training Center disimpan.'
    );
  };

  // Handlers Level & Preset (Berlaku pada activeBranch)
  const openAddLevelModal = () => {
    setEditingLevel(null);
    const nextNum = (facility?.levels.length || 0) + 1;
    setLevelNameInput(`Level ${nextNum}`);
    setLevelSlotCountInput('2');
    setLevelUnlockCostInput('100000');
    setLevelRecurringCostInput('');
    setLevelRecurringPeriodInput('MONTHLY');
    setLevelModalError(null);
    setIsLevelModalOpen(true);
  };

  const openEditLevelModal = (lvl: TrainingCampLevel) => {
    setEditingLevel(lvl);
    setLevelNameInput(lvl.name);
    setLevelSlotCountInput(String(lvl.slotCount));
    setLevelUnlockCostInput(String(lvl.unlockCost));
    setLevelRecurringCostInput(
      lvl.recurringCost !== null && lvl.recurringCost !== undefined
        ? String(lvl.recurringCost)
        : ''
    );
    setLevelRecurringPeriodInput(lvl.recurringPeriod || 'MONTHLY');
    setLevelModalError(null);
    setIsLevelModalOpen(true);
  };

  const handleSaveLevel = () => {
    if (!data || !facility) return;
    const cleanName = levelNameInput.trim();
    if (!cleanName) {
      setLevelModalError('Nama level wajib diisi.');
      return;
    }

    const slotCount = Number(levelSlotCountInput);
    if (!Number.isInteger(slotCount) || slotCount < 1) {
      setLevelModalError('Jumlah slot harus bilangan bulat minimal 1.');
      return;
    }

    const unlockCost = Number(levelUnlockCostInput);
    if (isNaN(unlockCost) || unlockCost < 0) {
      setLevelModalError('Biaya buka harus angka 0 atau lebih.');
      return;
    }

    let recurringCost: number | null = null;
    if (levelRecurringCostInput.trim() !== '') {
      const rc = Number(levelRecurringCostInput.trim());
      if (isNaN(rc) || rc < 0) {
        setLevelModalError('Biaya berkala harus angka valid atau dikosongkan.');
        return;
      }
      recurringCost = rc;
    }

    if (editingLevel) {
      const maxOccupiedSlot = facility.assignments
        .filter((a) => a.levelId === editingLevel.id)
        .reduce((max, a) => Math.max(max, a.slotIndex), 0);
      if (slotCount < maxOccupiedSlot) {
        setLevelModalError(
          `Slot #${maxOccupiedSlot} sedang terisi pemain. Cabut pemain di slot tersebut sebelum mengurangi jumlah slot menjadi ${slotCount}.`
        );
        return;
      }

      const nextLevels = facility.levels.map((l, idx) =>
        l.id === editingLevel.id
          ? {
              ...l,
              levelNumber: idx + 1,
              name: cleanName,
              slotCount,
              unlockCost,
              recurringCost,
              recurringPeriod:
                recurringCost !== null ? levelRecurringPeriodInput : null,
            }
          : l
      );
      setIsLevelModalOpen(false);
      persistData(
        withFacilitySlice(data, activeBranch, { levels: nextLevels }),
        `Level "${cleanName}" diperbarui.`
      );
    } else {
      const newLevel: TrainingCampLevel = {
        id: `${meta.idPrefix}_level_${Date.now()}_${Math.random()
          .toString(36)
          .substring(2, 6)}`,
        levelNumber: facility.levels.length + 1,
        name: cleanName,
        slotCount,
        unlockCost,
        recurringCost,
        recurringPeriod: recurringCost !== null ? levelRecurringPeriodInput : null,
      };
      setIsLevelModalOpen(false);
      persistData(
        withFacilitySlice(data, activeBranch, {
          levels: [...facility.levels, newLevel],
        }),
        `Level "${cleanName}" ditambahkan.`
      );
    }
  };

  const levelModalPriceWarning = useMemo(() => {
    if (!facility || !isLevelModalOpen) return false;
    const cost = Number(levelUnlockCostInput);
    if (levelUnlockCostInput.trim() === '' || isNaN(cost)) return false;

    if (editingLevel) {
      const idx = facility.levels.findIndex((l) => l.id === editingLevel.id);
      const prev = idx > 0 ? facility.levels[idx - 1] : null;
      const next =
        idx >= 0 && idx < facility.levels.length - 1
          ? facility.levels[idx + 1]
          : null;
      if (prev && cost <= prev.unlockCost) return true;
      if (next && next.unlockCost <= cost) return true;
      return false;
    }

    const prev =
      facility.levels.length > 0
        ? facility.levels[facility.levels.length - 1]
        : null;
    return Boolean(prev && cost <= prev.unlockCost);
  }, [facility, isLevelModalOpen, editingLevel, levelUnlockCostInput]);

  const handleMoveLevel = (levelIndex: number, direction: 'UP' | 'DOWN') => {
    if (!data || !facility) return;
    const targetIndex = direction === 'UP' ? levelIndex - 1 : levelIndex + 1;
    if (targetIndex < 0 || targetIndex >= facility.levels.length) return;

    const currentLvl = facility.levels[levelIndex];
    const targetLvl = facility.levels[targetIndex];
    if (unlockedLevelIds.has(currentLvl.id) !== unlockedLevelIds.has(targetLvl.id)) {
      setError(
        'Level yang sudah terbuka dan yang masih terkunci tidak dapat ditukar urutannya.'
      );
      return;
    }

    const reordered = [...facility.levels];
    reordered[levelIndex] = targetLvl;
    reordered[targetIndex] = currentLvl;

    const numberedLevels = reordered.map((l, idx) => ({
      ...l,
      levelNumber: idx + 1,
    }));
    const levelNumberMap = new Map(numberedLevels.map((l) => [l.id, l.levelNumber]));

    const nextAssignments = facility.assignments.map((a) => ({
      ...a,
      levelNumber: levelNumberMap.get(a.levelId) ?? a.levelNumber,
    }));
    const nextUnlockHistory = facility.levelUnlockHistory.map((rec) => ({
      ...rec,
      levelNumber: levelNumberMap.get(rec.levelId) ?? rec.levelNumber,
    }));

    persistData(
      withFacilitySlice(data, activeBranch, {
        levels: numberedLevels,
        assignments: nextAssignments,
        levelUnlockHistory: nextUnlockHistory,
      }),
      `Urutan "${currentLvl.name}" dipindahkan.`
    );
  };

  const requestDeleteLevel = (lvl: TrainingCampLevel) => {
    if (!facility) return;
    if (unlockedLevelIds.has(lvl.id)) {
      setError(
        `Level "${lvl.name}" sudah dibuka. Batalkan pembukaan level terlebih dahulu jika ingin menghapusnya.`
      );
      return;
    }
    setConfirmState({
      isOpen: true,
      type: 'DELETE_LEVEL',
      targetLevel: lvl,
      title: `Hapus Level ${meta.label}`,
      message: `Hapus "${lvl.name}" (${lvl.slotCount} slot)?`,
      confirmLabel: 'Hapus Level',
      isDestructive: true,
    });
  };

  const requestApplyPreset = (presetType: 'PRESET_BIG' | 'PRESET_SMALL') => {
    if (!facility) return;
    if (facility.assignments.length > 0) {
      setError(
        'Masih ada pemain yang terpasang di slot aktif. Cabut semua pemain terlebih dahulu sebelum mengganti preset level.'
      );
      return;
    }
    const label =
      presetType === 'PRESET_BIG' ? 'Tim besar (4 slot)' : 'Tim kecil (10 slot)';
    setConfirmState({
      isOpen: true,
      type: presetType,
      title: `Terapkan Preset ${label}`,
      message:
        facility.levelUnlockHistory.length > 0
          ? `Daftar level akan diganti ke preset "${label}" dan seluruh level dimulai dalam keadaan terkunci (riwayat pembukaan level direset). Lanjutkan?`
          : `Daftar level akan diatur ke preset "${label}". Anda tetap bisa mengeditnya sesudah ini.`,
      confirmLabel: 'Terapkan Preset',
      isDestructive: facility.levelUnlockHistory.length > 0,
    });
  };

  const requestUnlockLevel = (lvl: TrainingCampLevel) => {
    if (!data) return;
    const currency = data.settings.currency || '€';
    setConfirmState({
      isOpen: true,
      type: 'UNLOCK_LEVEL',
      targetLevel: lvl,
      title: `Buka ${lvl.name} (${meta.label})`,
      message: `Buka ${lvl.name} (${lvl.slotCount} slot) dengan biaya ${formatTrainingCurrency(
        lvl.unlockCost,
        currency
      )} pada tanggal game ${data.settings.currentGameDate} (Musim ${currentSeason.seasonYear})?`,
      confirmLabel: 'Buka Level',
      isDestructive: false,
    });
  };

  const requestCancelLastUnlock = () => {
    if (!data || !lastUnlockedRecord) return;
    if (!canCancelLastUnlock) {
      setError(
        `Semua slot pada ${lastUnlockedRecord.levelName} harus kosong sebelum pembukaan level ini bisa dibatalkan.`
      );
      return;
    }
    setConfirmState({
      isOpen: true,
      type: 'CANCEL_LAST_UNLOCK',
      title: 'Batalkan Pembukaan Level Terakhir',
      message: `Batalkan pembukaan "${lastUnlockedRecord.levelName}" dan hapus catatan pengeluaran sebesar ${formatTrainingCurrency(
        lastUnlockedRecord.costPaid,
        data.settings.currency
      )} dari riwayat ${meta.label}?`,
      confirmLabel: 'Batalkan Pembukaan',
      isDestructive: true,
    });
  };

  // Handlers Katalog Atribut (Berlaku pada activeBranch)
  const resetAttrForm = () => {
    setEditingAttr(null);
    setAttrNameInput('');
    setAttrMonthsInput('2');
    setAttrIsGkInput(false);
    setAttrFormError(null);
  };

  const startEditAttr = (attr: TrainingCampAttributeItem) => {
    setEditingAttr(attr);
    setAttrNameInput(attr.name);
    setAttrMonthsInput(String(attr.monthsPerPoint));
    setAttrIsGkInput(meta.allowGoalkeeperToggle ? Boolean(attr.isGoalkeeper) : false);
    setAttrFormError(null);
  };

  const handleSaveCatalogAttribute = () => {
    if (!data || !facility) return;
    const cleanName = attrNameInput.trim();
    if (!cleanName) {
      setAttrFormError('Nama atribut wajib diisi.');
      return;
    }

    const months = Number(attrMonthsInput);
    if (!Number.isInteger(months) || months < 1) {
      setAttrFormError('Kecepatan N bulan harus bilangan bulat minimal 1.');
      return;
    }

    const duplicate = facility.attributeCatalog.find(
      (a) =>
        a.name.toLowerCase() === cleanName.toLowerCase() &&
        (!editingAttr || a.id !== editingAttr.id)
    );
    if (duplicate) {
      setAttrFormError(`Atribut "${cleanName}" sudah ada di katalog ${meta.label}.`);
      return;
    }

    const isGk = meta.allowGoalkeeperToggle ? attrIsGkInput : false;

    if (editingAttr) {
      const nextCatalog = facility.attributeCatalog.map((a) =>
        a.id === editingAttr.id
          ? { ...a, name: cleanName, monthsPerPoint: months, isGoalkeeper: isGk }
          : a
      );
      resetAttrForm();
      persistData(
        withFacilitySlice(data, activeBranch, { attributeCatalog: nextCatalog }),
        `Atribut "${cleanName}" diperbarui.`
      );
    } else {
      const newAttr: TrainingCampAttributeItem = {
        id: `${meta.idPrefix}_attr_${Date.now()}_${Math.random()
          .toString(36)
          .substring(2, 6)}`,
        name: cleanName,
        monthsPerPoint: months,
        isGoalkeeper: isGk,
      };
      resetAttrForm();
      persistData(
        withFacilitySlice(data, activeBranch, {
          attributeCatalog: [...facility.attributeCatalog, newAttr],
        }),
        `Atribut "${cleanName}" ditambahkan ke katalog ${meta.label}.`
      );
    }
  };

  const handleDeleteCatalogAttribute = (attrId: string) => {
    if (!data || !facility) return;
    const nextCatalog = facility.attributeCatalog.filter((a) => a.id !== attrId);
    if (editingAttr?.id === attrId) resetAttrForm();
    persistData(
      withFacilitySlice(data, activeBranch, { attributeCatalog: nextCatalog }),
      'Atribut dihapus dari katalog.'
    );
  };

  // Handlers Slot (Pasang, Edit, Terapkan, Pindahkan, Cabut)
  const openAssignModal = (level: TrainingCampLevel, slotIndex: number) => {
    if (!data || !facility) return;
    const firstAttr = facility.attributeCatalog[0];
    setAssignTarget({ level, slotIndex });
    setEditingAssignment(null);
    setPlayerSearch('');
    setSelectedPlayerId('');
    setSlotTrainingType('ATTRIBUTE');
    setAttrInputMode(facility.attributeCatalog.length > 0 ? 'CATALOG' : 'CUSTOM');
    setSlotAttrSearch('');
    setSelectedCatalogAttrId(firstAttr?.id || '');
    setCustomAttrName('');
    setSlotMonthsPerPointInput(String(firstAttr?.monthsPerPoint || 2));
    setSaveCustomAttrToCatalog(false);
    setInitialAttrValueInput('65');
    setPositionInput('CM');
    setOtherTrainingNameInput('');
    setDurationMonthsInput('6');
    setOtherNotesInput('');
    setStartDateInput(data.settings.currentGameDate);
    setAssignModalError(null);
  };

  const openEditSlotModal = (
    level: TrainingCampLevel,
    assignment: TrainingCampAssignment
  ) => {
    if (!data || !facility) return;
    const rawType: TrainingCampTrainingType =
      meta.allowPositionAndOther &&
      (assignment.trainingType === 'POSITION' || assignment.trainingType === 'OTHER')
        ? assignment.trainingType
        : 'ATTRIBUTE';

    setAssignTarget({ level, slotIndex: assignment.slotIndex });
    setEditingAssignment(assignment);
    setPlayerSearch('');
    setSelectedPlayerId(assignment.playerId);
    setSlotTrainingType(rawType);
    setSlotAttrSearch('');
    setSaveCustomAttrToCatalog(false);

    if (rawType === 'ATTRIBUTE') {
      const matchedCatalog = facility.attributeCatalog.find(
        (a) => a.name.toLowerCase() === assignment.attributeName.trim().toLowerCase()
      );
      if (matchedCatalog) {
        setAttrInputMode('CATALOG');
        setSelectedCatalogAttrId(matchedCatalog.id);
        setCustomAttrName('');
      } else {
        setAttrInputMode('CUSTOM');
        setSelectedCatalogAttrId(facility.attributeCatalog[0]?.id || '');
        setCustomAttrName(assignment.attributeName);
      }
      setSlotMonthsPerPointInput(String(Math.max(1, assignment.monthsPerPoint || 1)));
      setInitialAttrValueInput(String(assignment.initialValue ?? 0));
      setPositionInput('CM');
      setOtherTrainingNameInput('');
      setDurationMonthsInput('6');
      setOtherNotesInput('');
    } else if (rawType === 'POSITION') {
      setAttrInputMode(facility.attributeCatalog.length > 0 ? 'CATALOG' : 'CUSTOM');
      setSelectedCatalogAttrId(facility.attributeCatalog[0]?.id || '');
      setCustomAttrName('');
      setSlotMonthsPerPointInput(
        String(facility.attributeCatalog[0]?.monthsPerPoint || 2)
      );
      setInitialAttrValueInput('65');
      setPositionInput(assignment.attributeName || 'CM');
      setOtherTrainingNameInput('');
      setDurationMonthsInput(String(Math.max(1, assignment.durationMonths || 6)));
      setOtherNotesInput(assignment.notes || '');
    } else {
      setAttrInputMode(facility.attributeCatalog.length > 0 ? 'CATALOG' : 'CUSTOM');
      setSelectedCatalogAttrId(facility.attributeCatalog[0]?.id || '');
      setCustomAttrName('');
      setSlotMonthsPerPointInput(
        String(facility.attributeCatalog[0]?.monthsPerPoint || 2)
      );
      setInitialAttrValueInput('65');
      setPositionInput('CM');
      setOtherTrainingNameInput(assignment.attributeName || '');
      setDurationMonthsInput(String(Math.max(1, assignment.durationMonths || 6)));
      setOtherNotesInput(assignment.notes || '');
    }

    setStartDateInput(assignment.startDate || data.settings.currentGameDate);
    setAssignModalError(null);
  };

  const activePlayerConflict = useMemo<PlayerConflictInfo | null>(() => {
    if (!data || editingAssignment || !selectedPlayerId || !data.settings.onePlayerPerSlot) {
      return null;
    }
    return playerSlotLocationMap.get(selectedPlayerId) || null;
  }, [data, editingAssignment, selectedPlayerId, playerSlotLocationMap]);

  const filteredSlotCatalog = useMemo(() => {
    if (!facility) return [];
    const q = slotAttrSearch.trim().toLowerCase();
    if (!q) return facility.attributeCatalog;
    return facility.attributeCatalog.filter((a) => a.name.toLowerCase().includes(q));
  }, [facility, slotAttrSearch]);

  // Petunjuk non-blocking jika mengetik atribut sendiri yang ada di katalog cabang lain
  const otherBranchCatalogMatch = useMemo(() => {
    if (!otherFacility || slotTrainingType !== 'ATTRIBUTE' || attrInputMode !== 'CUSTOM') {
      return null;
    }
    const clean = customAttrName.trim().toLowerCase();
    if (!clean) return null;
    return (
      otherFacility.attributeCatalog.find((a) => a.name.toLowerCase() === clean) ||
      null
    );
  }, [otherFacility, slotTrainingType, attrInputMode, customAttrName]);

  const editPreviewProgress = useMemo(() => {
    if (!data || !editingAssignment) return null;
    const effectiveType: TrainingCampTrainingType = meta.allowPositionAndOther
      ? slotTrainingType
      : 'ATTRIBUTE';

    if (effectiveType === 'ATTRIBUTE') {
      const n = Number(slotMonthsPerPointInput);
      const initVal = Number(initialAttrValueInput);
      return computeSlotProgress(
        {
          trainingType: 'ATTRIBUTE',
          startDate: startDateInput || editingAssignment.startDate,
          monthsPerPoint: Number.isInteger(n) && n >= 1 ? n : 1,
          initialValue: Number.isInteger(initVal) && initVal >= 0 ? initVal : 0,
          appliedPoints: editingAssignment.appliedPoints,
          durationMonths: null,
          isApplied: Boolean(editingAssignment.isApplied),
        },
        data.settings.currentGameDate,
        data.settings.attributeCap
      );
    }
    const dur = Number(durationMonthsInput);
    return computeSlotProgress(
      {
        trainingType: effectiveType,
        startDate: startDateInput || editingAssignment.startDate,
        monthsPerPoint: 1,
        initialValue: 0,
        appliedPoints: editingAssignment.appliedPoints,
        durationMonths: Number.isInteger(dur) && dur >= 1 ? dur : 6,
        isApplied: Boolean(editingAssignment.isApplied),
      },
      data.settings.currentGameDate,
      data.settings.attributeCap
    );
  }, [
    data,
    editingAssignment,
    meta.allowPositionAndOther,
    slotTrainingType,
    slotMonthsPerPointInput,
    initialAttrValueInput,
    durationMonthsInput,
    startDateInput,
  ]);

  const validateSlotForm = (): ValidatedSlotFormPayload | null => {
    if (!facility) return null;
    if (!startDateInput) {
      setAssignModalError('Tanggal mulai wajib diisi.');
      return null;
    }

    const effectiveType: TrainingCampTrainingType = meta.allowPositionAndOther
      ? slotTrainingType
      : 'ATTRIBUTE';

    let trainingName = '';
    let monthsPerPoint = 1;
    let initialVal = 0;
    let durationMonths: number | null = null;
    let notes = '';
    let nextCatalog = facility.attributeCatalog;
    let catalogAddedName: string | null = null;

    if (effectiveType === 'ATTRIBUTE') {
      const n = Number(slotMonthsPerPointInput);
      if (!Number.isInteger(n) || n < 1) {
        setAssignModalError('Kecepatan N bulan harus bilangan bulat minimal 1.');
        return null;
      }
      monthsPerPoint = n;

      if (attrInputMode === 'CATALOG') {
        const cat = facility.attributeCatalog.find(
          (a) => a.id === selectedCatalogAttrId
        );
        if (!cat) {
          setAssignModalError('Pilih atribut dari katalog.');
          return null;
        }
        trainingName = cat.name;
      } else {
        trainingName = customAttrName.trim();
        if (!trainingName) {
          setAssignModalError('Masukkan nama atribut.');
          return null;
        }
        if (saveCustomAttrToCatalog) {
          const exists = facility.attributeCatalog.some(
            (a) => a.name.toLowerCase() === trainingName.toLowerCase()
          );
          if (!exists) {
            const newAttr: TrainingCampAttributeItem = {
              id: `${meta.idPrefix}_attr_${Date.now()}_${Math.random()
                .toString(36)
                .substring(2, 6)}`,
              name: trainingName,
              monthsPerPoint,
              isGoalkeeper: false,
            };
            nextCatalog = [...facility.attributeCatalog, newAttr];
            catalogAddedName = trainingName;
          }
        }
      }

      const parsedInit = Number(initialAttrValueInput);
      if (!Number.isInteger(parsedInit) || parsedInit < 0) {
        setAssignModalError(
          'Nilai atribut sekarang harus berupa bilangan bulat 0 atau lebih.'
        );
        return null;
      }
      initialVal = parsedInit;
    } else if (effectiveType === 'POSITION') {
      trainingName = positionInput.trim().toUpperCase();
      if (!trainingName) {
        setAssignModalError('Pilih atau ketik posisi target.');
        return null;
      }
      const dur = Number(durationMonthsInput);
      if (!Number.isInteger(dur) || dur < 1) {
        setAssignModalError('Lama latihan (bulan) harus bilangan bulat minimal 1.');
        return null;
      }
      durationMonths = dur;
    } else {
      trainingName = otherTrainingNameInput.trim();
      if (!trainingName) {
        setAssignModalError('Masukkan nama latihan.');
        return null;
      }
      const dur = Number(durationMonthsInput);
      if (!Number.isInteger(dur) || dur < 1) {
        setAssignModalError('Lama latihan (bulan) harus bilangan bulat minimal 1.');
        return null;
      }
      durationMonths = dur;
      notes = otherNotesInput.trim();
    }

    return {
      trainingType: effectiveType,
      trainingName,
      monthsPerPoint,
      initialValue: initialVal,
      durationMonths,
      notes,
      startDate: startDateInput,
      nextCatalog,
      catalogAddedName,
    };
  };

  const handleConfirmAssignPlayer = () => {
    if (!data || !facility || !assignTarget) return;

    const existingPlayer = editingAssignment
      ? players.find((p) => p.id === editingAssignment.playerId)
      : players.find((p) => p.id === selectedPlayerId);

    if (!editingAssignment && !existingPlayer) {
      setAssignModalError('Pilih pemain terlebih dahulu.');
      return;
    }

    if (
      !editingAssignment &&
      existingPlayer &&
      data.settings.onePlayerPerSlot &&
      activePlayerConflict
    ) {
      setAssignModalError(
        `Pemain sudah ada di ${activePlayerConflict.branchLabel}, ${activePlayerConflict.levelName}, Slot ${activePlayerConflict.assignment.slotIndex}. Gunakan tombol "Pindahkan ke sini" atau matikan aturan "Satu pemain hanya boleh di satu slot".`
      );
      return;
    }

    const validated = validateSlotForm();
    if (!validated) return;

    const targetName = `${assignTarget.level.name} Slot #${assignTarget.slotIndex}`;

    if (editingAssignment) {
      const updatedAssignment: TrainingCampAssignment = {
        ...editingAssignment,
        trainingType: validated.trainingType,
        attributeName: validated.trainingName,
        monthsPerPoint: validated.monthsPerPoint,
        initialValue: validated.initialValue,
        durationMonths: validated.durationMonths,
        notes: validated.notes,
        startDate: validated.startDate,
      };
      const nextAssignments = facility.assignments.map((a) =>
        a.id === editingAssignment.id ? updatedAssignment : a
      );
      setAssignTarget(null);
      setEditingAssignment(null);
      persistData(
        withFacilitySlice(data, activeBranch, {
          attributeCatalog: validated.nextCatalog,
          assignments: nextAssignments,
        }),
        validated.catalogAddedName
          ? `Slot ${targetName} diperbarui & "${validated.catalogAddedName}" disimpan ke katalog.`
          : `Latihan di ${targetName} berhasil diperbarui.`
      );
      return;
    }

    if (!existingPlayer) return;

    const newAssignment: TrainingCampAssignment = {
      id: `${meta.idPrefix}_assign_${Date.now()}_${Math.random()
        .toString(36)
        .substring(2, 6)}`,
      levelId: assignTarget.level.id,
      levelNumber: assignTarget.level.levelNumber,
      slotIndex: assignTarget.slotIndex,
      playerId: existingPlayer.id,
      playerName: existingPlayer.name,
      playerPosition: existingPlayer.position,
      trainingType: validated.trainingType,
      attributeName: validated.trainingName,
      monthsPerPoint: validated.monthsPerPoint,
      initialValue: validated.initialValue,
      durationMonths: validated.durationMonths,
      isApplied: false,
      notes: validated.notes,
      startDate: validated.startDate,
      appliedPoints: 0,
      assignedAt: new Date().toISOString(),
    };

    setAssignTarget(null);
    setEditingAssignment(null);
    persistData(
      withFacilitySlice(data, activeBranch, {
        attributeCatalog: validated.nextCatalog,
        assignments: [...facility.assignments, newAssignment],
      }),
      validated.catalogAddedName
        ? `${existingPlayer.name} dipasang ke ${targetName} & "${validated.catalogAddedName}" disimpan ke katalog.`
        : `${existingPlayer.name} dipasang ke ${targetName}.`
    );
  };

  const requestMovePlayerHere = () => {
    if (!data || !assignTarget || !activePlayerConflict) return;
    const player = players.find((p) => p.id === selectedPlayerId);
    if (!player) {
      setAssignModalError('Pilih pemain terlebih dahulu.');
      return;
    }
    const validated = validateSlotForm();
    if (!validated) return;

    const oldLoc = `${activePlayerConflict.branchLabel}, ${activePlayerConflict.levelName}, Slot ${activePlayerConflict.assignment.slotIndex}`;
    const newLoc = `${meta.label}, ${assignTarget.level.name}, Slot ${assignTarget.slotIndex}`;

    setConfirmState({
      isOpen: true,
      type: 'MOVE_PLAYER',
      movePayload: {
        sourceConflict: activePlayerConflict,
        player,
        targetLevel: assignTarget.level,
        targetSlotIndex: assignTarget.slotIndex,
        validatedForm: validated,
      },
      title: `Pindahkan ${player.name}`,
      message: `Cabut ${player.name} dari ${oldLoc} dan pindahkan ke ${newLoc}? Tambahan/progres yang sudah jatuh tempo di slot lama akan tetap tercatat ke riwayat.`,
      confirmLabel: 'Pindahkan ke sini',
      isDestructive: false,
    });
  };

  const handleMarkApplied = (
    branch: TrainingCenterBranch,
    assignmentId: string,
    effectiveTotalDue: number
  ) => {
    if (!data) return;
    const slice = getFacilitySlice(data, branch);
    const nextAssignments = slice.assignments.map((a) =>
      a.id === assignmentId ? { ...a, appliedPoints: effectiveTotalDue } : a
    );
    persistData(
      withFacilitySlice(data, branch, { assignments: nextAssignments }),
      'Peningkatan atribut ditandai sudah diterapkan di game.'
    );
  };

  const handleToggleCompletionApplied = (
    branch: TrainingCenterBranch,
    assignmentId: string,
    nextVal: boolean
  ) => {
    if (!data) return;
    const slice = getFacilitySlice(data, branch);
    const nextAssignments = slice.assignments.map((a) =>
      a.id === assignmentId ? { ...a, isApplied: nextVal } : a
    );
    persistData(
      withFacilitySlice(data, branch, { assignments: nextAssignments }),
      nextVal
        ? 'Latihan ditandai sudah diterapkan di game.'
        : 'Status diterapkan di game dibatalkan.'
    );
  };

  const requestRemovePlayer = (assignment: TrainingCampAssignment) => {
    if (!data) return;
    const progress = computeSlotProgress(
      assignment,
      data.settings.currentGameDate,
      data.settings.attributeCap
    );

    let detailSummary = '';
    let pendingNote = '';

    if (progress.trainingType === 'ATTRIBUTE') {
      detailSummary = `${progress.monthsElapsed} bulan, total +${progress.effectiveTotalDue} ${assignment.attributeName}, nilai akhir ${progress.estimatedCurrentValue}`;
      pendingNote =
        progress.pendingToApply > 0
          ? ` Masih ada +${progress.pendingToApply} pada ${assignment.attributeName} yang belum ditandai diterapkan di game.`
          : '';
    } else if (progress.trainingType === 'POSITION') {
      const statusTxt = progress.isCompleted
        ? `selesai — bisa bermain sebagai ${assignment.attributeName}`
        : `progres ${progress.monthsElapsed}/${progress.targetDurationMonths} bulan`;
      detailSummary = `Posisi ${assignment.attributeName}, ${statusTxt}`;
      pendingNote = progress.needsAction
        ? ` Latihan posisi ${assignment.attributeName} sudah selesai tetapi belum ditandai diterapkan di game.`
        : '';
    } else {
      const statusTxt = progress.isCompleted
        ? 'selesai'
        : `progres ${progress.monthsElapsed}/${progress.targetDurationMonths} bulan`;
      detailSummary = `${assignment.attributeName}, ${statusTxt}`;
      pendingNote = progress.needsAction
        ? ` Latihan "${assignment.attributeName}" sudah selesai tetapi belum ditandai diterapkan di game.`
        : '';
    }

    setConfirmState({
      isOpen: true,
      type: 'REMOVE_PLAYER',
      targetAssignment: assignment,
      title: `Cabut ${assignment.playerName}`,
      message: `Cabut ${assignment.playerName} dari slot ini? Riwayat latihan (${detailSummary}) akan tetap tersimpan di Riwayat Per Slot.${pendingNote}`,
      confirmLabel: 'Cabut Pemain',
      isDestructive: true,
    });
  };

  const handleCopyPendingList = async () => {
    if (!data || !facility || pendingItems.length === 0) return;
    const lines = pendingItems.map(({ assignment, progress }) =>
      formatPendingCopyLine(assignment, progress, facility.levels)
    );
    const text = `${meta.label} — Perlu Diterapkan (${data.settings.currentGameDate}):\n${lines.join(
      '\n'
    )}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPending(true);
      setTimeout(() => setCopiedPending(false), 2500);
    } catch {
      setError('Gagal menyalin ke clipboard browser.');
    }
  };

  const handleCopyCombinedList = async () => {
    if (!data || !campSlice || !gymSlice || combinedPending.all.length === 0) return;
    const sections: string[] = [];

    if (combinedPending.camp.length > 0) {
      const campLines = combinedPending.camp.map(({ assignment, progress }) =>
        formatPendingCopyLine(assignment, progress, campSlice.levels)
      );
      sections.push(`Camp:\n${campLines.join('\n')}`);
    }

    if (combinedPending.gym.length > 0) {
      const gymLines = combinedPending.gym.map(({ assignment, progress }) =>
        formatPendingCopyLine(assignment, progress, gymSlice.levels)
      );
      sections.push(`Gym:\n${gymLines.join('\n')}`);
    }

    const text = `Training Center — Perlu Diterapkan Hari Ini (${data.settings.currentGameDate}):\n\n${sections.join(
      '\n\n'
    )}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCombined(true);
      setTimeout(() => setCopiedCombined(false), 2500);
    } catch {
      setError('Gagal menyalin ke clipboard browser.');
    }
  };

  // Eksekutor ConfirmModal
  const handleConfirmAction = () => {
    if (!data || !facility) return;

    if (confirmState.type === 'UNLOCK_LEVEL' && confirmState.targetLevel) {
      const lvl = confirmState.targetLevel;
      const newRec: TrainingCampUnlockRecord = {
        id: `${meta.idPrefix}_unlock_${Date.now()}_${Math.random()
          .toString(36)
          .substring(2, 6)}`,
        levelId: lvl.id,
        levelNumber: lvl.levelNumber,
        levelName: lvl.name,
        slotCount: lvl.slotCount,
        costPaid: lvl.unlockCost,
        gameDate: data.settings.currentGameDate,
        seasonYear: currentSeason.seasonYear,
        unlockedAt: new Date().toISOString(),
      };
      persistData(
        withFacilitySlice(data, activeBranch, {
          levelUnlockHistory: [...facility.levelUnlockHistory, newRec],
        }),
        `${lvl.name} (${meta.label}) berhasil dibuka.`
      );
      return;
    }

    if (confirmState.type === 'CANCEL_LAST_UNLOCK' && lastUnlockedRecord) {
      const nextHistory = facility.levelUnlockHistory.slice(0, -1);
      persistData(
        withFacilitySlice(data, activeBranch, {
          levelUnlockHistory: nextHistory,
        }),
        `Pembukaan ${lastUnlockedRecord.levelName} dibatalkan.`
      );
      return;
    }

    if (confirmState.type === 'REMOVE_PLAYER' && confirmState.targetAssignment) {
      const a = confirmState.targetAssignment;
      const historyRec = buildSlotHistoryRecord(
        a,
        facility.levels,
        data.settings.currentGameDate,
        data.settings.attributeCap,
        currentSeason.seasonYear,
        meta.idPrefix
      );
      const nextAssignments = facility.assignments.filter((item) => item.id !== a.id);
      persistData(
        withFacilitySlice(data, activeBranch, {
          assignments: nextAssignments,
          slotHistory: [historyRec, ...facility.slotHistory],
        }),
        `${a.playerName} dicabut dan dicatat ke riwayat ${meta.label}.`
      );
      return;
    }

    if (confirmState.type === 'MOVE_PLAYER' && confirmState.movePayload) {
      const {
        sourceConflict,
        player,
        targetLevel,
        targetSlotIndex,
        validatedForm,
      } = confirmState.movePayload;

      const sourceBranch = sourceConflict.branch;
      const sourceMeta = BRANCH_META[sourceBranch];
      const sourceSlice = getFacilitySlice(data, sourceBranch);

      const historyRec = buildSlotHistoryRecord(
        sourceConflict.assignment,
        sourceSlice.levels,
        data.settings.currentGameDate,
        data.settings.attributeCap,
        currentSeason.seasonYear,
        sourceMeta.idPrefix
      );

      const newAssignment: TrainingCampAssignment = {
        id: `${meta.idPrefix}_assign_${Date.now()}_${Math.random()
          .toString(36)
          .substring(2, 6)}`,
        levelId: targetLevel.id,
        levelNumber: targetLevel.levelNumber,
        slotIndex: targetSlotIndex,
        playerId: player.id,
        playerName: player.name,
        playerPosition: player.position,
        trainingType: validatedForm.trainingType,
        attributeName: validatedForm.trainingName,
        monthsPerPoint: validatedForm.monthsPerPoint,
        initialValue: validatedForm.initialValue,
        durationMonths: validatedForm.durationMonths,
        isApplied: false,
        notes: validatedForm.notes,
        startDate: validatedForm.startDate,
        appliedPoints: 0,
        assignedAt: new Date().toISOString(),
      };

      let updatedData = data;
      if (sourceBranch === activeBranch) {
        const remainingAssignments = sourceSlice.assignments.filter(
          (item) => item.id !== sourceConflict.assignment.id
        );
        updatedData = withFacilitySlice(updatedData, activeBranch, {
          attributeCatalog: validatedForm.nextCatalog,
          assignments: [...remainingAssignments, newAssignment],
          slotHistory: [historyRec, ...sourceSlice.slotHistory],
        });
      } else {
        updatedData = withFacilitySlice(updatedData, sourceBranch, {
          assignments: sourceSlice.assignments.filter(
            (item) => item.id !== sourceConflict.assignment.id
          ),
          slotHistory: [historyRec, ...sourceSlice.slotHistory],
        });
        const targetSlice = getFacilitySlice(updatedData, activeBranch);
        updatedData = withFacilitySlice(updatedData, activeBranch, {
          attributeCatalog: validatedForm.nextCatalog,
          assignments: [...targetSlice.assignments, newAssignment],
        });
      }

      setAssignTarget(null);
      setEditingAssignment(null);
      persistData(
        updatedData,
        `${player.name} dipindahkan ke ${meta.label}, ${targetLevel.name} Slot #${targetSlotIndex}.`
      );
      return;
    }

    if (confirmState.type === 'DELETE_LEVEL' && confirmState.targetLevel) {
      const targetId = confirmState.targetLevel.id;
      const nextLevels = facility.levels
        .filter((l) => l.id !== targetId)
        .map((l, idx) => ({ ...l, levelNumber: idx + 1 }));
      const levelNumberMap = new Map(nextLevels.map((l) => [l.id, l.levelNumber]));
      const nextAssignments = facility.assignments.map((a) => ({
        ...a,
        levelNumber: levelNumberMap.get(a.levelId) ?? a.levelNumber,
      }));
      const nextUnlockHistory = facility.levelUnlockHistory.map((rec) => ({
        ...rec,
        levelNumber: levelNumberMap.get(rec.levelId) ?? rec.levelNumber,
      }));
      persistData(
        withFacilitySlice(data, activeBranch, {
          levels: nextLevels,
          assignments: nextAssignments,
          levelUnlockHistory: nextUnlockHistory,
        }),
        'Level berhasil dihapus.'
      );
      return;
    }

    if (confirmState.type === 'PRESET_BIG' || confirmState.type === 'PRESET_SMALL') {
      const presetLevels: TrainingCampLevel[] = JSON.parse(
        JSON.stringify(
          confirmState.type === 'PRESET_BIG'
            ? TRAINING_CAMP_BIG_TEAM_LEVELS
            : DEFAULT_TRAINING_CAMP_LEVELS
        )
      );
      persistData(
        withFacilitySlice(data, activeBranch, {
          levels: presetLevels,
          levelUnlockHistory: [],
        }),
        confirmState.type === 'PRESET_BIG'
          ? 'Preset Tim besar (4 slot) diterapkan.'
          : 'Preset Tim kecil (10 slot) diterapkan.'
      );
      return;
    }

    if (confirmState.type === 'RESET_CATALOG') {
      const defaults: TrainingCampAttributeItem[] = JSON.parse(
        JSON.stringify(meta.defaultAttributes)
      );
      resetAttrForm();
      persistData(
        withFacilitySlice(data, activeBranch, { attributeCatalog: defaults }),
        `Katalog atribut dikembalikan ke bawaan ${meta.label}.`
      );
    }
  };

  // Filtered lists for UI
  const filteredCatalog = useMemo(() => {
    if (!facility) return [];
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return facility.attributeCatalog;
    return facility.attributeCatalog.filter((a) => a.name.toLowerCase().includes(q));
  }, [facility, catalogSearch]);

  const filteredPlayersForAssign = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        getCategoryLabel(p.category).toLowerCase().includes(q)
    );
  }, [players, playerSearch]);

  const filteredSlotHistory = useMemo(() => {
    if (!facility) return [];
    if (historyLevelFilter === 'ALL') return facility.slotHistory;
    return facility.slotHistory.filter((h) => h.levelId === historyLevelFilter);
  }, [facility, historyLevelFilter]);

  const levelCols = useColumnVisibility('tc_levels', LEVEL_HISTORY_COLUMNS);
  const slotCols = useColumnVisibility('tc_slots', SLOT_HISTORY_COLUMNS);
  const { density: tcDensity, setDensity: setTcDensity, isCompact: isTcCompact } =
    useTableDensity('training_center');

  if (loading) {
    return <WorkspaceSkeleton label="Memuat Training Center..." />;
  }

  if (!data || !facility) {
    return (
      <AppEmptyState
        icon={<AlertCircle className="w-6 h-6 text-rose-500" />}
        title="Gagal Memuat Training Center"
        description={error || 'Data Training Center tidak dapat dimuat.'}
      />
    );
  }

  const currency = data.settings.currency || '€';
  const cellPad = isTcCompact ? 'py-2' : 'py-3';

  return (
    <div className="space-y-6">
      {/* Hero Band & Sub-tab */}
      <PageHeroBand
        moduleGroup="facilities"
        icon={activeBranch === 'GYM' ? <Zap className="w-5 h-5" /> : <Dumbbell className="w-5 h-5" />}
        eyebrow={`${currentSave.club} • ${meta.label}`}
        title="Training Center"
        subtitle={`Pantau pembukaan fasilitas Training Camp & Gym, pemasangan pemain per slot, dan peningkatan tiap tanggal 1 per save (${currentSave.club}).`}
        actions={
          <div className="flex items-center gap-1.5 bg-[var(--app-surface-2)] p-1 rounded-xl border border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => handleSwitchSubTab('TRAINING_CAMP')}
              className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'TRAINING_CAMP'
                  ? BRANCH_META.CAMP.tabActiveCls
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Training Camp</span>
              {combinedPending.camp.length > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                    activeSubTab === 'TRAINING_CAMP'
                      ? 'bg-black/15 text-current'
                      : 'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)]'
                  }`}
                >
                  {combinedPending.camp.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchSubTab('GYM')}
              className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'GYM'
                  ? BRANCH_META.GYM.tabActiveCls
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Gym</span>
              {combinedPending.gym.length > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                    activeSubTab === 'GYM'
                      ? 'bg-black/15 text-current'
                      : 'bg-[var(--club-secondary-soft)] text-[var(--app-text)]'
                  }`}
                >
                  {combinedPending.gym.length}
                </span>
              )}
            </button>
          </div>
        }
        stats={[
          {
            label: `Pengeluaran (${meta.shortLabel})`,
            value: formatTrainingCurrency(totalSpent, currency),
            numericValue: totalSpent,
            formatValue: (v) => formatTrainingCurrency(v, currency),
            hint: `Dari ${facility.levelUnlockHistory.length} level terbuka`,
            icon: <Coins className="w-4 h-4" />,
            tone: 'accent',
          },
          {
            label: `Level & Slot (${meta.shortLabel})`,
            value: `${unlockedLevelIds.size}/${facility.levels.length} lvl • ${facility.assignments.length}/${totalOpenSlots} slot`,
            hint: `${Math.max(0, totalOpenSlots - facility.assignments.length)} slot terbuka masih kosong`,
            icon: <Users className="w-4 h-4" />,
          },
          {
            label: `Perlu Diterapkan (${meta.shortLabel})`,
            value: `${pendingItems.length} slot`,
            numericValue: pendingItems.length,
            formatValue: (v) => `${Math.round(v)} slot`,
            hint:
              totalPendingPoints > 0 && pendingNonAttributeCount > 0
                ? `+${totalPendingPoints} poin • ${pendingNonAttributeCount} selesai`
                : totalPendingPoints > 0
                ? `+${totalPendingPoints} poin jatuh tempo`
                : pendingNonAttributeCount > 0
                ? `${pendingNonAttributeCount} latihan selesai`
                : 'Semua sudah diterapkan',
            icon: <Sparkles className="w-4 h-4" />,
            tone: pendingItems.length > 0 ? 'warning' : 'success',
          },
        ]}
        belowStats={
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[var(--app-text-muted)]">
              Tanggal game:{' '}
              <strong className="text-[var(--app-text)] tabular-nums">
                {data.settings.currentGameDate}
              </strong>
            </span>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyPendingList}
              disabled={pendingItems.length === 0}
            >
              {copiedPending ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Daftar {meta.shortLabel} disalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin daftar ({meta.shortLabel})</span>
                </>
              )}
            </AppButton>
          </div>
        }
      />

      {/* Banners */}
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertTriangle className="w-4 h-4 text-rose-500" />}
          action={
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Tutup pesan error"
              className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg hover:bg-black/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          }
        >
          {error}
        </AppAlert>
      )}

      {successMsg && (
        <div className="app-toast-in">
          <AppAlert
            tone="success"
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
          >
            {successMsg}
          </AppAlert>
        </div>
      )}

      <div key={activeSubTab} className="space-y-6 app-page-enter">

      {/* Ringkasan Gabungan: Perlu diterapkan hari ini (Training Camp + Gym) */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-600 dark:text-amber-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--app-text)]">
                  Perlu diterapkan hari ini
                </h2>
                <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                  ({data.settings.currentGameDate})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                <span className="font-bold text-[var(--app-text)] tabular-nums">
                  {combinedPending.all.length} slot
                </span>
                <span className="text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                  {combinedPending.totalPoints > 0 &&
                  combinedPending.totalCompletedNonAttr > 0
                    ? `(+${combinedPending.totalPoints} poin, ${combinedPending.totalCompletedNonAttr} selesai)`
                    : combinedPending.totalPoints > 0
                    ? `(+${combinedPending.totalPoints} poin)`
                    : combinedPending.totalCompletedNonAttr > 0
                    ? `(${combinedPending.totalCompletedNonAttr} selesai)`
                    : '(semua sudah diterapkan)'}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border tabular-nums ${BRANCH_META.CAMP.badgeCls}`}
                >
                  Camp: {combinedPending.camp.length}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border tabular-nums ${BRANCH_META.GYM.badgeCls}`}
                >
                  Gym: {combinedPending.gym.length}
                </span>
              </div>
            </div>
          </div>

          <AppButton
            type="button"
            variant={combinedPending.all.length === 0 ? 'outline' : 'secondary'}
            size="sm"
            onClick={handleCopyCombinedList}
            disabled={combinedPending.all.length === 0}
          >
            {copiedCombined ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Semua disalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin semua</span>
              </>
            )}
          </AppButton>
        </div>

        {combinedPending.all.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
            {combinedPending.all.map(({ branch, assignment, progress, levelName }) => {
              const bMeta = BRANCH_META[branch];
              return (
                <div
                  key={`${branch}_${assignment.id}`}
                  className={`bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 ${APP_CARD_INTERACTIVE_CLS}`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${bMeta.badgeCls}`}
                      >
                        {bMeta.shortLabel}
                      </span>
                      <span className="text-xs font-bold text-[var(--app-text)] truncate">
                        {assignment.playerName}
                      </span>
                      <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                        • {levelName} #{assignment.slotIndex}
                      </span>
                    </div>
                    <div className="text-xs text-amber-700 dark:text-amber-300 font-semibold mt-0.5 truncate tabular-nums">
                      {progress.trainingType === 'POSITION'
                        ? `Selesai posisi ${assignment.attributeName}`
                        : progress.trainingType === 'OTHER'
                        ? `Selesai: ${assignment.attributeName}`
                        : `${assignment.attributeName} +${progress.pendingToApply}`}
                    </div>
                  </div>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      progress.trainingType === 'ATTRIBUTE'
                        ? handleMarkApplied(
                            branch,
                            assignment.id,
                            progress.effectiveTotalDue
                          )
                        : handleToggleCompletionApplied(branch, assignment.id, true)
                    }
                    title="Tandai sudah diterapkan di game"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Terapkan</span>
                  </AppButton>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Pengaturan Bersama Training Center */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings className={`w-4 h-4 ${meta.accentIconCls}`} />
            <h2 className="text-sm font-bold text-[var(--app-text)]">
              Pengaturan Training Center
            </h2>
            {saving && (
              <Loader2 className={`w-3.5 h-3.5 animate-spin ${meta.accentIconCls}`} />
            )}
          </div>
          <span className="text-xs text-[var(--app-text-muted)]">
            Berlaku bersama untuk Training Camp &amp; Gym • Tanggal game sinkron dengan header &amp; Mesin Kejadian
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Tanggal game sekarang */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Tanggal game sekarang
            </label>
            <div className="space-y-2">
              <DatePicker
                value={data.settings.currentGameDate}
                onChange={handleGameDateChange}
                clearable={false}
                disabled={saving}
                accent={activeBranch === 'GYM' ? 'cyan' : 'emerald'}
                size="sm"
                label="Tanggal game sekarang"
                ariaLabel="Tanggal game sekarang"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAdvanceGameDateDays(1)}
                  title="Majukan tanggal game +1 hari"
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  +1 hari
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAdvanceGameDateDays(7)}
                  title="Majukan tanggal game +7 hari"
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  +7 hari
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAdvanceGameDateOneMonth}
                  title="Majukan tanggal game +1 bulan"
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  +1 bulan
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSetGameDateToday}
                  title="Setel ke tanggal hari ini"
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  Hari ini
                </button>
              </div>
            </div>
          </div>

          {/* Toggle Satu pemain hanya boleh di satu slot (Camp + Gym) */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--app-text-secondary)]">
              Satu pemain hanya boleh di satu slot (Camp + Gym)
            </span>
            <button
              type="button"
              onClick={handleToggleOnePlayerPerSlot}
              className={`w-full min-h-[44px] sm:min-h-[40px] py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center justify-between ${
                data.settings.onePlayerPerSlot
                  ? meta.toggleActiveCls
                  : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
              }`}
            >
              <span>{data.settings.onePlayerPerSlot ? 'Aktif' : 'Nonaktif'}</span>
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                  data.settings.onePlayerPerSlot
                    ? `${meta.toggleDotCls} justify-end`
                    : 'bg-[var(--app-border-strong)] justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>

          {/* Mata uang */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 flex flex-col justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
              Mata uang biaya level
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currencyDraft}
                onChange={(e) => setCurrencyDraft(e.target.value)}
                placeholder="€"
                maxLength={6}
                className={APP_INPUT_CLS}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveCurrencyAndCap}
              >
                Simpan
              </AppButton>
            </div>
          </div>

          {/* Batas nilai atribut (opsional) */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 flex flex-col justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
              Batas nilai atribut (opsional)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={capDraft}
                onChange={(e) => setCapDraft(e.target.value)}
                placeholder="Tanpa batas"
                className={APP_INPUT_CLS}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveCurrencyAndCap}
              >
                Simpan
              </AppButton>
            </div>
          </div>
        </div>
      </section>

      {/* Toolbar Preset, Level & Katalog */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${meta.badgeCls}`}
          >
            {meta.label} • {meta.catalogCategoryLabel}
          </span>
          {meta.allowTeamPresets && (
            <>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => requestApplyPreset('PRESET_BIG')}
              >
                Tim besar (4 slot)
              </AppButton>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => requestApplyPreset('PRESET_SMALL')}
              >
                Tim kecil (10 slot)
              </AppButton>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              resetAttrForm();
              setCatalogSearch('');
              setIsCatalogModalOpen(true);
            }}
          >
            <BookOpen className={`w-3.5 h-3.5 ${meta.accentIconCls}`} />
            <span>
              Katalog {meta.shortLabel} ({facility.attributeCatalog.length})
            </span>
          </AppButton>
          <AppButton
            type="button"
            variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
            size="sm"
            onClick={openAddLevelModal}
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Level</span>
          </AppButton>
        </div>
      </div>

      {/* Daftar Level & Slot */}
      <div className="space-y-4">
        {facility.levels.length === 0 ? (
          <AppEmptyState
            icon={<Dumbbell className="w-6 h-6" />}
            title={`Belum ada level ${meta.label}`}
            description="Tambahkan level baru untuk mulai membuka slot latihan bagi pemain."
            action={
              <AppButton
                type="button"
                variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
                onClick={openAddLevelModal}
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Level Pertama</span>
              </AppButton>
            }
          />
        ) : (
          facility.levels.map((level, lvlIndex) => {
            const isUnlocked = unlockedLevelIds.has(level.id);
            const prevLevel = lvlIndex > 0 ? facility.levels[lvlIndex - 1] : null;
            const isSequentialEligible =
              !isUnlocked && (!prevLevel || unlockedLevelIds.has(prevLevel.id));
            const levelAssignments = facility.assignments.filter(
              (a) => a.levelId === level.id
            );
            const hasCheaperOrEqualPriceWarning = Boolean(
              prevLevel && level.unlockCost <= prevLevel.unlockCost
            );
            const canMoveUp =
              lvlIndex > 0 &&
              unlockedLevelIds.has(facility.levels[lvlIndex - 1].id) === isUnlocked;
            const canMoveDown =
              lvlIndex < facility.levels.length - 1 &&
              unlockedLevelIds.has(facility.levels[lvlIndex + 1].id) === isUnlocked;

            return (
              <div
                key={level.id}
                className={`border rounded-2xl p-4 sm:p-5 transition-colors ${
                  isUnlocked
                    ? meta.levelUnlockedCardCls
                    : 'bg-[var(--app-surface)]/80 border-[var(--app-border)]'
                }`}
              >
                {/* Header Kartu Level */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[var(--app-border)]">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border tabular-nums ${
                          isUnlocked
                            ? meta.levelBadgeUnlockedCls
                            : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                        }`}
                      >
                        #{level.levelNumber}
                      </span>
                      <h3 className="text-base font-bold text-[var(--app-text)]">
                        {level.name}
                      </h3>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                          isUnlocked
                            ? meta.levelStatusUnlockedCls
                            : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                        }`}
                      >
                        {isUnlocked ? 'Terbuka' : 'Terkunci'}
                      </span>
                      <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                        • {level.slotCount} slot ({levelAssignments.length} terisi)
                      </span>
                      <span className="text-xs font-semibold text-[var(--app-text-secondary)] tabular-nums">
                        • Biaya buka: {formatTrainingCurrency(level.unlockCost, currency)}
                      </span>
                      {level.recurringCost !== null &&
                        level.recurringCost !== undefined && (
                          <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                            • Berkala:{' '}
                            {formatTrainingCurrency(level.recurringCost, currency)} /{' '}
                            {level.recurringPeriod === 'YEARLY' ? 'tahun' : 'bulan'}
                          </span>
                        )}
                    </div>

                    {hasCheaperOrEqualPriceWarning && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Level yang lebih tinggi sebaiknya lebih mahal</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 self-start md:self-auto shrink-0">
                    <button
                      type="button"
                      disabled={!canMoveUp}
                      onClick={() => handleMoveLevel(lvlIndex, 'UP')}
                      aria-label={
                        canMoveUp
                          ? 'Geser level ke atas'
                          : 'Tidak dapat digeser lebih atas'
                      }
                      title={
                        canMoveUp
                          ? 'Geser level ke atas'
                          : 'Tidak dapat digeser lebih atas'
                      }
                      className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl border transition-colors ${
                        canMoveUp
                          ? 'bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border-[var(--app-border)] cursor-pointer'
                          : 'bg-[var(--app-surface-2)]/50 text-[var(--app-text-muted)]/40 border-[var(--app-border)] cursor-not-allowed'
                      }`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!canMoveDown}
                      onClick={() => handleMoveLevel(lvlIndex, 'DOWN')}
                      aria-label={
                        canMoveDown
                          ? 'Geser level ke bawah'
                          : 'Tidak dapat digeser lebih bawah'
                      }
                      title={
                        canMoveDown
                          ? 'Geser level ke bawah'
                          : 'Tidak dapat digeser lebih bawah'
                      }
                      className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl border transition-colors ${
                        canMoveDown
                          ? 'bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border-[var(--app-border)] cursor-pointer'
                          : 'bg-[var(--app-surface-2)]/50 text-[var(--app-text-muted)]/40 border-[var(--app-border)] cursor-not-allowed'
                      }`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditLevelModal(level)}
                      aria-label="Edit level"
                      title="Edit level"
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] border border-[var(--app-border)] transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {!isUnlocked && (
                      <button
                        type="button"
                        onClick={() => requestDeleteLevel(level)}
                        aria-label="Hapus level"
                        title="Hapus level"
                        className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl bg-[var(--app-surface-2)] hover:bg-rose-500/10 text-[var(--app-text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 border border-[var(--app-border)] hover:border-rose-500/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    {!isUnlocked && (
                      <AppButton
                        type="button"
                        variant={
                          isSequentialEligible
                            ? activeBranch === 'GYM'
                              ? 'secondary'
                              : 'primary'
                            : 'outline'
                        }
                        size="sm"
                        disabled={!isSequentialEligible}
                        onClick={() => requestUnlockLevel(level)}
                      >
                        {isSequentialEligible ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Buka Level</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Buka {prevLevel?.name} dulu</span>
                          </>
                        )}
                      </AppButton>
                    )}
                  </div>
                </div>

                {/* Slot Cards */}
                {!isUnlocked ? (
                  <div className="pt-4 text-xs text-[var(--app-text-muted)] flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {level.slotCount} slot latihan terkunci. Buka level ini untuk mulai
                      memasang pemain.
                    </span>
                  </div>
                ) : (
                  <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                    {Array.from({ length: level.slotCount }, (_, idx) => {
                      const slotIndex = idx + 1;
                      const assignment = levelAssignments.find(
                        (a) => a.slotIndex === slotIndex
                      );

                      if (!assignment) {
                        return (
                          <div
                            key={`${level.id}_slot_${slotIndex}`}
                            className="bg-[var(--app-surface-2)]/70 border border-dashed border-[var(--app-border-strong)] rounded-xl p-4 flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="text-xs font-bold text-[var(--app-text)]">
                                Slot #{slotIndex}
                              </div>
                              <div className="text-xs text-[var(--app-text-muted)] mt-0.5">
                                Kosong — siap dipasang pemain
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openAssignModal(level, slotIndex)}
                              className={`${meta.emptySlotBtnCls} min-h-[44px] sm:min-h-[38px] text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0`}
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Pasang Pemain</span>
                            </button>
                          </div>
                        );
                      }

                      const progress = computeSlotProgress(
                        assignment,
                        data.settings.currentGameDate,
                        data.settings.attributeCap
                      );
                      const typeLabel = getTrainingTypeLabel(progress.trainingType);
                      const pct =
                        progress.trainingType !== 'ATTRIBUTE' &&
                        progress.targetDurationMonths > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (progress.monthsElapsed /
                                  progress.targetDurationMonths) *
                                  100
                              )
                            )
                          : 0;

                      return (
                        <StaggerItem
                          key={`${level.id}_slot_${slotIndex}`}
                          index={idx}
                          className={`bg-[var(--app-surface-2)] border rounded-xl p-4 flex flex-col justify-between gap-3 transition-all hover:border-[var(--app-border-strong)] ${
                            activeBranch === 'GYM'
                              ? 'border-[var(--club-secondary-border)]'
                              : 'border-[var(--app-border)]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badgeCls}`}
                                >
                                  {meta.shortLabel}
                                </span>
                                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--app-surface)] text-[var(--app-text-secondary)] border border-[var(--app-border)] tabular-nums">
                                  Slot #{slotIndex}
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                                  {assignment.playerPosition}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                    progress.trainingType === 'POSITION'
                                      ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                                      : progress.trainingType === 'OTHER'
                                      ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                      : meta.badgeCls
                                  }`}
                                >
                                  {typeLabel}
                                </span>
                                {progress.trainingType === 'ATTRIBUTE' &&
                                  progress.reachedCap && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                      Mencapai batas
                                    </span>
                                  )}
                              </div>
                              <div className="flex items-center gap-2 mt-2">
                                <PlayerAvatar name={assignment.playerName} size="xs" />
                                <div className="text-sm font-bold text-[var(--app-text)] truncate">
                                  {assignment.playerName}
                                </div>
                              </div>
                              {progress.trainingType === 'ATTRIBUTE' ? (
                                <div
                                  className={`text-xs ${meta.accentTextCls} font-semibold mt-0.5 tabular-nums`}
                                >
                                  {assignment.attributeName}{' '}
                                  <span className="text-[var(--app-text-muted)] font-normal">
                                    (+1 / {assignment.monthsPerPoint} bulan)
                                  </span>
                                </div>
                              ) : progress.trainingType === 'POSITION' ? (
                                <div className="text-xs text-indigo-700 dark:text-indigo-300 font-semibold mt-0.5 tabular-nums">
                                  Posisi {assignment.attributeName}{' '}
                                  <span className="text-[var(--app-text-muted)] font-normal">
                                    (Target {progress.targetDurationMonths} bulan)
                                  </span>
                                </div>
                              ) : (
                                <div className="text-xs text-purple-700 dark:text-purple-300 font-semibold mt-0.5 tabular-nums">
                                  {assignment.attributeName}{' '}
                                  <span className="text-[var(--app-text-muted)] font-normal">
                                    (Target {progress.targetDurationMonths} bulan)
                                  </span>
                                </div>
                              )}
                              {progress.trainingType === 'OTHER' && assignment.notes && (
                                <div className="text-xs text-[var(--app-text-muted)] mt-1 italic break-words">
                                  Catatan: {assignment.notes}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditSlotModal(level, assignment)}
                                aria-label="Edit latihan di slot ini"
                                title="Edit latihan di slot ini"
                                className="min-w-[40px] min-h-[40px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestRemovePlayer(assignment)}
                                className="min-h-[40px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-rose-500/10 border border-[var(--app-border)] hover:border-rose-500/40 text-xs font-semibold text-[var(--app-text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Cabut Pemain</span>
                                <span className="sm:hidden">Cabut</span>
                              </button>
                            </div>
                          </div>

                          {/* Peringatan jika hasil baru lebih kecil dari yang sudah diterapkan */}
                          {progress.hasAppliedMismatchWarning && (
                            <div className="bg-amber-500/10 border border-amber-500/40 text-amber-900 dark:text-amber-200 px-3 py-2 rounded-xl text-xs flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                              <span>
                                {progress.trainingType === 'ATTRIBUTE'
                                  ? `Perkiraan baru (+${progress.effectiveTotalDue}) lebih kecil dari yang sudah ditandai diterapkan (+${assignment.appliedPoints}). Poin diterapkan tidak dikurangi otomatis.`
                                  : `Latihan ini sudah ditandai diterapkan di game, tetapi progres terbaru (${progress.monthsElapsed} / ${progress.targetDurationMonths} bulan) belum mencapai selesai.`}
                              </span>
                            </div>
                          )}

                          {/* Konten khusus tipe latihan */}
                          {progress.trainingType === 'ATTRIBUTE' ? (
                            <>
                              <div className="grid grid-cols-3 gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg p-2.5 text-center tabular-nums">
                                <div>
                                  <div className="text-[11px] text-[var(--app-text-muted)]">
                                    Nilai Awal
                                  </div>
                                  <div className="text-xs font-bold text-[var(--app-text-secondary)] mt-0.5">
                                    {assignment.initialValue}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--app-text-muted)]">
                                    Bulan Berjalan
                                  </div>
                                  <div className="text-xs font-bold text-[var(--app-text)] mt-0.5">
                                    {progress.monthsElapsed} bln
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--app-text-muted)]">
                                    Perkiraan Kini
                                  </div>
                                  <div
                                    className={`text-xs font-bold ${meta.accentTextCls} mt-0.5`}
                                  >
                                    {progress.estimatedCurrentValue}{' '}
                                    {progress.effectiveTotalDue > 0 && (
                                      <span className="text-[11px] opacity-90">
                                        (+{progress.effectiveTotalDue})
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--app-text-muted)] tabular-nums">
                                <span>Mulai: {assignment.startDate}</span>
                                <span>
                                  Sudah diterapkan: +{assignment.appliedPoints}
                                </span>
                              </div>

                              {progress.pendingToApply > 0 ? (
                                <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                                    Perlu diterapkan: +{progress.pendingToApply} pada{' '}
                                    {assignment.attributeName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleMarkApplied(
                                        activeBranch,
                                        assignment.id,
                                        progress.effectiveTotalDue
                                      )
                                    }
                                    className={`${meta.primaryBtnCls} min-h-[40px] sm:min-h-[34px] text-xs font-bold px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1 shrink-0`}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Tandai sudah diterapkan</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="text-xs text-[var(--app-text-muted)] flex items-center gap-1.5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-2">
                                  <CheckCircle2
                                    className={`w-3.5 h-3.5 ${meta.accentTextCls} shrink-0`}
                                  />
                                  <span>
                                    {progress.effectiveTotalDue > 0
                                      ? 'Semua kenaikan yang jatuh tempo sudah diterapkan.'
                                      : 'Belum ada kenaikan yang jatuh tempo.'}
                                  </span>
                                </div>
                              )}
                            </>
                          ) : (
                            <>
                              <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg p-3">
                                <AnimatedProgressBar
                                  value={progress.monthsElapsed}
                                  max={Math.max(1, progress.targetDurationMonths)}
                                  tone={progress.isCompleted ? (activeBranch === 'GYM' ? 'teal' : 'success') : 'info'}
                                  label="Progres Latihan"
                                  rightLabel={`${progress.monthsElapsed} / ${progress.targetDurationMonths} bulan (${pct}%)`}
                                />
                              </div>

                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--app-text-muted)] tabular-nums">
                                <span>Mulai: {assignment.startDate}</span>
                                <span>
                                  Status:{' '}
                                  {progress.isCompleted
                                    ? assignment.isApplied
                                      ? 'Selesai & sudah diterapkan'
                                      : 'Selesai — perlu diterapkan'
                                    : 'Sedang berjalan'}
                                </span>
                              </div>

                              {progress.isCompleted ? (
                                <div
                                  className={`rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border ${
                                    assignment.isApplied
                                      ? 'bg-emerald-500/10 border-emerald-500/35'
                                      : 'bg-amber-500/10 border-amber-500/35'
                                  }`}
                                >
                                  <span
                                    className={`text-xs font-bold ${
                                      assignment.isApplied
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : 'text-amber-800 dark:text-amber-300'
                                    }`}
                                  >
                                    {progress.trainingType === 'POSITION'
                                      ? `Selesai: ${assignment.playerName} bisa bermain sebagai ${assignment.attributeName}`
                                      : `Selesai: ${assignment.playerName} — ${assignment.attributeName}`}
                                  </span>
                                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--app-text)] cursor-pointer shrink-0 select-none min-h-[36px]">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(assignment.isApplied)}
                                      onChange={(e) =>
                                        handleToggleCompletionApplied(
                                          activeBranch,
                                          assignment.id,
                                          e.target.checked
                                        )
                                      }
                                      className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
                                    />
                                    <span>Sudah diterapkan di game</span>
                                  </label>
                                </div>
                              ) : (
                                <div className="text-xs text-[var(--app-text-muted)] flex items-center justify-between gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-2 tabular-nums">
                                  <span>
                                    Sisa{' '}
                                    {Math.max(
                                      0,
                                      progress.targetDurationMonths -
                                        progress.monthsElapsed
                                    )}{' '}
                                    bulan lagi hingga selesai.
                                  </span>
                                  {assignment.isApplied && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleCompletionApplied(
                                          activeBranch,
                                          assignment.id,
                                          false
                                        )
                                      }
                                      className="text-xs text-amber-700 dark:text-amber-300 hover:underline cursor-pointer shrink-0"
                                    >
                                      Reset status diterapkan
                                    </button>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </StaggerItem>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Riwayat Pembukaan Level */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className={`w-4 h-4 ${meta.accentIconCls}`} />
            <h2 className="text-sm font-bold text-[var(--app-text)]">
              Riwayat Pembukaan Level ({meta.label})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TableDensityControl density={tcDensity} onChange={setTcDensity} />
            <ColumnVisibilityControl
              columns={LEVEL_HISTORY_COLUMNS}
              isVisible={levelCols.isVisible}
              onToggle={levelCols.toggleColumn}
              onReset={levelCols.resetColumns}
              hiddenCount={levelCols.hiddenCount}
            />
            {lastUnlockedRecord && (
              <AppButton
                type="button"
                variant={canCancelLastUnlock ? 'outline' : 'ghost'}
                size="sm"
                disabled={!canCancelLastUnlock}
                onClick={requestCancelLastUnlock}
                title={
                  canCancelLastUnlock
                    ? 'Batalkan pembukaan level terakhir'
                    : 'Kosongkan semua slot di level terakhir untuk membatalkan'
                }
                className={
                  canCancelLastUnlock
                    ? 'border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                    : ''
                }
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  Batalkan ({lastUnlockedRecord.levelName})
                </span>
              </AppButton>
            )}
          </div>
        </div>

        {lastUnlockedRecord && !canCancelLastUnlock && (
          <p className="text-xs text-[var(--app-text-muted)]">
            Pembukaan {lastUnlockedRecord.levelName} tidak bisa dibatalkan selama masih ada
            pemain terpasang di salah satu slotnya.
          </p>
        )}

        {facility.levelUnlockHistory.length === 0 ? (
          <p className="text-xs text-[var(--app-text-muted)]">
            Belum ada level {meta.label} yang dibuka.
          </p>
        ) : (
          <>
            {/* Mobile Cards (<768px) */}
            <div className="grid grid-cols-1 gap-2.5 md:hidden">
              {facility.levelUnlockHistory.map((rec, idx) => {
                const resolvedSlotCount =
                  rec.slotCount ??
                  facility.levels.find((l) => l.id === rec.levelId)?.slotCount ??
                  null;
                return (
                  <StaggerItem
                    key={rec.id}
                    index={idx}
                    className="rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[var(--app-text)] truncate">
                          {rec.levelName}
                        </div>
                        <div className="text-xs text-[var(--app-text-muted)] tabular-nums">
                          {rec.gameDate} {rec.seasonYear ? `• ${rec.seasonYear}` : ''}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-lg border shrink-0 tabular-nums ${meta.badgeCls}`}
                      >
                        {formatTrainingCurrency(rec.costPaid, currency)}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--app-text-secondary)] tabular-nums">
                      Jumlah slot:{' '}
                      <strong>
                        {resolvedSlotCount !== null ? `${resolvedSlotCount} slot` : '-'}
                      </strong>
                    </div>
                  </StaggerItem>
                );
              })}
            </div>

            {/* Desktop Table (>=768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] uppercase text-[var(--app-text-muted)] border-b border-[var(--app-border)]">
                  <tr>
                    {levelCols.isVisible('level') && (
                      <th className="py-2.5 pr-3">Level</th>
                    )}
                    {levelCols.isVisible('slots') && (
                      <th className="py-2.5 px-3">Jumlah Slot</th>
                    )}
                    {levelCols.isVisible('cost') && (
                      <th className="py-2.5 px-3">Biaya Dibayar</th>
                    )}
                    {levelCols.isVisible('date') && (
                      <th className="py-2.5 px-3">Tanggal Game</th>
                    )}
                    {levelCols.isVisible('season') && (
                      <th className="py-2.5 pl-3">Musim</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)]">
                  {facility.levelUnlockHistory.map((rec) => {
                    const resolvedSlotCount =
                      rec.slotCount ??
                      facility.levels.find((l) => l.id === rec.levelId)?.slotCount ??
                      null;
                    return (
                      <tr
                        key={rec.id}
                        className="text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-2)]/60 transition-colors"
                      >
                        {levelCols.isVisible('level') && (
                          <td
                            className={`${cellPad} pr-3 font-semibold text-[var(--app-text)]`}
                          >
                            {rec.levelName}
                          </td>
                        )}
                        {levelCols.isVisible('slots') && (
                          <td className={`${cellPad} px-3 tabular-nums`}>
                            {resolvedSlotCount !== null ? `${resolvedSlotCount} slot` : '-'}
                          </td>
                        )}
                        {levelCols.isVisible('cost') && (
                          <td
                            className={`${cellPad} px-3 ${meta.accentTextCls} font-semibold tabular-nums`}
                          >
                            {formatTrainingCurrency(rec.costPaid, currency)}
                          </td>
                        )}
                        {levelCols.isVisible('date') && (
                          <td className={`${cellPad} px-3 tabular-nums`}>
                            {rec.gameDate}
                          </td>
                        )}
                        {levelCols.isVisible('season') && (
                          <td
                            className={`${cellPad} pl-3 text-[var(--app-text-muted)] tabular-nums`}
                          >
                            {rec.seasonYear || '-'}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollableTableContainer>
          </>
        )}
      </section>

      {/* Riwayat Per Slot */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-bold text-[var(--app-text)]">
              Riwayat Latihan Per Slot ({meta.label})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TableDensityControl density={tcDensity} onChange={setTcDensity} />
            <ColumnVisibilityControl
              columns={SLOT_HISTORY_COLUMNS}
              isVisible={slotCols.isVisible}
              onToggle={slotCols.toggleColumn}
              onReset={slotCols.resetColumns}
              hiddenCount={slotCols.hiddenCount}
            />
            {facility.slotHistory.length > 0 && (
              <select
                value={historyLevelFilter}
                onChange={(e) => setHistoryLevelFilter(e.target.value)}
                aria-label="Filter riwayat berdasarkan level"
                className={APP_SELECT_CLS}
              >
                <option value="ALL">Semua Level</option>
                {facility.levels.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {filteredSlotHistory.length === 0 ? (
          <p className="text-xs text-[var(--app-text-muted)]">
            Belum ada riwayat pemain yang dicabut dari slot {meta.label}.
          </p>
        ) : (
          <>
            {/* Mobile Cards (<768px) */}
            <div className="grid grid-cols-1 gap-2.5 md:hidden">
              {filteredSlotHistory.map((h, idx) => {
                const hType: TrainingCampTrainingType =
                  meta.allowPositionAndOther &&
                  (h.trainingType === 'POSITION' || h.trainingType === 'OTHER')
                    ? h.trainingType
                    : 'ATTRIBUTE';
                const speedOrDur =
                  hType === 'ATTRIBUTE'
                    ? `+1/${h.monthsPerPoint} bln (${h.monthsElapsed} bln)`
                    : `${h.monthsElapsed} / ${
                        h.durationMonths || h.monthsElapsed || 6
                      } bln`;
                const resultDisplay =
                  h.resultLabel && h.resultLabel.trim() !== ''
                    ? h.resultLabel
                    : hType === 'ATTRIBUTE'
                    ? `${h.initialValue} → ${h.finalValue} (+${h.totalGainDue})`
                    : '-';
                const appliedBadge =
                  hType === 'ATTRIBUTE'
                    ? `+${h.appliedPoints} diterapkan`
                    : h.isApplied
                    ? 'Sudah diterapkan'
                    : 'Belum diterapkan';

                return (
                  <StaggerItem
                    key={h.id}
                    index={idx}
                    className="rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <PlayerAvatar name={h.playerName} size="sm" className="shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-[var(--app-text)] truncate">
                              {h.playerName}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--app-surface)] text-[var(--app-text-secondary)] border border-[var(--app-border)]">
                              {h.playerPosition}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--app-text-muted)] mt-0.5 tabular-nums">
                            {h.levelName} #{h.slotIndex} • {h.startDate} → {h.endDate}
                          </div>
                        </div>
                      </div>
                      <StatusBadge
                        tone={
                          hType === 'POSITION'
                            ? 'info'
                            : hType === 'OTHER'
                            ? 'violet'
                            : 'teal'
                        }
                        className="shrink-0"
                      >
                        {getTrainingTypeLabel(hType)}
                      </StatusBadge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[var(--app-border)] tabular-nums">
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          Latihan
                        </span>
                        <span className="font-semibold text-[var(--app-text)]">
                          {h.attributeName}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          Lama / Kecepatan
                        </span>
                        <span className="text-[var(--app-text-secondary)]">
                          {speedOrDur}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          Hasil
                        </span>
                        <span className={`font-semibold ${meta.accentTextCls}`}>
                          {resultDisplay}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          Status
                        </span>
                        <span className="text-[var(--app-text-secondary)]">
                          {appliedBadge}
                        </span>
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </div>

            {/* Desktop Table (>=768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] uppercase text-[var(--app-text-muted)] border-b border-[var(--app-border)]">
                  <tr>
                    {slotCols.isVisible('slot') && <th className="py-2.5 pr-3">Slot</th>}
                    {slotCols.isVisible('player') && (
                      <th className="py-2.5 px-3">Pemain</th>
                    )}
                    {slotCols.isVisible('type') && <th className="py-2.5 px-3">Jenis</th>}
                    {slotCols.isVisible('training') && (
                      <th className="py-2.5 px-3">Latihan</th>
                    )}
                    {slotCols.isVisible('speed') && (
                      <th className="py-2.5 px-3">Kecepatan / Lama</th>
                    )}
                    {slotCols.isVisible('period') && (
                      <th className="py-2.5 px-3">Periode</th>
                    )}
                    {slotCols.isVisible('result') && (
                      <th className="py-2.5 px-3">Hasil</th>
                    )}
                    {slotCols.isVisible('applied') && (
                      <th className="py-2.5 pl-3">Diterapkan</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)]">
                  {filteredSlotHistory.map((h) => {
                    const hType: TrainingCampTrainingType =
                      meta.allowPositionAndOther &&
                      (h.trainingType === 'POSITION' || h.trainingType === 'OTHER')
                        ? h.trainingType
                        : 'ATTRIBUTE';
                    const speedOrDur =
                      hType === 'ATTRIBUTE'
                        ? `+1/${h.monthsPerPoint} bln (${h.monthsElapsed} bln)`
                        : `${h.monthsElapsed} / ${
                            h.durationMonths || h.monthsElapsed || 6
                          } bln`;
                    const resultDisplay =
                      h.resultLabel && h.resultLabel.trim() !== ''
                        ? h.resultLabel
                        : hType === 'ATTRIBUTE'
                        ? `${h.initialValue} → ${h.finalValue} (+${h.totalGainDue})`
                        : '-';

                    return (
                      <tr
                        key={h.id}
                        className="text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-2)]/60 transition-colors"
                      >
                        {slotCols.isVisible('slot') && (
                          <td className={`${cellPad} pr-3 whitespace-nowrap tabular-nums`}>
                            <span className="font-semibold text-[var(--app-text)]">
                              {h.levelName}
                            </span>{' '}
                            <span className="text-[var(--app-text-muted)]">
                              #{h.slotIndex}
                            </span>
                          </td>
                        )}
                        {slotCols.isVisible('player') && (
                          <td className={`${cellPad} px-3 whitespace-nowrap`}>
                            <div className="inline-flex items-center gap-2">
                              <PlayerAvatar name={h.playerName} size="xs" />
                              <span className="font-semibold text-[var(--app-text)]">
                                {h.playerName}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)]">
                                {h.playerPosition}
                              </span>
                            </div>
                          </td>
                        )}
                        {slotCols.isVisible('type') && (
                          <td className={`${cellPad} px-3 whitespace-nowrap`}>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                hType === 'POSITION'
                                  ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                                  : hType === 'OTHER'
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                  : meta.badgeCls
                              }`}
                            >
                              {getTrainingTypeLabel(hType)}
                            </span>
                          </td>
                        )}
                        {slotCols.isVisible('training') && (
                          <td className={`${cellPad} px-3`}>
                            <div className="font-semibold text-[var(--app-text)] whitespace-nowrap">
                              {h.attributeName}
                            </div>
                            {h.notes && (
                              <div className="text-[11px] text-[var(--app-text-muted)] max-w-[200px] truncate">
                                {h.notes}
                              </div>
                            )}
                          </td>
                        )}
                        {slotCols.isVisible('speed') && (
                          <td className={`${cellPad} px-3 whitespace-nowrap tabular-nums`}>
                            {speedOrDur}
                          </td>
                        )}
                        {slotCols.isVisible('period') && (
                          <td className={`${cellPad} px-3 whitespace-nowrap tabular-nums`}>
                            {h.startDate} → {h.endDate}
                            {h.seasonYear ? (
                              <span className="text-[var(--app-text-muted)] ml-1">
                                ({h.seasonYear})
                              </span>
                            ) : null}
                          </td>
                        )}
                        {slotCols.isVisible('result') && (
                          <td className={`${cellPad} px-3 whitespace-nowrap tabular-nums`}>
                            {hType === 'ATTRIBUTE' && !h.resultLabel ? (
                              <>
                                {h.initialValue} →{' '}
                                <span className={`font-bold ${meta.accentTextCls}`}>
                                  {h.finalValue}
                                </span>{' '}
                                <span className="text-[var(--app-text-muted)]">
                                  (+{h.totalGainDue})
                                </span>
                              </>
                            ) : (
                              <span className={`font-medium ${meta.accentTextCls}`}>
                                {resultDisplay}
                              </span>
                            )}
                          </td>
                        )}
                        {slotCols.isVisible('applied') && (
                          <td className={`${cellPad} pl-3 whitespace-nowrap tabular-nums`}>
                            {hType === 'ATTRIBUTE' ? (
                              `+${h.appliedPoints}`
                            ) : h.isApplied ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Sudah
                              </span>
                            ) : (
                              <span className="text-[var(--app-text-muted)]">Belum</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollableTableContainer>
          </>
        )}
      </section>
      </div>

      {/* Modal Tambah / Edit Level */}
      <ResponsiveModal
        isOpen={isLevelModalOpen}
        onClose={() => setIsLevelModalOpen(false)}
        title={
          editingLevel
            ? `Edit ${editingLevel.name} (${meta.shortLabel})`
            : `Tambah Level ${meta.label}`
        }
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setIsLevelModalOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
              onClick={handleSaveLevel}
            >
              <Save className="w-4 h-4" />
              <span>Simpan Level</span>
            </AppButton>
          </div>
        }
      >
        {levelModalError && (
          <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 text-rose-500" />}>
            {levelModalError}
          </AppAlert>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Nama Level
            </label>
            <input
              type="text"
              value={levelNameInput}
              onChange={(e) => setLevelNameInput(e.target.value)}
              placeholder="Contoh: Level 1"
              className={APP_INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Jumlah Slot
              </label>
              <input
                type="number"
                min={1}
                value={levelSlotCountInput}
                onChange={(e) => setLevelSlotCountInput(e.target.value)}
                className={APP_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Biaya Buka ({currency})
              </label>
              <input
                type="number"
                min={0}
                value={levelUnlockCostInput}
                onChange={(e) => setLevelUnlockCostInput(e.target.value)}
                className={APP_INPUT_CLS}
              />
            </div>
          </div>

          {levelModalPriceWarning && (
            <AppAlert tone="warning" icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}>
              Level yang lebih tinggi sebaiknya lebih mahal
            </AppAlert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Biaya Berkala (opsional)
              </label>
              <input
                type="number"
                min={0}
                value={levelRecurringCostInput}
                onChange={(e) => setLevelRecurringCostInput(e.target.value)}
                placeholder="Kosong = tidak ada"
                className={APP_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Periode Berkala
              </label>
              <select
                value={levelRecurringPeriodInput}
                onChange={(e) =>
                  setLevelRecurringPeriodInput(
                    e.target.value as TrainingCampRecurringPeriod
                  )
                }
                className={`w-full ${APP_SELECT_CLS}`}
              >
                <option value="MONTHLY">Bulanan</option>
                <option value="YEARLY">Tahunan</option>
              </select>
            </div>
          </div>
        </div>
      </ResponsiveModal>

      {/* Modal Katalog Atribut */}
      <ResponsiveModal
        isOpen={isCatalogModalOpen}
        onClose={() => setIsCatalogModalOpen(false)}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span>Katalog Atribut {meta.label}</span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${meta.badgeCls}`}
            >
              {meta.catalogCategoryLabel}
            </span>
          </span>
        }
        subtitle="Atur kecepatan peningkatan +1 setiap N bulan (N bilangan bulat minimal 1)."
        maxWidthClass="md:max-w-2xl"
        footer={
          <div className="flex justify-end">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setIsCatalogModalOpen(false)}
            >
              Tutup
            </AppButton>
          </div>
        }
      >
        {/* Form Tambah / Edit Atribut */}
        <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 space-y-3">
          <div className="text-xs font-bold text-[var(--app-text)]">
            {editingAttr
              ? `Ubah Atribut: ${editingAttr.name}`
              : `Tambah Atribut (${meta.catalogCategoryLabel})`}
          </div>

          {attrFormError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 text-rose-500" />}>
              {attrFormError}
            </AppAlert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className={meta.allowGoalkeeperToggle ? 'sm:col-span-5' : 'sm:col-span-7'}>
              <label className="block text-xs text-[var(--app-text-muted)] mb-1">
                Nama Atribut
              </label>
              <input
                type="text"
                value={attrNameInput}
                onChange={(e) => setAttrNameInput(e.target.value)}
                placeholder={activeBranch === 'GYM' ? 'Contoh: Stamina' : 'Contoh: Finishing'}
                className={APP_INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs text-[var(--app-text-muted)] mb-1">
                +1 setiap N bulan
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={attrMonthsInput}
                onChange={(e) => setAttrMonthsInput(e.target.value)}
                className={APP_INPUT_CLS}
              />
            </div>
            {meta.allowGoalkeeperToggle && (
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-xs text-[var(--app-text)] min-h-[44px] sm:min-h-[40px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attrIsGkInput}
                    onChange={(e) => setAttrIsGkInput(e.target.checked)}
                    className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
                  />
                  <span>Kiper</span>
                </label>
              </div>
            )}
            <div className="sm:col-span-2 flex gap-1.5">
              <AppButton
                type="button"
                variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
                size="sm"
                onClick={handleSaveCatalogAttribute}
                className="flex-1"
              >
                {editingAttr ? 'Ubah' : 'Tambah'}
              </AppButton>
              {editingAttr && (
                <AppButton type="button" variant="outline" size="sm" onClick={resetAttrForm}>
                  Batal
                </AppButton>
              )}
            </div>
          </div>
        </div>

        {/* Cari & Reset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Cari atribut di katalog..."
              className={`${APP_INPUT_CLS} pl-9`}
            />
          </div>
          <AppButton
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setConfirmState({
                isOpen: true,
                type: 'RESET_CATALOG',
                title: `Kembalikan Katalog Bawaan ${meta.label}`,
                message: `Kembalikan daftar atribut ${meta.label} ke ${meta.defaultAttributes.length} atribut bawaan? Perubahan kustom di katalog ini akan tergantikan.`,
                confirmLabel: 'Kembalikan Bawaan',
                isDestructive: true,
              });
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset ke Bawaan</span>
          </AppButton>
        </div>

        {/* Tabel Katalog */}
        <div className="divide-y divide-[var(--app-border)] border border-[var(--app-border)] rounded-xl overflow-hidden">
          {filteredCatalog.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--app-text-muted)]">
              Tidak ada atribut yang cocok.
            </div>
          ) : (
            filteredCatalog.map((attr) => (
              <div
                key={attr.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[var(--app-surface-2)]/40 hover:bg-[var(--app-surface-2)] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-[var(--app-text)] truncate">
                    {attr.name}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${meta.badgeCls}`}
                  >
                    {meta.shortLabel}
                  </span>
                  {attr.isGoalkeeper && meta.allowGoalkeeperToggle && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shrink-0">
                      Kiper
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-xs ${meta.accentTextCls} font-semibold mr-1 tabular-nums`}
                  >
                    +1 / {attr.monthsPerPoint} bln
                  </span>
                  <button
                    type="button"
                    onClick={() => startEditAttr(attr)}
                    aria-label={`Ubah ${attr.name}`}
                    className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-secondary)] cursor-pointer"
                    title="Ubah"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCatalogAttribute(attr.id)}
                    aria-label={`Hapus ${attr.name}`}
                    className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg bg-[var(--app-surface)] hover:bg-rose-500/10 border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    title="Hapus"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </ResponsiveModal>

      {/* Modal Pasang / Edit Pemain di Slot */}
      <ResponsiveModal
        isOpen={Boolean(assignTarget)}
        onClose={() => {
          setAssignTarget(null);
          setEditingAssignment(null);
        }}
        title={
          assignTarget
            ? editingAssignment
              ? `Edit Slot — ${assignTarget.level.name} Slot #${assignTarget.slotIndex}`
              : `Pasang Pemain — ${assignTarget.level.name} Slot #${assignTarget.slotIndex}`
            : ''
        }
        subtitle={
          editingAssignment
            ? 'Ubah target latihan, kecepatan/durasi, atau tanggal mulai tanpa mencabut pemain.'
            : `${meta.label} • Pilih dari seluruh pemain di skuad (tanpa batas usia).`
        }
        maxWidthClass="md:max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => {
                setAssignTarget(null);
                setEditingAssignment(null);
              }}
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant={
                !editingAssignment && activePlayerConflict
                  ? 'outline'
                  : activeBranch === 'GYM'
                  ? 'secondary'
                  : 'primary'
              }
              onClick={handleConfirmAssignPlayer}
            >
              {editingAssignment ? (
                <>
                  <Save className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Pasang ke Slot</span>
                </>
              )}
            </AppButton>
          </div>
        }
      >
        {assignTarget && (
          <>
            {assignModalError && (
              <AppAlert
                tone="danger"
                icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
              >
                {assignModalError}
              </AppAlert>
            )}

            {/* Pemain */}
            {editingAssignment ? (
              <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    Pemain di Slot
                  </div>
                  <div className="text-sm font-bold text-[var(--app-text)] mt-0.5">
                    {editingAssignment.playerName}
                  </div>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                  {editingAssignment.playerPosition}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
                  Pilih Pemain
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Cari nama, posisi, atau kategori pemain..."
                    className={`${APP_INPUT_CLS} pl-9`}
                  />
                </div>

                <div className="max-h-44 overflow-y-auto border border-[var(--app-border)] rounded-xl divide-y divide-[var(--app-border)] bg-[var(--app-surface-2)]">
                  {filteredPlayersForAssign.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[var(--app-text-muted)]">
                      Tidak ada pemain yang sesuai.
                    </div>
                  ) : (
                    filteredPlayersForAssign.map((p) => {
                      const isSelected = selectedPlayerId === p.id;
                      const loc = playerSlotLocationMap.get(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPlayerId(p.id);
                            setAssignModalError(null);
                          }}
                          className={`w-full min-h-[44px] sm:min-h-[38px] text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected
                              ? meta.selectActiveCls
                              : 'hover:bg-[var(--app-surface-hover)] text-[var(--app-text)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-secondary)] shrink-0">
                              {p.position}
                            </span>
                            <span className="font-semibold truncate">{p.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {loc && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                Di {loc.shortBranchLabel}
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--app-text-muted)]">
                              {getCategoryLabel(p.category)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {activePlayerConflict && (
                  <AppAlert
                    tone="warning"
                    icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
                  >
                    <div className="space-y-2">
                      <div>
                        Pemain sudah ada di{' '}
                        <strong>
                          {activePlayerConflict.branchLabel},{' '}
                          {activePlayerConflict.levelName}, Slot{' '}
                          {activePlayerConflict.assignment.slotIndex}
                        </strong>
                        . Aturan &quot;Satu pemain hanya boleh di satu slot&quot; sedang
                        aktif.
                      </div>
                      <AppButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={requestMovePlayerHere}
                        className="w-full"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Pindahkan ke sini</span>
                      </AppButton>
                    </div>
                  </AppAlert>
                )}
              </div>
            )}

            {/* Jenis Latihan */}
            {meta.allowPositionAndOther ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
                  Jenis Latihan
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-[var(--app-surface-2)] p-1 rounded-xl border border-[var(--app-border)]">
                  {(['ATTRIBUTE', 'POSITION', 'OTHER'] as TrainingCampTrainingType[]).map(
                    (typeKey) => (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => {
                          setSlotTrainingType(typeKey);
                          setAssignModalError(null);
                        }}
                        className={`min-h-[40px] py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          slotTrainingType === typeKey
                            ? meta.tabActiveCls
                            : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                        }`}
                      >
                        {getTrainingTypeLabel(typeKey)}
                      </button>
                    )
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3.5 py-2.5">
                <span className="text-[var(--app-text-muted)]">Jenis Latihan Gym</span>
                <span className={`font-bold ${meta.accentTextCls}`}>
                  Atribut ({meta.catalogCategoryLabel})
                </span>
              </div>
            )}

            {/* Detail per Jenis Latihan */}
            {(!meta.allowPositionAndOther || slotTrainingType === 'ATTRIBUTE') && (
              <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--app-text-secondary)]">
                    Pilih Atribut ({meta.catalogCategoryLabel})
                  </label>
                  <div className="flex items-center gap-1 bg-[var(--app-surface)] p-0.5 rounded-lg border border-[var(--app-border)]">
                    <button
                      type="button"
                      onClick={() => setAttrInputMode('CATALOG')}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        attrInputMode === 'CATALOG'
                          ? meta.tabActiveCls
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      Dari Katalog
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttrInputMode('CUSTOM')}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        attrInputMode === 'CUSTOM'
                          ? meta.tabActiveCls
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      Ketik sendiri
                    </button>
                  </div>
                </div>

                {attrInputMode === 'CATALOG' ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={slotAttrSearch}
                        onChange={(e) => setSlotAttrSearch(e.target.value)}
                        placeholder={`Cari atribut ${meta.shortLabel}...`}
                        className={`${APP_INPUT_CLS} pl-9`}
                      />
                    </div>

                    <div className="max-h-36 overflow-y-auto border border-[var(--app-border)] rounded-xl divide-y divide-[var(--app-border)] bg-[var(--app-surface)]">
                      {filteredSlotCatalog.length === 0 ? (
                        <div className="p-3 text-center text-xs text-[var(--app-text-muted)]">
                          {facility.attributeCatalog.length === 0
                            ? 'Katalog kosong — pilih "Ketik sendiri".'
                            : 'Tidak ada atribut yang cocok.'}
                        </div>
                      ) : (
                        filteredSlotCatalog.map((attr) => {
                          const active = selectedCatalogAttrId === attr.id;
                          return (
                            <button
                              key={attr.id}
                              type="button"
                              onClick={() => {
                                setSelectedCatalogAttrId(attr.id);
                                setSlotMonthsPerPointInput(String(attr.monthsPerPoint));
                                setAssignModalError(null);
                              }}
                              className={`w-full min-h-[40px] text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                active
                                  ? meta.selectActiveCls
                                  : 'text-[var(--app-text)] hover:bg-[var(--app-surface-2)]'
                              }`}
                            >
                              <span className="truncate">
                                {attr.name}
                                {attr.isGoalkeeper && meta.allowGoalkeeperToggle
                                  ? ' (Kiper)'
                                  : ''}
                              </span>
                              <span className="text-xs text-[var(--app-text-muted)] shrink-0 tabular-nums">
                                +1 / {attr.monthsPerPoint} bln
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={customAttrName}
                      onChange={(e) => setCustomAttrName(e.target.value)}
                      placeholder={
                        activeBranch === 'GYM'
                          ? 'Ketik nama atribut fisik...'
                          : 'Ketik nama atribut...'
                      }
                      className={APP_INPUT_CLS}
                    />
                    {otherBranchCatalogMatch && (
                      <div className="bg-sky-500/10 border border-sky-500/35 text-sky-900 dark:text-sky-200 px-3 py-2 rounded-lg text-xs flex items-start gap-2">
                        <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                        <span>
                          Petunjuk: Atribut &quot;{otherBranchCatalogMatch.name}&quot;
                          tersedia di katalog {meta.otherBranchLabel} (
                          {meta.otherCatalogCategoryLabel}). Anda tetap bisa menggunakannya
                          di sini.
                        </span>
                      </div>
                    )}
                    <label className="flex items-center gap-2 text-xs text-[var(--app-text)] cursor-pointer select-none min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={saveCustomAttrToCatalog}
                        onChange={(e) => setSaveCustomAttrToCatalog(e.target.checked)}
                        className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
                      />
                      <span>Simpan ke katalog {meta.shortLabel}</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      +1 setiap N bulan (khusus slot ini)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={slotMonthsPerPointInput}
                      onChange={(e) => setSlotMonthsPerPointInput(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Nilai atribut sekarang
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={initialAttrValueInput}
                      onChange={(e) => setInitialAttrValueInput(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            )}

            {meta.allowPositionAndOther && slotTrainingType === 'POSITION' && (
              <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                    Daftar Cepat Posisi
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_POSITIONS.map((pos) => {
                      const active = positionInput.trim().toUpperCase() === pos;
                      return (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setPositionInput(pos)}
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] border-[var(--club-primary)]'
                              : 'bg-[var(--app-surface)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:border-[var(--club-primary-border)]'
                          }`}
                        >
                          {pos}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Posisi target
                    </label>
                    <input
                      type="text"
                      value={positionInput}
                      onChange={(e) => setPositionInput(e.target.value)}
                      placeholder="Contoh: CAM atau ketik sendiri"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Lama latihan (bulan)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={durationMonthsInput}
                      onChange={(e) => setDurationMonthsInput(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            )}

            {meta.allowPositionAndOther && slotTrainingType === 'OTHER' && (
              <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Nama latihan
                    </label>
                    <input
                      type="text"
                      value={otherTrainingNameInput}
                      onChange={(e) => setOtherTrainingNameInput(e.target.value)}
                      placeholder="Contoh: Weak Foot / Skill Moves / PlayStyle"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      Lama (bulan)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={durationMonthsInput}
                      onChange={(e) => setDurationMonthsInput(e.target.value)}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                    Catatan (opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={otherNotesInput}
                    onChange={(e) => setOtherNotesInput(e.target.value)}
                    placeholder="Catatan tambahan untuk latihan ini..."
                    className={`${APP_TEXTAREA_CLS} resize-none`}
                  />
                </div>
              </div>
            )}

            {/* Tanggal Mulai */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                Tanggal mulai
              </label>
              <DatePicker
                value={startDateInput}
                onChange={(iso) => setStartDateInput(iso)}
                clearable={false}
                accent={activeBranch === 'GYM' ? 'cyan' : 'emerald'}
                size="sm"
                label="Tanggal mulai latihan"
                ariaLabel="Tanggal mulai"
              />
            </div>

            {/* Peringatan Edit jika hasil baru < yang sudah diterapkan */}
            {editingAssignment && editPreviewProgress?.hasAppliedMismatchWarning && (
              <AppAlert
                tone="warning"
                icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
              >
                {editPreviewProgress.trainingType === 'ATTRIBUTE'
                  ? `Perhatian: Dengan pengaturan ini perkiraan hasil (+${editPreviewProgress.effectiveTotalDue}) lebih kecil dari poin yang sudah diterapkan di game (+${editingAssignment.appliedPoints}). Nilai yang sudah diterapkan tidak akan dikurangi otomatis.`
                  : `Perhatian: Slot ini sudah ditandai diterapkan di game, namun dengan pengaturan ini progres (${editPreviewProgress.monthsElapsed}/${editPreviewProgress.targetDurationMonths} bulan) belum selesai. Status diterapkan tidak akan dihapus otomatis.`}
              </AppAlert>
            )}
          </>
        )}
      </ResponsiveModal>

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmAction}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
      />
    </div>
  );
};
