import React, { useEffect, useMemo, useState } from 'react';
import {
  AffiliateClubEntry,
  AffiliateClubsData,
  AssistantObjectivesData,
  CareerSave,
  DEFAULT_NUTRITIONIST_SLOTS,
  MedicalCenterData,
  NutritionistData,
  NutritionistSlot,
  OwnerObjectivesData,
  Player,
  Season,
  TrainingCenterBranch,
  TrainingCenterData,
  WorldTourData,
} from '../types';
import { MainTabId } from '../types/navigation';
import { useT } from '../context/LanguageContext';
import {
  getAffiliateClubs,
  getAssistantObjectives,
  getMedicalCenter,
  getNutritionist,
  getOwnerObjectives,
  getTrainingCenter,
  getWorldTour,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  advanceDateByOneYear,
  getDefaultAgeReferenceDate,
  getEffectiveAgeReferenceDate,
  getTodayIsoDate,
  isValidIsoDate,
  parseSeasonStartYear,
  resolvePlayerAge,
} from '../utils/age';
import {
  addDaysToIsoDate,
  formatGameDateLabel,
  formatShortIdDate,
} from '../utils/medicalCenter';
import {
  formatObjectiveDeadline,
  getObjectiveDeadlineSortKey,
  isObjectiveOverdue,
} from '../utils/ownerObjectives';
import {
  calculateAssistantObjectiveProgress,
  formatAssistantObjectiveDeadline,
  getObjectiveDeadlineEndIso,
  isAssistantObjectiveOverdue,
} from '../utils/assistantObjectives';
import { computeSlotProgress } from '../utils/trainingCenter';
import {
  AppAlert,
  Badge,
  Button,
  CATEGORY_TONE_VARS,
  Card,
  CategoryTone,
  Chip,
  EmptyState,
  KpiCard,
  Modal,
  PageHero,
  StaggerItem,
  WorkspaceSkeleton,
} from './ui/DesignSystem';
import {
  AlertTriangle,
  Ambulance,
  ArrowRight,
  Award,
  Calendar,
  CalendarDays,
  ChevronRight,
  Handshake,
  Plus,
  RefreshCw,
  Target,
  Trophy,
} from 'lucide-react';

interface LinimasaViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  players: Player[];
  currentGameDate: string;
  dateSyncVersion: number;
  onNavigateTab: (tab: MainTabId) => void;
}

type TimelineCategory =
  | 'OBJECTIVE'
  | 'INJURY'
  | 'AFFILIATE'
  | 'HOMEGROWN'
  | 'TRAINING'
  | 'COMPETITION';

type TimelineFilter = 'ALL' | TimelineCategory;

interface TimelineDetailRow {
  label: string;
  value: string;
}

interface TimelineEventEntry {
  id: string;
  date: string;
  category: TimelineCategory;
  categoryLabel: string;
  title: string;
  description: string;
  targetTab: MainTabId;
  actionLabel: string;
  detailRows: TimelineDetailRow[];
  isPastHint?: boolean;
}

const CATEGORY_VISUALS: Record<
  TimelineCategory,
  {
    tone: CategoryTone;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  OBJECTIVE: {
    tone: 'objectives',
    Icon: Target,
  },
  INJURY: {
    tone: 'danger',
    Icon: Ambulance,
  },
  AFFILIATE: {
    tone: 'club',
    Icon: Handshake,
  },
  HOMEGROWN: {
    tone: 'squad',
    Icon: Award,
  },
  TRAINING: {
    tone: 'facilities',
    Icon: Plus,
  },
  COMPETITION: {
    tone: 'world-tour',
    Icon: Trophy,
  },
};

function getFirstOfMonthAfter(startDateIso: string, monthsToAdd: number): string | null {
  if (!isValidIsoDate(startDateIso) || monthsToAdd < 1) return null;
  const [sy, sm] = startDateIso.trim().split('-').map(Number);
  const zeroMonth = sy * 12 + (sm - 1) + Math.floor(monthsToAdd);
  const ny = Math.floor(zeroMonth / 12);
  const nm = (zeroMonth % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-01`;
}

function getAffiliateEffectiveEndDate(club: AffiliateClubEntry): string | null {
  if (club.ownerApproval === 'REJECTED') {
    return null;
  }
  if (club.status === 'ENDED') {
    return isValidIsoDate(club.endedGameDate || '')
      ? club.endedGameDate.trim()
      : null;
  }
  if (club.periodMode === 'DATES' && isValidIsoDate(club.endDate || '')) {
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

function parseOptionalDateFromDayTitle(title: string): string | null {
  const clean = (title || '').trim();
  if (!clean) return null;
  const isoMatch = /(\d{4}-\d{2}-\d{2})/.exec(clean);
  if (isoMatch && isValidIsoDate(isoMatch[1])) {
    return isoMatch[1];
  }
  const slashMatch = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(clean);
  if (slashMatch) {
    const candidate = `${slashMatch[3]}-${slashMatch[2].padStart(
      2,
      '0'
    )}-${slashMatch[1].padStart(2, '0')}`;
    if (isValidIsoDate(candidate)) return candidate;
  }
  return null;
}

function getNextSeasonLabel(
  seasonYear: string,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  const startYear = parseSeasonStartYear(seasonYear || '');
  if (startYear === null) return t('timeline.nextSeasonFallback');
  const nextStart = startYear + 1;
  const nextEnd = nextStart + 1;
  if ((seasonYear || '').includes('/')) {
    const isShort = /\b\d{2}\/\d{2}\b/.test(seasonYear.trim());
    if (isShort) {
      return `${String(nextStart).slice(-2)}/${String(nextEnd).slice(-2)}`;
    }
    return `${nextStart}/${nextEnd}`;
  }
  return String(nextStart);
}

export const LinimasaView: React.FC<LinimasaViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  players,
  currentGameDate,
  dateSyncVersion,
  onNavigateTab,
}) => {
  const t = useT();
  const getCategoryLabel = (category: Player['category']): string => {
    if (category === 'FIRST_TEAM') return t('squad.categoryFirstTeam');
    if (category === 'U21') return t('squad.categoryU21');
    if (category === 'ACADEMY') return t('squad.categoryAcademy');
    return category;
  };
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [activeFilter, setActiveFilter] = useState<TimelineFilter>('ALL');
  const [selectedEvent, setSelectedEvent] = useState<TimelineEventEntry | null>(
    null
  );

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
  const [worldTourData, setWorldTourData] = useState<WorldTourData | null>(null);

  const effectiveGameDate = useMemo(() => {
    if (isValidIsoDate(currentGameDate)) return currentGameDate.trim();
    const tcDate = (trainingData?.settings?.currentGameDate || '').trim();
    if (isValidIsoDate(tcDate)) return tcDate;
    return getTodayIsoDate();
  }, [currentGameDate, trainingData?.settings?.currentGameDate]);

  useEffect(() => {
    let mounted = true;
    const loadAllTimelineData = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [
          ownerRes,
          assistantRes,
          medicalRes,
          nutritionistRes,
          trainingRes,
          affiliateRes,
          worldTourRes,
        ] = await Promise.all([
          getOwnerObjectives(currentSave.id),
          getAssistantObjectives(currentSave.id),
          getMedicalCenter(currentSave.id),
          getNutritionist(currentSave.id),
          getTrainingCenter(currentSave.id),
          getAffiliateClubs(currentSave.id),
          getWorldTour(currentSave.id),
        ]);

        if (!mounted) return;
        setOwnerData(ownerRes);
        setAssistantData(assistantRes);
        setMedicalData(medicalRes);
        setNutritionistData(nutritionistRes);
        setTrainingData(trainingRes);
        setAffiliateData(affiliateRes);
        setWorldTourData(worldTourRes);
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

    loadAllTimelineData();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSeason.id, dateSyncVersion, reloadNonce]);

  const allEvents = useMemo<TimelineEventEntry[]>(() => {
    const list: TimelineEventEntry[] = [];

    // 1. Objektif Owner & Asisten Manager
    (ownerData?.objectives || []).forEach((obj) => {
      if (obj.status === 'ACTIVE') {
        const deadlineIso = getObjectiveDeadlineSortKey(obj);
        if (!isValidIsoDate(deadlineIso) || deadlineIso === '9999-12-30') {
          return;
        }
        const overdue = isObjectiveOverdue(
          obj,
          effectiveGameDate,
          currentSeason,
          seasons
        );
        list.push({
          id: `obj_owner_${obj.id}`,
          date: deadlineIso,
          category: 'OBJECTIVE',
          categoryLabel: t('timeline.catObjectiveOwner'),
          title: t('timeline.titleOwnerDeadline', { title: obj.title }),
          description: `${formatObjectiveDeadline(obj, t)}${
            obj.hasProgress && obj.progressTarget !== null
              ? ` · ${t('timeline.descProgress', {
                  current: obj.progressCurrent,
                  target: obj.progressTarget,
                  unit: obj.progressUnit || '',
                })}`.trim()
              : ''
          }`,
          targetTab: 'OWNER_OBJECTIVES',
          actionLabel: t('timeline.actionOpenOwner'),
          isPastHint: overdue,
          detailRows: [
            { label: t('timeline.detailType'), value: t('timeline.catObjectiveOwner') },
            {
              label: t('timeline.detailStatus'),
              value: overdue ? t('timeline.statusActiveOverdue') : t('timeline.statusActive'),
            },
            { label: t('timeline.detailDeadline'), value: formatObjectiveDeadline(obj, t) },
            {
              label: t('timeline.detailProgressLabel'),
              value:
                obj.hasProgress && obj.progressTarget !== null
                  ? `${obj.progressCurrent} / ${obj.progressTarget} ${obj.progressUnit || ''}`.trim()
                  : t('timeline.noNumericTarget'),
            },
            ...(obj.description
              ? [{ label: t('timeline.detailNotes'), value: obj.description }]
              : []),
          ],
        });
      } else {
        const closedIso = isValidIsoDate(obj.completedGameDate || '')
          ? obj.completedGameDate.trim()
          : isValidIsoDate(obj.deadlineDate || '')
          ? obj.deadlineDate.trim()
          : '';
        if (!closedIso) return;
        const statusLabel =
          obj.status === 'SUCCEEDED'
            ? t('timeline.statusSucceeded')
            : t('timeline.statusFailed');
        list.push({
          id: `obj_owner_closed_${obj.id}`,
          date: closedIso,
          category: 'OBJECTIVE',
          categoryLabel: t('timeline.catObjectiveOwner'),
          title: t('timeline.titleOwnerClosed', {
            status: statusLabel.toLowerCase(),
            title: obj.title,
          }),
          description: t('timeline.descClosed', {
            date: formatGameDateLabel(closedIso, t),
            status: statusLabel,
          }),
          targetTab: 'OWNER_OBJECTIVES',
          actionLabel: t('timeline.actionOpenOwner'),
          isPastHint: true,
          detailRows: [
            { label: t('timeline.detailType'), value: t('timeline.catObjectiveOwner') },
            { label: t('timeline.detailStatus'), value: statusLabel },
            {
              label: t('timeline.detailClosedDate'),
              value: formatGameDateLabel(closedIso, t),
            },
            ...(obj.description
              ? [{ label: t('timeline.detailNotes'), value: obj.description }]
              : []),
          ],
        });
      }
    });

    const assistantCatalog = assistantData?.settings?.metricCatalog || [];
    const assistantMatches = assistantData?.matches || [];
    (assistantData?.objectives || []).forEach((obj) => {
      if (obj.status === 'ACTIVE') {
        const deadlineIso = getObjectiveDeadlineEndIso(obj);
        if (!deadlineIso || !isValidIsoDate(deadlineIso)) return;
        const prog = calculateAssistantObjectiveProgress(
          obj,
          assistantMatches,
          assistantCatalog
        );
        const overdue = isAssistantObjectiveOverdue(
          obj,
          effectiveGameDate,
          currentSeason,
          seasons
        );
        const targetLabel =
          obj.targetType === 'GROUP'
            ? obj.groupLabel || t('timeline.groupFallback')
            : obj.playerName || t('timeline.playerFallback');
        list.push({
          id: `obj_asst_${obj.id}`,
          date: deadlineIso,
          category: 'OBJECTIVE',
          categoryLabel: t('timeline.catAssistant'),
          title: t('timeline.titleAssistantDeadline', { title: obj.title }),
          description: t('timeline.descAssistant', {
            target: targetLabel,
            current: prog.totalProgress,
            targetValue: prog.highestTarget,
            sponsor: obj.sponsorName
              ? t('timeline.descAssistantSponsor', { name: obj.sponsorName })
              : '',
          }),
          targetTab: 'ASSISTANT_OBJECTIVES',
          actionLabel: t('timeline.actionOpenAssistant'),
          isPastHint: overdue,
          detailRows: [
            { label: t('timeline.detailType'), value: t('timeline.catAssistantManager') },
            { label: t('timeline.detailTarget'), value: targetLabel },
            {
              label: t('timeline.detailProgressLabel'),
              value: `${prog.totalProgress} / ${prog.highestTarget}`,
            },
            {
              label: t('timeline.detailDeadline'),
              value: formatAssistantObjectiveDeadline(obj, t),
            },
            ...(obj.sponsorName
              ? [{ label: t('timeline.detailSponsor'), value: obj.sponsorName }]
              : []),
          ],
        });
      } else {
        const closedIso = isValidIsoDate(obj.completedGameDate || '')
          ? obj.completedGameDate.trim()
          : '';
        if (!closedIso) return;
        const statusLabel =
          obj.status === 'SUCCEEDED'
            ? t('timeline.statusSucceeded')
            : t('timeline.statusFailed');
        list.push({
          id: `obj_asst_closed_${obj.id}`,
          date: closedIso,
          category: 'OBJECTIVE',
          categoryLabel: t('timeline.catAssistant'),
          title: t('timeline.titleAssistantClosed', {
            status: statusLabel.toLowerCase(),
            title: obj.title,
          }),
          description: t('timeline.descClosed', {
            date: formatGameDateLabel(closedIso, t),
            status: statusLabel,
          }),
          targetTab: 'ASSISTANT_OBJECTIVES',
          actionLabel: t('timeline.actionOpenAssistant'),
          isPastHint: true,
          detailRows: [
            { label: t('timeline.detailType'), value: t('timeline.catAssistantManager') },
            { label: t('timeline.detailStatus'), value: statusLabel },
            {
              label: t('timeline.detailClosedDate'),
              value: formatGameDateLabel(closedIso, t),
            },
            ...(obj.sponsorName
              ? [{ label: t('timeline.detailSponsor'), value: obj.sponsorName }]
              : []),
          ],
        });
      }
    });

    // 2. Tanggal naik status homegrown pemain (Skuad, U21, Akademi)
    players.forEach((player) => {
      const promoDate = (player.statusPromotionDate || '').trim();
      if (!isValidIsoDate(promoDate)) return;
      const targetStatus = player.targetStatusOnPromotion || 'HGN';
      const catLabel = getCategoryLabel(player.category);
      const targetTab: MainTabId =
        player.category === 'U21'
          ? 'U21'
          : player.category === 'ACADEMY'
          ? 'ACADEMY'
          : 'SQUAD';

      list.push({
        id: `hg_${player.id}`,
        date: promoDate,
        category: 'HOMEGROWN',
        categoryLabel: t('timeline.catHomegrown'),
        title: t('timeline.titlePromotion', {
          status: targetStatus,
          name: player.name,
        }),
        description: t('timeline.descPromotion', {
          position: player.position,
          category: catLabel,
          status: player.status,
        }),
        targetTab,
        actionLabel: t('timeline.actionOpenCategory', { category: catLabel }),
        detailRows: [
          { label: t('timeline.detailPlayer'), value: `${player.name} (${player.position})` },
          { label: t('timeline.detailCategory'), value: catLabel },
          { label: t('timeline.detailCurrentStatus'), value: player.status },
          { label: t('timeline.detailPromoteTo'), value: targetStatus },
          {
            label: t('timeline.detailPromotionDate'),
            value: formatGameDateLabel(promoDate, t),
          },
          ...(player.joinedSeason
            ? [{ label: t('timeline.detailJoinedSeason'), value: player.joinedSeason }]
            : []),
        ],
      });
    });

    // 3. Akhir kontrak afiliasi (Klub Afiliasi)
    (affiliateData?.affiliates || []).forEach((club) => {
      const endIso = getAffiliateEffectiveEndDate(club);
      if (!endIso || !isValidIsoDate(endIso)) return;
      const ended = club.status === 'ENDED';
      list.push({
        id: `aff_${club.id}`,
        date: endIso,
        category: 'AFFILIATE',
        categoryLabel: t('timeline.catAffiliate'),
        title: ended
          ? t('timeline.titleAffiliateEnded', { club: club.clubName })
          : t('timeline.titleAffiliateEnding', { club: club.clubName }),
        description: t('timeline.descAffiliate', {
          level: club.level,
          type: club.partnershipTypeName,
          relationship: club.relationship,
        }),
        targetTab: 'AFFILIATE',
        actionLabel: t('timeline.actionOpenAffiliate'),
        isPastHint: ended,
        detailRows: [
          { label: t('timeline.detailPartnerClub'), value: club.clubName },
          {
            label: t('timeline.detailPartnershipType'),
            value: t('timeline.partnershipValue', {
              type: club.partnershipTypeName,
              level: club.level,
            }),
          },
          {
            label: t('timeline.detailPeriodMode'),
            value:
              club.periodMode === 'DATES'
                ? `${formatShortIdDate(club.startDate)} – ${formatShortIdDate(
                    club.endDate
                  )}`
                : t('timeline.periodSeasons', {
                    count: club.durationSeasons || 1,
                    start: club.startSeasonYear || '-',
                  }),
          },
          {
            label: t('timeline.detailEstimatedEnd'),
            value: formatGameDateLabel(endIso, t),
          },
          ...(club.notes ? [{ label: t('timeline.detailNotes'), value: club.notes }] : []),
        ],
      });
    });

    // 4. Tanggal kembali dari cedera (Medical Center)
    (medicalData?.injuryRecords || []).forEach((rec) => {
      const returnIso = isValidIsoDate(rec.newReturnDate || '')
        ? rec.newReturnDate.trim()
        : isValidIsoDate(rec.originalReturnDate || '')
        ? rec.originalReturnDate.trim()
        : '';
      if (!returnIso) return;

      list.push({
        id: `inj_${rec.id}`,
        date: returnIso,
        category: 'INJURY',
        categoryLabel: t('timeline.catInjury'),
        title: t('timeline.titleReturnFromInjury', { name: rec.playerName }),
        description: t('timeline.descInjury', {
          injury: rec.injuryName,
          position: rec.playerPosition,
          days: rec.newDurationDays,
          saved:
            rec.daysSaved > 0
              ? t('timeline.descInjurySaved', { days: rec.daysSaved })
              : '',
        }),
        targetTab: 'MEDICAL_CENTER',
        actionLabel: t('timeline.actionOpenMedical'),
        detailRows: [
          {
            label: t('timeline.detailPlayer'),
            value: `${rec.playerName} (${rec.playerPosition})`,
          },
          {
            label: t('timeline.detailInjuryType'),
            value: t('timeline.injuryTypeValue', {
              name: rec.injuryName,
              type: rec.injuryTypeName,
            }),
          },
          {
            label: t('timeline.detailInjuryDate'),
            value: formatGameDateLabel(rec.injuryDate, t),
          },
          {
            label: t('timeline.detailEstimatedReturn'),
            value: formatGameDateLabel(returnIso, t),
          },
          {
            label: t('timeline.detailMedicalEffectiveness'),
            value:
              rec.daysSaved > 0
                ? t('timeline.medicalReduced', {
                    days: rec.newDurationDays,
                    saved: rec.daysSaved,
                  })
                : t('timeline.medicalDays', { days: rec.newDurationDays }),
          },
          {
            label: t('timeline.detailGameStatus'),
            value: rec.isAppliedInGame ? t('timeline.applied') : t('timeline.notApplied'),
          },
        ],
      });
    });

    // 5. Pemain yang berpartisipasi World Tour (jika ada jadwal / laga)
    if (worldTourData) {
      const baseTourDate = getDefaultAgeReferenceDate(currentSeason.seasonYear);
      const matchesByDayId = new Map<string, typeof worldTourData.matches>();
      (worldTourData.matches || []).forEach((m) => {
        const arr = matchesByDayId.get(m.dayId) || [];
        arr.push(m);
        matchesByDayId.set(m.dayId, arr);
      });

      (worldTourData.days || []).forEach((day) => {
        const dayMatches = matchesByDayId.get(day.id) || [];
        const hasSchedule = day.opponents.length > 0 || dayMatches.length > 0;
        if (!hasSchedule) return;

        // If matches exist, prefer the earliest match createdAt YYYY-MM-DD if valid & reasonable,
        // or explicit date in day title, or pre-season day offset from season start.
        const parsedTitleDate = parseOptionalDateFromDayTitle(day.title);
        const matchDateCandidate = dayMatches[0]?.createdAt
          ? dayMatches[0].createdAt.slice(0, 10)
          : '';
        const scheduleIso =
          parsedTitleDate ||
          (dayMatches.length > 0 && isValidIsoDate(matchDateCandidate)
            ? matchDateCandidate
            : !worldTourData.isCompleted
            ? addDaysToIsoDate(baseTourDate, Math.max(0, (day.dayNumber || 1) - 1))
            : '');

        if (!scheduleIso || !isValidIsoDate(scheduleIso)) return;

        const participantNames = Array.from(
          new Set(
            dayMatches.flatMap((m) =>
              (m.playerStats || [])
                .filter((ps) => ps.minutes > 0 || ps.goals > 0 || ps.assists > 0)
                .map((ps) => ps.playerName)
            )
          )
        );
        const opponentSummary =
          day.opponents.length > 0
            ? day.opponents.map((o) => o.opponentClub).join(', ')
            : dayMatches.map((m) => m.opponentClub).join(', ');

        const dayTitle = day.title || t('timeline.titleWorldTourDay', { day: day.dayNumber });
        const participantText =
          participantNames.length > 0
            ? t('timeline.descParticipants', {
                count: participantNames.length,
                names: `${participantNames
                  .slice(0, 3)
                  .join(', ')}${participantNames.length > 3 ? ', ...' : ''}`,
              })
            : players.length > 0
            ? t('timeline.descParticipantsPotential', { count: players.length })
            : t('timeline.descWorldTourSchedule');

        list.push({
          id: `wt_day_${day.id}`,
          date: scheduleIso,
          category: 'COMPETITION',
          categoryLabel: t('timeline.catCompetition'),
          title: t('timeline.titleWorldTour', {
            title: dayTitle,
            opponents: opponentSummary ? ` vs ${opponentSummary}` : '',
          }),
          description: participantText,
          targetTab: 'WORLD_TOUR',
          actionLabel: t('timeline.actionOpenWorldTour'),
          isPastHint: Boolean(worldTourData.isCompleted) || dayMatches.length > 0,
          detailRows: [
            { label: t('timeline.detailAgenda'), value: dayTitle },
            { label: t('timeline.detailDate'), value: formatGameDateLabel(scheduleIso, t) },
            { label: t('timeline.detailOpponent'), value: opponentSummary || '-' },
            {
              label: t('timeline.detailParticipants'),
              value:
                participantNames.length > 0
                  ? participantNames.join(', ')
                  : t('timeline.noMatchStats'),
            },
          ],
        });
      });
    }

    // 6. Latihan (Training Camp / Gym) & Bonus Nutritionist Musim Depan
    const attributeCap = trainingData?.settings?.attributeCap ?? null;
    const branches: Array<{ branch: TrainingCenterBranch; label: string }> = [
      { branch: 'CAMP', label: t('timeline.trainingCamp') },
      { branch: 'GYM', label: t('timeline.gym') },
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

        if (progress.trainingType === 'ATTRIBUTE') {
          if (progress.needsAction) {
            const readyMonthIndex =
              (asg.appliedPoints + 1) * Math.max(1, asg.monthsPerPoint || 1);
            const readyDate =
              getFirstOfMonthAfter(asg.startDate, readyMonthIndex) ||
              effectiveGameDate;
            list.push({
              id: `tr_ready_${branch}_${asg.id}`,
              date: readyDate <= effectiveGameDate ? effectiveGameDate : readyDate,
              category: 'TRAINING',
              categoryLabel: t('timeline.catTraining'),
              title: t('timeline.titleTrainingPointsReady', {
                attribute: asg.attributeName,
                name: asg.playerName,
              }),
              description: t('timeline.descTrainingReady', {
                facility: label,
                slot: asg.slotIndex,
                pending: progress.pendingToApply,
                initial: asg.initialValue,
                current: progress.estimatedCurrentValue,
              }),
              targetTab: 'TRAINING_CENTER',
              actionLabel: t('timeline.actionOpenTraining'),
              detailRows: [
                {
                  label: t('timeline.detailPlayer'),
                  value: `${asg.playerName} (${asg.playerPosition})`,
                },
                {
                  label: t('timeline.detailFacility'),
                  value: t('timeline.facilitySlot', {
                    label,
                    slot: asg.slotIndex,
                  }),
                },
                {
                  label: t('timeline.detailTrainingTarget'),
                  value: asg.attributeName,
                },
                {
                  label: t('timeline.detailStatus'),
                  value: t('timeline.statusReadyApply', {
                    pending: progress.pendingToApply,
                  }),
                },
              ],
            });
          } else if (!progress.reachedCap) {
            const nextMilestoneNumber = progress.effectiveTotalDue + 1;
            const nextMonthIndex =
              nextMilestoneNumber * Math.max(1, asg.monthsPerPoint || 1);
            const nextDate = getFirstOfMonthAfter(asg.startDate, nextMonthIndex);
            if (nextDate && isValidIsoDate(nextDate)) {
              list.push({
                id: `tr_next_${branch}_${asg.id}`,
                date: nextDate,
                category: 'TRAINING',
                categoryLabel: t('timeline.catTraining'),
                title: t('timeline.titleTrainingTarget', {
                  attribute: asg.attributeName,
                  name: asg.playerName,
                }),
                description: t('timeline.descTrainingEstimate', {
                  facility: label,
                  slot: asg.slotIndex,
                  value: progress.estimatedCurrentValue + 1,
                }),
                targetTab: 'TRAINING_CENTER',
                actionLabel: t('timeline.actionOpenTraining'),
                detailRows: [
                  {
                    label: t('timeline.detailPlayer'),
                    value: `${asg.playerName} (${asg.playerPosition})`,
                  },
                  {
                    label: t('timeline.detailFacility'),
                    value: t('timeline.facilitySlot', {
                      label,
                      slot: asg.slotIndex,
                    }),
                  },
                  { label: t('timeline.detailAttribute'), value: asg.attributeName },
                  {
                    label: t('timeline.detailAchievementDate'),
                    value: formatGameDateLabel(nextDate, t),
                  },
                  {
                    label: t('timeline.detailEstimatedValue'),
                    value: `${progress.estimatedCurrentValue} → ${
                      progress.estimatedCurrentValue + 1
                    }`,
                  },
                ],
              });
            }
          }
        } else {
          // POSITION or OTHER training completion
          const completionDate = getFirstOfMonthAfter(
            asg.startDate,
            progress.targetDurationMonths
          );
          if (completionDate && isValidIsoDate(completionDate)) {
            const kindText =
              progress.trainingType === 'POSITION'
                ? t('timeline.kindNewPosition', { position: asg.attributeName })
                : asg.attributeName;
            list.push({
              id: `tr_done_${branch}_${asg.id}`,
              date: completionDate,
              category: 'TRAINING',
              categoryLabel: t('timeline.catTraining'),
              title: t('timeline.titleTrainingDone', {
                kind: kindText,
                name: asg.playerName,
              }),
              description: t('timeline.descTrainingDuration', {
                facility: label,
                slot: asg.slotIndex,
                months: progress.targetDurationMonths,
              }),
              targetTab: 'TRAINING_CENTER',
              actionLabel: t('timeline.actionOpenTraining'),
              detailRows: [
                {
                  label: t('timeline.detailPlayer'),
                  value: `${asg.playerName} (${asg.playerPosition})`,
                },
                {
                  label: t('timeline.detailFacility'),
                  value: t('timeline.facilitySlot', {
                    label,
                    slot: asg.slotIndex,
                  }),
                },
                { label: t('timeline.detailProgram'), value: kindText },
                {
                  label: t('timeline.detailCompletionDate'),
                  value: formatGameDateLabel(completionDate, t),
                },
                {
                  label: t('timeline.detailStatus'),
                  value: asg.isApplied
                    ? t('timeline.applied')
                    : progress.isCompleted
                    ? t('timeline.statusDoneApply')
                    : t('timeline.statusRunning', {
                        elapsed: progress.monthsElapsed,
                        total: progress.targetDurationMonths,
                      }),
                },
              ],
            });
          }
        }
      });
    });

    // Bonus Nutritionist yang akan diterapkan di musim depan
    const nutriSlots =
      nutritionistData?.slots && nutritionistData.slots.length > 0
        ? nutritionistData.slots
        : DEFAULT_NUTRITIONIST_SLOTS;
    const unlockedNutriIds = new Set(
      (nutritionistData?.unlockHistory || []).map((r) => r.slotId)
    );

    if (unlockedNutriIds.size > 0 && players.length > 0) {
      const currentAgeRef = getEffectiveAgeReferenceDate(currentSeason);
      const nextSeasonDate = advanceDateByOneYear(currentAgeRef);
      const nextSeasonLabel = getNextSeasonLabel(currentSeason.seasonYear, t);
      const curStartYear = parseSeasonStartYear(currentSeason.seasonYear);

      const eligibleNextSeason = players
        .map((p) => {
          const joined = (p.joinedSeason || '').trim();
          if (!joined) return null;
          const jYear = parseSeasonStartYear(joined);
          // For next season, any player who joined in current season or earlier will have >=1 season at the club
          const eligibleByTenure =
            jYear !== null && curStartYear !== null
              ? jYear <= curStartYear
              : true;
          if (!eligibleByTenure) return null;

          const resolved = resolvePlayerAge(p, nextSeasonDate);
          if (resolved.age === null) return null;
          const slot = findHighestApplicableNutritionistSlot(
            resolved.age,
            nutriSlots,
            unlockedNutriIds
          );
          if (!slot) return null;
          return { player: p, slot, nextAge: resolved.age };
        })
        .filter(Boolean) as Array<{
        player: Player;
        slot: NutritionistSlot;
        nextAge: number;
      }>;

      if (eligibleNextSeason.length > 0) {
        const preview = eligibleNextSeason
          .slice(0, 3)
          .map((item) => item.player.name)
          .join(', ');
        const moreCount =
          eligibleNextSeason.length > 3
            ? t('timeline.descNutriMore', {
                count: eligibleNextSeason.length - 3,
              })
            : '';
        list.push({
          id: `nutri_next_${currentSeason.id}`,
          date: nextSeasonDate,
          category: 'TRAINING',
          categoryLabel: t('timeline.catTrainingNutritionist'),
          title: t('timeline.titleNutriBonus', {
            season: nextSeasonLabel,
            count: eligibleNextSeason.length,
          }),
          description: t('timeline.descNutriReady', { preview, more: moreCount }),
          targetTab: 'NUTRITIONIST',
          actionLabel: t('timeline.actionOpenNutritionist'),
          detailRows: [
            { label: t('timeline.detailProgram'), value: t('timeline.nutriBonusProgram') },
            { label: t('timeline.detailTargetSeason'), value: nextSeasonLabel },
            {
              label: t('timeline.detailReferenceDate'),
              value: formatGameDateLabel(nextSeasonDate, t),
            },
            {
              label: t('timeline.detailEligibleCount'),
              value: t('timeline.eligibleCountValue', {
                count: eligibleNextSeason.length,
              }),
            },
            {
              label: t('timeline.detailPlayerList'),
              value: eligibleNextSeason
                .slice(0, 8)
                .map((e) =>
                  t('timeline.nutriPlayerEntry', {
                    name: e.player.name,
                    age: e.nextAge,
                    slot: e.slot.name,
                  })
                )
                .join(', ')
                .concat(
                  eligibleNextSeason.length > 8
                    ? t('timeline.nutriPlusMore', {
                        count: eligibleNextSeason.length - 8,
                      })
                    : ''
                ),
            },
          ],
        });
      }
    }

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [
    ownerData?.objectives,
    assistantData?.objectives,
    assistantData?.settings?.metricCatalog,
    assistantData?.matches,
    medicalData?.injuryRecords,
    affiliateData?.affiliates,
    worldTourData,
    trainingData,
    nutritionistData?.slots,
    nutritionistData?.unlockHistory,
    players,
    currentSeason,
    seasons,
    effectiveGameDate,
    t,
  ]);

  const categoryCounts = useMemo(() => {
    const counts: Record<TimelineFilter, number> = {
      ALL: allEvents.length,
      OBJECTIVE: 0,
      INJURY: 0,
      AFFILIATE: 0,
      HOMEGROWN: 0,
      TRAINING: 0,
      COMPETITION: 0,
    };
    allEvents.forEach((ev) => {
      counts[ev.category] += 1;
    });
    return counts;
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    if (activeFilter === 'ALL') return allEvents;
    return allEvents.filter((ev) => ev.category === activeFilter);
  }, [allEvents, activeFilter]);

  const pastEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.date < effectiveGameDate),
    [filteredEvents, effectiveGameDate]
  );

  const upcomingEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.date >= effectiveGameDate),
    [filteredEvents, effectiveGameDate]
  );

  const filterChips: Array<{ id: TimelineFilter; label: string }> = useMemo(() => {
    const base: Array<{ id: TimelineFilter; label: string }> = [
      { id: 'ALL', label: t('timeline.filterAll') },
      { id: 'OBJECTIVE', label: t('timeline.filterObjective') },
      { id: 'INJURY', label: t('timeline.filterInjury') },
      { id: 'AFFILIATE', label: t('timeline.filterAffiliate') },
      { id: 'HOMEGROWN', label: t('timeline.filterHomegrown') },
      { id: 'TRAINING', label: t('timeline.filterTraining') },
    ];
    if (categoryCounts.COMPETITION > 0) {
      base.push({ id: 'COMPETITION', label: t('timeline.filterCompetition') });
    }
    return base;
  }, [categoryCounts.COMPETITION, t]);

  if (loading && !ownerData && !medicalData && !trainingData) {
    return <WorkspaceSkeleton label={t('timeline.loading')} />;
  }

  const renderEventRow = (ev: TimelineEventEntry, isPast: boolean) => {
    const visual = CATEGORY_VISUALS[ev.category];
    const toneVars = CATEGORY_TONE_VARS[visual.tone];
    const Icon = visual.Icon;
    const isToday = ev.date === effectiveGameDate;

    return (
      <div key={ev.id} className="relative pl-12 sm:pl-14 pb-[var(--space-16)] last:pb-0">
        {/* Colored Circular Date Marker on Vertical Spine */}
        <div
          aria-hidden="true"
          style={{
            backgroundColor: toneVars.soft,
            borderColor: toneVars.border,
            color: toneVars.text,
          }}
          className="absolute left-0 top-[var(--space-12)] w-9 h-9 rounded-[var(--pill)] border-2 flex items-center justify-center z-10 shadow-[var(--shadow-sm)] transition-transform duration-[var(--dur-fast)]"
        >
          <Icon className="w-4 h-4" />
        </div>

        {/* Horizontal Event Row */}
        <button
          type="button"
          onClick={() => setSelectedEvent(ev)}
          style={
            isToday
              ? {
                  backgroundColor: 'var(--club-primary-soft)',
                  borderColor: 'var(--club-primary-border)',
                }
              : undefined
          }
          className={`group w-full text-left rounded-[var(--r2)] border p-[var(--space-12)] sm:p-[var(--space-16)] ds-interactive cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)] sm:gap-[var(--space-16)] ${
            isToday
              ? ''
              : isPast
              ? 'bg-[var(--bg-level-2)]/80 border-[var(--app-border)] opacity-85 hover:opacity-100'
              : 'bg-[var(--bg-level-2)] border-[var(--app-border)]'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-[var(--space-4)]">
            {/* Clean Unboxed Metadata Line */}
            <div className="flex flex-wrap items-center gap-x-[var(--space-8)] gap-y-[2px] text-[length:var(--fs-xs)]">
              <span className="font-bold tabular-nums text-[var(--app-text)]">
                {formatGameDateLabel(ev.date, t)}
              </span>
              <Badge tone={visual.tone}>{ev.categoryLabel}</Badge>
              {isToday && <Badge tone="accent">{t('timeline.today')}</Badge>}
              {isPast && (
                <span className="text-[var(--app-text-muted)]">
                  {t('timeline.pastSuffix')}
                </span>
              )}
            </div>

            <h3 className="text-[length:var(--fs-sm)] sm:text-[length:var(--fs-base)] font-bold text-[var(--app-text)] break-words">
              {ev.title}
            </h3>

            <p className="text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] text-[var(--app-text-muted)] break-words">
              {ev.description}
            </p>
          </div>

          <div className="flex items-center gap-[var(--space-4)] text-[length:var(--fs-xs)] font-semibold text-[var(--app-text-muted)] group-hover:text-[var(--club-accent-text)] shrink-0 self-end sm:self-center">
            <span>{t('timeline.detail')}</span>
            <ChevronRight className="w-4 h-4 transition-transform duration-[var(--dur-fast)] group-hover:translate-x-0.5" />
          </div>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-[var(--space-24)]">
      <PageHero
        breadcrumbs={[
          { label: currentSave.club },
          { label: t('squad.breadcrumbRoot') },
          { label: t('nav.timeline') },
        ]}
        clubName={currentSave.club}
        identity={currentSave.identity}
        title={t('nav.timeline')}
        subtitle={t('timeline.subtitle')}
        eyebrow={t('timeline.eyebrow', {
          club: currentSave.club,
          season: currentSeason.seasonYear,
        })}
        moduleGroup="squad"
        icon={<CalendarDays className="w-5 h-5" />}
      />

      {/* Ringkasan KPI Linimasa */}
      <section aria-label={t('timeline.kpiSectionAria')}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--space-12)]">
          <StaggerItem index={0}>
            <KpiCard
              accentCategory="squad"
              label={t('timeline.kpiCurrentDate')}
              value={formatGameDateLabel(effectiveGameDate, t)}
              icon={<Calendar className="w-4 h-4" />}
              iconCategory="squad"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <KpiCard
              accentCategory="success"
              label={t('timeline.kpiUpcoming')}
              numericValue={upcomingEvents.length}
              hint={
                activeFilter === 'ALL'
                  ? t('timeline.kpiAllCategories')
                  : filterChips.find((c) => c.id === activeFilter)?.label
              }
              icon={<ArrowRight className="w-4 h-4" />}
              iconCategory="success"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            <KpiCard
              accentCategory="club"
              label={t('timeline.kpiPast')}
              numericValue={pastEvents.length}
              hint={t('timeline.kpiPastHint')}
              icon={<Trophy className="w-4 h-4" />}
              iconCategory="club"
            />
          </StaggerItem>
        </div>
      </section>

      {loadError && (
        <AppAlert
          tone="danger"
          icon={<AlertTriangle className="w-5 h-5" />}
          title={t('timeline.loadErrorTitle')}
          action={
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('timeline.reload')}</span>
            </Button>
          }
        >
          {loadError}
        </AppAlert>
      )}

      {/* Filter Jenis Peristiwa */}
      <div
        role="tablist"
        aria-label={t('timeline.filterAria')}
        className="flex flex-wrap items-center gap-[var(--space-8)]"
      >
        {filterChips.map((chip) => {
          const isActive = activeFilter === chip.id;
          const count = categoryCounts[chip.id] ?? 0;
          return (
            <Chip
              key={chip.id}
              active={isActive}
              onClick={() => setActiveFilter(chip.id)}
              className="min-h-[44px] sm:min-h-[36px] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)]"
            >
              <span>{chip.label}</span>
              <span className="tabular-nums opacity-85">{count}</span>
            </Chip>
          );
        })}
      </div>

      {/* Vertical Timeline or Empty State */}
      {filteredEvents.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-6 h-6" />}
          title={t('timeline.emptyTitle')}
          description={t('timeline.emptyDescription')}
          action={
            <>
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigateTab('SQUAD')}
              >
                <span>{t('timeline.openSquad')}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="neutral"
                onClick={() => onNavigateTab('OWNER_OBJECTIVES')}
              >
                <Target className="w-4 h-4" />
                <span>{t('timeline.openObjectives')}</span>
              </Button>
            </>
          }
        />
      ) : (
        <Card
          as="section"
          aria-label={t('timeline.listAria')}
          padding="lg"
        >
          <div className="relative">
            {/* Continuous Vertical Spine */}
            <div
              aria-hidden="true"
              className="absolute left-[17px] top-[var(--space-12)] bottom-[var(--space-12)] w-[2px] bg-[var(--app-border)]"
            />

            {/* Past Events (< Tanggal Game Sekarang) */}
            {pastEvents.length > 0 && (
              <div className="mb-[var(--space-16)]">
                {pastEvents.map((ev) => renderEventRow(ev, true))}
              </div>
            )}

            {/* Penanda Tanggal Game Saat Ini ("Hari ini" / "Sekarang") */}
            <div className="relative pl-12 sm:pl-14 py-[var(--space-12)] my-[var(--space-8)]">
              <div
                aria-hidden="true"
                className="absolute left-[7px] top-1/2 -translate-y-1/2 w-[22px] h-[22px] rounded-[var(--pill)] bg-[var(--club-primary)] border-4 border-[var(--bg-level-2)] shadow-[var(--shadow-sm)] z-10"
              />
              <div className="flex flex-wrap items-center gap-[var(--space-12)]">
                <div className="inline-flex items-center gap-[var(--space-8)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] font-extrabold text-[var(--club-accent-text)]">
                  <span>{t('timeline.now')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {t('timeline.todayWithDate', {
                      date: formatGameDateLabel(effectiveGameDate, t),
                    })}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="flex-1 min-w-[40px] h-[1px] bg-gradient-to-r from-[var(--club-primary)]/70 to-transparent"
                />
              </div>
            </div>

            {/* Upcoming Events (>= Tanggal Game Sekarang) */}
            {upcomingEvents.length > 0 ? (
              <div className="mt-[var(--space-16)]">
                {upcomingEvents.map((ev) => renderEventRow(ev, false))}
              </div>
            ) : (
              <div className="mt-[var(--space-16)] pl-12 sm:pl-14">
                <EmptyState
                  variant="inline"
                  icon={<Calendar className="w-6 h-6" />}
                  title={t('timeline.emptyTitle')}
                  description={t('timeline.emptyDescription')}
                  action={
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => onNavigateTab('SQUAD')}
                      >
                        <span>{t('timeline.openSquad')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="neutral"
                        onClick={() => onNavigateTab('OWNER_OBJECTIVES')}
                      >
                        <Target className="w-4 h-4" />
                        <span>{t('timeline.openObjectives')}</span>
                      </Button>
                    </>
                  }
                />
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Detail Peristiwa Saat Diklik */}
      <Modal
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        mobileVariant="bottom-sheet"
        title={selectedEvent ? selectedEvent.title : ''}
        subtitle={
          selectedEvent
            ? `${selectedEvent.categoryLabel} · ${formatGameDateLabel(
                selectedEvent.date,
                t
              )}`
            : ''
        }
        icon={
          selectedEvent
            ? (() => {
                const v = CATEGORY_VISUALS[selectedEvent.category];
                const t = CATEGORY_TONE_VARS[v.tone];
                return (
                  <div
                    style={{
                      backgroundColor: t.soft,
                      borderColor: t.border,
                      color: t.text,
                    }}
                    className="w-10 h-10 rounded-[var(--r)] border flex items-center justify-center"
                  >
                    {React.createElement(v.Icon, { className: 'w-5 h-5' })}
                  </div>
                );
              })()
            : undefined
        }
        footer={
          selectedEvent ? (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-[var(--space-8)]">
              <Button
                type="button"
                variant="neutral"
                onClick={() => setSelectedEvent(null)}
                className="w-full sm:w-auto"
              >
                {t('common.close')}
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  const target = selectedEvent.targetTab;
                  setSelectedEvent(null);
                  onNavigateTab(target);
                }}
                className="w-full sm:w-auto"
              >
                <span>{selectedEvent.actionLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          ) : undefined
        }
      >
        {selectedEvent && (
          <div className="space-y-[var(--space-16)]">
            <p className="text-[length:var(--fs-sm)] text-[var(--app-text-secondary)] leading-relaxed break-words">
              {selectedEvent.description}
            </p>

            <Card tone="level3" padding="none" className="divide-y divide-[var(--app-border)] overflow-hidden">
              {selectedEvent.detailRows.map((row, idx) => (
                <div
                  key={`${row.label}_${idx}`}
                  className="px-[var(--space-12)] py-[var(--space-12)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-4)] sm:gap-[var(--space-16)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)]"
                >
                  <span className="font-semibold text-[var(--app-text-muted)] shrink-0">
                    {row.label}
                  </span>
                  <span className="font-semibold text-[var(--app-text)] sm:text-right break-words">
                    {row.value || '-'}
                  </span>
                </div>
              ))}
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
};
