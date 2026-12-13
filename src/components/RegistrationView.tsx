import React, { useState, useMemo } from 'react';
import {
  EUROPEAN_COMPETITION_LABELS,
  EuropeanCompetitionId,
  EuropeanCompetitionRules,
  EuropeanRegistrationSeasonData,
  Player,
  PlayerPosition,
  PlayerStatus,
  Season,
} from '../types';
import {
  getEffectiveAgeReferenceDate,
  resolvePlayerAge,
  formatBirthDateDisplay,
} from '../utils/age';
import {
  evaluateEuropeanRegistration,
  normalizeEuropeanRegistrationData,
} from '../utils/europeanRegistration';
import { formatFirestoreError } from '../lib/firebase';
import { useT } from '../context/LanguageContext';
import {
  CheckCircle2,
  AlertOctagon,
  AlertTriangle,
  CheckSquare,
  Square,
  Settings,
  Filter,
  Info,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trophy,
  Shield,
  Lock,
  Unlock,
  Copy,
  Users,
  AlertCircle,
} from 'lucide-react';

import { PlayerNameBadges } from './PlayerNameBadges';
import { EuropeanRulesModal } from './EuropeanRulesModal';
import { ConfirmModal } from './ConfirmModal';
import {
  APP_SELECT_CLS,
  AppAlert,
  Badge,
  Button,
  CATEGORY_TONE_VARS,
  Card,
  CategoryTone,
  ColumnDef,
  ColumnVisibilityControl,
  EmptyState,
  Input,
  KpiCard,
  LoadMoreControls,
  PageHero,
  PlayerAvatar,
  ResponsiveFilterControls,
  ScrollableTableContainer,
  SectionHeader,
  StaggerItem,
  TableDensityControl,
  Toggle,
  useColumnVisibility,
  useTableDensity,
} from './ui/DesignSystem';

interface RegistrationViewProps {
  season: Season;
  seasons?: Season[];
  players: Player[];
  registrationPath?: 'DOMESTIC' | 'EUROPEAN';
  onRegistrationPathChange?: (path: 'DOMESTIC' | 'EUROPEAN') => void;
  onToggleRegistration: (playerId: string, isRegistered: boolean) => Promise<void>;
  onBatchSetRegistration: (playerIds: string[], isRegistered: boolean) => Promise<void>;
  onOpenRulesEditor: () => void;
  onToggleEuropeanRegistration: (
    playerId: string,
    isRegisteredEuropean: boolean
  ) => Promise<void>;
  onBatchSetEuropeanRegistration: (
    playerIds: string[],
    isRegisteredEuropean: boolean
  ) => Promise<void>;
  onCopyLeagueToEuropeanRegistration: () => Promise<void>;
  onUpdateEuropeanRegistration: (
    europeanRegistration: EuropeanRegistrationSeasonData
  ) => Promise<void>;
}

const COMPETITION_OPTIONS: EuropeanCompetitionId[] = ['UCL', 'UEL', 'UECL'];

const readFallbackRegistrationPath = (): 'DOMESTIC' | 'EUROPEAN' => {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#registrasi-eropa') return 'EUROPEAN';
    if (hash === '#registrasi-liga') return 'DOMESTIC';
    const stored = window.localStorage.getItem('eafc_registration_path');
    if (stored === 'EUROPEAN' || stored === 'DOMESTIC') return stored;
  } catch {
    // Ignore storage/location errors
  }
  return 'DOMESTIC';
};

export const RegistrationView: React.FC<RegistrationViewProps> = ({
  season,
  seasons,
  players,
  registrationPath: controlledRegistrationPath,
  onRegistrationPathChange,
  onToggleRegistration,
  onBatchSetRegistration,
  onOpenRulesEditor,
  onToggleEuropeanRegistration,
  onBatchSetEuropeanRegistration,
  onCopyLeagueToEuropeanRegistration,
  onUpdateEuropeanRegistration,
}) => {
  // Top-level registration path tab (controlled by App when provided, resilient fallback otherwise)
  const [internalRegistrationPath, setInternalRegistrationPath] = useState<
    'DOMESTIC' | 'EUROPEAN'
  >(readFallbackRegistrationPath);

  const registrationPath = controlledRegistrationPath ?? internalRegistrationPath;
  const t = useT();

  const competitionLabel = (comp: EuropeanCompetitionId) =>
    t(`european.competitions.${comp.toLowerCase()}`);

  const domesticColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'check', label: t('registration.columns.list'), locked: true },
      { id: 'name', label: t('squad.columns.name'), locked: true },
      { id: 'position', label: t('squad.columns.position') },
      { id: 'category', label: t('squad.columns.category') },
      { id: 'nationality', label: t('squad.columns.nationality') },
      { id: 'age', label: t('squad.columns.age') },
      { id: 'status', label: t('squad.columns.status') },
      { id: 'dualStatus', label: t('registration.columns.registrationStatus') },
    ],
    [t]
  );

  const euroAColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'check', label: t('registration.columns.listA'), locked: true },
      { id: 'name', label: t('squad.columns.name'), locked: true },
      { id: 'position', label: t('squad.columns.position') },
      { id: 'category', label: t('squad.columns.category') },
      { id: 'nationality', label: t('squad.columns.nationality') },
      { id: 'age', label: t('squad.columns.age') },
      { id: 'status', label: t('squad.columns.status') },
      { id: 'dualStatus', label: t('registration.columns.registrationStatus') },
    ],
    [t]
  );

  const euroBColumns = useMemo<ColumnDef[]>(
    () => [
      { id: 'name', label: t('squad.columns.name'), locked: true },
      { id: 'position', label: t('squad.columns.position') },
      { id: 'category', label: t('squad.columns.category') },
      { id: 'age', label: t('squad.columns.age') },
      { id: 'joinedSeason', label: t('squad.columns.joinedSeason') },
      { id: 'tenure', label: t('registration.columns.tenure') },
      { id: 'dualStatus', label: t('registration.columns.registrationStatus') },
    ],
    [t]
  );

  const handleSelectRegistrationPath = (nextPath: 'DOMESTIC' | 'EUROPEAN') => {
    setInternalRegistrationPath(nextPath);
    if (onRegistrationPathChange) {
      onRegistrationPathChange(nextPath);
      return;
    }
    try {
      window.localStorage.setItem('eafc_registration_path', nextPath);
      const targetHash =
        nextPath === 'EUROPEAN' ? '#registrasi-eropa' : '#registrasi-liga';
      try {
        window.history.replaceState(null, '', targetHash);
      } catch {
        window.location.hash = targetHash;
      }
    } catch {
      // Ignore storage/hash errors
    }
  };

  // Domestic filters & state (unchanged)
  const [filterRegistration, setFilterRegistration] = useState<
    'ALL' | 'REGISTERED' | 'UNREGISTERED'
  >('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [minAgeFilter, setMinAgeFilter] = useState<string>('');
  const [maxAgeFilter, setMaxAgeFilter] = useState<string>('');
  const [ageSort, setAgeSort] = useState<'NONE' | 'ASC' | 'DESC'>('NONE');
  const [batchLoading, setBatchLoading] = useState(false);
  const [domesticVisibleCount, setDomesticVisibleCount] = useState(30);

  // European filters & state
  const [euroFilterReg, setEuroFilterReg] = useState<
    'ALL' | 'LIST_A' | 'NOT_LIST_A' | 'LIST_B'
  >('ALL');
  const [euroFilterCategory, setEuroFilterCategory] = useState<string>('ALL');
  const [euroMinAge, setEuroMinAge] = useState<string>('');
  const [euroMaxAge, setEuroMaxAge] = useState<string>('');
  const [euroAgeSort, setEuroAgeSort] = useState<'NONE' | 'ASC' | 'DESC'>('NONE');
  const [euroVisibleCount, setEuroVisibleCount] = useState(30);
  const [euroBusy, setEuroBusy] = useState(false);
  const [euroError, setEuroError] = useState<string | null>(null);
  const [isEuroRulesModalOpen, setIsEuroRulesModalOpen] = useState(false);
  const [isUnlockConfirmOpen, setIsUnlockConfirmOpen] = useState(false);

  const domesticCols = useColumnVisibility('reg_domestic', domesticColumns);
  const euroACols = useColumnVisibility('reg_euro_a', euroAColumns);
  const euroBCols = useColumnVisibility('reg_euro_b', euroBColumns);
  const domesticDensity = useTableDensity('reg_domestic');
  const euroADensity = useTableDensity('reg_euro_a');
  const euroBDensity = useTableDensity('reg_euro_b');

  const ageReferenceDate = useMemo(
    () => getEffectiveAgeReferenceDate(season),
    [season]
  );

  // ==========================================
  // LIGA DOMESTIK CALCULATIONS (UNCHANGED)
  // ==========================================
  const rules = season.rules || {
    minSquad: null,
    maxSquad: null,
    minHgn: null,
    minHgc: null,
    maxNonEu: null,
    notes: '',
  };

  const isRulesEmpty =
    rules.minSquad === null &&
    rules.maxSquad === null &&
    rules.minHgn === null &&
    rules.minHgc === null &&
    rules.maxNonEu === null;

  const registeredPlayers = useMemo(() => {
    return players.filter((p) => p.isRegistered);
  }, [players]);

  const totalRegistered = registeredPlayers.length;
  const hgcCount = registeredPlayers.filter((p) => p.status === 'HGC').length;
  const hgnTotalCount = registeredPlayers.filter(
    (p) => p.status === 'HGN' || p.status === 'HGC'
  ).length;
  const nonEuCount = registeredPlayers.filter((p) => p.status === 'NON_EU').length;

  const violations = useMemo(() => {
    const list: string[] = [];

    if (rules.maxSquad !== null && totalRegistered > rules.maxSquad) {
      list.push(
        t('registration.violationMaxSquad', {
          total: totalRegistered,
          max: rules.maxSquad,
          excess: totalRegistered - rules.maxSquad,
        })
      );
    }

    if (rules.minSquad !== null && totalRegistered < rules.minSquad) {
      list.push(
        t('registration.violationMinSquad', {
          total: totalRegistered,
          min: rules.minSquad,
          shortfall: rules.minSquad - totalRegistered,
        })
      );
    }

    if (rules.minHgn !== null && hgnTotalCount < rules.minHgn) {
      list.push(
        t('registration.violationMinHgn', {
          min: rules.minHgn,
          count: hgnTotalCount,
          hgc: hgcCount,
          shortfall: rules.minHgn - hgnTotalCount,
        })
      );
    }

    if (rules.minHgc !== null && hgcCount < rules.minHgc) {
      list.push(
        t('registration.violationMinHgc', {
          min: rules.minHgc,
          count: hgcCount,
          shortfall: rules.minHgc - hgcCount,
        })
      );
    }

    if (rules.maxNonEu !== null && nonEuCount > rules.maxNonEu) {
      list.push(
        t('registration.violationMaxNonEu', {
          count: nonEuCount,
          max: rules.maxNonEu,
          excess: nonEuCount - rules.maxNonEu,
        })
      );
    }

    return list;
  }, [rules, totalRegistered, hgnTotalCount, hgcCount, nonEuCount, t]);

  const hasViolations = violations.length > 0;

  const displayPlayers = useMemo(() => {
    const minVal =
      minAgeFilter.trim() !== '' && !isNaN(Number(minAgeFilter))
        ? Number(minAgeFilter)
        : null;
    const maxVal =
      maxAgeFilter.trim() !== '' && !isNaN(Number(maxAgeFilter))
        ? Number(maxAgeFilter)
        : null;

    const filtered = players.filter((p) => {
      if (filterRegistration === 'REGISTERED' && !p.isRegistered) return false;
      if (filterRegistration === 'UNREGISTERED' && p.isRegistered) return false;
      if (filterCategory !== 'ALL' && p.category !== filterCategory) return false;

      if (minVal !== null || maxVal !== null) {
        const resolved = resolvePlayerAge(p, ageReferenceDate);
        if (resolved.age === null) return false;
        if (minVal !== null && resolved.age < minVal) return false;
        if (maxVal !== null && resolved.age > maxVal) return false;
      }

      return true;
    });

    if (ageSort === 'NONE') {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      const ageA = resolvePlayerAge(a, ageReferenceDate).age;
      const ageB = resolvePlayerAge(b, ageReferenceDate).age;

      if (ageA === null && ageB === null) return a.name.localeCompare(b.name);
      if (ageA === null) return 1;
      if (ageB === null) return -1;

      const diff = ageSort === 'ASC' ? ageA - ageB : ageB - ageA;
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [
    players,
    filterRegistration,
    filterCategory,
    minAgeFilter,
    maxAgeFilter,
    ageSort,
    ageReferenceDate,
  ]);

  const visibleDomesticPlayers = useMemo(
    () => displayPlayers.slice(0, domesticVisibleCount),
    [displayPlayers, domesticVisibleCount]
  );

  const domesticActiveFilterCount =
    (filterRegistration !== 'ALL' ? 1 : 0) +
    (filterCategory !== 'ALL' ? 1 : 0) +
    (minAgeFilter !== '' || maxAgeFilter !== '' ? 1 : 0);

  const handleToggleAgeSort = () => {
    setAgeSort((prev) =>
      prev === 'NONE' ? 'ASC' : prev === 'ASC' ? 'DESC' : 'NONE'
    );
  };

  const handleRegisterAllFirstTeam = async () => {
    const firstTeamIds = players
      .filter((p) => p.category === 'FIRST_TEAM')
      .map((p) => p.id);
    if (firstTeamIds.length === 0) return;
    setBatchLoading(true);
    try {
      await onBatchSetRegistration(firstTeamIds, true);
    } finally {
      setBatchLoading(false);
    }
  };

  const handleResetRegistration = async () => {
    const registeredIds = registeredPlayers.map((p) => p.id);
    if (registeredIds.length === 0) return;
    setBatchLoading(true);
    try {
      await onBatchSetRegistration(registeredIds, false);
    } finally {
      setBatchLoading(false);
    }
  };

  // ==========================================
  // KOMPETISI EROPA CALCULATIONS & HANDLERS
  // ==========================================
  const euroData = useMemo(
    () => normalizeEuropeanRegistrationData(season.europeanRegistration),
    [season.europeanRegistration]
  );

  const euroEval = useMemo(
    () =>
      evaluateEuropeanRegistration({
        players,
        season,
        allSeasons: seasons,
        ageReferenceDate,
        euroData,
        t,
      }),
    [players, season, seasons, ageReferenceDate, euroData, t]
  );

  const listBPlayerIdSet = useMemo(
    () => new Set(euroEval.listBPlayers.map((item) => item.player.id)),
    [euroEval.listBPlayers]
  );

  const needsDataMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of euroEval.needsDataPlayers) {
      map.set(item.player.id, item.missingFields);
    }
    return map;
  }, [euroEval.needsDataPlayers]);

  const euroDisplayPlayers = useMemo(() => {
    const minVal =
      euroMinAge.trim() !== '' && !isNaN(Number(euroMinAge))
        ? Number(euroMinAge)
        : null;
    const maxVal =
      euroMaxAge.trim() !== '' && !isNaN(Number(euroMaxAge))
        ? Number(euroMaxAge)
        : null;

    const filtered = players.filter((p) => {
      const isListA = Boolean(p.isRegisteredEuropean);
      const isListB = listBPlayerIdSet.has(p.id);
      if (euroFilterReg === 'LIST_A' && !isListA) return false;
      if (euroFilterReg === 'NOT_LIST_A' && isListA) return false;
      if (euroFilterReg === 'LIST_B' && !isListB) return false;
      if (euroFilterCategory !== 'ALL' && p.category !== euroFilterCategory)
        return false;

      if (minVal !== null || maxVal !== null) {
        const resolved = resolvePlayerAge(p, ageReferenceDate);
        if (resolved.age === null) return false;
        if (minVal !== null && resolved.age < minVal) return false;
        if (maxVal !== null && resolved.age > maxVal) return false;
      }

      return true;
    });

    if (euroAgeSort === 'NONE') {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      const ageA = resolvePlayerAge(a, ageReferenceDate).age;
      const ageB = resolvePlayerAge(b, ageReferenceDate).age;

      if (ageA === null && ageB === null) return a.name.localeCompare(b.name);
      if (ageA === null) return 1;
      if (ageB === null) return -1;

      const diff = euroAgeSort === 'ASC' ? ageA - ageB : ageB - ageA;
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [
    players,
    listBPlayerIdSet,
    euroFilterReg,
    euroFilterCategory,
    euroMinAge,
    euroMaxAge,
    euroAgeSort,
    ageReferenceDate,
  ]);

  const visibleEuroPlayers = useMemo(
    () => euroDisplayPlayers.slice(0, euroVisibleCount),
    [euroDisplayPlayers, euroVisibleCount]
  );

  const euroActiveFilterCount =
    (euroFilterReg !== 'ALL' ? 1 : 0) +
    (euroFilterCategory !== 'ALL' ? 1 : 0) +
    (euroMinAge !== '' || euroMaxAge !== '' ? 1 : 0);

  const handleToggleEuroAgeSort = () => {
    setEuroAgeSort((prev) =>
      prev === 'NONE' ? 'ASC' : prev === 'ASC' ? 'DESC' : 'NONE'
    );
  };

  const runEuroAction = async (fn: () => Promise<void>) => {
    setEuroBusy(true);
    setEuroError(null);
    try {
      await fn();
    } catch (err: unknown) {
      setEuroError(formatFirestoreError(err));
    } finally {
      setEuroBusy(false);
    }
  };

  const handleToggleEuroEnabled = async (nextEnabled: boolean) => {
    await runEuroAction(async () => {
      await onUpdateEuropeanRegistration({
        ...euroData,
        enabled: nextEnabled,
      });
    });
  };

  const handleSelectEuroCompetition = async (
    nextCompetition: EuropeanCompetitionId
  ) => {
    if (nextCompetition === euroData.competition) return;
    await runEuroAction(async () => {
      await onUpdateEuropeanRegistration({
        ...euroData,
        competition: nextCompetition,
      });
    });
  };

  const handleSaveEuroRules = async (
    updatedRulesByCompetition: Record<
      EuropeanCompetitionId,
      EuropeanCompetitionRules
    >
  ) => {
    await onUpdateEuropeanRegistration({
      ...euroData,
      rulesByCompetition: updatedRulesByCompetition,
    });
  };

  const handleToggleEuroPlayer = async (
    playerId: string,
    nextChecked: boolean
  ) => {
    await runEuroAction(async () => {
      await onToggleEuropeanRegistration(playerId, nextChecked);
    });
  };

  const handleCopyFromLeague = async () => {
    await runEuroAction(async () => {
      await onCopyLeagueToEuropeanRegistration();
    });
  };

  const handleRegisterAllFirstTeamEuro = async () => {
    const firstTeamIds = players
      .filter((p) => p.category === 'FIRST_TEAM')
      .map((p) => p.id);
    if (firstTeamIds.length === 0) return;
    await runEuroAction(async () => {
      await onBatchSetEuropeanRegistration(firstTeamIds, true);
    });
  };

  const handleResetEuroRegistration = async () => {
    const registeredIds = players
      .filter((p) => p.isRegisteredEuropean)
      .map((p) => p.id);
    if (registeredIds.length === 0) return;
    await runEuroAction(async () => {
      await onBatchSetEuropeanRegistration(registeredIds, false);
    });
  };

  const handleLockInitialList = async () => {
    const initialIds = players
      .filter((p) => p.isRegisteredEuropean)
      .map((p) => p.id);
    await runEuroAction(async () => {
      await onUpdateEuropeanRegistration({
        ...euroData,
        isInitialListLocked: true,
        initialListAPlayerIds: initialIds,
      });
    });
  };

  const handleConfirmUnlockInitialList = async () => {
    await runEuroAction(async () => {
      await onUpdateEuropeanRegistration({
        ...euroData,
        isInitialListLocked: false,
        initialListAPlayerIds: [],
      });
    });
  };

  // ==========================================
  // SHARED BADGE HELPERS
  // ==========================================
  const getPositionBadgeTone = (pos: PlayerPosition): CategoryTone => {
    if (pos === 'GK') return 'warning';
    if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos)) return 'club';
    if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)) return 'success';
    return 'danger';
  };

  const getStatusBadge = (status: PlayerStatus) => {
    switch (status) {
      case 'HGC':
        return <Badge tone="success">{t('squad.statusHgc')}</Badge>;
      case 'HGN':
        return <Badge tone="facilities">{t('squad.statusHgn')}</Badge>;
      case 'EU':
        return <Badge tone="info">{t('squad.statusEu')}</Badge>;
      case 'NON_EU':
        return <Badge tone="events">{t('squad.statusNonEu')}</Badge>;
    }
  };

  const renderDualRegistrationBadges = (player: Player) => {
    const isLiga = Boolean(player.isRegistered);
    const isEropa = Boolean(player.isRegisteredEuropean);

    return (
      <div
        className="inline-flex items-center justify-end gap-[var(--space-4)] flex-wrap"
        onClick={(e) => e.stopPropagation()}
      >
        <span
          title={
            isLiga
              ? t('registration.registeredDomesticTitle')
              : t('registration.unregisteredDomesticTitle')
          }
        >
          <Badge tone={isLiga ? 'success' : 'neutral'} pill>
            {t('registration.leagueBadge')}
          </Badge>
        </span>
        <span
          title={
            isEropa
              ? t('registration.registeredEuroTitle')
              : t('registration.unregisteredEuroTitle')
          }
        >
          <Badge tone={isEropa ? 'info' : 'neutral'} pill>
            {t('registration.europeBadge')}
          </Badge>
        </span>
      </div>
    );
  };

  const renderPlayerAgeCell = (player: Player) => {
    const resolved = resolvePlayerAge(player, ageReferenceDate);
    if (resolved.age === null) {
      return <span className="text-[var(--app-text-muted)]">-</span>;
    }
    if (resolved.source === 'BIRTH_DATE' && resolved.birthDate) {
      return (
        <span
          title={t('squad.birthDateTitle', {
            date: formatBirthDateDisplay(resolved.birthDate),
            iso: resolved.birthDate,
          })}
          onClick={(e) => e.stopPropagation()}
          className="cursor-help border-b border-dotted border-[var(--app-border-strong)] tabular-nums"
        >
          {t('squad.ageValue', { age: resolved.age })}
        </span>
      );
    }
    return (
      <div className="inline-flex items-center gap-1 flex-wrap tabular-nums">
        <span>{t('squad.ageValue', { age: resolved.age })}</span>
        <span className="text-[11px] text-[var(--app-text-muted)]">
          {t('squad.manual')}
        </span>
      </div>
    );
  };

  const getCategoryLabel = (cat: Player['category']) =>
    cat === 'FIRST_TEAM'
      ? t('squad.categoryFirstTeam')
      : cat === 'U21'
      ? t('squad.categoryU21')
      : t('squad.categoryAcademy');

  return (
    <div className="space-y-[var(--space-16)]">
      {/* Compact PageHero */}
      <PageHero
        breadcrumbs={[
          { label: t('squad.breadcrumbRoot') },
          { label: t('navShort.registration') },
          { label: t('header.seasonLabel', { season: season.seasonYear }) },
        ]}
        moduleGroup="squad"
        icon={<Shield className="w-5 h-5" />}
        eyebrow={t('squad.eyebrow', { season: season.seasonYear })}
        title={t('registration.title')}
        subtitle={t('registration.subtitle')}
      />

      {/* Registration KPI summary */}
      <section aria-label={t('registration.kpiSectionAria')}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--space-12)]">
          <StaggerItem index={0}>
            <KpiCard
              accentCategory={
                rules.maxSquad !== null && totalRegistered > rules.maxSquad
                  ? 'danger'
                  : 'squad'
              }
              label={t('registration.kpiRegisteredLeague')}
              numericValue={totalRegistered}
              hint={
                rules.maxSquad !== null
                  ? t('registration.kpiMaxHint', { count: rules.maxSquad })
                  : t('registration.kpiNoMax')
              }
              icon={<Shield className="w-4 h-4" />}
              iconCategory={
                rules.maxSquad !== null && totalRegistered > rules.maxSquad
                  ? 'danger'
                  : 'squad'
              }
            />
          </StaggerItem>

          <StaggerItem index={1}>
            <KpiCard
              accentCategory="club"
              label={t('registration.kpiEuroListA')}
              value={euroData.enabled ? undefined : t('common.inactive')}
              numericValue={euroData.enabled ? euroEval.totalListA : undefined}
              hint={
                euroData.enabled
                  ? t('registration.kpiEuroHint', {
                      competition: t(
                        `european.competitions.${euroEval.competition.toLowerCase()}`
                      ),
                      count: euroEval.listBPlayers.length,
                    })
                  : t('registration.kpiEuroOptional')
              }
              icon={<Trophy className="w-4 h-4" />}
              iconCategory="club"
            />
          </StaggerItem>

          <StaggerItem index={2}>
            <KpiCard
              accentCategory={hasViolations ? 'objectives' : 'success'}
              label={t('registration.kpiHgnHgc')}
              value={`${hgnTotalCount} / ${hgcCount}`}
              hint={t('registration.kpiHgnHgcHint', {
                hgn: rules.minHgn ?? '—',
                hgc: rules.minHgc ?? '—',
              })}
              icon={<Users className="w-4 h-4" />}
              iconCategory={hasViolations ? 'objectives' : 'success'}
            />
          </StaggerItem>
        </div>
      </section>

      {/* Top 2-Path Switcher: Liga Domestik vs Kompetisi Eropa */}
      <Card
        padding="sm"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)]"
      >
        <div className="flex bg-[var(--bg-level-3)] p-[var(--space-4)] rounded-[var(--r)] border border-[var(--app-border)] gap-[var(--space-4)]">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              handleSelectRegistrationPath('DOMESTIC');
            }}
            className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-[var(--space-8)] px-[var(--space-16)] py-[var(--space-8)] rounded-[var(--r)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] font-bold transition-all duration-[var(--dur-fast)] cursor-pointer ${
              registrationPath === 'DOMESTIC'
                ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>{t('registration.pathDomestic')}</span>
            <span
              className={`px-[var(--space-8)] py-[2px] rounded-[var(--pill)] text-[11px] leading-none tabular-nums ${
                registrationPath === 'DOMESTIC'
                  ? 'bg-black/15 text-[var(--club-primary-fg)]'
                  : 'bg-[var(--bg-level-2)] text-[var(--app-text-muted)]'
              }`}
            >
              {totalRegistered}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              handleSelectRegistrationPath('EUROPEAN');
            }}
            className={`flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-[var(--space-8)] px-[var(--space-16)] py-[var(--space-8)] rounded-[var(--r)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] font-bold transition-all duration-[var(--dur-fast)] cursor-pointer ${
              registrationPath === 'EUROPEAN'
                ? 'bg-[var(--club-secondary)] text-[var(--club-secondary-fg)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
            }`}
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span>{t('registration.pathEuropean')}</span>
            <span
              className={`px-[var(--space-8)] py-[2px] rounded-[var(--pill)] text-[11px] leading-none tabular-nums ${
                registrationPath === 'EUROPEAN'
                  ? 'bg-black/15 text-[var(--club-secondary-fg)]'
                  : 'bg-[var(--bg-level-2)] text-[var(--app-text-muted)]'
              }`}
            >
              {euroData.enabled ? euroEval.totalListA : t('common.inactive')}
            </span>
          </button>
        </div>

        <div className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] px-[var(--space-8)] tabular-nums">
          {t('registration.activeSeasonLabel')}{' '}
          <strong className="text-[var(--app-text)]">{season.seasonYear}</strong>
        </div>
      </Card>

      {/* ======================================================
          PATH 1: LIGA DOMESTIK (EXISTING LOGIC PRESERVED)
      ====================================================== */}
      {registrationPath === 'DOMESTIC' ? (
        <div key="domestic" className="app-page-enter space-y-[var(--space-16)]">
          {/* Warning banner when rules are empty */}
          {isRulesEmpty && (
            <AppAlert
              tone="warning"
              icon={<AlertTriangle className="w-5 h-5" />}
              title={t('registration.checkRulesTitle')}
              action={
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={onOpenRulesEditor}
                >
                  {t('registration.setRules')}
                </Button>
              }
            >
              {t('registration.rulesEmptyBody', { season: season.seasonYear })}
            </AppAlert>
          )}

          {/* Red Violation Banner when rules violated */}
          {hasViolations && (
            <AppAlert
              tone="danger"
              icon={<AlertOctagon className="w-5 h-5" />}
              title={t('registration.violationsTitle', {
                count: violations.length,
              })}
            >
              <ul className="mt-[var(--space-4)] space-y-[var(--space-4)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] list-disc pl-[var(--space-16)]">
                {violations.map((v, i) => (
                  <li key={i} className="font-medium">
                    {v}
                  </li>
                ))}
              </ul>
            </AppAlert>
          )}

          {/* Green Compliant Banner when all valid & rules are set */}
          {!isRulesEmpty && !hasViolations && (
            <AppAlert
              tone="success"
              icon={<CheckCircle2 className="w-5 h-5" />}
            >
              <span className="font-semibold">
                {t('registration.compliantDomestic', {
                  season: season.seasonYear,
                })}
              </span>
            </AppAlert>
          )}

          {/* KPI Cards / Metric Summaries with Animated Quota Progress */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--space-12)]">
            <KpiCard
              accentCategory={
                rules.maxSquad && totalRegistered > rules.maxSquad ? 'danger' : 'squad'
              }
              label={t('registration.kpiTotalRegistered')}
              numericValue={totalRegistered}
              suffix={`/ ${rules.maxSquad !== null ? rules.maxSquad : '—'}`}
              progress={
                rules.maxSquad !== null
                  ? {
                      value: totalRegistered,
                      max: rules.maxSquad,
                      tone: totalRegistered > rules.maxSquad ? 'danger' : 'club',
                    }
                  : undefined
              }
              footer={
                <span className="flex items-center justify-between gap-[var(--space-8)] w-full tabular-nums">
                  <span>
                    {t('registration.kpiMin', {
                      value: rules.minSquad !== null ? rules.minSquad : '—',
                    })}
                  </span>
                  {rules.maxSquad && (
                    <span
                      style={{
                        color:
                          totalRegistered > rules.maxSquad
                            ? CATEGORY_TONE_VARS.danger.text
                            : 'var(--club-accent-text)',
                      }}
                      className="font-semibold"
                    >
                      {t('registration.kpiRemainingSlots', {
                        count: Math.max(0, rules.maxSquad - totalRegistered),
                      })}
                    </span>
                  )}
                </span>
              }
            />

            <KpiCard
              accentCategory={
                rules.minHgn && hgnTotalCount < rules.minHgn ? 'objectives' : 'success'
              }
              label={t('registration.kpiHgn')}
              numericValue={hgnTotalCount}
              suffix={t('registration.suffixMin', {
                value: rules.minHgn !== null ? rules.minHgn : '—',
              })}
              progress={
                rules.minHgn !== null && rules.minHgn > 0
                  ? {
                      value: hgnTotalCount,
                      max: rules.minHgn,
                      tone: hgnTotalCount < rules.minHgn ? 'warning' : 'success',
                    }
                  : undefined
              }
              footer={t('registration.kpiHgnFooter', { count: hgcCount })}
            />

            <KpiCard
              accentCategory={
                rules.minHgc && hgcCount < rules.minHgc ? 'objectives' : 'success'
              }
              label={t('registration.kpiHgc')}
              numericValue={hgcCount}
              suffix={t('registration.suffixMin', {
                value: rules.minHgc !== null ? rules.minHgc : '—',
              })}
              progress={
                rules.minHgc !== null && rules.minHgc > 0
                  ? {
                      value: hgcCount,
                      max: rules.minHgc,
                      tone: hgcCount < rules.minHgc ? 'warning' : 'success',
                    }
                  : undefined
              }
              footer={t('registration.kpiHgcFooter')}
            />

            <KpiCard
              accentCategory={
                rules.maxNonEu && nonEuCount > rules.maxNonEu ? 'danger' : 'info'
              }
              label={t('registration.kpiNonEu')}
              numericValue={nonEuCount}
              suffix={t('registration.suffixMax', {
                value:
                  rules.maxNonEu !== null
                    ? rules.maxNonEu
                    : t('registration.free'),
              })}
              progress={
                rules.maxNonEu !== null && rules.maxNonEu > 0
                  ? {
                      value: nonEuCount,
                      max: rules.maxNonEu,
                      tone: nonEuCount > rules.maxNonEu ? 'danger' : 'info',
                    }
                  : undefined
              }
              footer={
                rules.maxNonEu !== null
                  ? t('registration.kpiRemainingQuota', {
                      count: Math.max(0, rules.maxNonEu - nonEuCount),
                    })
                  : t('registration.unlimited')
              }
            />
          </div>

          {/* Action and Filter Controls */}
          <Card padding="md" className="space-y-[var(--space-12)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)]">
              {/* Quick Registration Toggles */}
              <div className="flex flex-wrap items-center gap-[var(--space-8)]">
                <Button
                  type="button"
                  variant="neutral"
                  size="sm"
                  disabled={batchLoading}
                  onClick={handleRegisterAllFirstTeam}
                >
                  {t('registration.registerAllFirstTeam')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={batchLoading}
                  onClick={handleResetRegistration}
                >
                  {t('registration.resetAllChecks')}
                </Button>
              </div>

              {/* Edit Rules Button */}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                interactiveLift={false}
                onClick={onOpenRulesEditor}
                className="text-[var(--club-accent-text)] font-bold self-start sm:self-auto"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{t('registration.editLeagueRules')}</span>
              </Button>
            </div>

            {/* Filter bars */}
            <div className="flex flex-wrap items-center justify-between gap-[var(--space-8)] pt-[var(--space-12)] border-t border-[var(--app-border)] text-[length:var(--fs-xs)]">
              <ResponsiveFilterControls
                activeFilterCount={domesticActiveFilterCount}
                onResetFilters={() => {
                  setFilterRegistration('ALL');
                  setFilterCategory('ALL');
                  setMinAgeFilter('');
                  setMaxAgeFilter('');
                  setDomesticVisibleCount(30);
                }}
              >
                <span className="text-[var(--app-text-muted)] flex items-center gap-[var(--space-4)] font-medium">
                  <Filter className="w-3.5 h-3.5" />
                  {t('registration.showLabel')}
                </span>

                {/* Status Reg Filter */}
                <div className="flex flex-wrap bg-[var(--bg-level-3)] p-[var(--space-4)] rounded-[var(--r)] border border-[var(--app-border)] gap-[var(--space-4)] w-full md:w-auto">
                  {[
                    { id: 'ALL', label: t('registration.filterAllCount', { count: players.length }) },
                    { id: 'REGISTERED', label: t('registration.filterRegisteredCount', { count: totalRegistered }) },
                    {
                      id: 'UNREGISTERED',
                      label: t('registration.filterUnregisteredCount', {
                        count: players.length - totalRegistered,
                      }),
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setFilterRegistration(
                          opt.id as 'ALL' | 'REGISTERED' | 'UNREGISTERED'
                        );
                        setDomesticVisibleCount(30);
                      }}
                      className={`min-h-[36px] flex-1 md:flex-initial px-[var(--space-12)] py-[var(--space-4)] rounded-[var(--r)] text-[length:var(--fs-xs)] font-semibold transition-all duration-[var(--dur-fast)] cursor-pointer tabular-nums ${
                        filterRegistration === opt.id
                          ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] font-bold shadow-[var(--shadow-sm)]'
                          : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Category Filter */}
                <select
                  value={filterCategory}
                  onChange={(e) => {
                    setFilterCategory(e.target.value);
                    setDomesticVisibleCount(30);
                  }}
                  className={`${APP_SELECT_CLS} w-full md:w-auto`}
                >
                  <option value="ALL">{t('registration.allCategories')}</option>
                  <option value="FIRST_TEAM">{t('squad.categoryFirstTeam')}</option>
                  <option value="U21">U21</option>
                  <option value="ACADEMY">{t('squad.categoryAcademy')}</option>
                </select>

                {/* Age Range Filter */}
                <div className="min-h-[44px] sm:min-h-[40px] flex items-center gap-[var(--space-8)] bg-[var(--bg-level-3)] border border-[var(--app-border)] rounded-[var(--r)] px-[var(--space-12)] py-[var(--space-4)] w-full md:w-auto">
                  <span className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)]">{t('registration.ageLabel')}</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="99"
                    size="sm"
                    value={minAgeFilter}
                    onChange={(e) => {
                      setMinAgeFilter(e.target.value);
                      setDomesticVisibleCount(30);
                    }}
                    placeholder={t('registration.minPlaceholder')}
                    containerClassName="w-16"
                    className="!min-h-[32px] !bg-[var(--bg-level-2)] text-center tabular-nums"
                  />
                  <span className="text-[var(--app-text-muted)]">–</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="99"
                    size="sm"
                    value={maxAgeFilter}
                    onChange={(e) => {
                      setMaxAgeFilter(e.target.value);
                      setDomesticVisibleCount(30);
                    }}
                    placeholder={t('registration.maxPlaceholder')}
                    containerClassName="w-16"
                    className="!min-h-[32px] !bg-[var(--bg-level-2)] text-center tabular-nums"
                  />
                  {(minAgeFilter !== '' || maxAgeFilter !== '') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      interactiveLift={false}
                      onClick={() => {
                        setMinAgeFilter('');
                        setMaxAgeFilter('');
                      }}
                      className="!min-h-[32px] !px-[var(--space-8)] text-[var(--club-accent-text)] font-semibold"
                    >
                      {t('common.reset')}
                    </Button>
                  )}
                </div>
              </ResponsiveFilterControls>

              <div className="flex items-center gap-[var(--space-8)] shrink-0">
                <TableDensityControl
                  density={domesticDensity.density}
                  onChange={domesticDensity.setDensity}
                />
                <ColumnVisibilityControl
                  columns={domesticColumns}
                  isVisible={domesticCols.isVisible}
                  onToggle={domesticCols.toggleColumn}
                  onReset={domesticCols.resetColumns}
                  hiddenCount={domesticCols.hiddenCount}
                />
              </div>
            </div>
          </Card>

          {/* Interactive Registration Player Table (Desktop) + Card List (Mobile) */}
          <Card padding="none" className="overflow-hidden">
            {displayPlayers.length === 0 ? (
              <div className="p-[var(--space-16)]">
                <EmptyState
                  variant="inline"
                  tone="neutral"
                  icon={<Users className="w-6 h-6" />}
                  title={t('registration.noPlayersTitle')}
                  description={t('registration.noPlayersDomesticDesc')}
                />
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <ScrollableTableContainer className="hidden md:block">
                  <table className="w-full text-left text-[length:var(--fs-sm)]">
                    <thead className="bg-[var(--bg-level-3)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[length:var(--fs-xs)]">
                      <tr>
                        <th className="py-[var(--space-12)] px-[var(--space-16)] w-14 text-center font-semibold">{t('registration.columns.list')}</th>
                        <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">{t('squad.columns.name')}</th>
                        {domesticCols.isVisible('position') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">{t('squad.columns.position')}</th>}
                        {domesticCols.isVisible('category') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">{t('squad.columns.category')}</th>}
                        {domesticCols.isVisible('nationality') && <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">{t('squad.columns.nationality')}</th>}
                        {domesticCols.isVisible('age') && (
                          <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">
                            <button
                              type="button"
                              onClick={handleToggleAgeSort}
                              title={t('registration.sortByAge')}
                              className="inline-flex items-center gap-[var(--space-4)] uppercase tracking-wider hover:text-[var(--app-text)] transition-colors duration-[var(--dur-fast)] cursor-pointer"
                            >
                              <span>{t('squad.columns.age')}</span>
                              {ageSort === 'ASC' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                              ) : ageSort === 'DESC' ? (
                                <ArrowDown className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                              ) : (
                                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                              )}
                            </button>
                          </th>
                        )}
                        {domesticCols.isVisible('status') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">{t('squad.columns.status')}</th>}
                        {domesticCols.isVisible('dualStatus') && (
                          <th className="py-[var(--space-12)] px-[var(--space-16)] text-right font-semibold">{t('registration.columns.registrationStatus')}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                      {visibleDomesticPlayers.map((player) => {
                        const rowPadCls = domesticDensity.isCompact ? 'py-[var(--space-8)]' : 'py-[var(--space-12)]';
                        return (
                          <tr
                            key={player.id}
                            onClick={() => onToggleRegistration(player.id, !player.isRegistered)}
                            className={`cursor-pointer transition-colors duration-[var(--dur-fast)] ${
                              player.isRegistered
                                ? 'bg-[var(--club-primary-soft)] hover:bg-[var(--app-surface-hover)]'
                                : 'hover:bg-[var(--app-surface-hover)]'
                            }`}
                          >
                            <td className={`${rowPadCls} px-[var(--space-16)] text-center`}>
                              <button
                                type="button"
                                aria-label={
                                  player.isRegistered
                                    ? t('registration.unregisterAria', { name: player.name })
                                    : t('registration.registerAria', { name: player.name })
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleRegistration(player.id, !player.isRegistered);
                                }}
                                className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-[var(--r)] transition-colors duration-[var(--dur-fast)] cursor-pointer ${
                                  player.isRegistered
                                    ? 'text-[var(--club-accent-text)]'
                                    : 'text-[var(--app-text-muted)]'
                                }`}
                              >
                                {player.isRegistered ? (
                                  <CheckSquare className="w-5 h-5" />
                                ) : (
                                  <Square className="w-5 h-5" />
                                )}
                              </button>
                            </td>
                            <td className={`${rowPadCls} px-[var(--space-16)] font-semibold text-[var(--app-text)]`}>
                              <div className="flex items-center gap-[var(--space-8)] flex-wrap">
                                <PlayerAvatar name={player.name} size={domesticDensity.isCompact ? 'xs' : 'sm'} />
                                <span className="truncate max-w-[200px]" title={player.name}>
                                  {player.name}
                                </span>
                                <PlayerNameBadges
                                  player={player}
                                  currentSeason={season}
                                  allSeasons={seasons}
                                />
                              </div>
                            </td>
                            {domesticCols.isVisible('position') && (
                              <td className={`${rowPadCls} px-[var(--space-12)]`}>
                                <Badge tone={getPositionBadgeTone(player.position)}>
                                  {player.position}
                                </Badge>
                              </td>
                            )}
                            {domesticCols.isVisible('category') && (
                              <td className={`${rowPadCls} px-[var(--space-12)]`}>
                                <span className="text-[var(--app-text-muted)] text-[length:var(--fs-xs)]">
                                  {getCategoryLabel(player.category)}
                                </span>
                              </td>
                            )}
                            {domesticCols.isVisible('nationality') && (
                              <td className={`${rowPadCls} px-[var(--space-16)] text-[var(--app-text-secondary)]`}>
                                {player.nationality}
                              </td>
                            )}
                            {domesticCols.isVisible('age') && (
                              <td className={`${rowPadCls} px-[var(--space-12)] text-[var(--app-text)] font-medium`}>
                                {renderPlayerAgeCell(player)}
                              </td>
                            )}
                            {domesticCols.isVisible('status') && (
                              <td className={`${rowPadCls} px-[var(--space-12)]`}>{getStatusBadge(player.status)}</td>
                            )}
                            {domesticCols.isVisible('dualStatus') && (
                              <td className={`${rowPadCls} px-[var(--space-16)] text-right`}>
                                {renderDualRegistrationBadges(player)}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </ScrollableTableContainer>

                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-[var(--app-border)]">
                  {visibleDomesticPlayers.map((player, idx) => (
                    <StaggerItem key={player.id} index={idx}>
                      <div
                        onClick={() => onToggleRegistration(player.id, !player.isRegistered)}
                        className={`p-[var(--space-12)] flex items-start gap-[var(--space-12)] cursor-pointer transition-colors duration-[var(--dur-fast)] ${
                          player.isRegistered
                            ? 'bg-[var(--club-primary-soft)]'
                            : 'hover:bg-[var(--bg-level-3)]'
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={
                            player.isRegistered
                              ? t('registration.unregisterAria', { name: player.name })
                              : t('registration.registerAria', { name: player.name })
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleRegistration(player.id, !player.isRegistered);
                          }}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--r)] shrink-0 cursor-pointer ${
                            player.isRegistered
                              ? 'text-[var(--club-accent-text)]'
                              : 'text-[var(--app-text-muted)]'
                          }`}
                        >
                          {player.isRegistered ? (
                            <CheckSquare className="w-5 h-5" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1 space-y-[var(--space-4)]">
                          <div className="flex items-center gap-[var(--space-8)] min-w-0">
                            <PlayerAvatar name={player.name} size="xs" />
                            <Badge tone={getPositionBadgeTone(player.position)}>
                              {player.position}
                            </Badge>
                            <span
                              className="font-bold text-[length:var(--fs-sm)] text-[var(--app-text)] truncate"
                              title={player.name}
                            >
                              {player.name}
                            </span>
                          </div>
                          <PlayerNameBadges
                            player={player}
                            currentSeason={season}
                            allSeasons={seasons}
                          />

                          <div className="flex flex-wrap items-center gap-x-[var(--space-8)] gap-y-[2px] text-[length:var(--fs-xs)] text-[var(--app-text-muted)] tabular-nums">
                            <span>{getCategoryLabel(player.category)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{player.nationality}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--app-text-secondary)]">
                              {renderPlayerAgeCell(player)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-[var(--space-8)] pt-[var(--space-4)]">
                            {getStatusBadge(player.status)}
                            {renderDualRegistrationBadges(player)}
                          </div>
                        </div>
                      </div>
                    </StaggerItem>
                  ))}
                </div>

                <LoadMoreControls
                  totalCount={displayPlayers.length}
                  visibleCount={domesticVisibleCount}
                  step={30}
                  onLoadMore={setDomesticVisibleCount}
                  itemLabel={t('squad.itemLabelPlayers')}
                />
              </>
            )}
          </Card>

          {rules.notes && (
            <Card
              padding="md"
              className="text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] text-[var(--app-text-secondary)] flex items-start gap-[var(--space-8)]"
            >
              <Info className="w-4 h-4 text-[var(--club-accent-text)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--app-text)]">{t('registration.leagueNotesLabel')} </span>
                <span>{rules.notes}</span>
              </div>
            </Card>
          )}
        </div>
      ) : (
        /* ======================================================
           PATH 2: KOMPETISI EROPA (OPTIONAL PER SEASON)
        ====================================================== */
        <div key="european" className="app-page-enter space-y-[var(--space-16)]">
          {euroError && (
            <AppAlert
              tone="danger"
              icon={<AlertCircle className="w-4 h-4" />}
              title={t('registration.euroSaveErrorTitle')}
            >
              <span className="font-mono text-[length:var(--fs-xs)] break-words block">
                {euroError}
              </span>
            </AppAlert>
          )}

          {!euroData.enabled ? (
            /* Disabled state: brief explanation + turn-on button */
            <EmptyState
              icon={<Trophy className="w-6 h-6" />}
              title={t('registration.euroDisabledTitle')}
              description={t('registration.euroDisabledDescription', {
                season: season.seasonYear,
              })}
              className="max-w-2xl mx-auto my-[var(--space-16)]"
              action={
                <Button
                  type="button"
                  variant="primary"
                  disabled={euroBusy}
                  onClick={() => handleToggleEuroEnabled(true)}
                >
                  <Trophy className="w-4 h-4" />
                  <span>{t('registration.euroToggleLabel')}</span>
                </Button>
              }
            />
          ) : (
            /* Enabled state */
            <div className="space-y-[var(--space-16)]">
              {/* Top Warning Banner */}
              <AppAlert
                tone="warning"
                icon={<AlertTriangle className="w-5 h-5" />}
                title={t('registration.euroCheckRulesTitle')}
                action={
                  <Button
                    type="button"
                    variant="neutral"
                    size="sm"
                    onClick={() => setIsEuroRulesModalOpen(true)}
                  >
                    {t('registration.editCompetitionRules')}
                  </Button>
                }
              >
                {t('registration.euroRulesBody')}
              </AppAlert>

              {/* Toggle & Competition Selector Card */}
              <Card
                padding="md"
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--space-16)]"
              >
                <Toggle
                  checked={euroData.enabled}
                  disabled={euroBusy}
                  onChange={(next) => handleToggleEuroEnabled(next)}
                  label={t('registration.euroToggleLabel')}
                  description={t('registration.euroToggleDescription', {
                    season: season.seasonYear,
                  })}
                />

                <div className="flex flex-wrap items-center gap-[var(--space-4)] bg-[var(--bg-level-3)] p-[var(--space-4)] rounded-[var(--r)] border border-[var(--app-border)]">
                  {COMPETITION_OPTIONS.map((comp) => (
                    <button
                      key={comp}
                      type="button"
                      disabled={euroBusy}
                      onClick={() => handleSelectEuroCompetition(comp)}
                      className={`min-h-[40px] sm:min-h-[34px] px-[var(--space-12)] py-[var(--space-4)] rounded-[var(--r)] text-[length:var(--fs-xs)] font-semibold transition-all duration-[var(--dur-fast)] cursor-pointer disabled:opacity-50 ${
                        euroData.competition === comp
                          ? 'bg-[var(--club-secondary)] text-[var(--club-secondary-fg)] font-bold shadow-[var(--shadow-sm)]'
                          : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {competitionLabel(comp)}
                    </button>
                  ))}
                </div>
              </Card>

              {/* Red Violation Banner */}
              {euroEval.hasViolations && (
                <AppAlert
                  tone="danger"
                  icon={<AlertOctagon className="w-5 h-5" />}
                  title={t('registration.euroViolationsTitle', {
                    competition: competitionLabel(euroEval.competition),
                    count: euroEval.violations.length,
                  })}
                >
                  <ul className="mt-[var(--space-4)] space-y-[var(--space-4)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] list-disc pl-[var(--space-16)]">
                    {euroEval.violations.map((v, i) => (
                      <li key={i} className="font-medium">
                        {v}
                      </li>
                    ))}
                  </ul>
                </AppAlert>
              )}

              {/* Green Compliant Banner */}
              {!euroEval.hasViolations && (
                <AppAlert
                  tone="success"
                  icon={<CheckCircle2 className="w-5 h-5" />}
                >
                  <span className="font-semibold">
                    {t('registration.euroCompliant', {
                      competition: competitionLabel(euroEval.competition),
                      season: season.seasonYear,
                    })}
                  </span>
                </AppAlert>
              )}

              {/* Reduction Note when effectiveMaxListA shrunk due to local shortfall */}
              {euroEval.reductionNote && (
                <AppAlert
                  tone="info"
                  icon={<Info className="w-4 h-4" />}
                >
                  <span>{euroEval.reductionNote}</span>
                </AppAlert>
              )}

              {/* KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[var(--space-12)]">
                <KpiCard
                  accentCategory={
                    euroEval.effectiveMaxListA !== null &&
                    euroEval.totalListA > euroEval.effectiveMaxListA
                      ? 'danger'
                      : 'club'
                  }
                  label={t('registration.kpiListARegistered')}
                  numericValue={euroEval.totalListA}
                  suffix={`/ ${euroEval.effectiveMaxListA !== null ? euroEval.effectiveMaxListA : '—'}`}
                  footer={
                    euroEval.effectiveMaxListA !== null ? (
                      <span className="tabular-nums">
                        {t('registration.kpiRemainingSlots', {
                          count: Math.max(
                            0,
                            euroEval.effectiveMaxListA - euroEval.totalListA
                          ),
                        })}
                        {euroEval.reductionNote && euroEval.baseMaxListA !== null
                          ? t('registration.kpiInitialMax', {
                              base: euroEval.baseMaxListA,
                              shortfall: euroEval.localShortfall,
                            })
                          : ''}
                      </span>
                    ) : undefined
                  }
                />

                <KpiCard
                  accentCategory={
                    euroEval.rules.minLocal !== null &&
                    euroEval.localCount < euroEval.rules.minLocal
                      ? euroEval.rules.reduceMaxWhenLocalShort
                        ? 'objectives'
                        : 'danger'
                      : 'success'
                  }
                  label={t('registration.kpiLocalPlayers')}
                  numericValue={euroEval.localCount}
                  suffix={t('registration.suffixMin', {
                    value:
                      euroEval.rules.minLocal !== null
                        ? euroEval.rules.minLocal
                        : '—',
                  })}
                  footer={t('registration.kpiLocalFooter', {
                    hgn: euroEval.hgnOnlyCount,
                    hgc: euroEval.hgcCount,
                  })}
                />

                <KpiCard
                  accentCategory={
                    euroEval.rules.minClubTrained !== null &&
                    euroEval.hgcCount < euroEval.rules.minClubTrained
                      ? 'danger'
                      : 'success'
                  }
                  label={t('registration.kpiHgc')}
                  numericValue={euroEval.hgcCount}
                  suffix={t('registration.suffixMin', {
                    value:
                      euroEval.rules.minClubTrained !== null
                        ? euroEval.rules.minClubTrained
                        : '—',
                  })}
                  footer={t('registration.kpiHgcListAFooter')}
                />

                <KpiCard
                  accentCategory={
                    euroEval.rules.minGkListA !== null &&
                    euroEval.gkListA < euroEval.rules.minGkListA
                      ? 'danger'
                      : 'info'
                  }
                  label={t('registration.kpiGk')}
                  numericValue={euroEval.gkListA}
                  suffix={t('registration.suffixGkA', {
                    value: euroEval.rules.minGkListA ?? '—',
                  })}
                  footer={t('registration.kpiGkFooter', {
                    total: euroEval.gkTotal,
                    min: euroEval.rules.minGkTotal ?? '—',
                    listB: euroEval.gkListB,
                  })}
                />

                <KpiCard
                  accentCategory={
                    euroEval.rules.maxNonEu !== null &&
                    euroEval.nonEuCount > euroEval.rules.maxNonEu
                      ? 'danger'
                      : 'neutral'
                  }
                  label={t('registration.kpiNonEuListA')}
                  numericValue={euroEval.nonEuCount}
                  suffix={t('registration.suffixMax', {
                    value:
                      euroEval.rules.maxNonEu !== null
                        ? euroEval.rules.maxNonEu
                        : t('registration.free'),
                  })}
                  footer={
                    euroEval.rules.maxNonEu !== null
                      ? t('registration.kpiRemainingQuota', {
                          count: Math.max(
                            0,
                            euroEval.rules.maxNonEu - euroEval.nonEuCount
                          ),
                        })
                      : t('registration.unlimited')
                  }
                  className="sm:col-span-2 lg:col-span-1"
                />
              </div>

              {/* Knockout Addition Window (Jendela Tambahan Fase Gugur) */}
              <Card
                padding="md"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)]"
              >
                <div className="flex items-start gap-[var(--space-12)]">
                  <div
                    style={
                      euroEval.isInitialListLocked
                        ? euroEval.addedCount > euroEval.rules.maxKnockoutAdditions
                          ? {
                              backgroundColor: CATEGORY_TONE_VARS.danger.soft,
                              borderColor: CATEGORY_TONE_VARS.danger.border,
                              color: CATEGORY_TONE_VARS.danger.text,
                            }
                          : {
                              backgroundColor: 'var(--club-secondary-soft)',
                              borderColor: 'var(--club-secondary-border)',
                              color: 'var(--club-secondary-text)',
                            }
                        : {
                            backgroundColor: 'var(--bg-level-3)',
                            borderColor: 'var(--app-border)',
                            color: 'var(--app-text-muted)',
                          }
                    }
                    className="p-[var(--space-8)] rounded-[var(--r)] border shrink-0"
                  >
                    {euroEval.isInitialListLocked ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <Unlock className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-[var(--space-8)] flex-wrap">
                      <h3 className="text-[length:var(--fs-sm)] font-bold text-[var(--app-text)]">
                        {t('registration.knockoutTitle')}
                      </h3>
                      {euroEval.isInitialListLocked && (
                        <Badge
                          tone={
                            euroEval.addedCount > euroEval.rules.maxKnockoutAdditions
                              ? 'danger'
                              : 'info'
                          }
                          pill
                        >
                          {t('registration.knockoutBadge', {
                            added: euroEval.addedCount,
                            max: euroEval.rules.maxKnockoutAdditions,
                          })}
                        </Badge>
                      )}
                    </div>
                    {!euroEval.isInitialListLocked ? (
                      <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] mt-[var(--space-4)] leading-relaxed tabular-nums">
                        {t('registration.knockoutLockHint', {
                          total: euroEval.totalListA,
                          max: euroEval.rules.maxKnockoutAdditions,
                        })}
                      </p>
                    ) : (
                      <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] mt-[var(--space-4)] leading-relaxed tabular-nums">
                        {t('registration.knockoutLocked', {
                          count: euroData.initialListAPlayerIds.length,
                        })}{' '}
                        {euroEval.addedCount > euroEval.rules.maxKnockoutAdditions ? (
                          <span
                            style={{ color: CATEGORY_TONE_VARS.danger.text }}
                            className="font-semibold"
                          >
                            {t('registration.knockoutExceeds', {
                              count:
                                euroEval.addedCount -
                                euroEval.rules.maxKnockoutAdditions,
                            })}
                          </span>
                        ) : (
                          <span>
                            {t('registration.knockoutRemainingPrefix')}{' '}
                            <strong className="text-[var(--club-secondary-text)]">
                              {Math.max(
                                0,
                                euroEval.rules.maxKnockoutAdditions - euroEval.addedCount
                              )}
                            </strong>{' '}
                            {t('registration.knockoutRemainingSuffix')}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {!euroEval.isInitialListLocked ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={euroBusy}
                      onClick={handleLockInitialList}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{t('registration.lockInitialList')}</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      disabled={euroBusy}
                      onClick={() => setIsUnlockConfirmOpen(true)}
                    >
                      <Unlock
                        className="w-3.5 h-3.5"
                        style={{ color: CATEGORY_TONE_VARS.warning.text }}
                      />
                      <span>{t('registration.unlockList')}</span>
                    </Button>
                  )}
                </div>
              </Card>

              {/* Batch Actions & Filters for List A */}
              <Card padding="md" className="space-y-[var(--space-12)]">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--space-12)]">
                  <div className="flex flex-wrap items-center gap-[var(--space-8)]">
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      disabled={euroBusy}
                      onClick={handleCopyFromLeague}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t('registration.copyFromLeague')}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="neutral"
                      size="sm"
                      disabled={euroBusy}
                      onClick={handleRegisterAllFirstTeamEuro}
                    >
                      {t('registration.registerAllFirstTeamEuro')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={euroBusy}
                      onClick={handleResetEuroRegistration}
                    >
                      {t('registration.resetChecks')}
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    interactiveLift={false}
                    onClick={() => setIsEuroRulesModalOpen(true)}
                    className="text-[var(--club-secondary-text)] font-bold self-start lg:self-auto"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>
                      {t('registration.editRulesForCompetition', {
                        competition: competitionLabel(euroEval.competition),
                      })}
                    </span>
                  </Button>
                </div>

                {/* Filter bars */}
                <div className="flex flex-wrap items-center justify-between gap-[var(--space-8)] pt-[var(--space-12)] border-t border-[var(--app-border)] text-[length:var(--fs-xs)]">
                  <ResponsiveFilterControls
                    activeFilterCount={euroActiveFilterCount}
                    onResetFilters={() => {
                      setEuroFilterReg('ALL');
                      setEuroFilterCategory('ALL');
                      setEuroMinAge('');
                      setEuroMaxAge('');
                      setEuroVisibleCount(30);
                    }}
                  >
                    <span className="text-[var(--app-text-muted)] flex items-center gap-[var(--space-4)] font-medium">
                      <Filter className="w-3.5 h-3.5" />
                      Tampilkan:
                    </span>

                    <div className="flex flex-wrap bg-[var(--bg-level-3)] p-[var(--space-4)] rounded-[var(--r)] border border-[var(--app-border)] gap-[var(--space-4)] w-full md:w-auto">
                      {[
                        { id: 'ALL', label: t('registration.filterAllCount', { count: players.length }) },
                        { id: 'LIST_A', label: t('registration.filterListACount', { count: euroEval.totalListA }) },
                        {
                          id: 'NOT_LIST_A',
                          label: t('registration.filterNotListACount', {
                            count: players.length - euroEval.totalListA,
                          }),
                        },
                        {
                          id: 'LIST_B',
                          label: t('registration.filterListBCount', {
                            count: euroEval.listBPlayers.length,
                          }),
                        },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setEuroFilterReg(
                              opt.id as 'ALL' | 'LIST_A' | 'NOT_LIST_A' | 'LIST_B'
                            );
                            setEuroVisibleCount(30);
                          }}
                          className={`min-h-[36px] px-[var(--space-12)] py-[var(--space-4)] rounded-[var(--r)] text-[length:var(--fs-xs)] font-semibold transition-all duration-[var(--dur-fast)] cursor-pointer tabular-nums ${
                            euroFilterReg === opt.id
                              ? 'bg-[var(--club-secondary)] text-[var(--club-secondary-fg)] font-bold shadow-[var(--shadow-sm)]'
                              : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={euroFilterCategory}
                      onChange={(e) => {
                        setEuroFilterCategory(e.target.value);
                        setEuroVisibleCount(30);
                      }}
                      className={`${APP_SELECT_CLS} w-full md:w-auto`}
                    >
                      <option value="ALL">{t('registration.allCategories')}</option>
                      <option value="FIRST_TEAM">{t('squad.categoryFirstTeam')}</option>
                      <option value="U21">U21</option>
                      <option value="ACADEMY">{t('squad.categoryAcademy')}</option>
                    </select>

                    <div className="min-h-[44px] sm:min-h-[40px] flex items-center gap-[var(--space-8)] bg-[var(--bg-level-3)] border border-[var(--app-border)] rounded-[var(--r)] px-[var(--space-12)] py-[var(--space-4)] w-full md:w-auto">
                      <span className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)]">{t('registration.ageLabel')}</span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="99"
                        size="sm"
                        value={euroMinAge}
                        onChange={(e) => {
                          setEuroMinAge(e.target.value);
                          setEuroVisibleCount(30);
                        }}
                        placeholder={t('registration.minPlaceholder')}
                        containerClassName="w-16"
                        className="!min-h-[32px] !bg-[var(--bg-level-2)] text-center tabular-nums"
                      />
                      <span className="text-[var(--app-text-muted)]">–</span>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="99"
                        size="sm"
                        value={euroMaxAge}
                        onChange={(e) => {
                          setEuroMaxAge(e.target.value);
                          setEuroVisibleCount(30);
                        }}
                        placeholder={t('registration.maxPlaceholder')}
                        containerClassName="w-16"
                        className="!min-h-[32px] !bg-[var(--bg-level-2)] text-center tabular-nums"
                      />
                      {(euroMinAge !== '' || euroMaxAge !== '') && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          interactiveLift={false}
                          onClick={() => {
                            setEuroMinAge('');
                            setEuroMaxAge('');
                          }}
                          className="!min-h-[32px] !px-[var(--space-8)] text-[var(--club-secondary-text)] font-semibold"
                        >
                          {t('common.reset')}
                        </Button>
                      )}
                    </div>
                  </ResponsiveFilterControls>

                  <div className="flex items-center gap-[var(--space-8)] shrink-0">
                    <TableDensityControl
                      density={euroADensity.density}
                      onChange={euroADensity.setDensity}
                    />
                    <ColumnVisibilityControl
                      columns={euroAColumns}
                      isVisible={euroACols.isVisible}
                      onToggle={euroACols.toggleColumn}
                      onReset={euroACols.resetColumns}
                      hiddenCount={euroACols.hiddenCount}
                    />
                  </div>
                </div>
              </Card>

              {/* Interactive List A Registration Table (Desktop) + Card List (Mobile) */}
              <Card padding="none" className="overflow-hidden">
                <div className="px-[var(--space-16)] py-[var(--space-12)] border-b border-[var(--app-border)] bg-[var(--bg-level-3)]">
                  <SectionHeader
                    title={t('registration.listASectionTitle', {
                      competition: competitionLabel(euroEval.competition),
                    })}
                    subtitle={t('registration.listASectionSubtitle')}
                  />
                </div>

                {euroDisplayPlayers.length === 0 ? (
                  <div className="p-[var(--space-16)]">
                    <EmptyState
                      variant="inline"
                      tone="neutral"
                      icon={<Users className="w-6 h-6" />}
                      title={t('registration.noPlayersTitle')}
                      description={t('registration.noPlayersEuroDesc')}
                    />
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <ScrollableTableContainer className="hidden md:block">
                      <table className="w-full text-left text-[length:var(--fs-sm)]">
                        <thead className="bg-[var(--bg-level-3)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[length:var(--fs-xs)]">
                          <tr>
                            <th className="py-[var(--space-12)] px-[var(--space-16)] w-16 text-center font-semibold">{t('registration.columns.listA')}</th>
                            <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">{t('squad.columns.name')}</th>
                            {euroACols.isVisible('position') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">{t('squad.columns.position')}</th>}
                            {euroACols.isVisible('category') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">{t('squad.columns.category')}</th>}
                            {euroACols.isVisible('nationality') && <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">{t('squad.columns.nationality')}</th>}
                            {euroACols.isVisible('age') && (
                              <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">
                                <button
                                  type="button"
                                  onClick={handleToggleEuroAgeSort}
                                  title={t('registration.sortByAge')}
                                  className="inline-flex items-center gap-[var(--space-4)] uppercase tracking-wider hover:text-[var(--app-text)] transition-colors duration-[var(--dur-fast)] cursor-pointer"
                                >
                                  <span>{t('squad.columns.age')}</span>
                                  {euroAgeSort === 'ASC' ? (
                                    <ArrowUp className="w-3.5 h-3.5 text-[var(--club-secondary-text)]" />
                                  ) : euroAgeSort === 'DESC' ? (
                                    <ArrowDown className="w-3.5 h-3.5 text-[var(--club-secondary-text)]" />
                                  ) : (
                                    <ArrowUpDown className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                                  )}
                                </button>
                              </th>
                            )}
                            {euroACols.isVisible('status') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">{t('squad.columns.status')}</th>}
                            {euroACols.isVisible('dualStatus') && (
                              <th className="py-[var(--space-12)] px-[var(--space-16)] text-right font-semibold">{t('registration.columns.registrationStatus')}</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                          {visibleEuroPlayers.map((player) => {
                            const isChecked = Boolean(player.isRegisteredEuropean);
                            const isAdded = euroEval.addedPlayerIdSet.has(player.id);
                            const isListB = listBPlayerIdSet.has(player.id);
                            const missingFields = needsDataMap.get(player.id);
                            const rowPadCls = euroADensity.isCompact ? 'py-[var(--space-8)]' : 'py-[var(--space-12)]';

                            return (
                              <tr
                                key={player.id}
                                onClick={() =>
                                  !euroBusy && handleToggleEuroPlayer(player.id, !isChecked)
                                }
                                className={`cursor-pointer transition-colors duration-[var(--dur-fast)] ${
                                  isChecked
                                    ? 'bg-[var(--club-secondary-soft)] hover:bg-[var(--app-surface-hover)]'
                                    : 'hover:bg-[var(--app-surface-hover)]'
                                }`}
                              >
                                <td className={`${rowPadCls} px-[var(--space-16)] text-center`}>
                                  <button
                                    type="button"
                                    disabled={euroBusy}
                                    aria-label={
                                      isChecked
                                        ? t('registration.removeFromListAAria', { name: player.name })
                                        : t('registration.addToListAAria', { name: player.name })
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleEuroPlayer(player.id, !isChecked);
                                    }}
                                    className={`min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-[var(--r)] transition-colors duration-[var(--dur-fast)] cursor-pointer ${
                                      isChecked
                                        ? 'text-[var(--club-secondary-text)]'
                                        : 'text-[var(--app-text-muted)]'
                                    }`}
                                  >
                                    {isChecked ? (
                                      <CheckSquare className="w-5 h-5" />
                                    ) : (
                                      <Square className="w-5 h-5" />
                                    )}
                                  </button>
                                </td>
                                <td className={`${rowPadCls} px-[var(--space-16)] font-semibold text-[var(--app-text)]`}>
                                  <div className="flex items-center gap-[var(--space-8)] flex-wrap">
                                    <PlayerAvatar name={player.name} size={euroADensity.isCompact ? 'xs' : 'sm'} />
                                    <span className="truncate max-w-[200px]" title={player.name}>
                                      {player.name}
                                    </span>
                                    <PlayerNameBadges
                                      player={player}
                                      currentSeason={season}
                                      allSeasons={seasons}
                                    />
                                    {isAdded && (
                                      <span title={t('registration.addedBadgeTitle')}>
                                        <Badge tone="warning">{t('registration.addedBadge')}</Badge>
                                      </span>
                                    )}
                                    {isListB && (
                                      <span title={t('registration.listBBadgeTitle')}>
                                        <Badge tone="facilities">{t('registration.listBBadge')}</Badge>
                                      </span>
                                    )}
                                    {missingFields && (
                                      <span title={t('registration.needsDataBadgeTitle', { fields: missingFields.join(', ') })}>
                                        <Badge tone="warning">{t('registration.needsDataBadge')}</Badge>
                                      </span>
                                    )}
                                  </div>
                                </td>
                                {euroACols.isVisible('position') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)]`}>
                                    <Badge tone={getPositionBadgeTone(player.position)}>
                                      {player.position}
                                    </Badge>
                                  </td>
                                )}
                                {euroACols.isVisible('category') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)]`}>
                                    <span className="text-[var(--app-text-muted)] text-[length:var(--fs-xs)]">
                                      {getCategoryLabel(player.category)}
                                    </span>
                                  </td>
                                )}
                                {euroACols.isVisible('nationality') && (
                                  <td className={`${rowPadCls} px-[var(--space-16)] text-[var(--app-text-secondary)]`}>
                                    {player.nationality}
                                  </td>
                                )}
                                {euroACols.isVisible('age') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)] text-[var(--app-text)] font-medium`}>
                                    {renderPlayerAgeCell(player)}
                                  </td>
                                )}
                                {euroACols.isVisible('status') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)]`}>
                                    {getStatusBadge(player.status)}
                                  </td>
                                )}
                                {euroACols.isVisible('dualStatus') && (
                                  <td className={`${rowPadCls} px-[var(--space-16)] text-right`}>
                                    {renderDualRegistrationBadges(player)}
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </ScrollableTableContainer>

                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-[var(--app-border)]">
                      {visibleEuroPlayers.map((player, idx) => {
                        const isChecked = Boolean(player.isRegisteredEuropean);
                        const isAdded = euroEval.addedPlayerIdSet.has(player.id);
                        const isListB = listBPlayerIdSet.has(player.id);
                        const missingFields = needsDataMap.get(player.id);

                        return (
                          <StaggerItem key={player.id} index={idx}>
                            <div
                              onClick={() =>
                                !euroBusy && handleToggleEuroPlayer(player.id, !isChecked)
                              }
                              className={`p-[var(--space-12)] flex items-start gap-[var(--space-12)] cursor-pointer transition-colors duration-[var(--dur-fast)] ${
                                isChecked
                                  ? 'bg-[var(--club-secondary-soft)]'
                                  : 'hover:bg-[var(--bg-level-3)]'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={euroBusy}
                                aria-label={
                                  isChecked
                                    ? t('registration.removeFromListAAria', { name: player.name })
                                    : t('registration.addToListAAria', { name: player.name })
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleEuroPlayer(player.id, !isChecked);
                                }}
                                className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--r)] shrink-0 cursor-pointer ${
                                  isChecked
                                    ? 'text-[var(--club-secondary-text)]'
                                    : 'text-[var(--app-text-muted)]'
                                }`}
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-5 h-5" />
                                ) : (
                                  <Square className="w-5 h-5" />
                                )}
                              </button>

                              <div className="min-w-0 flex-1 space-y-[var(--space-4)]">
                                <div className="flex items-center gap-[var(--space-8)] min-w-0">
                                  <PlayerAvatar name={player.name} size="xs" />
                                  <Badge tone={getPositionBadgeTone(player.position)}>
                                    {player.position}
                                  </Badge>
                                  <span
                                    className="font-bold text-[length:var(--fs-sm)] text-[var(--app-text)] truncate"
                                    title={player.name}
                                  >
                                    {player.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-[var(--space-4)] flex-wrap">
                                  <PlayerNameBadges
                                    player={player}
                                    currentSeason={season}
                                    allSeasons={seasons}
                                  />
                                  {isAdded && <Badge tone="warning">{t('registration.addedBadge')}</Badge>}
                                  {isListB && <Badge tone="facilities">{t('registration.listBBadge')}</Badge>}
                                  {missingFields && <Badge tone="warning">{t('registration.needsDataBadge')}</Badge>}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-[var(--space-8)] gap-y-[2px] text-[length:var(--fs-xs)] text-[var(--app-text-muted)] tabular-nums">
                                  <span>{getCategoryLabel(player.category)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{player.nationality}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[var(--app-text-secondary)]">
                                    {renderPlayerAgeCell(player)}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-[var(--space-8)] pt-[var(--space-4)]">
                                  {getStatusBadge(player.status)}
                                  {renderDualRegistrationBadges(player)}
                                </div>
                              </div>
                            </div>
                          </StaggerItem>
                        );
                      })}
                    </div>

                    <LoadMoreControls
                      totalCount={euroDisplayPlayers.length}
                      visibleCount={euroVisibleCount}
                      step={30}
                      onLoadMore={setEuroVisibleCount}
                      itemLabel={t('squad.itemLabelPlayers')}
                    />
                  </>
                )}
              </Card>

              {/* Section: Eligible for List B */}
              <Card padding="none" className="overflow-hidden">
                <div className="p-[var(--space-16)] border-b border-[var(--app-border)] bg-[var(--bg-level-3)] flex flex-col sm:flex-row sm:items-start justify-between gap-[var(--space-12)]">
                  <div className="space-y-[var(--space-8)] min-w-0 flex-1">
                    <SectionHeader
                      title={t('registration.listBSectionTitle')}
                      icon={<Users className="w-4 h-4" />}
                      category="facilities"
                      badge={
                        <div className="flex items-center gap-[var(--space-4)] flex-wrap">
                          <Badge tone="facilities" pill>
                            {t('registration.listBPlayerCount', {
                              count: euroEval.listBPlayers.length,
                            })}
                          </Badge>
                          {euroEval.gkListB > 0 && (
                            <Badge tone="warning" pill>
                              {t('registration.listBGkCount', {
                                count: euroEval.gkListB,
                              })}
                            </Badge>
                          )}
                        </div>
                      }
                    />
                    <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] leading-relaxed tabular-nums break-words">
                      {t('registration.listBDescriptionPrefix')}{' '}
                      <strong className="text-[var(--app-text)]">
                        {t('squad.ageValue', { age: euroEval.rules.listBMaxAge })}
                      </strong>
                      , {t('registration.listBDescriptionAnd')}{' '}
                      <strong className="text-[var(--app-text)]">
                        ≥{' '}
                        {t('registration.seasonsFull', {
                          count: euroEval.rules.listBMinClubSeasons,
                        })}
                      </strong>{' '}
                      {t('registration.listBDescriptionSuffix', {
                        season: season.seasonYear,
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-[var(--space-8)] shrink-0">
                    <TableDensityControl
                      density={euroBDensity.density}
                      onChange={euroBDensity.setDensity}
                    />
                    <ColumnVisibilityControl
                      columns={euroBColumns}
                      isVisible={euroBCols.isVisible}
                      onToggle={euroBCols.toggleColumn}
                      onReset={euroBCols.resetColumns}
                      hiddenCount={euroBCols.hiddenCount}
                    />
                  </div>
                </div>

                {euroEval.listBPlayers.length === 0 ? (
                  <div className="p-[var(--space-16)]">
                    <EmptyState
                      variant="inline"
                      tone="neutral"
                      icon={<Users className="w-6 h-6" />}
                      title={t('registration.listBEmptyTitle')}
                      description={t('registration.listBEmptyDesc')}
                    />
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <ScrollableTableContainer className="hidden md:block">
                      <table className="w-full text-left text-[length:var(--fs-sm)]">
                        <thead className="bg-[var(--bg-level-3)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[length:var(--fs-xs)]">
                          <tr>
                            <th className="py-[var(--space-8)] px-[var(--space-16)] font-semibold">{t('squad.columns.name')}</th>
                            {euroBCols.isVisible('position') && <th className="py-[var(--space-8)] px-[var(--space-12)] font-semibold">{t('squad.columns.position')}</th>}
                            {euroBCols.isVisible('category') && <th className="py-[var(--space-8)] px-[var(--space-12)] font-semibold">{t('squad.columns.category')}</th>}
                            {euroBCols.isVisible('age') && <th className="py-[var(--space-8)] px-[var(--space-12)] font-semibold">{t('squad.columns.age')}</th>}
                            {euroBCols.isVisible('joinedSeason') && <th className="py-[var(--space-8)] px-[var(--space-12)] font-semibold">{t('squad.columns.joinedSeason')}</th>}
                            {euroBCols.isVisible('tenure') && <th className="py-[var(--space-8)] px-[var(--space-12)] font-semibold">{t('registration.columns.tenure')}</th>}
                            {euroBCols.isVisible('dualStatus') && (
                              <th className="py-[var(--space-8)] px-[var(--space-16)] text-right font-semibold">{t('registration.columns.registrationStatus')}</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                          {euroEval.listBPlayers.map((item) => {
                            const rowPadCls = euroBDensity.isCompact ? 'py-[var(--space-8)]' : 'py-[var(--space-12)]';
                            return (
                              <tr
                                key={item.player.id}
                                className="hover:bg-[var(--app-surface-hover)] transition-colors duration-[var(--dur-fast)]"
                              >
                                <td className={`${rowPadCls} px-[var(--space-16)] font-semibold text-[var(--app-text)]`}>
                                  <div className="flex items-center gap-[var(--space-8)] flex-wrap">
                                    <PlayerAvatar name={item.player.name} size={euroBDensity.isCompact ? 'xs' : 'sm'} />
                                    <span className="truncate max-w-[200px]" title={item.player.name}>
                                      {item.player.name}
                                    </span>
                                    {getStatusBadge(item.player.status)}
                                  </div>
                                </td>
                                {euroBCols.isVisible('position') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)]`}>
                                    <Badge tone={getPositionBadgeTone(item.player.position)}>
                                      {item.player.position}
                                    </Badge>
                                  </td>
                                )}
                                {euroBCols.isVisible('category') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)] text-[var(--app-text-muted)] text-[length:var(--fs-xs)]`}>
                                    {getCategoryLabel(item.player.category)}
                                  </td>
                                )}
                                {euroBCols.isVisible('age') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)] text-[var(--app-text)] font-medium tabular-nums`}>
                                    {t('squad.ageValue', { age: item.age })}
                                  </td>
                                )}
                                {euroBCols.isVisible('joinedSeason') && (
                                  <td className={`${rowPadCls} px-[var(--space-12)] text-[var(--app-text-secondary)] font-mono text-[length:var(--fs-xs)] tabular-nums`}>
                                    {item.joinedClean}
                                  </td>
                                )}
                                {euroBCols.isVisible('tenure') && (
                                  <td
                                    style={{ color: CATEGORY_TONE_VARS.facilities.text }}
                                    className={`${rowPadCls} px-[var(--space-12)] font-semibold text-[length:var(--fs-xs)] tabular-nums`}
                                  >
                                    {t('registration.seasonsFull', {
                                      count: item.fullSeasonsBefore,
                                    })}
                                  </td>
                                )}
                                {euroBCols.isVisible('dualStatus') && (
                                  <td className={`${rowPadCls} px-[var(--space-16)] text-right`}>
                                    {renderDualRegistrationBadges(item.player)}
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </ScrollableTableContainer>

                    {/* Mobile Card List */}
                    <div className="md:hidden divide-y divide-[var(--app-border)]">
                      {euroEval.listBPlayers.map((item, idx) => (
                        <StaggerItem key={item.player.id} index={idx} className="p-[var(--space-12)] space-y-[var(--space-4)]">
                          <div className="flex items-center gap-[var(--space-8)] min-w-0">
                            <PlayerAvatar name={item.player.name} size="xs" />
                            <Badge tone={getPositionBadgeTone(item.player.position)}>
                              {item.player.position}
                            </Badge>
                            <span
                              className="font-bold text-[length:var(--fs-sm)] text-[var(--app-text)] truncate"
                              title={item.player.name}
                            >
                              {item.player.name}
                            </span>
                            {getStatusBadge(item.player.status)}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-[var(--space-8)] gap-y-[2px] text-[length:var(--fs-xs)] text-[var(--app-text-muted)] tabular-nums">
                            <span>{getCategoryLabel(item.player.category)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{t('squad.ageValue', { age: item.age })}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {t('registration.joinedShort', {
                                joined: item.joinedClean,
                              })}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              style={{ color: CATEGORY_TONE_VARS.facilities.text }}
                              className="font-semibold"
                            >
                              {t('registration.seasonsFull', {
                                count: item.fullSeasonsBefore,
                              })}
                            </span>
                          </div>
                          <div className="pt-[var(--space-4)] flex justify-end">
                            {renderDualRegistrationBadges(item.player)}
                          </div>
                        </StaggerItem>
                      ))}
                    </div>
                  </>
                )}

                {/* Missing data indicator for List B */}
                {euroEval.needsDataPlayers.length > 0 && (
                  <div
                    style={{
                      backgroundColor: CATEGORY_TONE_VARS.warning.soft,
                      borderTopColor: CATEGORY_TONE_VARS.warning.border,
                    }}
                    className="p-[var(--space-16)] border-t space-y-[var(--space-8)]"
                  >
                    <div
                      style={{ color: CATEGORY_TONE_VARS.warning.text }}
                      className="flex items-center gap-[var(--space-8)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] font-bold"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">
                        {t('registration.needsDataTitle', {
                          count: euroEval.needsDataPlayers.length,
                        })}
                      </span>
                    </div>
                    <p className="text-[length:var(--fs-xs)] text-[var(--app-text-secondary)] leading-relaxed">
                      {t('registration.needsDataDescription')}
                    </p>
                    <div className="flex flex-wrap gap-[var(--space-8)] pt-[var(--space-4)]">
                      {euroEval.needsDataPlayers.map((item) => (
                        <div
                          key={item.player.id}
                          style={{ borderColor: CATEGORY_TONE_VARS.warning.border }}
                          className="inline-flex items-center gap-[var(--space-8)] px-[var(--space-8)] py-[var(--space-4)] rounded-[var(--r)] bg-[var(--bg-level-2)] border text-[length:var(--fs-xs)] text-[var(--app-text-secondary)]"
                        >
                          <span className="font-semibold text-[var(--app-text)]">
                            {item.player.name}
                          </span>
                          <span className="text-[var(--app-text-muted)]">
                            ({item.player.position})
                          </span>
                          <Badge tone="warning">
                            {t('registration.needsDataBadgeWithFields', {
                              fields: item.missingFields.join(' & '),
                            })}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* Modals for European Registration */}
          <EuropeanRulesModal
            isOpen={isEuroRulesModalOpen}
            onClose={() => setIsEuroRulesModalOpen(false)}
            seasonYear={season.seasonYear}
            activeCompetition={euroData.competition}
            rulesByCompetition={euroData.rulesByCompetition}
            onSave={handleSaveEuroRules}
          />

          <ConfirmModal
            isOpen={isUnlockConfirmOpen}
            onClose={() => setIsUnlockConfirmOpen(false)}
            onConfirm={handleConfirmUnlockInitialList}
            title={t('registration.unlockConfirmTitle')}
            message={t('registration.unlockConfirmMessage')}
            confirmLabel={t('registration.unlockList')}
            isDestructive={true}
          />
        </div>
      )}
    </div>
  );
};
