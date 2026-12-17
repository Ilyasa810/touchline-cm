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
import { useT } from '../context/LanguageContext';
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

const getInboxColumns = (t: (key: string) => string): ColumnDef[] => [
  { id: 'event', label: t('eventInbox.columns.eventSummary'), locked: true },
  { id: 'type', label: t('eventInbox.columns.type'), defaultVisible: true },
  { id: 'date', label: t('eventInbox.columns.gameDate'), defaultVisible: true },
  { id: 'source', label: t('eventInbox.columns.source'), defaultVisible: true },
  { id: 'status', label: t('eventInbox.columns.status'), defaultVisible: true },
  { id: 'actions', label: t('eventInbox.columns.actions'), locked: true },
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
  const t = useT();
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
  const inboxColumns = useMemo(() => getInboxColumns(t), [t]);
  const colVis = useColumnVisibility('event_inbox_table', inboxColumns);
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
      t('eventInbox.toast.markAllRead')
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
      msg || t('eventInbox.toast.settingsSaved')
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
    await handleSaveSettings(fresh, t('eventInbox.toast.settingsReset'));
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
      setError(t('eventInbox.validation.ownerTemplateTitleRequired'));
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
    await handleSaveSettings(nextSettings, t('eventInbox.toast.ownerTemplateUpdated'));
  };

  const handleDeleteOwnerTpl = async (tplId: string) => {
    const nextSettings: EventInboxSettings = {
      ...settingsDraft,
      ownerObjectiveTemplates: settingsDraft.ownerObjectiveTemplates.filter(
        (t) => t.id !== tplId
      ),
    };
    setSettingsDraft(nextSettings);
    await handleSaveSettings(nextSettings, t('eventInbox.toast.ownerTemplateDeleted'));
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
      setError(t('eventInbox.validation.bankTitleRequired'));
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
      await handleSaveSettings(nextSettings, t('eventInbox.toast.trustBankUpdated'));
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
      await handleSaveSettings(nextSettings, t('eventInbox.toast.affiliateBankUpdated'));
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
      await handleSaveSettings(nextSettings, t('eventInbox.toast.trustItemDeleted'));
    } else {
      const nextSettings: EventInboxSettings = {
        ...settingsDraft,
        affiliateRelEventTemplates: settingsDraft.affiliateRelEventTemplates.filter(
          (t) => t.id !== id
        ),
      };
      setSettingsDraft(nextSettings);
      await handleSaveSettings(nextSettings, t('eventInbox.toast.affiliateItemDeleted'));
    }
  };

  if (loading) {
    return <WorkspaceSkeleton label={t('eventInbox.loading')} />;
  }

  const getRelatedLabel = (item: EventInboxItem) => {
    const meta = EVENT_TYPE_META[item.eventType];
    return item.eventType === 'OBJECTIVE_AUTO_CLOSED'
      ? item.relatedTab === 'ASSISTANT_OBJECTIVES'
        ? t('eventEngine.related.openAssistantObjectives')
        : t('eventEngine.related.openOwnerObjectives')
      : t(meta.relatedTabLabel);
  };

  const firstColPad = isCompact ? 'py-2 px-4' : 'py-3.5 px-4';
  const rowPad = isCompact ? 'py-2 px-3' : 'py-3.5 px-3';

  return (
    <div className="space-y-5">
      {/* Hero Band */}
      <PageHeroBand
        moduleGroup="events"
        icon={<Inbox className="w-6 h-6" />}
        eyebrow={t('eventInbox.heroEyebrow')}
        title={t('header.inbox.title')}
        subtitle={t('eventInbox.heroSubtitle')}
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
              <span>{t('header.inbox.markAllSeen')}</span>
            </AppButton>
            <AppButton
              type="button"
              variant={showSettings ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setShowSettings((prev) => !prev)}
            >
              <Settings className="w-4 h-4" />
              <span>{t('eventInbox.settingsButton')}</span>
            </AppButton>
          </>
        }
        stats={[
          {
            label: t('eventInbox.stats.unreadLabel'),
            value: unreadCount,
            numericValue: unreadCount,
            tone: unreadCount > 0 ? 'warning' : 'success',
            hint: unreadCount > 0
              ? t('eventInbox.stats.waitingReview')
              : t('eventInbox.stats.allRead'),
          },
          {
            label: t('eventInbox.stats.totalEventsLabel'),
            value: events.length,
            numericValue: events.length,
            hint: t('eventInbox.stats.shownCount', { count: filteredEvents.length }),
          },
          {
            label: t('eventInbox.stats.cycleRemainderLabel'),
            value: t('eventInbox.stats.cycleRemainderValue', {
              days: data?.remainderDays ?? 0,
            }),
            numericValue: data?.remainderDays ?? 0,
            formatValue: (n) => t('eventInbox.stats.cycleRemainderValue', { days: n }),
            tone: 'accent',
            hint: t('eventInbox.stats.nextSliceHint'),
          },
        ]}
        belowStats={
          data?.lastProcessedGameDate ? (
            <div className="pt-2 border-t border-[var(--app-border)] text-xs text-[var(--app-text-muted)] tabular-nums">
              {t('eventInbox.stats.lastProcessedPrefix')}{' '}
              <strong className="text-[var(--app-text)]">
                {formatGameDateLabel(data.lastProcessedGameDate, t)}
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
                <span>{t('eventInbox.settings.title')}</span>
              </h3>
              <p className="text-xs text-[var(--app-text-muted)] mt-0.5 break-words">
                {t('eventInbox.settings.description')}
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
                <span>{t('eventInbox.settings.resetDefaults')}</span>
              </AppButton>
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                disabled={saving}
                onClick={() => handleSaveSettings()}
              >
                <span>{saving ? t('common.saving') : t('eventInbox.settings.saveSettings')}</span>
              </AppButton>
            </div>
          </div>

          {/* Sub-navigation inside Settings */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'GENERAL', label: t('eventInbox.settings.tabs.general') },
                {
                  id: 'OWNER_TEMPLATES',
                  label: t('eventInbox.settings.tabs.ownerTemplates', {
                    count: settingsDraft.ownerObjectiveTemplates.length,
                  }),
                },
                {
                  id: 'TRUST_BANK',
                  label: t('eventInbox.settings.tabs.trustBank', {
                    count: settingsDraft.trustEventTemplates.length,
                  }),
                },
                {
                  id: 'AFFILIATE_BANK',
                  label: t('eventInbox.settings.tabs.affiliateBank', {
                    count: settingsDraft.affiliateRelEventTemplates.length,
                  }),
                },
              ] as { id: BankEditorTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBankTab(tab.id)}
                className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  bankTab === tab.id
                    ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
                    : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
                }`}
              >
                {tab.label}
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
                    {t('eventInbox.settings.uncertaintyLabel')}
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
                          {t(EVENT_ENGINE_UNCERTAINTY_META[lvl].label)}
                        </button>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    {t(EVENT_ENGINE_UNCERTAINTY_META[settingsDraft.uncertaintyLevel].description)}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                  <label className="block text-xs font-bold text-[var(--app-text)]">
                    {t('eventInbox.settings.frequencyLabel')}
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
                          {t(EVENT_ENGINE_FREQUENCY_META[freq].label)}
                        </button>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                    {t(EVENT_ENGINE_FREQUENCY_META[settingsDraft.frequency].description)}
                  </p>
                </div>
              </div>

              {/* Protection & Auto-Close Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--app-text)]">
                      {t('eventInbox.settings.allowCancelTitle')}
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                      {t('eventInbox.settings.allowCancelDesc')}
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
                    {settingsDraft.allowCancelAutoObjectives
                      ? t('eventInbox.settings.allowCancelOn')
                      : t('eventInbox.settings.allowCancelOff')}
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--app-text)]">
                      {t('eventInbox.settings.allowManualTitle')}
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5 break-words">
                      {t('eventInbox.settings.allowManualDesc')}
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
                      ? t('eventInbox.settings.allowManualOn')
                      : t('eventInbox.settings.allowManualOff')}
                  </button>
                </div>
              </div>

              {/* Minimum Task Deadline & Flood Cap */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--app-text)]">
                      {t('eventInbox.settings.minTaskDeadlineLabel')}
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
                    {t('eventInbox.settings.minTaskDeadlineDesc', { days: 14 })}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--app-text)]">
                      {t('eventInbox.settings.maxEventsLabel')}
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
                    {t('eventInbox.settings.maxEventsDesc', { count: 3 })}
                  </p>
                </div>
              </div>

              {/* Per-event-type probability & toggle */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[var(--app-text)]">
                  {t('eventInbox.settings.eventTypesHeading')}{' '}
                  <span className="text-[var(--app-text-muted)] font-normal">
                    {t('eventInbox.settings.eventTypesHeadingNote')}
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
                              {t(meta.shortLabel)}
                            </span>
                            <span className="text-xs font-bold text-[var(--app-text)]">
                              {t(meta.label)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                            {t(meta.description)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] text-[var(--app-text-muted)]">
                              {t('eventInbox.labels.basePerMonth')}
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
                            {t('eventInbox.settings.effectivePer7Days')}{' '}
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
                            {cfg.enabled
                              ? t('common.active')
                              : t('eventInbox.settings.inactiveToggle')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Random trust range for new Owner Objectives */}
              <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-3">
                <div className="text-xs font-bold text-[var(--app-text)]">
                  {t('eventInbox.settings.trustRangeTitle')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[var(--app-text-secondary)] min-w-[110px]">
                      {t('eventInbox.settings.trustSuccess')}
                    </span>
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
                    <span className="text-[var(--app-text-muted)]">
                      {t('eventInbox.labels.rangeTo')}
                    </span>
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
                    <span className="text-[var(--app-text-secondary)] min-w-[110px]">
                      {t('eventInbox.settings.trustFailure')}
                    </span>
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
                    <span className="text-[var(--app-text-muted)]">
                      {t('eventInbox.labels.rangeTo')}
                    </span>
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

              {/* Random reward/penalty value variance range for automatic Assistant Manager Objectives */}
              <div className="p-4 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2.5">
                <div className="text-xs font-bold text-[var(--app-text)]">
                  {t('eventInbox.settings.varianceTitle')}
                </div>
                <p className="text-[11px] text-[var(--app-text-muted)] break-words">
                  {t('eventInbox.settings.varianceDesc')}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--app-text-secondary)]">
                    {t('eventInbox.settings.variancePerTier')}
                  </span>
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
                  <span className="text-[var(--app-text-muted)]">
                    {t('eventInbox.labels.rangeTo')}
                  </span>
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
                  <span className="text-[11px] text-[var(--app-text-muted)]">
                    {t('eventInbox.settings.varianceUnit')}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Tab: Owner Objective Templates */}
          {bankTab === 'OWNER_TEMPLATES' && (
            <div key="OWNER_TEMPLATES" className="app-page-enter space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[var(--app-text-muted)] break-words">
                  {t('eventInbox.templates.ownerListDesc')}
                </p>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddOwnerTpl}
                  className="self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('eventInbox.templates.addButton')}</span>
                </AppButton>
              </div>

              <ResponsiveModal
                isOpen={ownerTplFormOpen}
                onClose={() => setOwnerTplFormOpen(false)}
                title={
                  editingOwnerTpl
                    ? t('eventInbox.templates.modalEditTitle')
                    : t('eventInbox.templates.modalAddTitle')
                }
                maxWidthClass="md:max-w-xl"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setOwnerTplFormOpen(false)}
                      className="w-full sm:w-auto"
                    >
                      {t('common.cancel')}
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      onClick={handleSaveOwnerTpl}
                      disabled={saving}
                      className="w-full sm:w-auto"
                    >
                      {t('eventInbox.templates.saveButton')}
                    </AppButton>
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.templates.titleLabel')}
                    </label>
                    <input
                      type="text"
                      value={tplTitle}
                      onChange={(e) => setTplTitle(e.target.value)}
                      placeholder={t('eventInbox.templates.titlePlaceholder', { count: 4 })}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.templates.deadlineLabel')}
                    </label>
                    <select
                      value={tplDeadlinePref}
                      onChange={(e) =>
                        setTplDeadlinePref(
                          e.target.value as 'END_OF_SEASON' | 'MID_SEASON' | 'NONE'
                        )
                      }
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      <option value="END_OF_SEASON">{t('seasonLabel.endOfThisSeason')}</option>
                      <option value="MID_SEASON">
                        {t('eventInbox.templates.deadlineSpecific', { min: 45, max: 110 })}
                      </option>
                      <option value="NONE">{t('seasonLabel.noLimit')}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.templates.descriptionLabel')}
                    </label>
                    <input
                      type="text"
                      value={tplDesc}
                      onChange={(e) => setTplDesc(e.target.value)}
                      placeholder={t('eventInbox.templates.descriptionPlaceholder')}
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
                      <span>{t('eventInbox.templates.progressCheckbox')}</span>
                    </label>
                    {tplHasProgress && (
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          value={tplProgressTarget}
                          onChange={(e) => setTplProgressTarget(e.target.value)}
                          placeholder={t('eventInbox.templates.targetPlaceholder')}
                          className={`${APP_INPUT_CLS} !w-24 tabular-nums`}
                        />
                        <input
                          type="text"
                          value={tplProgressUnit}
                          onChange={(e) => setTplProgressUnit(e.target.value)}
                          placeholder={t('eventInbox.templates.unitPlaceholder')}
                          className={`${APP_INPUT_CLS} flex-1 min-w-[140px]`}
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.templates.rewardLabel')}
                    </label>
                    <input
                      type="text"
                      value={tplReward}
                      onChange={(e) => setTplReward(e.target.value)}
                      placeholder={t('eventInbox.templates.rewardPlaceholder')}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.templates.penaltyLabel')}
                    </label>
                    <input
                      type="text"
                      value={tplPenalty}
                      onChange={(e) => setTplPenalty(e.target.value)}
                      placeholder={t('eventInbox.templates.penaltyPlaceholder')}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[var(--app-text-secondary)] font-semibold">
                      {t('eventInbox.templates.rewardRangeLabel')}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tplRewardPrefix}
                        onChange={(e) => setTplRewardPrefix(e.target.value)}
                        placeholder="€"
                        title={t('eventInbox.templates.prefixPlusTitle')}
                        className={`${APP_INPUT_CLS} !w-14 text-center`}
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplRewardMin}
                        onChange={(e) => setTplRewardMin(e.target.value)}
                        placeholder={t('eventInbox.labels.min')}
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                      <span className="text-[var(--app-text-muted)]">–</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplRewardMax}
                        onChange={(e) => setTplRewardMax(e.target.value)}
                        placeholder={t('eventInbox.labels.max')}
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[var(--app-text-secondary)] font-semibold">
                      {t('eventInbox.templates.penaltyRangeLabel')}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tplPenaltyPrefix}
                        onChange={(e) => setTplPenaltyPrefix(e.target.value)}
                        placeholder="€"
                        title={t('eventInbox.templates.prefixMinusTitle')}
                        className={`${APP_INPUT_CLS} !w-14 text-center`}
                      />
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplPenaltyMin}
                        onChange={(e) => setTplPenaltyMin(e.target.value)}
                        placeholder={t('eventInbox.labels.min')}
                        className={`${APP_INPUT_CLS} flex-1 min-w-[70px] tabular-nums`}
                      />
                      <span className="text-[var(--app-text-muted)]">–</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={tplPenaltyMax}
                        onChange={(e) => setTplPenaltyMax(e.target.value)}
                        placeholder={t('eventInbox.labels.max')}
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
                            {t('eventInbox.templates.targetLine', {
                              target: tpl.progressTarget,
                              unit: tpl.progressUnit,
                            })}
                          </span>
                        )}
                        {tpl.rewardDescription && (
                          <span className="break-words">
                            {t('eventInbox.templates.rewardLine', {
                              description: tpl.rewardDescription,
                            })}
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
                            {t('eventInbox.templates.penaltyLine', {
                              description: tpl.penaltyDescription,
                            })}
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
                          ariaLabel={t('eventInbox.templates.actionsAria', { name: tpl.title })}
                          items={[
                            {
                              id: 'edit',
                              label: t('eventInbox.templates.editAction'),
                              icon: <Edit2 className="w-3.5 h-3.5" />,
                              onClick: () => openEditOwnerTpl(tpl),
                            },
                            {
                              id: 'delete',
                              label: t('common.delete'),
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
                          title={t('common.edit')}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOwnerTpl(tpl.id)}
                          className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer"
                          title={t('common.delete')}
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
                    ? t('eventInbox.bank.trustListDesc')
                    : t('eventInbox.bank.affiliateListDesc')}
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
                  <span>{t('eventInbox.bank.addButton')}</span>
                </AppButton>
              </div>

              <ResponsiveModal
                isOpen={bankEditKind !== null}
                onClose={() => setBankEditKind(null)}
                title={
                  editingBankId
                    ? t('eventInbox.bank.modalEditTitle')
                    : t('eventInbox.bank.modalAddTitle')
                }
                maxWidthClass="md:max-w-lg"
                footer={
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <AppButton
                      type="button"
                      variant="outline"
                      onClick={() => setBankEditKind(null)}
                      className="w-full sm:w-auto"
                    >
                      {t('common.cancel')}
                    </AppButton>
                    <AppButton
                      type="button"
                      variant="primary"
                      onClick={handleSaveBankItem}
                      disabled={saving}
                      className="w-full sm:w-auto"
                    >
                      {t('common.save')}
                    </AppButton>
                  </div>
                }
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.bank.titleLabel')}
                    </label>
                    <input
                      type="text"
                      value={bankTitle}
                      onChange={(e) => setBankTitle(e.target.value)}
                      placeholder={t('eventInbox.bank.titlePlaceholder')}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.bank.sentimentLabel')}
                    </label>
                    <select
                      value={bankSentiment}
                      onChange={(e) =>
                        setBankSentiment(e.target.value as EventEngineSentiment)
                      }
                      className={`w-full ${APP_SELECT_CLS}`}
                    >
                      <option value="positive">{t(SENTIMENT_META.positive.label)}</option>
                      <option value="neutral">{t(SENTIMENT_META.neutral.label)}</option>
                      <option value="negative">{t(SENTIMENT_META.negative.label)}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                      {t('eventInbox.bank.descriptionLabel')}
                    </label>
                    <input
                      type="text"
                      value={bankDesc}
                      onChange={(e) => setBankDesc(e.target.value)}
                      placeholder={t('eventInbox.bank.descriptionPlaceholder')}
                      className={APP_INPUT_CLS}
                    />
                  </div>
                  <div className="sm:col-span-3 grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[var(--app-text-secondary)] font-semibold mb-1">
                        {t('eventInbox.bank.minPointsLabel')}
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
                        {t('eventInbox.bank.maxPointsLabel')}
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
                            {t(sMeta.label)}
                          </span>
                          <span className="text-xs font-bold text-[var(--app-text)] break-words">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                            {t('eventInbox.bank.pointsRange', {
                              min: item.minDelta,
                              max: item.maxDelta,
                            })}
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
                            ariaLabel={t('eventInbox.bank.actionsAria', { name: item.title })}
                            items={[
                              {
                                id: 'edit',
                                label: t('eventInbox.bank.editAction'),
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => openEditBankItem(kind, item),
                              },
                              {
                                id: 'delete',
                                label: t('common.delete'),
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
                            title={t('common.edit')}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBankItem(kind, item.id)}
                            className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface)] cursor-pointer"
                            title={t('common.delete')}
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
              placeholder={t('eventInbox.filters.searchPlaceholder')}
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
                  {t('eventInbox.filters.all', { count: events.length })}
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
                      {t('eventInbox.filters.typeCount', {
                        label: t(meta.shortLabel),
                        count,
                      })}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: t('eventInbox.filters.allStatus') },
                    {
                      id: 'UNREAD',
                      label: t('eventInbox.filters.statusNewCount', { count: unreadCount }),
                    },
                    {
                      id: 'READ',
                      label: t('eventInbox.filters.statusSeenCount', {
                        count: events.length - unreadCount,
                      }),
                    },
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
              columns={inboxColumns}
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
          title={t('eventInbox.empty.title')}
          description={t('eventInbox.empty.description')}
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
                          {isUnread
                            ? t('eventInbox.events.statusNew')
                            : t('eventInbox.events.statusSeen')}
                        </StatusBadge>
                        {item.eventType === 'UNEXPECTED_EVENT' &&
                          item.drawDetails?.randomParams?.Sumber && (
                            <StatusBadge tone={isAiWritten ? 'violet' : 'neutral'}>
                              {isAiWritten
                                ? t('eventInbox.events.sourceAiWritten')
                                : t('eventInbox.events.sourceTemplate')}
                            </StatusBadge>
                          )}
                      </div>
                    </div>

                    <ResponsiveActionMenu
                      ariaLabel={t('eventInbox.events.actionsAria', { name: item.title })}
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
                          label: isUnread
                            ? t('eventInbox.events.markSeen')
                            : t('eventInbox.events.markNew'),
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
                                  ? t('eventInbox.events.hideDetails')
                                  : item.eventType === 'OBJECTIVE_AUTO_CLOSED'
                                  ? t('eventInbox.events.showClosureDetails')
                                  : t('eventInbox.events.showDrawDetails'),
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
                      {t('eventInbox.events.occurredOnPrefix')}{' '}
                      <strong className="text-[var(--app-text)]">
                        {formatGameDateLabel(item.gameDate, t)}
                      </strong>
                    </span>
                    {item.seasonYear && (
                      <span>{t('header.seasonLabel', { season: item.seasonYear })}</span>
                    )}
                  </div>

                  {isDrawExpanded && item.drawDetails && (
                    <div className="mt-2 p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] space-y-2">
                      {item.eventType !== 'OBJECTIVE_AUTO_CLOSED' && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                          {item.drawDetails.sliceStartDate ? (
                            <span>
                              {t('eventInbox.draw.sliceDays', { days: 7 })}{' '}
                              <strong className="text-[var(--app-text)]">
                                {t('eventInbox.draw.sliceRange', {
                                  index: item.drawDetails.sliceIndex || 1,
                                  start: formatGameDateLabel(
                                    item.drawDetails.sliceStartDate,
                                    t
                                  ),
                                  end: formatGameDateLabel(
                                    item.drawDetails.sliceEndDate ||
                                      item.drawDetails.sliceStartDate,
                                    t
                                  ),
                                })}
                              </strong>
                            </span>
                          ) : (
                            <span>
                              {t('eventInbox.draw.month')}{' '}
                              <strong className="text-[var(--app-text)]">
                                {formatMonthKeyLabel(item.drawDetails.monthKey, t)}
                              </strong>
                            </span>
                          )}
                          <span>
                            {t('eventInbox.labels.basePerMonth')}{' '}
                            <strong className="text-[var(--app-text)]">
                              {item.drawDetails.baseChancePercent}%
                            </strong>
                          </span>
                          <span>
                            {item.drawDetails.sliceStartDate
                              ? t('eventInbox.draw.effectiveWeekly', { days: 7 })
                              : t('eventInbox.draw.effectiveMonthly')}{' '}
                            <strong className="text-[var(--club-accent-text)]">
                              {item.drawDetails.weeklyChancePercent ??
                                item.drawDetails.effectiveChancePercent}
                              %
                            </strong>
                          </span>
                          <span>
                            {t('eventInbox.draw.drawNumber')}{' '}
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
                  <th className="py-3 px-4">{t('eventInbox.columns.eventSummary')}</th>
                  {colVis.isVisible('type') && (
                    <th className="py-3 px-3">{t('eventInbox.columns.type')}</th>
                  )}
                  {colVis.isVisible('date') && (
                    <th className="py-3 px-3">{t('eventInbox.columns.gameDate')}</th>
                  )}
                  {colVis.isVisible('source') && (
                    <th className="py-3 px-3">{t('eventInbox.columns.source')}</th>
                  )}
                  {colVis.isVisible('status') && (
                    <th className="py-3 px-3">{t('eventInbox.columns.status')}</th>
                  )}
                  <th className="py-3 px-4 text-right">{t('eventInbox.columns.actions')}</th>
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
                                        ? t('eventInbox.events.hideClosureDetails')
                                        : t('eventInbox.events.hideDrawDetails')}
                                    </span>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </>
                                ) : (
                                  <>
                                    <Dices className="w-3.5 h-3.5" />
                                    <span>
                                      {item.eventType === 'OBJECTIVE_AUTO_CLOSED'
                                        ? t('eventInbox.events.showClosureDetails')
                                        : t('eventInbox.events.showDrawDetails')}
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
                              {t(meta.shortLabel)}
                            </span>
                          </td>
                        )}
                        {colVis.isVisible('date') && (
                          <td className={`${rowPad} align-top whitespace-nowrap tabular-nums`}>
                            <div className="font-semibold text-[var(--app-text)]">
                              {formatGameDateLabel(item.gameDate, t)}
                            </div>
                            {item.seasonYear && (
                              <div className="text-[11px] text-[var(--app-text-muted)]">
                                {t('header.seasonLabel', { season: item.seasonYear })}
                              </div>
                            )}
                          </td>
                        )}
                        {colVis.isVisible('source') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            {item.eventType === 'UNEXPECTED_EVENT' &&
                            item.drawDetails?.randomParams?.Sumber ? (
                              <div className="flex items-center gap-1">
                                <StatusBadge tone="neutral">
                                  {t('eventInbox.events.sourceFictional')}
                                </StatusBadge>
                                <StatusBadge tone={isAiWritten ? 'violet' : 'neutral'}>
                                  {isAiWritten
                                ? t('eventInbox.events.sourceAiWritten')
                                : t('eventInbox.events.sourceTemplate')}
                                </StatusBadge>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[var(--app-text-muted)]">
                                {t('eventInbox.events.sourceEventEngine')}
                              </span>
                            )}
                          </td>
                        )}
                        {colVis.isVisible('status') && (
                          <td className={`${rowPad} align-top whitespace-nowrap`}>
                            <StatusBadge tone={isUnread ? 'accent' : 'neutral'} pulse={isUnread}>
                              {isUnread
                            ? t('eventInbox.events.statusNew')
                            : t('eventInbox.events.statusSeen')}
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
                              title={
                                isUnread
                                  ? t('eventInbox.events.markSeen')
                                  : t('eventInbox.events.markNew')
                              }
                            >
                              {isUnread ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[var(--club-accent-text)]" />
                                  <span>{t('eventInbox.events.seenButton')}</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{t('eventInbox.events.statusNew')}</span>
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
                                      {t('eventInbox.draw.sliceDays', { days: 7 })}{' '}
                                      <strong className="text-[var(--app-text)]">
                                        {t('eventInbox.draw.sliceRange', {
                                          index: item.drawDetails.sliceIndex || 1,
                                          start: formatGameDateLabel(
                                            item.drawDetails.sliceStartDate,
                                            t
                                          ),
                                          end: formatGameDateLabel(
                                            item.drawDetails.sliceEndDate ||
                                              item.drawDetails.sliceStartDate,
                                            t
                                          ),
                                        })}
                                      </strong>
                                    </span>
                                  ) : (
                                    <span>
                                      {t('eventInbox.draw.month')}{' '}
                                      <strong className="text-[var(--app-text)]">
                                        {formatMonthKeyLabel(item.drawDetails.monthKey, t)}
                                      </strong>
                                    </span>
                                  )}
                                  <span>
                                    {t('eventInbox.draw.baseChanceMonthly')}{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.baseChancePercent}%
                                    </strong>
                                  </span>
                                  <span>
                                    {t('eventInbox.draw.frequencyModifier')}{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.frequencyModifier}×
                                    </strong>
                                  </span>
                                  <span>
                                    {t('eventInbox.draw.uncertaintyModifier')}{' '}
                                    <strong className="text-[var(--app-text)]">
                                      {item.drawDetails.uncertaintyModifier}×
                                    </strong>
                                  </span>
                                  <span>
                                    {item.drawDetails.sliceStartDate
                                      ? t('eventInbox.draw.effectiveChanceWeekly', { days: 7 })
                                      : t('eventInbox.draw.effectiveChanceMonthly')}{' '}
                                    <strong className="text-[var(--club-accent-text)]">
                                      {item.drawDetails.weeklyChancePercent ??
                                        item.drawDetails.effectiveChancePercent}
                                      %
                                    </strong>
                                  </span>
                                  <span>
                                    {t('eventInbox.draw.lotteryNumber')}{' '}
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
            itemLabel={t('eventInbox.events.loadMoreItem')}
          />
        </div>
      )}
    </div>
  );
};
