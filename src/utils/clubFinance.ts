import {
  ClubFinanceData,
  ClubFinanceEntry,
  DEFAULT_CLUB_FINANCE_CHANGE_TYPES,
  Season,
} from '../types';

export interface ParsedMoneyResult {
  value: number | null;
  error: string | null;
}

const idNumberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatNumberWithDots(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  return idNumberFormatter.format(rounded);
}

export function formatClubFinanceCurrency(
  amount: number,
  currency = '€',
  signed = false
): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const absText = formatNumberWithDots(Math.abs(safe));
  const cur = (currency || '€').trim() || '€';
  if (safe < 0) {
    return `-${cur}${absText}`;
  }
  if (signed && safe > 0) {
    return `+${cur}${absText}`;
  }
  return `${cur}${absText}`;
}

export function formatCompactCurrencyAxis(
  amount: number,
  currency = '€',
  t?: (key: string, params?: Record<string, string | number>) => string
): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe);
  const cur = (currency || '€').trim() || '€';
  const sign = safe < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    const num = (abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}${cur}${num}B`;
  }
  if (abs >= 1_000_000) {
    const num = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}${cur}${num}M`;
  }
  if (abs >= 1_000) {
    const num = (abs / 1_000).toFixed(0);
    const suffix =
      t?.('clubProfile.finance.axisThousands') ?? 'rb';
    return `${sign}${cur}${num}${suffix}`;
  }
  return `${sign}${cur}${abs}`;
}

export function parseIndonesianMoneyInput(
  raw: string,
  options?: { allowNegative?: boolean; allowZero?: boolean },
  t?: (key: string, params?: Record<string, string | number>) => string
): ParsedMoneyResult {
  const allowNegative = Boolean(options?.allowNegative);
  const allowZero = Boolean(options?.allowZero);
  const tr = (key: string) => t?.(key) ?? key;

  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      value: null,
      error: tr('clubProfile.finance.parse.empty'),
    };
  }

  let working = trimmed
    .toLowerCase()
    .replace(/[€$£¥]/g, '')
    .replace(/\b(eur|euro|rp|idr)\b/g, '')
    .trim();

  let sign = 1;
  if (working.startsWith('-')) {
    sign = -1;
    working = working.slice(1).trim();
  } else if (working.startsWith('+')) {
    working = working.slice(1).trim();
  }

  if (sign < 0 && !allowNegative) {
    return {
      value: null,
      error: tr('clubProfile.finance.parse.negativeNotAllowed'),
    };
  }

  let multiplier = 1;
  const suffixMatch = working.match(
    /^([0-9.,\s]+)\s*(miliar|milyar|mil|bn|b|juta|jt|m|ribu|rb|k)$/i
  );

  let numberPart = working;
  if (suffixMatch) {
    numberPart = suffixMatch[1].replace(/\s+/g, '');
    const suffix = suffixMatch[2].toLowerCase();
    if (
      suffix === 'miliar' ||
      suffix === 'milyar' ||
      suffix === 'mil' ||
      suffix === 'bn' ||
      suffix === 'b'
    ) {
      multiplier = 1_000_000_000;
    } else if (suffix === 'juta' || suffix === 'jt' || suffix === 'm') {
      multiplier = 1_000_000;
    } else if (suffix === 'ribu' || suffix === 'rb' || suffix === 'k') {
      multiplier = 1_000;
    }
  } else {
    numberPart = working.replace(/\s+/g, '');
  }

  if (!/^[0-9.,]+$/.test(numberPart) || !/\d/.test(numberPart)) {
    return {
      value: null,
      error: tr('clubProfile.finance.parse.invalidFormat'),
    };
  }

  let normalizedNumberStr = numberPart;
  const hasDot = numberPart.includes('.');
  const hasComma = numberPart.includes(',');

  if (suffixMatch) {
    // With unit suffix (e.g., "2,5 juta", "1.250,5 rb")
    if (hasDot && hasComma) {
      const lastDot = numberPart.lastIndexOf('.');
      const lastComma = numberPart.lastIndexOf(',');
      if (lastComma > lastDot) {
        normalizedNumberStr = numberPart.replace(/\./g, '').replace(',', '.');
      } else {
        normalizedNumberStr = numberPart.replace(/,/g, '');
      }
    } else if (hasComma) {
      if (/^\d{1,3}(,\d{3})+$/.test(numberPart)) {
        normalizedNumberStr = numberPart.replace(/,/g, '');
      } else {
        normalizedNumberStr = numberPart.replace(',', '.');
      }
    } else if (hasDot) {
      if (/^\d{1,3}(\.\d{3})+$/.test(numberPart)) {
        normalizedNumberStr = numberPart.replace(/\./g, '');
      } else {
        normalizedNumberStr = numberPart;
      }
    }
  } else {
    // Plain number without unit suffix
    if (hasDot && hasComma) {
      const lastDot = numberPart.lastIndexOf('.');
      const lastComma = numberPart.lastIndexOf(',');
      if (lastComma > lastDot) {
        normalizedNumberStr = numberPart.replace(/\./g, '').replace(',', '.');
      } else {
        normalizedNumberStr = numberPart.replace(/,/g, '');
      }
    } else if (hasDot) {
      if (/^\d{1,3}(\.\d{3})+$/.test(numberPart) || (numberPart.match(/\./g) || []).length > 1) {
        normalizedNumberStr = numberPart.replace(/\./g, '');
      } else {
        normalizedNumberStr = numberPart;
      }
    } else if (hasComma) {
      if (/^\d{1,3}(,\d{3})+$/.test(numberPart) || (numberPart.match(/,/g) || []).length > 1) {
        normalizedNumberStr = numberPart.replace(/,/g, '');
      } else {
        normalizedNumberStr = numberPart.replace(',', '.');
      }
    }
  }

  const parsed = Number(normalizedNumberStr);
  if (!Number.isFinite(parsed)) {
    return {
      value: null,
      error: tr('clubProfile.finance.parse.invalidAmount'),
    };
  }

  const finalValue = Math.round(sign * parsed * multiplier);
  if (!Number.isSafeInteger(finalValue) || Math.abs(finalValue) > 100_000_000_000) {
    return {
      value: null,
      error: tr('clubProfile.finance.parse.tooLarge'),
    };
  }

  if (!allowZero && finalValue === 0) {
    return {
      value: null,
      error: tr('clubProfile.finance.parse.mustBePositive'),
    };
  }

  return { value: finalValue, error: null };
}

function getSeasonOrderMap(seasons: Season[]): Map<string, number> {
  const map = new Map<string, number>();
  seasons.forEach((s, idx) => {
    map.set(s.id, typeof s.order === 'number' ? s.order : idx + 1);
  });
  return map;
}

export function sortFinanceEntriesChronologically(
  entries: ClubFinanceEntry[],
  seasons: Season[]
): ClubFinanceEntry[] {
  const orderMap = getSeasonOrderMap(seasons);
  return [...entries].sort((a, b) => {
    const orderA = orderMap.get(a.seasonId) ?? 999999;
    const orderB = orderMap.get(b.seasonId) ?? 999999;
    if (orderA !== orderB) return orderA - orderB;

    const initA = a.kind === 'INITIAL' ? 0 : 1;
    const initB = b.kind === 'INITIAL' ? 0 : 1;
    if (initA !== initB) return initA - initB;

    const dateCmp = (a.gameDate || '').localeCompare(b.gameDate || '');
    if (dateCmp !== 0) return dateCmp;

    const createdCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (createdCmp !== 0) return createdCmp;

    return (a.id || '').localeCompare(b.id || '');
  });
}

export function recalculateFinanceLedger(
  entries: ClubFinanceEntry[],
  seasons: Season[]
): ClubFinanceEntry[] {
  const sorted = sortFinanceEntriesChronologically(entries, seasons);
  let running = 0;
  let initialized = false;

  return sorted.map((entry) => {
    if (entry.kind === 'INITIAL') {
      if (!initialized || !entry.isCarryoverInitial) {
        const startAmt = Number.isFinite(entry.amount)
          ? Math.round(entry.amount)
          : Math.round(entry.delta || 0);
        running = startAmt;
        initialized = true;
        return {
          ...entry,
          changeType: entry.changeType || 'Saldo awal',
          amount: startAmt,
          delta: startAmt,
          balanceAfter: running,
        };
      }

      // Carryover initial balance for subsequent season reflects previous season's ending balance
      return {
        ...entry,
        changeType: entry.changeType || 'Saldo awal',
        amount: running,
        delta: 0,
        balanceAfter: running,
      };
    }

    if (entry.kind === 'ADD') {
      const mag = Math.abs(Math.round(entry.amount || entry.delta || 0));
      running += mag;
      initialized = true;
      return {
        ...entry,
        amount: mag,
        delta: mag,
        balanceAfter: running,
      };
    }

    if (entry.kind === 'SUBTRACT') {
      const mag = Math.abs(Math.round(entry.amount || entry.delta || 0));
      running -= mag;
      initialized = true;
      return {
        ...entry,
        amount: mag,
        delta: -mag,
        balanceAfter: running,
      };
    }

    // CORRECTION: signed delta
    const signedDelta = Number.isFinite(entry.delta)
      ? Math.round(entry.delta)
      : Math.round(entry.amount || 0);
    running += signedDelta;
    initialized = true;
    return {
      ...entry,
      amount: Math.abs(signedDelta),
      delta: signedDelta,
      balanceAfter: running,
    };
  });
}

export function getCurrentFinanceBalance(
  financeData: Pick<ClubFinanceData, 'entries'> | null | undefined,
  seasons: Season[]
): number {
  const entries = financeData?.entries || [];
  if (entries.length === 0) return 0;
  const recalculated = recalculateFinanceLedger(entries, seasons);
  return recalculated[recalculated.length - 1]?.balanceAfter ?? 0;
}

export function getBalanceBeforeChronologicalPosition(
  recalculatedEntries: ClubFinanceEntry[],
  seasons: Season[],
  candidate: {
    seasonId: string;
    gameDate: string;
    createdAt: string;
    id: string;
  }
): number {
  const orderMap = getSeasonOrderMap(seasons);
  const candOrder = orderMap.get(candidate.seasonId) ?? 999999;

  let balance = 0;
  for (const entry of recalculatedEntries) {
    const entryOrder = orderMap.get(entry.seasonId) ?? 999999;
    const isBefore =
      entryOrder < candOrder ||
      (entryOrder === candOrder &&
        (entry.kind === 'INITIAL' ||
          (entry.gameDate || '') < (candidate.gameDate || '') ||
          ((entry.gameDate || '') === (candidate.gameDate || '') &&
            ((entry.createdAt || '') < (candidate.createdAt || '') ||
              ((entry.createdAt || '') === (candidate.createdAt || '') &&
                (entry.id || '') < (candidate.id || ''))))));
    if (isBefore) {
      balance = entry.balanceAfter;
    }
  }
  return balance;
}

export interface SeasonFinanceSummary {
  initialBalance: number;
  totalIn: number;
  totalOut: number;
  endingBalance: number;
  entryCount: number;
}

export function computeSeasonFinanceSummary(
  recalculatedEntries: ClubFinanceEntry[],
  seasonFilterId: string,
  seasons: Season[]
): SeasonFinanceSummary {
  if (recalculatedEntries.length === 0) {
    return {
      initialBalance: 0,
      totalIn: 0,
      totalOut: 0,
      endingBalance: 0,
      entryCount: 0,
    };
  }

  if (seasonFilterId === 'ALL') {
    const firstInitial = recalculatedEntries.find((e) => e.kind === 'INITIAL');
    const initialBalance = firstInitial ? firstInitial.amount : 0;
    const nonInitial = recalculatedEntries.filter((e) => e.kind !== 'INITIAL');
    const totalIn = nonInitial
      .filter((e) => e.delta > 0)
      .reduce((sum, e) => sum + e.delta, 0);
    const totalOut = nonInitial
      .filter((e) => e.delta < 0)
      .reduce((sum, e) => sum + Math.abs(e.delta), 0);
    const endingBalance =
      recalculatedEntries[recalculatedEntries.length - 1]?.balanceAfter ?? initialBalance;

    return {
      initialBalance,
      totalIn,
      totalOut,
      endingBalance,
      entryCount: recalculatedEntries.length,
    };
  }

  const orderMap = getSeasonOrderMap(seasons);
  const targetOrder = orderMap.get(seasonFilterId) ?? 999999;
  const seasonEntries = recalculatedEntries.filter(
    (e) => e.seasonId === seasonFilterId
  );

  const initialEntry = seasonEntries.find((e) => e.kind === 'INITIAL');
  let initialBalance = 0;
  if (initialEntry) {
    initialBalance = initialEntry.amount;
  } else {
    // Fallback to latest balance from earlier seasons if season started without carryover entry
    const earlierEntries = recalculatedEntries.filter(
      (e) => (orderMap.get(e.seasonId) ?? 999999) < targetOrder
    );
    if (earlierEntries.length > 0) {
      initialBalance = earlierEntries[earlierEntries.length - 1].balanceAfter;
    }
  }

  const nonInitial = seasonEntries.filter((e) => e.kind !== 'INITIAL');
  const totalIn = nonInitial
    .filter((e) => e.delta > 0)
    .reduce((sum, e) => sum + e.delta, 0);
  const totalOut = nonInitial
    .filter((e) => e.delta < 0)
    .reduce((sum, e) => sum + Math.abs(e.delta), 0);

  const endingBalance =
    seasonEntries.length > 0
      ? seasonEntries[seasonEntries.length - 1].balanceAfter
      : initialBalance;

  return {
    initialBalance,
    totalIn,
    totalOut,
    endingBalance,
    entryCount: seasonEntries.length,
  };
}

export function normalizeChangeTypes(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_CLUB_FINANCE_CHANGE_TYPES];
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of raw) {
    const val = String(item ?? '').trim();
    if (!val || val.toLowerCase() === 'saldo awal') continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(val);
    }
  }
  return cleaned.length > 0 ? cleaned : [...DEFAULT_CLUB_FINANCE_CHANGE_TYPES];
}
