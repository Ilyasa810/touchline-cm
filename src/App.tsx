/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  lazy,
  Suspense,
} from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LanguageProvider, useT } from './context/LanguageContext';
import { AuthScreen } from './components/AuthScreen';
import { Header } from './components/Header';
import { SidebarNav } from './components/SidebarNav';
import { BerandaView, BerandaNavigateOptions } from './components/BerandaView';
import { SquadView } from './components/SquadView';
import { RegistrationView } from './components/RegistrationView';
import { NewSaveModal } from './components/NewSaveModal';
import { NewSeasonModal } from './components/NewSeasonModal';
import { RulesEditorModal } from './components/RulesEditorModal';
import { PlayerModal } from './components/PlayerModal';
import { ConfirmModal } from './components/ConfirmModal';
import { EmptySavesView } from './components/EmptySavesView';
import { SaveSelectorView } from './components/SaveSelectorView';
import { SettingsDrawer } from './components/SettingsDrawer';
import { CsvImportModal } from './components/CsvImportModal';
import { UnexpectedEventPopupModal } from './components/UnexpectedEventPopupModal';

const AffiliateClubView = lazy(() =>
  import('./components/AffiliateClubView').then((m) => ({
    default: m.AffiliateClubView,
  }))
);
const YouthCategoryView = lazy(() =>
  import('./components/YouthCategoryView').then((m) => ({
    default: m.YouthCategoryView,
  }))
);
const ClubHistoryView = lazy(() =>
  import('./components/ClubHistoryView').then((m) => ({
    default: m.ClubHistoryView,
  }))
);
const WorldTourView = lazy(() =>
  import('./components/WorldTourView').then((m) => ({
    default: m.WorldTourView,
  }))
);
const NutritionistView = lazy(() =>
  import('./components/NutritionistView').then((m) => ({
    default: m.NutritionistView,
  }))
);
const TrainingCenterView = lazy(() =>
  import('./components/TrainingCenterView').then((m) => ({
    default: m.TrainingCenterView,
  }))
);
const MedicalCenterView = lazy(() =>
  import('./components/MedicalCenterView').then((m) => ({
    default: m.MedicalCenterView,
  }))
);
const OwnerObjectivesView = lazy(() =>
  import('./components/OwnerObjectivesView').then((m) => ({
    default: m.OwnerObjectivesView,
  }))
);
const AssistantObjectivesView = lazy(() =>
  import('./components/AssistantObjectivesView').then((m) => ({
    default: m.AssistantObjectivesView,
  }))
);
const EventInboxView = lazy(() =>
  import('./components/EventInboxView').then((m) => ({
    default: m.EventInboxView,
  }))
);
const UnexpectedEventsView = lazy(() =>
  import('./components/UnexpectedEventsView').then((m) => ({
    default: m.UnexpectedEventsView,
  }))
);
import {
  CareerSave,
  ClubIdentity,
  DEFAULT_ENABLED_FEATURES,
  EnabledFeatureKey,
  EnabledFeatures,
  isFeatureEnabled,
  Season,
  Player,
  PlayerPosition,
  PlayerCategory,
  PlayerStatus,
  LeagueRules,
  EuropeanRegistrationSeasonData,
  EventInboxData,
  EventInboxItem,
  UnexpectedEventsData,
  ClubProfileSubTab,
} from './types';
import {
  getUserSaves,
  getUserActiveSaveId,
  setUserActiveSaveId,
  renameCareerSave,
  updateSaveEnabledFeatures,
  updateSaveIdentity,
  deleteCareerSave,
  getSaveSeasons,
  getSeasonPlayers,
  addPlayer,
  updatePlayer,
  deletePlayer,
  togglePlayerRegistration,
  batchSetRegistration,
  togglePlayerEuropeanRegistration,
  batchSetEuropeanRegistration,
  batchUpdateEuropeanRegistrationMap,
  updateSeasonEuropeanRegistration,
  updateSaveCurrentSeason,
  updateSaveClubColors,
  updateSeasonAgeReferenceDate,
  updateSaveU21AgeLimit,
  updateSaveAcademyMinPromotionAge,
  getEventInbox,
  saveEventInbox,
  sanitizeEventInboxData,
  getUnexpectedEvents,
  saveUnexpectedEvents,
  sanitizeUnexpectedEventsData,
  ensureMedicalRecordFromUnexpectedInjuryEvent,
  getTrainingCenter,
  saveTrainingCenter,
} from './services/db';
import { formatFirestoreError } from './lib/firebase';
import { getEffectiveAgeReferenceDate, isValidIsoDate } from './utils/age';
import { runEventEngineForDateAdvance } from './utils/eventEngine';
import { MainTabId } from './types/navigation';
import {
  AppButton,
  AppEmptyState,
  WorkspaceSkeleton,
} from './components/ui/DesignSystem';
import { Bell, Calendar, X } from 'lucide-react';

type RegistrationPath = 'DOMESTIC' | 'EUROPEAN';

const VALID_MAIN_TABS = new Set<MainTabId>([
  'HOME',
  'SQUAD',
  'REGISTRATION',
  'U21',
  'ACADEMY',
  'AFFILIATE',
  'NUTRITIONIST',
  'TRAINING_CENTER',
  'MEDICAL_CENTER',
  'OWNER_OBJECTIVES',
  'ASSISTANT_OBJECTIVES',
  'INBOX',
  'UNEXPECTED_EVENTS',
  'HISTORY',
  'WORLD_TOUR',
]);

const HASH_REGISTRATION_LIGA = '#registrasi-liga';
const HASH_REGISTRATION_EROPA = '#registrasi-eropa';
const HASH_LEGACY_HISTORY = '#sejarah-prestasi';
const HASH_CLUB_PROFILE = '#profil-klub';
const HASH_CLUB_SUMMARY = '#profil-klub-ringkasan';
const HASH_CLUB_FINANCE = '#profil-klub-keuangan';
const HASH_CLUB_HISTORY = '#profil-klub-sejarah';
const STORAGE_ACTIVE_TAB_KEY = 'eafc_active_main_tab';
const STORAGE_REG_PATH_KEY = 'eafc_registration_path';
const STORAGE_CLUB_PROFILE_SUBTAB_KEY = 'eafc_club_profile_subtab';

function isClubProfileHash(hash: string): boolean {
  return (
    hash === HASH_LEGACY_HISTORY ||
    hash === HASH_CLUB_PROFILE ||
    hash === HASH_CLUB_SUMMARY ||
    hash === HASH_CLUB_FINANCE ||
    hash === HASH_CLUB_HISTORY
  );
}

function readInitialActiveTab(): MainTabId {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === HASH_REGISTRATION_EROPA || hash === HASH_REGISTRATION_LIGA) {
      return 'REGISTRATION';
    }
    if (isClubProfileHash(hash)) {
      return 'HISTORY';
    }
    const stored = window.localStorage.getItem(STORAGE_ACTIVE_TAB_KEY);
    if (stored === 'CLUB_PROFILE') {
      return 'HISTORY';
    }
    if (stored && VALID_MAIN_TABS.has(stored as MainTabId)) {
      return stored as MainTabId;
    }
  } catch {
    // Ignore storage/location access issues inside restricted iframes
  }
  return 'HOME';
}

function readInitialRegistrationPath(): RegistrationPath {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === HASH_REGISTRATION_EROPA) {
      return 'EUROPEAN';
    }
    if (hash === HASH_REGISTRATION_LIGA) {
      return 'DOMESTIC';
    }
    const stored = window.localStorage.getItem(STORAGE_REG_PATH_KEY);
    if (stored === 'EUROPEAN' || stored === 'DOMESTIC') {
      return stored;
    }
  } catch {
    // Ignore storage/location access issues inside restricted iframes
  }
  return 'DOMESTIC';
}

function readInitialClubProfileSubTab(): ClubProfileSubTab {
  try {
    const hash = window.location.hash.toLowerCase();
    if (hash === HASH_LEGACY_HISTORY || hash === HASH_CLUB_HISTORY) {
      return 'HISTORY';
    }
    if (hash === HASH_CLUB_FINANCE) {
      return 'FINANCE';
    }
    if (hash === HASH_CLUB_SUMMARY || hash === HASH_CLUB_PROFILE) {
      return 'SUMMARY';
    }
    const stored = window.localStorage.getItem(STORAGE_CLUB_PROFILE_SUBTAB_KEY);
    if (stored === 'SUMMARY' || stored === 'FINANCE' || stored === 'HISTORY') {
      return stored;
    }
  } catch {
    // Ignore storage/location access issues inside restricted iframes
  }
  return 'SUMMARY';
}

const MainApp: React.FC = () => {
  const t = useT();
  const { user, isGuest, exitGuestMode, loading: authLoading } = useAuth();
  const { setActiveClubColors, showToast } = useTheme();
  const userId = user?.uid ?? (isGuest ? 'guest' : null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('eafc_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const handleToggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('eafc_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Saves & Seasons
  const [saves, setSaves] = useState<CareerSave[]>([]);
  const [currentSave, setCurrentSave] = useState<CareerSave | null>(null);
  const [showSaveSelector, setShowSaveSelector] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [savesError, setSavesError] = useState<string | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [eventInboxData, setEventInboxData] = useState<EventInboxData | null>(null);
  const unreadInboxCount = useMemo(
    () => (eventInboxData?.events || []).filter((e) => e.status === 'UNREAD').length,
    [eventInboxData?.events]
  );
  const [unexpectedEventsData, setUnexpectedEventsData] =
    useState<UnexpectedEventsData | null>(null);
  const pendingUnexpectedTaskCount = useMemo(
    () =>
      (unexpectedEventsData?.tasks || []).filter((t) => t.status === 'PENDING')
        .length,
    [unexpectedEventsData?.tasks]
  );
  const unacknowledgedUnexpectedEvents = useMemo(() => {
    return (unexpectedEventsData?.events || [])
      .filter((ev) => !ev.acknowledgedInPopup)
      .sort((a, b) => {
        const dc = (a.gameDate || '').localeCompare(b.gameDate || '');
        if (dc !== 0) return dc;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      });
  }, [unexpectedEventsData?.events]);
  const [unexpectedPopupBusy, setUnexpectedPopupBusy] = useState(false);
  const [unexpectedPopupError, setUnexpectedPopupError] = useState<string | null>(
    null
  );
  const [isInboxPopoverOpen, setIsInboxPopoverOpen] = useState(false);
  const [quickInboxBusy, setQuickInboxBusy] = useState(false);
  const [quickInboxError, setQuickInboxError] = useState<string | null>(null);
  const [inboxPulse, setInboxPulse] = useState(false);
  const [eventToast, setEventToast] = useState<{ count: number; closing?: boolean } | null>(null);
  const [currentGameDate, setCurrentGameDate] = useState<string>('');
  const [dateSyncVersion, setDateSyncVersion] = useState(0);
  const [gameDateBusy, setGameDateBusy] = useState(false);
  const [gameDateError, setGameDateError] = useState<string | null>(null);
  const gameDateLockRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const toastExitTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const currentSaveId = currentSave?.id ?? null;
  const currentSeasonId = currentSeason?.id ?? null;
  const preferredSeasonIdRef = useRef<string | undefined>(
    currentSave?.currentSeasonId
  );
  preferredSeasonIdRef.current = currentSave?.currentSeasonId;

  // Navigation tab, Registration sub-tab & Club Profile sub-tab (resilient across remounts, season switches, and refreshes)
  const [activeTab, setActiveTab] = useState<MainTabId>(readInitialActiveTab);
  const [registrationPath, setRegistrationPath] = useState<RegistrationPath>(
    readInitialRegistrationPath
  );
  const [clubProfileSubTab, setClubProfileSubTab] =
    useState<ClubProfileSubTab>(readInitialClubProfileSubTab);
  const [financeRefreshKey, setFinanceRefreshKey] = useState(0);

  // Sync navigation state to localStorage, URL hash, & document.title
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_ACTIVE_TAB_KEY, activeTab);
      window.localStorage.setItem(STORAGE_REG_PATH_KEY, registrationPath);
      window.localStorage.setItem(
        STORAGE_CLUB_PROFILE_SUBTAB_KEY,
        clubProfileSubTab
      );
    } catch {
      // Ignore storage errors
    }

    try {
      const currentHash = window.location.hash.toLowerCase();
      if (activeTab === 'REGISTRATION') {
        const targetHash =
          registrationPath === 'EUROPEAN'
            ? HASH_REGISTRATION_EROPA
            : HASH_REGISTRATION_LIGA;
        if (currentHash !== targetHash) {
          try {
            window.history.replaceState(null, '', targetHash);
          } catch {
            window.location.hash = targetHash;
          }
        }
      } else if (activeTab === 'HISTORY') {
        const targetHash =
          clubProfileSubTab === 'FINANCE'
            ? HASH_CLUB_FINANCE
            : clubProfileSubTab === 'HISTORY'
              ? HASH_CLUB_HISTORY
              : HASH_CLUB_SUMMARY;
        if (currentHash !== targetHash && currentHash !== HASH_LEGACY_HISTORY) {
          try {
            window.history.replaceState(null, '', targetHash);
          } catch {
            window.location.hash = targetHash;
          }
        }
      } else if (
        currentHash === HASH_REGISTRATION_LIGA ||
        currentHash === HASH_REGISTRATION_EROPA ||
        isClubProfileHash(currentHash)
      ) {
        try {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
        } catch {
          window.location.hash = '';
        }
      }
    } catch {
      // Ignore hash errors
    }

    if (activeTab === 'HISTORY') {
      document.title = `${t('clubProfile.title')} - EA FC Career Companion`;
    } else {
      document.title = 'EA FC Career Companion';
    }
  }, [activeTab, registrationPath, clubProfileSubTab, t]);

  // Listen to browser hashchange (e.g. direct navigation, legacy bookmark, or back/forward)
  useEffect(() => {
    const handleHashChange = () => {
      try {
        const hash = window.location.hash.toLowerCase();
        if (hash === HASH_REGISTRATION_EROPA) {
          setActiveTab('REGISTRATION');
          setRegistrationPath('EUROPEAN');
        } else if (hash === HASH_REGISTRATION_LIGA) {
          setActiveTab('REGISTRATION');
          setRegistrationPath('DOMESTIC');
        } else if (hash === HASH_LEGACY_HISTORY || hash === HASH_CLUB_HISTORY) {
          setActiveTab('HISTORY');
          setClubProfileSubTab('HISTORY');
        } else if (hash === HASH_CLUB_FINANCE) {
          setActiveTab('HISTORY');
          setClubProfileSubTab('FINANCE');
        } else if (hash === HASH_CLUB_SUMMARY || hash === HASH_CLUB_PROFILE) {
          setActiveTab('HISTORY');
          setClubProfileSubTab('SUMMARY');
        }
      } catch {
        // Ignore hash read errors
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Loading & error states
  const [loadingData, setLoadingData] = useState(false);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [loadedPlayersSeasonId, setLoadedPlayersSeasonId] = useState<
    string | null
  >(null);
  const playersLoadCounterRef = useRef(0);

  // Modals state
  const [isNewSaveOpen, setIsNewSaveOpen] = useState(false);
  const [isNewSeasonOpen, setIsNewSeasonOpen] = useState(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  const [isPlayerModalOpen, setIsPlayerModalOpen] = useState(false);
  const [playerModalCategory, setPlayerModalCategory] = useState<PlayerCategory>('FIRST_TEAM');
  const [playerModalLockAcademy, setPlayerModalLockAcademy] = useState(false);
  const [playerToEdit, setPlayerToEdit] = useState<Player | null>(null);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);

  // Confirm delete dialog
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    playerId: string;
    playerName: string;
  }>({ isOpen: false, playerId: '', playerName: '' });

  // 1. Fetch saves on login (keyed by stable userId, not user object reference)
  const loadUserSaves = useCallback(async () => {
    if (!userId) return;
    setLoadingData(true);
    setSavesError(null);
    try {
      const [userSaves, remoteActiveId] = await Promise.all([
        getUserSaves(userId),
        getUserActiveSaveId(userId),
      ]);
      setSaves(userSaves);
      if (userSaves.length > 0) {
        let localSavedId: string | null = null;
        try {
          localSavedId = window.localStorage.getItem(`eafc_active_save_id_${userId}`);
        } catch {
          // Ignore storage errors
        }
        const preferredId = localSavedId || remoteActiveId;
        const matched = preferredId
          ? userSaves.find((s) => s.id === preferredId)
          : undefined;
        if (matched) {
          setCurrentSave(matched);
          setShowSaveSelector(false);
          try {
            window.localStorage.setItem(`eafc_active_save_id_${userId}`, matched.id);
          } catch {
            // Ignore storage errors
          }
        } else {
          setCurrentSave(null);
          setShowSaveSelector(true);
        }
      } else {
        setCurrentSave(null);
        setShowSaveSelector(false);
        setSeasons([]);
        setCurrentSeason(null);
        setPlayers([]);
        setLoadedPlayersSeasonId(null);
        setEventInboxData(null);
        setUnexpectedEventsData(null);
      }
    } catch (err) {
      console.error('Gagal memuat save:', err);
      const msg = 'Gagal memuat daftar save dari Firestore. Periksa koneksi Anda.';
      setSavesError(msg);
      showToast(msg, 'error');
    } finally {
      setLoadingData(false);
    }
  }, [userId, showToast]);

  useEffect(() => {
    if (userId) {
      loadUserSaves();
    } else {
      setSaves([]);
      setCurrentSave(null);
      setShowSaveSelector(false);
      setSeasons([]);
      setCurrentSeason(null);
      setPlayers([]);
      setLoadedPlayersSeasonId(null);
      setEventInboxData(null);
      setUnexpectedEventsData(null);
    }
  }, [userId, loadUserSaves]);

  // 2. Fetch seasons ONLY when currentSaveId or userId changes
  const loadSaveSeasons = useCallback(
    async (saveId: string) => {
      if (!userId) return;
      try {
        const fetchedSeasons = await getSaveSeasons(saveId, userId);
        setSeasons(fetchedSeasons);

        if (fetchedSeasons.length > 0) {
          const preferredSeasonId = preferredSeasonIdRef.current;
          setCurrentSeason((prev) => {
            if (prev && fetchedSeasons.some((s) => s.id === prev.id)) {
              return (
                fetchedSeasons.find((s) => s.id === prev.id) ||
                fetchedSeasons[fetchedSeasons.length - 1]
              );
            }
            return (
              fetchedSeasons.find((s) => s.id === preferredSeasonId) ||
              fetchedSeasons[fetchedSeasons.length - 1]
            );
          });
        } else {
          setCurrentSeason(null);
          setPlayers([]);
          setLoadedPlayersSeasonId(null);
        }
      } catch (err) {
        console.error('Gagal memuat musim:', err);
      }
    },
    [userId]
  );

  const refreshEventInbox = useCallback(
    async (saveId: string) => {
      if (!saveId || !userId) {
        setEventInboxData(null);
        return;
      }
      try {
        const inbox = await getEventInbox(saveId);
        if (inbox) {
          setEventInboxData(
            sanitizeEventInboxData(saveId, inbox.userId || userId, inbox)
          );
        } else {
          setEventInboxData(sanitizeEventInboxData(saveId, userId, {}));
        }
      } catch (err) {
        console.warn('Gagal memuat kotak masuk:', err);
      }
    },
    [userId]
  );

  const refreshUnexpectedEvents = useCallback(
    async (saveId: string) => {
      if (!saveId || !userId) {
        setUnexpectedEventsData(null);
        return;
      }
      try {
        const fetched = await getUnexpectedEvents(saveId);
        if (fetched) {
          setUnexpectedEventsData(
            sanitizeUnexpectedEventsData(saveId, fetched.userId || userId, fetched)
          );
        } else {
          setUnexpectedEventsData(sanitizeUnexpectedEventsData(saveId, userId, {}));
        }
      } catch (err) {
        console.warn('Gagal memuat kejadian tak terduga:', err);
      }
    },
    [userId]
  );

  const fallbackGameDate = useMemo(
    () => getEffectiveAgeReferenceDate(currentSeason),
    [currentSeason]
  );

  const refreshGameDate = useCallback(
    async (saveId: string, fallback: string) => {
      if (!saveId || !userId) {
        setCurrentGameDate('');
        return;
      }
      try {
        const tc = await getTrainingCenter(saveId);
        const tcDate = (tc?.settings?.currentGameDate || '').trim();
        setCurrentGameDate(isValidIsoDate(tcDate) ? tcDate : fallback);
      } catch (err) {
        console.warn('Gagal memuat tanggal game:', err);
        setCurrentGameDate((prev) => prev || fallback);
      }
    },
    [userId]
  );

  useEffect(() => {
    setIsInboxPopoverOpen(false);
    setQuickInboxError(null);
    setUnexpectedPopupError(null);
    setGameDateError(null);
    setEventToast(null);
    setInboxPulse(false);

    if (currentSaveId && userId) {
      loadSaveSeasons(currentSaveId);
      refreshEventInbox(currentSaveId);
      refreshUnexpectedEvents(currentSaveId);
    } else {
      setEventInboxData(null);
      setUnexpectedEventsData(null);
      setCurrentGameDate('');
    }
  }, [
    currentSaveId,
    userId,
    loadSaveSeasons,
    refreshEventInbox,
    refreshUnexpectedEvents,
  ]);

  useEffect(() => {
    if (currentSaveId && userId) {
      refreshGameDate(currentSaveId, fallbackGameDate);
    }
  }, [currentSaveId, userId, fallbackGameDate, refreshGameDate]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (toastExitTimerRef.current !== null) {
        window.clearTimeout(toastExitTimerRef.current);
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  const dismissEventToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (toastExitTimerRef.current !== null) {
      window.clearTimeout(toastExitTimerRef.current);
    }
    setEventToast((prev) => (prev ? { ...prev, closing: true } : null));
    toastExitTimerRef.current = window.setTimeout(() => {
      setEventToast(null);
      toastExitTimerRef.current = null;
    }, 180);
  }, []);

  const triggerNewEventFeedback = useCallback(
    (count: number) => {
      if (count <= 0) return;

      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (toastExitTimerRef.current !== null) {
        window.clearTimeout(toastExitTimerRef.current);
        toastExitTimerRef.current = null;
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }

      setEventToast({ count, closing: false });
      toastTimerRef.current = window.setTimeout(() => {
        dismissEventToast();
      }, 6000);

      setInboxPulse(true);
      pulseTimerRef.current = window.setTimeout(() => {
        setInboxPulse(false);
        pulseTimerRef.current = null;
      }, 3500);
    },
    [dismissEventToast]
  );

  const handleTrainingInboxUpdated = useCallback(
    (
      _unread: number,
      generatedCount?: number,
      inboxData?: EventInboxData,
      unexpectedData?: UnexpectedEventsData
    ) => {
      if (inboxData) {
        setEventInboxData(inboxData);
      } else if (currentSaveId) {
        refreshEventInbox(currentSaveId);
      }
      if (unexpectedData) {
        setUnexpectedEventsData(unexpectedData);
      } else if (currentSaveId) {
        refreshUnexpectedEvents(currentSaveId);
      }
      if ((generatedCount ?? 0) > 0) {
        triggerNewEventFeedback(generatedCount!);
      }
    },
    [currentSaveId, refreshEventInbox, refreshUnexpectedEvents, triggerNewEventFeedback]
  );

  const handleRefreshInboxFromChild = useCallback(() => {
    if (currentSaveId) {
      refreshEventInbox(currentSaveId);
      refreshUnexpectedEvents(currentSaveId);
    }
  }, [currentSaveId, refreshEventInbox, refreshUnexpectedEvents]);

  const handleGameDateSyncedFromChild = useCallback((newDate: string) => {
    const clean = (newDate || '').trim();
    if (!isValidIsoDate(clean)) return;
    setCurrentGameDate(clean);
    setDateSyncVersion((v) => v + 1);
  }, []);

  const handleChangeGameDate = useCallback(
    async (newIsoDate: string): Promise<boolean> => {
      if (!currentSave || !currentSeason || !userId) return false;
      const cleanNewDate = (newIsoDate || '').trim();
      if (!isValidIsoDate(cleanNewDate)) return false;
      if (gameDateLockRef.current) return false;

      gameDateLockRef.current = true;
      setGameDateBusy(true);
      setGameDateError(null);
      try {
        const fetchedTc = await getTrainingCenter(currentSave.id);
        const tcPrev = (fetchedTc?.settings?.currentGameDate || '').trim();
        const prevDate = isValidIsoDate(tcPrev)
          ? tcPrev
          : isValidIsoDate(currentGameDate)
          ? currentGameDate.trim()
          : fallbackGameDate;

        await saveTrainingCenter(
          currentSave.id,
          userId,
          {
            ...(fetchedTc || {}),
            settings: {
              currency: fetchedTc?.settings?.currency || '€',
              onePlayerPerSlot: fetchedTc?.settings?.onePlayerPerSlot ?? true,
              attributeCap: fetchedTc?.settings?.attributeCap ?? null,
              currentGameDate: cleanNewDate,
            },
          },
          fallbackGameDate
        );

        setCurrentGameDate(cleanNewDate);
        setDateSyncVersion((v) => v + 1);

        if (prevDate && cleanNewDate > prevDate) {
          const res = await runEventEngineForDateAdvance({
            saveId: currentSave.id,
            userId,
            currentSave,
            saves: saves.length > 0 ? saves : [currentSave],
            currentSeason,
            seasons: seasons.length > 0 ? seasons : [currentSeason],
            players,
            previousGameDate: prevDate,
            newGameDate: cleanNewDate,
          });
          setEventInboxData(res.inboxData);
          if (res.unexpectedData) {
            setUnexpectedEventsData(res.unexpectedData);
          }
          if (res.generatedEvents.length > 0) {
            triggerNewEventFeedback(res.generatedEvents.length);
          }
        }
        return true;
      } catch (err) {
        setGameDateError(formatFirestoreError(err));
        return false;
      } finally {
        gameDateLockRef.current = false;
        setGameDateBusy(false);
      }
    },
    [
      currentSave,
      currentSeason,
      userId,
      currentGameDate,
      fallbackGameDate,
      saves,
      seasons,
      players,
      triggerNewEventFeedback,
    ]
  );

  const handleNavigateFromBeranda = useCallback(
    (tab: MainTabId, options?: BerandaNavigateOptions) => {
      if (options?.clubProfileSubTab) {
        setClubProfileSubTab(options.clubProfileSubTab);
      }
      setActiveTab(tab);
    },
    []
  );

  const handleAcknowledgeUnexpectedEvent = useCallback(
    async (eventId: string) => {
      if (!unexpectedEventsData || !currentSaveId || !userId) return;
      setUnexpectedPopupBusy(true);
      setUnexpectedPopupError(null);
      try {
        const targetEvent = unexpectedEventsData.events.find((ev) => ev.id === eventId);
        let syncedMedicalRecordId: string | null = null;
        if (targetEvent?.injuryDetails && targetEvent.targetPlayerId) {
          const medSyncRes = await ensureMedicalRecordFromUnexpectedInjuryEvent({
            saveId: currentSaveId,
            userId,
            seasonId: currentSeason?.id || '',
            seasonYear: currentSeason?.seasonYear || targetEvent.seasonYear,
            event: targetEvent,
            tasks: unexpectedEventsData.tasks,
            players,
          });
          syncedMedicalRecordId = medSyncRes.createdOrExistingRecordId;
        }

        const nextEvents = unexpectedEventsData.events.map((ev) =>
          ev.id === eventId
            ? {
                ...ev,
                acknowledgedInPopup: true,
                injuryDetails:
                  ev.injuryDetails && syncedMedicalRecordId
                    ? { ...ev.injuryDetails, syncedMedicalRecordId }
                    : ev.injuryDetails ?? null,
              }
            : ev
        );
        const nextTasks = syncedMedicalRecordId
          ? unexpectedEventsData.tasks.map((t) =>
              t.eventId === eventId && t.injuryDetails
                ? {
                    ...t,
                    injuryDetails: {
                      ...t.injuryDetails,
                      syncedMedicalRecordId,
                    },
                  }
                : t
            )
          : unexpectedEventsData.tasks;
        const saved = await saveUnexpectedEvents(currentSaveId, userId, {
          ...unexpectedEventsData,
          events: nextEvents,
          tasks: nextTasks,
        });
        setUnexpectedEventsData(saved);
      } catch (err) {
        setUnexpectedPopupError(formatFirestoreError(err));
      } finally {
        setUnexpectedPopupBusy(false);
      }
    },
    [unexpectedEventsData, currentSaveId, userId, currentSeason, players]
  );

  const handleEventInboxUnreadNoop = useCallback(() => {}, []);

  const handleQuickInboxSelectEvent = useCallback(
    async (item: EventInboxItem) => {
      setQuickInboxError(null);
      if (item.status === 'UNREAD' && currentSaveId && userId) {
        setQuickInboxBusy(true);
        try {
          const baseData =
            eventInboxData || sanitizeEventInboxData(currentSaveId, userId, {});
          const nextEvents = baseData.events.map((e) =>
            e.id === item.id ? { ...e, status: 'READ' as const } : e
          );
          const saved = await saveEventInbox(currentSaveId, userId, {
            ...baseData,
            events: nextEvents,
          });
          setEventInboxData(saved);
        } catch (err) {
          setQuickInboxError(formatFirestoreError(err));
        } finally {
          setQuickInboxBusy(false);
        }
      }
      setIsInboxPopoverOpen(false);
      setActiveTab(item.relatedTab === 'AFFILIATE_CLUB' ? 'AFFILIATE' : item.relatedTab);
    },
    [currentSaveId, userId, eventInboxData]
  );

  const handleQuickInboxMarkAllRead = useCallback(async () => {
    if (!eventInboxData || !currentSaveId || !userId || unreadInboxCount === 0) {
      return;
    }
    setQuickInboxBusy(true);
    setQuickInboxError(null);
    try {
      const nextEvents = eventInboxData.events.map((e) => ({
        ...e,
        status: 'READ' as const,
      }));
      const saved = await saveEventInbox(currentSaveId, userId, {
        ...eventInboxData,
        events: nextEvents,
      });
      setEventInboxData(saved);
    } catch (err) {
      setQuickInboxError(formatFirestoreError(err));
    } finally {
      setQuickInboxBusy(false);
    }
  }, [eventInboxData, currentSaveId, userId, unreadInboxCount]);

  // 3. Fetch players ONLY when currentSaveId, currentSeasonId, or userId changes
  const loadSeasonPlayers = useCallback(async () => {
    if (!currentSaveId || !currentSeasonId || !userId) return;
    const requestId = ++playersLoadCounterRef.current;
    setLoadingPlayers(true);
    try {
      const seasonPlayers = await getSeasonPlayers(
        currentSaveId,
        currentSeasonId,
        userId
      );
      if (playersLoadCounterRef.current === requestId) {
        setPlayers(seasonPlayers);
        setLoadedPlayersSeasonId(currentSeasonId);
      }
    } catch (err) {
      console.error('Gagal memuat pemain:', err);
    } finally {
      if (playersLoadCounterRef.current === requestId) {
        setLoadingPlayers(false);
      }
    }
  }, [currentSaveId, currentSeasonId, userId]);

  useEffect(() => {
    if (currentSaveId && currentSeasonId && userId) {
      loadSeasonPlayers();
    }
  }, [currentSaveId, currentSeasonId, userId, loadSeasonPlayers]);

  // Handler: Save selection
  const handleSelectSave = (save: CareerSave) => {
    setCurrentSave(save);
    setShowSaveSelector(false);
    if (userId) {
      try {
        window.localStorage.setItem(`eafc_active_save_id_${userId}`, save.id);
      } catch {
        // Ignore storage errors
      }
      void setUserActiveSaveId(userId, save.id);
    }
  };

  // Handler: Season selection (Rule 4: old season data remains intact & accessible)
  const handleSelectSeason = async (season: Season) => {
    setCurrentSeason(season);
    if (currentSave) {
      try {
        await updateSaveCurrentSeason(currentSave.id, season.id);
        setCurrentSave((prev) => (prev ? { ...prev, currentSeasonId: season.id } : null));
      } catch (e) {
        console.warn('Gagal memperbarui musim aktif:', e);
      }
    }
  };

  // Sync active save club colors into global ThemeContext
  useEffect(() => {
    setActiveClubColors(
      currentSave?.clubPrimaryColor,
      currentSave?.clubSecondaryColor
    );
  }, [
    currentSave?.id,
    currentSave?.clubPrimaryColor,
    currentSave?.clubSecondaryColor,
    setActiveClubColors,
  ]);

  // Handler: Update per-save club colors
  const handleUpdateSaveEnabledFeatures = useCallback(
    async (nextFeatures: EnabledFeatures) => {
      if (!currentSave) return;
      try {
        await updateSaveEnabledFeatures(currentSave.id, nextFeatures);
        const updatedSave: CareerSave = {
          ...currentSave,
          enabledFeatures: nextFeatures,
          updatedAt: new Date().toISOString(),
        };
        setCurrentSave(updatedSave);
        setSaves((prev) =>
          prev.map((s) => (s.id === updatedSave.id ? updatedSave : s))
        );
        showToast('Pengaturan fitur save berhasil disimpan.', 'success');
      } catch (err) {
        console.error('Gagal memperbarui fitur save:', err);
        showToast('Gagal menyimpan pengaturan fitur ke Firestore.', 'error');
      }
    },
    [currentSave, showToast]
  );

  useEffect(() => {
    if (!currentSave) return;
    const map: Partial<Record<MainTabId, EnabledFeatureKey>> = {
      AFFILIATE: 'affiliateClub',
      NUTRITIONIST: 'nutritionist',
      TRAINING_CENTER: 'trainingCenter',
      MEDICAL_CENTER: 'medicalCenter',
      WORLD_TOUR: 'worldTour',
      OWNER_OBJECTIVES: 'ownerObjectives',
      ASSISTANT_OBJECTIVES: 'managerObjectives',
    };
    const key = map[activeTab];
    if (key && !isFeatureEnabled(currentSave, key)) {
      setActiveTab('HOME');
    }
  }, [currentSave?.id]);

  useEffect(() => {
    const vibe = currentSave?.identity?.theme || 'stadium';
    document.documentElement.setAttribute('data-vibe', vibe);
  }, [currentSave?.identity?.theme]);

  const handleUpdateSaveIdentity = useCallback(
    async (identity: ClubIdentity) => {
      if (!currentSave) return;
      try {
        await updateSaveIdentity(currentSave.id, identity);
        const updatedSave: CareerSave = {
          ...currentSave,
          identity,
          updatedAt: new Date().toISOString(),
        };
        setCurrentSave(updatedSave);
        setSaves((prev) =>
          prev.map((s) => (s.id === updatedSave.id ? updatedSave : s))
        );
        showToast('Identitas klub berhasil disimpan.', 'success');
      } catch (err) {
        console.error('Gagal menyimpan identitas klub:', err);
        showToast('Gagal menyimpan identitas klub ke Firestore.', 'error');
      }
    },
    [currentSave, showToast]
  );

  const handleUpdateSaveClubColors = useCallback(
    async (primary: string, secondary: string) => {
      if (!currentSave) return;
      await updateSaveClubColors(currentSave.id, primary, secondary);
      const updatedSave: CareerSave = {
        ...currentSave,
        clubPrimaryColor: primary,
        clubSecondaryColor: secondary,
      };
      setCurrentSave(updatedSave);
      setSaves((prev) =>
        prev.map((s) => (s.id === currentSave.id ? updatedSave : s))
      );
      setActiveClubColors(primary, secondary);
      showToast('Warna klub berhasil diperbarui.', 'success');
    },
    [currentSave, setActiveClubColors, showToast]
  );

  // Handler: Save creation success
  const handleNewSaveSuccess = (newSave: CareerSave, initialSeason: Season) => {
    setSaves((prev) => [newSave, ...prev]);
    setCurrentSave(newSave);
    setShowSaveSelector(false);
    if (userId) {
      try {
        window.localStorage.setItem(`eafc_active_save_id_${userId}`, newSave.id);
      } catch {
        // Ignore storage errors
      }
      void setUserActiveSaveId(userId, newSave.id);
    }
    setSeasons([initialSeason]);
    setCurrentSeason(initialSeason);
    setPlayers([]);
    showToast(`Save "${newSave.club}" berhasil dibuat.`, 'success');
  };

  // Handler: New season created (Rule 4 & 5)
  const handleNewSeasonSuccess = (newSeason: Season) => {
    setSeasons((prev) => [...prev, newSeason]);
    setCurrentSeason(newSeason);
    setFinanceRefreshKey((k) => k + 1);
    if (currentSave) {
      setCurrentSave((prev) => (prev ? { ...prev, currentSeasonId: newSeason.id } : null));
    }
    showToast(`Musim ${newSeason.seasonYear} berhasil dimulai.`, 'success');
  };

  // Handler: Rules updated
  const handleRulesUpdated = (updatedRules: LeagueRules) => {
    if (currentSeason) {
      const updated = { ...currentSeason, rules: updatedRules };
      setCurrentSeason(updated);
      setSeasons((prev) =>
        prev.map((s) => (s.id === currentSeason.id ? updated : s))
      );
      showToast('Aturan liga berhasil diperbarui.', 'success');
    }
  };

  // Handler: Affiliate Club updated
  const handleSeasonUpdated = (updatedSeason: Season) => {
    setCurrentSeason(updatedSeason);
    setSeasons((prev) =>
      prev.map((s) => (s.id === updatedSeason.id ? updatedSeason : s))
    );
  };

  // Handler: Age reference date updated for active season
  const handleUpdateAgeReferenceDate = async (newDate: string) => {
    if (!currentSave || !currentSeason) return;
    await updateSeasonAgeReferenceDate(currentSave.id, currentSeason.id, newDate);
    const updated = { ...currentSeason, ageReferenceDate: newDate };
    setCurrentSeason(updated);
    setSeasons((prev) =>
      prev.map((s) => (s.id === currentSeason.id ? updated : s))
    );
  };

  // Handler: U21 age limit updated for active save
  const handleUpdateU21AgeLimit = async (newLimit: number) => {
    if (!currentSave) return;
    await updateSaveU21AgeLimit(currentSave.id, newLimit);
    const updatedSave = { ...currentSave, u21AgeLimit: newLimit };
    setCurrentSave(updatedSave);
    setSaves((prev) =>
      prev.map((s) => (s.id === currentSave.id ? updatedSave : s))
    );
  };

  // Handler: Academy min promotion age updated for active save
  const handleUpdateAcademyMinPromotionAge = async (newLimit: number) => {
    if (!currentSave) return;
    await updateSaveAcademyMinPromotionAge(currentSave.id, newLimit);
    const updatedSave = { ...currentSave, academyMinPromotionAge: newLimit };
    setCurrentSave(updatedSave);
    setSaves((prev) =>
      prev.map((s) => (s.id === currentSave.id ? updatedSave : s))
    );
  };

  // Handler: Add or Edit player
  const handleSavePlayer = async (playerData: {
    name: string;
    position: PlayerPosition;
    category: PlayerCategory;
    age: number | null;
    birthDate: string;
    nationality: string;
    secondaryNationality: string;
    status: PlayerStatus;
    statusPromotionDate: string;
    targetStatusOnPromotion: 'HGN' | 'HGC';
    joinedSeason: string;
    previousClub: string;
    notes: string;
  }) => {
    if (!user && !isGuest) {
      throw new Error('Pengguna belum login. Silakan login terlebih dahulu.');
    }
    if (!currentSave) {
      throw new Error('Save karier belum dipilih. Silakan buat atau pilih save.');
    }
    if (!currentSeason) {
      throw new Error('Musim belum aktif pada save ini.');
    }

    const sanitizedData = {
      name: playerData.name.trim(),
      position: playerData.position,
      category: playerData.category,
      age: playerData.age ?? null,
      birthDate: (playerData.birthDate || '').trim(),
      nationality: playerData.nationality.trim(),
      secondaryNationality: playerData.secondaryNationality.trim(),
      status: playerData.status,
      statusPromotionDate: playerData.statusPromotionDate.trim(),
      targetStatusOnPromotion: playerData.targetStatusOnPromotion,
      joinedSeason: (playerData.joinedSeason || '').trim(),
      previousClub: (playerData.previousClub || '').trim(),
      notes: playerData.notes.trim(),
    };

    if (playerToEdit) {
      // Update existing
      await updatePlayer(currentSave.id, currentSeason.id, playerToEdit.id, sanitizedData);
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === playerToEdit.id ? { ...p, ...sanitizedData, updatedAt: new Date().toISOString() } : p
        )
      );
      showToast(`Data ${sanitizedData.name} diperbarui.`, 'success');
    } else {
      // Create new player into saves/{saveId}/seasons/{seasonId}/players
      const created = await addPlayer(currentSave.id, currentSeason.id, user?.uid ?? 'guest', {
        ...sanitizedData,
        isAcademyGraduate: false,
        academyPromotedSeason: '',
        isRegistered: false,
        isRegisteredEuropean: false,
      });
      setPlayers((prev) => [...prev, created]);
      showToast(`${sanitizedData.name} ditambahkan ke skuad.`, 'success');
    }
  };

  // Handler: Promote player to Senior Squad ("Promosikan ke Tim Utama / Skuad Utama")
  const handlePromotePlayer = async (player: Player) => {
    if (!currentSave || !currentSeason) return;
    const isFromAcademy = player.category === 'ACADEMY';
    const updatePayload: Partial<Player> = isFromAcademy
      ? {
          category: 'FIRST_TEAM',
          isAcademyGraduate: true,
          academyPromotedSeason: currentSeason.seasonYear,
        }
      : {
          category: 'FIRST_TEAM',
        };

    await updatePlayer(currentSave.id, currentSeason.id, player.id, updatePayload);
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === player.id
          ? { ...p, ...updatePayload, updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  // Helper: Open player modal with designated category
  const handleOpenAddPlayer = (category: PlayerCategory = 'FIRST_TEAM') => {
    setPlayerToEdit(null);
    setPlayerModalCategory(category);
    setPlayerModalLockAcademy(category === 'ACADEMY');
    setIsPlayerModalOpen(true);
  };

  // Handler: Delete player
  const handleConfirmDeletePlayer = async () => {
    if (!currentSave || !currentSeason || !deleteConfirm.playerId) return;
    try {
      await deletePlayer(currentSave.id, currentSeason.id, deleteConfirm.playerId);
      setPlayers((prev) => prev.filter((p) => p.id !== deleteConfirm.playerId));
      showToast(`"${deleteConfirm.playerName}" dihapus dari skuad.`, 'info');
    } catch (e) {
      console.error('Gagal menghapus pemain:', e);
      showToast('Gagal menghapus pemain.', 'error');
    }
  };

  // Handler: Toggle single player registration (Rule 7)
  const handleToggleRegistration = async (playerId: string, isRegistered: boolean) => {
    if (!currentSave || !currentSeason) return;
    // Optimistic UI update
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, isRegistered } : p))
    );
    try {
      await togglePlayerRegistration(currentSave.id, currentSeason.id, playerId, isRegistered);
    } catch (e) {
      // Revert on error
      setPlayers((prev) =>
        prev.map((p) => (p.id === playerId ? { ...p, isRegistered: !isRegistered } : p))
      );
    }
  };

  // Handler: Batch registration update
  const handleBatchSetRegistration = async (playerIds: string[], isRegistered: boolean) => {
    if (!currentSave || !currentSeason) return;
    const idSet = new Set(playerIds);
    setPlayers((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, isRegistered } : p))
    );
    try {
      await batchSetRegistration(currentSave.id, currentSeason.id, playerIds, isRegistered);
    } catch (e) {
      loadSeasonPlayers();
    }
  };

  // Handler: Toggle single player European registration
  const handleToggleEuropeanRegistration = async (
    playerId: string,
    isRegisteredEuropean: boolean
  ) => {
    if (!currentSave || !currentSeason) return;
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, isRegisteredEuropean } : p))
    );
    try {
      await togglePlayerEuropeanRegistration(
        currentSave.id,
        currentSeason.id,
        playerId,
        isRegisteredEuropean
      );
    } catch (e) {
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === playerId ? { ...p, isRegisteredEuropean: !isRegisteredEuropean } : p
        )
      );
      throw e;
    }
  };

  // Handler: Batch European registration update
  const handleBatchSetEuropeanRegistration = async (
    playerIds: string[],
    isRegisteredEuropean: boolean
  ) => {
    if (!currentSave || !currentSeason) return;
    const prevSnapshot = players;
    const idSet = new Set(playerIds);
    setPlayers((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, isRegisteredEuropean } : p))
    );
    try {
      await batchSetEuropeanRegistration(
        currentSave.id,
        currentSeason.id,
        playerIds,
        isRegisteredEuropean
      );
    } catch (e) {
      setPlayers(prevSnapshot);
      throw e;
    }
  };

  // Handler: Copy league registration checkmarks to European registration
  const handleCopyLeagueToEuropeanRegistration = async () => {
    if (!currentSave || !currentSeason) return;
    const prevSnapshot = players;
    const updates = players.map((p) => ({
      playerId: p.id,
      isRegisteredEuropean: Boolean(p.isRegistered),
    }));
    setPlayers((prev) =>
      prev.map((p) => ({
        ...p,
        isRegisteredEuropean: Boolean(p.isRegistered),
      }))
    );
    try {
      await batchUpdateEuropeanRegistrationMap(
        currentSave.id,
        currentSeason.id,
        updates
      );
    } catch (e) {
      setPlayers(prevSnapshot);
      throw e;
    }
  };

  // Handler: Update European registration season config (toggle, competition, rules, lock)
  const handleUpdateEuropeanRegistration = async (
    europeanRegistration: EuropeanRegistrationSeasonData
  ) => {
    if (!currentSave || !currentSeason) return;
    const saved = await updateSeasonEuropeanRegistration(
      currentSave.id,
      currentSeason.id,
      europeanRegistration
    );
    const updatedSeason: Season = {
      ...currentSeason,
      europeanRegistration: saved,
    };
    setCurrentSeason(updatedSeason);
    setSeasons((prev) =>
      prev.map((s) => (s.id === currentSeason.id ? updatedSeason : s))
    );
  };

  if (authLoading) {
    return (
      <div className="min-h-screen stadium-backdrop text-[var(--app-text)]">
        <div aria-hidden="true" className="stadium-pitch-overlay" />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 py-8">
          <WorkspaceSkeleton label="Memuat sesi pengguna" />
        </div>
      </div>
    );
  }

  if (!user && !isGuest) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen stadium-backdrop text-[var(--app-text)] flex flex-col font-sans selection:bg-[var(--club-primary-soft)] selection:text-[var(--club-accent-text)]">
      <div aria-hidden="true" className="stadium-pitch-overlay" />
      {isGuest && (
        <div
          role="status"
          className="relative z-30 bg-amber-500/15 border-b border-amber-500/30 text-[var(--app-text)] px-4 py-2 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2"
        >
          <span className="font-medium">
            Mode Tamu: data hanya di perangkat ini
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exitGuestMode}
              className="px-2.5 py-1 rounded-lg bg-[var(--club-primary)] text-[var(--club-primary-fg)] font-semibold text-xs hover:opacity-90 transition-opacity cursor-pointer"
            >
              Buat akun
            </button>
            <button
              type="button"
              onClick={exitGuestMode}
              className="px-2.5 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text-secondary)] font-medium text-xs hover:bg-[var(--app-surface-hover)] transition-colors cursor-pointer"
            >
              Keluar dari mode tamu
            </button>
          </div>
        </div>
      )}
      {/* Top Header */}
      <Header
        currentSave={currentSave}
        saves={saves}
        seasons={seasons}
        currentSeason={currentSeason}
        onSelectSeason={handleSelectSeason}
        onOpenNewSeasonModal={() => setIsNewSeasonOpen(true)}
        onOpenRulesModal={() => setIsRulesModalOpen(true)}
        onOpenNewSaveModal={() => setIsNewSaveOpen(true)}
        onOpenSaveSelector={() => setShowSaveSelector(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onSelectSave={handleSelectSave}
        onUpdateSaveClubColors={handleUpdateSaveClubColors}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
        unreadInboxCount={unreadInboxCount}
        pendingUnexpectedTaskCount={pendingUnexpectedTaskCount}
        inboxEvents={eventInboxData?.events || []}
        isInboxPopoverOpen={isInboxPopoverOpen}
        onInboxPopoverOpenChange={(open) => {
          setQuickInboxError(null);
          setIsInboxPopoverOpen(open);
        }}
        onQuickInboxSelectEvent={handleQuickInboxSelectEvent}
        onQuickInboxMarkAllRead={handleQuickInboxMarkAllRead}
        inboxPulse={inboxPulse}
        quickInboxError={quickInboxError}
        quickInboxBusy={quickInboxBusy}
        currentGameDate={currentGameDate || fallbackGameDate}
        gameDateBusy={gameDateBusy}
        gameDateError={gameDateError}
        onChangeGameDate={handleChangeGameDate}
      />

      {/* Main Shell: Sidebar + Content Area */}
      <div className="relative z-10 flex-1 flex min-w-0">
        {currentSave && (
          <SidebarNav
            activeTab={activeTab}
            onTabChange={setActiveTab}
            collapsed={sidebarCollapsed}
            onToggleCollapse={handleToggleSidebarCollapsed}
            mobileDrawerOpen={mobileDrawerOpen}
            onMobileDrawerOpenChange={setMobileDrawerOpen}
            unreadInboxCount={unreadInboxCount}
            pendingUnexpectedTaskCount={pendingUnexpectedTaskCount}
            clubName={currentSave.club}
            seasonYear={currentSeason?.seasonYear}
            enabledFeatures={currentSave.enabledFeatures}
          />
        )}

        <main className="flex-1 min-w-0 w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-28 md:pb-8 px-safe">
          <Suspense fallback={<WorkspaceSkeleton label="Memuat halaman" />}>
            {loadingData ? (
              <WorkspaceSkeleton label="Memuat data karier" />
            ) : saves.length === 0 ? (
              <EmptySavesView onOpenNewSaveModal={() => setIsNewSaveOpen(true)} />
            ) : showSaveSelector || !currentSave ? (
              <SaveSelectorView
                saves={saves}
                activeSaveId={currentSave?.id}
                loading={loadingData}
                error={savesError}
                onSelectSave={handleSelectSave}
                onOpenNewSaveModal={() => setIsNewSaveOpen(true)}
                onRenameSave={async (saveId, newName) => {
                  try {
                    await renameCareerSave(saveId, newName);
                    setSaves((prev) =>
                      prev.map((s) =>
                        s.id === saveId
                          ? { ...s, name: newName, updatedAt: new Date().toISOString() }
                          : s
                      )
                    );
                    showToast('Nama save berhasil diperbarui.', 'success');
                  } catch (err) {
                    console.error('Gagal mengganti nama save:', err);
                    showToast('Gagal mengganti nama save di Firestore.', 'error');
                  }
                }}
                onDeleteSave={async (saveId) => {
                  try {
                    await deleteCareerSave(saveId);
                    setSaves((prev) => prev.filter((s) => s.id !== saveId));
                    if (currentSave?.id === saveId) {
                      setCurrentSave(null);
                    }
                    if (userId) {
                      try {
                        if (
                          window.localStorage.getItem(`eafc_active_save_id_${userId}`) ===
                          saveId
                        ) {
                          window.localStorage.removeItem(`eafc_active_save_id_${userId}`);
                        }
                      } catch {
                        // Ignore storage errors
                      }
                      void setUserActiveSaveId(userId, null);
                    }
                    showToast('Save karier berhasil dihapus.', 'success');
                  } catch (err) {
                    console.error('Gagal menghapus save:', err);
                    showToast('Gagal menghapus save dari Firestore.', 'error');
                  }
                }}
              />
            ) : !currentSeason ? (
              <AppEmptyState
                icon={<Calendar className="w-6 h-6" />}
                title="Belum ada musim aktif"
                description="Save ini belum memiliki musim yang aktif. Mulai musim pertama untuk mengelola skuad dan jadwal."
                action={
                  <AppButton
                    type="button"
                    variant="primary"
                    onClick={() => setIsNewSeasonOpen(true)}
                  >
                    Tambah Musim Perdana
                  </AppButton>
                }
              />
            ) : loadingPlayers && loadedPlayersSeasonId !== currentSeason.id ? (
              <WorkspaceSkeleton
                label={`Memuat skuad Musim ${currentSeason.seasonYear}`}
              />
            ) : (
              <div key={activeTab} className="app-page-enter">
                {activeTab === 'HOME' ? (
                  <BerandaView
                    currentSave={currentSave}
                    currentSeason={currentSeason}
                    seasons={seasons}
                    players={players}
                    currentGameDate={currentGameDate || fallbackGameDate}
                    dateSyncVersion={dateSyncVersion}
                    gameDateBusy={gameDateBusy}
                    gameDateError={gameDateError}
                    onChangeGameDate={handleChangeGameDate}
                    eventInboxData={eventInboxData}
                    unexpectedEventsData={unexpectedEventsData}
                    onNavigateTab={handleNavigateFromBeranda}
                    onAddPlayer={() => handleOpenAddPlayer('FIRST_TEAM')}
                    onUpdateEnabledFeatures={handleUpdateSaveEnabledFeatures}
                    onOpenSettings={() => setIsSettingsOpen(true)}
                    onOpenNewSeasonModal={() => setIsNewSeasonOpen(true)}
                  />
                ) : activeTab === 'SQUAD' ? (
                  <SquadView
                season={currentSeason}
                seasons={seasons}
                players={players}
                onAddPlayer={() => handleOpenAddPlayer('FIRST_TEAM')}
                onOpenCsvImport={() => setIsCsvImportOpen(true)}
                onEditPlayer={(player) => {
                  setPlayerToEdit(player);
                  setPlayerModalCategory(player.category);
                  setPlayerModalLockAcademy(false);
                  setIsPlayerModalOpen(true);
                }}
                onDeletePlayer={(playerId, playerName) => {
                  setDeleteConfirm({ isOpen: true, playerId, playerName });
                }}
                onUpdateAgeReferenceDate={handleUpdateAgeReferenceDate}
              />
            ) : activeTab === 'REGISTRATION' ? (
              <RegistrationView
                season={currentSeason}
                seasons={seasons}
                players={players}
                registrationPath={registrationPath}
                onRegistrationPathChange={setRegistrationPath}
                onToggleRegistration={handleToggleRegistration}
                onBatchSetRegistration={handleBatchSetRegistration}
                onOpenRulesEditor={() => setIsRulesModalOpen(true)}
                onToggleEuropeanRegistration={handleToggleEuropeanRegistration}
                onBatchSetEuropeanRegistration={handleBatchSetEuropeanRegistration}
                onCopyLeagueToEuropeanRegistration={handleCopyLeagueToEuropeanRegistration}
                onUpdateEuropeanRegistration={handleUpdateEuropeanRegistration}
              />
            ) : activeTab === 'U21' ? (
              <YouthCategoryView
                category="U21"
                title="U21"
                currentSeason={currentSeason}
                seasons={seasons}
                players={players}
                ageReferenceDate={getEffectiveAgeReferenceDate(currentSeason)}
                u21AgeLimit={currentSave.u21AgeLimit ?? 21}
                onUpdateU21AgeLimit={handleUpdateU21AgeLimit}
                onAddPlayer={(cat) => handleOpenAddPlayer(cat)}
                onEditPlayer={(player) => {
                  setPlayerToEdit(player);
                  setPlayerModalCategory(player.category);
                  setPlayerModalLockAcademy(false);
                  setIsPlayerModalOpen(true);
                }}
                onDeletePlayer={(playerId, playerName) => {
                  setDeleteConfirm({ isOpen: true, playerId, playerName });
                }}
                onPromotePlayer={handlePromotePlayer}
              />
            ) : activeTab === 'ACADEMY' ? (
              <YouthCategoryView
                category="ACADEMY"
                title="Akademi"
                currentSeason={currentSeason}
                seasons={seasons}
                players={players}
                ageReferenceDate={getEffectiveAgeReferenceDate(currentSeason)}
                academyMinPromotionAge={currentSave.academyMinPromotionAge ?? 15}
                onUpdateAcademyMinPromotionAge={handleUpdateAcademyMinPromotionAge}
                onAddPlayer={(cat) => handleOpenAddPlayer(cat)}
                onEditPlayer={(player) => {
                  setPlayerToEdit(player);
                  setPlayerModalCategory('ACADEMY');
                  setPlayerModalLockAcademy(true);
                  setIsPlayerModalOpen(true);
                }}
                onDeletePlayer={(playerId, playerName) => {
                  setDeleteConfirm({ isOpen: true, playerId, playerName });
                }}
                onPromotePlayer={handlePromotePlayer}
              />
            ) : activeTab === 'AFFILIATE' ? (
              <AffiliateClubView
                currentSave={currentSave}
                currentSeason={currentSeason}
                seasons={seasons}
                saves={saves}
                players={players}
                externalGameDate={currentGameDate || fallbackGameDate}
                dateSyncVersion={dateSyncVersion}
              />
            ) : activeTab === 'NUTRITIONIST' ? (
              <NutritionistView
                currentSave={currentSave}
                currentSeason={currentSeason}
                seasons={seasons}
                players={players}
                onEditPlayer={(player) => {
                  setPlayerToEdit(player);
                  setPlayerModalCategory(player.category);
                  setPlayerModalLockAcademy(player.category === 'ACADEMY');
                  setIsPlayerModalOpen(true);
                }}
              />
            ) : activeTab === 'TRAINING_CENTER' ? (
              <TrainingCenterView
                currentSave={currentSave}
                saves={saves}
                currentSeason={currentSeason}
                seasons={seasons}
                players={players}
                externalGameDate={currentGameDate || fallbackGameDate}
                dateSyncVersion={dateSyncVersion}
                onGameDateSynced={handleGameDateSyncedFromChild}
                onEventInboxUpdated={handleTrainingInboxUpdated}
              />
            ) : activeTab === 'MEDICAL_CENTER' ? (
              <MedicalCenterView
                currentSave={currentSave}
                currentSeason={currentSeason}
                players={players}
                externalGameDate={currentGameDate || fallbackGameDate}
                dateSyncVersion={dateSyncVersion}
                onUnexpectedEventsSynced={setUnexpectedEventsData}
              />
            ) : activeTab === 'OWNER_OBJECTIVES' ? (
              <OwnerObjectivesView
                currentSave={currentSave}
                currentSeason={currentSeason}
                seasons={seasons}
                externalGameDate={currentGameDate || fallbackGameDate}
                dateSyncVersion={dateSyncVersion}
                onEventInboxUpdated={handleRefreshInboxFromChild}
              />
            ) : activeTab === 'ASSISTANT_OBJECTIVES' ? (
              <AssistantObjectivesView
                currentSave={currentSave}
                currentSeason={currentSeason}
                seasons={seasons}
                players={players}
                externalGameDate={currentGameDate || fallbackGameDate}
                dateSyncVersion={dateSyncVersion}
                onEventInboxUpdated={handleRefreshInboxFromChild}
              />
            ) : activeTab === 'INBOX' ? (
              <EventInboxView
                currentSave={currentSave}
                onNavigateTab={(tab) =>
                  setActiveTab(tab === 'AFFILIATE_CLUB' ? 'AFFILIATE' : tab)
                }
                onUnreadCountChange={handleEventInboxUnreadNoop}
                externalInboxData={eventInboxData}
                onInboxDataSynced={setEventInboxData}
                onUnexpectedDataSynced={setUnexpectedEventsData}
              />
            ) : activeTab === 'UNEXPECTED_EVENTS' ? (
              <UnexpectedEventsView
                currentSave={currentSave}
                currentSeason={currentSeason}
                externalData={unexpectedEventsData}
                externalGameDate={currentGameDate || fallbackGameDate}
                dateSyncVersion={dateSyncVersion}
                onDataSynced={setUnexpectedEventsData}
                onInboxUpdated={setEventInboxData}
              />
            ) : activeTab === 'HISTORY' ? (
              <ClubHistoryView
                currentSave={currentSave}
                currentSeason={currentSeason}
                seasons={seasons}
                externalGameDate={currentGameDate || fallbackGameDate}
                activeSubTab={clubProfileSubTab}
                onSubTabChange={setClubProfileSubTab}
                financeRefreshKey={financeRefreshKey}
              />
            ) : (
              <WorldTourView
                currentSave={currentSave}
                players={players}
                onNavigateToSquad={() => setActiveTab('SQUAD')}
              />
            )}
              </div>
            )}
          </Suspense>
        </main>
      </div>

      {/* Modals */}
      {currentSave && (
        <SettingsDrawer
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          currentSave={currentSave}
          onUpdateEnabledFeatures={handleUpdateSaveEnabledFeatures}
          onUpdateClubColors={handleUpdateSaveClubColors}
          onUpdateIdentity={handleUpdateSaveIdentity}
          onRenameSave={async (saveId, newName) => {
            try {
              await renameCareerSave(saveId, newName);
              const updated = {
                ...currentSave,
                name: newName,
                updatedAt: new Date().toISOString(),
              };
              setCurrentSave(updated);
              setSaves((prev) =>
                prev.map((s) => (s.id === saveId ? updated : s))
              );
              showToast('Nama save berhasil diperbarui.', 'success');
            } catch (err) {
              console.error('Gagal mengganti nama save:', err);
              showToast('Gagal mengganti nama save di Firestore.', 'error');
            }
          }}
          onOpenSaveSelector={() => setShowSaveSelector(true)}
        />
      )}
      {/* 1. New Save Modal */}
      <NewSaveModal
        userId={user?.uid ?? 'guest'}
        isOpen={isNewSaveOpen}
        onClose={() => setIsNewSaveOpen(false)}
        onSuccess={handleNewSaveSuccess}
      />

      {/* 2. New Season Modal (Rule 4) */}
      {currentSave && currentSeason && (
        <NewSeasonModal
          isOpen={isNewSeasonOpen}
          onClose={() => setIsNewSeasonOpen(false)}
          currentSeason={currentSeason}
          players={players}
          userId={user?.uid ?? 'guest'}
          saveId={currentSave.id}
          onSuccess={handleNewSeasonSuccess}
        />
      )}

      {/* 3. League Rules Editor Modal (Rule 5) */}
      {currentSave && currentSeason && (
        <RulesEditorModal
          isOpen={isRulesModalOpen}
          onClose={() => setIsRulesModalOpen(false)}
          saveId={currentSave.id}
          season={currentSeason}
          leagueName={currentSave.league}
          onSuccess={handleRulesUpdated}
        />
      )}

      {/* 4. Player Add / Edit Modal (Rule 6) */}
      <PlayerModal
        isOpen={isPlayerModalOpen}
        onClose={() => {
          setIsPlayerModalOpen(false);
          setPlayerToEdit(null);
          setPlayerModalLockAcademy(false);
        }}
        playerToEdit={playerToEdit}
        initialCategory={playerModalCategory}
        lockCategoryToAcademy={playerModalLockAcademy}
        currentSeasonYear={currentSeason?.seasonYear || ''}
        ageReferenceDate={getEffectiveAgeReferenceDate(currentSeason)}
        onSave={handleSavePlayer}
      />

      {/* 5. CSV Import Modal */}
      {currentSave && currentSeason && user && (
        <CsvImportModal
          isOpen={isCsvImportOpen}
          onClose={() => setIsCsvImportOpen(false)}
          saveId={currentSave.id}
          seasonId={currentSeason.id}
          userId={user.uid}
          existingPlayers={players}
          ageReferenceDate={getEffectiveAgeReferenceDate(currentSeason)}
          onImportComplete={() => {
            loadSeasonPlayers();
          }}
        />
      )}

      {/* 6. Delete Player Confirmation Dialog */}
      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        onClose={() =>
          setDeleteConfirm({ isOpen: false, playerId: '', playerName: '' })
        }
        onConfirm={handleConfirmDeletePlayer}
        title="Hapus Pemain dari Skuad"
        message={`Apakah Anda yakin ingin menghapus "${deleteConfirm.playerName}" dari skuad musim ini? Data yang dihapus tidak dapat dipulihkan.`}
        confirmLabel="Hapus Pemain"
        isDestructive={true}
      />

      {/* 7. Kejadian Tak Terduga Mandatory Fullscreen Popup */}
      {currentSave &&
        currentSeason &&
        unacknowledgedUnexpectedEvents.length > 0 && (
          <UnexpectedEventPopupModal
            event={unacknowledgedUnexpectedEvents[0]}
            tasks={(unexpectedEventsData?.tasks || []).filter(
              (t) => t.eventId === unacknowledgedUnexpectedEvents[0].id
            )}
            queueIndex={0}
            queueTotal={unacknowledgedUnexpectedEvents.length}
            busy={unexpectedPopupBusy}
            error={unexpectedPopupError}
            onAcknowledge={handleAcknowledgeUnexpectedEvent}
          />
        )}

      {/* New Event Toast Notification */}
      {eventToast && eventToast.count > 0 && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto sm:w-auto max-w-sm z-50 bg-[var(--app-surface)]/95 backdrop-blur-md border border-[var(--club-primary-border)] rounded-2xl shadow-[var(--app-shadow-lg)] px-3.5 py-2.5 flex items-center justify-between gap-3 ${
            eventToast.closing ? 'app-toast-out' : 'app-toast-in'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-[var(--app-text)] truncate">
              {eventToast.count} kejadian baru
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                dismissEventToast();
                setQuickInboxError(null);
                setIsInboxPopoverOpen(true);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--club-primary)] hover:bg-[var(--club-primary-hover)] text-[var(--club-primary-fg)] text-xs font-bold transition-colors cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--club-primary)]"
            >
              Buka
            </button>
            <button
              type="button"
              onClick={dismissEventToast}
              aria-label="Tutup pemberitahuan"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <AuthProvider>
          <MainApp />
        </AuthProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}
