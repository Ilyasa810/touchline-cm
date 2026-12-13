import React, { useState, useMemo, useEffect } from 'react';
import { Player, PlayerCategory, PlayerPosition, PlayerStatus, Season } from '../types';
import { formatFirestoreError } from '../lib/firebase';
import {
  resolvePlayerAge,
  formatBirthDateDisplay,
  isValidIsoDate,
  calculateAgeOnDate,
  getDateWhenTurningAge,
} from '../utils/age';
import { ConfirmModal } from './ConfirmModal';
import { PlayerNameBadges } from './PlayerNameBadges';
import {
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  Calendar,
  Sparkles,
  ArrowUpRight,
  Layers,
  GraduationCap,
  Users,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  APP_SELECT_CLS,
  ActionMenuItem,
  AppAlert,
  Badge,
  Button,
  Card,
  CategoryTone,
  Chip,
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
  SectionHeader,
  StaggerItem,
  TableDensityControl,
  Toggle,
  useColumnVisibility,
  useDebouncedValue,
  useTableDensity,
} from './ui/DesignSystem';

interface YouthCategoryViewProps {
  category: 'U21' | 'ACADEMY';
  title: string;
  currentSeason: Season;
  seasons?: Season[];
  players: Player[];
  ageReferenceDate: string;
  u21AgeLimit?: number;
  onUpdateU21AgeLimit?: (newLimit: number) => Promise<void>;
  academyMinPromotionAge?: number;
  onUpdateAcademyMinPromotionAge?: (newLimit: number) => Promise<void>;
  onAddPlayer: (category: PlayerCategory) => void;
  onEditPlayer: (player: Player) => void;
  onDeletePlayer: (playerId: string, playerName: string) => void;
  onPromotePlayer: (player: Player) => Promise<void>;
}

export const YouthCategoryView: React.FC<YouthCategoryViewProps> = ({
  category,
  title,
  currentSeason,
  seasons,
  players,
  ageReferenceDate,
  u21AgeLimit = 21,
  onUpdateU21AgeLimit,
  academyMinPromotionAge = 15,
  onUpdateAcademyMinPromotionAge,
  onAddPlayer,
  onEditPlayer,
  onDeletePlayer,
  onPromotePlayer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [positionFilter, setPositionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [visibleCount, setVisibleCount] = useState(30);
  const debouncedSearch = useDebouncedValue(searchQuery, 200);

  const columns: ColumnDef[] = useMemo(() => {
    const base: ColumnDef[] = [
      { id: 'name', label: 'Nama Pemain', locked: true },
      { id: 'position', label: 'Posisi' },
    ];
    if (category === 'U21') {
      base.push({ id: 'category', label: 'Kategori' });
    }
    base.push(
      { id: 'age', label: 'Usia' },
      { id: 'joinedSeason', label: 'Musim Gabung' },
      { id: 'previousClub', label: 'Klub Asal' },
      { id: 'nationality', label: 'Kebangsaan' },
      { id: 'status', label: 'Status Kuota' },
      { id: 'promotionDate', label: 'Tanggal Naik Status' }
    );
    if (category === 'ACADEMY') {
      base.push({ id: 'eligibility', label: 'Bisa Dipromosikan' });
    }
    base.push(
      { id: 'notes', label: 'Catatan' },
      { id: 'actions', label: 'Aksi', locked: true }
    );
    return base;
  }, [category]);

  const { isVisible, toggleColumn, resetColumns, hiddenCount } =
    useColumnVisibility(`youth_${category.toLowerCase()}`, columns);
  const { density, setDensity, isCompact } = useTableDensity(
    `youth_${category.toLowerCase()}`
  );
  const cellPadCls = isCompact ? 'py-[var(--space-8)]' : 'py-[var(--space-12)]';

  // Khusus Halaman U21
  const [includeAcademy, setIncludeAcademy] = useState(false);
  const [onlyU21Category, setOnlyU21Category] = useState(false);
  const [ageLimitDraft, setAgeLimitDraft] = useState<string>(String(u21AgeLimit));
  const [savingAgeLimit, setSavingAgeLimit] = useState(false);
  const [ageLimitError, setAgeLimitError] = useState<string | null>(null);

  // Khusus Halaman Akademi
  const [academyMinAgeDraft, setAcademyMinAgeDraft] = useState<string>(String(academyMinPromotionAge));
  const [savingAcademyAge, setSavingAcademyAge] = useState(false);
  const [academyAgeError, setAcademyAgeError] = useState<string | null>(null);
  const [academyPromoteConfirm, setAcademyPromoteConfirm] = useState<Player | null>(null);
  const [promoteError, setPromoteError] = useState<string | null>(null);
  const [promotingId, setPromotingId] = useState<string | null>(null);

  useEffect(() => {
    setAgeLimitDraft(String(u21AgeLimit));
    setAgeLimitError(null);
  }, [u21AgeLimit]);

  useEffect(() => {
    setAcademyMinAgeDraft(String(academyMinPromotionAge));
    setAcademyAgeError(null);
  }, [academyMinPromotionAge]);

  useEffect(() => {
    setVisibleCount(30);
  }, [category, statusFilter, positionFilter, debouncedSearch, includeAcademy, onlyU21Category]);

  const handleSaveAgeLimit = async () => {
    if (!onUpdateU21AgeLimit) return;
    const parsed = parseInt(ageLimitDraft.trim(), 10);
    if (isNaN(parsed) || parsed < 10 || parsed > 40) {
      setAgeLimitError('Batas usia U21 harus berupa angka antara 10 hingga 40.');
      return;
    }
    setSavingAgeLimit(true);
    setAgeLimitError(null);
    try {
      await onUpdateU21AgeLimit(parsed);
    } catch (err) {
      setAgeLimitError(formatFirestoreError(err));
    } finally {
      setSavingAgeLimit(false);
    }
  };

  const handleSaveAcademyMinAge = async () => {
    if (!onUpdateAcademyMinPromotionAge) return;
    const parsed = parseInt(academyMinAgeDraft.trim(), 10);
    if (isNaN(parsed) || parsed < 10 || parsed > 30) {
      setAcademyAgeError('Usia minimal promosi Akademi harus berupa angka antara 10 hingga 30.');
      return;
    }
    setSavingAcademyAge(true);
    setAcademyAgeError(null);
    try {
      await onUpdateAcademyMinPromotionAge(parsed);
    } catch (err) {
      setAcademyAgeError(formatFirestoreError(err));
    } finally {
      setSavingAcademyAge(false);
    }
  };

  const getAcademyPromotionEligibility = (player: Player) => {
    const rawBirth = (player.birthDate || '').trim();
    if (!rawBirth || !isValidIsoDate(rawBirth)) {
      return {
        canPromote: false,
        reason: 'Isi tanggal lahir dulu',
        statusType: 'NO_BIRTHDATE' as const,
      };
    }
    const ageOnRef = calculateAgeOnDate(rawBirth, ageReferenceDate);
    if (ageOnRef === null) {
      return {
        canPromote: false,
        reason: 'Isi tanggal lahir dulu',
        statusType: 'NO_BIRTHDATE' as const,
      };
    }
    if (ageOnRef >= academyMinPromotionAge) {
      return {
        canPromote: true,
        reason: `Bisa (${ageOnRef} th)`,
        statusType: 'ELIGIBLE' as const,
      };
    }
    const eligibleIso = getDateWhenTurningAge(rawBirth, academyMinPromotionAge);
    const eligibleDisplay = eligibleIso ? formatBirthDateDisplay(eligibleIso) : '-';
    return {
      canPromote: false,
      reason: `Cukup umur ${academyMinPromotionAge} pada ${eligibleDisplay}`,
      statusType: 'TOO_YOUNG' as const,
    };
  };

  const handleExecutePromote = async (player: Player) => {
    setPromotingId(player.id);
    setPromoteError(null);
    try {
      await onPromotePlayer(player);
    } catch (err) {
      setPromoteError(formatFirestoreError(err));
    } finally {
      setPromotingId(null);
    }
  };

  // Sumber pemain yang ditampilkan pada halaman ini
  const categoryPlayers = useMemo(() => {
    if (category !== 'U21') {
      return players.filter((p) => p.category === category);
    }

    if (onlyU21Category) {
      return players.filter((p) => p.category === 'U21');
    }

    return players.filter((p) => {
      const isAllowedCat =
        p.category === 'U21' ||
        p.category === 'FIRST_TEAM' ||
        (includeAcademy && p.category === 'ACADEMY');
      if (!isAllowedCat) return false;

      const resolved = resolvePlayerAge(p, ageReferenceDate);
      // Pemain yang tidak punya tanggal lahir atau usia manual hanya muncul kalau berkategori U21
      if (resolved.age === null) {
        return p.category === 'U21';
      }

      return resolved.age <= u21AgeLimit;
    });
  }, [
    players,
    category,
    onlyU21Category,
    includeAcademy,
    ageReferenceDate,
    u21AgeLimit,
  ]);

  // Upcoming HG promotions list
  const upcomingPromotions = useMemo(() => {
    return categoryPlayers
      .filter((p) => p.statusPromotionDate && p.statusPromotionDate.trim())
      .sort((a, b) => a.statusPromotionDate.localeCompare(b.statusPromotionDate));
  }, [categoryPlayers]);

  // Filtered players
  const filteredPlayers = useMemo(() => {
    return categoryPlayers.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (positionFilter !== 'ALL' && p.position !== positionFilter) return false;
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesNat = p.nationality.toLowerCase().includes(q);
        const matchesSecNat = p.secondaryNationality?.toLowerCase().includes(q);
        const matchesPos = p.position.toLowerCase().includes(q);
        const matchesPrevClub = p.previousClub?.toLowerCase().includes(q);
        if (!matchesName && !matchesNat && !matchesSecNat && !matchesPos && !matchesPrevClub) {
          return false;
        }
      }
      return true;
    });
  }, [categoryPlayers, statusFilter, positionFilter, debouncedSearch]);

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
    if (cat === 'FIRST_TEAM') return 'Skuad Utama';
    if (cat === 'U21') return 'U21';
    return 'Akademi';
  };

  const getCategoryBadgeTone = (cat: PlayerCategory): CategoryTone => {
    if (cat === 'FIRST_TEAM') return 'info';
    if (cat === 'U21') return 'success';
    return 'warning';
  };

  const eligibleAcademyCount = useMemo(
    () =>
      category === 'ACADEMY'
        ? categoryPlayers.filter((p) => getAcademyPromotionEligibility(p).canPromote)
            .length
        : 0,
    [category, categoryPlayers, ageReferenceDate, academyMinPromotionAge]
  );

  return (
    <div className="space-y-[var(--space-16)]">
      {/* Compact PageHero */}
      <PageHero
        breadcrumbs={[
          { label: 'Skuad' },
          { label: title },
          { label: `Musim ${currentSeason.seasonYear}` },
        ]}
        moduleGroup="squad"
        icon={
          category === 'ACADEMY' ? (
            <GraduationCap className="w-5 h-5" />
          ) : (
            <Users className="w-5 h-5" />
          )
        }
        eyebrow={`Skuad · Musim ${currentSeason.seasonYear}`}
        title={title}
        subtitle={
          category === 'ACADEMY'
            ? `Pantau perkembangan pemain Akademi, kelayakan promosi minimal ${academyMinPromotionAge} th, dan jadwal naik status Homegrown.`
            : `Pantau pemain muda (batas usia ≤ ${u21AgeLimit} th), kategori U21, dan jadwal kenaikan status binaan klub.`
        }
        actions={
          <Button
            type="button"
            variant="primary"
            onClick={() => onAddPlayer(category)}
            className="w-full sm:w-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah {title}</span>
          </Button>
        }
      />

      {/* Ringkasan KPI Kategori */}
      <section aria-label={`Ringkasan ${title}`}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--space-12)]">
          <StaggerItem index={0}>
            <KpiCard
              accentCategory="squad"
              label={`Total Pemain ${title}`}
              numericValue={categoryPlayers.length}
              hint={`Acuan: ${formatBirthDateDisplay(ageReferenceDate)}`}
              icon={
                category === 'ACADEMY' ? (
                  <GraduationCap className="w-4 h-4" />
                ) : (
                  <Users className="w-4 h-4" />
                )
              }
              iconCategory="squad"
            />
          </StaggerItem>
          <StaggerItem index={1}>
            <KpiCard
              accentCategory="success"
              label="Jadwal Naik Status HG"
              numericValue={upcomingPromotions.length}
              hint="Terjadwal ke HGN / HGC"
              icon={<Sparkles className="w-4 h-4" />}
              iconCategory="success"
            />
          </StaggerItem>
          <StaggerItem index={2}>
            {category === 'ACADEMY' ? (
              <KpiCard
                accentCategory="club"
                label="Siap Dipromosikan"
                numericValue={eligibleAcademyCount}
                hint={`Usia ≥ ${academyMinPromotionAge} th`}
                icon={<ArrowUpRight className="w-4 h-4" />}
                iconCategory="club"
              />
            ) : (
              <KpiCard
                accentCategory="club"
                label="Batas Usia U21"
                value={`≤ ${u21AgeLimit} th`}
                hint="Tersimpan per save"
                icon={<Calendar className="w-4 h-4" />}
                iconCategory="club"
              />
            )}
          </StaggerItem>
        </div>
      </section>

      {/* Upcoming HG Promotions Timeline */}
      <Card padding="md" className="space-y-[var(--space-12)]">
        <SectionHeader
          compact
          title="Jadwal Naik Status Homegrown yang Akan Datang"
          icon={<Sparkles className="w-4 h-4" />}
          category="squad"
          badge={<Badge tone="neutral" pill>{upcomingPromotions.length} Terjadwal</Badge>}
          className="pb-[var(--space-8)] border-b border-[var(--app-border)]"
        />

        {upcomingPromotions.length === 0 ? (
          <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] italic py-[var(--space-8)] break-words">
            Belum ada pemain {title} dengan jadwal tanggal naik status Homegrown (HGN/HGC). Anda dapat mengatur tanggal naik status saat menambah atau mengedit pemain.
          </p>
        ) : (
          <div className="flex items-center gap-[var(--space-12)] overflow-x-auto py-[var(--space-4)] scrollbar-none">
            {upcomingPromotions.map((p) => (
              <Card
                key={p.id}
                tone="level3"
                padding="sm"
                className="min-w-[200px] max-w-[240px] shrink-0 text-[length:var(--fs-xs)] hover:border-[var(--club-primary-border)] transition-colors duration-[var(--dur-fast)]"
              >
                <div className="flex items-center justify-between gap-[var(--space-8)] font-semibold text-[var(--app-text)] mb-[var(--space-4)]">
                  <span className="truncate" title={p.name}>
                    {p.name}
                  </span>
                  <Badge tone={getPositionBadgeTone(p.position)} className="shrink-0">
                    {p.position}
                  </Badge>
                </div>
                <div className="flex items-center gap-[var(--space-4)] text-[length:var(--fs-xs)] text-[var(--club-accent-text)] font-medium tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                  <span>{p.statusPromotionDate}</span>
                  <span className="text-[var(--app-text-muted)]">→</span>
                  <span className="font-bold">{p.targetStatusOnPromotion || 'HGC'}</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      {/* Pengaturan Khusus Halaman U21 */}
      {category === 'U21' && (
        <Card padding="md" className="space-y-[var(--space-12)] text-[length:var(--fs-xs)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--space-12)]">
            {/* Batas usia U21 */}
            <div className="flex items-center gap-[var(--space-8)] flex-wrap">
              <span className="text-[var(--app-text-secondary)] font-semibold">
                Batas usia U21:
              </span>
              <Input
                type="number"
                inputMode="numeric"
                min="10"
                max="40"
                size="sm"
                value={ageLimitDraft}
                onChange={(e) => setAgeLimitDraft(e.target.value)}
                disabled={savingAgeLimit}
                aria-label="Batas usia U21"
                containerClassName="w-16"
                className="text-center font-bold tabular-nums"
              />
              <span className="text-[var(--app-text-muted)]">tahun (tersimpan per save)</span>
              {Number(ageLimitDraft) !== u21AgeLimit && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSaveAgeLimit}
                  disabled={savingAgeLimit}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingAgeLimit ? 'Menyimpan...' : 'Simpan'}</span>
                </Button>
              )}
            </div>

            {/* Pilihan Filter Sumber Pemain U21 */}
            <div className="flex items-center gap-[var(--space-12)] flex-wrap">
              <div
                title={
                  onlyU21Category
                    ? 'Nonaktifkan "Hanya yang berkategori U21" untuk menyertakan Akademi'
                    : 'Tampilkan juga pemain Akademi dengan usia ≤ batas usia U21'
                }
                className={`min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-[var(--space-8)] px-[var(--space-12)] py-[var(--space-4)] rounded-[var(--r)] border border-[var(--app-border)] bg-[var(--bg-level-3)] ${
                  onlyU21Category ? 'opacity-45' : ''
                }`}
              >
                <Toggle
                  size="sm"
                  checked={includeAcademy}
                  disabled={onlyU21Category}
                  onChange={setIncludeAcademy}
                  ariaLabel="Sertakan Akademi"
                />
                <span className="text-[length:var(--fs-xs)] font-semibold text-[var(--app-text)]">
                  Sertakan Akademi
                </span>
              </div>

              <Chip
                active={onlyU21Category}
                onClick={() => setOnlyU21Category((prev) => !prev)}
              >
                Hanya yang berkategori U21
              </Chip>
            </div>
          </div>

          <div className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] leading-relaxed break-words">
            {onlyU21Category
              ? 'Menampilkan hanya pemain yang kategorinya diatur ke U21.'
              : `Menampilkan pemain berusia ≤ ${u21AgeLimit} th dari Skuad Utama & U21${
                  includeAcademy ? ' + Akademi' : ''
                } (pemain tanpa tanggal lahir/usia manual hanya tampil jika berkategori U21).`}
          </div>

          {ageLimitError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4" />}>
              <span className="font-mono text-[length:var(--fs-xs)] break-words">
                {ageLimitError}
              </span>
            </AppAlert>
          )}
        </Card>
      )}

      {/* Pengaturan Khusus Halaman Akademi */}
      {category === 'ACADEMY' && (
        <Card padding="md" className="space-y-[var(--space-8)] text-[length:var(--fs-xs)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)]">
            <div className="flex items-center gap-[var(--space-8)] flex-wrap">
              <span className="text-[var(--app-text-secondary)] font-semibold">
                Usia minimal promosi ke Tim Utama:
              </span>
              <Input
                type="number"
                inputMode="numeric"
                min="10"
                max="30"
                size="sm"
                value={academyMinAgeDraft}
                onChange={(e) => setAcademyMinAgeDraft(e.target.value)}
                disabled={savingAcademyAge}
                aria-label="Usia minimal promosi akademi"
                containerClassName="w-16"
                className="text-center font-bold tabular-nums"
              />
              <span className="text-[var(--app-text-muted)]">tahun (tersimpan per save)</span>
              {Number(academyMinAgeDraft) !== academyMinPromotionAge && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleSaveAcademyMinAge}
                  disabled={savingAcademyAge}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingAcademyAge ? 'Menyimpan...' : 'Simpan'}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] leading-relaxed break-words">
            Dihitung dari tanggal lahir pemain pada tanggal acuan usia musim ini ({formatBirthDateDisplay(ageReferenceDate)}). Pemain yang dipromosikan berpindah ke Skuad Utama dengan tanda Lulusan Akademi.
          </div>

          {academyAgeError && (
            <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4" />}>
              <span className="font-mono text-[length:var(--fs-xs)] break-words">
                {academyAgeError}
              </span>
            </AppAlert>
          )}
        </Card>
      )}

      {promoteError && (
        <AppAlert tone="danger" icon={<AlertCircle className="w-4 h-4" />}>
          <span className="font-mono text-[length:var(--fs-xs)] break-words">
            {promoteError}
          </span>
        </AppAlert>
      )}

      {/* Search & Filter bar */}
      <Card padding="md" className="space-y-[var(--space-12)]">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-[var(--space-12)]">
          {/* Search */}
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            placeholder={`Cari nama pemain ${title}, kebangsaan, atau posisi...`}
            containerClassName="flex-1"
          />

          <div className="flex items-center justify-between sm:justify-end gap-[var(--space-8)] shrink-0">
            <ResponsiveFilterControls
              activeFilterCount={activeFilterCount}
              onResetFilters={() => {
                setStatusFilter('ALL');
                setPositionFilter('ALL');
                setSearchQuery('');
              }}
            >
              <span className="text-[var(--app-text-muted)] shrink-0 flex items-center gap-[var(--space-4)] text-[length:var(--fs-xs)] font-medium">
                <Filter className="w-3.5 h-3.5" />
                Filter:
              </span>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={`${APP_SELECT_CLS} w-full md:w-auto`}
              >
                <option value="ALL">Semua Status</option>
                <option value="HGC">HGC</option>
                <option value="HGN">HGN</option>
                <option value="EU">EU</option>
                <option value="NON_EU">Non-EU</option>
              </select>

              <select
                value={positionFilter}
                onChange={(e) => setPositionFilter(e.target.value)}
                className={`${APP_SELECT_CLS} w-full md:w-auto`}
              >
                <option value="ALL">Semua Posisi</option>
                <option value="GK">Kiper (GK)</option>
                <option value="CB">CB</option>
                <option value="LB">LB</option>
                <option value="RB">RB</option>
                <option value="CDM">CDM</option>
                <option value="CM">CM</option>
                <option value="CAM">CAM</option>
                <option value="LW">LW</option>
                <option value="RW">RW</option>
                <option value="ST">ST</option>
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
                  Reset
                </Button>
              )}
            </ResponsiveFilterControls>

            <div className="flex items-center gap-[var(--space-8)] shrink-0">
              <TableDensityControl density={density} onChange={setDensity} />
              <ColumnVisibilityControl
                columns={columns}
                isVisible={isVisible}
                onToggle={toggleColumn}
                onReset={resetColumns}
                hiddenCount={hiddenCount}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Players Table / Mobile Cards */}
      {filteredPlayers.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-6 h-6" />}
          title={`Belum Ada Pemain di Kategori ${title}`}
          description={
            categoryPlayers.length === 0
              ? `Tambahkan pemain muda ke ${title} untuk memantau perkembangan dan tanggal kenaikan status binaan klub (HGC/HGN).`
              : 'Tidak ada pemain yang sesuai dengan filter pencarian.'
          }
          action={
            <Button type="button" variant="primary" onClick={() => onAddPlayer(category)}>
              <Plus className="w-4 h-4" />
              <span>Tambah Pemain {title} Sekarang</span>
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
                  {category === 'U21' && isVisible('category') && (
                    <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Kategori</th>
                  )}
                  {isVisible('age') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Usia</th>}
                  {isVisible('joinedSeason') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Musim Gabung</th>}
                  {isVisible('previousClub') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Klub Asal</th>}
                  {isVisible('nationality') && <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">Kebangsaan</th>}
                  {isVisible('status') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Status Kuota</th>}
                  {isVisible('promotionDate') && <th className="py-[var(--space-12)] px-[var(--space-16)] font-semibold">Tanggal Naik Status</th>}
                  {category === 'ACADEMY' && isVisible('eligibility') && (
                    <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Bisa Dipromosikan</th>
                  )}
                  {isVisible('notes') && <th className="py-[var(--space-12)] px-[var(--space-12)] font-semibold">Catatan</th>}
                  <th className="py-[var(--space-12)] px-[var(--space-16)] text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text-secondary)]">
                {visiblePlayers.map((player) => {
                  const academyEligibility =
                    category === 'ACADEMY' ? getAcademyPromotionEligibility(player) : null;
                  const isEditBlockedInU21 =
                    category === 'U21' && player.category === 'ACADEMY';

                  return (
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
                            currentSeason={currentSeason}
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
                      {category === 'U21' && isVisible('category') && (
                        <td className={`${cellPadCls} px-[var(--space-12)]`}>
                          <Badge tone={getCategoryBadgeTone(player.category)}>
                            {getCategoryLabel(player.category)}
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
                      {category === 'ACADEMY' && isVisible('eligibility') && academyEligibility && (
                        <td className={`${cellPadCls} px-[var(--space-12)]`}>
                          <Badge
                            tone={
                              academyEligibility.statusType === 'ELIGIBLE'
                                ? 'success'
                                : academyEligibility.statusType === 'NO_BIRTHDATE'
                                ? 'warning'
                                : 'neutral'
                            }
                          >
                            {academyEligibility.reason}
                          </Badge>
                        </td>
                      )}
                      {isVisible('notes') && (
                        <td
                          className={`${cellPadCls} px-[var(--space-12)] text-[var(--app-text-muted)] text-[length:var(--fs-xs)] max-w-[140px] truncate`}
                          title={player.notes || undefined}
                        >
                          {player.notes || '-'}
                        </td>
                      )}
                      <td className={`${cellPadCls} px-[var(--space-16)] text-right`}>
                        <div className="inline-flex items-center gap-[var(--space-4)]">
                          {category === 'ACADEMY' && academyEligibility ? (
                            <Button
                              type="button"
                              variant="neutral"
                              size="sm"
                              interactiveLift={false}
                              disabled={!academyEligibility.canPromote || promotingId === player.id}
                              onClick={() => setAcademyPromoteConfirm(player)}
                              title={
                                academyEligibility.canPromote
                                  ? 'Promosikan ke Tim Utama'
                                  : academyEligibility.reason
                              }
                              className={
                                academyEligibility.canPromote
                                  ? '!bg-[var(--club-primary-soft)] !border-[var(--club-primary-border)] !text-[var(--club-accent-text)]'
                                  : ''
                              }
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              <span>
                                {promotingId === player.id ? 'Memproses...' : 'Promosikan ke Tim Utama'}
                              </span>
                            </Button>
                          ) : (
                            player.category === 'U21' && (
                              <Button
                                type="button"
                                variant="neutral"
                                size="sm"
                                interactiveLift={false}
                                disabled={promotingId === player.id}
                                onClick={() => handleExecutePromote(player)}
                                title="Promosikan ke Skuad Utama"
                                className="!bg-[var(--club-primary-soft)] !border-[var(--club-primary-border)] !text-[var(--club-accent-text)]"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                <span>Promosikan</span>
                              </Button>
                            )
                          )}

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            interactiveLift={false}
                            disabled={isEditBlockedInU21}
                            onClick={() => onEditPlayer(player)}
                            title={
                              isEditBlockedInU21
                                ? 'Pemain akademi hanya bisa diedit dari halaman Akademi'
                                : 'Edit Pemain'
                            }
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
                  );
                })}
              </tbody>
            </table>
          </ScrollableTableContainer>

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-[var(--app-border)]">
            {visiblePlayers.map((player, idx) => {
              const academyEligibility =
                category === 'ACADEMY' ? getAcademyPromotionEligibility(player) : null;
              const isEditBlockedInU21 =
                category === 'U21' && player.category === 'ACADEMY';

              const menuItems: ActionMenuItem[] = [];
              if (category === 'ACADEMY' && academyEligibility) {
                menuItems.push({
                  id: 'promote',
                  label: academyEligibility.canPromote
                    ? 'Promosikan ke Tim Utama'
                    : `Promosi (${academyEligibility.reason})`,
                  icon: <ArrowUpRight className="w-4 h-4" />,
                  tone: 'accent',
                  disabled: !academyEligibility.canPromote || promotingId === player.id,
                  onClick: () => setAcademyPromoteConfirm(player),
                });
              } else if (player.category === 'U21') {
                menuItems.push({
                  id: 'promote',
                  label: 'Promosikan ke Skuad Utama',
                  icon: <ArrowUpRight className="w-4 h-4" />,
                  tone: 'accent',
                  disabled: promotingId === player.id,
                  onClick: () => handleExecutePromote(player),
                });
              }
              menuItems.push(
                {
                  id: 'edit',
                  label: isEditBlockedInU21
                    ? 'Edit (Hanya di Akademi)'
                    : 'Edit Pemain',
                  icon: <Edit2 className="w-4 h-4" />,
                  disabled: isEditBlockedInU21,
                  onClick: () => onEditPlayer(player),
                },
                {
                  id: 'delete',
                  label: 'Hapus Pemain',
                  icon: <Trash2 className="w-4 h-4" />,
                  tone: 'danger',
                  onClick: () => onDeletePlayer(player.id, player.name),
                }
              );

              return (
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
                          currentSeason={currentSeason}
                          allSeasons={seasons}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-[var(--space-8)] gap-y-[2px] text-[length:var(--fs-xs)] text-[var(--app-text-muted)] mt-[var(--space-8)] tabular-nums">
                        {category === 'U21' && (
                          <>
                            <Badge tone={getCategoryBadgeTone(player.category)}>
                              {getCategoryLabel(player.category)}
                            </Badge>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{player.nationality}</span>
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
                                <span className="inline-flex items-center gap-[var(--space-4)] text-[var(--app-text-secondary)]">
                                  <span>{resolved.age} th (manual)</span>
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
                            <span className="truncate max-w-[150px]" title={player.previousClub}>
                              Asal: {player.previousClub}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <ResponsiveActionMenu
                      ariaLabel={`Aksi untuk ${player.name}`}
                      items={menuItems}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-[var(--space-8)] pt-[var(--space-8)] border-t border-[var(--app-border)] text-[length:var(--fs-xs)]">
                    <div className="flex items-center gap-[var(--space-8)] flex-wrap">
                      {getStatusBadge(player.status)}
                      {player.statusPromotionDate && (
                        <span className="text-[length:var(--fs-xs)] text-[var(--app-text-secondary)] flex items-center gap-[var(--space-4)] tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                          <span>{player.statusPromotionDate}</span>
                        </span>
                      )}
                      {category === 'ACADEMY' && academyEligibility && (
                        <Badge
                          tone={
                            academyEligibility.statusType === 'ELIGIBLE'
                              ? 'success'
                              : academyEligibility.statusType === 'NO_BIRTHDATE'
                              ? 'warning'
                              : 'neutral'
                          }
                        >
                          {academyEligibility.reason}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {player.notes && (
                    <div className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] italic bg-[var(--bg-level-3)] p-[var(--space-8)] rounded-[var(--r)] break-words">
                      {player.notes}
                    </div>
                  )}
                </StaggerItem>
              );
            })}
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

      {/* Konfirmasi Promosi dari Akademi */}
      {academyPromoteConfirm && (
        <ConfirmModal
          isOpen={Boolean(academyPromoteConfirm)}
          onClose={() => setAcademyPromoteConfirm(null)}
          onConfirm={() => {
            const target = academyPromoteConfirm;
            if (target) {
              handleExecutePromote(target);
            }
          }}
          title="Promosikan ke Tim Utama?"
          message={`Apakah Anda yakin ingin mempromosikan "${academyPromoteConfirm.name}" dari Akademi ke Tim Utama? Pemain akan dipindahkan ke Skuad Utama dan ditandai sebagai Lulusan akademi musim ${currentSeason.seasonYear}.`}
          confirmLabel="Promosikan ke Tim Utama"
          isDestructive={false}
        />
      )}
    </div>
  );
};
