import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  CareerSave,
  EventEngineEventType,
  EventInboxItem,
  Season,
} from '../types';
import { MainTabId } from '../types/navigation';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { EVENT_TYPE_META } from '../utils/eventEngine';
import {
  addDaysToIsoDate,
  addMonthsClampedToIsoDate,
  formatGameDateLabel,
} from '../utils/medicalCenter';
import { getTodayIsoDate, isValidIsoDate } from '../utils/age';
import { ClubThemePopover } from './ClubThemePopover';
import {
  Shield,
  Calendar,
  Plus,
  BookOpen,
  LogOut,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Building2,
  Target,
  ClipboardList,
  ClipboardCheck,
  Inbox,
  Bell,
  CheckCheck,
  Handshake,
  Zap,
  CheckCircle2,
  X,
  AlertTriangle,
  Loader2,
  Sun,
  Moon,
  Menu,
  Settings,
  MoreHorizontal,
  Palette,
} from 'lucide-react';
import {
  DEFAULT_CLUB_PRIMARY_COLOR,
  DEFAULT_CLUB_SECONDARY_COLOR,
  normalizeHexColor,
} from '../utils/theme';

interface HeaderProps {
  currentSave: CareerSave | null;
  saves: CareerSave[];
  seasons: Season[];
  currentSeason: Season | null;
  onSelectSeason: (season: Season) => void;
  onOpenNewSeasonModal: () => void;
  onOpenRulesModal: () => void;
  onOpenNewSaveModal: () => void;
  onOpenSaveSelector?: () => void;
  onOpenSettings?: () => void;
  onSelectSave: (save: CareerSave) => void;
  onUpdateSaveClubColors?: (primary: string, secondary: string) => Promise<void>;
  activeTab: MainTabId;
  onTabChange: (tab: MainTabId) => void;
  onOpenMobileDrawer?: () => void;
  unreadInboxCount?: number;
  pendingUnexpectedTaskCount?: number;
  inboxEvents?: EventInboxItem[];
  isInboxPopoverOpen?: boolean;
  onInboxPopoverOpenChange?: (open: boolean) => void;
  onQuickInboxSelectEvent?: (item: EventInboxItem) => Promise<void>;
  onQuickInboxMarkAllRead?: () => Promise<void>;
  inboxPulse?: boolean;
  quickInboxError?: string | null;
  quickInboxBusy?: boolean;
  currentGameDate?: string;
  gameDateBusy?: boolean;
  gameDateError?: string | null;
  onChangeGameDate?: (newIsoDate: string) => void;
}

const HEADER_MONTH_KEYS = [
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

const HEADER_WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const EVENT_TYPE_SHORT_KEYS: Partial<Record<EventEngineEventType, string>> = {
  NEW_OWNER_OBJECTIVE: 'ownerObjective',
  NEW_ASSISTANT_OBJECTIVE: 'assistantObjective',
  OWNER_TRUST_EVENT: 'ownerTrust',
  AFFILIATE_RELATIONSHIP_EVENT: 'affiliateRelationship',
  AFFILIATE_OFFER: 'affiliateOffer',
  OBJECTIVE_AUTO_CLOSED: 'objectiveAutoClosed',
  UNEXPECTED_EVENT: 'unexpectedEvent',
};

function buildHeaderCalendarCells(
  year: number,
  month: number
): { iso: string; day: number; inCurrentMonth: boolean }[] {
  const firstDayUtc = new Date(Date.UTC(year, month, 1));
  const jsDay = firstDayUtc.getUTCDay();
  const mondayOffset = (jsDay + 6) % 7;
  const startUtc = new Date(Date.UTC(year, month, 1 - mondayOffset));
  const cells: { iso: string; day: number; inCurrentMonth: boolean }[] = [];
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

const getQuickEventIconMeta = (
  eventType: EventEngineEventType
): { Icon: React.FC<{ className?: string }>; boxCls: string } => {
  switch (eventType) {
    case 'NEW_OWNER_OBJECTIVE':
      return {
        Icon: Target,
        boxCls:
          'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'NEW_ASSISTANT_OBJECTIVE':
      return {
        Icon: ClipboardList,
        boxCls:
          'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
      };
    case 'OWNER_TRUST_EVENT':
      return {
        Icon: Zap,
        boxCls:
          'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
      };
    case 'AFFILIATE_RELATIONSHIP_EVENT':
      return {
        Icon: Handshake,
        boxCls:
          'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
      };
    case 'AFFILIATE_OFFER':
      return {
        Icon: Building2,
        boxCls:
          'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
      };
    case 'OBJECTIVE_AUTO_CLOSED':
      return {
        Icon: CheckCircle2,
        boxCls:
          'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/30',
      };
    case 'UNEXPECTED_EVENT':
      return {
        Icon: AlertTriangle,
        boxCls:
          'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30',
      };
  }
};

export const Header: React.FC<HeaderProps> = ({
  currentSave,
  saves,
  seasons,
  currentSeason,
  onSelectSeason,
  onOpenNewSeasonModal,
  onOpenRulesModal,
  onOpenNewSaveModal,
  onOpenSaveSelector,
  onOpenSettings,
  onSelectSave,
  onUpdateSaveClubColors,
  activeTab,
  onTabChange,
  onOpenMobileDrawer,
  unreadInboxCount = 0,
  pendingUnexpectedTaskCount = 0,
  inboxEvents = [],
  isInboxPopoverOpen: controlledInboxOpen,
  onInboxPopoverOpenChange,
  onQuickInboxSelectEvent,
  onQuickInboxMarkAllRead,
  inboxPulse = false,
  quickInboxError = null,
  quickInboxBusy = false,
  currentGameDate = '',
  gameDateBusy = false,
  gameDateError = null,
  onChangeGameDate,
}) => {
  const { user, logout } = useAuth();
  const { themeMode, toggleThemeMode } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [showSeasonMenu, setShowSeasonMenu] = useState(false);
  const [showSecondaryMenu, setShowSecondaryMenu] = useState(false);
  const [isClubThemeOpen, setIsClubThemeOpen] = useState(false);
  const [internalInboxOpen, setInternalInboxOpen] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 639px)').matches
      : false
  );

  const todayIso = getTodayIsoDate();
  const effectiveGameDate = isValidIsoDate(currentGameDate)
    ? currentGameDate.trim()
    : '';
  const initialCalDate = effectiveGameDate || todayIso;
  const [calViewYear, setCalViewYear] = useState<number>(() =>
    parseInt(initialCalDate.slice(0, 4), 10)
  );
  const [calViewMonth, setCalViewMonth] = useState<number>(
    () => parseInt(initialCalDate.slice(5, 7), 10) - 1
  );
  const dateButtonRef = useRef<HTMLButtonElement | null>(null);
  const datePanelRef = useRef<HTMLDivElement | null>(null);
  const inboxButtonRef = useRef<HTMLButtonElement | null>(null);
  const inboxPanelRef = useRef<HTMLDivElement | null>(null);
  const secondaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const secondaryMenuRef = useRef<HTMLDivElement | null>(null);

  const isInboxOpen = controlledInboxOpen ?? internalInboxOpen;
  const setInboxOpen = useCallback(
    (next: boolean) => {
      setInternalInboxOpen(next);
      onInboxPopoverOpenChange?.(next);
    },
    [onInboxPopoverOpenChange]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Close Kotak Masuk panel on Escape or outside click
  useEffect(() => {
    if (!isInboxOpen) return;
    const rafId = requestAnimationFrame(() => {
      inboxPanelRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setInboxOpen(false);
        inboxButtonRef.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (inboxButtonRef.current?.contains(target)) return;
      if (inboxPanelRef.current?.contains(target)) return;
      setInboxOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isInboxOpen, setInboxOpen]);

  // Close Game Date popover on Escape or outside click
  useEffect(() => {
    if (!isDatePickerOpen) return;
    const targetIso = effectiveGameDate || todayIso;
    setCalViewYear(parseInt(targetIso.slice(0, 4), 10));
    setCalViewMonth(parseInt(targetIso.slice(5, 7), 10) - 1);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsDatePickerOpen(false);
        dateButtonRef.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (dateButtonRef.current?.contains(target)) return;
      if (datePanelRef.current?.contains(target)) return;
      setIsDatePickerOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isDatePickerOpen, effectiveGameDate, todayIso]);

  // Close Secondary Menu on Escape or outside click
  useEffect(() => {
    if (!showSecondaryMenu) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSecondaryMenu(false);
        secondaryBtnRef.current?.focus();
      }
    };
    const handlePointer = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (secondaryBtnRef.current?.contains(t)) return;
      if (secondaryMenuRef.current?.contains(t)) return;
      setShowSecondaryMenu(false);
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
    };
  }, [showSecondaryMenu]);

  const calendarCells = useMemo(
    () => buildHeaderCalendarCells(calViewYear, calViewMonth),
    [calViewYear, calViewMonth]
  );

  const yearOptions = useMemo(() => {
    const arr: number[] = [];
    for (let y = 1970; y <= 2060; y++) arr.push(y);
    return arr;
  }, []);

  const handleSelectGameDateFromCalendar = (iso: string) => {
    if (gameDateBusy || !onChangeGameDate) return;
    setIsDatePickerOpen(false);
    onChangeGameDate(iso);
  };

  const handleQuickAdvanceDays = (days: number) => {
    if (gameDateBusy || !onChangeGameDate) return;
    const base = effectiveGameDate || todayIso;
    onChangeGameDate(addDaysToIsoDate(base, days));
  };

  const handleQuickAdvanceOneMonth = () => {
    if (gameDateBusy || !onChangeGameDate) return;
    const base = effectiveGameDate || todayIso;
    onChangeGameDate(addMonthsClampedToIsoDate(base, 1));
  };

  const latestEightEvents = useMemo(() => {
    return [...inboxEvents]
      .sort((a, b) => {
        const dc = (b.gameDate || '').localeCompare(a.gameDate || '');
        if (dc !== 0) return dc;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      })
      .slice(0, 8);
  }, [inboxEvents]);

  const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const panel = inboxPanelRef.current;
    if (!panel) return;
    const focusables = Array.from(
      panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    );
    if (focusables.length === 0) return;
    const currentIdx = focusables.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    if (e.key === 'ArrowDown') {
      const next = currentIdx < 0 ? 0 : (currentIdx + 1) % focusables.length;
      focusables[next]?.focus();
    } else {
      const prev =
        currentIdx <= 0 ? focusables.length - 1 : currentIdx - 1;
      focusables[prev]?.focus();
    }
  };

  const quickInboxPanelContent = (
    <div
      ref={inboxPanelRef}
      role="dialog"
      aria-modal={isMobileViewport ? 'true' : undefined}
      aria-label={t('header.inbox.dialogAria')}
      tabIndex={-1}
      onKeyDown={handlePanelKeyDown}
      className={
        isMobileViewport
          ? 'app-sheet-slide w-full max-w-lg bg-[var(--app-surface)] border-t border-[var(--app-border)] rounded-t-2xl shadow-[var(--app-shadow-lg)] flex flex-col max-h-[82dvh] overflow-hidden focus:outline-none text-[var(--app-text)] pb-safe'
          : 'app-popover-in w-96 max-w-[calc(100vw-1rem)] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl shadow-[var(--app-shadow-lg)] flex flex-col max-h-[75vh] overflow-hidden focus:outline-none text-[var(--app-text)]'
      }
    >
      {/* Top Bar */}
      <div className="px-4 py-3 border-b border-[var(--app-border)] bg-[var(--app-surface-2)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Inbox className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
          <span className="text-sm font-bold text-[var(--app-text)] truncate">
            {t('nav.inbox')}
          </span>
          {unreadInboxCount > 0 && (
            <span className="app-badge-pulse px-2 py-0.5 rounded-full bg-[var(--club-primary)] text-[var(--club-primary-fg)] text-[11px] font-extrabold leading-none tabular-nums shrink-0">
              {t('header.inbox.newCount', {
                count: unreadInboxCount > 99 ? '99+' : unreadInboxCount,
              })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={quickInboxBusy || unreadInboxCount === 0}
            onClick={() => onQuickInboxMarkAllRead?.()}
            className="min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5 text-[var(--club-accent-text)] shrink-0" />
            <span>{t('header.inbox.markAllSeen')}</span>
          </button>
          {isMobileViewport && (
            <button
              type="button"
              onClick={() => {
                setInboxOpen(false);
                inboxButtonRef.current?.focus();
              }}
              aria-label={t('header.inbox.closePanel')}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {quickInboxError && (
        <div className="mx-3 mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs flex items-start gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{quickInboxError}</span>
        </div>
      )}

      {/* Event List */}
      <div className="overflow-y-auto flex-1 divide-y divide-[var(--app-border)]">
        {latestEightEvents.length === 0 ? (
          <div className="px-5 py-8 text-center space-y-1.5">
            <Inbox className="w-7 h-7 text-[var(--app-text-muted)] mx-auto" />
            <p className="text-sm font-bold text-[var(--app-text)]">
              {t('header.inbox.emptyTitle')}
            </p>
            <p className="text-xs text-[var(--app-text-muted)] max-w-xs mx-auto leading-relaxed">
              {t('header.inbox.emptyDescription')}
            </p>
          </div>
        ) : (
          latestEightEvents.map((item) => {
            const { Icon, boxCls } = getQuickEventIconMeta(item.eventType);
            const meta = EVENT_TYPE_META[item.eventType];
            const shortKey = EVENT_TYPE_SHORT_KEYS[item.eventType];
            const shortLabel = shortKey
              ? t(`eventTypeShort.${shortKey}`)
              : meta.shortLabel;
            const isUnread = item.status === 'UNREAD';
            const summaryLine = item.summary
              ? `${item.title} — ${item.summary}`
              : item.title;

            return (
              <button
                key={item.id}
                type="button"
                disabled={quickInboxBusy}
                onClick={() => onQuickInboxSelectEvent?.(item)}
                className={`w-full min-h-[48px] text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  isUnread
                    ? 'bg-[var(--club-primary-soft)] hover:bg-[var(--app-surface-hover)]'
                    : 'hover:bg-[var(--app-surface-2)]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${boxCls}`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div
                    className={`text-sm truncate ${
                      isUnread
                        ? 'font-bold text-[var(--app-text)]'
                        : 'font-medium text-[var(--app-text-secondary)]'
                    }`}
                    title={summaryLine}
                  >
                    {summaryLine}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--app-text-muted)] tabular-nums">
                    <span>
                      {t('header.inbox.occurredOn', {
                        date: formatGameDateLabel(item.gameDate, t),
                      })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{shortLabel}</span>
                  </div>
                </div>

                {isUnread && (
                  <span
                    aria-label={t('header.inbox.unreadAria')}
                    title={t('header.inbox.unseen')}
                    className="w-2.5 h-2.5 rounded-full bg-[var(--club-primary)] shrink-0"
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="p-2.5 border-t border-[var(--app-border)] bg-[var(--app-surface-2)] shrink-0">
        <button
          type="button"
          onClick={() => {
            setInboxOpen(false);
            onTabChange('INBOX');
          }}
          className="w-full min-h-[44px] sm:min-h-[38px] rounded-xl bg-[var(--club-primary-soft)] hover:bg-[var(--club-primary)] text-[var(--club-accent-text)] hover:text-[var(--club-primary-fg)] border border-[var(--club-primary-border)] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Inbox className="w-4 h-4" />
          <span>{t('header.inbox.viewAll')}</span>
        </button>
      </div>
    </div>
  );

  const currentPrimaryColor = normalizeHexColor(
    currentSave?.clubPrimaryColor,
    DEFAULT_CLUB_PRIMARY_COLOR
  );
  const currentSecondaryColor = normalizeHexColor(
    currentSave?.clubSecondaryColor,
    DEFAULT_CLUB_SECONDARY_COLOR
  );

  const gameDatePickerPanelContent = (
    <div
      ref={datePanelRef}
      role="dialog"
      aria-modal={isMobileViewport ? 'true' : undefined}
      aria-label={t('header.datePicker.dialogAria')}
      className={
        isMobileViewport
          ? 'app-sheet-slide w-full max-w-md bg-[var(--app-surface)] border-t border-[var(--app-border)] rounded-t-2xl p-4 pb-safe shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
          : 'app-popover-in w-[328px] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-3.5 shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
      }
    >
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--app-border)]">
        <div className="flex items-center gap-2 min-w-0">
          {gameDateBusy ? (
            <Loader2 className="w-4 h-4 animate-spin text-[var(--club-accent-text)] shrink-0" />
          ) : (
            <Calendar className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold text-[var(--app-text)] leading-tight">
              {t('header.gameDate')}
            </div>
            <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums truncate">
              {effectiveGameDate
                ? formatGameDateLabel(effectiveGameDate, t)
                : t('header.datePicker.notSelected')}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsDatePickerOpen(false)}
          aria-label={t('header.datePicker.close')}
          className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Advance Buttons */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        {[
          {
            label: t('home.plus1Day'),
            title: t('header.datePicker.advanceDay1Title'),
            onClick: () => handleQuickAdvanceDays(1),
          },
          {
            label: t('home.plus7Days'),
            title: t('header.datePicker.advanceDay7Title'),
            onClick: () => handleQuickAdvanceDays(7),
          },
          {
            label: t('home.plus1Month'),
            title: t('header.datePicker.advanceMonth1Title'),
            onClick: handleQuickAdvanceOneMonth,
          },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            disabled={gameDateBusy}
            onClick={btn.onClick}
            title={btn.title}
            className="min-h-[44px] sm:min-h-[34px] px-2 py-1 rounded-xl bg-[var(--club-primary-soft)] hover:bg-[var(--club-primary)] text-[var(--club-accent-text)] hover:text-[var(--club-primary-fg)] border border-[var(--club-primary-border)] text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            {btn.label}
          </button>
        ))}
      </div>

      {gameDateError && (
        <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{gameDateError}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-1.5 mb-3">
        <button
          type="button"
          onClick={() => {
            if (calViewMonth === 0) {
              setCalViewMonth(11);
              setCalViewYear((y) => Math.max(1970, y - 1));
            } else {
              setCalViewMonth((m) => m - 1);
            }
          }}
          aria-label={t('datePicker.previousMonth')}
          className={`shrink-0 flex items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer transition-colors ${
            isMobileViewport ? 'min-h-[44px] min-w-[44px]' : 'w-8 h-8'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <select
            aria-label={t('datePicker.selectMonth')}
            value={calViewMonth}
            onChange={(e) => setCalViewMonth(Number(e.target.value))}
            className={`flex-1 min-w-0 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2 text-xs font-semibold text-[var(--app-text)] focus:outline-none focus:border-[var(--club-primary)] ${
              isMobileViewport ? 'min-h-[44px]' : 'h-8'
            }`}
          >
            {HEADER_MONTH_KEYS.map((mKey, idx) => (
              <option key={mKey} value={idx}>
                {t(`datePicker.months.${mKey}`)}
              </option>
            ))}
          </select>

          <select
            aria-label={t('datePicker.selectYear')}
            value={calViewYear}
            onChange={(e) => setCalViewYear(Number(e.target.value))}
            className={`w-[78px] shrink-0 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-lg px-2 text-xs font-semibold text-[var(--app-text)] tabular-nums focus:outline-none focus:border-[var(--club-primary)] ${
              isMobileViewport ? 'min-h-[44px]' : 'h-8'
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
          onClick={() => {
            if (calViewMonth === 11) {
              setCalViewMonth(0);
              setCalViewYear((y) => Math.min(2060, y + 1));
            } else {
              setCalViewMonth((m) => m + 1);
            }
          }}
          aria-label={t('datePicker.nextMonth')}
          className={`shrink-0 flex items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer transition-colors ${
            isMobileViewport ? 'min-h-[44px] min-w-[44px]' : 'w-8 h-8'
          }`}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {HEADER_WEEKDAY_KEYS.map((dayKey) => (
          <div
            key={dayKey}
            className="text-center text-xs font-semibold text-[var(--app-text-muted)] py-1 select-none"
          >
            {t(`datePicker.weekdays.${dayKey}`)}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid">
        {calendarCells.map((cell) => {
          const isSelected = Boolean(effectiveGameDate && cell.iso === effectiveGameDate);
          const isToday = cell.iso === todayIso;
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => handleSelectGameDateFromCalendar(cell.iso)}
              aria-label={cell.iso}
              aria-selected={isSelected}
              className={`rounded-lg text-xs tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                isMobileViewport ? 'min-h-[44px] min-w-[44px]' : 'h-8 w-full'
              } ${
                isSelected
                  ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] font-bold shadow-sm'
                  : isToday
                  ? 'border border-[var(--club-primary)] text-[var(--club-accent-text)] font-semibold hover:bg-[var(--app-surface-2)]'
                  : cell.inCurrentMonth
                  ? 'text-[var(--app-text)] hover:bg-[var(--app-surface-2)]'
                  : 'text-[var(--app-text-muted)] opacity-60 hover:bg-[var(--app-surface-2)]'
              }`}
            >
              {cell.day}
            </button>
          );
        })}
      </div>

      <div className="mt-3 pt-2.5 border-t border-[var(--app-border)] flex items-center gap-2">
        <button
          type="button"
          disabled={gameDateBusy}
          onClick={() => handleSelectGameDateFromCalendar(todayIso)}
          className={`flex-1 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] cursor-pointer transition-colors disabled:opacity-50 ${
            isMobileViewport ? 'min-h-[44px] px-3' : 'py-2 px-3'
          }`}
        >
          {t('datePicker.today')}
        </button>
      </div>
    </div>
  );

  return (
    <header className="sticky top-0 z-40 pt-safe bg-gradient-to-r from-[#0b152b] via-[#090f20] to-[#05070d] backdrop-blur-md border-b border-slate-800/80 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.75)] relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] opacity-65"
        style={{
          background:
            'linear-gradient(90deg, var(--club-primary), var(--club-secondary), transparent)',
        }}
      />
      <div className="w-full px-3 sm:px-4 lg:px-6 px-safe">
        {/* Compact Single Main Row */}
        <div className="flex flex-nowrap items-center justify-between h-[60px] gap-1.5 sm:gap-2.5">
          {/* Left: Drawer Trigger (<1024px) + App Title + Save + Season */}
          <div className="flex flex-1 items-center gap-1.5 sm:gap-2.5 min-w-0">
            {currentSave && onOpenMobileDrawer && (
              <button
                type="button"
                onClick={onOpenMobileDrawer}
                aria-label={t('header.openNavMenu')}
                className="group lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#121c36]/90 border border-slate-700/75 text-slate-300 hover:text-[var(--club-primary)] hover:bg-[#182547] transition-colors cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <div className="hidden sm:flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-[#121c36] border border-slate-700/80 shadow-inner flex items-center justify-center shrink-0 overflow-hidden">
                {currentSave?.identity?.logoDataUrl ? (
                  <img
                    src={currentSave.identity.logoDataUrl}
                    alt={currentSave.club}
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <Shield className="w-4 h-4 text-[var(--club-primary)]" />
                )}
              </div>
              <div className="hidden md:block">
                <div className="text-sm lg:text-lg xl:text-xl font-extrabold text-white tracking-tight leading-none whitespace-nowrap">
                  EA FC Career Companion
                </div>
                <div className="text-[11px] font-medium text-slate-400 leading-tight mt-0.5 whitespace-nowrap">
                  Career Mode Manager
                </div>
              </div>
            </div>

            {/* Save Selector */}
            {currentSave && (
              <div className="relative flex-1 sm:flex-initial min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowSeasonMenu(false);
                    setShowSecondaryMenu(false);
                    setInboxOpen(false);
                    setIsDatePickerOpen(false);
                    setShowSaveMenu(!showSaveMenu);
                  }}
                  aria-label={t('header.selectSave')}
                  className={`min-h-[44px] sm:min-h-[40px] flex items-center gap-1.5 rounded-xl px-2 sm:px-3 py-1 text-sm border transition-colors cursor-pointer min-w-0 ${
                    showSaveMenu
                      ? 'bg-[#1a2749] border-[var(--club-primary-border)] text-white'
                      : 'bg-[#121c36]/90 hover:bg-[#182547] border-slate-700/75 text-slate-100'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                    style={{ backgroundColor: currentPrimaryColor }}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col text-left min-w-0">
                    <span className="font-bold text-white text-xs sm:text-sm sm:max-w-[96px] lg:max-w-[140px] truncate leading-tight">
                      {currentSave.club}
                    </span>
                    <span className="text-[11px] sm:hidden text-slate-300 leading-tight truncate tabular-nums">
                      {currentSeason ? t('header.seasonLabel', { season: currentSeason.seasonYear }) : currentSave.name}
                    </span>
                    <span className="hidden sm:block text-[11px] text-slate-400 leading-tight truncate max-w-[96px] lg:max-w-[140px]">
                      {currentSave.name} · {currentSave.league}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      showSaveMenu ? 'text-[var(--club-primary)]' : 'text-slate-300'
                    }`}
                  />
                </button>

                {showSaveMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setShowSaveMenu(false)}
                    />
                    <div className="app-popover-in origin-top-left absolute left-0 mt-1.5 w-72 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl shadow-[var(--app-shadow-lg)] py-2 z-20">
                      <div className="px-3.5 py-1.5 text-xs font-bold text-[var(--app-text-muted)] uppercase tracking-wider border-b border-[var(--app-border)]">
                        {t('header.saveListTitle')}
                      </div>
                      <div className="max-h-56 overflow-y-auto py-1 divide-y divide-[var(--app-border)]">
                        {saves.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              onSelectSave(s);
                              setShowSaveMenu(false);
                            }}
                            className={`w-full min-h-[44px] text-left px-3.5 py-2 text-sm hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                              s.id === currentSave.id
                                ? 'bg-[var(--club-primary-soft)]'
                                : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--app-text)] truncate">
                                {s.club}
                              </div>
                              <div className="text-xs text-[var(--app-text-muted)] truncate">
                                {s.name} · {s.league} ({s.gameEdition})
                              </div>
                            </div>
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-black/15 dark:border-white/20"
                              style={{
                                backgroundColor: s.clubPrimaryColor || '#10b981',
                              }}
                            />
                          </button>
                        ))}
                      </div>
                      <div className="p-2 border-t border-[var(--app-border)] space-y-1.5">
                        {onOpenSaveSelector && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowSaveMenu(false);
                              onOpenSaveSelector();
                            }}
                            className="w-full min-h-[38px] bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text)] border border-[var(--app-border)] text-xs font-semibold py-1.5 px-3 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <span>{t('nav.manageSaves')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowSaveMenu(false);
                            onOpenNewSaveModal();
                          }}
                          className="w-full min-h-[40px] bg-[var(--club-primary-soft)] hover:bg-[var(--club-primary)] text-[var(--club-accent-text)] hover:text-[var(--club-primary-fg)] border border-[var(--club-primary-border)] text-xs font-bold py-2 px-3 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t('nav.createSave')}</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Season Switcher */}
            {currentSave && currentSeason && (
              <div className="relative hidden sm:block shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowSaveMenu(false);
                    setShowSecondaryMenu(false);
                    setInboxOpen(false);
                    setIsDatePickerOpen(false);
                    setShowSeasonMenu(!showSeasonMenu);
                  }}
                  aria-label={t('header.selectSeason')}
                  className={`min-h-[40px] flex items-center gap-1.5 rounded-xl px-2.5 lg:px-3 py-1.5 text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                    showSeasonMenu
                      ? 'bg-[#1a2749] border-[var(--club-primary-border)] text-[var(--club-primary)]'
                      : 'bg-[#121c36]/90 hover:bg-[#182547] border-slate-700/75 text-white'
                  }`}
                >
                  <span className="whitespace-nowrap tabular-nums">
                    <span className="hidden lg:inline">{t('header.seasonPrefix')} </span>
                    {currentSeason.seasonYear}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                      showSeasonMenu ? 'text-[var(--club-primary)]' : 'text-slate-300'
                    }`}
                  />
                </button>

                {showSeasonMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setShowSeasonMenu(false)}
                    />
                    <div className="app-popover-in origin-top-left absolute left-0 mt-1.5 w-56 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl shadow-[var(--app-shadow-lg)] py-1.5 z-20">
                      <div className="px-3.5 py-1.5 text-xs font-bold text-[var(--app-text-muted)] uppercase tracking-wider border-b border-[var(--app-border)]">
                        {t('header.selectSeason')}
                      </div>
                      <div className="max-h-52 overflow-y-auto py-1">
                        {seasons.map((season) => (
                          <button
                            key={season.id}
                            type="button"
                            onClick={() => {
                              onSelectSeason(season);
                              setShowSeasonMenu(false);
                            }}
                            className={`w-full min-h-[40px] text-left px-3.5 py-2 text-sm hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer flex items-center justify-between ${
                              season.id === currentSeason.id
                                ? 'bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] font-bold'
                                : 'text-[var(--app-text-secondary)]'
                            }`}
                          >
                            <span>{t('header.seasonLabel', { season: season.seasonYear })}</span>
                            <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                              #{season.order}
                            </span>
                          </button>
                        ))}
                      </div>
                      <div className="p-2 border-t border-[var(--app-border)]">
                        <button
                          type="button"
                          onClick={() => {
                            setShowSeasonMenu(false);
                            onOpenNewSeasonModal();
                          }}
                          className="w-full min-h-[40px] bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-extrabold py-2 px-3 rounded-xl shadow-sm transition-all duration-150 hover:-translate-y-0.5 cursor-pointer flex items-center justify-center gap-1.5 active:translate-y-0"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t('nav.newSeason')}</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Game Date Card + Primary Musim Baru Button + Notification Bell + Secondary Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
            {/* Tanggal Game with Card Backdrop & Calendar Icon */}
            {currentSave && currentSeason && onChangeGameDate && (
              <div className="relative shrink-0">
                <button
                  ref={dateButtonRef}
                  type="button"
                  disabled={gameDateBusy}
                  onClick={() => {
                    setShowSaveMenu(false);
                    setShowSeasonMenu(false);
                    setShowSecondaryMenu(false);
                    setInboxOpen(false);
                    setIsDatePickerOpen((prev) => !prev);
                  }}
                  aria-label={t('header.datePicker.changeAria')}
                  aria-expanded={isDatePickerOpen}
                  aria-haspopup="dialog"
                  title={t('header.datePicker.openTitle')}
                  className={`relative min-h-[44px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-[background-color,border-color,box-shadow,transform] duration-150 tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_10px_rgba(0,0,0,0.3)] ${
                    isDatePickerOpen
                      ? 'bg-[#1a2749] border-[var(--club-primary)] text-white'
                      : 'bg-[#121c36] hover:bg-[#182547] border-slate-700/80 text-slate-100'
                  }`}
                >
                  {gameDateBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--club-primary)] shrink-0" />
                  ) : (
                    <Calendar
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        isDatePickerOpen
                          ? 'text-[var(--club-primary)]'
                          : 'text-slate-300'
                      }`}
                    />
                  )}
                  <span className="whitespace-nowrap truncate max-w-[92px] sm:max-w-none text-white">
                    {effectiveGameDate
                      ? formatGameDateLabel(effectiveGameDate, t)
                      : t('header.datePicker.selectDate')}
                  </span>
                  <ChevronDown
                    className={`hidden sm:block w-3.5 h-3.5 shrink-0 transition-colors ${
                      isDatePickerOpen ? 'text-[var(--club-primary)]' : 'text-slate-300'
                    }`}
                  />
                  {gameDateError && (
                    <span
                      aria-label={t('header.datePicker.errorAria')}
                      className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                    />
                  )}
                </button>

                {isDatePickerOpen && !isMobileViewport && (
                  <div className="absolute right-0 mt-2 z-50">
                    {gameDatePickerPanelContent}
                  </div>
                )}

                {isDatePickerOpen &&
                  isMobileViewport &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div className="app-backdrop-in fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center">
                      {gameDatePickerPanelContent}
                    </div>,
                    document.body
                  )}
              </div>
            )}

            {/* Primary CTA: Musim Baru (Orange/Gold with lift-on-hover) */}
            {currentSave && currentSeason && (
              <button
                type="button"
                onClick={() => {
                  setShowSaveMenu(false);
                  setShowSeasonMenu(false);
                  setShowSecondaryMenu(false);
                  setInboxOpen(false);
                  setIsDatePickerOpen(false);
                  onOpenNewSeasonModal();
                }}
                className="hidden lg:inline-flex min-h-[40px] px-3.5 py-1.5 rounded-xl border border-amber-400/60 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs sm:text-sm font-bold items-center gap-1.5 transition-[background-color,border-color,transform] duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{t('nav.newSeason')}</span>
              </button>
            )}

            {/* Bell: Kotak Masuk */}
            {currentSave && (
              <div className="relative shrink-0">
                <button
                  ref={inboxButtonRef}
                  type="button"
                  onClick={() => {
                    setShowSaveMenu(false);
                    setShowSeasonMenu(false);
                    setShowSecondaryMenu(false);
                    setIsDatePickerOpen(false);
                    setInboxOpen(!isInboxOpen);
                  }}
                  aria-label={
                    unreadInboxCount > 0
                      ? t('header.inbox.ariaWithUnread', {
                          count: unreadInboxCount,
                        })
                      : t('nav.inbox')
                  }
                  aria-expanded={isInboxOpen}
                  aria-haspopup="dialog"
                  title={t('header.inbox.title')}
                  className={`relative min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                    isInboxOpen
                      ? 'bg-[#1a2749] border-[var(--club-primary)] text-[var(--club-primary)]'
                      : 'bg-[#121c36]/90 hover:bg-[#182547] border-slate-700/75 text-slate-300 hover:text-[var(--club-primary)]'
                  }`}
                >
                  <Bell
                    className={`w-4 h-4 transition-colors ${
                      isInboxOpen || inboxPulse
                        ? 'text-[var(--club-primary)]'
                        : 'text-slate-300'
                    }`}
                  />
                  {unreadInboxCount > 0 && (
                    <span className="app-badge-pulse absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--club-primary)] text-[var(--club-primary-fg)] text-[10px] font-extrabold leading-none flex items-center justify-center shadow-sm tabular-nums">
                      {unreadInboxCount > 99 ? '99+' : unreadInboxCount}
                    </span>
                  )}
                </button>

                {isInboxOpen && !isMobileViewport && (
                  <div className="absolute right-0 mt-2 z-50">
                    {quickInboxPanelContent}
                  </div>
                )}

                {isInboxOpen &&
                  isMobileViewport &&
                  typeof document !== 'undefined' &&
                  createPortal(
                    <div className="app-backdrop-in fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center">
                      {quickInboxPanelContent}
                    </div>,
                    document.body
                  )}
              </div>
            )}

            {/* Language Switcher (ID | EN) */}
            <div
              role="group"
              aria-label={t('settings.language')}
              className="hidden sm:flex items-center rounded-full bg-[#121c36]/90 border border-slate-700/75 p-0.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setLanguage('id')}
                className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  language === 'id'
                    ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  language === 'en'
                    ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            {/* Settings Button */}
            {currentSave && onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  setShowSaveMenu(false);
                  setShowSeasonMenu(false);
                  setShowSecondaryMenu(false);
                  setInboxOpen(false);
                  setIsDatePickerOpen(false);
                  onOpenSettings();
                }}
                aria-label={t('nav.settings')}
                title={t('nav.settings')}
                className="min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:w-[40px] flex items-center justify-center rounded-xl bg-[#121c36]/90 hover:bg-[#182547] border border-slate-700/75 text-slate-300 hover:text-[var(--club-primary)] transition-colors cursor-pointer shrink-0"
              >
                <Settings className="w-4 h-4 shrink-0" />
              </button>
            )}

            {/* Secondary Controls Menu */}
            <div className="relative shrink-0">
              <button
                ref={secondaryBtnRef}
                type="button"
                onClick={() => {
                  setShowSaveMenu(false);
                  setShowSeasonMenu(false);
                  setIsDatePickerOpen(false);
                  setInboxOpen(false);
                  setShowSecondaryMenu((prev) => !prev);
                }}
                aria-label={t('header.moreMenuAria')}
                aria-expanded={showSecondaryMenu}
                aria-haspopup="menu"
                title={t('header.moreMenuTitle')}
                className={`relative min-w-[44px] min-h-[44px] sm:min-h-[40px] sm:px-3 flex items-center justify-center gap-1.5 rounded-xl border transition-colors cursor-pointer ${
                  showSecondaryMenu
                    ? 'bg-[#1a2749] border-[var(--club-primary)] text-[var(--club-primary)]'
                    : 'bg-[#121c36]/90 hover:bg-[#182547] border-slate-700/75 text-slate-300 hover:text-[var(--club-primary)]'
                }`}
              >
                <MoreHorizontal
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    showSecondaryMenu ? 'text-[var(--club-primary)]' : 'text-slate-300'
                  }`}
                />
                <span className="hidden md:inline text-xs font-semibold text-slate-200">
                  {t('nav.account')}
                </span>
                {pendingUnexpectedTaskCount > 0 && (
                  <span
                    aria-label={t('header.pendingTasksAria', {
                      count: pendingUnexpectedTaskCount,
                    })}
                    className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                  />
                )}
              </button>

              {showSecondaryMenu && (
                <div
                  ref={secondaryMenuRef}
                  role="menu"
                  aria-label={t('header.secondaryMenuAria')}
                  className="app-popover-in absolute right-0 mt-2 w-68 max-w-[calc(100vw-1rem)] bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl shadow-[var(--app-shadow-lg)] p-2 z-50 space-y-1 text-[var(--app-text)]"
                >
                  {/* Mobile Season Switcher */}
                  {currentSave && currentSeason && seasons.length > 0 && (
                    <div className="sm:hidden px-2.5 py-2 border-b border-[var(--app-border)] mb-1">
                      <label
                        htmlFor="mobile-season-select"
                        className="block text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-muted)] mb-1"
                      >
                        {t('header.activeSeason')}
                      </label>
                      <select
                        id="mobile-season-select"
                        value={currentSeason.id}
                        onChange={(e) => {
                          const found = seasons.find((s) => s.id === e.target.value);
                          if (found) {
                            onSelectSeason(found);
                            setShowSecondaryMenu(false);
                          }
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] px-3 text-sm font-semibold text-[var(--app-text)]"
                      >
                        {seasons.map((season) => (
                          <option key={season.id} value={season.id}>
                            {t('header.seasonLabel', { season: season.seasonYear })}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {currentSave && currentSeason && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowSecondaryMenu(false);
                        onOpenNewSeasonModal();
                      }}
                      className="sm:hidden w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm font-semibold text-[var(--club-accent-text)] hover:bg-[var(--club-primary-soft)] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>{t('nav.newSeason')}</span>
                    </button>
                  )}

                  {currentSeason && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowSecondaryMenu(false);
                        onOpenRulesModal();
                      }}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl text-left text-sm font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-2)] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
                      <span>{t('header.leagueRules')}</span>
                    </button>
                  )}

                  {currentSave && onUpdateSaveClubColors && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowSecondaryMenu(false);
                        setIsClubThemeOpen(true);
                      }}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl text-left text-sm font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-2)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Palette className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
                        <span className="truncate">{t('header.clubColors')}</span>
                      </span>
                      <span className="flex items-center shrink-0" aria-hidden="true">
                        <span
                          className="w-3 h-3 rounded-full border border-black/20 dark:border-white/25"
                          style={{ backgroundColor: currentPrimaryColor }}
                        />
                        <span
                          className="w-3 h-3 rounded-full border border-black/20 dark:border-white/25 -ml-1"
                          style={{ backgroundColor: currentSecondaryColor }}
                        />
                      </span>
                    </button>
                  )}

                  {currentSave && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowSecondaryMenu(false);
                        onTabChange('UNEXPECTED_EVENTS');
                      }}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl text-left text-sm font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-2)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ClipboardCheck className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
                        <span className="truncate">{t('header.eventTasks')}</span>
                      </span>
                      {pendingUnexpectedTaskCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-extrabold leading-none tabular-nums">
                          {pendingUnexpectedTaskCount > 99
                            ? '99+'
                            : pendingUnexpectedTaskCount}
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleThemeMode();
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl text-left text-sm font-medium text-[var(--app-text)] hover:bg-[var(--app-surface-2)] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {themeMode === 'dark' ? (
                        <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <Moon className="w-4 h-4 text-slate-700 shrink-0" />
                      )}
                      <span>
                        {themeMode === 'dark'
                          ? t('settings.lightMode')
                          : t('settings.darkMode')}
                      </span>
                    </span>
                    <span className="text-[11px] text-[var(--app-text-muted)]">
                      {themeMode === 'dark'
                        ? t('header.themeActiveDark')
                        : t('header.themeActiveLight')}
                    </span>
                  </button>

                  <div className="pt-1 mt-1 border-t border-[var(--app-border)]">
                    <div className="px-3 py-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                        {t('header.activeAccount')}
                      </div>
                      <div
                        className="text-xs font-bold text-[var(--app-text)] truncate mt-0.5"
                        title={user?.email || ''}
                      >
                        {user?.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowSecondaryMenu(false);
                        logout();
                      }}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl text-left text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>{t('header.logout')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Inline Error Notice only if Game Date update failed */}
        {gameDateError && (
          <div className="py-1.5 border-t border-slate-800/80 text-xs text-rose-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{gameDateError}</span>
          </div>
        )}
      </div>

      {/* Controlled Club Theme Picker Dialog */}
      {currentSave && onUpdateSaveClubColors && (
        <ClubThemePopover
          saveId={currentSave.id}
          clubName={currentSave.club}
          primaryColor={currentSave.clubPrimaryColor}
          secondaryColor={currentSave.clubSecondaryColor}
          onSaveColors={onUpdateSaveClubColors}
          open={isClubThemeOpen}
          onOpenChange={setIsClubThemeOpen}
          hideTrigger
        />
      )}
    </header>
  );
};
