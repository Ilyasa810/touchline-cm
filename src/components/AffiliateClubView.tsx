import React, { useState, useEffect, useMemo } from 'react';
import {
  AffiliateApprovalOutcome,
  AffiliateApprovalRecord,
  AffiliateClubEntry,
  AffiliateClubsData,
  AffiliateClubsSettings,
  AffiliateOwnerApproval,
  AffiliateRelationshipHistoryEntry,
  AffiliateTransaction,
  AvailableClubItem,
  CareerSave,
  DEFAULT_AFFILIATE_CLUBS_SETTINGS,
  DEFAULT_OWNER_OBJECTIVES_SETTINGS,
  OwnerObjective,
  Player,
  Season,
} from '../types';
import {
  getAffiliateClubs,
  getOwnerObjectives,
  getTrainingCenter,
  getWorldTour,
  saveAffiliateClubs,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  getEffectiveAgeReferenceDate,
  isValidIsoDate,
  resolvePlayerAge,
} from '../utils/age';
import { formatShortIdDate } from '../utils/medicalCenter';
import {
  AFFILIATE_SOURCE_LABELS,
  AFFILIATE_STATUS_META,
  buildManualApprovalRecord,
  calculateClubSummary,
  clampRelationship,
  computeRejectionCooldownEndDate,
  countOccupiedAffiliateSlots,
  evaluateAutomaticOwnerApproval,
  formatAffiliateEuro,
  generateRandomAffiliateOffers,
  getAffiliateLevelSuggestion,
  getClubSeasonQuotaStatus,
  getEffectiveAffiliateBenefits,
  getEffectiveMinRelationship,
  getReapplyEligibility,
  migrateLegacyAffiliatesFromSeasons,
  RandomOfferDraft,
  resolveAffiliateStatus,
  UNCERTAINTY_LEVEL_META,
} from '../utils/affiliateClubs';
import {
  AFFILIATE_TX_TYPE_LABEL_KEYS,
  AffiliateTransactionModal,
} from './AffiliateTransactionModal';
import { useT } from '../context/LanguageContext';
import { AffiliateFormModal } from './AffiliateFormModal';
import { AffiliateSettingsPanel } from './AffiliateSettingsPanel';
import { ConfirmModal } from './ConfirmModal';
import { DatePicker } from './DatePicker';
import {
  APP_CARD_CLS,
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
  TableDensityControl,
  WorkspaceSkeleton,
  useColumnVisibility,
  useDebouncedValue,
  useTableDensity,
} from './ui/DesignSystem';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  Award,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dices,
  Edit2,
  FileText,
  Gauge,
  History,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';

interface AffiliateClubViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  saves: CareerSave[];
  players: Player[];
  externalGameDate?: string;
  dateSyncVersion?: number;
}

type StatusFilter =
  | 'ALL'
  | 'ACTIVE'
  | 'PENDING_APPROVAL'
  | 'SUSPENDED'
  | 'UNAVAILABLE'
  | 'ENDED';

export const AffiliateClubView: React.FC<AffiliateClubViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  saves,
  players,
  externalGameDate,
  dateSyncVersion,
}) => {
  const t = useT();
  const fallbackGameDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  const [data, setData] = useState<AffiliateClubsData | null>(null);
  const [ownerTrustValue, setOwnerTrustValue] = useState<number>(
    DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustValue
  );
  const [ownerTrustMin, setOwnerTrustMin] = useState<number>(
    DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMin
  );
  const [ownerTrustMax, setOwnerTrustMax] = useState<number>(
    DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMax
  );
  const [ownerObjectivesList, setOwnerObjectivesList] = useState<OwnerObjective[]>([]);
  const [currentGameDate, setCurrentGameDate] = useState<string>(fallbackGameDate);
  const [availableGameClubs, setAvailableGameClubs] = useState<AvailableClubItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [clubSearch, setClubSearch] = useState('');
  const debouncedClubSearch = useDebouncedValue(clubSearch, 220);
  const [visibleAffiliatesCount, setVisibleAffiliatesCount] = useState(20);
  const [visibleTxByClub, setVisibleTxByClub] = useState<Record<string, number>>({});
  const [visibleRelByClub, setVisibleRelByClub] = useState<Record<string, number>>({});
  const [showSettings, setShowSettings] = useState(false);

  const relHistoryColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'date', label: t('affiliate.columns.dateSeason') },
      { id: 'event', label: t('affiliate.columns.eventReason'), locked: true },
      { id: 'delta', label: t('affiliate.columns.change') },
      { id: 'score', label: t('affiliate.columns.relationshipScore') },
    ],
    [t]
  );

  const legacySeasonColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'season', label: t('affiliate.columns.season'), locked: true },
      { id: 'startDate', label: t('affiliate.columns.startDate') },
      { id: 'endDate', label: t('affiliate.columns.endDate') },
    ],
    [t]
  );

  const affiliateTxColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'type', label: t('affiliate.columns.type') },
      { id: 'player', label: t('affiliate.columns.player'), locked: true },
      { id: 'date', label: t('affiliate.columns.dateSeason') },
      { id: 'details', label: t('affiliate.columns.details') },
      { id: 'status', label: t('affiliate.columns.status') },
      { id: 'actions', label: t('affiliate.columns.actions'), locked: true },
    ],
    [t]
  );

  const relHistCols = useColumnVisibility('aff_rel_history', relHistoryColumns);
  const legacyCols = useColumnVisibility('aff_legacy_seasons', legacySeasonColumns);
  const txCols = useColumnVisibility('aff_transactions', affiliateTxColumns);
  const {
    density: txDensity,
    setDensity: setTxDensity,
    isCompact: isTxCompact,
  } = useTableDensity('aff_transactions');

  // Random Offers
  const [offers, setOffers] = useState<RandomOfferDraft[]>([]);
  const [showOffersPanel, setShowOffersPanel] = useState(false);
  const [offerManualClubInputs, setOfferManualClubInputs] = useState<
    Record<string, string>
  >({});

  // Add/Edit Affiliate Modal
  const [isClubModalOpen, setIsClubModalOpen] = useState(false);
  const [editingClub, setEditingClub] = useState<AffiliateClubEntry | null>(null);
  const [prefilledOffer, setPrefilledOffer] =
    useState<Partial<AffiliateClubEntry> | null>(null);
  const [acceptingOfferId, setAcceptingOfferId] = useState<string | null>(null);

  // Transaction Modal
  const [txModalClub, setTxModalClub] = useState<AffiliateClubEntry | null>(null);
  const [editingTx, setEditingTx] = useState<AffiliateTransaction | null>(null);

  // Relationship Event Modal
  const [relModalClub, setRelModalClub] = useState<AffiliateClubEntry | null>(null);
  const [selectedRelEventId, setSelectedRelEventId] = useState<string>('');
  const [customRelDelta, setCustomRelDelta] = useState<string>('0');
  const [customRelReason, setCustomRelReason] = useState<string>('');
  const [relEventDate, setRelEventDate] = useState<string>(fallbackGameDate);
  const [relEventSaving, setRelEventSaving] = useState(false);
  const [relModalError, setRelModalError] = useState<string | null>(null);

  // Expanded per-club drawers (relationship history, approval details/history & legacy season rows)
  const [expandedRelHistoryIds, setExpandedRelHistoryIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedApprovalIds, setExpandedApprovalIds] = useState<
    Record<string, boolean>
  >({});
  // Per-record "Lihat detail undian" toggle (tertutup secara bawaan)
  const [expandedDrawDetailIds, setExpandedDrawDetailIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedLegacyTableIds, setExpandedLegacyTableIds] = useState<
    Record<string, boolean>
  >({});

  // Pemberitahuan hasil penundaan owner yang selesai otomatis saat tanggal game maju
  const [deferredNotices, setDeferredNotices] = useState<
    {
      id: string;
      clubName: string;
      outcome: AffiliateApprovalOutcome;
      outcomeLabel: string;
      reasonText: string;
      conditions: string[];
    }[]
  >([]);

  // Brief status notice & disabled action tooltip
  const [statusNotice, setStatusNotice] = useState<{
    id: number;
    title: string;
    detail?: string;
    tone: 'emerald' | 'amber' | 'red';
  } | null>(null);
  const [activeDisabledTip, setActiveDisabledTip] = useState<{
    key: string;
    pinned: boolean;
  } | null>(null);

  // Confirm dialogs
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    type: 'END_AFFILIATE' | 'DELETE_AFFILIATE' | 'DELETE_TX';
    club?: AffiliateClubEntry;
    tx?: AffiliateTransaction;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive: boolean;
  }>({
    isOpen: false,
    type: 'DELETE_AFFILIATE',
    title: '',
    message: '',
    confirmLabel: '',
    isDestructive: true,
  });

  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => {
      setStatusNotice((prev) => (prev?.id === statusNotice.id ? null : prev));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  useEffect(() => {
    if (!activeDisabledTip?.pinned) return;
    const timer = window.setTimeout(() => {
      setActiveDisabledTip((prev) =>
        prev?.key === activeDisabledTip.key && prev.pinned ? null : prev
      );
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [activeDisabledTip]);

  const triggerStatusNotice = (
    title: string,
    detail?: string,
    tone: 'emerald' | 'amber' | 'red' = 'emerald'
  ) => {
    setStatusNotice({
      id: Date.now(),
      title,
      detail,
      tone,
    });
  };

  const otherSaves = useMemo(
    () => saves.filter((s) => s.id !== currentSave.id),
    [saves, currentSave.id]
  );

  // Initial Load & Automatic Legacy Migration
  useEffect(() => {
    let mounted = true;
    const loadAll = async () => {
      setLoading(true);
      setError(null);
      try {
        const [fetchedAff, fetchedOwnerObj, fetchedTc, fetchedWt] = await Promise.all([
          getAffiliateClubs(currentSave.id),
          getOwnerObjectives(currentSave.id).catch(() => null),
          getTrainingCenter(currentSave.id).catch(() => null),
          getWorldTour(currentSave.id).catch(() => null),
        ]);

        if (!mounted) return;

        const effectiveDate =
          fetchedTc?.settings?.currentGameDate &&
          isValidIsoDate(fetchedTc.settings.currentGameDate)
            ? fetchedTc.settings.currentGameDate.trim()
            : fallbackGameDate;
        setCurrentGameDate(effectiveDate);

        const effTrustVal = fetchedOwnerObj
          ? fetchedOwnerObj.trustValue
          : DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustValue;
        const effTrustMin =
          fetchedOwnerObj?.settings?.trustMin ??
          DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMin;
        const effTrustMax =
          fetchedOwnerObj?.settings?.trustMax ??
          DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMax;
        const effObjectives = fetchedOwnerObj?.objectives || [];

        setOwnerTrustValue(effTrustVal);
        setOwnerTrustMin(effTrustMin);
        setOwnerTrustMax(effTrustMax);
        setOwnerObjectivesList(effObjectives);

        setAvailableGameClubs(fetchedWt?.availableGameConfig?.clubs || []);

        const baseSettings: AffiliateClubsSettings =
          fetchedAff?.settings ||
          JSON.parse(JSON.stringify(DEFAULT_AFFILIATE_CLUBS_SETTINGS));

        let nextData: AffiliateClubsData;

        if (!fetchedAff || !fetchedAff.migratedFromLegacy) {
          const legacyClubs = migrateLegacyAffiliatesFromSeasons(seasons, baseSettings);
          const existingAffs = fetchedAff?.affiliates || [];
          const existingNames = new Set(
            existingAffs.map((a) => a.clubName.trim().toLowerCase())
          );
          const mergedAffs = [
            ...existingAffs,
            ...legacyClubs.filter(
              (lc) => !existingNames.has(lc.clubName.trim().toLowerCase())
            ),
          ];

          const draftToSave: Partial<AffiliateClubsData> = {
            id: 'data',
            saveId: currentSave.id,
            userId: currentSave.userId,
            migratedFromLegacy: true,
            settings: baseSettings,
            affiliates: mergedAffs,
            relationshipHistory: fetchedAff?.relationshipHistory || [],
            transactions: fetchedAff?.transactions || [],
            approvalHistory: fetchedAff?.approvalHistory || [],
            createdAt: fetchedAff?.createdAt || new Date().toISOString(),
          };

          const saved = await saveAffiliateClubs(
            currentSave.id,
            currentSave.userId,
            draftToSave
          );
          if (!mounted) return;
          nextData = saved;
        } else {
          nextData = fetchedAff;
        }

        // Cek apakah ada pengajuan "Ditunda" yang tanggal pertimbangannya sudah lewat
        const dueDeferred = nextData.affiliates.filter(
          (club) =>
            club.status === 'PENDING_APPROVAL' &&
            club.isDeferred &&
            isValidIsoDate(club.deferredResolveDate) &&
            isValidIsoDate(effectiveDate) &&
            effectiveDate.trim() >= club.deferredResolveDate.trim()
        );

        if (dueDeferred.length > 0) {
          let runningAffiliates = [...nextData.affiliates];
          let runningHistory = [...(nextData.approvalHistory || [])];
          const resolvedSummaries: {
            id: string;
            clubName: string;
            outcome: AffiliateApprovalOutcome;
            outcomeLabel: string;
            reasonText: string;
            conditions: string[];
          }[] = [];

          for (const dueClub of dueDeferred) {
            const { updatedClub, record } = evaluateAutomaticOwnerApproval({
              club: dueClub,
              affiliates: runningAffiliates,
              settings: nextData.settings || baseSettings,
              ownerTrustValue: effTrustVal,
              ownerTrustMin: effTrustMin,
              ownerTrustMax: effTrustMax,
              ownerObjectives: effObjectives,
              currentGameDate: effectiveDate,
              activeSeasonYear: currentSeason.seasonYear,
              excludeDeferred: true,
              t,
            });
            runningAffiliates = runningAffiliates.map((a) =>
              a.id === dueClub.id ? updatedClub : a
            );
            runningHistory = [record, ...runningHistory];
            resolvedSummaries.push({
              id: record.id,
              clubName: dueClub.clubName,
              outcome: record.outcome,
              outcomeLabel: record.outcomeLabel,
              reasonText: record.reasonText,
              conditions: record.conditions.map((c) => c.name),
            });
          }

          const savedAfterDeferred = await saveAffiliateClubs(
            currentSave.id,
            currentSave.userId,
            {
              ...nextData,
              affiliates: runningAffiliates,
              approvalHistory: runningHistory,
            }
          );
          if (!mounted) return;
          nextData = savedAfterDeferred;
          setDeferredNotices(resolvedSummaries);

          const first = resolvedSummaries[0];
          if (resolvedSummaries.length === 1 && first) {
            triggerStatusNotice(
              t('affiliate.view.noticeDeferredSingle', {
                outcome: first.outcomeLabel,
              }),
              `${first.clubName}${first.reasonText ? ` — ${first.reasonText}` : ''}`,
              first.outcome === 'REJECTED'
                ? 'red'
                : first.outcome === 'APPROVED_WITH_CONDITIONS'
                ? 'amber'
                : 'emerald'
            );
          } else {
            triggerStatusNotice(
              t('affiliate.view.noticeDeferredMany', {
                count: resolvedSummaries.length,
              }),
              resolvedSummaries
                .map((s) => `${s.clubName} (${s.outcomeLabel})`)
                .join(', '),
              'amber'
            );
          }
        } else {
          setDeferredNotices([]);
        }

        setData(nextData);
        if (nextData.pendingOffers && nextData.pendingOffers.length > 0) {
          setOffers(nextData.pendingOffers);
          setShowOffersPanel(true);
        } else {
          setOffers([]);
        }
      } catch (err: unknown) {
        if (mounted) {
          setError(formatFirestoreError(err));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadAll();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSave.userId, fallbackGameDate]);

  useEffect(() => {
    if (externalGameDate && isValidIsoDate(externalGameDate)) {
      setCurrentGameDate(externalGameDate.trim());
    }
    if (!dateSyncVersion) return;
    let mounted = true;
    Promise.all([
      getAffiliateClubs(currentSave.id).catch(() => null),
      getOwnerObjectives(currentSave.id).catch(() => null),
    ]).then(([freshAff, freshOwner]) => {
      if (!mounted) return;
      if (freshAff) {
        setData(freshAff);
        if (freshAff.pendingOffers && freshAff.pendingOffers.length > 0) {
          setOffers(freshAff.pendingOffers);
        } else {
          setOffers([]);
        }
      }
      if (freshOwner) {
        setOwnerTrustValue(freshOwner.trustValue);
        setOwnerObjectivesList(freshOwner.objectives || []);
      }
    });
    return () => {
      mounted = false;
    };
  }, [externalGameDate, dateSyncVersion, currentSave.id]);

  const settings = data?.settings || DEFAULT_AFFILIATE_CLUBS_SETTINGS;
  const affiliates = data?.affiliates || [];
  const relationshipHistory = data?.relationshipHistory || [];
  const transactions = data?.transactions || [];
  const approvalHistory = data?.approvalHistory || [];

  const usedSlots = useMemo(() => countOccupiedAffiliateSlots(affiliates), [affiliates]);
  const isSlotsFull = usedSlots >= settings.maxSlots;
  const isTrustBelowMin =
    settings.minOwnerTrustToPropose > 0 &&
    ownerTrustValue < settings.minOwnerTrustToPropose;
  const cannotProposeReason = isTrustBelowMin
    ? t('affiliate.view.cannotProposeTrust', {
        value: ownerTrustValue,
        min: settings.minOwnerTrustToPropose,
      })
    : isSlotsFull
    ? t('affiliate.view.cannotProposeSlots', {
        used: usedSlots,
        max: settings.maxSlots,
      })
    : null;

  const persistData = async (next: AffiliateClubsData): Promise<AffiliateClubsData> => {
    setError(null);
    try {
      const saved = await saveAffiliateClubs(currentSave.id, currentSave.userId, next);
      setData(saved);
      return saved;
    } catch (err: unknown) {
      const msg = formatFirestoreError(err);
      setError(msg);
      throw new Error(msg);
    }
  };

  // Handlers: Propose / Edit Affiliate
  const handleOpenPropose = () => {
    if (cannotProposeReason) return;
    setEditingClub(null);
    setPrefilledOffer(null);
    setAcceptingOfferId(null);
    setIsClubModalOpen(true);
  };

  const handleOpenEditClub = (club: AffiliateClubEntry) => {
    setEditingClub(club);
    setPrefilledOffer(null);
    setAcceptingOfferId(null);
    setIsClubModalOpen(true);
  };

  const handleSaveAffiliateEntry = async (
    entry: AffiliateClubEntry,
    isEdit: boolean
  ) => {
    if (!data) return;
    const prevEntry = isEdit
      ? data.affiliates.find((a) => a.id === entry.id) || null
      : null;

    let finalEntry = entry;
    let nextApprovalHistory: AffiliateApprovalRecord[] = isEdit
      ? (data.approvalHistory || []).map((h) =>
          h.affiliateId === entry.id ? { ...h, clubName: entry.clubName } : h
        )
      : data.approvalHistory || [];

    if (
      settings.allowManualApproval &&
      entry.ownerApproval !== 'PENDING' &&
      (!prevEntry || prevEntry.ownerApproval !== entry.ownerApproval)
    ) {
      const manualRec = buildManualApprovalRecord({
        club: entry,
        newApproval: entry.ownerApproval,
        ownerTrustValue,
        ownerTrustMax,
        currentGameDate,
        activeSeasonYear: currentSeason.seasonYear,
        t,
      });
      nextApprovalHistory = [manualRec, ...nextApprovalHistory];
      finalEntry = {
        ...entry,
        currentSubmissionEvaluated: true,
        isDeferred: false,
        deferredStartedDate: '',
        deferredResolveDate: '',
        rejectedGameDate: entry.ownerApproval === 'REJECTED' ? currentGameDate : '',
        rejectedCooldownEndDate:
          entry.ownerApproval === 'REJECTED'
            ? computeRejectionCooldownEndDate(currentGameDate, settings)
            : '',
        rejectedOwnerTrust: entry.ownerApproval === 'REJECTED' ? ownerTrustValue : null,
        lastApprovalRecordId: manualRec.id,
        lastApprovalOutcome: manualRec.outcome,
        lastApprovalReason: '',
      };
    }

    const nextAffiliates = isEdit
      ? data.affiliates.map((a) => (a.id === finalEntry.id ? finalEntry : a))
      : [finalEntry, ...data.affiliates];

    // Also update clubName inside transactions/history if renamed
    const nextTx = isEdit
      ? data.transactions.map((t) =>
          t.affiliateId === finalEntry.id
            ? { ...t, clubName: finalEntry.clubName }
            : t
        )
      : data.transactions;
    const nextHist = isEdit
      ? data.relationshipHistory.map((h) =>
          h.affiliateId === finalEntry.id
            ? { ...h, clubName: finalEntry.clubName }
            : h
        )
      : data.relationshipHistory;

    const nextPendingOffers = acceptingOfferId
      ? (data.pendingOffers || offers).filter((o) => o.id !== acceptingOfferId)
      : data.pendingOffers || [];

    await persistData({
      ...data,
      affiliates: nextAffiliates,
      transactions: nextTx,
      relationshipHistory: nextHist,
      approvalHistory: nextApprovalHistory,
      pendingOffers: nextPendingOffers,
    });

    if (
      finalEntry.ownerApproval === 'APPROVED' &&
      finalEntry.status === 'ACTIVE' &&
      (!prevEntry || prevEntry.status !== 'ACTIVE')
    ) {
      triggerStatusNotice(
        t('affiliate.view.activeNoticeTitle'),
        t('affiliate.view.activeNoticeDetail', { club: finalEntry.clubName }),
        'emerald'
      );
    }

    if (acceptingOfferId) {
      setOffers(nextPendingOffers);
      setAcceptingOfferId(null);
    }
  };

  // Handler: Automatic Owner Decision ("Minta Persetujuan Owner")
  const handleRequestAutomaticApproval = async (club: AffiliateClubEntry) => {
    if (!data) return;
    if (
      club.status !== 'PENDING_APPROVAL' ||
      club.currentSubmissionEvaluated ||
      club.isDeferred
    ) {
      return;
    }

    const { updatedClub, record } = evaluateAutomaticOwnerApproval({
      club,
      affiliates: data.affiliates,
      settings,
      ownerTrustValue,
      ownerTrustMin,
      ownerTrustMax,
      ownerObjectives: ownerObjectivesList,
      currentGameDate,
      activeSeasonYear: currentSeason.seasonYear,
      t,
    });

    const previousData = data;
    const optimisticNext: AffiliateClubsData = {
      ...data,
      affiliates: data.affiliates.map((a) => (a.id === club.id ? updatedClub : a)),
      approvalHistory: [record, ...(data.approvalHistory || [])],
    };

    setData(optimisticNext);

    const reasonSnippet = record.reasonText ? ` — ${record.reasonText}` : '';

    if (record.outcome === 'APPROVED') {
      if (updatedClub.status === 'ACTIVE') {
        triggerStatusNotice(
          t('affiliate.view.approvedActiveTitle'),
          `${club.clubName}${reasonSnippet}`,
          'emerald'
        );
      } else {
        triggerStatusNotice(
          t('affiliate.view.approvedSuspendedTitle'),
          t('affiliate.view.approvedSuspendedDetail', {
            club: club.clubName,
            reason: reasonSnippet,
          }),
          'amber'
        );
      }
    } else if (record.outcome === 'APPROVED_WITH_CONDITIONS') {
      const condSummary =
        record.conditions.length > 0
          ? record.conditions.map((c) => c.name).join(', ')
          : t('affiliate.view.approvedConditionsDefault');
      triggerStatusNotice(
        t('affiliate.view.approvedConditionsTitle'),
        t('affiliate.view.approvedConditionsDetail', {
          club: club.clubName,
          conditions: condSummary,
          reason: reasonSnippet,
        }),
        updatedClub.status === 'ACTIVE' ? 'emerald' : 'amber'
      );
    } else if (record.outcome === 'DEFERRED') {
      triggerStatusNotice(
        t('affiliate.view.deferredNoticeTitle'),
        reasonSnippet
          ? `${club.clubName}${reasonSnippet}`
          : `${club.clubName}${t('affiliate.view.deferredNoticeFallback')}`,
        'amber'
      );
    } else {
      triggerStatusNotice(
        t('affiliate.view.rejectedOwnerTitle'),
        `${club.clubName}${reasonSnippet}`,
        'red'
      );
    }

    try {
      await persistData(optimisticNext);
    } catch {
      setData(previousData);
    }
  };

  // Handler: Reapply after rejection ("Ajukan ulang")
  const handleReapplyAffiliate = async (club: AffiliateClubEntry) => {
    if (!data) return;
    const elig = getReapplyEligibility({
      club,
      settings,
      ownerTrustValue,
      currentGameDate,
      cannotProposeReason,
      approvalHistory: data.approvalHistory || [],
      t,
    });
    if (!elig.isRejected || !elig.canReapply) return;

    const nextSubmissionNumber = Math.max(1, club.submissionNumber || 1) + 1;
    const updatedClub: AffiliateClubEntry = {
      ...club,
      ownerApproval: 'PENDING',
      status: 'PENDING_APPROVAL',
      submissionNumber: nextSubmissionNumber,
      currentSubmissionEvaluated: false,
      isDeferred: false,
      deferredStartedDate: '',
      deferredResolveDate: '',
      appliedConditions: [],
      rejectedGameDate: '',
      rejectedCooldownEndDate: '',
      rejectedOwnerTrust: null,
      lastApprovalOutcome: null,
      lastApprovalReason: '',
      updatedAt: new Date().toISOString(),
    };

    const previousData = data;
    const optimisticNext: AffiliateClubsData = {
      ...data,
      affiliates: data.affiliates.map((a) => (a.id === club.id ? updatedClub : a)),
    };

    setData(optimisticNext);
    triggerStatusNotice(
      t('affiliate.view.reapplyOpenedTitle'),
      t('affiliate.view.reapplyOpenedDetail', {
        club: club.clubName,
        number: nextSubmissionNumber,
      }),
      'emerald'
    );

    try {
      await persistData(optimisticNext);
    } catch {
      setData(previousData);
    }
  };

  // Handler: Manual Owner Approval override (only visible when settings.allowManualApproval is ON)
  const handleChangeOwnerApproval = async (
    club: AffiliateClubEntry,
    newApproval: AffiliateOwnerApproval
  ) => {
    if (!data || !settings.allowManualApproval) return;
    const effectiveMinRel = getEffectiveMinRelationship(club, settings);
    if (
      club.source === 'OTHER_SAVE' &&
      club.relationship < effectiveMinRel &&
      newApproval === 'APPROVED'
    ) {
      return;
    }

    const nextStatus = resolveAffiliateStatus({
      ownerApproval: newApproval,
      relationship: club.relationship,
      minRelationshipForActive: effectiveMinRel,
      isEnded: club.status === 'ENDED',
      source: club.source,
    });

    const now = new Date().toISOString();
    const manualRecord = buildManualApprovalRecord({
      club,
      newApproval,
      ownerTrustValue,
      ownerTrustMax,
      currentGameDate,
      activeSeasonYear: currentSeason.seasonYear,
      t,
    });

    const isReopeningFromRejected =
      newApproval === 'PENDING' && club.ownerApproval === 'REJECTED';

    const updatedClub: AffiliateClubEntry = {
      ...club,
      ownerApproval: newApproval,
      status: nextStatus,
      submissionNumber: isReopeningFromRejected
        ? Math.max(1, club.submissionNumber || 1) + 1
        : Math.max(1, club.submissionNumber || 1),
      currentSubmissionEvaluated: newApproval !== 'PENDING',
      isDeferred: false,
      deferredStartedDate: '',
      deferredResolveDate: '',
      appliedConditions: isReopeningFromRejected ? [] : club.appliedConditions || [],
      rejectedGameDate:
        newApproval === 'REJECTED'
          ? currentGameDate
          : newApproval === 'APPROVED' || isReopeningFromRejected
          ? ''
          : club.rejectedGameDate || '',
      rejectedCooldownEndDate:
        newApproval === 'REJECTED'
          ? computeRejectionCooldownEndDate(currentGameDate, settings)
          : newApproval === 'APPROVED' || isReopeningFromRejected
          ? ''
          : club.rejectedCooldownEndDate || '',
      rejectedOwnerTrust:
        newApproval === 'REJECTED'
          ? ownerTrustValue
          : newApproval === 'APPROVED' || isReopeningFromRejected
          ? null
          : club.rejectedOwnerTrust ?? null,
      lastApprovalRecordId: manualRecord.id,
      lastApprovalOutcome: newApproval === 'PENDING' ? null : manualRecord.outcome,
      lastApprovalReason: isReopeningFromRejected ? '' : club.lastApprovalReason || '',
      updatedAt: now,
    };

    const previousData = data;
    const optimisticNext: AffiliateClubsData = {
      ...data,
      affiliates: data.affiliates.map((a) => (a.id === club.id ? updatedClub : a)),
      approvalHistory: [manualRecord, ...(data.approvalHistory || [])],
    };

    setData(optimisticNext);

    if (newApproval === 'APPROVED') {
      if (nextStatus === 'ACTIVE') {
        triggerStatusNotice(
          t('affiliate.view.activeNoticeTitle'),
          t('affiliate.view.activeManualDetail', { club: club.clubName }),
          'emerald'
        );
      } else if (nextStatus === 'SUSPENDED') {
        triggerStatusNotice(
          t('affiliate.view.approvedSuspendedTitle'),
          t('affiliate.view.suspendedRelationshipDetail', {
            club: club.clubName,
            relationship: club.relationship,
            min: effectiveMinRel,
          }),
          'amber'
        );
      }
    } else if (newApproval === 'REJECTED') {
      triggerStatusNotice(
        t('affiliate.view.rejectedNoticeTitle'),
        t('affiliate.view.rejectedNoticeDetail', { club: club.clubName }),
        'red'
      );
    }

    try {
      await persistData(optimisticNext);
    } catch {
      setData(previousData);
    }
  };

  const getDisabledActionReason = (
    club: AffiliateClubEntry,
    action: 'TX' | 'REL'
  ): string | null => {
    if (action === 'TX') {
      if (club.status === 'ACTIVE') return null;
      if (club.status === 'PENDING_APPROVAL') {
        return t('affiliate.disabledAction.txPending');
      }
      if (club.status === 'SUSPENDED') {
        return t('affiliate.disabledAction.txSuspended');
      }
      if (club.status === 'UNAVAILABLE') {
        return club.ownerApproval === 'REJECTED'
          ? t('affiliate.disabledAction.unavailableRejected')
          : t('affiliate.disabledAction.unavailableLowRel');
      }
      return t('affiliate.disabledAction.ended');
    }

    // action === 'REL' (allowed when ACTIVE or SUSPENDED so relationship can recover)
    if (club.status === 'ACTIVE' || club.status === 'SUSPENDED') return null;
    if (club.status === 'PENDING_APPROVAL') {
      return t('affiliate.disabledAction.txPending');
    }
    if (club.status === 'UNAVAILABLE') {
      return club.ownerApproval === 'REJECTED'
        ? t('affiliate.disabledAction.unavailableRejected')
        : t('affiliate.disabledAction.unavailableLowRel');
    }
    return t('affiliate.disabledAction.ended');
  };

  // Handler: Level Upgrade / Downgrade Suggestion
  const handleApplySuggestedLevel = async (
    club: AffiliateClubEntry,
    targetLevel: number
  ) => {
    if (!data) return;
    const clamped = Math.max(1, Math.min(5, targetLevel));
    const updated: AffiliateClubEntry = {
      ...club,
      level: clamped,
      dismissedSuggestionForLevel: null,
      updatedAt: new Date().toISOString(),
    };
    try {
      await persistData({
        ...data,
        affiliates: data.affiliates.map((a) => (a.id === club.id ? updated : a)),
      });
    } catch {
      // Error state already surfaced by persistData
    }
  };

  const handleDismissLevelSuggestion = async (club: AffiliateClubEntry) => {
    if (!data) return;
    const updated: AffiliateClubEntry = {
      ...club,
      dismissedSuggestionForLevel: club.level,
      updatedAt: new Date().toISOString(),
    };
    try {
      await persistData({
        ...data,
        affiliates: data.affiliates.map((a) => (a.id === club.id ? updated : a)),
      });
    } catch {
      // Error state already surfaced by persistData
    }
  };

  // Handler: Relationship Event Modal & 1-step Undo
  const handleOpenRelModal = (club: AffiliateClubEntry) => {
    setRelModalClub(club);
    setSelectedRelEventId(settings.relationshipEvents[0]?.id || 'OTHER');
    setCustomRelDelta('0');
    setCustomRelReason('');
    setRelEventDate(currentGameDate);
    setRelModalError(null);
    setRelEventSaving(false);
  };

  const handleSaveRelEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !relModalClub) return;
    setRelModalError(null);

    const isCustom = selectedRelEventId === 'OTHER';
    const matchedEv = settings.relationshipEvents.find(
      (ev) => ev.id === selectedRelEventId
    );

    const delta = isCustom
      ? Math.round(Number(customRelDelta) || 0)
      : matchedEv?.points ?? 0;
    const eventName = isCustom
      ? t('affiliate.relModal.eventOther')
      : matchedEv?.name || t('affiliate.relModal.eventDefault');
    const reason = isCustom
      ? customRelReason.trim() || t('affiliate.relModal.reasonDefault')
      : customRelReason.trim() || eventName;

    if (isCustom && delta === 0) {
      setRelModalError(t('affiliate.relModal.errorZero'));
      return;
    }

    const prevValue = relModalClub.relationship;
    const newValue = clampRelationship(
      prevValue + delta,
      settings.relationshipMin,
      settings.relationshipMax
    );
    const prevStatus = relModalClub.status;
    const effectiveMinRel = getEffectiveMinRelationship(relModalClub, settings);
    const newStatus = resolveAffiliateStatus({
      ownerApproval: relModalClub.ownerApproval,
      relationship: newValue,
      minRelationshipForActive: effectiveMinRel,
      isEnded: relModalClub.status === 'ENDED',
      source: relModalClub.source,
    });

    const now = new Date().toISOString();
    const historyEntry: AffiliateRelationshipHistoryEntry = {
      id: `relh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      affiliateId: relModalClub.id,
      clubName: relModalClub.clubName,
      eventId: isCustom ? null : matchedEv?.id || null,
      eventName,
      reason,
      delta,
      previousValue: prevValue,
      newValue,
      previousStatus: prevStatus,
      newStatus,
      gameDate: relEventDate.trim() || currentGameDate,
      seasonYear: currentSeason.seasonYear,
      createdAt: now,
    };

    const updatedClub: AffiliateClubEntry = {
      ...relModalClub,
      relationship: newValue,
      status: newStatus,
      dismissedSuggestionForLevel:
        newValue !== prevValue ? null : relModalClub.dismissedSuggestionForLevel,
      updatedAt: now,
    };

    setRelEventSaving(true);
    try {
      await persistData({
        ...data,
        affiliates: data.affiliates.map((a) =>
          a.id === relModalClub.id ? updatedClub : a
        ),
        relationshipHistory: [historyEntry, ...data.relationshipHistory],
      });
      setRelModalClub(null);
    } catch (err: unknown) {
      setRelModalError(err instanceof Error ? err.message : String(err));
    } finally {
      setRelEventSaving(false);
    }
  };

  const handleUndoLastRelEvent = async (club: AffiliateClubEntry) => {
    if (!data) return;
    const latestEntry = data.relationshipHistory.find(
      (h) => h.affiliateId === club.id
    );
    if (!latestEntry) return;

    const restoredValue = clampRelationship(
      latestEntry.previousValue,
      settings.relationshipMin,
      settings.relationshipMax
    );
    const effectiveMinRel = getEffectiveMinRelationship(club, settings);
    const restoredStatus = resolveAffiliateStatus({
      ownerApproval: club.ownerApproval,
      relationship: restoredValue,
      minRelationshipForActive: effectiveMinRel,
      isEnded: club.status === 'ENDED',
      source: club.source,
    });

    const updatedClub: AffiliateClubEntry = {
      ...club,
      relationship: restoredValue,
      status: restoredStatus,
      updatedAt: new Date().toISOString(),
    };

    try {
      await persistData({
        ...data,
        affiliates: data.affiliates.map((a) => (a.id === club.id ? updatedClub : a)),
        relationshipHistory: data.relationshipHistory.filter(
          (h) => h.id !== latestEntry.id
        ),
      });
    } catch {
      // Error state already surfaced by persistData
    }
  };

  // Handlers: Random Offers ("Cari Tawaran")
  const handleFindOffers = () => {
    if (cannotProposeReason) return;
    const generated = generateRandomAffiliateOffers({
      settings,
      availableGameClubs,
      otherSaves,
      existingAffiliates: affiliates,
      currentSaveClubName: currentSave.club,
      activeSeasonYear: currentSeason.seasonYear,
      t,
    });
    setOffers(generated);
    setOfferManualClubInputs({});
    setShowOffersPanel(true);
    if (data) {
      persistData({
        ...data,
        pendingOffers: generated,
      }).catch(() => {});
    }
  };

  const handleAcceptOffer = async (offer: RandomOfferDraft) => {
    if (!data || cannotProposeReason) return;
    const chosenName = (
      offer.clubName ||
      offerManualClubInputs[offer.id] ||
      ''
    ).trim();
    if (!chosenName) {
      setError(t('affiliate.view.fillRealClubError'));
      return;
    }

    const now = new Date().toISOString();
    const newEntry: AffiliateClubEntry = {
      id: `aff_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      clubName: chosenName,
      league: offer.league,
      country: offer.country,
      source: 'RANDOM_OFFER',
      sourceSaveId: offer.sourceSaveId,
      sourceSaveName: offer.sourceSaveName,
      legacySeasonsManaged: null,
      legacyTrophies: null,
      legacyImpression: null,
      partnershipTypeId: offer.partnershipTypeId,
      partnershipTypeName: offer.partnershipTypeName,
      ownerApproval: 'PENDING',
      status: 'PENDING_APPROVAL',
      periodMode: 'SEASONS',
      startDate: '',
      endDate: '',
      durationSeasons: offer.durationSeasons,
      startSeasonYear: offer.startSeasonYear || currentSeason.seasonYear,
      legacySeasons: [],
      annualFee: offer.annualFee,
      level: offer.level,
      overrideDiscountPercent: null,
      overrideLoanQuota: null,
      overrideScoutingAllowance: null,
      relationship: settings.defaultRelationship,
      rights: offer.rights,
      obligations: offer.obligations,
      notes: '',
      dismissedSuggestionForLevel: null,
      endedAt: null,
      endedGameDate: '',
      submissionNumber: 1,
      currentSubmissionEvaluated: false,
      isDeferred: false,
      deferredStartedDate: '',
      deferredResolveDate: '',
      appliedConditions: [],
      rejectedGameDate: '',
      rejectedCooldownEndDate: '',
      rejectedOwnerTrust: null,
      lastApprovalRecordId: null,
      lastApprovalOutcome: null,
      lastApprovalReason: '',
      createdAt: now,
      updatedAt: now,
    };

    const remainingOffers = offers.filter((o) => o.id !== offer.id);
    try {
      await persistData({
        ...data,
        affiliates: [newEntry, ...data.affiliates],
        pendingOffers: remainingOffers,
      });
      setOffers(remainingOffers);
    } catch {
      // Error state already surfaced by persistData
    }
  };

  const handleEditOfferBeforeAccept = (offer: RandomOfferDraft) => {
    const manualName = (offer.clubName || offerManualClubInputs[offer.id] || '').trim();
    setEditingClub(null);
    setAcceptingOfferId(offer.id);
    setPrefilledOffer({
      clubName: manualName,
      league: offer.league,
      country: offer.country,
      source: 'RANDOM_OFFER',
      sourceSaveId: offer.sourceSaveId,
      sourceSaveName: offer.sourceSaveName,
      partnershipTypeId: offer.partnershipTypeId,
      partnershipTypeName: offer.partnershipTypeName,
      periodMode: 'SEASONS',
      durationSeasons: offer.durationSeasons,
      startSeasonYear: offer.startSeasonYear,
      annualFee: offer.annualFee,
      level: offer.level,
      rights: offer.rights,
      obligations: offer.obligations,
    });
    setIsClubModalOpen(true);
  };

  // Handlers: Transactions
  const handleSaveTransaction = async (tx: AffiliateTransaction, isEdit: boolean) => {
    if (!data) return;
    const nextTx = isEdit
      ? data.transactions.map((t) => (t.id === tx.id ? tx : t))
      : [tx, ...data.transactions];

    await persistData({
      ...data,
      transactions: nextTx,
    });
  };

  const handleToggleTxExecuted = async (tx: AffiliateTransaction) => {
    if (!data) return;
    const updated: AffiliateTransaction = {
      ...tx,
      executedInGame: !tx.executedInGame,
      updatedAt: new Date().toISOString(),
    };
    try {
      await persistData({
        ...data,
        transactions: data.transactions.map((t) => (t.id === tx.id ? updated : t)),
      });
    } catch {
      // Error state already surfaced by persistData
    }
  };

  const handleToggleTxLoanActive = async (tx: AffiliateTransaction) => {
    if (!data) return;
    const updated: AffiliateTransaction = {
      ...tx,
      isLoanActive: !tx.isLoanActive,
      updatedAt: new Date().toISOString(),
    };
    try {
      await persistData({
        ...data,
        transactions: data.transactions.map((t) => (t.id === tx.id ? updated : t)),
      });
    } catch {
      // Error state already surfaced by persistData
    }
  };

  // Confirm actions: End, Delete Club, Delete Tx
  const handleConfirmAction = async () => {
    if (!data) return;
    try {
      if (confirmState.type === 'END_AFFILIATE' && confirmState.club) {
        const target = confirmState.club;
        const now = new Date().toISOString();
        const updated: AffiliateClubEntry = {
          ...target,
          status: 'ENDED',
          endedAt: now,
          endedGameDate: currentGameDate,
          updatedAt: now,
        };
        await persistData({
          ...data,
          affiliates: data.affiliates.map((a) => (a.id === target.id ? updated : a)),
        });
      } else if (confirmState.type === 'DELETE_AFFILIATE' && confirmState.club) {
        const target = confirmState.club;
        await persistData({
          ...data,
          affiliates: data.affiliates.filter((a) => a.id !== target.id),
          transactions: data.transactions.filter((t) => t.affiliateId !== target.id),
          relationshipHistory: data.relationshipHistory.filter(
            (h) => h.affiliateId !== target.id
          ),
          approvalHistory: (data.approvalHistory || []).filter(
            (h) => h.affiliateId !== target.id
          ),
        });
      } else if (confirmState.type === 'DELETE_TX' && confirmState.tx) {
        const targetTx = confirmState.tx;
        await persistData({
          ...data,
          transactions: data.transactions.filter((t) => t.id !== targetTx.id),
        });
      }
    } catch {
      // Error state already surfaced by persistData
    } finally {
      setConfirmState((p) => ({ ...p, isOpen: false }));
    }
  };

  // Save Settings (and re-evaluate active vs suspended statuses based on minRelationshipForActive + conditions)
  const handleSaveSettings = async (nextSettings: AffiliateClubsSettings) => {
    if (!data) return;
    const reevaluatedAffiliates = data.affiliates.map((aff) => {
      const clampedRel = clampRelationship(
        aff.relationship,
        nextSettings.relationshipMin,
        nextSettings.relationshipMax
      );
      const effectiveMinRel = getEffectiveMinRelationship(aff, nextSettings);
      const nextStatus = resolveAffiliateStatus({
        ownerApproval: aff.ownerApproval,
        relationship: clampedRel,
        minRelationshipForActive: effectiveMinRel,
        isEnded: aff.status === 'ENDED',
        source: aff.source,
      });
      return {
        ...aff,
        relationship: clampedRel,
        status: nextStatus,
      };
    });

    await persistData({
      ...data,
      settings: nextSettings,
      affiliates: reevaluatedAffiliates,
    });
  };

  const filteredAffiliates = useMemo(() => {
    const q = debouncedClubSearch.trim().toLowerCase();
    return affiliates.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.clubName} ${a.league || ''} ${a.country || ''} ${a.partnershipTypeName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [affiliates, statusFilter, debouncedClubSearch]);

  useEffect(() => {
    setVisibleAffiliatesCount(20);
  }, [statusFilter, debouncedClubSearch]);

  const visibleAffiliates = useMemo(
    () => filteredAffiliates.slice(0, visibleAffiliatesCount),
    [filteredAffiliates, visibleAffiliatesCount]
  );

  if (loading) {
    return <WorkspaceSkeleton label={t('affiliate.view.loading')} />;
  }

  return (
    <div className="space-y-6">
      {/* Brief Status Toast Notification */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`app-toast-in fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm px-4 py-3 rounded-2xl border shadow-[var(--app-shadow-lg)] flex items-center gap-3 backdrop-blur-md ${
            statusNotice.tone === 'emerald'
              ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-100'
              : statusNotice.tone === 'amber'
              ? 'bg-amber-950/95 border-amber-500/60 text-amber-100'
              : 'bg-rose-950/95 border-rose-500/60 text-rose-100'
          }`}
        >
          {statusNotice.tone === 'emerald' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : statusNotice.tone === 'amber' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold leading-tight">{statusNotice.title}</p>
            {statusNotice.detail && (
              <p className="text-[11px] opacity-85 truncate mt-0.5" title={statusNotice.detail}>
                {statusNotice.detail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            aria-label={t('affiliate.view.closeNotification')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4 shrink-0" />}
          title={t('affiliate.view.errorTitle')}
          action={
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label={t('affiliate.view.closeError')}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          }
        >
          <span className="font-mono text-xs break-words block">{error}</span>
        </AppAlert>
      )}

      {/* Hero Band Header */}
      <PageHeroBand
        moduleGroup="club"
        eyebrow={`${currentSave.name} · ${currentSave.club}`}
        title={t('affiliate.view.title')}
        subtitle={t('affiliate.view.subtitle')}
        icon={<Building2 className="w-5 h-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AppButton
              type="button"
              variant={showSettings ? 'secondary' : 'outline'}
              onClick={() => setShowSettings((s) => !s)}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t('affiliate.view.settingsButton')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant="secondary"
              disabled={Boolean(cannotProposeReason)}
              onClick={handleFindOffers}
              title={
                cannotProposeReason ||
                t('affiliate.view.findOffersTitle')
              }
            >
              <Dices className="w-3.5 h-3.5" />
              <span>{t('affiliate.view.findOffers')}</span>
            </AppButton>

            <AppButton
              type="button"
              variant="primary"
              disabled={Boolean(cannotProposeReason)}
              onClick={handleOpenPropose}
              title={cannotProposeReason || t('affiliate.view.proposeNewTitle')}
              className="w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              <span>{t('affiliate.view.proposeNew')}</span>
            </AppButton>
          </div>
        }
        stats={[
          {
            label: t('affiliate.view.statsSlots'),
            value: `${usedSlots} / ${settings.maxSlots}`,
            numericValue: usedSlots,
            formatValue: (n) => `${Math.round(n)} / ${settings.maxSlots}`,
            tone: isSlotsFull ? 'warning' : 'accent',
            icon: <Building2 className="w-3.5 h-3.5" />,
            hint: isSlotsFull
              ? t('affiliate.view.slotFull')
              : t('affiliate.view.slotHint'),
          },
          {
            label: t('affiliate.view.statsTrust'),
            value: `${ownerTrustValue} / ${ownerTrustMax}`,
            numericValue: ownerTrustValue,
            formatValue: (n) => `${Math.round(n)} / ${ownerTrustMax}`,
            tone: isTrustBelowMin ? 'danger' : 'default',
            icon: <Gauge className="w-3.5 h-3.5" />,
            hint:
              settings.minOwnerTrustToPropose > 0
                ? t('affiliate.view.trustMinHint', {
                    min: settings.minOwnerTrustToPropose,
                  })
                : t('affiliate.view.trustNoMin'),
          },
          {
            label: t('affiliate.view.statsActive'),
            value: affiliates.filter((a) => a.status === 'ACTIVE').length,
            tone: 'success',
            icon: <CheckCircle2 className="w-3.5 h-3.5" />,
            hint: t('affiliate.view.totalPartnerships', { count: affiliates.length }),
          },
        ]}
        belowStats={
          cannotProposeReason ? (
            <AppAlert tone="warning" icon={<ShieldAlert className="w-4 h-4 shrink-0" />}>
              {t('affiliate.view.proposeDisabled')} <strong>{cannotProposeReason}</strong>
            </AppAlert>
          ) : undefined
        }
      />

      {/* Newly Completed Deferred Decision Notices */}
      {deferredNotices.length > 0 && (
        <div className={`${APP_CARD_CLS} border-sky-500/40 p-4 space-y-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <h3 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                {t('affiliate.view.deferredHeader', { count: deferredNotices.length })}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDeferredNotices([])}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] rounded-lg cursor-pointer"
              aria-label={t('affiliate.view.closeDeferredNotices')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2">
            {deferredNotices.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-xl border text-xs space-y-1 ${
                  item.outcome === 'REJECTED'
                    ? 'bg-rose-500/10 border-rose-500/35 text-rose-900 dark:text-rose-200'
                    : item.outcome === 'APPROVED_WITH_CONDITIONS'
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-950 dark:text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-950 dark:text-emerald-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--app-text)]">{item.clubName}</span>
                  <span className="font-bold">{item.outcomeLabel}</span>
                </div>
                {item.reasonText && (
                  <p className="text-[11px] opacity-90 italic break-words">
                    &ldquo;{item.reasonText}&rdquo;
                  </p>
                )}
                {item.conditions.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {item.conditions.map((c, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-[var(--app-surface)] border border-amber-500/35 text-amber-800 dark:text-amber-200 text-[10px] font-semibold"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Settings Panel */}
      {showSettings && (
        <AffiliateSettingsPanel
          settings={settings}
          onSaveSettings={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Random Offers Panel ("Find Offers") */}
      {showOffersPanel && (
        <div className={`${APP_CARD_CLS} border-[var(--club-secondary-border)] p-4 sm:p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[var(--club-accent-text)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[var(--app-text)]">
                  {t('affiliate.offers.title', { count: offers.length })}
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  {t('affiliate.offers.description')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={Boolean(cannotProposeReason)}
                onClick={handleFindOffers}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('affiliate.offers.reshuffle')}</span>
              </AppButton>
              <button
                type="button"
                onClick={() => setShowOffersPanel(false)}
                aria-label={t('affiliate.offers.closePanel')}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {offers.length === 0 ? (
            <p className="text-xs text-[var(--app-text-muted)] text-center py-4">
              {t('affiliate.offers.emptyBefore')} <strong>{t('affiliate.offers.reshuffle')}</strong>{' '}
              {t('affiliate.offers.emptyAfter')}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {offers.map((offer) => {
                const lvlCfg = settings.levelConfigs.find(
                  (l) => l.level === offer.level
                );
                return (
                  <div
                    key={offer.id}
                    className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5 min-w-0">
                      <div>
                        {offer.clubName ? (
                          <div>
                            <h4 className="text-sm font-bold text-[var(--app-text)] truncate" title={offer.clubName}>
                              {offer.clubName}
                            </h4>
                            {(offer.league || offer.country) && (
                              <p className="text-xs text-[var(--app-text-muted)] truncate">
                                {[offer.league, offer.country].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{t('affiliate.offers.selectRealClub')}</span>
                            </span>
                            <input
                              type="text"
                              value={offerManualClubInputs[offer.id] || ''}
                              onChange={(e) =>
                                setOfferManualClubInputs((prev) => ({
                                  ...prev,
                                  [offer.id]: e.target.value,
                                }))
                              }
                              placeholder={t('affiliate.offers.manualPlaceholder')}
                              className={APP_INPUT_CLS}
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--club-accent-text)] font-semibold">
                          {offer.partnershipTypeName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] font-semibold tabular-nums">
                          {t('affiliate.offers.levelBadge', { level: offer.level })}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-secondary)] tabular-nums">
                          {t('affiliate.offers.seasonsBadge', {
                            count: offer.durationSeasons,
                          })}
                        </span>
                      </div>

                      <div className="text-xs text-[var(--app-text-secondary)] space-y-0.5">
                        <div>
                          {t('affiliate.offers.annualFee')}{' '}
                          <strong className="text-[var(--app-text)] tabular-nums">
                            {formatAffiliateEuro(offer.annualFee)}
                          </strong>
                        </div>
                        {lvlCfg && (
                          <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                            {t('affiliate.offers.levelLine', {
                              discount: lvlCfg.discountPercent,
                              quota: lvlCfg.loanQuotaPerSeason,
                              scouting: lvlCfg.scoutingAllowance,
                            })}
                          </div>
                        )}
                      </div>

                      {offer.rights.length > 0 && (
                        <div className="text-[11px]">
                          <span className="text-emerald-700 dark:text-emerald-300 font-semibold block">{t('affiliate.offers.rights')}</span>
                          <ul className="list-disc list-inside text-[var(--app-text-secondary)] space-y-0.5">
                            {offer.rights.map((r) => (
                              <li key={r.id}>
                                {r.name}
                                {r.value ? ` (${r.value})` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {offer.obligations.length > 0 && (
                        <div className="text-[11px]">
                          <span className="text-amber-700 dark:text-amber-300 font-semibold block">
                            {t('affiliate.offers.obligations')}
                          </span>
                          <ul className="list-disc list-inside text-[var(--app-text-secondary)] space-y-0.5">
                            {offer.obligations.map((o) => (
                              <li key={o.id}>
                                {o.name}
                                {o.value ? ` (${o.value})` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--app-border)] flex flex-wrap gap-1.5">
                      <AppButton
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleAcceptOffer(offer)}
                        className="flex-1"
                      >
                        {t('affiliate.offers.accept')}
                      </AppButton>
                      <AppButton
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditOfferBeforeAccept(offer)}
                      >
                        {t('affiliate.offers.editFirst')}
                      </AppButton>
                      <AppButton
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          const remaining = offers.filter((o) => o.id !== offer.id);
                          setOffers(remaining);
                          if (data) {
                            persistData({
                              ...data,
                              pendingOffers: remaining,
                            }).catch(() => {});
                          }
                        }}
                      >
                        {t('affiliate.offers.reject')}
                      </AppButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Search & Filter Bar */}
      {affiliates.length > 0 && (
        <div className={`${APP_CARD_CLS} p-3.5 sm:p-4 space-y-3`}>
          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={clubSearch}
                onChange={(e) => setClubSearch(e.target.value)}
                placeholder={t('affiliate.search.placeholder')}
                className={`${APP_INPUT_CLS} pl-9 pr-9`}
              />
              {clubSearch && (
                <button
                  type="button"
                  onClick={() => setClubSearch('')}
                  aria-label={t('affiliate.search.clear')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <ResponsiveFilterControls
              activeFilterCount={statusFilter !== 'ALL' ? 1 : 0}
              onResetFilters={() => setStatusFilter('ALL')}
            >
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className={`${APP_SELECT_CLS} w-full md:w-auto`}
                aria-label={t('affiliate.search.filterAria')}
              >
                <option value="ALL">
                  {t('affiliate.search.all', { count: affiliates.length })}
                </option>
                <option value="ACTIVE">
                  {t('affiliate.search.active', {
                    count: affiliates.filter((a) => a.status === 'ACTIVE').length,
                  })}
                </option>
                <option value="PENDING_APPROVAL">
                  {t('affiliate.search.pending', {
                    count: affiliates.filter((a) => a.status === 'PENDING_APPROVAL')
                      .length,
                  })}
                </option>
                <option value="SUSPENDED">
                  {t('affiliate.search.suspended', {
                    count: affiliates.filter((a) => a.status === 'SUSPENDED').length,
                  })}
                </option>
                <option value="UNAVAILABLE">
                  {t('affiliate.search.unavailable', {
                    count: affiliates.filter((a) => a.status === 'UNAVAILABLE').length,
                  })}
                </option>
                <option value="ENDED">
                  {t('affiliate.search.ended', {
                    count: affiliates.filter((a) => a.status === 'ENDED').length,
                  })}
                </option>
              </select>
            </ResponsiveFilterControls>
          </div>
        </div>
      )}

      {/* Affiliate Cards */}
      {filteredAffiliates.length === 0 ? (
        <AppEmptyState
          icon={<Building2 className="w-6 h-6" />}
          title={
            affiliates.length === 0
              ? t('affiliate.empty.noAffiliatesTitle')
              : t('affiliate.empty.noMatchTitle')
          }
          description={t('affiliate.empty.description')}
          action={
            affiliates.length === 0 ? (
              <AppButton
                type="button"
                variant="primary"
                disabled={Boolean(cannotProposeReason)}
                onClick={handleOpenPropose}
              >
                <Plus className="w-4 h-4" />
                <span>{t('affiliate.empty.firstAction')}</span>
              </AppButton>
            ) : (
              <AppButton
                type="button"
                variant="outline"
                onClick={() => {
                  setStatusFilter('ALL');
                  setClubSearch('');
                }}
              >
                {t('affiliate.empty.resetFilter')}
              </AppButton>
            )
          }
        />
      ) : (
        <div className="space-y-6">
          {visibleAffiliates.map((club, clubIdx) => {
            const statusMeta = AFFILIATE_STATUS_META[club.status];
            const benefits = getEffectiveAffiliateBenefits(club, settings);
            const levelSuggestion = getAffiliateLevelSuggestion(club, settings, t);
            const quotaStatus = getClubSeasonQuotaStatus({
              club,
              transactions,
              activeSeasonYear: currentSeason.seasonYear,
              currentGameDate,
              settings,
            });
            const summary = calculateClubSummary(club, transactions);
            const clubTransactions = transactions.filter(
              (t) => t.affiliateId === club.id
            );
            const clubRelHistory = relationshipHistory.filter(
              (h) => h.affiliateId === club.id
            );
            const clubApprovalHistory = approvalHistory.filter(
              (h) => h.affiliateId === club.id
            );
            const latestApprovalRecord = clubApprovalHistory[0] || null;
            const effectiveMinRel = getEffectiveMinRelationship(club, settings);
            const reapplyInfo = getReapplyEligibility({
              club,
              settings,
              ownerTrustValue,
              currentGameDate,
              cannotProposeReason,
              approvalHistory,
              t,
            });

            const relRange = Math.max(
              1,
              settings.relationshipMax - settings.relationshipMin
            );
            const relPercent = Math.max(
              0,
              Math.min(
                100,
                ((club.relationship - settings.relationshipMin) / relRange) * 100
              )
            );
            const minThresholdPercent = Math.max(
              0,
              Math.min(
                100,
                ((effectiveMinRel - settings.relationshipMin) / relRange) * 100
              )
            );

            const isLegacyBlocked =
              club.source === 'OTHER_SAVE' && club.relationship < effectiveMinRel;

            const isRelHistoryOpen = Boolean(expandedRelHistoryIds[club.id]);
            const isApprovalOpen = Boolean(expandedApprovalIds[club.id]);
            const isLegacyTableOpen = Boolean(expandedLegacyTableIds[club.id]);

            const decisionReasonText =
              club.lastApprovalReason || latestApprovalRecord?.reasonText || '';

            const txVisibleLimit = visibleTxByClub[club.id] ?? 20;
            const visibleClubTx = clubTransactions.slice(0, txVisibleLimit);
            const relVisibleLimit = visibleRelByClub[club.id] ?? 20;
            const visibleClubRel = clubRelHistory.slice(0, relVisibleLimit);

            // Hitung pinjaman keluar pemain muda (<= 21 tahun) musim ini jika syarat MAX_ONE_YOUTH_LOAN aktif
            const refAgeDate = getEffectiveAgeReferenceDate(currentSeason);
            const youthLoansOutThisSeason = benefits.maxOneYouthLoan
              ? clubTransactions.filter((t) => {
                  if (t.type !== 'LOAN_OUT' || t.seasonYear !== currentSeason.seasonYear) {
                    return false;
                  }
                  const pObj = t.playerId
                    ? players.find((p) => p.id === t.playerId)
                    : players.find(
                        (p) =>
                          p.name.trim().toLowerCase() ===
                          t.playerName.trim().toLowerCase()
                      );
                  if (!pObj) return false;
                  const resolvedAge = resolvePlayerAge(pObj, refAgeDate);
                  return resolvedAge.age !== null && resolvedAge.age <= 21;
                }).length
              : 0;
            const isOverYouthLoanLimit =
              benefits.maxOneYouthLoan && youthLoansOutThisSeason > 1;

            return (
              <StaggerItem key={club.id} index={clubIdx}>
                <div className={`${APP_CARD_CLS} p-4 sm:p-5 space-y-5`}>
                {/* Card Header */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-[var(--app-border)]">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--club-accent-text)] flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h3 className="text-base font-bold text-[var(--app-text)] truncate max-w-full" title={club.clubName}>
                            {club.clubName}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            <span>
                              {club.status === 'PENDING_APPROVAL' && club.isDeferred
                                ? t('affiliate.card.deferredBadge')
                                : t(statusMeta.labelKey)}
                            </span>
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] border border-[var(--club-primary-border)]">
                            {club.partnershipTypeName}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border border-[var(--app-border)]">
                            {t(AFFILIATE_SOURCE_LABELS[club.source])}
                          </span>
                        </div>

                        {/* Mobile 3-dot Menu (<768px) */}
                        <div className="md:hidden">
                          <ResponsiveActionMenu
                            ariaLabel={t('affiliate.card.actionsAria', {
                              club: club.clubName,
                            })}
                            items={[
                              {
                                id: 'edit',
                                label: t('affiliate.card.editAffiliate'),
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => handleOpenEditClub(club),
                              },
                              ...(club.status !== 'ENDED'
                                ? [
                                    {
                                      id: 'end',
                                      label: t('affiliate.card.endPartnership'),
                                      icon: <XCircle className="w-3.5 h-3.5" />,
                                      tone: 'accent' as const,
                                      onClick: () =>
                                        setConfirmState({
                                          isOpen: true,
                                          type: 'END_AFFILIATE',
                                          club,
                                          title: t('affiliate.card.endPartnership'),
                                          message: t('affiliate.card.endMessage', {
                                            club: club.clubName,
                                          }),
                                          confirmLabel: t('affiliate.card.endPartnership'),
                                          isDestructive: false,
                                        }),
                                    },
                                  ]
                                : []),
                              {
                                id: 'delete',
                                label: t('affiliate.card.deleteAffiliate'),
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                tone: 'danger',
                                onClick: () =>
                                  setConfirmState({
                                    isOpen: true,
                                    type: 'DELETE_AFFILIATE',
                                    club,
                                    title: t('affiliate.card.deleteTitle'),
                                    message: t('affiliate.card.deleteMessage', {
                                      club: club.clubName,
                                    }),
                                    confirmLabel: t('affiliate.card.deleteConfirm'),
                                    isDestructive: true,
                                  }),
                              },
                            ]}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--app-text-muted)]">
                        {(club.league || club.country) && (
                          <span className="truncate max-w-xs" title={[club.league, club.country].filter(Boolean).join(' · ')}>
                            {[club.league, club.country].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        <span className="flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {club.periodMode === 'SEASONS'
                              ? club.startSeasonYear
                                ? t('affiliate.card.seasonsWithStart', {
                                    count: club.durationSeasons || 1,
                                    start: club.startSeasonYear,
                                  })
                                : t('affiliate.card.seasonCount', {
                                    count: club.durationSeasons || 1,
                                  })
                              : club.startDate || club.endDate
                              ? t('affiliate.card.periodDates', {
                                  start: club.startDate
                                    ? formatShortIdDate(club.startDate)
                                    : '-',
                                  end: club.endDate
                                    ? formatShortIdDate(club.endDate)
                                    : '-',
                                })
                              : t('affiliate.card.flexiblePeriod')}
                          </span>
                        </span>
                        <span>
                          {t('affiliate.card.annualFee')}{' '}
                          <strong className="text-[var(--app-text)] tabular-nums">
                            {formatAffiliateEuro(club.annualFee)}
                          </strong>
                        </span>
                      </div>

                      {club.source === 'OTHER_SAVE' && (
                        <div className="text-xs text-[var(--club-accent-text)]">
                          {t('affiliate.card.fromSave')} <strong>{club.sourceSaveName || '-'}</strong> ·{' '}
                          <span className="tabular-nums">
                            {t('affiliate.card.seasonCount', {
                              count: club.legacySeasonsManaged ?? 0,
                            })}
                          </span>{' '}
                          ·{' '}
                          <span className="tabular-nums">
                            {t('affiliate.card.trophiesCount', {
                              count: club.legacyTrophies ?? 0,
                            })}
                          </span>{' '}
                          · {t('affiliate.card.impressionLabel')}{' '}
                          {club.legacyImpression === 'GOOD'
                            ? t('affiliate.legacy.impressionGood')
                            : club.legacyImpression === 'BAD'
                            ? t('affiliate.legacy.impressionBad')
                            : t('affiliate.legacy.impressionNeutral')}
                        </div>
                      )}

                      {club.notes && (
                        <p className="text-xs text-[var(--app-text-muted)] italic flex items-start gap-1 break-words">
                          <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{club.notes}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Persetujuan Owner (otomatis / opsional manual) & Card Actions */}
                  <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                    {club.status === 'PENDING_APPROVAL' &&
                      !isLegacyBlocked &&
                      !club.isDeferred && (
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={Boolean(club.currentSubmissionEvaluated)}
                          onClick={() => handleRequestAutomaticApproval(club)}
                          title={
                            club.currentSubmissionEvaluated
                              ? t('affiliate.card.approvalEvaluatedTitle')
                              : t('affiliate.card.requestApprovalTitle')
                          }
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{t('affiliate.card.requestApproval')}</span>
                        </AppButton>
                      )}

                    {settings.allowManualApproval && (
                      <div className="flex items-center gap-1.5 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2.5 min-h-[38px]">
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span className="text-[11px] text-[var(--app-text-muted)]">{t('affiliate.card.ownerLabel')}</span>
                        <select
                          value={club.ownerApproval}
                          disabled={club.status === 'ENDED' || isLegacyBlocked}
                          onChange={(e) =>
                            handleChangeOwnerApproval(
                              club,
                              e.target.value as AffiliateOwnerApproval
                            )
                          }
                          className="bg-transparent text-xs font-bold text-[var(--app-text)] focus:outline-none cursor-pointer disabled:opacity-50"
                        >
                          <option value="PENDING">{t('affiliate.card.ownerPending')}</option>
                          <option value="APPROVED">{t('affiliate.card.ownerApproved')}</option>
                          <option value="REJECTED">{t('affiliate.card.ownerRejected')}</option>
                        </select>
                      </div>
                    )}

                    {/* Desktop Edit / End / Delete (>=768px) */}
                    <div className="hidden md:flex items-center gap-1.5">
                      <AppButton
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenEditClub(club)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>{t('affiliate.card.edit')}</span>
                      </AppButton>

                      {club.status !== 'ENDED' && (
                        <AppButton
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirmState({
                              isOpen: true,
                              type: 'END_AFFILIATE',
                              club,
                              title: t('affiliate.card.endPartnership'),
                              message: t('affiliate.card.endMessage', {
                                club: club.clubName,
                              }),
                              confirmLabel: t('affiliate.card.endPartnership'),
                              isDestructive: false,
                            })
                          }
                        >
                          {t('affiliate.card.end')}
                        </AppButton>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            isOpen: true,
                            type: 'DELETE_AFFILIATE',
                            club,
                            title: t('affiliate.card.deleteTitle'),
                            message: t('affiliate.card.deleteMessage', {
                              club: club.clubName,
                            }),
                            confirmLabel: t('affiliate.card.deleteConfirm'),
                            isDestructive: true,
                          })
                        }
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title={t('affiliate.card.deleteTooltip')}
                        aria-label={t('affiliate.card.deleteTooltip')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pending Approval OR Deferred Deliberation Banner */}
                {club.status === 'PENDING_APPROVAL' && !isLegacyBlocked && (
                  club.isDeferred ? (
                    <AppAlert
                      tone="info"
                      icon={<Clock className="w-4 h-4 shrink-0" />}
                      title={t('affiliate.pending.deferredTitle', {
                        number: Math.max(1, club.submissionNumber || 1),
                      })}
                      action={
                        <span className="px-3 py-1.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--club-accent-text)] text-xs font-semibold">
                          {t('affiliate.pending.waitingDecision')}
                        </span>
                      }
                    >
                      {decisionReasonText && (
                        <p className="italic break-words">
                          {t('affiliate.pending.ownerReason', {
                            reason: decisionReasonText,
                          })}
                        </p>
                      )}
                      <p className="text-xs text-[var(--app-text-muted)]">
                        {t('affiliate.pending.deferredHelp')}
                      </p>
                    </AppAlert>
                  ) : (
                    <AppAlert
                      tone="warning"
                      icon={<ShieldCheck className="w-4 h-4 shrink-0" />}
                      action={
                        <AppButton
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={Boolean(club.currentSubmissionEvaluated)}
                          onClick={() => handleRequestAutomaticApproval(club)}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{t('affiliate.card.requestApproval')}</span>
                        </AppButton>
                      }
                    >
                      {t('affiliate.pending.readyBefore', {
                        number: Math.max(1, club.submissionNumber || 1),
                      })}{' '}
                      <strong className="tabular-nums">
                        {ownerTrustValue}/{ownerTrustMax}
                      </strong>
                      {' · '}{t('affiliate.pending.relationship')} <strong className="tabular-nums">{club.relationship}</strong>
                      {' · '}{t('affiliate.pending.fee')} <strong className="tabular-nums">{formatAffiliateEuro(club.annualFee)}</strong>.
                    </AppAlert>
                  )
                )}

                {/* Decision Outcome & Reason Card Banner */}
                {!club.isDeferred &&
                  club.status !== 'PENDING_APPROVAL' &&
                  !reapplyInfo.isRejected &&
                  (club.lastApprovalOutcome || latestApprovalRecord) &&
                  decisionReasonText && (
                    <AppAlert
                      tone={
                        club.lastApprovalOutcome === 'APPROVED_WITH_CONDITIONS'
                          ? 'warning'
                          : 'success'
                      }
                      title={
                        latestApprovalRecord?.gameDate
                          ? t('affiliate.decision.titleWithDate', {
                              outcome:
                                latestApprovalRecord?.outcomeLabel ||
                                (club.lastApprovalOutcome ===
                                'APPROVED_WITH_CONDITIONS'
                                  ? t('affiliate.outcome.approvedWithConditions')
                                  : t('affiliate.outcome.approved')),
                              date: formatShortIdDate(latestApprovalRecord.gameDate),
                            })
                          : t('affiliate.decision.title', {
                              outcome:
                                latestApprovalRecord?.outcomeLabel ||
                                (club.lastApprovalOutcome ===
                                'APPROVED_WITH_CONDITIONS'
                                  ? t('affiliate.outcome.approvedWithConditions')
                                  : t('affiliate.outcome.approved')),
                            })
                      }
                    >
                      <p className="italic break-words">
                        {t('affiliate.decision.ownerReason', {
                          reason: decisionReasonText,
                        })}
                      </p>
                    </AppAlert>
                  )}

                {/* Warning if Unavailable from low legacy relationship */}
                {isLegacyBlocked && (
                  <AppAlert tone="danger" icon={<XCircle className="w-4 h-4 shrink-0" />}>
                    {t('affiliate.view.legacyBlocked', {
                      relationship: club.relationship,
                      min: effectiveMinRel,
                    })}
                  </AppAlert>
                )}

                {/* Rejected Banner + Reapply Cooldown / Button */}
                {reapplyInfo.isRejected && (
                  <AppAlert
                    tone="danger"
                    icon={<XCircle className="w-4 h-4 shrink-0" />}
                    title={t('affiliate.reapply.rejectedTitle', {
                      number: Math.max(1, club.submissionNumber || 1),
                      meta: `${
                        reapplyInfo.rejectedDate
                          ? ` ${t('affiliate.reapply.rejectedOn', {
                              date: formatShortIdDate(reapplyInfo.rejectedDate),
                            })}`
                          : ''
                      }${
                        reapplyInfo.rejectedTrust !== null
                          ? ` ${t('affiliate.reapply.rejectedTrust', {
                              trust: reapplyInfo.rejectedTrust,
                              max: ownerTrustMax,
                            })}`
                          : ''
                      }`,
                    })}
                    action={
                      reapplyInfo.canReapply ? (
                        <AppButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleReapplyAffiliate(club)}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{t('affiliate.reapply.reapplyButton')}</span>
                        </AppButton>
                      ) : (
                        (() => {
                          const reapplyTipKey = `${club.id}_REAPPLY`;
                          const showReapplyTip = activeDisabledTip?.key === reapplyTipKey;
                          return (
                            <div
                              className="relative inline-flex cursor-not-allowed"
                              title={reapplyInfo.reasonText}
                              onMouseEnter={() =>
                                setActiveDisabledTip({ key: reapplyTipKey, pinned: false })
                              }
                              onMouseLeave={() =>
                                setActiveDisabledTip((prev) =>
                                  prev?.key === reapplyTipKey && !prev.pinned ? null : prev
                                )
                              }
                              onClick={() =>
                                setActiveDisabledTip({ key: reapplyTipKey, pinned: true })
                              }
                            >
                              <AppButton
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled
                                aria-disabled="true"
                                className="pointer-events-none"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>{t('affiliate.reapply.reapplyButton')}</span>
                              </AppButton>
                              {showReapplyTip && (
                                <div
                                  role="tooltip"
                                  className="absolute bottom-full right-0 mb-2 w-72 p-2.5 rounded-xl bg-[var(--app-surface)] border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs leading-snug shadow-[var(--app-shadow-lg)] z-40 pointer-events-none"
                                >
                                  {reapplyInfo.reasonText}
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )
                    }
                  >
                    {decisionReasonText && (
                      <p className="italic break-words mb-1">
                        {t('affiliate.decision.ownerReason', {
                          reason: decisionReasonText,
                        })}
                      </p>
                    )}
                    <p className="break-words">{reapplyInfo.reasonText}</p>
                  </AppAlert>
                )}

                {/* Active Conditions from Conditional Approval */}
                {club.appliedConditions && club.appliedConditions.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('affiliate.conditions.activeTitle', { count: club.appliedConditions.length })}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {club.appliedConditions.map((cond) => (
                        <span
                          key={cond.id}
                          className="px-2.5 py-1 rounded-lg bg-[var(--app-surface)] border border-amber-500/35 text-[var(--app-text)] text-xs font-semibold"
                        >
                          {cond.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Approval Breakdown & History Drawer */}
                {clubApprovalHistory.length > 0 && (
                  <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/60 overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedApprovalIds((prev) => ({
                          ...prev,
                          [club.id]: !prev[club.id],
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                        <span className="font-semibold">
                          {t('affiliate.approvalHistory.title', {
                            count: clubApprovalHistory.length,
                          })}
                        </span>
                        {latestApprovalRecord && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              latestApprovalRecord.outcome === 'REJECTED'
                                ? 'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300'
                                : latestApprovalRecord.outcome === 'APPROVED_WITH_CONDITIONS'
                                ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
                                : latestApprovalRecord.outcome === 'DEFERRED'
                                ? 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {latestApprovalRecord.outcomeLabel}
                          </span>
                        )}
                      </div>
                      {isApprovalOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--app-text-muted)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--app-text-muted)] shrink-0" />
                      )}
                    </button>

                    {isApprovalOpen && (
                      <div className="border-t border-[var(--app-border)] p-3.5 space-y-3">
                        {clubApprovalHistory.map((rec, idx) => {
                          const isDrawOpen = Boolean(expandedDrawDetailIds[rec.id]);
                          const hasDrawDetails =
                            rec.mode !== 'MANUAL' && rec.finalScore !== null;

                          return (
                            <div
                              key={rec.id}
                              className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-[var(--app-text)] tabular-nums">
                                    {t('affiliate.approvalHistory.submission', {
                                      number: rec.submissionNumber,
                                    })}
                                  </span>
                                  {idx === 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] text-[var(--app-text-secondary)] font-semibold">
                                      {t('affiliate.approvalHistory.latest')}
                                    </span>
                                  )}
                                  <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                                    {formatShortIdDate(rec.gameDate)} ({rec.seasonYear})
                                  </span>
                                </div>
                                <span
                                  className={`text-xs font-bold ${
                                    rec.outcome === 'REJECTED'
                                      ? 'text-rose-700 dark:text-rose-400'
                                      : rec.outcome === 'APPROVED_WITH_CONDITIONS'
                                      ? 'text-amber-800 dark:text-amber-300'
                                      : rec.outcome === 'DEFERRED'
                                      ? 'text-sky-700 dark:text-sky-300'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {rec.outcomeLabel}
                                </span>
                              </div>

                              {rec.reasonText && (
                                <p className="text-xs text-[var(--app-text-secondary)] italic break-words">
                                  {t('affiliate.approvalHistory.ownerReason', {
                                    reason: rec.reasonText,
                                  })}
                                </p>
                              )}

                              {rec.conditions.length > 0 && (
                                <div className="text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold">{t('affiliate.approvalHistory.conditions')}</span>
                                  {rec.conditions.map((c) => (
                                    <span
                                      key={c.id}
                                      className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-200 text-[10px] font-semibold"
                                    >
                                      {c.name}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {rec.notes && (
                                <p className="text-xs text-[var(--app-text-muted)] italic break-words">
                                  {rec.notes}
                                </p>
                              )}

                              {hasDrawDetails && (
                                <div className="pt-2 border-t border-[var(--app-border)] space-y-2.5">
                                  <AppButton
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setExpandedDrawDetailIds((prev) => ({
                                        ...prev,
                                        [rec.id]: !prev[rec.id],
                                      }))
                                    }
                                  >
                                    <Dices className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                    <span>
                                      {isDrawOpen
                                        ? t('affiliate.approvalHistory.hideDraw')
                                        : t('affiliate.approvalHistory.showDraw')}
                                    </span>
                                    {isDrawOpen ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </AppButton>

                                  {isDrawOpen && (
                                    <div className="p-3 rounded-xl bg-[var(--app-surface-2)]/80 border border-[var(--app-border)] space-y-3">
                                      {/* Base Score, Owner Mood, Final Score & Draw Summary */}
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                                        <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                                          <span className="text-[10px] text-[var(--app-text-muted)] block">
                                            {t('affiliate.draw.baseScore')}
                                          </span>
                                          <span className="font-bold text-[var(--app-text)] tabular-nums">
                                            {rec.baseScore ?? rec.finalScore}/100
                                          </span>
                                        </div>
                                        <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                                          <span className="text-[10px] text-[var(--app-text-muted)] block">
                                            {t('affiliate.draw.ownerMood')}
                                          </span>
                                          <span
                                            className={`font-bold tabular-nums ${
                                              (rec.ownerMoodDelta ?? 0) > 0
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : (rec.ownerMoodDelta ?? 0) < 0
                                                ? 'text-rose-700 dark:text-rose-400'
                                                : 'text-[var(--app-text-secondary)]'
                                            }`}
                                          >
                                            {rec.ownerMoodDelta !== null
                                              ? rec.ownerMoodDelta >= 0
                                                ? `+${rec.ownerMoodDelta}`
                                                : rec.ownerMoodDelta
                                              : '0'}
                                            {rec.uncertaintyLevel && (
                                              <span className="text-[10px] text-[var(--app-text-muted)] font-normal ml-1">
                                                ({t(UNCERTAINTY_LEVEL_META[rec.uncertaintyLevel].labelKey)})
                                              </span>
                                            )}
                                          </span>
                                        </div>
                                        <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                                          <span className="text-[10px] text-[var(--app-text-muted)] block">
                                            {t('affiliate.draw.finalScore')}
                                          </span>
                                          <span className="font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                                            {rec.finalScore}/100
                                          </span>
                                          <span className="block text-[10px] text-[var(--app-text-muted)]">
                                            {rec.scoreBandLabel}
                                          </span>
                                        </div>
                                        <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                                          <span className="text-[10px] text-[var(--app-text-muted)] block">
                                            {t('affiliate.draw.lotteryNumber')}
                                          </span>
                                          <span className="font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                                            {rec.lotteryRoll !== null
                                              ? `${rec.lotteryRoll} / 100`
                                              : '—'}
                                          </span>
                                          {rec.mode === 'AUTO_DEFERRED_RESOLUTION' && (
                                            <span className="block text-[10px] text-sky-700 dark:text-sky-300">
                                              {t('affiliate.draw.deferReroll')}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Probabilities Used */}
                                      {rec.usedProbabilities && (
                                        <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-xs flex flex-wrap items-center justify-between gap-2">
                                          <span className="text-[var(--app-text-muted)] font-semibold">
                                            {t('affiliate.draw.usedTable')}
                                          </span>
                                          <div className="flex flex-wrap gap-2 text-[11px] font-semibold tabular-nums">
                                            <span className="text-emerald-700 dark:text-emerald-300">
                                              {t('affiliate.draw.approvedPct', {
                                                value: rec.usedProbabilities.approved,
                                              })}
                                            </span>
                                            <span className="text-amber-800 dark:text-amber-300">
                                              {t('affiliate.draw.conditionsPct', {
                                                value:
                                                  rec.usedProbabilities
                                                    .approvedWithConditions,
                                              })}
                                            </span>
                                            <span className="text-sky-700 dark:text-sky-300">
                                              {t('affiliate.draw.deferredPct', {
                                                value: rec.usedProbabilities.deferred,
                                              })}
                                            </span>
                                            <span className="text-rose-700 dark:text-rose-300">
                                              {t('affiliate.draw.rejectedPct', {
                                                value: rec.usedProbabilities.rejected,
                                              })}
                                            </span>
                                          </div>
                                        </div>
                                      )}

                                      {/* Rincian 5 Faktor */}
                                      {rec.factors.length > 0 && (
                                        <div className="space-y-1.5">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--app-text-muted)] block">
                                            {t('affiliate.draw.factorsTitle')}
                                          </span>
                                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                                            {rec.factors.map((f) => (
                                              <div
                                                key={f.key}
                                                className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-xs space-y-1"
                                              >
                                                <span className="font-semibold text-[var(--app-text)] block leading-tight">
                                                  {f.label}
                                                </span>
                                                <span
                                                  className="text-[11px] text-[var(--app-text-muted)] block truncate"
                                                  title={f.rawDetail}
                                                >
                                                  {f.rawDetail}
                                                </span>
                                                <div className="flex items-center justify-between pt-1 border-t border-[var(--app-border)] text-[10px] tabular-nums">
                                                  <span className="text-[var(--app-text-muted)]">
                                                    {t('affiliate.draw.factorValue', {
                                                      score: f.normalizedScore,
                                                      weight: f.weightPercent,
                                                    })}
                                                  </span>
                                                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                                    +{f.contribution}
                                                  </span>
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Level & Relationship Section */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Level & Benefits Box */}
                  <div className="p-4 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Award className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
                        <span className="text-xs font-bold text-[var(--app-text)]">
                          {t('affiliate.level.title', { level: club.level })}
                        </span>
                        {benefits.hasCustomOverride && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-700 dark:text-sky-300 font-semibold">
                            {t('affiliate.level.custom')}
                          </span>
                        )}
                        {benefits.hasProbationCondition && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-semibold">
                            {t('affiliate.level.probation')}
                          </span>
                        )}
                        {benefits.requiresSeasonReport && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-semibold">
                            {t('affiliate.level.seasonReport')}
                          </span>
                        )}
                        {benefits.maxOneYouthLoan && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-semibold">
                            {t('affiliate.level.youthLoan')}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                        {t('affiliate.level.quotaSeason', {
                          season: currentSeason.seasonYear,
                        })}{' '}
                        <strong
                          className={
                            quotaStatus.isOverQuota
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-[var(--app-text)]'
                          }
                        >
                          {t('affiliate.level.quotaUsed', {
                            used: quotaStatus.usedLoansOut,
                            limit: quotaStatus.quotaLimit,
                          })}
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          {t('affiliate.level.discount')}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {benefits.discountPercent}%
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          {t('affiliate.level.loanQuota')}
                        </span>
                        <span className="text-xs font-bold text-[var(--app-text)] tabular-nums">
                          {t('affiliate.level.perSeason', {
                            count: benefits.loanQuotaPerSeason,
                          })}
                          {benefits.loanQuotaPenalty > 0 && (
                            <span className="block text-[10px] text-amber-700 dark:text-amber-300 font-normal">
                              {t('affiliate.level.quotaPenalty', {
                                count: benefits.loanQuotaPenalty,
                              })}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]">
                        <span className="text-[10px] text-[var(--app-text-muted)] block">
                          {t('affiliate.level.scouting')}
                        </span>
                        <span className="text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                          {benefits.scoutingAllowance}
                        </span>
                      </div>
                    </div>

                    {levelSuggestion && (
                      <AppAlert
                        tone={levelSuggestion.direction === 'UP' ? 'success' : 'warning'}
                        icon={
                          levelSuggestion.direction === 'UP' ? (
                            <ArrowUpCircle className="w-4 h-4 shrink-0" />
                          ) : (
                            <ArrowDownCircle className="w-4 h-4 shrink-0" />
                          )
                        }
                        action={
                          <div className="flex flex-wrap items-center gap-1.5">
                            <AppButton
                              type="button"
                              variant={levelSuggestion.direction === 'UP' ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() =>
                                handleApplySuggestedLevel(club, levelSuggestion.targetLevel)
                              }
                            >
                              {levelSuggestion.direction === 'UP'
                                ? t('affiliate.level.upTo', {
                                    level: levelSuggestion.targetLevel,
                                  })
                                : t('affiliate.level.downTo', {
                                    level: levelSuggestion.targetLevel,
                                  })}
                            </AppButton>
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleDismissLevelSuggestion(club)}
                            >
                              {t('affiliate.level.ignore')}
                            </AppButton>
                          </div>
                        }
                      >
                        <span className="text-xs font-medium break-words">
                          {levelSuggestion.message}
                        </span>
                      </AppAlert>
                    )}
                  </div>

                  {/* Relationship Meter Box */}
                  <div className="p-4 rounded-xl bg-[var(--app-surface-2)]/70 border border-[var(--app-border)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span className="text-xs font-bold text-[var(--app-text)] tabular-nums">
                          {t('affiliate.relationship.title', {
                            value: club.relationship,
                            max: settings.relationshipMax,
                          })}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const relDisabledReason = getDisabledActionReason(club, 'REL');
                          const relTipKey = `${club.id}_REL`;
                          const showRelTip =
                            Boolean(relDisabledReason) &&
                            activeDisabledTip?.key === relTipKey;
                          if (relDisabledReason) {
                            return (
                              <div
                                className="relative inline-flex cursor-not-allowed"
                                title={relDisabledReason}
                                onMouseEnter={() =>
                                  setActiveDisabledTip({ key: relTipKey, pinned: false })
                                }
                                onMouseLeave={() =>
                                  setActiveDisabledTip((prev) =>
                                    prev?.key === relTipKey && !prev.pinned ? null : prev
                                  )
                                }
                                onClick={() =>
                                  setActiveDisabledTip({ key: relTipKey, pinned: true })
                                }
                              >
                                <AppButton
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled
                                  aria-disabled="true"
                                  className="pointer-events-none"
                                >
                                  {t('affiliate.relationship.recordEvent')}
                                </AppButton>
                                {showRelTip && (
                                  <div
                                    role="tooltip"
                                    className="absolute bottom-full right-0 mb-2 w-64 p-2.5 rounded-xl bg-[var(--app-surface)] border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs leading-snug shadow-[var(--app-shadow-lg)] z-40 pointer-events-none"
                                  >
                                    {relDisabledReason}
                                  </div>
                                )}
                              </div>
                            );
                          }
                          return (
                            <AppButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenRelModal(club)}
                            >
                              {t('affiliate.relationship.recordEvent')}
                            </AppButton>
                          );
                        })()}
                        {clubRelHistory.length > 0 && (
                          <AppButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setExpandedRelHistoryIds((prev) => ({
                                ...prev,
                                [club.id]: !prev[club.id],
                              }))
                            }
                          >
                            <History className="w-3.5 h-3.5" />
                            <span className="tabular-nums">({clubRelHistory.length})</span>
                          </AppButton>
                        )}
                      </div>
                    </div>

                    {/* Progress bar with min active marker */}
                    <div className="relative">
                      <AnimatedProgressBar
                        value={Math.max(0, club.relationship - settings.relationshipMin)}
                        max={relRange}
                        tone={
                          club.relationship < effectiveMinRel
                            ? 'danger'
                            : club.relationship >= settings.upgradeSuggestionThreshold
                            ? 'success'
                            : 'info'
                        }
                        heightClass="h-3"
                      />
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-500 dark:bg-amber-400 z-10"
                        style={{ left: `${minThresholdPercent}%` }}
                        title={t('affiliate.relationship.minThreshold', {
                          value: effectiveMinRel,
                        })}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--app-text-muted)] tabular-nums">
                      <span>{t('affiliate.relationship.minScale', { value: settings.relationshipMin })}</span>
                      <span className="text-amber-800 dark:text-amber-300 font-medium">
                        {t('affiliate.relationship.activeMin', { value: effectiveMinRel })}
                        {benefits.minRelationshipBonus > 0
                          ? t('affiliate.relationship.bonus', {
                              count: benefits.minRelationshipBonus,
                            })
                          : ''}
                      </span>
                      <span>{t('affiliate.relationship.max', { value: settings.relationshipMax })}</span>
                    </div>

                    {club.status === 'SUSPENDED' && (
                      <AppAlert tone="warning" icon={<AlertTriangle className="w-4 h-4 shrink-0" />}>
                        {t('affiliate.relationship.suspended', {
                          min: effectiveMinRel,
                        })}
                      </AppAlert>
                    )}

                    {/* Relationship History + 1-step Undo */}
                    {isRelHistoryOpen && clubRelHistory.length > 0 && (
                      <div className="pt-2 border-t border-[var(--app-border)] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--app-text)]">
                            {t('affiliate.relationship.historyTitle', {
                              count: clubRelHistory.length,
                            })}
                          </span>
                          <div className="flex items-center gap-2">
                            <ColumnVisibilityControl
                              columns={relHistoryColumns}
                              isVisible={relHistCols.isVisible}
                              onToggle={relHistCols.toggleColumn}
                              onReset={relHistCols.resetColumns}
                              hiddenCount={relHistCols.hiddenCount}
                            />
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleUndoLastRelEvent(club)}
                            >
                              <Undo2 className="w-3 h-3" />
                              <span>{t('affiliate.relationship.undo')}</span>
                            </AppButton>
                          </div>
                        </div>

                        {/* Mobile Cards (<768px) */}
                        <div className="md:hidden space-y-2">
                          {visibleClubRel.map((h, relIdx) => (
                            <StaggerItem key={h.id} index={relIdx}>
                              <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-xs space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-bold text-[var(--app-text)] truncate" title={h.eventName}>
                                    {h.eventName}
                                  </span>
                                  <span
                                    className={`font-bold tabular-nums shrink-0 ${
                                      h.delta >= 0
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : 'text-rose-700 dark:text-rose-300'
                                    }`}
                                  >
                                    {h.delta >= 0 ? `+${h.delta}` : h.delta}
                                  </span>
                                </div>
                                {h.reason && h.reason !== h.eventName && (
                                  <p className="text-[11px] text-[var(--app-text-secondary)] break-words">
                                    {h.reason}
                                  </p>
                                )}
                                <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)] tabular-nums">
                                  <span>
                                    {formatShortIdDate(h.gameDate)} ({h.seasonYear})
                                  </span>
                                  <span>
                                    {h.previousValue} → {h.newValue}
                                  </span>
                                </div>
                              </div>
                            </StaggerItem>
                          ))}
                        </div>

                        {/* Desktop Table (>=768px) */}
                        <ScrollableTableContainer className="hidden md:block rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] text-[11px] border-b border-[var(--app-border)]">
                              <tr>
                                {relHistCols.isVisible('date') && (
                                  <th className="py-2 px-3">{t('affiliate.columns.dateSeason')}</th>
                                )}
                                <th className="py-2 px-3">{t('affiliate.columns.eventReason')}</th>
                                {relHistCols.isVisible('delta') && (
                                  <th className="py-2 px-3 text-right">{t('affiliate.columns.change')}</th>
                                )}
                                {relHistCols.isVisible('score') && (
                                  <th className="py-2 px-3 text-right">{t('affiliate.columns.score')}</th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--app-border)]">
                              {visibleClubRel.map((h) => (
                                <tr key={h.id}>
                                  {relHistCols.isVisible('date') && (
                                    <td className="py-2 px-3 text-[var(--app-text-muted)] whitespace-nowrap tabular-nums">
                                      {formatShortIdDate(h.gameDate)} ({h.seasonYear})
                                    </td>
                                  )}
                                  <td className="py-2 px-3">
                                    <span className="font-semibold text-[var(--app-text)] block">
                                      {h.eventName}
                                    </span>
                                    {h.reason && h.reason !== h.eventName && (
                                      <span className="text-[11px] text-[var(--app-text-muted)] break-words block">
                                        {h.reason}
                                      </span>
                                    )}
                                  </td>
                                  {relHistCols.isVisible('delta') && (
                                    <td className="py-2 px-3 text-right whitespace-nowrap">
                                      <span
                                        className={`font-bold tabular-nums ${
                                          h.delta >= 0
                                            ? 'text-emerald-700 dark:text-emerald-300'
                                            : 'text-rose-700 dark:text-rose-300'
                                        }`}
                                      >
                                        {h.delta >= 0 ? `+${h.delta}` : h.delta}
                                      </span>
                                    </td>
                                  )}
                                  {relHistCols.isVisible('score') && (
                                    <td className="py-2 px-3 text-right text-[var(--app-text-muted)] whitespace-nowrap tabular-nums">
                                      {h.previousValue} → {h.newValue}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </ScrollableTableContainer>

                        <LoadMoreControls
                          totalCount={clubRelHistory.length}
                          visibleCount={relVisibleLimit}
                          step={20}
                          itemLabel={t('affiliate.relModal.loadMoreHistory')}
                          onLoadMore={(next) =>
                            setVisibleRelByClub((prev) => ({
                              ...prev,
                              [club.id]: next,
                            }))
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Warnings: Over Quota / Unmet Minimum Quota Near Season End / Youth Loan Limit */}
                {(quotaStatus.isOverQuota ||
                  quotaStatus.isMinQuotaUnmetNearEnd ||
                  isOverYouthLoanLimit) && (
                  <div className="space-y-2">
                    {quotaStatus.isOverQuota && (
                      <AppAlert tone="warning" icon={<AlertTriangle className="w-4 h-4 shrink-0" />}>
                        {t('affiliate.quota.over', {
                          season: currentSeason.seasonYear,
                          used: quotaStatus.usedLoansOut,
                          limit: quotaStatus.quotaLimit,
                        })}
                      </AppAlert>
                    )}
                    {isOverYouthLoanLimit && (
                      <AppAlert tone="warning" icon={<AlertTriangle className="w-4 h-4 shrink-0" />}>
                        {t('affiliate.quota.youth', {
                          season: currentSeason.seasonYear,
                          count: youthLoansOutThisSeason,
                        })}
                      </AppAlert>
                    )}
                    {quotaStatus.isMinQuotaUnmetNearEnd && (
                      <AppAlert tone="warning" icon={<Clock className="w-4 h-4 shrink-0" />}>
                        {t('affiliate.quota.minUnmet', {
                          season: currentSeason.seasonYear,
                          used: quotaStatus.usedLoansOut,
                          min: quotaStatus.minQuotaRequired ?? 0,
                        })}
                      </AppAlert>
                    )}
                  </div>
                )}

                {/* Rights & Obligations */}
                {(club.rights.length > 0 || club.obligations.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
                        {t('affiliate.rights.title', { count: club.rights.length })}
                      </h4>
                      {club.rights.length === 0 ? (
                        <p className="text-xs text-[var(--app-text-muted)] italic">{t('affiliate.rights.empty')}</p>
                      ) : (
                        <ul className="space-y-1.5 text-xs">
                          {club.rights.map((r) => (
                            <li
                              key={r.id}
                              className="flex items-start justify-between gap-2 bg-[var(--app-surface)] px-2.5 py-2 rounded-lg border border-[var(--app-border)]"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[var(--app-text)] break-words">{r.name}</span>
                                {r.notes && (
                                  <span className="block text-[11px] text-[var(--app-text-muted)] break-words">
                                    {r.notes}
                                  </span>
                                )}
                              </div>
                              {r.value && (
                                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0 tabular-nums">
                                  {r.value}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)]">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-2">
                        {t('affiliate.obligations.title', { count: club.obligations.length })}
                      </h4>
                      {club.obligations.length === 0 ? (
                        <p className="text-xs text-[var(--app-text-muted)] italic">{t('affiliate.obligations.empty')}</p>
                      ) : (
                        <ul className="space-y-1.5 text-xs">
                          {club.obligations.map((o) => (
                            <li
                              key={o.id}
                              className="flex items-start justify-between gap-2 bg-[var(--app-surface)] px-2.5 py-2 rounded-lg border border-[var(--app-border)]"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[var(--app-text)] break-words">{o.name}</span>
                                {o.notes && (
                                  <span className="block text-[11px] text-[var(--app-text-muted)] break-words">
                                    {o.notes}
                                  </span>
                                )}
                              </div>
                              {o.value && (
                                <span className="text-xs font-bold text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                                  {o.value}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {/* Legacy Migrated Season Rows (Preserved) */}
                {club.legacySeasons && club.legacySeasons.length > 0 && (
                  <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/50 overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedLegacyTableIds((prev) => ({
                          ...prev,
                          [club.id]: !prev[club.id],
                        }))
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between text-xs text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
                    >
                      <span className="font-semibold flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                        <span>
                          {t('affiliate.legacyTable.title', {
                            count: club.legacySeasons.length,
                          })}
                        </span>
                      </span>
                      {isLegacyTableOpen ? (
                        <ChevronUp className="w-4 h-4 text-[var(--app-text-muted)]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--app-text-muted)]" />
                      )}
                    </button>
                    {isLegacyTableOpen && (
                      <div className="border-t border-[var(--app-border)] p-3 space-y-2.5 bg-[var(--app-surface)]">
                        <div className="hidden md:flex justify-end">
                          <ColumnVisibilityControl
                            columns={legacySeasonColumns}
                            isVisible={legacyCols.isVisible}
                            onToggle={legacyCols.toggleColumn}
                            onReset={legacyCols.resetColumns}
                            hiddenCount={legacyCols.hiddenCount}
                          />
                        </div>

                        {/* Mobile Cards (<768px) */}
                        <div className="md:hidden space-y-2">
                          {club.legacySeasons.map((row) => (
                            <div
                              key={row.id}
                              className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex items-center justify-between gap-2"
                            >
                              <span className="font-bold text-[var(--app-text)] tabular-nums">
                                {row.seasonName || '-'}
                              </span>
                              <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                                {row.startDate || '-'} s/d {row.endDate || '-'}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Desktop Table (>=768px) */}
                        <ScrollableTableContainer className="hidden md:block rounded-xl border border-[var(--app-border)]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] text-[11px] border-b border-[var(--app-border)]">
                              <tr>
                                <th className="py-2 px-3">{t('affiliate.columns.season')}</th>
                                {legacyCols.isVisible('startDate') && (
                                  <th className="py-2 px-3">{t('affiliate.columns.startDate')}</th>
                                )}
                                {legacyCols.isVisible('endDate') && (
                                  <th className="py-2 px-3">{t('affiliate.columns.endDate')}</th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                              {club.legacySeasons.map((row) => (
                                <tr key={row.id}>
                                  <td className="py-2 px-3 font-semibold text-[var(--app-text)] tabular-nums">
                                    {row.seasonName || '-'}
                                  </td>
                                  {legacyCols.isVisible('startDate') && (
                                    <td className="py-2 px-3 tabular-nums">{row.startDate || '-'}</td>
                                  )}
                                  {legacyCols.isVisible('endDate') && (
                                    <td className="py-2 px-3 tabular-nums">{row.endDate || '-'}</td>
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

                {/* Per-Club Summary KPIs (4 -> 2 -> 1) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <span className="text-[11px] text-[var(--app-text-muted)] block">
                      {t('affiliate.summary.totalFees', {
                        count: summary.estimatedSeasons,
                      })}
                    </span>
                    <span className="text-sm font-bold text-[var(--app-text)] tabular-nums">
                      {formatAffiliateEuro(summary.totalAnnualFees)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <span className="text-[11px] text-[var(--app-text-muted)] block">
                      {t('affiliate.summary.totalDiscount')}
                    </span>
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {formatAffiliateEuro(summary.totalDiscountSaved)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <span className="text-[11px] text-[var(--app-text-muted)] block">
                      {t('affiliate.summary.totalSales')}
                    </span>
                    <span className="text-sm font-bold text-[var(--club-accent-text)] tabular-nums">
                      {formatAffiliateEuro(summary.totalSalesValue)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <span className="text-[11px] text-[var(--app-text-muted)] block">
                      {t('affiliate.summary.activeLoans')}
                    </span>
                    <span className="text-sm font-bold text-[var(--app-text)] tabular-nums">
                      {t('affiliate.summary.playerCount', {
                        count: summary.activeLoansCount,
                      })}{' '}
                      <span className="text-[11px] font-normal text-[var(--app-text-muted)]">
                        {t('affiliate.summary.activeLoansDetail', {
                          out: summary.activeLoansOutCount,
                          in: summary.activeLoansInCount,
                        })}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Transactions Ledger */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ArrowLeftRight className="w-4 h-4 text-[var(--club-accent-text)]" />
                      <h4 className="text-xs font-bold text-[var(--app-text)] uppercase tracking-wider">
                        {t('affiliate.tx.title', { count: clubTransactions.length })}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {clubTransactions.length > 0 && (
                        <>
                          <TableDensityControl
                            density={txDensity}
                            onChange={setTxDensity}
                          />
                          <ColumnVisibilityControl
                            columns={affiliateTxColumns}
                            isVisible={txCols.isVisible}
                            onToggle={txCols.toggleColumn}
                            onReset={txCols.resetColumns}
                            hiddenCount={txCols.hiddenCount}
                          />
                        </>
                      )}
                      {(() => {
                        const txDisabledReason = getDisabledActionReason(club, 'TX');
                        const txTipKey = `${club.id}_TX`;
                        const showTxTip =
                          Boolean(txDisabledReason) &&
                          activeDisabledTip?.key === txTipKey;
                        if (txDisabledReason) {
                          return (
                            <div
                              className="relative inline-flex cursor-not-allowed"
                              title={txDisabledReason}
                              onMouseEnter={() =>
                                setActiveDisabledTip({ key: txTipKey, pinned: false })
                              }
                              onMouseLeave={() =>
                                setActiveDisabledTip((prev) =>
                                  prev?.key === txTipKey && !prev.pinned ? null : prev
                                )
                              }
                              onClick={() =>
                                setActiveDisabledTip({ key: txTipKey, pinned: true })
                              }
                            >
                              <AppButton
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled
                                aria-disabled="true"
                                className="pointer-events-none"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>{t('affiliate.tx.record')}</span>
                              </AppButton>
                              {showTxTip && (
                                <div
                                  role="tooltip"
                                  className="absolute bottom-full right-0 mb-2 w-64 p-2.5 rounded-xl bg-[var(--app-surface)] border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs leading-snug shadow-[var(--app-shadow-lg)] z-40 pointer-events-none"
                                >
                                  {txDisabledReason}
                                </div>
                              )}
                            </div>
                          );
                        }
                        return (
                          <AppButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingTx(null);
                              setTxModalClub(club);
                            }}
                            title={t('affiliate.tx.recordTitle')}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{t('affiliate.tx.record')}</span>
                          </AppButton>
                        );
                      })()}
                    </div>
                  </div>

                  {clubTransactions.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] text-center text-xs text-[var(--app-text-muted)] italic">
                      {t('affiliate.tx.empty', { club: club.clubName })}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Mobile Cards (<768px) */}
                      <div className="md:hidden space-y-2.5">
                        {visibleClubTx.map((tx, txIdx) => {
                          const isLoanTx =
                            tx.type === 'LOAN_OUT' || tx.type === 'LOAN_IN';
                          const resaleRef =
                            tx.projectedResalePrice ?? Math.round(tx.amount * 1.5);
                          const sellOnProfit = Math.max(0, resaleRef - tx.amount);
                          const sellOnEstNominal = Math.round(
                            sellOnProfit * ((tx.sellOnPercent || 0) / 100)
                          );

                          return (
                            <StaggerItem key={tx.id} index={txIdx}>
                              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <PlayerAvatar name={tx.playerName} size="sm" />
                                    <div className="min-w-0 space-y-1">
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                          tx.type === 'LOAN_OUT'
                                            ? 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                                            : tx.type === 'LOAN_IN'
                                            ? 'bg-purple-500/15 border-purple-500/35 text-purple-700 dark:text-purple-300'
                                            : tx.type === 'SELL_TO_AFFILIATE'
                                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
                                            : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                      >
                                        {t(AFFILIATE_TX_TYPE_LABEL_KEYS[tx.type])}
                                      </span>
                                      <h5 className="text-sm font-bold text-[var(--app-text)] truncate" title={tx.playerName}>
                                        {tx.playerName}
                                        {tx.playerPosition ? ` (${tx.playerPosition})` : ''}
                                      </h5>
                                      <p className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                                        {t('affiliate.tx.dateSeason', {
                                          date: formatShortIdDate(tx.date),
                                          season: tx.seasonYear,
                                        })}
                                      </p>
                                    </div>
                                  </div>

                                <ResponsiveActionMenu
                                  ariaLabel={t('affiliate.tx.actionsAria', {
                                    player: tx.playerName,
                                  })}
                                  items={[
                                    {
                                      id: 'edit',
                                      label: t('affiliate.tx.edit'),
                                      icon: <Edit2 className="w-3.5 h-3.5" />,
                                      onClick: () => {
                                        setEditingTx(tx);
                                        setTxModalClub(club);
                                      },
                                    },
                                    {
                                      id: 'delete',
                                      label: t('affiliate.tx.deleteTitle'),
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      tone: 'danger',
                                      onClick: () =>
                                        setConfirmState({
                                          isOpen: true,
                                          type: 'DELETE_TX',
                                          tx,
                                          title: t('affiliate.tx.deleteTitle'),
                                          message: t('affiliate.tx.deleteMessage', {
                                            player: tx.playerName,
                                            club: club.clubName,
                                          }),
                                          confirmLabel: t('affiliate.card.deleteConfirm'),
                                          isDestructive: true,
                                        }),
                                    },
                                  ]}
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--app-text-secondary)] tabular-nums">
                                {tx.type === 'BUY_FROM_AFFILIATE' && (
                                  <>
                                    <span>{t('affiliate.tx.normal', { value: formatAffiliateEuro(tx.normalPrice ?? 0) })}</span>
                                    <span>{t('affiliate.tx.discount', { value: tx.discountPercentApplied ?? 0 })}</span>
                                    <span className="font-bold text-[var(--app-text)]">
                                      {t('affiliate.tx.final', { value: formatAffiliateEuro(tx.amount) })}
                                    </span>
                                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                      {t('affiliate.tx.saved', { value: formatAffiliateEuro(tx.discountSaved ?? 0) })}
                                    </span>
                                  </>
                                )}
                                {isLoanTx && (
                                  <>
                                    <span>{t('affiliate.tx.fee', { value: formatAffiliateEuro(tx.amount) })}</span>
                                    <span>{t('affiliate.tx.salary', { value: tx.salaryContributionPercent ?? 0 })}</span>
                                    {tx.minutesGuarantee && (
                                      <span>{t('affiliate.tx.minutes', { value: tx.minutesGuarantee })}</span>
                                    )}
                                  </>
                                )}
                                {tx.type === 'SELL_TO_AFFILIATE' && (
                                  <>
                                    <span className="font-bold text-[var(--app-text)]">
                                      {t('affiliate.tx.sell', { value: formatAffiliateEuro(tx.amount) })}
                                    </span>
                                    <span>
                                      {t('affiliate.tx.sellOn', {
                                        value: tx.sellOnPercent ?? 0,
                                        estimate: formatAffiliateEuro(sellOnEstNominal),
                                      })}
                                    </span>
                                    {tx.buybackPrice !== null && (
                                      <span className="text-[var(--club-accent-text)] font-semibold">
                                        {t('affiliate.tx.buyback', {
                                          value: formatAffiliateEuro(tx.buybackPrice),
                                        })}
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>

                              {tx.notes && (
                                <p className="text-[11px] text-[var(--app-text-muted)] italic break-words">
                                  {tx.notes}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {isLoanTx && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTxLoanActive(tx)}
                                    className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                                      tx.isLoanActive
                                        ? 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                                        : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                                    }`}
                                  >
                                    {tx.isLoanActive
                                      ? t('affiliate.tx.loanActive')
                                      : t('affiliate.tx.loanFinished')}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleToggleTxExecuted(tx)}
                                  className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                                    tx.executedInGame
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                                  }`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {tx.executedInGame
                                      ? t('affiliate.tx.executed')
                                      : t('affiliate.tx.notExecuted')}
                                  </span>
                                </button>
                                </div>
                              </div>
                            </StaggerItem>
                          );
                        })}
                      </div>

                      {/* Desktop Table (>=768px) */}
                      <ScrollableTableContainer className="hidden md:block rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] text-[11px] border-b border-[var(--app-border)]">
                            <tr>
                              {txCols.isVisible('type') && (
                                <th className={isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>{t('affiliate.columns.type')}</th>
                              )}
                              <th className={isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>{t('affiliate.columns.player')}</th>
                              {txCols.isVisible('date') && (
                                <th className={isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>{t('affiliate.columns.dateSeason')}</th>
                              )}
                              {txCols.isVisible('details') && (
                                <th className={isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>{t('affiliate.columns.details')}</th>
                              )}
                              {txCols.isVisible('status') && (
                                <th className={isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'}>{t('affiliate.columns.status')}</th>
                              )}
                              <th className={`${isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3'} text-right`}>{t('affiliate.columns.actions')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--app-border)]">
                            {visibleClubTx.map((tx) => {
                              const isLoanTx =
                                tx.type === 'LOAN_OUT' || tx.type === 'LOAN_IN';
                              const resaleRef =
                                tx.projectedResalePrice ?? Math.round(tx.amount * 1.5);
                              const sellOnProfit = Math.max(0, resaleRef - tx.amount);
                              const sellOnEstNominal = Math.round(
                                sellOnProfit * ((tx.sellOnPercent || 0) / 100)
                              );
                              const txCell = isTxCompact ? 'py-1.5 px-2.5' : 'py-2.5 px-3';

                              return (
                                <tr key={tx.id} className="hover:bg-[var(--app-surface-2)]/50 transition-colors">
                                  {txCols.isVisible('type') && (
                                    <td className={`${txCell} whitespace-nowrap`}>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                          tx.type === 'LOAN_OUT'
                                            ? 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                                            : tx.type === 'LOAN_IN'
                                            ? 'bg-purple-500/15 border-purple-500/35 text-purple-700 dark:text-purple-300'
                                            : tx.type === 'SELL_TO_AFFILIATE'
                                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
                                            : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                      >
                                        {t(AFFILIATE_TX_TYPE_LABEL_KEYS[tx.type])}
                                      </span>
                                    </td>
                                  )}
                                  <td className={txCell}>
                                    <div className="flex items-center gap-2">
                                      <PlayerAvatar name={tx.playerName} size="xs" />
                                      <div className="min-w-0">
                                        <div className="font-bold text-[var(--app-text)]">
                                          {tx.playerName}
                                          {tx.playerPosition ? ` (${tx.playerPosition})` : ''}
                                        </div>
                                        {tx.notes && (
                                          <p className="text-[11px] text-[var(--app-text-muted)] italic break-words max-w-xs">
                                            {tx.notes}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  {txCols.isVisible('date') && (
                                    <td className={`${txCell} text-[var(--app-text-muted)] whitespace-nowrap tabular-nums`}>
                                      {t('affiliate.tx.dateSeason', {
                                        date: formatShortIdDate(tx.date),
                                        season: tx.seasonYear,
                                      })}
                                    </td>
                                  )}
                                  {txCols.isVisible('details') && (
                                    <td className={`${txCell} text-[11px] text-[var(--app-text-secondary)] tabular-nums`}>
                                      {tx.type === 'BUY_FROM_AFFILIATE' && (
                                        <div className="space-y-0.5">
                                          <div>
                                            {t('affiliate.tx.buyNormal', {
                                              price: formatAffiliateEuro(tx.normalPrice ?? 0),
                                              discount: tx.discountPercentApplied ?? 0,
                                            })}
                                          </div>
                                          <div className="font-bold text-[var(--app-text)]">
                                            {t('affiliate.tx.buyFinal', {
                                              price: formatAffiliateEuro(tx.amount),
                                            })}{' '}
                                            <span className="text-emerald-700 dark:text-emerald-300">
                                              {t('affiliate.tx.buySaved', {
                                                value: formatAffiliateEuro(tx.discountSaved ?? 0),
                                              })}
                                            </span>
                                          </div>
                                        </div>
                                      )}
                                      {isLoanTx && (
                                        <div className="space-y-0.5">
                                          <div>
                                            {t('affiliate.tx.feeSalary', {
                                              fee: formatAffiliateEuro(tx.amount),
                                              salary: tx.salaryContributionPercent ?? 0,
                                            })}
                                          </div>
                                          {tx.minutesGuarantee && (
                                            <div className="text-[var(--app-text-muted)]">
                                              {t('affiliate.tx.minutesGuarantee', {
                                                value: tx.minutesGuarantee,
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                      {tx.type === 'SELL_TO_AFFILIATE' && (
                                        <div className="space-y-0.5">
                                          <div className="font-bold text-[var(--app-text)]">
                                            {t('affiliate.tx.sellValue', {
                                              value: formatAffiliateEuro(tx.amount),
                                            })}
                                          </div>
                                          <div>
                                            {t('affiliate.tx.sellOnDetail', {
                                              percent: tx.sellOnPercent ?? 0,
                                              estimate: formatAffiliateEuro(sellOnEstNominal),
                                            })}
                                            {tx.buybackPrice !== null
                                              ? t('affiliate.tx.buybackDetail', {
                                                  value: formatAffiliateEuro(tx.buybackPrice),
                                                })
                                              : ''}
                                          </div>
                                        </div>
                                      )}
                                    </td>
                                  )}
                                  {txCols.isVisible('status') && (
                                    <td className={txCell}>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {isLoanTx && (
                                          <button
                                            type="button"
                                            onClick={() => handleToggleTxLoanActive(tx)}
                                            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                              tx.isLoanActive
                                                ? 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
                                                : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                                            }`}
                                          >
                                            {tx.isLoanActive
                                              ? t('affiliate.tx.loanActive')
                                              : t('affiliate.tx.loanFinished')}
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleToggleTxExecuted(tx)}
                                          className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                                            tx.executedInGame
                                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                                          }`}
                                        >
                                          <CheckCircle2 className="w-3 h-3" />
                                          <span>
                                            {tx.executedInGame
                                              ? t('affiliate.tx.executed')
                                              : t('affiliate.tx.notExecuted')}
                                          </span>
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                  <td className={`${txCell} text-right whitespace-nowrap`}>
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingTx(tx);
                                          setTxModalClub(club);
                                        }}
                                        className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
                                        title={t('affiliate.tx.edit')}
                                        aria-label={t('affiliate.tx.edit')}
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmState({
                                            isOpen: true,
                                            type: 'DELETE_TX',
                                            tx,
                                            title: t('affiliate.tx.deleteTitle'),
                                            message: t('affiliate.tx.deleteMessage', {
                                              player: tx.playerName,
                                              club: club.clubName,
                                            }),
                                            confirmLabel: t('affiliate.card.deleteConfirm'),
                                            isDestructive: true,
                                          })
                                        }
                                        className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                        title={t('affiliate.tx.deleteTitle')}
                                        aria-label={t('affiliate.tx.deleteTitle')}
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
                        totalCount={clubTransactions.length}
                        visibleCount={txVisibleLimit}
                        step={20}
                        itemLabel={t('affiliate.tx.loadMore')}
                        onLoadMore={(next) =>
                          setVisibleTxByClub((prev) => ({
                            ...prev,
                            [club.id]: next,
                          }))
                        }
                      />
                    </div>
                  )}
                </div>
                </div>
              </StaggerItem>
            );
          })}

          <LoadMoreControls
            totalCount={filteredAffiliates.length}
            visibleCount={visibleAffiliatesCount}
            step={20}
            itemLabel={t('affiliate.view.loadMoreClubs')}
            onLoadMore={setVisibleAffiliatesCount}
          />
        </div>
      )}

      {/* Modal: Add / Edit Affiliate Club */}
      <AffiliateFormModal
        isOpen={isClubModalOpen}
        onClose={() => {
          setIsClubModalOpen(false);
          setEditingClub(null);
          setPrefilledOffer(null);
          setAcceptingOfferId(null);
        }}
        onSave={handleSaveAffiliateEntry}
        settings={settings}
        editingClub={editingClub}
        prefilledOffer={prefilledOffer}
        availableGameClubs={availableGameClubs}
        otherSaves={otherSaves}
        currentSaveClub={currentSave.club}
        currentSeasonYear={currentSeason.seasonYear}
        currentGameDate={currentGameDate}
      />

      {/* Modal: Catat / Edit Transaksi */}
      <AffiliateTransactionModal
        isOpen={Boolean(txModalClub)}
        onClose={() => {
          setTxModalClub(null);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
        club={txModalClub}
        editingTx={editingTx}
        settings={settings}
        players={players}
        seasons={seasons}
        currentSeasonYear={currentSeason.seasonYear}
        currentGameDate={currentGameDate}
      />

      {/* Modal: Catat Peristiwa Hubungan */}
      <ResponsiveModal
        isOpen={Boolean(relModalClub)}
        onClose={() => setRelModalClub(null)}
        closeDisabled={relEventSaving}
        maxWidthClass="md:max-w-md"
        mobileVariant="bottom-sheet"
        title={t('affiliate.relModal.title')}
        subtitle={
          relModalClub
            ? t('affiliate.relModal.subtitle', {
                club: relModalClub.clubName,
                value: relModalClub.relationship,
              })
            : undefined
        }
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setRelModalClub(null)}
              disabled={relEventSaving}
              className="w-full sm:w-auto"
            >
              {t('common.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="affiliate-rel-event-form"
              variant="primary"
              disabled={relEventSaving}
              className="w-full sm:w-auto"
            >
              <Check className="w-4 h-4" />
              <span>
                {relEventSaving
                  ? t('common.saving')
                  : t('affiliate.relModal.save')}
              </span>
            </AppButton>
          </div>
        }
      >
        {relModalClub && (
          <div className="space-y-4">
            {relModalError && (
              <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4 shrink-0" />}>
                <span className="break-words">{relModalError}</span>
              </AppAlert>
            )}

            <form id="affiliate-rel-event-form" onSubmit={handleSaveRelEvent} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                  {t('affiliate.relModal.selectEvent')}
                </label>
                <select
                  value={selectedRelEventId}
                  onChange={(e) => setSelectedRelEventId(e.target.value)}
                  className={`${APP_SELECT_CLS} w-full`}
                >
                  {settings.relationshipEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.points >= 0 ? `+${ev.points}` : ev.points})
                    </option>
                  ))}
                  <option value="OTHER">{t('affiliate.relModal.other')}</option>
                </select>
              </div>

              {selectedRelEventId === 'OTHER' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                    {t('affiliate.relModal.deltaLabel')}
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={customRelDelta}
                    onChange={(e) => setCustomRelDelta(e.target.value)}
                    placeholder={t('affiliate.relModal.deltaPlaceholder')}
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                  {t('affiliate.relModal.dateLabel')}
                </label>
                <DatePicker
                  value={relEventDate}
                  onChange={setRelEventDate}
                  clearable={false}
                  size="sm"
                  accent="cyan"
                  label={t('affiliate.relModal.datePickerLabel')}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
                  {t('affiliate.relModal.notesLabel')}{' '}
                  <span className="text-[var(--app-text-muted)] font-normal">
                    {t('affiliate.relModal.notesOptional')}
                  </span>
                </label>
                <input
                  type="text"
                  value={customRelReason}
                  onChange={(e) => setCustomRelReason(e.target.value)}
                  placeholder={t('affiliate.relModal.notesPlaceholder')}
                  className={APP_INPUT_CLS}
                />
              </div>

              {/* Preview */}
              {(() => {
                const ev = settings.relationshipEvents.find(
                  (x) => x.id === selectedRelEventId
                );
                const d =
                  selectedRelEventId === 'OTHER'
                    ? Math.round(Number(customRelDelta) || 0)
                    : ev?.points ?? 0;
                const nextRel = clampRelationship(
                  relModalClub.relationship + d,
                  settings.relationshipMin,
                  settings.relationshipMax
                );
                const nextSt = resolveAffiliateStatus({
                  ownerApproval: relModalClub.ownerApproval,
                  relationship: nextRel,
                  minRelationshipForActive: getEffectiveMinRelationship(
                    relModalClub,
                    settings
                  ),
                  isEnded: relModalClub.status === 'ENDED',
                  source: relModalClub.source,
                });
                return (
                  <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs flex items-center justify-between gap-2">
                    <span className="text-[var(--app-text-muted)]">{t('affiliate.relModal.preview')}</span>
                    <span className="font-bold text-[var(--app-text)] tabular-nums">
                      {relModalClub.relationship} → {nextRel} ({t(AFFILIATE_STATUS_META[nextSt].labelKey)})
                    </span>
                  </div>
                );
              })()}
            </form>
          </div>
        )}
      </ResponsiveModal>

      {/* Confirm Dialog */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        onClose={() => setConfirmState((p) => ({ ...p, isOpen: false }))}
        onConfirm={handleConfirmAction}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
      />
    </div>
  );
};
