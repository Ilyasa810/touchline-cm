import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  CLUB_COLOR_PRESETS,
  DEFAULT_CLUB_PRIMARY_COLOR,
  DEFAULT_CLUB_SECONDARY_COLOR,
  getContrastTextColor,
  normalizeHexColor,
} from '../utils/theme';
import { Palette, Check, X, RotateCcw } from 'lucide-react';
import { AppButton } from './ui/DesignSystem';
import { useT } from '../context/LanguageContext';

const PRESET_LABEL_KEYS: Record<string, string> = {
  'emerald-sky': 'emeraldClassic',
  'crimson-slate': 'crimsonClassic',
  'royal-gold': 'royalBlue',
  'black-gold': 'blackGold',
  'claret-blue': 'claretSky',
  'sky-navy': 'skyBlue',
  'royal-violet': 'royalPurple',
  'orange-teal': 'dynamicOrange',
};

interface ClubThemePopoverProps {
  saveId: string;
  clubName: string;
  primaryColor?: string;
  secondaryColor?: string;
  onSaveColors: (primary: string, secondary: string) => Promise<void>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}

export const ClubThemePopover: React.FC<ClubThemePopoverProps> = ({
  saveId,
  clubName,
  primaryColor,
  secondaryColor,
  onSaveColors,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}) => {
  const t = useT();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(isOpen) : next;
      setInternalOpen(resolved);
      onOpenChange?.(resolved);
    },
    [isOpen, onOpenChange]
  );

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 639px)').matches
      : false
  );
  const [draftPrimary, setDraftPrimary] = useState(() =>
    normalizeHexColor(primaryColor, DEFAULT_CLUB_PRIMARY_COLOR)
  );
  const [draftSecondary, setDraftSecondary] = useState(() =>
    normalizeHexColor(secondaryColor, DEFAULT_CLUB_SECONDARY_COLOR)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftPrimary(normalizeHexColor(primaryColor, DEFAULT_CLUB_PRIMARY_COLOR));
    setDraftSecondary(
      normalizeHexColor(secondaryColor, DEFAULT_CLUB_SECONDARY_COLOR)
    );
    setError(null);
  }, [saveId, primaryColor, secondaryColor]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };
    const handlePointer = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (buttonRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
    };
  }, [isOpen, setIsOpen]);

  const currentPrimary = normalizeHexColor(
    primaryColor,
    DEFAULT_CLUB_PRIMARY_COLOR
  );
  const currentSecondary = normalizeHexColor(
    secondaryColor,
    DEFAULT_CLUB_SECONDARY_COLOR
  );

  const handleApply = async (p: string, s: string) => {
    const cleanP = normalizeHexColor(p, DEFAULT_CLUB_PRIMARY_COLOR);
    const cleanS = normalizeHexColor(s, DEFAULT_CLUB_SECONDARY_COLOR);
    setDraftPrimary(cleanP);
    setDraftSecondary(cleanS);
    setSaving(true);
    setError(null);
    try {
      await onSaveColors(cleanP, cleanS);
      setIsOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t('clubTheme.saveError')
      );
    } finally {
      setSaving(false);
    }
  };

  const panelContent = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal={isMobile || hideTrigger ? 'true' : undefined}
      aria-label={t('clubTheme.dialogAria')}
      className={
        isMobile
          ? 'app-sheet-slide w-full max-w-md bg-[var(--app-surface)] border-t border-[var(--app-border)] rounded-t-2xl p-4 pb-safe shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
          : hideTrigger
          ? 'app-modal-pop w-80 sm:w-96 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
          : 'app-popover-in w-80 sm:w-96 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 shadow-[var(--app-shadow-lg)] text-[var(--app-text)]'
      }
    >
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--app-border)]">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[var(--app-text)] truncate">
            {t('clubTheme.title', { club: clubName })}
          </h3>
          <p className="text-xs text-[var(--app-text-muted)]">
            {t('clubTheme.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label={t('clubTheme.closeAria')}
          className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Presets */}
      <div className="space-y-2 mb-4">
        <div className="text-xs font-semibold text-[var(--app-text-secondary)]">
          {t('clubTheme.presetsSection')}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {CLUB_COLOR_PRESETS.map((preset) => {
            const isSelected =
              draftPrimary === preset.primary.toLowerCase() &&
              draftSecondary === preset.secondary.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDraftPrimary(preset.primary.toLowerCase());
                  setDraftSecondary(preset.secondary.toLowerCase());
                }}
                className={`min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--club-primary)] bg-[var(--club-primary-soft)]'
                    : 'border-[var(--app-border)] bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="flex items-center shrink-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/20"
                      style={{ backgroundColor: preset.primary }}
                    />
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/20 -ml-1.5"
                      style={{ backgroundColor: preset.secondary }}
                    />
                  </span>
                  <span className="text-xs font-medium text-[var(--app-text)] truncate">
                    {t(
                      `clubTheme.presetLabels.${
                        PRESET_LABEL_KEYS[preset.id] || preset.id
                      }`
                    )}
                  </span>
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[var(--club-accent-text)] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Color Inputs */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
            {t('clubTheme.primary')}
          </label>
          <div className="flex items-center gap-2 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2 py-1.5">
            <input
              type="color"
              aria-label={t('clubTheme.primaryAria')}
              value={draftPrimary}
              onChange={(e) => setDraftPrimary(e.target.value)}
              className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0 p-0"
            />
            <span className="text-xs font-mono text-[var(--app-text)] uppercase">
              {draftPrimary}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--app-text-secondary)] mb-1">
            {t('clubTheme.secondary')}
          </label>
          <div className="flex items-center gap-2 bg-[var(--app-surface-2)] border border-[var(--app-border)] rounded-xl px-2 py-1.5">
            <input
              type="color"
              aria-label={t('clubTheme.secondaryAria')}
              value={draftSecondary}
              onChange={(e) => setDraftSecondary(e.target.value)}
              className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer shrink-0 p-0"
            />
            <span className="text-xs font-mono text-[var(--app-text)] uppercase">
              {draftSecondary}
            </span>
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="p-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-between gap-2 mb-4">
        <span className="text-xs text-[var(--app-text-muted)]">
          {t('clubTheme.preview')}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className="px-2.5 py-1 rounded-lg text-xs font-bold"
            style={{
              backgroundColor: draftPrimary,
              color: getContrastTextColor(draftPrimary),
            }}
          >
            {t('clubTheme.previewPrimary')}
          </span>
          <span
            className="px-2.5 py-1 rounded-lg text-xs font-bold"
            style={{
              backgroundColor: draftSecondary,
              color: getContrastTextColor(draftSecondary),
            }}
          >
            {t('clubTheme.previewAccent')}
          </span>
        </div>
      </div>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 mb-3">{error}</p>
      )}

      <div className="flex items-center justify-between gap-2">
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={saving}
          onClick={() =>
            handleApply(DEFAULT_CLUB_PRIMARY_COLOR, DEFAULT_CLUB_SECONDARY_COLOR)
          }
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t('clubTheme.default')}</span>
        </AppButton>

        <AppButton
          type="button"
          variant="primary"
          size="sm"
          disabled={saving}
          onClick={() => handleApply(draftPrimary, draftSecondary)}
        >
          {saving ? t('clubTheme.saving') : t('clubTheme.apply')}
        </AppButton>
      </div>
    </div>
  );

  if (hideTrigger) {
    if (!isOpen || typeof document === 'undefined') return null;
    return createPortal(
      <div className="app-backdrop-in fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
        {panelContent}
      </div>,
      document.body
    );
  }

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={t('clubTheme.triggerAria')}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={t('clubTheme.triggerTitle')}
        className="min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] flex items-center gap-2 transition-colors cursor-pointer shrink-0"
      >
        <span className="flex items-center shrink-0" aria-hidden="true">
          <span
            className="w-3 h-3 rounded-full border border-black/20 dark:border-white/25"
            style={{ backgroundColor: currentPrimary }}
          />
          <span
            className="w-3 h-3 rounded-full border border-black/20 dark:border-white/25 -ml-1"
            style={{ backgroundColor: currentSecondary }}
          />
        </span>
        <Palette className="w-3.5 h-3.5 text-[var(--app-text-muted)] hidden sm:block" />
        <span className="hidden lg:inline whitespace-nowrap">
          {t('clubTheme.triggerLabel')}
        </span>
      </button>

      {isOpen && !isMobile && (
        <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 z-50">
          {panelContent}
        </div>
      )}

      {isOpen &&
        isMobile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="app-backdrop-in fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center">
            {panelContent}
          </div>,
          document.body
        )}
    </div>
  );
};
