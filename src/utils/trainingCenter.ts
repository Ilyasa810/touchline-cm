import { TrainingCampAssignment, TrainingCampTrainingType } from '../types';
import { isValidIsoDate } from './age';

/**
 * Menghitung jumlah bulan yang berjalan berdasarkan tanggal 1 setiap bulan:
 * Satu bulan dihitung setiap kali tanggal 1 sebuah bulan terlewati atau tercapai
 * setelah tanggal mulai (startDate) sampai dengan tanggal game sekarang (gameDate).
 * Contoh: startDate = 2026-07-15, gameDate = 2026-08-01 -> 1 bulan.
 */
export function countFirstOfMonthsPassed(
  startDateIso: string,
  gameDateIso: string
): number {
  if (!isValidIsoDate(startDateIso) || !isValidIsoDate(gameDateIso)) {
    return 0;
  }
  if (gameDateIso <= startDateIso) {
    return 0;
  }

  const [sy, sm] = startDateIso.trim().split('-').map(Number);
  const [gy, gm] = gameDateIso.trim().split('-').map(Number);

  // Tanggal 1 pertama yang berada tepat setelah startDate adalah tanggal 1 bulan berikutnya.
  let firstY = sy;
  let firstM = sm + 1;
  if (firstM > 12) {
    firstM = 1;
    firstY += 1;
  }

  const startMonthIndex = firstY * 12 + (firstM - 1);
  const endMonthIndex = gy * 12 + (gm - 1);

  if (endMonthIndex < startMonthIndex) return 0;
  return endMonthIndex - startMonthIndex + 1;
}

export interface ComputedSlotProgress {
  trainingType: TrainingCampTrainingType;
  monthsElapsed: number;
  rawTotalDue: number;
  effectiveTotalDue: number;
  estimatedCurrentValue: number;
  reachedCap: boolean;
  pendingToApply: number;
  targetDurationMonths: number;
  isCompleted: boolean;
  needsAction: boolean;
  hasAppliedMismatchWarning: boolean;
}

export function computeSlotProgress(
  assignment: Pick<
    TrainingCampAssignment,
    | 'startDate'
    | 'monthsPerPoint'
    | 'initialValue'
    | 'appliedPoints'
    | 'trainingType'
    | 'durationMonths'
    | 'isApplied'
  >,
  currentGameDate: string,
  attributeCap: number | null
): ComputedSlotProgress {
  const trainingType: TrainingCampTrainingType =
    assignment.trainingType === 'POSITION' || assignment.trainingType === 'OTHER'
      ? assignment.trainingType
      : 'ATTRIBUTE';

  const monthsElapsed = countFirstOfMonthsPassed(
    assignment.startDate,
    currentGameDate
  );

  if (trainingType === 'POSITION' || trainingType === 'OTHER') {
    const targetDurationMonths = Math.max(
      1,
      Math.floor(Number(assignment.durationMonths) || 6)
    );
    const isCompleted = monthsElapsed >= targetDurationMonths;
    const isApplied = Boolean(assignment.isApplied);

    return {
      trainingType,
      monthsElapsed,
      rawTotalDue: 0,
      effectiveTotalDue: 0,
      estimatedCurrentValue: 0,
      reachedCap: false,
      pendingToApply: 0,
      targetDurationMonths,
      isCompleted,
      needsAction: isCompleted && !isApplied,
      hasAppliedMismatchWarning: isApplied && !isCompleted,
    };
  }

  const n = Math.max(1, Math.floor(Number(assignment.monthsPerPoint) || 1));
  const rawTotalDue = Math.floor(monthsElapsed / n);

  const initialVal = Number(assignment.initialValue) || 0;
  const applied = Math.max(0, Math.floor(Number(assignment.appliedPoints) || 0));

  let effectiveTotalDue = rawTotalDue;
  let reachedCap = false;

  if (attributeCap !== null && attributeCap !== undefined && !isNaN(Number(attributeCap))) {
    const cap = Number(attributeCap);
    const maxAllowedGain = Math.max(0, cap - initialVal);
    effectiveTotalDue = Math.min(rawTotalDue, maxAllowedGain);
    reachedCap = initialVal + effectiveTotalDue >= cap;
  }

  const estimatedCurrentValue = initialVal + effectiveTotalDue;
  const pendingToApply = Math.max(0, effectiveTotalDue - applied);
  const hasAppliedMismatchWarning = effectiveTotalDue < applied;

  return {
    trainingType,
    monthsElapsed,
    rawTotalDue,
    effectiveTotalDue,
    estimatedCurrentValue,
    reachedCap,
    pendingToApply,
    targetDurationMonths: 0,
    isCompleted: false,
    needsAction: pendingToApply > 0,
    hasAppliedMismatchWarning,
  };
}

export function formatTrainingCurrency(amount: number, currency: string = '€'): string {
  const cleanCurrency = (currency || '€').trim() || '€';
  const rounded = Math.round(Number(amount) || 0).toLocaleString('id-ID');
  return `${cleanCurrency}${rounded}`;
}
