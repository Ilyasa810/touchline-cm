import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AffiliateClubEntry,
  AffiliateClubsData,
  AssistantObjectivesData,
  DEFAULT_ENABLED_FEATURES,
  EnabledFeatureKey,
  EnabledFeatures,
  isFeatureEnabled,
  CareerSave,
  ClubFinanceData,
  ClubProfileSubTab,
  DEFAULT_NUTRITIONIST_SLOTS,
  DEFAULT_OWNER_OBJECTIVES_SETTINGS,
  MedicalCenterData,
  NutritionistData,
  NutritionistSlot,
  OwnerObjectivesData,
  Player,
  Season,
  TrainingCenterBranch,
  TrainingCenterData,
  EventInboxData,
  UnexpectedEventsData,
} from '../types';
import { MainTabId } from '../types/navigation';
import {
  getAffiliateClubs,
  getAssistantObjectives,
  getClubFinance,
  getMedicalCenter,
  getNutritionist,
  getOwnerObjectives,
  getTrainingCenter,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import { useTheme } from '../context/ThemeContext';
import { useT } from '../context/LanguageContext';
import {
  getEffectiveAgeReferenceDate,
  getTodayIsoDate,
  isValidIsoDate,
  parseSeasonStartYear,
  resolvePlayerAge,
} from '../utils/age';
import {
  addDaysToIsoDate,
  addMonthsClampedToIsoDate,
  formatGameDateLabel,
  formatShortIdDate,
} from '../utils/medicalCenter';
import {
  formatClubFinanceCurrency,
  getCurrentFinanceBalance,
} from '../utils/clubFinance';
import {
  formatObjectiveDeadline,
  getObjectiveDeadlineSortKey,
  getTrustPercent,
  getTrustZone,
  isObjectiveOverdue,
} from '../utils/ownerObjectives';
import {
  calculateAssistantObjectiveProgress,
  formatAssistantObjectiveDeadline,
  getObjectiveDeadlineEndIso,
  isAssistantObjectiveOverdue,
} from '../utils/assistantObjectives';
import { computeSlotProgress } from '../utils/trainingCenter';
import { DatePicker } from './DatePicker';
import {
  AnimatedNumber,
  AppAlert,
  Badge,
  Button,
  CATEGORY_TONE_VARS,
  Card,
  CategoryTone,
  EmptyState,
  KpiCard,
  ListRow,
  PageHero,
  SectionHeader,
  StaggerItem,
  WorkspaceSkeleton,
} from './ui/DesignSystem';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Dumbbell,
  Globe,
  HeartPulse,
  Home,
  Inbox,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Target,
  UserPlus,
  Wallet,
} from 'lucide-react';

export interface BerandaNavigateOptions {
  clubProfileSubTab?: ClubProfileSubTab;
}

interface BerandaViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  players: Player[];
  currentGameDate: string;
  dateSyncVersion: number;
  gameDateBusy: boolean;
  gameDateError: string | null;
  onChangeGameDate: (newIsoDate: string) => Promise<boolean>;
  eventInboxData: EventInboxData | null;
  unexpectedEventsData: UnexpectedEventsData | null;
  onNavigateTab: (tab: MainTabId, options?: BerandaNavigateOptions) => void;
  onAddPlayer: () => void;
  onUpdateEnabledFeatures?: (features: EnabledFeatures) => Promise<void>;
  onOpenSettings?: () => void;
  onOpenNewSeasonModal?: () => void;
}

interface ActionTodayItem {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  badgeTone: 'accent' | 'warning' | 'danger' | 'facilities' | 'events' | 'info';
  targetTab: MainTabId;
  buttonLabel: string;
  Icon: React.FC<{ className?: string }>;
  iconCategory: CategoryTone;
  priority: number;
}

interface TimelineEventItem {
  id: string;
  date: string;
  title: string;
  subtitle: string;
  categoryLabel: string;
  targetTab: MainTabId;
  Icon: React.FC<{ className?: string }>;
  iconCategory: CategoryTone;
}

function isAtClubOneSeason(
  joinedSeason: string,
  currentSeason: Season,
  allSeasons: Season[]
): boolean {
  const jTrim = (joinedSeason || '').trim();
  const cTrim = (currentSeason.seasonYear || '').trim();
  if (!jTrim || !cTrim) return false;

  const jYear = parseSeasonStartYear(jTrim);
  const cYear = parseSeasonStartYear(cTrim);
  if (jYear !== null && cYear !== null) {
    return jYear < cYear;
  }

  const joinedObj = allSeasons.find(
    (s) => s.seasonYear.trim().toLowerCase() === jTrim.toLowerCase()
  );
  if (joinedObj) {
    return joinedObj.order < currentSeason.order;
  }

  return jTrim.toLowerCase() < cTrim.toLowerCase();
}

function findHighestApplicableNutritionistSlot(
  age: number,
  slots: NutritionistSlot[],
  unlockedSlotIds: Set<string>
): NutritionistSlot | null {
  const matching = slots.filter((slot) => {
    if (!unlockedSlotIds.has(slot.id)) return false;
    const minOk =
      slot.minAge === null || slot.minAge === undefined || age >= slot.minAge;
    const maxOk =
      slot.maxAge === null || slot.maxAge === undefined || age <= slot.maxAge;
    return minOk && maxOk;
  });
  if (matching.length === 0) return null;
  return matching.reduce((best, curr) =>
    curr.slotNumber > best.slotNumber ? curr : best
  );
}

function getAffiliateEffectiveEndDate(club: AffiliateClubEntry): string | null {
  if (club.status === 'ENDED' || club.ownerApproval === 'REJECTED') {
    return null;
  }
  if (club.periodMode === 'DATES' && isValidIsoDate(club.endDate)) {
    return club.endDate.trim();
  }
  if (club.periodMode === 'SEASONS') {
    const startYear = parseSeasonStartYear(club.startSeasonYear || '');
    if (startYear !== null) {
      const seasonsCount = Math.max(1, Math.floor(Number(club.durationSeasons) || 1));
      return `${startYear + seasonsCount}-06-30`;
    }
  }
  return null;
}

function formatRelativeDayLabel(dateIso: string, baseIso: string): string {
  if (!isValidIsoDate(dateIso) || !isValidIsoDate(baseIso)) {
    return formatShortIdDate(dateIso);
  }
  if (dateIso === baseIso) return 'Hari ini';
  if (dateIso === addDaysToIsoDate(baseIso, 1)) return 'Besok';
  return formatGameDateLabel(dateIso);
}

export const BerandaView: React.FC<BerandaViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  players,
  currentGameDate,
  dateSyncVersion,
  gameDateBusy,
  gameDateError,
  onChangeGameDate,
  eventInboxData,
  unexpectedEventsData,
  onNavigateTab,
  onAddPlayer,
  onOpenSettings,
  onOpenNewSeasonModal,
}) => {
  const t = useT();
  const [kpiFilter, setKpiFilter] = useState<'ALL' | 'INJURY' | 'HOMEGROWN' | 'OBJECTIVE'>('ALL');
  const medicalEnabled = isFeatureEnabled(currentSave, 'medicalCenter');
  const worldTourEnabled = isFeatureEnabled(currentSave, 'worldTour');
  const trainingEnabled = isFeatureEnabled(currentSave, 'trainingCenter');
  const nutritionistEnabled = isFeatureEnabled(currentSave, 'nutritionist');
  const affiliateEnabled = isFeatureEnabled(currentSave, 'affiliateClub');
  const ownerObjEnabled = isFeatureEnabled(currentSave, 'ownerObjectives');
  const managerObjEnabled = isFeatureEnabled(currentSave, 'managerObjectives');
  const timelineEnabled = isFeatureEnabled(currentSave, 'timeline');

  const [featureBusy, setFeatureBusy] = useState(false);
  const [confirmDisableKey, setConfirmDisableKey] = useState<EnabledFeatureKey | null>(null);
  const { showToast } = useTheme();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [financeData, setFinanceData] = useState<ClubFinanceData | null>(null);
  const [ownerData, setOwnerData] = useState<OwnerObjectivesData | null>(null);
  const [assistantData, setAssistantData] = useState<AssistantObjectivesData | null>(
    null
  );
  const [medicalData, setMedicalData] = useState<MedicalCenterData | null>(null);
  const [nutritionistData, setNutritionistData] = useState<NutritionistData | null>(
    null
  );
  const [trainingData, setTrainingData] = useState<TrainingCenterData | null>(null);
  const [affiliateData, setAffiliateData] = useState<AffiliateClubsData | null>(
    null
  );

  const effectiveGameDate = useMemo(() => {
    if (isValidIsoDate(currentGameDate)) return currentGameDate.trim();
    const tcDate = (trainingData?.settings?.currentGameDate || '').trim();
    if (isValidIsoDate(tcDate)) return tcDate;
    return getTodayIsoDate();
  }, [currentGameDate, trainingData?.settings?.currentGameDate]);

  useEffect(() => {
    let mounted = true;
    const loadAllSummary = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [
          financeRes,
          ownerRes,
          assistantRes,
          medicalRes,
          nutritionistRes,
          trainingRes,
          affiliateRes,
        ] = await Promise.all([
          getClubFinance(currentSave.id, seasons),
          getOwnerObjectives(currentSave.id),
          getAssistantObjectives(currentSave.id),
          getMedicalCenter(currentSave.id),
          getNutritionist(currentSave.id),
          getTrainingCenter(currentSave.id),
          getAffiliateClubs(currentSave.id),
        ]);

        if (!mounted) return;
        setFinanceData(financeRes);
        setOwnerData(ownerRes);
        setAssistantData(assistantRes);
        setMedicalData(medicalRes);
        setNutritionistData(nutritionistRes);
        setTrainingData(trainingRes);
        setAffiliateData(affiliateRes);
      } catch (err) {
        if (mounted) {
          setLoadError(formatFirestoreError(err));
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadAllSummary();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSeason.id, seasons, dateSyncVersion, reloadNonce]);

  const handleApplyNewDate = useCallback(
    async (nextIsoDate: string) => {
      const cleanNext = (nextIsoDate || '').trim();
      if (!isValidIsoDate(cleanNext) || gameDateBusy) return;
      if (cleanNext === effectiveGameDate) return;

      const ok = await onChangeGameDate(cleanNext);
      if (ok) {
        showToast(
          `Tanggal game diperbarui ke ${formatGameDateLabel(cleanNext)}`,
          'success'
        );
      }
    },
    [effectiveGameDate, gameDateBusy, onChangeGameDate, showToast]
  );

  const currency = trainingData?.settings?.currency || '€';
  const hasInitialFinance = Boolean(
    financeData?.hasInitialBalance || (financeData?.entries?.length || 0) > 0
  );
  const currentTransferBudget = useMemo(
    () => getCurrentFinanceBalance(financeData, seasons),
    [financeData, seasons]
  );

  // Trust meter
  const trustMin =
    ownerData?.settings?.trustMin ?? DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMin;
  const trustMax =
    ownerData?.settings?.trustMax ?? DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMax;
  const trustValue =
    ownerData?.trustValue ?? DEFAULT_OWNER_OBJECTIVES_SETTINGS.defaultTrustValue;
  const trustPercent = getTrustPercent(trustValue, trustMin, trustMax);
  const trustZone = getTrustZone(trustPercent);

  // Active objectives (Owner + Asisten Manager)
  const activeOwnerObjectives = useMemo(
    () => (ownerData?.objectives || []).filter((o) => o.status === 'ACTIVE'),
    [ownerData?.objectives]
  );
  const activeAssistantObjectives = useMemo(
    () => (assistantData?.objectives || []).filter((o) => o.status === 'ACTIVE'),
    [assistantData?.objectives]
  );
  const totalActiveObjectives =
    activeOwnerObjectives.length + activeAssistantObjectives.length;

  // Ongoing injuries
  const ongoingInjuries = useMemo(() => {
    const records = medicalData?.injuryRecords || [];
    return records.filter((rec) => {
      const returnIso = isValidIsoDate(rec.newReturnDate)
        ? rec.newReturnDate.trim()
        : isValidIsoDate(rec.originalReturnDate)
        ? rec.originalReturnDate.trim()
        : '';
      if (returnIso && isValidIsoDate(effectiveGameDate)) {
        return effectiveGameDate < returnIso;
      }
      return !rec.isAppliedInGame;
    });
  }, [medicalData?.injuryRecords, effectiveGameDate]);

  // Pending unexpected event tasks & unread inbox
  const pendingTasks = useMemo(
    () =>
      (unexpectedEventsData?.tasks || []).filter((t) => t.status === 'PENDING'),
    [unexpectedEventsData?.tasks]
  );
  const unreadInboxCount = useMemo(
    () =>
      (eventInboxData?.events || []).filter((e) => e.status === 'UNREAD').length,
    [eventInboxData?.events]
  );

  // Upcoming homegrown promotions (within next 7 days, including today)
  const windowEndIso = useMemo(
    () => addDaysToIsoDate(effectiveGameDate, 7),
    [effectiveGameDate]
  );

  const upcomingHomegrownPlayers = useMemo(() => {
    if (!isValidIsoDate(effectiveGameDate) || !isValidIsoDate(windowEndIso)) {
      return [];
    }
    return players
      .filter((p) => {
        const promoDate = (p.statusPromotionDate || '').trim();
        if (!isValidIsoDate(promoDate)) return false;
        return promoDate >= effectiveGameDate && promoDate <= windowEndIso;
      })
      .sort((a, b) =>
        (a.statusPromotionDate || '').localeCompare(b.statusPromotionDate || '')
      );
  }, [players, effectiveGameDate, windowEndIso]);

  // Empty career detection
  const isCompletelyEmpty = useMemo(() => {
    const hasPlayers = players.length > 0;
    const hasFinance = (financeData?.entries?.length || 0) > 0;
    const hasOwnerObjs = (ownerData?.objectives?.length || 0) > 0;
    const hasAssistantObjs = (assistantData?.objectives?.length || 0) > 0;
    const hasMedical = (medicalData?.injuryRecords?.length || 0) > 0;
    const hasTraining =
      (trainingData?.assignments?.length || 0) > 0 ||
      (trainingData?.gym?.assignments?.length || 0) > 0;
    const hasAffiliates = (affiliateData?.affiliates?.length || 0) > 0;
    const hasEvents =
      (eventInboxData?.events?.length || 0) > 0 ||
      (unexpectedEventsData?.events?.length || 0) > 0 ||
      (unexpectedEventsData?.tasks?.length || 0) > 0;

    return (
      !hasPlayers &&
      !hasFinance &&
      !hasOwnerObjs &&
      !hasAssistantObjs &&
      !hasMedical &&
      !hasTraining &&
      !hasAffiliates &&
      !hasEvents
    );
  }, [
    players.length,
    financeData?.entries?.length,
    ownerData?.objectives?.length,
    assistantData?.objectives?.length,
    medicalData?.injuryRecords?.length,
    trainingData?.assignments?.length,
    trainingData?.gym?.assignments?.length,
    affiliateData?.affiliates?.length,
    eventInboxData?.events?.length,
    unexpectedEventsData?.events?.length,
    unexpectedEventsData?.tasks?.length,
  ]);

  // "Perlu diterapkan hari ini"
  const todayActions = useMemo<ActionTodayItem[]>(() => {
    const items: ActionTodayItem[] = [];
    const ageReferenceDate = getEffectiveAgeReferenceDate(currentSeason);

    // 1. Nutritionist pending bonuses
    const nutriSlots =
      nutritionistData?.slots && nutritionistData.slots.length > 0
        ? nutritionistData.slots
        : DEFAULT_NUTRITIONIST_SLOTS;
    const unlockedNutriIds = new Set(
      (nutritionistData?.unlockHistory || []).map((r) => r.slotId)
    );
    const appliedNutriSet = new Set(
      nutritionistData?.appliedBySeason?.[currentSeason.id] || []
    );

    if (unlockedNutriIds.size > 0 && players.length > 0) {
      const pendingNutriPlayers = players.filter((p) => {
        if (appliedNutriSet.has(p.id)) return false;
        const resolved = resolvePlayerAge(p, ageReferenceDate);
        if (resolved.age === null) return false;
        if (!p.joinedSeason || !p.joinedSeason.trim()) return false;
        if (!isAtClubOneSeason(p.joinedSeason, currentSeason, seasons)) return false;
        return (
          findHighestApplicableNutritionistSlot(
            resolved.age,
            nutriSlots,
            unlockedNutriIds
          ) !== null
        );
      });

      if (pendingNutriPlayers.length > 0) {
        const previewNames = pendingNutriPlayers
          .slice(0, 2)
          .map((p) => p.name)
          .join(', ');
        const extra =
          pendingNutriPlayers.length > 2
            ? ` +${pendingNutriPlayers.length - 2} lainnya`
            : '';
        items.push({
          id: 'nutri_apply_today',
          title: 'Terapkan bonus Nutritionist ke skuad',
          subtitle: `${pendingNutriPlayers.length} pemain siap diterapkan musim ${currentSeason.seasonYear} (${previewNames}${extra})`,
          badgeText: `${pendingNutriPlayers.length} pemain`,
          badgeTone: 'facilities',
          targetTab: 'NUTRITIONIST',
          buttonLabel: 'Terapkan',
          Icon: HeartPulse,
          iconCategory: 'facilities',
          priority: 1,
        });
      }
    }

    // 2. Training Center (Camp & Gym) pending points or completed Position/Other training
    const attributeCap = trainingData?.settings?.attributeCap ?? null;
    const branches: Array<{ branch: TrainingCenterBranch; label: string }> = [
      { branch: 'CAMP', label: 'Training Camp' },
      { branch: 'GYM', label: 'Gym' },
    ];
    branches.forEach(({ branch, label }) => {
      const assignments =
        branch === 'CAMP'
          ? trainingData?.assignments || []
          : trainingData?.gym?.assignments || [];

      assignments.forEach((asg) => {
        const progress = computeSlotProgress(
          asg,
          effectiveGameDate,
          attributeCap
        );
        if (!progress.needsAction) return;

        if (progress.trainingType === 'ATTRIBUTE') {
          items.push({
            id: `tc_${branch}_${asg.id}`,
            title: `Masukkan +${progress.pendingToApply} ${asg.attributeName} (${label}) ke ${asg.playerName}`,
            subtitle: `Slot #${asg.slotIndex} · Estimasi ${progress.estimatedCurrentValue} (${progress.monthsElapsed} bln berjalan)`,
            badgeText: `+${progress.pendingToApply} siap`,
            badgeTone: 'facilities',
            targetTab: 'TRAINING_CENTER',
            buttonLabel: 'Terapkan',
            Icon: Dumbbell,
            iconCategory: 'facilities',
            priority: 2,
          });
        } else if (progress.trainingType === 'POSITION') {
          items.push({
            id: `tc_${branch}_${asg.id}`,
            title: `Terapkan posisi baru ${asg.attributeName} untuk ${asg.playerName}`,
            subtitle: `${label} Slot #${asg.slotIndex} selesai (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`,
            badgeText: 'Selesai',
            badgeTone: 'facilities',
            targetTab: 'TRAINING_CENTER',
            buttonLabel: 'Terapkan',
            Icon: Dumbbell,
            iconCategory: 'facilities',
            priority: 2,
          });
        } else {
          items.push({
            id: `tc_${branch}_${asg.id}`,
            title: `Terapkan latihan ${asg.attributeName} untuk ${asg.playerName}`,
            subtitle: `${label} Slot #${asg.slotIndex} selesai (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`,
            badgeText: 'Selesai',
            badgeTone: 'facilities',
            targetTab: 'TRAINING_CENTER',
            buttonLabel: 'Terapkan',
            Icon: Dumbbell,
            iconCategory: 'facilities',
            priority: 2,
          });
        }
      });
    });

    // 3. Medical Center unapplied injury duration reductions
    (medicalData?.injuryRecords || []).forEach((rec) => {
      if (rec.isAppliedInGame) return;
      items.push({
        id: `med_${rec.id}`,
        title:
          rec.daysSaved > 0
            ? `Terapkan pengurangan durasi cedera (-${rec.daysSaved} hari) untuk ${rec.playerName}`
            : `Tandai cedera ${rec.playerName} (${rec.injuryName}) di game`,
        subtitle: `${rec.injuryName} · Estimasi sembuh ${formatShortIdDate(
          rec.newReturnDate || rec.originalReturnDate
        )}`,
        badgeText: rec.daysSaved > 0 ? `-${rec.daysSaved} hari` : 'Belum diterapkan',
        badgeTone: 'warning',
        targetTab: 'MEDICAL_CENTER',
        buttonLabel: 'Buka Medical',
        Icon: Stethoscope,
        iconCategory: 'facilities',
        priority: 3,
      });
    });

    // 4. Owner Objectives overdue / due soon / progress met
    activeOwnerObjectives.forEach((obj) => {
      const overdue = isObjectiveOverdue(
        obj,
        effectiveGameDate,
        currentSeason,
        seasons
      );
      const deadlineSort = getObjectiveDeadlineSortKey(obj);
      const isDueTodayOrSoon =
        obj.deadlineType === 'SPECIFIC_DATE' &&
        isValidIsoDate(obj.deadlineDate) &&
        obj.deadlineDate.trim() >= effectiveGameDate &&
        obj.deadlineDate.trim() <= addDaysToIsoDate(effectiveGameDate, 3);
      const targetReached =
        obj.hasProgress &&
        obj.progressTarget !== null &&
        obj.progressTarget > 0 &&
        obj.progressCurrent >= obj.progressTarget;

      if (overdue || isDueTodayOrSoon || targetReached || deadlineSort === effectiveGameDate) {
        items.push({
          id: `owner_obj_${obj.id}`,
          title: `Selesaikan objektif owner: ${obj.title}`,
          subtitle: `Batas: ${formatObjectiveDeadline(obj)}`,
          badgeText: overdue
            ? 'Lewat batas'
            : targetReached
            ? 'Target tercapai'
            : obj.deadlineDate === effectiveGameDate
            ? 'Jatuh tempo hari ini'
            : 'Segera berakhir',
          badgeTone: overdue ? 'danger' : targetReached ? 'accent' : 'warning',
          targetTab: 'OWNER_OBJECTIVES',
          buttonLabel: 'Buka Objektif',
          Icon: Target,
          iconCategory: 'objectives',
          priority: overdue ? 0 : 4,
        });
      }
    });

    // 5. Assistant Objectives overdue / all tiers completed
    const assistantCatalog = assistantData?.settings?.metricCatalog || [];
    const assistantMatches = assistantData?.matches || [];
    activeAssistantObjectives.forEach((obj) => {
      const overdue = isAssistantObjectiveOverdue(
        obj,
        effectiveGameDate,
        currentSeason,
        seasons
      );
      const prog = calculateAssistantObjectiveProgress(
        obj,
        assistantMatches,
        assistantCatalog
      );
      const deadlineIso = getObjectiveDeadlineEndIso(obj);
      const dueSoon =
        deadlineIso !== null &&
        deadlineIso >= effectiveGameDate &&
        deadlineIso <= addDaysToIsoDate(effectiveGameDate, 3);

      if (overdue || prog.allTiersCompleted || dueSoon) {
        items.push({
          id: `asst_obj_${obj.id}`,
          title: `Selesaikan objektif asisten: ${obj.title}`,
          subtitle: `Batas: ${formatAssistantObjectiveDeadline(obj)} · Progres ${prog.totalProgress}/${prog.highestTarget}`,
          badgeText: overdue
            ? 'Lewat batas'
            : prog.allTiersCompleted
            ? 'Target penuh'
            : 'Segera berakhir',
          badgeTone: overdue ? 'danger' : prog.allTiersCompleted ? 'accent' : 'warning',
          targetTab: 'ASSISTANT_OBJECTIVES',
          buttonLabel: 'Buka Objektif',
          Icon: Target,
          iconCategory: 'objectives',
          priority: overdue ? 0 : 5,
        });
      }
    });

    // 6. Pending Unexpected Event tasks due today or overdue (or general pending)
    pendingTasks.forEach((task) => {
      const deadlineIso = (task.deadlineDate || '').trim();
      const isDueOrPast =
        isValidIsoDate(deadlineIso) &&
        isValidIsoDate(effectiveGameDate) &&
        deadlineIso <= effectiveGameDate;
      if (isDueOrPast || !isValidIsoDate(deadlineIso)) {
        const taskLabel =
          task.actionName || task.eventTitle || 'Tugas kejadian tak terduga';
        const contextLabel = task.targetPlayerName
          ? `${task.targetPlayerName} · ${task.eventTitle || 'Tugas kejadian tertunda'}`
          : task.instructionText || task.eventTitle || 'Tugas kejadian tertunda';
        items.push({
          id: `task_${task.id}`,
          title: taskLabel,
          subtitle: contextLabel,
          badgeText:
            deadlineIso && deadlineIso === effectiveGameDate
              ? 'Hari ini'
              : isDueOrPast
              ? 'Jatuh tempo'
              : 'Tertunda',
          badgeTone: 'events',
          targetTab: 'UNEXPECTED_EVENTS',
          buttonLabel: 'Selesaikan',
          Icon: ClipboardCheck,
          iconCategory: 'events',
          priority: 6,
        });
      }
    });

    return items.sort((a, b) => a.priority - b.priority);
  }, [
    currentSeason,
    seasons,
    players,
    nutritionistData,
    trainingData,
    effectiveGameDate,
    medicalData?.injuryRecords,
    activeOwnerObjectives,
    activeAssistantObjectives,
    assistantData?.settings?.metricCatalog,
    assistantData?.matches,
    pendingTasks,
  ]);

  // "Linimasa singkat (7 hari ke depan)"
  const timelineEvents = useMemo<TimelineEventItem[]>(() => {
    if (!isValidIsoDate(effectiveGameDate) || !isValidIsoDate(windowEndIso)) {
      return [];
    }
    const items: TimelineEventItem[] = [];

    // 1. Owner objective deadlines
    activeOwnerObjectives.forEach((obj) => {
      let deadlineIso = '';
      if (obj.deadlineType === 'SPECIFIC_DATE' && isValidIsoDate(obj.deadlineDate)) {
        deadlineIso = obj.deadlineDate.trim();
      } else if (
        obj.deadlineType === 'END_OF_SEASON' ||
        obj.deadlineType === 'SEASON_RANGE'
      ) {
        const candidate = getObjectiveDeadlineSortKey(obj);
        if (isValidIsoDate(candidate) && candidate !== '9999-12-30') {
          deadlineIso = candidate;
        }
      }
      if (
        deadlineIso &&
        deadlineIso >= effectiveGameDate &&
        deadlineIso <= windowEndIso
      ) {
        items.push({
          id: `tl_owner_${obj.id}`,
          date: deadlineIso,
          title: `Batas objektif owner: ${obj.title}`,
          subtitle: formatObjectiveDeadline(obj),
          categoryLabel: 'Objektif Owner',
          targetTab: 'OWNER_OBJECTIVES',
          Icon: Target,
          iconCategory: 'objectives',
        });
      }
    });

    // 2. Assistant objective deadlines
    activeAssistantObjectives.forEach((obj) => {
      const deadlineIso = getObjectiveDeadlineEndIso(obj);
      if (
        deadlineIso &&
        deadlineIso >= effectiveGameDate &&
        deadlineIso <= windowEndIso
      ) {
        items.push({
          id: `tl_asst_${obj.id}`,
          date: deadlineIso,
          title: `Batas objektif asisten: ${obj.title}`,
          subtitle: obj.sponsorName
            ? `Sponsor: ${obj.sponsorName}`
            : formatAssistantObjectiveDeadline(obj),
          categoryLabel: 'Objektif Asisten',
          targetTab: 'ASSISTANT_OBJECTIVES',
          Icon: Target,
          iconCategory: 'objectives',
        });
      }
    });

    // 3. Player homegrown status promotions
    upcomingHomegrownPlayers.forEach((player) => {
      const targetLabel = player.targetStatusOnPromotion || 'HGN';
      const targetTab: MainTabId =
        player.category === 'U21'
          ? 'U21'
          : player.category === 'ACADEMY'
          ? 'ACADEMY'
          : 'SQUAD';
      items.push({
        id: `tl_hg_${player.id}`,
        date: player.statusPromotionDate.trim(),
        title: `Naik status ${targetLabel}: ${player.name}`,
        subtitle: `Posisi ${player.position} · Status saat ini ${player.status}`,
        categoryLabel: 'Homegrown',
        targetTab,
        Icon: Sparkles,
        iconCategory: 'squad',
      });
    });

    // 4. Affiliate club contract ends
    (affiliateData?.affiliates || []).forEach((club) => {
      const endIso = getAffiliateEffectiveEndDate(club);
      if (
        endIso &&
        isValidIsoDate(endIso) &&
        endIso >= effectiveGameDate &&
        endIso <= windowEndIso
      ) {
        items.push({
          id: `tl_aff_${club.id}`,
          date: endIso,
          title: `Kontrak klub afiliasi berakhir: ${club.clubName}`,
          subtitle: `Level ${club.level} · ${club.partnershipTypeName}`,
          categoryLabel: 'Klub Afiliasi',
          targetTab: 'AFFILIATE',
          Icon: Building2,
          iconCategory: 'club',
        });
      }
    });

    // 5. Medical Center injury return dates
    (medicalData?.injuryRecords || []).forEach((rec) => {
      const returnIso = isValidIsoDate(rec.newReturnDate)
        ? rec.newReturnDate.trim()
        : isValidIsoDate(rec.originalReturnDate)
        ? rec.originalReturnDate.trim()
        : '';
      if (
        returnIso &&
        returnIso >= effectiveGameDate &&
        returnIso <= windowEndIso
      ) {
        items.push({
          id: `tl_inj_${rec.id}`,
          date: returnIso,
          title: `Perkiraan kembali dari cedera: ${rec.playerName}`,
          subtitle: `${rec.injuryName} (${rec.playerPosition})`,
          categoryLabel: 'Medical Center',
          targetTab: 'MEDICAL_CENTER',
          Icon: Stethoscope,
          iconCategory: 'facilities',
        });
      }
    });

    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [
    effectiveGameDate,
    windowEndIso,
    activeOwnerObjectives,
    activeAssistantObjectives,
    upcomingHomegrownPlayers,
    affiliateData?.affiliates,
    medicalData?.injuryRecords,
  ]);

  if (loading && !financeData && !ownerData && !medicalData && !trainingData) {
    return <WorkspaceSkeleton label="Memuat ringkasan harian Beranda" />;
  }

  const heroIdentitySubtitle = [
    currentSave.identity?.nickname,
    currentSave.identity?.stadium,
    currentSave.identity?.founded ? `Est. ${currentSave.identity.founded}` : '',
    currentSave.identity?.motto,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-8 lg:px-[60px] space-y-10">
      {/* 1. Header Polos */}
      <section aria-label="Header Beranda" className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-center gap-3">
            {currentSave.identity?.logoDataUrl && (
              <img
                src={currentSave.identity.logoDataUrl}
                alt={currentSave.club}
                className="w-10 h-10 rounded-lg object-contain shrink-0"
              />
            )}
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--app-text-muted)]">
              {t('home.eyebrow', {
                club: currentSave.club.toUpperCase(),
                season: currentSeason.seasonYear,
              })}
            </p>
          </div>
          <h1
            key={effectiveGameDate}
            className="beranda-date-swap text-3xl sm:text-5xl font-light tracking-tight text-[var(--app-text)] leading-none"
          >
            {formatGameDateLabel(effectiveGameDate)}
          </h1>
          <div
            className="w-[120px] h-[3px] rounded-full bg-[var(--club-primary)]"
            aria-hidden="true"
          />
          <p className="text-xs sm:text-sm text-[var(--app-text-muted)] max-w-2xl">
            {[
              currentSave.identity?.stadium,
              currentSave.identity?.founded ? `sejak ${currentSave.identity.founded}` : '',
            ]
              .filter(Boolean)
              .join(' · ') || `${currentSave.league} · Musim ${currentSeason.seasonYear}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={gameDateBusy}
            onClick={() => handleApplyNewDate(addDaysToIsoDate(effectiveGameDate, 1))}
            className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {t('home.plus1Day')}
          </button>
          <button
            type="button"
            disabled={gameDateBusy}
            onClick={() => handleApplyNewDate(addDaysToIsoDate(effectiveGameDate, 7))}
            className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {t('home.plus7Days')}
          </button>
          <button
            type="button"
            disabled={gameDateBusy}
            onClick={() =>
              handleApplyNewDate(addMonthsClampedToIsoDate(effectiveGameDate, 1))
            }
            className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {t('home.plus1Month')}
          </button>
        </div>
      </section>

      {/* 2. Baris Filter Kapsul */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter ringkasan">
        {(
          [
            { id: 'ALL', label: t('home.filterAll') },
            { id: 'INJURY', label: t('home.filterInjury') },
            { id: 'HOMEGROWN', label: t('home.filterHomegrown') },
            { id: 'OBJECTIVE', label: t('home.filterObjective') },
          ] as const
        ).map((f) => {
          const active = kpiFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setKpiFilter(f.id)}
              className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] border-[var(--club-primary-border)]'
                  : 'bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-surface-hover)]'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Original Firestore Errors */}
      {gameDateError && (
        <AppAlert
          tone="danger"
          icon={<AlertTriangle className="w-5 h-5" />}
          title="Gagal memperbarui tanggal game"
        >
          {gameDateError}
        </AppAlert>
      )}

      {loadError && (
        <AppAlert
          tone="danger"
          icon={<AlertTriangle className="w-5 h-5" />}
          title="Sebagian data ringkasan gagal dimuat"
          action={
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Muat Ulang</span>
            </Button>
          }
        >
          {loadError}
        </AppAlert>
      )}

      {/* 6. Kondisi Kosong (Save Baru Tanpa Data): Checklist Onboarding 3 Langkah */}
      {isCompletelyEmpty ? (
        <Card
          as="section"
          aria-label="Panduan memulai karier"
          padding="lg"
          className="space-y-[var(--space-16)]"
        >
          <SectionHeader
            title="Mulai Karier Anda"
            subtitle="Lengkapi 3 langkah awal berikut untuk mengaktifkan ringkasan harian."
            action={
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onNavigateTab('SQUAD')}
              >
                <span>Buka Halaman Skuad</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--space-12)]">
            {[
              {
                step: 1,
                label: 'Tambah pemain',
                done: players.length > 0,
                onClick: onAddPlayer,
              },
              {
                step: 2,
                label: 'Atur registrasi liga',
                done: players.some((p) => p.isRegistered),
                onClick: () => onNavigateTab('REGISTRATION'),
              },
              {
                step: 3,
                label: 'Catat objektif',
                done: totalActiveObjectives > 0,
                onClick: () => onNavigateTab('OWNER_OBJECTIVES'),
              },
            ].map((item) => (
              <Card
                key={item.step}
                onClick={item.onClick}
                padding="sm"
                className="flex items-center gap-[var(--space-12)]"
              >
                <span
                  style={
                    item.done
                      ? {
                          backgroundColor: 'var(--cat-success-soft)',
                          color: 'var(--cat-success-text)',
                          borderColor: 'var(--cat-success-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-level-3)',
                          color: 'var(--app-text-secondary)',
                          borderColor: 'var(--app-border)',
                        }
                  }
                  className="w-7 h-7 rounded-[var(--pill)] border flex items-center justify-center text-[length:var(--fs-xs)] font-bold shrink-0"
                >
                  {item.done ? '✓' : item.step}
                </span>
                <span className="text-[length:var(--fs-sm)] font-semibold text-[var(--app-text)] flex-1">
                  {item.label}
                </span>
                <ArrowRight
                  className="w-4 h-4 text-[var(--app-text-muted)] shrink-0"
                  aria-hidden="true"
                />
              </Card>
            ))}
          </div>
        </Card>
      ) : (
        <>
          {/* 3. Baris KPI */}
          <section aria-label="Ringkasan skuad dan liga">
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-3.5 ${
                medicalEnabled
                  ? 'lg:grid-cols-[1fr_260px_260px_260px]'
                  : 'lg:grid-cols-[1fr_260px_260px]'
              }`}
            >
              <StaggerItem index={0}>
                {(() => {
                  const regCount = players.filter((p) => p.isRegistered).length;
                  const maxSq = currentSeason?.rules?.maxSquad ?? 25;
                  const pct = maxSq > 0 ? Math.min(100, Math.round((regCount / maxSq) * 100)) : 0;
                  return (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('REGISTRATION')}
                      className="w-full h-full rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-5 text-left flex flex-col justify-between gap-3 hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                          {t('home.leagueRegistration')}
                        </p>
                        <div className="text-3xl font-bold tabular-nums text-[var(--app-text)] leading-none">
                          <AnimatedNumber value={regCount} />
                          <span className="text-lg font-semibold text-[var(--app-text-muted)]">
                            /{maxSq}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--app-text-muted)]">
                          {t('home.quotaUsed', { pct })}
                        </p>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--app-surface-2)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--club-primary)] transition-[width] duration-700 ease-out motion-reduce:transition-none"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })()}
              </StaggerItem>

              <StaggerItem index={1}>
                <button
                  type="button"
                  onClick={() => onNavigateTab('SQUAD')}
                  className="w-full h-full rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-5 text-left flex flex-col justify-between gap-2 hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('home.squadPlayers')}
                  </p>
                  <div className="text-3xl font-bold tabular-nums text-[var(--app-text)] leading-none">
                    <AnimatedNumber value={players.length} />
                  </div>
                  <p className="text-xs text-[var(--app-text-muted)]">{t('home.firstTeam')}</p>
                </button>
              </StaggerItem>

              <StaggerItem index={2}>
                <button
                  type="button"
                  onClick={() => onNavigateTab('REGISTRATION')}
                  className="w-full h-full rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-5 text-left flex flex-col justify-between gap-2 hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('home.homegrown')}
                  </p>
                  <div className="text-3xl font-bold tabular-nums text-[var(--app-text)] leading-none">
                    <AnimatedNumber value={players.filter((p) => p.isAcademyGraduate).length} />
                  </div>
                  <p className="text-xs text-[var(--app-text-muted)] truncate">
                    {upcomingHomegrownPlayers.length > 0
                      ? t('home.promotionCount', { n: upcomingHomegrownPlayers.length })
                      : t('home.promotionNone')}
                  </p>
                </button>
              </StaggerItem>

              {medicalEnabled && (
                <StaggerItem index={3}>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('MEDICAL_CENTER')}
                    className="w-full h-full rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-5 text-left flex flex-col justify-between gap-2 hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                      {t('home.activeInjuries')}
                    </p>
                    <div className="text-3xl font-bold tabular-nums text-[var(--app-text)] leading-none">
                      <AnimatedNumber value={ongoingInjuries.length} />
                    </div>
                    <p className="text-xs text-[var(--app-text-muted)] truncate">
                      {ongoingInjuries.length > 0
                        ? t('home.playersRecovering', { n: ongoingInjuries.length })
                        : t('home.allFit')}
                    </p>
                  </button>
                </StaggerItem>
              )}
            </div>
          </section>

          {/* 2. Kotak Metrik Kunci */}
          <section aria-label="Metrik kunci karier" className="space-y-4">
            <h2 className="text-[18px] font-semibold text-[var(--app-text)]">
              {t('home.summary')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--space-12)] sm:gap-[var(--space-16)]">
              {/* 1. Transfer budget saat ini */}
              <StaggerItem index={0}>
                <KpiCard
                  label="Transfer budget saat ini"
                  icon={<Wallet className="w-5 h-5" />}
                  value={
                    hasInitialFinance ? (
                      <AnimatedNumber
                        value={currentTransferBudget}
                        format={(n) => formatClubFinanceCurrency(n, currency)}
                      />
                    ) : (
                      <span className="inline-flex items-center gap-[var(--space-8)] text-[length:var(--fs-sm)] font-medium text-[var(--app-text-secondary)]">
                        <span>Belum diatur</span>
                        <Badge tone="accent">Atur</Badge>
                      </span>
                    )
                  }
                  footer={
                    hasInitialFinance
                      ? `${financeData?.entries?.length || 0} catatan transaksi`
                      : 'Atur saldo awal di Profil Klub'
                  }
                  showChevron
                  onClick={() =>
                    onNavigateTab('HISTORY', { clubProfileSubTab: 'FINANCE' })
                  }
                />
              </StaggerItem>

              {/* 2. Meter kepercayaan owner */}
              <StaggerItem index={1}>
                <KpiCard
                  label="Meter kepercayaan owner"
                  numericValue={trustValue}
                  suffix={`/ ${trustMax}`}
                  icon={<ShieldCheck className="w-5 h-5" />}
                  progress={{
                    value: trustValue - trustMin,
                    max: Math.max(1, trustMax - trustMin),
                    tone:
                      trustZone.zone === 'HIGH'
                        ? 'success'
                        : trustZone.zone === 'LOW'
                        ? 'danger'
                        : 'warning',
                  }}
                  footer={trustZone.label}
                  showChevron
                  onClick={() => onNavigateTab('OWNER_OBJECTIVES')}
                />
              </StaggerItem>

              {/* 3. Objektif aktif */}
              <StaggerItem index={2}>
                <KpiCard
                  label="Objektif aktif"
                  numericValue={totalActiveObjectives}
                  icon={<Target className="w-5 h-5" />}
                  footer={`${activeOwnerObjectives.length} Owner · ${activeAssistantObjectives.length} Asisten Manager`}
                  showChevron
                  onClick={() => onNavigateTab('OWNER_OBJECTIVES')}
                />
              </StaggerItem>

              {/* 4. Tugas kejadian tertunda */}
              <StaggerItem index={3}>
                <KpiCard
                  label="Tugas kejadian tertunda"
                  numericValue={pendingTasks.length}
                  icon={<ClipboardCheck className="w-5 h-5" />}
                  footer={
                    unreadInboxCount > 0
                      ? `${unreadInboxCount} pesan Kotak Masuk belum dibaca`
                      : 'Kotak Masuk & Kejadian'
                  }
                  showChevron
                  onClick={() => onNavigateTab('UNEXPECTED_EVENTS')}
                />
              </StaggerItem>
            </div>
          </section>

          {/* 3. Kartu Perlu Perhatian (Maks 5 Item) */}
          {(() => {
            const attentionItems: Array<{
              id: string;
              label: string;
              icon: React.ReactNode;
              iconCategory: CategoryTone;
              onClick: () => void;
            }> = [];

            for (const inj of ongoingInjuries.slice(0, 2)) {
              attentionItems.push({
                id: `inj-${inj.id}`,
                label: `Cedera aktif: ${inj.playerName || 'Pemain'}`,
                icon: <Stethoscope className="w-4 h-4 shrink-0" />,
                iconCategory: 'facilities',
                onClick: () => onNavigateTab('MEDICAL_CENTER'),
              });
            }

            for (const act of todayActions.slice(0, 3)) {
              attentionItems.push({
                id: `act-${act.id}`,
                label: act.title,
                icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
                iconCategory: 'objectives',
                onClick: () => onNavigateTab(act.targetTab),
              });
            }

            const visibleItems = attentionItems.slice(0, 5);

            if (visibleItems.length === 0) {
              return (
                <section aria-label="Perlu perhatian" className="space-y-3">
                  <h2 className="text-[18px] font-semibold text-[var(--app-text)]">
                    {t('home.needsAttention')}
                  </h2>
                  <p className="text-sm text-[var(--app-text-muted)] py-3 border-y border-[var(--app-border)]">
                    {t('home.noAttentionNeeded')}
                  </p>
                </section>
              );
            }

            return (
              <section aria-label="Perlu perhatian" className="space-y-3">
                <h2 className="text-[18px] font-semibold text-[var(--app-text)]">
                  {t('home.needsAttention')}
                </h2>
                <ul className="divide-y divide-[var(--app-border)] border-y border-[var(--app-border)]">
                  {visibleItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={item.onClick}
                        className="w-full py-3.5 px-1 flex items-center justify-between gap-4 text-left hover:bg-[var(--app-surface-2)]/50 transition-colors cursor-pointer"
                      >
                        <span className="text-sm text-[var(--app-text)] truncate">
                          {item.label}
                        </span>
                        <span className="flex items-center gap-4 shrink-0">
                          <span className="text-xs text-[var(--app-text-muted)]">
                            {t('common.today')}
                          </span>
                          <span className="text-xs font-semibold text-[var(--club-accent-text)]">
                            {item.iconCategory === 'danger' ? t('common.review') : t('common.open')}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })()}

          {/* 4. Perlu Diterapkan Hari Ini + Linimasa 7 Hari */}
          {todayActions.length === 0 && timelineEvents.length === 0 ? null : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-[var(--space-16)] sm:gap-[var(--space-24)]">
              {/* Perlu diterapkan hari ini */}
              <Card
                as="section"
                aria-labelledby="heading-perlu-diterapkan"
                padding="md"
                className="flex flex-col gap-[var(--space-16)]"
              >
                <SectionHeader
                  id="heading-perlu-diterapkan"
                  title="Perlu diterapkan hari ini"
                  subtitle="Daftar tugas & pembaruan yang siap diterapkan di game"
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  category="squad"
                  badge={
                    <Badge tone={todayActions.length > 0 ? 'accent' : 'success'}>
                      {todayActions.length > 0
                        ? `${todayActions.length} tugas`
                        : 'Beres'}
                    </Badge>
                  }
                />

                {todayActions.length === 0 ? (
                  <EmptyState
                    variant="inline"
                    tone="success"
                    icon={<CheckCircle2 className="w-6 h-6" />}
                    title="Semua penerapan hari ini sudah selesai"
                    description="Belum ada bonus Nutritionist, atribut Training Center, cedera, atau tenggat mendesak yang perlu diterapkan."
                  />
                ) : (
                  <div className="space-y-[var(--space-12)]">
                    {todayActions.map((item) => {
                      const Icon = item.Icon;
                      return (
                        <ListRow
                          key={item.id}
                          icon={<Icon className="w-4 h-4" />}
                          iconCategory={item.iconCategory}
                          title={item.title}
                          badge={<Badge tone={item.badgeTone}>{item.badgeText}</Badge>}
                          subtitle={item.subtitle}
                          action={
                            <Button
                              type="button"
                              variant="neutral"
                              size="sm"
                              onClick={() => onNavigateTab(item.targetTab)}
                              className="w-full sm:w-auto"
                            >
                              <span>{item.buttonLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Linimasa singkat (7 hari ke depan) */}
              <Card
                as="section"
                aria-labelledby="heading-linimasa"
                padding="md"
                className="flex flex-col gap-[var(--space-16)]"
              >
                <SectionHeader
                  id="heading-linimasa"
                  title="Linimasa singkat (7 hari ke depan)"
                  subtitle={`${formatGameDateLabel(
                    effectiveGameDate
                  )} – ${formatGameDateLabel(windowEndIso)}`}
                  icon={<Clock className="w-4 h-4" />}
                  category="info"
                  badge={<Badge tone="info">{timelineEvents.length} agenda</Badge>}
                />

                {timelineEvents.length === 0 ? (
                  <EmptyState
                    variant="inline"
                    tone="neutral"
                    icon={<Calendar className="w-6 h-6" />}
                    title="Tidak ada agenda dalam 7 hari ke depan"
                    description="Batas objektif, kenaikan status homegrown, akhir kontrak afiliasi, dan jadwal pulih cedera akan muncul di sini."
                  />
                ) : (
                  <div className="space-y-[var(--space-12)]">
                    {timelineEvents.map((ev) => {
                      const Icon = ev.Icon;
                      const isToday = ev.date === effectiveGameDate;
                      return (
                        <ListRow
                          key={ev.id}
                          icon={<Icon className="w-4 h-4" />}
                          iconCategory={ev.iconCategory}
                          badge={
                            <Badge tone={isToday ? 'accent' : 'neutral'}>
                              {formatRelativeDayLabel(ev.date, effectiveGameDate)}
                            </Badge>
                          }
                          meta={ev.categoryLabel}
                          title={ev.title}
                          subtitle={ev.subtitle}
                          action={
                            <Button
                              type="button"
                              variant="neutral"
                              size="sm"
                              onClick={() => onNavigateTab(ev.targetTab)}
                              className="w-full sm:w-auto"
                            >
                              <span>Lihat detail</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      )}

      {/* 5. Tombol Aksi Cepat di Bawah */}
      <Card
        as="section"
        aria-labelledby="heading-aksi-cepat"
        padding="md"
        className="space-y-[var(--space-12)]"
      >
        <SectionHeader id="heading-aksi-cepat" title="Aksi Cepat" compact />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-[var(--space-12)]">
          {!isCompletelyEmpty && (
            <Button
              type="button"
              variant="neutral"
              onClick={onAddPlayer}
              className="w-full justify-center"
            >
              <UserPlus
                className="w-4 h-4 shrink-0"
                style={{ color: CATEGORY_TONE_VARS.squad.text }}
              />
              <span>Tambah Pemain</span>
            </Button>
          )}

          {medicalEnabled && (
            <Button
              type="button"
              variant="neutral"
              onClick={() => onNavigateTab('MEDICAL_CENTER')}
              className="w-full justify-center"
            >
              <Stethoscope
                className="w-4 h-4 shrink-0"
                style={{ color: CATEGORY_TONE_VARS.facilities.text }}
              />
              <span>Catat Cedera</span>
            </Button>
          )}

          {worldTourEnabled && (
            <Button
              type="button"
              variant="neutral"
              onClick={() => onNavigateTab('WORLD_TOUR')}
              className="w-full justify-center"
            >
              <Globe
                className="w-4 h-4 shrink-0"
                style={{ color: CATEGORY_TONE_VARS['world-tour'].text }}
              />
              <span>Catat Pertandingan World Tour</span>
            </Button>
          )}

          <Button
            type="button"
            variant="neutral"
            onClick={() => onNavigateTab('INBOX')}
            className="w-full justify-center"
          >
            <Inbox
              className="w-4 h-4 shrink-0"
              style={{ color: CATEGORY_TONE_VARS.events.text }}
            />
            <span>
              Buka Kotak Masuk
              {unreadInboxCount > 0 ? ` (${unreadInboxCount})` : ''}
            </span>
          </Button>
        </div>
      </Card>

      {/* 6. Ringkasan Fitur Nonaktif */}
      {(() => {
        const disabledCount = [
          affiliateEnabled,
          nutritionistEnabled,
          trainingEnabled,
          medicalEnabled,
          worldTourEnabled,
          ownerObjEnabled,
          managerObjEnabled,
          timelineEnabled,
        ].filter((v) => !v).length;
        if (disabledCount === 0 || !onOpenSettings) return null;
        return (
          <Card
            padding="sm"
            className="flex items-center justify-between gap-[var(--space-12)] text-[length:var(--fs-sm)]"
          >
            <span className="text-[var(--app-text-secondary)]">
              {disabledCount} fitur dinonaktifkan.
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onOpenSettings}
              className="font-semibold text-[var(--club-accent-text)] shrink-0"
            >
              Atur
            </Button>
          </Card>
        );
      })()}
    </div>
  );
};
