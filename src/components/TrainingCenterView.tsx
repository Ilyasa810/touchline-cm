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
import { useT } from '../context/LanguageContext';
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

type Translator = (key: string, params?: Record<string, string | number>) => string;

function getLevelHistoryColumns(t: Translator): ColumnDef[] {
  return [
    { id: 'level', label: t('trainingCenter.columns.level'), locked: true },
    { id: 'slots', label: t('trainingCenter.columns.slotCount') },
    { id: 'cost', label: t('trainingCenter.columns.costPaid') },
    { id: 'date', label: t('trainingCenter.columns.gameDate') },
    { id: 'season', label: t('trainingCenter.columns.season') },
  ];
}

function getSlotHistoryColumns(t: Translator): ColumnDef[] {
  return [
    { id: 'slot', label: t('trainingCenter.columns.slot') },
    { id: 'player', label: t('trainingCenter.columns.player'), locked: true },
    { id: 'type', label: t('trainingCenter.columns.type') },
    { id: 'training', label: t('trainingCenter.columns.training') },
    { id: 'speed', label: t('trainingCenter.columns.speedOrDuration') },
    { id: 'period', label: t('trainingCenter.columns.period') },
    { id: 'result', label: t('trainingCenter.columns.result') },
    { id: 'applied', label: t('trainingCenter.columns.applied') },
  ];
}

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

interface BranchMetaConfig {
  branch: TrainingCenterBranch;
  labelKey: string;
  shortLabelKey: string;
  catalogCategoryLabelKey: string;
  otherCatalogCategoryLabelKey: string;
  otherBranchLabelKey: string;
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

interface BranchMeta extends BranchMetaConfig {
  label: string;
  shortLabel: string;
  catalogCategoryLabel: string;
  otherCatalogCategoryLabel: string;
  otherBranchLabel: string;
}

const BRANCH_META: Record<TrainingCenterBranch, BranchMetaConfig> = {
  CAMP: {
    branch: 'CAMP',
    labelKey: 'trainingCenter.branch.trainingCamp',
    shortLabelKey: 'trainingCenter.branch.camp',
    catalogCategoryLabelKey: 'trainingCenter.catalog.technicalMentalGk',
    otherCatalogCategoryLabelKey: 'trainingCenter.catalog.physicalAttributes',
    otherBranchLabelKey: 'trainingCenter.branch.gym',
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
    labelKey: 'trainingCenter.branch.gym',
    shortLabelKey: 'trainingCenter.branch.gym',
    catalogCategoryLabelKey: 'trainingCenter.catalog.physicalAttributes',
    otherCatalogCategoryLabelKey: 'trainingCenter.catalog.technicalMentalGk',
    otherBranchLabelKey: 'trainingCenter.branch.trainingCamp',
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

function resolveBranchMeta(
  t: Translator
): Record<TrainingCenterBranch, BranchMeta> {
  const resolve = (config: BranchMetaConfig): BranchMeta => ({
    ...config,
    label: t(config.labelKey),
    shortLabel: t(config.shortLabelKey),
    catalogCategoryLabel: t(config.catalogCategoryLabelKey),
    otherCatalogCategoryLabel: t(config.otherCatalogCategoryLabelKey),
    otherBranchLabel: t(config.otherBranchLabelKey),
  });
  return {
    CAMP: resolve(BRANCH_META.CAMP),
    GYM: resolve(BRANCH_META.GYM),
  };
}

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

function getTrainingTypeLabel(
  t: Translator,
  type?: TrainingCampTrainingType
): string {
  if (type === 'POSITION') return t('trainingCenter.trainingType.position');
  if (type === 'OTHER') return t('trainingCenter.trainingType.other');
  return t('trainingCenter.trainingType.attribute');
}

function getCategoryLabel(t: Translator, category: string): string {
  if (category === 'FIRST_TEAM') return t('squad.categoryFirstTeam');
  if (category === 'U21') return t('squad.categoryU21');
  if (category === 'ACADEMY') return t('squad.categoryAcademy');
  return category;
}

function formatPendingCopyLine(
  t: Translator,
  assignment: TrainingCampAssignment,
  progress: ComputedSlotProgress,
  levels: TrainingCampLevel[]
): string {
  const lvl = levels.find((l) => l.id === assignment.levelId);
  const lvlLabel = lvl
    ? lvl.name
    : t('trainingCenter.defaultLevelName', {
        number: assignment.levelNumber,
      });
  if (progress.trainingType === 'POSITION') {
    return t('trainingCenter.pendingLine.position', {
      player: assignment.playerName,
      position: assignment.playerPosition,
      attribute: assignment.attributeName,
      elapsed: progress.monthsElapsed,
      target: progress.targetDurationMonths,
      level: lvlLabel,
      slot: assignment.slotIndex,
    });
  }
  if (progress.trainingType === 'OTHER') {
    const params = {
      player: assignment.playerName,
      position: assignment.playerPosition,
      attribute: assignment.attributeName,
      elapsed: progress.monthsElapsed,
      target: progress.targetDurationMonths,
      level: lvlLabel,
      slot: assignment.slotIndex,
    };
    if (assignment.notes) {
      return t('trainingCenter.pendingLine.otherWithNote', {
        ...params,
        note: assignment.notes,
      });
    }
    return t('trainingCenter.pendingLine.other', params);
  }
  return t('trainingCenter.pendingLine.attribute', {
    player: assignment.playerName,
    position: assignment.playerPosition,
    attribute: assignment.attributeName,
    points: progress.pendingToApply,
    level: lvlLabel,
    slot: assignment.slotIndex,
  });
}

function buildSlotHistoryRecord(
  t: Translator,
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
      ? t('trainingCenter.result.positionComplete', {
          attribute: assignment.attributeName,
          elapsed: progress.monthsElapsed,
          target: progress.targetDurationMonths,
        })
      : t('trainingCenter.result.incomplete', {
          elapsed: progress.monthsElapsed,
          target: progress.targetDurationMonths,
        });
  } else if (progress.trainingType === 'OTHER') {
    resultLabel = progress.isCompleted
      ? t('trainingCenter.result.otherComplete', {
          elapsed: progress.monthsElapsed,
          target: progress.targetDurationMonths,
        })
      : t('trainingCenter.result.incomplete', {
          elapsed: progress.monthsElapsed,
          target: progress.targetDurationMonths,
        });
  } else {
    resultLabel = `${assignment.initialValue} → ${progress.estimatedCurrentValue} (+${progress.effectiveTotalDue})`;
  }

  return {
    id: `${idPrefix}_hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    levelId: assignment.levelId,
    levelNumber: assignment.levelNumber,
    levelName:
      lvl?.name ||
      t('trainingCenter.defaultLevelName', {
        number: assignment.levelNumber,
      }),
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
  const t = useT();
  const branchMetaMap = useMemo(() => resolveBranchMeta(t), [t]);
  const [activeSubTab, setActiveSubTab] = useState<'TRAINING_CAMP' | 'GYM'>('TRAINING_CAMP');
  const activeBranch: TrainingCenterBranch =
    activeSubTab === 'GYM' ? 'GYM' : 'CAMP';
  const meta = branchMetaMap[activeBranch];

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
    confirmLabel: t('common.confirm'),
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
      const bMeta = branchMetaMap[branch];
      for (const a of slice.assignments) {
        if (!map.has(a.playerId)) {
          const lvl = slice.levels.find((l) => l.id === a.levelId);
          map.set(a.playerId, {
            branch,
            branchLabel: bMeta.label,
            shortBranchLabel: bMeta.shortLabel,
            assignment: a,
            levelName:
              lvl?.name ||
              t('trainingCenter.defaultLevelName', {
                number: a.levelNumber,
              }),
          });
        }
      }
    };

    registerBranch('CAMP', campSlice);
    registerBranch('GYM', gymSlice);
    return map;
  }, [branchMetaMap, data, campSlice, gymSlice, t]);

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
            levelName:
              lvl?.name ||
              t('trainingCenter.defaultLevelName', {
                number: a.levelNumber,
              }),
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
  }, [data, campSlice, gymSlice, t]);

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
      t('trainingCenter.toast.gameDateUpdated')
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
          t,
        });
        onEventInboxUpdated?.(
          res.unreadCount,
          res.generatedEvents.length,
          res.inboxData,
          res.unexpectedData
        );
        if (res.generatedEvents.length > 0) {
          showTempSuccess(
            t('trainingCenter.toast.gameDateUpdatedWithEvents', {
              count: res.generatedEvents.length,
            })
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
        ? t('trainingCenter.toast.onePlayerEnabled')
        : t('trainingCenter.toast.onePlayerDisabled')
    );
  };

  const handleSaveCurrencyAndCap = () => {
    if (!data) return;
    const cleanCurrency = currencyDraft.trim() || '€';
    let parsedCap: number | null = null;
    if (capDraft.trim() !== '') {
      const n = Number(capDraft.trim());
      if (isNaN(n) || n < 1 || !Number.isInteger(n)) {
        setError(t('trainingCenter.validation.attributeCapInvalid'));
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
      t('trainingCenter.toast.settingsSaved')
    );
  };

  // Handlers Level & Preset (Berlaku pada activeBranch)
  const openAddLevelModal = () => {
    setEditingLevel(null);
    const nextNum = (facility?.levels.length || 0) + 1;
    setLevelNameInput(t('trainingCenter.defaultLevelName', { number: nextNum }));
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
      setLevelModalError(t('trainingCenter.validation.levelNameRequired'));
      return;
    }

    const slotCount = Number(levelSlotCountInput);
    if (!Number.isInteger(slotCount) || slotCount < 1) {
      setLevelModalError(t('trainingCenter.validation.slotCountInvalid'));
      return;
    }

    const unlockCost = Number(levelUnlockCostInput);
    if (isNaN(unlockCost) || unlockCost < 0) {
      setLevelModalError(t('trainingCenter.validation.unlockCostInvalid'));
      return;
    }

    let recurringCost: number | null = null;
    if (levelRecurringCostInput.trim() !== '') {
      const rc = Number(levelRecurringCostInput.trim());
      if (isNaN(rc) || rc < 0) {
        setLevelModalError(t('trainingCenter.validation.recurringCostInvalid'));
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
          t('trainingCenter.validation.slotDecreaseBlocked', {
            slot: maxOccupiedSlot,
            count: slotCount,
          })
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
        t('trainingCenter.toast.levelUpdated', { name: cleanName })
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
        t('trainingCenter.toast.levelAdded', { name: cleanName })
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
        t('trainingCenter.error.levelOrderLocked')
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
      t('trainingCenter.toast.levelMoved', { name: currentLvl.name })
    );
  };

  const requestDeleteLevel = (lvl: TrainingCampLevel) => {
    if (!facility) return;
    if (unlockedLevelIds.has(lvl.id)) {
      setError(
        t('trainingCenter.error.levelAlreadyUnlocked', { name: lvl.name })
      );
      return;
    }
    setConfirmState({
      isOpen: true,
      type: 'DELETE_LEVEL',
      targetLevel: lvl,
      title: t('trainingCenter.confirm.deleteLevelTitle', {
        branch: meta.label,
      }),
      message: t('trainingCenter.confirm.deleteLevelMessage', {
        name: lvl.name,
        slots: lvl.slotCount,
      }),
      confirmLabel: t('trainingCenter.confirm.deleteLevelConfirm'),
      isDestructive: true,
    });
  };

  const requestApplyPreset = (presetType: 'PRESET_BIG' | 'PRESET_SMALL') => {
    if (!facility) return;
    if (facility.assignments.length > 0) {
      setError(t('trainingCenter.error.presetPlayersAssigned'));
      return;
    }
    const label =
      presetType === 'PRESET_BIG'
        ? t('trainingCenter.preset.big')
        : t('trainingCenter.preset.small');
    setConfirmState({
      isOpen: true,
      type: presetType,
      title: t('trainingCenter.confirm.applyPresetTitle', { preset: label }),
      message:
        facility.levelUnlockHistory.length > 0
          ? t('trainingCenter.confirm.applyPresetResetMessage', {
              preset: label,
            })
          : t('trainingCenter.confirm.applyPresetMessage', { preset: label }),
      confirmLabel: t('trainingCenter.confirm.applyPresetConfirm'),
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
      title: t('trainingCenter.confirm.unlockTitle', {
        name: lvl.name,
        branch: meta.label,
      }),
      message: t('trainingCenter.confirm.unlockMessage', {
        name: lvl.name,
        slots: lvl.slotCount,
        cost: formatTrainingCurrency(lvl.unlockCost, currency),
        date: data.settings.currentGameDate,
        season: currentSeason.seasonYear,
      }),
      confirmLabel: t('trainingCenter.confirm.unlockConfirm'),
      isDestructive: false,
    });
  };

  const requestCancelLastUnlock = () => {
    if (!data || !lastUnlockedRecord) return;
    if (!canCancelLastUnlock) {
      setError(
        t('trainingCenter.error.cancelUnlockSlotsNotEmpty', {
          level: lastUnlockedRecord.levelName,
        })
      );
      return;
    }
    setConfirmState({
      isOpen: true,
      type: 'CANCEL_LAST_UNLOCK',
      title: t('trainingCenter.confirm.cancelLastUnlockTitle'),
      message: t('trainingCenter.confirm.cancelLastUnlockMessage', {
        name: lastUnlockedRecord.levelName,
        cost: formatTrainingCurrency(
          lastUnlockedRecord.costPaid,
          data.settings.currency
        ),
        branch: meta.label,
      }),
      confirmLabel: t('trainingCenter.confirm.cancelLastUnlockConfirm'),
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
      setAttrFormError(t('trainingCenter.validation.attributeNameRequired'));
      return;
    }

    const months = Number(attrMonthsInput);
    if (!Number.isInteger(months) || months < 1) {
      setAttrFormError(t('trainingCenter.validation.monthsPerPointInvalid'));
      return;
    }

    const duplicate = facility.attributeCatalog.find(
      (a) =>
        a.name.toLowerCase() === cleanName.toLowerCase() &&
        (!editingAttr || a.id !== editingAttr.id)
    );
    if (duplicate) {
      setAttrFormError(
        t('trainingCenter.error.attributeDuplicate', {
          name: cleanName,
          branch: meta.label,
        })
      );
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
        t('trainingCenter.toast.attributeUpdated', { name: cleanName })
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
        t('trainingCenter.toast.attributeAdded', {
          name: cleanName,
          branch: meta.label,
        })
      );
    }
  };

  const handleDeleteCatalogAttribute = (attrId: string) => {
    if (!data || !facility) return;
    const nextCatalog = facility.attributeCatalog.filter((a) => a.id !== attrId);
    if (editingAttr?.id === attrId) resetAttrForm();
    persistData(
      withFacilitySlice(data, activeBranch, { attributeCatalog: nextCatalog }),
      t('trainingCenter.toast.attributeDeleted')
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
      setAssignModalError(t('trainingCenter.validation.startDateRequired'));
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
        setAssignModalError(t('trainingCenter.validation.monthsPerPointInvalid'));
        return null;
      }
      monthsPerPoint = n;

      if (attrInputMode === 'CATALOG') {
        const cat = facility.attributeCatalog.find(
          (a) => a.id === selectedCatalogAttrId
        );
        if (!cat) {
          setAssignModalError(
            t('trainingCenter.validation.catalogAttributeRequired')
          );
          return null;
        }
        trainingName = cat.name;
      } else {
        trainingName = customAttrName.trim();
        if (!trainingName) {
          setAssignModalError(
            t('trainingCenter.validation.attributeNameInputRequired')
          );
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
          t('trainingCenter.validation.initialValueInvalid')
        );
        return null;
      }
      initialVal = parsedInit;
    } else if (effectiveType === 'POSITION') {
      trainingName = positionInput.trim().toUpperCase();
      if (!trainingName) {
        setAssignModalError(t('trainingCenter.validation.positionRequired'));
        return null;
      }
      const dur = Number(durationMonthsInput);
      if (!Number.isInteger(dur) || dur < 1) {
        setAssignModalError(t('trainingCenter.validation.durationInvalid'));
        return null;
      }
      durationMonths = dur;
    } else {
      trainingName = otherTrainingNameInput.trim();
      if (!trainingName) {
        setAssignModalError(t('trainingCenter.validation.trainingNameRequired'));
        return null;
      }
      const dur = Number(durationMonthsInput);
      if (!Number.isInteger(dur) || dur < 1) {
        setAssignModalError(t('trainingCenter.validation.durationInvalid'));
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
      setAssignModalError(t('trainingCenter.validation.playerRequired'));
      return;
    }

    if (
      !editingAssignment &&
      existingPlayer &&
      data.settings.onePlayerPerSlot &&
      activePlayerConflict
    ) {
      setAssignModalError(
        t('trainingCenter.error.playerConflict', {
          branch: activePlayerConflict.branchLabel,
          level: activePlayerConflict.levelName,
          slot: activePlayerConflict.assignment.slotIndex,
        })
      );
      return;
    }

    const validated = validateSlotForm();
    if (!validated) return;

    const targetLevelName = assignTarget.level.name;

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
          ? t('trainingCenter.toast.slotUpdatedCatalogAdded', {
              level: targetLevelName,
              slot: assignTarget.slotIndex,
              attribute: validated.catalogAddedName,
            })
          : t('trainingCenter.toast.slotUpdated', {
              level: targetLevelName,
              slot: assignTarget.slotIndex,
            })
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
        ? t('trainingCenter.toast.playerAssignedCatalogAdded', {
            player: existingPlayer.name,
            level: targetLevelName,
            slot: assignTarget.slotIndex,
            attribute: validated.catalogAddedName,
          })
        : t('trainingCenter.toast.playerAssigned', {
            player: existingPlayer.name,
            level: targetLevelName,
            slot: assignTarget.slotIndex,
          })
    );
  };

  const requestMovePlayerHere = () => {
    if (!data || !assignTarget || !activePlayerConflict) return;
    const player = players.find((p) => p.id === selectedPlayerId);
    if (!player) {
      setAssignModalError(t('trainingCenter.validation.playerRequired'));
      return;
    }
    const validated = validateSlotForm();
    if (!validated) return;

    const oldLoc = t('trainingCenter.location', {
      branch: activePlayerConflict.branchLabel,
      level: activePlayerConflict.levelName,
      slot: activePlayerConflict.assignment.slotIndex,
    });
    const newLoc = t('trainingCenter.location', {
      branch: meta.label,
      level: assignTarget.level.name,
      slot: assignTarget.slotIndex,
    });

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
      title: t('trainingCenter.confirm.moveTitle', { player: player.name }),
      message: t('trainingCenter.confirm.moveMessage', {
        player: player.name,
        from: oldLoc,
        to: newLoc,
      }),
      confirmLabel: t('trainingCenter.confirm.moveConfirm'),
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
      t('trainingCenter.toast.attributeAppliedMarked')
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
        ? t('trainingCenter.toast.trainingAppliedMarked')
        : t('trainingCenter.toast.appliedStatusCancelled')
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
      detailSummary = t('trainingCenter.confirm.removeDetailAttribute', {
        months: progress.monthsElapsed,
        due: progress.effectiveTotalDue,
        attribute: assignment.attributeName,
        value: progress.estimatedCurrentValue,
      });
      pendingNote =
        progress.pendingToApply > 0
          ? t('trainingCenter.confirm.removePendingAttributeNote', {
              pending: progress.pendingToApply,
              attribute: assignment.attributeName,
            })
          : '';
    } else if (progress.trainingType === 'POSITION') {
      const statusTxt = progress.isCompleted
        ? t('trainingCenter.removeStatus.positionComplete', {
            attribute: assignment.attributeName,
          })
        : t('trainingCenter.removeStatus.progress', {
            elapsed: progress.monthsElapsed,
            target: progress.targetDurationMonths,
          });
      detailSummary = t('trainingCenter.confirm.removeDetailPosition', {
        attribute: assignment.attributeName,
        status: statusTxt,
      });
      pendingNote = progress.needsAction
        ? t('trainingCenter.confirm.removePendingPositionNote', {
            attribute: assignment.attributeName,
          })
        : '';
    } else {
      const statusTxt = progress.isCompleted
        ? t('trainingCenter.removeStatus.complete')
        : t('trainingCenter.removeStatus.progress', {
            elapsed: progress.monthsElapsed,
            target: progress.targetDurationMonths,
          });
      detailSummary = t('trainingCenter.confirm.removeDetailOther', {
        attribute: assignment.attributeName,
        status: statusTxt,
      });
      pendingNote = progress.needsAction
        ? t('trainingCenter.confirm.removePendingOtherNote', {
            attribute: assignment.attributeName,
          })
        : '';
    }

    setConfirmState({
      isOpen: true,
      type: 'REMOVE_PLAYER',
      targetAssignment: assignment,
      title: t('trainingCenter.confirm.removeTitle', {
        player: assignment.playerName,
      }),
      message: t('trainingCenter.confirm.removeMessage', {
        player: assignment.playerName,
        detail: detailSummary,
        pending: pendingNote,
      }),
      confirmLabel: t('trainingCenter.confirm.removeConfirm'),
      isDestructive: true,
    });
  };

  const handleCopyPendingList = async () => {
    if (!data || !facility || pendingItems.length === 0) return;
    const lines = pendingItems.map(({ assignment, progress }) =>
      formatPendingCopyLine(t, assignment, progress, facility.levels)
    );
    const text = `${t('trainingCenter.copy.pendingHeader', {
      branch: meta.label,
      date: data.settings.currentGameDate,
    })}\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPending(true);
      setTimeout(() => setCopiedPending(false), 2500);
    } catch {
      setError(t('trainingCenter.toast.copyFailed'));
    }
  };

  const handleCopyCombinedList = async () => {
    if (!data || !campSlice || !gymSlice || combinedPending.all.length === 0) return;
    const sections: string[] = [];

    if (combinedPending.camp.length > 0) {
      const campLines = combinedPending.camp.map(({ assignment, progress }) =>
        formatPendingCopyLine(t, assignment, progress, campSlice.levels)
      );
      sections.push(
        t('trainingCenter.copy.campSection', {
          body: campLines.join('\n'),
        })
      );
    }

    if (combinedPending.gym.length > 0) {
      const gymLines = combinedPending.gym.map(({ assignment, progress }) =>
        formatPendingCopyLine(t, assignment, progress, gymSlice.levels)
      );
      sections.push(
        t('trainingCenter.copy.gymSection', {
          body: gymLines.join('\n'),
        })
      );
    }

    const text = t('trainingCenter.copy.combinedHeader', {
      date: data.settings.currentGameDate,
      sections: sections.join('\n\n'),
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCombined(true);
      setTimeout(() => setCopiedCombined(false), 2500);
    } catch {
      setError(t('trainingCenter.toast.copyFailed'));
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
        t('trainingCenter.toast.levelUnlocked', {
          name: lvl.name,
          branch: meta.label,
        })
      );
      return;
    }

    if (confirmState.type === 'CANCEL_LAST_UNLOCK' && lastUnlockedRecord) {
      const nextHistory = facility.levelUnlockHistory.slice(0, -1);
      persistData(
        withFacilitySlice(data, activeBranch, {
          levelUnlockHistory: nextHistory,
        }),
        t('trainingCenter.toast.lastUnlockCancelled', {
          name: lastUnlockedRecord.levelName,
        })
      );
      return;
    }

    if (confirmState.type === 'REMOVE_PLAYER' && confirmState.targetAssignment) {
      const a = confirmState.targetAssignment;
      const historyRec = buildSlotHistoryRecord(
        t,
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
        t('trainingCenter.toast.playerRemoved', {
          player: a.playerName,
          branch: meta.label,
        })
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
      const sourceMeta = branchMetaMap[sourceBranch];
      const sourceSlice = getFacilitySlice(data, sourceBranch);

      const historyRec = buildSlotHistoryRecord(
        t,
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
        t('trainingCenter.toast.playerMoved', {
          player: player.name,
          branch: meta.label,
          level: targetLevel.name,
          slot: targetSlotIndex,
        })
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
        t('trainingCenter.toast.levelDeleted')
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
          ? t('trainingCenter.preset.bigApplied')
          : t('trainingCenter.preset.smallApplied')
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
        t('trainingCenter.toast.catalogReset', { branch: meta.label })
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
        getCategoryLabel(t, p.category).toLowerCase().includes(q)
    );
  }, [players, playerSearch, t]);

  const filteredSlotHistory = useMemo(() => {
    if (!facility) return [];
    if (historyLevelFilter === 'ALL') return facility.slotHistory;
    return facility.slotHistory.filter((h) => h.levelId === historyLevelFilter);
  }, [facility, historyLevelFilter]);

  const levelHistoryColumns = useMemo(() => getLevelHistoryColumns(t), [t]);
  const slotHistoryColumns = useMemo(() => getSlotHistoryColumns(t), [t]);
  const levelCols = useColumnVisibility('tc_levels', levelHistoryColumns);
  const slotCols = useColumnVisibility('tc_slots', slotHistoryColumns);
  const { density: tcDensity, setDensity: setTcDensity, isCompact: isTcCompact } =
    useTableDensity('training_center');

  if (loading) {
    return <WorkspaceSkeleton label={t('trainingCenter.loading.loading')} />;
  }

  if (!data || !facility) {
    return (
      <AppEmptyState
        icon={<AlertCircle className="w-6 h-6 text-rose-500" />}
        title={t('trainingCenter.loading.errorTitle')}
        description={error || t('trainingCenter.loading.errorDescription')}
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
        eyebrow={t('trainingCenter.hero.eyebrow', {
          club: currentSave.club,
          branch: meta.label,
        })}
        title={t('trainingCenter.hero.title')}
        subtitle={t('trainingCenter.hero.subtitle', {
          club: currentSave.club,
        })}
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
              <span>{t('trainingCenter.branch.trainingCamp')}</span>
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
              <span>{t('trainingCenter.branch.gym')}</span>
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
            label: t('trainingCenter.stats.spent', { branch: meta.shortLabel }),
            value: formatTrainingCurrency(totalSpent, currency),
            numericValue: totalSpent,
            formatValue: (v) => formatTrainingCurrency(v, currency),
            hint: t('trainingCenter.stats.spentHint', {
              count: facility.levelUnlockHistory.length,
            }),
            icon: <Coins className="w-4 h-4" />,
            tone: 'accent',
          },
          {
            label: t('trainingCenter.stats.levelSlots', {
              branch: meta.shortLabel,
            }),
            value: t('trainingCenter.stats.levelSlotsValue', {
              unlocked: unlockedLevelIds.size,
              levels: facility.levels.length,
              assigned: facility.assignments.length,
              open: totalOpenSlots,
            }),
            hint: t('trainingCenter.stats.emptySlotsHint', {
              count: Math.max(0, totalOpenSlots - facility.assignments.length),
            }),
            icon: <Users className="w-4 h-4" />,
          },
          {
            label: t('trainingCenter.stats.pending', {
              branch: meta.shortLabel,
            }),
            value: t('trainingCenter.stats.pendingValue', {
              count: pendingItems.length,
            }),
            numericValue: pendingItems.length,
            formatValue: (v) =>
              t('trainingCenter.stats.pendingValue', {
                count: Math.round(v),
              }),
            hint:
              totalPendingPoints > 0 && pendingNonAttributeCount > 0
                ? t('trainingCenter.stats.pendingHintBoth', {
                    points: totalPendingPoints,
                    count: pendingNonAttributeCount,
                  })
                : totalPendingPoints > 0
                ? t('trainingCenter.stats.pendingHintPoints', {
                    points: totalPendingPoints,
                  })
                : pendingNonAttributeCount > 0
                ? t('trainingCenter.stats.pendingHintCompleted', {
                    count: pendingNonAttributeCount,
                  })
                : t('trainingCenter.stats.pendingHintNone'),
            icon: <Sparkles className="w-4 h-4" />,
            tone: pendingItems.length > 0 ? 'warning' : 'success',
          },
        ]}
        belowStats={
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[var(--app-text-muted)]">
              {t('trainingCenter.settings.gameDateLabel')}:{' '}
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
                  <span>
                    {t('trainingCenter.copy.pendingCopied', {
                      branch: meta.shortLabel,
                    })}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>
                    {t('trainingCenter.copy.copyPendingList', {
                      branch: meta.shortLabel,
                    })}
                  </span>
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
              aria-label={t('trainingCenter.aria.closeError')}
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

      {/* Combined Summary: Needs applying today (Training Camp + Gym) */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-600 dark:text-amber-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--app-text)]">
                  {t('trainingCenter.pendingSection.title')}
                </h2>
                <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                  ({data.settings.currentGameDate})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                <span className="font-bold text-[var(--app-text)] tabular-nums">
                  {t('trainingCenter.stats.pendingValue', {
                    count: combinedPending.all.length,
                  })}
                </span>
                <span className="text-amber-700 dark:text-amber-300 font-semibold tabular-nums">
                  {combinedPending.totalPoints > 0 &&
                  combinedPending.totalCompletedNonAttr > 0
                    ? t('trainingCenter.pendingSection.summaryBoth', {
                        points: combinedPending.totalPoints,
                        count: combinedPending.totalCompletedNonAttr,
                      })
                    : combinedPending.totalPoints > 0
                    ? t('trainingCenter.pendingSection.summaryPoints', {
                        points: combinedPending.totalPoints,
                      })
                    : combinedPending.totalCompletedNonAttr > 0
                    ? t('trainingCenter.pendingSection.summaryCompleted', {
                        count: combinedPending.totalCompletedNonAttr,
                      })
                    : t('trainingCenter.pendingSection.summaryNone')}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border tabular-nums ${BRANCH_META.CAMP.badgeCls}`}
                >
                  {t('trainingCenter.pendingSection.campCount', {
                    count: combinedPending.camp.length,
                  })}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border tabular-nums ${BRANCH_META.GYM.badgeCls}`}
                >
                  {t('trainingCenter.pendingSection.gymCount', {
                    count: combinedPending.gym.length,
                  })}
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
                <span>{t('trainingCenter.copy.allCopied')}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{t('trainingCenter.copy.copyAll')}</span>
              </>
            )}
          </AppButton>
        </div>

        {combinedPending.all.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
            {combinedPending.all.map(({ branch, assignment, progress, levelName }) => {
              const bMeta = branchMetaMap[branch];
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
                        {t('trainingCenter.pendingSection.slotRef', {
                          level: levelName,
                          slot: assignment.slotIndex,
                        })}
                      </span>
                    </div>
                    <div className="text-xs text-amber-700 dark:text-amber-300 font-semibold mt-0.5 truncate tabular-nums">
                      {progress.trainingType === 'POSITION'
                        ? t('trainingCenter.pendingSection.itemPositionDone', {
                            attribute: assignment.attributeName,
                          })
                        : progress.trainingType === 'OTHER'
                        ? t('trainingCenter.pendingSection.itemOtherDone', {
                            attribute: assignment.attributeName,
                          })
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
                    title={t('trainingCenter.pendingSection.markAppliedTitle')}
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t('trainingCenter.pendingSection.apply')}</span>
                  </AppButton>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Shared Training Center Settings */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings className={`w-4 h-4 ${meta.accentIconCls}`} />
            <h2 className="text-sm font-bold text-[var(--app-text)]">
              {t('trainingCenter.settings.title')}
            </h2>
            {saving && (
              <Loader2 className={`w-3.5 h-3.5 animate-spin ${meta.accentIconCls}`} />
            )}
          </div>
          <span className="text-xs text-[var(--app-text-muted)]">
            {t('trainingCenter.settings.subtitle')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Current game date */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('trainingCenter.settings.gameDateLabel')}
            </label>
            <div className="space-y-2">
              <DatePicker
                value={data.settings.currentGameDate}
                onChange={handleGameDateChange}
                clearable={false}
                disabled={saving}
                accent={activeBranch === 'GYM' ? 'cyan' : 'emerald'}
                size="sm"
                label={t('trainingCenter.settings.gameDateLabel')}
                ariaLabel={t('trainingCenter.settings.gameDateLabel')}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAdvanceGameDateDays(1)}
                  title={t('trainingCenter.settings.advance1DayTitle')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  {t('trainingCenter.settings.advance1Day')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAdvanceGameDateDays(7)}
                  title={t('trainingCenter.settings.advance7DaysTitle')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  {t('trainingCenter.settings.advance7Days')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAdvanceGameDateOneMonth}
                  title={t('trainingCenter.settings.advance1MonthTitle')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  {t('trainingCenter.settings.advance1Month')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSetGameDateToday}
                  title={t('trainingCenter.settings.setTodayTitle')}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  {t('common.today')}
                </button>
              </div>
            </div>
          </div>

          {/* Toggle One player per slot only (Camp + Gym) */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--app-text-secondary)]">
              {t('trainingCenter.settings.onePlayerPerSlotLabel')}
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
              <span>
                {data.settings.onePlayerPerSlot
                  ? t('common.active')
                  : t('common.inactive')}
              </span>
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
              {t('trainingCenter.settings.currencyLabel')}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currencyDraft}
                onChange={(e) => setCurrencyDraft(e.target.value)}
                placeholder={t('trainingCenter.settings.currencyPlaceholder')}
                maxLength={6}
                className={APP_INPUT_CLS}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveCurrencyAndCap}
              >
                {t('common.save')}
              </AppButton>
            </div>
          </div>

          {/* Batas nilai atribut (opsional) */}
          <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 flex flex-col justify-between gap-2">
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
              {t('trainingCenter.settings.attributeCapLabel')}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={capDraft}
                onChange={(e) => setCapDraft(e.target.value)}
                placeholder={t('trainingCenter.settings.attributeCapPlaceholder')}
                className={APP_INPUT_CLS}
              />
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveCurrencyAndCap}
              >
                {t('common.save')}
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
                {t('trainingCenter.preset.big')}
              </AppButton>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => requestApplyPreset('PRESET_SMALL')}
              >
                {t('trainingCenter.preset.small')}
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
              {t('trainingCenter.toolbar.catalogButton', {
                branch: meta.shortLabel,
                count: facility.attributeCatalog.length,
              })}
            </span>
          </AppButton>
          <AppButton
            type="button"
            variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
            size="sm"
            onClick={openAddLevelModal}
          >
            <Plus className="w-4 h-4" />
            <span>{t('trainingCenter.toolbar.addLevel')}</span>
          </AppButton>
        </div>
      </div>

      {/* Level & Slot List */}
      <div className="space-y-4">
        {facility.levels.length === 0 ? (
          <AppEmptyState
            icon={<Dumbbell className="w-6 h-6" />}
            title={t('trainingCenter.empty.noLevelsTitle', {
              branch: meta.label,
            })}
            description={t('trainingCenter.empty.noLevelsDescription')}
            action={
              <AppButton
                type="button"
                variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
                onClick={openAddLevelModal}
              >
                <Plus className="w-4 h-4" />
                <span>{t('trainingCenter.empty.addFirstLevel')}</span>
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
                        {isUnlocked
                          ? t('trainingCenter.status.unlocked')
                          : t('trainingCenter.status.locked')}
                      </span>
                      <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                        •{' '}
                        {t('trainingCenter.level.slotsFilled', {
                          slots: level.slotCount,
                          filled: levelAssignments.length,
                        })}
                      </span>
                      <span className="text-xs font-semibold text-[var(--app-text-secondary)] tabular-nums">
                        •{' '}
                        {t('trainingCenter.level.unlockCost', {
                          amount: formatTrainingCurrency(level.unlockCost, currency),
                        })}
                      </span>
                      {level.recurringCost !== null &&
                        level.recurringCost !== undefined && (
                          <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                            •{' '}
                            {t('trainingCenter.level.recurring', {
                              amount: formatTrainingCurrency(
                                level.recurringCost,
                                currency
                              ),
                              period:
                                level.recurringPeriod === 'YEARLY'
                                  ? t('trainingCenter.level.periodYear')
                                  : t('trainingCenter.level.periodMonth'),
                            })}
                          </span>
                        )}
                    </div>

                    {hasCheaperOrEqualPriceWarning && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('trainingCenter.level.priceWarning')}</span>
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
                          ? t('trainingCenter.level.moveUp')
                          : t('trainingCenter.level.cannotMoveUp')
                      }
                      title={
                        canMoveUp
                          ? t('trainingCenter.level.moveUp')
                          : t('trainingCenter.level.cannotMoveUp')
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
                          ? t('trainingCenter.level.moveDown')
                          : t('trainingCenter.level.cannotMoveDown')
                      }
                      title={
                        canMoveDown
                          ? t('trainingCenter.level.moveDown')
                          : t('trainingCenter.level.cannotMoveDown')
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
                      aria-label={t('trainingCenter.level.edit')}
                      title={t('trainingCenter.level.edit')}
                      className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] border border-[var(--app-border)] transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {!isUnlocked && (
                      <button
                        type="button"
                        onClick={() => requestDeleteLevel(level)}
                        aria-label={t('trainingCenter.level.delete')}
                        title={t('trainingCenter.level.delete')}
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
                            <span>{t('trainingCenter.level.unlock')}</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>
                              {t('trainingCenter.level.unlockFirst', {
                                name: prevLevel?.name ?? '',
                              })}
                            </span>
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
                      {t('trainingCenter.level.lockedSlotsNote', {
                        slots: level.slotCount,
                      })}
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
                                {t('trainingCenter.slot.label', {
                                  slot: slotIndex,
                                })}
                              </div>
                              <div className="text-xs text-[var(--app-text-muted)] mt-0.5">
                                {t('trainingCenter.slot.emptyReady')}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openAssignModal(level, slotIndex)}
                              className={`${meta.emptySlotBtnCls} min-h-[44px] sm:min-h-[38px] text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0`}
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>{t('trainingCenter.slot.assignPlayer')}</span>
                            </button>
                          </div>
                        );
                      }

                      const progress = computeSlotProgress(
                        assignment,
                        data.settings.currentGameDate,
                        data.settings.attributeCap
                      );
                      const typeLabel = getTrainingTypeLabel(
                        t,
                        progress.trainingType
                      );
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
                                  {t('trainingCenter.slot.label', {
                                    slot: slotIndex,
                                  })}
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
                                      {t('trainingCenter.slot.reachedCap')}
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
                                    {t('trainingCenter.slot.attributeRate', {
                                      months: assignment.monthsPerPoint,
                                    })}
                                  </span>
                                </div>
                              ) : progress.trainingType === 'POSITION' ? (
                                <div className="text-xs text-indigo-700 dark:text-indigo-300 font-semibold mt-0.5 tabular-nums">
                                  {t('trainingCenter.slot.positionPrefix')}{' '}
                                  {assignment.attributeName}{' '}
                                  <span className="text-[var(--app-text-muted)] font-normal">
                                    {t('trainingCenter.slot.targetMonths', {
                                      months: progress.targetDurationMonths,
                                    })}
                                  </span>
                                </div>
                              ) : (
                                <div className="text-xs text-purple-700 dark:text-purple-300 font-semibold mt-0.5 tabular-nums">
                                  {assignment.attributeName}{' '}
                                  <span className="text-[var(--app-text-muted)] font-normal">
                                    {t('trainingCenter.slot.targetMonths', {
                                      months: progress.targetDurationMonths,
                                    })}
                                  </span>
                                </div>
                              )}
                              {progress.trainingType === 'OTHER' && assignment.notes && (
                                <div className="text-xs text-[var(--app-text-muted)] mt-1 italic break-words">
                                  {t('trainingCenter.slot.notes', {
                                    notes: assignment.notes,
                                  })}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditSlotModal(level, assignment)}
                                aria-label={t('trainingCenter.slot.editTraining')}
                                title={t('trainingCenter.slot.editTraining')}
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
                                <span className="hidden sm:inline">
                                  {t('trainingCenter.slot.removePlayer')}
                                </span>
                                <span className="sm:hidden">
                                  {t('trainingCenter.slot.removeShort')}
                                </span>
                              </button>
                            </div>
                          </div>

                          {/* Peringatan jika hasil baru lebih kecil dari yang sudah diterapkan */}
                          {progress.hasAppliedMismatchWarning && (
                            <div className="bg-amber-500/10 border border-amber-500/40 text-amber-900 dark:text-amber-200 px-3 py-2 rounded-xl text-xs flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                              <span>
                                {progress.trainingType === 'ATTRIBUTE'
                                  ? t('trainingCenter.slot.mismatchAttribute', {
                                      due: progress.effectiveTotalDue,
                                      applied: assignment.appliedPoints,
                                    })
                                  : t('trainingCenter.slot.mismatchCompletion', {
                                      elapsed: progress.monthsElapsed,
                                      target: progress.targetDurationMonths,
                                    })}
                              </span>
                            </div>
                          )}

                          {/* Training type specific content */}
                          {progress.trainingType === 'ATTRIBUTE' ? (
                            <>
                              <div className="grid grid-cols-3 gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg p-2.5 text-center tabular-nums">
                                <div>
                                  <div className="text-[11px] text-[var(--app-text-muted)]">
                                    {t('trainingCenter.slot.initialValue')}
                                  </div>
                                  <div className="text-xs font-bold text-[var(--app-text-secondary)] mt-0.5">
                                    {assignment.initialValue}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--app-text-muted)]">
                                    {t('trainingCenter.slot.monthsElapsed')}
                                  </div>
                                  <div className="text-xs font-bold text-[var(--app-text)] mt-0.5">
                                    {t('trainingCenter.slot.monthsShort', {
                                      months: progress.monthsElapsed,
                                    })}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] text-[var(--app-text-muted)]">
                                    {t('trainingCenter.slot.estimatedCurrent')}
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
                                <span>
                                  {t('trainingCenter.slot.startDate', {
                                    date: assignment.startDate,
                                  })}
                                </span>
                                <span>
                                  {t('trainingCenter.slot.alreadyApplied', {
                                    points: assignment.appliedPoints,
                                  })}
                                </span>
                              </div>

                              {progress.pendingToApply > 0 ? (
                                <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                                    {t('trainingCenter.slot.needsApplying', {
                                      pending: progress.pendingToApply,
                                      attribute: assignment.attributeName,
                                    })}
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
                                    <span>{t('trainingCenter.slot.markApplied')}</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="text-xs text-[var(--app-text-muted)] flex items-center gap-1.5 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-2">
                                  <CheckCircle2
                                    className={`w-3.5 h-3.5 ${meta.accentTextCls} shrink-0`}
                                  />
                                  <span>
                                    {progress.effectiveTotalDue > 0
                                      ? t('trainingCenter.slot.allDueApplied')
                                      : t('trainingCenter.slot.noDueIncrease')}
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
                                  label={t('trainingCenter.slot.trainingProgress')}
                                  rightLabel={t(
                                    'trainingCenter.slot.progressRightLabel',
                                    {
                                      elapsed: progress.monthsElapsed,
                                      target: progress.targetDurationMonths,
                                      pct,
                                    }
                                  )}
                                />
                              </div>

                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--app-text-muted)] tabular-nums">
                                <span>
                                  {t('trainingCenter.slot.startDate', {
                                    date: assignment.startDate,
                                  })}
                                </span>
                                <span>
                                  {t('trainingCenter.slot.statusLabel')}{' '}
                                  {progress.isCompleted
                                    ? assignment.isApplied
                                      ? t('trainingCenter.slot.statusDoneApplied')
                                      : t('trainingCenter.slot.statusDoneNeedsApply')
                                    : t('trainingCenter.slot.statusInProgress')}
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
                                      ? t('trainingCenter.slot.completedPosition', {
                                          player: assignment.playerName,
                                          attribute: assignment.attributeName,
                                        })
                                      : t('trainingCenter.slot.completedOther', {
                                          player: assignment.playerName,
                                          attribute: assignment.attributeName,
                                        })}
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
                                    <span>{t('trainingCenter.slot.appliedInGame')}</span>
                                  </label>
                                </div>
                              ) : (
                                <div className="text-xs text-[var(--app-text-muted)] flex items-center justify-between gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-2 tabular-nums">
                                  <span>
                                    {t('trainingCenter.slot.remainingMonths', {
                                      months: Math.max(
                                        0,
                                        progress.targetDurationMonths -
                                          progress.monthsElapsed
                                      ),
                                    })}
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
                                      {t('trainingCenter.slot.resetAppliedStatus')}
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
              {t('trainingCenter.history.levelTitle', {
                branch: meta.label,
              })}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TableDensityControl density={tcDensity} onChange={setTcDensity} />
            <ColumnVisibilityControl
              columns={levelHistoryColumns}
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
                    ? t('trainingCenter.history.cancelLastEnabledTitle')
                    : t('trainingCenter.history.cancelLastDisabledTitle')
                }
                className={
                  canCancelLastUnlock
                    ? 'border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                    : ''
                }
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {t('trainingCenter.history.cancelLastButton', {
                    name: lastUnlockedRecord.levelName,
                  })}
                </span>
              </AppButton>
            )}
          </div>
        </div>

        {lastUnlockedRecord && !canCancelLastUnlock && (
          <p className="text-xs text-[var(--app-text-muted)]">
            {t('trainingCenter.history.cancelLastBlockedNote', {
              name: lastUnlockedRecord.levelName,
            })}
          </p>
        )}

        {facility.levelUnlockHistory.length === 0 ? (
          <p className="text-xs text-[var(--app-text-muted)]">
            {t('trainingCenter.history.levelEmpty', { branch: meta.label })}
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
                      {t('trainingCenter.history.slotCountLabel')}{' '}
                      <strong>
                        {resolvedSlotCount !== null
                          ? t('trainingCenter.history.slotCountValue', {
                              count: resolvedSlotCount,
                            })
                          : '-'}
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
                      <th className="py-2.5 pr-3">
                        {t('trainingCenter.columns.level')}
                      </th>
                    )}
                    {levelCols.isVisible('slots') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.slotCount')}
                      </th>
                    )}
                    {levelCols.isVisible('cost') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.costPaid')}
                      </th>
                    )}
                    {levelCols.isVisible('date') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.gameDate')}
                      </th>
                    )}
                    {levelCols.isVisible('season') && (
                      <th className="py-2.5 pl-3">
                        {t('trainingCenter.columns.season')}
                      </th>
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
                            {resolvedSlotCount !== null
                              ? t('trainingCenter.history.slotCountValue', {
                                  count: resolvedSlotCount,
                                })
                              : '-'}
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
              {t('trainingCenter.history.slotTitle', { branch: meta.label })}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TableDensityControl density={tcDensity} onChange={setTcDensity} />
            <ColumnVisibilityControl
              columns={slotHistoryColumns}
              isVisible={slotCols.isVisible}
              onToggle={slotCols.toggleColumn}
              onReset={slotCols.resetColumns}
              hiddenCount={slotCols.hiddenCount}
            />
            {facility.slotHistory.length > 0 && (
              <select
                value={historyLevelFilter}
                onChange={(e) => setHistoryLevelFilter(e.target.value)}
                aria-label={t('trainingCenter.history.filterAria')}
                className={APP_SELECT_CLS}
              >
                <option value="ALL">
                  {t('trainingCenter.history.filterAllLevels')}
                </option>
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
            {t('trainingCenter.history.slotEmpty', { branch: meta.label })}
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
                    ? t('trainingCenter.history.speedAttribute', {
                        months: h.monthsPerPoint,
                        elapsed: h.monthsElapsed,
                      })
                    : t('trainingCenter.history.speedDuration', {
                        elapsed: h.monthsElapsed,
                        duration: h.durationMonths || h.monthsElapsed || 6,
                      });
                const resultDisplay =
                  h.resultLabel && h.resultLabel.trim() !== ''
                    ? h.resultLabel
                    : hType === 'ATTRIBUTE'
                    ? `${h.initialValue} → ${h.finalValue} (+${h.totalGainDue})`
                    : '-';
                const appliedBadge =
                  hType === 'ATTRIBUTE'
                    ? t('trainingCenter.history.appliedPointsBadge', {
                        points: h.appliedPoints,
                      })
                    : h.isApplied
                    ? t('trainingCenter.history.appliedYes')
                    : t('trainingCenter.history.appliedNo');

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
                        {getTrainingTypeLabel(t, hType)}
                      </StatusBadge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[var(--app-border)] tabular-nums">
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          {t('trainingCenter.columns.training')}
                        </span>
                        <span className="font-semibold text-[var(--app-text)]">
                          {h.attributeName}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          {t('trainingCenter.columns.durationSpeedMobile')}
                        </span>
                        <span className="text-[var(--app-text-secondary)]">
                          {speedOrDur}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          {t('trainingCenter.columns.result')}
                        </span>
                        <span className={`font-semibold ${meta.accentTextCls}`}>
                          {resultDisplay}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-[var(--app-text-muted)] block">
                          {t('trainingCenter.columns.status')}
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
                    {slotCols.isVisible('slot') && (
                      <th className="py-2.5 pr-3">
                        {t('trainingCenter.columns.slot')}
                      </th>
                    )}
                    {slotCols.isVisible('player') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.player')}
                      </th>
                    )}
                    {slotCols.isVisible('type') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.type')}
                      </th>
                    )}
                    {slotCols.isVisible('training') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.training')}
                      </th>
                    )}
                    {slotCols.isVisible('speed') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.speedOrDuration')}
                      </th>
                    )}
                    {slotCols.isVisible('period') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.period')}
                      </th>
                    )}
                    {slotCols.isVisible('result') && (
                      <th className="py-2.5 px-3">
                        {t('trainingCenter.columns.result')}
                      </th>
                    )}
                    {slotCols.isVisible('applied') && (
                      <th className="py-2.5 pl-3">
                        {t('trainingCenter.columns.applied')}
                      </th>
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
                        ? t('trainingCenter.history.speedAttribute', {
                            months: h.monthsPerPoint,
                            elapsed: h.monthsElapsed,
                          })
                        : t('trainingCenter.history.speedDuration', {
                            elapsed: h.monthsElapsed,
                            duration: h.durationMonths || h.monthsElapsed || 6,
                          });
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
                              {getTrainingTypeLabel(t, hType)}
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
                                {t('trainingCenter.history.appliedShortYes')}
                              </span>
                            ) : (
                              <span className="text-[var(--app-text-muted)]">
                                {t('trainingCenter.history.appliedShortNo')}
                              </span>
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

      {/* Add / Edit Level Modal */}
      <ResponsiveModal
        isOpen={isLevelModalOpen}
        onClose={() => setIsLevelModalOpen(false)}
        title={
          editingLevel
            ? t('trainingCenter.modal.levelEditTitle', {
                name: editingLevel.name,
                branch: meta.shortLabel,
              })
            : t('trainingCenter.modal.levelAddTitle', { branch: meta.label })
        }
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setIsLevelModalOpen(false)}
            >
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant={activeBranch === 'GYM' ? 'secondary' : 'primary'}
              onClick={handleSaveLevel}
            >
              <Save className="w-4 h-4" />
              <span>{t('trainingCenter.modal.saveLevel')}</span>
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
              {t('trainingCenter.modal.levelNameLabel')}
            </label>
            <input
              type="text"
              value={levelNameInput}
              onChange={(e) => setLevelNameInput(e.target.value)}
              placeholder={t('trainingCenter.modal.levelNamePlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('trainingCenter.modal.slotCountLabel')}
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
                {t('trainingCenter.modal.unlockCostLabel', { currency })}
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
              {t('trainingCenter.level.priceWarning')}
            </AppAlert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('trainingCenter.modal.recurringCostLabel')}
              </label>
              <input
                type="number"
                min={0}
                value={levelRecurringCostInput}
                onChange={(e) => setLevelRecurringCostInput(e.target.value)}
                placeholder={t('trainingCenter.modal.recurringCostPlaceholder')}
                className={APP_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('trainingCenter.modal.recurringPeriodLabel')}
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
                <option value="MONTHLY">
                  {t('trainingCenter.modal.monthly')}
                </option>
                <option value="YEARLY">
                  {t('trainingCenter.modal.yearly')}
                </option>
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
            <span>
              {t('trainingCenter.modal.catalogTitle', { branch: meta.label })}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${meta.badgeCls}`}
            >
              {meta.catalogCategoryLabel}
            </span>
          </span>
        }
        subtitle={t('trainingCenter.modal.catalogSubtitle')}
        maxWidthClass="md:max-w-2xl"
        footer={
          <div className="flex justify-end">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setIsCatalogModalOpen(false)}
            >
              {t('common.close')}
            </AppButton>
          </div>
        }
      >
        {/* Add / Edit Attribute Form */}
        <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 space-y-3">
          <div className="text-xs font-bold text-[var(--app-text)]">
            {editingAttr
              ? t('trainingCenter.modal.editAttributeTitle', {
                  name: editingAttr.name,
                })
              : t('trainingCenter.modal.addAttributeTitle', {
                  category: meta.catalogCategoryLabel,
                })}
          </div>

          {attrFormError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 text-rose-500" />}>
              {attrFormError}
            </AppAlert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className={meta.allowGoalkeeperToggle ? 'sm:col-span-5' : 'sm:col-span-7'}>
              <label className="block text-xs text-[var(--app-text-muted)] mb-1">
                {t('trainingCenter.modal.attributeNameLabel')}
              </label>
              <input
                type="text"
                value={attrNameInput}
                onChange={(e) => setAttrNameInput(e.target.value)}
                placeholder={
                  activeBranch === 'GYM'
                    ? t('trainingCenter.modal.attributeNamePlaceholderGym')
                    : t('trainingCenter.modal.attributeNamePlaceholderCamp')
                }
                className={APP_INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs text-[var(--app-text-muted)] mb-1">
                {t('trainingCenter.modal.monthsPerPointLabel')}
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
                  <span>{t('trainingCenter.modal.goalkeeper')}</span>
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
                {editingAttr ? t('common.edit') : t('common.add')}
              </AppButton>
              {editingAttr && (
                <AppButton type="button" variant="outline" size="sm" onClick={resetAttrForm}>
                  {t('common.cancel')}
                </AppButton>
              )}
            </div>
          </div>
        </div>

        {/* Search & Reset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder={t('trainingCenter.modal.searchCatalogPlaceholder')}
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
                title: t('trainingCenter.confirm.resetCatalogTitle', {
                  branch: meta.label,
                }),
                message: t('trainingCenter.confirm.resetCatalogMessage', {
                  branch: meta.label,
                  count: meta.defaultAttributes.length,
                }),
                confirmLabel: t(
                  'trainingCenter.confirm.resetCatalogConfirm'
                ),
                isDestructive: true,
              });
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('trainingCenter.modal.resetCatalogButton')}</span>
          </AppButton>
        </div>

        {/* Tabel Katalog */}
        <div className="divide-y divide-[var(--app-border)] border border-[var(--app-border)] rounded-xl overflow-hidden">
          {filteredCatalog.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--app-text-muted)]">
              {t('trainingCenter.modal.noMatchingAttributes')}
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
                      {t('trainingCenter.modal.goalkeeper')}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-xs ${meta.accentTextCls} font-semibold mr-1 tabular-nums`}
                  >
                    {t('trainingCenter.modal.rateShort', {
                      months: attr.monthsPerPoint,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => startEditAttr(attr)}
                    aria-label={t('trainingCenter.modal.editAttributeAria', {
                      name: attr.name,
                    })}
                    className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-secondary)] cursor-pointer"
                    title={t('common.edit')}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCatalogAttribute(attr.id)}
                    aria-label={t('trainingCenter.modal.deleteAttributeAria', {
                      name: attr.name,
                    })}
                    className="min-w-[40px] min-h-[40px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center rounded-lg bg-[var(--app-surface)] hover:bg-rose-500/10 border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    title={t('common.delete')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </ResponsiveModal>

      {/* Assign / Edit Player in Slot Modal */}
      <ResponsiveModal
        isOpen={Boolean(assignTarget)}
        onClose={() => {
          setAssignTarget(null);
          setEditingAssignment(null);
        }}
        title={
          assignTarget
            ? editingAssignment
              ? t('trainingCenter.modal.editSlotTitle', {
                  level: assignTarget.level.name,
                  slot: assignTarget.slotIndex,
                })
              : t('trainingCenter.modal.assignSlotTitle', {
                  level: assignTarget.level.name,
                  slot: assignTarget.slotIndex,
                })
            : ''
        }
        subtitle={
          editingAssignment
            ? t('trainingCenter.modal.editSlotSubtitle')
            : t('trainingCenter.modal.assignSlotSubtitle', {
                branch: meta.label,
              })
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
              {t('common.cancel')}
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
                  <span>{t('trainingCenter.modal.saveChanges')}</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{t('trainingCenter.modal.assignToSlot')}</span>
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

            {/* Player */}
            {editingAssignment ? (
              <div className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('trainingCenter.modal.playerInSlot')}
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
                  {t('trainingCenter.modal.selectPlayer')}
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder={t(
                      'trainingCenter.modal.searchPlayerPlaceholder'
                    )}
                    className={`${APP_INPUT_CLS} pl-9`}
                  />
                </div>

                <div className="max-h-44 overflow-y-auto border border-[var(--app-border)] rounded-xl divide-y divide-[var(--app-border)] bg-[var(--app-surface-2)]">
                  {filteredPlayersForAssign.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[var(--app-text-muted)]">
                      {t('trainingCenter.modal.noMatchingPlayers')}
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
                                {t('trainingCenter.modal.playerAtBranch', {
                                  branch: loc.shortBranchLabel,
                                })}
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--app-text-muted)]">
                              {getCategoryLabel(t, p.category)}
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
                        {t('trainingCenter.modal.playerConflictPrefix')}{' '}
                        <strong>
                          {t('trainingCenter.modal.playerConflictLocation', {
                            branch: activePlayerConflict.branchLabel,
                            level: activePlayerConflict.levelName,
                            slot: activePlayerConflict.assignment.slotIndex,
                          })}
                        </strong>
                        {t('trainingCenter.modal.playerConflictSuffix')}
                      </div>
                      <AppButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={requestMovePlayerHere}
                        className="w-full"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>{t('trainingCenter.confirm.moveConfirm')}</span>
                      </AppButton>
                    </div>
                  </AppAlert>
                )}
              </div>
            )}

            {/* Training Type */}
            {meta.allowPositionAndOther ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
                  {t('trainingCenter.modal.trainingTypeLabel')}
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
                        {getTrainingTypeLabel(t, typeKey)}
                      </button>
                    )
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-3.5 py-2.5">
                <span className="text-[var(--app-text-muted)]">
                  {t('trainingCenter.modal.gymTrainingTypeLabel')}
                </span>
                <span className={`font-bold ${meta.accentTextCls}`}>
                  {t('trainingCenter.modal.attributeWithCategory', {
                    category: meta.catalogCategoryLabel,
                  })}
                </span>
              </div>
            )}

            {/* Details per Training Type */}
            {(!meta.allowPositionAndOther || slotTrainingType === 'ATTRIBUTE') && (
              <div className="space-y-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--app-text-secondary)]">
                    {t('trainingCenter.modal.selectAttributeWithCategory', {
                      category: meta.catalogCategoryLabel,
                    })}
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
                      {t('trainingCenter.modal.fromCatalog')}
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
                      {t('trainingCenter.modal.customInput')}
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
                        placeholder={t(
                          'trainingCenter.modal.searchAttributePlaceholder',
                          { branch: meta.shortLabel }
                        )}
                        className={`${APP_INPUT_CLS} pl-9`}
                      />
                    </div>

                    <div className="max-h-36 overflow-y-auto border border-[var(--app-border)] rounded-xl divide-y divide-[var(--app-border)] bg-[var(--app-surface)]">
                      {filteredSlotCatalog.length === 0 ? (
                        <div className="p-3 text-center text-xs text-[var(--app-text-muted)]">
                          {facility.attributeCatalog.length === 0
                            ? t('trainingCenter.modal.emptyCatalog')
                            : t('trainingCenter.modal.noMatchingAttributes')}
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
                                  ? t('trainingCenter.modal.goalkeeperInline')
                                  : ''}
                              </span>
                              <span className="text-xs text-[var(--app-text-muted)] shrink-0 tabular-nums">
                                {t('trainingCenter.modal.rateShort', {
                                  months: attr.monthsPerPoint,
                                })}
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
                          ? t('trainingCenter.modal.customAttributePlaceholderGym')
                          : t('trainingCenter.modal.customAttributePlaceholderCamp')
                      }
                      className={APP_INPUT_CLS}
                    />
                    {otherBranchCatalogMatch && (
                      <div className="bg-sky-500/10 border border-sky-500/35 text-sky-900 dark:text-sky-200 px-3 py-2 rounded-lg text-xs flex items-start gap-2">
                        <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                        <span>
                          {t('trainingCenter.modal.otherBranchHint', {
                            name: otherBranchCatalogMatch.name,
                            branch: meta.otherBranchLabel,
                            category: meta.otherCatalogCategoryLabel,
                          })}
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
                      <span>
                        {t('trainingCenter.modal.saveToCatalog', {
                          branch: meta.shortLabel,
                        })}
                      </span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      {t('trainingCenter.modal.slotMonthsPerPointLabel')}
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
                      {t('trainingCenter.modal.initialValueLabel')}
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
                    {t('trainingCenter.modal.quickPositionsLabel')}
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
                      {t('trainingCenter.modal.targetPositionLabel')}
                    </label>
                    <input
                      type="text"
                      value={positionInput}
                      onChange={(e) => setPositionInput(e.target.value)}
                      placeholder={t(
                        'trainingCenter.modal.targetPositionPlaceholder'
                      )}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      {t('trainingCenter.modal.durationMonthsLabel')}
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
                      {t('trainingCenter.modal.trainingNameLabel')}
                    </label>
                    <input
                      type="text"
                      value={otherTrainingNameInput}
                      onChange={(e) => setOtherTrainingNameInput(e.target.value)}
                      placeholder={t(
                        'trainingCenter.modal.trainingNamePlaceholder'
                      )}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                      {t('trainingCenter.modal.durationLabel')}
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
                    {t('trainingCenter.modal.notesLabel')}
                  </label>
                  <textarea
                    rows={2}
                    value={otherNotesInput}
                    onChange={(e) => setOtherNotesInput(e.target.value)}
                    placeholder={t('trainingCenter.modal.notesPlaceholder')}
                    className={`${APP_TEXTAREA_CLS} resize-none`}
                  />
                </div>
              </div>
            )}

            {/* Start Date */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                {t('trainingCenter.modal.startDateLabel')}
              </label>
              <DatePicker
                value={startDateInput}
                onChange={(iso) => setStartDateInput(iso)}
                clearable={false}
                accent={activeBranch === 'GYM' ? 'cyan' : 'emerald'}
                size="sm"
                label={t('trainingCenter.modal.startDatePickerLabel')}
                ariaLabel={t('trainingCenter.modal.startDateAria')}
              />
            </div>

            {/* Peringatan Edit jika hasil baru < yang sudah diterapkan */}
            {editingAssignment && editPreviewProgress?.hasAppliedMismatchWarning && (
              <AppAlert
                tone="warning"
                icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
              >
                {editPreviewProgress.trainingType === 'ATTRIBUTE'
                  ? t('trainingCenter.modal.editMismatchAttribute', {
                      due: editPreviewProgress.effectiveTotalDue,
                      applied: editingAssignment.appliedPoints,
                    })
                  : t('trainingCenter.modal.editMismatchCompletion', {
                      elapsed: editPreviewProgress.monthsElapsed,
                      target: editPreviewProgress.targetDurationMonths,
                    })}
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
