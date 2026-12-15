import React, { useState, useEffect, useMemo } from 'react';
import {
  CareerSave,
  Season,
  Player,
  PlayerCategory,
  NutritionistBonus,
  NutritionistSlot,
  NutritionistUnlockRecord,
  NutritionistData,
  NutritionistRecurringPeriod,
  DEFAULT_NUTRITIONIST_SLOTS,
} from '../types';
import { getNutritionist, saveNutritionist } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  getEffectiveAgeReferenceDate,
  resolvePlayerAge,
  formatBirthDateDisplay,
} from '../utils/age';
import { useLanguage } from '../context/LanguageContext';
import { ConfirmModal } from './ConfirmModal';
import { PlayerNameBadges } from './PlayerNameBadges';
import {
  HeartPulse,
  Plus,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Copy,
  Check,
  History,
  Coins,
  Users,
  Sparkles,
  X,
  Save,
  Info,
  Calendar,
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

interface NutritionistViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  players: Player[];
  onEditPlayer: (player: Player) => void;
}

const SUGGESTED_ATTRIBUTES = [
  'Potential',
  'Stamina',
  'Strength',
  'Acceleration',
  'Sprint Speed',
  'Agility',
  'Balance',
  'Reactions',
  'Jumping',
  'Composure',
  'Ball Control',
  'Dribbling',
  'Finishing',
  'Short Passing',
  'Long Passing',
  'Vision',
  'Interceptions',
];

function formatEuro(amount: number): string {
  return `€${Math.round(amount).toLocaleString('id-ID')}`;
}

type Translator = (key: string, params?: Record<string, string | number>) => string;

function formatAgeRange(
  t: Translator,
  minAge: number | null,
  maxAge: number | null
): string {
  if (minAge !== null && maxAge !== null) {
    return t('nutritionist.ageRange.between', { min: minAge, max: maxAge });
  }
  if (minAge === null && maxAge !== null) {
    return t('nutritionist.ageRange.max', { max: maxAge });
  }
  if (minAge !== null && maxAge === null) {
    return t('nutritionist.ageRange.min', { min: minAge });
  }
  return t('nutritionist.ageRange.all');
}

function formatBonusList(bonuses: NutritionistBonus[]): string {
  if (!bonuses || bonuses.length === 0) return '-';
  return bonuses
    .map((b) => `${b.attribute} ${b.value >= 0 ? `+${b.value}` : b.value}`)
    .join(', ');
}

/**
 * Mengambil angka tahun awal dari string musim, misal:
 * "26/27" -> 2026, "2026/2027" -> 2026, "25/26" -> 2025
 */
function parseSeasonStartYear(seasonStr: string): number | null {
  const cleaned = (seasonStr || '').trim();
  if (!cleaned) return null;
  const match = cleaned.match(/(\d{2,4})/);
  if (!match) return null;
  let num = parseInt(match[1], 10);
  if (isNaN(num)) return null;
  if (num < 100) num += 2000;
  return num;
}

/**
 * Mengecek apakah pemain sudah berada di klub minimal 1 musim
 * ("Musim bergabung" lebih awal dari musim yang sedang dipilih).
 */
function isAtClubOneSeason(
  joinedSeason: string,
  currentSeason: Season,
  allSeasons: Season[]
): boolean {
  const jTrim = joinedSeason.trim();
  const cTrim = currentSeason.seasonYear.trim();
  if (!jTrim || !cTrim) return false;

  const jYear = parseSeasonStartYear(jTrim);
  const cYear = parseSeasonStartYear(cTrim);

  if (jYear !== null && cYear !== null) {
    return jYear < cYear;
  }

  // Fallback jika menggunakan label musim kustom yang terdaftar di save
  const joinedObj = allSeasons.find(
    (s) => s.seasonYear.trim().toLowerCase() === jTrim.toLowerCase()
  );
  if (joinedObj) {
    return joinedObj.order < currentSeason.order;
  }

  return jTrim.toLowerCase() < cTrim.toLowerCase();
}

/**
 * Menentukan slot terbuka bernomor tertinggi yang mencakup usia pemain.
 * Bonus tidak ditumpuk.
 */
function findHighestApplicableSlot(
  age: number,
  slots: NutritionistSlot[],
  unlockedSlotIds: Set<string>
): NutritionistSlot | null {
  const matching = slots.filter((slot) => {
    if (!unlockedSlotIds.has(slot.id)) return false;
    const minOk = slot.minAge === null || slot.minAge === undefined || age >= slot.minAge;
    const maxOk = slot.maxAge === null || slot.maxAge === undefined || age <= slot.maxAge;
    return minOk && maxOk;
  });

  if (matching.length === 0) return null;
  // Pakai slot bernomor tertinggi
  return matching.reduce((best, curr) =>
    curr.slotNumber > best.slotNumber ? curr : best
  );
}

interface AppliedChangeWarningItem {
  playerId: string;
  playerName: string;
  prevLabel: string;
  nextLabel: string;
}

export const NutritionistView: React.FC<NutritionistViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  players,
  onEditPlayer,
}) => {
  const { t, formatDate } = useLanguage();
  const [data, setData] = useState<NutritionistData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  // Filter kategori & pencarian di Panel Awal Musim
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | PlayerCategory>('ALL');
  const [seasonSearch, setSeasonSearch] = useState('');
  const debouncedSeasonSearch = useDebouncedValue(seasonSearch, 220);
  const [readyVisibleCount, setReadyVisibleCount] = useState(20);
  const [historyVisibleCount, setHistoryVisibleCount] = useState(20);

  // Column visibility
  const SEASON_COLUMNS: ColumnDef[] = useMemo(
    () => [
      { id: 'player', label: t('nutritionist.columns.player'), locked: true },
      { id: 'age', label: t('nutritionist.columns.age') },
      { id: 'joined', label: t('nutritionist.columns.joinedSeason') },
      { id: 'slot', label: t('nutritionist.columns.applicableSlot') },
      { id: 'bonuses', label: t('nutritionist.columns.bonusesApplied') },
      { id: 'applied', label: t('nutritionist.columns.applied'), locked: true },
    ],
    [t]
  );
  const seasonCols = useColumnVisibility('nutri_season_cols', SEASON_COLUMNS);

  const UNLOCK_COLUMNS: ColumnDef[] = useMemo(
    () => [
      { id: 'slot', label: t('nutritionist.columns.slotAtUnlock'), locked: true },
      { id: 'cost', label: t('nutritionist.columns.costPaid') },
      { id: 'bonuses', label: t('nutritionist.columns.bonusesThen') },
      { id: 'method', label: t('nutritionist.columns.method') },
      { id: 'season', label: t('nutritionist.columns.season') },
      { id: 'date', label: t('nutritionist.columns.date') },
    ],
    [t]
  );
  const unlockCols = useColumnVisibility('nutri_unlock_cols', UNLOCK_COLUMNS);
  const { density: nutriDensity, setDensity: setNutriDensity, isCompact: isNutriCompact } =
    useTableDensity('nutri_tables');

  // Peringatan jika perubahan slot mengubah slot/bonus pemain yang sudah ditandai "Sudah diterapkan"
  const [appliedWarnings, setAppliedWarnings] = useState<AppliedChangeWarningItem[]>([]);

  // Modal Edit / Tambah Slot
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<NutritionistSlot | null>(null);
  const [slotNameInput, setSlotNameInput] = useState('');
  const [slotMinAgeInput, setSlotMinAgeInput] = useState('');
  const [slotMaxAgeInput, setSlotMaxAgeInput] = useState('');
  const [slotUnlockCostInput, setSlotUnlockCostInput] = useState<string>('100000');
  const [slotRecurringCostInput, setSlotRecurringCostInput] = useState<string>('');
  const [slotRecurringPeriodInput, setSlotRecurringPeriodInput] = useState<NutritionistRecurringPeriod>('MONTHLY');
  const [slotBonusesInput, setSlotBonusesInput] = useState<NutritionistBonus[]>([]);
  const [slotModalError, setSlotModalError] = useState<string | null>(null);

  // Modal Unlock Slot
  const [slotToUnlock, setSlotToUnlock] = useState<NutritionistSlot | null>(null);
  const [unlockViaWorldTourToken, setUnlockViaWorldTourToken] = useState(false);

  // Confirmation modals
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type: 'DELETE_SLOT' | 'RESET_SINGLE_SLOT' | 'RESET_ALL_SLOTS' | 'CANCEL_LAST_UNLOCK';
    targetSlot?: NutritionistSlot | null;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    type: 'RESET_ALL_SLOTS',
    title: '',
    message: '',
    confirmLabel: t('common.confirm'),
  });

  // Load data Nutritionist (milik save)
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      setAppliedWarnings([]);
      try {
        const fetched = await getNutritionist(currentSave.id);
        if (!mounted) return;
        if (fetched) {
          setData(fetched);
        } else {
          const initial: NutritionistData = {
            id: 'data',
            saveId: currentSave.id,
            userId: currentSave.userId,
            slots: JSON.parse(JSON.stringify(DEFAULT_NUTRITIONIST_SLOTS)),
            unlockHistory: [],
            appliedBySeason: {},
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          setData(initial);
        }
      } catch (err) {
        if (mounted) {
          setError(formatFirestoreError(err));
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSave.userId]);

  const ageReferenceDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  const notifySuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Set slot ID yang sudah dibuka (berdasarkan unlockHistory)
  const unlockedSlotIds = useMemo(() => {
    if (!data?.unlockHistory) return new Set<string>();
    return new Set(data.unlockHistory.map((r) => r.slotId));
  }, [data?.unlockHistory]);

  // Urutkan slot sesuai slotNumber
  const sortedSlots = useMemo(() => {
    if (!data?.slots) return [];
    return [...data.slots].sort((a, b) => a.slotNumber - b.slotNumber);
  }, [data?.slots]);

  // Slot berikutnya yang bisa dibuka (slot terkunci pertama berdasarkan slotNumber)
  const nextUnlockableSlotId = useMemo(() => {
    const firstLocked = sortedSlots.find((s) => !unlockedSlotIds.has(s.id));
    return firstLocked ? firstLocked.id : null;
  }, [sortedSlots, unlockedSlotIds]);

  // Total pengeluaran dihitung dari riwayat pembukaan (bukan harga slot terbaru)
  const totalExpenditureFromHistory = useMemo(() => {
    if (!data?.unlockHistory) return 0;
    return data.unlockHistory.reduce((acc, rec) => acc + (Number(rec.costPaid) || 0), 0);
  }, [data?.unlockHistory]);

  // Estimasi biaya berkala dari slot yang sudah dibuka (jika diisi)
  const recurringEstimate = useMemo(() => {
    let monthlyTotal = 0;
    let yearlyTotal = 0;
    let hasRecurring = false;

    sortedSlots.forEach((slot) => {
      if (!unlockedSlotIds.has(slot.id)) return;
      if (slot.recurringCost !== null && slot.recurringCost > 0) {
        hasRecurring = true;
        if (slot.recurringPeriod === 'MONTHLY') {
          monthlyTotal += slot.recurringCost;
        } else if (slot.recurringPeriod === 'YEARLY') {
          yearlyTotal += slot.recurringCost;
        }
      }
    });

    const combinedAnnualEstimate = monthlyTotal * 12 + yearlyTotal;
    return {
      hasRecurring,
      monthlyTotal,
      yearlyTotal,
      combinedAnnualEstimate,
    };
  }, [sortedSlots, unlockedSlotIds]);

  // Deteksi apakah perubahan slots / unlockHistory mengubah slot/bonus untuk pemain yg sudah "Sudah diterapkan"
  const checkAppliedPlayerImpacts = (
    prevSlots: NutritionistSlot[],
    prevUnlockedIds: Set<string>,
    nextSlots: NutritionistSlot[],
    nextUnlockedIds: Set<string>,
    currentAppliedIds: string[]
  ): AppliedChangeWarningItem[] => {
    if (!currentAppliedIds || currentAppliedIds.length === 0) return [];
    const appliedSet = new Set(currentAppliedIds);
    const warnings: AppliedChangeWarningItem[] = [];

    for (const player of players) {
      if (!appliedSet.has(player.id)) continue;
      const resolved = resolvePlayerAge(player, ageReferenceDate);
      if (resolved.age === null) continue;
      if (!player.joinedSeason || !player.joinedSeason.trim()) continue;
      if (!isAtClubOneSeason(player.joinedSeason, currentSeason, seasons)) continue;

      const prevSlot = findHighestApplicableSlot(resolved.age, prevSlots, prevUnlockedIds);
      const nextSlot = findHighestApplicableSlot(resolved.age, nextSlots, nextUnlockedIds);

      const prevBonusSig = prevSlot ? formatBonusList(prevSlot.bonuses) : '-';
      const nextBonusSig = nextSlot ? formatBonusList(nextSlot.bonuses) : '-';

      const prevDesc = prevSlot
        ? t('nutritionist.warnings.slotDetail', {
            number: prevSlot.slotNumber,
            name: prevSlot.name,
            bonuses: prevBonusSig,
          })
        : t('nutritionist.warnings.noApplicableSlot');
      const nextDesc = nextSlot
        ? t('nutritionist.warnings.slotDetail', {
            number: nextSlot.slotNumber,
            name: nextSlot.name,
            bonuses: nextBonusSig,
          })
        : t('nutritionist.warnings.noApplicableSlot');

      if (prevSlot?.id !== nextSlot?.id || prevBonusSig !== nextBonusSig) {
        warnings.push({
          playerId: player.id,
          playerName: player.name,
          prevLabel: prevDesc,
          nextLabel: nextDesc,
        });
      }
    }

    return warnings;
  };

  // Simpan data Nutritionist dengan cek dampak pemain "Sudah diterapkan"
  const persistNutritionist = async (
    nextData: NutritionistData,
    checkImpact: boolean = false,
    successText?: string
  ) => {
    if (!data) return false;
    setSaving(true);
    setError(null);

    const prevApplied = data.appliedBySeason?.[currentSeason.id] || [];
    const nextUnlockedSet = new Set(nextData.unlockHistory.map((r) => r.slotId));

    const detectedImpacts = checkImpact
      ? checkAppliedPlayerImpacts(
          data.slots,
          unlockedSlotIds,
          nextData.slots,
          nextUnlockedSet,
          prevApplied
        )
      : [];

    try {
      const saved = await saveNutritionist(currentSave.id, currentSave.userId, nextData);
      setData(saved);
      if (detectedImpacts.length > 0) {
        setAppliedWarnings(detectedImpacts);
      }
      if (successText) notifySuccess(successText);
      return true;
    } catch (err) {
      setError(formatFirestoreError(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Slot CRUD & Urutan
  // -------------------------------------------------------------
  const handleOpenAddSlot = () => {
    setEditingSlot(null);
    setSlotNameInput('');
    setSlotMinAgeInput('');
    setSlotMaxAgeInput('');
    setSlotUnlockCostInput('0');
    setSlotRecurringCostInput('');
    setSlotRecurringPeriodInput('MONTHLY');
    setSlotBonusesInput([
      { id: `b_${Date.now()}`, attribute: 'Potential', value: 1 },
    ]);
    setSlotModalError(null);
    setIsSlotModalOpen(true);
  };

  const handleOpenEditSlot = (slot: NutritionistSlot) => {
    setEditingSlot(slot);
    setSlotNameInput(slot.name);
    setSlotMinAgeInput(slot.minAge !== null && slot.minAge !== undefined ? String(slot.minAge) : '');
    setSlotMaxAgeInput(slot.maxAge !== null && slot.maxAge !== undefined ? String(slot.maxAge) : '');
    setSlotUnlockCostInput(String(slot.unlockCost ?? 0));
    setSlotRecurringCostInput(
      slot.recurringCost !== null && slot.recurringCost !== undefined ? String(slot.recurringCost) : ''
    );
    setSlotRecurringPeriodInput(slot.recurringPeriod || 'MONTHLY');
    setSlotBonusesInput(
      slot.bonuses.map((b) => ({ ...b }))
    );
    setSlotModalError(null);
    setIsSlotModalOpen(true);
  };

  const handleAddBonusRow = () => {
    setSlotBonusesInput((prev) => [
      ...prev,
      {
        id: `b_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        attribute: '',
        value: 1,
      },
    ]);
  };

  const handleUpdateBonusRow = (
    bonusId: string,
    field: 'attribute' | 'value',
    val: string | number
  ) => {
    setSlotBonusesInput((prev) =>
      prev.map((b) =>
        b.id === bonusId
          ? {
              ...b,
              [field]: field === 'value' ? Number(val) || 0 : String(val),
            }
          : b
      )
    );
  };

  const handleRemoveBonusRow = (bonusId: string) => {
    setSlotBonusesInput((prev) => prev.filter((b) => b.id !== bonusId));
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;

    const cleanName = slotNameInput.trim();
    if (!cleanName) {
      setSlotModalError(t('nutritionist.validation.nameRequired'));
      return;
    }

    const parsedMinAge = slotMinAgeInput.trim() === '' ? null : Number(slotMinAgeInput.trim());
    const parsedMaxAge = slotMaxAgeInput.trim() === '' ? null : Number(slotMaxAgeInput.trim());

    if (parsedMinAge !== null && (isNaN(parsedMinAge) || parsedMinAge < 0)) {
      setSlotModalError(t('nutritionist.validation.minAgeInvalid'));
      return;
    }
    if (parsedMaxAge !== null && (isNaN(parsedMaxAge) || parsedMaxAge < 0)) {
      setSlotModalError(t('nutritionist.validation.maxAgeInvalid'));
      return;
    }
    if (parsedMinAge !== null && parsedMaxAge !== null && parsedMinAge > parsedMaxAge) {
      setSlotModalError(
        t('nutritionist.validation.minGreaterThanMax', {
          min: parsedMinAge,
          max: parsedMaxAge,
        })
      );
      return;
    }

    const parsedUnlockCost = Number(slotUnlockCostInput.trim() === '' ? '0' : slotUnlockCostInput);
    if (isNaN(parsedUnlockCost) || parsedUnlockCost < 0) {
      setSlotModalError(t('nutritionist.validation.unlockCostNegative'));
      return;
    }

    const parsedRecurringCost =
      slotRecurringCostInput.trim() === '' ? null : Number(slotRecurringCostInput.trim());
    if (parsedRecurringCost !== null && (isNaN(parsedRecurringCost) || parsedRecurringCost < 0)) {
      setSlotModalError(t('nutritionist.validation.recurringCostNegative'));
      return;
    }

    // Validasi bonus rows
    for (const b of slotBonusesInput) {
      if (!b.attribute.trim()) {
        setSlotModalError(t('nutritionist.validation.bonusAttributeRequired'));
        return;
      }
    }

    const cleanBonuses: NutritionistBonus[] = slotBonusesInput.map((b, idx) => ({
      id: b.id || `bonus_${Date.now()}_${idx}`,
      attribute: b.attribute.trim(),
      value: Number(b.value) || 0,
    }));

    let updatedSlots: NutritionistSlot[];
    if (editingSlot) {
      updatedSlots = sortedSlots.map((s) =>
        s.id === editingSlot.id
          ? {
              ...s,
              name: cleanName,
              minAge: parsedMinAge,
              maxAge: parsedMaxAge,
              unlockCost: parsedUnlockCost,
              recurringCost: parsedRecurringCost,
              recurringPeriod: parsedRecurringCost !== null ? slotRecurringPeriodInput : null,
              bonuses: cleanBonuses,
            }
          : s
      );
    } else {
      const newSlot: NutritionistSlot = {
        id: `nutri_slot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        slotNumber: sortedSlots.length + 1,
        name: cleanName,
        minAge: parsedMinAge,
        maxAge: parsedMaxAge,
        unlockCost: parsedUnlockCost,
        recurringCost: parsedRecurringCost,
        recurringPeriod: parsedRecurringCost !== null ? slotRecurringPeriodInput : null,
        bonuses: cleanBonuses,
        defaultPresetId: null,
      };
      updatedSlots = [...sortedSlots, newSlot];
    }

    const renumbered = updatedSlots.map((s, idx) => ({ ...s, slotNumber: idx + 1 }));

    const nextData: NutritionistData = {
      ...data,
      slots: renumbered,
    };

    const ok = await persistNutritionist(
      nextData,
      true,
      editingSlot
        ? t('nutritionist.toast.slotUpdated', { name: cleanName })
        : t('nutritionist.toast.slotAdded', { name: cleanName })
    );
    if (ok) {
      setIsSlotModalOpen(false);
    }
  };

  // Geser urutan slot naik/turun
  const handleMoveSlot = async (slotId: string, direction: 'UP' | 'DOWN') => {
    if (!data) return;
    const idx = sortedSlots.findIndex((s) => s.id === slotId);
    if (idx === -1) return;
    const targetIdx = direction === 'UP' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sortedSlots.length) return;

    const swapped = [...sortedSlots];
    const temp = swapped[idx];
    swapped[idx] = swapped[targetIdx];
    swapped[targetIdx] = temp;

    const renumbered = swapped.map((s, i) => ({
      ...s,
      slotNumber: i + 1,
    }));

    await persistNutritionist(
      {
        ...data,
        slots: renumbered,
      },
      true,
      t('nutritionist.toast.slotMoved', {
        name: temp.name,
        number: targetIdx + 1,
      })
    );
  };

  // Kembalikan 1 slot ke nilai awal (jika punya preset bawaan)
  const getMatchingDefaultPreset = (slot: NutritionistSlot): NutritionistSlot | null => {
    if (slot.defaultPresetId) {
      const byPreset = DEFAULT_NUTRITIONIST_SLOTS.find((d) => d.id === slot.defaultPresetId);
      if (byPreset) return byPreset;
    }
    const byId = DEFAULT_NUTRITIONIST_SLOTS.find((d) => d.id === slot.id);
    if (byId) return byId;
    return null;
  };

  // Execute confirmed action (Delete Slot, Reset Single Slot, Reset All Slots, Cancel Last Unlock)
  const handleExecuteConfirmAction = async () => {
    if (!data) return;

    if (confirmState.type === 'DELETE_SLOT' && confirmState.targetSlot) {
      const target = confirmState.targetSlot;
      const remaining = sortedSlots
        .filter((s) => s.id !== target.id)
        .map((s, idx) => ({ ...s, slotNumber: idx + 1 }));

      await persistNutritionist(
        {
          ...data,
          slots: remaining,
          // Riwayat pembukaan tetap utuh sesuai aturan!
        },
        true,
        t('nutritionist.toast.slotDeleted', { name: target.name })
      );
    } else if (confirmState.type === 'RESET_SINGLE_SLOT' && confirmState.targetSlot) {
      const target = confirmState.targetSlot;
      const preset = getMatchingDefaultPreset(target);
      if (!preset) return;

      const updatedSlots = sortedSlots.map((s) =>
        s.id === target.id
          ? {
              ...s,
              name: preset.name,
              minAge: preset.minAge,
              maxAge: preset.maxAge,
              unlockCost: preset.unlockCost,
              recurringCost: preset.recurringCost,
              recurringPeriod: preset.recurringPeriod,
              bonuses: JSON.parse(JSON.stringify(preset.bonuses)),
            }
          : s
      );

      // Jika sedang membuka modal edit slot itu, sinkronkan formnya juga
      if (isSlotModalOpen && editingSlot?.id === target.id) {
        setIsSlotModalOpen(false);
      }

      await persistNutritionist(
        {
          ...data,
          slots: updatedSlots,
        },
        true,
        t('nutritionist.toast.slotReset', { name: preset.name })
      );
    } else if (confirmState.type === 'RESET_ALL_SLOTS') {
      const resetSlots: NutritionistSlot[] = JSON.parse(JSON.stringify(DEFAULT_NUTRITIONIST_SLOTS));
      await persistNutritionist(
        {
          ...data,
          slots: resetSlots,
          // Riwayat pembukaan tidak diubah!
        },
        true,
        t('nutritionist.toast.allReset')
      );
    } else if (confirmState.type === 'CANCEL_LAST_UNLOCK') {
      if (data.unlockHistory.length === 0) return;
      const lastRecord = data.unlockHistory[data.unlockHistory.length - 1];
      const nextHistory = data.unlockHistory.slice(0, -1);

      await persistNutritionist(
        {
          ...data,
          unlockHistory: nextHistory,
        },
        true,
        t('nutritionist.toast.lastUnlockCancelled', { name: lastRecord.slotName })
      );
    }
  };

  // -------------------------------------------------------------
  // HANDLERS: Buka Slot (Unlock)
  // -------------------------------------------------------------
  const handleOpenUnlockModal = (slot: NutritionistSlot) => {
    setSlotToUnlock(slot);
    setUnlockViaWorldTourToken(false);
  };

  const handleConfirmUnlockSlot = async () => {
    if (!data || !slotToUnlock) return;

    const costPaid = unlockViaWorldTourToken ? 0 : slotToUnlock.unlockCost;
    const newRecord: NutritionistUnlockRecord = {
      id: `unlock_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      slotId: slotToUnlock.id,
      slotNumber: slotToUnlock.slotNumber,
      slotName: slotToUnlock.name,
      costPaid,
      bonusesSnapshot: JSON.parse(JSON.stringify(slotToUnlock.bonuses)),
      method: unlockViaWorldTourToken ? 'WORLD_TOUR_TOKEN' : 'PAID',
      seasonId: currentSeason.id,
      seasonYear: currentSeason.seasonYear,
      unlockedAt: new Date().toISOString(),
    };

    const ok = await persistNutritionist(
      {
        ...data,
        unlockHistory: [...data.unlockHistory, newRecord],
      },
      true,
      t('nutritionist.toast.slotUnlocked', {
        number: slotToUnlock.slotNumber,
        name: slotToUnlock.name,
      })
    );
    if (ok) {
      setSlotToUnlock(null);
    }
  };

  // -------------------------------------------------------------
  // CALCULATIONS: Panel "Awal Musim"
  // -------------------------------------------------------------
  const currentSeasonAppliedSet = useMemo(() => {
    const list = data?.appliedBySeason?.[currentSeason.id] || [];
    return new Set(list);
  }, [data?.appliedBySeason, currentSeason.id]);

  interface EvaluatedPlayerRow {
    player: Player;
    hasAge: boolean;
    resolvedAge: number | null;
    ageSource: 'BIRTH_DATE' | 'MANUAL_AGE' | 'NONE';
    birthDate: string | null;
    hasJoinedSeason: boolean;
    needsData: boolean;
    atClubOneSeason: boolean;
    applicableSlot: NutritionistSlot | null;
    bonusesText: string;
    isApplied: boolean;
  }

  const evaluatedPlayers = useMemo((): {
    readyRows: EvaluatedPlayerRow[];
    needsDataRows: EvaluatedPlayerRow[];
  } => {
    const filtered = players.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      return true;
    });

    const readyRows: EvaluatedPlayerRow[] = [];
    const needsDataRows: EvaluatedPlayerRow[] = [];

    for (const p of filtered) {
      const resolved = resolvePlayerAge(p, ageReferenceDate);
      const hasAge = resolved.age !== null;
      const hasJoinedSeason = Boolean(p.joinedSeason && p.joinedSeason.trim() !== '');
      const needsData = !hasAge || !hasJoinedSeason;

      if (needsData) {
        needsDataRows.push({
          player: p,
          hasAge,
          resolvedAge: resolved.age,
          ageSource: resolved.source,
          birthDate: resolved.birthDate,
          hasJoinedSeason,
          needsData: true,
          atClubOneSeason: false,
          applicableSlot: null,
          bonusesText: '-',
          isApplied: false,
        });
        continue;
      }

      const oneSeasonOk = isAtClubOneSeason(p.joinedSeason || '', currentSeason, seasons);
      const applicableSlot = oneSeasonOk
        ? findHighestApplicableSlot(resolved.age!, sortedSlots, unlockedSlotIds)
        : null;

      readyRows.push({
        player: p,
        hasAge: true,
        resolvedAge: resolved.age,
        ageSource: resolved.source,
        birthDate: resolved.birthDate,
        hasJoinedSeason: true,
        needsData: false,
        atClubOneSeason: oneSeasonOk,
        applicableSlot,
        bonusesText: applicableSlot ? formatBonusList(applicableSlot.bonuses) : '-',
        isApplied: currentSeasonAppliedSet.has(p.id),
      });
    }

    return { readyRows, needsDataRows };
  }, [
    players,
    categoryFilter,
    currentSeason,
    seasons,
    ageReferenceDate,
    sortedSlots,
    unlockedSlotIds,
    currentSeasonAppliedSet,
  ]);

  // Hitung ringkasan Awal Musim (hanya pemain yang berhak / memiliki slot berlaku)
  const seasonStats = useMemo(() => {
    const eligible = evaluatedPlayers.readyRows.filter((r) => r.atClubOneSeason && r.applicableSlot !== null);
    const applied = eligible.filter((r) => r.isApplied).length;
    return {
      eligibleCount: eligible.length,
      appliedCount: applied,
    };
  }, [evaluatedPlayers.readyRows]);

  const searchedReadyRows = useMemo(() => {
    const q = debouncedSeasonSearch.trim().toLowerCase();
    if (!q) return evaluatedPlayers.readyRows;
    return evaluatedPlayers.readyRows.filter((r) => {
      const bonusStr = r.bonusesText.toLowerCase();
      const slotStr = r.applicableSlot
        ? `slot ${r.applicableSlot.slotNumber} ${r.applicableSlot.name}`.toLowerCase()
        : '';
      return (
        r.player.name.toLowerCase().includes(q) ||
        r.player.position.toLowerCase().includes(q) ||
        bonusStr.includes(q) ||
        slotStr.includes(q)
      );
    });
  }, [evaluatedPlayers.readyRows, debouncedSeasonSearch]);

  useEffect(() => {
    setReadyVisibleCount(20);
  }, [categoryFilter, debouncedSeasonSearch, currentSeason.id]);

  // Toggle centang "Sudah diterapkan di game" per musim
  const handleTogglePlayerApplied = async (playerId: string) => {
    if (!data) return;
    const prevList = data.appliedBySeason?.[currentSeason.id] || [];
    const exists = prevList.includes(playerId);
    const nextList = exists ? prevList.filter((id) => id !== playerId) : [...prevList, playerId];

    const nextAppliedBySeason = {
      ...(data.appliedBySeason || {}),
      [currentSeason.id]: nextList,
    };

    await persistNutritionist(
      {
        ...data,
        appliedBySeason: nextAppliedBySeason,
      },
      false
    );
  };

  // Bersihkan centang "Sudah diterapkan" untuk pemain yang terdampak perubahan slot
  const handleUncheckAffectedPlayers = async () => {
    if (!data || appliedWarnings.length === 0) return;
    const affectedIds = new Set(appliedWarnings.map((w) => w.playerId));
    const prevList = data.appliedBySeason?.[currentSeason.id] || [];
    const nextList = prevList.filter((id) => !affectedIds.has(id));

    const ok = await persistNutritionist(
      {
        ...data,
        appliedBySeason: {
          ...(data.appliedBySeason || {}),
          [currentSeason.id]: nextList,
        },
      },
      false,
      t('nutritionist.toast.affectedReset')
    );
    if (ok) {
      setAppliedWarnings([]);
    }
  };

  // Salin daftar bonus Awal Musim sebagai teks
  const handleCopySeasonBonuses = () => {
    const eligible = evaluatedPlayers.readyRows.filter(
      (r) => r.atClubOneSeason && r.applicableSlot !== null
    );

    const lines: string[] = [
      t('nutritionist.copy.header', {
        season: currentSeason.seasonYear,
        club: currentSave.club,
      }),
      t('nutritionist.copy.ageReference', {
        date: formatBirthDateDisplay(ageReferenceDate, t),
      }),
    ];

    if (eligible.length === 0) {
      lines.push(t('nutritionist.copy.noEligible'));
    } else {
      eligible.forEach((row) => {
        const slot = row.applicableSlot!;
        const catLabel = getCategoryLabel(row.player.category);
        const statusMark = row.isApplied
          ? t('nutritionist.copy.appliedMark')
          : t('nutritionist.copy.notAppliedMark');
        const agePart =
          row.ageSource === 'MANUAL_AGE'
            ? t('nutritionist.copy.ageManual', { age: row.resolvedAge ?? '' })
            : t('nutritionist.copy.age', { age: row.resolvedAge ?? '' });
        lines.push(
          t('nutritionist.copy.row', {
            name: row.player.name,
            age: agePart,
            category: catLabel,
            season: row.player.joinedSeason ?? '',
            number: slot.slotNumber,
            slot: slot.name,
            bonuses: row.bonusesText,
            status: statusMark,
          })
        );
      });
    }

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    });
  };

  const getCategoryLabel = (cat: PlayerCategory) => {
    if (cat === 'FIRST_TEAM') return t('nutritionist.category.firstTeam');
    if (cat === 'U21') return t('nutritionist.category.u21');
    return t('nutritionist.category.academy');
  };

  if (loading) {
    return <WorkspaceSkeleton label={t('nutritionist.view.loading')} />;
  }

  const visibleReadyRows = searchedReadyRows.slice(0, readyVisibleCount);
  const unlockHistoryList = data?.unlockHistory || [];
  const visibleUnlockHistory = unlockHistoryList.slice(0, historyVisibleCount);

  const unlockedCount = sortedSlots.filter((s) => unlockedSlotIds.has(s.id)).length;
  const nutriCell = isNutriCompact ? 'py-2 px-3' : 'py-3 px-4';
  const nutriCellTight = isNutriCompact ? 'py-2 px-2.5' : 'py-3 px-3';

  return (
    <div className="space-y-6">
      <PageHeroBand
        moduleGroup="facilities"
        icon={<HeartPulse className="w-5 h-5" />}
        eyebrow={t('nutritionist.view.eyebrow', { save: currentSave.name })}
        title={t('nutritionist.view.title')}
        subtitle={t('nutritionist.view.subtitle', { season: currentSeason.seasonYear })}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <AppButton
              type="button"
              variant="primary"
              size="md"
              onClick={handleOpenAddSlot}
            >
              <Plus className="w-4 h-4" />
              <span>{t('nutritionist.view.addSlot')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant="outline"
              size="md"
              onClick={() =>
                setConfirmState({
                  isOpen: true,
                  type: 'RESET_ALL_SLOTS',
                  targetSlot: null,
                  title: t('nutritionist.view.resetAllTitle'),
                  message: t('nutritionist.view.resetAllMessage'),
                  confirmLabel: t('nutritionist.view.resetAllConfirm'),
                  isDestructive: true,
                })
              }
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>{t('nutritionist.view.resetAllButton')}</span>
            </AppButton>
          </div>
        }
        stats={[
          {
            label: t('nutritionist.view.statUnlocked'),
            value: `${unlockedCount} / ${sortedSlots.length}`,
            numericValue: unlockedCount,
            formatValue: (v) => `${Math.round(v)} / ${sortedSlots.length}`,
            hint: t('nutritionist.view.statUnlockedHint'),
            icon: <Unlock className="w-4 h-4" />,
            tone: 'accent',
          },
          {
            label: t('nutritionist.view.statSpend'),
            value: formatEuro(totalExpenditureFromHistory),
            numericValue: totalExpenditureFromHistory,
            formatValue: (v) => formatEuro(v),
            hint: t('nutritionist.view.statSpendHint'),
            icon: <Coins className="w-4 h-4" />,
            tone: 'warning',
          },
          {
            label: t('nutritionist.view.statSeasonStart', {
              season: currentSeason.seasonYear,
            }),
            value: `${seasonStats.appliedCount} / ${seasonStats.eligibleCount}`,
            numericValue: seasonStats.appliedCount,
            formatValue: (v) => `${Math.round(v)} / ${seasonStats.eligibleCount}`,
            hint: t('nutritionist.view.statSeasonStartHint'),
            icon: <Users className="w-4 h-4" />,
            tone:
              seasonStats.eligibleCount > 0 && seasonStats.appliedCount === seasonStats.eligibleCount
                ? 'success'
                : 'default',
          },
        ]}
        belowStats={
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--app-text-secondary)] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-teal-500" />
                  <span>{t('nutritionist.view.recurringEstimate')}</span>
                </span>
                <span className="font-mono font-bold text-[var(--app-text)] tabular-nums">
                  {recurringEstimate.hasRecurring
                    ? t('nutritionist.view.perYearEstimate', {
                        amount: formatEuro(recurringEstimate.combinedAnnualEstimate),
                      })
                    : t('nutritionist.view.none')}
                </span>
              </div>
              <p className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                {recurringEstimate.hasRecurring
                  ? [
                      recurringEstimate.monthlyTotal > 0
                        ? t('nutritionist.view.perMonth', {
                            amount: formatEuro(recurringEstimate.monthlyTotal),
                          })
                        : null,
                      recurringEstimate.yearlyTotal > 0
                        ? t('nutritionist.view.perYear', {
                            amount: formatEuro(recurringEstimate.yearlyTotal),
                          })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')
                  : t('nutritionist.view.recurringHint')}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] flex flex-col justify-center">
              <AnimatedProgressBar
                value={seasonStats.appliedCount}
                max={Math.max(1, seasonStats.eligibleCount)}
                tone={
                  seasonStats.eligibleCount > 0 && seasonStats.appliedCount === seasonStats.eligibleCount
                    ? 'success'
                    : 'teal'
                }
                label={t('nutritionist.view.progressLabel', {
                  season: currentSeason.seasonYear,
                })}
                rightLabel={
                  seasonStats.eligibleCount > 0
                    ? `${Math.round((seasonStats.appliedCount / seasonStats.eligibleCount) * 100)}%`
                    : '0%'
                }
              />
            </div>
          </div>
        }
      />

      {/* Feedback Alerts */}
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4 shrink-0" />}
          title={t('nutritionist.view.errorTitle')}
          action={
            <button
              type="button"
              onClick={() => setError(null)}
              className="p-1 text-rose-700 dark:text-rose-300 hover:opacity-80 cursor-pointer"
              aria-label={t('nutritionist.view.closeError')}
            >
              <X className="w-4 h-4" />
            </button>
          }
        >
          <span className="font-mono text-xs break-words block">{error}</span>
        </AppAlert>
      )}

      {successMsg && (
        <div className="app-toast-in">
          <AppAlert tone="success" icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}>
            <span className="font-medium">{successMsg}</span>
          </AppAlert>
        </div>
      )}

      {/* ============================================================== */}
      {/* BAGIAN 1: DAFTAR KARTU SLOT NUTRITIONIST                       */}
      {/* ============================================================== */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
            <span>{t('nutritionist.view.slotsTitle')}</span>
          </h2>
          <span className="text-[11px] text-[var(--app-text-muted)]">
            {t('nutritionist.view.slotsNote')}
          </span>
        </div>

        {sortedSlots.length === 0 ? (
          <AppEmptyState
            icon={<Sparkles className="w-7 h-7" />}
            title={t('nutritionist.view.noSlotsTitle')}
            description={t('nutritionist.view.noSlotsDescription')}
            action={
              <AppButton type="button" variant="primary" size="md" onClick={handleOpenAddSlot}>
                <Plus className="w-4 h-4" />
                <span>{t('nutritionist.view.addNewSlot')}</span>
              </AppButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedSlots.map((slot, index) => {
              const isUnlocked = unlockedSlotIds.has(slot.id);
              const isNext = !isUnlocked && nextUnlockableSlotId === slot.id;
              const unlockRecord = data?.unlockHistory.find((r) => r.slotId === slot.id) || null;
              const hasDefaultPreset = Boolean(getMatchingDefaultPreset(slot));

              const slotMenuItems = [
                ...(index > 0
                  ? [
                      {
                        id: 'up',
                        label: t('nutritionist.view.menuMoveUp'),
                        icon: <ArrowUp className="w-3.5 h-3.5" />,
                        onClick: () => handleMoveSlot(slot.id, 'UP'),
                        disabled: saving,
                      },
                    ]
                  : []),
                ...(index < sortedSlots.length - 1
                  ? [
                      {
                        id: 'down',
                        label: t('nutritionist.view.menuMoveDown'),
                        icon: <ArrowDown className="w-3.5 h-3.5" />,
                        onClick: () => handleMoveSlot(slot.id, 'DOWN'),
                        disabled: saving,
                      },
                    ]
                  : []),
                {
                  id: 'edit',
                  label: t('nutritionist.view.menuEdit'),
                  icon: <Edit2 className="w-3.5 h-3.5" />,
                  onClick: () => handleOpenEditSlot(slot),
                },
                ...(hasDefaultPreset
                  ? [
                      {
                        id: 'reset',
                        label: t('nutritionist.view.menuReset'),
                        icon: <RotateCcw className="w-3.5 h-3.5" />,
                        onClick: () =>
                          setConfirmState({
                            isOpen: true,
                            type: 'RESET_SINGLE_SLOT',
                            targetSlot: slot,
                            title: t('nutritionist.view.resetSlotTitle', { name: slot.name }),
                            message: t('nutritionist.view.resetSlotMessage'),
                            confirmLabel: t('nutritionist.view.resetSlotConfirm'),
                            isDestructive: false,
                          }),
                      },
                    ]
                  : []),
                {
                  id: 'delete',
                  label: t('nutritionist.view.menuDelete'),
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  destructive: true,
                  onClick: () =>
                    setConfirmState({
                      isOpen: true,
                      type: 'DELETE_SLOT',
                      targetSlot: slot,
                      title: t('nutritionist.view.deleteSlotTitle', { name: slot.name }),
                      message: t('nutritionist.view.deleteSlotMessage'),
                      confirmLabel: t('nutritionist.view.deleteSlotConfirm'),
                      isDestructive: true,
                    }),
                },
              ];

              return (
                <StaggerItem
                  key={slot.id}
                  index={index}
                  className={`${APP_CARD_INTERACTIVE_CLS} p-4 flex flex-col justify-between gap-3.5 ${
                    isUnlocked
                      ? 'border-emerald-500/45'
                      : isNext
                      ? 'border-amber-500/45'
                      : 'opacity-90'
                  }`}
                >
                  {/* Top Header */}
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-extrabold text-[var(--app-text)] flex items-center justify-center shrink-0 tabular-nums">
                          #{slot.slotNumber}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[var(--app-text)] truncate" title={slot.name}>
                            {slot.name}
                          </h3>
                          <span className="text-[11px] text-[var(--app-text-muted)] block">
                            {formatAgeRange(t, slot.minAge, slot.maxAge)}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <StatusBadge
                        tone={isUnlocked ? 'success' : isNext ? 'warning' : 'neutral'}
                        icon={
                          isUnlocked ? (
                            <Unlock className="w-3 h-3" />
                          ) : isNext ? (
                            <Sparkles className="w-3 h-3" />
                          ) : (
                            <Lock className="w-3 h-3" />
                          )
                        }
                        className="shrink-0"
                      >
                        {isUnlocked
                          ? t('nutritionist.view.statusUnlocked')
                          : isNext
                          ? t('nutritionist.view.statusNext')
                          : t('nutritionist.view.statusLocked')}
                      </StatusBadge>
                    </div>

                    {/* Biaya Buka & Biaya Berkala */}
                    <div className="p-2.5 rounded-xl bg-[var(--app-surface-2)]/80 border border-[var(--app-border)] space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--app-text-muted)]">
                          {t('nutritionist.view.unlockCostLabel')}
                        </span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                          {formatEuro(slot.unlockCost)}
                        </span>
                      </div>
                      {slot.recurringCost !== null && slot.recurringCost > 0 && (
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-[var(--app-text-muted)]">
                            {t('nutritionist.view.recurringCostLabel')}
                          </span>
                          <span className="font-mono font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                            {formatEuro(slot.recurringCost)} /{' '}
                            {slot.recurringPeriod === 'YEARLY'
                              ? t('nutritionist.view.periodYear')
                              : t('nutritionist.view.periodMonth')}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Daftar Bonus */}
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block mb-1.5">
                        {t('nutritionist.view.bonusAttributes')}
                      </span>
                      {slot.bonuses.length === 0 ? (
                        <span className="text-xs text-[var(--app-text-muted)] italic">
                          {t('nutritionist.view.noBonuses')}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {slot.bonuses.map((b) => (
                            <span
                              key={b.id}
                              className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold tabular-nums"
                            >
                              {b.attribute} {b.value >= 0 ? `+${b.value}` : b.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Info jika sudah dibuka */}
                    {isUnlocked && unlockRecord && (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5 tabular-nums">
                        {t('nutritionist.view.unlockedInSeason', {
                          season: unlockRecord.seasonYear,
                        })}{' '}
                        •{' '}
                        {unlockRecord.method === 'WORLD_TOUR_TOKEN'
                          ? t('nutritionist.view.freeWorldTour')
                          : t('nutritionist.view.paid', {
                              amount: formatEuro(unlockRecord.costPaid),
                            })}
                      </div>
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="pt-2.5 border-t border-[var(--app-border)] flex items-center justify-between gap-2">
                    <div className="hidden md:flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0 || saving}
                        onClick={() => handleMoveSlot(slot.id, 'UP')}
                        title={t('nutritionist.view.moveUpTitle')}
                        className="p-2 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === sortedSlots.length - 1 || saving}
                        onClick={() => handleMoveSlot(slot.id, 'DOWN')}
                        title={t('nutritionist.view.moveDownTitle')}
                        className="p-2 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditSlot(slot)}
                        title={t('nutritionist.view.menuEdit')}
                        className="p-2 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--club-accent-text)] cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {hasDefaultPreset && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              isOpen: true,
                              type: 'RESET_SINGLE_SLOT',
                              targetSlot: slot,
                              title: t('nutritionist.view.resetSlotTitle', { name: slot.name }),
                              message: t('nutritionist.view.resetSlotMessage'),
                              confirmLabel: t('nutritionist.view.resetSlotConfirm'),
                              isDestructive: false,
                            })
                          }
                          title={t('nutritionist.view.resetTooltip')}
                          className="p-2 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-amber-500 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            isOpen: true,
                            type: 'DELETE_SLOT',
                            targetSlot: slot,
                            title: t('nutritionist.view.deleteSlotTitle', { name: slot.name }),
                            message: t('nutritionist.view.deleteSlotMessage'),
                            confirmLabel: t('nutritionist.view.deleteSlotConfirm'),
                            isDestructive: true,
                          })
                        }
                        title={t('nutritionist.view.deleteTooltip')}
                        className="p-2 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="md:hidden">
                      <ResponsiveActionMenu
                        items={slotMenuItems}
                        ariaLabel={t('nutritionist.view.slotActionsAria', { name: slot.name })}
                      />
                    </div>

                    {isNext && (
                      <AppButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenUnlockModal(slot)}
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>{t('nutritionist.view.unlockSlot')}</span>
                      </AppButton>
                    )}

                    {!isUnlocked && !isNext && (
                      <span className="text-[11px] text-[var(--app-text-muted)] italic">
                        {t('nutritionist.view.unlockFirst', { number: slot.slotNumber - 1 })}
                      </span>
                    )}
                  </div>
                </StaggerItem>
              );
            })}
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* BAGIAN 2: PANEL "AWAL MUSIM"                                   */}
      {/* ============================================================== */}
      <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[var(--app-text)] flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
              <span>
                {t('nutritionist.panel.title', { season: currentSeason.seasonYear })}
              </span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)] mt-0.5 break-words">
              {t('nutritionist.panel.criteriaPrefix')}
              <strong className="text-[var(--app-text)] tabular-nums">
                {formatBirthDateDisplay(ageReferenceDate, t)}
              </strong>
              {t('nutritionist.panel.criteriaSuffix')}
              <code className="text-[var(--app-text-secondary)]">
                {t('nutritionist.panel.criteriaJoined', {
                  season: currentSeason.seasonYear,
                })}
              </code>
              ).
            </p>
          </div>

          <AppButton
            type="button"
            variant="outline"
            size="md"
            onClick={handleCopySeasonBonuses}
            className="shrink-0 self-start sm:self-auto"
          >
            {copiedText ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  {t('nutritionist.panel.copied')}
                </span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>{t('nutritionist.panel.copyAsText')}</span>
              </>
            )}
          </AppButton>
        </div>

        {/* Catatan bahwa aplikasi hanya mencatat & menghitung */}
        <AppAlert tone="info" icon={<Info className="w-4 h-4 shrink-0" />}>
          {t('nutritionist.panel.info')}
        </AppAlert>

        {/* Peringatan jika perubahan slot memengaruhi pemain "Sudah diterapkan" */}
        {appliedWarnings.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/45 text-xs space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <h3 className="font-bold text-amber-800 dark:text-amber-300 break-words">
                    {t('nutritionist.panel.warningsTitle', {
                      count: appliedWarnings.length,
                    })}
                  </h3>
                  <p className="text-amber-800/80 dark:text-amber-200/80 mt-0.5 break-words">
                    {t('nutritionist.panel.warningsDescription')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAppliedWarnings([])}
                className="text-amber-700 dark:text-amber-300 hover:opacity-75 p-1 cursor-pointer shrink-0"
                title={t('nutritionist.panel.closeWarning')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto sm:pl-6">
              {appliedWarnings.map((w) => (
                <div
                  key={w.playerId}
                  className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-amber-500/35 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                >
                  <span className="font-bold text-[var(--app-text)]">{w.playerName}</span>
                  <span className="text-[var(--app-text-secondary)] break-words">
                    <span className="line-through text-[var(--app-text-muted)] mr-1.5">{w.prevLabel}</span>
                    → <strong className="text-emerald-700 dark:text-emerald-300">{w.nextLabel}</strong>
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:pl-6 pt-1">
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleUncheckAffectedPlayers}
              >
                {t('nutritionist.panel.uncheckAffected')}
              </AppButton>
              <AppButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAppliedWarnings([])}
              >
                {t('nutritionist.panel.leaveAsIs')}
              </AppButton>
            </div>
          </div>
        )}

        {/* Pencarian + Filter Kategori + Kolom */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={seasonSearch}
              onChange={(e) => setSeasonSearch(e.target.value)}
              placeholder={t('nutritionist.panel.searchPlaceholder')}
              className={`${APP_INPUT_CLS} pl-8`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ResponsiveFilterControls
              activeFilterCount={categoryFilter !== 'ALL' ? 1 : 0}
              onResetFilters={() => setCategoryFilter('ALL')}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'ALL', label: t('nutritionist.panel.filterAll'), count: players.length },
                  { key: 'FIRST_TEAM', label: t('nutritionist.category.firstTeam'), count: players.filter((p) => p.category === 'FIRST_TEAM').length },
                  { key: 'U21', label: t('nutritionist.category.u21'), count: players.filter((p) => p.category === 'U21').length },
                  { key: 'ACADEMY', label: t('nutritionist.category.academy'), count: players.filter((p) => p.category === 'ACADEMY').length },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCategoryFilter(tab.key as any)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 border ${
                      categoryFilter === tab.key
                        ? 'bg-[var(--club-primary)] text-[var(--club-primary-text)] border-[var(--club-primary)]'
                        : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] border-[var(--app-border)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        categoryFilter === tab.key
                          ? 'bg-black/20 font-bold'
                          : 'bg-[var(--app-surface)] text-[var(--app-text-muted)]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
            </ResponsiveFilterControls>

            <div className="hidden md:flex items-center gap-2">
              <TableDensityControl density={nutriDensity} onChange={setNutriDensity} />
              <ColumnVisibilityControl
                columns={SEASON_COLUMNS}
                isVisible={seasonCols.isVisible}
                onToggle={seasonCols.toggleColumn}
                onReset={seasonCols.resetColumns}
                hiddenCount={seasonCols.hiddenCount}
              />
            </div>
          </div>
        </div>

        {/* Daftar Awal Musim (Mobile Cards + Desktop Table) */}
        {searchedReadyRows.length === 0 ? (
          <AppEmptyState
            icon={<Users className="w-7 h-7" />}
            title={
              players.length === 0
                ? t('nutritionist.panel.emptyNoPlayers', {
                    season: currentSeason.seasonYear,
                  })
                : t('nutritionist.panel.emptyNoMatch')
            }
            description={t('nutritionist.panel.emptyDescription')}
          />
        ) : (
          <>
            {/* Mobile Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {visibleReadyRows.map((row, idx) => {
                const p = row.player;
                const canApply = row.atClubOneSeason && row.applicableSlot !== null;

                return (
                  <StaggerItem
                    key={p.id}
                    index={idx}
                    className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                      row.isApplied && canApply
                        ? 'bg-emerald-500/5 border-emerald-500/35'
                        : 'bg-[var(--app-surface-2)]/60 border-[var(--app-border)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <PlayerAvatar name={p.name} size="sm" className="mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-[var(--app-text)] truncate" title={p.name}>
                              {p.name}
                            </span>
                            <PlayerNameBadges
                              player={p}
                              currentSeason={currentSeason}
                              allSeasons={seasons}
                            />
                          </div>
                          <div className="text-xs text-[var(--app-text-muted)] flex items-center gap-1.5 mt-0.5 tabular-nums flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-secondary)] font-mono text-[10px]">
                              {p.position}
                            </span>
                            <span>{getCategoryLabel(p.category)}</span>
                            <span>
                              · {t('nutritionist.panel.yearsShort', { age: row.resolvedAge ?? '' })}
                            </span>
                            <span>
                              · {t('nutritionist.panel.joinedLabel', { season: p.joinedSeason ?? '' })}
                            </span>
                          </div>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-xs font-semibold cursor-pointer shrink-0 select-none">
                        <input
                          type="checkbox"
                          disabled={!canApply || saving}
                          checked={row.isApplied}
                          onChange={() => handleTogglePlayerApplied(p.id)}
                          className="w-4 h-4 rounded accent-emerald-500 cursor-pointer disabled:opacity-30"
                        />
                        <span className="text-[11px] text-[var(--app-text-secondary)]">
                          {row.isApplied
                            ? t('nutritionist.panel.appliedShort')
                            : t('nutritionist.panel.apply')}
                        </span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {!row.atClubOneSeason ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                          {t('nutritionist.panel.lessThanOneSeason')}
                        </span>
                      ) : row.applicableSlot ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 tabular-nums">
                          {t('nutritionist.panel.slotBadge', {
                            number: row.applicableSlot.slotNumber,
                            name: row.applicableSlot.name,
                          })}
                        </span>
                      ) : (
                        <span className="text-[var(--app-text-muted)] italic text-[11px]">
                          {t('nutritionist.panel.noMatchingSlot')}
                        </span>
                      )}
                    </div>

                    {row.applicableSlot && row.applicableSlot.bonuses.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {row.applicableSlot.bonuses.map((b) => (
                          <span
                            key={b.id}
                            className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] tabular-nums"
                          >
                            {b.attribute} {b.value >= 0 ? `+${b.value}` : b.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </StaggerItem>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className={nutriCell}>{t('nutritionist.columns.player')}</th>
                    {seasonCols.isVisible('age') && (
                      <th className={nutriCellTight}>{t('nutritionist.columns.age')}</th>
                    )}
                    {seasonCols.isVisible('joined') && (
                      <th className={nutriCellTight}>{t('nutritionist.columns.joinedSeason')}</th>
                    )}
                    {seasonCols.isVisible('slot') && (
                      <th className={nutriCellTight}>{t('nutritionist.columns.applicableSlot')}</th>
                    )}
                    {seasonCols.isVisible('bonuses') && (
                      <th className={nutriCell}>{t('nutritionist.panel.bonusesToApply')}</th>
                    )}
                    <th className={`${nutriCell} text-center`}>
                      {t('nutritionist.panel.tableAppliedHeader')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                  {visibleReadyRows.map((row) => {
                    const p = row.player;
                    const canApply = row.atClubOneSeason && row.applicableSlot !== null;

                    return (
                      <tr
                        key={p.id}
                        className={`transition-colors ${
                          row.isApplied && canApply
                            ? 'bg-emerald-500/5'
                            : 'hover:bg-[var(--app-surface-hover)]'
                        }`}
                      >
                        <td className={nutriCell}>
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar name={p.name} size="xs" />
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--app-text)] flex items-center gap-2 flex-wrap">
                                <span>{p.name}</span>
                                <PlayerNameBadges
                                  player={p}
                                  currentSeason={currentSeason}
                                  allSeasons={seasons}
                                />
                              </div>
                              <div className="text-[10px] text-[var(--app-text-muted)] flex items-center gap-1.5 mt-0.5">
                                <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text-secondary)] font-mono">
                                  {p.position}
                                </span>
                                <span>{getCategoryLabel(p.category)}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {seasonCols.isVisible('age') && (
                          <td className={`${nutriCellTight} font-medium tabular-nums`}>
                            {row.ageSource === 'BIRTH_DATE' && row.birthDate ? (
                              <span
                                title={t('nutritionist.panel.birthDateTitle', {
                                  date: formatBirthDateDisplay(row.birthDate, t),
                                  iso: row.birthDate,
                                })}
                                className="cursor-help border-b border-dotted border-[var(--app-border)]"
                              >
                                {t('nutritionist.panel.yearsShort', { age: row.resolvedAge ?? '' })}
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 flex-wrap">
                                <span>
                                  {t('nutritionist.panel.yearsShort', {
                                    age: row.resolvedAge ?? '',
                                  })}
                                </span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border border-[var(--app-border)]">
                                  {t('nutritionist.panel.manualAge')}
                                </span>
                              </div>
                            )}
                          </td>
                        )}

                        {seasonCols.isVisible('joined') && (
                          <td className={`${nutriCellTight} font-medium tabular-nums`}>
                            {p.joinedSeason}
                          </td>
                        )}

                        {seasonCols.isVisible('slot') && (
                          <td className={nutriCellTight}>
                            {!row.atClubOneSeason ? (
                              <StatusBadge tone="warning">
                                {t('nutritionist.panel.lessThanOneSeason')}
                              </StatusBadge>
                            ) : row.applicableSlot ? (
                              <StatusBadge tone="success">
                                {t('nutritionist.panel.slotBadge', {
                                  number: row.applicableSlot.slotNumber,
                                  name: row.applicableSlot.name,
                                })}
                              </StatusBadge>
                            ) : (
                              <span className="text-[var(--app-text-muted)] italic text-[11px]">
                                {t('nutritionist.panel.noMatchingSlot')}
                              </span>
                            )}
                          </td>
                        )}

                        {seasonCols.isVisible('bonuses') && (
                          <td className={nutriCell}>
                            {row.applicableSlot ? (
                              <div className="flex flex-wrap gap-1">
                                {row.applicableSlot.bonuses.length === 0 ? (
                                  <span className="text-[var(--app-text-muted)]">-</span>
                                ) : (
                                  row.applicableSlot.bonuses.map((b) => (
                                    <span
                                      key={b.id}
                                      className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] tabular-nums"
                                    >
                                      {b.attribute} {b.value >= 0 ? `+${b.value}` : b.value}
                                    </span>
                                  ))
                                )}
                              </div>
                            ) : (
                              <span className="text-[var(--app-text-muted)]">-</span>
                            )}
                          </td>
                        )}

                        <td className={`${nutriCell} text-center`}>
                          <input
                            type="checkbox"
                            disabled={!canApply || saving}
                            checked={row.isApplied}
                            onChange={() => handleTogglePlayerApplied(p.id)}
                            title={
                              canApply
                                ? t('nutritionist.panel.checkboxAppliedTitle')
                                : t('nutritionist.panel.checkboxDisabledTitle')
                            }
                            className="w-4 h-4 rounded accent-emerald-500 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollableTableContainer>

            <LoadMoreControls
              totalCount={searchedReadyRows.length}
              visibleCount={visibleReadyRows.length}
              step={20}
              onLoadMore={() => setReadyVisibleCount((prev) => prev + 20)}
              itemLabel={t('nutritionist.panel.itemPlayers')}
            />
          </>
        )}

        {/* Bagian Terpisah: Pemain "Perlu data" */}
        {evaluatedPlayers.needsDataRows.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                  {t('nutritionist.panel.needsDataTitle', {
                    count: evaluatedPlayers.needsDataRows.length,
                  })}
                </h3>
              </div>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                {t('nutritionist.panel.needsDataHint')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {evaluatedPlayers.needsDataRows.map((row) => {
                const p = row.player;
                const missingParts: string[] = [];
                if (!row.hasAge) missingParts.push(t('nutritionist.panel.missingBirthDate'));
                if (!row.hasJoinedSeason) missingParts.push(t('nutritionist.panel.missingJoined'));

                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[var(--app-text)] truncate" title={p.name}>
                          {p.name}
                        </span>
                        <PlayerNameBadges
                          player={p}
                          currentSeason={currentSeason}
                          allSeasons={seasons}
                        />
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold shrink-0">
                          {t('nutritionist.panel.needsDataBadge')}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                        {t('nutritionist.panel.missingSummary', {
                          category: getCategoryLabel(p.category),
                          missing: missingParts.join(', '),
                        })}
                      </div>
                    </div>

                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onEditPlayer(p)}
                      className="shrink-0"
                    >
                      {t('nutritionist.panel.complete')}
                    </AppButton>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* BAGIAN 3: RIWAYAT PEMBUKAAN SLOT                               */}
      {/* ============================================================== */}
      <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
          <div>
            <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
              <History className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>{t('nutritionist.history.title')}</span>
            </h2>
            <p className="text-xs text-[var(--app-text-muted)] mt-0.5">
              {t('nutritionist.history.description')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {unlockHistoryList.length > 0 && (
              <div className="hidden md:flex items-center gap-2">
                <TableDensityControl density={nutriDensity} onChange={setNutriDensity} />
                <ColumnVisibilityControl
                  columns={UNLOCK_COLUMNS}
                  isVisible={unlockCols.isVisible}
                  onToggle={unlockCols.toggleColumn}
                  onReset={unlockCols.resetColumns}
                  hiddenCount={unlockCols.hiddenCount}
                />
              </div>
            )}

            {data && data.unlockHistory.length > 0 && (
              <AppButton
                type="button"
                variant="danger"
                size="sm"
                onClick={() => {
                  const last = data.unlockHistory[data.unlockHistory.length - 1];
                  setConfirmState({
                    isOpen: true,
                    type: 'CANCEL_LAST_UNLOCK',
                    title: t('nutritionist.history.cancelLastTitle'),
                    message: t('nutritionist.history.cancelLastMessage', {
                      number: last.slotNumber,
                      name: last.slotName,
                      cost: formatEuro(last.costPaid),
                    }),
                    confirmLabel: t('nutritionist.history.cancelLastConfirm'),
                    isDestructive: true,
                  });
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('nutritionist.history.cancelLastButton')}</span>
              </AppButton>
            )}
          </div>
        </div>

        {unlockHistoryList.length === 0 ? (
          <AppEmptyState
            icon={<History className="w-7 h-7" />}
            title={t('nutritionist.history.emptyTitle')}
            description={t('nutritionist.history.emptyDescription')}
          />
        ) : (
          <>
            {/* Mobile Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {visibleUnlockHistory.map((rec, idx) => (
                <StaggerItem
                  key={rec.id}
                  index={idx}
                  className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/60 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[var(--app-text)] truncate">
                        {t('nutritionist.panel.slotBadge', {
                          number: rec.slotNumber,
                          name: rec.slotName,
                        })}
                      </div>
                      <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums mt-0.5">
                        {t('nutritionist.history.seasonLabel', {
                          season: rec.seasonYear || '-',
                        })}{' '}
                        ·{' '}
                        {formatDate(rec.unlockedAt)}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-xs text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
                      {formatEuro(rec.costPaid)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge tone={rec.method === 'WORLD_TOUR_TOKEN' ? 'info' : 'neutral'}>
                      {rec.method === 'WORLD_TOUR_TOKEN'
                        ? t('nutritionist.history.methodToken')
                        : t('nutritionist.history.methodPaid')}
                    </StatusBadge>
                    {rec.bonusesSnapshot.map((b) => (
                      <span
                        key={b.id}
                        className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold tabular-nums"
                      >
                        {b.attribute} +{b.value}
                      </span>
                    ))}
                  </div>
                </StaggerItem>
              ))}
            </div>

            {/* Desktop Table (>= 768px) */}
            <ScrollableTableContainer className="hidden md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className={nutriCell}>{t('nutritionist.columns.slotAtUnlock')}</th>
                    {unlockCols.isVisible('cost') && (
                      <th className={nutriCellTight}>{t('nutritionist.columns.costPaid')}</th>
                    )}
                    {unlockCols.isVisible('bonuses') && (
                      <th className={nutriCell}>{t('nutritionist.columns.bonusesThen')}</th>
                    )}
                    {unlockCols.isVisible('method') && (
                      <th className={nutriCellTight}>{t('nutritionist.columns.method')}</th>
                    )}
                    {unlockCols.isVisible('season') && (
                      <th className={nutriCellTight}>{t('nutritionist.columns.season')}</th>
                    )}
                    {unlockCols.isVisible('date') && (
                      <th className={nutriCell}>{t('nutritionist.columns.date')}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                  {visibleUnlockHistory.map((rec) => (
                    <tr key={rec.id} className="hover:bg-[var(--app-surface-hover)] transition-colors">
                      <td className={`${nutriCell} font-bold text-[var(--app-text)] tabular-nums`}>
                        {t('nutritionist.panel.slotBadge', {
                          number: rec.slotNumber,
                          name: rec.slotName,
                        })}
                      </td>
                      {unlockCols.isVisible('cost') && (
                        <td className={`${nutriCellTight} font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums`}>
                          {formatEuro(rec.costPaid)}
                        </td>
                      )}
                      {unlockCols.isVisible('bonuses') && (
                        <td className={nutriCell}>
                          <div className="flex flex-wrap gap-1">
                            {rec.bonusesSnapshot.map((b) => (
                              <span
                                key={b.id}
                                className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold tabular-nums"
                              >
                                {b.attribute} +{b.value}
                              </span>
                            ))}
                          </div>
                        </td>
                      )}
                      {unlockCols.isVisible('method') && (
                        <td className={nutriCellTight}>
                          <StatusBadge tone={rec.method === 'WORLD_TOUR_TOKEN' ? 'info' : 'neutral'}>
                            {rec.method === 'WORLD_TOUR_TOKEN'
                              ? t('nutritionist.history.methodToken')
                              : t('nutritionist.history.methodPaid')}
                          </StatusBadge>
                        </td>
                      )}
                      {unlockCols.isVisible('season') && (
                        <td className={`${nutriCellTight} tabular-nums`}>{rec.seasonYear || '-'}</td>
                      )}
                      {unlockCols.isVisible('date') && (
                        <td className={`${nutriCell} text-[var(--app-text-muted)] tabular-nums`}>
                          {formatDate(rec.unlockedAt)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollableTableContainer>

            <LoadMoreControls
              totalCount={unlockHistoryList.length}
              visibleCount={visibleUnlockHistory.length}
              step={20}
              onLoadMore={() => setHistoryVisibleCount((prev) => prev + 20)}
              itemLabel={t('nutritionist.history.itemHistory')}
            />
          </>
        )}
      </div>

      {/* ============================================================== */}
      {/* MODAL 1: TAMBAH / EDIT SLOT NUTRITIONIST                       */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={isSlotModalOpen}
        onClose={() => setIsSlotModalOpen(false)}
        title={
          editingSlot
            ? t('nutritionist.modal.editTitle', {
                number: editingSlot.slotNumber,
                name: editingSlot.name,
              })
            : t('nutritionist.modal.addTitle', { number: sortedSlots.length + 1 })
        }
        icon={<Edit2 className="w-4 h-4" />}
        maxWidthClass="max-w-xl"
        mobileVariant="fullscreen"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            {editingSlot && getMatchingDefaultPreset(editingSlot) ? (
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setConfirmState({
                    isOpen: true,
                    type: 'RESET_SINGLE_SLOT',
                    targetSlot: editingSlot,
                    title: t('nutritionist.view.resetSlotTitle', { name: editingSlot.name }),
                    message: t('nutritionist.modal.resetFormMessage'),
                    confirmLabel: t('nutritionist.view.resetSlotConfirm'),
                    isDestructive: false,
                  })
                }
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('nutritionist.modal.resetToInitial')}</span>
              </AppButton>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 ml-auto">
              <AppButton
                type="button"
                variant="ghost"
                size="md"
                onClick={() => setIsSlotModalOpen(false)}
              >
                {t('common.cancel')}
              </AppButton>
              <AppButton
                type="submit"
                form="nutritionist-slot-form"
                variant="primary"
                size="md"
                disabled={saving}
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving ? t('common.saving') : t('nutritionist.modal.saveSlot')}
                </span>
              </AppButton>
            </div>
          </div>
        }
      >
        <form id="nutritionist-slot-form" onSubmit={handleSaveSlot} className="space-y-4">
          {slotModalError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
              {slotModalError}
            </AppAlert>
          )}

          {/* Nama Kelompok Umur */}
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
              {t('nutritionist.modal.ageGroupName')}
            </label>
            <input
              type="text"
              value={slotNameInput}
              onChange={(e) => setSlotNameInput(e.target.value)}
              placeholder={t('nutritionist.modal.ageGroupPlaceholder')}
              className={APP_INPUT_CLS}
              required
            />
          </div>

          {/* Batas Usia Minimum & Maksimum */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('nutritionist.modal.minAgeLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="99"
                value={slotMinAgeInput}
                onChange={(e) => setSlotMinAgeInput(e.target.value)}
                placeholder={t('nutritionist.modal.minAgePlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('nutritionist.modal.maxAgeLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="99"
                value={slotMaxAgeInput}
                onChange={(e) => setSlotMaxAgeInput(e.target.value)}
                placeholder={t('nutritionist.modal.maxAgePlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>

          {/* Biaya Buka Sekali Bayar & Biaya Berkala */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('nutritionist.modal.unlockCostLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={slotUnlockCostInput}
                onChange={(e) => setSlotUnlockCostInput(e.target.value)}
                placeholder={t('nutritionist.modal.unlockCostPlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('nutritionist.modal.recurringCostLabel')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={slotRecurringCostInput}
                onChange={(e) => setSlotRecurringCostInput(e.target.value)}
                placeholder={t('nutritionist.modal.recurringCostPlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
                {t('nutritionist.modal.recurringPeriodLabel')}
              </label>
              <select
                value={slotRecurringPeriodInput}
                onChange={(e) =>
                  setSlotRecurringPeriodInput(e.target.value as NutritionistRecurringPeriod)
                }
                className={APP_SELECT_CLS}
              >
                <option value="MONTHLY">{t('nutritionist.modal.monthly')}</option>
                <option value="YEARLY">{t('nutritionist.modal.yearly')}</option>
              </select>
            </div>
          </div>

          {/* Daftar Bonus Atribut */}
          <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                {t('nutritionist.modal.bonusList')}
              </label>
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleAddBonusRow}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('nutritionist.modal.addBonus')}</span>
              </AppButton>
            </div>

            <datalist id="nutritionist-attributes-list">
              {SUGGESTED_ATTRIBUTES.map((attr) => (
                <option key={attr} value={attr} />
              ))}
            </datalist>

            {slotBonusesInput.length === 0 ? (
              <p className="text-xs text-[var(--app-text-muted)] italic">
                {t('nutritionist.modal.emptyBonuses')}
              </p>
            ) : (
              <div className="space-y-2">
                {slotBonusesInput.map((b) => (
                  <div key={b.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      list="nutritionist-attributes-list"
                      value={b.attribute}
                      onChange={(e) =>
                        handleUpdateBonusRow(b.id, 'attribute', e.target.value)
                      }
                      placeholder={t('nutritionist.modal.attributePlaceholder')}
                      className={`${APP_INPUT_CLS} flex-1`}
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      value={b.value}
                      onChange={(e) =>
                        handleUpdateBonusRow(b.id, 'value', e.target.value)
                      }
                      placeholder="+1"
                      className={`${APP_INPUT_CLS} w-20 text-center tabular-nums`}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveBonusRow(b.id)}
                      className="p-2 text-[var(--app-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                      title={t('nutritionist.modal.deleteBonusRow')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* MODAL 2: KONFIRMASI BUKA SLOT                                  */}
      {/* ============================================================== */}
      <ResponsiveModal
        isOpen={Boolean(slotToUnlock)}
        onClose={() => setSlotToUnlock(null)}
        title={
          slotToUnlock
            ? t('nutritionist.modal.unlockTitle', {
                number: slotToUnlock.slotNumber,
                name: slotToUnlock.name,
              })
            : t('nutritionist.modal.unlockFallbackTitle')
        }
        icon={<Unlock className="w-4 h-4" />}
        maxWidthClass="max-w-md"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <AppButton
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setSlotToUnlock(null)}
            >
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="button"
              variant="secondary"
              size="md"
              disabled={saving}
              onClick={handleConfirmUnlockSlot}
            >
              <span>
                {saving
                  ? t('nutritionist.modal.unlocking')
                  : t('nutritionist.modal.confirmUnlock')}
              </span>
            </AppButton>
          </div>
        }
      >
        {slotToUnlock && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed">
              {formatAgeRange(t, slotToUnlock.minAge, slotToUnlock.maxAge)} •{' '}
              {t('nutritionist.modal.bonusLabel')}{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">
                {formatBonusList(slotToUnlock.bonuses)}
              </strong>
            </p>

            {/* Pilihan Dibuka lewat token World Tour (gratis) */}
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] cursor-pointer hover:border-sky-500/40 transition-colors">
              <input
                type="checkbox"
                checked={unlockViaWorldTourToken}
                onChange={(e) => setUnlockViaWorldTourToken(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-sky-500"
              />
              <div className="text-xs">
                <span className="font-bold text-sky-700 dark:text-sky-300 block">
                  {t('nutritionist.modal.tokenTitle')}
                </span>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  {t('nutritionist.modal.tokenHint')}
                </span>
              </div>
            </label>

            <div className="p-3 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] flex items-center justify-between text-xs tabular-nums">
              <span className="text-[var(--app-text-muted)]">
                {t('nutritionist.modal.recordedCost')}
              </span>
              <span className="font-mono font-extrabold text-amber-700 dark:text-amber-300 text-sm">
                {unlockViaWorldTourToken
                  ? t('nutritionist.modal.freeZero')
                  : formatEuro(slotToUnlock.unlockCost)}
              </span>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* ============================================================== */}
      {/* MODAL 3: KONFIRMASI AKSI DESTRUKTIF / RESET                    */}
      {/* ============================================================== */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleExecuteConfirmAction}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
      />
    </div>
  );
};
