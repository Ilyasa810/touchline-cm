export type GameEdition = 'FC27' | 'FC26' | 'FC25';

export type League =
  | 'Premier League'
  | 'La Liga'
  | 'Serie A'
  | 'Bundesliga'
  | 'Ligue 1';

export type PlayerPosition =
  | 'GK'
  | 'CB'
  | 'LB'
  | 'RB'
  | 'LWB'
  | 'RWB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LM'
  | 'RM'
  | 'LW'
  | 'RW'
  | 'CF'
  | 'ST';

export type PlayerStatus = 'EU' | 'NON_EU' | 'HGN' | 'HGC';

export type PlayerCategory = 'FIRST_TEAM' | 'U21' | 'ACADEMY';

export interface AffiliateSeasonRow {
  id: string;
  seasonName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface AffiliateClubItem {
  id: string;
  clubName: string;
  league?: string;
  notes?: string;
  seasons: AffiliateSeasonRow[];
}

export interface AffiliateClubData {
  clubName: string;
  seasons: AffiliateSeasonRow[];
}

export interface LeagueRules {
  minSquad: number | null;
  maxSquad: number | null;
  minHgn: number | null;
  minHgc: number | null; // bagian dari HGN
  maxNonEu: number | null;
  notes: string;
}

export type EuropeanCompetitionId = 'UCL' | 'UEL' | 'UECL';

export const EUROPEAN_COMPETITION_LABELS: Record<EuropeanCompetitionId, string> = {
  UCL: 'UEFA Champions League',
  UEL: 'UEFA Europa League',
  UECL: 'UEFA Conference League',
};

export interface EuropeanCompetitionRules {
  maxListA: number | null;
  minGkListA: number | null;
  minGkTotal: number | null;
  minLocal: number | null; // HGN termasuk HGC
  minClubTrained: number | null; // HGC
  maxNonEu: number | null; // opsional, null = tidak dibatasi
  reduceMaxWhenLocalShort: boolean; // default true
  listBMaxAge: number; // default 21
  listBMinClubSeasons: number; // default 2 musim penuh sebelum musim ini
  maxKnockoutAdditions: number; // default 3
}

export interface EuropeanRegistrationSeasonData {
  enabled: boolean;
  competition: EuropeanCompetitionId;
  rulesByCompetition: Record<EuropeanCompetitionId, EuropeanCompetitionRules>;
  isInitialListLocked: boolean;
  initialListAPlayerIds: string[];
}

export const DEFAULT_EUROPEAN_COMPETITION_RULES: EuropeanCompetitionRules = {
  maxListA: 25,
  minGkListA: 2,
  minGkTotal: 3,
  minLocal: 8,
  minClubTrained: 4,
  maxNonEu: null,
  reduceMaxWhenLocalShort: true,
  listBMaxAge: 21,
  listBMinClubSeasons: 2,
  maxKnockoutAdditions: 3,
};

export function createDefaultEuropeanRulesByCompetition(): Record<
  EuropeanCompetitionId,
  EuropeanCompetitionRules
> {
  return {
    UCL: { ...DEFAULT_EUROPEAN_COMPETITION_RULES },
    UEL: { ...DEFAULT_EUROPEAN_COMPETITION_RULES },
    UECL: { ...DEFAULT_EUROPEAN_COMPETITION_RULES },
  };
}

export function createDefaultEuropeanRegistrationData(): EuropeanRegistrationSeasonData {
  return {
    enabled: false,
    competition: 'UCL',
    rulesByCompetition: createDefaultEuropeanRulesByCompetition(),
    isInitialListLocked: false,
    initialListAPlayerIds: [],
  };
}

export interface Player {
  id: string;
  userId: string;
  saveId: string;
  seasonId: string;
  name: string;
  position: PlayerPosition;
  nationality: string;
  secondaryNationality: string;
  status: PlayerStatus;
  statusPromotionDate: string; // YYYY-MM-DD atau kosong ""
  targetStatusOnPromotion: 'HGN' | 'HGC';
  category: PlayerCategory;
  age: number | null;
  birthDate?: string; // YYYY-MM-DD atau kosong ""
  joinedSeason?: string; // contoh "26/27" atau ""
  previousClub?: string; // klub asal opsional atau ""
  isAcademyGraduate?: boolean;
  academyPromotedSeason?: string; // contoh "26/27" atau ""
  isRegistered: boolean;
  isRegisteredEuropean?: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Season {
  id: string;
  userId: string;
  saveId: string;
  seasonYear: string; // contoh "26/27"
  order: number;
  ageReferenceDate?: string; // YYYY-MM-DD, default 1 Juli tahun awal musim (misal "2026-07-01")
  rules: LeagueRules;
  europeanRegistration?: EuropeanRegistrationSeasonData;
  affiliateClubs?: AffiliateClubItem[];
  affiliateClub?: AffiliateClubData;
  createdAt: string;
  updatedAt: string;
}

export type EnabledFeatureKey =
  | 'affiliateClub'
  | 'nutritionist'
  | 'trainingCenter'
  | 'medicalCenter'
  | 'worldTour'
  | 'ownerObjectives'
  | 'managerObjectives'
  | 'timeline';

export type EnabledFeatures = Record<EnabledFeatureKey, boolean>;

export const DEFAULT_ENABLED_FEATURES: EnabledFeatures = {
  affiliateClub: true,
  nutritionist: true,
  trainingCenter: true,
  medicalCenter: true,
  worldTour: true,
  ownerObjectives: true,
  managerObjectives: true,
  timeline: true,
};

export function isFeatureEnabled(
  save: Pick<CareerSave, 'enabledFeatures'> | null | undefined,
  key: EnabledFeatureKey
): boolean {
  if (!save?.enabledFeatures) return true;
  return save.enabledFeatures[key] !== false;
}

export type ClubThemeVibe = 'stadium' | 'broadcast' | 'classic' | 'minimal';
export type ClubHeroPattern = 'pitch' | 'stripes' | 'diagonal' | 'plain';

export interface ClubIdentity {
  logoDataUrl?: string;
  accentColor?: string;
  theme?: ClubThemeVibe;
  stadium?: string;
  nickname?: string;
  motto?: string;
  founded?: string;
  heroPattern?: ClubHeroPattern;
}

export interface CareerSave {
  id: string;
  userId: string;
  name: string;
  gameEdition: GameEdition;
  league: League;
  club: string;
  clubPrimaryColor?: string;
  clubSecondaryColor?: string;
  currentSeasonId?: string;
  u21AgeLimit?: number;
  academyMinPromotionAge?: number;
  enabledFeatures?: EnabledFeatures;
  identity?: ClubIdentity;
  createdAt: string;
  updatedAt: string;
}

export interface CustomClub {
  id: string;
  userId: string;
  league: League;
  clubName: string;
  createdAt: string;
}

export interface PromotionChange {
  playerId: string;
  playerName: string;
  oldStatus: PlayerStatus;
  newStatus: PlayerStatus;
  promotionDate: string;
  position: PlayerPosition;
  applied: boolean;
}

export type VerificationStatus = 'belum diverifikasi' | 'terverifikasi';

export interface TrophyRecord {
  id: string;
  namaKompetisi: string;
  jumlah: number;
  daftarTahun: string;
}

export interface SeasonPositionRecord {
  id: string;
  musim: string;
  posisi: string | number;
}

export interface ClubProfile {
  id: string;
  nama: string;
  liga: string;
  tahunBerdiri: number | string | null;
  kota: string;
  stadion: string;
  julukan: string;
  ringkasanSejarah: string;
  daftarGelar: TrophyRecord[];
  posisiLigaMusimTerakhir: SeasonPositionRecord[];
  statusVerifikasi: VerificationStatus;
  tanggalTerakhirDiperiksa: string | null;
  sumber: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ClubProfileSubTab = 'SUMMARY' | 'FINANCE' | 'HISTORY';

export type ClubFinanceEntryKind = 'INITIAL' | 'ADD' | 'SUBTRACT' | 'CORRECTION';

export interface ClubFinanceEntry {
  id: string;
  seasonId: string;
  seasonYear: string;
  gameDate: string; // YYYY-MM-DD
  kind: ClubFinanceEntryKind;
  changeType: string;
  amount: number; // besar nominal (>= 0 untuk ADD/SUBTRACT/CORRECTION; nilai awal untuk INITIAL)
  delta: number; // perubahan bertanda (+/-) yang diterapkan pada saldo berjalan
  balanceAfter: number; // saldo sesudah entri ini (dihitung berurutan)
  note: string;
  isCarryoverInitial?: boolean;
  targetBalanceInput?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClubFinanceData {
  id: string;
  saveId: string;
  userId: string;
  hasInitialBalance: boolean;
  changeTypes: string[];
  entries: ClubFinanceEntry[];
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_CLUB_FINANCE_CHANGE_TYPES: string[] = [
  'Pembelian pemain',
  'Penjualan pemain',
  'Sponsor atau hadiah',
  'Sanksi atau denda',
  'Biaya fasilitas',
  'Kejadian tak terduga',
  'Koreksi dari game',
  'Lainnya',
];

// ==========================================
// WORLD TOUR (Tur Dunia Pra-Musim Save)
// ==========================================

export interface WorldTourSettings {
  pointsWin: number;            // default 4
  pointsDraw: number;           // default 2
  pointsLoss: number;           // default 1
  pointsMinutesHigh: number;    // default 0.4 (main >= 60 menit)
  minMinutesHigh: number;       // default 60
  pointsMinutesLow: number;     // default 0.2 (main >= 30 menit)
  minMinutesLow: number;        // default 30
  pointsGoalForward: number;    // default 0.2 (gol khusus penyerang)
  pointsAssistMidfield: number; // default 0.2 (assist khusus gelandang)
  pointsCleanSheetDefGk: number;// default 0.5 (clean sheet khusus bek & kiper)
  pointsMotm: number;           // default 0.5 (Man of the Match)
  pointsPerPotential: number;   // default 1.0 (1 poin = +1 potensi)
}

export const DEFAULT_WORLD_TOUR_SETTINGS: WorldTourSettings = {
  pointsWin: 4,
  pointsDraw: 2,
  pointsLoss: 1,
  pointsMinutesHigh: 0.4,
  minMinutesHigh: 60,
  pointsMinutesLow: 0.2,
  minMinutesLow: 30,
  pointsGoalForward: 0.2,
  pointsAssistMidfield: 0.2,
  pointsCleanSheetDefGk: 0.5,
  pointsMotm: 0.5,
  pointsPerPotential: 1.0,
};

// Pemetaan Posisi Utama World Tour
export const ATTACKER_POSITIONS: PlayerPosition[] = ['ST', 'CF', 'LW', 'RW'];
export const MIDFIELDER_POSITIONS: PlayerPosition[] = ['CAM', 'CM', 'CDM', 'LM', 'RM'];
export const DEFENDER_GK_POSITIONS: PlayerPosition[] = ['CB', 'LB', 'RB', 'LWB', 'RWB', 'GK'];

export function isAttackerPosition(pos: PlayerPosition): boolean {
  return ATTACKER_POSITIONS.includes(pos);
}

export function isMidfielderPosition(pos: PlayerPosition): boolean {
  return MIDFIELDER_POSITIONS.includes(pos);
}

export function isDefenderOrGkPosition(pos: PlayerPosition): boolean {
  return DEFENDER_GK_POSITIONS.includes(pos);
}

export function getPositionGroupLabel(pos: PlayerPosition): 'Penyerang' | 'Gelandang' | 'Bek / Kiper' {
  if (isAttackerPosition(pos)) return 'Penyerang';
  if (isMidfielderPosition(pos)) return 'Gelandang';
  return 'Bek / Kiper';
}

export interface WorldTourOpponentItem {
  id: string;
  opponentClub: string;
  teamType?: string | null; // Opsional: "Promosi ke kasta tertinggi" | "Kasta terendah" | string | null
  notes?: string | null;
}

export interface WorldTourDay {
  id: string;
  dayNumber: number;
  title: string; // e.g. "Hari 1"
  opponents: WorldTourOpponentItem[];
}

export interface WorldTourPlayerMatchStats {
  playerId: string;
  playerName: string;
  position: PlayerPosition;
  category?: PlayerCategory | string;
  isDeletedFromSquad?: boolean;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheet: boolean;
  motm: boolean;
  performancePoints: number;
}

export type MatchResult = 'MENANG' | 'SERI' | 'KALAH';

export interface WorldTourMatch {
  id: string;
  dayId: string;
  opponentClub: string;
  opponentType?: string | null;
  result: MatchResult;
  score?: string | null; // e.g. "3 - 1"
  notes?: string | null;
  playerStats: WorldTourPlayerMatchStats[];
  teamPointsEarned: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorldTourStoreItem {
  id: string;
  name: string;
  pointCost: number;
  notes?: string | null;
  isRepeatable: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorldTourRedemption {
  id: string;
  itemId: string;
  itemName: string;
  pointCost: number;
  redeemedAt: string; // ISO string
}

export const DEFAULT_WORLD_TOUR_STORE_ITEMS: WorldTourStoreItem[] = [
  {
    id: 'item_additional_budget',
    name: 'Additional Budget',
    pointCost: 40,
    notes: 'Tambahan anggaran transfer klub',
    isRepeatable: false,
  },
  {
    id: 'item_affiliate_club',
    name: 'Affiliate Club',
    pointCost: 30,
    notes: 'Slot klub afiliasi tambahan',
    isRepeatable: false,
  },
  {
    id: 'item_nutritionist',
    name: 'Nutritionist',
    pointCost: 20,
    notes: 'Peningkatan staf nutrisi dan kebugaran pemain',
    isRepeatable: false,
  },
  {
    id: 'item_youth_staff',
    name: 'Youth Staff',
    pointCost: 17,
    notes: 'Peningkatan kualitas staf akademi muda',
    isRepeatable: false,
  },
  {
    id: 'item_potential_boost',
    name: 'Potential Boost',
    pointCost: 5,
    notes: 'Tambahan potensi untuk pengembangan pemain',
    isRepeatable: true,
  },
];

export interface AvailableClubItem {
  club: string;
  league?: string | null;
  country?: string | null;
}

export interface AvailableGameConfig {
  leagues: string[];
  clubs: AvailableClubItem[];
  hasInitialized?: boolean;
}

export const DEFAULT_AVAILABLE_LEAGUES: string[] = [
  'Premier League (Inggris)',
  'EFL Championship (Inggris)',
  'EFL League One (Inggris)',
  'EFL League Two (Inggris)',
  'LALIGA EA SPORTS (Spanyol)',
  'LALIGA HYPERMOTION (Spanyol)',
  'Bundesliga (Jerman)',
  'Bundesliga 2 (Jerman)',
  '3. Liga (Jerman)',
  'Serie A (Italia)',
  'Serie B (Italia)',
  'Ligue 1 (Prancis)',
  'Ligue 2 (Prancis)',
  'Liga Portugal (Portugal)',
  'Eredivisie (Belanda)',
  'Pro League (Belgia)',
  'Scottish Premiership (Skotlandia)',
  'Süper Lig (Turki)',
  'Ekstraklasa (Polandia)',
  'Bundesliga (Austria)',
  'Swiss Super League (Swiss)',
  'Liga 1 (Rumania)',
  'Allsvenskan (Swedia)',
  'MLS (Amerika Serikat dan Kanada)',
  'Liga MX (Meksiko)',
  'Liga Profesional de Fútbol (Argentina)',
  'Saudi Pro League (Arab Saudi)',
  'K League 1 (Korea Selatan)',
  'Chinese Super League (China)',
  'A-League Men (Australia dan Selandia Baru)',
];

export interface RewardCatalogItem {
  id: string;
  name: string;        // nama jenis, misal: "Tambahan budget klub"
  description: string; // deskripsi efek di game
  unitNote: string;    // catatan satuan nilai, misal: "nilai dalam £"
}

export const DEFAULT_REWARD_CATALOG: RewardCatalogItem[] = [
  {
    id: 'cat_budget',
    name: 'Tambahan budget klub',
    description: 'Menambah anggaran transfer atau kas klub di career mode',
    unitNote: 'nilai dalam £',
  },
  {
    id: 'cat_affiliate',
    name: 'Slot klub afiliasi',
    description: 'Membuka slot tambahan untuk menjalin kemitraan klub afiliasi baru',
    unitNote: 'membuka satu slot',
  },
  {
    id: 'cat_nutritionist',
    name: 'Level Nutritionist',
    description: 'Meningkatkan staf nutrisi guna mengoptimalkan kebugaran dan stamina',
    unitNote: 'naik satu level',
  },
  {
    id: 'cat_youth_staff',
    name: 'Youth Staff',
    description: 'Menambah staf pencari bakat atau pelatih akademi usia muda',
    unitNote: 'tambah staf pemuda',
  },
  {
    id: 'cat_potential_boost',
    name: 'Potential Boost',
    description: 'Memberikan tambahan potensi maksimal untuk pengembangan satu pemain',
    unitNote: 'tambahan potensi untuk satu pemain, dalam angka',
  },
  {
    id: 'cat_training_camp',
    name: 'Slot Training Camp',
    description: 'Membuka slot pemusatan latihan intensif tambahan',
    unitNote: 'membuka satu slot latihan',
  },
  {
    id: 'cat_gym',
    name: 'Slot Gym',
    description: 'Membuka slot latihan gym khusus penguatan fisik dan ketahanan pemain',
    unitNote: 'membuka satu slot gym',
  },
  {
    id: 'cat_medical_center',
    name: 'Level Medical Center',
    description: 'Meningkatkan fasilitas medis klub untuk mempercepat masa pemulihan cedera',
    unitNote: 'naik satu level',
  },
  {
    id: 'cat_loan_to_permanent',
    name: 'Permanenkan pemain pinjaman',
    description: 'Satu pemain yang sedang dipinjam langsung menjadi permanen di tim (pengguna menulis nama pemainnya)',
    unitNote: 'satu pemain pinjaman',
  },
  {
    id: 'cat_additional_player',
    name: 'Pemain tambahan masuk tim',
    description: 'Satu pemain baru langsung bergabung ke tim (pengguna menulis nama pemainnya)',
    unitNote: 'satu pemain baru',
  },
];

/**
 * Memastikan jika ada jenis 'Pemain khusus' dari save lama, otomatis diubah menjadi:
 * 1. 'Permanenkan pemain pinjaman'
 * 2. 'Pemain tambahan masuk tim'
 */
export function migrateRewardCatalogItems(
  catalog?: RewardCatalogItem[] | null
): { catalog: RewardCatalogItem[]; wasMigrated: boolean } {
  if (!catalog || !Array.isArray(catalog) || catalog.length === 0) {
    return { catalog: [...DEFAULT_REWARD_CATALOG], wasMigrated: true };
  }

  let wasMigrated = false;
  const migrated: RewardCatalogItem[] = [];

  for (let i = 0; i < catalog.length; i++) {
    const item = catalog[i];
    const rawName = String(item.name || '').trim();
    const isSpecialPlayer =
      rawName.toLowerCase() === 'pemain khusus' ||
      item.id === 'cat_special_player';

    if (isSpecialPlayer) {
      wasMigrated = true;
      const hasLoanPerm = catalog.some(
        (c) => String(c.name || '').trim().toLowerCase() === 'permanenkan pemain pinjaman'
      );
      const hasAddPlayer = catalog.some(
        (c) => String(c.name || '').trim().toLowerCase() === 'pemain tambahan masuk tim'
      );

      if (!hasLoanPerm) {
        migrated.push({
          id: 'cat_loan_to_permanent',
          name: 'Permanenkan pemain pinjaman',
          description: 'Satu pemain yang sedang dipinjam langsung menjadi permanen di tim (pengguna menulis nama pemainnya)',
          unitNote: 'satu pemain pinjaman',
        });
      }
      if (!hasAddPlayer) {
        migrated.push({
          id: 'cat_additional_player',
          name: 'Pemain tambahan masuk tim',
          description: 'Satu pemain baru langsung bergabung ke tim (pengguna menulis nama pemainnya)',
          unitNote: 'satu pemain baru',
        });
      }
    } else if (rawName) {
      migrated.push(item);
    }
  }

  return { catalog: migrated, wasMigrated };
}

export interface WorldTourData {
  id: string;
  saveId: string;
  userId: string;
  isCompleted: boolean;
  completedAt?: string | null;
  settings: WorldTourSettings;
  days: WorldTourDay[];
  matches: WorldTourMatch[];
  storeItems?: WorldTourStoreItem[];
  redemptions?: WorldTourRedemption[];
  availableGameConfig?: AvailableGameConfig;
  rewardCatalog?: RewardCatalogItem[];
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// NUTRITIONIST (Per Save, Ceklis Per Musim)
// ==========================================

export interface NutritionistBonus {
  id: string;
  attribute: string; // contoh: 'Potential', 'Stamina', 'Strength', atau atribut ketikan sendiri
  value: number;
}

export type NutritionistRecurringPeriod = 'MONTHLY' | 'YEARLY';

export interface NutritionistSlot {
  id: string;
  slotNumber: number; // 1, 2, 3, ... menentukan urutan pembukaan
  name: string;       // nama kelompok umur, contoh: "U18"
  minAge: number | null; // opsional, null = tanpa batas bawah
  maxAge: number | null; // opsional, null = semua pemain
  unlockCost: number; // biaya buka sekali bayar dalam euro (€)
  recurringCost: number | null; // biaya berkala opsional
  recurringPeriod: NutritionistRecurringPeriod | null; // bulanan / tahunan
  bonuses: NutritionistBonus[];
  defaultPresetId?: string | null; // ID bawaan jika berasal dari 5 slot awal
}

export interface NutritionistUnlockRecord {
  id: string;
  slotId: string;
  slotNumber: number;
  slotName: string;
  costPaid: number;
  bonusesSnapshot: NutritionistBonus[];
  method: 'PAID' | 'WORLD_TOUR_TOKEN';
  seasonId: string;
  seasonYear: string;
  unlockedAt: string;
}

export interface NutritionistData {
  id: string;
  saveId: string;
  userId: string;
  slots: NutritionistSlot[];
  unlockHistory: NutritionistUnlockRecord[];
  appliedBySeason: Record<string, string[]>; // map seasonId -> array of playerIds ("Sudah diterapkan di game")
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_NUTRITIONIST_SLOTS: NutritionistSlot[] = [
  {
    id: 'nutri_slot_1',
    slotNumber: 1,
    name: 'U18',
    minAge: null,
    maxAge: 18,
    unlockCost: 100000,
    recurringCost: null,
    recurringPeriod: null,
    bonuses: [{ id: 'b1_potential', attribute: 'Potential', value: 1 }],
    defaultPresetId: 'nutri_slot_1',
  },
  {
    id: 'nutri_slot_2',
    slotNumber: 2,
    name: 'U21',
    minAge: null,
    maxAge: 21,
    unlockCost: 200000,
    recurringCost: null,
    recurringPeriod: null,
    bonuses: [
      { id: 'b2_potential', attribute: 'Potential', value: 2 },
      { id: 'b2_stamina', attribute: 'Stamina', value: 1 },
    ],
    defaultPresetId: 'nutri_slot_2',
  },
  {
    id: 'nutri_slot_3',
    slotNumber: 3,
    name: 'U24',
    minAge: null,
    maxAge: 24,
    unlockCost: 300000,
    recurringCost: null,
    recurringPeriod: null,
    bonuses: [
      { id: 'b3_potential', attribute: 'Potential', value: 2 },
      { id: 'b3_stamina', attribute: 'Stamina', value: 1 },
      { id: 'b3_strength', attribute: 'Strength', value: 1 },
    ],
    defaultPresetId: 'nutri_slot_3',
  },
  {
    id: 'nutri_slot_4',
    slotNumber: 4,
    name: 'U28',
    minAge: null,
    maxAge: 28,
    unlockCost: 400000,
    recurringCost: null,
    recurringPeriod: null,
    bonuses: [
      { id: 'b4_potential', attribute: 'Potential', value: 3 },
      { id: 'b4_stamina', attribute: 'Stamina', value: 1 },
      { id: 'b4_strength', attribute: 'Strength', value: 1 },
    ],
    defaultPresetId: 'nutri_slot_4',
  },
  {
    id: 'nutri_slot_5',
    slotNumber: 5,
    name: 'Semua pemain',
    minAge: null,
    maxAge: null,
    unlockCost: 500000,
    recurringCost: null,
    recurringPeriod: null,
    bonuses: [
      { id: 'b5_potential', attribute: 'Potential', value: 4 },
      { id: 'b5_stamina', attribute: 'Stamina', value: 2 },
      { id: 'b5_strength', attribute: 'Strength', value: 2 },
    ],
    defaultPresetId: 'nutri_slot_5',
  },
];

// ==========================================
// TRAINING CENTER (Per Save)
// ==========================================

export type TrainingCampRecurringPeriod = 'MONTHLY' | 'YEARLY';

export interface TrainingCampSettings {
  currentGameDate: string; // YYYY-MM-DD
  currency: string;        // default '€'
  onePlayerPerSlot: boolean; // default true
  attributeCap: number | null; // null = tanpa batas
}

export interface TrainingCampAttributeItem {
  id: string;
  name: string;
  monthsPerPoint: number; // bilangan bulat >= 1 (+1 setiap N bulan)
  isGoalkeeper?: boolean;
}

export interface TrainingCampLevel {
  id: string;
  levelNumber: number;
  name: string;
  slotCount: number; // default 2
  unlockCost: number;
  recurringCost: number | null;
  recurringPeriod: TrainingCampRecurringPeriod | null;
}

export interface TrainingCampUnlockRecord {
  id: string;
  levelId: string;
  levelNumber: number;
  levelName: string;
  slotCount: number | null;
  costPaid: number;
  gameDate: string;
  seasonYear: string;
  unlockedAt: string;
}

export type TrainingCampTrainingType = 'ATTRIBUTE' | 'POSITION' | 'OTHER';

export interface TrainingCampAssignment {
  id: string;
  levelId: string;
  levelNumber: number;
  slotIndex: number; // 1-based index di dalam level
  playerId: string;
  playerName: string;
  playerPosition: PlayerPosition;
  trainingType: TrainingCampTrainingType;
  attributeName: string; // nama atribut, posisi target, atau nama latihan lainnya
  monthsPerPoint: number; // untuk ATTRIBUTE (+1 setiap N bulan)
  durationMonths: number | null; // untuk POSITION dan OTHER (lama latihan bulan)
  initialValue: number; // untuk ATTRIBUTE
  startDate: string; // YYYY-MM-DD
  appliedPoints: number; // untuk ATTRIBUTE
  isApplied: boolean; // untuk POSITION dan OTHER
  notes: string; // catatan untuk OTHER (string kosong jika tidak ada)
  assignedAt: string;
}

export interface TrainingCampSlotHistoryRecord {
  id: string;
  levelId: string;
  levelNumber: number;
  levelName: string;
  slotIndex: number;
  playerId: string;
  playerName: string;
  playerPosition: PlayerPosition;
  trainingType: TrainingCampTrainingType;
  attributeName: string;
  monthsPerPoint: number;
  durationMonths: number | null;
  initialValue: number;
  finalValue: number;
  totalGainDue: number;
  appliedPoints: number;
  isApplied: boolean;
  monthsElapsed: number;
  resultLabel: string;
  notes: string;
  startDate: string;
  endDate: string;
  seasonYear: string;
  removedAt: string;
}

export type TrainingCenterBranch = 'CAMP' | 'GYM';

export interface TrainingFacilityData {
  attributeCatalog: TrainingCampAttributeItem[];
  levels: TrainingCampLevel[];
  levelUnlockHistory: TrainingCampUnlockRecord[];
  assignments: TrainingCampAssignment[];
  slotHistory: TrainingCampSlotHistoryRecord[];
}

export interface TrainingCenterData {
  id: string;
  saveId: string;
  userId: string;
  settings: TrainingCampSettings;
  attributeCatalog: TrainingCampAttributeItem[];
  levels: TrainingCampLevel[];
  levelUnlockHistory: TrainingCampUnlockRecord[];
  assignments: TrainingCampAssignment[];
  slotHistory: TrainingCampSlotHistoryRecord[];
  gym?: TrainingFacilityData;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_TRAINING_CAMP_ATTRIBUTES: TrainingCampAttributeItem[] = [
  // N = 1
  { id: 'tc_attr_crossing', name: 'Crossing', monthsPerPoint: 1, isGoalkeeper: false },
  { id: 'tc_attr_short_passing', name: 'Short Passing', monthsPerPoint: 1, isGoalkeeper: false },
  { id: 'tc_attr_penalties', name: 'Penalties', monthsPerPoint: 1, isGoalkeeper: false },
  { id: 'tc_attr_fk_accuracy', name: 'Free Kick Accuracy', monthsPerPoint: 1, isGoalkeeper: false },
  { id: 'tc_attr_curve', name: 'Curve', monthsPerPoint: 1, isGoalkeeper: false },
  // N = 2
  { id: 'tc_attr_finishing', name: 'Finishing', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_long_passing', name: 'Long Passing', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_ball_control', name: 'Ball Control', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_dribbling', name: 'Dribbling', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_volleys', name: 'Volleys', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_heading_accuracy', name: 'Heading Accuracy', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_shot_power', name: 'Shot Power', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_long_shots', name: 'Long Shots', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_def_awareness', name: 'Defensive Awareness', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_standing_tackle', name: 'Standing Tackle', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'tc_attr_sliding_tackle', name: 'Sliding Tackle', monthsPerPoint: 2, isGoalkeeper: false },
  // N = 3
  { id: 'tc_attr_vision', name: 'Vision', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'tc_attr_att_position', name: 'Att. Position', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'tc_attr_composure', name: 'Composure', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'tc_attr_interceptions', name: 'Interceptions', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'tc_attr_reactions', name: 'Reactions', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'tc_attr_aggression', name: 'Aggression', monthsPerPoint: 3, isGoalkeeper: false },
  // Kiper (N = 2)
  { id: 'tc_attr_gk_diving', name: 'Diving', monthsPerPoint: 2, isGoalkeeper: true },
  { id: 'tc_attr_gk_handling', name: 'Handling', monthsPerPoint: 2, isGoalkeeper: true },
  { id: 'tc_attr_gk_kicking', name: 'Kicking', monthsPerPoint: 2, isGoalkeeper: true },
  { id: 'tc_attr_gk_positioning', name: 'Positioning', monthsPerPoint: 2, isGoalkeeper: true },
  { id: 'tc_attr_gk_reflexes', name: 'Reflexes', monthsPerPoint: 2, isGoalkeeper: true },
];

export const DEFAULT_GYM_ATTRIBUTES: TrainingCampAttributeItem[] = [
  { id: 'gym_attr_stamina', name: 'Stamina', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'gym_attr_strength', name: 'Strength', monthsPerPoint: 2, isGoalkeeper: false },
  { id: 'gym_attr_jumping', name: 'Jumping', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'gym_attr_balance', name: 'Balance', monthsPerPoint: 3, isGoalkeeper: false },
  { id: 'gym_attr_agility', name: 'Agility', monthsPerPoint: 4, isGoalkeeper: false },
  { id: 'gym_attr_acceleration', name: 'Acceleration', monthsPerPoint: 4, isGoalkeeper: false },
  { id: 'gym_attr_sprint_speed', name: 'Sprint Speed', monthsPerPoint: 4, isGoalkeeper: false },
];

export const DEFAULT_TRAINING_CAMP_LEVELS: TrainingCampLevel[] = [
  {
    id: 'tc_level_1',
    levelNumber: 1,
    name: 'Level 1',
    slotCount: 2,
    unlockCost: 100000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'tc_level_2',
    levelNumber: 2,
    name: 'Level 2',
    slotCount: 2,
    unlockCost: 200000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'tc_level_3',
    levelNumber: 3,
    name: 'Level 3',
    slotCount: 2,
    unlockCost: 300000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'tc_level_4',
    levelNumber: 4,
    name: 'Level 4',
    slotCount: 2,
    unlockCost: 450000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'tc_level_5',
    levelNumber: 5,
    name: 'Level 5',
    slotCount: 2,
    unlockCost: 500000,
    recurringCost: null,
    recurringPeriod: null,
  },
];

export const DEFAULT_GYM_LEVELS: TrainingCampLevel[] = [
  {
    id: 'gym_level_1',
    levelNumber: 1,
    name: 'Level 1',
    slotCount: 2,
    unlockCost: 100000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'gym_level_2',
    levelNumber: 2,
    name: 'Level 2',
    slotCount: 2,
    unlockCost: 180000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'gym_level_3',
    levelNumber: 3,
    name: 'Level 3',
    slotCount: 2,
    unlockCost: 265000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'gym_level_4',
    levelNumber: 4,
    name: 'Level 4',
    slotCount: 2,
    unlockCost: 400000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'gym_level_5',
    levelNumber: 5,
    name: 'Level 5',
    slotCount: 2,
    unlockCost: 515000,
    recurringCost: null,
    recurringPeriod: null,
  },
];

export const TRAINING_CAMP_BIG_TEAM_LEVELS: TrainingCampLevel[] = [
  {
    id: 'tc_level_1',
    levelNumber: 1,
    name: 'Level 1',
    slotCount: 2,
    unlockCost: 100000,
    recurringCost: null,
    recurringPeriod: null,
  },
  {
    id: 'tc_level_2',
    levelNumber: 2,
    name: 'Level 2',
    slotCount: 2,
    unlockCost: 200000,
    recurringCost: null,
    recurringPeriod: null,
  },
];

// ==========================================
// MEDICAL CENTER (Per Save)
// ==========================================

export type MedicalLevelId = 'basic' | 'intermediate' | 'advanced' | 'elite';

export interface MedicalLevelConfig {
  id: MedicalLevelId;
  levelNumber: number;
  name: string;
  buildCost: number;
  reductionPercent: number;
  annualMaintenanceCost: number | null;
}

export type MedicalUnlockMethod = 'BUILD' | 'REWARD';

export type MedicalRewardSourceType =
  | 'WORLD_TOUR_TOKEN'
  | 'OWNER_OBJECTIVE'
  | 'OTHER';

export interface MedicalUnlockRecord {
  id: string;
  levelId: MedicalLevelId;
  levelNumber: number;
  levelName: string;
  method: MedicalUnlockMethod;
  costPaid: number;
  rewardSourceType: MedicalRewardSourceType | null;
  rewardSourceLabel: string;
  seasonId: string;
  seasonYear: string;
  gameDate: string;
  unlockedAt: string;
}

export interface MedicalInjuryTypeConfig {
  id: string;
  name: string;
  effectivenessPercent: number;
}

export interface MedicalKeywordEntry {
  id: string;
  keyword: string;
  categoryId: string;
}

export type MedicalInjuryCategorySource = 'DICTIONARY' | 'AI' | 'MANUAL';

export interface MedicalCenterSettings {
  injuryTypes: MedicalInjuryTypeConfig[];
  keywordDictionary: MedicalKeywordEntry[];
  minDurationDays: number;
  maxDaysSavedPerInjury: number | null;
  adaptationMinNewDurationDays: number;
  adaptationNote: string;
}

export type MedicalDurationUnit = 'DAYS' | 'WEEKS' | 'MONTHS';

export type MedicalInjuryRecordSource = 'MANUAL' | 'UNEXPECTED_EVENT';

export interface MedicalInjuryRecord {
  id: string;
  playerId: string;
  playerName: string;
  playerPosition: PlayerPosition;
  injuryName: string;
  injuryNameId?: string;
  injuryTypeId: string;
  injuryTypeName: string;
  categorySource?: MedicalInjuryCategorySource | null;
  matchedKeyword?: string;
  effectivenessPercentSnapshot: number;
  injuryDate: string;
  originalDurationValue: number;
  originalDurationUnit: MedicalDurationUnit;
  originalDurationDays: number;
  appliedLevelId: MedicalLevelId | null;
  appliedLevelName: string;
  appliedLevelPercent: number;
  effectivePercent: number;
  daysSaved: number;
  newDurationDays: number;
  originalReturnDate: string;
  newReturnDate: string;
  isAppliedInGame: boolean;
  source?: MedicalInjuryRecordSource;
  sourceEventId?: string | null;
  sourceTaskId?: string | null;
  seasonId: string;
  seasonYear: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicalCenterData {
  id: string;
  saveId: string;
  userId: string;
  levels: MedicalLevelConfig[];
  unlockHistory: MedicalUnlockRecord[];
  settings: MedicalCenterSettings;
  injuryRecords: MedicalInjuryRecord[];
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_MEDICAL_LEVELS: MedicalLevelConfig[] = [
  {
    id: 'basic',
    levelNumber: 1,
    name: 'Basic',
    buildCost: 150000,
    reductionPercent: 5,
    annualMaintenanceCost: null,
  },
  {
    id: 'intermediate',
    levelNumber: 2,
    name: 'Intermediate',
    buildCost: 400000,
    reductionPercent: 10,
    annualMaintenanceCost: null,
  },
  {
    id: 'advanced',
    levelNumber: 3,
    name: 'Advanced',
    buildCost: 1000000,
    reductionPercent: 15,
    annualMaintenanceCost: null,
  },
  {
    id: 'elite',
    levelNumber: 4,
    name: 'Elite',
    buildCost: 7000000,
    reductionPercent: 20,
    annualMaintenanceCost: null,
  },
];

export const DEFAULT_MEDICAL_INJURY_TYPES: MedicalInjuryTypeConfig[] = [
  {
    id: 'inj_muscle',
    name: 'Otot / jaringan lunak',
    effectivenessPercent: 100,
  },
  {
    id: 'inj_ligament',
    name: 'Ligamen / sendi',
    effectivenessPercent: 75,
  },
  {
    id: 'inj_fracture',
    name: 'Patah tulang / operasi',
    effectivenessPercent: 50,
  },
  {
    id: 'inj_other',
    name: 'Lainnya / tidak diketahui',
    effectivenessPercent: 100,
  },
];

const buildDefaultKeywords = (
  categoryId: string,
  words: string[]
): MedicalKeywordEntry[] =>
  words.map((keyword, idx) => ({
    id: `kw_${categoryId}_${idx + 1}`,
    keyword,
    categoryId,
  }));

export const DEFAULT_MEDICAL_KEYWORD_DICTIONARY: MedicalKeywordEntry[] = [
  ...buildDefaultKeywords('inj_muscle', [
    'hamstring',
    'calf',
    'quad',
    'thigh',
    'groin',
    'adductor',
    'hip flexor',
    'muscle',
    'strain',
    'tendon',
    'tendinitis',
    'achilles',
    'bruise',
    'contusion',
    'knock',
    'otot',
    'memar',
  ]),
  ...buildDefaultKeywords('inj_ligament', [
    'acl',
    'anterior cruciate',
    'pcl',
    'posterior cruciate',
    'mcl',
    'lcl',
    'collateral',
    'cruciate',
    'ligament',
    'meniscus',
    'cartilage',
    'sprain',
    'dislocation',
    'shoulder',
    'knee',
    'ankle',
    'joint',
    'ligamen',
    'sendi',
    'engkel',
    'lutut',
  ]),
  ...buildDefaultKeywords('inj_fracture', [
    'fracture',
    'fractured',
    'broken',
    'break',
    'metatarsal',
    'tibia',
    'fibula',
    'femur',
    'rib',
    'collarbone',
    'clavicle',
    'skull',
    'jaw',
    'cheekbone',
    'surgery',
    'operation',
    'patah',
    'operasi',
  ]),
  ...buildDefaultKeywords('inj_other', [
    'illness',
    'flu',
    'virus',
    'covid',
    'fever',
    'infection',
    'concussion',
    'sakit',
    'demam',
  ]),
];

export const DEFAULT_MEDICAL_ADAPTATION_NOTE =
  'Batasi menit bermain di 2 laga pertama setelah kembali';

export const DEFAULT_MEDICAL_SETTINGS: MedicalCenterSettings = {
  injuryTypes: DEFAULT_MEDICAL_INJURY_TYPES,
  keywordDictionary: DEFAULT_MEDICAL_KEYWORD_DICTIONARY,
  minDurationDays: 7,
  maxDaysSavedPerInjury: null,
  adaptationMinNewDurationDays: 42,
  adaptationNote: DEFAULT_MEDICAL_ADAPTATION_NOTE,
};

// ==========================================
// OBJEKTIF OWNER (Per Save)
// ==========================================

export type OwnerObjectiveDeadlineType =
  | 'NONE'
  | 'END_OF_SEASON'
  | 'SEASON_RANGE'
  | 'SPECIFIC_DATE';

export type OwnerObjectiveStatus =
  | 'ACTIVE'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED';

export interface OwnerObjectiveCatalogItem {
  id: string;
  name: string;
}

export interface OwnerObjectiveRewardItem {
  id: string;
  categoryId: string;
  categoryName: string;
  description: string;
  value: string;
  isClaimed: boolean;
  claimedAt: string | null;
}

export interface OwnerObjectivePenaltyItem {
  id: string;
  categoryId: string;
  categoryName: string;
  description: string;
  value: string;
  isApplied: boolean;
  appliedAt: string | null;
}

export interface OwnerObjective {
  id: string;
  title: string;
  description: string;
  triggerReason: string;
  givenDate: string; // YYYY-MM-DD
  deadlineType: OwnerObjectiveDeadlineType;
  deadlineSeasonYear: string;
  deadlineSeasonStart: string;
  deadlineSeasonEnd: string;
  deadlineDate: string; // YYYY-MM-DD atau ""
  hasProgress: boolean;
  progressTarget: number | null;
  progressCurrent: number;
  progressUnit: string;
  trustOnSuccess: number | null;
  trustOnFailure: number | null;
  rewards: OwnerObjectiveRewardItem[];
  penalties: OwnerObjectivePenaltyItem[];
  status: OwnerObjectiveStatus;
  completedAt: string | null;
  completedGameDate: string;
  completedSeasonYear: string;
  isAutoGenerated?: boolean;
  autoEventId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerTrustHistoryEntry {
  id: string;
  gameDate: string;
  seasonYear: string;
  reason: string;
  objectiveId: string | null;
  objectiveTitle: string;
  sourceType: 'OBJECTIVE_STATUS' | 'MANUAL' | 'ACHIEVEMENT' | 'AUTO_EVENT';
  linkedStatusHistoryId: string | null;
  delta: number;
  previousValue: number;
  newValue: number;
  achievementName?: string;
  achievementTier?: string;
  achievementCatalogId?: string | null;
  achievementPoints?: number | null;
  achievementNotes?: string;
  achievementBreakdown?: string;
  createdAt: string;
}

export interface OwnerObjectiveStatusHistoryEntry {
  id: string;
  objectiveId: string;
  objectiveTitle: string;
  previousStatus: OwnerObjectiveStatus;
  newStatus: OwnerObjectiveStatus;
  gameDate: string;
  seasonYear: string;
  linkedTrustHistoryId: string | null;
  previousTrustValue: number;
  newTrustValue: number;
  createdAt: string;
}

export interface OwnerAchievementCatalogItem {
  id: string;
  keyword: string;
  tierName: string;
  points: number;
}

export interface OwnerAchievementScopeRule {
  id: string;
  name: string;
  keywords: string; // comma-separated, kosong untuk "umum"
  positivePoints: number;
  negativePoints: number;
  isGeneral?: boolean;
}

export interface OwnerObjectivesSettings {
  maxActiveObjectives: number;
  trustMin: number;
  trustMax: number;
  defaultTrustValue: number;
  defaultTrustOnSuccess: number;
  defaultTrustOnFailure: number;
  itemCatalog: OwnerObjectiveCatalogItem[];
  achievementCatalog: OwnerAchievementCatalogItem[];
  achievementPositiveDirections: string[];
  achievementNegativeDirections: string[];
  achievementScopes: OwnerAchievementScopeRule[];
  achievementAutoAiOnLowConfidence: boolean;
  achievementAiMinPoints: number;
  achievementAiMaxPoints: number;
  achievementRepeatPercent: number;
  achievementSeasonMaxPositive: number | null;
  achievementSeasonMaxNegative: number | null;
}

export interface OwnerObjectivesData {
  id: string;
  saveId: string;
  userId: string;
  trustValue: number;
  settings: OwnerObjectivesSettings;
  objectives: OwnerObjective[];
  trustHistory: OwnerTrustHistoryEntry[];
  statusHistory: OwnerObjectiveStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_OWNER_OBJECTIVE_CATALOG: OwnerObjectiveCatalogItem[] = [
  { id: 'obj_cat_budget', name: 'Budget klub' },
  { id: 'obj_cat_facility', name: 'Level fasilitas' },
  { id: 'obj_cat_reputation', name: 'Reputasi klub' },
  { id: 'obj_cat_staff', name: 'Staf' },
  { id: 'obj_cat_slot', name: 'Slot atau kapasitas' },
  { id: 'obj_cat_other', name: 'Lainnya' },
];

export const DEFAULT_OWNER_ACHIEVEMENT_CATALOG: OwnerAchievementCatalogItem[] = [
  { id: 'ach_treble', keyword: 'treble', tierName: 'Luar biasa', points: 25 },
  { id: 'ach_ucl', keyword: 'champions league', tierName: 'Luar biasa', points: 20 },
  { id: 'ach_double', keyword: 'double', tierName: 'Luar biasa', points: 18 },
  { id: 'ach_league', keyword: 'league title / champion / juara liga', tierName: 'Besar', points: 15 },
  { id: 'ach_promo', keyword: 'promotion / promoted / promosi', tierName: 'Besar', points: 12 },
  { id: 'ach_cup', keyword: 'domestic cup / piala', tierName: 'Sedang', points: 8 },
  { id: 'ach_europe', keyword: 'qualify for europe / lolos eropa', tierName: 'Sedang', points: 6 },
  { id: 'ach_record', keyword: 'club record / rekor klub', tierName: 'Sedang', points: 5 },
  { id: 'ach_win_derby', keyword: 'win derby / menang derby', tierName: 'Kecil', points: 4 },
  { id: 'ach_beat_rival', keyword: 'beat rival / kalahkan rival', tierName: 'Kecil', points: 4 },
  { id: 'ach_cup_final', keyword: 'cup final', tierName: 'Kecil', points: 4 },
  { id: 'ach_unbeaten', keyword: 'unbeaten / tak terkalahkan', tierName: 'Kecil', points: 3 },
  { id: 'ach_relegation', keyword: 'relegation / degradasi', tierName: 'Negatif', points: -20 },
  { id: 'ach_fail_qualify', keyword: 'failed to qualify / gagal lolos', tierName: 'Negatif', points: -8 },
  { id: 'ach_lower_ko', keyword: 'knocked out by lower / disingkirkan klub divisi bawah', tierName: 'Negatif', points: -6 },
  { id: 'ach_lost_derby', keyword: 'lost derby / kalah derby', tierName: 'Negatif', points: -4 },
  { id: 'ach_losing_streak', keyword: 'losing streak / beruntun kalah', tierName: 'Negatif', points: -4 },
];

export const DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS: string[] = [
  'menang',
  'juara',
  'won',
  'win',
  'beat',
  'champion',
  'winner',
  'promosi',
  'promoted',
  'lolos',
  'qualify',
  'qualified',
  'rekor',
  'record',
  'unbeaten',
  'tak terkalahkan',
  'cetak',
  'comeback',
];

export const DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS: string[] = [
  'kalah',
  'lost',
  'tersingkir',
  'disingkirkan',
  'eliminated',
  'knocked out',
  'out of',
  'gagal',
  'failed',
  'degradasi',
  'relegated',
  'beruntun kalah',
  'losing streak',
  'tersungkur',
];

export const DEFAULT_OWNER_ACHIEVEMENT_SCOPES: OwnerAchievementScopeRule[] = [
  {
    id: 'scope_derby',
    name: 'Derby atau rival',
    keywords: 'derby, rival, el clasico',
    positivePoints: 4,
    negativePoints: -4,
    isGeneral: false,
  },
  {
    id: 'scope_cup',
    name: 'Piala domestik',
    keywords: 'cup, piala, fa cup, carabao, copa, coppa, pokal',
    positivePoints: 8,
    negativePoints: -6,
    isGeneral: false,
  },
  {
    id: 'scope_league',
    name: 'Liga',
    keywords: 'liga, league, title, klasemen',
    positivePoints: 15,
    negativePoints: -8,
    isGeneral: false,
  },
  {
    id: 'scope_europe',
    name: 'Eropa',
    keywords: 'champions league, europa, conference, eropa, uefa',
    positivePoints: 20,
    negativePoints: -8,
    isGeneral: false,
  },
  {
    id: 'scope_promo_relegation',
    name: 'Promosi atau degradasi',
    keywords: 'promosi, promoted, relegation, relegated, degradasi',
    positivePoints: 12,
    negativePoints: -20,
    isGeneral: false,
  },
  {
    id: 'scope_general',
    name: 'Umum',
    keywords: '',
    positivePoints: 2,
    negativePoints: -2,
    isGeneral: true,
  },
];

export const DEFAULT_OWNER_OBJECTIVES_SETTINGS: OwnerObjectivesSettings = {
  maxActiveObjectives: 4,
  trustMin: 0,
  trustMax: 100,
  defaultTrustValue: 50,
  defaultTrustOnSuccess: 5,
  defaultTrustOnFailure: -5,
  itemCatalog: DEFAULT_OWNER_OBJECTIVE_CATALOG,
  achievementCatalog: DEFAULT_OWNER_ACHIEVEMENT_CATALOG,
  achievementPositiveDirections: DEFAULT_OWNER_ACHIEVEMENT_POSITIVE_DIRECTIONS,
  achievementNegativeDirections: DEFAULT_OWNER_ACHIEVEMENT_NEGATIVE_DIRECTIONS,
  achievementScopes: DEFAULT_OWNER_ACHIEVEMENT_SCOPES,
  achievementAutoAiOnLowConfidence: false,
  achievementAiMinPoints: -30,
  achievementAiMaxPoints: 30,
  achievementRepeatPercent: 50,
  achievementSeasonMaxPositive: null,
  achievementSeasonMaxNegative: null,
};

// ==========================================
// OBJEKTIF ASISTEN MANAGER (Per Save)
// ==========================================

export type AssistantMetricValueType = 'INTEGER' | 'DECIMAL' | 'BOOLEAN';

export interface AssistantMetricItem {
  id: string;
  name: string;
  valueType: AssistantMetricValueType;
  isCore?: boolean; // Menit & Rating selalu tersedia di tabel pertandingan
}

export type AssistantPositionGroupCode = 'GK' | 'DF' | 'MF' | 'FW';

export type AssistantRuleOperator = 'GTE' | 'GT' | 'EQ' | 'LT' | 'LTE';

export interface AssistantRuleCondition {
  id: string;
  metricId: string;
  metricName: string;
  operator: AssistantRuleOperator;
  value: number | boolean;
}

export interface AssistantRuleConditionGroup {
  id: string;
  logic: 'AND' | 'OR';
  conditions: AssistantRuleCondition[];
}

export interface AssistantObjectiveTier {
  id: string;
  targetValue: number;
  rewardText: string;
}

export type AssistantRewardTierMode = 'HIGHEST_ONLY' | 'STACKING';

export type AssistantApplyScope = 'PER_MEMBER' | 'GROUP_WHOLE';

export type AssistantAcademyGraduateFilter = 'ANY' | 'ONLY_GRADUATE' | 'NON_GRADUATE';

export interface AssistantGroupCriteria {
  nationality: string;
  previousClub: string;
  categories: PlayerCategory[]; // kosong = semua (Skuad Utama & U21)
  positionGroups: AssistantPositionGroupCode[];
  specificPositions: PlayerPosition[];
  statuses: PlayerStatus[];
  academyGraduateFilter: AssistantAcademyGraduateFilter;
  minAge: number | null;
  maxAge: number | null;
  ageSeasonId: string; // musim yang dipilih untuk tanggal acuan usia
}

export interface AssistantGroupMember {
  playerId: string;
  playerName: string;
  playerPosition: PlayerPosition;
  addedManually: boolean;
}

export interface AssistantRewardClaimItem {
  id: string;
  tierId: string;
  tierTargetValue: number;
  playerId: string | null; // null jika GROUP_WHOLE
  playerName: string;
  text: string;
  isClaimed: boolean;
  claimedAt: string | null;
}

export interface AssistantPenaltyApplicationItem {
  id: string;
  playerId: string | null; // null jika GROUP_WHOLE
  playerName: string;
  text: string;
  isApplied: boolean;
  appliedAt: string | null;
}

export type AssistantTargetType = 'INDIVIDUAL' | 'GROUP';
export type AssistantGroupMemberMode = 'MANUAL' | 'CRITERIA';
export type AssistantRuleMode = 'ACCUMULATION' | 'QUALIFYING_MATCH';
export type AssistantObjectiveSource = 'MANUAL' | 'RANDOM';

export interface AssistantObjective {
  id: string;
  title: string;
  sponsorName: string;
  source: AssistantObjectiveSource;
  templateId: string | null;
  startDate: string; // YYYY-MM-DD
  deadlineType: OwnerObjectiveDeadlineType;
  deadlineSeasonYear: string;
  deadlineSeasonStart: string;
  deadlineSeasonEnd: string;
  deadlineDate: string; // YYYY-MM-DD atau ""
  notes: string;

  targetType: AssistantTargetType;
  // Untuk INDIVIDUAL
  playerId: string | null;
  playerName: string;
  playerPosition: PlayerPosition | '';
  // Untuk GROUP
  groupLabel: string;
  groupMemberMode: AssistantGroupMemberMode;
  groupCriteria: AssistantGroupCriteria | null;
  groupMembers: AssistantGroupMember[];

  // Aturan penghitungan
  ruleMode: AssistantRuleMode;
  accumulationMetricId: string;
  accumulationMetricName: string;
  conditionGroups: AssistantRuleConditionGroup[]; // digabung AND antar kelompok
  minQualifyingMembersPerMatch: number | null; // opsional untuk GROUP + QUALIFYING_MATCH

  // Target bertingkat, hadiah & hukuman
  tiers: AssistantObjectiveTier[];
  tierRewardMode: AssistantRewardTierMode;
  penaltyText: string;
  applyScope: AssistantApplyScope;
  minMemberContributionForReward: number | null;

  // Status & hasil penutupan
  status: OwnerObjectiveStatus;
  completedAt: string | null;
  completedGameDate: string;
  completedSeasonYear: string;
  rewardClaims: AssistantRewardClaimItem[];
  penaltyApplications: AssistantPenaltyApplicationItem[];
  isAutoGenerated?: boolean;
  autoEventId?: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface AssistantMatchPlayerRow {
  playerId: string;
  playerName: string;
  playerPosition: PlayerPosition;
  metricValues: Record<string, number | boolean>; // key = metricId
}

export interface AssistantMatchRecord {
  id: string;
  matchDate: string; // YYYY-MM-DD
  opponent: string;
  seasonYear: string;
  playerRows: AssistantMatchPlayerRow[];
  createdAt: string;
  updatedAt: string;
}

export interface AssistantRandomTemplate {
  id: string;
  name: string;
  targetType: AssistantTargetType;
  groupTemplateKind: 'NONE' | 'SAME_NATIONALITY' | 'SAME_PREVIOUS_CLUB';
  minGroupMembers: number | null;
  ruleMode: AssistantRuleMode;
  accumulationMetricId: string;
  accumulationMetricName: string;
  conditionGroups: AssistantRuleConditionGroup[];
  minQualifyingMembersPerMatch: number | null;
  tiers: AssistantObjectiveTier[];
  penaltyText: string;
  notes: string;
}

export interface AssistantObjectiveStatusHistoryEntry {
  id: string;
  objectiveId: string;
  objectiveTitle: string;
  previousStatus: OwnerObjectiveStatus;
  newStatus: OwnerObjectiveStatus;
  gameDate: string;
  seasonYear: string;
  createdAt: string;
}

export type AssistantRandomSponsorSource = 'GENERATOR' | 'MY_LIST' | 'MIXED';

export interface AssistantSponsorSector {
  id: string;
  name: string;
  coreWords: string[];
}

export interface AssistantSponsorWordBank {
  prefixes: string[];
  sectors: AssistantSponsorSector[];
  patterns: string[];
}

export interface AssistantObjectivesSettings {
  maxActiveObjectives: number;
  onePlayerOneActiveObjective: boolean;
  tierRewardMode: AssistantRewardTierMode;
  metricCatalog: AssistantMetricItem[];
  sponsors: string[];
  randomSponsorSource: AssistantRandomSponsorSource;
  sponsorWordBank: AssistantSponsorWordBank;
  randomTemplates: AssistantRandomTemplate[];
}

export interface AssistantObjectivesData {
  id: string;
  saveId: string;
  userId: string;
  settings: AssistantObjectivesSettings;
  objectives: AssistantObjective[];
  matches: AssistantMatchRecord[];
  statusHistory: AssistantObjectiveStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export const ASSISTANT_POSITION_GROUP_MAP: Record<
  AssistantPositionGroupCode,
  PlayerPosition[]
> = {
  GK: ['GK'],
  DF: ['CB', 'LB', 'RB', 'LWB', 'RWB'],
  MF: ['CDM', 'CM', 'CAM', 'LM', 'RM'],
  FW: ['LW', 'RW', 'CF', 'ST'],
};

export const ALL_PLAYER_POSITIONS_ORDER: PlayerPosition[] = [
  'ST',
  'CF',
  'LW',
  'RW',
  'CAM',
  'CM',
  'CDM',
  'LM',
  'RM',
  'CB',
  'LB',
  'RB',
  'LWB',
  'RWB',
  'GK',
];

export const DEFAULT_ASSISTANT_METRICS: AssistantMetricItem[] = [
  { id: 'metric_minutes', name: 'Menit', valueType: 'INTEGER', isCore: true },
  { id: 'metric_rating', name: 'Rating', valueType: 'DECIMAL', isCore: true },
  { id: 'metric_goals', name: 'Gol', valueType: 'INTEGER' },
  { id: 'metric_assists', name: 'Assist', valueType: 'INTEGER' },
  { id: 'metric_key_passes', name: 'Key Pass', valueType: 'INTEGER' },
  { id: 'metric_clean_sheet', name: 'Clean Sheet', valueType: 'INTEGER' },
  { id: 'metric_dribbles', name: 'Dribel Sukses', valueType: 'INTEGER' },
  { id: 'metric_tackles', name: 'Tekel Sukses', valueType: 'INTEGER' },
  { id: 'metric_sub_on', name: 'Masuk dari Bangku', valueType: 'BOOLEAN' },
];

export const DEFAULT_ASSISTANT_SPONSORS: string[] = [
  'Apex Sports',
  'Nova Energy',
  'Vanguard Apparel',
  'AeroTech Hydration',
  'Prime Football Media',
  'Titan Nutrition',
  'Velocity Gear',
  'Summit Financial',
];

export const DEFAULT_ASSISTANT_TEMPLATES: AssistantRandomTemplate[] = [
  {
    id: 'tpl_hunter_great_performance',
    name: 'Hunter Great Performance',
    targetType: 'INDIVIDUAL',
    groupTemplateKind: 'NONE',
    minGroupMembers: null,
    ruleMode: 'QUALIFYING_MATCH',
    accumulationMetricId: '',
    accumulationMetricName: '',
    conditionGroups: [
      {
        id: 'cg_hgp_1',
        logic: 'AND',
        conditions: [
          {
            id: 'cond_hgp_1',
            metricId: 'metric_rating',
            metricName: 'Rating',
            operator: 'GTE',
            value: 6.0,
          },
        ],
      },
    ],
    minQualifyingMembersPerMatch: null,
    tiers: [
      {
        id: 'tier_hgp_1',
        targetValue: 30,
        rewardText: '+3 Potential atau +2 semua atribut',
      },
    ],
    penaltyText: '-3 Potential',
    notes: 'Tampil konsisten dengan rating minimal 6,0 di tiap laga.',
  },
  {
    id: 'tpl_key_pass_king',
    name: 'Key Pass King',
    targetType: 'INDIVIDUAL',
    groupTemplateKind: 'NONE',
    minGroupMembers: null,
    ruleMode: 'ACCUMULATION',
    accumulationMetricId: 'metric_key_passes',
    accumulationMetricName: 'Key Pass',
    conditionGroups: [],
    minQualifyingMembersPerMatch: null,
    tiers: [
      { id: 'tier_kpk_1', targetValue: 10, rewardText: '+2 Potential' },
      { id: 'tier_kpk_2', targetValue: 20, rewardText: '+3 Potential' },
      { id: 'tier_kpk_3', targetValue: 30, rewardText: '+5 Potential' },
    ],
    penaltyText: 'Pinjamkan pemain ini',
    notes: 'Akumulasi umpan kunci (Key Pass) sepanjang periode objektif.',
  },
  {
    id: 'tpl_thirst_for_goals',
    name: 'Thirst for Goals',
    targetType: 'INDIVIDUAL',
    groupTemplateKind: 'NONE',
    minGroupMembers: null,
    ruleMode: 'ACCUMULATION',
    accumulationMetricId: 'metric_goals',
    accumulationMetricName: 'Gol',
    conditionGroups: [],
    minQualifyingMembersPerMatch: null,
    tiers: [
      {
        id: 'tier_tfg_1',
        targetValue: 20,
        rewardText: '+2 Potential dan +1 Finishing',
      },
      {
        id: 'tier_tfg_2',
        targetValue: 25,
        rewardText: '+3 Potential dan +2 Finishing',
      },
      {
        id: 'tier_tfg_3',
        targetValue: 35,
        rewardText: '+4 Potential dan +3 Finishing',
      },
    ],
    penaltyText: '-3 Potential',
    notes: 'Target ketajaman gol bertingkat.',
  },
  {
    id: 'tpl_the_supersubs',
    name: 'The Supersubs',
    targetType: 'INDIVIDUAL',
    groupTemplateKind: 'NONE',
    minGroupMembers: null,
    ruleMode: 'QUALIFYING_MATCH',
    accumulationMetricId: '',
    accumulationMetricName: '',
    conditionGroups: [
      {
        id: 'cg_sub_1',
        logic: 'AND',
        conditions: [
          {
            id: 'cond_sub_bench',
            metricId: 'metric_sub_on',
            metricName: 'Masuk dari Bangku',
            operator: 'EQ',
            value: true,
          },
        ],
      },
      {
        id: 'cg_sub_2',
        logic: 'OR',
        conditions: [
          {
            id: 'cond_sub_rating',
            metricId: 'metric_rating',
            metricName: 'Rating',
            operator: 'GT',
            value: 6.0,
          },
          {
            id: 'cond_sub_gol',
            metricId: 'metric_goals',
            metricName: 'Gol',
            operator: 'GTE',
            value: 1,
          },
          {
            id: 'cond_sub_ast',
            metricId: 'metric_assists',
            metricName: 'Assist',
            operator: 'GTE',
            value: 1,
          },
        ],
      },
    ],
    minQualifyingMembersPerMatch: null,
    tiers: [
      {
        id: 'tier_sub_1',
        targetValue: 30,
        rewardText: '+3 Potential dan playstyle Supersub',
      },
    ],
    penaltyText: 'Pinjamkan pemain ini',
    notes: 'Masuk dari bangku cadangan dan memberi dampak langsung di lapangan.',
  },
  {
    id: 'tpl_satu_bangsa',
    name: 'Satu Bangsa',
    targetType: 'GROUP',
    groupTemplateKind: 'SAME_NATIONALITY',
    minGroupMembers: 3,
    ruleMode: 'ACCUMULATION',
    accumulationMetricId: 'metric_goals',
    accumulationMetricName: 'Gol',
    conditionGroups: [],
    minQualifyingMembersPerMatch: null,
    tiers: [
      { id: 'tier_sb_1', targetValue: 15, rewardText: '+1 semua atribut' },
      { id: 'tier_sb_2', targetValue: 25, rewardText: '+2 semua atribut' },
      {
        id: 'tier_sb_3',
        targetValue: 35,
        rewardText: '+3 Potential atau +2 semua atribut',
      },
    ],
    penaltyText: '-2 Potential',
    notes: 'Kolaborasi pemain satu kebangsaan (minimal 3 pemain).',
  },
  {
    id: 'tpl_satu_klub_asal',
    name: 'Satu Klub Asal',
    targetType: 'GROUP',
    groupTemplateKind: 'SAME_PREVIOUS_CLUB',
    minGroupMembers: 3,
    ruleMode: 'QUALIFYING_MATCH',
    accumulationMetricId: '',
    accumulationMetricName: '',
    conditionGroups: [
      {
        id: 'cg_ska_1',
        logic: 'AND',
        conditions: [
          {
            id: 'cond_ska_1',
            metricId: 'metric_rating',
            metricName: 'Rating',
            operator: 'GTE',
            value: 6.5,
          },
        ],
      },
    ],
    minQualifyingMembersPerMatch: 2,
    tiers: [
      { id: 'tier_ska_1', targetValue: 10, rewardText: '+1 semua atribut' },
      { id: 'tier_ska_2', targetValue: 20, rewardText: '+2 semua atribut' },
      { id: 'tier_ska_3', targetValue: 30, rewardText: '+3 Potential' },
    ],
    penaltyText: '-2 Potential',
    notes:
      'Kolaborasi mantan pemain klub yang sama: minimal 2 anggota meraih Rating >= 6,5 dalam satu laga.',
  },
];

export const DEFAULT_ASSISTANT_SPONSOR_WORD_BANK: AssistantSponsorWordBank = {
  prefixes: [
    'Nova',
    'Apex',
    'Vanta',
    'Zenith',
    'Orion',
    'Lumen',
    'Kairo',
    'Strata',
    'Helix',
    'Aurum',
    'Brava',
    'Solis',
    'Vertex',
    'Nimbus',
    'Quanta',
  ],
  sectors: [
    {
      id: 'sec_olahraga',
      name: 'Olahraga',
      coreWords: ['Sports', 'Athletics', 'Gear', 'Apparel'],
    },
    {
      id: 'sec_energi',
      name: 'Energi',
      coreWords: ['Energy', 'Power', 'Fuel'],
    },
    {
      id: 'sec_fnb',
      name: 'Makanan dan Minuman',
      coreWords: ['Foods', 'Beverages', 'Nutrition', 'Hydration'],
    },
    {
      id: 'sec_keuangan',
      name: 'Keuangan',
      coreWords: ['Financial', 'Bank', 'Capital'],
    },
    {
      id: 'sec_teknologi',
      name: 'Teknologi',
      coreWords: ['Tech', 'Labs', 'Systems'],
    },
    {
      id: 'sec_otomotif',
      name: 'Otomotif',
      coreWords: ['Motors', 'Auto', 'Tires'],
    },
    {
      id: 'sec_media',
      name: 'Media',
      coreWords: ['Media', 'Network', 'Broadcast'],
    },
    {
      id: 'sec_logistik',
      name: 'Logistik',
      coreWords: ['Logistics', 'Freight'],
    },
  ],
  patterns: [
    '[Awalan] [Kata inti]',
    '[Awalan][Kata inti]',
    '[Awalan]-[Kata inti]',
  ],
};

export const DEFAULT_ASSISTANT_OBJECTIVES_SETTINGS: AssistantObjectivesSettings = {
  maxActiveObjectives: 4,
  onePlayerOneActiveObjective: true,
  tierRewardMode: 'HIGHEST_ONLY',
  metricCatalog: DEFAULT_ASSISTANT_METRICS,
  sponsors: DEFAULT_ASSISTANT_SPONSORS,
  randomSponsorSource: 'GENERATOR',
  sponsorWordBank: DEFAULT_ASSISTANT_SPONSOR_WORD_BANK,
  randomTemplates: DEFAULT_ASSISTANT_TEMPLATES,
};

// ==========================================
// KLUB AFILIASI (Per Save, Lintas Musim)
// ==========================================

export type AffiliateOwnerApproval = 'PENDING' | 'APPROVED' | 'REJECTED';
export type AffiliateSource = 'MANUAL' | 'RANDOM_OFFER' | 'OTHER_SAVE';
export type AffiliateStatus =
  | 'ACTIVE'
  | 'PENDING_APPROVAL'
  | 'UNAVAILABLE'
  | 'SUSPENDED'
  | 'ENDED';
export type AffiliatePeriodMode = 'DATES' | 'SEASONS';
export type AffiliateTransactionType =
  | 'LOAN_OUT'
  | 'LOAN_IN'
  | 'SELL_TO_AFFILIATE'
  | 'BUY_FROM_AFFILIATE';
export type AffiliateLegacyImpression = 'GOOD' | 'NEUTRAL' | 'BAD';

export interface AffiliatePartnershipTypeItem {
  id: string;
  name: string;
}

export interface AffiliateLevelConfig {
  level: number; // 1..5
  discountPercent: number;
  loanQuotaPerSeason: number;
  scoutingAllowance: number;
}

export interface AffiliateCatalogClauseItem {
  id: string;
  name: string;
}

export interface AffiliateRelationshipEventItem {
  id: string;
  name: string;
  points: number;
}

export interface AffiliateRandomOfferBounds {
  minDurationSeasons: number;
  maxDurationSeasons: number;
  minAnnualFee: number;
  maxAnnualFee: number;
  minLevel: number;
  maxLevel: number;
  minRightsCount: number;
  maxRightsCount: number;
  minObligationsCount: number;
  maxObligationsCount: number;
}

export interface AffiliateLegacyFormulaSettings {
  baseRelationship: number;
  pointsPerSeason: number;
  pointsPerTrophy: number;
  impressionGoodBonus: number;
  impressionNeutralBonus: number;
  impressionBadPenalty: number;
}

export type AffiliateApprovalConditionEffectType =
  | 'PROBATION_ONE_SEASON'
  | 'LOAN_QUOTA_MINUS_1'
  | 'ANNUAL_FEE_PLUS_20_PCT'
  | 'MIN_RELATIONSHIP_PLUS_10'
  | 'SEASON_REPORT_REQUIRED'
  | 'MAX_ONE_YOUTH_LOAN'
  | 'CUSTOM';

export interface AffiliateApprovalConditionItem {
  id: string;
  name: string;
  effectType: AffiliateApprovalConditionEffectType;
}

export interface AffiliateApprovalWeights {
  ownerTrust: number;
  ownerTrackRecord: number;
  clubRelationship: number;
  annualFee: number;
  activeAffiliates: number;
}

export type AffiliateUncertaintyLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface AffiliateProbabilityBandRow {
  approved: number;
  approvedWithConditions: number;
  deferred: number;
  rejected: number;
}

export interface AffiliateUncertaintyProbabilityTable {
  high: AffiliateProbabilityBandRow; // >= approvalDirectMinScore (default 70+)
  mid: AffiliateProbabilityBandRow; // approvalLotteryMinScore..(direct-1) (default 40..69)
  low: AffiliateProbabilityBandRow; // < approvalLotteryMinScore (default <40)
}

export type AffiliateApprovalProbabilityTables = Record<
  AffiliateUncertaintyLevel,
  AffiliateUncertaintyProbabilityTable
>;

export interface AffiliateApprovalReasonBank {
  positive: string[];
  neutral: string[];
  negative: string[];
}

export type AffiliateApprovalDecisionMode =
  | 'AUTO_WEIGHTED_LOTTERY'
  | 'AUTO_DEFERRED_RESOLUTION'
  | 'AUTO_DIRECT'
  | 'AUTO_LOTTERY'
  | 'AUTO_REJECTED'
  | 'MANUAL';

export type AffiliateApprovalOutcome =
  | 'APPROVED'
  | 'APPROVED_WITH_CONDITIONS'
  | 'DEFERRED'
  | 'REJECTED';

export interface AffiliateApprovalFactorBreakdown {
  key:
    | 'ownerTrust'
    | 'ownerTrackRecord'
    | 'clubRelationship'
    | 'annualFee'
    | 'activeAffiliates';
  label: string;
  rawDetail: string;
  normalizedScore: number;
  weightPercent: number;
  contribution: number;
}

export interface AffiliateApprovalRecord {
  id: string;
  affiliateId: string;
  clubName: string;
  submissionNumber: number;
  mode: AffiliateApprovalDecisionMode;
  outcome: AffiliateApprovalOutcome;
  outcomeLabel: string;
  gameDate: string;
  seasonYear: string;
  ownerTrustAtDecision: number;
  ownerTrustScaleMax: number;
  factors: AffiliateApprovalFactorBreakdown[];
  baseScore: number | null;
  ownerMoodDelta: number | null;
  finalScore: number | null;
  uncertaintyLevel: AffiliateUncertaintyLevel | null;
  scoreBandLabel: string;
  usedProbabilities: AffiliateProbabilityBandRow | null;
  lotteryChancePercent: number | null;
  lotteryRoll: number | null;
  lotteryPassed: boolean | null;
  reasonGroup: 'positive' | 'neutral' | 'negative' | null;
  reasonText: string;
  conditions: AffiliateApprovalConditionItem[];
  notes: string;
  createdAt: string;
}

export interface AffiliateClubsSettings {
  maxSlots: number;
  minOwnerTrustToPropose: number; // 0 = dimatikan
  minRelationshipForActive: number;
  relationshipMin: number;
  relationshipMax: number;
  defaultRelationship: number;
  upgradeSuggestionThreshold: number;
  downgradeSuggestionThreshold: number;
  partnershipTypes: AffiliatePartnershipTypeItem[];
  levelConfigs: AffiliateLevelConfig[];
  rightsCatalog: AffiliateCatalogClauseItem[];
  obligationsCatalog: AffiliateCatalogClauseItem[];
  relationshipEvents: AffiliateRelationshipEventItem[];
  randomOfferBounds: AffiliateRandomOfferBounds;
  legacyFormula: AffiliateLegacyFormulaSettings;
  // Sistem persetujuan owner otomatis & ketidakpastian
  allowManualApproval: boolean;
  uncertaintyLevel: AffiliateUncertaintyLevel;
  approvalWeights: AffiliateApprovalWeights;
  approvalFeeLightThreshold: number;
  approvalFeeHeavyThreshold: number;
  approvalDirectMinScore: number;
  approvalLotteryMinScore: number;
  approvalProbabilityTables: AffiliateApprovalProbabilityTables;
  approvalConditionsCatalog: AffiliateApprovalConditionItem[];
  approvalReasonBank: AffiliateApprovalReasonBank;
  reapplyCooldownMonths: number;
  reapplyCooldownMinMonths: number;
  reapplyCooldownMaxMonths: number;
  reapplyTrustGainRequired: number;
}

export interface AffiliateClauseAttachment {
  id: string;
  catalogId: string;
  name: string;
  value: string;
  notes: string;
}

export interface AffiliateClubEntry {
  id: string;
  clubName: string;
  league: string;
  country: string;
  source: AffiliateSource;
  sourceSaveId: string | null;
  sourceSaveName: string;
  legacySeasonsManaged: number | null;
  legacyTrophies: number | null;
  legacyImpression: AffiliateLegacyImpression | null;
  partnershipTypeId: string;
  partnershipTypeName: string;
  ownerApproval: AffiliateOwnerApproval;
  status: AffiliateStatus;
  periodMode: AffiliatePeriodMode;
  startDate: string; // YYYY-MM-DD atau ""
  endDate: string; // YYYY-MM-DD atau ""
  durationSeasons: number | null;
  startSeasonYear: string;
  legacySeasons: AffiliateSeasonRow[];
  annualFee: number;
  level: number; // 1..5
  overrideDiscountPercent: number | null;
  overrideLoanQuota: number | null;
  overrideScoutingAllowance: number | null;
  relationship: number;
  rights: AffiliateClauseAttachment[];
  obligations: AffiliateClauseAttachment[];
  notes: string;
  dismissedSuggestionForLevel: number | null;
  endedAt: string | null;
  endedGameDate: string;
  // Pelacakan persetujuan otomatis, penundaan & syarat
  submissionNumber: number;
  currentSubmissionEvaluated: boolean;
  isDeferred: boolean;
  deferredStartedDate: string;
  deferredResolveDate: string;
  appliedConditions: AffiliateApprovalConditionItem[];
  rejectedGameDate: string;
  rejectedCooldownEndDate: string;
  rejectedOwnerTrust: number | null;
  lastApprovalRecordId: string | null;
  lastApprovalOutcome: AffiliateApprovalOutcome | null;
  lastApprovalReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateRelationshipHistoryEntry {
  id: string;
  affiliateId: string;
  clubName: string;
  eventId: string | null;
  eventName: string;
  reason: string;
  delta: number;
  previousValue: number;
  newValue: number;
  previousStatus: AffiliateStatus;
  newStatus: AffiliateStatus;
  gameDate: string;
  seasonYear: string;
  createdAt: string;
}

export interface AffiliateTransaction {
  id: string;
  affiliateId: string;
  clubName: string;
  type: AffiliateTransactionType;
  playerId: string | null;
  playerName: string;
  playerPosition: PlayerPosition | '';
  date: string; // YYYY-MM-DD
  seasonYear: string;
  amount: number; // Harga akhir untuk beli/jual, biaya pinjaman untuk pinjam
  normalPrice: number | null; // Khusus BUY_FROM_AFFILIATE
  discountPercentApplied: number | null; // Khusus BUY_FROM_AFFILIATE
  finalPrice: number | null; // Khusus BUY_FROM_AFFILIATE
  discountSaved: number | null; // Khusus BUY_FROM_AFFILIATE
  salaryContributionPercent: number | null; // Khusus LOAN_OUT / LOAN_IN
  minutesGuarantee: string; // Khusus LOAN_OUT / LOAN_IN
  isLoanActive: boolean; // Khusus LOAN_OUT / LOAN_IN
  sellOnPercent: number | null; // Khusus SELL_TO_AFFILIATE
  buybackPrice: number | null; // Khusus SELL_TO_AFFILIATE
  projectedResalePrice: number | null; // Khusus SELL_TO_AFFILIATE
  executedInGame: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliatePendingOffer {
  id: string;
  clubName: string;
  league: string;
  country: string;
  needsManualRealClub: boolean;
  sourceSaveId: string | null;
  sourceSaveName: string;
  partnershipTypeId: string;
  partnershipTypeName: string;
  durationSeasons: number;
  startSeasonYear: string;
  annualFee: number;
  level: number;
  rights: AffiliateClauseAttachment[];
  obligations: AffiliateClauseAttachment[];
  createdAt?: string;
}

export interface AffiliateClubsData {
  id: string;
  saveId: string;
  userId: string;
  migratedFromLegacy: boolean;
  settings: AffiliateClubsSettings;
  affiliates: AffiliateClubEntry[];
  relationshipHistory: AffiliateRelationshipHistoryEntry[];
  transactions: AffiliateTransaction[];
  approvalHistory: AffiliateApprovalRecord[];
  pendingOffers?: AffiliatePendingOffer[];
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_AFFILIATE_PARTNERSHIP_TYPES: AffiliatePartnershipTypeItem[] = [
  { id: 'ptype_dev', name: 'Klub pengembangan' },
  { id: 'ptype_academy', name: 'Mitra akademi' },
  { id: 'ptype_tech_scout', name: 'Mitra teknis dan scouting' },
  { id: 'ptype_commercial', name: 'Mitra komersial' },
];

export const DEFAULT_AFFILIATE_LEVEL_CONFIGS: AffiliateLevelConfig[] = [
  { level: 1, discountPercent: 5, loanQuotaPerSeason: 2, scoutingAllowance: 0 },
  { level: 2, discountPercent: 10, loanQuotaPerSeason: 3, scoutingAllowance: 1 },
  { level: 3, discountPercent: 15, loanQuotaPerSeason: 4, scoutingAllowance: 1 },
  { level: 4, discountPercent: 20, loanQuotaPerSeason: 5, scoutingAllowance: 2 },
  { level: 5, discountPercent: 25, loanQuotaPerSeason: 6, scoutingAllowance: 2 },
];

export const DEFAULT_AFFILIATE_RIGHTS_CATALOG: AffiliateCatalogClauseItem[] = [
  { id: 'right_free_loan', name: 'Pinjaman bebas (dengan kuota)' },
  { id: 'right_first_refusal', name: 'Hak pembelian pertama' },
  { id: 'right_purchase_discount', name: 'Diskon pembelian' },
  { id: 'right_scouting_quota', name: 'Jatah scouting' },
  { id: 'right_coaching_coop', name: 'Kerja sama pelatih dan pembinaan' },
  { id: 'right_other_bonus', name: 'Bonus lain' },
];

export const DEFAULT_AFFILIATE_OBLIGATIONS_CATALOG: AffiliateCatalogClauseItem[] = [
  { id: 'obl_min_loan_quota', name: 'Kuota pinjaman minimal per musim' },
  { id: 'obl_minutes_guarantee', name: 'Jaminan menit bermain (%)' },
  { id: 'obl_loan_age_limit', name: 'Batas usia pemain pinjaman' },
  { id: 'obl_no_recall_months', name: 'Larangan panggil pulang sebelum N bulan' },
  {
    id: 'obl_sell_on',
    name: 'Klausul sell-on (% dari keuntungan penjualan berikutnya)',
  },
  { id: 'obl_buyback', name: 'Opsi beli kembali' },
  { id: 'obl_salary_contrib', name: 'Kontribusi gaji pinjaman (%)' },
];

export const DEFAULT_AFFILIATE_RELATIONSHIP_EVENTS: AffiliateRelationshipEventItem[] = [
  { id: 'rel_ev_minutes_met', name: 'Menit bermain terpenuhi', points: 3 },
  { id: 'rel_ev_quota_met', name: 'Kuota pinjaman terpenuhi', points: 4 },
  { id: 'rel_ev_fair_deal', name: 'Transaksi wajar', points: 2 },
  { id: 'rel_ev_early_recall', name: 'Panggil pulang dini', points: -6 },
  { id: 'rel_ev_quota_breach', name: 'Kuota dilanggar', points: -5 },
  { id: 'rel_ev_offer_rejected', name: 'Menolak tawaran', points: -3 },
];

export const DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS: AffiliateRandomOfferBounds = {
  minDurationSeasons: 1,
  maxDurationSeasons: 3,
  minAnnualFee: 50000,
  maxAnnualFee: 300000,
  minLevel: 1,
  maxLevel: 3,
  minRightsCount: 1,
  maxRightsCount: 2,
  minObligationsCount: 1,
  maxObligationsCount: 2,
};

export const DEFAULT_AFFILIATE_LEGACY_FORMULA: AffiliateLegacyFormulaSettings = {
  baseRelationship: 50,
  pointsPerSeason: 2,
  pointsPerTrophy: 3,
  impressionGoodBonus: 10,
  impressionNeutralBonus: 0,
  impressionBadPenalty: -20,
};

export const DEFAULT_AFFILIATE_APPROVAL_CONDITIONS: AffiliateApprovalConditionItem[] = [
  {
    id: 'cond_probation',
    name: 'Masa percobaan satu musim',
    effectType: 'PROBATION_ONE_SEASON',
  },
  {
    id: 'cond_quota_minus_1',
    name: 'Kuota pinjaman dikurangi 1',
    effectType: 'LOAN_QUOTA_MINUS_1',
  },
  {
    id: 'cond_fee_plus_20',
    name: 'Biaya tahunan dinaikkan 20%',
    effectType: 'ANNUAL_FEE_PLUS_20_PCT',
  },
  {
    id: 'cond_min_rel_plus_10',
    name: 'Hubungan klub minimal dinaikkan 10 poin',
    effectType: 'MIN_RELATIONSHIP_PLUS_10',
  },
  {
    id: 'cond_season_report',
    name: 'Owner minta laporan prestasi tiap musim',
    effectType: 'SEASON_REPORT_REQUIRED',
  },
  {
    id: 'cond_max_youth_loan',
    name: 'Maksimal satu pemain muda dipinjamkan per musim',
    effectType: 'MAX_ONE_YOUTH_LOAN',
  },
];

export const DEFAULT_AFFILIATE_APPROVAL_WEIGHTS: AffiliateApprovalWeights = {
  ownerTrust: 40,
  ownerTrackRecord: 20,
  clubRelationship: 20,
  annualFee: 10,
  activeAffiliates: 10,
};

export const DEFAULT_AFFILIATE_PROBABILITY_TABLES: AffiliateApprovalProbabilityTables = {
  LOW: {
    high: { approved: 95, approvedWithConditions: 5, deferred: 0, rejected: 0 },
    mid: { approved: 5, approvedWithConditions: 65, deferred: 10, rejected: 20 },
    low: { approved: 0, approvedWithConditions: 0, deferred: 5, rejected: 95 },
  },
  MEDIUM: {
    high: { approved: 85, approvedWithConditions: 10, deferred: 5, rejected: 0 },
    mid: { approved: 10, approvedWithConditions: 50, deferred: 15, rejected: 25 },
    low: { approved: 0, approvedWithConditions: 5, deferred: 10, rejected: 85 },
  },
  HIGH: {
    high: { approved: 70, approvedWithConditions: 15, deferred: 10, rejected: 5 },
    mid: { approved: 15, approvedWithConditions: 35, deferred: 20, rejected: 30 },
    low: { approved: 5, approvedWithConditions: 5, deferred: 15, rejected: 75 },
  },
};

export const DEFAULT_AFFILIATE_REASON_BANK: AffiliateApprovalReasonBank = {
  positive: [
    'Owner terkesan dengan hasil terakhir',
    'Owner merasa klub itu cocok dengan visi klub',
    'Owner melihat potensi kerja sama jangka panjang yang sehat',
    'Owner puas dengan komitmen manajemen dalam proyek ini',
  ],
  neutral: [
    'Owner sedang sibuk dengan proyek lain',
    'Owner sedang menghemat pengeluaran',
    'Owner ingin meninjau anggaran klub terlebih dahulu',
    'Owner meminta waktu sebelum memberi keputusan final',
  ],
  negative: [
    'Owner ragu soal biayanya',
    'Owner menilai waktu pengajuan ini belum tepat',
    'Owner kurang yakin kemitraan ini sejalan dengan prioritas saat ini',
    'Owner belum melihat jaminan hasil yang cukup kuat',
  ],
};

export const DEFAULT_AFFILIATE_CLUBS_SETTINGS: AffiliateClubsSettings = {
  maxSlots: 3,
  minOwnerTrustToPropose: 30,
  minRelationshipForActive: 40,
  relationshipMin: 0,
  relationshipMax: 100,
  defaultRelationship: 50,
  upgradeSuggestionThreshold: 75,
  downgradeSuggestionThreshold: 35,
  partnershipTypes: DEFAULT_AFFILIATE_PARTNERSHIP_TYPES,
  levelConfigs: DEFAULT_AFFILIATE_LEVEL_CONFIGS,
  rightsCatalog: DEFAULT_AFFILIATE_RIGHTS_CATALOG,
  obligationsCatalog: DEFAULT_AFFILIATE_OBLIGATIONS_CATALOG,
  relationshipEvents: DEFAULT_AFFILIATE_RELATIONSHIP_EVENTS,
  randomOfferBounds: DEFAULT_AFFILIATE_RANDOM_OFFER_BOUNDS,
  legacyFormula: DEFAULT_AFFILIATE_LEGACY_FORMULA,
  allowManualApproval: false,
  uncertaintyLevel: 'HIGH',
  approvalWeights: DEFAULT_AFFILIATE_APPROVAL_WEIGHTS,
  approvalFeeLightThreshold: 500000,
  approvalFeeHeavyThreshold: 5000000,
  approvalDirectMinScore: 70,
  approvalLotteryMinScore: 40,
  approvalProbabilityTables: DEFAULT_AFFILIATE_PROBABILITY_TABLES,
  approvalConditionsCatalog: DEFAULT_AFFILIATE_APPROVAL_CONDITIONS,
  approvalReasonBank: DEFAULT_AFFILIATE_REASON_BANK,
  reapplyCooldownMonths: 2,
  reapplyCooldownMinMonths: 2,
  reapplyCooldownMaxMonths: 5,
  reapplyTrustGainRequired: 10,
};

// ==========================================
// MESIN KEJADIAN & KOTAK MASUK KEJADIAN
// ==========================================

export type EventEngineUncertaintyLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type EventEngineFrequency = 'RARE' | 'MEDIUM' | 'FREQUENT';
export type EventEngineSentiment = 'positive' | 'neutral' | 'negative';

export type EventEngineEventType =
  | 'NEW_OWNER_OBJECTIVE'
  | 'NEW_ASSISTANT_OBJECTIVE'
  | 'OWNER_TRUST_EVENT'
  | 'AFFILIATE_RELATIONSHIP_EVENT'
  | 'AFFILIATE_OFFER'
  | 'OBJECTIVE_AUTO_CLOSED'
  | 'UNEXPECTED_EVENT';

export type EventInboxRelatedTab =
  | 'OWNER_OBJECTIVES'
  | 'ASSISTANT_OBJECTIVES'
  | 'AFFILIATE_CLUB'
  | 'UNEXPECTED_EVENTS';

export type EventInboxStatus = 'UNREAD' | 'READ';

export interface EventTypeConfig {
  enabled: boolean;
  baseChancePercent: number; // 0..100 per bulan
}

export interface OwnerObjectiveAutoTemplate {
  id: string;
  title: string;
  description: string;
  hasProgress: boolean;
  progressTarget: number | null;
  progressUnit: string;
  deadlinePreference: 'END_OF_SEASON' | 'MID_SEASON' | 'NONE';
  rewardDescription: string;
  rewardValueMin: number | null;
  rewardValueMax: number | null;
  rewardValuePrefix: string;
  penaltyDescription: string;
  penaltyValueMin: number | null;
  penaltyValueMax: number | null;
  penaltyValuePrefix: string;
}

export interface TrustEventTemplate {
  id: string;
  title: string;
  description: string;
  sentiment: EventEngineSentiment;
  minDelta: number;
  maxDelta: number;
}

export interface AffiliateRelEventTemplate {
  id: string;
  title: string;
  description: string;
  sentiment: EventEngineSentiment;
  minDelta: number;
  maxDelta: number;
}

export interface EventInboxSettings {
  uncertaintyLevel: EventEngineUncertaintyLevel;
  frequency: EventEngineFrequency;
  allowCancelAutoObjectives: boolean;
  allowManualObjectiveDetermination: boolean;
  minTaskDeadlineDays: number;
  maxEventsPerJump: number;
  eventConfigs: Record<EventEngineEventType, EventTypeConfig>;
  ownerObjectiveTrustSuccessMin: number;
  ownerObjectiveTrustSuccessMax: number;
  ownerObjectiveTrustFailureMin: number;
  ownerObjectiveTrustFailureMax: number;
  assistantNumericVarianceMin: number;
  assistantNumericVarianceMax: number;
  ownerObjectiveTemplates: OwnerObjectiveAutoTemplate[];
  trustEventTemplates: TrustEventTemplate[];
  affiliateRelEventTemplates: AffiliateRelEventTemplate[];
}

export interface EventInboxDrawDetails {
  monthKey: string; // YYYY-MM (atau tanggal awal irisan)
  baseChancePercent: number;
  frequencyModifier: number;
  uncertaintyModifier: number;
  effectiveChancePercent: number;
  lotteryRoll: number;
  sliceIndex?: number;
  sliceStartDate?: string;
  sliceEndDate?: string;
  weeklyChancePercent?: number;
  randomParams: Record<string, string>;
}

export interface EventInboxItem {
  id: string;
  eventType: EventEngineEventType;
  gameDate: string; // YYYY-MM-DD
  seasonYear: string;
  title: string;
  summary: string;
  status: EventInboxStatus;
  relatedTab: EventInboxRelatedTab;
  relatedEntityId: string | null;
  drawDetails: EventInboxDrawDetails;
  createdAt: string;
}

export interface EventInboxData {
  id: string;
  saveId: string;
  userId: string;
  lastProcessedGameDate: string; // YYYY-MM-DD
  remainderDays: number; // Sisa hari < 7 yang dibawa ke lompatan berikutnya
  settings: EventInboxSettings;
  events: EventInboxItem[];
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_OWNER_OBJECTIVE_AUTO_TEMPLATES: OwnerObjectiveAutoTemplate[] = [
  {
    id: 'auto_own_tpl_1',
    title: 'Menangi laga kandang beruntun',
    description: 'Owner meminta tim menunjukkan dominasi kuat di hadapan pendukung sendiri.',
    hasProgress: true,
    progressTarget: 4,
    progressUnit: 'kemenangan kandang',
    deadlinePreference: 'MID_SEASON',
    rewardDescription: 'Tambahan anggaran transfer darurat',
    rewardValueMin: 500000,
    rewardValueMax: 2500000,
    rewardValuePrefix: '€',
    penaltyDescription: 'Pemotongan jatah anggaran pemandu bakat',
    penaltyValueMin: 200000,
    penaltyValueMax: 900000,
    penaltyValuePrefix: '€',
  },
  {
    id: 'auto_own_tpl_2',
    title: 'Catat clean sheet di liga',
    description: 'Owner ingin organisasi lini pertahanan diperketat dalam beberapa pertandingan liga ke depan.',
    hasProgress: true,
    progressTarget: 5,
    progressUnit: 'clean sheet',
    deadlinePreference: 'MID_SEASON',
    rewardDescription: 'Bonus anggaran latihan lini belakang',
    rewardValueMin: 250000,
    rewardValueMax: 1200000,
    rewardValuePrefix: '€',
    penaltyDescription: 'Teguran resmi dewan direksi',
    penaltyValueMin: null,
    penaltyValueMax: null,
    penaltyValuePrefix: '',
  },
  {
    id: 'auto_own_tpl_3',
    title: 'Berikan menit tampil untuk lulusan akademi',
    description: 'Owner menekankan pentingnya regenerasi dari akademi klub pada skuad utama.',
    hasProgress: true,
    progressTarget: 5,
    progressUnit: 'penampilan akademi',
    deadlinePreference: 'END_OF_SEASON',
    rewardDescription: 'Peningkatan anggaran pembinaan pemain muda',
    rewardValueMin: 300000,
    rewardValueMax: 1500000,
    rewardValuePrefix: '€',
    penaltyDescription: 'Pengurangan kuota perekrutan staf baru',
    penaltyValueMin: null,
    penaltyValueMax: null,
    penaltyValuePrefix: '',
  },
  {
    id: 'auto_own_tpl_4',
    title: 'Tembus fase gugur piala domestik',
    description: 'Dewan klub berharap perjalanan di piala domestik berjalan kompetitif musim ini.',
    hasProgress: false,
    progressTarget: null,
    progressUnit: '',
    deadlinePreference: 'END_OF_SEASON',
    rewardDescription: 'Bonus loyalitas anggaran klub dari owner',
    rewardValueMin: 400000,
    rewardValueMax: 2000000,
    rewardValuePrefix: '€',
    penaltyDescription: 'Evaluasi ketat kontrak manajer',
    penaltyValueMin: null,
    penaltyValueMax: null,
    penaltyValuePrefix: '',
  },
  {
    id: 'auto_own_tpl_5',
    title: 'Jaga produktivitas gol tim',
    description: 'Owner menginginkan permainan menyerang yang menghibur dan efektif.',
    hasProgress: true,
    progressTarget: 15,
    progressUnit: 'gol',
    deadlinePreference: 'MID_SEASON',
    rewardDescription: 'Persetujuan perekrutan target penyerang',
    rewardValueMin: null,
    rewardValueMax: null,
    rewardValuePrefix: '',
    penaltyDescription: 'Pembatasan belanja jendela transfer',
    penaltyValueMin: 250000,
    penaltyValueMax: 1000000,
    penaltyValuePrefix: '€',
  },
  {
    id: 'auto_own_tpl_6',
    title: 'Amankan posisi target klasemen musim ini',
    description: 'Owner menuntut konsistensi poin hingga akhir musim demi target proyek klub.',
    hasProgress: false,
    progressTarget: null,
    progressUnit: '',
    deadlinePreference: 'END_OF_SEASON',
    rewardDescription: 'Perpanjangan dukungan penuh owner',
    rewardValueMin: null,
    rewardValueMax: null,
    rewardValuePrefix: '',
    penaltyDescription: 'Pemotongan anggaran gaji musim depan',
    penaltyValueMin: 300000,
    penaltyValueMax: 1200000,
    penaltyValuePrefix: '€',
  },
];

export const DEFAULT_TRUST_EVENT_TEMPLATES: TrustEventTemplate[] = [
  {
    id: 'trust_ev_pos_1',
    title: 'Dewan direksi puas dengan stabilitas keuangan',
    description: 'Owner mengapresiasi kedisiplinan manajemen menjaga neraca gaji dan belanja klub.',
    sentiment: 'positive',
    minDelta: 2,
    maxDelta: 5,
  },
  {
    id: 'trust_ev_pos_2',
    title: 'Pujian media dan suporter terhadap filosofi bermain',
    description: 'Atmosfer positif di sekitar klub meningkatkan keyakinan owner pada arah proyek Anda.',
    sentiment: 'positive',
    minDelta: 2,
    maxDelta: 6,
  },
  {
    id: 'trust_ev_pos_3',
    title: 'Owner terkesan pada perkembangan pemain muda',
    description: 'Peningkatan nilai jual pemain muda dinilai sebagai investasi jangka panjang yang cerdas.',
    sentiment: 'positive',
    minDelta: 3,
    maxDelta: 6,
  },
  {
    id: 'trust_ev_neu_1',
    title: 'Rapat evaluasi rutin bersama owner',
    description: 'Owner meninjau laporan bulanan tanpa perubahan besar pada dukungan maupun tekanan.',
    sentiment: 'neutral',
    minDelta: -1,
    maxDelta: 2,
  },
  {
    id: 'trust_ev_neu_2',
    title: 'Penyesuaian target internal manajemen',
    description: 'Dewan klub meminta pembaruan proyeksi skuad menjelang periode kompetisi berikutnya.',
    sentiment: 'neutral',
    minDelta: 0,
    maxDelta: 1,
  },
  {
    id: 'trust_ev_neg_1',
    title: 'Owner mempertanyakan rotasi skuad',
    description: 'Beberapa keputusan seleksi pemain memicu diskusi serius dalam rapat direksi.',
    sentiment: 'negative',
    minDelta: -5,
    maxDelta: -2,
  },
  {
    id: 'trust_ev_neg_2',
    title: 'Tekanan pemegang saham soal efisiensi skuad',
    description: 'Owner meminta pengelolaan menit bermain dan beban gaji pemain pelapis lebih diperhatikan.',
    sentiment: 'negative',
    minDelta: -6,
    maxDelta: -2,
  },
  {
    id: 'trust_ev_neg_3',
    title: 'Kekhawatiran owner terhadap konsistensi performa',
    description: 'Catatan performa tandang akhir-akhir ini membuat owner memberi peringatan dini.',
    sentiment: 'negative',
    minDelta: -7,
    maxDelta: -3,
  },
];

export const DEFAULT_AFFILIATE_REL_EVENT_TEMPLATES: AffiliateRelEventTemplate[] = [
  {
    id: 'aff_ev_pos_1',
    title: 'Laporan perkembangan pemain pinjaman sangat baik',
    description: 'Klub mitra memuji etos kerja dan kontribusi pemain selama masa kemitraan bulan ini.',
    sentiment: 'positive',
    minDelta: 3,
    maxDelta: 6,
  },
  {
    id: 'aff_ev_pos_2',
    title: 'Pertukaran laporan scouting berjalan lancar',
    description: 'Tim pemandu bakat kedua klub membagikan data potensial yang saling menguntungkan.',
    sentiment: 'positive',
    minDelta: 2,
    maxDelta: 5,
  },
  {
    id: 'aff_ev_pos_3',
    title: 'Kunjungan staf pelatih mempererat kerja sama',
    description: 'Sesi berbagi metode latihan antara staf akademi memperkuat hubungan kemitraan.',
    sentiment: 'positive',
    minDelta: 3,
    maxDelta: 7,
  },
  {
    id: 'aff_ev_neu_1',
    title: 'Komunikasi berkala direktur teknik mitra',
    description: 'Evaluasi rutin kemitraan berlangsung profesional tanpa perubahan signifikan.',
    sentiment: 'neutral',
    minDelta: -1,
    maxDelta: 2,
  },
  {
    id: 'aff_ev_neg_1',
    title: 'Klub mitra mengeluhkan minimnya komunikasi transfer',
    description: 'Kurangnya pembaruan rencana pinjaman menimbulkan sedikit ketegangan antar klub.',
    sentiment: 'negative',
    minDelta: -6,
    maxDelta: -2,
  },
  {
    id: 'aff_ev_neg_2',
    title: 'Perbedaan pandangan soal pembagian menit bermain',
    description: 'Pelatih klub mitra meminta kesepakatan ekspektasi peran pemain ditinjau ulang.',
    sentiment: 'negative',
    minDelta: -8,
    maxDelta: -3,
  },
  {
    id: 'aff_ev_neg_3',
    title: 'Keterlambatan laporan evaluasi bulanan mitra',
    description: 'Administrasi pemantauan kesepakatan terhambat sehingga mengurangi kepercayaan mitra.',
    sentiment: 'negative',
    minDelta: -5,
    maxDelta: -2,
  },
];

export const DEFAULT_EVENT_TYPE_CONFIGS: Record<EventEngineEventType, EventTypeConfig> = {
  NEW_OWNER_OBJECTIVE: { enabled: true, baseChancePercent: 25 },
  NEW_ASSISTANT_OBJECTIVE: { enabled: true, baseChancePercent: 30 },
  OWNER_TRUST_EVENT: { enabled: true, baseChancePercent: 35 },
  AFFILIATE_RELATIONSHIP_EVENT: { enabled: true, baseChancePercent: 30 },
  AFFILIATE_OFFER: { enabled: true, baseChancePercent: 20 },
  OBJECTIVE_AUTO_CLOSED: { enabled: true, baseChancePercent: 100 },
  UNEXPECTED_EVENT: { enabled: true, baseChancePercent: 25 },
};

export const DEFAULT_EVENT_INBOX_SETTINGS: EventInboxSettings = {
  uncertaintyLevel: 'HIGH',
  frequency: 'MEDIUM',
  allowCancelAutoObjectives: false,
  allowManualObjectiveDetermination: false,
  minTaskDeadlineDays: 14,
  maxEventsPerJump: 3,
  eventConfigs: DEFAULT_EVENT_TYPE_CONFIGS,
  ownerObjectiveTrustSuccessMin: 4,
  ownerObjectiveTrustSuccessMax: 12,
  ownerObjectiveTrustFailureMin: -12,
  ownerObjectiveTrustFailureMax: -4,
  assistantNumericVarianceMin: -1,
  assistantNumericVarianceMax: 2,
  ownerObjectiveTemplates: DEFAULT_OWNER_OBJECTIVE_AUTO_TEMPLATES,
  trustEventTemplates: DEFAULT_TRUST_EVENT_TEMPLATES,
  affiliateRelEventTemplates: DEFAULT_AFFILIATE_REL_EVENT_TEMPLATES,
};

// ==========================================
// KEJADIAN TAK TERDUGA & PELACAK TUGAS (Per Save)
// ==========================================

export type UnexpectedEventIntensity = 'LIGHT' | 'MEDIUM' | 'HEAVY' | 'BRUTAL';
export type UnexpectedEventSeverity = 'LIGHT' | 'MEDIUM' | 'HEAVY' | 'BRUTAL';
export type UnexpectedAiCreativity = 'LOW' | 'MEDIUM' | 'HIGH';
export type UnexpectedEventSource = 'AI' | 'TEMPLATE';

export type UnexpectedEventCategory =
  | 'FINANCE'
  | 'SQUAD'
  | 'MATCH'
  | 'MEDIA'
  | 'FACILITY'
  | 'OPPORTUNITY'
  | 'OFF_PITCH'
  | 'STAFF_CLUB'
  | 'FANS_SOCIAL'
  | 'TRAVEL_LOGISTICS'
  | 'COMMUNITY_EVENTS';

export type UnexpectedActionType =
  | 'ADJUST_TRANSFER_BUDGET'
  | 'ADJUST_WAGE_BUDGET'
  | 'SELL_PLAYER'
  | 'LOAN_OUT_PLAYER'
  | 'ADJUST_PLAYER_CONTRACT'
  | 'MUST_PLAY_PLAYER'
  | 'BENCH_PLAYER'
  | 'BAN_FORMATION_OR_STYLE'
  | 'ADJUST_INJURY_DURATION'
  | 'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL'
  | 'ADJUST_FACILITY_LEVEL'
  | 'PLAYER_UNAVAILABLE_DAYS'
  | 'CLUB_FINE'
  | 'SPONSOR_AD_BONUS';

export type UnexpectedActionDirection = 'UP' | 'DOWN' | 'BOTH' | 'NONE';

export interface UnexpectedActionCatalogItem {
  id: string;
  actionType: UnexpectedActionType;
  name: string;
  description: string;
  enabled: boolean;
  direction: UnexpectedActionDirection;
  minValue: number;
  maxValue: number;
  secondaryMinValue: number | null;
  secondaryMaxValue: number | null;
  deadlineMinDays: number;
  deadlineMaxDays: number;
  options: string[];
  liveEditorHint: string;
}

export interface UnexpectedTemplateTaskSpec {
  id: string;
  actionId: string;
  directionOverride: UnexpectedActionDirection | null;
  minValueOverride: number | null;
  maxValueOverride: number | null;
  secondaryMinOverride: number | null;
  secondaryMaxOverride: number | null;
  labelOverride: string;
}

export type UnexpectedConsequenceTarget =
  | 'NONE'
  | 'OWNER_TRUST'
  | 'AFFILIATE_RELATIONSHIP';

export interface UnexpectedEventConsequenceSpec {
  target: UnexpectedConsequenceTarget;
  minDelta: number;
  maxDelta: number;
  description: string;
}

export interface UnexpectedEventTemplate {
  id: string;
  title: string;
  storyTemplate: string;
  category: UnexpectedEventCategory;
  severity: UnexpectedEventSeverity;
  isPressure: boolean;
  requiresAffiliate: boolean;
  isInjuryRelated: boolean;
  enabled: boolean;
  tasks: UnexpectedTemplateTaskSpec[];
  minDeadlineDays: number;
  maxDeadlineDays: number;
  missConsequence: UnexpectedEventConsequenceSpec;
  completeEffect: UnexpectedEventConsequenceSpec;
}

export interface UnexpectedRandomElementBanks {
  locations: string[];
  incidents: string[];
  impactTypes: string[];
  tones: string[];
}

export type UnexpectedInjuryCause = 'TRAINING' | 'MATCH' | 'OFF_PITCH';

export type UnexpectedInjuryCatalogSource = 'INITIAL' | 'LEARNED';

export type UnexpectedInjuryCatalogMode =
  | 'DEFAULT_ONLY'
  | 'MIXED'
  | 'OBSERVED_ONLY';

export interface UnexpectedInjuryCatalogItem {
  id: string;
  nameEn: string;
  nameId: string;
  minDays: number;
  maxDays: number;
  injuryTypeId: string;
  injuryTypeName: string;
  causes: UnexpectedInjuryCause[];
  isEstimated: boolean;
  source: UnexpectedInjuryCatalogSource;
  baseWeight: number;
  observedCount: number;
  observedDurations: number[];
  mergedAliases?: string[];
}

export interface UnexpectedEventInjuryDetails {
  catalogItemId: string;
  nameEn: string;
  nameId: string;
  cause: UnexpectedInjuryCause;
  injuryTypeId: string;
  injuryTypeName: string;
  effectivenessPercentSnapshot: number;
  injuryDate: string;
  originalDurationDays: number;
  daysSaved: number;
  newDurationDays: number;
  originalReturnDate: string;
  newReturnDate: string;
  appliedLevelId: MedicalLevelId | null;
  appliedLevelName: string;
  appliedLevelPercent: number;
  effectivePercent: number;
  belowMinThreshold: boolean;
  cappedByMaxSaved: boolean;
  syncedMedicalRecordId?: string | null;
}

export interface UnexpectedEventsSettings {
  enabled: boolean;
  baseChancePercent: number;
  intensity: UnexpectedEventIntensity;
  maxSeverity: UnexpectedEventSeverity;
  maxPendingTasks: number;
  minTaskDeadlineDays: number;
  offPitchMaxInjuryDays: number;
  autoLearnInjuriesFromMedical: boolean;
  injuryCatalogMode: UnexpectedInjuryCatalogMode;
  minObservationsBeforeUse: number;
  useAiForEvents: boolean;
  aiCreativity: UnexpectedAiCreativity;
  usePlayerNames: boolean;
  followUpChancePercent: number;
  enabledCategories: Record<UnexpectedEventCategory, boolean>;
  randomBanks: UnexpectedRandomElementBanks;
  injuryCatalog: UnexpectedInjuryCatalogItem[];
  actionCatalog: UnexpectedActionCatalogItem[];
  templates: UnexpectedEventTemplate[];
}

export type UnexpectedTaskStatus = 'PENDING' | 'COMPLETED' | 'MISSED';

export interface UnexpectedEventTask {
  id: string;
  eventId: string;
  eventTitle: string;
  category: UnexpectedEventCategory;
  severity: UnexpectedEventSeverity;
  actionId: string;
  actionType: UnexpectedActionType;
  actionName: string;
  instructionText: string;
  liveEditorHint: string;
  targetPlayerId: string | null;
  targetPlayerName: string;
  targetFacility: string;
  targetAffiliateId: string | null;
  targetAffiliateName: string;
  direction: UnexpectedActionDirection;
  rolledValue: number | null;
  rolledSecondaryValue: number | null;
  rolledOption: string;
  injuryDetails?: UnexpectedEventInjuryDetails | null;
  createdGameDate: string;
  deadlineDate: string;
  seasonYear: string;
  status: UnexpectedTaskStatus;
  completedAt: string | null;
  completedGameDate: string;
  consequenceApplied: boolean;
  consequenceAppliedDate: string;
  consequenceSummary: string;
  createdAt: string;
  updatedAt: string;
}

export interface UnexpectedEventDrawDetails {
  monthKey: string;
  baseChancePercent: number;
  frequencyModifier: number;
  uncertaintyModifier: number;
  intensityModifier: number;
  randomMultiplier: number;
  effectiveChancePercent: number;
  lotteryRoll: number;
  isStreakEvent: boolean;
  cooldownTriggeredMonths: number;
  cooldownTriggeredSlices?: number;
  sliceIndex?: number;
  sliceStartDate?: string;
  sliceEndDate?: string;
  weeklyBaseChancePercent?: number;
  templateWeight: number;
  conditionNotes: string[];
  rolledParams: Record<string, string>;
  rolledLocation?: string;
  rolledIncident?: string;
  rolledImpactType?: string;
  rolledTone?: string;
  aiModelUsed?: string;
  aiSource?: UnexpectedEventSource;
  aiFallbackReason?: string;
  aiContextSummary?: string;
}

export interface UnexpectedEventInstance {
  id: string;
  templateId: string;
  source: UnexpectedEventSource;
  isFictional: boolean;
  plausibilityReason: string;
  title: string;
  story: string;
  category: UnexpectedEventCategory;
  severity: UnexpectedEventSeverity;
  gameDate: string;
  deadlineDate: string;
  seasonYear: string;
  taskIds: string[];
  acknowledgedInPopup: boolean;
  targetPlayerId: string | null;
  targetPlayerName: string;
  secondaryPlayerId?: string | null;
  secondaryPlayerName?: string;
  isFollowUp?: boolean;
  parentEventId?: string | null;
  parentEventTitle?: string;
  targetAffiliateId: string | null;
  targetAffiliateName: string;
  targetFacility: string;
  injuryDetails?: UnexpectedEventInjuryDetails | null;
  missConsequenceTarget: UnexpectedConsequenceTarget;
  missConsequenceDelta: number;
  missConsequenceText: string;
  missConsequenceApplied: boolean;
  completeEffectTarget: UnexpectedConsequenceTarget;
  completeEffectDelta: number;
  completeEffectText: string;
  completeEffectApplied: boolean;
  drawDetails: UnexpectedEventDrawDetails;
  createdAt: string;
}

export interface UnexpectedEventsData {
  id: string;
  saveId: string;
  userId: string;
  cooldownMonthsRemaining: number;
  cooldownSlicesRemaining: number;
  settings: UnexpectedEventsSettings;
  events: UnexpectedEventInstance[];
  tasks: UnexpectedEventTask[];
  createdAt: string;
  updatedAt: string;
}

export const ALL_UNEXPECTED_CATEGORIES: UnexpectedEventCategory[] = [
  'FINANCE',
  'SQUAD',
  'MATCH',
  'MEDIA',
  'FACILITY',
  'OPPORTUNITY',
  'OFF_PITCH',
  'STAFF_CLUB',
  'FANS_SOCIAL',
  'TRAVEL_LOGISTICS',
  'COMMUNITY_EVENTS',
];

export const DEFAULT_UNEXPECTED_ENABLED_CATEGORIES: Record<
  UnexpectedEventCategory,
  boolean
> = {
  FINANCE: true,
  SQUAD: true,
  MATCH: true,
  MEDIA: true,
  FACILITY: true,
  OPPORTUNITY: true,
  OFF_PITCH: true,
  STAFF_CLUB: true,
  FANS_SOCIAL: true,
  TRAVEL_LOGISTICS: true,
  COMMUNITY_EVENTS: true,
};

export const DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS: UnexpectedRandomElementBanks = {
  locations: [
    'pesta ulang tahun teman',
    'bandara',
    'studio TV',
    'pusat perbelanjaan',
    'acara amal',
    'lapangan futsal',
    'restoran',
    'bus tim',
    'kunjungan ke sekolah',
    'konser',
    'hotel pemusatan latihan',
    'kebun binatang',
  ],
  incidents: [
    'terpeleset',
    'tersesat',
    'ketinggalan bus tim',
    'viral di media sosial',
    'ikut lomba',
    'bertemu penggemar',
    'lupa paspor',
    'memecahkan sesuatu',
    'belajar hobi baru',
    'diminta berfoto bersama',
    'salah masuk ruangan',
    'mengikuti tantangan online',
  ],
  impactTypes: [
    'cedera ringan',
    'tidak tersedia beberapa hari',
    'moral naik atau turun',
    'disiplin',
    'kontrak',
    'sponsor',
    'media',
    'anggaran',
  ],
  tones: ['lucu', 'canggung', 'ironis', 'mengharukan', 'menegangkan'],
};

export const DEFAULT_UNEXPECTED_ACTION_CATALOG: UnexpectedActionCatalogItem[] = [
  {
    id: 'uact_transfer_budget',
    actionType: 'ADJUST_TRANSFER_BUDGET',
    name: 'Ubah budget transfer',
    description: 'Mengubah jumlah budget transfer klub secara langsung di game (€1 jt – €10 jt).',
    enabled: true,
    direction: 'BOTH',
    minValue: 1000000,
    maxValue: 10000000,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 30,
    options: [],
    liveEditorHint: 'Live Editor → Club → Finances → Transfer Budget',
  },
  {
    id: 'uact_wage_budget',
    actionType: 'ADJUST_WAGE_BUDGET',
    name: 'Ubah budget gaji',
    description: 'Menyesuaikan alokasi budget gaji klub berdasarkan persentase.',
    enabled: true,
    direction: 'BOTH',
    minValue: 5,
    maxValue: 25,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 30,
    options: [],
    liveEditorHint: 'Live Editor → Club → Finances → Wage Budget / Budget Split',
  },
  {
    id: 'uact_sell_player',
    actionType: 'SELL_PLAYER',
    name: 'Jual pemain',
    description: 'Menempatkan pemain target pada daftar transfer dan menjualnya sebelum tenggat.',
    enabled: true,
    direction: 'NONE',
    minValue: 1,
    maxValue: 1,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 21,
    deadlineMaxDays: 60,
    options: [],
    liveEditorHint: 'Squad Hub → Transfer List / Live Editor → Transfer Player',
  },
  {
    id: 'uact_loan_out_player',
    actionType: 'LOAN_OUT_PLAYER',
    name: 'Pinjamkan pemain',
    description: 'Meminjamkan pemain ke klub lain (termasuk klub afiliasi) sebelum tenggat.',
    enabled: true,
    direction: 'NONE',
    minValue: 1,
    maxValue: 1,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 45,
    options: [],
    liveEditorHint: 'Squad Hub → Loan List / Live Editor → Loan Out Player',
  },
  {
    id: 'uact_player_contract',
    actionType: 'ADJUST_PLAYER_CONTRACT',
    name: 'Ubah kontrak pemain',
    description: 'Mengubah gaji kontrak pemain naik atau turun dalam persentase tertentu.',
    enabled: true,
    direction: 'BOTH',
    minValue: 10,
    maxValue: 35,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 30,
    options: [],
    liveEditorHint: 'Live Editor → Players → Contract → Wage',
  },
  {
    id: 'uact_must_play',
    actionType: 'MUST_PLAY_PLAYER',
    name: 'Wajib memainkan pemain',
    description: 'Memainkan pemain tertentu minimal X menit dalam Y laga berikutnya.',
    enabled: true,
    direction: 'NONE',
    minValue: 45,
    maxValue: 75,
    secondaryMinValue: 2,
    secondaryMaxValue: 5,
    deadlineMinDays: 21,
    deadlineMaxDays: 45,
    options: [],
    liveEditorHint: 'Team Management → Susunan Starter & Menit Bermain di Laga',
  },
  {
    id: 'uact_bench_player',
    actionType: 'BENCH_PLAYER',
    name: 'Pemain wajib dicadangkan di N laga',
    description: 'Mencadangkan atau tidak menurunkan pemain tertentu sebagai starter selama N laga.',
    enabled: true,
    direction: 'NONE',
    minValue: 1,
    maxValue: 4,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 35,
    options: [],
    liveEditorHint: 'Team Management → Taruh Pemain di Bangku Cadangan / Reserves',
  },
  {
    id: 'uact_ban_formation',
    actionType: 'BAN_FORMATION_OR_STYLE',
    name: 'Larang formasi atau gaya main',
    description: 'Dilarang memakai formasi atau pendekatan taktik tertentu selama Y laga.',
    enabled: true,
    direction: 'NONE',
    minValue: 2,
    maxValue: 5,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 21,
    deadlineMaxDays: 45,
    options: [
      '4-3-3 Holding',
      '4-2-3-1 Wide',
      '3-5-2',
      '5-3-2 Park the Bus',
      'Gegenpressing Tinggi',
      'Long Ball Counter',
    ],
    liveEditorHint: 'Team Management → Tactics & Formation (Ganti formasi/gaya main)',
  },
  {
    id: 'uact_injury_duration',
    actionType: 'ADJUST_INJURY_DURATION',
    name: 'Ubah durasi cedera pemain',
    description: 'Menambah atau mengurangi durasi cedera pemain (dalam hari) lewat Live Editor.',
    enabled: true,
    direction: 'BOTH',
    minValue: 7,
    maxValue: 28,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 7,
    deadlineMaxDays: 21,
    options: [],
    liveEditorHint: 'Live Editor → Players → Injury / Recovery Days',
  },
  {
    id: 'uact_attr_potential',
    actionType: 'ADJUST_PLAYER_ATTRIBUTE_OR_POTENTIAL',
    name: 'Ubah atribut atau potensi pemain',
    description: 'Mengubah poin atribut atau potensi pemain (naik/turun) lewat Live Editor.',
    enabled: true,
    direction: 'BOTH',
    minValue: 1,
    maxValue: 4,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 10,
    deadlineMaxDays: 25,
    options: [
      'Potensi',
      'Composure',
      'Stamina',
      'Finishing',
      'Reactions',
      'Defensive Awareness',
    ],
    liveEditorHint: 'Live Editor → Players → Attributes / Potential',
  },
  {
    id: 'uact_facility_level',
    actionType: 'ADJUST_FACILITY_LEVEL',
    name: 'Turunkan atau naikkan level satu fasilitas',
    description: 'Menurunkan atau menaikkan 1 level fasilitas (Medical Center, Nutritionist, Training Camp, atau Gym).',
    enabled: true,
    direction: 'BOTH',
    minValue: 1,
    maxValue: 1,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 30,
    options: ['Medical Center', 'Nutritionist', 'Training Camp', 'Gym'],
    liveEditorHint: 'Kelola di tab Medical Center / Nutritionist / Training Center & Live Editor bila perlu',
  },
  {
    id: 'uact_player_unavailable',
    actionType: 'PLAYER_UNAVAILABLE_DAYS',
    name: 'Pemain tidak tersedia N hari',
    description: 'Pemain menepi sementara selama N hari (dianggap cedera ringan / izin khusus) lewat Live Editor.',
    enabled: true,
    direction: 'NONE',
    minValue: 3,
    maxValue: 14,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 21,
    options: [],
    liveEditorHint: 'Live Editor → Players → Injury / Recovery Days (Cedera ringan N hari)',
  },
  {
    id: 'uact_club_fine',
    actionType: 'CLUB_FINE',
    name: 'Denda klub',
    description: 'Denda operasional/administrasi klub yang mengurangi budget transfer secara langsung di game.',
    enabled: true,
    direction: 'DOWN',
    minValue: 250000,
    maxValue: 3000000,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 28,
    options: [],
    liveEditorHint: 'Live Editor → Club → Finances → Transfer Budget (Kurangi sesuai denda)',
  },
  {
    id: 'uact_sponsor_ad_bonus',
    actionType: 'SPONSOR_AD_BONUS',
    name: 'Tambahan budget dari iklan atau sponsor',
    description: 'Pemasukan tambahan dari iklan, sponsor, atau kampanye viral yang menambah budget transfer.',
    enabled: true,
    direction: 'UP',
    minValue: 500000,
    maxValue: 5000000,
    secondaryMinValue: null,
    secondaryMaxValue: null,
    deadlineMinDays: 14,
    deadlineMaxDays: 30,
    options: [],
    liveEditorHint: 'Live Editor → Club → Finances → Transfer Budget (Tambah dana iklan/sponsor)',
  },
];

export const DEFAULT_UNEXPECTED_EVENT_TEMPLATES: UnexpectedEventTemplate[] = [
  {
    id: 'ue_tpl_1',
    title: 'Sanksi Anggaran Liga',
    storyTemplate:
      'Audit keuangan mendadak menemukan selisih pembukuan operasional. Manajemen liga menjatuhkan penyesuaian wajib pada anggaran transfer klub sebesar {jumlah} sebelum {tenggat}.',
    category: 'FINANCE',
    severity: 'HEAVY',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_1_1',
        actionId: 'uact_transfer_budget',
        directionOverride: 'DOWN',
        minValueOverride: 2000000,
        maxValueOverride: 8000000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -10,
      maxDelta: -5,
      description: 'Kepercayaan owner turun drastis karena keterlambatan kepatuhan finansial.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 3,
      description: 'Owner mengapresiasi penyelesaian sanksi secara tertib.',
    },
  },
  {
    id: 'ue_tpl_2',
    title: 'Bonus Sponsor Tak Terduga',
    storyTemplate:
      'Mitra komersial utama puas dengan eksposur klub dan mencairkan dana segar tambahan sebesar {jumlah}. Terapkan tambahan dana ini di game paling lambat {tenggat}.',
    category: 'FINANCE',
    severity: 'LIGHT',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_2_1',
        actionId: 'uact_transfer_budget',
        directionOverride: 'UP',
        minValueOverride: 1000000,
        maxValueOverride: 5000000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: 'Peluang pencairan bonus terlewat tanpa sanksi meter.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 4,
      description: 'Kenaikan pemasukan komersial meningkatkan kepercayaan owner.',
    },
  },
  {
    id: 'ue_tpl_3',
    title: 'Bintang Minta Dijual',
    storyTemplate:
      'Ketidakpuasan di ruang ganti memuncak: {pemain} secara resmi meminta dilepas ke klub lain sebelum {tenggat} agar tensi skuad tidak merembet ke pemain lain.',
    category: 'SQUAD',
    severity: 'HEAVY',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_3_1',
        actionId: 'uact_sell_player',
        directionOverride: null,
        minValueOverride: null,
        maxValueOverride: null,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
      {
        id: 'uet_3_2',
        actionId: 'uact_bench_player',
        directionOverride: null,
        minValueOverride: 1,
        maxValueOverride: 2,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 25,
    maxDeadlineDays: 60,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -9,
      maxDelta: -4,
      description: 'Konflik pemain yang dibiarkan menurunkan kepercayaan owner.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 4,
      description: 'Manajemen ruang ganti yang tegas mendapat dukungan owner.',
    },
  },
  {
    id: 'ue_tpl_4',
    title: 'Pemain Muda Minta Menit Bermain',
    storyTemplate:
      '{pemain} menemui staf pelatih untuk menuntut kesempatan tampil nyata di tim utama ({menit} menit dalam {laga} laga) sebelum {tenggat}, atau berisiko kehilangan ritme perkembangannya.',
    category: 'SQUAD',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_4_1',
        actionId: 'uact_must_play',
        directionOverride: null,
        minValueOverride: 45,
        maxValueOverride: 70,
        secondaryMinOverride: 2,
        secondaryMaxOverride: 4,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 21,
    maxDeadlineDays: 45,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -5,
      maxDelta: -2,
      description: 'Owner menilai jalur regenerasi pemain muda kurang diperhatikan.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 5,
      description: 'Kepercayaan owner naik karena pembinaan talenta berjalan baik.',
    },
  },
  {
    id: 'ue_tpl_5',
    title: 'Kritik Media Soal Gaya Main',
    storyTemplate:
      'Kolom pengamat dan media lokal menyerang pendekatan taktik tim yang dianggap terlalu mudah terbaca. Dewan meminta perubahan pendekatan dengan melarang {formasi} selama {laga} laga hingga {tenggat}.',
    category: 'MEDIA',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_5_1',
        actionId: 'uact_ban_formation',
        directionOverride: null,
        minValueOverride: 2,
        maxValueOverride: 5,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 21,
    maxDeadlineDays: 42,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -6,
      maxDelta: -2,
      description: 'Tekanan media yang berlarut mengurangi kepercayaan owner.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 4,
      description: 'Adaptasi taktik meredam kritik media dan memuaskan dewan.',
    },
  },
  {
    id: 'ue_tpl_6',
    title: 'Pemain Terlambat Latihan',
    storyTemplate:
      '{pemain} terlambat menghadiri sesi latihan taktik tanpa izin resmi. Tegakkan disiplin dengan mencadangkannya selama {laga} laga sebelum {tenggat}.',
    category: 'MATCH',
    severity: 'LIGHT',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_6_1',
        actionId: 'uact_bench_player',
        directionOverride: null,
        minValueOverride: 1,
        maxValueOverride: 3,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -5,
      maxDelta: -2,
      description: 'Lemahnya disiplin skuad mendapat catatan buruk dari owner.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 3,
      description: 'Penegakan disiplin dipandang profesional oleh manajemen.',
    },
  },
  {
    id: 'ue_tpl_7',
    title: 'Cedera di Sesi Latihan',
    storyTemplate:
      '{pemain} mengalami {cedera_lengkap} usai benturan pada sesi latihan intensitas tinggi. Terapkan durasi cedera yang disesuaikan Medical Center di game sebelum {tenggat}.',
    category: 'SQUAD',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: true,
    enabled: true,
    tasks: [
      {
        id: 'uet_7_1',
        actionId: 'uact_injury_duration',
        directionOverride: 'UP',
        minValueOverride: 7,
        maxValueOverride: 21,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 21,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -4,
      maxDelta: -2,
      description: 'Catatan medis tidak sinkron sehingga memicu evaluasi staf.',
    },
    completeEffect: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: '',
    },
  },
  {
    id: 'ue_tpl_8',
    title: 'Owner Minta Penghematan Gaji',
    storyTemplate:
      'Dewan direksi meminta efisiensi struktur upah klub. Pangkas alokasi budget gaji sebesar {jumlah} sebelum {tenggat} untuk menjaga neraca tetap sehat.',
    category: 'FINANCE',
    severity: 'HEAVY',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_8_1',
        actionId: 'uact_wage_budget',
        directionOverride: 'DOWN',
        minValueOverride: 8,
        maxValueOverride: 20,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -10,
      maxDelta: -4,
      description: 'Kegagalan menghemat beban gaji langsung memukul kepercayaan owner.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 3,
      maxDelta: 6,
      description: 'Disiplin finansial meningkatkan kepercayaan owner secara signifikan.',
    },
  },
  {
    id: 'ue_tpl_9',
    title: 'Tawaran Pinjaman dari Klub Afiliasi',
    storyTemplate:
      '{klub_afiliasi} mengajukan permintaan resmi meminjam {pemain} untuk mendapatkan menit bermain reguler. Putuskan dan proses peminjaman sebelum {tenggat}.',
    category: 'OPPORTUNITY',
    severity: 'LIGHT',
    isPressure: false,
    requiresAffiliate: true,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_9_1',
        actionId: 'uact_loan_out_player',
        directionOverride: null,
        minValueOverride: null,
        maxValueOverride: null,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 18,
    maxDeadlineDays: 42,
    missConsequence: {
      target: 'AFFILIATE_RELATIONSHIP',
      minDelta: -8,
      maxDelta: -3,
      description: 'Mengabaikan permintaan mitra memperburuk hubungan dengan klub afiliasi.',
    },
    completeEffect: {
      target: 'AFFILIATE_RELATIONSHIP',
      minDelta: 4,
      maxDelta: 8,
      description: 'Kerja sama pinjaman berjalan mulus dan mempererat hubungan klub mitra.',
    },
  },
  {
    id: 'ue_tpl_10',
    title: 'Kontrak Murah Pemain Bintang',
    storyTemplate:
      'Agen {pemain} menawarkan restrukturisasi kontrak yang lebih ramah anggaran klub (turun {jumlah}) jika diselesaikan sebelum {tenggat}.',
    category: 'OPPORTUNITY',
    severity: 'LIGHT',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_10_1',
        actionId: 'uact_player_contract',
        directionOverride: 'DOWN',
        minValueOverride: 10,
        maxValueOverride: 25,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: 'Kesempatan penghematan kontrak berlalu tanpa sanksi.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 5,
      description: 'Negosiasi kontrak yang cerdas mendapat pujian dari owner.',
    },
  },
  {
    id: 'ue_tpl_11',
    title: 'Hadiah Dewan Atas Performa',
    storyTemplate:
      'Owner terkesan dengan etos kerja tim dan menyetujui suntikan dana transfer sebesar {jumlah} sekaligus peningkatan atribut/potensi {pemain}. Terapkan sebelum {tenggat}.',
    category: 'OPPORTUNITY',
    severity: 'MEDIUM',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_11_1',
        actionId: 'uact_transfer_budget',
        directionOverride: 'UP',
        minValueOverride: 2000000,
        maxValueOverride: 6000000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
      {
        id: 'uet_11_2',
        actionId: 'uact_attr_potential',
        directionOverride: 'UP',
        minValueOverride: 1,
        maxValueOverride: 2,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: 'Hadiah dewan hangus jika melewati tenggat.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 5,
      description: 'Kepercayaan owner menguat seiring penghargaan performa.',
    },
  },
  {
    id: 'ue_tpl_12',
    title: 'Staf Kunci Mundur',
    storyTemplate:
      'Kepala staf spesialis di fasilitas {fasilitas} mendadak mengundurkan diri karena tawaran klub rival. Turunkan kapasitas/level {fasilitas} sebanyak 1 tingkat sebelum {tenggat} hingga pengganti disiapkan.',
    category: 'FACILITY',
    severity: 'HEAVY',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_12_1',
        actionId: 'uact_facility_level',
        directionOverride: 'DOWN',
        minValueOverride: 1,
        maxValueOverride: 1,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -8,
      maxDelta: -4,
      description: 'Owner kecewa karena ketidaksesuaian laporan fasilitas klub.',
    },
    completeEffect: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: '',
    },
  },
  {
    id: 'ue_tpl_13',
    title: 'Cedera Ringan di Pesta Ulang Tahun Teman',
    storyTemplate:
      '{pemain} terpeleset lantai licin saat menghadiri pesta ulang tahun teman dekatnya dan mengalami {cedera_lengkap}. Sesuaikan durasi cedera di game sebelum {tenggat}.',
    category: 'OFF_PITCH',
    severity: 'LIGHT',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: true,
    enabled: true,
    tasks: [
      {
        id: 'uet_13_1',
        actionId: 'uact_player_unavailable',
        directionOverride: 'NONE',
        minValueOverride: 4,
        maxValueOverride: 10,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 21,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -4,
      maxDelta: -1,
      description: 'Laporan kebugaran skuad dianggap lalai oleh dewan klub.',
    },
    completeEffect: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: '',
    },
  },
  {
    id: 'ue_tpl_14',
    title: 'Tantangan Online Viral Mendatangkan Iklan',
    storyTemplate:
      'Video {pemain} mengikuti tantangan online bersama penggemar mendadak viral dengan jutaan penonton. Merek olahraga lokal langsung menandatangani slot iklan bernilai {jumlah} sebelum {tenggat}.',
    category: 'FANS_SOCIAL',
    severity: 'LIGHT',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_14_1',
        actionId: 'uact_sponsor_ad_bonus',
        directionOverride: 'UP',
        minValueOverride: 500000,
        maxValueOverride: 3000000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: 'Peluang bonus iklan terlewat tanpa penalti kepercayaan.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 4,
      description: 'Popularitas digital klub mendapat pujian positif dari owner.',
    },
  },
  {
    id: 'ue_tpl_15',
    title: 'Lupa Paspor di Bandara Menjelang Tur',
    storyTemplate:
      '{pemain} lupa membawa paspor di bandara dan sempat tersesat mencari konter darurat hingga tertinggal penerbangan rombongan. Sebagai langkah disiplin, ia wajib dicadangkan selama {laga} laga sebelum {tenggat}.',
    category: 'TRAVEL_LOGISTICS',
    severity: 'LIGHT',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_15_1',
        actionId: 'uact_bench_player',
        directionOverride: 'NONE',
        minValueOverride: 1,
        maxValueOverride: 2,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -5,
      maxDelta: -2,
      description: 'Owner menilai manajemen logistik perjalanan kurang tegas.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 3,
      description: 'Penanganan disiplin perjalanan tim diapresiasi staf dan direksi.',
    },
  },
  {
    id: 'ue_tpl_16',
    title: 'Salah Masuk Ruangan di Studio TV',
    storyTemplate:
      'Saat menjadi tamu acara olahraga di studio TV, {pemain} salah masuk ruangan siaran langsung dan memicu momen canggung yang ramai dibahas fans. Pelatih memintanya fokus di lapangan dengan turun sebagai cadangan selama {laga} laga sebelum {tenggat}.',
    category: 'MEDIA',
    severity: 'LIGHT',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_16_1',
        actionId: 'uact_bench_player',
        directionOverride: 'NONE',
        minValueOverride: 1,
        maxValueOverride: 2,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -4,
      maxDelta: -1,
      description: 'Sorotan media yang tak tertangani mengurangi kepercayaan direksi.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 2,
      description: 'Fokus pemain kembali terjaga setelah rotasi singkat.',
    },
  },
  {
    id: 'ue_tpl_17',
    title: 'Kunjungan ke Sekolah Menginspirasi Skuad',
    storyTemplate:
      '{pemain} ikut lomba mini-games bersama anak-anak dalam kunjungan ke sekolah dan tampil penuh energi. Semangat positif tersebut mendorong peningkatan atributnya dan memicu bonus dukungan mitra sebesar {jumlah} sebelum {tenggat}.',
    category: 'COMMUNITY_EVENTS',
    severity: 'LIGHT',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_17_1',
        actionId: 'uact_attr_potential',
        directionOverride: 'UP',
        minValueOverride: 1,
        maxValueOverride: 2,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
      {
        id: 'uet_17_2',
        actionId: 'uact_sponsor_ad_bonus',
        directionOverride: 'UP',
        minValueOverride: 500000,
        maxValueOverride: 1500000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: 'Apresiasi komunitas berlalu tanpa sanksi meter.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 5,
      description: 'Citra klub di komunitas lokal meningkat tajam di mata owner.',
    },
  },
  {
    id: 'ue_tpl_18',
    title: 'Insiden Memecahkan Properti Hotel Pemusatan Latihan',
    storyTemplate:
      'Dalam suasana bercanda di hotel pemusatan latihan, {pemain} tidak sengaja memecahkan panel kaca dekoratif lobi. Klub harus membayar denda ganti rugi sebesar {jumlah} sebelum {tenggat}.',
    category: 'TRAVEL_LOGISTICS',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_18_1',
        actionId: 'uact_club_fine',
        directionOverride: 'DOWN',
        minValueOverride: 250000,
        maxValueOverride: 1200000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 24,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -6,
      maxDelta: -2,
      description: 'Ketidakrapian penyelesaian ganti rugi memperburuk reputasi klub.',
    },
    completeEffect: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: '',
    },
  },
  {
    id: 'ue_tpl_19',
    title: 'Ketinggalan Bus Tim Setelah Makan Malam',
    storyTemplate:
      '{pemain} asyik diminta berfoto bersama penggemar di luar restoran hingga ketinggalan bus tim menuju sesi pemulihan. Staf pelatih memberinya jeda absen disiplin dan evaluasi gaji kontrak sebesar {jumlah} sebelum {tenggat}.',
    category: 'OFF_PITCH',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_19_1',
        actionId: 'uact_bench_player',
        directionOverride: 'NONE',
        minValueOverride: 1,
        maxValueOverride: 3,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
      {
        id: 'uet_19_2',
        actionId: 'uact_player_contract',
        directionOverride: 'DOWN',
        minValueOverride: 5,
        maxValueOverride: 15,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -5,
      maxDelta: -2,
      description: 'Kedisiplinan tim dipertanyakan jika kejadian dibiarkan tanpa tindak lanjut.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 3,
      description: 'Ketegasan staf menjaga ketertiban rombongan.',
    },
  },
  {
    id: 'ue_tpl_20',
    title: 'Cedera Saat Acara Amal di Lapangan Futsal',
    storyTemplate:
      '{pemain} ikut memeriahkan pertandingan amal di lapangan futsal lokal, tetapi terpaksa menepi karena mengalami {cedera_lengkap}. Sesuaikan durasi cedera di game sebelum {tenggat}.',
    category: 'COMMUNITY_EVENTS',
    severity: 'LIGHT',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: true,
    enabled: true,
    tasks: [
      {
        id: 'uet_20_1',
        actionId: 'uact_player_unavailable',
        directionOverride: 'NONE',
        minValueOverride: 3,
        maxValueOverride: 8,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 21,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -3,
      maxDelta: -1,
      description: 'Penyesuaian status kebugaran pemain terlambat diperbarui.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 2,
      description: 'Partisipasi acara amal tetap mendapat simpati publik dan direksi.',
    },
  },
  {
    id: 'ue_tpl_21',
    title: 'Staf Pelatih Terjebak Kemacetan Bus Tim',
    storyTemplate:
      'Bus tim mengalami kendala rute di pusat kota sehingga sesi latihan inti terpangkas dan staf memutuskan mencoba pendekatan taktik baru. Larang {formasi} selama {laga} laga hingga {tenggat}.',
    category: 'STAFF_CLUB',
    severity: 'LIGHT',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_21_1',
        actionId: 'uact_ban_formation',
        directionOverride: 'NONE',
        minValueOverride: 2,
        maxValueOverride: 4,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -4,
      maxDelta: -1,
      description: 'Koordinasi teknis staf dinilai kurang adaptif.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 1,
      maxDelta: 3,
      description: 'Fleksibilitas taktik staf menyelamatkan persiapan pertandingan.',
    },
  },
  {
    id: 'ue_tpl_22',
    title: 'Sponsor Tertarik Hobi Baru di Konser Musik',
    storyTemplate:
      'Momen santai {pemain} belajar hobi baru dan menyapa penggemar di sela konser musik menjadi perbincangan hangat. Mitra gaya hidup memberikan tambahan dana promosi {jumlah} sebelum {tenggat}.',
    category: 'FANS_SOCIAL',
    severity: 'LIGHT',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_22_1',
        actionId: 'uact_sponsor_ad_bonus',
        directionOverride: 'UP',
        minValueOverride: 750000,
        maxValueOverride: 2500000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 30,
    missConsequence: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: 'Kesepakatan promosi tambahan tidak sempat dicatat sebelum tenggat.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 4,
      description: 'Daya tarik komersial skuad mendongkrak pemasukan klub.',
    },
  },
  {
    id: 'ue_tpl_23',
    title: 'Denda Keramaian Tak Terduga di Pusat Perbelanjaan',
    storyTemplate:
      'Kehadiran {pemain} di pusat perbelanjaan memicu antrean penggemar yang meluber tanpa izin acara resmi dari pengelola gedung. Klub menanggung denda administratif sebesar {jumlah} sebelum {tenggat}.',
    category: 'FANS_SOCIAL',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_23_1',
        actionId: 'uact_club_fine',
        directionOverride: 'DOWN',
        minValueOverride: 300000,
        maxValueOverride: 1500000,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 28,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -6,
      maxDelta: -2,
      description: 'Keterlambatan penyelesaian denda acara publik menegur manajemen klub.',
    },
    completeEffect: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: '',
    },
  },
  {
    id: 'ue_tpl_24',
    title: 'Tersesat di Kebun Binatang, Kembali dengan Semangat Baru',
    storyTemplate:
      'Saat kunjungan santai bersama staf ke kebun binatang, {pemain} sempat tersesat di zona satwa dan berjalan ekstra jauh hingga kelelahan ringan. Ia menepi {durasi} namun moral skuad membuat owner menyetujui peningkatan {fasilitas} sebelum {tenggat}.',
    category: 'STAFF_CLUB',
    severity: 'MEDIUM',
    isPressure: false,
    requiresAffiliate: false,
    isInjuryRelated: false,
    enabled: true,
    tasks: [
      {
        id: 'uet_24_1',
        actionId: 'uact_player_unavailable',
        directionOverride: 'NONE',
        minValueOverride: 2,
        maxValueOverride: 5,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
      {
        id: 'uet_24_2',
        actionId: 'uact_must_play',
        directionOverride: 'NONE',
        minValueOverride: 45,
        maxValueOverride: 65,
        secondaryMinOverride: 2,
        secondaryMaxOverride: 3,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 18,
    maxDeadlineDays: 35,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -4,
      maxDelta: -1,
      description: 'Rencana rotasi kebugaran pemain belum dijalankan sesuai jadwal.',
    },
    completeEffect: {
      target: 'OWNER_TRUST',
      minDelta: 2,
      maxDelta: 4,
      description: 'Suasana tim yang cair berdampak positif pada kepercayaan owner.',
    },
  },
  {
    id: 'ue_tpl_25',
    title: 'Cedera Akibat Duel Keras di Pertandingan',
    storyTemplate:
      '{pemain} menerima tekel dan benturan keras dalam duel pertandingan resmi sehingga mengalami {cedera_lengkap}. Terapkan durasi cedera hasil hitungan Medical Center di game sebelum {tenggat}.',
    category: 'MATCH',
    severity: 'MEDIUM',
    isPressure: true,
    requiresAffiliate: false,
    isInjuryRelated: true,
    enabled: true,
    tasks: [
      {
        id: 'uet_25_1',
        actionId: 'uact_injury_duration',
        directionOverride: 'UP',
        minValueOverride: 7,
        maxValueOverride: 90,
        secondaryMinOverride: null,
        secondaryMaxOverride: null,
        labelOverride: '',
      },
    ],
    minDeadlineDays: 14,
    maxDeadlineDays: 21,
    missConsequence: {
      target: 'OWNER_TRUST',
      minDelta: -5,
      maxDelta: -2,
      description: 'Penanganan laporan cedera pertandingan belum disinkronkan di game.',
    },
    completeEffect: {
      target: 'NONE',
      minDelta: 0,
      maxDelta: 0,
      description: '',
    },
  },
];

export const DEFAULT_UNEXPECTED_INJURY_CATALOG: UnexpectedInjuryCatalogItem[] = [
  {
    id: 'uinj_bruise_knock',
    nameEn: 'Bruise / knock',
    nameId: 'memar',
    minDays: 3,
    maxDays: 7,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_shoulder',
    nameEn: 'Shoulder injury',
    nameId: 'cedera bahu',
    minDays: 3,
    maxDays: 10,
    injuryTypeId: 'inj_ligament',
    injuryTypeName: 'Ligamen / sendi',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_back_spasm',
    nameEn: 'Back spasm',
    nameId: 'kram punggung',
    minDays: 3,
    maxDays: 10,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_ankle_sprain',
    nameEn: 'Ankle sprain',
    nameId: 'terkilir engkel',
    minDays: 7,
    maxDays: 21,
    injuryTypeId: 'inj_ligament',
    injuryTypeName: 'Ligamen / sendi',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_hamstring_strain',
    nameEn: 'Hamstring strain',
    nameId: 'tarikan otot paha belakang',
    minDays: 7,
    maxDays: 35,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_calf_strain',
    nameEn: 'Calf strain',
    nameId: 'betis',
    minDays: 7,
    maxDays: 28,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_groin_strain',
    nameEn: 'Groin strain',
    nameId: 'pangkal paha',
    minDays: 10,
    maxDays: 35,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_quad_strain',
    nameEn: 'Quad strain',
    nameId: 'paha depan',
    minDays: 10,
    maxDays: 35,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_hip_flexor',
    nameEn: 'Hip flexor strain',
    nameId: 'otot pinggul',
    minDays: 7,
    maxDays: 28,
    injuryTypeId: 'inj_muscle',
    injuryTypeName: 'Otot / jaringan lunak',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_mcl_sprain',
    nameEn: 'MCL sprain',
    nameId: 'ligamen lutut',
    minDays: 10,
    maxDays: 45,
    injuryTypeId: 'inj_ligament',
    injuryTypeName: 'Ligamen / sendi',
    causes: ['TRAINING', 'MATCH', 'OFF_PITCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_high_ankle_sprain',
    nameEn: 'High ankle sprain',
    nameId: 'keseleo engkel atas',
    minDays: 42,
    maxDays: 56,
    injuryTypeId: 'inj_ligament',
    injuryTypeName: 'Ligamen / sendi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_broken_toe',
    nameEn: 'Broken toe',
    nameId: 'jari kaki patah',
    minDays: 60,
    maxDays: 100,
    injuryTypeId: 'inj_fracture',
    injuryTypeName: 'Patah tulang / operasi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_metatarsal_fracture',
    nameEn: 'Metatarsal fracture',
    nameId: 'patah tulang telapak kaki',
    minDays: 60,
    maxDays: 100,
    injuryTypeId: 'inj_fracture',
    injuryTypeName: 'Patah tulang / operasi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_meniscus_tear',
    nameEn: 'Meniscus tear',
    nameId: 'robek meniskus',
    minDays: 45,
    maxDays: 120,
    injuryTypeId: 'inj_ligament',
    injuryTypeName: 'Ligamen / sendi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_fractured_ankle_leg',
    nameEn: 'Fractured ankle / broken leg',
    nameId: 'patah pergelangan / tulang kaki',
    minDays: 90,
    maxDays: 180,
    injuryTypeId: 'inj_fracture',
    injuryTypeName: 'Patah tulang / operasi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_acl_tear',
    nameEn: 'ACL tear',
    nameId: 'robek ACL',
    minDays: 270,
    maxDays: 340,
    injuryTypeId: 'inj_ligament',
    injuryTypeName: 'Ligamen / sendi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
  {
    id: 'uinj_achilles_rupture',
    nameEn: 'Achilles tendon rupture',
    nameId: 'putus tendon Achilles',
    minDays: 240,
    maxDays: 330,
    injuryTypeId: 'inj_fracture',
    injuryTypeName: 'Patah tulang / operasi',
    causes: ['TRAINING', 'MATCH'],
    isEstimated: true,
    source: 'INITIAL',
    baseWeight: 1,
    observedCount: 0,
    observedDurations: [],
    mergedAliases: [],
  },
];

export const DEFAULT_UNEXPECTED_EVENTS_SETTINGS: UnexpectedEventsSettings = {
  enabled: true,
  baseChancePercent: 25,
  intensity: 'MEDIUM',
  maxSeverity: 'HEAVY',
  maxPendingTasks: 3,
  minTaskDeadlineDays: 14,
  offPitchMaxInjuryDays: 28,
  autoLearnInjuriesFromMedical: true,
  injuryCatalogMode: 'MIXED',
  minObservationsBeforeUse: 1,
  useAiForEvents: true,
  aiCreativity: 'HIGH',
  usePlayerNames: true,
  followUpChancePercent: 25,
  enabledCategories: { ...DEFAULT_UNEXPECTED_ENABLED_CATEGORIES },
  randomBanks: {
    locations: [...DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.locations],
    incidents: [...DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.incidents],
    impactTypes: [...DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.impactTypes],
    tones: [...DEFAULT_UNEXPECTED_RANDOM_ELEMENT_BANKS.tones],
  },
  injuryCatalog: JSON.parse(JSON.stringify(DEFAULT_UNEXPECTED_INJURY_CATALOG)),
  actionCatalog: DEFAULT_UNEXPECTED_ACTION_CATALOG,
  templates: DEFAULT_UNEXPECTED_EVENT_TEMPLATES,
};



