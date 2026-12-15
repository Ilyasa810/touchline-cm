import React, { useState, useEffect, useMemo } from 'react';
import {
  CareerSave,
  ClubFinanceData,
  ClubFinanceEntry,
  ClubFinanceEntryKind,
  DEFAULT_CLUB_FINANCE_CHANGE_TYPES,
  Season,
} from '../types';
import { saveClubFinance, sanitizeClubFinanceData } from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import { DatePicker } from './DatePicker';
import { ConfirmModal } from './ConfirmModal';
import {
  APP_CARD_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AnimatedNumber,
  AppAlert,
  AppButton,
  AppEmptyState,
  ColumnDef,
  ColumnVisibilityControl,
  LoadMoreControls,
  ResponsiveActionMenu,
  ResponsiveFilterControls,
  ResponsiveModal,
  ScrollableTableContainer,
  StaggerItem,
  TableDensityControl,
  useColumnVisibility,
  useDebouncedValue,
  useTableDensity,
} from './ui/DesignSystem';
import {
  Wallet,
  Plus,
  Minus,
  SlidersHorizontal,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Edit2,
  Trash2,
  X,
  Save,
  TrendingUp,
  TrendingDown,
  Tag,
  Filter,
  ArrowUpDown,
  Loader2,
  Info,
  Search,
} from 'lucide-react';
import {
  computeSeasonFinanceSummary,
  formatClubFinanceCurrency,
  formatCompactCurrencyAxis,
  formatNumberWithDots,
  getBalanceBeforeChronologicalPosition,
  normalizeChangeTypes,
  parseIndonesianMoneyInput,
  recalculateFinanceLedger,
} from '../utils/clubFinance';
import { formatShortIdDate } from '../utils/medicalCenter';
import { useLanguage } from '../context/LanguageContext';

interface ClubFinanceSectionProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  financeData: ClubFinanceData;
  currency: string;
  externalGameDate: string;
  onFinanceUpdated: (updated: ClubFinanceData) => void;
}

type ActionMode = 'ADD' | 'SUBTRACT' | 'CORRECTION';

export const ClubFinanceSection: React.FC<ClubFinanceSectionProps> = ({
  currentSave,
  currentSeason,
  seasons,
  financeData,
  currency,
  externalGameDate,
  onFinanceUpdated,
}) => {
  const { t } = useLanguage();
  const FINANCE_LEDGER_COLUMNS: ColumnDef[] = [
    { id: 'date', label: t('clubProfile.finance.columns.gameDate'), locked: true },
    { id: 'type', label: t('clubProfile.finance.columns.type'), defaultVisible: true },
    { id: 'delta', label: t('clubProfile.finance.columns.delta'), defaultVisible: true },
    {
      id: 'balanceAfter',
      label: t('clubProfile.finance.columns.balanceAfter'),
      defaultVisible: true,
    },
    { id: 'note', label: t('clubProfile.finance.columns.note'), defaultVisible: true },
    { id: 'season', label: t('clubProfile.finance.columns.season'), defaultVisible: true },
  ];
  const getChangeTypeLabel = (value: string): string => {
    switch (value) {
      case 'Saldo awal':
        return t('clubProfile.finance.changeTypes.initial');
      case 'Pembelian pemain':
        return t('clubProfile.finance.changeTypes.purchase');
      case 'Penjualan pemain':
        return t('clubProfile.finance.changeTypes.sale');
      case 'Sponsor atau hadiah':
        return t('clubProfile.finance.changeTypes.sponsor');
      case 'Sanksi atau denda':
        return t('clubProfile.finance.changeTypes.sanction');
      case 'Biaya fasilitas':
        return t('clubProfile.finance.changeTypes.facility');
      case 'Kejadian tak terduga':
        return t('clubProfile.finance.changeTypes.unexpected');
      case 'Koreksi dari game':
        return t('clubProfile.finance.changeTypes.gameCorrection');
      case 'Lainnya':
        return t('clubProfile.finance.changeTypes.other');
      default:
        return value;
    }
  };

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Initial setup form (only shown before first initial balance is set)
  const [initialAmountInput, setInitialAmountInput] = useState('');
  const [initialDateInput, setInitialDateInput] = useState(externalGameDate);
  const [initialNoteInput, setInitialNoteInput] = useState('');

  // Regular budget action form
  const [actionMode, setActionMode] = useState<ActionMode>('ADD');
  const [amountInput, setAmountInput] = useState('');
  const [actionDateInput, setActionDateInput] = useState(externalGameDate);
  const [selectedChangeType, setSelectedChangeType] = useState<string>(
    financeData.changeTypes[0] || DEFAULT_CLUB_FINANCE_CHANGE_TYPES[0]
  );
  const [noteInput, setNoteInput] = useState('');

  // Filters & table display
  const [seasonFilter, setSeasonFilter] = useState<string>(currentSeason.id);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'DESC' | 'ASC'>('DESC');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const debouncedLedgerSearch = useDebouncedValue(ledgerSearch, 220);
  const [visibleLedgerCount, setVisibleLedgerCount] = useState(20);
  const {
    isVisible: isLedgerColVisible,
    toggleColumn: toggleLedgerCol,
    resetColumns: resetLedgerCols,
    hiddenCount: hiddenLedgerColsCount,
  } = useColumnVisibility('club_finance_ledger', FINANCE_LEDGER_COLUMNS);
  const {
    density: ledgerDensity,
    setDensity: setLedgerDensity,
    isCompact: isLedgerCompact,
  } = useTableDensity('club_finance_ledger');

  // Change type manager modal/panel
  const [isManageTypesOpen, setIsManageTypesOpen] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [editingTypeIdx, setEditingTypeIdx] = useState<number | null>(null);
  const [editingTypeValue, setEditingTypeValue] = useState('');
  const [typeManagerError, setTypeManagerError] = useState<string | null>(null);

  // Edit entry modal
  const [editingEntry, setEditingEntry] = useState<ClubFinanceEntry | null>(null);
  const [editKind, setEditKind] = useState<ClubFinanceEntryKind>('ADD');
  const [editAmountInput, setEditAmountInput] = useState('');
  const [editDateInput, setEditDateInput] = useState(externalGameDate);
  const [editChangeType, setEditChangeType] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editSeasonId, setEditSeasonId] = useState(currentSeason.id);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<ClubFinanceEntry | null>(null);

  // Chart hovered index
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);

  // Sync default game dates when externalGameDate updates
  useEffect(() => {
    setInitialDateInput(externalGameDate);
    setActionDateInput(externalGameDate);
  }, [externalGameDate]);

  // Keep season filter synced when switching active season or save
  useEffect(() => {
    setSeasonFilter(currentSeason.id);
  }, [currentSave.id, currentSeason.id]);

  // Adjust default changeType when switching between ADD / SUBTRACT / CORRECTION
  useEffect(() => {
    const list = financeData.changeTypes;
    if (list.length === 0) return;

    if (actionMode === 'ADD') {
      const preferred =
        list.find((t) => t.toLowerCase().includes('penjualan')) ||
        list.find((t) => t.toLowerCase().includes('sponsor')) ||
        list[0];
      setSelectedChangeType(preferred);
    } else if (actionMode === 'SUBTRACT') {
      const preferred =
        list.find((t) => t.toLowerCase().includes('pembelian')) || list[0];
      setSelectedChangeType(preferred);
    } else {
      const preferred =
        list.find((t) => t.toLowerCase().includes('koreksi')) || list[0];
      setSelectedChangeType(preferred);
    }
  }, [actionMode, financeData.changeTypes]);

  const showTempSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => {
      setSuccessMessage((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  // Always maintain recalculated entries in chronological order
  const recalculatedEntries = useMemo(
    () => recalculateFinanceLedger(financeData.entries, seasons),
    [financeData.entries, seasons]
  );

  const currentBalance = useMemo(() => {
    if (recalculatedEntries.length === 0) return 0;
    return recalculatedEntries[recalculatedEntries.length - 1].balanceAfter;
  }, [recalculatedEntries]);

  const parsedInitialPreview = useMemo(
    () =>
      parseIndonesianMoneyInput(
        initialAmountInput,
        {
          allowNegative: true,
          allowZero: true,
        },
        t
      ),
    [initialAmountInput, t]
  );

  const parsedActionPreview = useMemo(
    () =>
      parseIndonesianMoneyInput(
        amountInput,
        {
          allowNegative: actionMode === 'CORRECTION',
          allowZero: actionMode === 'CORRECTION',
        },
        t
      ),
    [amountInput, actionMode, t]
  );

  const correctionDeltaPreview = useMemo(() => {
    if (actionMode !== 'CORRECTION' || parsedActionPreview.value === null) {
      return null;
    }
    const candidatePos = {
      seasonId: currentSeason.id,
      gameDate: actionDateInput || externalGameDate,
      createdAt: new Date().toISOString(),
      id: 'zzzz_preview',
    };
    const balanceBefore = getBalanceBeforeChronologicalPosition(
      recalculatedEntries,
      seasons,
      candidatePos
    );
    const diff = parsedActionPreview.value - balanceBefore;
    return {
      balanceBefore,
      target: parsedActionPreview.value,
      delta: diff,
    };
  }, [
    actionMode,
    parsedActionPreview.value,
    currentSeason.id,
    actionDateInput,
    externalGameDate,
    recalculatedEntries,
    seasons,
  ]);

  const parsedEditPreview = useMemo(
    () =>
      parseIndonesianMoneyInput(
        editAmountInput,
        {
          allowNegative: editKind === 'INITIAL' || editKind === 'CORRECTION',
          allowZero: editKind === 'INITIAL' || editKind === 'CORRECTION',
        },
        t
      ),
    [editAmountInput, editKind, t]
  );

  // All change types available for filtering (catalog + historical labels)
  const filterTypeOptions = useMemo(() => {
    const set = new Set<string>(['Saldo awal', ...financeData.changeTypes]);
    recalculatedEntries.forEach((e) => {
      if (e.changeType) set.add(e.changeType);
    });
    return Array.from(set);
  }, [financeData.changeTypes, recalculatedEntries]);

  // Chronological entries matching active filters (for chart & summary)
  const filteredChronologicalEntries = useMemo(() => {
    return recalculatedEntries.filter((e) => {
      if (seasonFilter !== 'ALL' && e.seasonId !== seasonFilter) return false;
      if (typeFilter !== 'ALL' && e.changeType !== typeFilter) return false;
      return true;
    });
  }, [recalculatedEntries, seasonFilter, typeFilter]);

  const tableEntries = useMemo(() => {
    if (sortOrder === 'ASC') return filteredChronologicalEntries;
    return [...filteredChronologicalEntries].reverse();
  }, [filteredChronologicalEntries, sortOrder]);

  const searchedLedgerEntries = useMemo(() => {
    const q = debouncedLedgerSearch.trim().toLowerCase();
    if (!q) return tableEntries;
    return tableEntries.filter(
      (e) =>
        e.changeType.toLowerCase().includes(q) ||
        (e.note || '').toLowerCase().includes(q) ||
        (e.gameDate || '').toLowerCase().includes(q)
    );
  }, [tableEntries, debouncedLedgerSearch]);

  useEffect(() => {
    setVisibleLedgerCount(20);
  }, [seasonFilter, typeFilter, sortOrder, debouncedLedgerSearch]);

  const visibleLedgerEntries = useMemo(
    () => searchedLedgerEntries.slice(0, visibleLedgerCount),
    [searchedLedgerEntries, visibleLedgerCount]
  );

  const activeLedgerFilterCount =
    (seasonFilter !== 'ALL' ? 1 : 0) + (typeFilter !== 'ALL' ? 1 : 0);

  const seasonSummary = useMemo(
    () =>
      computeSeasonFinanceSummary(recalculatedEntries, seasonFilter, seasons),
    [recalculatedEntries, seasonFilter, seasons]
  );

  // Latest undoable entry (latest created manual entry)
  const latestUndoableEntry = useMemo(() => {
    const candidates = recalculatedEntries.filter((e) => !e.isCarryoverInitial);
    if (candidates.length === 0) return null;
    return candidates.reduce((latest, curr) => {
      const cmp = (curr.createdAt || '').localeCompare(latest.createdAt || '');
      return cmp >= 0 ? curr : latest;
    }, candidates[0]);
  }, [recalculatedEntries]);

  const persistFinanceUpdate = async (
    nextEntries: ClubFinanceEntry[],
    nextChangeTypes: string[],
    overrideHasInitial?: boolean
  ): Promise<ClubFinanceData> => {
    const recalculated = recalculateFinanceLedger(nextEntries, seasons);
    const hasInitial =
      overrideHasInitial !== undefined
        ? overrideHasInitial
        : recalculated.length > 0;
    const nextPayload = sanitizeClubFinanceData(
      currentSave.id,
      currentSave.userId,
      {
        ...financeData,
        hasInitialBalance: hasInitial,
        changeTypes: nextChangeTypes,
        entries: recalculated,
      },
      seasons
    );
    const saved = await saveClubFinance(
      currentSave.id,
      currentSave.userId,
      nextPayload,
      seasons
    );
    onFinanceUpdated(saved);
    return saved;
  };

  const handleSaveInitialBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseIndonesianMoneyInput(
      initialAmountInput,
      {
        allowNegative: true,
        allowZero: true,
      },
      t
    );
    if (parsed.value === null) {
      setError(parsed.error || t('clubProfile.finance.errorInitialAmount'));
      return;
    }

    const now = new Date().toISOString();
    const initialEntry: ClubFinanceEntry = {
      id: `cfin_init_${Date.now()}`,
      seasonId: currentSeason.id,
      seasonYear: currentSeason.seasonYear,
      gameDate: initialDateInput || externalGameDate,
      kind: 'INITIAL',
      changeType: 'Saldo awal',
      amount: parsed.value,
      delta: parsed.value,
      balanceAfter: parsed.value,
      note: initialNoteInput.trim(),
      isCarryoverInitial: false,
      targetBalanceInput: null,
      createdAt: now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await persistFinanceUpdate(
        [...recalculatedEntries, initialEntry],
        financeData.changeTypes,
        true
      );
      setInitialAmountInput('');
      setInitialNoteInput('');
      showTempSuccess(
        t('clubProfile.finance.successInitial', {
          amount: formatClubFinanceCurrency(parsed.value, currency),
        })
      );
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseIndonesianMoneyInput(
      amountInput,
      {
        allowNegative: actionMode === 'CORRECTION',
        allowZero: actionMode === 'CORRECTION',
      },
      t
    );

    if (parsed.value === null) {
      setError(parsed.error || t('clubProfile.finance.errorAmount'));
      return;
    }

    const now = new Date().toISOString();
    const entryId = `cfin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const dateVal = actionDateInput || externalGameDate;
    const typeLabel =
      selectedChangeType.trim() ||
      (actionMode === 'CORRECTION' ? 'Koreksi dari game' : 'Lainnya');

    let newEntry: ClubFinanceEntry;

    if (actionMode === 'ADD') {
      newEntry = {
        id: entryId,
        seasonId: currentSeason.id,
        seasonYear: currentSeason.seasonYear,
        gameDate: dateVal,
        kind: 'ADD',
        changeType: typeLabel,
        amount: Math.abs(parsed.value),
        delta: Math.abs(parsed.value),
        balanceAfter: 0,
        note: noteInput.trim(),
        isCarryoverInitial: false,
        targetBalanceInput: null,
        createdAt: now,
        updatedAt: now,
      };
    } else if (actionMode === 'SUBTRACT') {
      newEntry = {
        id: entryId,
        seasonId: currentSeason.id,
        seasonYear: currentSeason.seasonYear,
        gameDate: dateVal,
        kind: 'SUBTRACT',
        changeType: typeLabel,
        amount: Math.abs(parsed.value),
        delta: -Math.abs(parsed.value),
        balanceAfter: 0,
        note: noteInput.trim(),
        isCarryoverInitial: false,
        targetBalanceInput: null,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      const balanceBefore = getBalanceBeforeChronologicalPosition(
        recalculatedEntries,
        seasons,
        {
          seasonId: currentSeason.id,
          gameDate: dateVal,
          createdAt: now,
          id: entryId,
        }
      );
      const delta = parsed.value - balanceBefore;
      if (delta === 0) {
        setError(
          t('clubProfile.finance.errorNoDifference', {
            amount: formatClubFinanceCurrency(balanceBefore, currency),
          })
        );
        return;
      }
      newEntry = {
        id: entryId,
        seasonId: currentSeason.id,
        seasonYear: currentSeason.seasonYear,
        gameDate: dateVal,
        kind: 'CORRECTION',
        changeType: typeLabel,
        amount: Math.abs(delta),
        delta,
        balanceAfter: 0,
        note:
          noteInput.trim() ||
          `Penyesuaian nilai game menjadi ${formatClubFinanceCurrency(parsed.value, currency)}`,
        isCarryoverInitial: false,
        targetBalanceInput: parsed.value,
        createdAt: now,
        updatedAt: now,
      };
    }

    setSaving(true);
    try {
      await persistFinanceUpdate(
        [...recalculatedEntries, newEntry],
        financeData.changeTypes,
        true
      );
      setAmountInput('');
      setNoteInput('');
      showTempSuccess(t('clubProfile.finance.successChangeSaved'));
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUndoLatest = async () => {
    if (!latestUndoableEntry) return;
    setError(null);
    setSaving(true);
    try {
      const remaining = recalculatedEntries.filter(
        (e) => e.id !== latestUndoableEntry.id
      );
      const hasInitialRemaining = remaining.some(
        (e) => !e.isCarryoverInitial
      );
      const finalEntries = hasInitialRemaining ? remaining : [];
      await persistFinanceUpdate(
        finalEntries,
        financeData.changeTypes,
        hasInitialRemaining
      );
      showTempSuccess(
        t('clubProfile.finance.successUndone', {
          type: getChangeTypeLabel(latestUndoableEntry.changeType),
        })
      );
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenEditModal = (entry: ClubFinanceEntry) => {
    setEditingEntry(entry);
    setEditKind(entry.kind);
    if (entry.kind === 'INITIAL') {
      setEditAmountInput(formatNumberWithDots(entry.amount));
    } else if (entry.kind === 'CORRECTION') {
      setEditAmountInput(formatNumberWithDots(entry.delta));
    } else {
      setEditAmountInput(formatNumberWithDots(entry.amount));
    }
    setEditDateInput(entry.gameDate || externalGameDate);
    setEditChangeType(entry.changeType);
    setEditNote(entry.note || '');
    setEditSeasonId(entry.seasonId || currentSeason.id);
    setEditError(null);
  };

  const handleSaveEditEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setEditError(null);

    if (editingEntry.isCarryoverInitial) {
      const updated = recalculatedEntries.map((item) =>
        item.id === editingEntry.id
          ? {
              ...item,
              gameDate: editDateInput || item.gameDate,
              note: editNote.trim(),
              updatedAt: new Date().toISOString(),
            }
          : item
      );
      setSaving(true);
      try {
        await persistFinanceUpdate(updated, financeData.changeTypes, true);
        setEditingEntry(null);
        showTempSuccess(t('clubProfile.finance.successCarryoverUpdated'));
      } catch (err) {
        setEditError(formatFirestoreError(err));
      } finally {
        setSaving(false);
      }
      return;
    }

    const parsed = parseIndonesianMoneyInput(
      editAmountInput,
      {
        allowNegative: editKind === 'INITIAL' || editKind === 'CORRECTION',
        allowZero: editKind === 'INITIAL' || editKind === 'CORRECTION',
      },
      t
    );

    if (parsed.value === null) {
      setEditError(parsed.error || t('clubProfile.finance.errorAmount'));
      return;
    }
    if (editKind === 'CORRECTION' && parsed.value === 0) {
      setEditError(t('clubProfile.finance.errorCorrectionZero'));
      return;
    }

    const targetSeason =
      seasons.find((s) => s.id === editSeasonId) || currentSeason;
    const now = new Date().toISOString();

    const updatedEntries = recalculatedEntries.map((item) => {
      if (item.id !== editingEntry.id) return item;
      const val = parsed.value as number;
      if (editKind === 'INITIAL') {
        return {
          ...item,
          seasonId: targetSeason.id,
          seasonYear: targetSeason.seasonYear,
          gameDate: editDateInput || item.gameDate,
          kind: 'INITIAL' as const,
          changeType: 'Saldo awal',
          amount: val,
          delta: val,
          note: editNote.trim(),
          updatedAt: now,
        };
      }
      if (editKind === 'ADD') {
        return {
          ...item,
          seasonId: targetSeason.id,
          seasonYear: targetSeason.seasonYear,
          gameDate: editDateInput || item.gameDate,
          kind: 'ADD' as const,
          changeType: editChangeType.trim() || 'Lainnya',
          amount: Math.abs(val),
          delta: Math.abs(val),
          note: editNote.trim(),
          targetBalanceInput: null,
          updatedAt: now,
        };
      }
      if (editKind === 'SUBTRACT') {
        return {
          ...item,
          seasonId: targetSeason.id,
          seasonYear: targetSeason.seasonYear,
          gameDate: editDateInput || item.gameDate,
          kind: 'SUBTRACT' as const,
          changeType: editChangeType.trim() || 'Lainnya',
          amount: Math.abs(val),
          delta: -Math.abs(val),
          note: editNote.trim(),
          targetBalanceInput: null,
          updatedAt: now,
        };
      }
      return {
        ...item,
        seasonId: targetSeason.id,
        seasonYear: targetSeason.seasonYear,
        gameDate: editDateInput || item.gameDate,
        kind: 'CORRECTION' as const,
        changeType: editChangeType.trim() || 'Koreksi dari game',
        amount: Math.abs(val),
        delta: val,
        note: editNote.trim(),
        updatedAt: now,
      };
    });

    setSaving(true);
    try {
      await persistFinanceUpdate(updatedEntries, financeData.changeTypes, true);
      setEditingEntry(null);
      showTempSuccess(t('clubProfile.finance.successEntryUpdated'));
    } catch (err) {
      setEditError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!deleteTarget) return;
    setError(null);
    setSaving(true);
    try {
      const remaining = recalculatedEntries.filter(
        (e) => e.id !== deleteTarget.id
      );
      const hasManual = remaining.some((e) => !e.isCarryoverInitial);
      const finalEntries = hasManual ? remaining : [];
      await persistFinanceUpdate(
        finalEntries,
        financeData.changeTypes,
        hasManual
      );
      showTempSuccess(
        t('clubProfile.finance.successEntryDeleted', {
          type: getChangeTypeLabel(deleteTarget.changeType),
        })
      );
      setDeleteTarget(null);
    } catch (err) {
      setError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  // Manage Change Types handlers
  const handleAddChangeType = async () => {
    setTypeManagerError(null);
    const cleaned = newTypeName.trim();
    if (!cleaned) {
      setTypeManagerError(t('clubProfile.finance.errorTypeNameRequired'));
      return;
    }
    if (cleaned.toLowerCase() === 'saldo awal') {
      setTypeManagerError(t('clubProfile.finance.errorReservedType'));
      return;
    }
    if (
      financeData.changeTypes.some(
        (type) => type.toLowerCase() === cleaned.toLowerCase()
      )
    ) {
      setTypeManagerError(t('clubProfile.finance.errorTypeExists'));
      return;
    }
    const nextTypes = [...financeData.changeTypes, cleaned];
    setSaving(true);
    try {
      await persistFinanceUpdate(recalculatedEntries, nextTypes);
      setNewTypeName('');
      showTempSuccess(
        t('clubProfile.finance.successTypeAdded', {
          type: getChangeTypeLabel(cleaned),
        })
      );
    } catch (err) {
      setTypeManagerError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRenameType = async (idx: number) => {
    setTypeManagerError(null);
    const oldName = financeData.changeTypes[idx];
    const nextName = editingTypeValue.trim();
    if (!nextName) {
      setTypeManagerError(t('clubProfile.finance.errorTypeNameEmpty'));
      return;
    }
    if (nextName.toLowerCase() === 'saldo awal') {
      setTypeManagerError(t('clubProfile.finance.errorReservedType'));
      return;
    }
    if (
      financeData.changeTypes.some(
        (type, i) => i !== idx && type.toLowerCase() === nextName.toLowerCase()
      )
    ) {
      setTypeManagerError(t('clubProfile.finance.errorTypeDuplicate'));
      return;
    }
    const nextTypes = financeData.changeTypes.map((type, i) =>
      i === idx ? nextName : type
    );
    const nextEntries = recalculatedEntries.map((entry) =>
      entry.changeType === oldName ? { ...entry, changeType: nextName } : entry
    );
    setSaving(true);
    try {
      await persistFinanceUpdate(nextEntries, nextTypes);
      if (selectedChangeType === oldName) setSelectedChangeType(nextName);
      if (typeFilter === oldName) setTypeFilter(nextName);
      setEditingTypeIdx(null);
      setEditingTypeValue('');
      showTempSuccess(
        t('clubProfile.finance.successTypeRenamed', {
          old: getChangeTypeLabel(oldName),
          new: getChangeTypeLabel(nextName),
        })
      );
    } catch (err) {
      setTypeManagerError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChangeType = async (idx: number) => {
    setTypeManagerError(null);
    if (financeData.changeTypes.length <= 1) {
      setTypeManagerError(t('clubProfile.finance.errorMinOneType'));
      return;
    }
    const removed = financeData.changeTypes[idx];
    const nextTypes = financeData.changeTypes.filter((_, i) => i !== idx);
    setSaving(true);
    try {
      await persistFinanceUpdate(recalculatedEntries, nextTypes);
      if (selectedChangeType === removed) {
        setSelectedChangeType(nextTypes[0]);
      }
      showTempSuccess(
        t('clubProfile.finance.successTypeDeleted', {
          type: getChangeTypeLabel(removed),
        })
      );
    } catch (err) {
      setTypeManagerError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResetChangeTypes = async () => {
    setTypeManagerError(null);
    const defaults = normalizeChangeTypes(DEFAULT_CLUB_FINANCE_CHANGE_TYPES);
    setSaving(true);
    try {
      await persistFinanceUpdate(recalculatedEntries, defaults);
      showTempSuccess(t('clubProfile.finance.successTypesReset'));
    } catch (err) {
      setTypeManagerError(formatFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  // Chart calculations (clean SVG line chart over filtered chronological entries)
  const chartModel = useMemo(() => {
    const pts = filteredChronologicalEntries;
    if (pts.length === 0) return null;

    const width = 760;
    const height = 220;
    const padLeft = 72;
    const padRight = 24;
    const padTop = 20;
    const padBottom = 34;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const values = pts.map((p) => p.balanceAfter);
    let minVal = Math.min(...values);
    let maxVal = Math.max(...values);

    if (minVal === maxVal) {
      const pad = Math.max(1_000_000, Math.round(Math.abs(minVal) * 0.25));
      minVal -= pad;
      maxVal += pad;
    } else {
      const span = maxVal - minVal;
      minVal -= Math.round(span * 0.12);
      maxVal += Math.round(span * 0.12);
    }

    const span = maxVal - minVal || 1;
    const mapX = (index: number) =>
      pts.length === 1
        ? padLeft + innerW / 2
        : padLeft + (index / (pts.length - 1)) * innerW;
    const mapY = (val: number) =>
      padTop + innerH - ((val - minVal) / span) * innerH;

    const coordinates = pts.map((entry, idx) => ({
      x: mapX(idx),
      y: mapY(entry.balanceAfter),
      entry,
    }));

    const linePath = coordinates
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const baselineY = mapY(minVal < 0 && maxVal > 0 ? 0 : minVal);
    const areaPath =
      coordinates.length > 1
        ? `${linePath} L ${coordinates[coordinates.length - 1].x.toFixed(1)} ${(
            padTop + innerH
          ).toFixed(1)} L ${coordinates[0].x.toFixed(1)} ${(
            padTop + innerH
          ).toFixed(1)} Z`
        : '';

    const yTicks = [0, 0.5, 1].map((ratio) => {
      const value = minVal + ratio * span;
      return {
        y: mapY(value),
        label: formatCompactCurrencyAxis(value, currency, t),
      };
    });

    const zeroLineY =
      minVal < 0 && maxVal > 0 ? mapY(0) : null;

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      innerW,
      innerH,
      coordinates,
      linePath,
      areaPath,
      yTicks,
      zeroLineY,
      baselineY,
    };
  }, [filteredChronologicalEntries, currency, t]);

  const activeHoveredPoint =
    chartModel &&
    hoveredPointIdx !== null &&
    chartModel.coordinates[hoveredPointIdx]
      ? chartModel.coordinates[hoveredPointIdx]
      : null;

  const isNegativeBalance =
    financeData.hasInitialBalance && currentBalance < 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Feedback Notifications */}
      {successMessage && (
        <AppAlert
          tone="success"
          icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}
          className="app-toast-in"
        >
          {successMessage}
        </AppAlert>
      )}

      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
          title={t('clubProfile.finance.loadErrorTitle')}
          action={
            <button
              type="button"
              onClick={() => setError(null)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl opacity-80 hover:opacity-100 cursor-pointer"
              aria-label={t('clubProfile.finance.closeErrorAria')}
            >
              <X className="w-4 h-4" />
            </button>
          }
        >
          <span className="font-mono text-[11px] break-words">{error}</span>
        </AppAlert>
      )}

      {/* Accounting-only clarifier + Top Row: Balance Card & Input Form */}
      {!financeData.hasInitialBalance ? (
        <div className={`${APP_CARD_CLS} p-5 sm:p-8 space-y-5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--app-border)]">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[var(--app-text)]">
                  {t('clubProfile.finance.initialTitle')}
                </h2>
                <p className="text-xs text-[var(--app-text-muted)] mt-0.5 break-words">
                  {t('clubProfile.finance.initialDescription')}
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveInitialBalance}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('clubProfile.finance.initialAmountLabel', { currency })}
              </label>
              <input
                type="text"
                value={initialAmountInput}
                onChange={(e) => setInitialAmountInput(e.target.value)}
                onBlur={() => {
                  if (parsedInitialPreview.value !== null) {
                    setInitialAmountInput(
                      formatNumberWithDots(parsedInitialPreview.value)
                    );
                  }
                }}
                placeholder={t('clubProfile.finance.initialAmountPlaceholder')}
                className={`${APP_INPUT_CLS} tabular-nums`}
                required
              />
              <div className="mt-1 min-h-[16px] text-[11px]">
                {initialAmountInput.trim() ? (
                  parsedInitialPreview.value !== null ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                      {t('clubProfile.finance.parsed', {
                        value: formatClubFinanceCurrency(
                          parsedInitialPreview.value,
                          currency
                        ),
                      })}
                    </span>
                  ) : (
                    <span className="text-rose-500">
                      {parsedInitialPreview.error}
                    </span>
                  )
                ) : (
                  <span className="text-[var(--app-text-muted)]">
                    {t('clubProfile.finance.initialHelp')}
                  </span>
                )}
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('clubProfile.finance.columns.gameDate')}
              </label>
              <DatePicker
                value={initialDateInput}
                onChange={(iso) => setInitialDateInput(iso || externalGameDate)}
                size="md"
                label={t('clubProfile.finance.initialDateLabel')}
                ariaLabel={t('clubProfile.finance.initialDateLabel')}
              />
              <div className="mt-1 min-h-[16px]" />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('clubProfile.finance.noteOptional')}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={initialNoteInput}
                  onChange={(e) => setInitialNoteInput(e.target.value)}
                  placeholder={t('clubProfile.finance.initialNotePlaceholder')}
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <AppButton
                  type="submit"
                  variant="primary"
                  disabled={saving}
                  className="shrink-0 w-full sm:w-auto"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{t('clubProfile.finance.saveBalance')}</span>
                </AppButton>
              </div>
              <div className="mt-1 min-h-[16px]" />
            </div>
          </form>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card 1: Current Transfer Budget Balance */}
          <div className={`lg:col-span-5 ${APP_CARD_CLS} p-4 sm:p-6 flex flex-col justify-between gap-4`}>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                  <Wallet className="w-4 h-4 text-[var(--club-accent-text)]" />
                  <span>{t('clubProfile.summary.transferBudget')}</span>
                </div>
                <span className="text-[11px] text-[var(--app-text-muted)] font-medium tabular-nums">
                  {t('clubProfile.finance.balanceSeason', {
                    season: currentSeason.seasonYear,
                  })}
                </span>
              </div>

              <div
                className={`text-3xl sm:text-4xl font-black tracking-tight tabular-nums ${
                  isNegativeBalance
                    ? 'text-amber-500 dark:text-amber-300'
                    : 'text-[var(--app-text)]'
                }`}
              >
                <AnimatedNumber
                  value={currentBalance}
                  format={(n) => formatClubFinanceCurrency(n, currency)}
                />
              </div>

              {isNegativeBalance && (
                <AppAlert
                  tone="warning"
                  icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
                  title={t('clubProfile.finance.negativeBalanceTitle', {
                    value: formatClubFinanceCurrency(currentBalance, currency),
                  })}
                >
                  <span className="text-xs">
                    {t('clubProfile.finance.negativeBalanceBody')}
                  </span>
                </AppAlert>
              )}

              <p className="text-[11px] text-[var(--app-text-muted)] flex items-start gap-1.5 leading-relaxed">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{t('clubProfile.finance.accountingOnly')}</span>
              </p>
            </div>

            <div className="pt-3 border-t border-[var(--app-border)] flex flex-wrap items-center justify-between gap-2">
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleUndoLatest}
                disabled={saving || !latestUndoableEntry}
                title={
                  latestUndoableEntry
                    ? t('clubProfile.finance.undoWith', {
                        type: getChangeTypeLabel(latestUndoableEntry.changeType),
                        amount: formatClubFinanceCurrency(
                          latestUndoableEntry.delta,
                          currency,
                          true
                        ),
                      })
                    : t('clubProfile.finance.undoNone')
                }
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('clubProfile.finance.undoLast')}</span>
              </AppButton>

              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setTypeManagerError(null);
                  setIsManageTypesOpen(true);
                }}
              >
                <Tag className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                <span>{t('clubProfile.finance.manageTypes')}</span>
              </AppButton>
            </div>
          </div>

          {/* Card 2: Three Ways to Update Balance */}
          <div className={`lg:col-span-7 ${APP_CARD_CLS} p-4 sm:p-6 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
              <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                {t('clubProfile.finance.recordChangeTitle')}
              </h3>
              <div className="grid grid-cols-3 sm:inline-flex p-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] gap-1">
                <button
                  type="button"
                  onClick={() => setActionMode('ADD')}
                  className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    actionMode === 'ADD'
                      ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('clubProfile.finance.add')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActionMode('SUBTRACT')}
                  className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    actionMode === 'SUBTRACT'
                      ? 'bg-rose-600 text-white'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('clubProfile.finance.subtract')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActionMode('CORRECTION')}
                  className={`min-h-[38px] sm:min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    actionMode === 'CORRECTION'
                      ? 'bg-cyan-600 text-white'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('clubProfile.finance.changeValue')}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmitAction} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                    {actionMode === 'CORRECTION'
                      ? t('clubProfile.finance.latestValueLabel', { currency })
                      : t('clubProfile.finance.amountLabel', { currency })}
                  </label>
                  <input
                    type="text"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    onBlur={() => {
                      if (parsedActionPreview.value !== null) {
                        setAmountInput(
                          formatNumberWithDots(parsedActionPreview.value)
                        );
                      }
                    }}
                    placeholder={
                      actionMode === 'CORRECTION'
                        ? t('clubProfile.finance.correctionPlaceholder')
                        : t('clubProfile.finance.amountPlaceholder')
                    }
                    className={`${APP_INPUT_CLS} tabular-nums`}
                    required
                  />
                  <div className="mt-1 min-h-[16px] text-[11px]">
                    {amountInput.trim() ? (
                      parsedActionPreview.value !== null ? (
                        actionMode === 'CORRECTION' && correctionDeltaPreview ? (
                          <span className="text-cyan-600 dark:text-cyan-300 font-medium tabular-nums">
                            {t('clubProfile.finance.difference', {
                              value: formatClubFinanceCurrency(
                                correctionDeltaPreview.delta,
                                currency,
                                true
                              ),
                              before: formatClubFinanceCurrency(
                                correctionDeltaPreview.balanceBefore,
                                currency
                              ),
                            })}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                            {t('clubProfile.finance.parsed', {
                              value: formatClubFinanceCurrency(
                                parsedActionPreview.value,
                                currency
                              ),
                            })}
                          </span>
                        )
                      ) : (
                        <span className="text-rose-500">
                          {parsedActionPreview.error}
                        </span>
                      )
                    ) : (
                      <span className="text-[var(--app-text-muted)]">
                        {t('clubProfile.finance.amountHelp')}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                    {t('clubProfile.finance.columns.gameDate')}
                  </label>
                  <DatePicker
                    value={actionDateInput}
                    onChange={(iso) =>
                      setActionDateInput(iso || externalGameDate)
                    }
                    size="sm"
                    label={t('clubProfile.finance.changeDateLabel')}
                    ariaLabel={t('clubProfile.finance.changeDateLabel')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                    {t('clubProfile.finance.changeTypeLabel')}
                  </label>
                  <select
                    value={selectedChangeType}
                    onChange={(e) => setSelectedChangeType(e.target.value)}
                    className={`${APP_SELECT_CLS} w-full`}
                  >
                    {financeData.changeTypes.map((typeLabel) => (
                      <option key={typeLabel} value={typeLabel}>
                        {getChangeTypeLabel(typeLabel)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                    {t('clubProfile.finance.noteOptional')}
                  </label>
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={t('clubProfile.finance.notePlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <AppButton
                  type="submit"
                  variant={
                    actionMode === 'SUBTRACT'
                      ? 'danger'
                      : actionMode === 'ADD'
                        ? 'primary'
                        : 'secondary'
                  }
                  disabled={saving}
                  className="w-full sm:w-auto"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : actionMode === 'ADD' ? (
                    <Plus className="w-4 h-4" />
                  ) : actionMode === 'SUBTRACT' ? (
                    <Minus className="w-4 h-4" />
                  ) : (
                    <SlidersHorizontal className="w-4 h-4" />
                  )}
                  <span>
                    {actionMode === 'ADD'
                      ? t('clubProfile.finance.saveIncome')
                      : actionMode === 'SUBTRACT'
                        ? t('clubProfile.finance.saveExpense')
                        : t('clubProfile.finance.saveCorrection')}
                  </span>
                </AppButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters + Selected Season Summary */}
      {recalculatedEntries.length > 0 && (
        <>
          <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-4`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[var(--club-accent-text)]" />
                <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                  {t('clubProfile.finance.summaryTitle', {
                    scope:
                      seasonFilter === 'ALL'
                        ? t('clubProfile.finance.allSeasons')
                        : t('clubProfile.finance.seasonScope', {
                            season:
                              seasons.find((s) => s.id === seasonFilter)
                                ?.seasonYear || currentSeason.seasonYear,
                          }),
                  })}
                </h3>
              </div>

              <ResponsiveFilterControls
                activeFilterCount={activeLedgerFilterCount}
                onResetFilters={() => {
                  setSeasonFilter('ALL');
                  setTypeFilter('ALL');
                }}
              >
                <select
                  value={seasonFilter}
                  onChange={(e) => setSeasonFilter(e.target.value)}
                  aria-label={t('clubProfile.finance.filterSeasonAria')}
                  className={`${APP_SELECT_CLS} w-full md:w-auto`}
                >
                  <option value="ALL">{t('clubProfile.finance.allSeasonsOption')}</option>
                  {seasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t('clubProfile.finance.seasonScope', {
                        season: s.seasonYear,
                      })}
                    </option>
                  ))}
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label={t('clubProfile.finance.filterTypeAria')}
                  className={`${APP_SELECT_CLS} w-full md:w-auto`}
                >
                  <option value="ALL">{t('clubProfile.finance.allTypesOption')}</option>
                  {filterTypeOptions.map((typeOption) => (
                    <option key={typeOption} value={typeOption}>
                      {getChangeTypeLabel(typeOption)}
                    </option>
                  ))}
                </select>
              </ResponsiveFilterControls>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                  {t('clubProfile.finance.initialBalance')}
                </span>
                <span className="text-lg sm:text-xl font-black text-[var(--app-text)] tabular-nums mt-1 block">
                  <AnimatedNumber
                    value={seasonSummary.initialBalance}
                    format={(n) => formatClubFinanceCurrency(n, currency)}
                  />
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{t('clubProfile.finance.totalIn')}</span>
                </span>
                <span className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-1 block">
                  <AnimatedNumber
                    value={seasonSummary.totalIn}
                    format={(n) =>
                      formatClubFinanceCurrency(n, currency, true)
                    }
                  />
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
                  <span>{t('clubProfile.finance.totalOut')}</span>
                </span>
                <span className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-1 block">
                  <AnimatedNumber
                    value={seasonSummary.totalOut > 0 ? -seasonSummary.totalOut : 0}
                    format={(n) => formatClubFinanceCurrency(n, currency)}
                  />
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                  {t('clubProfile.finance.endingBalance')}
                </span>
                <span
                  className={`text-lg sm:text-xl font-black tabular-nums mt-1 block ${
                    seasonSummary.endingBalance < 0
                      ? 'text-amber-500 dark:text-amber-300'
                      : 'text-[var(--app-text)]'
                  }`}
                >
                  <AnimatedNumber
                    value={seasonSummary.endingBalance}
                    format={(n) => formatClubFinanceCurrency(n, currency)}
                  />
                </span>
              </div>
            </div>
          </div>

          {/* Simple Balance Progression Line Chart */}
          <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-3`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[var(--app-border)]">
              <div>
                <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                  {t('clubProfile.finance.chartTitle')}
                </h3>
                <p className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                  {t('clubProfile.finance.chartDescription', {
                    count: filteredChronologicalEntries.length,
                  })}
                </p>
              </div>
              {activeHoveredPoint && (
                <div className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex flex-wrap items-center gap-2.5 tabular-nums">
                  <span className="text-[var(--app-text-muted)]">
                    {formatShortIdDate(activeHoveredPoint.entry.gameDate)}
                  </span>
                  <span className="font-semibold text-[var(--app-text)]">
                    {getChangeTypeLabel(activeHoveredPoint.entry.changeType)}
                  </span>
                  <span
                    className={`font-bold ${
                      activeHoveredPoint.entry.balanceAfter < 0
                        ? 'text-amber-500 dark:text-amber-300'
                        : 'text-[var(--club-accent-text)]'
                    }`}
                  >
                    {formatClubFinanceCurrency(
                      activeHoveredPoint.entry.balanceAfter,
                      currency
                    )}
                  </span>
                </div>
              )}
            </div>

            {!chartModel ? (
              <div className="py-10 text-center text-xs text-[var(--app-text-muted)]">
                {t('clubProfile.finance.noChartData')}
              </div>
            ) : (
              <div className="w-full">
                <svg
                  viewBox={`0 0 ${chartModel.width} ${chartModel.height}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="w-full h-44 sm:h-52 select-none"
                  role="img"
                  aria-label={t('clubProfile.finance.chartAria')}
                  onMouseLeave={() => setHoveredPointIdx(null)}
                >
                  <defs>
                    <linearGradient
                      id="clubFinanceAreaGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={isNegativeBalance ? '#f59e0b' : '#10b981'}
                        stopOpacity="0.28"
                      />
                      <stop
                        offset="100%"
                        stopColor={isNegativeBalance ? '#f59e0b' : '#10b981'}
                        stopOpacity="0.02"
                      />
                    </linearGradient>
                  </defs>

                  {/* Y-axis grid lines */}
                  {chartModel.yTicks.map((tick, idx) => (
                    <g key={idx}>
                      <line
                        x1={chartModel.padLeft}
                        x2={chartModel.width - chartModel.padRight}
                        y1={tick.y}
                        y2={tick.y}
                        stroke="currentColor"
                        strokeOpacity="0.12"
                        strokeWidth="1"
                      />
                      <text
                        x={chartModel.padLeft - 8}
                        y={tick.y + 4}
                        textAnchor="end"
                        className="fill-[var(--app-text-muted)] text-[10px] font-mono tabular-nums"
                      >
                        {tick.label}
                      </text>
                    </g>
                  ))}

                  {/* Zero horizontal dashed reference if balance crosses 0 */}
                  {chartModel.zeroLineY !== null && (
                    <line
                      x1={chartModel.padLeft}
                      x2={chartModel.width - chartModel.padRight}
                      y1={chartModel.zeroLineY}
                      y2={chartModel.zeroLineY}
                      stroke="#f59e0b"
                      strokeOpacity="0.55"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  )}

                  {/* Area under curve */}
                  {chartModel.areaPath && (
                    <path
                      d={chartModel.areaPath}
                      fill="url(#clubFinanceAreaGrad)"
                    />
                  )}

                  {/* Line */}
                  {chartModel.coordinates.length > 1 && (
                    <path
                      d={chartModel.linePath}
                      fill="none"
                      stroke={isNegativeBalance ? '#f59e0b' : '#10b981'}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Points */}
                  {chartModel.coordinates.map((pt, idx) => {
                    const isHovered = hoveredPointIdx === idx;
                    const pointColor =
                      pt.entry.balanceAfter < 0 ? '#f59e0b' : '#10b981';
                    return (
                      <g key={pt.entry.id}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={12}
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPointIdx(idx)}
                          onClick={() => setHoveredPointIdx(idx)}
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 6 : 4}
                          fill={pointColor}
                          stroke="var(--app-surface)"
                          strokeWidth="2"
                          className="pointer-events-none transition-all"
                        />
                        {(idx === 0 ||
                          idx === chartModel.coordinates.length - 1) && (
                          <text
                            x={pt.x}
                            y={chartModel.height - 10}
                            textAnchor={
                              idx === 0 && chartModel.coordinates.length > 1
                                ? 'start'
                                : idx === chartModel.coordinates.length - 1 &&
                                    chartModel.coordinates.length > 1
                                  ? 'end'
                                  : 'middle'
                            }
                            className="fill-[var(--app-text-muted)] text-[10px]"
                          >
                            {formatShortIdDate(pt.entry.gameDate)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* History Ledger */}
          <div className={`${APP_CARD_CLS} overflow-hidden`}>
            <div className="p-4 sm:p-5 border-b border-[var(--app-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider tabular-nums">
                  {t('clubProfile.finance.historyTitle', {
                    count: searchedLedgerEntries.length,
                  })}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSortOrder((prev) => (prev === 'DESC' ? 'ASC' : 'DESC'))
                    }
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    <span>
                      {sortOrder === 'DESC'
                        ? t('clubProfile.finance.newest')
                        : t('clubProfile.finance.chronological')}
                    </span>
                  </AppButton>
                  <TableDensityControl
                    density={ledgerDensity}
                    onChange={setLedgerDensity}
                  />
                  <ColumnVisibilityControl
                    columns={FINANCE_LEDGER_COLUMNS}
                    isVisible={isLedgerColVisible}
                    onToggle={toggleLedgerCol}
                    onReset={resetLedgerCols}
                    hiddenCount={hiddenLedgerColsCount}
                  />
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder={t('clubProfile.finance.searchPlaceholder')}
                  className={`${APP_INPUT_CLS} !pl-10`}
                />
              </div>
            </div>

            {searchedLedgerEntries.length === 0 ? (
              <AppEmptyState
                icon={<Wallet className="w-6 h-6" />}
                title={t('clubProfile.finance.emptyTitle')}
                description={t('clubProfile.finance.emptyDescription')}
                className="border-none shadow-none rounded-none"
              />
            ) : (
              <>
                {/* Mobile Cards (< 768px) */}
                <div className="md:hidden divide-y divide-[var(--app-border)]">
                  {visibleLedgerEntries.map((entry, idx) => {
                    const isInitial = entry.kind === 'INITIAL';
                    const isPositive = !isInitial && entry.delta > 0;
                    const isNegative = !isInitial && entry.delta < 0;

                    return (
                      <StaggerItem key={entry.id} index={idx}>
                        <div className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="text-sm font-bold text-[var(--app-text)] truncate max-w-[200px]"
                                title={getChangeTypeLabel(entry.changeType)}
                              >
                                {getChangeTypeLabel(entry.changeType)}
                              </span>
                              {entry.isCarryoverInitial && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border border-[var(--app-border)]">
                                  {t('clubProfile.finance.autoBadge')}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                              {entry.gameDate
                                ? formatShortIdDate(entry.gameDate)
                                : '-'}{' '}
                              {t('clubProfile.finance.seasonInline', {
                                season: entry.seasonYear || '-',
                              })}
                            </span>
                          </div>

                          <ResponsiveActionMenu
                            ariaLabel={t('clubProfile.finance.actionMenuAria', {
                              type: getChangeTypeLabel(entry.changeType),
                            })}
                            items={[
                              {
                                id: 'edit',
                                label: t('clubProfile.finance.editEntry'),
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => handleOpenEditModal(entry),
                              },
                              {
                                id: 'delete',
                                label: t('clubProfile.finance.deleteEntry'),
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                tone: 'danger',
                                onClick: () => setDeleteTarget(entry),
                              },
                            ]}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--app-surface-2)] p-2.5 rounded-xl border border-[var(--app-border)] tabular-nums">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-[var(--app-text-muted)] block">
                              {t('clubProfile.finance.deltaShort')}
                            </span>
                            <span
                              className={`font-bold ${
                                isInitial
                                  ? 'text-[var(--app-text)]'
                                  : isPositive
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : isNegative
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-[var(--app-text-muted)]'
                              }`}
                            >
                              {isInitial
                                ? entry.isCarryoverInitial
                                  ? t('clubProfile.finance.carriedOver')
                                  : formatClubFinanceCurrency(
                                      entry.amount,
                                      currency
                                    )
                                : formatClubFinanceCurrency(
                                    entry.delta,
                                    currency,
                                    true
                                  )}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] uppercase tracking-wider text-[var(--app-text-muted)] block">
                              {t('clubProfile.finance.balanceAfterShort')}
                            </span>
                            <span
                              className={`font-bold ${
                                entry.balanceAfter < 0
                                  ? 'text-amber-500 dark:text-amber-300'
                                  : 'text-[var(--app-text)]'
                              }`}
                            >
                              {formatClubFinanceCurrency(
                                entry.balanceAfter,
                                currency
                              )}
                            </span>
                          </div>
                        </div>

                        {entry.note && (
                          <p className="text-xs text-[var(--app-text-secondary)] break-words">
                            {entry.note}
                          </p>
                        )}
                        </div>
                      </StaggerItem>
                    );
                  })}
                </div>

                {/* Desktop Table (>= 768px) */}
                <ScrollableTableContainer className="hidden md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold`}>{t('clubProfile.finance.columns.gameDate')}</th>
                        {isLedgerColVisible('type') && (
                          <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold`}>{t('clubProfile.finance.columns.type')}</th>
                        )}
                        {isLedgerColVisible('delta') && (
                          <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold text-right`}>
                            {t('clubProfile.finance.columns.delta')}
                          </th>
                        )}
                        {isLedgerColVisible('balanceAfter') && (
                          <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold text-right`}>
                            {t('clubProfile.finance.columns.balanceAfter')}
                          </th>
                        )}
                        {isLedgerColVisible('note') && (
                          <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold`}>{t('clubProfile.finance.columns.note')}</th>
                        )}
                        {isLedgerColVisible('season') && (
                          <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold`}>{t('clubProfile.finance.columns.season')}</th>
                        )}
                        <th className={`${isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5'} font-semibold text-right w-24`}>
                          {t('clubProfile.finance.actions')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text)]">
                      {visibleLedgerEntries.map((entry) => {
                        const isInitial = entry.kind === 'INITIAL';
                        const isPositive = !isInitial && entry.delta > 0;
                        const isNegative = !isInitial && entry.delta < 0;
                        const cellPad = isLedgerCompact ? 'py-2 px-3' : 'py-3 px-3.5';

                        return (
                          <tr
                            key={entry.id}
                            className="hover:bg-[var(--app-surface-2)]/60 transition-colors"
                          >
                            <td className={`${cellPad} whitespace-nowrap text-[var(--app-text-secondary)] tabular-nums`}>
                              {entry.gameDate
                                ? formatShortIdDate(entry.gameDate)
                                : '-'}
                            </td>
                            {isLedgerColVisible('type') && (
                              <td className={`${cellPad} font-semibold whitespace-nowrap`}>
                                {getChangeTypeLabel(entry.changeType)}
                                {entry.isCarryoverInitial && (
                                  <span className="ml-1.5 text-[10px] font-normal text-[var(--app-text-muted)]">
                                    {t('clubProfile.finance.autoSuffix')}
                                  </span>
                                )}
                              </td>
                            )}
                            {isLedgerColVisible('delta') && (
                              <td
                                className={`${cellPad} text-right font-bold whitespace-nowrap tabular-nums ${
                                  isInitial
                                    ? 'text-[var(--app-text-secondary)]'
                                    : isPositive
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : isNegative
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-[var(--app-text-muted)]'
                                }`}
                              >
                                {isInitial
                                  ? entry.isCarryoverInitial
                                    ? t('clubProfile.finance.carriedOver')
                                    : formatClubFinanceCurrency(
                                        entry.amount,
                                        currency
                                      )
                                  : formatClubFinanceCurrency(
                                      entry.delta,
                                      currency,
                                      true
                                    )}
                              </td>
                            )}
                            {isLedgerColVisible('balanceAfter') && (
                              <td
                                className={`${cellPad} text-right font-bold whitespace-nowrap tabular-nums ${
                                  entry.balanceAfter < 0
                                    ? 'text-amber-500 dark:text-amber-300'
                                    : 'text-[var(--app-text)]'
                                }`}
                              >
                                {formatClubFinanceCurrency(
                                  entry.balanceAfter,
                                  currency
                                )}
                              </td>
                            )}
                            {isLedgerColVisible('note') && (
                              <td
                                className={`${cellPad} text-[var(--app-text-secondary)] max-w-xs truncate`}
                                title={entry.note || undefined}
                              >
                                {entry.note || (
                                  <span className="opacity-40">-</span>
                                )}
                              </td>
                            )}
                            {isLedgerColVisible('season') && (
                              <td className={`${cellPad} whitespace-nowrap text-[var(--app-text-muted)] tabular-nums`}>
                                {entry.seasonYear || '-'}
                              </td>
                            )}
                            <td className={`${cellPad} text-right whitespace-nowrap`}>
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(entry)}
                                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                                  title={t('clubProfile.finance.editEntryTitle')}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(entry)}
                                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                                  title={t('clubProfile.finance.deleteEntryTitle')}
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
                  totalCount={searchedLedgerEntries.length}
                  visibleCount={visibleLedgerCount}
                  step={20}
                  onLoadMore={setVisibleLedgerCount}
                  itemLabel={t('clubProfile.finance.itemLabel')}
                />
              </>
            )}
          </div>
        </>
      )}

      {/* Modal: Kelola Jenis Perubahan */}
      <ResponsiveModal
        isOpen={isManageTypesOpen}
        onClose={() => {
          setIsManageTypesOpen(false);
          setEditingTypeIdx(null);
        }}
        title={t('clubProfile.finance.manageTypesTitle')}
        icon={<Tag className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-lg"
        mobileVariant="bottom-sheet"
        footer={
          <div className="flex items-center justify-between gap-2">
            <AppButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetChangeTypes}
              disabled={saving}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('clubProfile.finance.restoreDefaults')}</span>
            </AppButton>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsManageTypesOpen(false)}
            >
              {t('common.close')}
            </AppButton>
          </div>
        }
      >
        <div className="space-y-4">
          {typeManagerError && (
            <AppAlert tone="danger">{typeManagerError}</AppAlert>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newTypeName}
              onChange={(e) => setNewTypeName(e.target.value)}
              placeholder={t('clubProfile.finance.newTypePlaceholder')}
              className={`${APP_INPUT_CLS} flex-1`}
            />
            <AppButton
              type="button"
              variant="primary"
              onClick={handleAddChangeType}
              disabled={saving}
              className="shrink-0 w-full sm:w-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('clubProfile.finance.add')}</span>
            </AppButton>
          </div>

          <div className="space-y-2">
            {financeData.changeTypes.map((typeLabel, idx) => (
              <div
                key={`${typeLabel}_${idx}`}
                className="p-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-between gap-2 text-xs"
              >
                {editingTypeIdx === idx ? (
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editingTypeValue}
                      onChange={(e) => setEditingTypeValue(e.target.value)}
                      className={`${APP_INPUT_CLS} flex-1 min-w-[140px]`}
                      autoFocus
                    />
                    <AppButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => handleSaveRenameType(idx)}
                      disabled={saving}
                    >
                      {t('common.save')}
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingTypeIdx(null);
                        setEditingTypeValue('');
                      }}
                    >
                      {t('common.cancel')}
                    </AppButton>
                  </div>
                ) : (
                  <>
                    <span className="text-[var(--app-text)] font-medium truncate">
                      {getChangeTypeLabel(typeLabel)}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTypeIdx(idx);
                          setEditingTypeValue(typeLabel);
                        }}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] cursor-pointer"
                        title={t('clubProfile.finance.renameTypeTitle')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChangeType(idx)}
                        disabled={saving || financeData.changeTypes.length <= 1}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer disabled:opacity-40"
                        title={t('clubProfile.finance.deleteTypeTitle')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </ResponsiveModal>

      {/* Modal: Edit Ledger Entry */}
      <ResponsiveModal
        isOpen={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        closeDisabled={saving}
        title={t('clubProfile.finance.editEntryModalTitle')}
        icon={<Edit2 className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setEditingEntry(null)}
              disabled={saving}
            >
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="club-finance-edit-form"
              variant="primary"
              disabled={saving}
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{t('clubProfile.finance.saveRecalculate')}</span>
            </AppButton>
          </div>
        }
      >
        {editingEntry && (
          <form
            id="club-finance-edit-form"
            onSubmit={handleSaveEditEntry}
            className="space-y-4"
          >
            {editError && <AppAlert tone="danger">{editError}</AppAlert>}

            {editingEntry.isCarryoverInitial ? (
              <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text-secondary)] break-words">
                {t('clubProfile.finance.carryoverHelpPrefix')}
                <strong className="text-[var(--app-text)] tabular-nums">
                  {formatClubFinanceCurrency(editingEntry.amount, currency)}
                </strong>
                {t('clubProfile.finance.carryoverHelpSuffix')}
              </div>
            ) : (
              <>
                {editingEntry.kind !== 'INITIAL' && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                      {t('clubProfile.finance.direction')}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'ADD', label: t('clubProfile.finance.addPlus') },
                          { id: 'SUBTRACT', label: t('clubProfile.finance.subtractMinus') },
                          { id: 'CORRECTION', label: t('clubProfile.finance.correctionPlusMinus') },
                        ] as { id: ClubFinanceEntryKind; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEditKind(opt.id)}
                          className={`min-h-[40px] py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                            editKind === opt.id
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                      {editKind === 'INITIAL'
                        ? t('clubProfile.finance.initialAmountEdit', { currency })
                        : editKind === 'CORRECTION'
                          ? t('clubProfile.finance.correctionAmountEdit', { currency })
                          : t('clubProfile.finance.amountEdit', { currency })}
                    </label>
                    <input
                      type="text"
                      value={editAmountInput}
                      onChange={(e) => setEditAmountInput(e.target.value)}
                      onBlur={() => {
                        if (parsedEditPreview.value !== null) {
                          setEditAmountInput(
                            formatNumberWithDots(parsedEditPreview.value)
                          );
                        }
                      }}
                      className={`${APP_INPUT_CLS} tabular-nums`}
                      required
                    />
                    {editAmountInput.trim() && (
                      <span
                        className={`text-[11px] block mt-1 tabular-nums ${
                          parsedEditPreview.value !== null
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-500'
                        }`}
                      >
                        {parsedEditPreview.value !== null
                          ? t('clubProfile.finance.parsed', {
                              value: formatClubFinanceCurrency(
                                parsedEditPreview.value,
                                currency,
                                editKind === 'CORRECTION'
                              ),
                            })
                          : parsedEditPreview.error}
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                      {t('clubProfile.finance.season')}
                    </label>
                    <select
                      value={editSeasonId}
                      onChange={(e) => setEditSeasonId(e.target.value)}
                      className={`${APP_SELECT_CLS} w-full`}
                    >
                      {seasons.map((s) => (
                        <option key={s.id} value={s.id}>
                          {t('clubProfile.finance.seasonScope', {
                            season: s.seasonYear,
                          })}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                  {t('clubProfile.finance.columns.gameDate')}
                </label>
                <DatePicker
                  value={editDateInput}
                  onChange={(iso) => setEditDateInput(iso || editDateInput)}
                  size="sm"
                  label={t('clubProfile.finance.editDateLabel')}
                  ariaLabel={t('clubProfile.finance.editDateLabel')}
                />
              </div>

              {editKind !== 'INITIAL' && !editingEntry.isCarryoverInitial && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                    {t('clubProfile.finance.changeTypeLabel')}
                  </label>
                  <select
                    value={editChangeType}
                    onChange={(e) => setEditChangeType(e.target.value)}
                    className={`${APP_SELECT_CLS} w-full`}
                  >
                    {Array.from(
                      new Set([...financeData.changeTypes, editChangeType])
                    )
                      .filter(Boolean)
                      .map((typeLabel) => (
                        <option key={typeLabel} value={typeLabel}>
                          {getChangeTypeLabel(typeLabel)}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                {t('clubProfile.finance.note')}
              </label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className={APP_INPUT_CLS}
              />
            </div>
          </form>
        )}
      </ResponsiveModal>

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteEntry}
        title={t('clubProfile.finance.deleteModalTitle')}
        message={
          deleteTarget
            ? t('clubProfile.finance.deleteModalMessage', {
                type: getChangeTypeLabel(deleteTarget.changeType),
                date: formatShortIdDate(deleteTarget.gameDate),
              })
            : ''
        }
        confirmLabel={t('clubProfile.finance.confirmDelete')}
        isDestructive={true}
      />
    </div>
  );
};
