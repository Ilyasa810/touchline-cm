import React, { useEffect, useState } from 'react';
import {
  ALL_NAV_ITEMS,
  MainTabId,
  MODULE_GROUP_ACCENTS,
  NAV_GROUPS,
} from '../types/navigation';
import { EnabledFeatureKey, EnabledFeatures } from '../types';
import { useT } from '../context/LanguageContext';
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Layers,
  Inbox,
  ClipboardCheck,
  Menu,
  X,
} from 'lucide-react';

const TAB_LABEL_KEY: Partial<Record<MainTabId, string>> = {
  HOME: 'nav.home',
  SQUAD: 'nav.squad',
  REGISTRATION: 'nav.registration',
  INBOX: 'nav.inbox',
  UNEXPECTED_EVENTS: 'nav.unexpectedEvents',
  TIMELINE: 'nav.timeline',
  AFFILIATE: 'nav.affiliate',
  NUTRITIONIST: 'nav.nutritionist',
  TRAINING_CENTER: 'nav.trainingCenter',
  MEDICAL_CENTER: 'nav.medicalCenter',
  WORLD_TOUR: 'nav.worldTour',
  OWNER_OBJECTIVES: 'nav.ownerObjectives',
  ASSISTANT_OBJECTIVES: 'nav.assistantObjectives',
  HISTORY: 'nav.clubProfile',
};

const TAB_FEATURE_MAP: Partial<Record<MainTabId, EnabledFeatureKey>> = {
  AFFILIATE: 'affiliateClub',
  NUTRITIONIST: 'nutritionist',
  TRAINING_CENTER: 'trainingCenter',
  MEDICAL_CENTER: 'medicalCenter',
  WORLD_TOUR: 'worldTour',
  OWNER_OBJECTIVES: 'ownerObjectives',
  ASSISTANT_OBJECTIVES: 'managerObjectives',
  TIMELINE: 'timeline',
};

function isTabVisible(tabId: MainTabId, enabledFeatures?: EnabledFeatures): boolean {
  if (!enabledFeatures) return true;
  const key = TAB_FEATURE_MAP[tabId];
  if (!key) return true;
  return enabledFeatures[key] !== false;
}

interface SidebarNavProps {
  activeTab: MainTabId;
  onTabChange: (tab: MainTabId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileDrawerOpen: boolean;
  onMobileDrawerOpenChange: (open: boolean) => void;
  unreadInboxCount: number;
  pendingUnexpectedTaskCount: number;
  clubName?: string;
  seasonYear?: string;
  enabledFeatures?: EnabledFeatures;
}

const BOTTOM_PRIMARY_TABS: Set<MainTabId> = new Set([
  'HOME',
  'SQUAD',
  'INBOX',
  'UNEXPECTED_EVENTS',
]);

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  mobileDrawerOpen,
  onMobileDrawerOpenChange,
  unreadInboxCount,
  pendingUnexpectedTaskCount,
  clubName,
  seasonYear,
  enabledFeatures,
}) => {
  const t = useT();
  const desktopNavRef = React.useRef<HTMLElement | null>(null);
  const drawerNavRef = React.useRef<HTMLElement | null>(null);

  // Manage smooth drawer exit animation before unmounting
  const [drawerRendered, setDrawerRendered] = useState(mobileDrawerOpen);
  const [drawerClosing, setDrawerClosing] = useState(false);

  useEffect(() => {
    if (mobileDrawerOpen) {
      setDrawerRendered(true);
      setDrawerClosing(false);
      return;
    }
    if (!mobileDrawerOpen && drawerRendered) {
      setDrawerClosing(true);
      const t = window.setTimeout(() => {
        setDrawerRendered(false);
        setDrawerClosing(false);
      }, 190);
      return () => window.clearTimeout(t);
    }
  }, [mobileDrawerOpen, drawerRendered]);

  // Close drawer on Escape
  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onMobileDrawerOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileDrawerOpen, onMobileDrawerOpenChange]);

  // Keep active tab visible in both desktop sidebar and slide-over drawer
  useEffect(() => {
    const scrollActive = (container: HTMLElement | null) => {
      if (!container) return;
      const activeEl = container.querySelector<HTMLElement>('[aria-current="page"]');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    };
    scrollActive(desktopNavRef.current);
    if (mobileDrawerOpen) {
      requestAnimationFrame(() => scrollActive(drawerNavRef.current));
    }
  }, [activeTab, mobileDrawerOpen]);

  const handleSelect = (tab: MainTabId) => {
    onTabChange(tab);
    onMobileDrawerOpenChange(false);
  };

  const renderBadge = (tabId: MainTabId, isCollapsed: boolean) => {
    if (tabId === 'INBOX' && unreadInboxCount > 0) {
      const label = unreadInboxCount > 99 ? '99+' : String(unreadInboxCount);
      return (
        <span
          className={
            isCollapsed
              ? 'app-badge-pulse absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--club-primary)] text-[var(--club-primary-fg)] text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-xs'
              : 'app-badge-pulse min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--club-primary)] text-[var(--club-primary-fg)] text-[11px] font-extrabold leading-none flex items-center justify-center tabular-nums shrink-0'
          }
        >
          {label}
        </span>
      );
    }

    if (tabId === 'UNEXPECTED_EVENTS' && pendingUnexpectedTaskCount > 0) {
      const label =
        pendingUnexpectedTaskCount > 99
          ? '99+'
          : String(pendingUnexpectedTaskCount);
      return (
        <span
          className={
            isCollapsed
              ? 'absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-xs'
              : 'min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-extrabold leading-none flex items-center justify-center tabular-nums shrink-0'
          }
        >
          {label}
        </span>
      );
    }

    return null;
  };

  const renderNavGroups = (
    isCollapsed: boolean,
    navRef: React.RefObject<HTMLElement | null>
  ) => (
    <nav
      ref={navRef}
      aria-label="Navigasi utama"
      className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 space-y-4"
    >
      {NAV_GROUPS.map((group, groupIdx) => {
        const visibleItems = group.items.filter((item) =>
          isTabVisible(item.id, enabledFeatures)
        );
        if (visibleItems.length === 0) return null;
        const groupAccent = MODULE_GROUP_ACCENTS[group.id];
        return (
          <div
            key={group.id}
            className={`space-y-1 ${
              groupIdx > 0 ? 'pt-3 border-t border-[var(--app-border)]/70' : ''
            }`}
          >
            {!isCollapsed && (
              <div className="px-2.5 pb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: groupAccent.dotColor }}
                />
                <span className="truncate">{group.title}</span>
              </div>
            )}
            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.Icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    title={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    style={
                      isActive
                        ? {
                            backgroundColor: groupAccent.soft,
                            borderColor: groupAccent.border,
                          }
                        : undefined
                    }
                    className={`group relative w-full min-h-[44px] sm:min-h-[40px] rounded-xl flex items-center transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.98] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--club-primary)] focus-visible:ring-offset-1 ${
                      isCollapsed ? 'justify-center px-2' : 'justify-between px-3 gap-2.5'
                    } ${
                      isActive
                        ? 'text-[var(--app-text)] font-bold border shadow-xs'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] hover:shadow-[0_0_14px_-4px_var(--club-primary-soft)] border border-transparent font-medium'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3.5px] h-5 rounded-r-full bg-[var(--club-primary)]"
                      />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="shrink-0 transition-transform duration-150 group-hover:scale-105"
                        style={isActive ? { color: groupAccent.color } : undefined}
                      >
                        <Icon
                          className={`w-[18px] h-[18px] ${
                            isActive
                              ? ''
                              : 'text-[var(--app-text-muted)] group-hover:text-[var(--app-text)]'
                          }`}
                        />
                      </span>
                      {!isCollapsed && (
                        <span className="text-sm text-left leading-snug line-clamp-2">
                          {TAB_LABEL_KEY[item.id] ? t(TAB_LABEL_KEY[item.id]!) : item.label}
                        </span>
                      )}
                    </span>
                    {renderBadge(item.id, isCollapsed)}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  const isMoreActive = !BOTTOM_PRIMARY_TABS.has(activeTab);

  return (
    <>
      {/* Desktop Collapsible Left Sidebar (>=1024px) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[var(--app-surface)]/95 backdrop-blur-md border-r border-[var(--app-border)] transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] sticky top-[60px] h-[calc(100vh-60px)] z-20 ${
          collapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        {renderNavGroups(collapsed, desktopNavRef)}

        <div className="p-2.5 border-t border-[var(--app-border)] shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className={`w-full min-h-[40px] rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] flex items-center transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3'
            }`}
          >
            {!collapsed && (
              <span className="text-xs font-semibold truncate">{t('nav.collapseMenu')}</span>
            )}
            {collapsed ? (
              <ChevronRight className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronLeft className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      </aside>

      {/* Slide-Over Drawer (<1024px: mobile & tablet) */}
      {drawerRendered && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className={`fixed inset-0 bg-black/60 backdrop-blur-xs ${
              drawerClosing ? 'app-backdrop-out' : 'app-backdrop-in'
            }`}
            onClick={() => onMobileDrawerOpenChange(false)}
          />
          <div
            className={`relative z-10 w-[290px] max-w-[85vw] bg-[var(--app-surface)] border-r border-[var(--app-border)] h-full flex flex-col shadow-[var(--app-shadow-lg)] pt-safe pb-safe ${
              drawerClosing ? 'app-drawer-out' : 'app-drawer-in'
            }`}
          >
            <div className="px-4 py-3.5 border-b border-[var(--app-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--app-text)] truncate">
                  {clubName || 'Navigasi'}
                </div>
                {seasonYear && (
                  <div className="text-xs text-[var(--app-text-muted)]">
                    Musim {seasonYear}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onMobileDrawerOpenChange(false)}
                aria-label="Tutup menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer shrink-0 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavGroups(false, drawerNavRef)}
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi cepat bawah"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--app-surface)]/95 backdrop-blur-md border-t border-[var(--app-border)] px-1 py-1 pb-safe landscape-compact-nav shadow-[0_-4px_20px_rgba(0,0,0,0.12)]"
      >
        <div className="grid grid-cols-5 gap-0.5 max-w-lg mx-auto">
          {[
            { id: 'HOME' as MainTabId, label: 'Beranda', Icon: Home },
            { id: 'SQUAD' as MainTabId, label: 'Skuad', Icon: Layers },
            { id: 'INBOX' as MainTabId, label: 'Kotak Masuk', Icon: Inbox },
            { id: 'UNEXPECTED_EVENTS' as MainTabId, label: 'Tugas', Icon: ClipboardCheck },
          ].map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            const badgeCount =
              id === 'INBOX'
                ? unreadInboxCount
                : id === 'UNEXPECTED_EVENTS'
                ? pendingUnexpectedTaskCount
                : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelect(id)}
                className={`relative min-h-[50px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-[background-color,color,transform] duration-150 active:scale-[0.95] cursor-pointer ${
                  isActive
                    ? 'text-[var(--club-accent-text)] bg-[var(--club-primary-soft)] font-bold'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {badgeCount > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold leading-none flex items-center justify-center tabular-nums ${
                        id === 'UNEXPECTED_EVENTS'
                          ? 'bg-amber-500 text-slate-950'
                          : 'app-badge-pulse bg-[var(--club-primary)] text-[var(--club-primary-fg)]'
                      }`}
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onMobileDrawerOpenChange(true)}
            aria-label="Buka menu halaman lainnya"
            className={`min-h-[50px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-[background-color,color,transform] duration-150 active:scale-[0.95] cursor-pointer ${
              isMoreActive
                ? 'text-[var(--club-accent-text)] bg-[var(--club-primary-soft)] font-bold'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] leading-tight truncate max-w-full">
              {isMoreActive
                ? ALL_NAV_ITEMS.find((i) => i.id === activeTab)?.shortLabel || 'Lainnya'
                : 'Lainnya'}
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
