import React, { useState, useMemo, useEffect } from 'react';
import { Player, PlayerCategory, PlayerPosition, PlayerStatus, Season } from '../types';
import { formatFirestoreError } from '../lib/firebase';
import {
  getEffectiveAgeReferenceDate,
  getDefaultAgeReferenceDate,
  resolvePlayerAge,
  formatBirthDateDisplay,
  isValidIsoDate,
} from '../utils/age';
import {
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  Calendar,
  Layers,
  FileSpreadsheet,
  RotateCcw,
  Check,
  X,
  AlertCircle,
  Users,
  Shield,
} from 'lucide-react';

import { PlayerNameBadges } from './PlayerNameBadges';
import { DatePicker } from './DatePicker';
import {
  APP_SELECT_CLS,
  AppAlert,
  Badge,
  Button,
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
  ResponsiveActionMenu,
  ResponsiveFilterControls,
  ScrollableTableContainer,
  StaggerItem,
  TableDensityControl,
  useColumnVisibility,
  useDebouncedValue,
  useTableDensity,
} from './ui/DesignSystem';

const SQUAD_COLUMNS: ColumnDef[] = [
  { id: 'name', label: 'Nama Pemain', locked: true },
  { id: 'position', label: 'Posisi' },
  { id: 'age', label: 'Usia' },
  { id: 'joinedSeason', label: 'Musim Gabung' },
  { id: 'previousClub', label: 'Klub Asal' },
  { id: 'category', label: 'Kategori' },
  { id: 'nationality', label: 'Kebangsaan' },
  { id: 'status', label: 'Status Kuota' },
  { id: 'promotionDate', label: 'Tanggal Naik Status' },
  { id: 'notes', label: 'Catatan', defaultVisible: true },
  { id: 'actions', label: 'Aksi', locked: true },
];

interface SquadViewProps {
  season: Season;
  seasons?: Season[];
  players: Player[];
  onAddPlayer: () => void;
  onOpenCsvImport: () => void;
  onEditPlayer: (player: Player) => void;
  onDeletePlayer: (playerId: string, playerName: string) => void;
  onUpdateAgeReferenceDate: (newDate: string) => Promise<void>;
}

export const SquadView: React.FC<SquadViewProps> = ({
  season,
  seasons,
  players,
  onAddPlayer,
  onOpenCsvImport,
  onEditPlayer,
  onDeletePlayer,
  onUpdateAgeReferenceDate,
}) => {
  const [activeCategory, setActiveCategory] = useState<'ALL' | 'FIRST_TEAM' | 'U21'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [positionFilter, setPositionFilter] = useState<string>('ALL');
  const [visibleCount, setVisibleCount] = useState(30);
  const debouncedSearch = useDebouncedValue(searchQuery, 200);

  const { isVisible, toggleColumn, resetColumns, hiddenCount } =
    useColumnVisibility('squad_table', SQUAD_COLUMNS);
  const { density, setDensity, isCompact } = useTableDensity('squad_table');
  const cellPadCls = isCompact ? 'py-[var(--space-8)]' : 'py-[var(--space-12)]';

  const ageReferenceDate = getEffectiveAgeReferenceDate(season);
  const defaultRefDate = getDefaultAgeReferenceDate(season.seasonYear);
  const [isEditingRefDate, setIsEditingRefDate] = useState(false);
  const [refDateDraft, setRefDateDraft] = useState(ageReferenceDate);
  const [savingRefDate, setSavingRefDate] = useState(false);
  const [refDateError, setRefDateError] = useState<string | null>(null);

  useEffect(() => {
    setRefDateDraft(getEffectiveAgeReferenceDate(season));
    setIsEditingRefDate(false);
    setRefDateError(null);
  }, [season.id, season.ageReferenceDate]);

  useEffect(() => {
    setVisibleCount(30);
  }, [activeCategory, statusFilter, positionFilter, debouncedSearch]);

  const handleSaveRefDate = async () => {
    if (!isValidIsoDate(refDateDraft)) {
      setRefDateError('Format tanggal acuan tidak valid.');
      return;
    }
    setSavingRefDate(true);
    setRefDateError(null);
    try {
      await onUpdateAgeReferenceDate(refDateDraft);
      setIsEditingRefDate(false);
    } catch (err) {
      setRefDateError(formatFirestoreError(err));
    } finally {
      setSavingRefDate(false);
    }
  };

  const handleResetRefDate = async () => {
    setSavingRefDate(true);
    setRefDateError(null);
    try {
      await onUpdateAgeReferenceDate(defaultRefDate);
      setRefDateDraft(defaultRefDate);
      setIsEditingRefDate(false);
    } catch (err) {
      setRefDateError(formatFirestoreError(err));
    } finally {
      setSavingRefDate(false);
    }
  };

  // Pemain di Halaman Skuad hanya Skuad Utama & U21 (Akademi dikelola di halaman Akademi)
  const squadPlayers = useMemo(() => {
    return players.filter((p) => p.category !== 'ACADEMY');
  }, [players]);

  // Category counts
  const categoryCounts = useMemo(() => {
    return {
      ALL: squadPlayers.length,
      FIRST_TEAM: squadPlayers.filter((p) => p.category === 'FIRST_TEAM').length,
      U21: squadPlayers.filter((p) => p.category === 'U21').length,
    };
  }, [squadPlayers]);

  // Filtered players
  const filteredPlayers = useMemo(() => {
    return squadPlayers.filter((p) => {
      if (activeCategory !== 'ALL' && p.category !== activeCategory) {
        return false;
      }
      if (statusFilter !== 'ALL' && p.status !== statusFilter) {
        return false;
      }
      if (positionFilter !== 'ALL' && p.position !== positionFilter) {
        return false;
      }
      if (debouncedSearch.trim()) {
        const query = debouncedSearch.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(query);
        const matchesNat = p.nationality.toLowerCase().includes(query);
        const matchesSecNat = p.secondaryNationality?.toLowerCase().includes(query);
        const matchesPos = p.position.toLowerCase().includes(query);
        const matchesPrevClub = p.previousClub?.toLowerCase().includes(query);
        if (!matchesName && !matchesNat && !matchesSecNat && !matchesPos && !matchesPrevClub) {
          return false;
        }
      }
      return true;
    });
  }, [squadPlayers, activeCategory, statusFilter, positionFilter, debouncedSearch]);

  const visiblePlayers = useMemo(
    () => filteredPlayers.slice(0, visibleCount),
    [filteredPlayers, visibleCount]
  );

  const activeFilterCount =
    (statusFilter !== 'ALL' ? 1 : 0) + (positionFilter !== 'ALL' ? 1 : 0);

  const getPositionBadgeTone = (pos: PlayerPosition): CategoryTone => {
    if (pos === 'GK') return 'warning';
    if (['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(pos)) return 'club';
    if (['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(pos)) return 'success';
    return 'danger';
  };

  const getStatusBadge = (status: PlayerStatus) => {
    switch (status) {
      case 'HGC':
        return (
          <Badge tone="success">
            <span>HGC</span>
            <span className="opacity-80 font-normal">(Club)</span>
          </Badge>
        );
      case 'HGN':
        return (
          <Badge tone="facilities">
            <span>HGN</span>
            <span className="opacity-80 font-normal">(Nation)</span>
          </Badge>
        );
      case 'EU':
        return <Badge tone="info">EU</Badge>;
      case 'NON_EU':
        return <Badge tone="events">Non-EU</Badge>;
    }
  };

  const getCategoryLabel = (cat: PlayerCategory) => {
    switch (cat) {
      case 'FIRST_TEAM':
        return 'Skuad Utama';
      case 'U21':
        return 'U21';
      case 'ACADEMY':
        return 'Akademi';
    }
  };

  return (
    <div className="space-y-[var(--space-16)]">
      {/* Compact PageHero */}
      <PageHero
        breadcrumbs={[
          { label: 'Skuad' },
          { label: 'Halaman Skuad' },
          { label: `Musim ${season.seasonYear}` },
        ]}
        moduleGroup="squad"
        icon={<Layers className="w-5 h-5" />}
        eyebrow={`Skuad · Musim ${season.seasonYear}`}
        title="Manajemen Skuad"
        subtitle={`Kelola daftar pemain Skuad Utama dan U21, status homegrown/non-EU, serta tanggal acuan usia musim ${season.seasonYear}.`}
        actions={
          <div className="flex items-center gap-[var(--space-8)] w-full sm:w-auto">
            <Button
              type="button"
              variant="neutral"
              onClick={onOpenCsvImport}
              title="Impor daftar pemain dari file CSV"
              className="flex-1 sm:flex-initial"
            >
              <FileSpreadsheet className="w-4 h-4 text-[var(--club-accent-text)]" />
              <span>Impor CSV</span>
            </Button>

            <Button
              type="button"
              variant="primary"
              onClick={onAddPlayer}
              className="flex-1 sm:flex-initial"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pemain</span>
            </Button>
          </div>
        }
      />

      {/* Ringkasan KPI Skuad */}
      <section aria-label="Ringkasan jumlah pemain skuad">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--space-12)]">
          <StaggerItem index={0}>
            <KpiCard
              accentCategory="squad"
              label="Total Pemain"
              numericValue={categoryCounts.ALL}
              hint="Skuad Utama + U21"
              icon={<Layers className="w-4 h-4" />}
              iconCategory="squad"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <KpiCard
              accentCategory="club"
              label="Skuad Utama"
              numericValue={categoryCounts.FIRST_TEAM}
              hint="Tim senior aktif"
              icon={<Shield className="w-4 h-4" />}
              iconCategory="club"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            <KpiCard
              accentCategory="success"
              label="Pemain U21"
              numericValue={categoryCounts.U21}
              hint="Skuad pengembangan"
              icon={<Users className="w-4 h-4" />}
              iconCategory="success"
            />
          </StaggerItem>
        </div>
      </section>

      {/* Pengaturan Tanggal Acuan Usia Musim Ini */}
      <Card
        padding="sm"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)] text-[length:var(--fs-sm)]"
      >
        <div className="flex items-center gap-[var(--space-8)] text-[var(--app-text-secondary)] flex-wrap">
          <Calendar className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
          <span className="tabular-nums">
            Tanggal acuan usia (Musim <strong className="text-[var(--app-text)]">{season.seasonYear}</strong>):{' '}
            <strong className="text-[var(--club-accent-text)]">
              {formatBirthDateDisplay(ageReferenceDate)}
            </strong>
          </span>
          {ageReferenceDate !== defaultRefDate && (
            <span className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)]">
              · Kustom
            </span>
          )}
        </div>

        {isEditingRefDate ? (
          <div className="flex items-center gap-[var(--space-8)] flex-wrap">
            <DatePicker
              value={refDateDraft}
              onChange={(iso) => setRefDateDraft(iso)}
              disabled={savingRefDate}
              clearable={false}
              size="sm"
              label="Tanggal acuan usia"
              ariaLabel="Tanggal acuan usia"
              className="w-44"
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleSaveRefDate}
              disabled={savingRefDate}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{savingRefDate ? 'Menyimpan...' : 'Simpan'}</span>
            </Button>
            {refDateDraft !== defaultRefDate && (
              <Button
                type="button"
                variant="neutral"
                size="sm"
                onClick={handleResetRefDate}
                disabled={savingRefDate}
                title={`Kembalikan ke ${formatBirthDateDisplay(defaultRefDate)}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>1 Juli</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setIsEditingRefDate(false);
                setRefDateDraft(ageReferenceDate);
                setRefDateError(null);
              }}
              disabled={savingRefDate}
              aria-label="Batal ubah tanggal acuan"
              className="min-w-[44px] sm:min-w-[36px] !px-[var(--space-8)]"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-[var(--space-8)] flex-wrap">
            {ageReferenceDate !== defaultRefDate && (
              <Button
                type="button"
                variant="neutral"
                size="sm"
                onClick={handleResetRefDate}
                disabled={savingRefDate}
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                <span>Reset 1 Juli</span>
              </Button>
            )}
            <Button
              type="button"
              variant="neutral"
              size="sm"
              onClick={() => {
                setRefDateDraft(ageReferenceDate);
                setIsEditingRefDate(true);
              }}
            >
              <Edit2 className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
              <span>Ubah Tanggal Acuan</span>
            </Button>
          </div>
        )}
      </Card>

      {refDateError && (
        <AppAlert
          tone="danger"
          icon={<AlertCircle className="w-4 h-4" />}
        >
          <span className="font-mono text-[length:var(--fs-xs)] break-words">
            {refDateError}
          </span>
        </AppAlert>
      )}

      {/* Search, Category Tabs & Filters */}
      <Card padding="md" className="space-y-[var(--space-12)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--space-12)]">
          {/* Search */}
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            placeholder="Cari nama pemain, kebangsaan, klub asal, atau posisi..."
            containerClassName="flex-1"
          />

          {/* Category Tabs */}
          <div className="flex items-center gap-[var(--space-4)] bg-[var(--bg-level-3)] p-[var(--space-4)] rounded-[var(--r)] border border-[var(--app-border)] overflow-x-auto scrollbar-none shrink-0">
            {[
              { key: 'ALL', label: 'Semua', count: categoryCounts.ALL },
              { key: 'FIRST_TEAM', label: 'Skuad Utama', count: categoryCounts.FIRST_TEAM },
              { key: 'U21', label: 'U21', count: categoryCounts.U21 },
            ].map((tab) => {
              const isActive = activeCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveCategory(tab.key as 'ALL' | 'FIRST_TEAM' | 'U21')}
                  className={`min-h-[44px] sm:min-h-[34px] px-[var(--space-12)] py-[var(--space-4)] rounded-[var(--r)] text-[length:var(--fs-xs)] font-semibold whitespace-nowrap transition-all duration-[var(--dur-fast)] cursor-pointer flex items-center gap-[var(--space-8)] ${
                    isActive
                      ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] font-bold shadow-[var(--shadow-sm)]'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[11px] px-[var(--space-8)] py-[2px] rounded-[var(--pill)] tabular-nums leading-none ${
                      isActive
                        ? 'bg-black/15 text-[var(--club-primary-fg)] font-bold'
                        : 'bg-[var(--bg-level-2)] text-[var(--app-text-muted)]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-filters (Status & Position) + Desktop Column Picker */}
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-8)] pt-[var(--space-12)] border-t border-[var(--app-border)] text-[length:var(--fs-xs)]">
          <ResponsiveFilterControls
            activeFilterCount={activeFilterCount}
            onResetFilters={() => {
              setStatusFilter('ALL');
              setPositionFilter('ALL');
              setSearchQuery('');
            }}
          >
            <span className="text-[var(--app-text-muted)] shrink-0 flex items-center gap-[var(--space-4)] font-medium">
              <Filter className="w-3.5 h-3.5" />
              Filter:
            </span>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={`${APP_SELECT_CLS} w-full md:w-auto`}
            >
              <option value="ALL">Semua Status</option>
              <option value="HGC">HGC (Club-trained)</option>
              <option value="HGN">HGN (Nation-trained)</option>
              <option value="EU">EU (Uni Eropa)</option>
              <option value="NON_EU">Non-EU</option>
            </select>

            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className={`${APP_SELECT_CLS} w-full md:w-auto`}
            >
              <option value="ALL">Semua Posisi</option>
              <option value="GK">Kiper (GK)</option>
              <option value="CB">Bek Tengah (CB)</option>
              <option value="LB">Bek Kiri (LB)</option>
              <option value="RB">Bek Kanan (RB)</option>
              <option value="CDM">Gelandang Bertahan (CDM)</option>
              <option value="CM">Gelandang Tengah (CM)</option>
              <option value="CAM">Gelandang Serang (CAM)</option>
              <option value="LW">Sayap Kiri (LW)</option>
              <option value="RW">Sayap Kanan (RW)</option>
              <option value="ST">Penyerang (ST)</option>
            </select>

            {(statusFilter !== 'ALL' || positionFilter !== 'ALL' || searchQuery) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                interactiveLift={false}
                onClick={() => {
                  setStatusFilter('ALL');
                  setPositionFilter('ALL');
                  setSearchQuery('');
                }}
                className="hidden md:inline-flex text-[var(--club-accent-text)] font-semibold"
              >
                Reset Filter
              </Button>
            )}
          </ResponsiveFilterControls>

          <div className="flex items-center gap-[var(--space-8)] shrink-0">
            <TableDensityControl density={density} onChange={setDensity} />
            <ColumnVisibilityControl
              columns={SQUAD_COLUMNS}
              isVisible={isVisible}
              onToggle={toggleColumn}
              onReset={resetColumns}
              hiddenCount={hiddenCount}
            />
          </div>
        </div>
      </Card>

      {/* Players List / Table */}
      {filteredPlayers.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title="Belum Ada Pemain"
          description={
            squadPlayers.length === 0
              ? 'Tambahkan pemain ke skuad untuk mulai memantau registrasi dan aturan liga musim ini.'
              : 'Tidak ada pemain yang sesuai dengan filter pencarian.'
          }
          action={
            <Button type="button" variant="primary" onClick={onAddPlayer}>
              <Plus className="w-4 h-4" />
              <span>Tambah Pemain Sekarang</span>
            </Button>
          }
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          {/* Desktop Table View */}
          <ScrollableTableContainer className="hidden md:block">
            <table className="w-full text-left text-[length:var(--fs-sm)]">
              <thead className="bg-[var(--bg-level-3)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[length:var(--fs-xs)]">
                <tr>
                  <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">Nama Pemain</th>
                  {isVisible('position') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Posisi</th>}
                  {isVisible('age') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Usia</th>}
                  {isVisible('joinedSeason') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Musim Gabung</th>}
                  {isVisible('previousClub') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Klub Asal</th>}
                  {isVisible('category') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Kategori</th>}
                  {isVisible('nationality') && <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">Kebangsaan</th>}
                  {isVisible('status') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Status Kuota</th>}
                  {isVisible('promotionDate') && <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">Tanggal Naik Status</th>}
                  {isVisible('notes') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Catatan</th>}
                  <th className="py-[var(--space-12)] px-[var(--space-16)] text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                {visiblePlayers.map((player) => (
                  <tr
                    key={player.id}
                    className="hover:bg-[var(--app-surface-hover)] transition-colors duration-[var(--dur-fast)]"
                  >
                    <td className={`${cellPadCls} px-[var(--space-16)] font-semibold text-[var(--app-text)]`}>
                      <div className="flex items-center gap-[var(--space-8)] flex-wrap">
                        <PlayerAvatar name={player.name} size={isCompact ? 'xs' : 'sm'} />
                        <span className="truncate max-w-[200px]" title={player.name}>
                          {player.name}
                        </span>
                        <PlayerNameBadges
                          player={player}
                          currentSeason={season}
                          allSeasons={seasons}
                        />
                        {player.isRegistered && (
                          <Badge tone="success" pill>
                            Terdaftar
                          </Badge>
                        )}
                      </div>
                    </td>
                    {isVisible('position') && (
                      <td className={`${cellPadCls} px-[var(--space-12)]`}>
                        <Badge tone={getPositionBadgeTone(player.position)}>
                          {player.position}
                        </Badge>
                      </td>
                    )}
                    {isVisible('age') && (
                      <td className={`${cellPadCls} px-[var(--space-12)] text-[var(--app-text)] font-medium tabular-nums`}>
                        {(() => {
                          const resolved = resolvePlayerAge(player, ageReferenceDate);
                          if (resolved.age === null) {
                            return <span className="text-[var(--app-text-muted)]">-</span>;
                          }
                          if (resolved.source === 'BIRTH_DATE' && resolved.birthDate) {
                            return (
                              <span
                                title={`Tanggal lahir: ${formatBirthDateDisplay(resolved.birthDate)} (${resolved.birthDate})`}
                                className="cursor-help border-b border-dotted border-[var(--app-border-strong)]"
                              >
                                {resolved.age} th
                              </span>
                            );
                          }
                          return (
                            <div className="inline-flex items-center gap-[var(--space-4)] flex-wrap">
                              <span>{resolved.age} th</span>
                              <span className="text-[11px] text-[var(--app-text-muted)]">
                                (manual)
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                    )}
                    {isVisible('joinedSeason') && (
                      <td className={`${cellPadCls} px-[var(--space-12)] text-[var(--app-text-secondary)] font-medium tabular-nums`}>
                        {player.joinedSeason ? (
                          player.joinedSeason
                        ) : (
                          <span className="text-[var(--app-text-muted)]">-</span>
                        )}
                      </td>
                    )}
                    {isVisible('previousClub') && (
                      <td className={`${cellPadCls} px-[var(--space-12)] text-[var(--app-text-secondary)]`}>
                        {player.previousClub ? (
                          <span className="truncate max-w-[140px] inline-block align-bottom" title={player.previousClub}>
                            {player.previousClub}
                          </span>
                        ) : (
                          <span className="text-[var(--app-text-muted)]">-</span>
                        )}
                      </td>
                    )}
                    {isVisible('category') && (
                      <td className={`${cellPadCls} px-[var(--space-12)]`}>
                        <span className="text-[var(--app-text-muted)] text-[length:var(--fs-xs)]">
                          {getCategoryLabel(player.category)}
                        </span>
                      </td>
                    )}
                    {isVisible('nationality') && (
                      <td className={`${cellPadCls} px-[var(--space-16)]`}>
                        <div className="flex flex-col">
                          <span className="text-[var(--app-text)]">{player.nationality}</span>
                          {player.secondaryNationality && (
                            <span className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)]">
                              Ke-2: {player.secondaryNationality}
                            </span>
                          )}
                        </div>
                      </td>
                    )}
                    {isVisible('status') && (
                      <td className={`${cellPadCls} px-[var(--space-12)]`}>{getStatusBadge(player.status)}</td>
                    )}
                    {isVisible('promotionDate') && (
                      <td className={`${cellPadCls} px-[var(--space-16)] tabular-nums`}>
                        {player.statusPromotionDate ? (
                          <div className="flex items-center gap-[var(--space-4)] text-[var(--app-text-secondary)] text-[length:var(--fs-xs)]">
                            <Calendar className="w-3.5 h-3.5 text-[var(--club-accent-text)] shrink-0" />
                            <span>{player.statusPromotionDate}</span>
                            <span className="text-[var(--club-accent-text)] font-bold">
                              → {player.targetStatusOnPromotion || 'HGC'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[var(--app-text-muted)]">-</span>
                        )}
                      </td>
                    )}
                    {isVisible('notes') && (
                      <td
                        className={`${cellPadCls} px-[var(--space-12)] text-[var(--app-text-muted)] text-[length:var(--fs-xs)] max-w-[160px] truncate`}
                        title={player.notes || undefined}
                      >
                        {player.notes || '-'}
                      </td>
                    )}
                    <td className={`${cellPadCls} px-[var(--space-16)] text-right`}>
                      <div className="inline-flex items-center gap-[var(--space-4)]">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          interactiveLift={false}
                          onClick={() => onEditPlayer(player)}
                          title="Edit Pemain"
                          aria-label={`Edit ${player.name}`}
                          className="!min-w-[36px] !min-h-[36px] !p-0"
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          interactiveLift={false}
                          onClick={() => onDeletePlayer(player.id, player.name)}
                          title="Hapus Pemain"
                          aria-label={`Hapus ${player.name}`}
                          className="!min-w-[36px] !min-h-[36px] !p-0 hover:!text-[var(--cat-danger-text)] hover:!bg-[var(--cat-danger-soft)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollableTableContainer>

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-[var(--app-border)]">
            {visiblePlayers.map((player, idx) => (
              <StaggerItem
                key={player.id}
                index={idx}
                className="p-[var(--space-16)] space-y-[var(--space-8)]"
              >
                <div className="flex items-start justify-between gap-[var(--space-8)]">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-[var(--space-8)] min-w-0">
                      <PlayerAvatar name={player.name} size="sm" />
                      <Badge tone={getPositionBadgeTone(player.position)}>
                        {player.position}
                      </Badge>
                      <h4
                        className="font-bold text-[length:var(--fs-sm)] text-[var(--app-text)] truncate"
                        title={player.name}
                      >
                        {player.name}
                      </h4>
                    </div>
                    <div className="mt-[var(--space-4)]">
                      <PlayerNameBadges
                        player={player}
                        currentSeason={season}
                        allSeasons={seasons}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-[var(--space-8)] gap-y-[2px] text-[length:var(--fs-xs)] text-[var(--app-text-muted)] mt-[var(--space-8)] tabular-nums">
                      <span>{getCategoryLabel(player.category)}</span>
                      {(() => {
                        const resolved = resolvePlayerAge(player, ageReferenceDate);
                        if (resolved.age === null) return null;
                        return (
                          <>
                            <span aria-hidden="true">·</span>
                            {resolved.source === 'BIRTH_DATE' && resolved.birthDate ? (
                              <span
                                title={`Tanggal lahir: ${formatBirthDateDisplay(resolved.birthDate)} (${resolved.birthDate})`}
                                className="text-[var(--app-text-secondary)]"
                              >
                                {resolved.age} th ({formatBirthDateDisplay(resolved.birthDate)})
                              </span>
                            ) : (
                              <span className="text-[var(--app-text-secondary)]">
                                {resolved.age} th (manual)
                              </span>
                            )}
                          </>
                        );
                      })()}
                      {player.joinedSeason && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Gabung: {player.joinedSeason}</span>
                        </>
                      )}
                      {player.previousClub && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[160px]" title={player.previousClub}>
                            Asal: {player.previousClub}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        {player.nationality}
                        {player.secondaryNationality && ` (${player.secondaryNationality})`}
                      </span>
                    </div>
                  </div>

                  <ResponsiveActionMenu
                    ariaLabel={`Aksi untuk ${player.name}`}
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit Pemain',
                        icon: <Edit2 className="w-4 h-4" />,
                        onClick: () => onEditPlayer(player),
                      },
                      {
                        id: 'delete',
                        label: 'Hapus Pemain',
                        icon: <Trash2 className="w-4 h-4" />,
                        tone: 'danger',
                        onClick: () => onDeletePlayer(player.id, player.name),
                      },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-[var(--space-8)] pt-[var(--space-8)] border-t border-[var(--app-border)] text-[length:var(--fs-xs)]">
                  <div className="flex items-center gap-[var(--space-8)]">
                    {getStatusBadge(player.status)}
                    {player.isRegistered && (
                      <Badge tone="success" pill>
                        Terdaftar
                      </Badge>
                    )}
                  </div>

                  {player.statusPromotionDate && (
                    <div className="text-[length:var(--fs-xs)] text-[var(--app-text-secondary)] flex items-center gap-[var(--space-4)] tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                      <span>{player.statusPromotionDate}</span>
                      <span className="text-[var(--club-accent-text)] font-bold">
                        → {player.targetStatusOnPromotion || 'HGC'}
                      </span>
                    </div>
                  )}
                </div>

                {player.notes && (
                  <div className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] italic bg-[var(--bg-level-3)] p-[var(--space-8)] rounded-[var(--r)] break-words">
                    {player.notes}
                  </div>
                )}
              </StaggerItem>
            ))}
          </div>

          <LoadMoreControls
            totalCount={filteredPlayers.length}
            visibleCount={visibleCount}
            step={30}
            onLoadMore={setVisibleCount}
            itemLabel="pemain"
          />
        </Card>
      )}
    </div>
  );
};
