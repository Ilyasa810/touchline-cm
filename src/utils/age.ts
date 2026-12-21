import { Player, Season } from '../types';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_KEYS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

/**
 * Mengembalikan tanggal hari ini dalam format YYYY-MM-DD (waktu lokal).
 */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Memvalidasi apakah string berformat YYYY-MM-DD dan merupakan tanggal kalender yang sah.
 */
export function isValidIsoDate(dateStr: string): boolean {
  const cleaned = (dateStr || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) return false;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);

  if (year < 1900 || year > 2200) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Mengurai input tanggal lahir berformat YYYY-MM-DD atau DD/MM/YYYY.
 * Memvalidasi kebenaran kalender serta memastikan tidak di masa depan.
 */
export function parseBirthDateInput(
  raw: string,
  t?: (key: string, params?: Record<string, string | number>) => string
): {
  isoDate: string | null;
  error: string | null;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { isoDate: null, error: null };
  }

  let normalized = '';

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);

  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    normalized = `${y}-${m}-${d}`;
  } else if (slashMatch) {
    const d = slashMatch[1].padStart(2, '0');
    const m = slashMatch[2].padStart(2, '0');
    const y = slashMatch[3];
    normalized = `${y}-${m}-${d}`;
  } else {
    return {
      isoDate: null,
      error: t
        ? t('age.errors.invalidFormat', { value: trimmed })
        : `Format tanggal lahir "${trimmed}" tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).`,
    };
  }

  if (!isValidIsoDate(normalized)) {
    return {
      isoDate: null,
      error: t
        ? t('age.errors.invalidCalendar', { value: trimmed })
        : `Tanggal lahir "${trimmed}" tidak valid di kalender.`,
    };
  }

  const today = getTodayIsoDate();
  if (normalized > today) {
    return {
      isoDate: null,
      error: t
        ? t('age.errors.future', { value: trimmed })
        : `Tanggal lahir "${trimmed}" tidak boleh di masa depan.`,
    };
  }

  return { isoDate: normalized, error: null };
}

/**
 * Mengambil tahun awal musim dari label seperti "26/27" (-> 2026) atau "2026/2027" (-> 2026).
 */
export function parseSeasonStartYear(seasonYear: string): number | null {
  const cleaned = (seasonYear || '').trim();
  if (!cleaned) return null;
  const match = cleaned.match(/(\d{2,4})/);
  if (!match) return null;
  let num = parseInt(match[1], 10);
  if (isNaN(num)) return null;
  if (num < 100) num += 2000;
  return num;
}

/**
 * Menghasilkan tanggal acuan usia bawaan: 1 Juli pada tahun awal musim.
 * Contoh: musim "26/27" -> "2026-07-01".
 */
export function getDefaultAgeReferenceDate(seasonYear: string): string {
  const startYear = parseSeasonStartYear(seasonYear);
  const year = startYear ?? new Date().getFullYear();
  return `${year}-07-01`;
}

/**
 * Mengambil tanggal acuan usia efektif untuk suatu musim (pakai tersimpan jika valid, else 1 Juli tahun awal musim).
 */
export function getEffectiveAgeReferenceDate(
  season: Pick<Season, 'seasonYear' | 'ageReferenceDate'> | null | undefined
): string {
  if (season?.ageReferenceDate && isValidIsoDate(season.ageReferenceDate)) {
    return season.ageReferenceDate.trim();
  }
  return getDefaultAgeReferenceDate(season?.seasonYear || '');
}

/**
 * Memajukan tanggal YYYY-MM-DD tepat 1 tahun (menangani 29 Februari -> 28 Februari jika bukan tahun kabisat).
 */
export function advanceDateByOneYear(dateStr: string): string {
  if (!isValidIsoDate(dateStr)) {
    const year = new Date().getFullYear() + 1;
    return `${year}-07-01`;
  }
  const [yStr, mStr, dStr] = dateStr.trim().split('-');
  const nextYear = parseInt(yStr, 10) + 1;
  const month = parseInt(mStr, 10);
  let day = parseInt(dStr, 10);

  if (month === 2 && day === 29) {
    const isLeap = (nextYear % 4 === 0 && nextYear % 100 !== 0) || nextYear % 400 === 0;
    if (!isLeap) day = 28;
  }

  return `${nextYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Menghitung usia penuh (tahun) dari tanggal lahir terhadap tanggal acuan.
 */
export function calculateAgeOnDate(
  birthDateIso: string,
  referenceDateIso: string
): number | null {
  if (!isValidIsoDate(birthDateIso) || !isValidIsoDate(referenceDateIso)) {
    return null;
  }
  const [by, bm, bd] = birthDateIso.trim().split('-').map(Number);
  const [ry, rm, rd] = referenceDateIso.trim().split('-').map(Number);

  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) {
    age -= 1;
  }
  return age;
}

/**
 * Memformat YYYY-MM-DD menjadi tampilan lengkap, misal "15 Juli 2008".
 * Jika translator (`t`) diberikan, nama bulan mengikuti bahasa aktif.
 */
export function formatBirthDateDisplay(
  dateIso: string,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  if (!isValidIsoDate(dateIso)) return dateIso || '-';
  const [yStr, mStr, dStr] = dateIso.trim().split('-');
  const monthIdx = parseInt(mStr, 10) - 1;
  const day = parseInt(dStr, 10);
  const monthName = t
    ? t(`datePicker.months.${MONTH_KEYS[monthIdx] ?? 'january'}`)
    : INDONESIAN_MONTHS[monthIdx] || mStr;
  return `${day} ${monthName} ${yStr}`;
}

export interface ResolvedPlayerAge {
  age: number | null;
  source: 'BIRTH_DATE' | 'MANUAL_AGE' | 'NONE';
  birthDate: string | null;
}

/**
 * Menyelesaikan usia pemain:
 * 1. Jika memiliki tanggal lahir valid -> hitung otomatis terhadap tanggal acuan musim (usia manual diabaikan).
 * 2. Jika belum memiliki tanggal lahir tapi punya usia manual -> pakai usia manual (data lama).
 * 3. Jika keduanya kosong -> null ('NONE').
 */
export function resolvePlayerAge(
  player: Pick<Player, 'birthDate' | 'age'>,
  referenceDateIso: string
): ResolvedPlayerAge {
  const bDate = (player.birthDate || '').trim();
  if (bDate && isValidIsoDate(bDate)) {
    return {
      age: calculateAgeOnDate(bDate, referenceDateIso),
      source: 'BIRTH_DATE',
      birthDate: bDate,
    };
  }

  if (player.age !== null && player.age !== undefined && !isNaN(Number(player.age))) {
    return {
      age: Number(player.age),
      source: 'MANUAL_AGE',
      birthDate: null,
    };
  }

  return {
    age: null,
    source: 'NONE',
    birthDate: null,
  };
}

/**
 * Menghitung tanggal kalender (YYYY-MM-DD) saat pemain genap mencapai usia tertentu.
 * Menangani tanggal lahir 29 Februari pada tahun non-kabisat menjadi 1 Maret.
 */
export function getDateWhenTurningAge(
  birthDateIso: string,
  targetAge: number
): string | null {
  if (!isValidIsoDate(birthDateIso)) return null;
  const [by, bm, bd] = birthDateIso.trim().split('-').map(Number);
  const targetYear = by + targetAge;

  if (bm === 2 && bd === 29) {
    const isLeap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
    if (!isLeap) {
      return `${targetYear}-03-01`;
    }
  }

  return `${targetYear}-${String(bm).padStart(2, '0')}-${String(bd).padStart(2, '0')}`;
}

export interface ClubTenureInfo {
  seasonNumber: number | null;
  joinedClean: string;
}

/**
 * Menghitung musim ke-N pemain di klub berdasarkan "Musim bergabung" terhadap musim aktif.
 * Contoh: bergabung "25/26" & musim aktif "26/27" -> seasonNumber = 2 ("Musim ke-2").
 * Bergabung di musim yang sama -> seasonNumber = 1 ("Musim ke-1").
 */
export function getClubTenureInfo(
  joinedSeason: string | undefined | null,
  currentSeason: Pick<Season, 'seasonYear' | 'order'> | null | undefined,
  allSeasons?: Season[]
): ClubTenureInfo {
  const joinedClean = (joinedSeason || '').trim();
  if (!joinedClean || !currentSeason) {
    return { seasonNumber: null, joinedClean };
  }

  const jYear = parseSeasonStartYear(joinedClean);
  const cYear = parseSeasonStartYear(currentSeason.seasonYear);

  if (jYear !== null && cYear !== null) {
    const diff = cYear - jYear + 1;
    return {
      seasonNumber: diff >= 1 ? diff : null,
      joinedClean,
    };
  }

  if (allSeasons && allSeasons.length > 0) {
    const joinedObj = allSeasons.find(
      (s) => s.seasonYear.trim().toLowerCase() === joinedClean.toLowerCase()
    );
    if (joinedObj) {
      const diff = currentSeason.order - joinedObj.order + 1;
      return {
        seasonNumber: diff >= 1 ? diff : null,
        joinedClean,
      };
    }
  }

  if (joinedClean.toLowerCase() === currentSeason.seasonYear.trim().toLowerCase()) {
    return { seasonNumber: 1, joinedClean };
  }

  return { seasonNumber: null, joinedClean };
}

