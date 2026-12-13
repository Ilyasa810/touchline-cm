import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CareerSave,
  Season,
  Player,
  MedicalLevelConfig,
  MedicalLevelId,
  MedicalUnlockMethod,
  MedicalRewardSourceType,
  MedicalUnlockRecord,
  MedicalInjuryTypeConfig,
  MedicalKeywordEntry,
  MedicalInjuryCategorySource,
  MedicalCenterSettings,
  MedicalDurationUnit,
  MedicalInjuryRecord,
  MedicalCenterData,
  UnexpectedEventsData,
  DEFAULT_MEDICAL_LEVELS,
  DEFAULT_MEDICAL_SETTINGS,
  DEFAULT_MEDICAL_ADAPTATION_NOTE,
} from '../types';
import {
  getMedicalCenter,
  getTrainingCenter,
  recordAutoLearnedInjuryFromMedical,
  saveMedicalCenter,
  syncUnexpectedTaskAppliedFromMedicalRecord,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import { getEffectiveAgeReferenceDate, isValidIsoDate } from '../utils/age';
import {
  formatMedicalEuro,
  convertDurationToDays,
  formatOriginalDurationDisplay,
  formatShortIdDate,
  getActiveMedicalLevel,
  calculateInjuryReduction,
  matchInjuryByKeyword,
} from '../utils/medicalCenter';
import { DatePicker } from './DatePicker';
import { ConfirmModal } from './ConfirmModal';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AnimatedProgressBar,
  AppButton,
  AppAlert,
  AppEmptyState,
  PageHeroBand,
  PlayerAvatar,
  ScrollableTableContainer,
  StaggerItem,
  StatusBadge,
  TableDensityControl,
  WorkspaceSkeleton,
  useDebouncedValue,
  useTableDensity,
  ColumnDef,
  useColumnVisibility,
  ColumnVisibilityControl,
  ResponsiveActionMenu,
  LoadMoreControls,
  ResponsiveFilterControls,
  ResponsiveModal,
} from './ui/DesignSystem';
import {
  Stethoscope,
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
  Calendar,
  Settings,
  Gift,
  Hammer,
  RotateCcw,
  Search,
  X,
  Save,
  Loader2,
  Info,
  Calculator,
  Clock,
  ShieldAlert,
  Sparkles,
  BookOpen,
} from 'lucide-react';

interface MedicalCenterViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  players: Player[];
  externalGameDate?: string;
  dateSyncVersion?: number;
  onUnexpectedEventsSynced?: (data: UnexpectedEventsData) => void;
}

const REWARD_SOURCE_LABELS: Record<MedicalRewardSourceType, string> = {
  WORLD_TOUR_TOKEN: 'Token World Tour',
  OWNER_OBJECTIVE: 'Objektif Owner',
  OTHER: 'Lainnya',
};

const MED_RECORD_COLUMNS: ColumnDef[] = [
  { id: 'applied', label: 'Diterapkan', locked: true },
  { id: 'player', label: 'Pemain', locked: true },
  { id: 'injury', label: 'Cedera & Golongan' },
  { id: 'date', label: 'Tanggal' },
  { id: 'origDuration', label: 'Durasi Asli' },
  { id: 'newDuration', label: 'Durasi Baru' },
  { id: 'saved', label: 'Dihemat' },
  { id: 'returnDate', label: 'Tanggal Kembali' },
  { id: 'actions', label: 'Aksi', locked: true },
];

const MED_UNLOCK_COLUMNS: ColumnDef[] = [
  { id: 'level', label: 'Level', locked: true },
  { id: 'method', label: 'Cara / Sumber' },
  { id: 'cost', label: 'Biaya' },
  { id: 'season', label: 'Musim' },
  { id: 'gameDate', label: 'Tanggal Game' },
];

export const MedicalCenterView: React.FC<MedicalCenterViewProps> = ({
  currentSave,
  currentSeason,
  players,
  externalGameDate,
  dateSyncVersion,
  onUnexpectedEventsSynced,
}) => {
  const fallbackGameDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  const [data, setData] = useState<MedicalCenterData | null>(null);
  const [currentGameDate, setCurrentGameDate] = useState<string>(fallbackGameDate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [learnedInjuryNotice, setLearnedInjuryNotice] = useState<string | null>(null);
  const [hiddenByFilterNotice, setHiddenByFilterNotice] = useState(false);
  const [copiedList, setCopiedList] = useState(false);

  // Filter & pencarian daftar catatan cedera
  const [seasonFilter, setSeasonFilter] = useState<'ALL' | 'CURRENT'>('ALL');
  const [appliedFilter, setAppliedFilter] = useState<'ALL' | 'UNAPPLIED' | 'APPLIED'>('ALL');
  const [recordSearch, setRecordSearch] = useState('');
  const debouncedRecordSearch = useDebouncedValue(recordSearch, 220);
  const [visibleRecordsCount, setVisibleRecordsCount] = useState(20);
  const [visibleUnlockCount, setVisibleUnlockCount] = useState(20);

  const {
    isVisible: isMedColVisible,
    toggleColumn: toggleMedCol,
    resetColumns: resetMedCols,
    hiddenCount: hiddenMedCols,
  } = useColumnVisibility('med_records_cols', MED_RECORD_COLUMNS);

  const {
    isVisible: isUnlockColVisible,
    toggleColumn: toggleUnlockCol,
    resetColumns: resetUnlockCols,
    hiddenCount: hiddenUnlockCols,
  } = useColumnVisibility('med_unlock_cols', MED_UNLOCK_COLUMNS);

  const {
    density: medDensity,
    setDensity: setMedDensity,
    isCompact: isMedCompact,
  } = useTableDensity('med_tables');

  // Modal Edit Level
  const [editingLevel, setEditingLevel] = useState<MedicalLevelConfig | null>(null);
  const [levelCostInput, setLevelCostInput] = useState('');
  const [levelPercentInput, setLevelPercentInput] = useState('');
  const [levelMaintInput, setLevelMaintInput] = useState('');
  const [levelModalError, setLevelModalError] = useState<string | null>(null);

  // Modal Unlock Level (Bangun atau Hadiah)
  const [unlockModalState, setUnlockModalState] = useState<{
    level: MedicalLevelConfig;
    mode: MedicalUnlockMethod;
  } | null>(null);
  const [rewardSourceType, setRewardSourceType] =
    useState<MedicalRewardSourceType>('WORLD_TOUR_TOKEN');
  const [rewardCustomLabel, setRewardCustomLabel] = useState('');
  const [unlockModalError, setUnlockModalError] = useState<string | null>(null);

  // Draft Pengaturan Aturan Realisme
  const [settingsDraft, setSettingsDraft] = useState<MedicalCenterSettings>(() =>
    JSON.parse(JSON.stringify(DEFAULT_MEDICAL_SETTINGS))
  );
  const [maxSavedInput, setMaxSavedInput] = useState<string>('');
  const [minDurationInput, setMinDurationInput] = useState<string>('7');
  const [adaptMinInput, setAdaptMinInput] = useState<string>('42');
  const [newInjuryTypeName, setNewInjuryTypeName] = useState('');
  const [newInjuryTypeEff, setNewInjuryTypeEff] = useState('100');
  const [newKeywordText, setNewKeywordText] = useState('');
  const [newKeywordCategoryId, setNewKeywordCategoryId] = useState('inj_muscle');
  const [keywordFilterText, setKeywordFilterText] = useState('');
  const debouncedKeywordFilter = useDebouncedValue(keywordFilterText, 220);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Modal Catat / Edit Cedera
  const [isInjuryModalOpen, setIsInjuryModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedicalInjuryRecord | null>(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const debouncedModalPlayerSearch = useDebouncedValue(playerSearch, 200);
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [injuryNameInput, setInjuryNameInput] = useState('');
  const [showInjurySuggestions, setShowInjurySuggestions] = useState(false);
  const [selectedInjuryTypeId, setSelectedInjuryTypeId] = useState('');
  const [categorySource, setCategorySource] = useState<MedicalInjuryCategorySource | null>(null);
  const [matchedKeywordText, setMatchedKeywordText] = useState('');
  const [rememberInjuryKeyword, setRememberInjuryKeyword] = useState(false);
  const [injuryDateInput, setInjuryDateInput] = useState(fallbackGameDate);
  const [durationValueInput, setDurationValueInput] = useState('');
  const [durationUnitInput, setDurationUnitInput] = useState<MedicalDurationUnit>('DAYS');
  const [injurySaving, setInjurySaving] = useState(false);
  const [injuryModalError, setInjuryModalError] = useState<string | null>(null);
  const [injuryModalSuccess, setInjuryModalSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    player?: string;
    injuryName?: string;
    category?: string;
    injuryDate?: string;
    duration?: string;
  }>({});

  const modalScrollRef = useRef<HTMLDivElement | null>(null);
  const modalErrorBannerRef = useRef<HTMLDivElement | null>(null);
  const playerFieldRef = useRef<HTMLDivElement | null>(null);
  const injuryNameFieldRef = useRef<HTMLDivElement | null>(null);
  const categoryFieldRef = useRef<HTMLDivElement | null>(null);
  const injuryDateFieldRef = useRef<HTMLDivElement | null>(null);
  const durationFieldRef = useRef<HTMLDivElement | null>(null);

  // Klasifikasi AI untuk Modal Catat Cedera
  const [aiClassifying, setAiClassifying] = useState(false);
  const [aiAttemptStatus, setAiAttemptStatus] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{
    categoryId: string;
    categoryName: string;
    reason: string;
  } | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  // Confirm Dialogs
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type: 'CANCEL_LAST_UNLOCK' | 'DELETE_RECORD' | 'RESET_SETTINGS';
    targetRecordId?: string;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    type: 'CANCEL_LAST_UNLOCK',
    title: '',
    message: '',
    confirmLabel: 'Konfirmasi',
  });

  const syncSettingsDrafts = (s: MedicalCenterSettings) => {
    setSettingsDraft(JSON.parse(JSON.stringify(s)));
    setMinDurationInput(String(s.minDurationDays));
    setMaxSavedInput(
      s.maxDaysSavedPerInjury !== null && s.maxDaysSavedPerInjury !== undefined
        ? String(s.maxDaysSavedPerInjury)
        : ''
    );
    setAdaptMinInput(String(s.adaptationMinNewDurationDays));
    if (s.injuryTypes.length > 0) {
      setNewKeywordCategoryId((prev) =>
        s.injuryTypes.some((t) => t.id === prev) ? prev : s.injuryTypes[0].id
      );
    }
    setSettingsError(null);
  };

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [fetchedMed, fetchedTc] = await Promise.all([
          getMedicalCenter(currentSave.id),
          getTrainingCenter(currentSave.id),
        ]);
        if (!mounted) return;

        const effectiveGameDate =
          fetchedTc?.settings?.currentGameDate &&
          isValidIsoDate(fetchedTc.settings.currentGameDate)
            ? fetchedTc.settings.currentGameDate.trim()
            : fallbackGameDate;
        setCurrentGameDate(effectiveGameDate);

        if (fetchedMed) {
          setData(fetchedMed);
          syncSettingsDrafts(fetchedMed.settings);
        } else {
          const initial: MedicalCenterData = {
            id: 'data',
            saveId: currentSave.id,
            userId: currentSave.userId,
            levels: JSON.parse(JSON.stringify(DEFAULT_MEDICAL_LEVELS)),
            unlockHistory: [],
            settings: JSON.parse(JSON.stringify(DEFAULT_MEDICAL_SETTINGS)),
            injuryRecords: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          const saved = await saveMedicalCenter(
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
  }, [currentSave.id, currentSave.userId, fallbackGameDate]);

  useEffect(() => {
    if (externalGameDate && isValidIsoDate(externalGameDate)) {
      setCurrentGameDate(externalGameDate.trim());
    }
  }, [externalGameDate, dateSyncVersion]);

  const showTempSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => {
      setSuccessMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const persistData = async (next: MedicalCenterData, successText?: string) => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveMedicalCenter(
        currentSave.id,
        currentSave.userId,
        next
      );
      setData(saved);
      if (successText) showTempSuccess(successText);
      return saved;
    } catch (err) {
      setError(formatFirestoreError(err));
      return null;
    } finally {
      setSaving(false);
    }
  };

  // Derived states
  const sortedLevels = useMemo(() => {
    if (!data) return [];
    return [...data.levels].sort((a, b) => a.levelNumber - b.levelNumber);
  }, [data]);

  const unlockedLevelIds = useMemo(() => {
    if (!data) return new Set<MedicalLevelId>();
    return new Set(data.unlockHistory.map((r) => r.levelId));
  }, [data]);

  const nextUnlockableLevelId = useMemo(() => {
    const firstLocked = sortedLevels.find((l) => !unlockedLevelIds.has(l.id));
    return firstLocked?.id || null;
  }, [sortedLevels, unlockedLevelIds]);

  const activeLevel = useMemo(() => {
    if (!data) return null;
    return getActiveMedicalLevel(data.levels, data.unlockHistory);
  }, [data]);

  const activeLevelPercent = activeLevel ? activeLevel.reductionPercent : 0;

  const totalBuildSpent = useMemo(() => {
    if (!data) return 0;
    return data.unlockHistory.reduce(
      (sum, rec) => sum + (rec.method === 'BUILD' ? Number(rec.costPaid) || 0 : 0),
      0
    );
  }, [data]);

  const lastUnlockRecord = useMemo(() => {
    if (!data || data.unlockHistory.length === 0) return null;
    return data.unlockHistory[data.unlockHistory.length - 1];
  }, [data]);

  const totalDaysSavedStats = useMemo(() => {
    if (!data) {
      return { seasonTotal: 0, overallTotal: 0, unappliedCount: 0 };
    }
    let seasonTotal = 0;
    let overallTotal = 0;
    let unappliedCount = 0;
    for (const rec of data.injuryRecords) {
      const saved = Number(rec.daysSaved) || 0;
      overallTotal += saved;
      if (
        rec.seasonId === currentSeason.id ||
        (!rec.seasonId && rec.seasonYear === currentSeason.seasonYear)
      ) {
        seasonTotal += saved;
      }
      if (!rec.isAppliedInGame) {
        unappliedCount += 1;
      }
    }
    return { seasonTotal, overallTotal, unappliedCount };
  }, [data, currentSeason.id, currentSeason.seasonYear]);

  useEffect(() => {
    setVisibleRecordsCount(20);
  }, [seasonFilter, appliedFilter, debouncedRecordSearch]);

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    const q = debouncedRecordSearch.trim().toLowerCase();
    return [...data.injuryRecords]
      .filter((rec) => {
        if (seasonFilter === 'CURRENT') {
          const matchesSeason =
            rec.seasonId === currentSeason.id ||
            (!rec.seasonId && rec.seasonYear === currentSeason.seasonYear);
          if (!matchesSeason) return false;
        }
        if (appliedFilter === 'UNAPPLIED' && rec.isAppliedInGame) return false;
        if (appliedFilter === 'APPLIED' && !rec.isAppliedInGame) return false;
        if (q) {
          const hay = [
            rec.playerName,
            rec.playerPosition,
            rec.injuryName,
            rec.injuryNameId,
            rec.injuryTypeName,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (b.injuryDate !== a.injuryDate) {
          return b.injuryDate.localeCompare(a.injuryDate);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [
    data,
    seasonFilter,
    appliedFilter,
    debouncedRecordSearch,
    currentSeason.id,
    currentSeason.seasonYear,
  ]);

  const visibleRecords = useMemo(
    () => filteredRecords.slice(0, visibleRecordsCount),
    [filteredRecords, visibleRecordsCount]
  );

  const reversedUnlockHistory = useMemo(() => {
    if (!data) return [];
    return [...data.unlockHistory].reverse();
  }, [data]);

  const visibleUnlockHistory = useMemo(
    () => reversedUnlockHistory.slice(0, visibleUnlockCount),
    [reversedUnlockHistory, visibleUnlockCount]
  );

  const activeRecordFilterCount =
    (seasonFilter !== 'ALL' ? 1 : 0) + (appliedFilter !== 'ALL' ? 1 : 0);

  const unappliedFilteredRecords = useMemo(
    () => filteredRecords.filter((r) => !r.isAppliedInGame),
    [filteredRecords]
  );

  // Handlers: Edit Level
  const openEditLevelModal = (lvl: MedicalLevelConfig) => {
    setEditingLevel(lvl);
    setLevelCostInput(String(lvl.buildCost));
    setLevelPercentInput(String(lvl.reductionPercent));
    setLevelMaintInput(
      lvl.annualMaintenanceCost !== null && lvl.annualMaintenanceCost !== undefined
        ? String(lvl.annualMaintenanceCost)
        : ''
    );
    setLevelModalError(null);
  };

  const handleSaveLevel = async () => {
    if (!data || !editingLevel) return;
    const cost = Number(levelCostInput);
    if (isNaN(cost) || cost < 0) {
      setLevelModalError('Biaya bangun harus berupa angka minimal 0.');
      return;
    }
    const pct = Number(levelPercentInput);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      setLevelModalError('Persen pengurangan harus antara 0 hingga 100.');
      return;
    }

    let maintCost: number | null = null;
    if (levelMaintInput.trim() !== '') {
      const m = Number(levelMaintInput.trim());
      if (isNaN(m) || m < 0) {
        setLevelModalError('Biaya perawatan tahunan harus berupa angka minimal 0 atau dikosongkan.');
        return;
      }
      maintCost = m;
    }

    const nextLevels = data.levels.map((l) =>
      l.id === editingLevel.id
        ? {
            ...l,
            buildCost: Math.round(cost),
            reductionPercent: pct,
            annualMaintenanceCost: maintCost !== null ? Math.round(maintCost) : null,
          }
        : l
    );

    const saved = await persistData(
      { ...data, levels: nextLevels },
      `Level ${editingLevel.name} diperbarui.`
    );
    if (saved) setEditingLevel(null);
  };

  // Handlers: Unlock Level (Build / Reward)
  const openUnlockModal = (level: MedicalLevelConfig, mode: MedicalUnlockMethod) => {
    setUnlockModalState({ level, mode });
    setRewardSourceType('WORLD_TOUR_TOKEN');
    setRewardCustomLabel('');
    setUnlockModalError(null);
  };

  const handleConfirmUnlock = async () => {
    if (!data || !unlockModalState) return;
    const { level, mode } = unlockModalState;

    if (unlockedLevelIds.has(level.id)) {
      setUnlockModalError(`Level ${level.name} sudah dibuka.`);
      return;
    }
    if (nextUnlockableLevelId !== level.id) {
      setUnlockModalError('Level harus dibuka secara berurutan.');
      return;
    }

    let sourceLabel = '';
    let sourceType: MedicalRewardSourceType | null = null;
    if (mode === 'REWARD') {
      sourceType = rewardSourceType;
      if (rewardSourceType === 'OTHER') {
        if (!rewardCustomLabel.trim()) {
          setUnlockModalError('Masukkan nama sumber hadiah lainnya.');
          return;
        }
        sourceLabel = rewardCustomLabel.trim();
      } else {
        sourceLabel = REWARD_SOURCE_LABELS[rewardSourceType];
      }
    }

    const record: MedicalUnlockRecord = {
      id: `med_unlock_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      levelId: level.id,
      levelNumber: level.levelNumber,
      levelName: level.name,
      method: mode,
      costPaid: mode === 'BUILD' ? level.buildCost : 0,
      rewardSourceType: sourceType,
      rewardSourceLabel: sourceLabel,
      seasonId: currentSeason.id,
      seasonYear: currentSeason.seasonYear,
      gameDate: currentGameDate,
      unlockedAt: new Date().toISOString(),
    };

    const saved = await persistData(
      {
        ...data,
        unlockHistory: [...data.unlockHistory, record],
      },
      mode === 'BUILD'
        ? `Medical Center ${level.name} berhasil dibangun.`
        : `Medical Center ${level.name} dibuka lewat hadiah (${sourceLabel}).`
    );
    if (saved) setUnlockModalState(null);
  };

  const handleConfirmCancelLastUnlock = async () => {
    if (!data || data.unlockHistory.length === 0) return;
    const removed = data.unlockHistory[data.unlockHistory.length - 1];
    const nextHistory = data.unlockHistory.slice(0, -1);
    await persistData(
      { ...data, unlockHistory: nextHistory },
      `Pembukaan level ${removed.levelName} dibatalkan.`
    );
  };

  // Handlers: Realism Settings
  const handleAddInjuryType = () => {
    const cleanName = newInjuryTypeName.trim();
    if (!cleanName) {
      setSettingsError('Nama jenis cedera tidak boleh kosong.');
      return;
    }
    const eff = Number(newInjuryTypeEff);
    if (isNaN(eff) || eff < 0 || eff > 200) {
      setSettingsError('Efektivitas harus antara 0% hingga 200%.');
      return;
    }
    const duplicate = settingsDraft.injuryTypes.some(
      (t) => t.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setSettingsError(`Jenis cedera "${cleanName}" sudah ada.`);
      return;
    }

    const nextItem: MedicalInjuryTypeConfig = {
      id: `inj_type_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: cleanName,
      effectivenessPercent: eff,
    };
    setSettingsDraft((prev) => ({
      ...prev,
      injuryTypes: [...prev.injuryTypes, nextItem],
    }));
    setNewInjuryTypeName('');
    setNewInjuryTypeEff('100');
    setSettingsError(null);
  };

  const handleUpdateInjuryTypeField = (
    id: string,
    field: 'name' | 'effectivenessPercent',
    val: string
  ) => {
    setSettingsDraft((prev) => ({
      ...prev,
      injuryTypes: prev.injuryTypes.map((item) => {
        if (item.id !== id) return item;
        if (field === 'name') {
          return { ...item, name: val };
        }
        const num = Number(val);
        return {
          ...item,
          effectivenessPercent: isNaN(num) ? 0 : Math.max(0, Math.min(200, num)),
        };
      }),
    }));
  };

  const handleAddKeywordEntry = () => {
    const cleanKw = newKeywordText.trim();
    if (!cleanKw) {
      setSettingsError('Kata kunci tidak boleh kosong.');
      return;
    }
    const targetCatId =
      settingsDraft.injuryTypes.find((t) => t.id === newKeywordCategoryId)?.id ||
      settingsDraft.injuryTypes[0]?.id;
    if (!targetCatId) {
      setSettingsError('Pilih golongan untuk kata kunci.');
      return;
    }
    const duplicate = settingsDraft.keywordDictionary.some(
      (k) => k.keyword.trim().toLowerCase() === cleanKw.toLowerCase()
    );
    if (duplicate) {
      setSettingsError(`Kata kunci "${cleanKw}" sudah ada di kamus.`);
      return;
    }
    const nextEntry: MedicalKeywordEntry = {
      id: `kw_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      keyword: cleanKw,
      categoryId: targetCatId,
    };
    setSettingsDraft((prev) => ({
      ...prev,
      keywordDictionary: [nextEntry, ...prev.keywordDictionary],
    }));
    setNewKeywordText('');
    setSettingsError(null);
  };

  const handleUpdateKeywordEntry = (
    id: string,
    field: 'keyword' | 'categoryId',
    val: string
  ) => {
    setSettingsDraft((prev) => ({
      ...prev,
      keywordDictionary: prev.keywordDictionary.map((item) =>
        item.id === id ? { ...item, [field]: val } : item
      ),
    }));
  };

  const handleDeleteKeywordEntry = (id: string) => {
    setSettingsDraft((prev) => ({
      ...prev,
      keywordDictionary: prev.keywordDictionary.filter((item) => item.id !== id),
    }));
  };

  const handleSaveSettings = async () => {
    if (!data) return;

    const cleanedTypes = settingsDraft.injuryTypes
      .map((t) => ({
        ...t,
        name: t.name.trim(),
        effectivenessPercent: Math.max(0, Math.min(200, Number(t.effectivenessPercent) || 0)),
      }))
      .filter((t) => t.name !== '');

    if (cleanedTypes.length === 0) {
      setSettingsError('Minimal harus ada 1 jenis cedera.');
      return;
    }

    const validCatIds = new Set(cleanedTypes.map((t) => t.id));
    const fallbackCatId =
      cleanedTypes.find((t) => t.id === 'inj_other')?.id || cleanedTypes[0].id;

    const seenKeywords = new Set<string>();
    const cleanedDictionary: MedicalKeywordEntry[] = [];
    for (const entry of settingsDraft.keywordDictionary) {
      const cleanKw = entry.keyword.trim();
      if (!cleanKw) continue;
      const lowerKw = cleanKw.toLowerCase();
      if (seenKeywords.has(lowerKw)) {
        setSettingsError(`Terdapat kata kunci duplikat di kamus: "${cleanKw}".`);
        return;
      }
      seenKeywords.add(lowerKw);
      cleanedDictionary.push({
        id: entry.id,
        keyword: cleanKw,
        categoryId: validCatIds.has(entry.categoryId) ? entry.categoryId : fallbackCatId,
      });
    }

    const minDur = Number(minDurationInput);
    if (!Number.isInteger(minDur) || minDur < 1) {
      setSettingsError('Ambang minimal durasi harus bilangan bulat minimal 1 hari.');
      return;
    }

    let maxSaved: number | null = null;
    if (maxSavedInput.trim() !== '') {
      const parsedMax = Number(maxSavedInput.trim());
      if (!Number.isInteger(parsedMax) || parsedMax < 0) {
        setSettingsError('Batas hari yang dihemat harus bilangan bulat minimal 0 atau dikosongkan.');
        return;
      }
      maxSaved = parsedMax;
    }

    const adaptMin = Number(adaptMinInput);
    if (!Number.isInteger(adaptMin) || adaptMin < 1) {
      setSettingsError('Ambang durasi masa adaptasi harus bilangan bulat minimal 1 hari.');
      return;
    }

    const nextSettings: MedicalCenterSettings = {
      injuryTypes: cleanedTypes,
      keywordDictionary: cleanedDictionary,
      minDurationDays: minDur,
      maxDaysSavedPerInjury: maxSaved,
      adaptationMinNewDurationDays: adaptMin,
      adaptationNote: settingsDraft.adaptationNote.trim(),
    };

    setSettingsError(null);
    const saved = await persistData(
      { ...data, settings: nextSettings },
      'Pengaturan aturan realisme dan kamus disimpan.'
    );
    if (saved) {
      syncSettingsDrafts(saved.settings);
    }
  };

  const handleResetSettings = async () => {
    if (!data) return;
    const defSettings: MedicalCenterSettings = JSON.parse(
      JSON.stringify(DEFAULT_MEDICAL_SETTINGS)
    );
    const saved = await persistData(
      { ...data, settings: defSettings },
      'Pengaturan dan kamus kata kunci dikembalikan ke nilai awal.'
    );
    if (saved) {
      syncSettingsDrafts(saved.settings);
    }
  };

  const cancelAiClassification = () => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    setAiClassifying(false);
    setAiAttemptStatus(null);
  };

  // Handlers: Catat / Edit Cedera
  const resetAddInjuryForm = (keepBannerSuccess?: string | null) => {
    cancelAiClassification();
    setEditingRecord(null);
    setPlayerSearch('');
    setSelectedPlayerId('');
    setInjuryNameInput('');
    setShowInjurySuggestions(false);
    setSelectedInjuryTypeId('');
    setCategorySource(null);
    setMatchedKeywordText('');
    setRememberInjuryKeyword(false);
    setAiError(null);
    setAiSuggestion(null);
    setInjuryDateInput(currentGameDate);
    setDurationValueInput('');
    setDurationUnitInput('DAYS');
    setInjurySaving(false);
    setSaving(false);
    setInjuryModalError(null);
    setInjuryModalSuccess(keepBannerSuccess ?? null);
    setFieldErrors({});
  };

  const openAddInjuryModal = () => {
    if (!data) return;
    resetAddInjuryForm(null);
    setIsInjuryModalOpen(true);
    window.setTimeout(() => {
      modalScrollRef.current?.scrollTo({ top: 0 });
    }, 0);
  };

  const openEditInjuryModal = (rec: MedicalInjuryRecord) => {
    if (!data) return;
    cancelAiClassification();
    const matchedType = data.settings.injuryTypes.find(
      (t) =>
        t.id === rec.injuryTypeId ||
        t.name.toLowerCase() === rec.injuryTypeName.trim().toLowerCase()
    );
    const initialInjuryName = (rec.injuryName || rec.injuryTypeName || '').trim();
    const liveMatch = matchInjuryByKeyword(
      initialInjuryName,
      data.settings.keywordDictionary,
      data.settings.injuryTypes
    );
    const initialSource: MedicalInjuryCategorySource | null =
      rec.categorySource ||
      (liveMatch && liveMatch.category.id === (matchedType?.id || rec.injuryTypeId)
        ? 'DICTIONARY'
        : 'MANUAL');

    setEditingRecord(rec);
    setPlayerSearch('');
    setSelectedPlayerId(rec.playerId);
    setInjuryNameInput(initialInjuryName);
    setShowInjurySuggestions(false);
    setSelectedInjuryTypeId(matchedType?.id || rec.injuryTypeId || '');
    setCategorySource(initialSource);
    setMatchedKeywordText(
      rec.matchedKeyword ||
        (initialSource === 'DICTIONARY' && liveMatch ? liveMatch.matchedKeyword : '')
    );
    setRememberInjuryKeyword(false);
    setAiError(null);
    setAiSuggestion(null);
    setInjuryDateInput(rec.injuryDate || currentGameDate);
    setDurationValueInput(String(rec.originalDurationValue));
    setDurationUnitInput(rec.originalDurationUnit);
    setInjurySaving(false);
    setSaving(false);
    setInjuryModalError(null);
    setInjuryModalSuccess(null);
    setFieldErrors({});
    setIsInjuryModalOpen(true);
    window.setTimeout(() => {
      modalScrollRef.current?.scrollTo({ top: 0 });
    }, 0);
  };

  const handleCloseInjuryModal = () => {
    cancelAiClassification();
    setShowInjurySuggestions(false);
    setInjurySaving(false);
    setSaving(false);
    setInjuryModalError(null);
    setInjuryModalSuccess(null);
    setFieldErrors({});
    setIsInjuryModalOpen(false);
  };

  const handleInjuryNameChange = (nextName: string) => {
    setInjuryNameInput(nextName);
    setInjuryModalError(null);
    setInjuryModalSuccess(null);
    setFieldErrors((prev) => ({ ...prev, injuryName: undefined }));
    cancelAiClassification();
    setAiError(null);
    setAiSuggestion(null);

    if (!data) return;
    const match = matchInjuryByKeyword(
      nextName,
      data.settings.keywordDictionary,
      data.settings.injuryTypes
    );
    if (match) {
      setSelectedInjuryTypeId(match.category.id);
      setCategorySource('DICTIONARY');
      setMatchedKeywordText(match.matchedKeyword);
      setRememberInjuryKeyword(false);
      setFieldErrors((prev) => ({ ...prev, category: undefined }));
    } else {
      setMatchedKeywordText('');
      if (categorySource === 'DICTIONARY' || categorySource === 'AI') {
        setSelectedInjuryTypeId('');
        setCategorySource(null);
        setRememberInjuryKeyword(false);
      }
    }
  };

  const currentKeywordMatch = useMemo(() => {
    if (!data) return null;
    return matchInjuryByKeyword(
      injuryNameInput,
      data.settings.keywordDictionary,
      data.settings.injuryTypes
    );
  }, [data, injuryNameInput]);

  // Saran otomatis nama cedera: gabungan dari riwayat catatan sebelumnya + kamus kata kunci
  const injuryNameSuggestions = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const results: { label: string; source: 'HISTORY' | 'DICTIONARY'; categoryName?: string }[] = [];

    const catMap = new Map<string, string>();
    for (const t of data.settings.injuryTypes) {
      catMap.set(t.id, t.name);
    }

    for (const rec of data.injuryRecords) {
      const nm = (rec.injuryName || '').trim();
      if (!nm) continue;
      const lower = nm.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      results.push({
        label: nm,
        source: 'HISTORY',
        categoryName: rec.injuryTypeName || catMap.get(rec.injuryTypeId) || undefined,
      });
    }

    for (const entry of data.settings.keywordDictionary) {
      const kw = (entry.keyword || '').trim();
      if (!kw) continue;
      const lower = kw.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      results.push({
        label: kw,
        source: 'DICTIONARY',
        categoryName: catMap.get(entry.categoryId),
      });
    }

    const q = injuryNameInput.trim().toLowerCase();
    const filtered = q
      ? results.filter(
          (item) =>
            item.label.toLowerCase().includes(q) && item.label.toLowerCase() !== q
        )
      : results;

    return filtered.slice(0, 10);
  }, [data, injuryNameInput]);

  const handleClassifyInjuryWithAi = async () => {
    if (!data) return;
    const cleanName = injuryNameInput.trim();
    if (!cleanName) {
      setInjuryModalError('Masukkan nama cedera sebelum meminta penggolongan AI.');
      return;
    }

    cancelAiClassification();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setAiClassifying(true);
    setAiError(null);
    setAiSuggestion(null);
    setAiAttemptStatus('Menggolongkan cedera dengan AI...');

    const retryDelaysMs = [2000, 5000, 10000];
    const maxAttempts = retryDelaysMs.length + 1;

    const sleepWithAbort = (ms: number, signal: AbortSignal) =>
      new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        const timer = window.setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        }, ms);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });

    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (controller.signal.aborted) break;

        if (attempt > 0) {
          setAiAttemptStatus(
            `Mengulang panggilan AI (percobaan ${attempt + 1}/${maxAttempts})...`
          );
        }

        const timeoutId = window.setTimeout(() => {
          controller.abort();
        }, 45000);

        let res: Response;
        try {
          res = await fetch('/api/medical/classify-injury', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              injuryName: cleanName,
              categories: data.settings.injuryTypes.map((t) => ({
                id: t.id,
                name: t.name,
                effectivenessPercent: t.effectivenessPercent,
              })),
            }),
            signal: controller.signal,
          });
        } finally {
          window.clearTimeout(timeoutId);
        }

        if (res.ok) {
          const payload = await res.json();
          if (payload?.suggestion?.categoryId) {
            setAiSuggestion({
              categoryId: payload.suggestion.categoryId,
              categoryName: payload.suggestion.categoryName,
              reason: payload.suggestion.reason,
            });
            setAiClassifying(false);
            setAiAttemptStatus(null);
            aiAbortRef.current = null;
            return;
          }
          throw new Error('Respons AI tidak lengkap.');
        }

        const isRetryable = res.status === 503 || res.status === 429;
        if (isRetryable && attempt < retryDelaysMs.length) {
          const delayMs = retryDelaysMs[attempt];
          setAiAttemptStatus(
            `Layanan AI sibuk (${res.status}), mencoba ulang dalam ${delayMs / 1000} detik...`
          );
          await sleepWithAbort(delayMs, controller.signal);
          continue;
        }

        throw new Error('Layanan AI sedang sibuk, pilih golongan manual');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        // Jika dibatalkan oleh pengguna, jangan tampilkan error busy
        setAiClassifying(false);
        setAiAttemptStatus(null);
        aiAbortRef.current = null;
        return;
      }
      setAiError('Layanan AI sedang sibuk, pilih golongan manual');
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiClassifying(false);
      setAiAttemptStatus(null);
    }
  };

  const handleConfirmAiSuggestion = () => {
    if (!aiSuggestion) return;
    setSelectedInjuryTypeId(aiSuggestion.categoryId);
    setCategorySource('AI');
    setMatchedKeywordText('');
    setAiSuggestion(null);
    setAiError(null);
    setInjuryModalError(null);
    setFieldErrors((prev) => ({ ...prev, category: undefined }));
  };

  // Pilihan pemain di modal Catat Cedera: selalu memuat semua pemain Skuad Utama dan U21, termasuk yang sudah punya catatan cedera
  const filteredPlayersForModal = useMemo(() => {
    const q = debouncedModalPlayerSearch.trim().toLowerCase();
    return [...players]
      .filter((p) => {
        const isFirstOrU21 = p.category === 'FIRST_TEAM' || p.category === 'U21';
        const isEditingCurrentPlayer = Boolean(editingRecord && editingRecord.playerId === p.id);
        if (!isFirstOrU21 && !isEditingCurrentPlayer) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [players, debouncedModalPlayerSearch, editingRecord]);

  const selectedPlayerObj = useMemo(() => {
    const found = players.find((p) => p.id === selectedPlayerId);
    if (found) return found;
    if (editingRecord && editingRecord.playerId === selectedPlayerId) {
      return {
        id: editingRecord.playerId,
        name: editingRecord.playerName,
        position: editingRecord.playerPosition,
      };
    }
    return null;
  }, [players, selectedPlayerId, editingRecord]);

  // Cek apakah pemain terpilih masih punya cedera aktif yang tumpang tindih dengan tanggal cedera baru
  const overlappingInjuryUntilDate = useMemo(() => {
    if (!data || !selectedPlayerObj || !isValidIsoDate(injuryDateInput)) return null;
    let latestReturn: string | null = null;
    for (const rec of data.injuryRecords) {
      if (rec.playerId !== selectedPlayerObj.id) continue;
      if (editingRecord && rec.id === editingRecord.id) continue;
      if (
        isValidIsoDate(rec.newReturnDate) &&
        rec.newReturnDate > injuryDateInput
      ) {
        if (!latestReturn || rec.newReturnDate > latestReturn) {
          latestReturn = rec.newReturnDate;
        }
      }
    }
    return latestReturn;
  }, [data, selectedPlayerObj, injuryDateInput, editingRecord]);

  // Daftar golongan cedera tersedia di modal (termasuk golongan lama jika sudah dihapus dari pengaturan)
  const modalInjuryTypeOptions = useMemo(() => {
    if (!data) return [];
    const list = [...data.settings.injuryTypes];
    if (
      editingRecord &&
      !list.some((t) => t.id === editingRecord.injuryTypeId)
    ) {
      list.push({
        id: editingRecord.injuryTypeId,
        name: `${editingRecord.injuryTypeName} (riwayat)`,
        effectivenessPercent: editingRecord.effectivenessPercentSnapshot,
      });
    }
    return list;
  }, [data, editingRecord]);

  const activeModalInjuryType = useMemo(() => {
    if (!selectedInjuryTypeId) return null;
    return modalInjuryTypeOptions.find((t) => t.id === selectedInjuryTypeId) || null;
  }, [modalInjuryTypeOptions, selectedInjuryTypeId]);

  // Level yang dipakai untuk kalkulator (jika edit, pertahankan level yang tersimpan di catatan)
  const calculatorLevelInfo = useMemo(() => {
    if (editingRecord) {
      return {
        levelId: editingRecord.appliedLevelId,
        levelName: editingRecord.appliedLevelName,
        levelPercent: editingRecord.appliedLevelPercent,
      };
    }
    return {
      levelId: activeLevel?.id || null,
      levelName: activeLevel ? activeLevel.name : 'Belum ada level',
      levelPercent: activeLevelPercent,
    };
  }, [editingRecord, activeLevel, activeLevelPercent]);

  const calculatorPreview = useMemo(() => {
    if (!data || !activeModalInjuryType) return null;
    const val = Number(durationValueInput);
    const validVal = Number.isInteger(val) && val >= 1 ? val : 0;
    const effDate = isValidIsoDate(injuryDateInput)
      ? injuryDateInput
      : currentGameDate;

    return calculateInjuryReduction({
      injuryDate: effDate,
      originalDurationValue: validVal,
      originalDurationUnit: durationUnitInput,
      levelPercent: calculatorLevelInfo.levelPercent,
      effectivenessPercent: activeModalInjuryType.effectivenessPercent,
      settings: data.settings,
    });
  }, [
    data,
    activeModalInjuryType,
    durationValueInput,
    durationUnitInput,
    injuryDateInput,
    currentGameDate,
    calculatorLevelInfo.levelPercent,
  ]);

  const checkRecordMatchesActiveFilters = (rec: MedicalInjuryRecord): boolean => {
    if (seasonFilter === 'CURRENT') {
      const matchesSeason =
        rec.seasonId === currentSeason.id ||
        (!rec.seasonId && rec.seasonYear === currentSeason.seasonYear);
      if (!matchesSeason) return false;
    }
    if (appliedFilter === 'UNAPPLIED' && rec.isAppliedInGame) return false;
    if (appliedFilter === 'APPLIED' && !rec.isAppliedInGame) return false;
    return true;
  };

  const handleSaveInjuryRecord = async (keepOpenAfterSave = false) => {
    if (!data || injurySaving) return;

    const nextErrors: {
      player?: string;
      injuryName?: string;
      category?: string;
      injuryDate?: string;
      duration?: string;
    } = {};

    if (!selectedPlayerObj) {
      nextErrors.player = 'Pilih pemain terlebih dahulu.';
    }
    const cleanInjuryName = injuryNameInput.trim();
    if (!cleanInjuryName) {
      nextErrors.injuryName = 'Nama cedera wajib diisi.';
    }
    if (!activeModalInjuryType) {
      nextErrors.category = 'Pilih golongan cedera terlebih dahulu.';
    }
    if (!isValidIsoDate(injuryDateInput)) {
      nextErrors.injuryDate = 'Tanggal cedera wajib diisi dengan format yang valid.';
    }
    const trimmedDuration = durationValueInput.trim();
    const durVal = Number(trimmedDuration);
    if (!trimmedDuration || !Number.isInteger(durVal) || durVal < 1) {
      nextErrors.duration = 'Durasi asli wajib diisi (bilangan bulat minimal 1).';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setInjuryModalError(null);
      setInjuryModalSuccess(null);

      const firstInvalidRef = nextErrors.player
        ? playerFieldRef
        : nextErrors.injuryName
        ? injuryNameFieldRef
        : nextErrors.injuryDate
        ? injuryDateFieldRef
        : nextErrors.category
        ? categoryFieldRef
        : durationFieldRef;

      window.setTimeout(() => {
        firstInvalidRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 0);
      return;
    }

    if (!selectedPlayerObj || !activeModalInjuryType) return;

    setFieldErrors({});
    setInjuryModalError(null);
    setInjuryModalSuccess(null);
    setInjurySaving(true);

    try {
      const calc = calculateInjuryReduction({
        injuryDate: injuryDateInput,
        originalDurationValue: durVal,
        originalDurationUnit: durationUnitInput,
        levelPercent: calculatorLevelInfo.levelPercent,
        effectivenessPercent: activeModalInjuryType.effectivenessPercent,
        settings: data.settings,
      });

      const now = new Date().toISOString();
      const cleanTypeName = activeModalInjuryType.name.replace(/\s+\(riwayat\)$/, '');
      const resolvedSource: MedicalInjuryCategorySource =
        categorySource || (currentKeywordMatch ? 'DICTIONARY' : 'MANUAL');
      const resolvedMatchedKeyword =
        resolvedSource === 'DICTIONARY' ? matchedKeywordText : '';

      // Jika centang "Ingat untuk nama cedera ini" aktif saat golongan dipilih via AI atau manual
      let nextSettings = data.settings;
      let addedDictionaryKeyword = false;
      if (
        rememberInjuryKeyword &&
        (resolvedSource === 'AI' || resolvedSource === 'MANUAL')
      ) {
        const lowerName = cleanInjuryName.toLowerCase();
        const existingIdx = data.settings.keywordDictionary.findIndex(
          (k) => k.keyword.trim().toLowerCase() === lowerName
        );
        let nextDictionary: MedicalKeywordEntry[];
        if (existingIdx >= 0) {
          nextDictionary = data.settings.keywordDictionary.map((k, idx) =>
            idx === existingIdx
              ? { ...k, keyword: cleanInjuryName, categoryId: activeModalInjuryType.id }
              : k
          );
        } else {
          nextDictionary = [
            {
              id: `kw_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              keyword: cleanInjuryName,
              categoryId: activeModalInjuryType.id,
            },
            ...data.settings.keywordDictionary,
          ];
        }
        nextSettings = {
          ...data.settings,
          keywordDictionary: nextDictionary,
        };
        addedDictionaryKeyword = true;
      }

      let savedRecordForFilterCheck: MedicalInjuryRecord;
      let nextRecords: MedicalInjuryRecord[];
      if (editingRecord) {
        const updated: MedicalInjuryRecord = {
          ...editingRecord,
          playerId: selectedPlayerObj.id,
          playerName: selectedPlayerObj.name,
          playerPosition: selectedPlayerObj.position,
          injuryName: cleanInjuryName,
          injuryTypeId: activeModalInjuryType.id,
          injuryTypeName: cleanTypeName,
          categorySource: resolvedSource,
          matchedKeyword: resolvedMatchedKeyword,
          effectivenessPercentSnapshot: activeModalInjuryType.effectivenessPercent,
          injuryDate: injuryDateInput,
          originalDurationValue: durVal,
          originalDurationUnit: durationUnitInput,
          originalDurationDays: calc.originalDurationDays,
          appliedLevelId: calculatorLevelInfo.levelId,
          appliedLevelName: calculatorLevelInfo.levelName,
          appliedLevelPercent: calculatorLevelInfo.levelPercent,
          effectivePercent: calc.effectivePercent,
          daysSaved: calc.daysSaved,
          newDurationDays: calc.newDurationDays,
          originalReturnDate: calc.originalReturnDate,
          newReturnDate: calc.newReturnDate,
          updatedAt: now,
        };
        savedRecordForFilterCheck = updated;
        nextRecords = data.injuryRecords.map((r) =>
          r.id === editingRecord.id ? updated : r
        );
      } else {
        const created: MedicalInjuryRecord = {
          id: `med_rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          playerId: selectedPlayerObj.id,
          playerName: selectedPlayerObj.name,
          playerPosition: selectedPlayerObj.position,
          injuryName: cleanInjuryName,
          injuryTypeId: activeModalInjuryType.id,
          injuryTypeName: cleanTypeName,
          categorySource: resolvedSource,
          matchedKeyword: resolvedMatchedKeyword,
          effectivenessPercentSnapshot: activeModalInjuryType.effectivenessPercent,
          injuryDate: injuryDateInput,
          originalDurationValue: durVal,
          originalDurationUnit: durationUnitInput,
          originalDurationDays: calc.originalDurationDays,
          appliedLevelId: calculatorLevelInfo.levelId,
          appliedLevelName: calculatorLevelInfo.levelName,
          appliedLevelPercent: calculatorLevelInfo.levelPercent,
          effectivePercent: calc.effectivePercent,
          daysSaved: calc.daysSaved,
          newDurationDays: calc.newDurationDays,
          originalReturnDate: calc.originalReturnDate,
          newReturnDate: calc.newReturnDate,
          isAppliedInGame: false,
          source: 'MANUAL',
          seasonId: currentSeason.id,
          seasonYear: currentSeason.seasonYear,
          createdAt: now,
          updatedAt: now,
        };
        savedRecordForFilterCheck = created;
        nextRecords = [created, ...data.injuryRecords];
      }

      const saved = await saveMedicalCenter(currentSave.id, currentSave.userId, {
        ...data,
        settings: nextSettings,
        injuryRecords: nextRecords,
      });

      setData(saved);
      setError(null);
      if (addedDictionaryKeyword) {
        syncSettingsDrafts(saved.settings);
      }

      let learnedText: string | null = null;
      if (!editingRecord) {
        try {
          const learnRes = await recordAutoLearnedInjuryFromMedical({
            saveId: currentSave.id,
            userId: currentSave.userId,
            injuryName: cleanInjuryName,
            injuryTypeId: activeModalInjuryType.id,
            injuryTypeName: cleanTypeName,
            originalDurationDays: calc.originalDurationDays,
            source: 'MANUAL',
            keywordDictionary: saved.settings.keywordDictionary,
            injuryTypes: saved.settings.injuryTypes,
          });
          if (learnRes.unexpectedData) {
            onUnexpectedEventsSynced?.(learnRes.unexpectedData);
          }
          if (learnRes.status === 'LEARNED' && learnRes.learnedName) {
            learnedText = `Cedera baru dipelajari: ${learnRes.learnedName}`;
            setLearnedInjuryNotice(learnedText);
            window.setTimeout(() => {
              setLearnedInjuryNotice((prev) => (prev === learnedText ? null : prev));
            }, 6000);
          }
        } catch {
          // Kegagalan belajar otomatis tidak membatalkan catatan cedera yang sudah tersimpan
        }
      }

      const isVisibleWithFilters = checkRecordMatchesActiveFilters(savedRecordForFilterCheck);
      setHiddenByFilterNotice(!isVisibleWithFilters);

      const toastText = editingRecord
        ? 'Catatan cedera diperbarui.'
        : 'Cedera dicatat';
      showTempSuccess(toastText);

      if (keepOpenAfterSave && !editingRecord) {
        resetAddInjuryForm(
          learnedText
            ? `Cedera dicatat. ${learnedText}. Silakan isi data cedera berikutnya.`
            : 'Cedera dicatat. Silakan isi data cedera berikutnya.'
        );
        window.setTimeout(() => {
          modalScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        }, 0);
      } else {
        handleCloseInjuryModal();
      }
    } catch (err) {
      const firestoreErr = formatFirestoreError(err);
      setInjuryModalError(firestoreErr);
      setError(firestoreErr);
      window.setTimeout(() => {
        modalErrorBannerRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }, 0);
    } finally {
      setInjurySaving(false);
      setSaving(false);
    }
  };

  const handleToggleRecordApplied = async (recordId: string) => {
    if (!data) return;
    const targetRec = data.injuryRecords.find((r) => r.id === recordId);
    if (!targetRec) return;
    const nextApplied = !targetRec.isAppliedInGame;
    const nextRecords = data.injuryRecords.map((r) =>
      r.id === recordId
        ? { ...r, isAppliedInGame: nextApplied, updatedAt: new Date().toISOString() }
        : r
    );
    await persistData({ ...data, injuryRecords: nextRecords });

    if (targetRec.source === 'UNEXPECTED_EVENT') {
      try {
        const syncedUe = await syncUnexpectedTaskAppliedFromMedicalRecord({
          saveId: currentSave.id,
          userId: currentSave.userId,
          record: targetRec,
          nextApplied,
          currentGameDate,
        });
        if (syncedUe) {
          onUnexpectedEventsSynced?.(syncedUe);
        }
      } catch (err) {
        setError(formatFirestoreError(err));
      }
    }
  };

  const handleConfirmDeleteRecord = async () => {
    if (!data || !confirmState.targetRecordId) return;
    const nextRecords = data.injuryRecords.filter(
      (r) => r.id !== confirmState.targetRecordId
    );
    await persistData(
      { ...data, injuryRecords: nextRecords },
      'Catatan cedera dihapus.'
    );
  };

  const handleCopyUnappliedList = async () => {
    const lines = unappliedFilteredRecords.map(
      (r) =>
        `${r.playerName}: ubah durasi cedera menjadi ${r.newDurationDays} hari (dari ${r.originalDurationDays} hari)`
    );
    if (lines.length === 0) return;

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedList(true);
      setTimeout(() => setCopiedList(false), 2500);
    } catch {
      setError('Gagal menyalin daftar ke clipboard browser.');
    }
  };

  if (loading) {
    return <WorkspaceSkeleton label="Memuat data Medical Center..." />;
  }

  const medCell = isMedCompact ? 'py-2 px-3' : 'py-3 px-3.5';

  return (
    <div className="space-y-6">
      <PageHeroBand
        moduleGroup="facilities"
        eyebrow={`Data Save · Musim aktif ${currentSeason.seasonYear}`}
        title="Medical Center"
        subtitle="Kelola fasilitas medis, aturan realisme pemulihan, dan kalkulator pengurangan durasi cedera pemain."
        icon={<Stethoscope className="w-5 h-5" />}
        stats={[
          {
            label: 'Level Medis Aktif',
            value: activeLevel ? activeLevel.name : 'Belum Dibuka',
            hint: `Pengurangan -${activeLevelPercent}% · Menggantikan level sebelumnya`,
            tone: 'accent',
          },
          {
            label: `Dihemat Musim ${currentSeason.seasonYear}`,
            value: `${totalDaysSavedStats.seasonTotal} hari`,
            numericValue: totalDaysSavedStats.seasonTotal,
            formatValue: (n) => `${Math.round(n)} hari`,
            hint: 'Total pengurangan durasi cedera musim ini',
            tone: 'success',
          },
          {
            label: 'Dihemat Keseluruhan',
            value: `${totalDaysSavedStats.overallTotal} hari`,
            numericValue: totalDaysSavedStats.overallTotal,
            formatValue: (n) => `${Math.round(n)} hari`,
            hint: `${totalDaysSavedStats.unappliedCount} catatan belum diterapkan di game`,
          },
        ]}
        actions={
          <AppButton
            type="button"
            variant="primary"
            onClick={openAddInjuryModal}
            className="shrink-0 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Cedera</span>
          </AppButton>
        }
        belowStats={
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs text-[var(--app-text-secondary)]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Total pengeluaran:</span>
                <strong className="font-mono text-amber-700 dark:text-amber-300">
                  {formatMedicalEuro(totalBuildSpent)}
                </strong>
                <span className="text-[var(--app-text-muted)]">
                  (Perawatan:{' '}
                  {activeLevel?.annualMaintenanceCost !== null &&
                  activeLevel?.annualMaintenanceCost !== undefined
                    ? `${formatMedicalEuro(activeLevel.annualMaintenanceCost)}/thn`
                    : 'Tidak ada'}
                  )
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span className="break-words">
                  Durasi cedera di game tidak berubah otomatis.
                </span>
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-teal-500" />
              <span>Tanggal game:</span>
              <strong className="text-[var(--app-text)]">{formatShortIdDate(currentGameDate)}</strong>
            </div>
          </div>
        }
      />

      {/* Alerts */}
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
          title="Gagal Menyimpan / Memuat Data Medical Center"
        >
          <span className="font-mono text-[11px] break-words block">{error}</span>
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

      {learnedInjuryNotice && (
        <div className="app-toast-in">
          <AppAlert
            tone="info"
            icon={<Sparkles className="w-4 h-4 text-[var(--club-secondary-text)]" />}
            action={
              <button
                type="button"
                onClick={() => setLearnedInjuryNotice(null)}
                aria-label="Tutup pemberitahuan"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            }
          >
            <span className="font-semibold">{learnedInjuryNotice}</span>
          </AppAlert>
        </div>
      )}

      {hiddenByFilterNotice && (
        <AppAlert
          tone="warning"
          icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
          action={
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setSeasonFilter('ALL');
                setAppliedFilter('ALL');
                setRecordSearch('');
                setHiddenByFilterNotice(false);
              }}
            >
              Tampilkan
            </AppButton>
          }
        >
          Catatan baru tersembunyi oleh filter
        </AppAlert>
      )}

      {/* ============================================================== */}
      {/* BAGIAN 1: 4 LEVEL MEDICAL CENTER                               */}
      {/* ============================================================== */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-[var(--club-accent-text)]" />
            <span>Level Fasilitas Medical Center (4 Level Tetap)</span>
          </h2>
          {lastUnlockRecord && (
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() =>
                setConfirmState({
                  isOpen: true,
                  type: 'CANCEL_LAST_UNLOCK',
                  title: 'Batalkan Pembukaan Level Terakhir',
                  message: `Batalkan pembukaan level ${lastUnlockRecord.levelName}? Catatan cedera yang sudah tersimpan tetap mempertahankan level yang tercatat sebelumnya.`,
                  confirmLabel: 'Batalkan Pembukaan',
                  isDestructive: true,
                })
              }
              className="text-rose-600 dark:text-rose-300 self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Batalkan Level Terakhir ({lastUnlockRecord.levelName})</span>
            </AppButton>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {sortedLevels.map((lvl, idx) => {
            const isUnlocked = unlockedLevelIds.has(lvl.id);
            const isNext = !isUnlocked && nextUnlockableLevelId === lvl.id;
            const isActiveHighest = activeLevel?.id === lvl.id;
            const unlockRec = data?.unlockHistory.find((r) => r.levelId === lvl.id) || null;

            return (
              <StaggerItem key={lvl.id} index={idx}>
                <div
                  className={`${APP_CARD_CLS} ${APP_CARD_INTERACTIVE_CLS} h-full p-4 flex flex-col justify-between gap-3.5 ${
                    isActiveHighest
                      ? 'border-teal-500/45 ring-1 ring-teal-500/25'
                      : isUnlocked
                      ? 'border-emerald-500/35'
                      : isNext
                      ? 'border-amber-500/45'
                      : 'opacity-85'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-extrabold text-[var(--app-text)] flex items-center justify-center shrink-0 tabular-nums">
                          L{lvl.levelNumber}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[var(--app-text)] truncate" title={lvl.name}>
                            {lvl.name}
                          </h3>
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                            Pengurangan -{lvl.reductionPercent}%
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditLevelModal(lvl)}
                        title={`Edit ${lvl.name}`}
                        aria-label={`Edit ${lvl.name}`}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer shrink-0"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <AnimatedProgressBar
                      value={lvl.reductionPercent}
                      max={100}
                      tone={isActiveHighest ? 'teal' : isUnlocked ? 'success' : 'club'}
                      heightClass="h-1.5"
                    />

                    {/* Status */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--app-text-muted)]">Status:</span>
                      {isUnlocked ? (
                        <StatusBadge
                          tone={isActiveHighest ? 'teal' : 'success'}
                          icon={<Unlock className="w-3 h-3" />}
                        >
                          {isActiveHighest ? 'Aktif' : 'Sudah dibuka'}
                        </StatusBadge>
                      ) : isNext ? (
                        <StatusBadge tone="warning">Bisa dibuka</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral" icon={<Lock className="w-3 h-3" />}>
                          Terkunci
                        </StatusBadge>
                      )}
                    </div>

                    {/* Costs */}
                    <div className="p-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--app-text-muted)]">Biaya bangun:</span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          {formatMedicalEuro(lvl.buildCost)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[var(--app-text-muted)]">Perawatan tahunan:</span>
                        <span className="font-mono text-[var(--app-text-secondary)] tabular-nums">
                          {lvl.annualMaintenanceCost !== null &&
                          lvl.annualMaintenanceCost !== undefined
                            ? `${formatMedicalEuro(lvl.annualMaintenanceCost)}/thn`
                            : 'Opsional (kosong)'}
                        </span>
                      </div>
                    </div>

                    {/* Unlock Details */}
                    {isUnlocked && unlockRec && (
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5 space-y-0.5 tabular-nums">
                        <div>
                          Musim {unlockRec.seasonYear || '-'} · {formatShortIdDate(unlockRec.gameDate)}
                        </div>
                        <div className="text-[var(--app-text-secondary)] break-words">
                          {unlockRec.method === 'BUILD'
                            ? `Dibangun (${formatMedicalEuro(unlockRec.costPaid)})`
                            : `Hadiah gratis: ${unlockRec.rewardSourceLabel}`}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {isNext && (
                    <div className="pt-2 border-t border-[var(--app-border)] space-y-2">
                      <AppButton
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={saving}
                        onClick={() => openUnlockModal(lvl, 'BUILD')}
                        className="w-full"
                      >
                        <Hammer className="w-3.5 h-3.5" />
                        <span>Bangun Level ({formatMedicalEuro(lvl.buildCost)})</span>
                      </AppButton>
                      <AppButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        onClick={() => openUnlockModal(lvl, 'REWARD')}
                        className="w-full"
                      >
                        <Gift className="w-3.5 h-3.5 text-amber-500" />
                        <span>Buka lewat hadiah (Gratis)</span>
                      </AppButton>
                    </div>
                  )}

                  {!isUnlocked && !isNext && (
                    <div className="pt-2 border-t border-[var(--app-border)] text-[11px] text-[var(--app-text-muted)] text-center">
                      Buka level sebelumnya terlebih dahulu
                    </div>
                  )}
                </div>
              </StaggerItem>
            );
          })}
        </div>
      </section>

      {/* ============================================================== */}
      {/* BAGIAN 2: CATATAN CEDERA SKUAD                                 */}
      {/* ============================================================== */}
      <section className={`${APP_CARD_CLS} overflow-hidden`}>
        <div className="p-4 sm:p-5 border-b border-[var(--app-border)] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[var(--club-accent-text)]" />
                <span>Daftar Catatan Cedera</span>
              </h2>
              <p className="text-xs text-[var(--app-text-muted)] mt-0.5 tabular-nums">
                Total hari dihemat — Musim {currentSeason.seasonYear}:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {totalDaysSavedStats.seasonTotal} hari
                </strong>{' '}
                · Keseluruhan:{' '}
                <strong className="text-[var(--app-text)]">
                  {totalDaysSavedStats.overallTotal} hari
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyUnappliedList}
                disabled={unappliedFilteredRecords.length === 0}
              >
                {copiedList ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-300">Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                    <span>Salin daftar ({unappliedFilteredRecords.length})</span>
                  </>
                )}
              </AppButton>

              <div className="hidden md:block">
                <TableDensityControl density={medDensity} onChange={setMedDensity} />
              </div>

              <ColumnVisibilityControl
                columns={MED_RECORD_COLUMNS}
                isVisible={isMedColVisible}
                onToggle={toggleMedCol}
                onReset={resetMedCols}
                hiddenCount={hiddenMedCols}
              />
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={recordSearch}
                onChange={(e) => setRecordSearch(e.target.value)}
                placeholder="Cari pemain, nama cedera, atau golongan..."
                className={`${APP_INPUT_CLS} pl-9 pr-8`}
              />
              {recordSearch && (
                <button
                  type="button"
                  onClick={() => setRecordSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <ResponsiveFilterControls
              activeFilterCount={activeRecordFilterCount}
              onResetFilters={() => {
                setSeasonFilter('ALL');
                setAppliedFilter('ALL');
                setHiddenByFilterNotice(false);
              }}
            >
              {/* Filter Musim */}
              <div className="flex items-center gap-1 p-1 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSeasonFilter('ALL');
                    if (appliedFilter === 'ALL') setHiddenByFilterNotice(false);
                  }}
                  className={`flex-1 md:flex-none min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    seasonFilter === 'ALL'
                      ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  Semua Musim
                </button>
                <button
                  type="button"
                  onClick={() => setSeasonFilter('CURRENT')}
                  className={`flex-1 md:flex-none min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    seasonFilter === 'CURRENT'
                      ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  Musim {currentSeason.seasonYear}
                </button>
              </div>

              {/* Filter Status Terapkan */}
              <div className="flex items-center gap-1 p-1 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'UNAPPLIED', label: 'Belum diterapkan' },
                    { id: 'APPLIED', label: 'Sudah diterapkan' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setAppliedFilter(tab.id);
                      if (
                        (tab.id === 'ALL' || tab.id === 'UNAPPLIED') &&
                        seasonFilter === 'ALL'
                      ) {
                        setHiddenByFilterNotice(false);
                      }
                    }}
                    className={`flex-1 md:flex-none min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      appliedFilter === tab.id
                        ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </ResponsiveFilterControls>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-4 sm:p-5">
            <AppEmptyState
              icon={<Stethoscope className="w-6 h-6" />}
              title="Belum ada catatan cedera"
              description="Belum ada catatan cedera yang cocok dengan filter saat ini."
              action={
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddInjuryModal}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Catat Cedera Pertama</span>
                </AppButton>
              }
            />
          </div>
        ) : (
          <>
            {/* Mobile Cards (<768px) */}
            <div className="md:hidden divide-y divide-[var(--app-border)]">
              {visibleRecords.map((rec, idx) => {
                const adaptThreshold = Math.max(
                  1,
                  Number(data?.settings.adaptationMinNewDurationDays) || 42
                );
                const showAdaptation =
                  rec.newDurationDays >= adaptThreshold &&
                  Boolean(data?.settings.adaptationNote?.trim());
                const displayInjuryName = (rec.injuryName || rec.injuryTypeName || '-').trim();

                return (
                  <StaggerItem key={rec.id} index={idx}>
                    <div
                      className={`p-4 space-y-2.5 ${
                        rec.isAppliedInGame ? 'opacity-80 bg-[var(--app-surface-2)]/40' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <PlayerAvatar name={rec.playerName} size="sm" />
                            <h3
                              className="text-sm font-bold text-[var(--app-text)] truncate"
                              title={rec.playerName}
                            >
                              {rec.playerName}
                            </h3>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)]">
                              {rec.playerPosition}
                            </span>
                            <StatusBadge tone={rec.isAppliedInGame ? 'success' : 'warning'}>
                              {rec.isAppliedInGame ? 'Sudah diterapkan' : 'Belum diterapkan'}
                            </StatusBadge>
                          </div>
                          <p className="text-xs font-semibold text-[var(--club-accent-text)] mt-1 break-words">
                            {rec.injuryNameId
                              ? `${displayInjuryName} (${rec.injuryNameId})`
                              : displayInjuryName}
                          </p>
                          {rec.source === 'UNEXPECTED_EVENT' && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                              Kejadian Tak Terduga
                            </span>
                          )}
                        </div>

                      <ResponsiveActionMenu
                        ariaLabel={`Aksi catatan ${rec.playerName}`}
                        items={[
                          {
                            id: 'toggle',
                            label: rec.isAppliedInGame
                              ? 'Tandai Belum Diterapkan'
                              : 'Tandai Sudah Diterapkan',
                            icon: <Check className="w-3.5 h-3.5" />,
                            tone: 'accent',
                            onClick: () => handleToggleRecordApplied(rec.id),
                          },
                          {
                            id: 'edit',
                            label: 'Edit Catatan',
                            icon: <Edit2 className="w-3.5 h-3.5" />,
                            onClick: () => openEditInjuryModal(rec),
                          },
                          {
                            id: 'delete',
                            label: 'Hapus Catatan',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger',
                            onClick: () =>
                              setConfirmState({
                                isOpen: true,
                                type: 'DELETE_RECORD',
                                targetRecordId: rec.id,
                                title: 'Hapus Catatan Cedera',
                                message: `Hapus catatan cedera "${rec.playerName}" (${displayInjuryName})?`,
                                confirmLabel: 'Hapus',
                                isDestructive: true,
                              }),
                          },
                        ]}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-2.5 tabular-nums">
                      <div>
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          Durasi Baru (Asli)
                        </span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {rec.newDurationDays} hari
                        </span>{' '}
                        <span className="text-[11px] text-[var(--app-text-muted)]">
                          (
                          {formatOriginalDurationDisplay(
                            rec.originalDurationValue,
                            rec.originalDurationUnit,
                            rec.originalDurationDays
                          )}
                          )
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          Dihemat / Kembali
                        </span>
                        <span className="font-bold text-[var(--app-text)]">
                          {rec.daysSaved > 0 ? `-${rec.daysSaved} hari` : '0 hari'}
                        </span>{' '}
                        <span className="text-[11px] text-[var(--app-text-muted)]">
                          · {formatShortIdDate(rec.newReturnDate)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          Golongan ({rec.effectivePercent}%)
                        </span>
                        <span className="text-[var(--app-text-secondary)] truncate block">
                          {rec.injuryTypeName}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          Tanggal Cedera
                        </span>
                        <span className="text-[var(--app-text-secondary)]">
                          {formatShortIdDate(rec.injuryDate)} · {rec.seasonYear || '-'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--app-text-secondary)] cursor-pointer select-none min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={rec.isAppliedInGame}
                          onChange={() => handleToggleRecordApplied(rec.id)}
                          className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer"
                        />
                        <span>Sudah diterapkan di game</span>
                      </label>
                    </div>

                    {showAdaptation && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <span className="break-words">
                          <strong className="font-bold">Masa adaptasi:</strong>{' '}
                          {data?.settings.adaptationNote}
                        </span>
                      </div>
                    )}
                    </div>
                  </StaggerItem>
                );
              })}
            </div>

            {/* Desktop Table (>=768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                    <th className="py-3 px-3.5">Diterapkan</th>
                    <th className="py-3 px-3.5">Pemain</th>
                    {isMedColVisible('injury') && (
                      <th className="py-3 px-3.5">Cedera &amp; Golongan</th>
                    )}
                    {isMedColVisible('date') && <th className="py-3 px-3.5">Tanggal</th>}
                    {isMedColVisible('origDuration') && (
                      <th className="py-3 px-3.5">Durasi Asli</th>
                    )}
                    {isMedColVisible('newDuration') && (
                      <th className="py-3 px-3.5">Durasi Baru</th>
                    )}
                    {isMedColVisible('saved') && <th className="py-3 px-3.5">Dihemat</th>}
                    {isMedColVisible('returnDate') && (
                      <th className="py-3 px-3.5">Tanggal Kembali</th>
                    )}
                    <th className="py-3 px-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)] text-xs">
                  {visibleRecords.map((rec) => {
                    const adaptThreshold = Math.max(
                      1,
                      Number(data?.settings.adaptationMinNewDurationDays) || 42
                    );
                    const showAdaptation =
                      rec.newDurationDays >= adaptThreshold &&
                      Boolean(data?.settings.adaptationNote?.trim());
                    const displayInjuryName = (rec.injuryName || rec.injuryTypeName || '-').trim();

                    return (
                      <tr
                        key={rec.id}
                        className={`transition-colors ${
                          rec.isAppliedInGame
                            ? 'bg-[var(--app-surface-2)]/40 text-[var(--app-text-muted)]'
                            : 'hover:bg-[var(--app-surface-2)]/60 text-[var(--app-text)]'
                        }`}
                      >
                        <td className={`${medCell} align-top`}>
                          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={rec.isAppliedInGame}
                              onChange={() => handleToggleRecordApplied(rec.id)}
                              className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer"
                            />
                            <span className="text-[11px] whitespace-nowrap">
                              {rec.isAppliedInGame ? 'Sudah' : 'Belum'}
                            </span>
                          </label>
                        </td>

                        <td className={`${medCell} align-top`}>
                          <div className="flex items-center gap-2">
                            <PlayerAvatar name={rec.playerName} size="xs" />
                            <div>
                              <div className="font-bold text-[var(--app-text)]">{rec.playerName}</div>
                              <div className="text-[11px] text-[var(--app-text-muted)]">
                                {rec.playerPosition} · Musim {rec.seasonYear || '-'}
                              </div>
                            </div>
                          </div>
                          {showAdaptation && (
                            <div className="mt-1.5 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5 max-w-xs">
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                              <span className="break-words">
                                <strong>Masa adaptasi:</strong> {data?.settings.adaptationNote}
                              </span>
                            </div>
                          )}
                        </td>

                        {isMedColVisible('injury') && (
                          <td className={`${medCell} align-top`}>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[var(--app-text)]">
                                {rec.injuryNameId
                                  ? `${displayInjuryName} (${rec.injuryNameId})`
                                  : displayInjuryName}
                              </span>
                              {rec.source === 'UNEXPECTED_EVENT' && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                                  Kejadian Tak Terduga
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">
                              Golongan: <span>{rec.injuryTypeName}</span>
                            </div>
                            <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                              {rec.appliedLevelName} ({rec.appliedLevelPercent}%) ×{' '}
                              {rec.effectivenessPercentSnapshot}% ={' '}
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                {rec.effectivePercent}%
                              </span>
                            </div>
                          </td>
                        )}

                        {isMedColVisible('date') && (
                          <td className={`${medCell} align-top tabular-nums whitespace-nowrap`}>
                            {formatShortIdDate(rec.injuryDate)}
                          </td>
                        )}

                        {isMedColVisible('origDuration') && (
                          <td className={`${medCell} align-top tabular-nums`}>
                            {formatOriginalDurationDisplay(
                              rec.originalDurationValue,
                              rec.originalDurationUnit,
                              rec.originalDurationDays
                            )}
                          </td>
                        )}

                        {isMedColVisible('newDuration') && (
                          <td className={`${medCell} align-top tabular-nums font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap`}>
                            {rec.newDurationDays} hari
                          </td>
                        )}

                        {isMedColVisible('saved') && (
                          <td className={`${medCell} align-top tabular-nums whitespace-nowrap`}>
                            <span
                              className={`font-bold ${
                                rec.daysSaved > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[var(--app-text-muted)]'
                              }`}
                            >
                              {rec.daysSaved > 0 ? `-${rec.daysSaved} hari` : '0 hari'}
                            </span>
                          </td>
                        )}

                        {isMedColVisible('returnDate') && (
                          <td className={`${medCell} align-top tabular-nums whitespace-nowrap`}>
                            <div className="font-semibold text-[var(--app-text)]">
                              {formatShortIdDate(rec.newReturnDate)}
                            </div>
                            {rec.newReturnDate !== rec.originalReturnDate && (
                              <div className="text-[11px] text-[var(--app-text-muted)] line-through">
                                {formatShortIdDate(rec.originalReturnDate)}
                              </div>
                            )}
                          </td>
                        )}

                        <td className={`${medCell} align-top text-right whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditInjuryModal(rec)}
                              title="Edit catatan cedera"
                              aria-label={`Edit catatan ${rec.playerName}`}
                              className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  type: 'DELETE_RECORD',
                                  targetRecordId: rec.id,
                                  title: 'Hapus Catatan Cedera',
                                  message: `Hapus catatan cedera "${rec.playerName}" (${displayInjuryName})?`,
                                  confirmLabel: 'Hapus',
                                  isDestructive: true,
                                })
                              }
                              title="Hapus catatan cedera"
                              aria-label={`Hapus catatan ${rec.playerName}`}
                              className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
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

            <LoadMoreControls
              totalCount={filteredRecords.length}
              visibleCount={visibleRecordsCount}
              step={20}
              onLoadMore={setVisibleRecordsCount}
              itemLabel="catatan cedera"
            />
          </>
        )}
      </section>

      {/* ============================================================== */}
      {/* BAGIAN 3: PENGATURAN ATURAN REALISME                           */}
      {/* ============================================================== */}
      <section className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-5`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
              <Settings className="w-4 h-4 text-[var(--club-accent-text)]" />
              <span>Pengaturan Aturan Realisme (Per Save)</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)] mt-0.5 break-words">
              Mengatur efektivitas jenis cedera, ambang minimal, batas hari dihemat, dan saran masa adaptasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() =>
                setConfirmState({
                  isOpen: true,
                  type: 'RESET_SETTINGS',
                  title: 'Reset Pengaturan Realisme',
                  message:
                    'Kembalikan semua aturan realisme Medical Center ke nilai awal bawaan?',
                  confirmLabel: 'Reset Pengaturan',
                  isDestructive: false,
                })
              }
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Awal</span>
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              disabled={saving}
              onClick={handleSaveSettings}
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Pengaturan</span>
            </AppButton>
          </div>
        </div>

        {settingsError && (
          <AppAlert
            tone="danger"
            icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
          >
            {settingsError}
          </AppAlert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Kiri: Efektivitas Menurut Jenis Cedera */}
          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                a. Efektivitas Menurut Jenis Cedera
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                Persen efektif = Persen level aktif × Efektivitas jenis cedera.
              </p>
            </div>

            <div className="space-y-2">
              {settingsDraft.injuryTypes.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-2"
                >
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      handleUpdateInjuryTypeField(item.id, 'name', e.target.value)
                    }
                    placeholder="Nama jenis cedera"
                    className={`${APP_INPUT_CLS} flex-1 min-w-0`}
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={200}
                      step="1"
                      value={item.effectivenessPercent}
                      onChange={(e) =>
                        handleUpdateInjuryTypeField(
                          item.id,
                          'effectivenessPercent',
                          e.target.value
                        )
                      }
                      className={`${APP_INPUT_CLS} w-20 text-right tabular-nums`}
                    />
                    <span className="text-xs text-[var(--app-text-muted)]">%</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Tambah jenis cedera baru */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
              <input
                type="text"
                value={newInjuryTypeName}
                onChange={(e) => setNewInjuryTypeName(e.target.value)}
                placeholder="Tambah jenis cedera baru..."
                className={`${APP_INPUT_CLS} flex-1 min-w-[160px]`}
              />
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={200}
                  value={newInjuryTypeEff}
                  onChange={(e) => setNewInjuryTypeEff(e.target.value)}
                  className={`${APP_INPUT_CLS} w-20 text-right tabular-nums`}
                />
                <span className="text-xs text-[var(--app-text-muted)]">%</span>
              </div>
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddInjuryType}
                className="shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>Tambah</span>
              </AppButton>
            </div>
          </div>

          {/* Kanan: Ambang, Pembulatan, Batas Maks, Masa Adaptasi */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  b. Ambang Minimal Durasi Asli (hari)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={minDurationInput}
                  onChange={(e) => setMinDurationInput(e.target.value)}
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
                <p className="text-[11px] text-[var(--app-text-muted)] mt-1">
                  Pengurangan hanya berlaku jika durasi asli ≥ nilai ini.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  d. Batas Hari Dihemat per Cedera (opsional)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={maxSavedInput}
                  onChange={(e) => setMaxSavedInput(e.target.value)}
                  placeholder="contoh: 28"
                  className={`${APP_INPUT_CLS} tabular-nums`}
                />
                <p className="text-[11px] text-[var(--app-text-muted)] mt-1">
                  Kosong = tanpa batas maksimum.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text-secondary)] break-words">
              <strong className="text-[var(--app-text)]">c. Pembulatan:</strong> Hari yang dihemat selalu dibulatkan ke bawah menjadi hari bulat (misal 3,8 hari → 3 hari).
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--app-text)]">
                  e. Masa Adaptasi (jika durasi baru minimal):
                </label>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={adaptMinInput}
                    onChange={(e) => setAdaptMinInput(e.target.value)}
                    className={`${APP_INPUT_CLS} w-20 text-right tabular-nums`}
                  />
                  <span className="text-xs text-[var(--app-text-muted)]">hari</span>
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                  Catatan saran masa adaptasi (hanya catatan pengingat):
                </label>
                <input
                  type="text"
                  value={settingsDraft.adaptationNote}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({
                      ...prev,
                      adaptationNote: e.target.value,
                    }))
                  }
                  placeholder={DEFAULT_MEDICAL_ADAPTATION_NOTE}
                  className={APP_INPUT_CLS}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Kamus Kata Kunci Golongan Cedera */}
        <div className="pt-4 border-t border-[var(--app-border)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>f. Kamus Kata Kunci Golongan Cedera ({settingsDraft.keywordDictionary.length})</span>
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                Dipakai untuk mengisi Golongan otomatis saat mengetik nama cedera (tidak membedakan huruf besar/kecil). Jika beberapa kata kunci cocok dengan golongan berbeda, golongan dengan efektivitas terendah yang dipilih.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={keywordFilterText}
                onChange={(e) => setKeywordFilterText(e.target.value)}
                placeholder="Cari kata kunci atau golongan..."
                className={`${APP_INPUT_CLS} pl-8`}
              />
            </div>
          </div>

          {/* Tambah Kata Kunci Baru */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-2.5">
            <input
              type="text"
              value={newKeywordText}
              onChange={(e) => setNewKeywordText(e.target.value)}
              placeholder="Kata kunci baru (misal: calf strain, memar)..."
              className={`${APP_INPUT_CLS} flex-1`}
            />
            <select
              value={newKeywordCategoryId}
              onChange={(e) => setNewKeywordCategoryId(e.target.value)}
              className={`${APP_SELECT_CLS} sm:w-60`}
            >
              {settingsDraft.injuryTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.effectivenessPercent}%)
                </option>
              ))}
            </select>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddKeywordEntry}
              className="shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Tambah Kata Kunci</span>
            </AppButton>
          </div>

          {/* Daftar Kata Kunci */}
          <div className="max-h-72 overflow-y-auto border border-[var(--app-border)] rounded-xl bg-[var(--app-surface-2)] divide-y divide-[var(--app-border)]">
            {(() => {
              const q = debouncedKeywordFilter.trim().toLowerCase();
              const catNameMap = new Map<string, string>();
              settingsDraft.injuryTypes.forEach((t) => catNameMap.set(t.id, t.name));

              const visibleEntries = settingsDraft.keywordDictionary.filter((item) => {
                if (!q) return true;
                const catName = (catNameMap.get(item.categoryId) || '').toLowerCase();
                return (
                  item.keyword.toLowerCase().includes(q) || catName.includes(q)
                );
              });

              if (visibleEntries.length === 0) {
                return (
                  <div className="p-4 text-center text-xs text-[var(--app-text-muted)]">
                    {settingsDraft.keywordDictionary.length === 0
                      ? 'Kamus kata kunci kosong.'
                      : 'Tidak ada kata kunci yang cocok dengan pencarian.'}
                  </div>
                );
              }

              return visibleEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 p-2 hover:bg-[var(--app-surface-hover)]/60"
                >
                  <input
                    type="text"
                    value={entry.keyword}
                    onChange={(e) =>
                      handleUpdateKeywordEntry(entry.id, 'keyword', e.target.value)
                    }
                    placeholder="Kata kunci"
                    className={`${APP_INPUT_CLS} flex-1`}
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={entry.categoryId}
                      onChange={(e) =>
                        handleUpdateKeywordEntry(entry.id, 'categoryId', e.target.value)
                      }
                      className={`${APP_SELECT_CLS} flex-1 sm:w-56`}
                    >
                      {settingsDraft.injuryTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.effectivenessPercent}%)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteKeywordEntry(entry.id)}
                      title="Hapus kata kunci"
                      aria-label={`Hapus kata kunci ${entry.keyword}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ));
            })()}
          </div>
          <p className="text-[11px] text-[var(--app-text-muted)]">
            Klik <strong className="text-[var(--app-text)]">Simpan Pengaturan</strong> di atas setelah menambah, mengubah, atau menghapus kata kunci agar tersimpan ke save.
          </p>
        </div>
      </section>

      {/* ============================================================== */}
      {/* BAGIAN 4: RIWAYAT PEMBUKAAN LEVEL                              */}
      {/* ============================================================== */}
      <section className={`${APP_CARD_CLS} overflow-hidden`}>
        <div className="p-4 sm:p-5 border-b border-[var(--app-border)] flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--club-accent-text)]" />
            <span>Riwayat Pembukaan Level</span>
          </h2>
          {reversedUnlockHistory.length > 0 && (
            <ColumnVisibilityControl
              columns={MED_UNLOCK_COLUMNS}
              isVisible={isUnlockColVisible}
              onToggle={toggleUnlockCol}
              onReset={resetUnlockCols}
              hiddenCount={hiddenUnlockCols}
            />
          )}
        </div>

        {reversedUnlockHistory.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            Belum ada level Medical Center yang dibuka.
          </div>
        ) : (
          <>
            {/* Mobile Cards (<768px) */}
            <div className="md:hidden divide-y divide-[var(--app-border)]">
              {visibleUnlockHistory.map((rec, idx) => (
                <StaggerItem key={rec.id} index={idx}>
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--app-text)]">
                        L{rec.levelNumber} · {rec.levelName}
                      </span>
                      <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {rec.method === 'BUILD'
                          ? formatMedicalEuro(rec.costPaid)
                          : 'Gratis (€0)'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--app-text-secondary)]">
                      {rec.method === 'BUILD'
                        ? 'Bangun Level (Budget Transfer)'
                        : `Hadiah: ${rec.rewardSourceLabel}`}
                    </p>
                    <p className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                      Musim {rec.seasonYear || '-'} · {formatShortIdDate(rec.gameDate)}
                    </p>
                  </div>
                </StaggerItem>
              ))}
            </div>

            {/* Desktop Table (>=768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left border-collapse min-w-[560px]">
                <thead>
                  <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                    <th className="py-2.5 px-3.5">Level</th>
                    {isUnlockColVisible('method') && (
                      <th className="py-2.5 px-3.5">Cara / Sumber</th>
                    )}
                    {isUnlockColVisible('cost') && <th className="py-2.5 px-3.5">Biaya</th>}
                    {isUnlockColVisible('season') && <th className="py-2.5 px-3.5">Musim</th>}
                    {isUnlockColVisible('gameDate') && (
                      <th className="py-2.5 px-3.5">Tanggal Game</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)] text-xs">
                  {visibleUnlockHistory.map((rec) => (
                    <tr key={rec.id} className="text-[var(--app-text)] hover:bg-[var(--app-surface-2)]/50 transition-colors">
                      <td className={`${medCell} font-bold`}>
                        L{rec.levelNumber} · {rec.levelName}
                      </td>
                      {isUnlockColVisible('method') && (
                        <td className={medCell}>
                          {rec.method === 'BUILD'
                            ? 'Bangun Level (Budget Transfer)'
                            : `Hadiah: ${rec.rewardSourceLabel}`}
                        </td>
                      )}
                      {isUnlockColVisible('cost') && (
                        <td className={`${medCell} font-mono tabular-nums text-amber-700 dark:text-amber-300`}>
                          {rec.method === 'BUILD'
                            ? formatMedicalEuro(rec.costPaid)
                            : 'Gratis (€0)'}
                        </td>
                      )}
                      {isUnlockColVisible('season') && (
                        <td className={`${medCell} tabular-nums`}>{rec.seasonYear || '-'}</td>
                      )}
                      {isUnlockColVisible('gameDate') && (
                        <td className={`${medCell} tabular-nums`}>
                          {formatShortIdDate(rec.gameDate)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollableTableContainer>

            <LoadMoreControls
              totalCount={reversedUnlockHistory.length}
              visibleCount={visibleUnlockCount}
              step={20}
              onLoadMore={setVisibleUnlockCount}
              itemLabel="riwayat pembukaan"
            />
          </>
        )}
      </section>

      {/* ============================================================== */}
      {/* MODAL: EDIT LEVEL                                              */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={Boolean(editingLevel)}
        onClose={() => setEditingLevel(null)}
        title={
          editingLevel
            ? `Edit Level ${editingLevel.levelNumber}: ${editingLevel.name}`
            : 'Edit Level'
        }
        mobileVariant="bottom-sheet"
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setEditingLevel(null)}
              className="w-full sm:w-auto"
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              disabled={saving}
              onClick={handleSaveLevel}
              className="w-full sm:w-auto"
            >
              Simpan Level
            </AppButton>
          </div>
        }
      >
        {levelModalError && (
          <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 text-rose-500" />}>
            {levelModalError}
          </AppAlert>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              Biaya Bangun (€)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={levelCostInput}
              onChange={(e) => setLevelCostInput(e.target.value)}
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              Persen Pengurangan Durasi Cedera (%)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.5"
              value={levelPercentInput}
              onChange={(e) => setLevelPercentInput(e.target.value)}
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              Biaya Perawatan Tahunan Opsional (€)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={levelMaintInput}
              onChange={(e) => setLevelMaintInput(e.target.value)}
              placeholder="Kosongkan jika tidak ada"
              className={`${APP_INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* MODAL: UNLOCK LEVEL (BANGUN / HADIAH)                          */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={Boolean(unlockModalState)}
        onClose={() => setUnlockModalState(null)}
        icon={
          unlockModalState?.mode === 'BUILD' ? (
            <Hammer className="w-4 h-4 text-[var(--club-accent-text)]" />
          ) : (
            <Gift className="w-4 h-4 text-amber-500" />
          )
        }
        title={
          unlockModalState
            ? unlockModalState.mode === 'BUILD'
              ? `Bangun Level ${unlockModalState.level.name}`
              : `Buka Level ${unlockModalState.level.name} lewat Hadiah`
            : 'Buka Level'
        }
        mobileVariant="bottom-sheet"
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setUnlockModalState(null)}
              className="w-full sm:w-auto"
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              disabled={saving}
              onClick={handleConfirmUnlock}
              className="w-full sm:w-auto"
            >
              {unlockModalState?.mode === 'BUILD' ? 'Konfirmasi Bangun' : 'Konfirmasi Buka'}
            </AppButton>
          </div>
        }
      >
        {unlockModalState && (
          <div className="space-y-4">
            {unlockModalError && (
              <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 text-rose-500" />}>
                {unlockModalError}
              </AppAlert>
            )}

            <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--app-text-muted)]">Level:</span>
                <strong className="text-[var(--app-text)] tabular-nums">
                  {unlockModalState.level.name} (-{unlockModalState.level.reductionPercent}%)
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--app-text-muted)]">Biaya (Budget Transfer):</span>
                <strong className="font-mono text-amber-700 dark:text-amber-300 tabular-nums">
                  {unlockModalState.mode === 'BUILD'
                    ? formatMedicalEuro(unlockModalState.level.buildCost)
                    : 'Gratis (€0)'}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--app-text-muted)]">Musim &amp; Tanggal Game:</span>
                <span className="text-[var(--app-text-secondary)] tabular-nums">
                  {currentSeason.seasonYear} · {formatShortIdDate(currentGameDate)}
                </span>
              </div>
            </div>

            {unlockModalState.mode === 'REWARD' && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
                  Sumber Hadiah:
                </label>
                <div className="space-y-2">
                  {(
                    [
                      'WORLD_TOUR_TOKEN',
                      'OWNER_OBJECTIVE',
                      'OTHER',
                    ] as MedicalRewardSourceType[]
                  ).map((src) => (
                    <label
                      key={src}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors min-h-[44px] ${
                        rewardSourceType === src
                          ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--app-text)] font-semibold'
                          : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:border-[var(--app-border-strong)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="medicalRewardSource"
                        checked={rewardSourceType === src}
                        onChange={() => {
                          setRewardSourceType(src);
                          setUnlockModalError(null);
                        }}
                        className="accent-[var(--club-primary)]"
                      />
                      <span>{REWARD_SOURCE_LABELS[src]}</span>
                    </label>
                  ))}
                </div>

                {rewardSourceType === 'OTHER' && (
                  <input
                    type="text"
                    value={rewardCustomLabel}
                    onChange={(e) => setRewardCustomLabel(e.target.value)}
                    placeholder="Ketik sumber hadiah lainnya..."
                    className={APP_INPUT_CLS}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* MODAL: CATAT / EDIT CEDERA & KALKULATOR                        */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={Boolean(isInjuryModalOpen && data)}
        onClose={handleCloseInjuryModal}
        icon={<Stethoscope className="w-4 h-4 text-[var(--club-accent-text)]" />}
        title={editingRecord ? 'Edit Catatan Cedera' : 'Catat Cedera & Kalkulator'}
        mobileVariant="fullscreen"
        maxWidthClass="md:max-w-xl"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={handleCloseInjuryModal}
              className="w-full sm:w-auto"
            >
              Batal
            </AppButton>
            {!editingRecord && (
              <AppButton
                type="button"
                variant="secondary"
                disabled={injurySaving}
                onClick={() => handleSaveInjuryRecord(true)}
                className="w-full sm:w-auto"
              >
                {injurySaving ? 'Menyimpan...' : 'Simpan dan catat lagi'}
              </AppButton>
            )}
            <AppButton
              type="button"
              variant="primary"
              disabled={injurySaving}
              onClick={() => handleSaveInjuryRecord(false)}
              className="w-full sm:w-auto"
            >
              {injurySaving
                ? 'Menyimpan...'
                : editingRecord
                ? 'Simpan Perubahan'
                : 'Simpan Catatan'}
            </AppButton>
          </div>
        }
      >
        {data && (
          <div ref={modalScrollRef} className="space-y-4">
            {injuryModalSuccess && (
              <AppAlert
                tone="success"
                icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
              >
                {injuryModalSuccess}
              </AppAlert>
            )}

            {injuryModalError && (
              <div ref={modalErrorBannerRef}>
                <AppAlert
                  tone="danger"
                  icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
                  title="Gagal menyimpan ke Firestore"
                >
                  <span className="font-mono text-[11px] break-words block">
                    {injuryModalError}
                  </span>
                </AppAlert>
              </div>
            )}

            {/* Pilih Pemain dengan Pencarian */}
            <div ref={playerFieldRef} className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)]">
                Pemain *
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Cari nama atau posisi pemain (Skuad Utama & U21)..."
                  className={`${APP_INPUT_CLS} pl-8`}
                />
              </div>

              {selectedPlayerObj && (
                <div className="px-3 py-2 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-xs flex items-center justify-between gap-2">
                  <span className="text-[var(--app-text)] truncate">
                    Terpilih: <strong>{selectedPlayerObj.name}</strong> ({selectedPlayerObj.position})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPlayerId('')}
                    className="text-[11px] text-[var(--club-accent-text)] font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    Ganti
                  </button>
                </div>
              )}

              {overlappingInjuryUntilDate && (
                <AppAlert
                  tone="warning"
                  icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
                >
                  Pemain ini masih cedera sampai{' '}
                  <strong className="tabular-nums">
                    {formatShortIdDate(overlappingInjuryUntilDate)}
                  </strong>
                </AppAlert>
              )}

              <div
                className={`max-h-36 overflow-y-auto border rounded-xl divide-y divide-[var(--app-border)] bg-[var(--app-surface-2)] ${
                  fieldErrors.player ? 'border-rose-500' : 'border-[var(--app-border)]'
                }`}
              >
                {filteredPlayersForModal.length === 0 ? (
                  <div className="p-3 text-center text-xs text-[var(--app-text-muted)]">
                    Tidak ada pemain ditemukan.
                  </div>
                ) : (
                  filteredPlayersForModal.map((p) => {
                    const active = selectedPlayerId === p.id;
                    const catLabel = p.category === 'U21' ? 'U21' : 'Skuad Utama';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlayerId(p.id);
                          setInjuryModalError(null);
                          setInjuryModalSuccess(null);
                          setFieldErrors((prev) => ({ ...prev, player: undefined }));
                        }}
                        className={`w-full min-h-[40px] text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] font-bold'
                            : 'text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]'
                        }`}
                      >
                        <span className="truncate">{p.name}</span>
                        <span className="text-[11px] text-[var(--app-text-muted)] shrink-0">
                          {p.position} · {catLabel}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {fieldErrors.player && (
                <p className="text-[11px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.player}</span>
                </p>
              )}
            </div>

            {/* Nama Cedera (dengan saran otomatis) & Tanggal Cedera */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div ref={injuryNameFieldRef} className="relative">
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Nama cedera *
                </label>
                <input
                  type="text"
                  value={injuryNameInput}
                  onChange={(e) => {
                    handleInjuryNameChange(e.target.value);
                    setShowInjurySuggestions(true);
                  }}
                  onFocus={() => setShowInjurySuggestions(true)}
                  onBlur={() => {
                    window.setTimeout(() => setShowInjurySuggestions(false), 150);
                  }}
                  placeholder="Contoh: Hamstring Strain, Cedera Lutut..."
                  className={`${APP_INPUT_CLS} ${
                    fieldErrors.injuryName ? 'border-rose-500' : ''
                  }`}
                />

                {showInjurySuggestions && injuryNameSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-44 overflow-y-auto bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl shadow-[var(--app-shadow-lg)] divide-y divide-[var(--app-border)]">
                    {injuryNameSuggestions.map((sug) => (
                      <button
                        key={`${sug.source}_${sug.label}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleInjuryNameChange(sug.label);
                          setShowInjurySuggestions(false);
                        }}
                        className="w-full min-h-[38px] text-left px-3 py-2 text-xs hover:bg-[var(--app-surface-2)] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-[var(--app-text)] font-medium truncate">
                          {sug.label}
                        </span>
                        <span className="text-[10px] text-[var(--app-text-muted)] shrink-0">
                          {sug.source === 'HISTORY' ? 'Pernah dicatat' : 'Kamus'}
                          {sug.categoryName ? ` · ${sug.categoryName}` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {fieldErrors.injuryName && (
                  <p className="mt-1 text-[11px] text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.injuryName}</span>
                  </p>
                )}
              </div>

              <div ref={injuryDateFieldRef}>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Tanggal Cedera *
                </label>
                <DatePicker
                  value={injuryDateInput}
                  onChange={(iso) => {
                    setInjuryDateInput(iso);
                    setFieldErrors((prev) => ({ ...prev, injuryDate: undefined }));
                  }}
                  clearable={false}
                  size="sm"
                  label="Tanggal Cedera"
                  ariaLabel="Tanggal Cedera"
                />
                {fieldErrors.injuryDate && (
                  <p className="mt-1 text-[11px] text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.injuryDate}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Golongan & Label Sumber & Penggolongan AI */}
            <div ref={categoryFieldRef} className="space-y-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Golongan *
                </label>
                <select
                  value={selectedInjuryTypeId}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSelectedInjuryTypeId(nextVal);
                    setCategorySource(nextVal ? 'MANUAL' : null);
                    setMatchedKeywordText('');
                    setAiSuggestion(null);
                    setAiError(null);
                    setFieldErrors((prev) => ({ ...prev, category: undefined }));
                  }}
                  className={`${APP_SELECT_CLS} w-full ${
                    fieldErrors.category ? 'border-rose-500' : ''
                  }`}
                >
                  <option value="">-- Otomatis (ketik nama cedera atau pilih manual) --</option>
                  {modalInjuryTypeOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.effectivenessPercent}%)
                    </option>
                  ))}
                </select>

                {fieldErrors.category && (
                  <p className="mt-1 text-[11px] text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.category}</span>
                  </p>
                )}

                {/* Label sumber di bawah kolom Golongan */}
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--app-text-muted)]">
                    Sumber:{' '}
                    {categorySource === 'DICTIONARY' && matchedKeywordText ? (
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        dari kamus (kata kunci: {matchedKeywordText})
                      </strong>
                    ) : categorySource === 'AI' ? (
                      <strong className="text-[var(--club-secondary-text)]">dari AI</strong>
                    ) : categorySource === 'MANUAL' ? (
                      <strong className="text-amber-700 dark:text-amber-300">manual</strong>
                    ) : injuryNameInput.trim() ? (
                      <span className="text-[var(--app-text-secondary)]">
                        belum cocok di kamus
                      </span>
                    ) : (
                      <span>otomatis (ketik nama cedera)</span>
                    )}
                  </span>
                </div>
              </div>

              {/* Peringatan & tombol Golongkan dengan AI jika tidak ada kata kunci cocok */}
              {injuryNameInput.trim() !== '' && !currentKeywordMatch && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start sm:items-center gap-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Tidak ada kata kunci yang cocok di kamus.</span>
                    </div>

                    {!aiClassifying ? (
                      <AppButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleClassifyInjuryWithAi}
                        className="shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Golongkan dengan AI</span>
                      </AppButton>
                    ) : (
                      <AppButton
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={cancelAiClassification}
                        className="shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Batalkan</span>
                      </AppButton>
                    )}
                  </div>

                  {aiClassifying && aiAttemptStatus && (
                    <div className="flex items-center gap-2 text-[11px] text-[var(--club-secondary-text)]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>{aiAttemptStatus}</span>
                    </div>
                  )}

                  {aiError && (
                    <AppAlert tone="danger" icon={<AlertCircle className="w-3.5 h-3.5 text-rose-500" />}>
                      <span className="text-[11px]">{aiError}</span>
                    </AppAlert>
                  )}

                  {aiSuggestion && (
                    <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--club-secondary-border)] space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-bold text-[var(--club-secondary-text)] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Saran AI: {aiSuggestion.categoryName}</span>
                        </div>
                        <p className="text-[11px] text-[var(--app-text-secondary)] break-words">
                          {aiSuggestion.reason}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={handleConfirmAiSuggestion}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Konfirmasi Pilihan AI</span>
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setAiSuggestion(null)}
                        >
                          Abaikan
                        </AppButton>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Checkbox "Ingat untuk nama cedera ini" setelah golongan ditentukan lewat AI atau manual */}
              {(categorySource === 'AI' || categorySource === 'MANUAL') &&
                injuryNameInput.trim() !== '' &&
                activeModalInjuryType && (
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] cursor-pointer select-none min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={rememberInjuryKeyword}
                      onChange={(e) => setRememberInjuryKeyword(e.target.checked)}
                      className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer shrink-0"
                    />
                    <span className="break-words">
                      Ingat untuk nama cedera ini{' '}
                      <span className="text-[var(--app-text-muted)]">
                        (simpan &ldquo;{injuryNameInput.trim()}&rdquo; → {activeModalInjuryType.name} ke kamus)
                      </span>
                    </span>
                  </label>
                )}
            </div>

            {/* Durasi Asli */}
            <div ref={durationFieldRef}>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Durasi Asli *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={durationValueInput}
                  placeholder="Contoh: 14"
                  onChange={(e) => {
                    setDurationValueInput(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, duration: undefined }));
                  }}
                  className={`${APP_INPUT_CLS} tabular-nums ${
                    fieldErrors.duration ? 'border-rose-500' : ''
                  }`}
                />
                <select
                  value={durationUnitInput}
                  onChange={(e) =>
                    setDurationUnitInput(e.target.value as MedicalDurationUnit)
                  }
                  className={`${APP_SELECT_CLS} w-full`}
                >
                  <option value="DAYS">Hari</option>
                  <option value="WEEKS">Minggu (1 minggu = 7 hari)</option>
                  <option value="MONTHS">Bulan (1 bulan = 30 hari)</option>
                </select>
              </div>
              {fieldErrors.duration && (
                <p className="mt-1 text-[11px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.duration}</span>
                </p>
              )}
            </div>

            {/* Preview Hasil Kalkulator */}
            {calculatorPreview && activeModalInjuryType && (
              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--club-primary-border)] space-y-2.5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-[var(--app-border)] pb-2">
                  <span className="font-bold text-[var(--club-accent-text)] flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Hasil Perhitungan Otomatis</span>
                  </span>
                  <span className="text-[11px] text-[var(--app-text-muted)]">
                    {editingRecord ? 'Level tercatat:' : 'Level aktif:'}{' '}
                    <strong className="text-[var(--app-text)]">
                      {calculatorLevelInfo.levelName} ({calculatorLevelInfo.levelPercent}%)
                    </strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 tabular-nums">
                  <div className="text-[var(--app-text-muted)]">Persen efektif:</div>
                  <div className="text-right font-semibold text-[var(--app-text)]">
                    {calculatorPreview.effectivePercent}% ({calculatorLevelInfo.levelPercent}% ×{' '}
                    {activeModalInjuryType.effectivenessPercent}%)
                  </div>

                  <div className="text-[var(--app-text-muted)]">Durasi asli:</div>
                  <div className="text-right text-[var(--app-text-secondary)]">
                    {calculatorPreview.originalDurationDays} hari
                  </div>

                  <div className="text-[var(--app-text-muted)]">Hari yang dihemat:</div>
                  <div className="text-right font-bold text-emerald-600 dark:text-emerald-400">
                    {calculatorPreview.daysSaved} hari
                  </div>

                  <div className="text-[var(--app-text-muted)]">Durasi baru:</div>
                  <div className="text-right font-extrabold text-[var(--app-text)]">
                    {calculatorPreview.newDurationDays} hari
                  </div>

                  <div className="text-[var(--app-text-muted)]">Tanggal kembali asli:</div>
                  <div className="text-right text-[var(--app-text-muted)]">
                    {formatShortIdDate(calculatorPreview.originalReturnDate)}
                  </div>

                  <div className="text-[var(--app-text-muted)]">Tanggal kembali baru:</div>
                  <div className="text-right font-bold text-emerald-600 dark:text-emerald-400">
                    {formatShortIdDate(calculatorPreview.newReturnDate)}
                  </div>
                </div>

                {calculatorPreview.belowMinThreshold && (
                  <div className="text-[11px] text-[var(--app-text-muted)] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg px-2.5 py-1.5">
                    Tidak ada pengurangan karena durasi asli di bawah ambang minimal ({data.settings.minDurationDays} hari).
                  </div>
                )}

                {calculatorPreview.cappedByMaxSaved && (
                  <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                    Hari yang dihemat dibatasi maksimal {data.settings.maxDaysSavedPerInjury} hari sesuai aturan.
                  </div>
                )}

                {calculatorPreview.needsAdaptationPeriod &&
                  data.settings.adaptationNote.trim() !== '' && (
                    <div className="text-[11px] text-amber-900 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-2 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span className="break-words">
                        <strong className="font-bold">
                          Masa Adaptasi (≥ {data.settings.adaptationMinNewDurationDays} hari):
                        </strong>{' '}
                        {data.settings.adaptationNote}
                      </span>
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </ResponsiveModal>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={() => {
          if (confirmState.type === 'CANCEL_LAST_UNLOCK') {
            handleConfirmCancelLastUnlock();
          } else if (confirmState.type === 'DELETE_RECORD') {
            handleConfirmDeleteRecord();
          } else if (confirmState.type === 'RESET_SETTINGS') {
            handleResetSettings();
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
