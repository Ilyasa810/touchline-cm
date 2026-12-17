import {
  MedicalCenterSettings,
  MedicalDurationUnit,
  MedicalInjuryTypeConfig,
  MedicalKeywordEntry,
  MedicalLevelConfig,
  MedicalUnlockRecord,
} from '../types';
import { isValidIsoDate } from './age';

export interface KeywordMatchResult {
  category: MedicalInjuryTypeConfig;
  matchedKeyword: string;
}

/**
 * Mencocokkan nama cedera dengan kamus kata kunci (tidak membedakan huruf besar/kecil).
 * Jika beberapa kata kunci cocok dengan golongan yang berbeda, pilih golongan dengan efektivitas terendah.
 */
export function matchInjuryByKeyword(
  injuryName: string,
  dictionary: MedicalKeywordEntry[],
  categories: MedicalInjuryTypeConfig[]
): KeywordMatchResult | null {
  const cleanName = (injuryName || '').trim().toLowerCase();
  if (!cleanName || !dictionary || dictionary.length === 0 || !categories || categories.length === 0) {
    return null;
  }

  const categoryMap = new Map<string, MedicalInjuryTypeConfig>();
  for (const cat of categories) {
    categoryMap.set(cat.id, cat);
  }

  const matches: KeywordMatchResult[] = [];
  for (const entry of dictionary) {
    const kw = (entry.keyword || '').trim();
    if (!kw) continue;
    if (cleanName.includes(kw.toLowerCase())) {
      const cat = categoryMap.get(entry.categoryId);
      if (cat) {
        matches.push({ category: cat, matchedKeyword: kw });
      }
    }
  }

  if (matches.length === 0) return null;

  // Pilih kecocokan dengan efektivitas golongan terendah; jika seri, pilih kata kunci yang lebih panjang/spesifik
  matches.sort((a, b) => {
    const effDiff = a.category.effectivenessPercent - b.category.effectivenessPercent;
    if (effDiff !== 0) return effDiff;
    return b.matchedKeyword.length - a.matchedKeyword.length;
  });

  return matches[0];
}

export function formatMedicalEuro(amount: number): string {
  return `€${Math.round(amount).toLocaleString('id-ID')}`;
}

export function convertDurationToDays(
  value: number,
  unit: MedicalDurationUnit
): number {
  const clean = Math.max(0, Math.floor(Number(value) || 0));
  if (unit === 'WEEKS') return clean * 7;
  if (unit === 'MONTHS') return clean * 30;
  return clean;
}

export function formatDurationUnitLabel(
  unit: MedicalDurationUnit,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  if (unit === 'WEEKS') {
    return t ? t('medicalCenter.units.weeks') : 'minggu';
  }
  if (unit === 'MONTHS') {
    return t ? t('medicalCenter.units.months') : 'bulan';
  }
  return t ? t('medicalCenter.units.days') : 'hari';
}

export function formatOriginalDurationDisplay(
  value: number,
  unit: MedicalDurationUnit,
  days: number,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  const daysLabel = t
    ? t('medicalCenter.daysCount', { days })
    : `${days} hari`;
  if (unit === 'DAYS') {
    return daysLabel;
  }
  return `${value} ${formatDurationUnitLabel(unit, t)} (${daysLabel})`;
}

export function addDaysToIsoDate(isoDate: string, daysToAdd: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Math.floor(daysToAdd)));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function addMonthsClampedToIsoDate(isoDate: string, monthsToAdd: number): string {
  if (!isValidIsoDate(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const targetZeroMonth = y * 12 + (m - 1) + Math.trunc(monthsToAdd);
  const ny = Math.floor(targetZeroMonth / 12);
  const nm = (targetZeroMonth % 12) + 1;
  const maxDayInTarget = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(d, maxDayInTarget);
  return `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

const SHORT_MONTH_KEYS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const SHORT_MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatGameDateLabel(
  isoDate: string,
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  if (!isValidIsoDate(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.trim().split('-').map(Number);
  const monthKey = SHORT_MONTH_KEYS[m - 1];
  const monthLabel = monthKey && t
    ? t(`datePicker.shortMonths.${monthKey}`)
    : SHORT_MONTH_NAMES_ID[m - 1] || String(m).padStart(2, '0');
  return `${d} ${monthLabel} ${y}`;
}

export function formatShortIdDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate || '-';
  const [y, m, d] = isoDate.trim().split('-');
  return `${d}/${m}/${y}`;
}

export function getActiveMedicalLevel(
  levels: MedicalLevelConfig[],
  unlockHistory: MedicalUnlockRecord[]
): MedicalLevelConfig | null {
  if (!unlockHistory || unlockHistory.length === 0) return null;
  const unlockedIds = new Set(unlockHistory.map((r) => r.levelId));
  const unlockedLevels = levels
    .filter((lvl) => unlockedIds.has(lvl.id))
    .sort((a, b) => a.levelNumber - b.levelNumber);
  if (unlockedLevels.length === 0) return null;
  return unlockedLevels[unlockedLevels.length - 1];
}

export interface InjuryCalculationResult {
  originalDurationDays: number;
  effectivePercent: number;
  rawDaysSaved: number;
  daysSaved: number;
  newDurationDays: number;
  originalReturnDate: string;
  newReturnDate: string;
  belowMinThreshold: boolean;
  cappedByMaxSaved: boolean;
  needsAdaptationPeriod: boolean;
}

export function calculateInjuryReduction(params: {
  injuryDate: string;
  originalDurationValue: number;
  originalDurationUnit: MedicalDurationUnit;
  levelPercent: number;
  effectivenessPercent: number;
  settings: MedicalCenterSettings;
}): InjuryCalculationResult {
  const {
    injuryDate,
    originalDurationValue,
    originalDurationUnit,
    levelPercent,
    effectivenessPercent,
    settings,
  } = params;

  const originalDurationDays = convertDurationToDays(
    originalDurationValue,
    originalDurationUnit
  );

  const safeLevelPct = Math.max(0, Number(levelPercent) || 0);
  const safeEffPct = Math.max(0, Number(effectivenessPercent) || 0);
  const effectivePercent = Number(((safeLevelPct * safeEffPct) / 100).toFixed(4));

  const minThreshold = Math.max(1, Math.floor(Number(settings.minDurationDays) || 7));
  const belowMinThreshold = originalDurationDays < minThreshold;

  let rawDaysSaved = 0;
  let daysSaved = 0;
  let cappedByMaxSaved = false;

  if (!belowMinThreshold && originalDurationDays > 0 && effectivePercent > 0) {
    // Hindari error floating-point (misal 20.999999999999996 -> 21) sebelum floor
    const rawCalc = (originalDurationDays * safeLevelPct * safeEffPct) / 10000;
    rawDaysSaved = Math.floor(rawCalc + 1e-9);
    daysSaved = rawDaysSaved;

    if (
      settings.maxDaysSavedPerInjury !== null &&
      settings.maxDaysSavedPerInjury !== undefined &&
      settings.maxDaysSavedPerInjury >= 0
    ) {
      const cap = Math.floor(settings.maxDaysSavedPerInjury);
      if (daysSaved > cap) {
        daysSaved = cap;
        cappedByMaxSaved = true;
      }
    }

    if (daysSaved > originalDurationDays) {
      daysSaved = originalDurationDays;
    }
  }

  const newDurationDays = Math.max(0, originalDurationDays - daysSaved);
  const originalReturnDate = addDaysToIsoDate(injuryDate, originalDurationDays);
  const newReturnDate = addDaysToIsoDate(injuryDate, newDurationDays);

  const adaptationThreshold = Math.max(
    1,
    Math.floor(Number(settings.adaptationMinNewDurationDays) || 42)
  );
  const needsAdaptationPeriod = newDurationDays >= adaptationThreshold;

  return {
    originalDurationDays,
    effectivePercent,
    rawDaysSaved,
    daysSaved,
    newDurationDays,
    originalReturnDate,
    newReturnDate,
    belowMinThreshold,
    cappedByMaxSaved,
    needsAdaptationPeriod,
  };
}

