import React, { useEffect, useState, useRef } from 'react';
import {
  X,
  Settings,
  Sun,
  Moon,
  FolderOpen,
  Check,
  Pencil,
  Shield,
  Upload,
  Trash2,
  Palette,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import {
  CareerSave,
  ClubHeroPattern,
  ClubIdentity,
  ClubThemeVibe,
  DEFAULT_ENABLED_FEATURES,
  EnabledFeatureKey,
  EnabledFeatures,
  isFeatureEnabled,
} from '../types';
import { useTheme } from '../context/ThemeContext';
import { useT } from '../context/LanguageContext';
import { APP_INPUT_CLS, AppButton } from './ui/DesignSystem';
import {
  extractDominantColorsFromLogo,
  getContrastTextColor,
  processLogoFile,
} from '../utils/clubIdentity';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentSave: CareerSave;
  onUpdateEnabledFeatures: (features: EnabledFeatures) => Promise<void>;
  onUpdateClubColors?: (primary: string, secondary: string) => Promise<void>;
  onUpdateIdentity?: (identity: ClubIdentity) => Promise<void>;
  onRenameSave: (saveId: string, newName: string) => Promise<void>;
  onOpenSaveSelector: () => void;
}

const FEATURE_GROUPS: ReadonlyArray<{
  group: string;
  groupKey: string;
  items: ReadonlyArray<{ key: EnabledFeatureKey; labelKey: string }>;
}> = [
  {
    group: 'Fasilitas',
    groupKey: 'navGroups.facilities',
    items: [
      { key: 'nutritionist', labelKey: 'nav.nutritionist' },
      { key: 'trainingCenter', labelKey: 'nav.trainingCenter' },
      { key: 'medicalCenter', labelKey: 'nav.medicalCenter' },
    ],
  },
  {
    group: 'Klub & Turnamen',
    groupKey: 'newSave.groupClubTournament',
    items: [
      { key: 'affiliateClub', labelKey: 'nav.affiliate' },
      { key: 'worldTour', labelKey: 'nav.worldTour' },
    ],
  },
  {
    group: 'Objektif',
    groupKey: 'navGroups.objectives',
    items: [
      { key: 'ownerObjectives', labelKey: 'nav.ownerObjectives' },
      { key: 'managerObjectives', labelKey: 'nav.assistantObjectives' },
    ],
  },
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  onClose,
  currentSave,
  onUpdateEnabledFeatures,
  onUpdateClubColors,
  onUpdateIdentity,
  onRenameSave,
  onOpenSaveSelector,
}) => {
  const { themeMode, toggleThemeMode, showToast } = useTheme();
  const t = useT();
  const [drawerTab, setDrawerTab] = useState<'GENERAL' | 'IDENTITY'>('GENERAL');
  const [busy, setBusy] = useState(false);
  const [confirmDisableAll, setConfirmDisableAll] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(currentSave.name || currentSave.club);

  const [identityDraft, setIdentityDraft] = useState<ClubIdentity>(
    currentSave.identity || {}
  );
  const [primaryDraft, setPrimaryDraft] = useState(
    currentSave.clubPrimaryColor || '#10b981'
  );
  const [secondaryDraft, setSecondaryDraft] = useState(
    currentSave.clubSecondaryColor || '#0ea5e9'
  );
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRenameVal(currentSave.name || currentSave.club);
    setIdentityDraft(currentSave.identity || {});
    setPrimaryDraft(currentSave.clubPrimaryColor || '#10b981');
    setSecondaryDraft(currentSave.clubSecondaryColor || '#0ea5e9');
    setLogoError(null);
    setIsRenaming(false);
    setConfirmDisableAll(false);
  }, [currentSave.id, isOpen]);

  const handleLogoFile = async (file: File) => {
    setLogoError(null);
    setLogoBusy(true);
    try {
      const dataUrl = await processLogoFile(file, t);
      scheduleIdentitySave({ ...identityDraft, logoDataUrl: dataUrl });
      showToast(t('settings.toastLogoUpdated'), 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('settings.toastLogoProcessError');
      setLogoError(msg);
      showToast(msg, 'error');
    } finally {
      setLogoBusy(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const preventWindowDrop = (e: DragEvent) => {
      e.preventDefault();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (drawerTab !== 'IDENTITY') return;
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            void handleLogoFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('dragover', preventWindowDrop);
    window.addEventListener('drop', preventWindowDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragover', preventWindowDrop);
      window.removeEventListener('drop', preventWindowDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [isOpen, drawerTab, identityDraft]);
  const scheduleIdentitySave = (nextIdentity: ClubIdentity) => {
    setIdentityDraft(nextIdentity);
    if (!onUpdateIdentity) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      void onUpdateIdentity(nextIdentity);
    }, 500);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const baseFeatures: EnabledFeatures = {
    ...DEFAULT_ENABLED_FEATURES,
    ...(currentSave.enabledFeatures || {}),
  };

  const handleToggle = async (key: EnabledFeatureKey, currentVal: boolean) => {
    setBusy(true);
    try {
      await onUpdateEnabledFeatures({ ...baseFeatures, [key]: !currentVal });
    } finally {
      setBusy(false);
    }
  };

  const handleSetAll = async (val: boolean) => {
    setBusy(true);
    try {
      await onUpdateEnabledFeatures({
        affiliateClub: val,
        nutritionist: val,
        trainingCenter: val,
        medicalCenter: val,
        worldTour: val,
        ownerObjectives: val,
        managerObjectives: val,
        timeline: val,
      });
      setConfirmDisableAll(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity duration-200 motion-reduce:transition-none"
        aria-hidden="true"
      />

      {/* Panel: bottom sheet on mobile (<640px), right drawer (420px) on desktop */}
      <div className="relative z-10 w-full sm:w-[420px] max-h-[85vh] sm:max-h-screen bg-[var(--app-surface)] border-t sm:border-t-0 sm:border-l border-[var(--app-border)] rounded-t-2xl sm:rounded-none shadow-[var(--app-shadow-lg)] flex flex-col overflow-hidden transition-transform duration-200 ease-out motion-reduce:transition-none">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--app-border)] shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-[var(--club-accent-text)]" />
            <h2
              id="settings-drawer-title"
              className="text-base font-extrabold text-[var(--app-text)]"
            >
              {t('settings.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('settings.closeDrawerAria')}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Drawer Tabs */}
          <div className="grid grid-cols-2 bg-[var(--app-surface-2)] p-1 rounded-xl border border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setDrawerTab('GENERAL')}
              className={`min-h-[38px] text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                drawerTab === 'GENERAL'
                  ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                  : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              {t('settings.tabGeneral')}
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('IDENTITY')}
              className={`min-h-[38px] text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                drawerTab === 'IDENTITY'
                  ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                  : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              {t('settings.tabIdentity')}
            </button>
          </div>

          {drawerTab === 'IDENTITY' ? (
            <div className="space-y-5">
              {/* Live Mini Preview */}
              <div
                className="p-4 rounded-2xl border border-[var(--app-border)] relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${primaryDraft}24, ${secondaryDraft}14, var(--app-surface-2))`,
                }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border border-white/15 overflow-hidden"
                    style={{ backgroundColor: primaryDraft }}
                  >
                    {identityDraft.logoDataUrl ? (
                      <img
                        src={identityDraft.logoDataUrl}
                        alt={currentSave.club}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Shield
                        className="w-6 h-6"
                        style={{ color: getContrastTextColor(primaryDraft) }}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-extrabold text-[var(--app-text)] truncate">
                      {currentSave.club}
                    </div>
                    <div className="text-xs text-[var(--app-text-secondary)] truncate">
                      {[identityDraft.nickname, identityDraft.stadium, identityDraft.founded]
                        .filter(Boolean)
                        .join(' · ') || currentSave.league}
                    </div>
                  </div>
                </div>
              </div>

              {/* Logo Upload Dropzone */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--app-text-muted)]">
                  {t('settings.logoLabel')}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleLogoFile(file);
                    e.target.value = '';
                  }}
                />
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={t('settings.uploadLogoAria')}
                  onClick={() => !logoBusy && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !logoBusy) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isDragging) setIsDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragging(false);
                    const files = e.dataTransfer?.files;
                    if (!files || files.length === 0) return;
                    if (files.length > 1) {
                      showToast(t('settings.toastSingleLogoOnly'), 'info');
                    }
                    void handleLogoFile(files[0]);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-4 text-center transition-[border-color,background-color,transform] duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--club-primary)] ${
                    isDragging
                      ? 'border-[var(--club-primary)] bg-[var(--club-primary-soft)] scale-[1.01] motion-reduce:scale-100'
                      : 'border-[var(--app-border-strong)] bg-[var(--app-surface-2)]/60 hover:border-[var(--club-primary-border)]'
                  }`}
                >
                  {logoBusy ? (
                    <div className="py-3 flex flex-col items-center gap-2 text-sm text-[var(--app-text-secondary)]">
                      <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none text-[var(--club-accent-text)]" />
                      <span>{t('settings.logoProcessing')}</span>
                    </div>
                  ) : identityDraft.logoDataUrl ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={identityDraft.logoDataUrl}
                          alt={currentSave.club}
                          className="w-12 h-12 rounded-xl object-contain bg-[var(--app-surface)] border border-[var(--app-border)] p-1 shrink-0"
                        />
                        <div className="text-left min-w-0">
                          <div className="text-sm font-semibold text-[var(--app-text)]">
                            {isDragging ? t('settings.logoDropToReplace') : t('settings.logoUploaded')}
                          </div>
                          <div className="text-xs text-[var(--app-text-muted)]">
                            {t('settings.logoReplaceHint')}
                          </div>
                        </div>
                      </div>
                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <AppButton
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {t('settings.replaceBtn')}
                        </AppButton>
                        <AppButton
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            scheduleIdentitySave({ ...identityDraft, logoDataUrl: '' })
                          }
                          aria-label={t('settings.removeLogoAria')}
                        >
                          <Trash2 className="w-4 h-4 text-rose-500" />
                        </AppButton>
                      </div>
                    </div>
                  ) : (
                    <div className="py-2 flex flex-col items-center gap-1.5">
                      <Upload className="w-5 h-5 text-[var(--club-accent-text)]" />
                      <p className="text-sm font-semibold text-[var(--app-text)]">
                        {isDragging
                          ? t('settings.logoDropToUpload')
                          : t('settings.logoDropHint')}
                      </p>
                      <p className="text-xs text-[var(--app-text-muted)]">
                        {t('settings.logoFormatsHint')}
                      </p>
                    </div>
                  )}
                </div>
                {logoError && (
                  <p className="text-xs text-rose-500 font-medium">{logoError}</p>
                )}
              </div>

              {/* Colors */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('settings.paletteTitle')}
                  </span>
                  {identityDraft.logoDataUrl && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!identityDraft.logoDataUrl) return;
                        const { primary, secondary } = await extractDominantColorsFromLogo(
                          identityDraft.logoDataUrl,
                          t
                        );
                        setPrimaryDraft(primary);
                        setSecondaryDraft(secondary);
                        if (onUpdateClubColors) {
                          void onUpdateClubColors(primary, secondary);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--club-accent-text)] hover:underline cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>{t('settings.pickColorFromLogo')}</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="flex flex-col gap-1 text-xs text-[var(--app-text-secondary)]">
                    <span>{t('settings.colorPrimary')}</span>
                    <input
                      type="color"
                      value={primaryDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPrimaryDraft(val);
                        if (onUpdateClubColors) {
                          void onUpdateClubColors(val, secondaryDraft);
                        }
                      }}
                      className="w-full h-9 rounded-lg border border-[var(--app-border)] bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-[var(--app-text-secondary)]">
                    <span>{t('settings.colorSecondary')}</span>
                    <input
                      type="color"
                      value={secondaryDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSecondaryDraft(val);
                        if (onUpdateClubColors) {
                          void onUpdateClubColors(primaryDraft, val);
                        }
                      }}
                      className="w-full h-9 rounded-lg border border-[var(--app-border)] bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-[var(--app-text-secondary)]">
                    <span>{t('settings.colorAccent')}</span>
                    <input
                      type="color"
                      value={identityDraft.accentColor || primaryDraft}
                      onChange={(e) =>
                        scheduleIdentitySave({
                          ...identityDraft,
                          accentColor: e.target.value,
                        })
                      }
                      className="w-full h-9 rounded-lg border border-[var(--app-border)] bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Theme Vibe & Hero Pattern */}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-xs text-[var(--app-text-secondary)]">
                  <span className="font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('settings.themeVibeLabel')}
                  </span>
                  <select
                    value={identityDraft.theme || 'stadium'}
                    onChange={(e) =>
                      scheduleIdentitySave({
                        ...identityDraft,
                        theme: e.target.value as ClubThemeVibe,
                      })
                    }
                    className={`${APP_INPUT_CLS} !min-h-[38px] text-xs`}
                  >
                    <option value="stadium">{t('settings.themeStadiumNight')}</option>
                    <option value="broadcast">{t('settings.themeBroadcast')}</option>
                    <option value="classic">{t('settings.themeClassic')}</option>
                    <option value="minimal">{t('settings.themeMinimal')}</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1 text-xs text-[var(--app-text-secondary)]">
                  <span className="font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {t('settings.heroPatternLabel')}
                  </span>
                  <select
                    value={identityDraft.heroPattern || 'pitch'}
                    onChange={(e) =>
                      scheduleIdentitySave({
                        ...identityDraft,
                        heroPattern: e.target.value as ClubHeroPattern,
                      })
                    }
                    className={`${APP_INPUT_CLS} !min-h-[38px] text-xs`}
                  >
                    <option value="pitch">{t('settings.patternPitch')}</option>
                    <option value="stripes">{t('settings.patternStripes')}</option>
                    <option value="diagonal">{t('settings.patternDiagonal')}</option>
                    <option value="plain">{t('settings.patternPlain')}</option>
                  </select>
                </label>
              </div>

              {/* Club Details */}
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--app-text-muted)]">
                  {t('settings.identityDetailsTitle')}
                </div>
                <input
                  type="text"
                  value={identityDraft.stadium || ''}
                  onChange={(e) =>
                    scheduleIdentitySave({ ...identityDraft, stadium: e.target.value })
                  }
                  placeholder={t('settings.stadiumPlaceholder')}
                  className={`${APP_INPUT_CLS} !min-h-[38px] text-sm`}
                />
                <input
                  type="text"
                  value={identityDraft.nickname || ''}
                  onChange={(e) =>
                    scheduleIdentitySave({ ...identityDraft, nickname: e.target.value })
                  }
                  placeholder={t('settings.nicknamePlaceholder')}
                  className={`${APP_INPUT_CLS} !min-h-[38px] text-sm`}
                />
                <input
                  type="text"
                  value={identityDraft.motto || ''}
                  onChange={(e) =>
                    scheduleIdentitySave({ ...identityDraft, motto: e.target.value })
                  }
                  placeholder={t('settings.mottoPlaceholder')}
                  className={`${APP_INPUT_CLS} !min-h-[38px] text-sm`}
                />
                <input
                  type="text"
                  value={identityDraft.founded || ''}
                  onChange={(e) =>
                    scheduleIdentitySave({ ...identityDraft, founded: e.target.value })
                  }
                  placeholder={t('settings.foundedPlaceholder')}
                  className={`${APP_INPUT_CLS} !min-h-[38px] text-sm`}
                />
              </div>

              <AppButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const reset: ClubIdentity = {
                    logoDataUrl: '',
                    accentColor: '',
                    theme: 'stadium',
                    stadium: '',
                    nickname: '',
                    motto: '',
                    founded: '',
                    heroPattern: 'pitch',
                  };
                  setPrimaryDraft('#10b981');
                  setSecondaryDraft('#0ea5e9');
                  if (onUpdateClubColors) void onUpdateClubColors('#10b981', '#0ea5e9');
                  scheduleIdentitySave(reset);
                }}
                className="w-full justify-center"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('settings.resetToDefault')}</span>
              </AppButton>
            </div>
          ) : (
            <>
              {/* 1. Fitur Karier */}
          <section aria-labelledby="settings-fitur-karier" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-fitur-karier"
                className="text-xs font-extrabold uppercase tracking-wider text-[var(--app-text-muted)]"
              >
                {t('settings.careerFeatures')}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSetAll(true)}
                  className="text-xs font-semibold text-[var(--club-accent-text)] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {t('settings.enableAll')}
                </button>
                <span className="text-xs text-[var(--app-text-muted)]">·</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDisableAll(true)}
                  className="text-xs font-semibold text-[var(--app-text-secondary)] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {t('settings.disableAll')}
                </button>
              </div>
            </div>

            {confirmDisableAll && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2 text-sm">
                <p className="text-[var(--app-text)]">
                  {t('settings.disableAllConfirm')}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <AppButton
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmDisableAll(false)}
                    disabled={busy}
                  >
                    {t('common.cancel')}
                  </AppButton>
                  <AppButton
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => handleSetAll(false)}
                    disabled={busy}
                  >
                    {t('settings.disableAllConfirmBtn')}
                  </AppButton>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {FEATURE_GROUPS.map(({ group, groupKey, items }) => (
                <div key={group} className="space-y-1.5">
                  <div className="text-xs font-bold text-[var(--app-text-secondary)]">
                    {t(groupKey)}
                  </div>
                  <div className="space-y-1.5">
                    {items.map(({ key, labelKey }) => {
                      const active = isFeatureEnabled(currentSave, key);
                      return (
                        <button
                          key={key}
                          type="button"
                          role="switch"
                          aria-checked={active}
                          disabled={busy}
                          onClick={() => handleToggle(key, active)}
                          className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                            active
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--app-text)]'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                          }`}
                        >
                          <span className="text-sm font-semibold truncate">{t(labelKey)}</span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-semibold">
                              {active ? t('common.active') : t('common.inactive')}
                            </span>
                            <span
                              className={`w-9 h-5 rounded-full p-0.5 transition-colors ${
                                active ? 'bg-[var(--club-primary)]' : 'bg-[var(--app-border-strong)]'
                              }`}
                            >
                              <span
                                className={`block w-4 h-4 rounded-full bg-white transition-transform motion-reduce:transition-none ${
                                  active ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2. Save */}
          <section aria-labelledby="settings-save" className="space-y-3 pt-4 border-t border-[var(--app-border)]">
            <h3
              id="settings-save"
              className="text-xs font-extrabold uppercase tracking-wider text-[var(--app-text-muted)]"
            >
              {t('settings.saveSection')}
            </h3>

            {isRenaming ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={renameVal}
                  onChange={(e) => setRenameVal(e.target.value)}
                  className={`${APP_INPUT_CLS} !min-h-[38px] text-sm`}
                  autoFocus
                />
                <AppButton
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={busy || !renameVal.trim()}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onRenameSave(currentSave.id, renameVal.trim());
                      setIsRenaming(false);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Check className="w-4 h-4" />
                </AppButton>
                <AppButton
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsRenaming(false)}
                >
                  <X className="w-4 h-4" />
                </AppButton>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--app-text)] truncate">
                    {currentSave.name || currentSave.club}
                  </div>
                  <div className="text-xs text-[var(--app-text-muted)] truncate">
                    {currentSave.club} · {currentSave.league}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRenaming(true)}
                  aria-label={t('settings.renameSaveAria')}
                  className="p-2 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}

            <AppButton
              type="button"
              variant="outline"
              onClick={() => {
                onClose();
                onOpenSaveSelector();
              }}
              className="w-full justify-center"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{t('settings.switchSave')}</span>
            </AppButton>
          </section>

          {/* 3. Tampilan */}
          <section aria-labelledby="settings-tampilan" className="space-y-3 pt-4 border-t border-[var(--app-border)]">
            <h3
              id="settings-tampilan"
              className="text-xs font-extrabold uppercase tracking-wider text-[var(--app-text-muted)]"
            >
              {t('settings.appearance')}
            </h3>
            <button
              type="button"
              onClick={toggleThemeMode}
              className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--app-text)]">
                {themeMode === 'dark' ? (
                  <Moon className="w-4 h-4 text-sky-400" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
                <span>{themeMode === 'dark' ? t('settings.darkMode') : t('settings.lightMode')}</span>
              </span>
              <span className="text-xs font-semibold text-[var(--club-accent-text)]">
                {t('settings.change')}
              </span>
            </button>
          </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
