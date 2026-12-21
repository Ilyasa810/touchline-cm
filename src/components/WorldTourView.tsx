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
import { useT } from '../context/LanguageContext';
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
  const t = useT();
  const [data, setData] = useState<WorldTourData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const leaderboardColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'rank', label: '#', defaultVisible: true },
      { id: 'player', label: t('worldTour.columns.playerName'), locked: true },
      { id: 'position', label: t('worldTour.columns.position'), defaultVisible: true },
      { id: 'minutes', label: t('worldTour.columns.minutes'), defaultVisible: true },
      { id: 'goals', label: t('worldTour.columns.goals'), defaultVisible: true },
      { id: 'assists', label: t('worldTour.columns.assists'), defaultVisible: true },
      { id: 'cleanSheets', label: t('worldTour.columns.cleanSheets'), defaultVisible: true },
      { id: 'motm', label: t('worldTour.columns.motm'), defaultVisible: true },
      { id: 'totalPoints', label: t('worldTour.columns.totalPoints'), defaultVisible: true },
      { id: 'potentialBoost', label: t('worldTour.columns.potentialBoost'), locked: true },
    ],
    [t]
  );

  const redemptionColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'itemName', label: t('worldTour.columns.itemName'), locked: true },
      { id: 'pointCost', label: t('worldTour.columns.pointCost'), defaultVisible: true },
      { id: 'redeemedAt', label: t('worldTour.columns.redeemedAt'), defaultVisible: true },
      { id: 'actions', label: t('worldTour.columns.actions'), locked: true },
    ],
    [t]
  );

  const leaderboardCols = useColumnVisibility('wt_leaderboard', leaderboardColumns);
  const redemptionCols = useColumnVisibility('wt_redemptions', redemptionColumns);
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

  const getMatchResultLabel = (result: MatchResult): string => t(`worldTour.results.${result}`);

  const getTeamTypeLabel = (teamType?: string | null): string => {
    if (teamType === 'Promosi ke kasta tertinggi') return t('worldTour.teamTypes.promoted');
    if (teamType === 'Kasta terendah') return t('worldTour.teamTypes.lowest');
    return teamType || '';
  };

  const getPositionGroupText = (position: PlayerPosition): string => {
    const label = getPositionGroupLabel(position);
    if (label === 'Penyerang') return t('worldTour.positionGroups.forward');
    if (label === 'Gelandang') return t('worldTour.positionGroups.midfielder');
    return t('worldTour.positionGroups.defenderGk');
  };

  const getRewardCategoryLabel = (category?: string | null): string => {
    const c = (category || '').trim().toLowerCase();
    if (c === 'permanenkan pemain pinjaman') return t('worldTour.rewards.categoryLoanPermanent');
    if (c === 'pemain tambahan masuk tim') return t('worldTour.rewards.categoryAdditionalPlayer');
    return category || '';
  };

  const getRewardNameLabel = (name: string): string => {
    const trimmed = name.trim();
    if (trimmed === 'Pemain pinjaman pilihanmu') return t('worldTour.rewards.defaultLoanPlayer');
    if (trimmed === 'Pemain tambahan pilihanmu') return t('worldTour.rewards.defaultAdditionalPlayer');
    if (trimmed === 'Hadiah Toko') return t('worldTour.rewards.defaultStoreReward');
    return name;
  };

  const getStoreItemNameLabel = (name: string): string => {
    const mapped = getRewardNameLabel(name);
    if (mapped !== name) return mapped;
    const loanPrefix = 'Permanenkan Pinjaman: ';
    if (name.startsWith(loanPrefix)) {
      return `${t('worldTour.rewards.loanPrefix')}: ${name.slice(loanPrefix.length)}`;
    }
    const additionalPrefix = 'Pemain Tambahan: ';
    if (name.startsWith(additionalPrefix)) {
      return `${t('worldTour.rewards.additionalPrefix')}: ${name.slice(additionalPrefix.length)}`;
    }
    return name;
  };

  const getWarningLabel = (warning?: string | null): string => {
    if (!warning) return '';
    if (warning === 'Mungkin tidak ada di game') return t('worldTour.aiOpponents.mayNotExist');
    return warning;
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
        notifySuccess(t('worldTour.messages.dayMerged', { day: editingDay.title, target: targetDay.title }));
      } catch (err) {
        setError(formatFirestoreError(err));
      }
    } else {
      setIsDayModalOpen(false);
      notifySuccess(t('worldTour.messages.usingExistingDay', { day: targetDay.title }));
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
      notifySuccess(t('worldTour.messages.settingsSaved'));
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
    setDayTitleInput(t('worldTour.messages.dayTitleTemplate', { number: nextNumber }));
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
      notifySuccess(editingDay ? t('worldTour.messages.dayRenamed') : t('worldTour.messages.dayAdded'));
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
      notifySuccess(editingOpponent ? t('worldTour.messages.opponentUpdated') : t('worldTour.messages.opponentAdded'));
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

      const seasonLabel = initialSeason ? initialSeason.seasonYear : t('worldTour.messages.initialSeason');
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
      setError(t('worldTour.errors.opponentNameRequired'));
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
      notifySuccess(editingMatch ? t('worldTour.messages.matchUpdated') : t('worldTour.messages.matchAdded'));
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
      notifySuccess(t('worldTour.messages.itemDeleted'));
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
      notifySuccess(editingStoreItem ? t('worldTour.messages.storeItemUpdated') : t('worldTour.messages.storeItemAdded'));
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Penukaran Token (Redeem Item)
  // -------------------------------------------------------------
  const handleOpenRedeemConfirm = (item: WorldTourStoreItem) => {
    if (!data?.isCompleted) {
      setError(t('worldTour.errors.storeOnlyAfterEnd'));
      return;
    }
    const isAlreadyRedeemed = !item.isRepeatable && redeemedItemIds.has(item.id);
    if (isAlreadyRedeemed) {
      setError(t('worldTour.errors.itemNotRepeatableAlreadyRedeemed'));
      return;
    }
    if (tokenBalance < item.pointCost) {
      setError(t('worldTour.errors.insufficientTokenDetail', { cost: item.pointCost, balance: tokenBalance }));
      return;
    }
    setItemToRedeem(item);
    setIsRedeemConfirmModalOpen(true);
  };

  const handleConfirmRedeem = async () => {
    if (!data || !itemToRedeem) return;
    if (!data.isCompleted) {
      setError(t('worldTour.errors.tourNotEnded'));
      return;
    }
    if (tokenBalance < itemToRedeem.pointCost) {
      setError(t('worldTour.errors.insufficientTokenShort'));
      return;
    }
    const isAlreadyRedeemed = !itemToRedeem.isRepeatable && redeemedItemIds.has(itemToRedeem.id);
    if (isAlreadyRedeemed) {
      setError(t('worldTour.errors.itemAlreadyRedeemed'));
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
      notifySuccess(t('worldTour.messages.redeemSuccess', { item: getStoreItemNameLabel(itemToRedeem.name), cost: itemToRedeem.pointCost }));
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
        t('worldTour.messages.redemptionCancelled', {
          item: getStoreItemNameLabel(redemptionToCancel.itemName),
          points: redemptionToCancel.pointCost,
        })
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
      notifySuccess(t('worldTour.messages.tourEnded'));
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
      notifySuccess(t('worldTour.messages.tourReopened'));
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
    notifySuccess(t('worldTour.messages.leaguesAdded', { count: newItems.length }));
  };

  const handleResetLeaguesToDefault = () => {
    setTempLeagues([...DEFAULT_AVAILABLE_LEAGUES]);
    notifySuccess(t('worldTour.messages.leaguesReset'));
  };

  const handleClearAllLeagues = () => {
    setTempLeagues([]);
    notifySuccess(t('worldTour.messages.leaguesCleared'));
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
    notifySuccess(t('worldTour.messages.clubsImported', { count: parsed.length }));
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
        notifySuccess(t('worldTour.messages.csvImported', { file: file.name, count: parsed.length }));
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
    notifySuccess(t('worldTour.messages.clubsCleared'));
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
      notifySuccess(t('worldTour.messages.gameConfigSaved'));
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
      notifySuccess(t('worldTour.messages.defaultLeaguesFilled'));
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
          setAiOpponentRetryStatus(t('worldTour.ai.retryStatus', { attempt }));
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
            reject(new Error(t('worldTour.errors.aiTimeout')));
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
            dayTitle: d.dayTitle || t('worldTour.messages.dayTitleTemplate', { number: dIdx + 1 }),
            opponents: (d.opponents || []).map((op: any, oIdx: number) => {
              const isValid = op.isValid !== false;
              return {
                id: `ai_opp_${dIdx}_${oIdx}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                opponentClub: op.opponentClub || t('worldTour.ai.defaultOpponentClub'),
                league: op.league || '',
                country: op.country || '',
                reason: op.reason || '',
                teamType: op.teamType || null,
                isValid,
                warning: op.warning || (!isValid ? t('worldTour.aiOpponents.mayNotExist') : null),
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
      setAiOpponentError(t('worldTour.errors.aiBusy'));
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
        title: t('worldTour.messages.dayTitleTemplate', { number: nextDayNumber }),
        opponents,
      });

      addedDaysCount += 1;
      addedOpponentsCount += opponents.length;
    });

    if (newDaysToAppend.length === 0) {
      setError(t('worldTour.errors.noOpponentsSelected'));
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
      notifySuccess(t('worldTour.messages.opponentsApplied', { days: addedDaysCount, opponents: addedOpponentsCount }));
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
          setAiRewardRetryStatus(t('worldTour.ai.retryStatus', { attempt }));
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
            reject(new Error(t('worldTour.errors.aiTimeout')));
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
      setAiRewardError(t('worldTour.errors.aiBusy'));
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
      notifySuccess(t('worldTour.messages.itemAddedToStore', { name: getStoreItemNameLabel(name) }));
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  const handleAddSelectedSuggestedRewardsToStore = async () => {
    if (!data || !aiRewardSuggestedItems) return;
    const itemsToAdd = aiRewardSuggestedItems.filter((it) => it.selected && !it.added && it.name.trim());
    if (itemsToAdd.length === 0) {
      setError(t('worldTour.errors.noRewardsSelected'));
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
      notifySuccess(t('worldTour.messages.rewardsAddedSelected', { count: newStoreItems.length }));
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  const handleAddAllSuggestedRewardsToStore = async () => {
    if (!data || !aiRewardSuggestedItems) return;
    const itemsToAdd = aiRewardSuggestedItems.filter((it) => !it.added && it.name.trim());
    if (itemsToAdd.length === 0) {
      notifySuccess(t('worldTour.messages.allRewardsAdded'));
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
      notifySuccess(t('worldTour.messages.rewardsAddedAll', { count: newStoreItems.length }));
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
    notifySuccess(t('worldTour.messages.catalogReset'));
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
      notifySuccess(t('worldTour.messages.catalogSaved'));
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
    text += `${t('worldTour.export.title', { club: currentSave.club.toUpperCase() })}\n`;
    text += `${t('worldTour.export.save', { name: currentSave.name, league: currentSave.league })}\n`;
    text += `${t('worldTour.export.status', {
      status: data.isCompleted ? t('worldTour.status.completed') : t('worldTour.status.ongoing'),
    })}\n`;
    text += `========================================\n\n`;

    text += `${t('worldTour.export.recordHeader')}\n`;
    text += `${t('worldTour.export.totalMatches', { count: summary.totalMatches })}\n`;
    text += `${t('worldTour.export.record', {
      wins: summary.wins,
      draws: summary.draws,
      losses: summary.losses,
      win: t('worldTour.results.MENANG'),
      draw: t('worldTour.results.SERI'),
      loss: t('worldTour.results.KALAH'),
    })}\n`;
    text += `${t('worldTour.export.totalTeamPoints', { points: summary.totalTeamPoints })}\n`;
    text += `${t('worldTour.export.pointsSpent', { points: totalPointsSpent })}\n`;
    text += `${t('worldTour.export.tokenBalance', { points: tokenBalance })}\n\n`;

    text += `${t('worldTour.export.resultsHeader')}\n`;
    if (data.matches.length === 0) {
      text += `${t('worldTour.export.noMatches')}\n\n`;
    } else {
      data.matches.forEach((m, i) => {
        const day = data.days.find((d) => d.id === m.dayId);
        const dayTitle = day ? day.title : t('worldTour.messages.dayFallback');
        const typeLabel = m.opponentType ? ` [${getTeamTypeLabel(m.opponentType)}]` : '';
        const scoreLabel = m.score ? t('worldTour.export.score', { score: m.score }) : '';
        text += `${t('worldTour.export.matchLine', {
          index: i + 1,
          day: dayTitle,
          opponent: m.opponentClub,
          type: typeLabel,
          result: getMatchResultLabel(m.result),
          score: scoreLabel,
          points: m.teamPointsEarned,
        })}\n`;
      });
      text += `\n`;
    }

    text += `${t('worldTour.export.leaderboardHeader')}\n`;
    text += `${t('worldTour.export.conversionRule', { points: data.settings.pointsPerPotential })}\n`;
    if (summary.playerLeaderboard.length === 0) {
      text += `${t('worldTour.export.noPlayers')}\n`;
    } else {
      summary.playerLeaderboard.forEach((p, i) => {
        text += `${t('worldTour.export.playerLine', {
          index: i + 1,
          name: p.playerName,
          position: p.position,
          minutes: p.totalMinutes,
          goals: p.totalGoals,
          assists: p.totalAssists,
          cleanSheets: p.totalCleanSheets,
          motm: p.totalMotm,
          points: p.totalPoints,
          boost: p.potentialBoost,
        })}\n`;
      });
    }

    text += `\n========================================\n`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    notifySuccess(t('worldTour.messages.copySuccess'));
    setTimeout(() => setCopied(false), 2500);
  };

  if (loading) {
    return <WorkspaceSkeleton label={t('worldTour.header.loadingData', { club: currentSave.club })} />;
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
          title={t('worldTour.header.errorTitle')}
          icon={<AlertTriangle className="w-4 h-4 text-rose-500" />}
        >
          <span className="font-mono text-xs break-words">{error}</span>
        </AppAlert>
      )}

      {/* Hero Band & Pengaturan World Tour */}
      <PageHeroBand
        moduleGroup="world-tour"
        icon={<Globe className="w-6 h-6" />}
        eyebrow={t('worldTour.header.eyebrow', { save: currentSave.name, club: currentSave.club })}
        title={t('worldTour.header.title')}
        subtitle={t('worldTour.header.subtitle')}
        actions={
          <>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenGameClubsModal}
              title={t('worldTour.header.gameClubsTitle')}
            >
              <Database className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>{t('worldTour.header.gameClubs')}</span>
              <span className="text-[11px] px-1.5 py-0.5 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-md font-mono tabular-nums">
                {(data?.availableGameConfig?.clubs?.length || 0) > 0
                  ? t('worldTour.header.clubCount', { count: data?.availableGameConfig?.clubs?.length ?? 0 })
                  : t('worldTour.header.leagueCount', {
                      count:
                        data?.availableGameConfig?.leagues?.length ?? DEFAULT_AVAILABLE_LEAGUES.length,
                    })}
              </span>
            </AppButton>

            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSettings(!showSettings)}
            >
              <Settings className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>{t('worldTour.header.pointsSettings')}</span>
              {showSettings ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </AppButton>

            {data?.isCompleted ? (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsConfirmReopenTourOpen(true)}
                title={t('worldTour.header.reopenTitle')}
              >
                <Unlock className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('worldTour.header.reopen')}</span>
              </AppButton>
            ) : (
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsConfirmEndTourOpen(true)}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{t('worldTour.header.endTour')}</span>
              </AppButton>
            )}
          </>
        }
        stats={[
          {
            label: t('worldTour.header.recordLabel'),
            value: t('worldTour.header.recordShort', {
              wins: summary.wins,
              draws: summary.draws,
              losses: summary.losses,
            }),
            hint: t('worldTour.header.matchesRecorded', { count: summary.totalMatches }),
            tone: 'success',
          },
          {
            label: t('worldTour.header.tokenBalance'),
            value: t('worldTour.header.tokenValue', { count: tokenBalance }),
            numericValue: tokenBalance,
            formatValue: (n) => t('worldTour.header.tokenValue', { count: n }),
            hint: t('worldTour.header.tokenHint', {
              total: summary.totalTeamPoints,
              spent: totalPointsSpent,
            }),
            tone: 'warning',
          },
          {
            label: t('worldTour.header.statusLabel'),
            value: data?.isCompleted ? t('worldTour.status.completed') : t('worldTour.status.ongoing'),
            hint: t('worldTour.header.potentialHint', { points: data?.settings.pointsPerPotential || 1 }),
            tone: data?.isCompleted ? 'accent' : 'default',
          },
        ]}
        belowStats={
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--app-border)]">
              <div className="text-xs text-[var(--app-text-secondary)]">
                <span className="font-semibold text-[var(--app-text)]">{t('worldTour.header.exportReport')}</span>{' '}
                {t('worldTour.header.exportHint')}
              </div>
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                onClick={handleCopyAsText}
                className="w-full sm:w-auto shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t('worldTour.header.copied') : t('worldTour.header.copyAsText')}</span>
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
                      {t('worldTour.settings.heading')}
                    </h3>
                  </div>
                  <span className="text-[11px] text-[var(--app-text-muted)]">{t('worldTour.settings.allValuesAdjustable')}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Kolom 1: Poin Tim */}
                  <div className="space-y-3 bg-[var(--app-surface)] p-3.5 rounded-xl border border-[var(--app-border)]">
                    <h4 className="text-xs font-bold text-[var(--club-accent-text)] flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      <span>{t('worldTour.settings.teamPoints')}</span>
                    </h4>
                    <div className="space-y-2.5">
                      <div>
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">{t('worldTour.settings.winPoints')}</label>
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
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">{t('worldTour.settings.drawPoints')}</label>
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
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">{t('worldTour.settings.lossPoints')}</label>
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
                      <span>{t('worldTour.settings.playerPerformancePoints')}</span>
                    </h4>
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">{t('worldTour.settings.min60')}</label>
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
                          <label className="text-[11px] text-[var(--app-text-secondary)] block mb-1">{t('worldTour.settings.min30')}</label>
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
                          {t('worldTour.settings.goalsForward')}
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
                          {t('worldTour.settings.assistsMidfield')}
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
                            {t('worldTour.settings.cleanSheetDefGk')}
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
                            {t('worldTour.settings.manOfTheMatch')}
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
                        <span>{t('worldTour.settings.convertToPotential')}</span>
                      </h4>
                      <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                        {t('worldTour.settings.conversionPrefix')}{' '}
                        <strong className="text-[var(--app-text)]">
                          {settingsForm.pointsPerPotential || 1} {t('worldTour.settings.conversionPointsWord')}
                        </strong>{' '}
                        {t('worldTour.settings.conversionMiddle')}{' '}
                        <strong className="text-[var(--app-text)]">
                          +1 {t('worldTour.settings.conversionPotentialWord')}
                        </strong>{' '}
                        {t('worldTour.settings.conversionSuffix')}
                      </p>
                      <div>
                        <label className="text-xs text-[var(--app-text-secondary)] block mb-1">
                          {t('worldTour.settings.pointsPerPotential')}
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
                        <span>{savingSettings ? t('common.saving') : t('worldTour.settings.saveSettings')}</span>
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
              <span>{t('worldTour.schedule.title')}</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              {t('worldTour.schedule.description')}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {data && data.days.length > 0 && (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleAllDays}
                title={areAllDaysCollapsed ? t('worldTour.schedule.expandAllTitle') : t('worldTour.schedule.collapseAllTitle')}
              >
                {areAllDaysCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                )}
                <span>{areAllDaysCollapsed ? t('worldTour.schedule.expandAll') : t('worldTour.schedule.collapseAll')}</span>
              </AppButton>
            )}

            {!data?.isCompleted && (
              <>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleOpenAiOpponentsModal}
                  title={t('worldTour.schedule.aiOpponentsTooltip')}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t('worldTour.schedule.aiOpponentsButton')}</span>
                </AppButton>

                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleOpenAddDay}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('worldTour.schedule.addDay')}</span>
                </AppButton>

                {data && data.days.length > 0 && (
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenRecordMatch()}
                  >
                    <Trophy className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                    <span>{t('worldTour.schedule.recordMatch')}</span>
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
            title={t('worldTour.schedule.emptyTitle')}
            description={t('worldTour.schedule.emptyDescription')}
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
                    <span>{t('worldTour.schedule.aiOpponentsButtonAlt')}</span>
                  </AppButton>
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleOpenAddDay}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('worldTour.schedule.addDayManual')}</span>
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
                        <span className="font-medium">{t('worldTour.schedule.matchCount', { count: dayMatches.length })}</span>
                        <span className="text-[var(--app-text-muted)]">•</span>
                        <span className="font-mono">
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{dayWins}M</span> -{' '}
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">{dayDraws}S</span> -{' '}
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">{dayLosses}K</span>
                        </span>
                        <span className="text-[var(--app-text-muted)]">•</span>
                        <span className="font-mono text-[var(--club-accent-text)] font-bold">{t('worldTour.schedule.pointsEarned', { points: dayTeamPoints })}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!data.isCompleted && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenAddOpponent(day.id)}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--club-accent-text)] bg-[var(--club-primary-soft)] hover:bg-[var(--club-primary)]/20 rounded-xl transition-colors cursor-pointer border border-[var(--club-primary-border)]"
                            title={t('worldTour.schedule.addOpponent')}
                            aria-label={t('worldTour.schedule.addOpponent')}
                          >
                            <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditDay(day)}
                            className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] rounded-xl transition-colors cursor-pointer"
                            title={t('worldTour.schedule.editDayName')}
                            aria-label={t('worldTour.schedule.editDayName')}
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
                                title: t('worldTour.schedule.deleteDayTitle', { day: day.title }),
                              })
                            }
                            className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                            title={t('worldTour.schedule.deleteDay')}
                            aria-label={t('worldTour.schedule.deleteDay')}
                          >
                            <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleDayCollapse(day.id)}
                        className="min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] rounded-xl transition-colors cursor-pointer"
                        title={isCollapsed ? t('worldTour.schedule.openDay') : t('worldTour.schedule.collapseDay')}
                        aria-label={isCollapsed ? t('worldTour.schedule.openDay') : t('worldTour.schedule.collapseDay')}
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
                          {t('worldTour.schedule.noOpponents')}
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
                                          title={t('worldTour.schedule.editOpponent')}
                                          aria-label={t('worldTour.schedule.editOpponent')}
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
                                              title: t('worldTour.schedule.deleteOpponentTitle', { opponent: opp.opponentClub }),
                                            })
                                          }
                                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                                          title={t('worldTour.schedule.deleteOpponent')}
                                          aria-label={t('worldTour.schedule.deleteOpponent')}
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
                                        {getTeamTypeLabel(opp.teamType)}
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
                                        {getMatchResultLabel(recordedMatch.result)}
                                      </StatusBadge>
                                      {recordedMatch.score && (
                                        <span className="text-[11px] font-bold text-[var(--app-text-secondary)] font-mono truncate">
                                          {recordedMatch.score}
                                        </span>
                                      )}
                                      <span className="text-[11px] text-[var(--club-accent-text)] font-mono font-bold shrink-0">
                                        {t('worldTour.schedule.pointsShort', { points: recordedMatch.teamPointsEarned })}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-[var(--app-text-muted)] italic">{t('worldTour.schedule.notPlayed')}</span>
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
                                      title={recordedMatch ? t('worldTour.schedule.editResult') : t('worldTour.schedule.recordMatchAlt')}
                                      aria-label={recordedMatch ? t('worldTour.schedule.editResult') : t('worldTour.schedule.recordMatchAlt')}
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
              <span>{t('worldTour.matches.title', { count: data?.matches.length || 0 })}</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              {t('worldTour.matches.description')}
            </p>
          </div>
        </div>

        {!data || data.matches.length === 0 ? (
          <AppEmptyState
            icon={<Trophy className="w-6 h-6" />}
            title={t('worldTour.matches.emptyTitle')}
            description={t('worldTour.matches.emptyDescription')}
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
                        {day ? day.title : t('worldTour.messages.dayFallback')}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--app-text)] break-words">
                        {currentSave.club} vs {m.opponentClub}
                      </h4>
                      {m.opponentType && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--app-surface)] text-[var(--app-text-muted)] border border-[var(--app-border)]">
                          {getTeamTypeLabel(m.opponentType)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--app-text-secondary)]">
                      <span>{t('worldTour.matches.resultLabel')}</span>
                      <span
                        className={`font-bold ${
                          m.result === 'MENANG'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.result === 'SERI'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {getMatchResultLabel(m.result)} {m.score ? `(${m.score})` : ''}
                      </span>
                      <span>•</span>
                      <span className="text-[var(--club-accent-text)] font-mono font-semibold">
                        {t('worldTour.matches.teamPointsEarned', { points: m.teamPointsEarned })}
                      </span>
                      <span>•</span>
                      <span>{t('worldTour.matches.playersPlayed', { count: m.playerStats.filter((p) => (p.minutes || 0) > 0).length })}</span>
                    </div>
                    {m.notes && (
                      <p className="text-xs text-[var(--app-text-muted)] italic break-words">"{m.notes}"</p>
                    )}
                  </div>

                  {!data.isCompleted && (
                    <>
                      <div className="sm:hidden shrink-0">
                        <ResponsiveActionMenu
                          ariaLabel={t('worldTour.matches.actionMenu', { opponent: m.opponentClub })}
                          items={[
                            {
                              id: 'edit',
                              label: t('worldTour.matches.editMatch'),
                              icon: <Edit2 className="w-4 h-4" />,
                              onClick: () =>
                                handleOpenRecordMatch(m.dayId, m.opponentClub, m.opponentType, m),
                            },
                            {
                              id: 'delete',
                              label: t('worldTour.matches.deleteMatch'),
                              icon: <Trash2 className="w-4 h-4" />,
                              tone: 'danger',
                              onClick: () =>
                                setDeleteConfirm({
                                  isOpen: true,
                                  type: 'MATCH',
                                  id: m.id,
                                  title: t('worldTour.matches.deleteMatchTitle', { opponent: m.opponentClub }),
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
                          <span>{t('common.edit')}</span>
                        </AppButton>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              isOpen: true,
                              type: 'MATCH',
                              id: m.id,
                              title: t('worldTour.matches.deleteMatchTitle', { opponent: m.opponentClub }),
                            })
                          }
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title={t('worldTour.matches.deleteMatchTooltip')}
                          aria-label={t('worldTour.matches.deleteMatchTooltip')}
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
              <span>{t('worldTour.leaderboard.title')}</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              {t('worldTour.leaderboard.description', { points: data?.settings.pointsPerPotential || 1 })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <TableDensityControl density={density} onChange={setDensity} />
            <ColumnVisibilityControl
              columns={leaderboardColumns}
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
              <span>{copied ? t('worldTour.header.copiedShort') : t('worldTour.header.copyLeaderboard')}</span>
            </AppButton>
          </div>
        </div>

        {summary.playerLeaderboard.length === 0 ? (
          <AppEmptyState
            icon={<Award className="w-6 h-6" />}
            title={t('worldTour.leaderboard.emptyTitle')}
            description={t('worldTour.leaderboard.emptyDescription')}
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
                          <span>({getPositionGroupText(item.position)})</span>
                        </div>
                      </div>
                    </div>
                    <StatusBadge tone={item.potentialBoost > 0 ? 'success' : 'neutral'}>
                      {t('worldTour.leaderboard.potentialBadge', { count: item.potentialBoost })}
                    </StatusBadge>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[var(--app-border)] text-center">
                    <div className="rounded-lg bg-[var(--app-surface)] px-2 py-1.5 border border-[var(--app-border)]">
                      <span className="block text-[10px] text-[var(--app-text-muted)] uppercase">{t('worldTour.leaderboard.minutes')}</span>
                      <span className="font-mono text-xs font-bold text-[var(--app-text)] tabular-nums">
                        {item.totalMinutes}'
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--app-surface)] px-2 py-1.5 border border-[var(--app-border)]">
                      <span className="block text-[10px] text-[var(--app-text-muted)] uppercase">{t('worldTour.leaderboard.goalsAssists')}</span>
                      <span className="font-mono text-xs font-bold text-[var(--app-text)] tabular-nums">
                        {item.totalGoals}/{item.totalAssists}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--app-surface)] px-2 py-1.5 border border-[var(--app-border)]">
                      <span className="block text-[10px] text-[var(--app-text-muted)] uppercase">{t('worldTour.leaderboard.csMotm')}</span>
                      <span className="font-mono text-xs font-bold text-[var(--app-text)] tabular-nums">
                        {item.totalCleanSheets}/{item.totalMotm}
                      </span>
                    </div>
                    <div className="rounded-lg bg-[var(--club-primary-soft)] px-2 py-1.5 border border-[var(--club-primary-border)]">
                      <span className="block text-[10px] text-[var(--club-accent-text)] uppercase">{t('worldTour.leaderboard.points')}</span>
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
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>{t('worldTour.columns.playerName')}</th>
                      )}
                      {leaderboardCols.isVisible('position') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>{t('worldTour.columns.position')}</th>
                      )}
                      {leaderboardCols.isVisible('minutes') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.minutes')}</th>
                      )}
                      {leaderboardCols.isVisible('goals') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.goals')}</th>
                      )}
                      {leaderboardCols.isVisible('assists') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.assists')}</th>
                      )}
                      {leaderboardCols.isVisible('cleanSheets') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.cleanSheets')}</th>
                      )}
                      {leaderboardCols.isVisible('motm') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.motm')}</th>
                      )}
                      {leaderboardCols.isVisible('totalPoints') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-bold text-[var(--club-accent-text)]`}>
                          {t('worldTour.columns.totalPoints')}
                        </th>
                      )}
                      {leaderboardCols.isVisible('potentialBoost') && (
                        <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-bold text-[var(--app-text)]`}>
                          {t('worldTour.columns.potentialBoost')}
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
                              ({getPositionGroupText(item.position)})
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
                              {t('worldTour.leaderboard.potentialBadge', { count: item.potentialBoost })}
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
              <span>{t('worldTour.store.title')}</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)]">
              {t('worldTour.store.description')}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenCatalogModal}
              title={t('worldTour.store.catalogTooltip')}
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>{t('worldTour.store.catalogButton')}</span>
              <span className="text-[11px] px-1.5 py-0.5 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-md font-mono tabular-nums">
                {(data?.rewardCatalog || DEFAULT_REWARD_CATALOG).length}
              </span>
            </AppButton>

            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleOpenAiRewardsModal}
              title={t('worldTour.store.aiRewardsTooltip')}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('worldTour.store.aiRewardsButton')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleOpenAddStoreItem}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('worldTour.store.addStoreItem')}</span>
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
                  {t('worldTour.store.tokenBalanceLabel')}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-[var(--app-text)] font-mono tabular-nums">
                    <AnimatedNumber value={tokenBalance} />
                  </span>
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase">
                    {t('worldTour.store.tokenPerPoint')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono border-t md:border-t-0 md:border-l border-[var(--app-border)] pt-3 md:pt-0 md:pl-5">
              <div>
                <span className="text-[var(--app-text-muted)] block text-[10px] uppercase font-sans">{t('worldTour.store.totalTeamPoints')}</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                  {t('worldTour.store.pointsValue', { points: summary.totalTeamPoints })}
                </span>
              </div>
              <div className="text-[var(--app-text-muted)]">•</div>
              <div>
                <span className="text-[var(--app-text-muted)] block text-[10px] uppercase font-sans">{t('worldTour.store.pointsSpent')}</span>
                <span className="font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                  {t('worldTour.store.pointsSpentValue', { points: totalPointsSpent })}
                </span>
              </div>
              <div className="text-[var(--app-text-muted)]">•</div>
              <div>
                <span className="text-[var(--app-text-muted)] block text-[10px] uppercase font-sans">{t('worldTour.store.storeStatus')}</span>
                <span
                  className={`font-bold font-sans ${
                    data?.isCompleted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {data?.isCompleted ? t('worldTour.status.storeOpen') : t('worldTour.status.storeLocked')}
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
              label={t('worldTour.store.remainingTokenLabel')}
              rightLabel={t('worldTour.store.balanceProgress', { balance: tokenBalance, total: summary.totalTeamPoints })}
            />
          )}
        </div>

        {/* Keterangan jika World Tour belum diakhiri */}
        {!data?.isCompleted && (
          <AppAlert
            tone="warning"
            icon={<Lock className="w-4 h-4 text-amber-500" />}
          >
            <strong>{t('worldTour.store.inactiveStrong')}</strong> {t('worldTour.store.inactiveBody')}
            <em>{t('worldTour.store.endTourEm')}</em> {t('worldTour.store.inactiveEnd')}
          </AppAlert>
        )}

        {/* Daftar Katalog Item Toko */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[var(--app-text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('worldTour.store.itemsTitle', { count: (data?.storeItems || DEFAULT_WORLD_TOUR_STORE_ITEMS).length })}</span>
            </h3>
            <span className="text-[11px] text-[var(--app-text-muted)]">
              {t('worldTour.store.itemsHint')}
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
                            {getStoreItemNameLabel(item.name)}
                          </h4>
                          <StatusBadge tone={item.isRepeatable ? 'info' : 'neutral'}>
                            {item.isRepeatable ? t('worldTour.store.repeatable') : t('worldTour.store.singleRedeem')}
                          </StatusBadge>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditStoreItem(item)}
                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] transition-colors cursor-pointer"
                          title={t('worldTour.store.editStoreItem')}
                          aria-label={t('worldTour.store.editStoreItem')}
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
                              title: t('worldTour.store.deleteStoreItemTitle', { item: getStoreItemNameLabel(item.name) }),
                            })
                          }
                          className="min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title={t('worldTour.store.deleteStoreItem')}
                          aria-label={t('worldTour.store.deleteStoreItem')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg text-xs tabular-nums">
                        {t('worldTour.store.pointCostValue', { count: item.pointCost })}
                      </span>
                      {item.isRepeatable && timesRedeemed > 0 && (
                        <span className="text-[11px] text-[var(--app-text-muted)]">
                          {t('worldTour.store.redeemedTimes', { count: timesRedeemed })}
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
                        <span>{t('worldTour.store.redeemed')}</span>
                      </div>
                    ) : !data?.isCompleted ? (
                      <div className="space-y-1">
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          className="w-full"
                          title={t('worldTour.store.notEndedTooltip')}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>{t('worldTour.store.exchangeButton', { cost: item.pointCost })}</span>
                        </AppButton>
                        <p className="text-[11px] text-[var(--app-text-muted)] text-center">
                          {t('worldTour.store.activeAfterEnd')}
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
                          title={t('worldTour.store.insufficientTooltip')}
                        >
                          <span>{t('worldTour.store.exchangeButton', { cost: item.pointCost })}</span>
                        </AppButton>
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 text-center font-mono">
                          {t('worldTour.store.insufficientBalance', { balance: tokenBalance, cost: item.pointCost })}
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
                        <span>{t('worldTour.store.exchangeButton', { cost: item.pointCost })}</span>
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
                <span>{t('worldTour.store.historyTitle', { count: data?.redemptions?.length || 0 })}</span>
              </h3>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                {t('worldTour.store.historyDescription')}
              </span>
            </div>

            {data?.redemptions && data.redemptions.length > 0 && (
              <div className="flex items-center gap-2">
                <TableDensityControl density={density} onChange={setDensity} />
                <ColumnVisibilityControl
                  columns={redemptionColumns}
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
              title={t('worldTour.store.emptyHistoryTitle')}
              description={t('worldTour.store.emptyHistoryDescription')}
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
                        {getStoreItemNameLabel(redemption.itemName)}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                          {t('worldTour.store.pointsDeduction', { points: redemption.pointCost })}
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
                      ariaLabel={t('worldTour.store.redemptionActionMenu', { item: getStoreItemNameLabel(redemption.itemName) })}
                      items={[
                        {
                          id: 'cancel',
                          label: t('worldTour.store.cancelRedemption'),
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
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>{t('worldTour.columns.itemName')}</th>
                        )}
                        {redemptionCols.isVisible('pointCost') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.pointCost')}</th>
                        )}
                        {redemptionCols.isVisible('redeemedAt') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'}`}>{t('worldTour.columns.redeemedAt')}</th>
                        )}
                        {redemptionCols.isVisible('actions') && (
                          <th className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('worldTour.columns.actions')}</th>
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
                              {getStoreItemNameLabel(redemption.itemName)}
                            </td>
                          )}
                          {redemptionCols.isVisible('pointCost') && (
                            <td className={`${isCompact ? 'py-2 px-2.5' : 'py-2.5 px-3'} text-right font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums`}>
                              {t('worldTour.store.pointsDeduction', { points: redemption.pointCost })}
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
                                title={t('worldTour.store.cancelRedemptionTitle')}
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-rose-500" />
                                <span>{t('worldTour.store.cancelAction')}</span>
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
        title={editingDay ? t('worldTour.dayModal.editTitle') : t('worldTour.dayModal.addTitle')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="wt-day-form"
              variant="primary"
              size="sm"
              disabled={!!duplicateExistingDay}
            >
              {editingDay ? t('worldTour.dayModal.saveChanges') : t('worldTour.dayModal.addDay')}
            </AppButton>
          </div>
        }
      >
        <form id="wt-day-form" onSubmit={handleSaveDay} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.dayModal.nameLabel')}
            </label>
            <input
              type="text"
              required
              value={dayTitleInput}
              onChange={(e) => setDayTitleInput(e.target.value)}
              placeholder={t('worldTour.dayModal.namePlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          {duplicateExistingDay && (
            <AppAlert
              tone="warning"
              title={t('worldTour.dayModal.duplicateTitle', { day: duplicateExistingDay.title })}
              icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
              action={
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleMergeDays(duplicateExistingDay.id)}
                >
                  {t('worldTour.dayModal.mergeButton')}
                </AppButton>
              }
            >
              {t('worldTour.dayModal.duplicateBody')}
            </AppAlert>
          )}
        </form>
      </ResponsiveModal>

      {/* 2. Opponent Modal */}
      <ResponsiveModal
        isOpen={isOpponentModalOpen}
        onClose={() => setIsOpponentModalOpen(false)}
        title={editingOpponent ? t('worldTour.opponentModal.editTitle') : t('worldTour.opponentModal.addTitle')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="wt-opponent-form"
              variant="primary"
              size="sm"
            >
              {editingOpponent ? t('worldTour.opponentModal.saveOpponent') : t('worldTour.opponentModal.addOpponent')}
            </AppButton>
          </div>
        }
      >
        <form id="wt-opponent-form" onSubmit={handleSaveOpponent} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.opponentModal.nameLabel')}
            </label>
            <input
              type="text"
              required
              value={opponentNameInput}
              onChange={(e) => setOpponentNameInput(e.target.value)}
              placeholder={t('worldTour.opponentModal.namePlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.opponentModal.teamTypeLabel')}
            </label>
            <select
              value={opponentTypeInput}
              onChange={(e) => setOpponentTypeInput(e.target.value)}
              className={`w-full ${APP_SELECT_CLS}`}
            >
              <option value="">{t('worldTour.teamTypes.noSpecialOption')}</option>
              <option value="Promosi ke kasta tertinggi">{t('worldTour.teamTypes.promoted')}</option>
              <option value="Kasta terendah">{t('worldTour.teamTypes.lowest')}</option>
            </select>
            <span className="text-[11px] text-[var(--app-text-muted)] block mt-1">
              {t('worldTour.opponentModal.teamTypeHint')}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.opponentModal.notesLabel')}
            </label>
            <textarea
              value={opponentNotesInput}
              onChange={(e) => setOpponentNotesInput(e.target.value)}
              rows={2}
              placeholder={t('worldTour.opponentModal.notesPlaceholder')}
              className={`${APP_TEXTAREA_CLS} resize-none`}
            />
          </div>
        </form>
      </ResponsiveModal>

      {/* 3. Match Record Modal */}
      <ResponsiveModal
        isOpen={isMatchModalOpen}
        onClose={() => setIsMatchModalOpen(false)}
        title={editingMatch ? t('worldTour.matchModal.editTitle') : t('worldTour.matchModal.recordTitle')}
        subtitle={t('worldTour.matchModal.subtitle')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="wt-match-form"
              variant="primary"
              size="sm"
              disabled={savingMatch}
            >
              <Save className="w-4 h-4" />
              <span>{savingMatch ? t('common.saving') : t('worldTour.matchModal.saveMatch')}</span>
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
                {t('worldTour.matchModal.dayLabel')}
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
                {t('worldTour.matchModal.opponentLabel')}
              </label>
              <input
                type="text"
                required
                value={selectedOpponentName}
                onChange={(e) => setSelectedOpponentName(e.target.value)}
                placeholder={t('worldTour.matchModal.opponentPlaceholder')}
                className={APP_INPUT_CLS}
              />
            </div>

            {/* Tipe Lawan (Label) */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('worldTour.matchModal.opponentTypeLabel')}
              </label>
              <select
                value={selectedOpponentType || ''}
                onChange={(e) => setSelectedOpponentType(e.target.value || null)}
                className={`w-full ${APP_SELECT_CLS}`}
              >
                <option value="">{t('worldTour.teamTypes.neutralOption')}</option>
                <option value="Promosi ke kasta tertinggi">{t('worldTour.teamTypes.promoted')}</option>
                <option value="Kasta terendah">{t('worldTour.teamTypes.lowest')}</option>
              </select>
            </div>

            {/* Hasil Laga */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('worldTour.matchModal.resultLabel')}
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
                    {getMatchResultLabel(res)}
                  </button>
                ))}
              </div>
            </div>

            {/* Skor Opsional */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('worldTour.matchModal.scoreLabel')}
              </label>
              <input
                type="text"
                value={matchScore}
                onChange={(e) => setMatchScore(e.target.value)}
                placeholder={t('worldTour.matchModal.scorePlaceholder')}
                className={APP_INPUT_CLS}
              />
            </div>

            {/* Catatan Laga */}
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('worldTour.matchModal.notesLabel')}
              </label>
              <input
                type="text"
                value={matchNotes}
                onChange={(e) => setMatchNotes(e.target.value)}
                placeholder={t('worldTour.matchModal.notesPlaceholder')}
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
                  <span>{t('worldTour.matchModal.statsTitle')}</span>
                </h4>
                {initialSeasonYear && (
                  <span className="text-[11px] text-[var(--app-text-muted)] block mt-0.5">
                    {t('worldTour.matchModal.squadSeason', { season: initialSeasonYear })}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-[var(--app-text-muted)] font-medium">
                {t('worldTour.matchModal.pointsAutoHint')}
              </span>
            </div>

            {/* Filter Kategori & Kolom Pencarian Nama Pemain */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'SEMUA' as const,
                      label: t('worldTour.matchModal.categoryAll', { count: matchPlayerStats.length }),
                    },
                    {
                      id: 'FIRST_TEAM' as const,
                      label: t('worldTour.matchModal.categoryFirstTeam', {
                        count: matchPlayerStats.filter((p) => !p.category || p.category === 'FIRST_TEAM').length,
                      }),
                    },
                    {
                      id: 'U21' as const,
                      label: t('worldTour.matchModal.categoryU21', {
                        count: matchPlayerStats.filter((p) => p.category === 'U21').length,
                      }),
                    },
                    {
                      id: 'ACADEMY' as const,
                      label: t('worldTour.matchModal.categoryAcademy', {
                        count: matchPlayerStats.filter((p) => p.category === 'ACADEMY').length,
                      }),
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
                  placeholder={t('worldTour.matchModal.searchPlayers')}
                  value={playerSearchQuery}
                  onChange={(e) => setPlayerSearchQuery(e.target.value)}
                  className={`${APP_INPUT_CLS} pl-9 pr-8`}
                />
                {playerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setPlayerSearchQuery('')}
                    aria-label={t('worldTour.matchModal.clearSearch')}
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
                  {t('worldTour.matchModal.loadingSquad', { season: initialSeasonYear || '' })}
                </span>
              </div>
            ) : matchPlayerStats.length === 0 ? (
              <AppEmptyState
                icon={<Users className="w-6 h-6" />}
                title={t('worldTour.matchModal.emptySquadTitle')}
                description={t('worldTour.matchModal.emptySquadDescription', { season: initialSeasonYear || '' })}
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
                      <span>{t('worldTour.matchModal.openSquadPage')}</span>
                    </AppButton>
                  ) : undefined
                }
              />
            ) : filteredMatchPlayerStats.length === 0 ? (
              <p className="text-xs text-[var(--app-text-muted)] italic py-6 text-center bg-[var(--app-surface-2)]/50 rounded-xl border border-[var(--app-border)]">
                {t('worldTour.matchModal.noFiltered', { query: playerSearchQuery })}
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
                                {t('worldTour.matchModal.removed')}
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-xs text-[var(--club-accent-text)] shrink-0">
                            {t('worldTour.matchModal.pointsShort', { points: stat.performancePoints.toFixed(1) })}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-[var(--app-text-muted)] mb-0.5">{t('worldTour.matchModal.minutesLabel')}</label>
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
                              {t('worldTour.matchModal.goalsLabel')} {isFwd ? '*' : ''}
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
                              {t('worldTour.matchModal.assistsLabel')} {isMid ? '*' : ''}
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
                              title={isDef ? t('worldTour.matchModal.cleanSheetActiveHint') : t('worldTour.matchModal.cleanSheetInactiveHint')}
                              onChange={(e) =>
                                handleUpdatePlayerStat(stat.playerId, 'cleanSheet', e.target.checked)
                              }
                              className="w-4 h-4 rounded accent-[var(--club-primary)] cursor-pointer"
                            />
                            <span>{t('worldTour.matchModal.cleanSheetLabel')} {isDef ? '*' : ''}</span>
                          </label>
                          <label className="inline-flex items-center gap-2 text-xs text-[var(--app-text-secondary)] min-h-[36px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stat.motm}
                              onChange={(e) => handleUpdatePlayerStat(stat.playerId, 'motm', e.target.checked)}
                              className="w-4 h-4 rounded accent-amber-500 cursor-pointer"
                            />
                            <span>{t('worldTour.columns.motm')}</span>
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
                          <th className="py-2 px-3">{t('worldTour.columns.playerName')}</th>
                          <th className="py-2 px-2">{t('worldTour.columns.position')}</th>
                          <th className="py-2 px-2 text-center w-20">{t('worldTour.columns.minutes')}</th>
                          <th className="py-2 px-2 text-center w-16">{t('worldTour.columns.goals')}</th>
                          <th className="py-2 px-2 text-center w-16">{t('worldTour.columns.assists')}</th>
                          <th className="py-2 px-2 text-center w-20">{t('worldTour.matchModal.cleanSheetLabel')}</th>
                          <th className="py-2 px-2 text-center w-16">{t('worldTour.columns.motm')}</th>
                          <th className="py-2 px-3 text-right font-bold text-[var(--club-accent-text)]">{t('worldTour.leaderboard.points')}</th>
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
                                      {t('worldTour.matchModal.removed')}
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
                                  title={isFwd ? t('worldTour.matchModal.goalsActiveHint') : t('worldTour.matchModal.goalsInactiveHint')}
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
                                  title={isMid ? t('worldTour.matchModal.assistsActiveHint') : t('worldTour.matchModal.assistsInactiveHint')}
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
                                  title={isDef ? t('worldTour.matchModal.cleanSheetActiveHint') : t('worldTour.matchModal.cleanSheetInactiveHint')}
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
        title={t('worldTour.deleteModal.title')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant="danger"
              size="sm"
              onClick={handleConfirmDelete}
            >
              {t('common.delete')}
            </AppButton>
          </div>
        }
      >
        <p className="text-sm text-[var(--app-text-secondary)] leading-relaxed">
          {t('worldTour.deleteModal.bodyPrefix')} <strong className="text-[var(--app-text)]">{deleteConfirm.title}</strong>{t('worldTour.deleteModal.bodySuffix')}
        </p>
      </ResponsiveModal>

      {/* 5. End World Tour Modal */}
      <ResponsiveModal
        isOpen={isConfirmEndTourOpen}
        onClose={() => setIsConfirmEndTourOpen(false)}
        title={t('worldTour.endModal.title')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleEndWorldTour}
            >
              {t('worldTour.endModal.confirm')}
            </AppButton>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
            {t('worldTour.endModal.body')}
          </p>

          <div className="bg-[var(--app-surface-2)] p-3.5 rounded-xl border border-[var(--app-border)] text-xs space-y-1.5 text-[var(--app-text-secondary)]">
            <div className="flex justify-between">
              <span>{t('worldTour.endModal.finalRecord')}</span>
              <span className="font-bold text-[var(--app-text)]">
                {t('worldTour.header.recordShort', {
                  wins: summary.wins,
                  draws: summary.draws,
                  losses: summary.losses,
                })}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{t('worldTour.endModal.totalTeamPoints')}</span>
              <span className="font-bold text-[var(--club-accent-text)]">{t('worldTour.endModal.pointsValue', { points: summary.totalTeamPoints })}</span>
            </div>
          </div>
        </div>
      </ResponsiveModal>

      {/* 6. Reopen World Tour Modal */}
      <ResponsiveModal
        isOpen={isConfirmReopenTourOpen}
        onClose={() => setIsConfirmReopenTourOpen(false)}
        title={t('worldTour.reopenModal.title')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleReopenWorldTour}
            >
              {t('worldTour.reopenModal.confirm')}
            </AppButton>
          </div>
        }
      >
        <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
          {t('worldTour.reopenModal.body')}
        </p>
      </ResponsiveModal>

      {/* 7. Store Item Modal (Tambah / Edit Item Toko) */}
      <ResponsiveModal
        isOpen={isStoreItemModalOpen}
        onClose={() => setIsStoreItemModalOpen(false)}
        title={editingStoreItem ? t('worldTour.storeItemModal.editTitle') : t('worldTour.storeItemModal.addTitle')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="wt-store-item-form"
              variant="primary"
              size="sm"
            >
              {editingStoreItem ? t('worldTour.dayModal.saveChanges') : t('worldTour.storeItemModal.addItem')}
            </AppButton>
          </div>
        }
      >
        <form id="wt-store-item-form" onSubmit={handleSaveStoreItem} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.storeItemModal.nameLabel')}
            </label>
            <input
              type="text"
              required
              value={storeItemNameInput}
              onChange={(e) => setStoreItemNameInput(e.target.value)}
              placeholder={t('worldTour.storeItemModal.namePlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.storeItemModal.costLabel')}
            </label>
            <input
              type="number"
              required
              min="1"
              value={storeItemCostInput}
              onChange={(e) => setStoreItemCostInput(e.target.value)}
              placeholder={t('worldTour.storeItemModal.costPlaceholder')}
              className={APP_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.storeItemModal.notesLabel')}
            </label>
            <textarea
              rows={2}
              value={storeItemNotesInput}
              onChange={(e) => setStoreItemNotesInput(e.target.value)}
              placeholder={t('worldTour.storeItemModal.notesPlaceholder')}
              className={`${APP_TEXTAREA_CLS} resize-none`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
              {t('worldTour.storeItemModal.repeatableLabel')}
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
                {t('worldTour.storeItemModal.notRepeatableOption')}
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
                {t('worldTour.storeItemModal.repeatableOption')}
              </button>
            </div>
            <p className="text-[11px] text-[var(--app-text-muted)] mt-1.5">
              {!storeItemIsRepeatableInput
                ? t('worldTour.storeItemModal.notRepeatableHint')
                : t('worldTour.storeItemModal.repeatableHint')}
            </p>
          </div>
        </form>
      </ResponsiveModal>

      {/* 8. Redeem Confirmation Modal */}
      <ResponsiveModal
        isOpen={isRedeemConfirmModalOpen && !!itemToRedeem}
        onClose={() => setIsRedeemConfirmModalOpen(false)}
        title={t('worldTour.redeemModal.title')}
        subtitle={t('worldTour.redeemModal.subtitle')}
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
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              onClick={handleConfirmRedeem}
            >
              {t('worldTour.redeemModal.confirm')}
            </AppButton>
          </div>
        }
      >
        {itemToRedeem && (
          <div className="bg-[var(--app-surface-2)]/70 rounded-xl p-4 border border-[var(--app-border)] space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">{t('worldTour.redeemModal.itemLabel')}</span>
              <span className="font-bold text-[var(--app-text)] text-right">{getStoreItemNameLabel(itemToRedeem.name)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">{t('worldTour.redeemModal.costLabel')}</span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {t('worldTour.endModal.pointsValue', { points: itemToRedeem.pointCost })}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">{t('worldTour.redeemModal.currentBalanceLabel')}</span>
              <span className="font-mono font-bold text-[var(--app-text-secondary)] tabular-nums">
                {t('worldTour.endModal.pointsValue', { points: tokenBalance })}
              </span>
            </div>
            <div className="pt-2 border-t border-[var(--app-border)] flex justify-between gap-2">
              <span className="text-[var(--app-text-muted)]">{t('worldTour.redeemModal.remainingBalanceLabel')}</span>
              <span className="font-mono font-bold text-[var(--club-accent-text)] tabular-nums">
                {t('worldTour.endModal.pointsValue', { points: tokenBalance - itemToRedeem.pointCost })}
              </span>
            </div>
            <div className="pt-1 text-[11px] text-[var(--app-text-muted)]">
              {!itemToRedeem.isRepeatable
                ? t('worldTour.redeemModal.noteSingle')
                : t('worldTour.redeemModal.noteRepeat')}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* 9. Cancel Redemption Modal */}
      <ResponsiveModal
        isOpen={isCancelRedemptionModalOpen && !!redemptionToCancel}
        onClose={() => setIsCancelRedemptionModalOpen(false)}
        title={t('worldTour.cancelModal.title')}
        subtitle={t('worldTour.cancelModal.subtitle')}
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
              {t('common.close')}
            </AppButton>
            <AppButton
              type="button"
              variant="danger"
              size="sm"
              onClick={handleConfirmCancelRedemption}
            >
              {t('worldTour.cancelModal.confirm')}
            </AppButton>
          </div>
        }
      >
        {redemptionToCancel && (
          <p className="text-xs sm:text-sm text-[var(--app-text-secondary)] leading-relaxed">
            {t('worldTour.cancelModal.bodyPrefix')} <strong className="text-[var(--app-text)]">&ldquo;{getStoreItemNameLabel(redemptionToCancel.itemName)}&rdquo;</strong>. {t('worldTour.cancelModal.bodyMid')}{' '}
            <strong className="text-[var(--club-accent-text)] font-mono">{t('worldTour.cancelModal.points', { points: redemptionToCancel.pointCost })}</strong>{' '}
            {t('worldTour.cancelModal.bodySuffix')}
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
        title={t('worldTour.aiOpponents.title')}
        subtitle={t('worldTour.ai.subtitle', { club: currentSave.club, league: currentSave.league })}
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
              {t('common.close')}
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
                  {t('worldTour.ai.fillManual')}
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
                      ? t('worldTour.ai.drafting', { seconds: aiOpponentElapsedSeconds })
                      : t('worldTour.aiOpponents.generate')}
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
                  <span>{t('worldTour.aiOpponents.applySelected')}</span>
                </AppButton>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => handleApplyAiOpponents(false)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('worldTour.aiOpponents.applyAll')}</span>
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
            <strong>{t('worldTour.aiOpponents.warningStrong')}</strong> {t('worldTour.aiOpponents.warningBody')}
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
                      {t('worldTour.aiOpponents.fillLeaguesFirst')}
                    </AppButton>
                  }
                >
                  <strong>{t('worldTour.aiOpponents.noLimitStrong')}</strong> {t('worldTour.aiOpponents.noLimitBody')}
                </AppAlert>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[var(--app-text-secondary)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      {t('worldTour.aiOpponents.activeLimit')}{' '}
                      <strong className="text-[var(--app-text)]">
                        {(data?.availableGameConfig?.clubs?.length || 0) > 0
                          ? t('worldTour.aiOpponents.specificClubs', {
                              count: data?.availableGameConfig?.clubs?.length,
                            })
                          : t('worldTour.aiOpponents.officialLeagues', {
                              count:
                                data?.availableGameConfig?.leagues?.length ||
                                DEFAULT_AVAILABLE_LEAGUES.length,
                            })}
                      </strong>
                      {(data?.availableGameConfig?.clubs?.length || 0) > 0
                        ? t('worldTour.aiOpponents.clubConstraintSuffix')
                        : t('worldTour.aiOpponents.leagueConstraintSuffix')}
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
                    {t('worldTour.aiOpponents.manageLimits')}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                    {t('worldTour.aiOpponents.daysCountLabel')}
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
                    {t('worldTour.aiOpponents.daysCountHint', {
                      day: data?.days?.length ? data.days.length + 1 : 1,
                    })}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                    {t('worldTour.aiOpponents.opponentsPerDayLabel')}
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
                    {t('worldTour.aiOpponents.opponentsPerDayHint')}
                  </span>
                </div>
              </div>

              {/* Pilihan Tingkat Kesulitan */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1.5">
                  {t('worldTour.aiOpponents.difficultyLabel')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { key: 'Mudah', desc: t('worldTour.aiOpponents.difficultyEasyDesc') },
                    { key: 'Seimbang', desc: t('worldTour.aiOpponents.difficultyBalancedDesc') },
                    { key: 'Sulit', desc: t('worldTour.aiOpponents.difficultyHardDesc') },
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
                        <span className="font-bold text-xs">{t(`worldTour.aiOpponents.difficulty.${item.key}`)}</span>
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
                  {t('worldTour.aiOpponents.preferenceLabel')}
                </label>
                <input
                  type="text"
                  disabled={isGeneratingAiOpponents}
                  value={aiOpponentsPreference}
                  onChange={(e) => setAiOpponentsPreference(e.target.value)}
                  placeholder={t('worldTour.aiOpponents.preferencePlaceholder')}
                  className={APP_INPUT_CLS}
                />
                <span className="text-[11px] text-[var(--app-text-muted)] block mt-1">
                  {t('worldTour.aiOpponents.preferenceHint')}
                </span>
              </div>

              {/* Status Loading / Running Timer & Retry */}
              {isGeneratingAiOpponents && (
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3 text-center">
                  <div className="flex items-center justify-center gap-2.5 text-[var(--club-accent-text)]">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-xs font-bold font-mono">
                      {t('worldTour.aiOpponents.generating', { seconds: aiOpponentElapsedSeconds })}
                    </span>
                  </div>
                  {aiOpponentRetryStatus && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-300 font-semibold flex items-center justify-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{aiOpponentRetryStatus}</span>
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--app-text-muted)] max-w-md mx-auto">
                    {t('worldTour.aiOpponents.generatingHint')}
                  </p>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCancelAiOpponents}
                  >
                    {t('common.cancel')}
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
                          {showAiOpponentRawError ? t('worldTour.ai.hideDetails') : t('worldTour.ai.viewDetails')}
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
                          {t('worldTour.ai.fillManualShort')}
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={handleGenerateAiOpponents}
                        >
                          {t('worldTour.ai.retry')}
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
                  {t('worldTour.aiOpponents.selectAndAdjust')}
                </p>
                <button
                  type="button"
                  onClick={() => setAiOpponentSuggestedDays(null)}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('worldTour.ai.regenerate')}</span>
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
                            {t('worldTour.aiOpponents.willBeDay', {
                              title: sugDay.dayTitle,
                              day: data?.days?.length ? data.days.length + dayIdx + 1 : dayIdx + 1,
                            })}
                          </span>
                        </span>
                        <span className="text-[11px] text-[var(--app-text-muted)] font-mono">
                          {t('worldTour.aiOpponents.selectedCount', {
                            selected: sugDay.opponents.filter((o) => o.selected).length,
                            total: sugDay.opponents.length,
                          })}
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
                                title={t('worldTour.aiOpponents.editBeforeUse')}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {opp.isEditing ? (
                              <div className="space-y-2 pt-2 border-t border-[var(--app-border)] text-xs">
                                <div>
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">{t('worldTour.aiOpponents.editClubName')}</label>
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
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">{t('worldTour.aiOpponents.editCountry')}</label>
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
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">{t('worldTour.aiOpponents.editReason')}</label>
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
                                  <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">{t('worldTour.aiOpponents.editTeamType')}</label>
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
                                    <option value="">{t('worldTour.teamTypes.neutralOption')}</option>
                                    <option value="Promosi ke kasta tertinggi">{t('worldTour.teamTypes.promoted')}</option>
                                    <option value="Kasta terendah">{t('worldTour.teamTypes.lowest')}</option>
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
                                  {t('worldTour.aiOpponents.finishEdit')}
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
                                      {getTeamTypeLabel(opp.teamType)}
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
                            <span>{t('worldTour.aiOpponents.invalidTitle')}</span>
                          </div>
                          <p className="text-[11px] text-[var(--app-text-secondary)]">
                            {t('worldTour.aiOpponents.invalidDescription')}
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
                                    title={t('worldTour.aiOpponents.editBeforeUse')}
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                    {t('worldTour.aiOpponents.mayNotExist')}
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
        title={t('worldTour.aiRewards.title')}
        subtitle={t('worldTour.ai.subtitle', { club: currentSave.club, league: currentSave.league })}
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
              {t('common.close')}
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
                  {t('worldTour.ai.fillManual')}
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
                      ? t('worldTour.ai.drafting', { seconds: aiRewardElapsedSeconds })
                      : t('worldTour.aiRewards.generate')}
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
                    {t('worldTour.aiRewards.applySelected', {
                      count: aiRewardSuggestedItems.filter((i) => i.selected && !i.added).length,
                    })}
                  </span>
                </AppButton>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleAddAllSuggestedRewardsToStore}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('worldTour.aiRewards.applyAll')}</span>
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
                {t('worldTour.aiRewards.estimatedMaxLabel')}{' '}
                <strong className="text-amber-600 dark:text-amber-400 font-mono">
                  {Math.max(
                    4,
                    Math.max(
                      data?.days?.reduce((acc, d) => acc + (d.opponents?.length || 0), 0) || 0,
                      data?.matches?.length || 0
                    ) * 4
                  )}{' '}
                  {t('worldTour.aiRewards.pointsWord')}
                </strong>{' '}
                {t('worldTour.aiRewards.estimateNote')}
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
              <span>{t('worldTour.aiRewards.catalogReference', { count: (data?.rewardCatalog || DEFAULT_REWARD_CATALOG).length })}</span>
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
                    <span>{t('worldTour.aiRewards.wantedLabel')}</span>
                  </span>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                    {t('worldTour.aiRewards.wantedPriority')}
                  </span>
                </label>
                <input
                  type="text"
                  disabled={isGeneratingAiRewards}
                  value={aiRewardsWanted}
                  onChange={(e) => setAiRewardsWanted(e.target.value)}
                  placeholder={t('worldTour.aiRewards.wantedPlaceholder')}
                  className={APP_INPUT_CLS}
                />
                <span className="text-[10px] text-[var(--app-text-muted)] block mt-1">
                  {t('worldTour.aiRewards.wantedHint')}
                </span>
              </div>

              {/* Target / Fokus Hadiah Umum */}
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                  {t('worldTour.aiRewards.goalLabel')}
                </label>
                <textarea
                  rows={2}
                  disabled={isGeneratingAiRewards}
                  value={aiRewardsGoal}
                  onChange={(e) => setAiRewardsGoal(e.target.value)}
                  placeholder={t('worldTour.aiRewards.goalPlaceholder')}
                  className={`${APP_TEXTAREA_CLS} resize-none`}
                />
                <span className="text-[10px] text-[var(--app-text-muted)] block mt-1">
                  {t('worldTour.aiRewards.goalHint')}
                </span>
              </div>

              {/* Status Loading / Running Timer & Retry */}
              {isGeneratingAiRewards && (
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3 text-center">
                  <div className="flex items-center justify-center gap-2.5 text-[var(--club-accent-text)]">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span className="text-xs font-bold font-mono">
                      {t('worldTour.aiRewards.generating', { seconds: aiRewardElapsedSeconds })}
                    </span>
                  </div>
                  {aiRewardRetryStatus && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-300 font-semibold flex items-center justify-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{aiRewardRetryStatus}</span>
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--app-text-muted)] max-w-md mx-auto">
                    {t('worldTour.aiRewards.generatingHint')}
                  </p>
                  <AppButton
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleCancelAiRewards}
                  >
                    {t('common.cancel')}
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
                          {showAiRewardRawError ? t('worldTour.ai.hideDetails') : t('worldTour.ai.viewDetails')}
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
                          {t('worldTour.ai.fillManualShort')}
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={handleGenerateAiRewards}
                        >
                          {t('worldTour.ai.retry')}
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
                  {t('worldTour.aiRewards.selectAndEdit')}
                </p>
                <button
                  type="button"
                  onClick={() => setAiRewardSuggestedItems(null)}
                  className="text-xs text-[var(--club-accent-text)] hover:underline flex items-center gap-1 cursor-pointer min-h-[36px] sm:min-h-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('worldTour.ai.regenerate')}</span>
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
                            {t('worldTour.aiRewards.nameLabel')}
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
                              {t('worldTour.aiRewards.categoryLabel')}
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
                              {t('worldTour.aiRewards.effectLabel')}
                            </label>
                            <input
                              type="text"
                              value={rw.effectValue || ''}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(rw.id, 'effectValue', e.target.value)
                              }
                              placeholder={t('worldTour.aiRewards.effectPlaceholder')}
                              className={APP_INPUT_CLS}
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                              {t('worldTour.aiRewards.costLabel')}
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
                              {t('worldTour.aiRewards.exchangeTypeLabel')}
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
                              <option value="false">{t('worldTour.store.singleRedeem')}</option>
                              <option value="true">{t('worldTour.store.repeatable')}</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                            {t('worldTour.aiRewards.notesLabel')}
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
                          {t('worldTour.common.finishEdit')}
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
                            title={t('worldTour.aiRewards.editTooltip')}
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
                              {t('worldTour.aiRewards.effectBadge', { effect: rw.effectValue })}
                            </span>
                          )}
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg text-xs">
                            {t('worldTour.store.pointCostValue', { count: rw.pointCost })}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border ${
                              rw.isRepeatable
                                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30'
                                : 'bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-[var(--app-border)]'
                            }`}
                          >
                            {rw.isRepeatable ? t('worldTour.store.repeatable') : t('worldTour.store.singleRedeem')}
                          </span>
                          {rw.isValid === false && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-300 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                              <span>{t('worldTour.aiRewards.needsCheck')}</span>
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
                              {t('worldTour.aiRewards.playerNameLabel')}
                            </label>
                            <input
                              type="text"
                              value={rw.customPlayerName || ''}
                              onChange={(e) =>
                                handleUpdateSuggestedReward(rw.id, 'customPlayerName', e.target.value)
                              }
                              placeholder={
                                rw.category?.toLowerCase() === 'permanenkan pemain pinjaman'
                                  ? t('worldTour.aiRewards.loanPlayerPlaceholder')
                                  : t('worldTour.aiRewards.additionalPlayerPlaceholder')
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
                          <span>{t('worldTour.aiRewards.added')}</span>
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
                          <span>{t('worldTour.aiRewards.addToStore')}</span>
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
        title={t('worldTour.gameClubs.title')}
        subtitle={t('worldTour.gameClubs.subtitle')}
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
              {t('common.cancel')}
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
              <span>{savingGameConfig ? t('common.saving') : t('worldTour.settings.saveSettings')}</span>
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
              <span>{t('worldTour.gameClubs.leaguesTab')}</span>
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
              <span>{t('worldTour.gameClubs.clubsTab')}</span>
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
                <p className="font-semibold text-[var(--app-text)]">{t('worldTour.gameClubs.leagueRulesTitle')}</p>
                <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                  {t('worldTour.gameClubs.leagueRulesBody')}
                </p>
              </div>

              {/* Form Tambah Liga Tunggal & Tombol Aksi Cepat */}
              <div className="space-y-2.5">
                <form onSubmit={handleAddSingleLeague} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={singleLeagueInput}
                    onChange={(e) => setSingleLeagueInput(e.target.value)}
                    placeholder={t('worldTour.gameClubs.leagueInputPlaceholder')}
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
                    <span>{t('common.add')}</span>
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
                    <span>{isPasteLeaguesOpen ? t('worldTour.gameClubs.closePaste') : t('worldTour.gameClubs.pasteLeagues')}</span>
                  </AppButton>

                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetLeaguesToDefault}
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('worldTour.gameClubs.resetDefaults')}</span>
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
                      <span>{t('worldTour.gameClubs.clearAll')}</span>
                    </AppButton>
                  )}
                </div>
              </div>

              {/* Panel Tempel Daftar Liga */}
              {isPasteLeaguesOpen && (
                <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-semibold text-[var(--app-text)]">
                    {t('worldTour.gameClubs.pasteLeaguesLabel')}
                  </label>
                  <textarea
                    rows={5}
                    value={pasteLeaguesText}
                    onChange={(e) => setPasteLeaguesText(e.target.value)}
                    placeholder={t('worldTour.gameClubs.pasteLeaguesPlaceholder')}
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
                      {t('common.cancel')}
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!pasteLeaguesText.trim()}
                      onClick={handleApplyPasteLeagues}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('worldTour.gameClubs.addToList')}</span>
                    </AppButton>
                  </div>
                </div>
              )}

              {/* Container Chips Liga */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--app-text-muted)] flex-wrap">
                  <span>{t('worldTour.gameClubs.chipsLabel', { count: tempLeagues.length })}</span>
                  <span className="text-[11px]">{t('worldTour.gameClubs.chipsHint')}</span>
                </div>

                {tempLeagues.length === 0 ? (
                  <AppAlert tone="danger" icon={<AlertTriangle className="w-5 h-5 shrink-0" />}>
                    <div className="space-y-2">
                      <p className="font-semibold text-xs">{t('worldTour.gameClubs.noLeagues')}</p>
                      <p className="text-[11px] opacity-90">
                        {t('worldTour.gameClubs.noLeaguesHint')}
                      </p>
                      <AppButton
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleResetLeaguesToDefault}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('worldTour.gameClubs.restoreDefaults')}</span>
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
                          title={t('worldTour.gameClubs.removeLeague', { league })}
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
                <p className="font-semibold text-[var(--app-text)]">{t('worldTour.gameClubs.clubRulesTitle')}</p>
                <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                  <strong>{t('worldTour.gameClubs.clubRulesStrongOptional')}</strong>{' '}
                  {t('worldTour.gameClubs.clubRulesBodyMid')}{' '}
                  <strong>{t('worldTour.gameClubs.clubRulesStrongMust')}</strong>{' '}
                  {t('worldTour.gameClubs.clubRulesBodyEnd')}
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
                  <span>{isPasteClubsOpen ? t('worldTour.gameClubs.closePaste') : t('worldTour.gameClubs.pasteClubs')}</span>
                </AppButton>

                <label
                  htmlFor="game-clubs-csv-upload"
                  className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border border-[var(--app-border)] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t('worldTour.gameClubs.importCsv')}</span>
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
                    <span>{t('worldTour.gameClubs.clearAllClubs')}</span>
                  </AppButton>
                )}
              </div>

              {/* Panel Tempel Daftar Klub */}
              {isPasteClubsOpen && (
                <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-semibold text-[var(--app-text)]">
                    {t('worldTour.gameClubs.pasteClubsLabelPrefix')} <code>{t('worldTour.gameClubs.csvFormat')}</code>{t('worldTour.gameClubs.pasteClubsLabelSuffix')}
                  </label>
                  <textarea
                    rows={6}
                    value={pasteClubsText}
                    onChange={(e) => setPasteClubsText(e.target.value)}
                    placeholder={t('worldTour.gameClubs.pasteClubsPlaceholder')}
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
                      {t('common.cancel')}
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!pasteClubsText.trim()}
                      onClick={handleApplyPasteClubs}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('worldTour.gameClubs.importToList')}</span>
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
                        placeholder={t('worldTour.gameClubs.searchPlaceholder')}
                        className={`${APP_INPUT_CLS} pl-8`}
                      />
                    </div>
                    <span className="text-[11px] text-[var(--app-text-muted)] font-mono shrink-0">
                      {t('worldTour.gameClubs.totalClubs', { count: tempClubs.length })}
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
                            title={t('worldTour.gameClubs.removeClub', { club: clubItem.club })}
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
                  title={t('worldTour.gameClubs.emptyClubsTitle')}
                  description={t('worldTour.gameClubs.emptyClubsDescription')}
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
        title={t('worldTour.catalog.title')}
        subtitle={t('worldTour.catalog.subtitle')}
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
              {t('common.cancel')}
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
              <span>{savingCatalog ? t('common.saving') : t('worldTour.settings.saveSettings')}</span>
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
                <span>{isAddingCatalogItem ? t('worldTour.catalog.closeForm') : t('worldTour.catalog.addType')}</span>
              </AppButton>

              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetCatalogToDefault}
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('worldTour.catalog.resetDefaults')}</span>
              </AppButton>
            </div>

            <span className="text-[11px] text-[var(--app-text-muted)] font-mono">
              {t('worldTour.catalog.totalActive', { count: tempCatalog.length })}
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
                  <span>{t('worldTour.catalog.addNewTitle')}</span>
                </span>
                <span className="text-[10px] text-[var(--app-text-muted)]">
                  {t('worldTour.catalog.aiMustChoose')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[var(--app-text-secondary)] block mb-1">
                    {t('worldTour.catalog.nameLabel')}
                  </label>
                  <input
                    type="text"
                    value={newCatalogForm.name}
                    onChange={(e) =>
                      setNewCatalogForm({ ...newCatalogForm, name: e.target.value })
                    }
                    placeholder={t('worldTour.catalog.namePlaceholder')}
                    className={APP_INPUT_CLS}
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--app-text-secondary)] block mb-1">
                    {t('worldTour.catalog.unitNoteLabel')}
                  </label>
                  <input
                    type="text"
                    value={newCatalogForm.unitNote}
                    onChange={(e) =>
                      setNewCatalogForm({ ...newCatalogForm, unitNote: e.target.value })
                    }
                    placeholder={t('worldTour.catalog.unitNotePlaceholder')}
                    className={APP_INPUT_CLS}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[var(--app-text-secondary)] block mb-1">
                  {t('worldTour.catalog.descriptionLabel')}
                </label>
                <textarea
                  rows={2}
                  value={newCatalogForm.description}
                  onChange={(e) =>
                    setNewCatalogForm({ ...newCatalogForm, description: e.target.value })
                  }
                  placeholder={t('worldTour.catalog.descriptionPlaceholder')}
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
                  {t('common.cancel')}
                </AppButton>
                <AppButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!newCatalogForm.name.trim()}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{t('worldTour.catalog.saveToCatalog')}</span>
                </AppButton>
              </div>
            </form>
          )}

          {/* Daftar Item Katalog */}
          <div className="space-y-2.5">
            {tempCatalog.length === 0 ? (
              <AppAlert tone="danger" icon={<AlertTriangle className="w-5 h-5 shrink-0" />}>
                <div className="space-y-2">
                  <p className="font-semibold text-xs">{t('worldTour.catalog.emptyTitle')}</p>
                  <p className="text-[11px] opacity-90">
                    {t('worldTour.catalog.emptyDescription')}
                  </p>
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleResetCatalogToDefault}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('worldTour.catalog.restoreDefaults')}</span>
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
                        <span className="font-bold text-[var(--app-text)]">{t('worldTour.catalog.editTitle')}</span>
                        <span className="text-[10px] text-[var(--app-text-muted)] font-mono truncate">
                          {item.id}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[10px] text-[var(--app-text-muted)] block mb-0.5">
                            {t('worldTour.catalog.editNameLabel')}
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
                            {t('worldTour.catalog.editUnitNoteLabel')}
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
                          {t('worldTour.catalog.editDescriptionLabel')}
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
                          {t('common.cancel')}
                        </AppButton>
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={!editCatalogForm.name.trim()}
                          onClick={handleSaveEditCatalogItem}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('worldTour.common.finishEdit')}</span>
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
                            {t('worldTour.catalog.unitBadge', { note: item.unitNote })}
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
                          title={t('worldTour.catalog.editTypeTooltip')}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCatalogItem(item.id)}
                          className="p-2 sm:p-1.5 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center text-[var(--app-text-muted)] hover:text-red-500 transition-colors cursor-pointer rounded-lg hover:bg-[var(--app-surface-hover)]"
                          title={t('worldTour.catalog.deleteTypeTooltip')}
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


