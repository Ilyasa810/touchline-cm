import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CareerSave,
  Player,
  PlayerPosition,
  PlayerCategory,
  WorldTourData,
  WorldTourSettings,
  WorldTourDay,
  WorldTourMatch,
  WorldTourOpponentItem,
  WorldTourPlayerMatchStats,
  WorldTourStoreItem,
  WorldTourRedemption,
  AvailableGameConfig,
  AvailableClubItem,
  RewardCatalogItem,
  MatchResult,
  DEFAULT_WORLD_TOUR_SETTINGS,
  DEFAULT_WORLD_TOUR_STORE_ITEMS,
  DEFAULT_AVAILABLE_LEAGUES,
  DEFAULT_REWARD_CATALOG,
  migrateRewardCatalogItems,
  isAttackerPosition,
  isMidfielderPosition,
  isDefenderOrGkPosition,
  getPositionGroupLabel,
} from '../types';
import { getWorldTour, saveWorldTour, getInitialSeasonAndPlayers } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  Globe,
  Calendar,
  Plus,
  Edit2,
  Trash2,
  Trophy,
  Award,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Copy,
  Lock,
  Unlock,
  Settings,
  Users,
  Star,
  ChevronDown,
  ChevronUp,
  X,
  Save,
  Clock,
  Shield,
  Loader2,
  Info,
  Check,
  Search,
  Filter,
  ShoppingBag,
  Coins,
  RotateCcw,
  Sparkles,
  CheckSquare,
  Square,
  RefreshCw,
  Upload,
  FileText,
  CheckCheck,
  Database,
  BookOpen,
  Tag,
} from 'lucide-react';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
  AnimatedNumber,
  AnimatedProgressBar,
  AppButton,
  AppAlert,
  AppEmptyState,
  WorkspaceSkeleton,
  ResponsiveModal,
  ResponsiveActionMenu,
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

const LEADERBOARD_COLUMNS: ColumnDef[] = [
  { id: 'rank', label: '#', defaultVisible: true },
  { id: 'player', label: 'Nama Pemain', locked: true },
  { id: 'position', label: 'Posisi', defaultVisible: true },
  { id: 'minutes', label: 'Menit', defaultVisible: true },
  { id: 'goals', label: 'Gol', defaultVisible: true },
  { id: 'assists', label: 'Assist', defaultVisible: true },
  { id: 'cleanSheets', label: 'CS', defaultVisible: true },
  { id: 'motm', label: 'MOTM', defaultVisible: true },
  { id: 'totalPoints', label: 'Total Poin', defaultVisible: true },
  { id: 'potentialBoost', label: 'Tambahan Potensi', locked: true },
];

const REDEMPTION_COLUMNS: ColumnDef[] = [
  { id: 'itemName', label: 'Item Ditukar', locked: true },
  { id: 'pointCost', label: 'Biaya Token', defaultVisible: true },
  { id: 'redeemedAt', label: 'Waktu Penukaran', defaultVisible: true },
  { id: 'actions', label: 'Aksi', locked: true },
];

interface WorldTourViewProps {
  currentSave: CareerSave;
  players?: Player[];
  onNavigateToSquad?: () => void;
}

/**
 * Otomatis menggabungkan hari dengan nama yang sama:
 * - Memindahkan lawan dari hari duplikat ke hari utama
 * - Mengalihkan semua pertandingan (matches) ke hari utama agar statistik dan skor tidak hilang
 * - Menghapus hari duplikat kosong dan menomori ulang hari (1, 2, ...)
 */
function autoMergeDuplicateDays(tourData: WorldTourData): { mergedData: WorldTourData; hasMerged: boolean } {
  if (!tourData.days || tourData.days.length <= 1) {
    return { mergedData: tourData, hasMerged: false };
  }

  const groups = new Map<string, WorldTourDay[]>();
  for (const day of tourData.days) {
    const key = day.title.trim().toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(day);
  }

  let hasMerged = false;
  const newDays: WorldTourDay[] = [];
  const dayIdRedirects = new Map<string, string>();

  let dayIndex = 1;
  for (const [, group] of groups.entries()) {
    if (group.length === 1) {
      newDays.push({
        ...group[0],
        dayNumber: dayIndex++,
      });
    } else {
      hasMerged = true;
      const primary = { ...group[0] };
      const existingClubNames = new Set(
        primary.opponents.map((o) => o.opponentClub.trim().toLowerCase())
      );
      const mergedOpponents = [...primary.opponents];

      for (let i = 1; i < group.length; i++) {
        const dupDay = group[i];
        dayIdRedirects.set(dupDay.id, primary.id);

        for (const opp of dupDay.opponents) {
          const clubKey = opp.opponentClub.trim().toLowerCase();
          if (!existingClubNames.has(clubKey)) {
            existingClubNames.add(clubKey);
            mergedOpponents.push(opp);
          }
        }
      }

      newDays.push({
        ...primary,
        dayNumber: dayIndex++,
        opponents: mergedOpponents,
      });
    }
  }

  if (!hasMerged) {
    return { mergedData: tourData, hasMerged: false };
  }

  const updatedMatches = (tourData.matches || []).map((match) => {
    if (dayIdRedirects.has(match.dayId)) {
      return {
        ...match,
        dayId: dayIdRedirects.get(match.dayId)!,
      };
    }
    return match;
  });

  return {
    mergedData: {
      ...tourData,
      days: newDays,
      matches: updatedMatches,
      storeItems: tourData.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS,
      redemptions: tourData.redemptions || [],
    },
    hasMerged: true,
  };
}

export const WorldTourView: React.FC<WorldTourViewProps> = ({ currentSave, onNavigateToSquad }) => {
  const [data, setData] = useState<WorldTourData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const leaderboardCols = useColumnVisibility('wt_leaderboard', LEADERBOARD_COLUMNS);
  const redemptionCols = useColumnVisibility('wt_redemptions', REDEMPTION_COLUMNS);
  const { density, setDensity, isCompact } = useTableDensity('world_tour');

  // Panel settings collapsible
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState<WorldTourSettings>(DEFAULT_WORLD_TOUR_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  // State untuk lipat / buka per hari (default terbuka)
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});

  const toggleDayCollapse = (dayId: string) => {
    setCollapsedDays((prev) => ({
      ...prev,
      [dayId]: !prev[dayId],
    }));
  };

  const areAllDaysCollapsed = useMemo(() => {
    if (!data || data.days.length === 0) return false;
    return data.days.every((d) => collapsedDays[d.id]);
  }, [data, collapsedDays]);

  const handleToggleAllDays = () => {
    if (!data || data.days.length === 0) return;
    const shouldCollapse = !areAllDaysCollapsed;
    const nextState: Record<string, boolean> = {};
    data.days.forEach((d) => {
      nextState[d.id] = shouldCollapse;
    });
    setCollapsedDays(nextState);
  };

  // Modals state
  // 1. Day Modal (Tambah / Edit Hari)
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);
  const [editingDay, setEditingDay] = useState<WorldTourDay | null>(null);
  const [dayTitleInput, setDayTitleInput] = useState('');

  // 2. Opponent Modal (Tambah / Edit Lawan)
  const [isOpponentModalOpen, setIsOpponentModalOpen] = useState(false);
  const [targetDayIdForOpponent, setTargetDayIdForOpponent] = useState<string | null>(null);
  const [editingOpponent, setEditingOpponent] = useState<WorldTourOpponentItem | null>(null);
  const [opponentNameInput, setOpponentNameInput] = useState('');
  const [opponentTypeInput, setOpponentTypeInput] = useState<string>('');
  const [opponentNotesInput, setOpponentNotesInput] = useState('');

  // 3. Match Modal (Catat / Edit Pertandingan)
  const [isMatchModalOpen, setIsMatchModalOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<WorldTourMatch | null>(null);
  const [selectedDayId, setSelectedDayId] = useState('');
  const [selectedOpponentName, setSelectedOpponentName] = useState('');
  const [selectedOpponentType, setSelectedOpponentType] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult>('MENANG');
  const [matchScore, setMatchScore] = useState('');
  const [matchNotes, setMatchNotes] = useState('');
  const [matchPlayerStats, setMatchPlayerStats] = useState<WorldTourPlayerMatchStats[]>([]);
  const [savingMatch, setSavingMatch] = useState(false);

  // Fresh squad loading state & initial season info for match modal
  const [loadingMatchPlayers, setLoadingMatchPlayers] = useState(false);
  const [initialSeasonYear, setInitialSeasonYear] = useState<string>('');
  const [initialSeasonPlayerCount, setInitialSeasonPlayerCount] = useState<number | null>(null);
  const [playerCategoryFilter, setPlayerCategoryFilter] = useState<'SEMUA' | 'FIRST_TEAM' | 'U21' | 'ACADEMY'>('SEMUA');
  const [playerSearchQuery, setPlayerSearchQuery] = useState('');

  // 4. End / Reopen Tour Modal
  const [isConfirmEndTourOpen, setIsConfirmEndTourOpen] = useState(false);
  const [isConfirmReopenTourOpen, setIsConfirmReopenTourOpen] = useState(false);

  // 5. Toko Token Modals & State
  const [isStoreItemModalOpen, setIsStoreItemModalOpen] = useState(false);
  const [editingStoreItem, setEditingStoreItem] = useState<WorldTourStoreItem | null>(null);
  const [storeItemNameInput, setStoreItemNameInput] = useState('');
  const [storeItemCostInput, setStoreItemCostInput] = useState<number | string>(10);
  const [storeItemNotesInput, setStoreItemNotesInput] = useState('');
  const [storeItemIsRepeatableInput, setStoreItemIsRepeatableInput] = useState(false);
  const [pendingAiRewardIdForModal, setPendingAiRewardIdForModal] = useState<string | null>(null);

  // 6. Redeem Confirmation Modal
  const [isRedeemConfirmModalOpen, setIsRedeemConfirmModalOpen] = useState(false);
  const [itemToRedeem, setItemToRedeem] = useState<WorldTourStoreItem | null>(null);

  // 7. Cancel Redemption Modal
  const [isCancelRedemptionModalOpen, setIsCancelRedemptionModalOpen] = useState(false);
  const [redemptionToCancel, setRedemptionToCancel] = useState<WorldTourRedemption | null>(null);

  // Delete Confirm Modal
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    type: 'DAY' | 'OPPONENT' | 'MATCH' | 'STORE_ITEM';
    id: string;
    dayId?: string;
    title: string;
  }>({ isOpen: false, type: 'DAY', id: '', title: '' });

  // -------------------------------------------------------------
  // STATE: 1. Saran Lawan AI (AI Opponents)
  // -------------------------------------------------------------
  const [isAiOpponentsModalOpen, setIsAiOpponentsModalOpen] = useState(false);
  const [aiOpponentsDaysCount, setAiOpponentsDaysCount] = useState<number>(3);
  const [aiOpponentsPerDay, setAiOpponentsPerDay] = useState<number>(1);
  const [aiOpponentsDifficulty, setAiOpponentsDifficulty] = useState<'Mudah' | 'Seimbang' | 'Sulit'>('Seimbang');
  const [aiOpponentsPreference, setAiOpponentsPreference] = useState('');

  const [isGeneratingAiOpponents, setIsGeneratingAiOpponents] = useState(false);
  const [aiOpponentElapsedSeconds, setAiOpponentElapsedSeconds] = useState(0);
  const [aiOpponentRetryStatus, setAiOpponentRetryStatus] = useState<string | null>(null);
  const [aiOpponentError, setAiOpponentError] = useState<string | null>(null);
  const [aiOpponentRawError, setAiOpponentRawError] = useState<string | null>(null);
  const [showAiOpponentRawError, setShowAiOpponentRawError] = useState(false);

  const activeOpponentAbortControllerRef = useRef<AbortController | null>(null);
  const isOpponentCancelledRef = useRef<boolean>(false);
  const opponentTimerRef = useRef<any>(null);

  interface SuggestedOpponent {
    id: string;
    opponentClub: string;
    league?: string;
    country: string;
    reason: string;
    teamType?: string | null;
    isValid?: boolean;
    warning?: string | null;
    selected: boolean;
    isEditing?: boolean;
  }

  interface SuggestedDay {
    dayTitle: string;
    opponents: SuggestedOpponent[];
  }

  const [aiOpponentSuggestedDays, setAiOpponentSuggestedDays] = useState<SuggestedDay[] | null>(null);

  // -------------------------------------------------------------
  // STATE: Pengaturan "Klub yang Tersedia di Game"
  // -------------------------------------------------------------
  const [isGameClubsModalOpen, setIsGameClubsModalOpen] = useState(false);
  const [activeGameClubsTab, setActiveGameClubsTab] = useState<'LEAGUES' | 'CLUBS'>('LEAGUES');
  const [tempLeagues, setTempLeagues] = useState<string[]>([]);
  const [singleLeagueInput, setSingleLeagueInput] = useState('');
  const [isPasteLeaguesOpen, setIsPasteLeaguesOpen] = useState(false);
  const [pasteLeaguesText, setPasteLeaguesText] = useState('');

  const [tempClubs, setTempClubs] = useState<AvailableClubItem[]>([]);
  const [isPasteClubsOpen, setIsPasteClubsOpen] = useState(false);
  const [pasteClubsText, setPasteClubsText] = useState('');
  const [clubSearchFilter, setClubSearchFilter] = useState('');
  const [savingGameConfig, setSavingGameConfig] = useState(false);

  // -------------------------------------------------------------
  // STATE: 2. Saran Hadiah Toko AI (AI Store Rewards)
  // -------------------------------------------------------------
  const [isAiRewardsModalOpen, setIsAiRewardsModalOpen] = useState(false);
  const [aiRewardsWanted, setAiRewardsWanted] = useState('');
  const [aiRewardsGoal, setAiRewardsGoal] = useState('');

  const [isGeneratingAiRewards, setIsGeneratingAiRewards] = useState(false);
  const [aiRewardElapsedSeconds, setAiRewardElapsedSeconds] = useState(0);
  const [aiRewardRetryStatus, setAiRewardRetryStatus] = useState<string | null>(null);
  const [aiRewardError, setAiRewardError] = useState<string | null>(null);
  const [aiRewardRawError, setAiRewardRawError] = useState<string | null>(null);
  const [showAiRewardRawError, setShowAiRewardRawError] = useState(false);

  const activeRewardAbortControllerRef = useRef<AbortController | null>(null);
  const isRewardCancelledRef = useRef<boolean>(false);
  const rewardTimerRef = useRef<any>(null);

  interface SuggestedReward {
    id: string;
    category?: string;
    name: string;
    customPlayerName?: string;
    effectValue?: string | null;
    pointCost: number;
    isRepeatable: boolean;
    notes: string;
    reason?: string;
    isValid?: boolean;
    warning?: string | null;
    selected: boolean;
    added?: boolean;
    isEditing?: boolean;
  }

  const isPlayerRewardCategory = (category?: string): boolean => {
    const c = (category || '').trim().toLowerCase();
    return c === 'permanenkan pemain pinjaman' || c === 'pemain tambahan masuk tim';
  };

  const [aiRewardSuggestedItems, setAiRewardSuggestedItems] = useState<SuggestedReward[] | null>(null);

  // -------------------------------------------------------------
  // STATE: 3. Pengaturan Katalog Jenis Hadiah
  // -------------------------------------------------------------
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [tempCatalog, setTempCatalog] = useState<RewardCatalogItem[]>([]);
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);
  const [editCatalogForm, setEditCatalogForm] = useState<{ name: string; description: string; unitNote: string }>({
    name: '',
    description: '',
    unitNote: '',
  });
  const [newCatalogForm, setNewCatalogForm] = useState<{ name: string; description: string; unitNote: string }>({
    name: '',
    description: '',
    unitNote: '',
  });
  const [isAddingCatalogItem, setIsAddingCatalogItem] = useState(false);
  const [savingCatalog, setSavingCatalog] = useState(false);

  // Cleanup timers & abort controllers on unmount
  useEffect(() => {
    return () => {
      if (opponentTimerRef.current) clearInterval(opponentTimerRef.current);
      if (rewardTimerRef.current) clearInterval(rewardTimerRef.current);
      if (activeOpponentAbortControllerRef.current) {
        try { activeOpponentAbortControllerRef.current.abort(); } catch {}
      }
      if (activeRewardAbortControllerRef.current) {
        try { activeRewardAbortControllerRef.current.abort(); } catch {}
      }
    };
  }, []);

  // Deteksi nama hari duplikat saat menambah / mengedit hari
  const duplicateExistingDay = useMemo(() => {
    if (!data || !dayTitleInput.trim()) return null;
    const normalized = dayTitleInput.trim().toLowerCase();
    return (
      data.days.find(
        (d) => (!editingDay || d.id !== editingDay.id) && d.title.trim().toLowerCase() === normalized
      ) || null
    );
  }, [data, dayTitleInput, editingDay]);

  const handleMergeDays = async (targetDayId: string) => {
    if (!data) return;
    const targetDay = data.days.find((d) => d.id === targetDayId);
    if (!targetDay) return;

    if (editingDay) {
      if (editingDay.id === targetDay.id) {
        setIsDayModalOpen(false);
        return;
      }

      // Merge opponents
      const existingClubNames = new Set(
        targetDay.opponents.map((o) => o.opponentClub.trim().toLowerCase())
      );
      const mergedOpponents = [...targetDay.opponents];
      for (const opp of editingDay.opponents) {
        const key = opp.opponentClub.trim().toLowerCase();
        if (!existingClubNames.has(key)) {
          existingClubNames.add(key);
          mergedOpponents.push(opp);
        }
      }

      const updatedDays = data.days
        .filter((d) => d.id !== editingDay.id)
        .map((d) => (d.id === targetDay.id ? { ...d, opponents: mergedOpponents } : d))
        .map((d, idx) => ({ ...d, dayNumber: idx + 1 }));

      const updatedMatches = data.matches.map((m) =>
        m.dayId === editingDay.id ? { ...m, dayId: targetDay.id } : m
      );

      const updatedData: WorldTourData = {
        ...data,
        days: updatedDays,
        matches: updatedMatches,
      };

      try {
        const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
        setData(saved);
        setIsDayModalOpen(false);
        notifySuccess(`Hari "${editingDay.title}" berhasil digabungkan ke "${targetDay.title}".`);
      } catch (err) {
        setError(formatFirestoreError(err));
      }
    } else {
      setIsDayModalOpen(false);
      notifySuccess(`Menggunakan hari "${targetDay.title}" yang sudah ada.`);
    }
  };

  // Load World Tour data for current save
  useEffect(() => {
    let isMounted = true;
    const fetchTour = async () => {
      setLoading(true);
      setError(null);
      try {
        const loaded = await getWorldTour(currentSave.id);
        if (isMounted) {
          if (loaded) {
            const { mergedData, hasMerged } = autoMergeDuplicateDays(loaded);
            if (!mergedData.storeItems) {
              mergedData.storeItems = DEFAULT_WORLD_TOUR_STORE_ITEMS;
            }
            if (!mergedData.availableGameConfig) {
              mergedData.availableGameConfig = {
                leagues: [...DEFAULT_AVAILABLE_LEAGUES],
                clubs: [],
                hasInitialized: true,
              };
              saveWorldTour(currentSave.id, currentSave.userId, mergedData).catch(() => {});
            }

            // Inisialisasi atau migrasikan reward catalog (ubah 'Pemain khusus' ke 2 jenis baru)
            const { catalog: migratedCatalog, wasMigrated } = migrateRewardCatalogItems(mergedData.rewardCatalog);
            mergedData.rewardCatalog = migratedCatalog;

            setData(mergedData);
            setSettingsForm(mergedData.settings);

            // Jika ada hari ganda atau katalog yang dimigrasi, simpan pembaruan ke Firestore
            if (hasMerged || wasMigrated) {
              saveWorldTour(currentSave.id, currentSave.userId, mergedData).catch((err) => {
                console.error('Gagal menyimpan hasil sinkronisasi World Tour:', err);
              });
            }
          } else {
            // Initial blank data
            const initial: WorldTourData = {
              id: 'data',
              saveId: currentSave.id,
              userId: currentSave.userId,
              isCompleted: false,
              completedAt: null,
              settings: DEFAULT_WORLD_TOUR_SETTINGS,
              days: [],
              matches: [],
              storeItems: DEFAULT_WORLD_TOUR_STORE_ITEMS,
              redemptions: [],
              availableGameConfig: {
                leagues: [...DEFAULT_AVAILABLE_LEAGUES],
                clubs: [],
                hasInitialized: true,
              },
              rewardCatalog: [...DEFAULT_REWARD_CATALOG],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            setData(initial);
            setSettingsForm(DEFAULT_WORLD_TOUR_SETTINGS);
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(formatFirestoreError(err));
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchTour();
    return () => {
      isMounted = false;
    };
  }, [currentSave.id, currentSave.userId]);

  // Helper to show temporary success alert
  const notifySuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // -------------------------------------------------------------
  // CALCULATIONS: Player performance points formula
  // -------------------------------------------------------------
  const calculatePlayerPerformance = (
    stats: {
      minutes: number;
      goals: number;
      assists: number;
      cleanSheet: boolean;
      motm: boolean;
    },
    position: PlayerPosition,
    settings: WorldTourSettings
  ): number => {
    let pts = 0;

    // 1. Menit bermain (ambil tertinggi, tidak ditumpuk)
    if (stats.minutes >= (settings.minMinutesHigh || 60)) {
      pts += settings.pointsMinutesHigh ?? 0.4;
    } else if (stats.minutes >= (settings.minMinutesLow || 30)) {
      pts += settings.pointsMinutesLow ?? 0.2;
    }

    // 2. Gol (khusus penyerang)
    if (isAttackerPosition(position) && stats.goals > 0) {
      pts += stats.goals * (settings.pointsGoalForward ?? 0.2);
    }

    // 3. Assist (khusus gelandang)
    if (isMidfielderPosition(position) && stats.assists > 0) {
      pts += stats.assists * (settings.pointsAssistMidfield ?? 0.2);
    }

    // 4. Clean sheet (khusus bek & kiper)
    if (isDefenderOrGkPosition(position) && stats.cleanSheet) {
      pts += settings.pointsCleanSheetDefGk ?? 0.5;
    }

    // 5. MOTM
    if (stats.motm) {
      pts += settings.pointsMotm ?? 0.5;
    }

    return Math.round(pts * 100) / 100;
  };

  // -------------------------------------------------------------
  // HANDLERS: Settings
  // -------------------------------------------------------------
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSavingSettings(true);
    setError(null);

    const updatedData: WorldTourData = {
      ...data,
      settings: {
        ...settingsForm,
        pointsWin: Number(settingsForm.pointsWin) || 4,
        pointsDraw: Number(settingsForm.pointsDraw) || 2,
        pointsLoss: Number(settingsForm.pointsLoss) || 1,
        pointsMinutesHigh: Number(settingsForm.pointsMinutesHigh) || 0.4,
        minMinutesHigh: Number(settingsForm.minMinutesHigh) || 60,
        pointsMinutesLow: Number(settingsForm.pointsMinutesLow) || 0.2,
        minMinutesLow: Number(settingsForm.minMinutesLow) || 30,
        pointsGoalForward: Number(settingsForm.pointsGoalForward) || 0.2,
        pointsAssistMidfield: Number(settingsForm.pointsAssistMidfield) || 0.2,
        pointsCleanSheetDefGk: Number(settingsForm.pointsCleanSheetDefGk) || 0.5,
        pointsMotm: Number(settingsForm.pointsMotm) || 0.5,
        pointsPerPotential: Number(settingsForm.pointsPerPotential) || 1.0,
      },
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setShowSettings(false);
      notifySuccess('Pengaturan poin & potensi berhasil disimpan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSavingSettings(false);
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Day (Tambah / Edit / Hapus)
  // -------------------------------------------------------------
  const handleOpenAddDay = () => {
    if (!data) return;
    const nextNumber = data.days.length + 1;
    setEditingDay(null);
    setDayTitleInput(`Hari ${nextNumber}`);
    setIsDayModalOpen(true);
  };

  const handleOpenEditDay = (day: WorldTourDay) => {
    setEditingDay(day);
    setDayTitleInput(day.title);
    setIsDayModalOpen(true);
  };

  const handleSaveDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const title = dayTitleInput.trim();
    if (!title) return;

    // Cegah nama hari ganda
    if (duplicateExistingDay) {
      return;
    }

    let updatedDays: WorldTourDay[];
    if (editingDay) {
      updatedDays = data.days.map((d) =>
        d.id === editingDay.id ? { ...d, title } : d
      );
    } else {
      const newDay: WorldTourDay = {
        id: `day_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        dayNumber: data.days.length + 1,
        title,
        opponents: [],
      };
      updatedDays = [...data.days, newDay];
    }

    const updatedData = { ...data, days: updatedDays };
    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsDayModalOpen(false);
      notifySuccess(editingDay ? 'Nama hari berhasil diubah.' : 'Hari baru berhasil ditambahkan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Opponent (Tambah / Edit / Hapus)
  // -------------------------------------------------------------
  const handleOpenAddOpponent = (dayId: string) => {
    setTargetDayIdForOpponent(dayId);
    setEditingOpponent(null);
    setOpponentNameInput('');
    setOpponentTypeInput('');
    setOpponentNotesInput('');
    setIsOpponentModalOpen(true);
  };

  const handleOpenEditOpponent = (dayId: string, opp: WorldTourOpponentItem) => {
    setTargetDayIdForOpponent(dayId);
    setEditingOpponent(opp);
    setOpponentNameInput(opp.opponentClub);
    setOpponentTypeInput(opp.teamType || '');
    setOpponentNotesInput(opp.notes || '');
    setIsOpponentModalOpen(true);
  };

  const handleSaveOpponent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !targetDayIdForOpponent) return;
    const name = opponentNameInput.trim();
    if (!name) return;

    const teamType = opponentTypeInput.trim() || null;
    const notes = opponentNotesInput.trim() || null;

    const updatedDays = data.days.map((day) => {
      if (day.id !== targetDayIdForOpponent) return day;

      let updatedOpponents: WorldTourOpponentItem[];
      if (editingOpponent) {
        updatedOpponents = day.opponents.map((op) =>
          op.id === editingOpponent.id
            ? { ...op, opponentClub: name, teamType, notes }
            : op
        );
      } else {
        const newOpponent: WorldTourOpponentItem = {
          id: `opp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          opponentClub: name,
          teamType,
          notes,
        };
        updatedOpponents = [...day.opponents, newOpponent];
      }

      return { ...day, opponents: updatedOpponents };
    });

    const updatedData = { ...data, days: updatedDays };
    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsOpponentModalOpen(false);
      notifySuccess(editingOpponent ? 'Data lawan diperbarui.' : 'Lawan baru berhasil ditambahkan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Matches (Catat / Edit / Hapus)
  // -------------------------------------------------------------
  const handleOpenRecordMatch = async (
    dayId?: string,
    opponentName?: string,
    opponentType?: string | null,
    existingMatch?: WorldTourMatch
  ) => {
    if (!data) return;

    // Reset filter & pencarian pemain
    setPlayerCategoryFilter('SEMUA');
    setPlayerSearchQuery('');

    if (existingMatch) {
      setEditingMatch(existingMatch);
      setSelectedDayId(existingMatch.dayId);
      setSelectedOpponentName(existingMatch.opponentClub);
      setSelectedOpponentType(existingMatch.opponentType || null);
      setMatchResult(existingMatch.result);
      setMatchScore(existingMatch.score || '');
      setMatchNotes(existingMatch.notes || '');
      setMatchPlayerStats(existingMatch.playerStats || []);
    } else {
      setEditingMatch(null);
      setSelectedDayId(dayId || (data.days[0]?.id ?? ''));
      setSelectedOpponentName(opponentName || (data.days[0]?.opponents[0]?.opponentClub ?? ''));
      setSelectedOpponentType(opponentType || null);
      setMatchResult('MENANG');
      setMatchScore('');
      setMatchNotes('');
      setMatchPlayerStats([]);
    }

    setIsMatchModalOpen(true);
    setLoadingMatchPlayers(true);

    try {
      // 1. Selalu ambil daftar pemain terbaru dari database untuk musim awal save
      const { initialSeason, players: freshPlayers } = await getInitialSeasonAndPlayers(
        currentSave.id,
        currentSave.userId
      );

      const seasonLabel = initialSeason ? initialSeason.seasonYear : 'Awal';
      setInitialSeasonYear(seasonLabel);
      setInitialSeasonPlayerCount(freshPlayers.length);

      const existingStats = existingMatch ? existingMatch.playerStats || [] : [];
      const existingMap = new Map(existingStats.map((s) => [s.playerId, s]));
      const freshIdSet = new Set(freshPlayers.map((p) => p.id));

      const mergedStats: WorldTourPlayerMatchStats[] = [];

      // A. Masukkan semua pemain terbaru dari database musim awal
      freshPlayers.forEach((fp) => {
        const existing = existingMap.get(fp.id);
        if (existing) {
          mergedStats.push({
            ...existing,
            playerName: fp.name, // update nama terbaru
            position: fp.position, // update posisi terbaru
            category: fp.category,
            isDeletedFromSquad: false,
          });
        } else {
          // Pemain baru yang baru ditambahkan ke skuad: muncul dengan statistik kosong
          mergedStats.push({
            playerId: fp.id,
            playerName: fp.name,
            position: fp.position,
            category: fp.category,
            isDeletedFromSquad: false,
            minutes: 0,
            goals: 0,
            assists: 0,
            cleanSheet: false,
            motm: false,
            performancePoints: 0,
          });
        }
      });

      // B. Untuk pemain yang tersimpan di laga lama namun sudah dihapus dari skuad: tetap tampilkan dengan label "(sudah dihapus)"
      existingStats.forEach((stat) => {
        if (!freshIdSet.has(stat.playerId)) {
          mergedStats.push({
            ...stat,
            isDeletedFromSquad: true,
          });
        }
      });

      setMatchPlayerStats(mergedStats);
    } catch (err) {
      console.error('Gagal mengambil pemain terbaru untuk pertandingan World Tour:', err);
    } finally {
      setLoadingMatchPlayers(false);
    }
  };

  // Update a single stat field in match player row by playerId (aman dari filter / search)
  const handleUpdatePlayerStat = (
    playerId: string,
    field: keyof WorldTourPlayerMatchStats,
    value: any
  ) => {
    if (!data) return;
    setMatchPlayerStats((prev) => {
      return prev.map((stat) => {
        if (stat.playerId !== playerId) return stat;
        const target = { ...stat, [field]: value };

        // Recalculate performance points live
        target.performancePoints = calculatePlayerPerformance(
          {
            minutes: Number(target.minutes) || 0,
            goals: Number(target.goals) || 0,
            assists: Number(target.assists) || 0,
            cleanSheet: Boolean(target.cleanSheet),
            motm: Boolean(target.motm),
          },
          target.position,
          data.settings
        );

        return target;
      });
    });
  };

  // Filtered stats based on category filter and search query
  const filteredMatchPlayerStats = useMemo(() => {
    return matchPlayerStats.filter((stat) => {
      // Filter kategori
      if (playerCategoryFilter !== 'SEMUA') {
        const cat = stat.category || 'FIRST_TEAM';
        if (cat !== playerCategoryFilter) return false;
      }
      // Filter pencarian nama
      if (playerSearchQuery.trim()) {
        const q = playerSearchQuery.toLowerCase().trim();
        return stat.playerName.toLowerCase().includes(q);
      }
      return true;
    });
  }, [matchPlayerStats, playerCategoryFilter, playerSearchQuery]);

  // Save match record
  const handleSaveMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    if (!selectedOpponentName.trim()) {
      setError('Nama lawan harus diisi.');
      return;
    }

    setSavingMatch(true);
    setError(null);

    // Compute team points earned from settings
    let teamPoints = data.settings.pointsWin;
    if (matchResult === 'SERI') teamPoints = data.settings.pointsDraw;
    if (matchResult === 'KALAH') teamPoints = data.settings.pointsLoss;

    const now = new Date().toISOString();
    const matchRecord: WorldTourMatch = {
      id: editingMatch ? editingMatch.id : `match_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      dayId: selectedDayId,
      opponentClub: selectedOpponentName.trim(),
      opponentType: selectedOpponentType ? selectedOpponentType.trim() : null,
      result: matchResult,
      score: matchScore.trim() || null,
      notes: matchNotes.trim() || null,
      playerStats: matchPlayerStats,
      teamPointsEarned: teamPoints,
      createdAt: editingMatch ? editingMatch.createdAt : now,
      updatedAt: now,
    };

    let updatedMatches: WorldTourMatch[];
    if (editingMatch) {
      updatedMatches = data.matches.map((m) =>
        m.id === editingMatch.id ? matchRecord : m
      );
    } else {
      updatedMatches = [...data.matches, matchRecord];
    }

    const updatedData = { ...data, matches: updatedMatches };
    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsMatchModalOpen(false);
      notifySuccess(editingMatch ? 'Data pertandingan diperbarui.' : 'Pertandingan berhasil dicatat.');
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSavingMatch(false);
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Deletion confirmation
  // -------------------------------------------------------------
  const handleConfirmDelete = async () => {
    if (!data) return;
    const { type, id, dayId } = deleteConfirm;
    setError(null);

    let updatedData = { ...data };

    if (type === 'DAY') {
      updatedData.days = data.days.filter((d) => d.id !== id);
      // Also remove any matches linked to this day
      updatedData.matches = data.matches.filter((m) => m.dayId !== id);
    } else if (type === 'OPPONENT') {
      updatedData.days = data.days.map((d) => {
        if (d.id !== dayId) return d;
        return { ...d, opponents: d.opponents.filter((op) => op.id !== id) };
      });
    } else if (type === 'MATCH') {
      updatedData.matches = data.matches.filter((m) => m.id !== id);
    } else if (type === 'STORE_ITEM') {
      updatedData.storeItems = (data.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS).filter(
        (item) => item.id !== id
      );
    }

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setDeleteConfirm({ isOpen: false, type: 'DAY', id: '', title: '' });
      notifySuccess('Item berhasil dihapus.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Toko Token (Tambah / Edit Item Toko)
  // -------------------------------------------------------------
  const handleOpenAddStoreItem = () => {
    setEditingStoreItem(null);
    setPendingAiRewardIdForModal(null);
    setStoreItemNameInput('');
    setStoreItemCostInput(10);
    setStoreItemNotesInput('');
    setStoreItemIsRepeatableInput(false);
    setIsStoreItemModalOpen(true);
  };

  const handleOpenEditStoreItem = (item: WorldTourStoreItem) => {
    setEditingStoreItem(item);
    setPendingAiRewardIdForModal(null);
    setStoreItemNameInput(item.name);
    setStoreItemCostInput(item.pointCost);
    setStoreItemNotesInput(item.notes || '');
    setStoreItemIsRepeatableInput(item.isRepeatable);
    setIsStoreItemModalOpen(true);
  };

  const handleSaveStoreItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    const name = storeItemNameInput.trim();
    if (!name) return;
    const pointCost = Math.max(1, Number(storeItemCostInput) || 1);
    const notes = storeItemNotesInput.trim() || null;
    const isRepeatable = Boolean(storeItemIsRepeatableInput);

    let updatedItems: WorldTourStoreItem[];
    const existingList = data.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS;

    if (editingStoreItem) {
      updatedItems = existingList.map((item) =>
        item.id === editingStoreItem.id
          ? { ...item, name, pointCost, notes, isRepeatable, updatedAt: new Date().toISOString() }
          : item
      );
    } else {
      const newItem: WorldTourStoreItem = {
        id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name,
        pointCost,
        notes,
        isRepeatable,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      updatedItems = [...existingList, newItem];
    }

    const updatedData: WorldTourData = {
      ...data,
      storeItems: updatedItems,
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      if (pendingAiRewardIdForModal) {
        setAiRewardSuggestedItems((prev) =>
          prev
            ? prev.map((it) =>
                it.id === pendingAiRewardIdForModal ? { ...it, added: true, name } : it
              )
            : null
        );
        setPendingAiRewardIdForModal(null);
      }
      setIsStoreItemModalOpen(false);
      notifySuccess(editingStoreItem ? 'Item toko berhasil diperbarui.' : 'Item baru berhasil ditambahkan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Penukaran Token (Redeem Item)
  // -------------------------------------------------------------
  const handleOpenRedeemConfirm = (item: WorldTourStoreItem) => {
    if (!data?.isCompleted) {
      setError('Toko hanya dapat digunakan setelah World Tour diakhiri.');
      return;
    }
    const isAlreadyRedeemed = !item.isRepeatable && redeemedItemIds.has(item.id);
    if (isAlreadyRedeemed) {
      setError('Item ini tidak bisa ditukar berulang dan sudah ditukar.');
      return;
    }
    if (tokenBalance < item.pointCost) {
      setError(`Saldo token tidak mencukupi (Butuh ${item.pointCost} poin, saldo Anda ${tokenBalance} poin).`);
      return;
    }
    setItemToRedeem(item);
    setIsRedeemConfirmModalOpen(true);
  };

  const handleConfirmRedeem = async () => {
    if (!data || !itemToRedeem) return;
    if (!data.isCompleted) {
      setError('World Tour belum diakhiri.');
      return;
    }
    if (tokenBalance < itemToRedeem.pointCost) {
      setError('Saldo token tidak mencukupi.');
      return;
    }
    const isAlreadyRedeemed = !itemToRedeem.isRepeatable && redeemedItemIds.has(itemToRedeem.id);
    if (isAlreadyRedeemed) {
      setError('Item ini sudah pernah ditukar.');
      return;
    }

    const newRedemption: WorldTourRedemption = {
      id: `red_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      itemId: itemToRedeem.id,
      itemName: itemToRedeem.name,
      pointCost: itemToRedeem.pointCost,
      redeemedAt: new Date().toISOString(),
    };

    const updatedData: WorldTourData = {
      ...data,
      redemptions: [newRedemption, ...(data.redemptions || [])],
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsRedeemConfirmModalOpen(false);
      notifySuccess(`Berhasil menukarkan "${itemToRedeem.name}" seharga ${itemToRedeem.pointCost} poin token.`);
      setItemToRedeem(null);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Pembatalan Penukaran Token
  // -------------------------------------------------------------
  const handleOpenCancelRedemption = (redemption: WorldTourRedemption) => {
    setRedemptionToCancel(redemption);
    setIsCancelRedemptionModalOpen(true);
  };

  const handleConfirmCancelRedemption = async () => {
    if (!data || !redemptionToCancel) return;
    setError(null);
    const updatedRedemptions = (data.redemptions || []).filter(
      (r) => r.id !== redemptionToCancel.id
    );
    const updatedData: WorldTourData = {
      ...data,
      redemptions: updatedRedemptions,
    };
    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsCancelRedemptionModalOpen(false);
      notifySuccess(
        `Penukaran "${redemptionToCancel.itemName}" dibatalkan. +${redemptionToCancel.pointCost} poin dikembalikan ke saldo token.`
      );
      setRedemptionToCancel(null);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: End / Reopen Tour
  // -------------------------------------------------------------
  const handleEndWorldTour = async () => {
    if (!data) return;
    try {
      const updatedData: WorldTourData = {
        ...data,
        isCompleted: true,
        completedAt: new Date().toISOString(),
      };
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsConfirmEndTourOpen(false);
      notifySuccess('World Tour telah selesai. Pencatatan kini terkunci.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  const handleReopenWorldTour = async () => {
    if (!data) return;
    try {
      const updatedData: WorldTourData = {
        ...data,
        isCompleted: false,
        completedAt: null,
      };
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsConfirmReopenTourOpen(false);
      notifySuccess('World Tour dibuka kembali. Anda dapat mengubah data pertandingan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Pengaturan Klub yang Tersedia di Game
  // -------------------------------------------------------------
  const handleOpenGameClubsModal = () => {
    const currentLeagues = data?.availableGameConfig?.leagues || DEFAULT_AVAILABLE_LEAGUES;
    const currentClubs = data?.availableGameConfig?.clubs || [];
    setTempLeagues([...currentLeagues]);
    setTempClubs([...currentClubs]);
    setSingleLeagueInput('');
    setPasteLeaguesText('');
    setIsPasteLeaguesOpen(false);
    setPasteClubsText('');
    setIsPasteClubsOpen(false);
    setClubSearchFilter('');
    setIsGameClubsModalOpen(true);
  };

  const handleAddSingleLeague = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = singleLeagueInput.trim();
    if (!trimmed) return;
    if (tempLeagues.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      setSingleLeagueInput('');
      return;
    }
    setTempLeagues((prev) => [...prev, trimmed]);
    setSingleLeagueInput('');
  };

  const handleRemoveLeague = (leagueToRemove: string) => {
    setTempLeagues((prev) => prev.filter((l) => l !== leagueToRemove));
  };

  const handleApplyPasteLeagues = () => {
    const lines = pasteLeaguesText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const existingSet = new Set(tempLeagues.map((l) => l.toLowerCase()));
    const newItems: string[] = [];

    lines.forEach((l) => {
      const lower = l.toLowerCase();
      if (!existingSet.has(lower)) {
        existingSet.add(lower);
        newItems.push(l);
      }
    });

    setTempLeagues((prev) => [...prev, ...newItems]);
    setPasteLeaguesText('');
    setIsPasteLeaguesOpen(false);
    notifySuccess(`${newItems.length} liga baru berhasil ditambahkan.`);
  };

  const handleResetLeaguesToDefault = () => {
    setTempLeagues([...DEFAULT_AVAILABLE_LEAGUES]);
    notifySuccess('Daftar liga direset ke 30 liga bawaan game.');
  };

  const handleClearAllLeagues = () => {
    setTempLeagues([]);
    notifySuccess('Daftar liga berhasil dikosongkan.');
  };

  // Parsing CSV / Baris untuk Klub
  const parseClubsInput = (text: string): AvailableClubItem[] => {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return [];

    const results: AvailableClubItem[] = [];
    let startIndex = 0;
    let clubCol = 0;
    let leagueCol = 1;
    let countryCol = 2;

    const firstLineLower = lines[0].toLowerCase();
    if (firstLineLower.includes('klub') || firstLineLower.includes('club')) {
      startIndex = 1;
      const delimiter = lines[0].includes(';') ? ';' : ',';
      const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());
      headers.forEach((h, idx) => {
        if (h.includes('klub') || h.includes('club') || h.includes('nama') || h.includes('name')) clubCol = idx;
        else if (h.includes('liga') || h.includes('league')) leagueCol = idx;
        else if (h.includes('negara') || h.includes('country') || h.includes('nation')) countryCol = idx;
      });
    }

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];
      if (!line) continue;
      const delimiter = line.includes(';') ? ';' : (line.includes(',') ? ',' : null);

      if (delimiter) {
        const parts = line.split(delimiter).map((p) => p.trim());
        const clubName = parts[clubCol] || parts[0] || '';
        if (!clubName) continue;
        const leagueName = parts[leagueCol] || (parts.length > 1 ? parts[1] : null);
        const countryName = parts[countryCol] || (parts.length > 2 ? parts[2] : null);

        results.push({
          club: clubName,
          league: leagueName ? leagueName : null,
          country: countryName ? countryName : null,
        });
      } else {
        results.push({
          club: line,
          league: null,
          country: null,
        });
      }
    }

    // De-duplikasi berdasarkan nama klub
    const seen = new Set<string>();
    const deduplicated: AvailableClubItem[] = [];
    results.forEach((item) => {
      const key = item.club.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduplicated.push(item);
      }
    });

    return deduplicated;
  };

  const handleApplyPasteClubs = () => {
    const parsed = parseClubsInput(pasteClubsText);
    if (parsed.length === 0) return;

    const existingMap = new Map(tempClubs.map((c) => [c.club.toLowerCase(), c]));
    parsed.forEach((c) => {
      existingMap.set(c.club.toLowerCase(), c);
    });

    setTempClubs(Array.from(existingMap.values()));
    setPasteClubsText('');
    setIsPasteClubsOpen(false);
    notifySuccess(`${parsed.length} klub berhasil diimpor / ditambahkan.`);
  };

  const handleFileUploadClubs = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = String(event.target?.result || '');
      const parsed = parseClubsInput(text);
      if (parsed.length > 0) {
        const existingMap = new Map(tempClubs.map((c) => [c.club.toLowerCase(), c]));
        parsed.forEach((c) => {
          existingMap.set(c.club.toLowerCase(), c);
        });
        setTempClubs(Array.from(existingMap.values()));
        notifySuccess(`File CSV "${file.name}" berhasil diimpor (${parsed.length} klub).`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRemoveClub = (clubNameToRemove: string) => {
    setTempClubs((prev) => prev.filter((c) => c.club !== clubNameToRemove));
  };

  const handleClearAllClubs = () => {
    setTempClubs([]);
    notifySuccess('Daftar klub berhasil dikosongkan.');
  };

  const handleSaveGameConfig = async () => {
    if (!data) return;
    setSavingGameConfig(true);
    setError(null);

    const updatedConfig: AvailableGameConfig = {
      leagues: tempLeagues.map((l) => l.trim()).filter(Boolean),
      clubs: tempClubs.map((c) => ({
        club: c.club.trim(),
        league: c.league ? c.league.trim() : null,
        country: c.country ? c.country.trim() : null,
      })).filter((c) => c.club),
      hasInitialized: true,
    };

    const updatedData: WorldTourData = {
      ...data,
      availableGameConfig: updatedConfig,
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsGameClubsModalOpen(false);
      notifySuccess('Pengaturan klub & liga game berhasil disimpan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSavingGameConfig(false);
    }
  };

  // Helper untuk tombol "Isi daftar liga dulu" jika keduanya kosong
  const handleQuickFillDefaultLeagues = async () => {
    if (!data) return;
    setError(null);
    const updatedConfig: AvailableGameConfig = {
      leagues: [...DEFAULT_AVAILABLE_LEAGUES],
      clubs: data.availableGameConfig?.clubs || [],
      hasInitialized: true,
    };
    const updatedData: WorldTourData = {
      ...data,
      availableGameConfig: updatedConfig,
    };
    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      notifySuccess('30 Liga bawaan game berhasil diisi.');
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: AI Saran Lawan (Opponent Suggestions)
  // -------------------------------------------------------------
  const handleOpenAiOpponentsModal = () => {
    setAiOpponentError(null);
    setAiOpponentRawError(null);
    setShowAiOpponentRawError(false);
    setIsAiOpponentsModalOpen(true);
  };

  const handleGenerateAiOpponents = async () => {
    isOpponentCancelledRef.current = false;
    setIsGeneratingAiOpponents(true);
    setAiOpponentError(null);
    setAiOpponentRawError(null);
    setShowAiOpponentRawError(false);
    setAiOpponentRetryStatus(null);
    setAiOpponentElapsedSeconds(0);

    if (opponentTimerRef.current) clearInterval(opponentTimerRef.current);
    opponentTimerRef.current = setInterval(() => {
      setAiOpponentElapsedSeconds((s) => s + 1);
    }, 1000);

    const delays = [2000, 5000, 10000];
    let lastRawMsg = '';

    try {
      for (let attempt = 0; attempt <= 3; attempt++) {
        if (isOpponentCancelledRef.current) return;

        if (attempt > 0) {
          setAiOpponentRetryStatus(`Mencoba lagi (${attempt}/3)...`);
          const waitMs = delays[attempt - 1] || 10000;
          await new Promise((resolve) => {
            const timeoutId = setTimeout(resolve, waitMs);
            if (isOpponentCancelledRef.current) clearTimeout(timeoutId);
          });
          if (isOpponentCancelledRef.current) return;
        }

        const attemptController = new AbortController();
        activeOpponentAbortControllerRef.current = attemptController;

        let attemptTimeoutId: any = null;
        const timeoutPromise = new Promise<never>((_, reject) => {
          attemptTimeoutId = setTimeout(() => {
            try {
              attemptController.abort('TIMEOUT');
            } catch {
              // ignore
            }
            reject(new Error('Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout).'));
          }, 45000);
        });

        try {
          const fetchPromise = fetch('/api/world-tour/ai-opponents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              club: currentSave.club,
              league: currentSave.league,
              teamType: '',
              numDays: aiOpponentsDaysCount,
              opponentsPerDay: aiOpponentsPerDay,
              difficulty: aiOpponentsDifficulty,
              preference: aiOpponentsPreference,
              availableClubs: data?.availableGameConfig?.clubs || [],
              availableLeagues: data?.availableGameConfig?.leagues || [],
            }),
            signal: attemptController.signal,
          });

          const res = (await Promise.race([fetchPromise, timeoutPromise])) as Response;
          clearTimeout(attemptTimeoutId);

          if (isOpponentCancelledRef.current) return;

          const json = await res.json().catch(() => ({}));
          if (!res.ok || !json.success) {
            const status = res.status || json?.status || 0;
            const errMsg = String(json?.error || json?.rawError || '');
            const isBusy =
              status === 503 ||
              status === 429 ||
              errMsg.includes('503') ||
              errMsg.includes('429') ||
              errMsg.includes('RESOURCE_EXHAUSTED') ||
              errMsg.includes('UNAVAILABLE') ||
              errMsg.includes('overloaded') ||
              errMsg.includes('quota') ||
              errMsg.includes('rate limit') ||
              errMsg.includes('Batas waktu') ||
              errMsg.includes('timeout');

            lastRawMsg = json?.rawError || json?.error || `HTTP error ${res.status}`;
            if (isBusy && attempt < 3) {
              continue;
            }
            throw new Error(lastRawMsg);
          }

          const rawDays = json.data?.days || [];
          const formattedDays: SuggestedDay[] = rawDays.map((d: any, dIdx: number) => ({
            dayTitle: d.dayTitle || `Hari ${dIdx + 1}`,
            opponents: (d.opponents || []).map((op: any, oIdx: number) => {
              const isValid = op.isValid !== false;
              return {
                id: `ai_opp_${dIdx}_${oIdx}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                opponentClub: op.opponentClub || 'Klub Lawan',
                league: op.league || '',
                country: op.country || '',
                reason: op.reason || '',
                teamType: op.teamType || null,
                isValid,
                warning: op.warning || (!isValid ? 'Mungkin tidak ada di game' : null),
                selected: isValid, // Sesuai instruksi: klub yang tidak valid TIDAK DICENTANG OTOMATIS
                isEditing: false,
              };
            }),
          }));

          setAiOpponentSuggestedDays(formattedDays);
          return;
        } catch (callError: any) {
          clearTimeout(attemptTimeoutId);
          if (isOpponentCancelledRef.current) return;
          const msg = String(callError?.message || '');
          const isBusyOrTimeout =
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('timeout') ||
            msg.includes('Batas waktu') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('UNAVAILABLE');

          lastRawMsg = callError?.message || String(callError);
          if (isBusyOrTimeout && attempt < 3) {
            continue;
          }
          throw callError;
        }
      }
    } catch (finalError: any) {
      if (isOpponentCancelledRef.current) return;
      console.error('Error generating AI opponents:', finalError);
      setAiOpponentError('Layanan AI sedang sibuk atau lambat. Coba lagi nanti atau isi manual.');
      setAiOpponentRawError(lastRawMsg || finalError?.message || String(finalError));
    } finally {
      setIsGeneratingAiOpponents(false);
      setAiOpponentRetryStatus(null);
      if (opponentTimerRef.current) {
        clearInterval(opponentTimerRef.current);
        opponentTimerRef.current = null;
      }
    }
  };

  const handleCancelAiOpponents = () => {
    isOpponentCancelledRef.current = true;
    if (activeOpponentAbortControllerRef.current) {
      try {
        activeOpponentAbortControllerRef.current.abort('USER_CANCELLED');
      } catch {
        // ignore
      }
    }
    if (opponentTimerRef.current) {
      clearInterval(opponentTimerRef.current);
      opponentTimerRef.current = null;
    }
    setIsGeneratingAiOpponents(false);
    setAiOpponentRetryStatus(null);
  };

  const handleToggleSuggestedOpponent = (dayIndex: number, opponentId: string) => {
    setAiOpponentSuggestedDays((prev) => {
      if (!prev) return null;
      return prev.map((d, dIdx) => {
        if (dIdx !== dayIndex) return d;
        return {
          ...d,
          opponents: d.opponents.map((op) =>
            op.id === opponentId ? { ...op, selected: !op.selected } : op
          ),
        };
      });
    });
  };

  const handleUpdateSuggestedOpponent = (
    dayIndex: number,
    opponentId: string,
    field: keyof SuggestedOpponent,
    value: any
  ) => {
    setAiOpponentSuggestedDays((prev) => {
      if (!prev) return null;
      return prev.map((d, dIdx) => {
        if (dIdx !== dayIndex) return d;
        return {
          ...d,
          opponents: d.opponents.map((op) =>
            op.id === opponentId ? { ...op, [field]: value } : op
          ),
        };
      });
    });
  };

  const handleApplyAiOpponents = async (onlySelected: boolean = false) => {
    if (!data || !aiOpponentSuggestedDays || aiOpponentSuggestedDays.length === 0) return;

    let addedDaysCount = 0;
    let addedOpponentsCount = 0;
    const newDaysToAppend: WorldTourDay[] = [];
    const currentDaysLength = data.days.length;

    aiOpponentSuggestedDays.forEach((sugDay, dayIdx) => {
      const opponentsToAdd = onlySelected
        ? sugDay.opponents.filter((op) => op.selected)
        : sugDay.opponents;

      if (opponentsToAdd.length === 0) return;

      const nextDayNumber = currentDaysLength + addedDaysCount + 1;
      const dayId = `day_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${dayIdx}`;
      const opponents: WorldTourOpponentItem[] = opponentsToAdd.map((op, opIdx) => {
        const countryPart = op.country ? `[${op.country.trim()}]` : '';
        const reasonPart = op.reason ? op.reason.trim() : '';
        const notes = [countryPart, reasonPart].filter(Boolean).join(' ') || null;
        return {
          id: `opp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${opIdx}`,
          opponentClub: op.opponentClub.trim(),
          teamType: op.teamType || null,
          notes,
        };
      });

      newDaysToAppend.push({
        id: dayId,
        dayNumber: nextDayNumber,
        title: `Hari ${nextDayNumber}`,
        opponents,
      });

      addedDaysCount += 1;
      addedOpponentsCount += opponents.length;
    });

    if (newDaysToAppend.length === 0) {
      setError('Tidak ada lawan yang dipilih untuk diterapkan.');
      return;
    }

    const updatedData: WorldTourData = {
      ...data,
      days: [...data.days, ...newDaysToAppend],
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsAiOpponentsModalOpen(false);
      setAiOpponentSuggestedDays(null);
      notifySuccess(`Berhasil menerapkan ${addedDaysCount} hari dan ${addedOpponentsCount} lawan baru ke jadwal.`);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: AI Saran Hadiah Toko (Store Reward Suggestions)
  // -------------------------------------------------------------
  const handleOpenAiRewardsModal = () => {
    setAiRewardError(null);
    setAiRewardRawError(null);
    setShowAiRewardRawError(false);
    setIsAiRewardsModalOpen(true);
  };

  const handleGenerateAiRewards = async () => {
    isRewardCancelledRef.current = false;
    setIsGeneratingAiRewards(true);
    setAiRewardError(null);
    setAiRewardRawError(null);
    setShowAiRewardRawError(false);
    setAiRewardRetryStatus(null);
    setAiRewardElapsedSeconds(0);

    if (rewardTimerRef.current) clearInterval(rewardTimerRef.current);
    rewardTimerRef.current = setInterval(() => {
      setAiRewardElapsedSeconds((s) => s + 1);
    }, 1000);

    const delays = [2000, 5000, 10000];
    let lastRawMsg = '';

    const scheduledMatchesCount = data?.days?.reduce((acc, d) => acc + (d.opponents?.length || 0), 0) || 0;
    const matchesCount = Math.max(scheduledMatchesCount, data?.matches?.length || 0);
    const maxPossiblePoints = Math.max(4, matchesCount * 4);

    try {
      for (let attempt = 0; attempt <= 3; attempt++) {
        if (isRewardCancelledRef.current) return;

        if (attempt > 0) {
          setAiRewardRetryStatus(`Mencoba lagi (${attempt}/3)...`);
          const waitMs = delays[attempt - 1] || 10000;
          await new Promise((resolve) => {
            const timeoutId = setTimeout(resolve, waitMs);
            if (isRewardCancelledRef.current) clearTimeout(timeoutId);
          });
          if (isRewardCancelledRef.current) return;
        }

        const attemptController = new AbortController();
        activeRewardAbortControllerRef.current = attemptController;

        let attemptTimeoutId: any = null;
        const timeoutPromise = new Promise<never>((_, reject) => {
          attemptTimeoutId = setTimeout(() => {
            try {
              attemptController.abort('TIMEOUT');
            } catch {
              // ignore
            }
            reject(new Error('Batas waktu 45 detik per panggilan ke Gemini terlampaui (timeout).'));
          }, 45000);
        });

        try {
          const fetchPromise = fetch('/api/world-tour/ai-store-rewards', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              club: currentSave.club,
              league: currentSave.league,
              matchCount: matchesCount,
              maxPossiblePoints,
              existingItems: data?.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS,
              catalog: data?.rewardCatalog || DEFAULT_REWARD_CATALOG,
              wantedReward: aiRewardsWanted,
              goal: aiRewardsGoal,
            }),
            signal: attemptController.signal,
          });

          const res = (await Promise.race([fetchPromise, timeoutPromise])) as Response;
          clearTimeout(attemptTimeoutId);

          if (isRewardCancelledRef.current) return;

          const json = await res.json().catch(() => ({}));
          if (!res.ok || !json.success) {
            const status = res.status || json?.status || 0;
            const errMsg = String(json?.error || json?.rawError || '');
            const isBusy =
              status === 503 ||
              status === 429 ||
              errMsg.includes('503') ||
              errMsg.includes('429') ||
              errMsg.includes('RESOURCE_EXHAUSTED') ||
              errMsg.includes('UNAVAILABLE') ||
              errMsg.includes('overloaded') ||
              errMsg.includes('quota') ||
              errMsg.includes('rate limit') ||
              errMsg.includes('Batas waktu') ||
              errMsg.includes('timeout');

            lastRawMsg = json?.rawError || json?.error || `HTTP error ${res.status}`;
            if (isBusy && attempt < 3) {
              continue;
            }
            throw new Error(lastRawMsg);
          }

          const rawRewards = json.data?.rewards || [];
          const formattedRewards: SuggestedReward[] = rawRewards.map((rw: any, idx: number) => {
            const categoryStr = rw.category ? String(rw.category).trim() : '';
            const isPlayerType = isPlayerRewardCategory(categoryStr);
            const fallbackName =
              categoryStr.toLowerCase() === 'permanenkan pemain pinjaman'
                ? 'Pemain pinjaman pilihanmu'
                : categoryStr.toLowerCase() === 'pemain tambahan masuk tim'
                ? 'Pemain tambahan pilihanmu'
                : 'Hadiah Toko';

            return {
              id: rw.id || `ai_rw_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
              category: categoryStr,
              name: isPlayerType
                ? fallbackName
                : (rw.name ? String(rw.name).trim() : 'Hadiah Toko'),
              customPlayerName: '',
              effectValue: rw.effectValue ? String(rw.effectValue).trim() : null,
              pointCost: Math.max(1, Number(rw.pointCost) || 1),
              isRepeatable: isPlayerType ? false : Boolean(rw.isRepeatable),
              notes: rw.notes ? String(rw.notes).trim() : '',
              reason: rw.reason ? String(rw.reason).trim() : '',
              isValid: rw.isValid !== false,
              warning: rw.warning || null,
              selected: rw.selected !== false && rw.isValid !== false, // Tidak dicentang otomatis jika ada ketidaksesuaian
              added: false,
              isEditing: false,
            };
          });

          setAiRewardSuggestedItems(formattedRewards);
          return;
        } catch (callError: any) {
          clearTimeout(attemptTimeoutId);
          if (isRewardCancelledRef.current) return;
          const msg = String(callError?.message || '');
          const isBusyOrTimeout =
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('timeout') ||
            msg.includes('Batas waktu') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('UNAVAILABLE');

          lastRawMsg = callError?.message || String(callError);
          if (isBusyOrTimeout && attempt < 3) {
            continue;
          }
          throw callError;
        }
      }
    } catch (finalError: any) {
      if (isRewardCancelledRef.current) return;
      console.error('Error generating AI store rewards:', finalError);
      setAiRewardError('Layanan AI sedang sibuk atau lambat. Coba lagi nanti atau isi manual.');
      setAiRewardRawError(lastRawMsg || finalError?.message || String(finalError));
    } finally {
      setIsGeneratingAiRewards(false);
      setAiRewardRetryStatus(null);
      if (rewardTimerRef.current) {
        clearInterval(rewardTimerRef.current);
        rewardTimerRef.current = null;
      }
    }
  };

  const handleCancelAiRewards = () => {
    isRewardCancelledRef.current = true;
    if (activeRewardAbortControllerRef.current) {
      try {
        activeRewardAbortControllerRef.current.abort('USER_CANCELLED');
      } catch {
        // ignore
      }
    }
    if (rewardTimerRef.current) {
      clearInterval(rewardTimerRef.current);
      rewardTimerRef.current = null;
    }
    setIsGeneratingAiRewards(false);
    setAiRewardRetryStatus(null);
  };

  const handleToggleSuggestedReward = (rewardId: string) => {
    setAiRewardSuggestedItems((prev) => {
      if (!prev) return null;
      return prev.map((rw) => (rw.id === rewardId ? { ...rw, selected: !rw.selected } : rw));
    });
  };

  const handleUpdateSuggestedReward = (
    rewardId: string,
    field: keyof SuggestedReward,
    value: any
  ) => {
    setAiRewardSuggestedItems((prev) => {
      if (!prev) return null;
      return prev.map((rw) => (rw.id === rewardId ? { ...rw, [field]: value } : rw));
    });
  };

  const resolveStoreItemNameFromSuggestion = (sugReward: SuggestedReward): string => {
    const playerName = (sugReward.customPlayerName || '').trim();
    if (isPlayerRewardCategory(sugReward.category)) {
      if (playerName) {
        const prefix =
          sugReward.category?.trim().toLowerCase() === 'permanenkan pemain pinjaman'
            ? 'Permanenkan Pinjaman'
            : 'Pemain Tambahan';
        return `${prefix}: ${playerName}`;
      }
      return sugReward.name.trim();
    }
    return sugReward.name.trim();
  };

  const handleAddSuggestedRewardToStore = async (sugReward: SuggestedReward) => {
    if (!data) return;

    // Jika ini hadiah pemain dan pengguna belum mengisi nama pemainnya (masih placeholder),
    // buka dialog Item Toko agar pengguna mengisi namanya sendiri saat menambahkan ke toko.
    const isPlaceholder =
      sugReward.name.trim() === 'Pemain pinjaman pilihanmu' ||
      sugReward.name.trim() === 'Pemain tambahan pilihanmu';
    if (isPlayerRewardCategory(sugReward.category) && !sugReward.customPlayerName?.trim() && isPlaceholder) {
      const prefix =
        sugReward.category?.trim().toLowerCase() === 'permanenkan pemain pinjaman'
          ? 'Permanenkan Pinjaman: '
          : 'Pemain Tambahan: ';
      setEditingStoreItem(null);
      setPendingAiRewardIdForModal(sugReward.id);
      setStoreItemNameInput(prefix);
      setStoreItemCostInput(Math.max(1, Number(sugReward.pointCost) || 1));
      setStoreItemNotesInput(sugReward.notes?.trim() || '');
      setStoreItemIsRepeatableInput(false);
      setIsStoreItemModalOpen(true);
      return;
    }

    const name = resolveStoreItemNameFromSuggestion(sugReward);
    if (!name) return;

    const newItem: WorldTourStoreItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name,
      pointCost: Math.max(1, Number(sugReward.pointCost) || 1),
      notes: sugReward.notes?.trim() || null,
      isRepeatable: isPlayerRewardCategory(sugReward.category) ? false : Boolean(sugReward.isRepeatable),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const existingList = data.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS;
    const updatedData: WorldTourData = {
      ...data,
      storeItems: [...existingList, newItem],
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setAiRewardSuggestedItems((prev) =>
        prev
          ? prev.map((it) => (it.id === sugReward.id ? { ...it, added: true } : it))
          : null
      );
      notifySuccess(`Item "${name}" berhasil ditambahkan ke toko.`);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  const handleAddSelectedSuggestedRewardsToStore = async () => {
    if (!data || !aiRewardSuggestedItems) return;
    const itemsToAdd = aiRewardSuggestedItems.filter((it) => it.selected && !it.added && it.name.trim());
    if (itemsToAdd.length === 0) {
      setError('Pilih minimal satu item hadiah yang ingin diterapkan.');
      return;
    }

    const now = new Date().toISOString();
    const newStoreItems: WorldTourStoreItem[] = itemsToAdd.map((sug, idx) => ({
      id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${idx}`,
      name: resolveStoreItemNameFromSuggestion(sug),
      pointCost: Math.max(1, Number(sug.pointCost) || 1),
      notes: sug.notes?.trim() || null,
      isRepeatable: isPlayerRewardCategory(sug.category) ? false : Boolean(sug.isRepeatable),
      createdAt: now,
      updatedAt: now,
    }));

    const existingList = data.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS;
    const updatedData: WorldTourData = {
      ...data,
      storeItems: [...existingList, ...newStoreItems],
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      const addedIds = new Set(itemsToAdd.map((it) => it.id));
      setAiRewardSuggestedItems((prev) =>
        prev ? prev.map((it) => (addedIds.has(it.id) ? { ...it, added: true } : it)) : null
      );
      notifySuccess(`${newStoreItems.length} item hadiah terpilih berhasil ditambahkan ke toko.`);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  const handleAddAllSuggestedRewardsToStore = async () => {
    if (!data || !aiRewardSuggestedItems) return;
    const itemsToAdd = aiRewardSuggestedItems.filter((it) => !it.added && it.name.trim());
    if (itemsToAdd.length === 0) {
      notifySuccess('Semua item saran sudah ditambahkan ke toko.');
      return;
    }

    const now = new Date().toISOString();
    const newStoreItems: WorldTourStoreItem[] = itemsToAdd.map((sug, idx) => ({
      id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${idx}`,
      name: resolveStoreItemNameFromSuggestion(sug),
      pointCost: Math.max(1, Number(sug.pointCost) || 1),
      notes: sug.notes?.trim() || null,
      isRepeatable: isPlayerRewardCategory(sug.category) ? false : Boolean(sug.isRepeatable),
      createdAt: now,
      updatedAt: now,
    }));

    const existingList = data.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS;
    const updatedData: WorldTourData = {
      ...data,
      storeItems: [...existingList, ...newStoreItems],
    };

    try {
      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setAiRewardSuggestedItems((prev) =>
        prev ? prev.map((it) => ({ ...it, added: true })) : null
      );
      notifySuccess(`${newStoreItems.length} item hadiah berhasil ditambahkan ke toko.`);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Katalog Jenis Hadiah (Reward Catalog)
  // -------------------------------------------------------------
  const handleOpenCatalogModal = () => {
    const { catalog: migrated } = migrateRewardCatalogItems(data?.rewardCatalog || DEFAULT_REWARD_CATALOG);
    setTempCatalog([...migrated]);
    setEditingCatalogId(null);
    setIsAddingCatalogItem(false);
    setNewCatalogForm({ name: '', description: '', unitNote: '' });
    setIsCatalogModalOpen(true);
  };

  const handleStartEditCatalogItem = (item: RewardCatalogItem) => {
    setEditingCatalogId(item.id);
    setEditCatalogForm({
      name: item.name,
      description: item.description,
      unitNote: item.unitNote,
    });
  };

  const handleSaveEditCatalogItem = () => {
    if (!editingCatalogId || !editCatalogForm.name.trim()) return;
    setTempCatalog((prev) =>
      prev.map((c) =>
        c.id === editingCatalogId
          ? {
              ...c,
              name: editCatalogForm.name.trim(),
              description: editCatalogForm.description.trim(),
              unitNote: editCatalogForm.unitNote.trim(),
            }
          : c
      )
    );
    setEditingCatalogId(null);
  };

  const handleDeleteCatalogItem = (id: string) => {
    setTempCatalog((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddNewCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatalogForm.name.trim()) return;
    const newItem: RewardCatalogItem = {
      id: `cat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: newCatalogForm.name.trim(),
      description: newCatalogForm.description.trim(),
      unitNote: newCatalogForm.unitNote.trim(),
    };
    setTempCatalog((prev) => [...prev, newItem]);
    setNewCatalogForm({ name: '', description: '', unitNote: '' });
    setIsAddingCatalogItem(false);
  };

  const handleResetCatalogToDefault = () => {
    setTempCatalog([...DEFAULT_REWARD_CATALOG]);
    notifySuccess('Katalog jenis hadiah direset ke 10 jenis bawaan.');
  };

  const handleSaveCatalog = async () => {
    if (!data) return;
    setSavingCatalog(true);
    try {
      const sanitizedCatalog = tempCatalog
        .filter((c) => c.name.trim())
        .map((c) => ({
          id: c.id,
          name: c.name.trim(),
          description: c.description.trim(),
          unitNote: c.unitNote.trim(),
        }));

      const updatedData: WorldTourData = {
        ...data,
        rewardCatalog: sanitizedCatalog,
      };

      const saved = await saveWorldTour(currentSave.id, currentSave.userId, updatedData);
      setData(saved);
      setIsCatalogModalOpen(false);
      notifySuccess('Katalog jenis hadiah berhasil disimpan.');
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSavingCatalog(false);
    }
  };

  // -------------------------------------------------------------
  // CALCULATIONS: Summary Stats (M-S-K, Total Team Points, Player Potential)
  // -------------------------------------------------------------
  const summary = useMemo(() => {
    if (!data) {
      return {
        wins: 0,
        draws: 0,
        losses: 0,
        totalMatches: 0,
        totalTeamPoints: 0,
        playerLeaderboard: [],
      };
    }

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let totalTeamPoints = 0;

    data.matches.forEach((m) => {
      if (m.result === 'MENANG') wins++;
      else if (m.result === 'SERI') draws++;
      else if (m.result === 'KALAH') losses++;
      totalTeamPoints += m.teamPointsEarned || 0;
    });

    // Accumulate player performance across all matches
    const playerMap: Record<
      string,
      {
        playerId: string;
        playerName: string;
        position: PlayerPosition;
        totalMinutes: number;
        totalGoals: number;
        totalAssists: number;
        totalCleanSheets: number;
        totalMotm: number;
        totalPoints: number;
      }
    > = {};

    data.matches.forEach((m) => {
      m.playerStats.forEach((p) => {
        if (!playerMap[p.playerId]) {
          playerMap[p.playerId] = {
            playerId: p.playerId,
            playerName: p.playerName,
            position: p.position,
            totalMinutes: 0,
            totalGoals: 0,
            totalAssists: 0,
            totalCleanSheets: 0,
            totalMotm: 0,
            totalPoints: 0,
          };
        }
        playerMap[p.playerId].totalMinutes += p.minutes || 0;
        playerMap[p.playerId].totalGoals += p.goals || 0;
        playerMap[p.playerId].totalAssists += p.assists || 0;
        if (p.cleanSheet) playerMap[p.playerId].totalCleanSheets += 1;
        if (p.motm) playerMap[p.playerId].totalMotm += 1;
        playerMap[p.playerId].totalPoints += p.performancePoints || 0;
      });
    });

    const ratio = data.settings.pointsPerPotential || 1.0;

    const playerLeaderboard = Object.values(playerMap)
      .map((item) => {
        const roundedPoints = Math.round(item.totalPoints * 100) / 100;
        const potentialBoost = Math.floor(roundedPoints / ratio);
        return {
          ...item,
          totalPoints: roundedPoints,
          potentialBoost: Math.max(0, potentialBoost),
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints);

    return {
      wins,
      draws,
      losses,
      totalMatches: data.matches.length,
      totalTeamPoints,
      playerLeaderboard,
    };
  }, [data]);

  // Total Poin yang sudah digunakan untuk penukaran di toko
  const totalPointsSpent = useMemo(() => {
    if (!data?.redemptions) return 0;
    return data.redemptions.reduce((acc, r) => acc + (r.pointCost || 0), 0);
  }, [data?.redemptions]);

  // Saldo Token = Total Poin Tim - Poin Terpakai
  const tokenBalance = Math.max(0, summary.totalTeamPoints - totalPointsSpent);

  // Set ID item yang sudah pernah ditukar
  const redeemedItemIds = useMemo(() => {
    if (!data?.redemptions) return new Set<string>();
    return new Set(data.redemptions.map((r) => r.itemId));
  }, [data?.redemptions]);

  // -------------------------------------------------------------
  // HANDLER: Copy summary as plain text
  // -------------------------------------------------------------
  const handleCopyAsText = () => {
    if (!data) return;

    let text = `========================================\n`;
    text += `RINGKASAN WORLD TOUR - ${currentSave.club.toUpperCase()}\n`;
    text += `Save: ${currentSave.name} (${currentSave.league})\n`;
    text += `Status: ${data.isCompleted ? 'Selesai (Terkunci)' : 'Sedang Berjalan'}\n`;
    text += `========================================\n\n`;

    text += `1. REKOR PERTANDINGAN & SALDO TOKEN:\n`;
    text += `Total Laga: ${summary.totalMatches}\n`;
    text += `Rekor: ${summary.wins} Menang - ${summary.draws} Seri - ${summary.losses} Kalah\n`;
    text += `Total Poin Tim: ${summary.totalTeamPoints} Poin\n`;
    text += `Poin Terpakai: ${totalPointsSpent} Poin\n`;
    text += `Sisa Saldo Token: ${tokenBalance} Poin\n\n`;

    text += `2. HASIL TIAP PERTANDINGAN:\n`;
    if (data.matches.length === 0) {
      text += `Belum ada pertandingan yang dicatat.\n\n`;
    } else {
      data.matches.forEach((m, i) => {
        const day = data.days.find((d) => d.id === m.dayId);
        const dayTitle = day ? day.title : 'Hari';
        const typeLabel = m.opponentType ? ` [${m.opponentType}]` : '';
        const scoreLabel = m.score ? ` (Skor: ${m.score})` : '';
        text += `${i + 1}. ${dayTitle} vs ${m.opponentClub}${typeLabel} -> ${m.result}${scoreLabel} (+${m.teamPointsEarned} Poin)\n`;
      });
      text += `\n`;
    }

    text += `3. KLASEMEN PERFORMA PEMAIN & TAMBAHAN POTENSI:\n`;
    text += `(Aturan Konversi: 1 Potensi = ${data.settings.pointsPerPotential} Poin, dibulatkan ke bawah)\n`;
    if (summary.playerLeaderboard.length === 0) {
      text += `Belum ada data pemain tercatat.\n`;
    } else {
      summary.playerLeaderboard.forEach((p, i) => {
        text += `${i + 1}. ${p.playerName} (${p.position}) | ${p.totalMinutes}' | Gol: ${p.totalGoals} | Ast: ${p.totalAssists} | CS: ${p.totalCleanSheets} | MOTM: ${p.totalMotm} | Total: ${p.totalPoints} Poin -> Tambahan Potensi: +${p.potentialBoost}\n`;
      });
    }

    text += `\n========================================\n`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    notifySuccess('Ringkasan World Tour berhasil disalin ke clipboard!');
    setTimeout(() => setCopied(false), 2500);
  };

  if (loading) {
    return <WorkspaceSkeleton label={`Memuat data World Tour save ${currentSave.club}...`} />;
  }

  return (
    <div className="space-y-6">
      {/* Notifications */}
      {successMessage && (
        <div className="app-toast-in">
          <AppAlert
            tone="success"
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
          >
            {successMessage}
          </AppAlert>
        </div>
      )}

      {error && (
        <AppAlert
          tone="danger"
          title="Gagal Memproses Data"
          icon={<AlertTriangle className="w-4 h-4 text-rose-500" />}
        >
          <span className="font-mono text-xs break-words">{error}</span>
        </AppAlert>
      )}

      {/* Hero Band & Pengaturan World Tour */}
      <PageHeroBand
        moduleGroup="world-tour"
        icon={<Globe className="w-6 h-6" />}
        eyebrow={`World Tour Pra-Musim • ${currentSave.name} (${currentSave.club})`}
        title="Tur Dunia & Pengembangan Potensi"
        subtitle="World Tour dilakukan sekali di awal save sebelum career mode dimulai. Buat jadwal lawan, catat hasil & menit bermain pemain, kumpulkan poin token tim, dan hitung tambahan potensi pemain."
        actions={
          <>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenGameClubsModal}
              title="Kelola daftar liga dan klub yang tersedia di game"
            >
              <Database className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Klub di Game</span>
              <span className="text-[11px] px-1.5 py-0.5 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-md font-mono tabular-nums">
                {(data?.availableGameConfig?.clubs?.length || 0) > 0
                  ? `${data?.availableGameConfig?.clubs?.length} klub`
                  : `${data?.availableGameConfig?.leagues?.length ?? DEFAULT_AVAILABLE_LEAGUES.length} liga`}
              </span>
            </AppButton>

            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSettings(!showSettings)}
            >
              <Settings className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Pengaturan Poin</span>
              {showSettings ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </AppButton>

            {data?.isCompleted ? (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsConfirmReopenTourOpen(true)}
                title="Buka kembali pencatatan World Tour"
              >
                <Unlock className="w-3.5 h-3.5 text-amber-500" />
                <span>Buka kembali</span>
              </AppButton>
            ) : (
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsConfirmEndTourOpen(true)}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Akhiri World Tour</span>
              </AppButton>
            )}
          </>
        }
        stats={[
          {
            label: 'Rekor World Tour',
            value: `${summary.wins}M - ${summary.draws}S - ${summary.losses}K`,
            hint: `${summary.totalMatches} Pertandingan Tercatat`,
            tone: 'success',
          },
          {
            label: 'Saldo Token',
            value: `${tokenBalance} Token`,
            numericValue: tokenBalance,
            formatValue: (n) => `${n} Token`,
            hint: `Total +${summary.totalTeamPoints} • Terpakai ${totalPointsSpent}`,
            tone: 'warning',
          },
          {
            label: 'Status World Tour',
            value: data?.isCompleted ? 'Selesai (Terkunci)' : 'Sedang Berjalan',
            hint: `1 Potensi = ${data?.settings.pointsPerPotential || 1} Poin`,
            tone: data?.isCompleted ? 'accent' : 'default',
          },
        ]}
        belowStats={
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--app-border)]">
              <div className="text-xs text-[var(--app-text-secondary)]">
                <span className="font-semibold text-[var(--app-text)]">Ekspor Laporan:</span>{' '}
                Salin ringkasan hasil pertandingan, saldo token, &amp; klasemen potensi pemain ke clipboard.
              </div>
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                onClick={handleCopyAsText}
                className="w-full sm:w-auto shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin!' : 'Salin sebagai teks'}</span>
              </AppButton>
            </div>

            {showSettings && (
              <form
                onSubmit={handleSaveSettings}
                className="app-page-enter space-y-4 bg-[var(--app-surface-2)]/70 p-4 sm:p-5 rounded-xl border border-[var(--app-border)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--app-border)]">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-[var(--club-accent-text)]" />
                    <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                      Pengaturan Poin Tim, Performa Pemain &amp; Konversi Potensi
                    </h3>
                  </div>
                  <span className="text-[11px] text-[var(--app-text-muted)]">Semua nilai bisa disesuaikan</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Kolom 1: Poin Tim */}
                  <div className="space-y-3 bg-[var(--app-surface)] p-3.5 rounded-xl border border-[var(--app-border)]">
                    <h4 className="text-xs font-bold text-[var(--club-accent-text)] flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      <span>Poin Tim (Saldo Token)</span>
                    </h4>
                    <div className="space-y-2.5">
                      <div>
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">Menang (poin):</label>
                        <input
                          type="number"
                          step="0.1"
                          disabled={data?.isCompleted}
                          value={settingsForm.pointsWin}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, pointsWin: parseFloat(e.target.value) || 0 })
                          }
                          className={APP_INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">Seri (poin):</label>
                        <input
                          type="number"
                          step="0.1"
                          disabled={data?.isCompleted}
                          value={settingsForm.pointsDraw}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, pointsDraw: parseFloat(e.target.value) || 0 })
                          }
                          className={APP_INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">Kalah (poin):</label>
                        <input
                          type="number"
                          step="0.1"
                          disabled={data?.isCompleted}
                          value={settingsForm.pointsLoss}
                          onChange={(e) =>
                            setSettingsForm({ ...settingsForm, pointsLoss: parseFloat(e.target.value) || 0 })
                          }
                          className={APP_INPUT_CLS}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Kolom 2: Poin Performa Pemain */}
                  <div className="space-y-3 bg-[var(--app-surface)] p-3.5 rounded-xl border border-[var(--app-border)]">
                    <h4 className="text-xs font-bold text-[var(--club-accent-text)] flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5" />
                      <span>Poin Performa Pemain</span>
                    </h4>
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">Min 60 Menit:</label>
                          <input
                            type="number"
                            step="0.1"
                            disabled={data?.isCompleted}
                            value={settingsForm.pointsMinutesHigh}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                pointsMinutesHigh: parseFloat(e.target.value) || 0,
                              })
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">Min 30 Menit:</label>
                          <input
                            type="number"
                            step="0.1"
                            disabled={data?.isCompleted}
                            value={settingsForm.pointsMinutesLow}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                pointsMinutesLow: parseFloat(e.target.value) || 0,
                              })
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">
                          Gol (Khusus Penyerang: ST, CF, LW, RW):
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          disabled={data?.isCompleted}
                          value={settingsForm.pointsGoalForward}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              pointsGoalForward: parseFloat(e.target.value) || 0,
                            })
                          }
                          className={APP_INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">
                          Assist (Khusus Gelandang: CAM, CM, CDM, LM, RM):
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          disabled={data?.isCompleted}
                          value={settingsForm.pointsAssistMidfield}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              pointsAssistMidfield: parseFloat(e.target.value) || 0,
                            })
                          }
                          className={APP_INPUT_CLS}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">
                            Clean Sheet (Bek &amp; GK):
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            disabled={data?.isCompleted}
                            value={settingsForm.pointsCleanSheetDefGk}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                pointsCleanSheetDefGk: parseFloat(e.target.value) || 0,
                              })
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">
                            Man of the Match:
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            disabled={data?.isCompleted}
                            value={settingsForm.pointsMotm}
                            onChange={(e) =>
                              setSettingsForm({
                                ...settingsForm,
                                pointsMotm: parseFloat(e.target.value) || 0,
                              })
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Kolom 3: Konversi ke Potensi */}
                  <div className="space-y-3 bg-[var(--app-surface)] p-3.5 rounded-xl border border-[var(--app-border)] flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold text-[var(--club-accent-text)] flex items-center gap-1.5">
                        <Award className="w-3.5 h-3.5" />
                        <span>Konversi ke Potensi</span>
                      </h4>
                      <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                        Setiap <strong className="text-[var(--app-text)]">{settingsForm.pointsPerPotential || 1} poin</strong> performa menghasilkan <strong className="text-[var(--app-text)]">+1 potensi</strong> (dibulatkan ke bawah).
                      </p>
                      <div>
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">
                          Poin Dibutuhkan per +1 Potensi:
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          disabled={data?.isCompleted}
                          value={settingsForm.pointsPerPotential}
                          onChange={(e) =>
                            setSettingsForm({
                              ...settingsForm,
                              pointsPerPotential: parseFloat(e.target.value) || 1,
                            })
                          }
                          className={APP_INPUT_CLS}
                        />
                      </div>
                    </div>

                    {!data?.isCompleted && (
                      <AppButton
                        type="submit"
                        variant="primary"
                        disabled={savingSettings}
                        className="w-full mt-3"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                      </AppButton>
                    )}
                  </div>
                </div>
              </form>
            )}
          </div>
        }
      />

      {/* Bagian 2: Jadwal Pertandingan (Hari & Lawan) */}
      <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--app-text)] flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[var(--club-accent-text)]" />
              <span>Jadwal World Tour</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              Dibuat manual tanpa jumlah hari bawaan. Tambah hari dan lawan untuk bertanding.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {data && data.days.length > 0 && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleAllDays}
                title={areAllDaysCollapsed ? 'Buka semua hari' : 'Lipat semua hari'}
              >
                {areAllDaysCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                )}
                <span>{areAllDaysCollapsed ? 'Buka Semua' : 'Lipat Semua'}</span>
              </AppButton>
            )}

            {!data?.isCompleted && (
              <>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleOpenAiOpponentsModal}
                  title="Minta saran jadwal lawan pra-musim dari AI"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Saran AI untuk lawan</span>
                </AppButton>

                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleOpenAddDay}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Hari</span>
                </AppButton>

                {data && data.days.length > 0 && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenRecordMatch()}
                  >
                    <Trophy className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                    <span>Catat Laga</span>
                  </AppButton>
                )}
              </>
            )}
          </div>
        </div>

        {/* Daftar Hari & Lawan */}
        {!data || data.days.length === 0 ? (
          <AppEmptyState
            icon={<Calendar className="w-6 h-6" />}
            title="Jadwal masih kosong"
            description="Belum ada hari yang ditambahkan. Tambah hari manual atau minta saran lawan pra-musim dari AI."
            action={
              !data?.isCompleted ? (
                <>
                  <AppButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleOpenAiOpponentsModal}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Saran AI untuk Lawan</span>
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleOpenAddDay}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Hari Manual</span>
                  </AppButton>
                </>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3.5">
            {data.days.map((day, dayIdx) => {
              const dayMatches = data.matches.filter((m) => m.dayId === day.id);
              const dayWins = dayMatches.filter((m) => m.result === 'MENANG').length;
              const dayDraws = dayMatches.filter((m) => m.result === 'SERI').length;
              const dayLosses = dayMatches.filter((m) => m.result === 'KALAH').length;
              const dayTeamPoints = dayMatches.reduce((acc, m) => acc + (m.teamPointsEarned || 0), 0);
              const isCollapsed = Boolean(collapsedDays[day.id]);

              return (
                <StaggerItem
                  key={day.id}
                  index={dayIdx}
                  className="bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] rounded-2xl p-3.5 sm:p-4 space-y-3"
                >
                  {/* Header Hari Satu Baris */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--app-border)]">
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] text-xs font-black flex items-center justify-center font-mono shrink-0">
                        {day.dayNumber}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--app-text)] tracking-tight truncate">
                        {day.title}
                      </h3>

                      {/* Ringkasan satu baris */}
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--app-text-secondary)] bg-[var(--app-surface)] px-2 py-0.5 rounded-md border border-[var(--app-border)] shrink-0 tabular-nums">
                        <span className="font-medium">{dayMatches.length} Laga</span>
                        <span className="text-[var(--app-text-muted)]">•</span>
                        <span className="font-mono">
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{dayWins}M</span> -{' '}
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">{dayDraws}S</span> -{' '}
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">{dayLosses}K</span>
                        </span>
                        <span className="text-[var(--app-text-muted)]">•</span>
                        <span className="font-mono text-[var(--club-accent-text)] font-bold">+{dayTeamPoints} Poin</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!data.isCompleted && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenAddOpponent(day.id)}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--club-accent-text)] bg-[var(--club-primary-soft)] hover:bg-[var(--club-primary)]/20 rounded-xl transition-colors cursor-pointer border border-[var(--club-primary-border)]"
                            title="Tambah Lawan"
                            aria-label="Tambah Lawan"
                          >
                            <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditDay(day)}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] rounded-xl transition-colors cursor-pointer"
                            title="Edit nama hari"
                            aria-label="Edit nama hari"
                          >
                            <Edit2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteConfirm({
                                isOpen: true,
                                type: 'DAY',
                                id: day.id,
                                title: `Hari "${day.title}" beserta seluruh lawan dan laganya`,
                              })
                            }
                            className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                            title="Hapus hari ini"
                            aria-label="Hapus hari ini"
                          >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleDayCollapse(day.id)}
                        className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] rounded-xl transition-colors cursor-pointer"
                        title={isCollapsed ? 'Buka hari ini' : 'Lipat hari ini'}
                        aria-label={isCollapsed ? 'Buka hari ini' : 'Lipat hari ini'}
                      >
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Isi Hari (Lawan) jika tidak dilipat */}
                  {!isCollapsed && (
                    <>
                      {day.opponents.length === 0 ? (
                        <p className="text-xs text-[var(--app-text-muted)] italic py-2">
                          Belum ada lawan dijadwalkan untuk hari ini. Klik ikon "+" di kanan atas untuk menambah lawan.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 pt-1">
                          {day.opponents.map((opp) => {
                            const recordedMatch = data.matches.find(
                              (m) =>
                                m.dayId === day.id &&
                                m.opponentClub.toLowerCase().trim() === opp.opponentClub.toLowerCase().trim()
                            );

                            return (
                              <div
                                key={opp.id}
                                className={`${APP_CARD_INTERACTIVE_CLS} !rounded-xl p-3 flex flex-col justify-between gap-2`}
                              >
                                <div>
                                  <div className="flex items-start justify-between gap-1.5">
                                    <div className="min-w-0 flex-1">
                                      <h4
                                        className="text-sm font-bold text-[var(--app-text)] truncate"
                                        title={opp.opponentClub}
                                      >
                                        {opp.opponentClub}
                                      </h4>
                                    </div>

                                    {!data.isCompleted && (
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEditOpponent(day.id, opp)}
                                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] rounded-lg hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                                          title="Edit data lawan"
                                          aria-label="Edit data lawan"
                                        >
                                          <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDeleteConfirm({
                                              isOpen: true,
                                              type: 'OPPONENT',
                                              id: opp.id,
                                              dayId: day.id,
                                              title: `Lawan "${opp.opponentClub}"`,
                                            })
                                          }
                                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                                          title="Hapus lawan"
                                          aria-label="Hapus lawan"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {opp.teamType && (
                                    <div className="mt-1">
                                      <span
                                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                          opp.teamType === 'Promosi ke kasta tertinggi'
                                            ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/30'
                                            : opp.teamType === 'Kasta terendah'
                                            ? 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/30'
                                            : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)]'
                                        }`}
                                      >
                                        {opp.teamType}
                                      </span>
                                    </div>
                                  )}

                                  {opp.notes && (
                                    <p
                                      className="text-[11px] text-[var(--app-text-muted)] line-clamp-1 italic mt-1"
                                      title={opp.notes}
                                    >
                                      "{opp.notes}"
                                    </p>
                                  )}
                                </div>

                                <div className="pt-2 border-t border-[var(--app-border)] flex items-center justify-between gap-1.5">
                                  {recordedMatch ? (
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <StatusBadge
                                        tone={
                                          recordedMatch.result === 'MENANG'
                                            ? 'success'
                                            : recordedMatch.result === 'SERI'
                                            ? 'warning'
                                            : 'danger'
                                        }
                                      >
                                        {recordedMatch.result}
                                      </StatusBadge>
                                      {recordedMatch.score && (
                                        <span className="text-[11px] font-bold text-[var(--app-text-secondary)] font-mono truncate">
                                          {recordedMatch.score}
                                        </span>
                                      )}
                                      <span className="text-[11px] text-[var(--club-accent-text)] font-mono font-bold shrink-0">
                                        +{recordedMatch.teamPointsEarned}P
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-[var(--app-text-muted)] italic">Belum bertanding</span>
                                  )}

                                  {!data.isCompleted && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenRecordMatch(
                                          day.id,
                                          opp.opponentClub,
                                          opp.teamType,
                                          recordedMatch
                                        )
                                      }
                                      className={`min-w-[36px] min-h-[36px] sm:min-w-[30px] sm:min-h-[30px] flex items-center justify-center rounded-lg text-xs transition-colors cursor-pointer shrink-0 ${
                                        recordedMatch
                                          ? 'bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-secondary)] border border-[var(--app-border)]'
                                          : 'bg-[var(--club-primary)] hover:bg-[var(--club-primary-hover)] text-[var(--club-primary-fg)] font-bold shadow-xs'
                                      }`}
                                      title={recordedMatch ? 'Edit Hasil Pertandingan' : 'Catat Pertandingan'}
                                      aria-label={recordedMatch ? 'Edit Hasil Pertandingan' : 'Catat Pertandingan'}
                                    >
                                      {recordedMatch ? <Edit2 className="w-3.5 h-3.5" /> : <Trophy className="w-3.5 h-3.5" />}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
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

      {/* Bagian 3: Tabel Hasil Pertandingan Tercatat */}
      <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-4`}>
        <div className="flex items-center justify-between pb-3 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--app-text)] flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[var(--club-accent-text)]" />
              <span>Daftar Pertandingan Tercatat ({data?.matches.length || 0})</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              Hasil laga, skor, dan statistik performa pemain per pertandingan.
            </p>
          </div>
        </div>

        {!data || data.matches.length === 0 ? (
          <AppEmptyState
            icon={<Trophy className="w-6 h-6" />}
            title="Belum ada pertandingan"
            description='Belum ada pertandingan yang dicatat. Klik "Catat Laga" pada salah satu lawan di jadwal.'
          />
        ) : (
          <div className="space-y-3">
            {data.matches.map((m, mIdx) => {
              const day = data.days.find((d) => d.id === m.dayId);
              return (
                <StaggerItem
                  key={m.id}
                  index={mIdx}
                  className="bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] rounded-xl p-3.5 sm:p-4 flex items-start sm:items-center justify-between gap-3 transition-colors hover:border-[var(--app-border-strong)]"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-secondary)]">
                        {day ? day.title : 'Hari'}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--app-text)] break-words">
                        {currentSave.club} vs {m.opponentClub}
                      </h4>
                      {m.opponentType && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--app-surface)] text-[var(--app-text-muted)] border border-[var(--app-border)]">
                          {m.opponentType}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--app-text-secondary)]">
                      <span>Hasil:</span>
                      <span
                        className={`font-bold ${
                          m.result === 'MENANG'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.result === 'SERI'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {m.result} {m.score ? `(${m.score})` : ''}
                      </span>
                      <span>•</span>
                      <span className="text-[var(--club-accent-text)] font-mono font-semibold">
                        +{m.teamPointsEarned} Poin Tim
                      </span>
                      <span>•</span>
                      <span>{m.playerStats.filter((p) => (p.minutes || 0) > 0).length} Pemain Tampil</span>
                    </div>
                    {m.notes && (
                      <p className="text-xs text-[var(--app-text-muted)] italic break-words">"{m.notes}"</p>
                    )}
                  </div>

                  {!data.isCompleted && (
                    <>
                      <div className="sm:hidden shrink-0">
                        <ResponsiveActionMenu
                          ariaLabel={`Aksi laga vs ${m.opponentClub}`}
                          items={[
                            {
                              id: 'edit',
                              label: 'Edit Pertandingan',
                              icon: <Edit2 className="w-4 h-4" />,
                              onClick: () =>
                                handleOpenRecordMatch(m.dayId, m.opponentClub, m.opponentType, m),
                            },
                            {
                              id: 'delete',
                              label: 'Hapus Pertandingan',
                              icon: <Trash2 className="w-4 h-4" />,
                              tone: 'danger',
                              onClick: () =>
                                setDeleteConfirm({
                                  isOpen: true,
                                  type: 'MATCH',
                                  id: m.id,
                                  title: `Laga vs "${m.opponentClub}"`,
                                }),
                            },
                          ]}
                        />
                      </div>
                      <div className="hidden sm:flex items-center gap-2 shrink-0">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenRecordMatch(m.dayId, m.opponentClub, m.opponentType, m)}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </AppButton>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              isOpen: true,
                              type: 'MATCH',
                              id: m.id,
                              title: `Laga vs "${m.opponentClub}"`,
                            })
                          }
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Hapus pertandingan ini"
                          aria-label="Hapus pertandingan ini"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </StaggerItem>
              );
            })}
          </div>
        )}
      </div>

      {/* Bagian 4: Tabel Pemain, Total Poin Performa & Tambahan Potensi */}
      <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--app-text)] flex items-center gap-2">
              <Award className="w-5 h-5 text-[var(--club-accent-text)]" />
              <span>Klasemen Performa &amp; Tambahan Potensi Pemain</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              Diurutkan dari total poin tertinggi. 1 potensi = {data?.settings.pointsPerPotential || 1} poin (dibulatkan ke bawah).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <TableDensityControl density={density} onChange={setDensity} />
            <ColumnVisibilityControl
              columns={LEADERBOARD_COLUMNS}
              isVisible={leaderboardCols.isVisible}
              onToggle={leaderboardCols.toggleColumn}
              onReset={leaderboardCols.resetColumns}
              hiddenCount={leaderboardCols.hiddenCount}
            />
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyAsText}
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Tersalin' : 'Salin Klasemen'}</span>
            </AppButton>
          </div>
        </div>

        {summary.playerLeaderboard.length === 0 ? (
          <AppEmptyState
            icon={<Award className="w-6 h-6" />}
            title="Belum ada performa pemain"
            description="Catat menit bermain dan hasil pertandingan terlebih dahulu untuk melihat klasemen potensi pemain."
          />
        ) : (
          <>
            {/* Mobile Cards (<768px) */}
            <div className="md:hidden space-y-2.5">
              {summary.playerLeaderboard.map((item, idx) => (
                <StaggerItem
                  key={item.playerId}
                  index={idx}
                  className="rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar name={item.playerName} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono font-bold text-[var(--app-text-muted)]">
                            #{idx + 1}
                          </span>
                          <h4 className="text-sm font-bold text-[var(--app-text)] truncate">
                            {item.playerName}
                          </h4>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--app-text-muted)]">
                          <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] font-mono font-semibold text-[var(--app-text-secondary)]">
                            {item.position}
                          </span>
                          <span>({getPositionGroupLabel(item.position)})</span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge tone={item.potentialBoost > 0 ? 'success' : 'neutral'}>
                      +{item.potentialBoost} Potensi
                    </StatusBadge>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[var(--app-border)] text-center">
                    <div className="rounded-lg bg-[var(--app-surface)] px-2 py-1.5 border border-[var(--app-border)]">
                      <span className="block text-[10px] text-[var(--app-text-muted)] uppercase">Menit</span>
                      <span className="font-mono text-xs font-bold text-[var(--app-text)] tabular-nums">
                        {item.totalMinutes}'
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--app-surface)] px-2 py-1.5 border border-[var(--app-border)]">
                      <span className="block text-[10px] text-[var(--app-text-muted)] uppercase">Gol/Ast</span>
                      <span className="font-mono text-xs font-bold text-[var(--app-text)] tabular-nums">
                        {item.totalGoals}/{item.totalAssists}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--app-surface)] px-2 py-1.5 border border-[var(--app-border)]">
                      <span className="block text-[10px] text-[var(--app-text-muted)] uppercase">CS/MOTM</span>
                      <span className="font-mono text-xs font-bold text-[var(--app-text)] tabular-nums">
                        {item.totalCleanSheets}/{item.totalMotm}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--club-primary-soft)] px-2 py-1.5 border border-[var(--club-primary-border)]">
                      <span className="block text-[10px] text-[var(--club-accent-text)] uppercase">Poin</span>
                      <span className="font-mono text-xs font-extrabold text-[var(--club-accent-text)] tabular-nums">
                        {item.totalPoints.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </div>

            {/* Desktop Table (>=768px) */}
            <div className="hidden md:block">
              <ScrollableTableContainer>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--app-border)] text-[11px] text-[var(--app-text-muted)] uppercase font-semibold bg-[var(--app-surface-2)]/70">
                      {leaderboardCols.isVisible('rank') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} w-12 text-center`}>#</th>
                      )}
                      {leaderboardCols.isVisible('player') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>Nama Pemain</th>
                      )}
                      {leaderboardCols.isVisible('position') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>Posisi</th>
                      )}
                      {leaderboardCols.isVisible('minutes') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>Menit</th>
                      )}
                      {leaderboardCols.isVisible('goals') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>Gol</th>
                      )}
                      {leaderboardCols.isVisible('assists') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>Assist</th>
                      )}
                      {leaderboardCols.isVisible('cleanSheets') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>CS</th>
                      )}
                      {leaderboardCols.isVisible('motm') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>MOTM</th>
                      )}
                      {leaderboardCols.isVisible('totalPoints') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-bold text-[var(--club-accent-text)]`}>
                          Total Poin
                        </th>
                      )}
                      {leaderboardCols.isVisible('potentialBoost') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-bold text-[var(--app-text)]`}>
                          Tambahan Potensi
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--app-border)] font-sans">
                    {summary.playerLeaderboard.map((item, idx) => (
                      <tr
                        key={item.playerId}
                        className="hover:bg-[var(--app-surface-2)]/60 transition-colors"
                      >
                        {leaderboardCols.isVisible('rank') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-center font-mono text-[var(--app-text-muted)] tabular-nums`}>
                            {idx + 1}
                          </td>
                        )}
                        {leaderboardCols.isVisible('player') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} font-semibold text-[var(--app-text)]`}>
                            <div className="flex items-center gap-2 min-w-0">
                              <PlayerAvatar name={item.playerName} size="xs" />
                              <span className="truncate">{item.playerName}</span>
                            </div>
                          </td>
                        )}
                        {leaderboardCols.isVisible('position') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>
                            <span className="px-2 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] font-mono text-[11px] text-[var(--app-text-secondary)]">
                              {item.position}
                            </span>
                            <span className="text-[10px] text-[var(--app-text-muted)] ml-1.5">
                              ({getPositionGroupLabel(item.position)})
                            </span>
                          </td>
                        )}
                        {leaderboardCols.isVisible('minutes') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono text-[var(--app-text-secondary)] tabular-nums`}>
                            {item.totalMinutes}'
                          </td>
                        )}
                        {leaderboardCols.isVisible('goals') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono text-[var(--app-text-secondary)] tabular-nums`}>
                            {item.totalGoals}
                          </td>
                        )}
                        {leaderboardCols.isVisible('assists') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono text-[var(--app-text-secondary)] tabular-nums`}>
                            {item.totalAssists}
                          </td>
                        )}
                        {leaderboardCols.isVisible('cleanSheets') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono text-[var(--app-text-secondary)] tabular-nums`}>
                            {item.totalCleanSheets}
                          </td>
                        )}
                        {leaderboardCols.isVisible('motm') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono text-[var(--app-text-secondary)] tabular-nums`}>
                            {item.totalMotm}
                          </td>
                        )}
                        {leaderboardCols.isVisible('totalPoints') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono font-bold text-[var(--club-accent-text)] tabular-nums`}>
                            {item.totalPoints.toFixed(1)}
                          </td>
                        )}
                        {leaderboardCols.isVisible('potentialBoost') && (
                          <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>
                            <StatusBadge tone={item.potentialBoost > 0 ? 'success' : 'neutral'}>
                              +{item.potentialBoost} Potensi
                            </StatusBadge>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableTableContainer>
            </div>
          </>
        )}
      </div>

      {/* Bagian 5: Toko Token & Riwayat Penukaran */}
      <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-6`}>
        {/* Header Toko */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--app-text)] flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[var(--club-accent-text)]" />
              <span>Toko Token World Tour</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              Tukarkan poin hasil pertandingan World Tour dengan berbagai keuntungan untuk perjalanan karir klub.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenCatalogModal}
              title="Kelola katalog jenis hadiah untuk panduan saran AI"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Katalog Hadiah</span>
              <span className="text-[11px] px-1.5 py-0.5 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-md font-mono tabular-nums">
                {(data?.rewardCatalog || DEFAULT_REWARD_CATALOG).length}
              </span>
            </AppButton>

            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOpenAiRewardsModal}
              title="Minta saran ide item hadiah toko dari AI"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Saran AI untuk hadiah</span>
            </AppButton>

            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleOpenAddStoreItem}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Item Toko</span>
            </AppButton>
          </div>
        </div>

        {/* Saldo Token Banner (Poin Tim - Poin Terpakai) */}
        <div className="bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Coins className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider block">
                  Saldo Token Anda
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-[var(--app-text)] font-mono tabular-nums">
                    <AnimatedNumber value={tokenBalance} />
                  </span>
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase">
                    Token / Poin
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono border-t md:border-t-0 md:border-l border-[var(--app-border)] pt-3 md:pt-0 md:pl-5">
              <div>
                <span className="text-[var(--app-text-muted)] block text-[10px] uppercase font-sans">Total Poin Tim</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                  +{summary.totalTeamPoints} Poin
                </span>
              </div>
              <div className="text-[var(--app-text-muted)]">•</div>
              <div>
                <span className="text-[var(--app-text-muted)] block text-[10px] uppercase font-sans">Poin Terpakai</span>
                <span className="font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                  -{totalPointsSpent} Poin
                </span>
              </div>
              <div className="text-[var(--app-text-muted)]">•</div>
              <div>
                <span className="text-[var(--app-text-muted)] block text-[10px] uppercase font-sans">Status Toko</span>
                <span
                  className={`font-bold font-sans ${
                    data?.isCompleted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {data?.isCompleted ? 'Terbuka' : 'Terkunci'}
                </span>
              </div>
            </div>
          </div>

          {summary.totalTeamPoints > 0 && (
            <AnimatedProgressBar
              value={tokenBalance}
              max={Math.max(1, summary.totalTeamPoints)}
              tone="success"
              heightClass="h-2"
              label="Sisa Saldo Token Tersedia"
              rightLabel={`${tokenBalance} / ${summary.totalTeamPoints} Poin`}
            />
          )}
        </div>

        {/* Keterangan jika World Tour belum diakhiri */}
        {!data?.isCompleted && (
          <AppAlert
            tone="warning"
            icon={<Lock className="w-4 h-4 text-amber-500" />}
          >
            <strong>Toko Belum Aktif:</strong> Toko hanya bisa dipakai setelah World Tour diakhiri. Tombol &ldquo;Tukar&rdquo; dinonaktifkan sampai Anda menekan tombol <em>&ldquo;Akhiri World Tour&rdquo;</em> di bagian atas.
          </AppAlert>
        )}

        {/* Daftar Katalog Item Toko */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[var(--app-text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Daftar Item Toko ({(data?.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS).length})</span>
            </h3>
            <span className="text-[11px] text-[var(--app-text-muted)]">
              Item tidak berulang hanya dapat ditukar satu kali
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {(data?.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS).map((item, storeIdx) => {
              const isAlreadyRedeemed = !item.isRepeatable && redeemedItemIds.has(item.id);
              const timesRedeemed = data?.redemptions?.filter((r) => r.itemId === item.id).length || 0;
              const canAfford = tokenBalance >= item.pointCost;

              return (
                <StaggerItem
                  key={item.id}
                  index={storeIdx}
                  className={`border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-[border-color,box-shadow,transform] duration-200 ${
                    isAlreadyRedeemed
                      ? 'bg-[var(--app-surface-2)]/40 border-[var(--app-border)] opacity-75'
                      : 'bg-[var(--app-surface-2)]/70 border-[var(--app-border)] hover:-translate-y-0.5 hover:border-[var(--app-border-strong)] hover:shadow-[var(--app-shadow)]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-[var(--app-text)] break-words" title={item.name}>
                            {item.name}
                          </h4>
                          <StatusBadge tone={item.isRepeatable ? 'info' : 'neutral'}>
                            {item.isRepeatable ? 'Bisa Berulang' : 'Sekali Tukar'}
                          </StatusBadge>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditStoreItem(item)}
                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] transition-colors cursor-pointer"
                          title="Edit item toko"
                          aria-label="Edit item toko"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              isOpen: true,
                              type: 'STORE_ITEM',
                              id: item.id,
                              title: `Item toko "${item.name}"`,
                            })
                          }
                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Hapus item toko"
                          aria-label="Hapus item toko"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg text-xs tabular-nums">
                        {item.pointCost} Poin Token
                      </span>
                      {item.isRepeatable && timesRedeemed > 0 && (
                        <span className="text-[11px] text-[var(--app-text-muted)]">
                          Ditukar: {timesRedeemed}x
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <p className="text-xs text-[var(--app-text-muted)] italic line-clamp-2" title={item.notes}>
                        &ldquo;{item.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Tombol Status / Tukar */}
                  <div className="pt-2 border-t border-[var(--app-border)]">
                    {isAlreadyRedeemed ? (
                      <div className="w-full min-h-[44px] sm:min-h-[38px] px-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-muted)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-not-allowed">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        <span>Sudah ditukar</span>
                      </div>
                    ) : !data?.isCompleted ? (
                      <div className="space-y-1">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          className="w-full"
                          title="World Tour belum diakhiri"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Tukar ({item.pointCost} Poin)</span>
                        </AppButton>
                        <p className="text-[11px] text-[var(--app-text-muted)] text-center">
                          Aktif setelah World Tour diakhiri
                        </p>
                      </div>
                    ) : !canAfford ? (
                      <div className="space-y-1">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          className="w-full"
                          title="Saldo token tidak mencukupi"
                        >
                          <span>Tukar ({item.pointCost} Poin)</span>
                        </AppButton>
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 text-center font-mono">
                          Saldo kurang ({tokenBalance}/{item.pointCost})
                        </p>
                      </div>
                    ) : (
                      <AppButton
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenRedeemConfirm(item)}
                        className="w-full"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Tukar ({item.pointCost} Poin)</span>
                      </AppButton>
                    )}
                  </div>
                </StaggerItem>
              );
            })}
          </div>
        </div>

        {/* Riwayat Penukaran */}
        <div className="pt-4 border-t border-[var(--app-border)] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--app-text)] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--club-accent-text)]" />
                <span>Riwayat Penukaran Token ({data?.redemptions?.length || 0})</span>
              </h3>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                Penukaran dapat dibatalkan untuk mengembalikan poin token
              </span>
            </div>

            {data?.redemptions && data.redemptions.length > 0 && (
              <div className="flex items-center gap-2">
                <TableDensityControl density={density} onChange={setDensity} />
                <ColumnVisibilityControl
                  columns={REDEMPTION_COLUMNS}
                  isVisible={redemptionCols.isVisible}
                  onToggle={redemptionCols.toggleColumn}
                  onReset={redemptionCols.resetColumns}
                  hiddenCount={redemptionCols.hiddenCount}
                />
              </div>
            )}
          </div>

          {!data?.redemptions || data.redemptions.length === 0 ? (
            <AppEmptyState
              icon={<Clock className="w-6 h-6" />}
              title="Belum ada penukaran"
              description="Belum ada item yang ditukarkan. Selesaikan World Tour dan tukar saldo token Anda di atas."
            />
          ) : (
            <>
              {/* Mobile Cards (<768px) */}
              <div className="md:hidden space-y-2.5">
                {data.redemptions.map((redemption, rIdx) => (
                  <StaggerItem
                    key={redemption.id}
                    index={rIdx}
                    className="rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <h4 className="text-sm font-bold text-[var(--app-text)] break-words">
                        {redemption.itemName}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          -{redemption.pointCost} Poin
                        </span>
                        <span className="text-[var(--app-text-muted)] font-mono text-[11px]">
                          {new Date(redemption.redeemedAt).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    <ResponsiveActionMenu
                      ariaLabel={`Aksi penukaran ${redemption.itemName}`}
                      items={[
                        {
                          id: 'cancel',
                          label: 'Batalkan Penukaran',
                          icon: <RotateCcw className="w-4 h-4" />,
                          tone: 'danger',
                          onClick: () => handleOpenCancelRedemption(redemption),
                        },
                      ]}
                    />
                  </StaggerItem>
                ))}
              </div>

              {/* Desktop Table (>=768px) */}
              <div className="hidden md:block">
                <ScrollableTableContainer className="rounded-xl border border-[var(--app-border)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--app-border)] text-[11px] text-[var(--app-text-muted)] uppercase font-semibold bg-[var(--app-surface-2)]">
                        {redemptionCols.isVisible('itemName') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>Item Ditukar</th>
                        )}
                        {redemptionCols.isVisible('pointCost') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>Biaya Token</th>
                        )}
                        {redemptionCols.isVisible('redeemedAt') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>Waktu Penukaran</th>
                        )}
                        {redemptionCols.isVisible('actions') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>Aksi</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)] font-sans">
                      {data.redemptions.map((redemption) => (
                        <tr
                          key={redemption.id}
                          className="hover:bg-[var(--app-surface-2)]/60 transition-colors"
                        >
                          {redemptionCols.isVisible('itemName') && (
                            <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} font-semibold text-[var(--app-text)]`}>
                              {redemption.itemName}
                            </td>
                          )}
                          {redemptionCols.isVisible('pointCost') && (
                            <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums`}>
                              -{redemption.pointCost} Poin
                            </td>
                          )}
                          {redemptionCols.isVisible('redeemedAt') && (
                            <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-[var(--app-text-muted)] font-mono text-[11px]`}>
                              {new Date(redemption.redeemedAt).toLocaleString('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          )}
                          {redemptionCols.isVisible('actions') && (
                            <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>
                              <AppButton
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenCancelRedemption(redemption)}
                                title="Batalkan penukaran ini dan kembalikan poin"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-rose-500" />
                                <span>Batalkan</span>
                              </AppButton>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableTableContainer>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODALS */}
      {/* ============================================================== */}

      {/* 1. Day Modal */}
      <ResponsiveModal
        isOpen={isDayModalOpen}
        onClose={() => setIsDayModalOpen(false)}
        title={editingDay ? 'Edit Hari' : 'Tambah Hari Baru'}
        icon={<Calendar className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsDayModalOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="submit"
              form="wt-day-form"
              variant="primary"
              size="sm"
              disabled={!!duplicateExistingDay}
            >
              {editingDay ? 'Simpan Perubahan' : 'Tambah Hari'}
            </AppButton>
          </div>
        }
      >
        <form id="wt-day-form" onSubmit={handleSaveDay} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Nama Hari / Label:
            </label>
            <input
              type="text"
              required
              value={dayTitleInput}
              onChange={(e) => setDayTitleInput(e.target.value)}
              placeholder="Contoh: Hari 1, Hari 2 - Tur Asia, dll"
              className={APP_INPUT_CLS}
            />
          </div>

          {duplicateExistingDay && (
            <AppAlert
              tone="warning"
              title={`Hari dengan nama "${duplicateExistingDay.title}" sudah ada.`}
              icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
              action={
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleMergeDays(duplicateExistingDay.id)}
                >
                  Gabungkan ke hari yang sudah ada
                </AppButton>
              }
            >
              Semua lawan di hari yang sama ditampilkan dalam satu kotak hari.
            </AppAlert>
          )}
        </form>
      </ResponsiveModal>

      {/* 2. Opponent Modal */}
      <ResponsiveModal
        isOpen={isOpponentModalOpen}
        onClose={() => setIsOpponentModalOpen(false)}
        title={editingOpponent ? 'Edit Lawan' : 'Tambah Lawan Tanding'}
        icon={<Shield className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsOpponentModalOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="submit"
              form="wt-opponent-form"
              variant="primary"
              size="sm"
            >
              {editingOpponent ? 'Simpan Lawan' : 'Tambah Lawan'}
            </AppButton>
          </div>
        }
      >
        <form id="wt-opponent-form" onSubmit={handleSaveOpponent} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Nama Klub Lawan: *
            </label>
            <input
              type="text"
              required
              value={opponentNameInput}
              onChange={(e) => setOpponentNameInput(e.target.value)}
              placeholder="Contoh: Yokohama F. Marinos, Celtic, dsb (teks saja)"
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Tipe Tim (Opsional - Label saja):
            </label>
            <select
              value={opponentTypeInput}
              onChange={(e) => setOpponentTypeInput(e.target.value)}
              className={`w-full ${APP_SELECT_CLS}`}
            >
              <option value="">-- Tanpa Tipe Khusus (Netral) --</option>
              <option value="Promosi ke kasta tertinggi">Promosi ke kasta tertinggi</option>
              <option value="Kasta terendah">Kasta terendah</option>
            </select>
            <span className="text-[11px] text-[var(--app-text-muted)] block mt-1">
              Hanya berupa label informasi, tidak membuat jadwal secara otomatis.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Catatan (Opsional):
            </label>
            <textarea
              value={opponentNotesInput}
              onChange={(e) => setOpponentNotesInput(e.target.value)}
              rows={2}
              placeholder="Lokasi stadion, leg persahabatan, dll..."
              className={`${APP_TEXTAREA_CLS} resize-none`}
            />
          </div>
        </form>
      </ResponsiveModal>

      {/* 3. Match Record Modal */}
      <ResponsiveModal
        isOpen={isMatchModalOpen}
        onClose={() => setIsMatchModalOpen(false)}
        title={editingMatch ? 'Edit Pertandingan' : 'Catat Pertandingan World Tour'}
        subtitle="Isi hasil pertandingan dan menit/kontribusi performa tiap pemain."
        icon={<Trophy className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-4xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsMatchModalOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="submit"
              form="wt-match-form"
              variant="primary"
              size="sm"
              disabled={savingMatch}
            >
              <Save className="w-4 h-4" />
              <span>{savingMatch ? 'Menyimpan...' : 'Simpan Pertandingan'}</span>
            </AppButton>
          </div>
        }
      >
        <form id="wt-match-form" onSubmit={handleSaveMatch} className="space-y-4">
          {/* Info Pertandingan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[var(--app-surface-2)]/70 p-3.5 rounded-xl border border-[var(--app-border)]">
            {/* Pilih Hari */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Hari Pertandingan:
              </label>
              <select
                value={selectedDayId}
                onChange={(e) => setSelectedDayId(e.target.value)}
                className={`w-full ${APP_SELECT_CLS}`}
              >
                {data?.days.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Nama Lawan */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Klub Lawan: *
              </label>
              <input
                type="text"
                required
                value={selectedOpponentName}
                onChange={(e) => setSelectedOpponentName(e.target.value)}
                placeholder="Nama Klub Lawan"
                className={APP_INPUT_CLS}
              />
            </div>

            {/* Tipe Lawan (Label) */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Tipe Lawan (Opsional):
              </label>
              <select
                value={selectedOpponentType || ''}
                onChange={(e) => setSelectedOpponentType(e.target.value || null)}
                className={`w-full ${APP_SELECT_CLS}`}
              >
                <option value="">-- Netral --</option>
                <option value="Promosi ke kasta tertinggi">Promosi ke kasta tertinggi</option>
                <option value="Kasta terendah">Kasta terendah</option>
              </select>
            </div>

            {/* Hasil Laga */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Hasil Pertandingan:
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['MENANG', 'SERI', 'KALAH'] as MatchResult[]).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => setMatchResult(res)}
                    className={`min-h-[44px] sm:min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      matchResult === res
                        ? res === 'MENANG'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : res === 'SERI'
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                          : 'bg-rose-600 text-white border-rose-600 shadow-xs'
                        : 'bg-[var(--app-surface)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-surface-hover)]'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>

            {/* Skor Opsional */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Skor (Opsional):
              </label>
              <input
                type="text"
                value={matchScore}
                onChange={(e) => setMatchScore(e.target.value)}
                placeholder="Contoh: 3 - 1"
                className={APP_INPUT_CLS}
              />
            </div>

            {/* Catatan Laga */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                Catatan (Opsional):
              </label>
              <input
                type="text"
                value={matchNotes}
                onChange={(e) => setMatchNotes(e.target.value)}
                placeholder="Catatan taktis..."
                className={APP_INPUT_CLS}
              />
            </div>
          </div>

          {/* Tabel Pemain Skuad */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-[var(--app-border)]">
              <div>
                <h4 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Statistik Pemain di Laga Ini</span>
                </h4>
                {initialSeasonYear && (
                  <span className="text-[11px] text-[var(--app-text-muted)] block mt-0.5">
                    Skuad dari musim {initialSeasonYear}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-[var(--app-text-muted)] font-medium">
                Poin terhitung otomatis sesuai posisi dan menit
              </span>
            </div>

            {/* Filter Kategori & Kolom Pencarian Nama Pemain */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'SEMUA' as const, label: `Semua (${matchPlayerStats.length})` },
                    {
                      id: 'FIRST_TEAM' as const,
                      label: `Skuad Utama (${matchPlayerStats.filter((p) => !p.category || p.category === 'FIRST_TEAM').length})`,
                    },
                    {
                      id: 'U21' as const,
                      label: `U21 (${matchPlayerStats.filter((p) => p.category === 'U21').length})`,
                    },
                    {
                      id: 'ACADEMY' as const,
                      label: `Akademi (${matchPlayerStats.filter((p) => p.category === 'ACADEMY').length})`,
                    },
                  ]
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPlayerCategoryFilter(cat.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      playerCategoryFilter === cat.id
                        ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] border-[var(--club-primary)] font-bold shadow-xs'
                        : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Search Bar */}
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari nama pemain..."
                  value={playerSearchQuery}
                  onChange={(e) => setPlayerSearchQuery(e.target.value)}
                  className={`${APP_INPUT_CLS} pl-9 pr-8`}
                />
                {playerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearchQuery('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {loadingMatchPlayers ? (
              <div className="py-8 flex flex-col items-center justify-center text-[var(--app-text-muted)] gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--club-accent-text)]" />
                <span className="text-xs">
                  Memuat skuad terbaru musim {initialSeasonYear || ''}...
                </span>
              </div>
            ) : matchPlayerStats.length === 0 ? (
              <AppEmptyState
                icon={<Users className="w-6 h-6" />}
                title="Skuad masih kosong"
                description={`Tidak ada pemain di skuad Musim ${initialSeasonYear || ''}. Tambahkan pemain terlebih dahulu di Halaman Skuad.`}
                action={
                  onNavigateToSquad ? (
                    <AppButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setIsMatchModalOpen(false);
                        onNavigateToSquad();
                      }}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Buka Halaman Skuad</span>
                    </AppButton>
                  ) : undefined
                }
              />
            ) : filteredMatchPlayerStats.length === 0 ? (
              <p className="text-xs text-[var(--app-text-muted)] italic py-6 text-center bg-[var(--app-surface-2)]/50 rounded-xl border border-[var(--app-border)]">
                Tidak ada pemain yang cocok dengan filter kategori atau pencarian nama &ldquo;{playerSearchQuery}&rdquo;.
              </p>
            ) : (
              <>
                {/* Mobile Cards (<768px) */}
                <div className="md:hidden space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                  {filteredMatchPlayerStats.map((stat) => {
                    const isFwd = isAttackerPosition(stat.position);
                    const isMid = isMidfielderPosition(stat.position);
                    const isDef = isDefenderOrGkPosition(stat.position);

                    return (
                      <div
                        key={stat.playerId}
                        className="rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-2">
                            <PlayerAvatar name={stat.playerName} size="xs" />
                            <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] font-mono font-semibold text-[var(--app-text-secondary)] shrink-0">
                              {stat.position}
                            </span>
                            <span className="text-sm font-bold text-[var(--app-text)] truncate">
                              {stat.playerName}
                            </span>
                            {stat.isDeletedFromSquad && (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold text-[10px]">
                                (dihapus)
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-xs text-[var(--club-accent-text)] shrink-0">
                            +{stat.performancePoints.toFixed(1)} P
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-[var(--app-text-muted)] mb-0.5">Menit</label>
                            <input
                              type="number"
                              min="0"
                              max="120"
                              value={stat.minutes || ''}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdatePlayerStat(stat.playerId, 'minutes', parseInt(e.target.value) || 0)
                              }
                              className={`${APP_INPUT_CLS} text-center px-2`}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[var(--app-text-muted)] mb-0.5">
                              Gol {isFwd ? '*' : ''}
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={stat.goals || ''}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdatePlayerStat(stat.playerId, 'goals', parseInt(e.target.value) || 0)
                              }
                              className={`${APP_INPUT_CLS} text-center px-2`}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[var(--app-text-muted)] mb-0.5">
                              Assist {isMid ? '*' : ''}
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={stat.assists || ''}
                              placeholder="0"
                              onChange={(e) =>
                                handleUpdatePlayerStat(stat.playerId, 'assists', parseInt(e.target.value) || 0)
                              }
                              className={`${APP_INPUT_CLS} text-center px-2`}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <label className="inline-flex items-center gap-2 text-xs text-[var(--app-text-secondary)] min-h-[36px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stat.cleanSheet}
                              title={isDef ? 'Poin clean sheet berlaku untuk bek & kiper' : 'Poin CS hanya dihitung untuk bek & kiper'}
                              onChange={(e) =>
                                handleUpdatePlayerStat(stat.playerId, 'cleanSheet', e.target.checked)
                              }
                              className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer"
                            />
                            <span>Clean Sheet {isDef ? '*' : ''}</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs text-[var(--app-text-secondary)] min-h-[36px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stat.motm}
                              onChange={(e) => handleUpdatePlayerStat(stat.playerId, 'motm', e.target.checked)}
                              className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                            />
                            <span>MOTM</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>=768px) */}
                <div className="hidden md:block">
                  <ScrollableTableContainer
                    className="border border-[var(--app-border)] rounded-xl"
                    innerClassName="max-h-72"
                  >
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 z-10 bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[10px] text-[var(--app-text-muted)] uppercase font-semibold">
                        <tr>
                          <th className="py-2 px-3">Nama Pemain</th>
                          <th className="py-2 px-2">Posisi</th>
                          <th className="py-2 px-2 text-center w-20">Menit</th>
                          <th className="py-2 px-2 text-center w-16">Gol</th>
                          <th className="py-2 px-2 text-center w-16">Assist</th>
                          <th className="py-2 px-2 text-center w-20">Clean Sheet</th>
                          <th className="py-2 px-2 text-center w-16">MOTM</th>
                          <th className="py-2 px-3 text-right font-bold text-[var(--club-accent-text)]">Poin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--app-border)] bg-[var(--app-surface)] font-sans">
                        {filteredMatchPlayerStats.map((stat) => {
                          const isFwd = isAttackerPosition(stat.position);
                          const isMid = isMidfielderPosition(stat.position);
                          const isDef = isDefenderOrGkPosition(stat.position);

                          return (
                            <tr key={stat.playerId} className="hover:bg-[var(--app-surface-2)]/60">
                              <td className="py-2 px-3 font-medium text-[var(--app-text)] max-w-[190px]">
                                <div className="flex items-center gap-2 min-w-0">
                                  <PlayerAvatar name={stat.playerName} size="xs" />
                                  <span className="truncate">{stat.playerName}</span>
                                  {stat.isDeletedFromSquad && (
                                    <span className="text-rose-600 dark:text-rose-400 font-semibold text-[10px] shrink-0">
                                      (dihapus)
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-2">
                                <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] font-mono text-[var(--app-text-secondary)]">
                                  {stat.position}
                                </span>
                              </td>
                              <td className="py-1 px-2 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  max="120"
                                  value={stat.minutes || ''}
                                  placeholder="0"
                                  onChange={(e) =>
                                    handleUpdatePlayerStat(stat.playerId, 'minutes', parseInt(e.target.value) || 0)
                                  }
                                  className="w-16 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-1.5 py-1 text-center text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)]"
                                />
                              </td>
                              <td className="py-1 px-2 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  value={stat.goals || ''}
                                  placeholder="0"
                                  title={isFwd ? 'Poin gol berlaku untuk penyerang' : 'Poin gol hanya dihitung untuk penyerang'}
                                  onChange={(e) =>
                                    handleUpdatePlayerStat(stat.playerId, 'goals', parseInt(e.target.value) || 0)
                                  }
                                  className={`w-14 bg-[var(--app-surface-2)] border rounded-lg px-1.5 py-1 text-center text-xs focus:outline-none focus:border-[var(--club-primary)] ${
                                    isFwd ? 'border-[var(--app-border)] text-[var(--app-text)]' : 'border-[var(--app-border)]/60 text-[var(--app-text-muted)]'
                                  }`}
                                />
                              </td>
                              <td className="py-1 px-2 text-center">
                                <input
                                  type="number"
                                  min="0"
                                  value={stat.assists || ''}
                                  placeholder="0"
                                  title={isMid ? 'Poin assist berlaku untuk gelandang' : 'Poin assist hanya dihitung untuk gelandang'}
                                  onChange={(e) =>
                                    handleUpdatePlayerStat(stat.playerId, 'assists', parseInt(e.target.value) || 0)
                                  }
                                  className={`w-14 bg-[var(--app-surface-2)] border rounded-lg px-1.5 py-1 text-center text-xs focus:outline-none focus:border-[var(--club-primary)] ${
                                    isMid ? 'border-[var(--app-border)] text-[var(--app-text)]' : 'border-[var(--app-border)]/60 text-[var(--app-text-muted)]'
                                  }`}
                                />
                              </td>
                              <td className="py-1 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={stat.cleanSheet}
                                  title={isDef ? 'Poin clean sheet berlaku untuk bek & kiper' : 'Poin CS hanya dihitung untuk bek & kiper'}
                                  onChange={(e) =>
                                    handleUpdatePlayerStat(stat.playerId, 'cleanSheet', e.target.checked)
                                  }
                                  className="rounded w-4 h-4 accent-[var(--club-primary)] cursor-pointer"
                                />
                              </td>
                              <td className="py-1 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={stat.motm}
                                  onChange={(e) => handleUpdatePlayerStat(stat.playerId, 'motm', e.target.checked)}
                                  className="rounded w-4 h-4 accent-amber-500 cursor-pointer"
                                />
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-[var(--club-accent-text)] tabular-nums">
                                +{stat.performancePoints.toFixed(1)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </ScrollableTableContainer>
                </div>
              </>
            )}
          </div>
        </form>
      </ResponsiveModal>

      {/* 4. Delete Confirmation Dialog */}
      <ResponsiveModal
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, type: 'DAY', id: '', title: '' })}
        title="Konfirmasi Penghapusan"
        icon={<Trash2 className="w-4 h-4 text-rose-500" />}
        maxWidthClass="md:max-w-sm"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDeleteConfirm({ isOpen: false, type: 'DAY', id: '', title: '' })}
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant="danger"
              size="sm"
              onClick={handleConfirmDelete}
            >
              Hapus
            </AppButton>
          </div>
        }
      >
        <p className="text-sm text-[var(--app-text-secondary)] leading-relaxed">
          Apakah Anda yakin ingin menghapus <strong className="text-[var(--app-text)]">{deleteConfirm.title}</strong>? Tindakan ini tidak dapat dibatalkan.
        </p>
      </ResponsiveModal>

      {/* 5. End World Tour Modal */}
      <ResponsiveModal
        isOpen={isConfirmEndTourOpen}
        onClose={() => setIsConfirmEndTourOpen(false)}
        title="Akhiri World Tour?"
        icon={<Lock className="w-4 h-4 text-amber-500" />}
        maxWidthClass="md:max-w-md"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsConfirmEndTourOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleEndWorldTour}
            >
              Kunci &amp; Akhiri World Tour
            </AppButton>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
            Setelah diakhiri, pencatatan jadwal dan hasil pertandingan akan terkunci. Anda tetap dapat membuka kembali pengeditan kapan saja melalui tombol &ldquo;Buka kembali&rdquo;.
          </p>

          <div className="bg-[var(--app-surface-2)] p-3.5 rounded-xl border border-[var(--app-border)] text-xs space-y-1.5 text-[var(--app-text-secondary)]">
            <div className="flex justify-between">
              <span>Rekor Akhir:</span>
              <span className="font-bold text-[var(--app-text)]">
                {summary.wins}M - {summary.draws}S - {summary.losses}K
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Poin Tim (Saldo Token):</span>
              <span className="font-bold text-[var(--club-accent-text)]">{summary.totalTeamPoints} Poin</span>
            </div>
          </div>
        </div>
      </ResponsiveModal>

      {/* 6. Reopen World Tour Modal */}
      <ResponsiveModal
        isOpen={isConfirmReopenTourOpen}
        onClose={() => setIsConfirmReopenTourOpen(false)}
        title="Buka Kembali World Tour?"
        icon={<Unlock className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-md"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsConfirmReopenTourOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleReopenWorldTour}
            >
              Buka Kembali
            </AppButton>
          </div>
        }
      >
        <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
          Pencatatan akan dibuka kembali sehingga Anda dapat menambah hari, lawan, mengedit pertandingan, atau mengubah pengaturan poin.
        </p>
      </ResponsiveModal>

      {/* 7. Store Item Modal (Tambah / Edit Item Toko) */}
      <ResponsiveModal
        isOpen={isStoreItemModalOpen}
        onClose={() => setIsStoreItemModalOpen(false)}
        title={editingStoreItem ? 'Edit Item Toko' : 'Tambah Item Toko Baru'}
        icon={<ShoppingBag className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsStoreItemModalOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="submit"
              form="wt-store-item-form"
              variant="primary"
              size="sm"
            >
              {editingStoreItem ? 'Simpan Perubahan' : 'Tambah Item'}
            </AppButton>
          </div>
        }
      >
        <form id="wt-store-item-form" onSubmit={handleSaveStoreItem} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Nama Item:
            </label>
            <input
              type="text"
              required
              value={storeItemNameInput}
              onChange={(e) => setStoreItemNameInput(e.target.value)}
              placeholder="Contoh: Additional Budget, Affiliate Club, dll"
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Biaya Poin Token:
            </label>
            <input
              type="number"
              required
              min="1"
              value={storeItemCostInput}
              onChange={(e) => setStoreItemCostInput(e.target.value)}
              placeholder="Contoh: 20"
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Catatan / Keterangan (Opsional):
            </label>
            <textarea
              rows={2}
              value={storeItemNotesInput}
              onChange={(e) => setStoreItemNotesInput(e.target.value)}
              placeholder="Deskripsi atau fungsi item..."
              className={`${APP_TEXTAREA_CLS} resize-none`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              Bisa Ditukar Berulang:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStoreItemIsRepeatableInput(false)}
                className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  !storeItemIsRepeatableInput
                    ? 'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] border-[var(--club-primary-border)] font-bold'
                    : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-surface-hover)]'
                }`}
              >
                Tidak (Satu Kali Saja)
              </button>
              <button
                type="button"
                onClick={() => setStoreItemIsRepeatableInput(true)}
                className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  storeItemIsRepeatableInput
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40 font-bold'
                    : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-surface-hover)]'
                }`}
              >
                Ya (Bisa Berulang)
              </button>
            </div>
            <p className="text-[11px] text-[var(--app-text-muted)] mt-1.5">
              {!storeItemIsRepeatableInput
                ? 'Item hanya bisa ditukar 1x per World Tour dan berstatus "Sudah ditukar".'
                : 'Item dapat ditukar berkali-kali selama saldo token mencukupi.'}
            </p>
          </div>
        </form>
      </ResponsiveModal>

      {/* 8. Redeem Confirmation Modal */}
      <ResponsiveModal
        isOpen={isRedeemConfirmModalOpen && !!itemToRedeem}
        onClose={() => setIsRedeemConfirmModalOpen(false)}
        title="Konfirmasi Penukaran Token"
        subtitle="Pastikan pilihan item sudah sesuai."
        icon={<ShoppingBag className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-md"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsRedeemConfirmModalOpen(false)}
            >
              Batal
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleConfirmRedeem}
            >
              Ya, Tukar Sekarang
            </AppButton>
          </div>
        }
      >
        {itemToRedeem && (
          <div className="bg-[var(--app-surface-2)]/70 rounded-xl p-4 border border-[var(--app-border)] space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">Item:</span>
              <span className="font-bold text-[var(--app-text)] text-right">{itemToRedeem.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">Biaya Token:</span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {itemToRedeem.pointCost} Poin
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">Saldo Saat Ini:</span>
              <span className="font-mono font-bold text-[var(--app-text-secondary)] tabular-nums">
                {tokenBalance} Poin
              </span>
            </div>
            <div className="pt-2 border-t border-[var(--app-border)] flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">Sisa Saldo Setelahnya:</span>
              <span className="font-mono font-bold text-[var(--club-accent-text)] tabular-nums">
                {tokenBalance - itemToRedeem.pointCost} Poin
              </span>
            </div>
            <div className="pt-1 text-[11px] text-[var(--app-text-muted)]">
              {!itemToRedeem.isRepeatable
                ? 'Catatan: Item ini tidak berulang dan hanya dapat ditukar satu kali.'
                : 'Catatan: Item ini dapat ditukar berulang kali.'}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* 9. Cancel Redemption Modal */}
      <ResponsiveModal
        isOpen={isCancelRedemptionModalOpen && !!redemptionToCancel}
        onClose={() => setIsCancelRedemptionModalOpen(false)}
        title="Batalkan Penukaran Item?"
        subtitle="Poin token akan dikembalikan ke saldo."
        icon={<RotateCcw className="w-4 h-4 text-rose-500" />}
        maxWidthClass="md:max-w-md"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsCancelRedemptionModalOpen(false)}
            >
              Tutup
            </AppButton>
            <AppButton
              type="button"
              variant="danger"
              size="sm"
              onClick={handleConfirmCancelRedemption}
            >
              Ya, Batalkan Penukaran
            </AppButton>
          </div>
        }
      >
        {redemptionToCancel && (
          <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
            Anda akan membatalkan penukaran <strong className="text-[var(--app-text)]">&ldquo;{redemptionToCancel.itemName}&rdquo;</strong>. Sebanyak{' '}
            <strong className="text-[var(--club-accent-text)] font-mono">+{redemptionToCancel.pointCost} poin</strong>{' '}
            akan dikembalikan ke saldo token Anda, dan item tidak berulang akan kembali dapat ditukarkan.
          </p>
        )}
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* 10. AI Opponents Suggestions Modal */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={isAiOpponentsModalOpen}
        onClose={() => {
          if (isGeneratingAiOpponents) handleCancelAiOpponents();
          setIsAiOpponentsModalOpen(false);
        }}
        title="Saran AI untuk Lawan World Tour"
        subtitle={`Klub: ${currentSave.club} (${currentSave.league})`}
        icon={<Sparkles className="w-4 h-4 text-amber-500" />}
        maxWidthClass="md:max-w-3xl"
        footer={
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (isGeneratingAiOpponents) handleCancelAiOpponents();
                setIsAiOpponentsModalOpen(false);
              }}
            >
              Tutup
            </AppButton>

            {!aiOpponentSuggestedDays ? (
              <div className="flex items-center gap-2 flex-wrap">
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsAiOpponentsModalOpen(false);
                    handleOpenAddDay();
                  }}
                >
                  Isi Manual Saja
                </AppButton>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isGeneratingAiOpponents}
                  onClick={handleGenerateAiOpponents}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isGeneratingAiOpponents
                      ? `Menyusun draf... ${aiOpponentElapsedSeconds} dtk`
                      : 'Buat Saran Lawan'}
                  </span>
                </AppButton>
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleApplyAiOpponents(true)}
                >
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Terapkan Terpilih</span>
                </AppButton>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => handleApplyAiOpponents(false)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Terapkan Semua Lawan</span>
                </AppButton>
              </div>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          <AppAlert
            tone="warning"
            icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
          >
            <strong>Peringatan:</strong> Saran berdasarkan pengetahuan umum AI. Cek apakah klub ada di game dan sesuai tingkat kesulitan yang kamu mau.
          </AppAlert>

          {!aiOpponentSuggestedDays ? (
            <div className="space-y-4">
              {/* Peringatan Batasan Klub / Liga di Game */}
              {(!data?.availableGameConfig?.clubs || data.availableGameConfig.clubs.length === 0) &&
              (!data?.availableGameConfig?.leagues || data.availableGameConfig.leagues.length === 0) ? (
                <AppAlert
                  tone="danger"
                  icon={<AlertTriangle className="w-4 h-4 text-rose-500" />}
                  action={
                    <AppButton
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={handleQuickFillDefaultLeagues}
                    >
                      Isi daftar liga dulu
                    </AppButton>
                  }
                >
                  <strong>Belum ada batasan.</strong> Saran mungkin berisi klub yang tidak ada di game.
                </AppAlert>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[var(--app-text-secondary)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      Batasan aktif:{' '}
                      <strong className="text-[var(--app-text)]">
                        {(data?.availableGameConfig?.clubs?.length || 0) > 0
                          ? `${data?.availableGameConfig?.clubs?.length} klub spesifik terdaftar`
                          : `${data?.availableGameConfig?.leagues?.length || DEFAULT_AVAILABLE_LEAGUES.length} liga resmi game`}
                      </strong>
                      {(data?.availableGameConfig?.clubs?.length || 0) > 0
                        ? ' (AI wajib hanya memilih dari daftar klub ini)'
                        : ' (AI wajib hanya menyarankan dari liga-liga ini)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAiOpponentsModalOpen(false);
                      handleOpenGameClubsModal();
                    }}
                    className="text-xs font-semibold text-[var(--club-accent-text)] hover:underline cursor-pointer shrink-0 text-left"
                  >
                    Kelola batasan
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                    Jumlah Hari Tur: *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    disabled={isGeneratingAiOpponents}
                    value={aiOpponentsDaysCount}
                    onChange={(e) => setAiOpponentsDaysCount(Math.max(1, parseInt(e.target.value) || 1))}
                    className={APP_INPUT_CLS}
                  />
                  <span className="text-[11px] text-[var(--app-text-muted)] block mt-1">
                    Minimal 1 hari (akan menjadi Hari {data?.days?.length ? data.days.length + 1 : 1} dst)
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                    Jumlah Lawan per Hari: *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="4"
                    disabled={isGeneratingAiOpponents}
                    value={aiOpponentsPerDay}
                    onChange={(e) => setAiOpponentsPerDay(Math.max(1, parseInt(e.target.value) || 1))}
                    className={APP_INPUT_CLS}
                  />
                  <span className="text-[11px] text-[var(--app-text-muted)] block mt-1">
                    Biasa 1 atau 2 pertandingan persahabatan per hari
                  </span>
                </div>
              </div>

              {/* Pilihan Tingkat Kesulitan */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                  Tingkat Kesulitan Lawan: *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { key: 'Mudah', desc: 'Klub kasta lebih rendah / tier bawah' },
                    { key: 'Seimbang', desc: 'Klub bereputasi & kualitas sepadan' },
                    { key: 'Sulit', desc: 'Klub raksasa top atau juara liga' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      disabled={isGeneratingAiOpponents}
                      onClick={() => setAiOpponentsDifficulty(item.key as any)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        aiOpponentsDifficulty === item.key
                          ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--app-text)] shadow-xs'
                          : 'bg-[var(--app-surface-2)]/70 border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs">{item.key}</span>
                        {aiOpponentsDifficulty === item.key && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--app-text-muted)] block leading-tight">
                        {item.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Preferensi Bebas Opsional */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                  Preferensi Bebas (Opsional):
                </label>
                <input
                  type="text"
                  disabled={isGeneratingAiOpponents}
                  value={aiOpponentsPreference}
                  onChange={(e) => setAiOpponentsPreference(e.target.value)}
                  placeholder="Contoh: Tur pra-musim ke Jepang & Korsel, klub-klub MLS Amerika, atau liga Skotlandia"
                  className={APP_INPUT_CLS}
                />
                <span className="text-[11px] text-[var(--app-text-muted)] block mt-1">
                  Sebutkan negara, liga, atau tema tur yang Anda inginkan (opsional).
                </span>
              </div>

              {/* Status Loading / Running Timer & Retry */}
              {isGeneratingAiOpponents && (
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3 text-center">
                  <div className="flex items-center justify-center gap-2.5 text-[var(--club-accent-text)]">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-xs font-bold font-mono">
                      Menyusun draf saran lawan... {aiOpponentElapsedSeconds} dtk
                    </span>
                  </div>
                  {aiOpponentRetryStatus && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-300 font-semibold flex items-center justify-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{aiOpponentRetryStatus}</span>
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--app-text-muted)] max-w-md mx-auto">
                    AI sedang memilih klub-klub yang sesuai dengan profil tingkat kesulitan dan preferensi tur Anda.
                  </p>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCancelAiOpponents}
                  >
                    Batalkan
                  </AppButton>
                </div>
              )}

              {/* Pesan Gagal Total */}
              {aiOpponentError && !isGeneratingAiOpponents && (
                <AppAlert
                  tone="danger"
                  icon={<AlertCircle className="w-4 h-4 text-rose-500" />}
                >
                  <div className="space-y-2">
                    <p className="font-semibold">{aiOpponentError}</p>
                    {showAiOpponentRawError && aiOpponentRawError && (
                      <pre className="p-2 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-lg text-[10px] font-mono overflow-x-auto whitespace-pre-wrap max-h-32">
                        {aiOpponentRawError}
                      </pre>
                    )}
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {aiOpponentRawError && (
                        <button
                          type="button"
                          onClick={() => setShowAiOpponentRawError(!showAiOpponentRawError)}
                          className="text-xs underline cursor-pointer"
                        >
                          {showAiOpponentRawError ? 'Sembunyikan detail' : 'Lihat detail'}
                        </button>
                      )}
                      <div className="ml-auto flex items-center gap-2">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIsAiOpponentsModalOpen(false);
                            handleOpenAddDay();
                          }}
                        >
                          Isi Manual
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleGenerateAiOpponents}
                        >
                          Coba Lagi
                        </AppButton>
                      </div>
                    </div>
                  </div>
                </AppAlert>
              )}
            </div>
          ) : (
            /* TAMPILAN 2: Kartu Hasil Saran Lawan */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <p className="text-xs text-[var(--app-text-secondary)]">
                  Pilih dan sesuaikan lawan sebelum dimasukkan ke jadwal sebagai hari baru:
                </p>
                <button
                  type="button"
                  onClick={() => setAiOpponentSuggestedDays(null)}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ubah Isian / Buat Ulang</span>
                </button>
              </div>

              <div className="space-y-4">
                {aiOpponentSuggestedDays.map((sugDay, dayIdx) => {
                  const validOpponents = sugDay.opponents.filter((o) => o.isValid !== false);
                  const invalidOpponents = sugDay.opponents.filter((o) => o.isValid === false);

                  return (
                    <div
                      key={dayIdx}
                      className="bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--app-border)] pb-2">
                        <span className="text-xs font-bold text-[var(--app-text)] flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                          <span>
                            {sugDay.dayTitle} (Akan menjadi Hari {data?.days?.length ? data.days.length + dayIdx + 1 : dayIdx + 1})
                          </span>
                        </span>
                        <span className="text-[11px] text-[var(--app-text-muted)] font-mono">
                          {sugDay.opponents.filter((o) => o.selected).length}/{sugDay.opponents.length} Terpilih
                        </span>
                      </div>

                      {/* 1. Lawan Terverifikasi */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {validOpponents.map((opp) => (
                          <div
                            key={opp.id}
                            className={`border rounded-xl p-3 space-y-2 transition-all ${
                              opp.selected
                                ? 'bg-[var(--app-surface)] border-[var(--club-primary-border)] shadow-xs'
                                : 'bg-[var(--app-surface-2)]/40 border-[var(--app-border)] opacity-60'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={opp.selected}
                                  onChange={() => handleToggleSuggestedOpponent(dayIdx, opp.id)}
                                  className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer"
                                />
                                <span className="text-xs font-bold text-[var(--app-text)] truncate" title={opp.opponentClub}>
                                  {opp.opponentClub}
                                </span>
                              </label>

                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSuggestedOpponent(
                                    dayIdx,
                                    opp.id,
                                    'isEditing',
                                    !opp.isEditing
                                  )
                                }
                                className="text-[11px] text-[var(--app-text-muted)] hover:text-[var(--club-accent-text)] p-1 cursor-pointer"
                                title="Edit sebelum dipakai"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {opp.isEditing ? (
                              <div className="space-y-2 pt-2 border-t border-[var(--app-border)] text-xs">
                                <div>
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">Nama Klub:</label>
                                  <input
                                    type="text"
                                    value={opp.opponentClub}
                                    onChange={(e) =>
                                      handleUpdateSuggestedOpponent(
                                        dayIdx,
                                        opp.id,
                                        'opponentClub',
                                        e.target.value
                                      )
                                    }
                                    className={APP_INPUT_CLS}
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">Negara:</label>
                                  <input
                                    type="text"
                                    value={opp.country}
                                    onChange={(e) =>
                                      handleUpdateSuggestedOpponent(
                                        dayIdx,
                                        opp.id,
                                        'country',
                                        e.target.value
                                      )
                                    }
                                    className={APP_INPUT_CLS}
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">Alasan / Catatan:</label>
                                  <textarea
                                    rows={2}
                                    value={opp.reason}
                                    onChange={(e) =>
                                      handleUpdateSuggestedOpponent(
                                        dayIdx,
                                        opp.id,
                                        'reason',
                                        e.target.value
                                      )
                                    }
                                    className={`${APP_TEXTAREA_CLS} resize-none`}
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">Tipe Tim (Opsional):</label>
                                  <select
                                    value={opp.teamType || ''}
                                    onChange={(e) =>
                                      handleUpdateSuggestedOpponent(
                                        dayIdx,
                                        opp.id,
                                        'teamType',
                                        e.target.value || null
                                      )
                                    }
                                    className={`w-full ${APP_SELECT_CLS}`}
                                  >
                                    <option value="">-- Netral --</option>
                                    <option value="Promosi ke kasta tertinggi">Promosi ke kasta tertinggi</option>
                                    <option value="Kasta terendah">Kasta terendah</option>
                                  </select>
                                </div>
                                <AppButton
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    handleUpdateSuggestedOpponent(
                                      dayIdx,
                                      opp.id,
                                      'isEditing',
                                      false
                                    )
                                  }
                                >
                                  Selesai Edit
                                </AppButton>
                              </div>
                            ) : (
                              <div className="space-y-1.5 text-xs">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {opp.league && (
                                    <span className="px-2 py-0.5 rounded bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[10px] font-semibold text-[var(--club-accent-text)]">
                                      {opp.league}
                                    </span>
                                  )}
                                  {opp.country && (
                                    <span className="px-2 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] font-semibold text-[var(--app-text-secondary)]">
                                      {opp.country}
                                    </span>
                                  )}
                                  {opp.teamType && (
                                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                                      {opp.teamType}
                                    </span>
                                  )}
                                </div>
                                {opp.reason && (
                                  <p className="text-[11px] text-[var(--app-text-muted)] italic line-clamp-2" title={opp.reason}>
                                    &ldquo;{opp.reason}&rdquo;
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* 2. Lawan di Luar Batasan */}
                      {invalidOpponents.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-amber-500/30 space-y-2.5 bg-amber-500/10 p-3 rounded-xl">
                          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 text-xs font-bold">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Mungkin Tidak Ada di Game (Di Luar Batasan)</span>
                          </div>
                          <p className="text-[11px] text-[var(--app-text-secondary)]">
                            Klub di bawah ini tidak ditemukan dalam daftar liga / klub game yang Anda konfigurasikan. Tidak dicentang secara bawaan.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {invalidOpponents.map((opp) => (
                              <div
                                key={opp.id}
                                className={`border rounded-xl p-3 space-y-2 transition-all ${
                                  opp.selected
                                    ? 'bg-[var(--app-surface)] border-amber-500/50 shadow-xs'
                                    : 'bg-[var(--app-surface-2)]/60 border-amber-500/25 opacity-80'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={opp.selected}
                                      onChange={() => handleToggleSuggestedOpponent(dayIdx, opp.id)}
                                      className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                                    />
                                    <span className="text-xs font-bold text-[var(--app-text)] truncate" title={opp.opponentClub}>
                                      {opp.opponentClub}
                                    </span>
                                  </label>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateSuggestedOpponent(
                                        dayIdx,
                                        opp.id,
                                        'isEditing',
                                        !opp.isEditing
                                      )
                                    }
                                    className="text-[11px] text-[var(--app-text-muted)] hover:text-amber-500 p-1 cursor-pointer"
                                    title="Edit sebelum dipakai"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                    Mungkin tidak ada di game
                                  </span>
                                  {opp.league && (
                                    <span className="px-2 py-0.5 rounded bg-[var(--app-surface-2)] text-[10px] text-[var(--app-text-muted)]">
                                      {opp.league}
                                    </span>
                                  )}
                                  {opp.country && (
                                    <span className="px-2 py-0.5 rounded bg-[var(--app-surface-2)] text-[10px] text-[var(--app-text-muted)]">
                                      {opp.country}
                                    </span>
                                  )}
                                </div>

                                {opp.reason && (
                                  <p className="text-[11px] text-[var(--app-text-muted)] italic line-clamp-2" title={opp.reason}>
                                    &ldquo;{opp.reason}&rdquo;
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* 11. AI Store Rewards Suggestions Modal */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={isAiRewardsModalOpen}
        onClose={() => {
          if (isGeneratingAiRewards) handleCancelAiRewards();
          setIsAiRewardsModalOpen(false);
        }}
        title="Saran AI untuk Hadiah Toko Token"
        subtitle={`Klub: ${currentSave.club} (${currentSave.league})`}
        icon={<Sparkles className="w-5 h-5 text-amber-500" />}
        maxWidthClass="md:max-w-3xl"
        footer={
          <div className="flex items-center justify-between gap-2 flex-wrap w-full">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (isGeneratingAiRewards) handleCancelAiRewards();
                setIsAiRewardsModalOpen(false);
              }}
            >
              Tutup
            </AppButton>

            {!aiRewardSuggestedItems ? (
              <div className="flex items-center gap-2 flex-wrap">
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsAiRewardsModalOpen(false);
                    handleOpenAddStoreItem();
                  }}
                >
                  Isi Manual Saja
                </AppButton>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isGeneratingAiRewards}
                  onClick={handleGenerateAiRewards}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isGeneratingAiRewards
                      ? `Menyusun draf... ${aiRewardElapsedSeconds} dtk`
                      : 'Buat Saran Hadiah'}
                  </span>
                </AppButton>
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddSelectedSuggestedRewardsToStore}
                >
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>
                    Terapkan Terpilih ({aiRewardSuggestedItems.filter((i) => i.selected && !i.added).length})
                  </span>
                </AppButton>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleAddAllSuggestedRewardsToStore}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Terapkan Semua ke Toko</span>
                </AppButton>
              </div>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          {/* Context Info Banner */}
          <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--app-text-secondary)]">
              <Coins className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                Estimasi Maksimal Token:{' '}
                <strong className="text-amber-600 dark:text-amber-400 font-mono">
                  {Math.max(
                    4,
                    Math.max(
                      data?.days?.reduce((acc, d) => acc + (d.opponents?.length || 0), 0) || 0,
                      data?.matches?.length || 0
                    ) * 4
                  )}{' '}
                  Poin
                </strong>{' '}
                (berdasarkan jumlah pertandingan x 4 poin)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsAiRewardsModalOpen(false);
                handleOpenCatalogModal();
              }}
              className="text-[11px] text-[var(--club-accent-text)] hover:underline cursor-pointer flex items-center gap-1.5 shrink-0 min-h-[36px] sm:min-h-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Katalog Acuan ({(data?.rewardCatalog || DEFAULT_REWARD_CATALOG).length} jenis resmi)</span>
            </button>
          </div>

          {/* TAMPILAN 1: Form Input Sebelum Membuat Saran */}
          {!aiRewardSuggestedItems ? (
            <div className="space-y-4">
              {/* Hadiah yang kamu mau */}
              <div>
                <label className="text-xs font-semibold text-[var(--app-text)] mb-1 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-amber-500" />
                    <span>Hadiah yang kamu mau (Opsional):</span>
                  </span>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                    Prioritas Saran AI
                  </span>
                </label>
                <input
                  type="text"
                  disabled={isGeneratingAiRewards}
                  value={aiRewardsWanted}
                  onChange={(e) => setAiRewardsWanted(e.target.value)}
                  placeholder="Contoh: Tambahan budget transfer besar, boost potensi wonderkid, atau slot gym..."
                  className={APP_INPUT_CLS}
                />
                <span className="text-[10px] text-[var(--app-text-muted)] block mt-1">
                  Tuliskan jenis atau target hadiah yang kamu inginkan. AI akan memprioritaskan jenis ini dari katalog.
                </span>
              </div>

              {/* Target / Fokus Hadiah Umum */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  Catatan / Target Tambahan (Opsional):
                </label>
                <textarea
                  rows={2}
                  disabled={isGeneratingAiRewards}
                  value={aiRewardsGoal}
                  onChange={(e) => setAiRewardsGoal(e.target.value)}
                  placeholder="Contoh: Fokus pada peningkatan fasilitas akademi muda dan staf medis untuk musim depan..."
                  className={`${APP_TEXTAREA_CLS} resize-none`}
                />
                <span className="text-[10px] text-[var(--app-text-muted)] block mt-1">
                  AI hanya memilih jenis dari katalog resmi dan menyesuaikan harga poin secara proporsional.
                </span>
              </div>

              {/* Status Loading / Running Timer & Retry */}
              {isGeneratingAiRewards && (
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3 text-center">
                  <div className="flex items-center justify-center gap-2.5 text-[var(--club-accent-text)]">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-xs font-bold font-mono">
                      Menyusun draf saran hadiah... {aiRewardElapsedSeconds} dtk
                    </span>
                  </div>
                  {aiRewardRetryStatus && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-300 font-semibold flex items-center justify-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{aiRewardRetryStatus}</span>
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--app-text-muted)] max-w-md mx-auto">
                    AI sedang memilih jenis hadiah dari katalog resmi dan menyeimbangkan biaya poin token agar proporsional.
                  </p>
                  <AppButton
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleCancelAiRewards}
                  >
                    Batalkan
                  </AppButton>
                </div>
              )}

              {/* Pesan Gagal Total */}
              {aiRewardError && !isGeneratingAiRewards && (
                <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
                  <div className="space-y-2.5">
                    <p className="font-semibold text-xs">{aiRewardError}</p>
                    {showAiRewardRawError && aiRewardRawError && (
                      <pre className="p-2 bg-black/40 rounded text-[10px] font-mono overflow-x-auto whitespace-pre-wrap max-h-32">
                        {aiRewardRawError}
                      </pre>
                    )}
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {aiRewardRawError && (
                        <button
                          type="button"
                          onClick={() => setShowAiRewardRawError(!showAiRewardRawError)}
                          className="text-[11px] underline cursor-pointer opacity-80 hover:opacity-100"
                        >
                          {showAiRewardRawError ? 'Sembunyikan detail' : 'Lihat detail'}
                        </button>
                      )}
                      <div className="ml-auto flex items-center gap-2 flex-wrap">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setIsAiRewardsModalOpen(false);
                            handleOpenAddStoreItem();
                          }}
                        >
                          Isi Manual
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={handleGenerateAiRewards}
                        >
                          Coba Lagi
                        </AppButton>
                      </div>
                    </div>
                  </div>
                </AppAlert>
              )}
            </div>
          ) : (
            /* TAMPILAN 2: Kartu Hasil Saran Hadiah Toko */
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
                <p className="text-xs text-[var(--app-text-secondary)]">
                  Saran hadiah hasil kurasi AI berdasarkan katalog resmi. Pilih atau edit item sebelum ditambahkan ke toko:
                </p>
                <button
                  type="button"
                  onClick={() => setAiRewardSuggestedItems(null)}
                  className="text-xs text-[var(--club-accent-text)] hover:underline flex items-center gap-1 cursor-pointer min-h-[36px] sm:min-h-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ubah Isian / Buat Ulang</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {aiRewardSuggestedItems.map((rw) => (
                  <div
                    key={rw.id}
                    className={`border rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all ${
                      rw.added
                        ? 'bg-[var(--app-surface-2)] border-emerald-500/40'
                        : rw.isValid === false
                        ? 'bg-[var(--app-surface-2)] border-amber-500/40 shadow-xs'
                        : rw.selected
                        ? 'bg-[var(--app-surface)] border-[var(--club-primary-border)] shadow-xs'
                        : 'bg-[var(--app-surface-2)]/60 border-[var(--app-border)] opacity-75'
                    }`}
                  >
                    {rw.isEditing ? (
                      <div className="space-y-2 text-xs">
                        <div>
                          <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                            Nama Hadiah:
                          </label>
                          <input
                            type="text"
                            value={rw.name}
                            onChange={(e) =>
                              handleUpdateSuggestedReward(rw.id, 'name', e.target.value)
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                              Jenis Katalog:
                            </label>
                            <input
                              type="text"
                              value={rw.category || ''}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(rw.id, 'category', e.target.value)
                              }
                              className={APP_INPUT_CLS}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                              Besaran Efek:
                            </label>
                            <input
                              type="text"
                              value={rw.effectValue || ''}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(rw.id, 'effectValue', e.target.value)
                              }
                              placeholder="contoh: £5,000,000"
                              className={APP_INPUT_CLS}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                              Biaya Poin:
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={rw.pointCost}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(
                                  rw.id,
                                  'pointCost',
                                  Math.max(1, parseInt(e.target.value) || 1)
                                )
                              }
                              className={APP_INPUT_CLS}
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                              Tipe Penukaran:
                            </label>
                            <select
                              value={rw.isRepeatable ? 'true' : 'false'}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(
                                  rw.id,
                                  'isRepeatable',
                                  e.target.value === 'true'
                                )
                              }
                              className={`w-full ${APP_SELECT_CLS}`}
                            >
                              <option value="false">Sekali Tukar</option>
                              <option value="true">Bisa Berulang</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                            Catatan / Efek:
                          </label>
                          <textarea
                            rows={2}
                            value={rw.notes}
                            onChange={(e) =>
                              handleUpdateSuggestedReward(rw.id, 'notes', e.target.value)
                            }
                            className={`${APP_TEXTAREA_CLS} resize-none`}
                          />
                        </div>
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            handleUpdateSuggestedReward(rw.id, 'isEditing', false)
                          }
                        >
                          Selesai Edit
                        </AppButton>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0 min-h-[36px] sm:min-h-0">
                            <input
                              type="checkbox"
                              checked={rw.selected}
                              onChange={() => handleToggleSuggestedReward(rw.id)}
                              className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer shrink-0"
                            />
                            <h4 className="text-sm font-bold text-[var(--app-text)] truncate" title={rw.name}>
                              {rw.name}
                            </h4>
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateSuggestedReward(rw.id, 'isEditing', true)
                            }
                            className="p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--club-accent-text)] transition-colors cursor-pointer shrink-0 rounded-lg hover:bg-[var(--app-surface-hover)]"
                            title="Edit sebelum disimpan"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Tags / Badges */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {rw.category && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-500/15 border border-blue-500/30 text-blue-700 dark:text-blue-300">
                              {rw.category}
                            </span>
                          )}
                          {rw.effectValue && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                              Efek: {rw.effectValue}
                            </span>
                          )}
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg text-xs">
                            {rw.pointCost} Poin Token
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border ${
                              rw.isRepeatable
                                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30'
                                : 'bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-[var(--app-border)]'
                            }`}
                          >
                            {rw.isRepeatable ? 'Bisa Berulang' : 'Sekali Tukar'}
                          </span>
                          {rw.isValid === false && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-300 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                              <span>Perlu dicek</span>
                            </span>
                          )}
                        </div>

                        {/* Peringatan jika tidak valid / melebihi saldo */}
                        {rw.warning && (
                          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 leading-snug">
                            {rw.warning}
                          </div>
                        )}

                        {rw.reason && (
                          <p className="text-xs text-[var(--app-text-muted)] italic line-clamp-2" title={rw.reason}>
                            &ldquo;{rw.reason}&rdquo;
                          </p>
                        )}

                        {/* Input nama pemain khusus jika jenis hadiah pemain & belum ditambahkan */}
                        {!rw.added && isPlayerRewardCategory(rw.category) && (
                          <div className="pt-1">
                            <label className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 block mb-1">
                              Nama Pemain (isi sebelum ditambahkan ke toko):
                            </label>
                            <input
                              type="text"
                              value={rw.customPlayerName || ''}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(rw.id, 'customPlayerName', e.target.value)
                              }
                              placeholder={
                                rw.category?.toLowerCase() === 'permanenkan pemain pinjaman'
                                  ? 'Tulis nama pemain pinjaman...'
                                  : 'Tulis nama pemain tambahan...'
                              }
                              className={APP_INPUT_CLS}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tombol Tambah ke Toko */}
                    <div className="pt-2 border-t border-[var(--app-border)]">
                      {rw.added ? (
                        <div className="w-full py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Sudah Ditambahkan</span>
                        </div>
                      ) : (
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          className="w-full"
                          onClick={() => handleAddSuggestedRewardToStore(rw)}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah ke Toko</span>
                        </AppButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* 12. Modal Pengaturan: Klub yang Tersedia di Game               */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={isGameClubsModalOpen}
        onClose={() => setIsGameClubsModalOpen(false)}
        title="Klub yang Tersedia di Game"
        subtitle="Batasan lawan World Tour agar AI hanya menyarankan klub yang ada di game (disimpan per save)."
        icon={<Database className="w-5 h-5 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-3xl"
        footer={
          <div className="flex items-center justify-between gap-2 flex-wrap w-full">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsGameClubsModalOpen(false)}
            >
              Batal
            </AppButton>

            <AppButton
              type="button"
              variant="primary"
              size="sm"
              disabled={savingGameConfig}
              onClick={handleSaveGameConfig}
            >
              {savingGameConfig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingGameConfig ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </AppButton>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Navigasi Tab */}
          <div className="flex items-center gap-2 border-b border-[var(--app-border)] pb-3 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveGameClubsTab('LEAGUES')}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer border ${
                activeGameClubsTab === 'LEAGUES'
                  ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] border-transparent shadow-xs'
                  : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              <span>Daftar Liga Tersedia</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                  activeGameClubsTab === 'LEAGUES'
                    ? 'bg-black/20 text-[var(--club-primary-fg)]'
                    : 'bg-[var(--app-surface)] text-[var(--app-text-muted)]'
                }`}
              >
                {tempLeagues.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveGameClubsTab('CLUBS')}
              className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer border ${
                activeGameClubsTab === 'CLUBS'
                  ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] border-transparent shadow-xs'
                  : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              <span>Daftar Klub Spesifik (Opsional)</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                  activeGameClubsTab === 'CLUBS'
                    ? 'bg-black/20 text-[var(--club-primary-fg)]'
                    : 'bg-[var(--app-surface)] text-[var(--app-text-muted)]'
                }`}
              >
                {tempClubs.length}
              </span>
            </button>
          </div>

          {/* TAB A: DAFTAR LIGA YANG TERSEDIA */}
          {activeGameClubsTab === 'LEAGUES' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text-secondary)] space-y-1">
                <p className="font-semibold text-[var(--app-text)]">Aturan Batasan Liga:</p>
                <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                  Ketika daftar klub spesifik di tab sebelah kosong, AI hanya boleh menyarankan klub yang berlaga di liga-liga yang tercantum di bawah ini. Anda dapat menambah, menghapus, atau menempel daftar liga sekaligus.
                </p>
              </div>

              {/* Form Tambah Liga Tunggal & Tombol Aksi Cepat */}
              <div className="space-y-2.5">
                <form onSubmit={handleAddSingleLeague} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={singleLeagueInput}
                    onChange={(e) => setSingleLeagueInput(e.target.value)}
                    placeholder="Ketik nama liga (contoh: J1 League (Jepang))..."
                    className={`flex-1 ${APP_INPUT_CLS}`}
                  />
                  <AppButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!singleLeagueInput.trim()}
                    className="shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </AppButton>
                </form>

                <div className="flex items-center gap-2 flex-wrap">
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPasteLeaguesOpen(!isPasteLeaguesOpen)}
                  >
                    <FileText className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                    <span>{isPasteLeaguesOpen ? 'Tutup Tempel' : 'Tempel daftar (banyak liga)'}</span>
                  </AppButton>

                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetLeaguesToDefault}
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                    <span>Reset ke Bawaan (30 Liga)</span>
                  </AppButton>

                  {tempLeagues.length > 0 && (
                    <AppButton
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={handleClearAllLeagues}
                      className="ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Semua</span>
                    </AppButton>
                  )}
                </div>
              </div>

              {/* Panel Tempel Daftar Liga */}
              {isPasteLeaguesOpen && (
                <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-semibold text-[var(--app-text)]">
                    Tempel Daftar Liga (Satu liga per baris):
                  </label>
                  <textarea
                    rows={5}
                    value={pasteLeaguesText}
                    onChange={(e) => setPasteLeaguesText(e.target.value)}
                    placeholder={`Premier League (Inggris)\nLALIGA EA SPORTS (Spanyol)\nBundesliga (Jerman)\nSerie A (Italia)...`}
                    className={`${APP_TEXTAREA_CLS} font-mono resize-none`}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPasteLeaguesText('');
                        setIsPasteLeaguesOpen(false);
                      }}
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!pasteLeaguesText.trim()}
                      onClick={handleApplyPasteLeagues}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Tambahkan ke Daftar</span>
                    </AppButton>
                  </div>
                </div>
              )}

              {/* Container Chips Liga */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--app-text-muted)] flex-wrap">
                  <span>Daftar Chip Liga ({tempLeagues.length} liga):</span>
                  <span className="text-[11px]">Klik tanda silang (x) untuk menghapus</span>
                </div>

                {tempLeagues.length === 0 ? (
                  <AppAlert tone="danger" icon={<AlertTriangle className="w-5 h-5 shrink-0" />}>
                    <div className="space-y-2">
                      <p className="font-semibold text-xs">Tidak ada liga yang dipilih.</p>
                      <p className="text-[11px] opacity-90">
                        AI mungkin akan menyarankan klub yang tidak ada di game jika tidak ada batasan.
                      </p>
                      <AppButton
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleResetLeaguesToDefault}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Kembalikan 30 Liga Bawaan</span>
                      </AppButton>
                    </div>
                  </AppAlert>
                ) : (
                  <div className="flex flex-wrap gap-2 p-3 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl max-h-80 overflow-y-auto">
                    {tempLeagues.map((league) => (
                      <span
                        key={league}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border border-[var(--app-border)] transition-colors"
                      >
                        <span>{league}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveLeague(league)}
                          className="text-[var(--app-text-muted)] hover:text-red-500 transition-colors cursor-pointer p-1 -mr-1 min-w-[28px] min-h-[28px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded"
                          title={`Hapus ${league}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB B: DAFTAR KLUB SPESIFIK (OPSIONAL) */}
          {activeGameClubsTab === 'CLUBS' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text-secondary)] space-y-1">
                <p className="font-semibold text-[var(--app-text)]">Aturan Batasan Klub Spesifik:</p>
                <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                  <strong>Opsional.</strong> Jika daftar ini diisi, AI <strong>wajib hanya memilih</strong> lawan dari daftar klub ini. Jika dibiarkan kosong, AI akan bebas menyarankan klub asalkan berasal dari liga-liga di Tab Liga.
                </p>
              </div>

              {/* Tombol Aksi Impor Klub */}
              <div className="flex items-center gap-2 flex-wrap">
                <AppButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPasteClubsOpen(!isPasteClubsOpen)}
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                  <span>{isPasteClubsOpen ? 'Tutup Tempel' : 'Tempel Teks (1 per baris)'}</span>
                </AppButton>

                <label
                  htmlFor="game-clubs-csv-upload"
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border border-[var(--app-border)] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Impor CSV / TXT</span>
                  <input
                    id="game-clubs-csv-upload"
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleFileUploadClubs}
                    className="hidden"
                  />
                </label>

                {tempClubs.length > 0 && (
                  <AppButton
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleClearAllClubs}
                    className="ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kosongkan Semua Klub</span>
                  </AppButton>
                )}
              </div>

              {/* Panel Tempel Daftar Klub */}
              {isPasteClubsOpen && (
                <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-semibold text-[var(--app-text)]">
                    Tempel Daftar Klub (Satu nama per baris atau format CSV: <code>klub, liga, negara</code>):
                  </label>
                  <textarea
                    rows={6}
                    value={pasteClubsText}
                    onChange={(e) => setPasteClubsText(e.target.value)}
                    placeholder={`Arsenal\nReal Madrid\nBayern Munich\nAtau format CSV:\nklub,liga,negara\nArsenal,Premier League,Inggris\nAC Milan,Serie A,Italia`}
                    className={`${APP_TEXTAREA_CLS} font-mono resize-none`}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPasteClubsText('');
                        setIsPasteClubsOpen(false);
                      }}
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!pasteClubsText.trim()}
                      onClick={handleApplyPasteClubs}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Impor ke Daftar Klub</span>
                    </AppButton>
                  </div>
                </div>
              )}

              {/* Pencarian dan Tampilan Daftar Klub */}
              {tempClubs.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={clubSearchFilter}
                        onChange={(e) => setClubSearchFilter(e.target.value)}
                        placeholder="Cari klub, liga, atau negara..."
                        className={`${APP_INPUT_CLS} pl-8`}
                      />
                    </div>
                    <span className="text-[11px] text-[var(--app-text-muted)] font-mono shrink-0">
                      Total: {tempClubs.length} klub
                    </span>
                  </div>

                  <div className="border border-[var(--app-border)] rounded-xl bg-[var(--app-surface-2)] max-h-72 overflow-y-auto divide-y divide-[var(--app-border)]">
                    {tempClubs
                      .filter((c) => {
                        if (!clubSearchFilter.trim()) return true;
                        const q = clubSearchFilter.toLowerCase();
                        return (
                          c.club.toLowerCase().includes(q) ||
                          (c.league && c.league.toLowerCase().includes(q)) ||
                          (c.country && c.country.toLowerCase().includes(q))
                        );
                      })
                      .map((clubItem, cIdx) => (
                        <div
                          key={cIdx}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-[var(--app-surface-hover)] transition-colors text-xs"
                        >
                          <div className="min-w-0 flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[var(--app-text)] truncate">
                              {clubItem.club}
                            </span>
                            {clubItem.league && (
                              <span className="px-2 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[10px] text-[var(--app-text-secondary)]">
                                {clubItem.league}
                              </span>
                            )}
                            {clubItem.country && (
                              <span className="px-2 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[10px] text-[var(--app-text-muted)]">
                                {clubItem.country}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveClub(clubItem.club)}
                            className="text-[var(--app-text-muted)] hover:text-red-500 p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center transition-colors cursor-pointer shrink-0 rounded-lg"
                            title={`Hapus ${clubItem.club}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                <AppEmptyState
                  icon={<Database className="w-6 h-6" />}
                  title="Daftar klub spesifik masih kosong."
                  description="Ini bersifat opsional. Jika kosong, AI akan bebas memilih klub apa pun asalkan berasal dari liga-liga di Tab Liga yang Aktif."
                />
              )}
            </div>
          )}
        </div>
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* 13. Modal Pengaturan: Katalog Jenis Hadiah Toko Token          */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={isCatalogModalOpen}
        onClose={() => setIsCatalogModalOpen(false)}
        title="Katalog Jenis Hadiah Toko Token"
        subtitle="Daftar jenis hadiah resmi yang menjadi acuan AI dalam menyusun saran hadiah World Tour (disimpan per save)."
        icon={<BookOpen className="w-5 h-5 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-3xl"
        footer={
          <div className="flex items-center justify-between gap-2 flex-wrap w-full">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsCatalogModalOpen(false)}
            >
              Batal
            </AppButton>

            <AppButton
              type="button"
              variant="primary"
              size="sm"
              disabled={savingCatalog}
              onClick={handleSaveCatalog}
            >
              {savingCatalog ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingCatalog ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </AppButton>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Actions Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setIsAddingCatalogItem(!isAddingCatalogItem)}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAddingCatalogItem ? 'Tutup Form' : 'Tambah Jenis Hadiah'}</span>
              </AppButton>

              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetCatalogToDefault}
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>Reset ke 10 Jenis Bawaan</span>
              </AppButton>
            </div>

            <span className="text-[11px] text-[var(--app-text-muted)] font-mono">
              Total: {tempCatalog.length} jenis aktif
            </span>
          </div>

          {/* Form Tambah Jenis Baru */}
          {isAddingCatalogItem && (
            <form
              onSubmit={handleAddNewCatalogItem}
              className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--club-primary-border)] space-y-3"
            >
              <div className="flex items-center justify-between pb-1.5 border-b border-[var(--app-border)] gap-2 flex-wrap">
                <span className="text-xs font-bold text-[var(--app-text)] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                  <span>Tambah Jenis Hadiah Baru</span>
                </span>
                <span className="text-[10px] text-[var(--app-text-muted)]">
                  AI wajib memilih dari katalog ini
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--app-text-secondary)] block mb-1">
                    Nama Jenis Hadiah: *
                  </label>
                  <input
                    type="text"
                    value={newCatalogForm.name}
                    onChange={(e) =>
                      setNewCatalogForm({ ...newCatalogForm, name: e.target.value })
                    }
                    placeholder="Contoh: Slot Pelatih Spesialis"
                    className={APP_INPUT_CLS}
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--app-text-secondary)] block mb-1">
                    Catatan Satuan Nilai: *
                  </label>
                  <input
                    type="text"
                    value={newCatalogForm.unitNote}
                    onChange={(e) =>
                      setNewCatalogForm({ ...newCatalogForm, unitNote: e.target.value })
                    }
                    placeholder="Contoh: tambah 1 staf pelatih"
                    className={APP_INPUT_CLS}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--app-text-secondary)] block mb-1">
                  Deskripsi Efek di Game: *
                </label>
                <textarea
                  rows={2}
                  value={newCatalogForm.description}
                  onChange={(e) =>
                    setNewCatalogForm({ ...newCatalogForm, description: e.target.value })
                  }
                  placeholder="Contoh: Menambah staf pelatih teknik untuk mengasah atribut dribble & ketajaman pemain..."
                  className={`${APP_TEXTAREA_CLS} resize-none`}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setNewCatalogForm({ name: '', description: '', unitNote: '' });
                    setIsAddingCatalogItem(false);
                  }}
                >
                  Batal
                </AppButton>
                <AppButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!newCatalogForm.name.trim()}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan ke Katalog</span>
                </AppButton>
              </div>
            </form>
          )}

          {/* Daftar Item Katalog */}
          <div className="space-y-2.5">
            {tempCatalog.length === 0 ? (
              <AppAlert tone="danger" icon={<AlertTriangle className="w-5 h-5 shrink-0" />}>
                <div className="space-y-2">
                  <p className="font-semibold text-xs">Katalog jenis hadiah kosong.</p>
                  <p className="text-[11px] opacity-90">
                    AI tidak akan memiliki acuan jenis hadiah resmi jika katalog kosong.
                  </p>
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleResetCatalogToDefault}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Pulihkan 10 Jenis Bawaan</span>
                  </AppButton>
                </div>
              </AppAlert>
            ) : (
              tempCatalog.map((item) => (
                <div
                  key={item.id}
                  className="bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl p-3.5 transition-all hover:border-[var(--club-primary-border)]"
                >
                  {editingCatalogId === item.id ? (
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between pb-1.5 border-b border-[var(--app-border)] gap-2">
                        <span className="font-bold text-[var(--app-text)]">Edit Jenis Hadiah</span>
                        <span className="text-[10px] text-[var(--app-text-muted)] font-mono truncate">
                          {item.id}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                            Nama Jenis:
                          </label>
                          <input
                            type="text"
                            value={editCatalogForm.name}
                            onChange={(e) =>
                              setEditCatalogForm({ ...editCatalogForm, name: e.target.value })
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                            Catatan Satuan Nilai:
                          </label>
                          <input
                            type="text"
                            value={editCatalogForm.unitNote}
                            onChange={(e) =>
                              setEditCatalogForm({ ...editCatalogForm, unitNote: e.target.value })
                            }
                            className={APP_INPUT_CLS}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                          Deskripsi Efek di Game:
                        </label>
                        <textarea
                          rows={2}
                          value={editCatalogForm.description}
                          onChange={(e) =>
                            setEditCatalogForm({
                              ...editCatalogForm,
                              description: e.target.value,
                            })
                          }
                          className={`${APP_TEXTAREA_CLS} resize-none`}
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <AppButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingCatalogId(null)}
                        >
                          Batal
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={!editCatalogForm.name.trim()}
                          onClick={handleSaveEditCatalogItem}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Selesai Edit</span>
                        </AppButton>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-[var(--app-text)] truncate">
                            {item.name}
                          </h4>
                          <span className="px-2 py-0.5 rounded-md bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[10px] font-semibold text-[var(--club-accent-text)]">
                            Satuan: {item.unitNote}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleStartEditCatalogItem(item)}
                          className="p-2 sm:p-1.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--club-accent-text)] transition-colors cursor-pointer rounded-lg hover:bg-[var(--app-surface-hover)]"
                          title="Edit jenis ini"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCatalogItem(item.id)}
                          className="p-2 sm:p-1.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-[var(--app-text-muted)] hover:text-red-500 transition-colors cursor-pointer rounded-lg hover:bg-[var(--app-surface-hover)]"
                          title="Hapus jenis ini"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
};


