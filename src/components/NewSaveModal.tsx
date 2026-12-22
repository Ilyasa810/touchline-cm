import React, { useState, useEffect } from 'react';
import {
  DEFAULT_ENABLED_FEATURES,
  EnabledFeatureKey,
  EnabledFeatures,
  GameEdition,
  League,
  CareerSave,
  Season,
} from '../types';
import { LEAGUES, DEFAULT_CLUBS } from '../data/leagues';
import { useT } from '../context/LanguageContext';
import { createCareerSave, getCustomClubs, addCustomClub } from '../services/db';
import {
  Plus,
  AlertCircle,
  Shield,
  Check,
  Handshake,
  Utensils,
  Dumbbell,
  Stethoscope,
  Globe,
  Target,
  Briefcase,
  CalendarDays,
} from 'lucide-react';
import {
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AppButton,
  ResponsiveModal,
} from './ui/DesignSystem';

interface NewSaveModalProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (save: CareerSave, season: Season) => void;
}

export const NewSaveModal: React.FC<NewSaveModalProps> = ({
  userId,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const t = useT();
  const [name, setName] = useState('');
  const [gameEdition, setGameEdition] = useState<GameEdition>('FC27');
  const [league, setLeague] = useState<League>('Premier League');
  const [club, setClub] = useState('');
  const [initialSeason, setInitialSeason] = useState('26/27');
  const [enabledFeatures, setEnabledFeatures] = useState<EnabledFeatures>({
    ...DEFAULT_ENABLED_FEATURES,
  });

  const [customClubsList, setCustomClubsList] = useState<string[]>([]);
  const [showAddCustomClub, setShowAddCustomClub] = useState(false);
  const [newCustomClubName, setNewCustomClubName] = useState('');
  const [, setLoadingCustomClubs] = useState(false);

  const [manualLeagueName, setManualLeagueName] = useState('');
  const [showAddManualLeague, setShowAddManualLeague] = useState(false);
  const [manualLeagueError, setManualLeagueError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const loadCustom = async () => {
      setLoadingCustomClubs(true);
      try {
        const clubs = await getCustomClubs(userId, league);
        setCustomClubsList(clubs.map((c) => c.clubName));
      } catch (err) {
        console.warn('Gagal memuat klub kustom:', err);
      } finally {
        setLoadingCustomClubs(false);
      }
    };
    loadCustom();
  }, [league, userId, isOpen]);

  const allClubs = [
    ...(DEFAULT_CLUBS[league] || []),
    ...customClubsList.filter((c) => !DEFAULT_CLUBS[league]?.includes(c)),
  ];

  const isManualLeague = !LEAGUES.includes(league);

  useEffect(() => {
    if (allClubs.length > 0 && (!club || !allClubs.includes(club))) {
      setClub(allClubs[0]);
    }
  }, [league, customClubsList]);

  if (!isOpen) return null;

  const handleAddCustomClubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomClubName.trim()) return;
    try {
      const added = await addCustomClub(userId, league, newCustomClubName.trim());
      setCustomClubsList((prev) => [...prev, added.clubName]);
      setClub(added.clubName);
      setNewCustomClubName('');
      setShowAddCustomClub(false);
    } catch {
      setError(t('newSave.errAddCustomClub'));
    }
  };

  const handleAddManualLeagueSubmit = () => {
    const trimmed = manualLeagueName.trim();
    setManualLeagueError(null);
    if (!trimmed) {
      setManualLeagueError(t('newSave.errManualLeagueRequired'));
      return;
    }
    if (trimmed.length > 60) {
      setManualLeagueError(t('newSave.errManualLeagueTooLong'));
      return;
    }
    if (LEAGUES.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      setManualLeagueError(t('newSave.errManualLeagueDuplicate', { name: trimmed }));
      return;
    }
    setLeague(trimmed);
    setClub('');
    setManualLeagueName('');
    setShowAddManualLeague(false);
  };

  const handleCreateSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError(t('newSave.errNameRequired'));
      return;
    }
    if (!club.trim()) {
      setError(t('newSave.errClubRequired'));
      return;
    }
    if (!initialSeason.trim()) {
      setError(t('newSave.errSeasonRequired'));
      return;
    }

    setSaving(true);
    try {
      const result = await createCareerSave(userId, {
        name,
        gameEdition,
        league,
        club,
        initialSeason,
        enabledFeatures,
      });
      onSuccess(result.save, result.season);
      onClose();
    } catch {
      setError(t('newSave.errCreateFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={saving}
      maxWidthClass="md:max-w-xl"
      title={t('newSave.title')}
      subtitle={t('newSave.subtitle')}
      icon={
        <div className="w-9 h-9 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center">
          <Shield className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <AppButton
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {t('common.cancel')}
          </AppButton>
          <AppButton
            type="submit"
            form="new-save-modal-form"
            variant="primary"
            disabled={saving}
            className="w-full sm:w-auto"
          >
            {saving ? t('newSave.creating') : t('newSave.createBtn')}
          </AppButton>
        </div>
      }
    >
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      <form id="new-save-modal-form" onSubmit={handleCreateSave} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('newSave.stepName')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('newSave.namePlaceholder')}
              className={APP_INPUT_CLS}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('newSave.stepGameEdition')}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setGameEdition('FC27')}
                className={`min-h-[56px] flex flex-col items-center justify-center p-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                  gameEdition === 'FC27'
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
                }`}
              >
                <span className="text-base font-bold">FC27</span>
                <span className="text-xs font-medium mt-0.5">{t('common.active')}</span>
              </button>

              <div className="flex flex-col items-center justify-center p-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] opacity-45 cursor-not-allowed select-none">
                <span className="text-base font-bold text-[var(--app-text-muted)]">FC26</span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mt-0.5">
                  {t('newSave.comingSoon')}
                </span>
              </div>

              <div className="flex flex-col items-center justify-center p-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] opacity-45 cursor-not-allowed select-none">
                <span className="text-base font-bold text-[var(--app-text-muted)]">FC25</span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mt-0.5">
                  {t('newSave.comingSoon')}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('newSave.stepLeague')}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LEAGUES.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLeague(l)}
                  className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs sm:text-sm font-medium text-left transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                    league === l
                      ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)] font-bold'
                      : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
                  }`}
                >
                  <span className="truncate">{l}</span>
                  {league === l && <Check className="w-4 h-4 shrink-0" />}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowAddManualLeague(!showAddManualLeague)}
                className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs sm:text-sm font-medium text-left transition-colors cursor-pointer flex items-center justify-between gap-1 ${
                  showAddManualLeague
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)] font-bold'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-surface-hover)]'
                }`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('newSave.addManualLeague')}</span>
              </button>
            </div>
          </div>

          {showAddManualLeague && (
            <div className="mb-3 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--club-primary-border)] flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                value={manualLeagueName}
                onChange={(e) => setManualLeagueName(e.target.value)}
                placeholder={t('newSave.manualLeaguePlaceholder')}
                className={`${APP_INPUT_CLS} flex-1`}
              />
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                onClick={handleAddManualLeagueSubmit}
              >
                {t('common.save')}
              </AppButton>
              <AppButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowAddManualLeague(false)}
              >
                {t('common.cancel')}
              </AppButton>
            </div>
          )}

          {manualLeagueError && (
            <div className="mt-1 p-2 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs sm:text-sm">
              {manualLeagueError}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider">
                {t('newSave.stepClub', { league })}
              </label>
              <button
                type="button"
                onClick={() => setShowAddCustomClub(!showAddCustomClub)}
                className="text-xs text-[var(--club-accent-text)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('newSave.addCustomClub')}</span>
              </button>
            </div>

            {showAddCustomClub && (
              <div className="mb-3 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--club-primary-border)] flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  value={newCustomClubName}
                  onChange={(e) => setNewCustomClubName(e.target.value)}
                  placeholder={t('newSave.customClubPlaceholder')}
                  className={`${APP_INPUT_CLS} flex-1`}
                />
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleAddCustomClubSubmit}
                >
                  {t('common.save')}
                </AppButton>
                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddCustomClub(false)}
                >
                  {t('common.cancel')}
                </AppButton>
              </div>
            )}

            <select
              value={club}
              onChange={(e) => setClub(e.target.value)}
              className={`${APP_SELECT_CLS} w-full`}
            >
              {allClubs.map((c) => (
                <option key={c} value={c}>
                  {c} {customClubsList.includes(c) ? t('newSave.customTag') : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1.5">
              {t('newSave.stepInitialSeason')}
            </label>
            <input
              type="text"
              value={initialSeason}
              onChange={(e) => setInitialSeason(e.target.value)}
              placeholder={t('newSave.seasonPlaceholder')}
              className={`${APP_INPUT_CLS} tabular-nums`}
              required
            />
            <p className="text-xs text-[var(--app-text-muted)] mt-1">
              {t('newSave.seasonHelp')}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-2">
              {t('newSave.stepOptionalFeatures')}
            </label>
            <div className="space-y-3">
              {(
                [
                  {
                    group: t('navGroups.facilities'),
                    items: [
                      {
                        key: 'nutritionist' as EnabledFeatureKey,
                        label: t('nav.nutritionist'),
                        desc: t('newSave.descNutritionist'),
                        Icon: Utensils,
                      },
                      {
                        key: 'trainingCenter' as EnabledFeatureKey,
                        label: t('nav.trainingCenter'),
                        desc: t('newSave.descTrainingCenter'),
                        Icon: Dumbbell,
                      },
                      {
                        key: 'medicalCenter' as EnabledFeatureKey,
                        label: t('nav.medicalCenter'),
                        desc: t('newSave.descMedicalCenter'),
                        Icon: Stethoscope,
                      },
                    ],
                  },
                  {
                    group: t('newSave.groupClubTournament'),
                    items: [
                      {
                        key: 'affiliateClub' as EnabledFeatureKey,
                        label: t('nav.affiliate'),
                        desc: t('newSave.descAffiliateClub'),
                        Icon: Handshake,
                      },
                      {
                        key: 'worldTour' as EnabledFeatureKey,
                        label: t('nav.worldTour'),
                        desc: t('newSave.descWorldTour'),
                        Icon: Globe,
                      },
                      {
                        key: 'timeline' as EnabledFeatureKey,
                        label: t('nav.timeline'),
                        desc: t('newSave.descTimeline'),
                        Icon: CalendarDays,
                      },
                    ],
                  },
                  {
                    group: t('navGroups.objectives'),
                    items: [
                      {
                        key: 'ownerObjectives' as EnabledFeatureKey,
                        label: t('nav.ownerObjectives'),
                        desc: t('newSave.descOwnerObjectives'),
                        Icon: Target,
                      },
                      {
                        key: 'managerObjectives' as EnabledFeatureKey,
                        label: t('nav.assistantObjectives'),
                        desc: t('newSave.descManagerObjectives'),
                        Icon: Briefcase,
                      },
                    ],
                  },
                ] as const
              ).map(({ group, items }) => (
                <div key={group} className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-muted)] px-1">
                    {group}
                  </div>
                  <div className="space-y-1.5">
                    {items.map(({ key, label, desc, Icon }) => {
                      const active = enabledFeatures[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          role="switch"
                          aria-checked={active}
                          onClick={() =>
                            setEnabledFeatures((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                          className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)]'
                              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] opacity-75'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active ? 'text-[var(--club-accent-text)]' : 'text-[var(--app-text-muted)]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[var(--app-text)] leading-tight">
                                {label}
                              </div>
                              <div className="text-xs text-[var(--app-text-muted)] truncate">
                                {desc}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                              active ? 'bg-[var(--club-primary)]' : 'bg-[var(--app-border-strong)]'
                            }`}
                          >
                            <span
                              className={`block w-4 h-4 rounded-full bg-white transition-transform motion-reduce:transition-none ${
                                active ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
      </form>
    </ResponsiveModal>
  );
};
