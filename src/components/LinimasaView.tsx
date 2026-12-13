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
    label: string;
    tone: CategoryTone;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  OBJECTIVE: {
    label: 'Objektif',
    tone: 'objectives',
    Icon: Target,
  },
  INJURY: {
    label: 'Cedera',
    tone: 'danger',
    Icon: Ambulance,
  },
  AFFILIATE: {
    label: 'Afiliasi',
    tone: 'club',
    Icon: Handshake,
  },
  HOMEGROWN: {
    label: 'Homegrown',
    tone: 'squad',
    Icon: Award,
  },
  TRAINING: {
    label: 'Latihan',
    tone: 'facilities',
    Icon: Plus,
  },
  COMPETITION: {
    label: 'Kompetisi',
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

function getCategoryLabelIndonesian(category: Player['category']): string {
  if (category === 'FIRST_TEAM') return 'Skuad Utama';
  if (category === 'U21') return 'U21';
  if (category === 'ACADEMY') return 'Akademi';
  return category;
}

function getNextSeasonLabel(seasonYear: string): string {
  const startYear = parseSeasonStartYear(seasonYear || '');
  if (startYear === null) return 'Musim Depan';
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
          categoryLabel: 'Objektif Owner',
          title: `Tenggat objektif owner: ${obj.title}`,
          description: `${formatObjectiveDeadline(obj)}${
            obj.hasProgress && obj.progressTarget !== null
              ? ` · Progres ${obj.progressCurrent}/${obj.progressTarget} ${obj.progressUnit || ''}`.trim()
              : ''
          }`,
          targetTab: 'OWNER_OBJECTIVES',
          actionLabel: 'Buka Objektif Owner',
          isPastHint: overdue,
          detailRows: [
            { label: 'Jenis', value: 'Objektif Owner' },
            { label: 'Status', value: overdue ? 'Aktif (Lewat batas)' : 'Aktif' },
            { label: 'Batas Waktu', value: formatObjectiveDeadline(obj) },
            {
              label: 'Progres',
              value:
                obj.hasProgress && obj.progressTarget !== null
                  ? `${obj.progressCurrent} / ${obj.progressTarget} ${obj.progressUnit || ''}`.trim()
                  : 'Tanpa target angka',
            },
            ...(obj.description
              ? [{ label: 'Catatan', value: obj.description }]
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
        const statusLabel = obj.status === 'SUCCEEDED' ? 'Berhasil' : 'Gagal';
        list.push({
          id: `obj_owner_closed_${obj.id}`,
          date: closedIso,
          category: 'OBJECTIVE',
          categoryLabel: 'Objektif Owner',
          title: `Objektif owner ${statusLabel.toLowerCase()}: ${obj.title}`,
          description: `Ditutup pada ${formatGameDateLabel(closedIso)} · Status ${statusLabel}`,
          targetTab: 'OWNER_OBJECTIVES',
          actionLabel: 'Buka Objektif Owner',
          isPastHint: true,
          detailRows: [
            { label: 'Jenis', value: 'Objektif Owner' },
            { label: 'Status', value: statusLabel },
            { label: 'Tanggal Ditutup', value: formatGameDateLabel(closedIso) },
            ...(obj.description
              ? [{ label: 'Catatan', value: obj.description }]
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
            ? obj.groupLabel || 'Grup'
            : obj.playerName || 'Pemain';
        list.push({
          id: `obj_asst_${obj.id}`,
          date: deadlineIso,
          category: 'OBJECTIVE',
          categoryLabel: 'Objektif Asisten',
          title: `Tenggat objektif asisten: ${obj.title}`,
          description: `${targetLabel} · Progres ${prog.totalProgress}/${prog.highestTarget}${
            obj.sponsorName ? ` · Sponsor ${obj.sponsorName}` : ''
          }`,
          targetTab: 'ASSISTANT_OBJECTIVES',
          actionLabel: 'Buka Objektif Asisten Manager',
          isPastHint: overdue,
          detailRows: [
            { label: 'Jenis', value: 'Objektif Asisten Manager' },
            { label: 'Target', value: targetLabel },
            {
              label: 'Progres',
              value: `${prog.totalProgress} / ${prog.highestTarget}`,
            },
            {
              label: 'Batas Waktu',
              value: formatAssistantObjectiveDeadline(obj),
            },
            ...(obj.sponsorName
              ? [{ label: 'Sponsor', value: obj.sponsorName }]
              : []),
          ],
        });
      } else {
        const closedIso = isValidIsoDate(obj.completedGameDate || '')
          ? obj.completedGameDate.trim()
          : '';
        if (!closedIso) return;
        const statusLabel = obj.status === 'SUCCEEDED' ? 'Berhasil' : 'Gagal';
        list.push({
          id: `obj_asst_closed_${obj.id}`,
          date: closedIso,
          category: 'OBJECTIVE',
          categoryLabel: 'Objektif Asisten',
          title: `Objektif asisten ${statusLabel.toLowerCase()}: ${obj.title}`,
          description: `Ditutup pada ${formatGameDateLabel(closedIso)} · Status ${statusLabel}`,
          targetTab: 'ASSISTANT_OBJECTIVES',
          actionLabel: 'Buka Objektif Asisten Manager',
          isPastHint: true,
          detailRows: [
            { label: 'Jenis', value: 'Objektif Asisten Manager' },
            { label: 'Status', value: statusLabel },
            { label: 'Tanggal Ditutup', value: formatGameDateLabel(closedIso) },
            ...(obj.sponsorName
              ? [{ label: 'Sponsor', value: obj.sponsorName }]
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
      const catLabel = getCategoryLabelIndonesian(player.category);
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
        categoryLabel: 'Homegrown',
        title: `Naik status ${targetStatus}: ${player.name}`,
        description: `${player.position} · ${catLabel} · Status saat ini ${player.status}`,
        targetTab,
        actionLabel: `Buka ${catLabel}`,
        detailRows: [
          { label: 'Pemain', value: `${player.name} (${player.position})` },
          { label: 'Kategori', value: catLabel },
          { label: 'Status Saat Ini', value: player.status },
          { label: 'Naik Menjadi', value: targetStatus },
          { label: 'Tanggal Promosi', value: formatGameDateLabel(promoDate) },
          ...(player.joinedSeason
            ? [{ label: 'Musim Bergabung', value: player.joinedSeason }]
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
        categoryLabel: 'Klub Afiliasi',
        title: ended
          ? `Kontrak afiliasi berakhir: ${club.clubName}`
          : `Akhir kontrak afiliasi: ${club.clubName}`,
        description: `Level ${club.level} · ${club.partnershipTypeName} · Hubungan ${club.relationship}`,
        targetTab: 'AFFILIATE',
        actionLabel: 'Buka Klub Afiliasi',
        isPastHint: ended,
        detailRows: [
          { label: 'Klub Mitra', value: club.clubName },
          {
            label: 'Jenis Kemitraan',
            value: `${club.partnershipTypeName} (Level ${club.level})`,
          },
          {
            label: 'Mode Periode',
            value:
              club.periodMode === 'DATES'
                ? `${formatShortIdDate(club.startDate)} – ${formatShortIdDate(
                    club.endDate
                  )}`
                : `${club.durationSeasons || 1} musim (mulai ${
                    club.startSeasonYear || '-'
                  })`,
          },
          { label: 'Estimasi Berakhir', value: formatGameDateLabel(endIso) },
          ...(club.notes ? [{ label: 'Catatan', value: club.notes }] : []),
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
        categoryLabel: 'Cedera',
        title: `Kembali dari cedera: ${rec.playerName}`,
        description: `${rec.injuryName} (${rec.playerPosition}) · Durasi ${rec.newDurationDays} hari${
          rec.daysSaved > 0 ? ` (hemat ${rec.daysSaved} hr)` : ''
        }`,
        targetTab: 'MEDICAL_CENTER',
        actionLabel: 'Buka Medical Center',
        detailRows: [
          {
            label: 'Pemain',
            value: `${rec.playerName} (${rec.playerPosition})`,
          },
          { label: 'Jenis Cedera', value: `${rec.injuryName} — ${rec.injuryTypeName}` },
          {
            label: 'Tanggal Cedera',
            value: formatGameDateLabel(rec.injuryDate),
          },
          {
            label: 'Perkiraan Kembali',
            value: formatGameDateLabel(returnIso),
          },
          {
            label: 'Efektivitas Medical',
            value:
              rec.daysSaved > 0
                ? `${rec.newDurationDays} hari (berkurang ${rec.daysSaved} hari)`
                : `${rec.newDurationDays} hari`,
          },
          {
            label: 'Status di Game',
            value: rec.isAppliedInGame ? 'Sudah diterapkan' : 'Belum diterapkan',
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

        const participantText =
          participantNames.length > 0
            ? `${participantNames.length} pemain tampil (${participantNames
                .slice(0, 3)
                .join(', ')}${participantNames.length > 3 ? ', ...' : ''})`
            : players.length > 0
            ? `${players.length} pemain skuad berpotensi tampil`
            : 'Jadwal World Tour';

        list.push({
          id: `wt_day_${day.id}`,
          date: scheduleIso,
          category: 'COMPETITION',
          categoryLabel: 'Kompetisi',
          title: `World Tour ${day.title || `Hari ${day.dayNumber}`}${
            opponentSummary ? ` vs ${opponentSummary}` : ''
          }`,
          description: participantText,
          targetTab: 'WORLD_TOUR',
          actionLabel: 'Buka World Tour',
          isPastHint: Boolean(worldTourData.isCompleted) || dayMatches.length > 0,
          detailRows: [
            { label: 'Agenda', value: day.title || `Hari ${day.dayNumber}` },
            { label: 'Tanggal', value: formatGameDateLabel(scheduleIso) },
            { label: 'Lawan', value: opponentSummary || '-' },
            {
              label: 'Pemain Berpartisipasi',
              value:
                participantNames.length > 0
                  ? participantNames.join(', ')
                  : 'Belum ada statistik pertandingan tercatat',
            },
          ],
        });
      });
    }

    // 6. Latihan (Training Camp / Gym) & Bonus Nutritionist Musim Depan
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
              categoryLabel: 'Latihan',
              title: `Poin ${asg.attributeName} siap diterapkan: ${asg.playerName}`,
              description: `${label} Slot #${asg.slotIndex} · +${progress.pendingToApply} siap dimasukkan (${asg.initialValue} → ${progress.estimatedCurrentValue})`,
              targetTab: 'TRAINING_CENTER',
              actionLabel: 'Buka Training Center',
              detailRows: [
                {
                  label: 'Pemain',
                  value: `${asg.playerName} (${asg.playerPosition})`,
                },
                { label: 'Fasilitas', value: `${label} — Slot #${asg.slotIndex}` },
                { label: 'Target Latihan', value: asg.attributeName },
                {
                  label: 'Status',
                  value: `+${progress.pendingToApply} siap diterapkan di game`,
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
                categoryLabel: 'Latihan',
                title: `Target +1 ${asg.attributeName}: ${asg.playerName}`,
                description: `${label} Slot #${asg.slotIndex} · Estimasi naik menjadi ${
                  progress.estimatedCurrentValue + 1
                }`,
                targetTab: 'TRAINING_CENTER',
                actionLabel: 'Buka Training Center',
                detailRows: [
                  {
                    label: 'Pemain',
                    value: `${asg.playerName} (${asg.playerPosition})`,
                  },
                  {
                    label: 'Fasilitas',
                    value: `${label} — Slot #${asg.slotIndex}`,
                  },
                  { label: 'Atribut', value: asg.attributeName },
                  {
                    label: 'Tanggal Pencapaian',
                    value: formatGameDateLabel(nextDate),
                  },
                  {
                    label: 'Estimasi Nilai',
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
                ? `Posisi baru ${asg.attributeName}`
                : asg.attributeName;
            list.push({
              id: `tr_done_${branch}_${asg.id}`,
              date: completionDate,
              category: 'TRAINING',
              categoryLabel: 'Latihan',
              title: `Selesai latihan ${kindText}: ${asg.playerName}`,
              description: `${label} Slot #${asg.slotIndex} · Durasi ${progress.targetDurationMonths} bulan`,
              targetTab: 'TRAINING_CENTER',
              actionLabel: 'Buka Training Center',
              detailRows: [
                {
                  label: 'Pemain',
                  value: `${asg.playerName} (${asg.playerPosition})`,
                },
                { label: 'Fasilitas', value: `${label} — Slot #${asg.slotIndex}` },
                { label: 'Program', value: kindText },
                {
                  label: 'Tanggal Selesai',
                  value: formatGameDateLabel(completionDate),
                },
                {
                  label: 'Status',
                  value: asg.isApplied
                    ? 'Sudah diterapkan'
                    : progress.isCompleted
                    ? 'Selesai — siap diterapkan'
                    : `Berjalan (${progress.monthsElapsed}/${progress.targetDurationMonths} bln)`,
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
      const nextSeasonLabel = getNextSeasonLabel(currentSeason.seasonYear);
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
            ? ` +${eligibleNextSeason.length - 3} lainnya`
            : '';
        list.push({
          id: `nutri_next_${currentSeason.id}`,
          date: nextSeasonDate,
          category: 'TRAINING',
          categoryLabel: 'Latihan & Nutritionist',
          title: `Bonus Nutritionist musim ${nextSeasonLabel} (${eligibleNextSeason.length} pemain)`,
          description: `Siap diterapkan awal musim depan untuk ${preview}${moreCount}`,
          targetTab: 'NUTRITIONIST',
          actionLabel: 'Buka Nutritionist',
          detailRows: [
            { label: 'Program', value: 'Bonus Awal Musim Nutritionist' },
            { label: 'Musim Target', value: nextSeasonLabel },
            {
              label: 'Tanggal Acuan',
              value: formatGameDateLabel(nextSeasonDate),
            },
            {
              label: 'Jumlah Pemain Layak',
              value: `${eligibleNextSeason.length} pemain`,
            },
            {
              label: 'Daftar Pemain',
              value: eligibleNextSeason
                .slice(0, 8)
                .map(
                  (e) =>
                    `${e.player.name} (${e.nextAge} thn — ${e.slot.name})`
                )
                .join(', ')
                .concat(
                  eligibleNextSeason.length > 8
                    ? ` (+${eligibleNextSeason.length - 8} lagi)`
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
      { id: 'ALL', label: 'Semua' },
      { id: 'OBJECTIVE', label: 'Objektif' },
      { id: 'INJURY', label: 'Cedera' },
      { id: 'AFFILIATE', label: 'Afiliasi' },
      { id: 'HOMEGROWN', label: 'Homegrown' },
      { id: 'TRAINING', label: 'Latihan' },
    ];
    if (categoryCounts.COMPETITION > 0) {
      base.push({ id: 'COMPETITION', label: 'Kompetisi' });
    }
    return base;
  }, [categoryCounts.COMPETITION]);

  if (loading && !ownerData && !medicalData && !trainingData) {
    return <WorkspaceSkeleton label="Memuat jadwal Linimasa" />;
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
                {formatGameDateLabel(ev.date)}
              </span>
              <Badge tone={visual.tone}>{ev.categoryLabel}</Badge>
              {isToday && <Badge tone="accent">Hari ini</Badge>}
              {isPast && (
                <span className="text-[var(--app-text-muted)]">· Sudah lewat</span>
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
            <span>Detail</span>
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
          { label: 'Skuad' },
          { label: 'Linimasa' },
        ]}
        clubName={currentSave.club}
        identity={currentSave.identity}
        title="Linimasa"
        subtitle="Kronologi peristiwa penting menurut tanggal game — memantau jadwal yang akan datang maupun riwayat yang sudah lewat."
        eyebrow={`Jadwal Karier · ${currentSave.club} · Musim ${currentSeason.seasonYear}`}
        moduleGroup="squad"
        icon={<CalendarDays className="w-5 h-5" />}
      />

      {/* Ringkasan KPI Linimasa */}
      <section aria-label="Ringkasan jadwal linimasa">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--space-12)]">
          <StaggerItem index={0}>
            <KpiCard
              accentCategory="squad"
              label="Tanggal Game Sekarang"
              value={formatGameDateLabel(effectiveGameDate)}
              icon={<Calendar className="w-4 h-4" />}
              iconCategory="squad"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <KpiCard
              accentCategory="success"
              label="Jadwal Mendatang"
              numericValue={upcomingEvents.length}
              hint={
                activeFilter === 'ALL'
                  ? 'Semua kategori'
                  : filterChips.find((c) => c.id === activeFilter)?.label
              }
              icon={<ArrowRight className="w-4 h-4" />}
              iconCategory="success"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            <KpiCard
              accentCategory="club"
              label="Sudah Lewat"
              numericValue={pastEvents.length}
              hint="Riwayat sebelum hari ini"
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
          title="Gagal memuat sebagian data Linimasa"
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

      {/* Filter Jenis Peristiwa */}
      <div
        role="tablist"
        aria-label="Filter jenis peristiwa linimasa"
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
          title="Belum ada jadwal mendatang"
          description="Belum ada jadwal mendatang. Tambah pemain atau objektif untuk mulai melihat linimasa."
          action={
            <>
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigateTab('SQUAD')}
              >
                <span>Buka Halaman Skuad</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="neutral"
                onClick={() => onNavigateTab('OWNER_OBJECTIVES')}
              >
                <Target className="w-4 h-4" />
                <span>Buka Objektif</span>
              </Button>
            </>
          }
        />
      ) : (
        <Card
          as="section"
          aria-label="Daftar peristiwa linimasa"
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
                  <span>Sekarang</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Hari ini ({formatGameDateLabel(effectiveGameDate)})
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
                  title="Belum ada jadwal mendatang"
                  description="Belum ada jadwal mendatang. Tambah pemain atau objektif untuk mulai melihat linimasa."
                  action={
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => onNavigateTab('SQUAD')}
                      >
                        <span>Buka Halaman Skuad</span>
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="neutral"
                        onClick={() => onNavigateTab('OWNER_OBJECTIVES')}
                      >
                        <Target className="w-4 h-4" />
                        <span>Buka Objektif</span>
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
                selectedEvent.date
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
                Tutup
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
