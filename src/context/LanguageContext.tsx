import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { id } from '../i18n/id';
import { en } from '../i18n/en';

export type Language = 'id' | 'en';

const STORAGE_KEY = 'eafc_language';

function getInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'id' || saved === 'en') return saved;
    const browserLang = navigator.language?.toLowerCase() || '';
    if (browserLang.startsWith('en')) return 'en';
  } catch {
    // Ignore storage/navigator errors
  }
  return 'id';
}

function getNestedValue(obj: unknown, path: string): string | undefined {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  formatNumber: (n: number) => string;
  formatDate: (isoDate: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>): string => {
      const primary = language === 'en' ? getNestedValue(en, key) : undefined;
      const fallback = getNestedValue(id, key);
      let text = primary ?? fallback ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return text;
    },
    [language]
  );

  const formatNumber = useCallback(
    (n: number) => {
      const locale = language === 'en' ? 'en-GB' : 'id-ID';
      return new Intl.NumberFormat(locale).format(n);
    },
    [language]
  );

  const formatDate = useCallback(
    (isoDate: string) => {
      const d = new Date(isoDate);
      if (Number.isNaN(d.getTime())) return isoDate;
      const locale = language === 'en' ? 'en-GB' : 'id-ID';
      return new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(d);
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, formatNumber, formatDate }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}

export function useT() {
  return useLanguage().t;
}
