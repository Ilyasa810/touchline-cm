import React, { useEffect, useMemo, useState } from 'react';
import {
  CareerSave,
  DEFAULT_AFFILIATE_REL_EVENT_TEMPLATES,
  DEFAULT_EVENT_INBOX_SETTINGS,
  DEFAULT_OWNER_OBJECTIVE_AUTO_TEMPLATES,
  DEFAULT_TRUST_EVENT_TEMPLATES,
  EventEngineEventType,
  EventEngineFrequency,
  EventEngineSentiment,
  EventEngineUncertaintyLevel,
  EventInboxData,
  EventInboxItem,
  EventInboxRelatedTab,
  EventInboxSettings,
  OwnerObjectiveAutoTemplate,
  TrustEventTemplate,
  AffiliateRelEventTemplate,
  UnexpectedEventsData,
} from '../types';
import {
  getEventInbox,
  getUnexpectedEvents,
  sanitizeEventInboxData,
  sanitizeUnexpectedEventsData,
  saveEventInbox,
  saveUnexpectedEvents,
} from '../services/db';
import { formatFirestoreError } from '../lib/firebase';
import {
  ALL_INBOX_EVENT_TYPES,
  calculateWeeklyEventChance,
  EVENT_ENGINE_FREQUENCY_META,
  EVENT_ENGINE_UNCERTAINTY_META,
  EVENT_TYPE_META,
  formatMonthKeyLabel,
  LOTTERY_EVENT_TYPES,
  SENTIMENT_META,
} from '../utils/eventEngine';
import { formatGameDateLabel } from '../utils/medicalCenter';
import {
  Inbox,
  Settings,
  CheckCheck,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Edit2,
  RotateCcw,
  Sparkles,
  Dices,
  AlertTriangle,
  Eye,
  EyeOff,
  Search,
} from 'lucide-react';
import {
  APP_CARD_CLS,
  APP_INPUT_CLS,
  APP_SELECT_CLS,
  AppAlert,
  AppButton,
  AppEmptyState,
  ColumnDef,
  ColumnVisibilityControl,
  LoadMoreControls,
  PageHeroBand,
  ResponsiveActionMenu,
  ResponsiveFilterControls,
  ResponsiveModal,
  ScrollableTableContainer,
  StaggerItem,
  StatusBadge,
  TableDensityControl,
  WorkspaceSkeleton,
  useColumnVisibility,
  useDebouncedValue,
  useTableDensity,
} from './ui/DesignSystem';

const INBOX_COLUMNS: ColumnDef[] = [
  { id: 'event', label: 'Kejadian & Ringkasan', locked: true },
  { id: 'type', label: 'Jenis', defaultVisible: true },
  { id: 'date', label: 'Tanggal Game', defaultVisible: true },
  { id: 'source', label: 'Sumber', defaultVisible: true },
  { id: 'status', label: 'Status', defaultVisible: true },
  { id: 'actions', label: 'Aksi', locked: true },
];

interface EventInboxViewProps {
  currentSave: CareerSave;
  onNavigateTab: (tab: EventInboxRelatedTab) => void;
  onUnreadCountChange: (unreadCount: number) => void;
  externalInboxData?: EventInboxData | null;
  onInboxDataSynced?: (data: EventInboxData) => void;
  onUnexpectedDataSynced?: (data: UnexpectedEventsData) => void;
}

type StatusFilter = 'ALL' | 'UNREAD' | 'READ';
type TypeFilter = 'ALL' | EventEngineEventType;
type BankEditorTab = 'GENERAL' | 'OWNER_TEMPLATES' | 'TRUST_BANK' | 'AFFILIATE_BANK';

export const EventInboxView: React.FC<EventInboxViewProps> = ({
  currentSave,
  onNavigateTab,
  onUnreadCountChange,
  externalInboxData,
  onInboxDataSynced,
  onUnexpectedDataSynced,
}) => {
  const [data, setData] = useState<EventInboxData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & UI toggles
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 220);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [visibleCount, setVisibleCount] = useState(20);
  const [expandedDrawIds, setExpandedDrawIds] = useState<Record<string, boolean>>({});
  const [showSettings, setShowSettings] = useState(false);
  const [bankTab, setBankTab] = useState<BankEditorTab>('GENERAL');
  const colVis = useColumnVisibility('event_inbox_table', INBOX_COLUMNS);
  const { density, setDensity, isCompact } = useTableDensity('event_inbox_table');

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState<EventInboxSettings>(
    DEFAULT_EVENT_INBOX_SETTINGS
  );

  // Bank item editors (Owner Obj template)
  const [editingOwnerTpl, setEditingOwnerTpl] = useState<OwnerObjectiveAutoTemplate | null>(null);
  const [ownerTplFormOpen, setOwnerTplFormOpen] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplHasProgress, setTplHasProgress] = useState(false);
  const [tplProgressTarget, setTplProgressTarget] = useState('5');
  const [tplProgressUnit, setTplProgressUnit] = useState('');
  const [tplDeadlinePref, setTplDeadlinePref] = useState<'END_OF_SEASON' | 'MID_SEASON' | 'NONE'>('END_OF_SEASON');
  const [tplReward, setTplReward] = useState('');
  const [tplRewardMin, setTplRewardMin] = useState('');
  const [tplRewardMax, setTplRewardMax] = useState('');
  const [tplRewardPrefix, setTplRewardPrefix] = useState('€');
  const [tplPenalty, setTplPenalty] = useState('');
  const [tplPenaltyMin, setTplPenaltyMin] = useState('');
  const [tplPenaltyMax, setTplPenaltyMax] = useState('');
  const [tplPenaltyPrefix, setTplPenaltyPrefix] = useState('€');

  // Bank item editor (Trust Event OR Affiliate Rel Event)
  const [bankEditKind, setBankEditKind] = useState<'TRUST' | 'AFFILIATE' | null>(null);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankTitle, setBankTitle] = useState('');
  const [bankDesc, setBankDesc] = useState('');
  const [bankSentiment, setBankSentiment] = useState<EventEngineSentiment>('positive');
  const [bankMinDelta, setBankMinDelta] = useState('2');
  const [bankMaxDelta, setBankMaxDelta] = useState('5');

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const fetched = await getEventInbox(currentSave.id);
        if (!mounted) return;
        const clean = fetched
          ? sanitizeEventInboxData(
              currentSave.id,
              fetched.userId || currentSave.userId,
              fetched
            )
          : sanitizeEventInboxData(currentSave.id, currentSave.userId, {});
        setData(clean);
        setSettingsDraft(clean.settings);
        onUnreadCountChange(clean.events.filter((e) => e.status === 'UNREAD').length);
        onInboxDataSynced?.(clean);
      } catch (err) {
        if (mounted) setError(formatFirestoreError(err));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [currentSave.id, currentSave.userId, onUnreadCountChange, onInboxDataSynced]);

  useEffect(() => {
    if (!externalInboxData || externalInboxData.saveId !== currentSave.id) return;
    setData((prev) => {
      if (!prev) return externalInboxData;
      const prevUnread = prev.events.filter((e) => e.status === 'UNREAD').length;
      const nextUnread = externalInboxData.events.filter(
        (e) => e.status === 'UNREAD'
      ).length;
      if (
        prev.updatedAt === externalInboxData.updatedAt &&
        prev.events.length === externalInboxData.events.length &&
        prevUnread === nextUnread
      ) {
        return prev;
      }
      return externalInboxData;
    });
  }, [externalInboxData, currentSave.id]);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const persistInbox = async (next: EventInboxData, successMsg?: string) => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveEventInbox(currentSave.id, currentSave.userId, next);
      setData(saved);
      setSettingsDraft(saved.settings);
      onUnreadCountChange(saved.events.filter((e) => e.status === 'UNREAD').length);
      onInboxDataSynced?.(saved);
      if (successMsg) showTempNotice(successMsg);
      return saved;
    } catch (err) {
      setError(formatFirestoreError(err));
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const events = useMemo(() => {
    const list = [...(data?.events || [])];
    return list.sort((a, b) => {
      const dc = (b.gameDate || '').localeCompare(a.gameDate || '');
      if (dc !== 0) return dc;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [data?.events]);

  const unreadCount = useMemo(
    () => events.filter((e) => e.status === 'UNREAD').length,
    [events]
  );

  const filteredEvents = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return events.filter((ev) => {
      if (typeFilter !== 'ALL' && ev.eventType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.summary} ${ev.gameDate || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, typeFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    setVisibleCount(20);
  }, [typeFilter, statusFilter, debouncedSearch, currentSave.id]);

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleCount),
    [filteredEvents, visibleCount]
  );

  const activeFilterCount =
    (typeFilter !== 'ALL' ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0);

  const handleToggleReadStatus = async (item: EventInboxItem) => {
    if (!data) return;
    const nextStatus: 'READ' | 'UNREAD' =
      item.status === 'UNREAD' ? 'READ' : 'UNREAD';
    const nextEvents: EventInboxItem[] = data.events.map((e) =>
      e.id === item.id ? { ...e, status: nextStatus } : e
    );
    await persistInbox({ ...data, events: nextEvents });
  };

  const handleMarkAllRead = async () => {
    if (!data || unreadCount === 0) return;
    const nextEvents = data.events.map((e) => ({ ...e, status: 'READ' as const }));
    await persistInbox(
      { ...data, events: nextEvents },
      'Semua kejadian ditandai sudah dilihat.'
    );
  };

  const handleOpenRelated = async (item: EventInboxItem) => {
    if (data && item.status === 'UNREAD') {
      const nextEvents = data.events.map((e) =>
        e.id === item.id ? { ...e, status: 'READ' as const } : e
      );
      try {
        await persistInbox({ ...data, events: nextEvents });
      } catch {
        // Tetap navigasi meski update status gagal
      }
    }
    onNavigateTab(item.relatedTab);
  };

  const handleSaveSettings = async (customSettings?: EventInboxSettings, msg?: string) => {
    if (!data) return;
    const targetSettings = customSettings || settingsDraft;
    await persistInbox(
      {
        ...data,
        settings: targetSettings,
      },
      msg || 'Pengaturan Mesin Kejadian disimpan.'
    );

    const ueCfg = targetSettings.eventConfigs?.UNEXPECTED_EVENT;
    try {
      const fetchedUe = await getUnexpectedEvents(currentSave.id);
      const cleanUe = fetchedUe
        ? sanitizeUnexpectedEventsData(
            currentSave.id,
            fetchedUe.userId || currentSave.userId,
            fetchedUe
          )
        : sanitizeUnexpectedEventsData(currentSave.id, currentSave.userId, {});
      const nextEnabled = ueCfg ? ueCfg.enabled : cleanUe.settings.enabled;
      const nextBaseChance = ueCfg
        ? ueCfg.baseChancePercent
        : cleanUe.settings.baseChancePercent;
      const nextMinDeadline = targetSettings.minTaskDeadlineDays ?? cleanUe.settings.minTaskDeadlineDays;
      if (
        cleanUe.settings.enabled !== nextEnabled ||
        cleanUe.settings.baseChancePercent !== nextBaseChance ||
        cleanUe.settings.minTaskDeadlineDays !== nextMinDeadline
      ) {
        const savedUe = await saveUnexpectedEvents(
          currentSave.id,
          currentSave.userId,
          {
            ...cleanUe,
            settings: {
              ...cleanUe.settings,
              enabled: nextEnabled,
              baseChancePercent: nextBaseChance,
              minTaskDeadlineDays: nextMinDeadline,
            },
          }
        );
        onUnexpectedDataSynced?.(savedUe);
      }
    } catch (syncErr) {
      setError(formatFirestoreError(syncErr));
    }
  };

  const handleResetSettings = async () => {
    const fresh = JSON.parse(
      JSON.stringify(DEFAULT_EVENT_INBOX_SETTINGS)
    ) as EventInboxSettings;
    setSettingsDraft(fresh);
    await handleSaveSettings(fresh, 'Pengaturan dikembalikan ke nilai bawaan.');
  };

  // Owner Objective Auto-Template Handlers
  const openAddOwnerTpl = () => {
    setEditingOwnerTpl(null);
    setTplTitle('');
    setTplDesc('');
    setTplHasProgress(false);
    setTplProgressTarget('5');
    setTplProgressUnit('');
    setTplDeadlinePref('END_OF_SEASON');
    setTplReward('');
    setTplRewardMin('');
    setTplRewardMax('');
    setTplRewardPrefix('€');
    setTplPenalty('');
    setTplPenaltyMin('');
    setTplPenaltyMax('');
    setTplPenaltyPrefix('€');
    setOwnerTplFormOpen(true);
  };

  const openEditOwnerTpl = (tpl: OwnerObjectiveAutoTemplate) => {
    setEditingOwnerTpl(tpl);
    setTplTitle(tpl.title);
    setTplDesc(tpl.description);
    setTplHasProgress(tpl.hasProgress);
    setTplProgressTarget(
      tpl.progressTarget !== null ? String(tpl.progressTarget) : '5'
    );
    setTplProgressUnit(tpl.progressUnit || '');
    setTplDeadlinePref(tpl.deadlinePreference);
    setTplReward(tpl.rewardDescription || '');
    setTplRewardMin(
      tpl.rewardValueMin !== null && tpl.rewardValueMin !== undefined
        ? String(tpl.rewardValueMin)
        : ''
    );
    setTplRewardMax(
      tpl.rewardValueMax !== null && tpl.rewardValueMax !== undefined
        ? String(tpl.rewardValueMax)
        : ''
    );
    setTplRewardPrefix(tpl.rewardValuePrefix ?? '€');
    setTplPenalty(tpl.penaltyDescription || '');
    setTplPenaltyMin(
      tpl.penaltyValueMin !== null && tpl.penaltyValueMin !== undefined
        ? String(tpl.penaltyValueMin)
        : ''
    );
    setTplPenaltyMax(
      tpl.penaltyValueMax !== null && tpl.penaltyValueMax !== undefined
        ? String(tpl.penaltyValueMax)
        : ''
    );
    setTplPenaltyPrefix(tpl.penaltyValuePrefix ?? '€');
    setOwnerTplFormOpen(true);
  };

  const parseOptionalRangeNum = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.round(n));
  };

  const handleSaveOwnerTpl = async () => {
    const cleanTitle = tplTitle.trim();
    if (!cleanTitle) {
      setError('Judul templat objektif owner wajib diisi.');
      return;
    }
    const parsedTarget = tplHasProgress
      ? Math.max(1, Math.round(Number(tplProgressTarget) || 1))
      : null;

    const rMinRaw = parseOptionalRangeNum(tplRewardMin);
    const rMaxRaw = parseOptionalRangeNum(tplRewardMax);
    const rMin = rMinRaw ?? rMaxRaw;
    const rMax = rMaxRaw !== null && rMin !== null ? Math.max(rMin, rMaxRaw) : rMin;

    const pMinRaw = parseOptionalRangeNum(tplPenaltyMin);
    const pMaxRaw = parseOptionalRangeNum(tplPenaltyMax);
    const pMin = pMinRaw ?? pMaxRaw;
    const pMax = pMaxRaw !== null && pMin !== null ? Math.max(pMin, pMaxRaw) : pMin;

    const item: OwnerObjectiveAutoTemplate = {
      id: editingOwnerTpl?.id || `auto_own_tpl_${Date.now()}`,
      title: cleanTitle,
      description: tplDesc.trim(),
      hasProgress: Boolean(tplHasProgress && parsedTarget !== null),
      progressTarget: parsedTarget,
      progressUnit: tplHasProgress ? tplProgressUnit.trim() : '',
      deadlinePreference: tplDeadlinePref,
      rewardDescription: tplReward.trim(),
      rewardValueMin: rMin,
      rewardValueMax: rMax,
      rewardValuePrefix: tplRewardPrefix.trim(),
      penaltyDescription: tplPenalty.trim(),
      penaltyValueMin: pMin,
      penaltyValueMax: pMax,
      penaltyValuePrefix: tplPenaltyPrefix.trim(),
    };

    const nextTemplates = editingOwnerTpl
      ? settingsDraft.ownerObjectiveTemplates.map((t) =>
          t.id === editingOwnerTpl.id ? item : t
        )
      : [item, ...settingsDraft.ownerObjectiveTemplates];

    const nextSettings: EventInboxSettings = {
      ...settingsDraft,
      ownerObjectiveTemplates: nextTemplates,
    };
    setSettingsDraft(nextSettings);
    setOwnerTplFormOpen(false);
    await handleSaveSettings(nextSettings, 'Templat objektif owner diperbarui.');
  };

  const handleDeleteOwnerTpl = async (tplId: string) => {
    const nextSettings: EventInboxSettings = {
      ...settingsDraft,
      ownerObjectiveTemplates: settingsDraft.ownerObjectiveTemplates.filter(
        (t) => t.id !== tplId
      ),
    };
    setSettingsDraft(nextSettings);
    await handleSaveSettings(nextSettings, 'Templat objektif owner dihapus.');
  };

  // Bank Item (Trust / Affiliate Rel) Handlers
  const openAddBankItem = (kind: 'TRUST' | 'AFFILIATE') => {
    setBankEditKind(kind);
    setEditingBankId(null);
    setBankTitle('');
    setBankDesc('');
    setBankSentiment('positive');
    setBankMinDelta('2');
    setBankMaxDelta('5');
  };

  const openEditBankItem = (
    kind: 'TRUST' | 'AFFILIATE',
    item: TrustEventTemplate | AffiliateRelEventTemplate
  ) => {
    setBankEditKind(kind);
    setEditingBankId(item.id);
    setBankTitle(item.title);
    setBankDesc(item.description);
    setBankSentiment(item.sentiment);
    setBankMinDelta(String(item.minDelta));
    setBankMaxDelta(String(item.maxDelta));
  };

  const handleSaveBankItem = async () => {
    if (!bankEditKind) return;
    const cleanTitle = bankTitle.trim();
    if (!cleanTitle) {
      setError('Judul kejadian di bank kalimat wajib diisi.');
      return;
    }
    const minD = Math.round(Number(bankMinDelta) || 0);
    const maxD = Math.max(minD, Math.round(Number(bankMaxDelta) || minD));

    if (bankEditKind === 'TRUST') {
      const entry: TrustEventTemplate = {
        id: editingBankId || `trust_ev_${Date.now()}`,
        title: cleanTitle,
        description: bankDesc.trim(),
        sentiment: bankSentiment,
        minDelta: minD,
        maxDelta: maxD,
      };
      const nextList = editingBankId
        ? settingsDraft.trustEventTemplates.map((t) =>
            t.id === editingBankId ? entry : t
          )
        : [entry, ...settingsDraft.trustEventTemplates];
      const nextSettings: EventInboxSettings = {
        ...settingsDraft,
        trustEventTemplates: nextList,
      };
      setSettingsDraft(nextSettings);
      setBankEditKind(null);
      await handleSaveSettings(nextSettings, 'Bank kejadian kepercayaan owner diperbarui.');
    } else {
      const entry: AffiliateRelEventTemplate = {
        id: editingBankId || `aff_ev_${Date.now()}`,
        title: cleanTitle,
        description: bankDesc.trim(),
        sentiment: bankSentiment,
        minDelta: minD,
        maxDelta: maxD,
      };
      const nextList = editingBankId
        ? settingsDraft.affiliateRelEventTemplates.map((t) =>
            t.id === editingBankId ? entry : t
          )
        : [entry, ...settingsDraft.affiliateRelEventTemplates];
      const nextSettings: EventInboxSettings = {
        ...settingsDraft,
        affiliateRelEventTemplates: nextList,
      };
      setSettingsDraft(nextSettings);
      setBankEditKind(null);
      await handleSaveSettings(nextSettings, 'Bank kejadian hubungan afiliasi diperbarui.');
    }
  };

  const handleDeleteBankItem = async (
    kind: 'TRUST' | 'AFFILIATE',
    id: string
  ) => {
    if (kind === 'TRUST') {
      const nextSettings: EventInboxSettings = {
        ...settingsDraft,
        trustEventTemplates: settingsDraft.trustEventTemplates.filter(
          (t) => t.id !== id
        ),
      };
      setSettingsDraft(nextSettings);
      await handleSaveSettings(nextSettings, 'Kejadian kepercayaan owner dihapus.');
    } else {
      const nextSettings: EventInboxSettings = {
        ...settingsDraft,
        affiliateRelEventTemplates: settingsDraft.affiliateRelEventTemplates.filter(
          (t) => t.id !== id
        ),
      };
      setSettingsDraft(nextSettings);
      await handleSaveSettings(nextSettings, 'Kejadian hubungan afiliasi dihapus.');
    }
  };

  if (loading) {
    return <WorkspaceSkeleton label="Memuat Kotak Masuk Kejadian" />;
  }

  const getRelatedLabel = (item: EventInboxItem) => {
    const meta = EVENT_TYPE_META[item.eventType];
    return item.eventType === 'OBJECTIVE_AUTO_CLOSED'
      ? item.relatedTab === 'ASSISTANT_OBJECTIVES'
        ? 'Buka Objektif Asisten'
        : 'Buka Objektif Owner'
      : meta.relatedTabLabel;
  };

  const firstColPad = isCompact ? 'py-2 px-4' : 'py-3.5 px-4';
  const rowPad = isCompact ? 'py-2 px-3' : 'py-3.5 px-3';

  return (
    <div className="space-y-5">
      {/* Hero Band */}
      <PageHeroBand
        moduleGroup="events"
        icon={<Inbox className="w-6 h-6" />}
        eyebrow="Pusat Notifikasi & Mesin Kejadian"
        title="Kotak Masuk Kejadian"
        subtitle="Keputusan dan kejadian otomatis dari Mesin Kejadian saat Tanggal game sekarang dimajukan (dipecah per 7 hari)."
        actions={
          <>
            <AppButton
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || unreadCount === 0}
              onClick={handleMarkAllRead}
            >
              <CheckCheck className="w-4 h-4 text-[var(--club-accent-text)]" />
              <span>Tandai semua dilihat</span>
            </AppButton>
            <AppButton
              type="button"
              variant={showSettings ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setShowSettings((prev) => !prev)}
            >
              <Settings className="w-4 h-4" />
              <span>Pengaturan Mesin</span>
            </AppButton>
          </>
        }
        stats={[
          {
            label: 'Belum Dibaca',
            value: unreadCount,
            numericValue: unreadCount,
            tone: unreadCount > 0 ? 'warning' : 'success',
            hint: unreadCount > 0 ? 'Menunggu ditinjau' : 'Semua sudah terbaca',
          },
          {
            label: 'Total Kejadian',
            value: events.length,
            numericValue: events.length,
            hint: `Ditampilkan ${filteredEvents.length} sesuai filter`,
          },
          {
            label: 'Sisa Hari Siklus',
            value: `${data?.remainderDays ?? 0}/7 hr`,
            numericValue: data?.remainderDays ?? 0,
            formatValue: (n) => `${n}/7 hr`,
            tone: 'accent',
            hint: 'Menuju irisan 7 hari berikutnya',
          },
        ]}
        belowStats={
          data?.lastProcessedGameDate ? (
            <div className="pt-2 border-t border-[var(--app-border)] text-xs text-[var(--app-text-muted)] tabular-nums">
              Terakhir diproses pada tanggal game:{' '}
              <strong className="text-[var(--app-text)]">
                {formatGameDateLabel(data.lastProcessedGameDate)}
              </strong>
            </div>
          ) : undefined
        }
      />

      {error && (
        <AppAlert tone="danger" icon={<AlertTriangle className="w-4 h-4" />}>
          {error}
        </AppAlert>
      )}
      {notice && (
        <div className="app-toast-in">
          <AppAlert tone="success" icon={<Sparkles className="w-4 h-4" />}>
            {notice}
          </AppAlert>
        </div>
      )}

      {/* Collapsible Settings Panel */}
      {showSettings && (
        <div className={`${APP_CARD_CLS} app-page-enter border-[var(--club-primary-border)] p-4 sm:p-5 space-y-5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[var(--app-text)] flex items-center gap-2">
                <Dices className="w-4 h-4 text-[var(--club-accent-text)] shrink-0" />
                <span>Pengaturan Mesin Kejadian</span>
              </h3>
              <p className="text-xs text-[var(--app-text-muted)] mt-0.5 break-words">
                Atur tingkat ketidakpastian, frekuensi, tenggat minimal tugas, batas banjir kejadian, dan peluang per bulan (otomatis dibagi 4,3 per 7 hari).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <AppButton
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={handleResetSettings}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Bawaan</span>
              </AppButton>
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => handleSaveSettings()}
              >
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </AppButton>
            </div>
          </div>

          {/* Sub-navigation inside Settings */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'GENERAL', label: 'Umum & Peluang Bulanan' },
                {
                  id: 'OWNER_TEMPLATES',
                  label: `Templat Owner (${settingsDraft.ownerObjectiveTemplates.length})`,
                },
                {
                  id: 'TRUST_BANK',
                  label: `Bank Kepercayaan (${settingsDraft.trustEventTemplates.length})`,
                },
                {
                  id: 'AFFILIATE_BANK',
                  label: `Bank Afiliasi (${settingsDraft.affiliateRelEventTemplates.length})`,
                },
              ] as { id: BankEditorTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBankTab(t.id)}
                className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  bankTab === t.id
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab: General & Monthly Chances */}
          {bankTab === 'GENERAL' && (
            <div key="GENERAL" className="app-page-enter space-y-5">
              {/* Global Parameters */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Tingkat ketidakpastian
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['LOW', 'MEDIUM', 'HIGH'] as EventEngineUncertaintyLevel[]).map(
                      (lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            setSettingsDraft((prev) => ({
                              ...prev,
                              uncertaintyLevel: lvl,
                            }))
                          }
                          className={`min-h-[40px] py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                            settingsDraft.uncertaintyLevel === lvl
                              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                              : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          {EVENT_ENGINE_UNCERTAINTY_META[lvl].label}
                        </button>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    {EVENT_ENGINE_UNCERTAINTY_META[settingsDraft.uncertaintyLevel].description}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    Frekuensi kejadian
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['RARE', 'MEDIUM', 'FREQUENT'] as EventEngineFrequency[]).map(
                      (freq) => (
                        <button
                          key={freq}
                          type="button"
                          onClick={() =>
                            setSettingsDraft((prev) => ({
                              ...prev,
                              frequency: freq,
                            }))
                          }
                          className={`min-h-[40px] py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                            settingsDraft.frequency === freq
                              ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary)] text-[var(--app-text)]'
                              : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          {EVENT_ENGINE_FREQUENCY_META[freq].label}
                        </button>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    {EVENT_ENGINE_FREQUENCY_META[settingsDraft.frequency].description}
                  </p>
                </div>
              </div>

              {/* Protection & Auto-Close Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--app-text)]">
                      Izinkan membatalkan objektif otomatis
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                      Secara bawaan mati: objektif Owner maupun Asisten Manager yang dibuat oleh Mesin Kejadian tidak dapat dibatalkan atau dihapus secara manual.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        allowCancelAutoObjectives: !prev.allowCancelAutoObjectives,
                      }))
                    }
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      settingsDraft.allowCancelAutoObjectives
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-600 dark:text-amber-300'
                        : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                    }`}
                  >
                    {settingsDraft.allowCancelAutoObjectives ? 'Aktif (Diizinkan)' : 'Mati (Terkunci)'}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--app-text)]">
                      Izinkan penentuan manual
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                      Secara bawaan mati: objektif Asisten Manager dan objektif Owner dengan progres terukur ditutup otomatis oleh sistem. Aktifkan untuk menyalakan tombol Berhasil/Gagal manual di semua objektif.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        allowManualObjectiveDetermination:
                          !prev.allowManualObjectiveDetermination,
                      }))
                    }
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      settingsDraft.allowManualObjectiveDetermination
                        ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary)] text-[var(--club-accent-text)]'
                        : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-secondary)]'
                    }`}
                  >
                    {settingsDraft.allowManualObjectiveDetermination
                      ? 'Aktif (Semua Manual)'
                      : 'Mati (Penutupan Otomatis)'}
                  </button>
                </div>
              </div>

              {/* Minimum Task Deadline & Flood Cap */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--app-text)]">
                      Tenggat tugas minimal (hari)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={365}
                      value={settingsDraft.minTaskDeadlineDays}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          minTaskDeadlineDays: Math.max(
                            1,
                            Math.min(365, Math.round(Number(e.target.value) || 1))
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} !w-24 text-right tabular-nums`}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Nilai awal 14 hari. Tenggat objektif &amp; tugas kejadian minimal sejauh ini dari Tanggal game sekarang agar tidak langsung kedaluwarsa saat lompat tanggal.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--app-text)]">
                      Batas banjir kejadian per lompatan
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={50}
                      value={settingsDraft.maxEventsPerJump}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          maxEventsPerJump: Math.max(
                            1,
                            Math.min(50, Math.round(Number(e.target.value) || 1))
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} !w-24 text-right tabular-nums`}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    Nilai awal 3. Membatasi kejadian undian baru dalam 1 kali lompatan tanggal agar kotak masuk tidak membanjir.
                  </p>
                </div>
              </div>

              {/* Per-event-type probability & toggle */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--app-text)]">
                  Jenis Kejadian &amp; Peluang Dasar Per Bulan{' '}
                  <span className="text-[var(--app-text-muted)] font-normal">
                    (diundi per irisan 7 hari = peluang bulanan ÷ 4,3)
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {LOTTERY_EVENT_TYPES.map((evType) => {
                    const meta = EVENT_TYPE_META[evType];
                    const cfg = settingsDraft.eventConfigs[evType] || {
                      enabled: true,
                      baseChancePercent: 25,
                    };
                    const calc = calculateWeeklyEventChance(
                      cfg.baseChancePercent,
                      settingsDraft.frequency,
                      settingsDraft.uncertaintyLevel
                    );
                    return (
                      <div
                        key={evType}
                        className="p-3.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeCls}`}
                            >
                              {meta.shortLabel}
                            </span>
                            <span className="text-xs font-bold text-[var(--app-text)]">
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                            {meta.description}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] text-[var(--app-text-muted)]">
                              Dasar/bln:
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={100}
                              value={cfg.baseChancePercent}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  Math.min(100, Math.round(Number(e.target.value) || 0))
                                );
                                setSettingsDraft((prev) => ({
                                  ...prev,
                                  eventConfigs: {
                                    ...prev.eventConfigs,
                                    [evType]: { ...cfg, baseChancePercent: val },
                                  },
                                }));
                              }}
                              className={`${APP_INPUT_CLS} !w-20 text-right tabular-nums`}
                            />
                            <span className="text-xs text-[var(--app-text-muted)]">%</span>
                          </div>

                          <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums min-w-[96px] sm:text-right">
                            Efektif/7hr:{' '}
                            <strong className="text-[var(--club-accent-text)]">
                              {cfg.enabled ? `${calc.effectiveChancePercent}%` : '0%'}
                            </strong>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setSettingsDraft((prev) => ({
                                ...prev,
                                eventConfigs: {
                                  ...prev.eventConfigs,
                                  [evType]: { ...cfg, enabled: !cfg.enabled },
                                },
                              }))
                            }
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              cfg.enabled
                                ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                                : 'bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text-muted)]'
                            }`}
                          >
                            {cfg.enabled ? 'Aktif' : 'Mati'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Rentang acak trust pada Objektif Owner baru */}
              <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
                <div className="text-xs font-bold text-[var(--app-text)]">
                  Rentang Efek Kepercayaan untuk Objektif Owner Otomatis
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[var(--app-text-secondary)] min-w-[110px]">Jika berhasil (+):</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={settingsDraft.ownerObjectiveTrustSuccessMin}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          ownerObjectiveTrustSuccessMin: Math.max(
                            0,
                            Math.round(Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                    />
                    <span className="text-[var(--app-text-muted)]">s.d.</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={settingsDraft.ownerObjectiveTrustSuccessMax}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          ownerObjectiveTrustSuccessMax: Math.max(
                            0,
                            Math.round(Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[var(--app-text-secondary)] min-w-[110px]">Jika gagal (-):</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      max={0}
                      value={settingsDraft.ownerObjectiveTrustFailureMin}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          ownerObjectiveTrustFailureMin: Math.min(
                            0,
                            Math.round(Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                    />
                    <span className="text-[var(--app-text-muted)]">s.d.</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      max={0}
                      value={settingsDraft.ownerObjectiveTrustFailureMax}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          ownerObjectiveTrustFailureMax: Math.min(
                            0,
                            Math.round(Number(e.target.value) || 0)
                          ),
                        }))
                      }
                      className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                    />
                  </div>
                </div>
              </div>

              {/* Rentang variasi angka hadiah/hukuman Objektif Asisten Manager otomatis */}
              <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                <div className="text-xs font-bold text-[var(--app-text)]">
                  Rentang Variasi Angka Hadiah &amp; Hukuman (Objektif Asisten Manager Otomatis)
                </div>
                <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                  Setiap angka bonus atribut atau hukuman pada objektif Asisten Manager otomatis diacak dengan selisih dari rentang ini agar nilainya tidak tetap.
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--app-text-secondary)]">Variasi acak per tier:</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={settingsDraft.assistantNumericVarianceMin}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        assistantNumericVarianceMin: Math.round(Number(e.target.value) || 0),
                      }))
                    }
                    className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                  />
                  <span className="text-[var(--app-text-muted)]">s.d.</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={settingsDraft.assistantNumericVarianceMax}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        assistantNumericVarianceMax: Math.round(Number(e.target.value) || 0),
                      }))
                    }
                    className={`${APP_INPUT_CLS} !w-20 tabular-nums`}
                  />
                  <span className="text-[11px] text-[var(--app-text-muted)]">(poin per angka)</span>
                </div>
              </div>
            </div>
          )}

          {/* Tab: Owner Objective Templates */}
          {bankTab === 'OWNER_TEMPLATES' && (
            <div key="OWNER_TEMPLATES" className="app-page-enter space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  Templat yang dipilih secara acak ketika kejadian Objektif Owner Baru muncul.
                </p>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddOwnerTpl}
                  className="self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Templat</span>
                </AppButton>
              </div>

              <ResponsiveModal
                isOpen={ownerTplFormOpen}
                onClose={() => setOwnerTplFormOpen(false)}
                title={editingOwnerTpl ? 'Edit Templat Objektif Owner' : 'Tambah Templat Objektif Owner'}
                maxWidthClass="md:max-w-xl"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setOwnerTplFormOpen(false)}
                      className="w-full sm:w-auto"
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      onClick={handleSaveOwnerTpl}
                      disabled={saving}
                      className="w-full sm:w-auto"
                    >
                      Simpan Templat
                    </AppButton>
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">Judul</label>
                    <input
                      type="text"
                      value={tplTitle}
                      onChange={(e) => setTplTitle(e.target.value)}
                      placeholder="Misal: Menangi 4 laga beruntun"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">Batas Waktu</label>
                    <select
                      value={tplDeadlinePref}
                      onChange={(e) =>
                        setTplDeadlinePref(
                          e.target.value as 'END_OF_SEASON' | 'MID_SEASON' | 'NONE'
                        )
                      }
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      <option value="END_OF_SEASON">Akhir musim ini</option>
                      <option value="MID_SEASON">Tanggal tertentu (45–110 hari)</option>
                      <option value="NONE">Tanpa batas</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">Deskripsi</label>
                    <input
                      type="text"
                      value={tplDesc}
                      onChange={(e) => setTplDesc(e.target.value)}
                      placeholder="Penjelasan singkat arahan owner..."
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-[var(--app-text)] cursor-pointer min-h-[40px]">
                      <input
                        type="checkbox"
                        checked={tplHasProgress}
                        onChange={(e) => setTplHasProgress(e.target.checked)}
                        className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)]"
                      />
                      <span>Gunakan target angka progres</span>
                    </label>
                    {tplHasProgress && (
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          value={tplProgressTarget}
                          onChange={(e) => setTplProgressTarget(e.target.value)}
                          placeholder="Target"
                          className={`${APP_INPUT_CLS} !w-24 tabular-nums`}
                        />
                        <input
                          type="text"
                          value={tplProgressUnit}
                          onChange={(e) => setTplProgressUnit(e.target.value)}
                          placeholder="Satuan (misal: laga / gol)"
                          className={`${APP_INPUT_CLS} flex-1 min-w-[140px]`}
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Hadiah (opsional)
                    </label>
                    <input
                      type="text"
                      value={tplReward}
                      onChange={(e) => setTplReward(e.target.value)}
                      placeholder="Misal: Tambahan dana transfer"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Hukuman (opsional)
                    </label>
                    <input
                      type="text"
                      value={tplPenalty}
                      onChange={(e) => setTplPenalty(e.target.value)}
                      placeholder="Misal: Teguran resmi direksi"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[var(--app-text-secondary)] font-semibold">
                      Rentang Nilai Acak Hadiah (opsional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tplRewardPrefix}
                        onChange={(e) => setTplRewardPrefix(e.target.value)}
                        placeholder="€"
                        title="Awalan (misal € atau +)"
                        className={`${APP_INPUT_CLS} !w-14 text-center`}
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplRewardMin}
                        onChange={(e) => setTplRewardMin(e.target.value)}
                        placeholder="Min"
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                      <span className="text-[var(--app-text-muted)]">–</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplRewardMax}
                        onChange={(e) => setTplRewardMax(e.target.value)}
                        placeholder="Maks"
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[var(--app-text-secondary)] font-semibold">
                      Rentang Nilai Acak Hukuman (opsional)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tplPenaltyPrefix}
                        onChange={(e) => setTplPenaltyPrefix(e.target.value)}
                        placeholder="€"
                        title="Awalan (misal € atau -)"
                        className={`${APP_INPUT_CLS} !w-14 text-center`}
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplPenaltyMin}
                        onChange={(e) => setTplPenaltyMin(e.target.value)}
                        placeholder="Min"
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                      <span className="text-[var(--app-text-muted)]">–</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplPenaltyMax}
                        onChange={(e) => setTplPenaltyMax(e.target.value)}
                        placeholder="Maks"
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                    </div>
                  </div>
                </div>
              </ResponsiveModal>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {settingsDraft.ownerObjectiveTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="text-xs font-bold text-[var(--app-text)] break-words">{tpl.title}</div>
                      {tpl.description && (
                        <div className="text-[11px] text-[var(--app-text-muted)] break-words">{tpl.description}</div>
                      )}
                      <div className="flex flex-wrap gap-2 text-[10px] text-[var(--app-text-muted)]">
                        {tpl.hasProgress && tpl.progressTarget && (
                          <span className="text-[var(--club-accent-text)] font-semibold">
                            Target: {tpl.progressTarget} {tpl.progressUnit}
                          </span>
                        )}
                        {tpl.rewardDescription && (
                          <span className="break-words">
                            Hadiah: {tpl.rewardDescription}
                            {tpl.rewardValueMin !== null &&
                              tpl.rewardValueMin !== undefined &&
                              tpl.rewardValueMax !== null &&
                              tpl.rewardValueMax !== undefined && (
                                <span className="text-[var(--club-accent-text)] tabular-nums">
                                  {' '}
                                  ({tpl.rewardValuePrefix || ''}
                                  {tpl.rewardValueMin.toLocaleString('id-ID')}–
                                  {tpl.rewardValuePrefix || ''}
                                  {tpl.rewardValueMax.toLocaleString('id-ID')})
                                </span>
                              )}
                          </span>
                        )}
                        {tpl.penaltyDescription && (
                          <span className="break-words">
                            Hukuman: {tpl.penaltyDescription}
                            {tpl.penaltyValueMin !== null &&
                              tpl.penaltyValueMin !== undefined &&
                              tpl.penaltyValueMax !== null &&
                              tpl.penaltyValueMax !== undefined && (
                                <span className="text-rose-600 dark:text-rose-300 tabular-nums">
                                  {' '}
                                  ({tpl.penaltyValuePrefix || ''}
                                  {tpl.penaltyValueMin.toLocaleString('id-ID')}–
                                  {tpl.penaltyValuePrefix || ''}
                                  {tpl.penaltyValueMax.toLocaleString('id-ID')})
                                </span>
                              )}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="md:hidden">
                        <ResponsiveActionMenu
                          ariaLabel={`Aksi templat ${tpl.title}`}
                          items={[
                            {
                              id: 'edit',
                              label: 'Edit Templat',
                              icon: <Edit2 className="w-3.5 h-3.5" />,
                              onClick: () => openEditOwnerTpl(tpl),
                            },
                            {
                              id: 'delete',
                              label: 'Hapus',
                              icon: <Trash2 className="w-3.5 h-3.5" />,
                              tone: 'danger',
                              onClick: () => handleDeleteOwnerTpl(tpl.id),
                            },
                          ]}
                        />
                      </div>
                      <div className="hidden md:flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditOwnerTpl(tpl)}
                          className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOwnerTpl(tpl.id)}
                          className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab: Trust Event Bank & Affiliate Rel Bank */}
          {(bankTab === 'TRUST_BANK' || bankTab === 'AFFILIATE_BANK') && (
            <div key={bankTab} className="app-page-enter space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  {bankTab === 'TRUST_BANK'
                    ? 'Bank kalimat dan rentang perubahan poin kepercayaan owner yang bisa ditambah, diubah, atau dihapus.'
                    : 'Bank kalimat dan rentang perubahan hubungan klub afiliasi yang bisa ditambah, diubah, atau dihapus.'}
                </p>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    openAddBankItem(bankTab === 'TRUST_BANK' ? 'TRUST' : 'AFFILIATE')
                  }
                  className="self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Kalimat Kejadian</span>
                </AppButton>
              </div>

              <ResponsiveModal
                isOpen={bankEditKind !== null}
                onClose={() => setBankEditKind(null)}
                title={editingBankId ? 'Edit Kejadian' : 'Tambah Kejadian Baru'}
                maxWidthClass="md:max-w-lg"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setBankEditKind(null)}
                      className="w-full sm:w-auto"
                    >
                      Batal
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      onClick={handleSaveBankItem}
                      disabled={saving}
                      className="w-full sm:w-auto"
                    >
                      Simpan
                    </AppButton>
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Judul Kejadian
                    </label>
                    <input
                      type="text"
                      value={bankTitle}
                      onChange={(e) => setBankTitle(e.target.value)}
                      placeholder="Misal: Owner mengapresiasi perkembangan tim"
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Sifat
                    </label>
                    <select
                      value={bankSentiment}
                      onChange={(e) =>
                        setBankSentiment(e.target.value as EventEngineSentiment)
                      }
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      <option value="positive">Positif</option>
                      <option value="neutral">Netral</option>
                      <option value="negative">Negatif</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      Keterangan / Alasan
                    </label>
                    <input
                      type="text"
                      value={bankDesc}
                      onChange={(e) => setBankDesc(e.target.value)}
                      placeholder="Penjelasan kalimat yang tampil di kotak masuk & riwayat..."
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-3 grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Min Poin
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={bankMinDelta}
                        onChange={(e) => setBankMinDelta(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        Maks Poin
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={bankMaxDelta}
                        onChange={(e) => setBankMaxDelta(e.target.value)}
                        className={`${APP_INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>
                </div>
              </ResponsiveModal>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {(bankTab === 'TRUST_BANK'
                  ? settingsDraft.trustEventTemplates
                  : settingsDraft.affiliateRelEventTemplates
                ).map((item) => {
                  const sMeta = SENTIMENT_META[item.sentiment];
                  const kind = bankTab === 'TRUST_BANK' ? 'TRUST' : 'AFFILIATE';
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${sMeta.badgeCls}`}
                          >
                            {sMeta.label}
                          </span>
                          <span className="text-xs font-bold text-[var(--app-text)] break-words">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                            ({item.minDelta} s.d. {item.maxDelta} poin)
                          </span>
                        </div>
                        {item.description && (
                          <div className="text-[11px] text-[var(--app-text-muted)] break-words">
                            {item.description}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="md:hidden">
                          <ResponsiveActionMenu
                            ariaLabel={`Aksi ${item.title}`}
                            items={[
                              {
                                id: 'edit',
                                label: 'Edit Kalimat',
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => openEditBankItem(kind, item),
                              },
                              {
                                id: 'delete',
                                label: 'Hapus',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                tone: 'danger',
                                onClick: () => handleDeleteBankItem(kind, item.id),
                              },
                            ]}
                          />
                        </div>
                        <div className="hidden md:flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditBankItem(kind, item)}
                            className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface)] cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBankItem(kind, item.id)}
                            className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search, Filter Bar & Column Control */}
      <div className={`${APP_CARD_CLS} p-3.5 space-y-3`}>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul atau ringkasan kejadian..."
              className={`${APP_INPUT_CLS} pl-9`}
            />
          </div>

          <ResponsiveFilterControls
            activeFilterCount={activeFilterCount}
            onResetFilters={() => {
              setTypeFilter('ALL');
              setStatusFilter('ALL');
            }}
          >
            <div className="flex flex-col md:flex-row md:items-center gap-2 w-full md:w-auto">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTypeFilter('ALL')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    typeFilter === 'ALL'
                      ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                      : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                  }`}
                >
                  Semua ({events.length})
                </button>
                {ALL_INBOX_EVENT_TYPES.map((evType) => {
                  const meta = EVENT_TYPE_META[evType];
                  const count = events.filter((e) => e.eventType === evType).length;
                  return (
                    <button
                      key={evType}
                      type="button"
                      onClick={() => setTypeFilter(evType)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        typeFilter === evType
                          ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                          : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {meta.shortLabel} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: 'Semua status' },
                    { id: 'UNREAD', label: `Baru (${unreadCount})` },
                    { id: 'READ', label: `Sudah dilihat (${events.length - unreadCount})` },
                  ] as { id: StatusFilter; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id)}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      statusFilter === s.id
                        ? 'bg-[var(--club-secondary-soft)] border-[var(--club-secondary-border)] text-[var(--app-text)]'
                        : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </ResponsiveFilterControls>

          <div className="flex items-center gap-2 shrink-0">
            <TableDensityControl density={density} onChange={setDensity} />
            <ColumnVisibilityControl
              columns={INBOX_COLUMNS}
              isVisible={colVis.isVisible}
              onToggle={colVis.toggleColumn}
              onReset={colVis.resetColumns}
              hiddenCount={colVis.hiddenCount}
            />
          </div>
        </div>
      </div>

      {/* Event List: Empty State, Mobile Cards (<768px), Desktop Table (>=768px) */}
      {filteredEvents.length === 0 ? (
        <AppEmptyState
          icon={<Inbox className="w-6 h-6" />}
          title="Belum ada kejadian di kotak masuk"
          description='Majukan "Tanggal game" lewat kontrol di header atas atau halaman Training Center agar Mesin Kejadian memproses irisan 7 hari dan mengundi peristiwa secara otomatis.'
        />
      ) : (
        <div className={`${APP_CARD_CLS} overflow-hidden`}>
          {/* Mobile Cards (<768px) */}
          <div className="md:hidden divide-y divide-[var(--app-border)]">
            {visibleEvents.map((item, idx) => {
              const meta = EVENT_TYPE_META[item.eventType];
              const isUnread = item.status === 'UNREAD';
              const isDrawExpanded = Boolean(expandedDrawIds[item.id]);
              const isAiWritten =
                item.eventType === 'UNEXPECTED_EVENT' &&
                item.drawDetails?.randomParams?.Sumber?.startsWith('Ditulis AI');

              return (
                <StaggerItem
                  key={item.id}
                  index={idx}
                  className={`p-4 space-y-2.5 ${
                    isUnread ? 'bg-[var(--club-primary-soft)]/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <h3
                        className="text-sm font-bold text-[var(--app-text)] break-words leading-snug"
                        title={item.title}
                      >
                        {item.title}
                      </h3>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${meta.badgeCls}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <StatusBadge tone={isUnread ? 'accent' : 'neutral'} pulse={isUnread}>
                          {isUnread ? 'Baru' : 'Sudah dilihat'}
                        </StatusBadge>
                        {item.eventType === 'UNEXPECTED_EVENT' &&
                          item.drawDetails?.randomParams?.Sumber && (
                            <StatusBadge tone={isAiWritten ? 'violet' : 'neutral'}>
                              {isAiWritten ? 'Ditulis AI' : 'Templat'}
                            </StatusBadge>
                          )}
                      </div>
                    </div>

                    <ResponsiveActionMenu
                      ariaLabel={`Aksi ${item.title}`}
                      items={[
                        {
                          id: 'open',
                          label: getRelatedLabel(item),
                          icon: <ExternalLink className="w-3.5 h-3.5" />,
                          tone: 'accent',
                          onClick: () => handleOpenRelated(item),
                        },
                        {
                          id: 'toggle-read',
                          label: isUnread ? 'Tandai sudah dilihat' : 'Tandai sebagai baru',
                          icon: isUnread ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          ),
                          disabled: saving,
                          onClick: () => handleToggleReadStatus(item),
                        },
                        ...(item.drawDetails
                          ? [
                              {
                                id: 'toggle-draw',
                                label: isDrawExpanded
                                  ? 'Sembunyikan detail'
                                  : item.eventType === 'OBJECTIVE_AUTO_CLOSED'
                                  ? 'Lihat detail penutupan'
                                  : 'Lihat detail undian',
                                icon: <Dices className="w-3.5 h-3.5" />,
                                onClick: () =>
                                  setExpandedDrawIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  })),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>

                  <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed break-words">
                    {item.summary}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    <span>
                      Terjadi pada{' '}
                      <strong className="text-[var(--app-text)]">
                        {formatGameDateLabel(item.gameDate)}
                      </strong>
                    </span>
                    {item.seasonYear && <span>Musim {item.seasonYear}</span>}
                  </div>

                  {isDrawExpanded && item.drawDetails && (
                    <div className="mt-2 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] space-y-2">
                      {item.eventType !== 'OBJECTIVE_AUTO_CLOSED' && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                          {item.drawDetails.sliceStartDate ? (
                            <span>
                              Irisan 7 Hari:{' '}
                              <strong className="text-[var(--app-text)]">
                                #{item.drawDetails.sliceIndex || 1} (
                                {formatGameDateLabel(item.drawDetails.sliceStartDate)} –{' '}
                                {formatGameDateLabel(
                                  item.drawDetails.sliceEndDate ||
                                    item.drawDetails.sliceStartDate
                                )}
                                )
                              </strong>
                            </span>
                          ) : (
                            <span>
                              Bulan:{' '}
                              <strong className="text-[var(--app-text)]">
                                {formatMonthKeyLabel(item.drawDetails.monthKey)}
                              </strong>
                            </span>
                          )}
                          <span>
                            Dasar/bln:{' '}
                            <strong className="text-[var(--app-text)]">
                              {item.drawDetails.baseChancePercent}%
                            </strong>
                          </span>
                          <span>
                            Efektif{item.drawDetails.sliceStartDate ? ' (/7hr)' : ''}:{' '}
                            <strong className="text-[var(--club-accent-text)]">
                              {item.drawDetails.weeklyChancePercent ??
                                item.drawDetails.effectiveChancePercent}
                              %
                            </strong>
                          </span>
                          <span>
                            Undian:{' '}
                            <strong className="text-[var(--app-text)]">
                              {item.drawDetails.lotteryRoll}
                            </strong>
                          </span>
                        </div>
                      )}

                      {item.drawDetails.randomParams &&
                        Object.keys(item.drawDetails.randomParams).length > 0 && (
                          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1.5 border-t border-[var(--app-border)]">
                            {Object.entries(item.drawDetails.randomParams).map(
                              ([k, v]) => (
                                <span key={k} className="break-words">
                                  <span className="text-[var(--app-text-muted)]">{k}:</span>{' '}
                                  <strong className="text-[var(--app-text)]">{v}</strong>
                                </span>
                              )
                            )}
                          </div>
                        )}
                    </div>
                  )}
                </StaggerItem>
              );
            })}
          </div>

          {/* Desktop Table (>=768px) */}
          <ScrollableTableContainer className="hidden md:block">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--app-border)] bg-[var(--app-surface-2)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                  <th className="py-3 px-4">Kejadian &amp; Ringkasan</th>
                  {colVis.isVisible('type') && <th className="py-3 px-3">Jenis</th>}
                  {colVis.isVisible('date') && <th className="py-3 px-3">Tanggal Game</th>}
                  {colVis.isVisible('source') && <th className="py-3 px-3">Sumber</th>}
                  {colVis.isVisible('status') && <th className="py-3 px-3">Status</th>}
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-border)]">
                {visibleEvents.map((item) => {
                  const meta = EVENT_TYPE_META[item.eventType];
                  const isUnread = item.status === 'UNREAD';
                  const isDrawExpanded = Boolean(expandedDrawIds[item.id]);
                  const isAiWritten =
                    item.eventType === 'UNEXPECTED_EVENT' &&
                    item.drawDetails?.randomParams?.Sumber?.startsWith('Ditulis AI');

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        className={`transition-colors ${
                          isUnread
                            ? 'bg-[var(--club-primary-soft)]/25 hover:bg-[var(--club-primary-soft)]/40'
                            : 'hover:bg-[var(--app-surface-2)]/60'
                        }`}
                      >
                        <td className={`${firstColPad} align-top max-w-md`}>
                          <div className="space-y-1">
                            <div
                              className="font-bold text-sm text-[var(--app-text)] break-words"
                              title={item.title}
                            >
                              {item.title}
                            </div>
                            <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed break-words">
                              {item.summary}
                            </p>
                            {item.drawDetails && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDrawIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer pt-1"
                              >
                                {isDrawExpanded ? (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>
                                      {item.eventType === 'OBJECTIVE_AUTO_CLOSED'
                                        ? 'Sembunyikan detail penutupan'
                                        : 'Sembunyikan detail undian'}
                                    </span>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </>
                                ) : (
                                  <>
                                    <Dices className="w-3.5 h-3.5" />
                                    <span>
                                      {item.eventType === 'OBJECTIVE_AUTO_CLOSED'
                                        ? 'Lihat detail penutupan'
                                        : 'Lihat detail undian'}
                                    </span>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                        {colVis.isVisible('type') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${meta.badgeCls}`}
                            >
                              {meta.shortLabel}
                            </span>
                          </td>
                        )}
                        {colVis.isVisible('date') && (
                          <td className={`${rowPad} align-top whitespace-nowrap tabular-nums`}>
                            <div className="font-semibold text-[var(--app-text)]">
                              {formatGameDateLabel(item.gameDate)}
                            </div>
                            {item.seasonYear && (
                              <div className="text-[11px] text-[var(--app-text-muted)]">
                                Musim {item.seasonYear}
                              </div>
                            )}
                          </td>
                        )}
                        {colVis.isVisible('source') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            {item.eventType === 'UNEXPECTED_EVENT' &&
                            item.drawDetails?.randomParams?.Sumber ? (
                              <div className="flex items-center gap-1">
                                <StatusBadge tone="neutral">Fiksi</StatusBadge>
                                <StatusBadge tone={isAiWritten ? 'violet' : 'neutral'}>
                                  {isAiWritten ? 'Ditulis AI' : 'Templat'}
                                </StatusBadge>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[var(--app-text-muted)]">
                                Mesin Kejadian
                              </span>
                            )}
                          </td>
                        )}
                        {colVis.isVisible('status') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            <StatusBadge tone={isUnread ? 'accent' : 'neutral'} pulse={isUnread}>
                              {isUnread ? 'Baru' : 'Sudah dilihat'}
                            </StatusBadge>
                          </td>
                        )}
                        <td className={`${firstColPad} align-top text-right whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-1.5">
                            <AppButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenRelated(item)}
                            >
                              <span>{getRelatedLabel(item)}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </AppButton>
                            <AppButton
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={saving}
                              onClick={() => handleToggleReadStatus(item)}
                              title={isUnread ? 'Tandai sudah dilihat' : 'Tandai sebagai baru'}
                            >
                              {isUnread ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                                  <span>Dilihat</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Baru</span>
                                </>
                              )}
                            </AppButton>
                          </div>
                        </td>
                      </tr>
                      {isDrawExpanded && item.drawDetails && (
                        <tr className="bg-[var(--app-surface-2)]/50">
                          <td colSpan={6} className="px-4 py-3">
                            <div className="p-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] space-y-2">
                              {item.eventType !== 'OBJECTIVE_AUTO_CLOSED' && (
                                <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                                  {item.drawDetails.sliceStartDate ? (
                                    <span>
                                      Irisan 7 Hari:{' '}
                                      <strong className="text-[var(--app-text)]">
                                        #{item.drawDetails.sliceIndex || 1} (
                                        {formatGameDateLabel(item.drawDetails.sliceStartDate)} –{' '}
                                        {formatGameDateLabel(
                                          item.drawDetails.sliceEndDate ||
                                            item.drawDetails.sliceStartDate
                                        )}
                                        )
                                      </strong>
                                    </span>
                                  ) : (
                                    <span>
                                      Bulan:{' '}
                                      <strong className="text-[var(--app-text)]">
                                        {formatMonthKeyLabel(item.drawDetails.monthKey)}
                                      </strong>
                                    </span>
                                  )}
                                  <span>
                                    Peluang dasar/bln:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.baseChancePercent}%
                                    </strong>
                                  </span>
                                  <span>
                                    Pengubah frekuensi:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.frequencyModifier}×
                                    </strong>
                                  </span>
                                  <span>
                                    Pengubah ketidakpastian:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.uncertaintyModifier}×
                                    </strong>
                                  </span>
                                  <span>
                                    Peluang efektif{item.drawDetails.sliceStartDate ? ' (/7hr)' : ''}:{' '}
                                    <strong className="text-[var(--club-accent-text)]">
                                      {item.drawDetails.weeklyChancePercent ??
                                        item.drawDetails.effectiveChancePercent}
                                      %
                                    </strong>
                                  </span>
                                  <span>
                                    Angka undian:{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.lotteryRoll}
                                    </strong>
                                  </span>
                                </div>
                              )}

                              {item.drawDetails.randomParams &&
                                Object.keys(item.drawDetails.randomParams).length > 0 && (
                                  <div
                                    className={`flex flex-wrap gap-x-4 gap-y-1 ${
                                      item.eventType !== 'OBJECTIVE_AUTO_CLOSED'
                                        ? 'pt-1.5 border-t border-[var(--app-border)]'
                                        : ''
                                    }`}
                                  >
                                    {Object.entries(item.drawDetails.randomParams).map(
                                      ([k, v]) => (
                                        <span key={k}>
                                          <span className="text-[var(--app-text-muted)]">{k}:</span>{' '}
                                          <strong className="text-[var(--app-text)]">{v}</strong>
                                        </span>
                                      )
                                    )}
                                  </div>
                                )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </ScrollableTableContainer>

          <LoadMoreControls
            totalCount={filteredEvents.length}
            visibleCount={visibleCount}
            step={20}
            onLoadMore={setVisibleCount}
            itemLabel="kejadian"
          />
        </div>
      )}
    </div>
  );
};
