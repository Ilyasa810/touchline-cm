import { auth } from '../lib/firebase';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AffiliateClubsData,
  CareerSave,
  ClubFinanceData,
  ClubProfile,
  ClubProfileSubTab,
  DEFAULT_OWNER_OBJECTIVES_SETTINGS,
  OwnerObjectivesData,
  Season,
  VerificationStatus,
} from '../types';
import {
  getAffiliateClubs,
  getClubFinance,
  getClubProfile,
  getOwnerObjectives,
  getTrainingCenter,
  sanitizeClubFinanceData,
  saveClubProfile,
  verifyClubProfile,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import { useLanguage } from '../context/LanguageContext';
import { DatePicker } from './DatePicker';
import { ClubFinanceSection } from './ClubFinanceSection';
import {
  formatClubFinanceCurrency,
  getCurrentFinanceBalance,
} from '../utils/clubFinance';
import { getTrustPercent, getTrustZone } from '../utils/ownerObjectives';
import {
  APP_CARD_CLS,
  APP_CARD_INTERACTIVE_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  APP_TEXTAREA_CLS,
  AnimatedNumber,
  AnimatedProgressBar,
  AppAlert,
  AppButton,
  AppEmptyState,
  ColumnDef,
  ColumnVisibilityControl,
  PageHeroBand,
  ResponsiveModal,
  ScrollableTableContainer,
  StaggerItem,
  StatusBadge,
  TableDensityControl,
  WorkspaceSkeleton,
  useColumnVisibility,
  useTableDensity,
} from './ui/DesignSystem';
import {
  Trophy,
  Calendar,
  Sparkles,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  MapPin,
  Plus,
  Trash2,
  X,
  RotateCcw,
  Info,
  ShieldAlert,
  Loader2,
  Save,
  ChevronDown,
  ChevronUp,
  Building2,
  Wallet,
  Target,
  Handshake,
  LayoutDashboard,
  ArrowRight,
} from 'lucide-react';

interface ClubHistoryViewProps {
  currentSave: CareerSave;
  currentSeason: Season;
  seasons: Season[];
  externalGameDate: string;
  activeSubTab?: ClubProfileSubTab;
  onSubTabChange?: (subTab: ClubProfileSubTab) => void;
  financeRefreshKey?: number;
}

export const ClubHistoryView: React.FC<ClubHistoryViewProps> = ({
  currentSave,
  currentSeason,
  seasons,
  externalGameDate,
  activeSubTab: controlledSubTab,
  onSubTabChange,
  financeRefreshKey = 0,
}) => {
  const { t } = useLanguage();
  const CLUB_TITLE_COLUMNS: ColumnDef[] = [
    { id: 'kompetisi', label: t('clubProfile.summary.competitionName'), locked: true },
    {
      id: 'jumlah',
      label: t('clubProfile.summary.trophyCount'),
      defaultVisible: true,
    },
    { id: 'tahun', label: t('clubProfile.summary.yearsList'), defaultVisible: true },
  ];

  const [internalSubTab, setInternalSubTab] =
    useState<ClubProfileSubTab>('SUMMARY');
  const activeSubTab = controlledSubTab ?? internalSubTab;
  const setSubTab = (tab: ClubProfileSubTab) => {
    setInternalSubTab(tab);
    onSubTabChange?.(tab);
  };

  const [profile, setProfile] = useState<ClubProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Save-scoped overview & finance data
  const [financeData, setFinanceData] = useState<ClubFinanceData>(() =>
    sanitizeClubFinanceData(currentSave.id, currentSave.userId, {}, seasons)
  );
  const [financeCurrency, setFinanceCurrency] = useState<string>('€');
  const [ownerObjectives, setOwnerObjectives] =
    useState<OwnerObjectivesData | null>(null);
  const [affiliateClubsData, setAffiliateClubsData] =
    useState<AffiliateClubsData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  // AI draft generating state
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [retryStatus, setRetryStatus] = useState<string | null>(null);
  const [rawAiErrorDetails, setRawAiErrorDetails] = useState<string | null>(null);
  const [showRawDetails, setShowRawDetails] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Refs for timer and request cancellation
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const activeAbortControllerRef = useRef<AbortController | null>(null);
  const isCancelledRef = useRef<boolean>(false);

  // Edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState<ClubProfile | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      activeAbortControllerRef.current?.abort();
    };
  }, []);

  // Load club profile when save club changes
  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getClubProfile(currentSave.club);
        if (isMounted) {
          setProfile(data);
        }
      } catch (err) {
        if (isMounted) {
          setError(formatFirestoreError(err));
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchProfile();
    return () => {
      isMounted = false;
    };
  }, [currentSave.club]);

  // Load Keuangan + Ringkasan cross-module metrics per save
  useEffect(() => {
    let isMounted = true;
    const fetchOverview = async () => {
      setLoadingOverview(true);
      setOverviewError(null);
      try {
        const [financeRes, ownerRes, affiliateRes, trainingRes] =
          await Promise.all([
            getClubFinance(currentSave.id, seasons),
            getOwnerObjectives(currentSave.id),
            getAffiliateClubs(currentSave.id),
            getTrainingCenter(currentSave.id),
          ]);
        if (!isMounted) return;

        setFinanceData(
          financeRes
            ? sanitizeClubFinanceData(
                currentSave.id,
                financeRes.userId || currentSave.userId,
                financeRes,
                seasons
              )
            : sanitizeClubFinanceData(
                currentSave.id,
                currentSave.userId,
                {},
                seasons
              )
        );
        setFinanceCurrency(trainingRes?.settings?.currency || '€');
        setOwnerObjectives(ownerRes);
        setAffiliateClubsData(affiliateRes);
      } catch (err) {
        if (isMounted) {
          setOverviewError(formatFirestoreError(err));
        }
      } finally {
        if (isMounted) {
          setLoadingOverview(false);
        }
      }
    };

    fetchOverview();
    return () => {
      isMounted = false;
    };
  }, [currentSave.id, currentSave.userId, seasons, financeRefreshKey]);

  // Word count helper for ringkasanSejarah
  const countWords = (text: string): number => {
    if (!text || !text.trim()) return 0;
    return text.trim().split(/\s+/).filter(Boolean).length;
  };

  // Handler: Batalkan proses AI
  const handleCancelAiDraft = () => {
    isCancelledRef.current = true;
    if (activeAbortControllerRef.current) {
      try {
        activeAbortControllerRef.current.abort('USER_CANCELLED');
      } catch {
        // ignore
      }
      activeAbortControllerRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsGeneratingAi(false);
    setRetryStatus(null);
    setElapsedSeconds(0);
    setAiError(null);
    setRawAiErrorDetails(null);
    setSuccessMessage(t('clubProfile.summary.cancelMessage'));
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // Handler: Generate AI Draft from server endpoint with 45s timeout per call & automatic retry
  const handleGenerateAiDraft = async () => {
    isCancelledRef.current = false;
    setIsGeneratingAi(true);
    setAiError(null);
    setRawAiErrorDetails(null);
    setShowRawDetails(false);
    setRetryStatus(null);
    setError(null);
    setElapsedSeconds(0);

    // Start timer counter (1 detik interval)
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    const delays = [2000, 5000, 10000]; // 2 detik, 5 detik, lalu 10 detik
    let lastRawMsg = '';

    try {
      // attempt 0 = panggilan awal, attempt 1..3 = percobaan ulang
      for (let attempt = 0; attempt <= 0; attempt++) {
        if (isCancelledRef.current) return;

        if (attempt > 0) {
          setRetryStatus(
            t('clubProfile.summary.retryStatus', { attempt })
          );
          const waitMs = delays[attempt - 1] || 10000;
          await new Promise((resolve) => {
            const timeoutId = setTimeout(resolve, waitMs);
            if (isCancelledRef.current) clearTimeout(timeoutId);
          });
          if (isCancelledRef.current) return;
        }

        // Per-call AbortController dengan batas waktu 45 detik
        const attemptController = new AbortController();
        activeAbortControllerRef.current = attemptController;

        let attemptTimeoutId: any = null;
        let timedOut = false;

        const timeoutPromise = new Promise<never>((_, reject) => {
          attemptTimeoutId = setTimeout(() => {
            timedOut = true;
            try {
              attemptController.abort('TIMEOUT');
            } catch {
              // ignore
            }
            reject(new Error('AI_TIMEOUT'));
          }, 25000); // 25 detik timeout per panggilan
        });

        try {
          const idToken = await auth.currentUser?.getIdToken();
          const fetchPromise = fetch('/api/klub/ai-draft', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
            },
            body: JSON.stringify({
              clubName: currentSave.club,
              league: currentSave.league,
            }),
            signal: attemptController.signal,
          });

          const res = (await Promise.race([fetchPromise, timeoutPromise])) as Response;
          clearTimeout(attemptTimeoutId);

          if (isCancelledRef.current) return;

          const json = await res.json().catch(() => ({}));

          if (!res.ok || !json.success) {
            const status = res.status || json?.status || 0;
            const errMsg = String(json?.error || json?.rawError || '');

            const isBusy =
              status === 503 ||
              status === 429 ||
              errMsg.includes('503') ||
              errMsg.includes('429') ||
              errMsg.includes('RESOURCE_EXHAUSTED') ||
              errMsg.includes('UNAVAILABLE') ||
              errMsg.includes('overloaded') ||
              errMsg.includes('quota') ||
              errMsg.includes('rate limit') ||
              errMsg.includes('Batas waktu') ||
              errMsg.includes('timeout');

            lastRawMsg = json?.rawError || json?.error || `HTTP error ${res.status}`;

            // Jika kode 503 atau 429 atau timeout dan masih tersisa kesempatan retry (attempt 0..2)
            if (isBusy && attempt < 3) {
              continue;
            }

            throw new Error(lastRawMsg);
          }

          const draft = json.draft;

          // Transform draft into ClubProfile
          const newProfile: ClubProfile = {
            id: currentSave.club.trim().toLowerCase().replace(/[^a-z0-9]/gi, '_'),
            nama: draft.nama || currentSave.club,
            liga: draft.liga || currentSave.league,
            tahunBerdiri: draft.tahunBerdiri ?? null,
            kota: draft.kota || '',
            stadion: draft.stadion || '',
            julukan: draft.julukan || '',
            ringkasanSejarah: draft.ringkasanSejarah || '',
            daftarGelar: Array.isArray(draft.daftarGelar)
              ? draft.daftarGelar.map((g: any, i: number) => ({
                  id: `gelar_${Date.now()}_${i}`,
                  namaKompetisi: g.namaKompetisi || '',
                  jumlah: Number(g.jumlah) || 0,
                  daftarTahun: g.daftarTahun || '',
                }))
              : [],
            posisiLigaMusimTerakhir: Array.isArray(draft.posisiLigaMusimTerakhir)
              ? draft.posisiLigaMusimTerakhir.map((p: any, i: number) => ({
                  id: `posisi_${Date.now()}_${i}`,
                  musim: p.musim || '',
                  posisi: p.posisi ?? '',
                }))
              : [],
            statusVerifikasi: 'belum diverifikasi',
            tanggalTerakhirDiperiksa: null,
            sumber: draft.sumber || 'Draf disusun oleh AI Gemini berdasarkan arsip publik sejarah klub.',
          };

          if (isCancelledRef.current) return;

          // Save to Firestore immediately
          const saved = await saveClubProfile(newProfile);
          setProfile(saved);
          setSuccessMessage(t('clubProfile.summary.aiDraftSaved'));
          setTimeout(() => setSuccessMessage(null), 5000);
          setRetryStatus(null);
          setIsGeneratingAi(false);
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          return;
        } catch (err: any) {
          clearTimeout(attemptTimeoutId);
          if (isCancelledRef.current) return;

          const errStr = String(err?.message || err || '');
          if (
            timedOut ||
            errStr.includes('AI_TIMEOUT') ||
            errStr.includes('Batas waktu') ||
            errStr.includes('timeout')
          ) {
            lastRawMsg = t('clubProfile.summary.aiTimeout');
          } else {
            lastRawMsg = lastRawMsg || err?.message || String(err);
          }

          const isBusy =
            timedOut ||
            errStr.includes('503') ||
            errStr.includes('429') ||
            errStr.includes('RESOURCE_EXHAUSTED') ||
            errStr.includes('UNAVAILABLE') ||
            errStr.includes('overloaded') ||
            errStr.includes('Batas waktu') ||
            errStr.includes('timeout');

          if (isBusy && attempt < 3) {
            continue;
          }
          break;
        }
      }

      if (isCancelledRef.current) return;

      // Jika seluruh percobaan selesai atau gagal total
      setAiError(t('clubProfile.summary.aiBusy'));
      setRawAiErrorDetails(
        lastRawMsg || t('clubProfile.summary.noErrorDetails')
      );
      setRetryStatus(null);
      setIsGeneratingAi(false);
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      activeAbortControllerRef.current = null;
    }
  };

  // Handler: Quick action "Tandai terverifikasi"
  const handleMarkVerified = async () => {
    if (!profile) return;
    const today = new Date().toISOString().split('T')[0];
    setError(null);

    try {
      await verifyClubProfile(profile.id, today);
      const updated: ClubProfile = {
        ...profile,
        statusVerifikasi: 'terverifikasi',
        tanggalTerakhirDiperiksa: today,
      };
      setProfile(updated);
      setSuccessMessage(t('clubProfile.summary.markedVerified'));
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      setError(formatFirestoreError(err));
    }
  };

  // Handler: Open edit modal
  const handleOpenEditModal = () => {
    if (profile) {
      setEditForm(JSON.parse(JSON.stringify(profile)));
    } else {
      // Create empty draft for manual filling
      setEditForm({
        id: currentSave.club.trim().toLowerCase().replace(/[^a-z0-9]/gi, '_'),
        nama: currentSave.club,
        liga: currentSave.league,
        tahunBerdiri: null,
        kota: '',
        stadion: '',
        julukan: '',
        ringkasanSejarah: '',
        daftarGelar: [],
        posisiLigaMusimTerakhir: [
          { id: 'pos_1', musim: '2023/24', posisi: '' },
          { id: 'pos_2', musim: '2022/23', posisi: '' },
          { id: 'pos_3', musim: '2021/22', posisi: '' },
          { id: 'pos_4', musim: '2020/21', posisi: '' },
          { id: 'pos_5', musim: '2019/20', posisi: '' },
        ],
        statusVerifikasi: 'belum diverifikasi',
        tanggalTerakhirDiperiksa: null,
        sumber: 'Input manual oleh pengguna.',
      });
    }
    setEditError(null);
    setIsEditModalOpen(true);
  };

  // Handler: Save edit form
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm) return;

    if (!editForm.nama.trim()) {
      setEditError(t('clubProfile.summary.errorNameRequired'));
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    try {
      const saved = await saveClubProfile(editForm);
      setProfile(saved);
      setIsEditModalOpen(false);
      setSuccessMessage(t('clubProfile.summary.savedMessage'));
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err) {
      setEditError(formatFirestoreError(err));
    } finally {
      setSavingEdit(false);
    }
  };

  // Total trophies calculation
  const totalGelar = useMemo(() => {
    if (!profile?.daftarGelar) return 0;
    return profile.daftarGelar.reduce((acc, g) => acc + (Number(g.jumlah) || 0), 0);
  }, [profile?.daftarGelar]);

  // Summary derived metrics
  const currentTransferBalance = useMemo(
    () => getCurrentFinanceBalance(financeData, seasons),
    [financeData, seasons]
  );

  const ownerTrustStats = useMemo(() => {
    const trustMin =
      ownerObjectives?.settings?.trustMin ??
      DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMin;
    const trustMax =
      ownerObjectives?.settings?.trustMax ??
      DEFAULT_OWNER_OBJECTIVES_SETTINGS.trustMax;
    const trustValue =
      ownerObjectives?.trustValue ?? Math.round((trustMin + trustMax) / 2);
    const percent = getTrustPercent(trustValue, trustMin, trustMax);
    const zone = getTrustZone(percent);
    return {
      trustValue,
      trustMin,
      trustMax,
      percent,
      zone,
      initialized: Boolean(ownerObjectives),
    };
  }, [ownerObjectives]);

  const affiliateStats = useMemo(() => {
    const list = affiliateClubsData?.affiliates || [];
    const activeCount = list.filter((a) => a.status === 'ACTIVE').length;
    return {
      activeCount,
      totalCount: list.length,
    };
  }, [affiliateClubsData]);

  const ownerTrustZoneLabel =
    ownerTrustStats.zone.zone === 'LOW'
      ? t('home.trustLow')
      : ownerTrustStats.zone.zone === 'HIGH'
        ? t('home.trustHigh')
        : t('home.trustMedium');

  const {
    isVisible: isTitleColVisible,
    toggleColumn: toggleTitleCol,
    resetColumns: resetTitleCols,
    hiddenCount: hiddenTitleColsCount,
  } = useColumnVisibility('club_titles_table', CLUB_TITLE_COLUMNS);
  const {
    density: titleDensity,
    setDensity: setTitleDensity,
    isCompact: isTitleCompact,
  } = useTableDensity('club_titles_table');

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Page Hero Band & Sub-Tabs: Profil Klub */}
      <PageHeroBand
        moduleGroup="club"
        eyebrow={currentSave.name}
        title={t('clubProfile.title')}
        subtitle={
          <>
            <span className="font-semibold text-[var(--app-text)]">
              {profile?.nama || currentSave.club}
            </span>{' '}
            &middot; {currentSave.league} &middot; {t('header.seasonPrefix')}{' '}
            <span className="tabular-nums">{currentSeason.seasonYear}</span>
          </>
        }
        icon={<Building2 className="w-5 h-5" />}
        actions={
          <div
            role="tablist"
            aria-label={t('clubProfile.tabsAria')}
            className="flex overflow-x-auto max-w-full p-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] gap-1"
          >
            {(
              [
                {
                  id: 'SUMMARY',
                  label: t('clubProfile.tabs.summary'),
                  Icon: LayoutDashboard,
                },
                {
                  id: 'FINANCE',
                  label: t('clubProfile.tabs.finance'),
                  Icon: Wallet,
                },
                {
                  id: 'HISTORY',
                  label: t('clubProfile.tabs.history'),
                  Icon: Trophy,
                },
              ] as {
                id: ClubProfileSubTab;
                label: string;
                Icon: React.FC<{ className?: string }>;
              }[]
            ).map(({ id, label, Icon }) => {
              const isSelected = activeSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSubTab(id)}
                  className={`min-h-[40px] sm:min-h-[36px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-[var(--club-primary)] text-[var(--club-primary-fg)] shadow-sm'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        }
        stats={[
          {
            label: t('clubProfile.summary.transferBudget'),
            value: financeData.hasInitialBalance
              ? formatClubFinanceCurrency(currentTransferBalance, financeCurrency)
              : t('clubProfile.summary.notSet'),
            numericValue: financeData.hasInitialBalance
              ? currentTransferBalance
              : undefined,
            formatValue: (n) => formatClubFinanceCurrency(n, financeCurrency),
            tone:
              financeData.hasInitialBalance && currentTransferBalance < 0
                ? 'warning'
                : 'accent',
            icon: <Wallet className="w-3.5 h-3.5" />,
            hint: financeData.hasInitialBalance
              ? t('clubProfile.finance.balanceSeason', {
                  season: currentSeason.seasonYear,
                })
              : t('clubProfile.summary.setInFinanceTab'),
          },
          {
            label: t('clubProfile.summary.ownerTrust'),
            value: `${ownerTrustStats.trustValue} / ${ownerTrustStats.trustMax}`,
            numericValue: ownerTrustStats.trustValue,
            formatValue: (n) => `${Math.round(n)} / ${ownerTrustStats.trustMax}`,
            tone:
              ownerTrustStats.percent >= 70
                ? 'success'
                : ownerTrustStats.percent >= 40
                ? 'warning'
                : 'danger',
            icon: <Target className="w-3.5 h-3.5" />,
            hint: ownerTrustZoneLabel,
          },
          {
            label: t('clubProfile.summary.activeAffiliateClubs'),
            value: t('clubProfile.summary.clubCount', {
              count: affiliateStats.activeCount,
            }),
            numericValue: affiliateStats.activeCount,
            formatValue: (n) =>
              t('clubProfile.summary.clubCount', { count: Math.round(n) }),
            icon: <Handshake className="w-3.5 h-3.5" />,
            hint:
              totalGelar > 0
                ? t('clubProfile.summary.trophiesRecorded', {
                    count: totalGelar,
                  })
                : t('clubProfile.summary.partnershipsRecorded', {
                    count: affiliateStats.totalCount,
                  }),
          },
        ]}
      />

      {/* Sub-tab 1: Ringkasan */}
      {activeSubTab === 'SUMMARY' && (
        <div key="tab-SUMMARY" className="app-page-enter space-y-5 sm:space-y-6">
          {overviewError && (
            <AppAlert
              tone="danger"
              icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
              title={t('clubProfile.summary.loadErrorTitle')}
            >
              <span className="font-mono text-[11px] break-words">
                {overviewError}
              </span>
            </AppAlert>
          )}

          {loadingOverview ? (
            <WorkspaceSkeleton label={t('clubProfile.summary.loading')} />
          ) : (
            <>
              {/* Kartu Info Klub */}
              <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-5`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
                  <div className="flex items-center gap-2.5">
                    <Building2 className="w-4 h-4 text-[var(--club-accent-text)]" />
                    <h2 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                      {t('clubProfile.summary.infoTitle')}
                    </h2>
                  </div>
                  <AppButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenEditModal}
                    className="self-start sm:self-auto"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{t('clubProfile.summary.editInfo')}</span>
                  </AppButton>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.clubName')}
                    </span>
                    <span
                      className="text-sm font-bold text-[var(--app-text)] block truncate"
                      title={profile?.nama || currentSave.club}
                    >
                      {profile?.nama || currentSave.club}
                    </span>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.league')}
                    </span>
                    <span
                      className="text-sm font-bold text-[var(--app-text)] block truncate"
                      title={profile?.liga || currentSave.league}
                    >
                      {profile?.liga || currentSave.league}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.activeSeason')}
                    </span>
                    <span className="text-sm font-bold text-[var(--club-accent-text)] tabular-nums block">
                      {currentSeason.seasonYear}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.foundedYear')}
                    </span>
                    <span className="text-sm font-semibold text-[var(--app-text)] tabular-nums block">
                      {profile?.tahunBerdiri || (
                        <span className="text-[var(--app-text-muted)] font-normal">
                          {t('clubProfile.summary.notFilled')}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.city')}
                    </span>
                    <span className="text-sm font-semibold text-[var(--app-text)] block break-words">
                      {profile?.kota || (
                        <span className="text-[var(--app-text-muted)] font-normal">
                          {t('clubProfile.summary.notFilled')}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.stadium')}
                    </span>
                    <span className="text-sm font-semibold text-[var(--app-text)] block break-words">
                      {profile?.stadion || (
                        <span className="text-[var(--app-text-muted)] font-normal">
                          {t('clubProfile.summary.notFilled')}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="space-y-1 sm:col-span-2 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] block">
                      {t('clubProfile.summary.nickname')}
                    </span>
                    <span className="text-sm font-semibold text-[var(--app-text)] block break-words">
                      {profile?.julukan || (
                        <span className="text-[var(--app-text-muted)] font-normal">
                          {t('clubProfile.summary.notFilled')}
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Angka Penting dari Halaman Lain */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                {/* Transfer Budget Sekarang */}
                <StaggerItem index={0} className="h-full">
                  <div className={`${APP_CARD_INTERACTIVE_CLS} h-full p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-[var(--club-accent-text)]" />
                          <span>Transfer Budget</span>
                        </span>
                      </div>

                      {financeData.hasInitialBalance ? (
                        <>
                          <div
                            className={`text-2xl sm:text-3xl font-black tabular-nums tracking-tight ${
                              currentTransferBalance < 0
                                ? 'text-amber-500 dark:text-amber-300'
                                : 'text-[var(--app-text)]'
                            }`}
                          >
                            <AnimatedNumber
                              value={currentTransferBalance}
                              format={(n) =>
                                formatClubFinanceCurrency(n, financeCurrency)
                              }
                            />
                          </div>
                          {currentTransferBalance < 0 && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-300 flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{t('clubProfile.summary.balanceBelowZero')}</span>
                            </p>
                          )}
                        </>
                      ) : (
                        <div className="space-y-1">
                          <div className="text-xl font-bold text-[var(--app-text-secondary)]">
                            {t('clubProfile.summary.notSet')}
                          </div>
                          <p className="text-xs text-[var(--app-text-muted)]">
                            {t('clubProfile.summary.budgetNotSetHelp')}
                          </p>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSubTab('FINANCE')}
                      className="min-h-[36px] text-xs font-bold text-[var(--club-accent-text)] hover:underline flex items-center gap-1 cursor-pointer self-start group"
                    >
                      <span>{t('clubProfile.summary.openFinance')}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </StaggerItem>

                {/* Level Kepercayaan Owner */}
                <StaggerItem index={1} className="h-full">
                  <div className={`${APP_CARD_INTERACTIVE_CLS} h-full p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-2.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center gap-1.5">
                        <Target className="w-4 h-4 text-[var(--club-accent-text)]" />
                        <span>{t('clubProfile.summary.ownerTrust')}</span>
                      </span>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-2xl sm:text-3xl font-black text-[var(--app-text)] tabular-nums">
                          <AnimatedNumber value={ownerTrustStats.trustValue} />
                          <span className="text-sm font-semibold text-[var(--app-text-muted)] ml-1">
                            / {ownerTrustStats.trustMax}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-bold ${ownerTrustStats.zone.textClass}`}
                        >
                          {ownerTrustZoneLabel}
                        </span>
                      </div>

                      <AnimatedProgressBar
                        value={ownerTrustStats.percent}
                        max={100}
                        tone={
                          ownerTrustStats.percent >= 70
                            ? 'success'
                            : ownerTrustStats.percent >= 40
                            ? 'warning'
                            : 'danger'
                        }
                        heightClass="h-2.5"
                      />
                    </div>

                    <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                      {t('clubProfile.summary.trustScale', {
                        min: ownerTrustStats.trustMin,
                        max: ownerTrustStats.trustMax,
                      })}
                      {!ownerTrustStats.initialized
                        ? t('clubProfile.summary.trustDefault')
                        : ''}
                    </span>
                  </div>
                </StaggerItem>

                {/* Jumlah Afiliasi Aktif */}
                <StaggerItem index={2} className="h-full">
                  <div className={`${APP_CARD_INTERACTIVE_CLS} h-full p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center gap-1.5">
                        <Handshake className="w-4 h-4 text-[var(--club-accent-text)]" />
                        <span>{t('clubProfile.summary.activeAffiliateClubs')}</span>
                      </span>

                      <div className="text-2xl sm:text-3xl font-black text-[var(--app-text)] tabular-nums">
                        <AnimatedNumber value={affiliateStats.activeCount} />
                        <span className="text-sm font-semibold text-[var(--app-text-muted)] ml-1.5">
                          {t('clubProfile.summary.activeClubsSuffix')}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--app-text-secondary)]">
                        {affiliateStats.totalCount > 0
                          ? t('clubProfile.summary.totalPartnerships', {
                              count: affiliateStats.totalCount,
                            })
                          : t('clubProfile.summary.noActivePartnerships')}
                      </p>
                    </div>

                    <span className="text-[11px] text-[var(--app-text-muted)]">
                      {t('clubProfile.summary.syncedFromAffiliate')}
                    </span>
                  </div>
                </StaggerItem>
              </div>
            </>
          )}
        </div>
      )}

      {/* Sub-tab 2: Keuangan */}
      {activeSubTab === 'FINANCE' && (
        <div key="tab-FINANCE" className="app-page-enter">
          {loadingOverview ? (
            <WorkspaceSkeleton label={t('clubProfile.summary.financeLoading')} />
          ) : (
            <ClubFinanceSection
              currentSave={currentSave}
              currentSeason={currentSeason}
              seasons={seasons}
              financeData={financeData}
              currency={financeCurrency}
              externalGameDate={externalGameDate}
              onFinanceUpdated={(updated) => setFinanceData(updated)}
            />
          )}
        </div>
      )}

      {/* Sub-tab 3: Sejarah & Prestasi */}
      {activeSubTab === 'HISTORY' && (
        <div key="tab-HISTORY" className="app-page-enter space-y-5 sm:space-y-6">
          {/* Notifications */}
          {successMessage && (
            <AppAlert
              tone="success"
              icon={<CheckCircle2 className="w-4 h-4 shrink-0" />}
            >
              {successMessage}
            </AppAlert>
          )}

          {error && (
            <AppAlert
              tone="danger"
              icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
              title={t('clubProfile.summary.processErrorTitle')}
            >
              <span className="font-mono text-[11px] break-words">{error}</span>
            </AppAlert>
          )}

          {loading ? (
            <WorkspaceSkeleton
              label={t('clubProfile.summary.historyLoading', {
                club: currentSave.club,
              })}
            />
          ) : (
            <>
              {/* State A: Belum Ada Data Klub */}
              {!profile ? (
                <div className={`${APP_CARD_CLS} p-6 sm:p-10 text-center space-y-5`}>
                  <div className="w-14 h-14 rounded-2xl bg-[var(--club-primary-soft)] border border-[var(--club-primary-border)] text-[var(--club-accent-text)] flex items-center justify-center mx-auto">
                    <Trophy className="w-7 h-7" />
                  </div>

                  <div className="max-w-md mx-auto space-y-2">
                    <div className="inline-block px-3 py-1 rounded-full bg-[var(--app-surface-2)] text-[11px] font-semibold text-[var(--app-text-secondary)] border border-[var(--app-border)]">
                      {currentSave.league}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-[var(--app-text)] tracking-tight break-words">
                      {currentSave.club}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--app-text-muted)] leading-relaxed">
                      {t('clubProfile.summary.noProfileDescription')}
                    </p>
                  </div>

                  {/* AI Disclaimer Box */}
                  <div className="max-w-lg mx-auto text-left">
                    <AppAlert
                      tone="warning"
                      icon={<ShieldAlert className="w-4 h-4 shrink-0" />}
                      title={t('clubProfile.summary.aiDisclaimerTitle')}
                    >
                      <span className="text-xs">
                        {t('clubProfile.summary.aiDisclaimerPrefix')}
                        <strong>
                          &quot;{t('clubProfile.summary.statusUnverified')}&quot;
                        </strong>
                        {t('clubProfile.summary.aiDisclaimerSuffix')}
                      </span>
                    </AppAlert>
                  </div>

                  {/* Status Retry */}
                  {retryStatus && (
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs font-semibold mx-auto">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{retryStatus}</span>
                    </div>
                  )}

                  {/* AI Error Box */}
                  {aiError && (
                    <div className="max-w-xl mx-auto text-left">
                      <AppAlert
                        tone="danger"
                        icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
                        title={aiError}
                      >
                        <div className="space-y-3 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <AppButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={handleOpenEditModal}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>{t('clubProfile.summary.manualFill')}</span>
                            </AppButton>

                            {rawAiErrorDetails && (
                              <button
                                type="button"
                                onClick={() => setShowRawDetails(!showRawDetails)}
                                className="min-h-[36px] text-xs underline cursor-pointer px-2 py-1 flex items-center gap-1"
                              >
                                {showRawDetails ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>{t('clubProfile.summary.hideDetails')}</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>{t('clubProfile.summary.showDetails')}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {showRawDetails && rawAiErrorDetails && (
                            <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-rose-500/40 font-mono text-[11px] break-words max-h-40 overflow-y-auto">
                              <span className="text-[10px] opacity-75 block mb-1 uppercase font-sans font-bold">
                                {t('clubProfile.summary.rawErrorLabel')}
                              </span>
                              {rawAiErrorDetails}
                            </div>
                          )}
                        </div>
                      </AppAlert>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
                    <AppButton
                      type="button"
                      variant="primary"
                      onClick={handleGenerateAiDraft}
                      disabled={isGeneratingAi}
                      className="w-full sm:w-auto"
                    >
                      {isGeneratingAi ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>
                            {retryStatus
                              ? t('clubProfile.summary.retryWithSeconds', {
                                  status: retryStatus,
                                  seconds: elapsedSeconds,
                                })
                              : t('clubProfile.summary.generatingDraft', {
                                  seconds: elapsedSeconds,
                                })}
                          </span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>{t('clubProfile.summary.createAiDraft')}</span>
                        </>
                      )}
                    </AppButton>

                    {isGeneratingAi && (
                      <AppButton
                        type="button"
                        variant="danger"
                        onClick={handleCancelAiDraft}
                        className="w-full sm:w-auto"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{t('clubProfile.summary.cancel')}</span>
                      </AppButton>
                    )}

                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={handleOpenEditModal}
                      disabled={isGeneratingAi}
                      className="w-full sm:w-auto"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{t('clubProfile.summary.manualFill')}</span>
                    </AppButton>
                  </div>
                </div>
              ) : (
                /* State B: Tampilan Profil Sejarah & Prestasi */
                <div className="space-y-5 sm:space-y-6">
                  {/* Header Card Klub */}
                  <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-4`}>
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-xl sm:text-3xl font-black text-[var(--app-text)] tracking-tight break-words">
                            {profile.nama}
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[var(--club-primary-soft)] text-[var(--club-accent-text)] border border-[var(--club-primary-border)]">
                            {profile.liga}
                          </span>
                        </div>

                        {/* Metadata Singkat */}
                        <div className="flex flex-wrap items-center gap-y-1.5 gap-x-4 text-xs text-[var(--app-text-muted)]">
                          {profile.julukan && (
                            <div className="flex items-center gap-1">
                              <span>
                                {t('clubProfile.summary.nickname')}:
                              </span>
                              <span className="text-[var(--app-text)] font-medium break-words">
                                {profile.julukan}
                              </span>
                            </div>
                          )}
                          {profile.tahunBerdiri && (
                            <div className="flex items-center gap-1">
                              <span>
                                {t('clubProfile.summary.foundedLabel')}
                              </span>
                              <span className="text-[var(--app-text)] font-medium tabular-nums">
                                {profile.tahunBerdiri}
                              </span>
                            </div>
                          )}
                          {profile.kota && (
                            <div className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              <span className="text-[var(--app-text)] font-medium">
                                {profile.kota}
                              </span>
                            </div>
                          )}
                          {profile.stadion && (
                            <div className="flex items-center gap-1">
                              <span>{t('clubProfile.summary.stadium')}:</span>
                              <span className="text-[var(--app-text)] font-medium">
                                {profile.stadion}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Status Verifikasi & Action Buttons */}
                      <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-2.5 shrink-0">
                        {profile.statusVerifikasi === 'terverifikasi' ? (
                          <StatusBadge
                            tone="success"
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            className="px-3 py-1 text-xs"
                          >
                            <span>{t('clubProfile.summary.verified')}</span>
                            {profile.tanggalTerakhirDiperiksa && (
                              <span className="text-[10px] opacity-80 font-normal tabular-nums ml-1">
                                ({profile.tanggalTerakhirDiperiksa})
                              </span>
                            )}
                          </StatusBadge>
                        ) : (
                          <StatusBadge
                            tone="warning"
                            icon={<AlertTriangle className="w-3.5 h-3.5" />}
                            className="px-3 py-1 text-xs"
                          >
                            {t('clubProfile.summary.unverified')}
                          </StatusBadge>
                        )}

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                          {profile.statusVerifikasi !== 'terverifikasi' && (
                            <AppButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={handleMarkVerified}
                              title={t('clubProfile.summary.markVerifiedTitle')}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {t('clubProfile.summary.markVerifiedButton')}
                              </span>
                            </AppButton>
                          )}

                          <AppButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleOpenEditModal}
                            title={t('clubProfile.summary.editAllTitle')}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>{t('clubProfile.summary.editData')}</span>
                          </AppButton>

                          <AppButton
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleGenerateAiDraft}
                            disabled={isGeneratingAi}
                            title={t('clubProfile.summary.regenerateTitle')}
                          >
                            <RotateCcw
                              className={`w-3.5 h-3.5 ${
                                isGeneratingAi
                                  ? 'animate-spin text-[var(--club-accent-text)]'
                                  : ''
                              }`}
                            />
                            <span>
                              {isGeneratingAi
                                ? retryStatus
                                  ? t('clubProfile.summary.retryWithSeconds', {
                                      status: retryStatus,
                                      seconds: elapsedSeconds,
                                    })
                                  : t('clubProfile.summary.generatingDraft', {
                                      seconds: elapsedSeconds,
                                    })
                                : t('clubProfile.summary.regenerateAi')}
                            </span>
                          </AppButton>

                          {isGeneratingAi && (
                            <AppButton
                              type="button"
                              variant="danger"
                              size="sm"
                              onClick={handleCancelAiDraft}
                              title={t('clubProfile.summary.cancelAiTitle')}
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{t('clubProfile.summary.cancel')}</span>
                            </AppButton>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Status Retry in State B */}
                    {retryStatus && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>{retryStatus}</span>
                      </div>
                    )}

                    {/* AI Error Box in State B */}
                    {aiError && (
                      <AppAlert
                        tone="danger"
                        icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
                        title={aiError}
                      >
                        <div className="space-y-3 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <AppButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={handleOpenEditModal}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>{t('clubProfile.summary.manualFill')}</span>
                            </AppButton>

                            {rawAiErrorDetails && (
                              <button
                                type="button"
                                onClick={() => setShowRawDetails(!showRawDetails)}
                                className="min-h-[36px] text-xs underline cursor-pointer px-2 py-1 flex items-center gap-1"
                              >
                                {showRawDetails ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>{t('clubProfile.summary.hideDetails')}</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>{t('clubProfile.summary.showDetails')}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {showRawDetails && rawAiErrorDetails && (
                            <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-rose-500/40 font-mono text-[11px] break-words max-h-40 overflow-y-auto">
                              <span className="text-[10px] opacity-75 block mb-1 uppercase font-sans font-bold">
                                {t('clubProfile.summary.rawErrorLabel')}
                              </span>
                              {rawAiErrorDetails}
                            </div>
                          )}
                        </div>
                      </AppAlert>
                    )}

                    {/* Peringatan Wajib untuk Status Belum Diverifikasi */}
                    {profile.statusVerifikasi === 'belum diverifikasi' && (
                      <AppAlert
                        tone="warning"
                        icon={<ShieldAlert className="w-4 h-4 shrink-0" />}
                        title={t('clubProfile.summary.validationWarningTitle')}
                      >
                        {t('clubProfile.summary.validationWarningBody')}
                      </AppAlert>
                    )}
                  </div>

                  {/* Bagian 1: Ringkasan Sejarah di Atas */}
                  <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-3`}>
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--app-border)]">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-[var(--club-accent-text)]" />
                        <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                          {t('clubProfile.summary.summaryTitle')}
                        </h3>
                      </div>
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border border-[var(--app-border)] font-mono tabular-nums shrink-0">
                        {t('clubProfile.summary.wordCount', {
                          count: countWords(profile.ringkasanSejarah),
                        })}
                      </span>
                    </div>

                    {profile.ringkasanSejarah ? (
                      <p className="text-sm text-[var(--app-text)] leading-relaxed whitespace-pre-line font-serif italic break-words">
                        &ldquo;{profile.ringkasanSejarah}&rdquo;
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--app-text-muted)] italic">
                        {t('clubProfile.summary.noSummary')}
                      </p>
                    )}
                  </div>

                  {/* Bagian 2: Daftar Gelar Juara (Mobile Cards + Desktop Table with Kolom) */}
                  <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-3`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--app-border)]">
                      <div className="flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-[var(--club-accent-text)]" />
                        <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                          {t('clubProfile.summary.titlesTitle')}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone="accent" className="tabular-nums">
                          {t('clubProfile.summary.totalTrophies', {
                            count: totalGelar,
                          })}
                        </StatusBadge>
                        {profile.daftarGelar.length > 0 && (
                          <>
                            <TableDensityControl
                              density={titleDensity}
                              onChange={setTitleDensity}
                            />
                            <ColumnVisibilityControl
                              columns={CLUB_TITLE_COLUMNS}
                              isVisible={isTitleColVisible}
                              onToggle={toggleTitleCol}
                              onReset={resetTitleCols}
                              hiddenCount={hiddenTitleColsCount}
                            />
                          </>
                        )}
                      </div>
                    </div>

                    {profile.daftarGelar.length === 0 ? (
                      <AppEmptyState
                        icon={<Trophy className="w-6 h-6" />}
                        title={t('clubProfile.summary.noTitlesTitle')}
                        description={t('clubProfile.summary.noTitlesDescription')}
                        className="border-dashed shadow-none"
                      />
                    ) : (
                      <>
                        {/* Mobile Cards (< 768px) */}
                        <div className="md:hidden space-y-2.5">
                          {profile.daftarGelar.map((gelar, idx) => (
                            <StaggerItem key={gelar.id} index={idx}>
                              <div className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                                    <span
                                      className="text-sm font-bold text-[var(--app-text)] truncate"
                                      title={gelar.namaKompetisi}
                                    >
                                      {gelar.namaKompetisi}
                                    </span>
                                  </div>
                                  <StatusBadge tone="accent" className="tabular-nums shrink-0">
                                    {gelar.jumlah}x
                                  </StatusBadge>
                                </div>
                                <div className="text-xs text-[var(--app-text-secondary)] leading-relaxed font-mono break-words">
                                  <span className="text-[var(--app-text-muted)] font-sans text-[11px] uppercase tracking-wider mr-1.5">
                                    {t('clubProfile.summary.yearLabel')}
                                  </span>
                                  {gelar.daftarTahun || '-'}
                                </div>
                              </div>
                            </StaggerItem>
                          ))}
                        </div>

                        {/* Desktop Table (>= 768px) */}
                        <ScrollableTableContainer className="hidden md:block rounded-xl border border-[var(--app-border)]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-b border-[var(--app-border)] uppercase tracking-wider text-[11px]">
                              <tr>
                                <th className={`${isTitleCompact ? 'py-2 px-3' : 'py-3 px-4'} font-semibold`}>
                                  {t('clubProfile.summary.competitionName')}
                                </th>
                                {isTitleColVisible('jumlah') && (
                                  <th className={`${isTitleCompact ? 'py-2 px-3' : 'py-3 px-4'} font-semibold text-center w-28`}>
                                    {t('clubProfile.summary.amount')}
                                  </th>
                                )}
                                {isTitleColVisible('tahun') && (
                                  <th className={`${isTitleCompact ? 'py-2 px-3' : 'py-3 px-4'} font-semibold`}>
                                    {t('clubProfile.summary.yearsList')}
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--app-border)] text-[var(--app-text)]">
                              {profile.daftarGelar.map((gelar) => (
                                <tr
                                  key={gelar.id}
                                  className="hover:bg-[var(--app-surface-2)]/60 transition-colors"
                                >
                                  <td className={`${isTitleCompact ? 'py-2 px-3' : 'py-3 px-4'} font-bold`}>
                                    <div className="flex items-center gap-2">
                                      <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                      <span
                                        className="truncate max-w-[260px]"
                                        title={gelar.namaKompetisi}
                                      >
                                        {gelar.namaKompetisi}
                                      </span>
                                    </div>
                                  </td>
                                  {isTitleColVisible('jumlah') && (
                                    <td className={`${isTitleCompact ? 'py-2 px-3' : 'py-3 px-4'} text-center tabular-nums`}>
                                      <StatusBadge tone="accent" className="tabular-nums">
                                        {gelar.jumlah}x
                                      </StatusBadge>
                                    </td>
                                  )}
                                  {isTitleColVisible('tahun') && (
                                    <td className={`${isTitleCompact ? 'py-2 px-3' : 'py-3 px-4'} text-[var(--app-text-secondary)] leading-relaxed font-mono text-[11px] break-words`}>
                                      {gelar.daftarTahun || (
                                        <span className="opacity-50">-</span>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </ScrollableTableContainer>
                      </>
                    )}
                  </div>

                  {/* Bagian 3: Daftar Posisi Liga Musim Terakhir (5 musim) */}
                  <div className={`${APP_CARD_CLS} p-4 sm:p-6 space-y-3`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--app-border)]">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[var(--club-accent-text)]" />
                        <h3 className="text-sm font-bold text-[var(--app-text)] uppercase tracking-wider">
                          {t('clubProfile.summary.leaguePositionsTitle')}
                        </h3>
                      </div>
                      <span className="text-[11px] text-[var(--app-text-muted)]">
                        {t('clubProfile.summary.division', {
                          league: profile.liga,
                        })}
                      </span>
                    </div>

                    {profile.posisiLigaMusimTerakhir.length === 0 ? (
                      <div className="py-8 text-center text-[var(--app-text-muted)] text-xs italic">
                        {t('clubProfile.summary.noLeaguePositions')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 pt-1">
                        {profile.posisiLigaMusimTerakhir.map((pos) => {
                          const isJuara =
                            String(pos.posisi).toLowerCase().includes('juara') ||
                            pos.posisi === 1 ||
                            pos.posisi === '1';

                          return (
                            <div
                              key={pos.id}
                              className={`p-3.5 rounded-xl border flex flex-col items-center justify-center text-center transition-colors ${
                                isJuara
                                  ? 'bg-amber-500/10 border-amber-500/40'
                                  : 'bg-[var(--app-surface-2)] border-[var(--app-border)]'
                              }`}
                            >
                              <span className="text-xs text-[var(--app-text-muted)] font-medium mb-1 tabular-nums">
                                {t('clubProfile.summary.season', {
                                  season: pos.musim,
                                })}
                              </span>
                              <div className="text-lg font-black text-[var(--app-text)] flex items-center gap-1 tabular-nums">
                                {isJuara && (
                                  <Trophy className="w-4 h-4 text-amber-500 inline shrink-0" />
                                )}
                                <span>
                                  {typeof pos.posisi === 'number'
                                    ? t('clubProfile.summary.positionHash', {
                                        position: pos.posisi,
                                      })
                                    : pos.posisi || '-'}
                                </span>
                              </div>
                              {isJuara && (
                                <span className="text-[10px] text-amber-600 dark:text-amber-300 font-bold uppercase tracking-wider mt-1">
                                  {t('clubProfile.summary.leagueChampion')}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Bagian 4: Catatan Sumber & Terakhir Diperiksa */}
                  <div className={`${APP_CARD_CLS} p-4 text-xs text-[var(--app-text-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                    <div className="flex items-start gap-2 min-w-0">
                      <Info className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="break-words min-w-0">
                        <span className="font-semibold text-[var(--app-text)]">
                          {t('clubProfile.summary.sourceNotes')}
                        </span>{' '}
                        <span>
                          {profile.sumber || t('clubProfile.summary.noSourceNotes')}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] shrink-0 tabular-nums">
                      {t('clubProfile.summary.lastChecked')}{' '}
                      <span className="text-[var(--app-text)] font-medium">
                        {profile.tanggalTerakhirDiperiksa ||
                          t('clubProfile.summary.notChecked')}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modal: Edit Data Klub Lengkap */}
      <ResponsiveModal
        isOpen={isEditModalOpen && Boolean(editForm)}
        onClose={() => setIsEditModalOpen(false)}
        closeDisabled={savingEdit}
        title={
          editForm
            ? t('clubProfile.summary.editTitle', { club: editForm.nama })
            : t('clubProfile.summary.editProfileTitle')
        }
        icon={<Edit2 className="w-4 h-4 text-[var(--club-accent-text)]" />}
        maxWidthClass="md:max-w-3xl"
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <AppButton
              type="button"
              variant="outline"
              onClick={() => setIsEditModalOpen(false)}
              disabled={savingEdit}
            >
              {t('clubProfile.summary.cancel')}
            </AppButton>
            <AppButton
              type="submit"
              form="club-profile-edit-form"
              variant="primary"
              disabled={savingEdit}
            >
              {savingEdit ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('clubProfile.summary.saving')}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{t('clubProfile.summary.saveChanges')}</span>
                </>
              )}
            </AppButton>
          </div>
        }
      >
        {editForm && (
          <form
            id="club-profile-edit-form"
            onSubmit={handleSaveEdit}
            className="space-y-5"
          >
            {editError && (
              <AppAlert
                tone="danger"
                icon={<AlertTriangle className="w-4 h-4 shrink-0" />}
              >
                <span className="font-mono text-[11px] break-words">
                  {editError}
                </span>
              </AppAlert>
            )}

            {/* Profil Dasar */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                {t('clubProfile.summary.section1')}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.clubName')}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editForm.nama}
                    onChange={(e) =>
                      setEditForm({ ...editForm, nama: e.target.value })
                    }
                    className={APP_INPUT_CLS}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.league')}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editForm.liga}
                    onChange={(e) =>
                      setEditForm({ ...editForm, liga: e.target.value })
                    }
                    className={APP_INPUT_CLS}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.foundedYear')}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editForm.tahunBerdiri ?? ''}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        tahunBerdiri: e.target.value ? e.target.value : null,
                      })
                    }
                    placeholder={t('clubProfile.summary.foundedPlaceholder')}
                    className={`${APP_INPUT_CLS} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.nickname')}
                  </label>
                  <input
                    type="text"
                    value={editForm.julukan}
                    onChange={(e) =>
                      setEditForm({ ...editForm, julukan: e.target.value })
                    }
                    placeholder={t('clubProfile.summary.nicknamePlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.city')}
                  </label>
                  <input
                    type="text"
                    value={editForm.kota}
                    onChange={(e) =>
                      setEditForm({ ...editForm, kota: e.target.value })
                    }
                    placeholder={t('clubProfile.summary.cityPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.stadium')}
                  </label>
                  <input
                    type="text"
                    value={editForm.stadion}
                    onChange={(e) =>
                      setEditForm({ ...editForm, stadion: e.target.value })
                    }
                    placeholder={t('clubProfile.summary.stadiumPlaceholder')}
                    className={APP_INPUT_CLS}
                  />
                </div>
              </div>
            </div>

            {/* Ringkasan Sejarah */}
            <div className="space-y-1.5 pt-3 border-t border-[var(--app-border)]">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                  {t('clubProfile.summary.summarySection')}
                </label>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    countWords(editForm.ringkasanSejarah) > 80
                      ? 'text-rose-500 font-bold'
                      : 'text-[var(--app-text-muted)]'
                  }`}
                >
                  {t('clubProfile.summary.wordCount', {
                    count: countWords(editForm.ringkasanSejarah),
                  })}
                </span>
              </div>
              <textarea
                value={editForm.ringkasanSejarah}
                onChange={(e) =>
                  setEditForm({ ...editForm, ringkasanSejarah: e.target.value })
                }
                rows={4}
                placeholder={t('clubProfile.summary.summaryPlaceholder')}
                className={`${APP_TEXTAREA_CLS} resize-none`}
              />
              {countWords(editForm.ringkasanSejarah) > 80 && (
                <p className="text-[11px] text-rose-500 font-medium">
                  {t('clubProfile.summary.summaryTooLong')}
                </p>
              )}
            </div>

            {/* Tabel Gelar Juara */}
            <div className="space-y-2 pt-3 border-t border-[var(--app-border)]">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                  {t('clubProfile.summary.titlesSection')}
                </h4>
                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setEditForm({
                      ...editForm,
                      daftarGelar: [
                        ...editForm.daftarGelar,
                        {
                          id: `gelar_${Date.now()}`,
                          namaKompetisi: '',
                          jumlah: 1,
                          daftarTahun: '',
                        },
                      ],
                    })
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('clubProfile.summary.addTitle')}</span>
                </AppButton>
              </div>

              <div className="space-y-2">
                {editForm.daftarGelar.map((gelar, idx) => (
                  <div
                    key={gelar.id}
                    className="p-3 bg-[var(--app-surface-2)] rounded-xl border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center gap-2 text-xs"
                  >
                    <input
                      type="text"
                      value={gelar.namaKompetisi}
                      onChange={(e) => {
                        const updated = [...editForm.daftarGelar];
                        updated[idx].namaKompetisi = e.target.value;
                        setEditForm({ ...editForm, daftarGelar: updated });
                      }}
                      placeholder={t('clubProfile.summary.competitionPlaceholder')}
                      className={`${APP_INPUT_CLS} sm:flex-1`}
                      required
                    />
                    <div className="flex items-center gap-2 sm:flex-1">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={gelar.jumlah}
                        onChange={(e) => {
                          const updated = [...editForm.daftarGelar];
                          updated[idx].jumlah = parseInt(e.target.value, 10) || 1;
                          setEditForm({ ...editForm, daftarGelar: updated });
                        }}
                        placeholder={t('clubProfile.summary.amountShort')}
                        className={`${APP_INPUT_CLS} !w-20 text-center tabular-nums shrink-0`}
                        required
                      />
                      <input
                        type="text"
                        value={gelar.daftarTahun}
                        onChange={(e) => {
                          const updated = [...editForm.daftarGelar];
                          updated[idx].daftarTahun = e.target.value;
                          setEditForm({ ...editForm, daftarGelar: updated });
                        }}
                        placeholder={t('clubProfile.summary.yearsPlaceholder')}
                        className={`${APP_INPUT_CLS} flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = editForm.daftarGelar.filter(
                            (_, i) => i !== idx
                          );
                          setEditForm({ ...editForm, daftarGelar: updated });
                        }}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                        title={t('clubProfile.summary.deleteTitleRow')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Posisi Liga Musim Terakhir (5 Musim) */}
            <div className="space-y-2 pt-3 border-t border-[var(--app-border)]">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                  {t('clubProfile.summary.positionsSection')}
                </h4>
                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setEditForm({
                      ...editForm,
                      posisiLigaMusimTerakhir: [
                        ...editForm.posisiLigaMusimTerakhir,
                        {
                          id: `posisi_${Date.now()}`,
                          musim: '',
                          posisi: '',
                        },
                      ],
                    })
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('clubProfile.summary.addSeason')}</span>
                </AppButton>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {editForm.posisiLigaMusimTerakhir.map((pos, idx) => (
                  <div
                    key={pos.id}
                    className="p-2.5 bg-[var(--app-surface-2)] rounded-xl border border-[var(--app-border)] flex items-center gap-2 text-xs"
                  >
                    <input
                      type="text"
                      value={pos.musim}
                      onChange={(e) => {
                        const updated = [...editForm.posisiLigaMusimTerakhir];
                        updated[idx].musim = e.target.value;
                        setEditForm({
                          ...editForm,
                          posisiLigaMusimTerakhir: updated,
                        });
                      }}
                      placeholder="2023/24"
                      className={`${APP_INPUT_CLS} !w-24 sm:!w-28 tabular-nums`}
                      required
                    />
                    <input
                      type="text"
                      value={pos.posisi}
                      onChange={(e) => {
                        const updated = [...editForm.posisiLigaMusimTerakhir];
                        updated[idx].posisi = e.target.value;
                        setEditForm({
                          ...editForm,
                          posisiLigaMusimTerakhir: updated,
                        });
                      }}
                      placeholder={t('clubProfile.summary.positionPlaceholder')}
                      className={`${APP_INPUT_CLS} flex-1`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const updated = editForm.posisiLigaMusimTerakhir.filter(
                          (_, i) => i !== idx
                        );
                        setEditForm({
                          ...editForm,
                          posisiLigaMusimTerakhir: updated,
                        });
                      }}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                      title={t('clubProfile.summary.deleteSeasonPosition')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Status Verifikasi, Tanggal & Sumber */}
            <div className="space-y-3 pt-3 border-t border-[var(--app-border)]">
              <h4 className="text-xs font-bold text-[var(--club-accent-text)] uppercase tracking-wider">
                {t('clubProfile.summary.statusSection')}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.verificationStatus')}
                  </label>
                  <select
                    value={editForm.statusVerifikasi}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        statusVerifikasi: e.target.value as VerificationStatus,
                      })
                    }
                    className={`${APP_SELECT_CLS} w-full`}
                  >
                    <option value="belum diverifikasi">
                      {t('clubProfile.summary.statusUnverified')}
                    </option>
                    <option value="terverifikasi">
                      {t('clubProfile.summary.verified')}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                    {t('clubProfile.summary.lastCheckedDate')}
                  </label>
                  <DatePicker
                    value={editForm.tanggalTerakhirDiperiksa || ''}
                    onChange={(iso) =>
                      setEditForm({
                        ...editForm,
                        tanggalTerakhirDiperiksa: iso || null,
                      })
                    }
                    clearable={true}
                    size="sm"
                    label={t('clubProfile.summary.lastCheckedDate')}
                    ariaLabel={t('clubProfile.summary.lastCheckedDate')}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--app-text-secondary)] uppercase tracking-wider mb-1">
                  {t('clubProfile.summary.sourceData')}
                </label>
                <input
                  type="text"
                  value={editForm.sumber}
                  onChange={(e) =>
                    setEditForm({ ...editForm, sumber: e.target.value })
                  }
                  placeholder={t('clubProfile.summary.sourcePlaceholder')}
                  className={APP_INPUT_CLS}
                />
              </div>
            </div>
          </form>
        )}
      </ResponsiveModal>
    </div>
  );
};
