import React from 'react';
import {
  Home,
  CalendarDays,
  Layers,
  Shield,
  Users,
  GraduationCap,
  Trophy,
  Building2,
  HeartPulse,
  Dumbbell,
  Stethoscope,
  Target,
  ClipboardList,
  Inbox,
  ClipboardCheck,
  Globe,
} from 'lucide-react';

export type MainTabId =
  | 'HOME'
  | 'TIMELINE'
  | 'SQUAD'
  | 'REGISTRATION'
  | 'U21'
  | 'ACADEMY'
  | 'AFFILIATE'
  | 'NUTRITIONIST'
  | 'TRAINING_CENTER'
  | 'MEDICAL_CENTER'
  | 'OWNER_OBJECTIVES'
  | 'ASSISTANT_OBJECTIVES'
  | 'INBOX'
  | 'UNEXPECTED_EVENTS'
  | 'HISTORY'
  | 'WORLD_TOUR';

export type ModuleGroupId =
  | 'squad'
  | 'club'
  | 'facilities'
  | 'objectives'
  | 'events'
  | 'world-tour';

export interface ModuleAccentConfig {
  id: ModuleGroupId;
  color: string;
  soft: string;
  border: string;
  textClass: string;
  dotColor: string;
  gradientTop: string;
}

export const MODULE_GROUP_ACCENTS: Record<ModuleGroupId, ModuleAccentConfig> = {
  squad: {
    id: 'squad',
    color: 'var(--club-primary)',
    soft: 'var(--club-primary-soft)',
    border: 'var(--club-primary-border)',
    textClass: 'text-[var(--club-accent-text)]',
    dotColor: 'var(--club-primary)',
    gradientTop: 'var(--club-primary-soft)',
  },
  club: {
    id: 'club',
    color: '#3b82f6',
    soft: 'rgba(59, 130, 246, 0.14)',
    border: 'rgba(59, 130, 246, 0.34)',
    textClass: 'text-blue-600 dark:text-blue-400',
    dotColor: '#3b82f6',
    gradientTop: 'rgba(59, 130, 246, 0.14)',
  },
  facilities: {
    id: 'facilities',
    color: '#14b8a6',
    soft: 'rgba(20, 184, 166, 0.14)',
    border: 'rgba(20, 184, 166, 0.34)',
    textClass: 'text-teal-600 dark:text-teal-400',
    dotColor: '#14b8a6',
    gradientTop: 'rgba(20, 184, 166, 0.14)',
  },
  objectives: {
    id: 'objectives',
    color: '#f59e0b',
    soft: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.34)',
    textClass: 'text-amber-600 dark:text-amber-400',
    dotColor: '#f59e0b',
    gradientTop: 'rgba(245, 158, 11, 0.14)',
  },
  events: {
    id: 'events',
    color: '#8b5cf6',
    soft: 'rgba(139, 92, 246, 0.15)',
    border: 'rgba(139, 92, 246, 0.36)',
    textClass: 'text-violet-600 dark:text-violet-400',
    dotColor: '#8b5cf6',
    gradientTop: 'rgba(139, 92, 246, 0.15)',
  },
  'world-tour': {
    id: 'world-tour',
    color: '#10b981',
    soft: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.34)',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    dotColor: '#10b981',
    gradientTop: 'rgba(16, 185, 129, 0.14)',
  },
};

export interface NavItemConfig {
  id: MainTabId;
  labelKey: string;
  shortLabelKey?: string;
  Icon: React.FC<{ className?: string }>;
}

export interface NavGroupConfig {
  id: ModuleGroupId;
  titleKey: string;
  items: NavItemConfig[];
}

export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'squad',
    titleKey: 'navGroups.squad',
    items: [
      { id: 'HOME', labelKey: 'nav.home', shortLabelKey: 'navShort.home', Icon: Home },
      { id: 'TIMELINE', labelKey: 'nav.timeline', shortLabelKey: 'navShort.timeline', Icon: CalendarDays },
      { id: 'SQUAD', labelKey: 'nav.squad', shortLabelKey: 'navShort.squad', Icon: Layers },
      { id: 'REGISTRATION', labelKey: 'nav.registration', shortLabelKey: 'navShort.registration', Icon: Shield },
      { id: 'U21', labelKey: 'nav.u21', Icon: Users },
      { id: 'ACADEMY', labelKey: 'nav.academy', Icon: GraduationCap },
    ],
  },
  {
    id: 'club',
    titleKey: 'navGroups.club',
    items: [
      { id: 'HISTORY', labelKey: 'nav.clubProfile', Icon: Trophy },
      { id: 'AFFILIATE', labelKey: 'nav.affiliate', Icon: Building2 },
    ],
  },
  {
    id: 'facilities',
    titleKey: 'navGroups.facilities',
    items: [
      { id: 'NUTRITIONIST', labelKey: 'nav.nutritionist', Icon: HeartPulse },
      { id: 'TRAINING_CENTER', labelKey: 'nav.trainingCenter', Icon: Dumbbell },
      { id: 'MEDICAL_CENTER', labelKey: 'nav.medicalCenter', Icon: Stethoscope },
    ],
  },
  {
    id: 'objectives',
    titleKey: 'navGroups.objectives',
    items: [
      { id: 'OWNER_OBJECTIVES', labelKey: 'nav.ownerObjectives', Icon: Target },
      { id: 'ASSISTANT_OBJECTIVES', labelKey: 'nav.assistantObjectives', Icon: ClipboardList },
    ],
  },
  {
    id: 'events',
    titleKey: 'navGroups.events',
    items: [
      { id: 'INBOX', labelKey: 'nav.inbox', Icon: Inbox },
      { id: 'UNEXPECTED_EVENTS', labelKey: 'nav.unexpectedEvents', shortLabelKey: 'navShort.eventTasks', Icon: ClipboardCheck },
    ],
  },
  {
    id: 'world-tour',
    titleKey: 'navGroups.worldTour',
    items: [{ id: 'WORLD_TOUR', labelKey: 'nav.worldTour', Icon: Globe }],
  },
];

export const ALL_NAV_ITEMS: NavItemConfig[] = NAV_GROUPS.flatMap((g) => g.items);

export function getModuleGroupForTab(tabId: MainTabId): ModuleGroupId {
  const found = NAV_GROUPS.find((g) => g.items.some((item) => item.id === tabId));
  return found?.id ?? 'squad';
}
