import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  ThemeMode,
  DEFAULT_CLUB_PRIMARY_COLOR,
  DEFAULT_CLUB_SECONDARY_COLOR,
  applyThemeCssVars,
  normalizeHexColor,
} from '../utils/theme';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useT } from './LanguageContext';

const THEME_STORAGE_KEY = 'eafc_theme_mode';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  closing?: boolean;
}

interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  setActiveClubColors: (primary?: string, secondary?: string) => void;
  showToast: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialThemeMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
    if (
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
    return 'light';
  } catch {
    return 'dark';
  }
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const t = useT();
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialThemeMode);
  const [clubPrimaryColor, setClubPrimaryColor] = useState<string>(
    DEFAULT_CLUB_PRIMARY_COLOR
  );
  const [clubSecondaryColor, setClubSecondaryColor] = useState<string>(
    DEFAULT_CLUB_SECONDARY_COLOR
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const applyModeToDom = useCallback((mode: ThemeMode) => {
    if (typeof document === 'undefined') return;
    if (mode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  useEffect(() => {
    applyModeToDom(themeMode);
    applyThemeCssVars(themeMode, clubPrimaryColor, clubSecondaryColor);
  }, [themeMode, clubPrimaryColor, clubSecondaryColor, applyModeToDom]);

  // Follow device theme changes only if user hasn't manually overridden localStorage
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (!stored) {
          setThemeModeState(e.matches ? 'dark' : 'light');
        }
      } catch {
        // ignore
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      map.forEach((timerId) => window.clearTimeout(timerId));
      map.clear();
    };
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeMode(themeMode === 'dark' ? 'light' : 'dark');
  }, [themeMode, setThemeMode]);

  const setActiveClubColors = useCallback(
    (primary?: string, secondary?: string) => {
      setClubPrimaryColor(
        normalizeHexColor(primary, DEFAULT_CLUB_PRIMARY_COLOR)
      );
      setClubSecondaryColor(
        normalizeHexColor(secondary, DEFAULT_CLUB_SECONDARY_COLOR)
      );
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, closing: true } : t))
    );
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 180);
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type, closing: false }]);
      const timerId = window.setTimeout(() => {
        dismissToast(id);
      }, 3600);
      timersRef.current.set(id, timerId);
    },
    [dismissToast]
  );

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        setThemeMode,
        toggleThemeMode,
        clubPrimaryColor,
        clubSecondaryColor,
        setActiveClubColors,
        showToast,
        dismissToast,
      }}
    >
      {children}

      {/* Global Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 right-3 left-3 sm:left-auto sm:w-88 z-[60] flex flex-col gap-2 pointer-events-none"
        >
          {toasts.map((toast) => {
            const Icon =
              toast.type === 'success'
                ? CheckCircle2
                : toast.type === 'error'
                ? AlertCircle
                : Info;
            const iconCls =
              toast.type === 'success'
                ? 'text-emerald-600 dark:text-emerald-400'
                : toast.type === 'error'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-sky-600 dark:text-sky-400';
            const borderCls =
              toast.type === 'error'
                ? 'border-rose-500/40'
                : toast.type === 'success'
                ? 'border-emerald-500/35'
                : 'border-[var(--app-border-strong)]';

            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto bg-[var(--app-surface)]/95 backdrop-blur-md text-[var(--app-text)] border ${borderCls} rounded-xl shadow-[var(--app-shadow-lg)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 ${
                  toast.closing ? 'app-toast-out' : 'app-toast-in'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 app-toast-icon ${iconCls}`} />
                  <span className="text-sm font-medium leading-snug break-words">
                    {toast.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label={t('app.closeToastAria')}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
