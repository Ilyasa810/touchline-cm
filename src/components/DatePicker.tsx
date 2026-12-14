import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X, AlertCircle } from 'lucide-react';
import { getTodayIsoDate, isValidIsoDate } from '../utils/age';
import { useT } from '../context/LanguageContext';

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>
) => string;

const MONTH_KEYS = [
  'datePicker.months.january',
  'datePicker.months.february',
  'datePicker.months.march',
  'datePicker.months.april',
  'datePicker.months.may',
  'datePicker.months.june',
  'datePicker.months.july',
  'datePicker.months.august',
  'datePicker.months.september',
  'datePicker.months.october',
  'datePicker.months.november',
  'datePicker.months.december',
];

const WEEKDAY_KEYS = [
  'datePicker.weekdays.mon',
  'datePicker.weekdays.tue',
  'datePicker.weekdays.wed',
  'datePicker.weekdays.thu',
  'datePicker.weekdays.fri',
  'datePicker.weekdays.sat',
  'datePicker.weekdays.sun',
];

const MIN_YEAR = 1970;
const MAX_YEAR = 2060;

export function formatIsoToDisplay(iso: string): string {
  const cleaned = (iso || '').trim();
  if (!isValidIsoDate(cleaned)) return '';
  const [y, m, d] = cleaned.split('-');
  return `${d}/${m}/${y}`;
}

function addDaysIso(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function parseUserDateText(
  raw: string,
  minDate: string | undefined,
  maxDate: string | undefined,
  t: TranslateFn
): { iso: string; error: string | null } {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { iso: '', error: null };
  }

  let normalized = '';
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);

  if (slashMatch) {
    const d = slashMatch[1].padStart(2, '0');
    const m = slashMatch[2].padStart(2, '0');
    const y = slashMatch[3];
    normalized = `${y}-${m}-${d}`;
  } else if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    normalized = `${y}-${m}-${d}`;
  } else {
    return {
      iso: '',
      error: t('datePicker.errorFormat'),
    };
  }

  if (!isValidIsoDate(normalized)) {
    return {
      iso: '',
      error: t('datePicker.invalidDate', { value: trimmed }),
    };
  }

  const todayIso = getTodayIsoDate();
  if (maxDate && normalized > maxDate) {
    return {
      iso: '',
      error:
        maxDate === todayIso
          ? t('datePicker.futureDateNotAllowed')
          : t('datePicker.maxDateExceeded', {
              maxDate: formatIsoToDisplay(maxDate),
            }),
    };
  }

  if (minDate && normalized < minDate) {
    return {
      iso: '',
      error: t('datePicker.minDateRequired', {
        minDate: formatIsoToDisplay(minDate),
      }),
    };
  }

  return { iso: normalized, error: null };
}

interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const firstDayUtc = new Date(Date.UTC(year, month, 1));
  const jsDay = firstDayUtc.getUTCDay(); // 0=Sun..6=Sat
  const mondayOffset = (jsDay + 6) % 7; // 0=Mon..6=Sun

  const startUtc = new Date(Date.UTC(year, month, 1 - mondayOffset));
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 42; i++) {
    const dt = new Date(startUtc.getTime() + i * 86400000);
    const cy = dt.getUTCFullYear();
    const cm = dt.getUTCMonth();
    const cd = dt.getUTCDate();
    const iso = `${cy}-${String(cm + 1).padStart(2, '0')}-${String(cd).padStart(2, '0')}`;
    cells.push({
      iso,
      day: cd,
      inCurrentMonth: cy === year && cm === month,
    });
  }
  return cells;
}

export interface DatePickerProps {
  value: string;
  onChange: (isoDate: string) => void;
  id?: string;
  placeholder?: string;
  clearable?: boolean;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  accent?: 'emerald' | 'cyan';
  size?: 'sm' | 'md';
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  label?: string;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  id,
  placeholder = 'DD/MM/YYYY',
  clearable = true,
  minDate,
  maxDate,
  disabled = false,
  accent = 'emerald',
  size = 'md',
  className = '',
  inputClassName = '',
  ariaLabel,
  label,
}) => {
  const t = useT();
  const todayIso = getTodayIsoDate();

  const [isOpen, setIsOpen] = useState(false);
  const [textDraft, setTextDraft] = useState(() => formatIsoToDisplay(value));
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );

  const initialRefIso = useMemo(() => {
    if (isValidIsoDate(value)) return value.trim();
    if (maxDate && todayIso > maxDate) return maxDate;
    if (minDate && todayIso < minDate) return minDate;
    return todayIso;
  }, [value, minDate, maxDate, todayIso]);

  const [viewYear, setViewYear] = useState<number>(() =>
    parseInt(initialRefIso.slice(0, 4), 10)
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => parseInt(initialRefIso.slice(5, 7), 10) - 1
  );
  const [focusedIso, setFocusedIso] = useState<string>(initialRefIso);
  const [shouldFocusDayCell, setShouldFocusDayCell] = useState(false);

  const [popoverCoords, setPopoverCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
  }>({ top: 0, left: 0 });

  const triggerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  // Sinkronkan draft teks saat prop value berubah dari luar
  useEffect(() => {
    setTextDraft(formatIsoToDisplay(value));
    setInlineError(null);
    if (isValidIsoDate(value)) {
      const [yStr, mStr] = value.trim().split('-');
      setViewYear(parseInt(yStr, 10));
      setViewMonth(parseInt(mStr, 10) - 1);
      setFocusedIso(value.trim());
    }
  }, [value]);

  // Deteksi layar sempit (< 640px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = () => setIsMobile(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const updatePopoverPosition = useCallback(() => {
    if (!triggerRef.current || isMobile) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popupWidth = 316;
    const estimatedHeight = 368;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - popupWidth - 8)
    );

    if (placeAbove) {
      setPopoverCoords({
        bottom: window.innerHeight - rect.top + 6,
        left,
      });
    } else {
      setPopoverCoords({
        top: rect.bottom + 6,
        left,
      });
    }
  }, [isMobile]);

  const openCalendar = useCallback(() => {
    if (disabled) return;
    const targetIso = isValidIsoDate(value)
      ? value.trim()
      : maxDate && todayIso > maxDate
      ? maxDate
      : minDate && todayIso < minDate
      ? minDate
      : todayIso;
    const [yStr, mStr] = targetIso.split('-');
    setViewYear(parseInt(yStr, 10));
    setViewMonth(parseInt(mStr, 10) - 1);
    setFocusedIso(targetIso);
    setShouldFocusDayCell(false);
    setIsOpen(true);
  }, [disabled, value, minDate, maxDate, todayIso]);

  useEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();

    const handleScrollOrResize = () => updatePopoverPosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePopoverPosition]);

  // Tutup saat klik di luar
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popupRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen]);

  // Fokus otomatis ke sel tanggal saat navigasi keyboard di grid kalender
  useEffect(() => {
    if (!isOpen || !shouldFocusDayCell || !popupRef.current) return;
    const btn = popupRef.current.querySelector<HTMLButtonElement>(
      `[data-cal-day="${focusedIso}"]`
    );
    if (btn) {
      btn.focus();
    }
  }, [isOpen, shouldFocusDayCell, focusedIso, viewYear, viewMonth]);

  const isDateDisabled = useCallback(
    (iso: string) => {
      if (minDate && iso < minDate) return true;
      if (maxDate && iso > maxDate) return true;
      return false;
    },
    [minDate, maxDate]
  );

  const handleSelectIso = useCallback(
    (iso: string) => {
      if (isDateDisabled(iso)) return;
      setInlineError(null);
      setTextDraft(formatIsoToDisplay(iso));
      onChange(iso);
      setIsOpen(false);
      inputRef.current?.focus();
    },
    [isDateDisabled, onChange]
  );

  const handleClear = useCallback(() => {
    if (!clearable) return;
    setInlineError(null);
    setTextDraft('');
    onChange('');
    setIsOpen(false);
    inputRef.current?.focus();
  }, [clearable, onChange]);

  const handleSelectToday = useCallback(() => {
    if (isDateDisabled(todayIso)) return;
    handleSelectIso(todayIso);
  }, [todayIso, isDateDisabled, handleSelectIso]);

  const handlePrevMonth = () => {
    setShouldFocusDayCell(false);
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setShouldFocusDayCell(false);
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setTextDraft(raw);

    const trimmed = raw.trim();
    if (!trimmed) {
      if (clearable) {
        setInlineError(null);
        onChange('');
      } else {
        setInlineError(t('datePicker.required'));
      }
      return;
    }

    // Jika sudah panjang DD/MM/YYYY (atau D/M/YYYY lengkap dengan 4 digit tahun) atau YYYY-MM-DD, coba validasi langsung
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed) || /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const parsed = parseUserDateText(trimmed, minDate, maxDate, t);
      if (parsed.error) {
        setInlineError(parsed.error);
      } else if (parsed.iso) {
        setInlineError(null);
        const [yStr, mStr] = parsed.iso.split('-');
        setViewYear(parseInt(yStr, 10));
        setViewMonth(parseInt(mStr, 10) - 1);
        setFocusedIso(parsed.iso);
        onChange(parsed.iso);
      }
    } else {
      setInlineError(null);
    }
  };

  const handleInputBlur = () => {
    const trimmed = textDraft.trim();
    if (!trimmed) {
      if (clearable) {
        setInlineError(null);
        if (value) onChange('');
      } else {
        setInlineError(t('datePicker.required'));
      }
      return;
    }

    const parsed = parseUserDateText(trimmed, minDate, maxDate, t);
    if (parsed.error) {
      setInlineError(parsed.error);
    } else if (parsed.iso) {
      setInlineError(null);
      setTextDraft(formatIsoToDisplay(parsed.iso));
      if (parsed.iso !== value) {
        onChange(parsed.iso);
      }
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      setIsOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openCalendar();
      }
      setShouldFocusDayCell(true);
      return;
    }
    if (e.key === 'Enter' && textDraft.trim()) {
      const parsed = parseUserDateText(textDraft.trim(), minDate, maxDate, t);
      if (parsed.error) {
        e.preventDefault();
        setInlineError(parsed.error);
      } else if (parsed.iso) {
        setInlineError(null);
        setTextDraft(formatIsoToDisplay(parsed.iso));
        onChange(parsed.iso);
      }
    }
  };

  const handlePopupKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      inputRef.current?.focus();
      return;
    }

    const activeTag = (document.activeElement?.tagName || '').toUpperCase();
    const isDayFocused = Boolean(
      document.activeElement?.getAttribute('data-cal-day')
    );

    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) &&
      activeTag !== 'SELECT'
    ) {
      e.preventDefault();
      const delta =
        e.key === 'ArrowLeft'
          ? -1
          : e.key === 'ArrowRight'
          ? 1
          : e.key === 'ArrowUp'
          ? -7
          : 7;

      const base = isValidIsoDate(focusedIso) ? focusedIso : `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
      const nextIso = isDayFocused ? addDaysIso(base, delta) : base;
      const [ny, nm] = nextIso.split('-').map(Number);
      setViewYear(ny);
      setViewMonth(nm - 1);
      setFocusedIso(nextIso);
      setShouldFocusDayCell(true);
      return;
    }

    if (e.key === 'Enter' && isDayFocused) {
      e.preventDefault();
      if (!isDateDisabled(focusedIso)) {
        handleSelectIso(focusedIso);
      }
    }
  };

  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = MIN_YEAR; y <= MAX_YEAR; y++) {
      years.push(y);
    }
    const extras = [viewYear];
    if (isValidIsoDate(value)) {
      extras.push(parseInt(value.slice(0, 4), 10));
    }
    extras.forEach((y) => {
      if (!isNaN(y) && !years.includes(y)) years.push(y);
    });
    return years.sort((a, b) => a - b);
  }, [viewYear, value]);

  const calendarCells = useMemo(
    () => buildCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const isCyan = accent === 'cyan';
  const focusBorderCls = isCyan
    ? 'focus-within:border-cyan-500'
    : 'focus-within:border-[var(--club-primary)]';
  const iconCls = isCyan ? 'text-cyan-500 dark:text-cyan-400' : 'text-[var(--club-accent-text)]';
  const selectedDayCls = isCyan
    ? 'bg-cyan-500 text-slate-950 font-bold hover:bg-cyan-400 shadow-sm'
    : 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] font-bold hover:bg-[var(--club-primary-hover)] shadow-sm';
  const todayRingCls = isCyan
    ? 'ring-1 ring-cyan-500/60 text-cyan-600 dark:text-cyan-300 font-semibold'
    : 'ring-1 ring-[var(--club-primary)] text-[var(--club-accent-text)] font-semibold';
  const focusRingCls = isCyan
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--club-primary)]';
  const selectFocusCls = isCyan
    ? 'focus:border-cyan-500'
    : 'focus:border-[var(--club-primary)]';

  const sizeCls =
    size === 'sm'
      ? 'min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-sm sm:text-xs rounded-xl'
      : 'min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm rounded-xl';

  const calendarContent = (
    <div
      ref={popupRef}
      role="dialog"
      aria-modal={isMobile ? 'true' : undefined}
      aria-label={t('datePicker.calendarAriaLabel')}
      onKeyDown={handlePopupKeyDown}
      className={
        isMobile
          ? 'w-full max-w-md bg-[var(--app-surface)] border-t border-[var(--app-border)] rounded-t-2xl p-4 pb-safe shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
          : 'w-[316px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-3.5 shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
      }
      style={
        !isMobile
          ? {
              position: 'fixed',
              zIndex: 100,
              left: `${popoverCoords.left}px`,
              ...(popoverCoords.top !== undefined
                ? { top: `${popoverCoords.top}px` }
                : { bottom: `${popoverCoords.bottom ?? 16}px` }),
            }
          : undefined
      }
    >
      {/* Mobile Header */}
      {isMobile && (
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--app-border)]">
          <div className="flex items-center gap-2">
            <Calendar className={`w-4 h-4 ${iconCls}`} />
            <span className="text-sm font-bold text-[var(--app-text)]">
              {label || t('datePicker.selectDate')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={t('datePicker.closeCalendar')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Header Navigasi: Panah + Dropdown Bulan & Tahun */}
      <div className="flex items-center justify-between gap-1.5 mb-3">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label={t('datePicker.previousMonth')}
          className={`shrink-0 flex items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer transition-colors ${
            isMobile ? 'min-h-[44px] min-w-[44px]' : 'w-8 h-8'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <select
            aria-label={t('datePicker.selectMonth')}
            value={viewMonth}
            onChange={(e) => {
              setShouldFocusDayCell(false);
              setViewMonth(Number(e.target.value));
            }}
            className={`flex-1 min-w-0 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2 text-xs font-semibold text-[var(--app-text)] focus:outline-none ${selectFocusCls} ${
              isMobile ? 'min-h-[44px]' : 'h-8'
            }`}
          >
            {MONTH_KEYS.map((mKey, idx) => (
              <option key={mKey} value={idx}>
                {t(mKey)}
              </option>
            ))}
          </select>

          <select
            aria-label={t('datePicker.selectYear')}
            value={viewYear}
            onChange={(e) => {
              setShouldFocusDayCell(false);
              setViewYear(Number(e.target.value));
            }}
            className={`w-[78px] shrink-0 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2 text-xs font-semibold text-[var(--app-text)] tabular-nums focus:outline-none ${selectFocusCls} ${
              isMobile ? 'min-h-[44px]' : 'h-8'
            }`}
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label={t('datePicker.nextMonth')}
          className={`shrink-0 flex items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer transition-colors ${
            isMobile ? 'min-h-[44px] min-w-[44px]' : 'w-8 h-8'
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Nama Hari (Senin - Minggu) */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAY_KEYS.map((dayKey) => (
          <div
            key={dayKey}
            className="text-center text-xs font-semibold text-[var(--app-text-muted)] py-1 select-none"
          >
            {t(dayKey)}
          </div>
        ))}
      </div>

      {/* Date Grid */}
      <div className="grid grid-cols-7 gap-1" role="grid">
        {calendarCells.map((cell) => {
          const isSelected = Boolean(value && cell.iso === value.trim());
          const isToday = cell.iso === todayIso;
          const cellDisabled = isDateDisabled(cell.iso);
          const isFocusedTarget = cell.iso === focusedIso;

          let stateCls = '';
          if (cellDisabled) {
            stateCls = 'text-[var(--app-text-muted)] opacity-35 cursor-not-allowed';
          } else if (isSelected) {
            stateCls = `${selectedDayCls} cursor-pointer`;
          } else if (isToday) {
            stateCls = `${todayRingCls} hover:bg-[var(--app-surface-2)] cursor-pointer`;
          } else if (cell.inCurrentMonth) {
            stateCls = 'text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer';
          } else {
            stateCls = 'text-[var(--app-text-muted)] opacity-60 hover:bg-[var(--app-surface-2)] cursor-pointer';
          }

          return (
            <button
              key={cell.iso}
              type="button"
              data-cal-day={cell.iso}
              tabIndex={isFocusedTarget ? 0 : -1}
              disabled={cellDisabled}
              aria-label={cell.iso}
              aria-selected={isSelected}
              onClick={() => handleSelectIso(cell.iso)}
              className={`rounded-lg text-xs tabular-nums flex items-center justify-center transition-colors ${focusRingCls} ${
                isMobile ? 'min-h-[44px] min-w-[44px]' : 'h-8 w-full'
              } ${stateCls}`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      {/* Footer: Today & Delete */}
      <div className="mt-3 pt-2.5 border-t border-[var(--app-border)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleSelectToday}
          disabled={isDateDisabled(todayIso)}
          className={`flex-1 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            isMobile ? 'min-h-[44px] px-3' : 'py-2 px-3'
          }`}
        >
          {t('datePicker.today')}
        </button>

        {clearable && (
          <button
            type="button"
            onClick={handleClear}
            disabled={!value && !textDraft}
            className={`rounded-xl bg-[var(--app-surface)] hover:bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text-secondary)] hover:text-[var(--app-text)] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              isMobile ? 'min-h-[44px] px-4' : 'py-2 px-3'
            }`}
          >
            {t('common.delete')}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className={`relative ${className}`}>
      <div
        ref={triggerRef}
        onClick={() => {
          if (disabled) return;
          inputRef.current?.focus();
          if (!isOpen) openCalendar();
        }}
        className={`flex items-center gap-2 w-full bg-[var(--app-surface-2)] border text-[var(--app-text)] transition-colors ${
          inlineError
            ? 'border-rose-500/80'
            : `border-[var(--app-border)] ${focusBorderCls}`
        } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${sizeCls} ${inputClassName}`}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          value={textDraft}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          onKeyDown={handleInputKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel || label || t('datePicker.defaultAriaLabel')}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          autoComplete="off"
          className="w-full min-w-0 bg-transparent text-inherit placeholder:text-[var(--app-text-muted)] focus:outline-none tabular-nums cursor-pointer"
        />

        <button
          type="button"
          disabled={disabled}
          tabIndex={-1}
          aria-label={t('datePicker.openCalendar')}
          onClick={(e) => {
            e.stopPropagation();
            if (disabled) return;
            if (isOpen) {
              setIsOpen(false);
            } else {
              inputRef.current?.focus();
              openCalendar();
            }
          }}
          className={`shrink-0 p-1 rounded text-[var(--app-text-muted)] hover:text-[var(--app-text)] transition-colors ${
            disabled ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <Calendar className={`w-4 h-4 ${isOpen ? iconCls : ''}`} />
        </button>
      </div>

      {inlineError && (
        <div className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{inlineError}</span>
        </div>
      )}

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          isMobile ? (
            <div
              className="app-backdrop-in fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-end justify-center"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setIsOpen(false);
              }}
            >
              {calendarContent}
            </div>
          ) : (
            calendarContent
          ),
          document.body
        )}
    </div>
  );
};
